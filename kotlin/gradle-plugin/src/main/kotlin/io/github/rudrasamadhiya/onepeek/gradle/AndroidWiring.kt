package io.github.rudrasamadhiya.onepeek.gradle

import com.android.build.api.dsl.ApplicationExtension
import com.android.build.api.variant.ApplicationAndroidComponentsExtension
import io.github.rudrasamadhiya.onepeek.Options
import org.gradle.api.Project
import org.gradle.api.file.FileCollection
import org.gradle.api.tasks.Sync
import org.gradle.api.tasks.testing.Test
import org.gradle.api.provider.Provider
import org.gradle.api.tasks.Input
import org.gradle.process.CommandLineArgumentProvider
import java.io.File
import java.util.concurrent.Callable

/**
 * For every variant of an Android app module:
 *  - onepeek<Variant>: the app on Robolectric, inside this build. No phone, no emulator.
 *  - onepeekRecord<Variant>: the app on a connected phone or emulator.
 */
internal object AndroidWiring {
    private const val ROBOLECTRIC = "org.robolectric:robolectric:4.18.1"
    /** The newest Android version the bundled Robolectric can run. */
    private const val MAX_SDK = 36
    private const val RUNNER = "io.github.rudrasamadhiya.onepeek.runner.OnepeekRun"

    fun wire(project: Project, ext: OnepeekExtension) {
        val ac = project.extensions.getByType(ApplicationAndroidComponentsExtension::class.java)
        // Robolectric reads the app's merged resources and manifest from the unit-test classpath.
        val appExt = project.extensions.getByType(ApplicationExtension::class.java)
        appExt.testOptions.unitTests.isIncludeAndroidResources = true

        // The runner and the core ship inside this plugin as jars; unpack them for the test JVM.
        val runtimeDir = project.layout.buildDirectory.dir("onepeek/runtime")
        val unpack = project.tasks.register("onepeekRuntime", Sync::class.java) { t ->
            t.description = "Unpacks onepeek's runner."
            t.from(project.zipTree(Callable { copyOut(project, "onepeek-android-runner.jar") })) { it.into("classes") }
            t.from(Callable { copyOut(project, "onepeek-core.jar") })
            t.into(runtimeDir)
        }
        val robo = project.configurations.detachedConfiguration(
            project.dependencies.create(ROBOLECTRIC),
            project.dependencies.create("junit:junit:4.13.2"),
            project.dependencies.create("org.jetbrains.kotlin:kotlin-stdlib:1.9.24"),
        )

        // onepeek needs the app's classes, not its unit tests: don't compile those (they may need things onepeek doesn't).
        val runningOnepeek = project.gradle.startParameter.taskNames.any { it.substringAfterLast(':').startsWith("onepeek") }
        if (runningOnepeek) project.tasks.configureEach { t ->
            if (Regex("^(compile|ksp|kapt|kaptGenerateStubs)[A-Za-z0-9]*UnitTest[A-Za-z0-9]*").matches(t.name)) t.enabled = false
        }

        ac.onVariants { v ->
            val cap = v.name.replaceFirstChar { it.uppercase() }
            val appName = ext.appName.orElse(v.applicationId.map { Options(it).name })
            val output = ext.output.orElse(project.layout.buildDirectory.file(appName.map { "onepeek/" + OnepeekPlugin.slug(it) + ".html" }))

            project.tasks.register("onepeek$cap", Test::class.java) { t ->
                t.group = "onepeek"
                t.description = "Runs the ${v.name} app on this computer (no phone needed), visits every screen and writes one HTML file."
                t.dependsOn(unpack)
                // Robolectric reads the Android version to run from a robolectric.properties beside the runner: the
                // version the app is compiled against. Android 15 and later need Java 21 there; when the build runs
                // on an older Java, a Java 21 already known to Gradle (its toolchains) runs the app instead.
                val want = (appExt.compileSdk ?: 34).coerceIn(23, MAX_SDK)
                if (want > 34 && Runtime.version().feature() < 21) {
                    val j21 = runCatching {
                        project.extensions.getByType(org.gradle.jvm.toolchain.JavaToolchainService::class.java)
                            .launcherFor { it.languageVersion.set(org.gradle.jvm.toolchain.JavaLanguageVersion.of(21)) }.get()
                    }.getOrNull()
                    if (j21 != null) t.javaLauncher.set(j21)
                }
                val sdk = project.provider {
                    val java = t.javaLauncher.orNull?.metadata?.languageVersion?.asInt() ?: Runtime.version().feature()
                    if (java >= 21) want else want.coerceAtMost(34)
                }
                val props = runtimeDir.map { it.file("classes/io/github/rudrasamadhiya/onepeek/runner/robolectric.properties").asFile }
                t.inputs.property("onepeekSdk", sdk)
                t.doFirst {
                    if (sdk.get() < want) it.logger.warn("onepeek: this app is built for Android API $want, which needs Java 21 to run here; " +
                        "running it on API ${sdk.get()}. Install Java 21 for the full app.")
                    props.get().apply { parentFile.mkdirs(); writeText("sdk=" + sdk.get() + "\n") }
                }
                val unit: Callable<FileCollection> = Callable { (project.tasks.getByName("test${cap}UnitTest") as Test).classpath }
                val app = project.files(unit)
                t.testClassesDirs = project.files(runtimeDir.map { it.dir("classes") })
                // The app's own test classpath first; Robolectric and friends only where the app doesn't bring its own.
                t.classpath = project.files(runtimeDir.map { it.dir("classes") }, runtimeDir.map { it.file("onepeek-core.jar") }) + app +
                    project.files(Callable {
                        // Compare by module, from the dependency graph: no files are built or read to work this out.
                        val have = project.configurations.findByName("${v.name}UnitTestRuntimeClasspath")
                            ?.incoming?.resolutionResult?.allComponents
                            ?.mapNotNull { (it.id as? org.gradle.api.artifacts.component.ModuleComponentIdentifier)?.let { m -> "${m.group}:${m.module}" } }
                            ?.toSet() ?: emptySet()
                        robo.resolvedConfiguration.resolvedArtifacts
                            .filter { "${it.moduleVersion.id.group}:${it.moduleVersion.id.name}" !in have }
                            .map { if (it.extension == "aar") classesOf(project, it.file) else it.file }
                    })
                t.useJUnit()
                t.filter.includeTestsMatching(RUNNER)
                t.maxHeapSize = "2g"
                // The image cache sits under java.net's own connection handlers (see ImageCache).
                t.jvmArgs("--add-opens=java.base/java.net=ALL-UNNAMED")
                // Android looks a class up only when code that uses it runs; the JVM's verifier looks up every
                // class a method mentions as it loads. Apps whose libraries mention classes they don't ship
                // (an old support-library callback in a branch never taken) run on a phone but not here.
                t.jvmArgs("-XX:+UnlockDiagnosticVMOptions", "-XX:-BytecodeVerificationRemote")
                // The app's files (its storage, its databases) under build/onepeek, not in the computer's temp folder.
                val tmp = project.layout.buildDirectory.dir("onepeek/tmp").map { it.asFile }
                t.doFirst { tmp.get().mkdirs() }
                t.jvmArgumentProviders.add(CommandLineArgumentProvider { listOf("-Djava.io.tmpdir=" + tmp.get().absolutePath) })
                t.outputs.upToDateWhen { false }
                t.reports.html.required.set(false)
                t.reports.junitXml.required.set(false)
                t.binaryResultsDirectory.set(project.layout.buildDirectory.dir("onepeek/results/${v.name}"))
                t.testLogging { it.showStandardStreams = true; it.showExceptions = true; it.exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL; it.events() }
                // Passed as -D flags from providers, so the task also works with Gradle's configuration cache.
                t.jvmArgumentProviders.add(OnepeekArgs(
                    project.provider { ext.appName.orNull ?: "" },
                    ext.maxScreens.map { it.toString() }, ext.minutes.map { it.toString() }, ext.accent,
                    project.provider { ext.output.orNull?.asFile?.absolutePath ?: "" },
                    project.layout.buildDirectory.dir("onepeek").map { it.asFile.absolutePath },
                    ext.inputs.map { m -> m.entries.joinToString("") { "${it.key}=${it.value}" } },
                    project.providers.gradleProperty("onepeek.debugDir").orElse(""),
                    // The Android version the app is compiled against, up to the newest one Robolectric runs.
                    project.provider { (appExt.compileSdk ?: 34).toString() },
                ))
            }

            project.tasks.register("onepeekRecord$cap", OnepeekTask::class.java) { t ->
                t.group = "onepeek"
                t.description = "Installs the ${v.name} app on the connected phone or emulator, visits every screen and writes one HTML file."
                t.dependsOn("install$cap")
                t.applicationId.set(v.applicationId)
                t.adb.set(ac.sdkComponents.adb.map { it.asFile.absolutePath })
                t.appName.set(appName)
                t.device.set(ext.device)
                t.maxScreens.set(ext.maxScreens)
                t.minutes.set(ext.minutes)
                t.fieldValues.set(ext.inputs)
                t.accent.set(ext.accent)
                t.output.set(output)
            }
        }
    }

    /** "group:name" of a jar in Gradle's cache (.../files-2.1/<group>/<name>/<version>/<hash>/<file>), or null. */
    private fun module(f: File): String? {
        val parts = f.invariantSeparatorsPath.split('/')
        val i = parts.indexOf("files-2.1")
        return if (i >= 0 && parts.size > i + 2) "${parts[i + 1]}:${parts[i + 2]}" else null
    }

    /** The classes inside an Android library (.aar), as a jar. */
    private fun classesOf(project: Project, aar: File): File {
        val out = project.layout.buildDirectory.file("onepeek/aar/${aar.nameWithoutExtension}.jar").get().asFile
        if (!out.isFile) {
            out.parentFile.mkdirs()
            java.util.zip.ZipFile(aar).use { z -> z.getEntry("classes.jar")?.let { e -> z.getInputStream(e).use { i -> out.outputStream().use { i.copyTo(it) } } } }
        }
        return out
    }

    /** A jar carried inside the plugin, written out under build/onepeek/plugin-jars. */
    private fun copyOut(project: Project, name: String): File {
        val f = project.layout.buildDirectory.file("onepeek/plugin-jars/$name").get().asFile
        f.parentFile.mkdirs()
        AndroidWiring::class.java.getResourceAsStream("/onepeek-runtime/$name")!!.use { i -> f.outputStream().use { i.copyTo(it) } }
        return f
    }
}

/** onepeek's settings for the runner, as system properties. Empty values are left out. */
internal class OnepeekArgs(
    @get:Input val name: Provider<String>,
    @get:Input val maxScreens: Provider<String>,
    @get:Input val minutes: Provider<String>,
    @get:Input val accent: Provider<String>,
    @get:Input val out: Provider<String>,
    @get:Input val outDir: Provider<String>,
    @get:Input val inputs: Provider<String>,
    @get:Input val debugDir: Provider<String>,
    @get:Input val sdk: Provider<String>,
) : CommandLineArgumentProvider {
    override fun asArguments(): Iterable<String> = listOf(
        "name" to name, "maxScreens" to maxScreens, "minutes" to minutes, "accent" to accent,
        "out" to out, "outDir" to outDir, "inputs" to inputs, "debugDir" to debugDir, "sdk" to sdk,
    ).mapNotNull { (k, v) -> v.orNull?.takeIf { it.isNotEmpty() }?.let { "-Donepeek.$k=$it" } }
}
