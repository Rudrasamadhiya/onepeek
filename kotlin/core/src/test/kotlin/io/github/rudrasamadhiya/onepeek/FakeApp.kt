package io.github.rudrasamadhiya.onepeek

import java.awt.Color
import java.awt.Font
import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import javax.imageio.ImageIO

/**
 * A made-up shop app that behaves like a phone running it: a sign-in with a phone number
 * and OTP, four bottom tabs, a product, a cart, checkout, a link that leaves the app,
 * and buttons onepeek must never press (Log out, Pay now).
 */
class FakeApp(private val pkg: String = "dev.onepeek.cornershop") : Device {
    sealed class Act {
        data class Go(val to: String) : Act()
        object Back : Act()
        data class Ext(val pkg: String) : Act()
        object Nothing : Act()
        data class Field(val key: String) : Act()
        data class GoIf(val field: String, val to: String) : Act()
    }
    class El(val label: String, val r: Rect, val act: Act?, val hint: String = "", val resId: String = "", val compose: Boolean = false, val title: Boolean = false)
    class Scr(val activity: String, val els: List<El>)

    private val W = 1080; private val H = 2400
    private fun row(y: Int) = Rect(60, y, 1020, y + 150)
    private val tabs = listOf("Home", "Search", "Cart", "Profile").mapIndexed { i, t ->
        El(t, Rect(i * 270, 2200, i * 270 + 270, 2400), Act.Go(t.lowercase()), resId = "$pkg:id/tab_${t.lowercase()}")
    }
    private fun title(t: String) = El(t, Rect(60, 120, 900, 220), null, resId = "$pkg:id/toolbar_title", title = true)
    private fun backBtn() = El("Back", Rect(0, 100, 120, 240), Act.Back)

    val screens: Map<String, Scr> = mapOf(
        "login" to Scr("$pkg/.LoginActivity", listOf(
            El("Welcome back", Rect(60, 300, 1020, 420), null),
            El("", Rect(60, 600, 1020, 760), Act.Field("phone"), hint = "Phone number", resId = "$pkg:id/phone"),
            El("Continue", row(900), Act.GoIf("phone", "otp"), resId = "$pkg:id/continue_btn"),
            El("Terms", Rect(400, 2000, 680, 2080), Act.Ext("com.android.chrome")),
        )),
        "otp" to Scr("$pkg/.LoginActivity", listOf(
            backBtn(), El("Verify number", Rect(160, 120, 900, 220), null),
            El("", Rect(60, 600, 1020, 760), Act.Field("code"), hint = "Enter code", resId = "$pkg:id/code"),
            El("Verify", row(900), Act.GoIf("code", "home")),
            El("Change number", Rect(60, 1100, 600, 1180), Act.Back),
        )),
        "home" to Scr("$pkg/.MainActivity", listOf(
            title("Corner Shop"),
            El("Fresh apples", row(500), Act.Go("product"), compose = true),
            El("Brown bread", row(700), Act.Go("product"), compose = true),
            El("Offers", row(900), Act.Go("offers"), compose = true),
        ) + tabs),
        "search" to Scr("$pkg/.MainActivity", listOf(
            title("Search"),
            El("", Rect(60, 300, 1020, 450), Act.Field("search"), hint = "Search groceries"),
            El("Bananas", row(600), Act.Go("product"), compose = true),
        ) + tabs),
        "cart" to Scr("$pkg/.MainActivity", listOf(
            title("Your cart"), El("2 items · ₹240", Rect(60, 300, 1020, 400), null),
            El("Checkout", row(1900), Act.Go("checkout")),
        ) + tabs),
        "profile" to Scr("$pkg/.MainActivity", listOf(
            title("Profile"),
            El("Settings", row(500), Act.Go("settings"), compose = true),
            El("Help centre", row(700), Act.Ext("com.android.chrome"), compose = true),
            El("Log out", row(900), Act.Go("login"), compose = true),
        ) + tabs),
        "product" to Scr("$pkg/.MainActivity", listOf(
            backBtn(), title("Product"),
            El("Add to cart", row(1900), Act.Nothing),
        )),
        "offers" to Scr("$pkg/.MainActivity", listOf(backBtn(), title("Offers"), El("Flat 20% off", row(500), null))),
        "checkout" to Scr("$pkg/.MainActivity", listOf(
            backBtn(), title("Checkout"),
            El("Change address", row(500), Act.Go("address")),
            El("Pay now", row(1900), Act.Go("paid")),
        )),
        "address" to Scr("$pkg/.MainActivity", listOf(backBtn(), title("Address"), El("Save", row(1900), Act.Back))),
        "settings" to Scr("$pkg/.SettingsActivity", listOf(backBtn(), title("Settings"), El("Dark mode", row(500), Act.Nothing))),
        "paid" to Scr("$pkg/.MainActivity", listOf(title("Payment done"))),
    )

    // ── state ─────────────────────────────────────────────────────────────
    private var running = false
    private var cur = "login"
    private val stack = ArrayDeque<String>()
    private val fields = HashMap<String, String>()
    private var focus: String? = null
    private var keyboard = false
    private var outside: String? = null
    val tapped = mutableListOf<String>()

    override fun launch(pkg: String) { if (!running) { running = true; cur = "login"; stack.clear(); fields.clear() }; outside = null }
    override fun stop(pkg: String) { running = false; outside = null; keyboard = false; focus = null }
    override fun activity() = if (!running) "com.android.launcher/.Home" else outside?.let { "$it/.Main" } ?: screens.getValue(cur).activity
    override fun keyboardShown() = keyboard
    override fun pause(ms: Long) {}
    override fun type(text: String) { focus?.let { fields[it] = (fields[it] ?: "") + text } }
    override fun back() {
        when {
            keyboard -> keyboard = false
            outside != null -> outside = null
            stack.isNotEmpty() -> { cur = stack.removeLast(); focus = null }
            else -> running = false
        }
    }
    override fun tap(x: Int, y: Int) {
        if (!running || outside != null) return
        val el = screens.getValue(cur).els.lastOrNull { it.act != null && x in it.r.l..it.r.r && y in it.r.t..it.r.b } ?: return
        tapped += el.label.ifBlank { el.hint }
        when (val a = el.act) {
            is Act.Go -> go(a.to)
            is Act.GoIf -> if (!fields[a.field].isNullOrBlank()) go(a.to)
            is Act.Back -> back()
            is Act.Ext -> outside = a.pkg
            is Act.Field -> { focus = a.key; keyboard = true }
            else -> {}
        }
    }
    private fun go(to: String) {
        val tabsIds = setOf("home", "search", "cart", "profile")
        if (to in tabsIds && cur in tabsIds) { cur = to; return }
        if (to == "login") stack.clear() else stack.addLast(cur)
        cur = to; focus = null; keyboard = false
    }

    override fun dump(): String {
        val sb = StringBuilder("<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation=\"0\">")
        if (!running) return sb.append(node("com.android.launcher", "android.widget.FrameLayout", "", "", "", false, Rect(0, 0, W, H), "")).append("</hierarchy>").toString()
        if (outside != null) return sb.append(node(outside!!, "android.webkit.WebView", "Help", "", "", false, Rect(0, 0, W, H), "")).append("</hierarchy>").toString()
        val inner = StringBuilder()
        for (e in screens.getValue(cur).els) {
            val isField = e.act is Act.Field
            val text = if (isField) fields[(e.act as Act.Field).key] ?: "" else e.label
            if (e.compose) {
                // Compose: a clickable View with the text on a child node.
                inner.append(node(pkg, "android.view.View", "", "", "", true, e.r, e.resId, child = node(pkg, "android.widget.TextView", e.label, "", "", false, e.r, "")))
            } else {
                val cls = when { isField -> "android.widget.EditText"; e.act == null -> "android.widget.TextView"; e.label == "Back" -> "android.widget.ImageButton"; else -> "android.widget.Button" }
                inner.append(node(pkg, cls, if (e.label == "Back") "" else text, if (e.label == "Back") "Navigate up" else "", e.hint, e.act != null, e.r, e.resId))
            }
        }
        sb.append(node(pkg, "android.widget.FrameLayout", "", "", "", false, Rect(0, 0, W, H), "", child = inner.toString()))
        return sb.append("</hierarchy>").toString() + "\nUI hierchary dumped to: /dev/tty"
    }
    private fun node(p: String, cls: String, text: String, desc: String, hint: String, click: Boolean, r: Rect, res: String, child: String = ""): String {
        fun x(s: String) = s.replace("&", "&amp;").replace("\"", "&quot;").replace("<", "&lt;")
        return "<node index=\"0\" text=\"${x(text)}\" resource-id=\"$res\" class=\"$cls\" package=\"$p\" content-desc=\"${x(desc)}\" hint=\"${x(hint)}\" checkable=\"false\" checked=\"false\" clickable=\"$click\" enabled=\"true\" focusable=\"$click\" focused=\"false\" scrollable=\"false\" long-clickable=\"false\" password=\"false\" selected=\"false\" bounds=\"[${r.l},${r.t}][${r.r},${r.b}]\">$child</node>"
    }

    /** A drawing of the current screen, so the HTML has something to show. */
    override fun screenshot(): ByteArray {
        val img = BufferedImage(W, H, BufferedImage.TYPE_INT_RGB)
        val g = img.createGraphics()
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON)
        g.color = Color(0xF7F4EE); g.fillRect(0, 0, W, H)
        g.color = Color(0x1F4D3A); g.fillRect(0, 0, W, 90)
        for (e in screens.getValue(cur).els) {
            val r = e.r
            when {
                e.title -> { g.color = Color(0x1B1B1B); g.font = Font(Font.SANS_SERIF, Font.BOLD, 64); g.drawString(e.label, r.l, r.b - 20) }
                e.act is Act.Field -> {
                    g.color = Color.WHITE; g.fillRoundRect(r.l, r.t, r.w, r.h, 40, 40); g.color = Color(0xCFCAC0); g.drawRoundRect(r.l, r.t, r.w, r.h, 40, 40)
                    val v = fields[(e.act as Act.Field).key]
                    g.color = if (v.isNullOrBlank()) Color(0x9A958C) else Color(0x1B1B1B); g.font = Font(Font.SANS_SERIF, Font.PLAIN, 44)
                    g.drawString(if (v.isNullOrBlank()) e.hint else v, r.l + 40, r.cy + 16)
                }
                e.label == "Back" -> { g.color = Color(0x1B1B1B); g.font = Font(Font.SANS_SERIF, Font.BOLD, 70); g.drawString("‹", r.l + 40, r.cy + 24) }
                r.t >= 2200 -> {
                    val on = screens.getValue(cur).els.any { it.title } && e.label.lowercase() == cur
                    g.color = Color.WHITE; g.fillRect(r.l, r.t, r.w, r.h)
                    g.color = if (on) Color(0x1F4D3A) else Color(0x8A857C); g.font = Font(Font.SANS_SERIF, Font.BOLD, 36)
                    g.drawString(e.label, r.cx - g.fontMetrics.stringWidth(e.label) / 2, r.cy + 12)
                }
                e.act != null && !e.compose -> {
                    g.color = Color(0x1F4D3A); g.fillRoundRect(r.l, r.t, r.w, r.h, 40, 40)
                    g.color = Color.WHITE; g.font = Font(Font.SANS_SERIF, Font.BOLD, 46)
                    g.drawString(e.label, r.cx - g.fontMetrics.stringWidth(e.label) / 2, r.cy + 16)
                }
                else -> {
                    if (e.compose) { g.color = Color.WHITE; g.fillRoundRect(r.l, r.t, r.w, r.h, 36, 36) }
                    g.color = Color(0x1B1B1B); g.font = Font(Font.SANS_SERIF, Font.PLAIN, 46); g.drawString(e.label, r.l + 40, r.cy + 16)
                }
            }
        }
        g.dispose()
        return ByteArrayOutputStream().also { ImageIO.write(img, "png", it) }.toByteArray()
    }
}
