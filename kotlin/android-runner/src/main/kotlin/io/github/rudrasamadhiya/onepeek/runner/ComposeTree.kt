package io.github.rudrasamadhiya.onepeek.runner

import android.view.View
import android.view.ViewGroup
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.graphics.isSpecified
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.unit.isUnspecified
import androidx.compose.ui.unit.sp
import androidx.compose.ui.layout.positionInWindow

/** Jetpack Compose screens, read from their semantics tree. Only loaded when the app uses Compose. */
internal class ComposeTree private constructor() {
    companion object {
        fun ifAvailable(): ComposeTree? =
            if (runCatching { Class.forName("androidx.compose.ui.platform.ViewRootForTest") }.isSuccess) ComposeTree() else null
    }

    fun isComposeRoot(v: View) = v is ViewRootForTest

    fun dump(v: View, pkg: String, sb: StringBuilder) = node((v as ViewRootForTest).semanticsOwner.unmergedRootSemanticsNode, pkg, sb, root = true)

    private fun node(n: SemanticsNode, pkg: String, sb: StringBuilder, root: Boolean = false) {
        val c = n.config
        if (!root) {
            val r = n.boundsInWindow
            if (r.width <= 0f || r.height <= 0f) return
            val editable = c.contains(SemanticsActions.SetText)
            val text = c.getOrNull(SemanticsProperties.EditableText)?.text
                ?: c.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { it.text } ?: ""
            val role = c.getOrNull(SemanticsProperties.Role)?.toString() ?: ""
            sb.append(Xml.node(
                cls = when {
                    editable -> "android.widget.EditText"
                    role == "Button" -> "android.widget.Button"
                    role == "Checkbox" -> "android.widget.CheckBox"
                    role == "Switch" -> "android.widget.Switch"
                    role == "Tab" -> "android.widget.TabWidget"
                    role == "Image" -> "android.widget.ImageView"
                    else -> "android.view.View"
                },
                res = c.getOrNull(SemanticsProperties.TestTag) ?: "", pkg = pkg,
                text = text, desc = c.getOrNull(SemanticsProperties.ContentDescription)?.joinToString(" ") ?: "",
                clickable = c.contains(SemanticsActions.OnClick) || editable,
                enabled = !c.contains(SemanticsProperties.Disabled),
                scrollable = c.contains(SemanticsActions.ScrollBy),
                checkable = c.contains(SemanticsProperties.ToggleableState),
                checked = c.getOrNull(SemanticsProperties.ToggleableState) == androidx.compose.ui.state.ToggleableState.On,
                password = c.contains(SemanticsProperties.Password),
                bounds = "[${r.left.toInt()},${r.top.toInt()}][${r.right.toInt()},${r.bottom.toInt()}]",
            ))
        }
        n.children.forEach { node(it, pkg, sb) }
        if (!root) sb.append("</node>")
    }

    /** Areas that scroll vertically and have more content than fits (only those that overflow, when [overflowing]). */
    fun verticalScrollers(root: View, overflowing: Boolean): List<io.github.rudrasamadhiya.onepeek.Rect> =
        roots(root).flatMap { walk(it.semanticsOwner.unmergedRootSemanticsNode).toList() }.mapNotNull { n ->
            val range = n.config.getOrNull(SemanticsProperties.VerticalScrollAxisRange) ?: return@mapNotNull null
            if (overflowing && range.maxValue() <= 0f) return@mapNotNull null
            val b = n.boundsInWindow
            io.github.rudrasamadhiya.onepeek.Rect(b.left.toInt(), b.top.toInt(), b.right.toInt(), b.bottom.toInt())
        }

    /** Type into the text field under the last tap. */
    fun setText(root: View, x: Int, y: Int, text: String): Boolean {
        for (r in roots(root)) {
            val hit = walk(r.semanticsOwner.unmergedRootSemanticsNode).filter {
                val b = it.boundsInWindow
                it.config.contains(SemanticsActions.SetText) && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom
            }.lastOrNull() ?: continue
            hit.config[SemanticsActions.SetText].action?.invoke(AnnotatedString(text))
            return true
        }
        return false
    }

    /** The scrolling areas as layout nodes (to know which elements scroll), with where they are. */
    fun scrollNodes(root: View, overflowing: Boolean): List<Pair<io.github.rudrasamadhiya.onepeek.Rect, Any>> =
        roots(root).flatMap { walk(it.semanticsOwner.unmergedRootSemanticsNode).toList() }.mapNotNull { n ->
            val range = n.config.getOrNull(SemanticsProperties.VerticalScrollAxisRange) ?: return@mapNotNull null
            if (overflowing && range.maxValue() <= 0f) return@mapNotNull null
            val b = n.boundsInWindow
            io.github.rudrasamadhiya.onepeek.Rect(b.left.toInt(), b.top.toInt(), b.right.toInt(), b.bottom.toInt()) to (n.layoutInfo as Any)
        }

    // ── the screen drawn as real elements ──
    /**
     * Every layout node of the Compose screen, in paint order: backgrounds and outlines (with their
     * shapes) become boxes, text becomes lines of real text in its own style, and icons, images and
     * drawings become images cut from the rendered window.
     */
    fun layers(v: View, s: Scene, inside: Boolean) {
        val owner = v as ViewRootForTest
        val semantics = java.util.IdentityHashMap<Any, SemanticsNode>()
        walk(owner.semanticsOwner.unmergedRootSemanticsNode).forEach { semantics[it.layoutInfo] = it }
        val root = runCatching { v.javaClass.getMethod("getRoot").invoke(v) }.onFailure(::debugNote).getOrNull() ?: return
        val before = s.out.size
        written.clear()
        node(root, s, inside, semantics, null)
        if (System.getProperty("onepeek.debugDir") != null) System.err.println("compose layers: ${s.out.size - before} (tall=${s.tall}, root=${root.javaClass.simpleName}, kids=${children(root).size})")
    }

    /** [field]: the text field this node is part of, if any. */
    private fun node(n: Any, s: Scene, inside: Boolean, semantics: Map<Any, SemanticsNode>, field: SemanticsNode?) {
        val info = n as? androidx.compose.ui.layout.LayoutInfo ?: return
        if (!info.isPlaced || !info.coordinates.isAttached) return
        val inField = field ?: semantics[n]?.takeIf { it.config.contains(SemanticsActions.SetText) }
        if (s.keep(inside)) runCatching { own(info, s, semantics, inField) }.onFailure(::debugNote)
        if (n === s.scroller && !s.tall) { s.scrollAt = s.out.size; return }
        for (c in children(n)) node(c, s, inside || n === s.scroller, semantics, inField)
    }

    private fun own(n: androidx.compose.ui.layout.LayoutInfo, s: Scene, semantics: Map<Any, SemanticsNode>, field: SemanticsNode?) {
        val density = n.density
        var shadow = 0f
        val leaf = children(n).isEmpty()
        for (mi in n.getModifierInfo()) {
            val el = mi.modifier
            val name = el.javaClass.simpleName
            val c = mi.coordinates
            if (!c.isAttached) continue
            val p = c.positionInWindow()
            val win = io.github.rudrasamadhiya.onepeek.Rect(p.x.toInt(), p.y.toInt(), (p.x + c.size.width).toInt(), (p.y + c.size.height).toInt())
            when {
                name.contains("Shadow") || name == "GraphicsLayerElement" || name.contains("GraphicsLayerModifier") -> {
                    val e = (field(el, "shadowElevation") as? Float) ?: (field(el, "elevation") as? Float)?.let { it * density.density } ?: 0f
                    if (e > 0f) shadow = e
                }
                name.startsWith("Background") -> {
                    val alpha = (field(el, "alpha") as? Float) ?: 1f
                    val color = colorOf(el, "color") ?: (field(el, "brush") as? androidx.compose.ui.graphics.SolidColor)?.value ?: continue
                    if (color.alpha * alpha <= 0.004f) continue
                    val at = s.place(win) ?: continue
                    s.out += io.github.rudrasamadhiya.onepeek.Layer("box", at, s.tall, bg = color.copy(alpha = color.alpha * alpha).toArgb(),
                        radius = radius(field(el, "shape"), win, density), shadow = shadow)
                    shadow = 0f
                }
                name.startsWith("Border") -> {
                    val width = ((field(el, "width") as? Float) ?: 0f) * density.density
                    val color = (field(el, "brush") as? androidx.compose.ui.graphics.SolidColor)?.value ?: continue
                    val at = s.place(win) ?: continue
                    s.out += io.github.rudrasamadhiya.onepeek.Layer("box", at, s.tall, border = color.toArgb(), borderW = width.coerceAtLeast(1f),
                        radius = radius(field(el, "shape"), win, density))
                }
                name.contains("Text") && name.endsWith("Element") -> semantics[n]?.let { text(it, s) }
                // A text field draws its text itself, in a drawing node where its text area is: write it there.
                leaf && field != null && !name.contains("Painter") && (name.contains("Draw") || name.contains("Canvas")) -> {
                    if (!field.config.getOrNull(SemanticsProperties.EditableText)?.text.isNullOrEmpty() && written.add(field.id)) text(field, s, c.positionInWindow())
                }
                leaf && (name.contains("Painter") || field == null && ( name.contains("DrawBehind") || name.contains("DrawWithCache") ||
                    name.contains("DrawWithContent") || name.contains("Canvas"))) -> {
                    val at = s.place(win) ?: continue
                    Look.crop(s.bmp, win, at, s.tall, s.out, picture = name.contains("Painter"))
                }
            }
        }
    }

    /** Each line of a text, where Compose put it, in its size, colour and weight. */
    private val written = HashSet<Int>()

    private fun text(n: SemanticsNode, s: Scene, at: androidx.compose.ui.geometry.Offset? = null) {
        val results = ArrayList<androidx.compose.ui.text.TextLayoutResult>()
        n.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(results)
        val r = results.firstOrNull() ?: return
        val st = r.layoutInput.style
        val d = r.layoutInput.density
        val origin = at ?: n.layoutInfo.coordinates.positionInWindow()
        val size = with(d) { if (st.fontSize.isSpecified) st.fontSize.toPx() else 14.sp.toPx() }
        val spacing = when {
            st.letterSpacing.isUnspecified -> 0f
            st.letterSpacing.isEm -> st.letterSpacing.value
            else -> with(d) { st.letterSpacing.toPx() } / size
        }
        val text = r.layoutInput.text.text
        for (i in 0 until r.lineCount) {
            if (r.getLineTop(i) >= r.size.height) break
            var line = text.substring(r.getLineStart(i), r.getLineEnd(i, visibleEnd = true).coerceAtLeast(r.getLineStart(i)))
            if (r.isLineEllipsized(i)) line += "…"
            line = line.trimEnd('\n', '\r')
            if (line.isBlank()) continue
            val win = io.github.rudrasamadhiya.onepeek.Rect(
                (origin.x + r.getLineLeft(i)).toInt(), (origin.y + r.getLineTop(i)).toInt(),
                (origin.x + maxOf(r.getLineRight(i), r.getLineLeft(i) + 1)).toInt(), (origin.y + r.getLineBottom(i)).toInt())
            val at = s.place(win) ?: continue
            val color = if (st.color.isSpecified) st.color.toArgb() else inkOf(s.bmp, win)
            s.out += io.github.rudrasamadhiya.onepeek.Layer("text", at, s.tall, text = line, size = size, color = color,
                weight = st.fontWeight?.weight ?: 400, italic = st.fontStyle == androidx.compose.ui.text.font.FontStyle.Italic,
                mono = st.fontFamily == androidx.compose.ui.text.font.FontFamily.Monospace, spacing = spacing)
        }
    }

    /** The colour of the text in a line of the rendered window: the pixel least like the background. */
    private fun inkOf(b: android.graphics.Bitmap, r: io.github.rudrasamadhiya.onepeek.Rect): Int {
        val l = r.l.coerceIn(0, b.width - 1); val t = r.t.coerceIn(0, b.height - 1)
        val bg = b.getPixel(l, t)
        var best = 0xFF000000.toInt(); var far = -1
        var y = t
        while (y < r.b.coerceAtMost(b.height)) {
            var x = l
            while (x < r.r.coerceAtMost(b.width)) {
                val p = b.getPixel(x, y)
                val dd = Math.abs((p shr 16 and 255) - (bg shr 16 and 255)) + Math.abs((p shr 8 and 255) - (bg shr 8 and 255)) + Math.abs((p and 255) - (bg and 255))
                if (dd > far) { far = dd; best = p }
                x += 2
            }
            y += 2
        }
        return best
    }

    private fun radius(shape: Any?, r: io.github.rudrasamadhiya.onepeek.Rect, d: androidx.compose.ui.unit.Density): Float {
        val sh = shape as? androidx.compose.ui.graphics.Shape ?: return 0f
        return when (val o = sh.createOutline(androidx.compose.ui.geometry.Size(r.w.toFloat(), r.h.toFloat()), androidx.compose.ui.unit.LayoutDirection.Ltr, d)) {
            is androidx.compose.ui.graphics.Outline.Rounded -> o.roundRect.topLeftCornerRadius.x
            else -> 0f
        }
    }

    private fun colorOf(o: Any, name: String): androidx.compose.ui.graphics.Color? {
        val f = fieldRef(o.javaClass, name) ?: return null
        if (f.type != java.lang.Long.TYPE) return null
        val c = androidx.compose.ui.graphics.Color(f.getLong(o).toULong())
        return c.takeIf { it.isSpecified }
    }

    private fun field(o: Any, name: String): Any? = fieldRef(o.javaClass, name)?.get(o)

    private val fields = HashMap<Pair<Class<*>, String>, java.lang.reflect.Field?>()
    private fun fieldRef(cls: Class<*>, name: String): java.lang.reflect.Field? = fields.getOrPut(cls to name) {
        var k: Class<*>? = cls
        while (k != null) {
            k.declaredFields.firstOrNull { it.name == name }?.let { it.isAccessible = true; return@getOrPut it }
            k = k.superclass
        }
        null
    }

    /** A layout node's children in drawing order (the API is internal to Compose, so found by name). */
    private val kidsMethod = HashMap<Class<*>, java.lang.reflect.Method?>()
    private fun children(n: Any): List<Any> {
        val m = kidsMethod.getOrPut(n.javaClass) {
            n.javaClass.methods.filter { it.parameterCount == 0 }.let { ms ->
                ms.firstOrNull { it.name.startsWith("getZSortedChildren") } ?: ms.firstOrNull { it.name.startsWith("getChildren") && List::class.java.isAssignableFrom(it.returnType) }
            }
        } ?: return emptyList()
        val r = runCatching { m.invoke(n) }.getOrNull() ?: return emptyList()
        @Suppress("UNCHECKED_CAST")
        return (r as? List<Any>) ?: runCatching { r.javaClass.getMethod("asMutableList").invoke(r) as List<Any> }.getOrDefault(emptyList())
    }

    private fun roots(v: View): List<ViewRootForTest> = when (v) {
        is ViewRootForTest -> listOf(v)
        is ViewGroup -> (0 until v.childCount).flatMap { roots(v.getChildAt(it)) }
        else -> emptyList()
    }

    private fun walk(n: SemanticsNode): Sequence<SemanticsNode> = sequenceOf(n) + n.children.asSequence().flatMap { walk(it) }
}
