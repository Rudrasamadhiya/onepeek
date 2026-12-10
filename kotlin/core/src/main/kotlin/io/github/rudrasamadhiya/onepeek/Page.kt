package io.github.rudrasamadhiya.onepeek

/**
 * A screen rebuilt from its parts: the fixed bars (above [top] and below [bottom], taken from the
 * screenshot), the whole scrolling content between them ([content], [contentH] pixels tall), and every
 * element as a [Part]. All in screen pixels; parts that scroll are in content pixels.
 */
class Page(val top: Int, val bottom: Int, val contentH: Int, val content: ByteArray?, val parts: List<Part>)

/** One element of a rebuilt screen: "text", "button", "field" or "toggle". */
class Part(
    val kind: String,
    val bounds: Rect,
    val scrolls: Boolean,
    val text: String,
    val hint: String = "",
    val checked: Boolean = false,
    val password: Boolean = false,
    val enabled: Boolean = true,
)

object Parts {
    /**
     * The elements of a screen. [normal] is the screen as shown; [tall], when there is one, is the same
     * screen laid out tall enough to hold all of its scrolling content, which starts at [top].
     * Elements of [normal] above [top] or below [bottom] are fixed; those in between come from [tall],
     * moved into content pixels, down to [contentH].
     */
    fun of(normal: UiNode, tall: UiNode?, top: Int, bottom: Int, contentH: Int): List<Part> {
        val out = ArrayList<Part>()
        for (p in collect(normal)) if (p.bounds.cy < top || p.bounds.cy >= bottom) out += p
        val src = tall ?: normal
        for (p in collect(src)) {
            if (p.bounds.cy < top || p.bounds.cy >= top + (if (tall != null) contentH else bottom - top)) continue
            out += Part(p.kind, Rect(p.bounds.l, p.bounds.t - top, p.bounds.r, p.bounds.b - top), true,
                p.text, p.hint, p.checked, p.password, p.enabled)
        }
        return out
    }

    private fun collect(root: UiNode): List<Part> {
        val out = ArrayList<Part>()
        val screen = root.bounds
        fun walk(n: UiNode, inField: Boolean) {
            val b = n.bounds
            if (b.w <= 0 || b.h <= 0) return
            val big = b.area > screen.area * 0.6
            when {
                n.editable -> out += Part("field", b, false, n.text.trim(), n.hint.trim(), password = n.password, enabled = n.enabled)
                n.checkable -> out += Part("toggle", b, false, n.label(), checked = n.checked, enabled = n.enabled)
                n.clickable && !big -> out += Part("button", b, false, n.label(), enabled = n.enabled)
                !inField && n.text.isNotBlank() -> out += Part("text", b, false, n.text.trim())
            }
            for (c in n.children) walk(c, inField || n.editable)
        }
        walk(root, false)
        return out
    }
}
