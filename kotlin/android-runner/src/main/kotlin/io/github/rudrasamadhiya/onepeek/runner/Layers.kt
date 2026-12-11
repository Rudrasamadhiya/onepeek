package io.github.rudrasamadhiya.onepeek.runner

import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.TextView
import io.github.rudrasamadhiya.onepeek.Layer
import io.github.rudrasamadhiya.onepeek.Rect

/**
 * One pass over a window, collecting what it paints as layers. In the normal pass ([tall] false) it
 * keeps everything outside the scrolling area and notes where that area sits; in the tall pass it keeps
 * only what's inside the scrolling area, moved into content pixels (from [top], down to [limit]).
 */
internal class Scene(val bmp: Bitmap, val tall: Boolean, val top: Int, val limit: Int, val scroller: Any?, val width: Int,
                     /** Where this window sits on the screen (dialogs and menus aren't at 0,0). */
                     val ox: Int = 0, val oy: Int = 0) {
    val out = ArrayList<Layer>()
    var scrollAt = -1

    fun keep(inside: Boolean) = if (tall) inside else !inside

    /** Window pixels to where the layer goes, or null when it's off the page. */
    fun place(w: Rect): Rect? {
        val r = if (ox == 0 && oy == 0) w else Rect(w.l + ox, w.t + oy, w.r + ox, w.b + oy)
        if (r.r <= 0 || r.l >= width || r.w <= 0 || r.h <= 0) return null
        if (!tall) return r
        val m = Rect(r.l, r.t - top, r.r, r.b - top)
        return if (m.b <= 0 || m.t >= limit) null else m
    }
}

/** Classic Android Views, drawn element by element. */
internal class ViewLayers(private val compose: ComposeTree?) {
    fun walk(v: View, s: Scene, inside: Boolean) {
        if (!v.isShown || v.alpha <= 0.01f || v.width <= 0 || v.height <= 0) return
        // Compose draws touch ripples with helper views; a ripple is a moment, not part of the screen.
        if (v.javaClass.name.let { it.contains("RippleHostView") || it.contains("RippleContainer") }) return
        if (compose?.isComposeRoot(v) == true) { compose.layers(v, s, inside); return }
        if (s.keep(inside)) runCatching { own(v, s) }.onFailure(::debugNote)
        if (v === s.scroller && !s.tall) { s.scrollAt = s.out.size; return }
        if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i), s, inside || v === s.scroller)
    }

    private fun own(v: View, s: Scene) {
        val loc = IntArray(2).also { v.getLocationInWindow(it) }
        val at = s.place(Rect(loc[0], loc[1], loc[0] + v.width, loc[1] + v.height)) ?: return
        val shadow = (v.elevation + v.translationZ).coerceAtLeast(0f)
        when (v) {
            is TextView -> {
                drawn(v.width, v.height) { c -> withoutText(v) { v.draw(c) } }?.let { Look.layers(it, at.l, at.t, s.tall, shadow, s.out) }
                text(v, at, s)
            }
            is ViewGroup -> v.background?.let { d -> drawn(v.width, v.height) { c -> d.draw(c) } }?.let { Look.layers(it, at.l, at.t, s.tall, shadow, s.out) }
            else -> drawn(v.width, v.height) { c -> v.draw(c) }?.let { Look.layers(it, at.l, at.t, s.tall, shadow, s.out, forceImage = v is ImageView) }
        }
    }

    private fun drawn(w: Int, h: Int, paint: (Canvas) -> Unit): Bitmap? {
        if (w * h > 4_000_000) return null
        val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        paint(Canvas(b))
        return b
    }

    /** Draw a text view with its text (and hint) see-through: its background, outline and icons remain. */
    private fun withoutText(v: TextView, draw: () -> Unit) {
        val text: ColorStateList = v.textColors
        val hint: ColorStateList? = v.hintTextColors
        val cursor = v.isCursorVisible
        try {
            v.setTextColor(Color.TRANSPARENT); v.setHintTextColor(Color.TRANSPARENT); v.isCursorVisible = false
            draw()
        } finally {
            v.setTextColor(text); if (hint != null) v.setHintTextColor(hint); v.isCursorVisible = cursor
        }
    }

    /** Each line of text, where the app put it, in its size, colour and weight. */
    private fun text(v: TextView, at: Rect, s: Scene) {
        val hint = v.text.isNullOrEmpty() && !v.hint.isNullOrEmpty()
        val lay: Layout = (if (hint) hintLayout(v) else v.layout) ?: return
        val color = if (hint) v.currentHintTextColor else v.currentTextColor
        if (Color.alpha(color) == 0) return
        val tf: Typeface? = v.typeface
        val weight = when {
            Build.VERSION.SDK_INT >= 28 && tf != null -> tf.weight
            tf?.isBold == true || v.paint.isFakeBoldText -> 700
            else -> 400
        }
        val padL = v.compoundPaddingLeft - v.scrollX
        val padT = v.extendedPaddingTop - v.scrollY
        val bottom = v.height - v.extendedPaddingBottom
        val text = lay.text
        for (i in 0 until lay.lineCount) {
            val top = padT + lay.getLineTop(i)
            if (top >= bottom) break
            var line = text.subSequence(lay.getLineStart(i), lay.getLineEnd(i)).toString()
            val cut = lay.getEllipsisCount(i)
            if (cut > 0) line = line.substring(0, lay.getEllipsisStart(i).coerceIn(0, line.length)) + "…"
            line = line.trimEnd('\n', '\r')
            if (line.isBlank()) continue
            val left = padL + lay.getLineLeft(i).toInt()
            val right = padL + lay.getLineRight(i).toInt()
            val r = Rect(at.l + left, at.t + top, at.l + maxOf(right, left + 1), at.t + padT + lay.getLineBottom(i))
            s.out += Layer("text", r, s.tall, text = line, size = v.textSize, color = color, weight = weight,
                italic = tf?.isItalic == true, mono = tf == Typeface.MONOSPACE, spacing = v.letterSpacing)
        }
    }

    /** The layout of the hint shown in an empty field (not public, so read from the view). */
    private fun hintLayout(v: TextView): Layout? = runCatching {
        TextView::class.java.getDeclaredField("mHintLayout").apply { isAccessible = true }.get(v) as? Layout
    }.getOrNull()
}
