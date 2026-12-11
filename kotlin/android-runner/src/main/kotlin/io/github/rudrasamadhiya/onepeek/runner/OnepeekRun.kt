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
@Config(qualifiers = "w390dp-h844dp-xhdpi")
class OnepeekRun {
    /**
     * The app runs on this computer, so a file browser in it can walk up out of its storage into the
     * computer's own folders. These are the names that give that away: what sits at the top of each drive
     * and in the home folder, leaving out the folder names a phone has as well.
     */
    private fun hostNames(): Set<String> = runCatching {
        val phone = setOf("Music", "Podcasts", "Ringtones", "Alarms", "Notifications", "Pictures", "Movies", "Download",
            "Downloads", "DCIM", "Documents", "Audiobooks", "Recordings", "Screenshots", "Android", "Videos")
        val tops = File.listRoots().toList() + listOfNotNull(System.getProperty("user.home")?.let(::File))
        tops.flatMap { it.list()?.toList().orEmpty() }.filter { it.length >= 3 && it !in phone }.toSet()
    }.getOrDefault(emptySet())

    /** Where this computer's paths would show in the app's text, and what a phone would show there instead. */
    private fun hostPaths(): List<Pair<String, String>> = runCatching {
        fun canon(p: String?) = p?.let { runCatching { File(it).canonicalPath }.getOrNull() }
        listOfNotNull(
            canon(System.getProperty("java.io.tmpdir"))?.let { it to "/data" },
            canon(prop("outDir"))?.let { it to "/data" },
            canon(System.getProperty("user.dir"))?.let { it to "/data" },
            canon(System.getProperty("user.home"))?.let { it to "/sdcard" },
        ) + File.listRoots().map { it.path to "/" }
    }.getOrDefault(emptyList())

    private fun prop(k: String) = System.getProperty("onepeek.$k")?.takeIf { it.isNotBlank() }

    @Test fun crawl() {
        // The app runs here on a JVM, whose default user agent ("Java/17") some image hosts refuse. On a
        // phone the same requests go out as Android's; send that, so the app's pictures load as they do there.
        if (System.getProperty("http.agent").isNullOrBlank() || System.getProperty("http.agent").startsWith("Java"))
            System.setProperty("http.agent", "Dalvik/2.1.0 (Linux; U; Android 14)")
        // Each picture the app downloads is fetched once, then kept for the rest of this run and the next ones.
        prop("outDir")?.let { runCatching { ImageCache.install(java.io.File(it, "image-cache")) }.onFailure(::debugNote) }
        // Phone storage, as every phone has: an app asking about it (where to keep its files) gets an answer.
        prop("outDir")?.let { out ->
            runCatching {
                val dir = java.io.File(out, "storage").apply { mkdirs() }
                val sm = RuntimeEnvironment.getApplication().getSystemService(android.os.storage.StorageManager::class.java)
                val shadow = org.robolectric.shadow.api.Shadow.extract<org.robolectric.shadows.ShadowStorageManager>(sm)
                shadow.addStorageVolume(
                    org.robolectric.shadows.StorageVolumeBuilder("emulated;0", dir, "Internal storage", android.os.Process.myUserHandle(), "mounted")
                        .setIsPrimary(true).setIsEmulated(true).build()
                )
                org.robolectric.shadows.ShadowEnvironment.addExternalDir("emulated")
                if (prop("debugDir") != null) System.err.println("onepeek storage: " +
                    runCatching { android.os.Environment.isExternalStorageManager() }.fold({ "manager=$it" }, { "manager check failed: $it" }))
            }.onFailure(::debugNote)
        }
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
            hostNames = hostNames(), hostPaths = hostPaths(),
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

