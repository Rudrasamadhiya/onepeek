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
private val WORKER =Regex("""DefaultDispatcher-worker|arch_disk_io|AsyncTask|ModernAsyncTask|pool-\d+-thread|OkHttp|Rx\w*Scheduler|RxComputation|WM\.task|androidx\.work|Room|Coil|Glide|glide-|Picasso|Fresco|FrescoIo|coil|kotlinx\.coroutines""")
/** Threads that fetch pictures: waiting on the network there is a photo on its way, worth the wait. */
private val IMAGES = Regex("""(?i)glide|coil|picasso|fresco""")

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
            layOut()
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

    private fun layOut() {
        val c = compose
        fun walk(v: View) {
            if (c != null && c.isComposeRoot(v)) c.layOut(v)
            // Scroll animations (a pager sliding to its next page, a smooth scroll) move on only while the
            // screen is drawn, which nothing does here: step them the way drawing would.
            v.computeScroll()
            if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i))
        }
        runCatching { (listOfNotNull(top?.window?.decorView) + above()).forEach(::walk) }
    }

    /** Is any of the usual background worker threads running right now (not parked waiting for work)? */
    private fun backgroundBusy(): Boolean = Thread.getAllStackTraces().any { (t, stack) ->
        t !== Thread.currentThread() && WORKER.containsMatchIn(t.name) && when (t.state) {
            Thread.State.RUNNABLE -> IMAGES.containsMatchIn(t.name) || stack.none { f -> f.className.startsWith("sun.nio") || f.className.startsWith("java.net") || f.methodName.contains("socketRead") }
            // The app's own work waiting on purpose (a delay before the data comes): still on its way.
            Thread.State.TIMED_WAITING -> stack.take(3).any { f -> f.className == "java.lang.Thread" && f.methodName == "sleep" }
            else -> false
        }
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
        // An app that crashes while starting fails this attempt (its screen can't be reached), not the whole run.
        runCatching { stack += Robolectric.buildActivity(cls, intent).setup() }
            .onFailure { debugNote(it); System.err.println("onepeek: the app crashed while starting: $it") }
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
        // A dialog, menu or popup closes first, as Back does on a phone.
        above().lastOrNull()?.let { w ->
            val t = SystemClock.uptimeMillis()
            w.dispatchKeyEvent(android.view.KeyEvent(t, t, android.view.KeyEvent.ACTION_DOWN, android.view.KeyEvent.KEYCODE_BACK, 0))
            w.dispatchKeyEvent(android.view.KeyEvent(t, t + 20, android.view.KeyEvent.ACTION_UP, android.view.KeyEvent.KEYCODE_BACK, 0))
            idle(500)
            if (w !in above()) return
            // Some popups only close on a touch outside them.
            touch(w, -10f, -10f)
            idle(300)
            if (w !in above()) return
        }
        @Suppress("DEPRECATION")
        top?.onBackPressed()
        idle(500)
    }

    override fun pause(ms: Long) = idle(ms)
    override fun activity(): String? = outside?.let { "$it/.Main" } ?: top?.let { "${app.packageName}/${it.javaClass.name}" }
    override fun keyboardShown() = false

    override fun tap(x: Int, y: Int) {
        val base = top?.window?.decorView ?: return
        lastTap = x to y
        // The topmost window under the finger; with a dialog or menu open, a tap outside goes to it (and closes it).
        val ups = above()
        val w = ups.lastOrNull { v -> val p = screenPos(v); x >= p[0] && y >= p[1] && x < p[0] + v.width && y < p[1] + v.height } ?: ups.lastOrNull() ?: base
        val p = screenPos(w)
        touch(w, (x - p[0]).toFloat(), (y - p[1]).toFloat())
        idle(100)
    }

    override fun drag(x1: Int, y1: Int, x2: Int, y2: Int): Boolean {
        val base = top?.window?.decorView ?: return false
        val ups = above()
        val w = ups.lastOrNull { v -> val p = screenPos(v); x1 >= p[0] && y1 >= p[1] && x1 < p[0] + v.width && y1 < p[1] + v.height } ?: ups.lastOrNull() ?: base
        val p = screenPos(w)
        val t = SystemClock.uptimeMillis()
        fun ev(action: Int, at: Long, x: Float, y: Float) = MotionEvent.obtain(t, at, action, x - p[0], y - p[1], 0).also { w.dispatchTouchEvent(it); it.recycle() }
        ev(MotionEvent.ACTION_DOWN, t, x1.toFloat(), y1.toFloat())
        idle(32)
        // A finger moves in small steps; some views only follow after a long press or past a threshold.
        val steps = 12
        for (i in 1..steps) {
            idle(24)
            ev(MotionEvent.ACTION_MOVE, SystemClock.uptimeMillis(), x1 + (x2 - x1) * i / steps.toFloat(), y1 + (y2 - y1) * i / steps.toFloat())
        }
        idle(24)
        ev(MotionEvent.ACTION_UP, SystemClock.uptimeMillis(), x2.toFloat(), y2.toFloat())
        idle(300)
        return true
    }

    private fun touch(w: View, x: Float, y: Float) {
        val t = SystemClock.uptimeMillis()
        val down = MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0)
        w.dispatchTouchEvent(down)
        idle(50)
        val up = MotionEvent.obtain(t, t + 50, MotionEvent.ACTION_UP, x, y, 0)
        w.dispatchTouchEvent(up)
        down.recycle(); up.recycle()
    }

    override fun type(text: String) {
        val (x, y) = lastTap ?: (0 to 0)
        for (w in above().reversed() + listOfNotNull(top?.window?.decorView)) {
            (w.findFocus() as? EditText)?.let { it.setText(text); idle(100); return }
            val p = screenPos(w)
            if (compose?.setText(w, x - p[0], y - p[1], text) == true) { idle(100); return }
        }
    }

    override fun screenshot(): ByteArray {
        repeat(20) { idle(100) } // let screen transitions and ripples finish
        val v = top?.window?.decorView ?: return ByteArray(0)
        val bmp = Bitmap.createBitmap(v.width.coerceAtLeast(1), v.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        v.draw(c)
        for (w in above()) {
            dimOf(w).takeIf { it > 0f }?.let { c.drawColor(android.graphics.Color.argb((it * 255).toInt(), 0, 0, 0)) }
            val p = screenPos(w)
            c.save(); c.translate(p[0].toFloat(), p[1].toFloat()); w.draw(c); c.restore()
        }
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
        // A dialog or menu is open: the screen under it, its dimming, then the windows over it, all fixed.
        val ups = above()
        if (ups.isNotEmpty()) {
            val base = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { decor.draw(Canvas(it)) }
            val out = ArrayList<io.github.rudrasamadhiya.onepeek.Layer>()
            runCatching {
                Scene(base, false, 0, h, null, w).also { views.walk(decor, it, false); out += it.out }
                for (win in ups) {
                    val dim = dimOf(win)
                    if (dim > 0f) out += io.github.rudrasamadhiya.onepeek.Layer("box", Rect(0, 0, w, h), false, bg = android.graphics.Color.argb((dim * 255).toInt(), 0, 0, 0))
                    val p = screenPos(win)
                    val bmp = Bitmap.createBitmap(win.width, win.height, Bitmap.Config.ARGB_8888).also { win.draw(Canvas(it)) }
                    Scene(bmp, false, 0, h, null, w, p[0], p[1]).also { views.walk(win, it, false); out += it.out }
                }
            }.onFailure(::debugNote)
            return Page(h, h, 0, null, Parts.of(normal, null, h, h, 0), out, -1)
        }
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
    /** Every window on screen, bottom to top (the activity, then dialogs, menus and popups over it). */
    private fun windows(): List<View> = runCatching {
        val g = Class.forName("android.view.WindowManagerGlobal").getMethod("getInstance").invoke(null)
        val f = g.javaClass.getDeclaredField("mViews").apply { isAccessible = true }
        @Suppress("UNCHECKED_CAST")
        (f.get(g) as List<View>).toList()
    }.getOrDefault(emptyList()).filter { it.isAttachedToWindow && it.isShown && it.width > 0 && it.height > 0 }

    /** The windows over the current activity's: its dialogs, menus and popups. */
    private fun above(): List<View> {
        val decor = top?.window?.decorView ?: return emptyList()
        val all = windows()
        val i = all.indexOf(decor)
        val others = stack.mapNotNull { runCatching { it.get().window.decorView }.getOrNull() }.toSet()
        return all.drop(i + 1).filter { it !in others }
    }

    /** How much a window darkens what's under it (dialogs do), 0 to 1. */
    private fun dimOf(w: View): Float {
        val lp = w.layoutParams as? android.view.WindowManager.LayoutParams ?: return 0f
        return if (lp.flags and android.view.WindowManager.LayoutParams.FLAG_DIM_BEHIND != 0) lp.dimAmount.coerceIn(0f, 1f) else 0f
    }

    /**
     * Where a window sits on the screen. Robolectric doesn't move windows, so work it out as Android does:
     * from the window's gravity and offsets; a Compose popup (a dropdown menu) from its anchor, which is
     * the element just tapped, and its own position rules.
     */
    private val placed = java.util.WeakHashMap<View, IntArray>()
    private fun screenPos(v: View): IntArray {
        val decor = top?.window?.decorView
        if (v === decor) return intArrayOf(0, 0)
        placed[v]?.let { return it }
        val sw = decor?.width ?: v.width; val sh = decor?.height ?: v.height
        val lp = v.layoutParams as? android.view.WindowManager.LayoutParams ?: return IntArray(2).also { v.getLocationOnScreen(it) }
        val pos = compose?.takeIf { v.javaClass.name.endsWith("PopupLayout") }?.let { c ->
            val (x, y) = lastTap ?: (sw / 2 to sh / 2)
            val anchor = decor?.let { UiDump.parse(dumpOf(it)) }?.all()
                ?.filter { it.clickable && it.bounds.area > 0 && x >= it.bounds.l && x < it.bounds.r && y >= it.bounds.t && y < it.bounds.b }
                ?.minByOrNull { it.bounds.area }?.bounds ?: Rect(x, y, x + 1, y + 1)
            c.popupPosition(v, anchor, sw, sh)
        } ?: run {
            val out = android.graphics.Rect()
            val g = android.view.Gravity.getAbsoluteGravity(lp.gravity, View.LAYOUT_DIRECTION_LTR)
            android.view.Gravity.apply(g, v.width, v.height, android.graphics.Rect(0, 0, sw, sh), lp.x, lp.y, out)
            intArrayOf(out.left, out.top)
        }
        placed[v] = pos
        return pos
    }

    /** One window's elements, as XML (for finding what was tapped). */
    private fun dumpOf(w: View): String {
        val sb = StringBuilder("<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation=\"0\">")
        view(w, sb, 0, 0)
        return sb.append("</hierarchy>").toString()
    }

    override fun dump(): String {
        val sb = StringBuilder("<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation=\"0\">")
        val o = outside
        if (o != null) sb.append(Xml.node(cls = "android.widget.FrameLayout", pkg = o, bounds = "[0,0][1080,1920]", text = "outside")).append("</node>")
        else top?.window?.decorView?.let { decor ->
            view(decor, sb, 0, 0)
            for (w in above()) { val p = screenPos(w); view(w, sb, p[0], p[1]) }
        }
        val xml = sb.append("</hierarchy>").toString()
        debugDir?.let { dir -> java.io.File(dir, "dump-${"%04d".format(++dumps)}.xml").writeText(xml) }
        return xml
    }

    /** -Ponepeek.debugDir=<folder>: keep every screen read, to see what onepeek saw. */
    private val debugDir = System.getProperty("onepeek.debugDir")?.let { java.io.File(it).apply { mkdirs() } }
    private var dumps = 0

    private fun view(v: View, sb: StringBuilder, ox: Int, oy: Int) {
        if (!v.isShown) return
        val loc = IntArray(2).also { v.getLocationInWindow(it); it[0] += ox; it[1] += oy }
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
        if (compose?.isComposeRoot(v) == true) compose.dump(v, app.packageName, sb, ox, oy)
        else if (v is ViewGroup) for (i in 0 until v.childCount) view(v.getChildAt(i), sb, ox, oy)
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
