package io.github.rudrasamadhiya.onepeek

import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.TimeUnit

/** What onepeek needs from a phone. [AdbDevice] is the real one; tests use a fake. */
interface Device {
    /** The screen's element tree as `uiautomator dump` XML. */
    fun dump(): String
    /** A PNG of the screen. */
    fun screenshot(): ByteArray
    fun tap(x: Int, y: Int)
    /** Press at x1,y1, move to x2,y2 and let go. False when the device can't. */
    fun drag(x1: Int, y1: Int, x2: Int, y2: Int): Boolean = false
    fun back()
    fun type(text: String)
    fun launch(pkg: String)
    fun stop(pkg: String)
    /** "com.app/.MainActivity", or null when unknown. */
    fun activity(): String?
    fun keyboardShown(): Boolean
    /** Turn system animations off for a steadier crawl; returns a function that restores them. */
    fun quietAnimations(): () -> Unit = {}
    fun pause(ms: Long) = Thread.sleep(ms)
    /** The screen rebuilt from its parts, for devices that can lay it out themselves; null when they can't. */
    fun page(): Page? = null
}

class OnepeekException(message: String) : RuntimeException(message)

/** A phone or emulator reached through adb. */
class AdbDevice(private val adb: String, val serial: String) : Device {

    override fun dump(): String {
        repeat(3) {
            val out = String(run("exec-out", "uiautomator", "dump", "/dev/tty"), Charsets.UTF_8)
            if (out.contains("<hierarchy")) return out
            // Some phones can't write to /dev/tty: go through a file.
            run("shell", "uiautomator", "dump", "/sdcard/onepeek-ui.xml")
            val viaFile = String(run("exec-out", "cat", "/sdcard/onepeek-ui.xml"), Charsets.UTF_8)
            if (viaFile.contains("<hierarchy")) return viaFile
            pause(400)
        }
        return ""
    }

    override fun screenshot(): ByteArray = run("exec-out", "screencap", "-p")
    override fun tap(x: Int, y: Int) { run("shell", "input", "tap", "$x", "$y") }
    override fun drag(x1: Int, y1: Int, x2: Int, y2: Int): Boolean { run("shell", "input", "swipe", "$x1", "$y1", "$x2", "$y2", "600"); return true }
    override fun back() { run("shell", "input", "keyevent", "4") }
    override fun type(text: String) { run("shell", "input", "text", escapeInput(text)) }
    override fun launch(pkg: String) { run("shell", "monkey", "-p", pkg, "-c", "android.intent.category.LAUNCHER", "1") }
    override fun stop(pkg: String) { run("shell", "am", "force-stop", pkg) }

    override fun activity(): String? {
        val out = String(run("shell", "dumpsys", "activity", "activities"), Charsets.UTF_8)
        val m = Regex("""(?:topResumedActivity|mResumedActivity|ResumedActivity)\S*\s*[:=].*?\s([\w.]+/[\w.$]+)""").find(out)
        return m?.groupValues?.get(1)
    }

    override fun keyboardShown(): Boolean =
        String(run("shell", "dumpsys", "input_method"), Charsets.UTF_8).contains("mInputShown=true")

    override fun quietAnimations(): () -> Unit {
        val keys = listOf("window_animation_scale", "transition_animation_scale", "animator_duration_scale")
        val before = keys.associateWith { String(run("shell", "settings", "get", "global", it)).trim() }
        keys.forEach { run("shell", "settings", "put", "global", it, "0") }
        return {
            before.forEach { (k, v) ->
                if (v.isBlank() || v == "null") run("shell", "settings", "delete", "global", k)
                else run("shell", "settings", "put", "global", k, v)
            }
        }
    }

    fun installed(pkg: String) = String(run("shell", "pm", "path", pkg)).contains("package:")
    fun install(apk: File) {
        val out = String(run("install", "-r", "-t", apk.absolutePath, timeoutSec = 300))
        if (!out.contains("Success")) throw OnepeekException("Couldn't install ${apk.name}: ${out.trim().lines().lastOrNull() ?: "no answer from adb"}")
    }

    private fun run(vararg args: String, timeoutSec: Long = 40): ByteArray {
        val p = ProcessBuilder(listOf(adb, "-s", serial) + args).redirectErrorStream(false).start()
        val out = ByteArrayOutputStream()
        val reader = Thread { p.inputStream.copyTo(out) }.apply { isDaemon = true; start() }
        Thread { p.errorStream.readBytes() }.apply { isDaemon = true; start() }
        if (!p.waitFor(timeoutSec, TimeUnit.SECONDS)) { p.destroyForcibly(); throw OnepeekException("adb ${args.joinToString(" ")} took longer than ${timeoutSec}s") }
        reader.join(5000)
        return out.toByteArray()
    }

    companion object {
        /** Characters the device shell would read as syntax. */
        fun escapeInput(text: String): String = buildString {
            for (c in text) when (c) {
                ' ' -> append("%s")
                '\\', '\'', '"', '(', ')', '&', '<', '>', ';', '|', '*', '~', '$', '`', '#', '?', '!', '[', ']', '{', '}' -> append('\\').append(c)
                else -> append(c)
            }
        }

        /** Find adb: ANDROID_HOME / ANDROID_SDK_ROOT, the usual install folders, then PATH. */
        fun findAdb(sdkDir: File? = null): String {
            val exe = if (System.getProperty("os.name").lowercase().contains("win")) "adb.exe" else "adb"
            val home = System.getProperty("user.home")
            val dirs = listOfNotNull(
                sdkDir, System.getenv("ANDROID_HOME")?.let(::File), System.getenv("ANDROID_SDK_ROOT")?.let(::File),
                System.getenv("LOCALAPPDATA")?.let { File(it, "Android/Sdk") }, File(home, "AppData/Local/Android/Sdk"),
                File(home, "Library/Android/sdk"), File(home, "Android/Sdk"),
            )
            for (d in dirs) File(d, "platform-tools/$exe").takeIf { it.isFile }?.let { return it.absolutePath }
            (System.getenv("PATH") ?: System.getenv("Path") ?: "").split(File.pathSeparator).filter { it.isNotBlank() }
                .map { File(it.trim().trim('"'), exe) }.firstOrNull { it.isFile }?.let { return it.absolutePath }
            return exe
        }

        /** Connected devices that are ready ("device" state). */
        fun devices(adb: String): List<String> {
            val p = try { ProcessBuilder(adb, "devices").redirectErrorStream(true).start() } catch (e: Exception) {
                throw OnepeekException("Couldn't run adb ($adb): ${e.message}. Install the Android SDK platform-tools, set ANDROID_HOME, or pass --adb <path to adb>.")
            }
            val out = p.inputStream.bufferedReader().readText()
            p.waitFor(20, TimeUnit.SECONDS)
            return out.lines().drop(1).map { it.trim().split(Regex("\\s+")) }.filter { it.size >= 2 && it[1] == "device" }.map { it[0] }
        }

        /** Pick the phone: the one asked for, or the only one connected. */
        fun connect(adb: String, serial: String? = null): AdbDevice {
            val all = devices(adb)
            if (serial != null) {
                if (serial !in all) throw OnepeekException("No device \"$serial\" is connected. Connected: ${all.ifEmpty { listOf("none") }.joinToString()}")
                return AdbDevice(adb, serial)
            }
            return when (all.size) {
                0 -> throw OnepeekException("No phone or emulator is connected. Plug in a phone with USB debugging on, or start an emulator, then run this again.")
                1 -> AdbDevice(adb, all[0])
                else -> throw OnepeekException("${all.size} devices are connected (${all.joinToString()}). Pick one with --device <serial>.")
            }
        }
    }
}
