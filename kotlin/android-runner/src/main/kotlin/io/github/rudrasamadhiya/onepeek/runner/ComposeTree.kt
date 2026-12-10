package io.github.rudrasamadhiya.onepeek.runner

import android.view.View
import android.view.ViewGroup
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.AnnotatedString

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

    private fun roots(v: View): List<ViewRootForTest> = when (v) {
        is ViewRootForTest -> listOf(v)
        is ViewGroup -> (0 until v.childCount).flatMap { roots(v.getChildAt(it)) }
        else -> emptyList()
    }

    private fun walk(n: SemanticsNode): Sequence<SemanticsNode> = sequenceOf(n) + n.children.asSequence().flatMap { walk(it) }
}
