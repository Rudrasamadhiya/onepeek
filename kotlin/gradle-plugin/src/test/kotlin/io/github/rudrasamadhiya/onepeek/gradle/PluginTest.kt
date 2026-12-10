package io.github.rudrasamadhiya.onepeek.gradle

import org.gradle.testkit.runner.GradleRunner
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertTrue

class PluginTest {
    @Test fun `outside an Android app module it explains where to apply it`() {
        val dir = Files.createTempDirectory("onepeek-plugin").toFile()
        try {
            File(dir, "settings.gradle.kts").writeText("rootProject.name = \"plain\"")
            File(dir, "build.gradle.kts").writeText("plugins { id(\"io.github.rudrasamadhiya.onepeek\") }")
            val r = GradleRunner.create().withProjectDir(dir).withPluginClasspath().withArguments("onepeek", "--stacktrace").buildAndFail()
            assertTrue(r.output.contains("onepeek works in an Android app module"), r.output)
            val tasks = GradleRunner.create().withProjectDir(dir).withPluginClasspath().withArguments("tasks", "--group", "onepeek").build()
            assertTrue(tasks.output.contains("onepeek - Runs the app on this computer") && tasks.output.contains("onepeekRecord - "), tasks.output)
        } finally {
            dir.deleteRecursively()
        }
    }

    /** A throwaway Android app (no device needed): the variant tasks appear and install first. */
    @Test fun `in an Android app module it adds a task per variant`() {
        val sdk = listOfNotNull(System.getenv("ANDROID_HOME"), System.getenv("LOCALAPPDATA")?.let { "$it/Android/Sdk" })
            .map(::File).firstOrNull { File(it, "platforms").isDirectory } ?: return println("skipped: no Android SDK")
        val dir = Files.createTempDirectory("onepeek-android").toFile()
        try {
            File(dir, "settings.gradle.kts").writeText("""
                pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
                dependencyResolutionManagement { repositories { google(); mavenCentral() } }
                rootProject.name = "fixture"
            """.trimIndent())
            File(dir, "local.properties").writeText("sdk.dir=" + sdk.absolutePath.replace("\\", "/"))
            File(dir, "build.gradle.kts").writeText("""
                plugins { id("com.android.application"); id("io.github.rudrasamadhiya.onepeek") }
                android { namespace = "dev.onepeek.fixture"; compileSdk = 35; defaultConfig { applicationId = "dev.onepeek.fixture"; minSdk = 24 } }
                onepeek { appName.set("Fixture") }
            """.trimIndent())
            File(dir, "src/main").mkdirs()
            File(dir, "src/main/AndroidManifest.xml").writeText("<manifest xmlns:android=\"http://schemas.android.com/apk/res/android\"><application/></manifest>")
            // No phone: builds the app and its unit-test classpath, never installs.
            val r = GradleRunner.create().withProjectDir(dir).withPluginClasspath().withArguments("onepeek", "--dry-run").build()
            assertTrue(r.output.contains(":onepeekDebug SKIPPED") && r.output.contains(":onepeekRuntime SKIPPED"), r.output)
            assertTrue(!r.output.contains(":installDebug"), r.output)
            // Recording installs on the phone first.
            val rec = GradleRunner.create().withProjectDir(dir).withPluginClasspath().withArguments("onepeekRecord", "--dry-run").build()
            assertTrue(rec.output.contains(":installDebug SKIPPED") && rec.output.contains(":onepeekRecordDebug SKIPPED"), rec.output)
            val t = GradleRunner.create().withProjectDir(dir).withPluginClasspath().withArguments("tasks", "--group", "onepeek").build()
            assertTrue(t.output.contains("onepeekRelease") && t.output.contains("onepeekRecordRelease"), t.output)
        } finally {
            dir.deleteRecursively()
        }
    }
}
