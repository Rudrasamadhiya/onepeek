package io.github.rudrasamadhiya.onepeek.runner

import io.github.rudrasamadhiya.onepeek.Crawler
import io.github.rudrasamadhiya.onepeek.OnepeekException
import io.github.rudrasamadhiya.onepeek.Options
import io.github.rudrasamadhiya.onepeek.Packer
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * `./gradlew onepeek` runs this inside the app's unit-test JVM: the app, on Robolectric, on this computer.
 * Settings come in as system properties from the Gradle task.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w390dp-h844dp-xhdpi")
class OnepeekRun {
    private fun prop(k: String) = System.getProperty("onepeek.$k")?.takeIf { it.isNotBlank() }

    @Test fun crawl() {
        // The app runs here on a JVM, whose default user agent ("Java/17") some image hosts refuse. On a
        // phone the same requests go out as Android's; send that, so the app's pictures load as they do there.
        if (System.getProperty("http.agent").isNullOrBlank() || System.getProperty("http.agent").startsWith("Java"))
            System.setProperty("http.agent", "Dalvik/2.1.0 (Linux; U; Android 14)")
        // Each picture the app downloads is fetched once, then kept for the rest of this run and the next ones.
        prop("outDir")?.let { runCatching { ImageCache.install(java.io.File(it, "image-cache")) }.onFailure(::debugNote) }
        // -Ponepeek.debugDir: the app's own log too (why an image or a screen didn't load).
        if (prop("debugDir") != null) org.robolectric.shadows.ShadowLog.stream = System.err
        val app = RuntimeEnvironment.getApplication()
        val pkg = app.packageName
        val label = runCatching { app.applicationInfo.loadLabel(app.packageManager).toString() }.getOrNull()?.takeIf { it.isNotBlank() && it != pkg }
        val inputs = LinkedHashMap(Options.DEFAULT_INPUTS)
        prop("inputs")?.split('\u001F')?.forEach { kv -> kv.split('=', limit = 2).takeIf { it.size == 2 }?.let { inputs[it[0].lowercase()] = it[1] } }
        val o = Options(
            pkg = pkg, name = prop("name") ?: label ?: Options(pkg).name,
            maxScreens = prop("maxScreens")?.toIntOrNull() ?: 60, timeLimitSec = (prop("minutes")?.toIntOrNull() ?: 15) * 60,
            inputs = inputs, quietAnimations = false, log = { println(it) },
        )
        val started = System.currentTimeMillis()
        val r = try { Crawler(RoboDevice(), o).run() } catch (e: OnepeekException) { System.err.println("onepeek: ${e.message}"); throw e }
        r.warnings.forEach { println("Warning: $it") }
        val slug = o.name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifBlank { "app" }
        val out = prop("out")?.let(::File) ?: File(prop("outDir") ?: "build/onepeek", "$slug.html")
        val s = Packer.pack(r, out, accent = prop("accent") ?: "#6d5cff")
        println("onepeek: ${s.screens} screens, ${s.connections} connections in ${(System.currentTimeMillis() - started) / 1000}s")
        println("onepeek: wrote ${s.file.absolutePath} (${s.bytes / 1024} KB)")
    }
}
