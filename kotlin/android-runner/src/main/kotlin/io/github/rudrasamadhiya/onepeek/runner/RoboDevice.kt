package io.github.rudrasamadhiya.onepeek.runner

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.os.SystemClock
import android.text.method.PasswordTransformationMethod
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.Checkable
import android.widget.EditText
import android.widget.TextView
import io.github.rudrasamadhiya.onepeek.Device
import io.github.rudrasamadhiya.onepeek.Page
import io.github.rudrasamadhiya.onepeek.Parts
import io.github.rudrasamadhiya.onepeek.Rect
import io.github.rudrasamadhiya.onepeek.UiDump
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import java.io.ByteArrayOutputStream
import java.time.Duration

/**
 * The app running inside Robolectric on this computer: no phone, no emulator.
 * It speaks the same language as a phone (uiautomator XML, PNGs, taps), so the crawler doesn't know the difference.
 */
private const val PUMP_BUDGET_NS = 300_000_000L
private val WORKER =Regex("""DefaultDispatcher-worker|arch_disk_io|AsyncTask|ModernAsyncTask|pool-\d+-thread|OkHttp|Rx\w*Scheduler|RxComputation|WM\.task|androidx\.work|Room|Coil|Glide|kotlinx\.coroutines""")

class RoboDevice : Device {
    private val app get() = RuntimeEnvironment.getApplication()
    private val stack = ArrayList<ActivityController<out Activity>>()
    private var outside: String? = null
    private var lastTap: Pair<Int, Int>? = null
    private val top: Activity? get() = stack.lastOrNull()?.get()
    private val compose: ComposeTree? = ComposeTree.ifAvailable()

    /**
     * Run the app's clock forward and let it settle. The main thread's time is simulated and free, but
     * background work (databases, coroutines on Dispatchers.IO, network) runs on real threads in real time:
     * give it real time too, in slices, so its results reach the screen before onepeek reads it.
     */
    private fun idle(ms: Long = 0) {
        var left = ms.coerceAtLeast(16)
        while (left > 0) {
            val step = minOf(left, 50L)
            pump(step)
            Thread.sleep(15)
            left -= step
        }
        pump(0)
        // Then wait (up to 3 s of real time) while the app's background workers are busy, running the
        // main thread as their results arrive, so a screen isn't read while its content is still loading.
        for (i in 0 until 60) {
            if (!backgroundBusy()) break
            Thread.sleep(50)
            pump(50)
        }
        pump(0)
        followStarts()
        while (stack.isNotEmpty() && stack[stack.size - 1].get().isFinishing) {
            val c = stack.removeAt(stack.size - 1)
            runCatching { c.pause().stop().destroy() }
        }
    }

    /**
     * Run the main thread's queued work up to [ms] of app time from now, one message at a time, then move
     * the clock there. Unlike Robolectric's idle(), it gives up after a moment of real time: some screens
     * keep posting new work for the same instant forever (a coroutine that never waits), and reading the
     * screen must not wait for that to stop.
     */
    private fun pump(ms: Long) {
        val looper = shadowOf(Looper.getMainLooper())
        val target = SystemClock.uptimeMillis() + ms
        val deadline = System.nanoTime() + PUMP_BUDGET_NS
        while (System.nanoTime() < deadline) {
            val next = looper.nextScheduledTaskTime.toMillis() // 0 when nothing is queued
            if ((next <= 0 && looper.isIdle) || next > target) break
            looper.runOneTask()
        }
        if (SystemClock.uptimeMillis() < target) org.robolectric.shadows.ShadowSystemClock.advanceBy(Duration.ofMillis(target - SystemClock.uptimeMillis()))
    }

    /** Is any of the usual background worker threads running right now (not parked waiting for work)? */
    private fun backgroundBusy(): Boolean = Thread.getAllStackTraces().any { (t, stack) ->
        t !== Thread.currentThread() && t.state == Thread.State.RUNNABLE && WORKER.containsMatchIn(t.name) &&
            stack.none { f -> f.className.startsWith("sun.nio") || f.className.startsWith("java.net") || f.methodName.contains("socketRead") }
    }

    /** Robolectric doesn't start activities by itself: start the app's own, and mark the rest as outside the app. */
    private fun followStarts() {
        val a = top ?: return
        val next: Intent = shadowOf(a).nextStartedActivity ?: shadowOf(app).nextStartedActivity ?: return
        // A permission prompt: the permissions were granted at launch, so there's nothing to show.
        if (next.action == "android.content.pm.action.REQUEST_PERMISSIONS") return
        val cn = next.resolveActivity(app.packageManager)
        if (cn != null && cn.packageName == app.packageName) {
            @Suppress("UNCHECKED_CAST")
            val cls = Class.forName(cn.className) as Class<Activity>
            stack += Robolectric.buildActivity(cls, next).setup()
        } else {
            outside = next.`package` ?: cn?.packageName ?: when (next.data?.scheme) {
                "http", "https" -> "com.android.chrome"
                "tel" -> "com.android.dialer"
                "mailto" -> "com.google.android.gm"
                "geo" -> "com.google.android.apps.maps"
                else -> "another.app"
            }
        }
    }

    override fun launch(pkg: String) {
        grantPermissions()
        val intent = app.packageManager.getLaunchIntentForPackage(app.packageName)
            ?: throw IllegalStateException("${app.packageName} has no launcher activity in its manifest.")
        @Suppress("UNCHECKED_CAST")
        val cls = Class.forName(intent.component!!.className) as Class<Activity>
        stack += Robolectric.buildActivity(cls, intent).setup()
        idle(800)
    }

    /** Like a tester tapping "Allow" on every prompt: grant what the app's manifest asks for. */
    private fun grantPermissions() {
        val wanted = runCatching {
            @Suppress("DEPRECATION")
            app.packageManager.getPackageInfo(app.packageName, android.content.pm.PackageManager.GET_PERMISSIONS).requestedPermissions
        }.getOrNull() ?: return
        runCatching { shadowOf(app).grantPermissions(*wanted) }
    }

    override fun stop(pkg: String) {
        while (stack.isNotEmpty()) {
            val c = stack.removeAt(stack.size - 1)
            runCatching { c.pause().stop().destroy() }
        }
        outside = null
        idle()
    }

    override fun back() {
        if (outside != null) { outside = null; return }
        @Suppress("DEPRECATION")
        top?.onBackPressed()
        idle(500)
    }

    override fun pause(ms: Long) = idle(ms)
    override fun activity(): String? = outside?.let { "$it/.Main" } ?: top?.let { "${app.packageName}/${it.javaClass.name}" }
    override fun keyboardShown() = false

    override fun tap(x: Int, y: Int) {
        val root = top?.window?.decorView ?: return
        lastTap = x to y
        val t = SystemClock.uptimeMillis()
        val down = MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x.toFloat(), y.toFloat(), 0)
        root.dispatchTouchEvent(down)
        idle(50)
        val up = MotionEvent.obtain(t, t + 50, MotionEvent.ACTION_UP, x.toFloat(), y.toFloat(), 0)
        root.dispatchTouchEvent(up)
        down.recycle(); up.recycle()
        idle(100)
    }

    override fun type(text: String) {
        val root = top?.window?.decorView ?: return
        (root.findFocus() as? EditText)?.let { it.setText(text); idle(100); return }
        val (x, y) = lastTap ?: return
        if (compose?.setText(root, x, y, text) == true) idle(100)
    }

    override fun screenshot(): ByteArray {
        repeat(20) { idle(100) } // let screen transitions and ripples finish
        val v = top?.window?.decorView ?: return ByteArray(0)
        val bmp = Bitmap.createBitmap(v.width.coerceAtLeast(1), v.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        v.draw(Canvas(bmp))
        return ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
    }

    // ── the screen rebuilt from its parts ──
    /**
     * Lays the window out very tall for a moment, so the screen's main scrolling area (a Compose list or
     * column, a RecyclerView, a ScrollView…) draws all of its content at once, then captures that content
     * and every element in it. The fixed bars come from the normal screenshot.
     */
    override fun page(): Page? {
        if (outside != null) return null
        val decor = top?.window?.decorView ?: return null
        val w = decor.width; val h = decor.height
        if (w <= 0 || h <= 0) return null
        val normal = UiDump.parse(dump()) ?: return null
        val shown = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { decor.draw(Canvas(it)) }
        val main = scrollAreas(decor).filter { it.first.w > w * 0.5 && it.first.h > h * 0.25 }.maxByOrNull { it.first.area }
        if (main == null) {
            val s = Scene(shown, false, 0, h, null, w)
            val layers = runCatching { views.walk(decor, s, false); s.out }.getOrDefault(emptyList())
            return Page(h, h, 0, null, Parts.of(normal, null, h, h, 0), layers, -1)
        }
        val sc = main.first
        val fixed = Scene(shown, false, 0, h, main.second, w)
        val fixedOk = runCatching { views.walk(decor, fixed, false) }.isSuccess
        val footer = h - sc.b
        val tallH = (h * 8).coerceAtMost(16000)
        val spec = { size: Int -> View.MeasureSpec.makeMeasureSpec(size, View.MeasureSpec.EXACTLY) }
        try {
            decor.measure(spec(w), spec(tallH))
            decor.layout(0, 0, w, tallH)
            val tall = UiDump.parse(dump()) ?: return Page(h, h, 0, null, Parts.of(normal, null, h, h, 0))
            // Where the content ends: the lowest element inside the scrolling area, leaving out the
            // containers stretched to the tall window and the bars pinned to its bottom.
            val stretched = tallH - footer - 2
            val end = tall.all().filter { n ->
                val b = n.bounds
                b.t >= sc.t && b.l >= sc.l - 2 && b.r <= sc.r + 2 && b.b < stretched && b.h > 0 &&
                    (n.text.isNotBlank() || n.desc.isNotBlank() || n.clickable || n.editable || n.checkable || n.cls.endsWith("ImageView"))
            }.maxOfOrNull { it.bounds.b } ?: sc.b
            val contentH = (end - sc.t + (h * 0.03).toInt()).coerceIn(sc.h, tallH - sc.t - footer)
            val bmp = Bitmap.createBitmap(w, tallH, Bitmap.Config.ARGB_8888)
            decor.draw(Canvas(bmp))
            val parts = Parts.of(normal, tall, sc.t, sc.b, contentH)
            val inner = Scene(bmp, true, sc.t, contentH, main.second, w)
            if (fixedOk && runCatching { views.walk(decor, inner, false) }.isSuccess && fixed.scrollAt >= 0) {
                return Page(sc.t, sc.b, contentH, null, parts, fixed.out + inner.out, fixed.scrollAt)
            }
            val crop = Bitmap.createBitmap(bmp, 0, sc.t, w, contentH)
            val png = ByteArrayOutputStream().also { crop.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
            return Page(sc.t, sc.b, contentH, png, parts)
        } finally {
            decor.measure(spec(w), spec(h))
            decor.layout(0, 0, w, h)
            pump(0)
        }
    }

    private val views = ViewLayers(compose)

    /** The areas that scroll vertically and overflow, with the view or Compose node that scrolls. */
    private fun scrollAreas(decor: View): List<Pair<Rect, Any>> {
        val out = ArrayList<Pair<Rect, Any>>()
        compose?.let { c ->
            fun roots(v: View) { if (!v.isShown) return; if (c.isComposeRoot(v)) out += c.scrollNodes(v, true) else if (v is ViewGroup) for (i in 0 until v.childCount) roots(v.getChildAt(i)) }
            roots(decor)
        }
        fun walk(v: View) {
            if (!v.isShown) return
            if (compose?.isComposeRoot(v) == true) return
            if (v.canScrollVertically(1) || v.canScrollVertically(-1)) {
                val loc = IntArray(2).also { v.getLocationInWindow(it) }
                out += Rect(loc[0], loc[1], loc[0] + v.width, loc[1] + v.height) to v
            }
            if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i))
        }
        walk(decor)
        return out
    }

    /** Something that switches on and off: switches, checkboxes, radio buttons, and buttons made checkable.
     *  (Material buttons are Checkable without being checkable, so ask them.) */
    private fun toggles(v: View): Boolean = when (v) {
        is android.widget.CompoundButton, is android.widget.CheckedTextView -> true
        is Checkable -> runCatching { v.javaClass.getMethod("isCheckable").invoke(v) == true }.getOrDefault(false)
        else -> false
    }

    // ── the screen as uiautomator XML ──
    override fun dump(): String {
        val sb = StringBuilder("<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation=\"0\">")
        val o = outside
        if (o != null) sb.append(Xml.node(cls = "android.widget.FrameLayout", pkg = o, bounds = "[0,0][1080,1920]", text = "outside")).append("</node>")
        else top?.window?.decorView?.let { view(it, sb) }
        val xml = sb.append("</hierarchy>").toString()
        debugDir?.let { dir -> java.io.File(dir, "dump-${"%04d".format(++dumps)}.xml").writeText(xml) }
        return xml
    }

    /** -Ponepeek.debugDir=<folder>: keep every screen read, to see what onepeek saw. */
    private val debugDir = System.getProperty("onepeek.debugDir")?.let { java.io.File(it).apply { mkdirs() } }
    private var dumps = 0

    private fun view(v: View, sb: StringBuilder) {
        if (!v.isShown) return
        val loc = IntArray(2).also { v.getLocationInWindow(it) }
        val res = if (v.id != View.NO_ID) runCatching { v.resources.getResourceName(v.id) }.getOrDefault("") else ""
        val tv = v as? TextView
        sb.append(Xml.node(
            cls = v.accessibilityClassName?.toString() ?: v.javaClass.name, res = res, pkg = app.packageName,
            text = tv?.text?.toString() ?: "", hint = tv?.hint?.toString() ?: "", desc = v.contentDescription?.toString() ?: "",
            clickable = v.isClickable, enabled = v.isEnabled, checkable = toggles(v), checked = toggles(v) && (v as Checkable).isChecked,
            scrollable = v.canScrollVertically(1) || v.canScrollVertically(-1) || v.canScrollHorizontally(1) || v.canScrollHorizontally(-1),
            password = tv != null && tv.transformationMethod is PasswordTransformationMethod,
            bounds = "[${loc[0]},${loc[1]}][${loc[0] + v.width},${loc[1] + v.height}]",
        ))
        if (compose?.isComposeRoot(v) == true) compose.dump(v, app.packageName, sb)
        else if (v is ViewGroup) for (i in 0 until v.childCount) view(v.getChildAt(i), sb)
        sb.append("</node>")
    }
}

internal object Xml {
    fun node(cls: String, res: String = "", text: String = "", hint: String = "", desc: String = "", pkg: String,
             clickable: Boolean = false, enabled: Boolean = true, scrollable: Boolean = false, checkable: Boolean = false,
             password: Boolean = false, bounds: String, checked: Boolean = false) =
        "<node class=\"${esc(cls)}\" resource-id=\"${esc(res)}\" text=\"${esc(text)}\" hint=\"${esc(hint)}\" content-desc=\"${esc(desc)}\" " +
            "package=\"${esc(pkg)}\" clickable=\"$clickable\" enabled=\"$enabled\" scrollable=\"$scrollable\" checkable=\"$checkable\" " +
            "checked=\"$checked\" password=\"$password\" bounds=\"$bounds\">"

    private fun esc(s: String) = s.replace("&", "&amp;").replace("\"", "&quot;").replace("<", "&lt;").replace(">", "&gt;")
        .filter { it == '\n' || it == '\t' || it >= ' ' }
}
