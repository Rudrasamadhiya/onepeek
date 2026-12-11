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
import androidx.compose.ui.layout.positionInRoot

/** Jetpack Compose screens, read from their semantics tree. Only loaded when the app uses Compose. */
internal class ComposeTree private constructor() {
    companion object {
        fun ifAvailable(): ComposeTree? =
            if (runCatching { Class.forName("androidx.compose.ui.platform.ViewRootForTest") }.isSuccess) ComposeTree() else null
    }

    fun isComposeRoot(v: View) = v is ViewRootForTest

    /**
     * Compose lays out what changed when the view is drawn or touched. Nothing draws here, so an animation
     * (a drawer sliding in) would stop at its first frame: lay it out by hand, as Compose's own tests do.
     */
    fun layOut(v: View) {
        val m = layoutCall ?: return
        runCatching { if (m.parameterCount == 0) m.invoke(v) else m.invoke(v, true) }.onFailure(::debugNote)
    }

    private val layoutCall: java.lang.reflect.Method? by lazy {
        val c = runCatching { Class.forName("androidx.compose.ui.platform.AndroidComposeView") }.getOrNull()
        c?.methods?.firstOrNull { it.name == "measureAndLayoutForTest" && it.parameterCount == 0 }
            ?: c?.methods?.firstOrNull { it.name == "measureAndLayout" && it.parameterCount == 1 && it.parameterTypes[0] == Boolean::class.javaPrimitiveType }
    }

    fun dump(v: View, pkg: String, sb: StringBuilder, ox: Int = 0, oy: Int = 0) {
        // From the root, not the window: inside a popup Compose's window position is off (see inWindow).
        dumpAt = IntArray(2).also { v.getLocationInWindow(it) }.let { androidx.compose.ui.geometry.Offset(it[0].toFloat(), it[1].toFloat()) }
        node((v as ViewRootForTest).semanticsOwner.unmergedRootSemanticsNode, pkg, sb, ox, oy, root = true)
    }
    private var dumpAt = androidx.compose.ui.geometry.Offset.Zero

    private fun node(n: SemanticsNode, pkg: String, sb: StringBuilder, ox: Int, oy: Int, root: Boolean = false) {
        val c = n.config
        if (!root) {
            val r = n.boundsInRoot.translate(dumpAt)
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
                bounds = "[${r.left.toInt() + ox},${r.top.toInt() + oy}][${r.right.toInt() + ox},${r.bottom.toInt() + oy}]",
            ))
        }
        n.children.forEach { node(it, pkg, sb, ox, oy) }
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
    /** Where the Compose view being read sits in its window. */
    private var rootAt = androidx.compose.ui.geometry.Offset.Zero

    /**
     * Window pixels of [c]. Not Compose's positionInWindow: inside a popup it also takes off where Compose
     * thinks the popup window is, and here nothing has placed that window yet.
     */
    private fun inWindow(c: androidx.compose.ui.layout.LayoutCoordinates) = c.positionInRoot() + rootAt

    fun layers(v: View, s: Scene, inside: Boolean) {
        rootAt = IntArray(2).also { v.getLocationInWindow(it) }.let { androidx.compose.ui.geometry.Offset(it[0].toFloat(), it[1].toFloat()) }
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
        var pictured = false
        for (mi in n.getModifierInfo()) {
            val el = mi.modifier
            val name = el.javaClass.simpleName
            val c = mi.coordinates
            if (!c.isAttached) continue
            val p = inWindow(c)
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
                    if (!field.config.getOrNull(SemanticsProperties.EditableText)?.text.isNullOrEmpty() && written.add(field.id)) text(field, s, inWindow(c))
                }
                // A picture: Compose's own Image, or an image loader's (Glide, Coil, Fresco…) drawing node.
                leaf && !pictured && PICTURE.containsMatchIn(name) -> {
                    val at = s.place(win) ?: continue
                    Look.crop(s.bmp, win, at, s.tall, s.out, picture = true)
                    pictured = true
                }
                leaf && field == null && (name.contains("DrawBehind") || name.contains("DrawWithCache") ||
                    name.contains("DrawWithContent") || name.contains("Canvas")) -> {
                    val at = s.place(win) ?: continue
                    Look.crop(s.bmp, win, at, s.tall, s.out, picture = false)
                }
            }
        }
        // Whatever draws it, an element the app marks as an image is a picture.
        if (!pictured && leaf && semantics[n]?.config?.getOrNull(SemanticsProperties.Role) == androidx.compose.ui.semantics.Role.Image) {
            val c = n.coordinates
            val p = inWindow(c)
            val win = io.github.rudrasamadhiya.onepeek.Rect(p.x.toInt(), p.y.toInt(), (p.x + c.size.width).toInt(), (p.y + c.size.height).toInt())
            s.place(win)?.let { Look.crop(s.bmp, win, it, s.tall, s.out, picture = true) }
        }
    }

    private val PICTURE = Regex("Painter|Glide|Coil|AsyncImage|Fresco|Image(Node)?Element")

    /** Each line of a text, where Compose put it, in its size, colour and weight. */
    private val written = HashSet<Int>()

    private fun text(n: SemanticsNode, s: Scene, at: androidx.compose.ui.geometry.Offset? = null) {
        val results = ArrayList<androidx.compose.ui.text.TextLayoutResult>()
        n.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(results)
        val r = results.firstOrNull() ?: return
        val st = r.layoutInput.style
        val d = r.layoutInput.density
        val origin = at ?: inWindow(n.layoutInfo.coordinates)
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
            // Centred or end-aligned text is aligned within the width it was laid out at, which can be wider
            // than the text's own box (a box that hugs its text): align it within the box instead.
            val lw = maxOf(r.getLineRight(i) - r.getLineLeft(i), 1f)
            val laid = r.multiParagraph.width
            val box = r.size.width.toFloat()
            val left = if (laid > box + 1f && laid > lw) r.getLineLeft(i) * (box - lw).coerceAtLeast(0f) / (laid - lw) else r.getLineLeft(i)
            val win = io.github.rudrasamadhiya.onepeek.Rect(
                (origin.x + left).toInt(), (origin.y + r.getLineTop(i)).toInt(),
                (origin.x + left + lw).toInt(), (origin.y + r.getLineBottom(i)).toInt())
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
    private val kidsMethod = HashMap<Class<*>, Pair<java.lang.reflect.Method?, java.lang.reflect.Method?>>()
    private fun children(n: Any): List<Any> {
        // Drawing order (z-sorted) when Compose has it; its plain list of children otherwise. The z-sorted
        // list is only refreshed when something draws, so it can be empty while the children are there.
        val (z, plain) = kidsMethod.getOrPut(n.javaClass) {
            n.javaClass.methods.filter { it.parameterCount == 0 }.let { ms ->
                ms.firstOrNull { it.name.startsWith("getZSortedChildren") } to ms.firstOrNull { it.name.startsWith("getChildren") && List::class.java.isAssignableFrom(it.returnType) }
            }
        }
        fun read(m: java.lang.reflect.Method?): List<Any> {
            val r = m?.let { runCatching { it.invoke(n) }.getOrNull() } ?: return emptyList()
            @Suppress("UNCHECKED_CAST")
            return (r as? List<Any>) ?: runCatching { r.javaClass.getMethod("asMutableList").invoke(r) as List<Any> }.getOrDefault(emptyList())
        }
        val all = read(plain)
        val sorted = read(z)
        return if (sorted.size == all.size || all.isEmpty()) sorted else all
    }

    /** Where a Compose popup goes, by its own rules, given what it's anchored to. Null if it can't say. */
    fun popupPosition(popup: View, anchor: io.github.rudrasamadhiya.onepeek.Rect, screenW: Int, screenH: Int): IntArray? = runCatching {
        val provider = field(popup, "positionProvider") as? androidx.compose.ui.window.PopupPositionProvider ?: return null
        val p = provider.calculatePosition(
            androidx.compose.ui.unit.IntRect(anchor.l, anchor.t, anchor.r, anchor.b),
            androidx.compose.ui.unit.IntSize(screenW, screenH),
            androidx.compose.ui.unit.LayoutDirection.Ltr,
            androidx.compose.ui.unit.IntSize(popup.width, popup.height),
        )
        intArrayOf(p.x, p.y)
    }.onFailure(::debugNote).getOrNull()

    private fun roots(v: View): List<ViewRootForTest> = when (v) {
        is ViewRootForTest -> listOf(v)
        is ViewGroup -> (0 until v.childCount).flatMap { roots(v.getChildAt(it)) }
        else -> emptyList()
    }

    private fun walk(n: SemanticsNode): Sequence<SemanticsNode> = sequenceOf(n) + n.children.asSequence().flatMap { walk(it) }
}
