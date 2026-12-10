package io.github.rudrasamadhiya.onepeek

import org.w3c.dom.Element
import java.io.StringReader
import javax.xml.parsers.DocumentBuilderFactory
import org.xml.sax.InputSource

/** A rectangle in screen pixels. */
data class Rect(val l: Int, val t: Int, val r: Int, val b: Int) {
    val w get() = r - l
    val h get() = b - t
    val cx get() = (l + r) / 2
    val cy get() = (t + b) / 2
    val area get() = if (w > 0 && h > 0) w.toLong() * h else 0L
    fun contains(o: Rect) = o.l >= l && o.t >= t && o.r <= r && o.b <= b

    companion object {
        private val RE = Regex("""\[(-?\d+),(-?\d+)]\[(-?\d+),(-?\d+)]""")
        fun parse(s: String?): Rect {
            val m = s?.let { RE.find(it) } ?: return Rect(0, 0, 0, 0)
            val (a, b, c, d) = m.destructured
            return Rect(a.toInt(), b.toInt(), c.toInt(), d.toInt())
        }
    }
}

/** One element of the screen, as Android's accessibility layer reports it (Views and Compose alike). */
class UiNode(
    val cls: String,
    val resId: String,
    val text: String,
    val desc: String,
    val hint: String,
    val pkg: String,
    val clickable: Boolean,
    val enabled: Boolean,
    val scrollable: Boolean,
    val checkable: Boolean,
    val password: Boolean,
    val bounds: Rect,
    val children: List<UiNode>,
    val checked: Boolean = false,
) {
    val editable get() = cls.endsWith("EditText") || cls.endsWith("AutoCompleteTextView")
    val resTail get() = resId.substringAfterLast('/')

    fun all(): Sequence<UiNode> = sequence {
        yield(this@UiNode)
        for (c in children) yieldAll(c.all())
    }

    /** What a person would call this element: its text, its description, or the text inside it. */
    fun label(): String {
        own()?.let { return it }
        val inner = all().drop(1).mapNotNull { it.own() }.distinct().take(2).toList()
        if (inner.isNotEmpty()) return inner.joinToString(" ").take(60)
        if (resTail.isNotBlank()) return resTail.replace('_', ' ').replace(Regex("([a-z])([A-Z])"), "$1 $2")
            .replaceFirstChar { it.uppercase() }
        return ""
    }

    private fun own(): String? = text.trim().ifBlank { desc.trim() }.ifBlank { null }?.replace(Regex("\\s+"), " ")?.take(60)
}

object UiDump {
    private val OVERLAY = Regex("(?i)(launcher|systemui|inputmethod|keyboard|gboard|swiftkey|honeyboard|wallpaper)")

    /** Parse `uiautomator dump` output. Returns the root, or null if the text holds no hierarchy. */
    fun parse(raw: String): UiNode? {
        val start = raw.indexOf("<hierarchy").takeIf { it >= 0 } ?: return null
        val end = raw.lastIndexOf("</hierarchy>").takeIf { it > start } ?: return null
        val xml = raw.substring(start, end + "</hierarchy>".length)
        val f = DocumentBuilderFactory.newInstance()
        f.isNamespaceAware = false
        runCatching { f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true) }
        val doc = runCatching { f.newDocumentBuilder().parse(InputSource(StringReader(xml))) }.getOrNull() ?: return null
        val nodes = doc.documentElement.childNodes
        val tops = (0 until nodes.length).mapNotNull { nodes.item(it) as? Element }.filter { it.tagName == "node" }.map(::node)
        if (tops.isEmpty()) return null
        if (tops.size == 1) return tops[0]
        // Several windows (app + a dialog): wrap them so the whole screen is one tree.
        val r = tops.map { it.bounds }
        // Some phones also list the launcher, the status bar or the keyboard as windows; they aren't "where we are".
        val front = tops.lastOrNull { !OVERLAY.containsMatchIn(it.pkg) } ?: tops.last()
        return UiNode("window", "", "", "", "", front.pkg, false, true, false, false, false,
            Rect(r.minOf { it.l }, r.minOf { it.t }, r.maxOf { it.r }, r.maxOf { it.b }), tops)
    }

    private fun node(e: Element): UiNode {
        val kids = e.childNodes
        val children = (0 until kids.length).mapNotNull { kids.item(it) as? Element }.filter { it.tagName == "node" }.map(::node)
        fun a(n: String) = e.getAttribute(n) ?: ""
        val text = a("text")
        val hint = a("hint")
        return UiNode(
            cls = a("class"), resId = a("resource-id"), text = if (text == hint && hint.isNotEmpty()) "" else text,
            desc = a("content-desc"), hint = hint, pkg = a("package"),
            clickable = a("clickable") == "true",
            enabled = a("enabled") != "false", scrollable = a("scrollable") == "true",
            checkable = a("checkable") == "true", password = a("password") == "true",
            bounds = Rect.parse(a("bounds")), children = children, checked = a("checked") == "true",
        )
    }
}
