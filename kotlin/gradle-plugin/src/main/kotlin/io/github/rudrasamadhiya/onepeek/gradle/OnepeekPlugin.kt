package io.github.rudrasamadhiya.onepeek.gradle

import io.github.rudrasamadhiya.onepeek.AdbDevice
import io.github.rudrasamadhiya.onepeek.Crawler
import io.github.rudrasamadhiya.onepeek.OnepeekException
import io.github.rudrasamadhiya.onepeek.Options
import io.github.rudrasamadhiya.onepeek.Packer
import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.provider.MapProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.Internal
import org.gradle.api.tasks.Optional
import org.gradle.api.tasks.TaskAction
import org.gradle.api.tasks.UntrackedTask

/**
 * ```
 * plugins { id("io.github.rudrasamadhiya.onepeek") version "0.1.0" }
 * ```
 * then `./gradlew onepeek` runs the debug app on this computer (no phone, no emulator), visits every
 * screen and writes build/onepeek/<app>.html. `./gradlew onepeekRecord` does the same on a connected phone.
 */
abstract class OnepeekExtension {
    /** Name shown in the file. Default: the app's last package segment. */
    abstract val appName: Property<String>
    /** Which phone, when several are connected (adb serial). */
    abstract val device: Property<String>
    abstract val maxScreens: Property<Int>
    abstract val minutes: Property<Int>
    /** Text typed into empty fields whose hint, label or id contains the key. */
    abstract val inputs: MapProperty<String, String>
    abstract val accent: Property<String>
    /** Which build variant `./gradlew onepeek` uses. Default "debug". */
    abstract val variant: Property<String>
    abstract val output: RegularFileProperty
}

class OnepeekPlugin : Plugin<Project> {
    override fun apply(project: Project) {
        val ext = project.extensions.create("onepeek", OnepeekExtension::class.java)
        ext.maxScreens.convention(60)
        ext.minutes.convention(15)
        ext.accent.convention("#6d5cff")
        ext.variant.convention("debug")
        var found = false
        project.plugins.withId("com.android.application") {
            found = true
            // Android classes load only here, so the plugin can be applied anywhere without them.
            AndroidWiring.wire(project, ext)
        }
        fun umbrella(name: String, prefix: String, what: String) = project.tasks.register(name) { t ->
            t.group = "onepeek"
            t.description = what
            t.dependsOn(project.provider {
                if (!found) return@provider emptyList<String>()
                val want = prefix + ext.variant.get().replaceFirstChar { it.uppercase() }
                // An app with product flavors has no plain "debug": take the first flavor's (fossDebug, freeDebug…).
                val names = project.tasks.names
                // The everyday build first (default, prod, full…), not a test or internal one that sorts first.
                val main = Regex("(?i)default|prod|full|standard|release|store|play|main|normal")
                val test = Regex("(?i)test|mock|demo|dev|internal|staging|debugonly|qa")
                val flavored = names.filter { it.startsWith(prefix) && it.endsWith(want.removePrefix(prefix)) && it.length > want.length && it[prefix.length].isUpperCase() && (prefix == "onepeekRecord" || !it.startsWith("onepeekRecord")) }
                fun flavor(t: String) = t.removePrefix(prefix).removeSuffix(want.removePrefix(prefix))
                listOf(if (want in names) want else flavored.sortedWith(compareBy({ if (main.containsMatchIn(flavor(it))) 0 else if (test.containsMatchIn(flavor(it))) 2 else 1 }, { it })).firstOrNull() ?: want)
            })
            t.doFirst { if (!found) throw GradleException("onepeek works in an Android app module (com.android.application). Apply it in app/build.gradle.kts.") }
        }
        umbrella("onepeek", "onepeek", "Runs the app on this computer (no phone needed), visits every screen and writes one HTML file anyone can tap through.")
        umbrella("onepeekRecord", "onepeekRecord", "Same, on a connected phone or emulator: real data, real login.")
    }

    companion object {
        fun slug(s: String) = s.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifBlank { "app" }
    }
}

@UntrackedTask(because = "It reads a live phone; there's nothing to cache.")
/** onepeekRecord<Variant>: the app on a phone or emulator, through adb. */
abstract class OnepeekTask : DefaultTask() {
    @get:Input abstract val applicationId: Property<String>
    @get:Input abstract val adb: Property<String>
    @get:Input abstract val appName: Property<String>
    @get:Input @get:Optional abstract val device: Property<String>
    @get:Input abstract val maxScreens: Property<Int>
    @get:Input abstract val minutes: Property<Int>
    @get:Input abstract val fieldValues: MapProperty<String, String>
    @get:Input abstract val accent: Property<String>
    @get:Internal abstract val output: RegularFileProperty

    @TaskAction
    fun run() {
        try {
            val dev = AdbDevice.connect(adb.get(), device.orNull)
            val opts = Options(
                pkg = applicationId.get(), name = appName.get(), maxScreens = maxScreens.get(), timeLimitSec = minutes.get() * 60,
                inputs = LinkedHashMap(Options.DEFAULT_INPUTS).apply { putAll(fieldValues.get().mapKeys { it.key.lowercase() }) },
                log = { logger.lifecycle(it) },
            )
            logger.lifecycle("Crawling ${opts.pkg} on ${dev.serial}. Leave the phone alone until it's done.")
            val r = Crawler(dev, opts).run()
            val sum = Packer.pack(r, output.get().asFile, accent.get())
            r.warnings.forEach { logger.warn("Warning: $it") }
            logger.lifecycle("Done: ${sum.file}  ${"%.1f".format(sum.bytes / 1048576.0)} MB, ${sum.screens} screens, ${sum.connections} connections")
        } catch (e: OnepeekException) {
            throw GradleException(e.message ?: "onepeek failed", e)
        }
    }
}
