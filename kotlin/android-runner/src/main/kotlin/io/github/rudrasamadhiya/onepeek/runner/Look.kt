package io.github.rudrasamadhiya.onepeek.runner

import android.graphics.Bitmap
import io.github.rudrasamadhiya.onepeek.Layer
import io.github.rudrasamadhiya.onepeek.Rect
import java.io.ByteArrayOutputStream

/**
 * What one element draws by itself, read from its pixels: nothing, a plain shape (one fill colour,
 * rounded corners, maybe an outline) that HTML can draw as a box, or a picture that has to stay one.
 */
internal object Look {
    /**
     * Turns [bmp] (the element drawn alone, at its own size, on a transparent canvas) into layers placed
     * at [x], [y]. A plain shape becomes a box; anything else becomes an image of what was drawn.
     */
    fun layers(bmp: Bitmap, x: Int, y: Int, scrolls: Boolean, shadow: Float, out: MutableList<Layer>, forceImage: Boolean = false) {
        val w = bmp.width; val h = bmp.height
        if (w <= 0 || h <= 0) return
        val px = IntArray(w * h).also { bmp.getPixels(it, 0, w, 0, 0, w, h) }
        // Where something was drawn at all.
        var l = w; var t = h; var r = -1; var b = -1
        for (yy in 0 until h) for (xx in 0 until w) if (px[yy * w + xx] ushr 24 > 8) {
            if (xx < l) l = xx; if (xx > r) r = xx; if (yy < t) t = yy; if (yy > b) b = yy
        }
        if (r < 0) return
        val bw = r - l + 1; val bh = b - t + 1
        val at = Rect(x + l, y + t, x + l + bw, y + t + bh)
        if (!forceImage) shape(px, w, l, t, r, b)?.let { s ->
            out += Layer("box", at, scrolls, bg = s.fill, radius = s.radius, border = s.border, borderW = s.borderW, shadow = shadow)
            return
        }
        out += Layer("img", at, scrolls, shadow = shadow, img = png(Bitmap.createBitmap(bmp, l, t, bw, bh)))
    }

    /**
     * A drawing that can't be redrawn alone, read from the already drawn window [bmp]. A picture (an icon,
     * a photo) becomes an image. Any other drawing becomes a box when it's a plain shape (an outline, a
     * filled card), an image when it's small, and is left out when it's large: a big crop of the window
     * would be a screenshot of whatever is under it.
     */
    fun crop(bmp: Bitmap, at: Rect, shownAt: Rect, scrolls: Boolean, out: MutableList<Layer>, picture: Boolean) {
        val l = at.l.coerceAtLeast(0); val t = at.t.coerceAtLeast(0)
        val r = at.r.coerceAtMost(bmp.width); val b = at.b.coerceAtMost(bmp.height)
        if (r - l < 1 || b - t < 1) return
        val placed = Rect(shownAt.l + (l - at.l), shownAt.t + (t - at.t), shownAt.l + (l - at.l) + (r - l), shownAt.t + (t - at.t) + (b - t))
        val c = Bitmap.createBitmap(bmp, l, t, r - l, b - t)
        if (!picture) {
            val w = c.width; val h = c.height
            val px = IntArray(w * h).also { c.getPixels(it, 0, w, 0, 0, w, h) }
            shape(px, w, 0, 0, w - 1, h - 1)?.let { s ->
                // Only the outline is the drawing's own; its inside is what's under it.
                if (s.borderW > 0f) out += Layer("box", placed, scrolls, radius = s.radius, border = s.border, borderW = s.borderW)
                return
            }
            if (w.toLong() * h > bmp.width.toLong() * bmp.height / 12) return
        }
        out += Layer("img", placed, scrolls, img = png(c))
    }

    class Shape(val fill: Int, val radius: Float, val border: Int, val borderW: Float)

    private fun shape(px: IntArray, w: Int, l: Int, t: Int, r: Int, b: Int): Shape? {
        val cx = (l + r) / 2; val cy = (t + b) / 2
        val bw = r - l + 1; val bh = b - t + 1
        fun at(x: Int, y: Int) = px[y * w + x]
        // Corner radius: along the diagonal, a rounded corner starts R·(1 − 1/√2) in.
        var d = 0
        val maxD = minOf(bw, bh) / 2
        while (d < maxD && at(l + d, t + d) ushr 24 < 128) d++
        val radius = if (d == 0) 0f else minOf(d / 0.2929f, minOf(bw, bh) / 2f)
        // An outline: the top edge's colour differs from the middle's.
        val mid = at(cx, cy)
        val edge = at(cx, t)
        var border = 0; var borderW = 0
        if (!near(edge, mid, 24)) {
            var k = 0
            while (k < bh / 4 && near(at(cx, t + k), edge, 24)) k++
            // The same outline on the left edge, or it's not an outline but a bar or a gradient.
            if (k in 1..12 && near(at(l, cy), edge, 24)) { border = edge; borderW = k }
            else return null
        }
        // The inside is one colour (away from the rounded corners and the outline).
        val inset = (radius * 0.3f).toInt() + borderW + 1
        val x0 = l + inset; val x1 = r - inset; val y0 = t + borderW + 1; val y1 = b - borderW - 1
        if (x1 > x0 && y1 > y0) {
            for (i in 0..15) for (j in 0..15) {
                val xx = x0 + (x1 - x0) * i / 15; val yy = y0 + (y1 - y0) * j / 15
                // Inside the corner curves the shape isn't drawn: skip those samples.
                if (radius > 2 && inCorner(xx - l, yy - t, bw, bh, radius)) continue
                if (!near(at(xx, yy), mid, 10)) return null
            }
        }
        // A see-through middle with no outline: what's drawn is only at the edges (an underline): a picture.
        if (mid ushr 24 == 0 && border == 0) return null
        return Shape(mid, radius, border, borderW.toFloat())
    }

    private fun inCorner(x: Int, y: Int, w: Int, h: Int, r: Float): Boolean {
        val dx = when { x < r -> r - x; x > w - r -> x - (w - r); else -> return false }
        val dy = when { y < r -> r - y; y > h - r -> y - (h - r); else -> return false }
        return dx * dx + dy * dy > (r - 1.5f) * (r - 1.5f)
    }

    private fun near(a: Int, b: Int, tol: Int): Boolean {
        for (s in intArrayOf(24, 16, 8, 0)) if (Math.abs((a ushr s and 0xff) - (b ushr s and 0xff)) > tol) return false
        return true
    }

    fun png(b: Bitmap): ByteArray = ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
}

/** With -Ponepeek.debugDir, say why an element couldn't be rebuilt (once per kind of problem). */
private val noted = HashSet<String>()
internal fun debugNote(e: Throwable) {
    if (System.getProperty("onepeek.debugDir") == null) return
    val key = e.javaClass.name + e.stackTrace.firstOrNull()
    if (noted.add(key)) { System.err.println("onepeek layer: $e"); e.stackTrace.take(6).forEach { System.err.println("    at $it") } }
}
