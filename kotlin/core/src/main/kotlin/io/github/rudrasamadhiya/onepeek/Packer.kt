package io.github.rudrasamadhiya.onepeek

import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Base64
import javax.imageio.IIOImage
import javax.imageio.ImageIO
import javax.imageio.ImageWriteParam

/** Writes a crawl as ONE self-contained HTML file: screenshots, hotspots, the 3D map and the viewer. */
object Packer {
    class Summary(val file: File, val bytes: Long, val screens: Int, val connections: Int)

    /** Paths of the computer that ran the app, written as the phone would show them. */
    internal fun hidePaths(json: String, paths: List<Pair<String, String>>): String {
        var j = json
        for ((from, to) in paths.sortedByDescending { it.first.length }) {
            if (from.length < 3) continue
            for (f in setOf(from, from.replace('\\', '/'))) {
                val esc = Json.write(f).trim('"')
                // The whole path, or the start of it where the app cut a long text short.
                val sb = StringBuilder()
                var i = 0
                val anchor = esc.take(minOf(esc.length, 8))
                while (true) {
                    val at = j.indexOf(anchor, i)
                    if (at < 0) { sb.append(j, i, j.length); break }
                    var k = 0
                    while (k < esc.length && at + k < j.length && j[at + k] == esc[k]) k++
                    val cut = k >= minOf(esc.length, 8) && at + k < j.length && j[at + k] == '"'
                    if (k == esc.length || cut) { sb.append(j, i, at).append(to); i = at + k }
                    else { sb.append(j, i, at + 1); i = at + 1 }
                }
                j = sb.toString()
            }
        }
        // The middle or end of a path, on a line of its own where a long one wrapped: any run of text with
        // two folder names in a row from one of these paths.
        val chains = paths.map { (from, to) -> from.split('\\', '/').filter { it.isNotEmpty() }.zipWithNext().map { (a, b) -> "$a/$b" }.toSet() to to }
        return Regex("""[^\s"]*(?:\\\\|/)[^\s"]*""").replace(j) { m ->
            if (m.value.length > 400) return@replace m.value // picture data, not a path
            val segs = m.value.split("\\\\", "/").filter { it.isNotEmpty() }
            val pairs = segs.zipWithNext().map { (a, b) -> "$a/$b" }
            chains.firstOrNull { (set, _) -> pairs.any { it in set } }?.second ?: m.value
        }
    }

    fun pack(r: CrawlResult, out: File, accent: String = "#6d5cff", imageWidth: Int = 720): Summary {
        val screens = r.screens
        val blobs = StringBuilder()
        val list = ArrayList<Any?>()
        var connections = 0
        var deviceH = 844.0
        val images = HashMap<String, Pair<String, String>>()
        for (s in screens) {
            val (bytes, type) = compress(s.png, imageWidth)
            blobs.append("<script type=\"application/x-onepeek-img\" id=\"op-i-").append(s.id).append("\">")
                .append(Base64.getEncoder().encodeToString(bytes)).append("</script>\n")
            val w = s.width.toDouble(); val h = s.height.toDouble()
            if (s.id == r.start) deviceH = 390.0 * h / w
            val spots = s.spots.map { p ->
                if (p.to != null && p.to != s.id) connections++
                linkedMapOf(
                    "x" to round(p.bounds.l / w), "y" to round(p.bounds.t / h),
                    "w" to round(p.bounds.w / w), "h" to round(p.bounds.h / h),
                    "label" to p.label, "to" to p.to, "ext" to p.external,
                )
            }
            val entry = linkedMapOf<String, Any?>("id" to s.id, "name" to s.name, "kind" to s.kind, "activity" to s.activity, "type" to type, "spots" to spots)
            s.over?.let { entry["over"] = it }
            if (s.drags.isNotEmpty()) entry["drag"] = s.drags.map { listOf(it.l, it.t, it.w, it.h) }
            s.page?.let { pg ->
                // The rebuilt screen: the whole scrolling content as one tall image, and every element.
                val content = pg.content?.let { compress(it, imageWidth) }
                if (content != null) blobs.append("<script type=\"application/x-onepeek-img\" id=\"op-c-").append(s.id).append("\">")
                    .append(Base64.getEncoder().encodeToString(content.first)).append("</script>\n")
                entry["page"] = linkedMapOf(
                    "px" to s.width, "top" to pg.top, "bottom" to pg.bottom, "h" to pg.contentH,
                    "ctype" to content?.second,
                    "at" to if (pg.layers.isNotEmpty()) pg.scrollAt else null,
                    "layers" to pg.layers.takeIf { it.isNotEmpty() }?.map { l -> layer(l, images, blobs) },
                    "parts" to pg.parts.map { p ->
                        linkedMapOf<String, Any?>(
                            "k" to p.kind, "x" to p.bounds.l, "y" to p.bounds.t, "w" to p.bounds.w, "h" to p.bounds.h,
                            "s" to if (p.scrolls) 1 else null, "t" to p.text.ifEmpty { null }, "hint" to p.hint.ifEmpty { null },
                            "on" to if (p.checked) 1 else null, "pw" to if (p.password) 1 else null, "off" to if (!p.enabled) 1 else null,
                        )
                    },
                )
            }
            list += entry
        }
        val manifest = linkedMapOf(
            "app" to linkedMapOf("name" to r.app.name, "pkg" to r.app.pkg, "platform" to "android"),
            "device" to linkedMapOf("w" to 390, "h" to Math.round(deviceH)),
            "start" to r.start,
            "colors" to linkedMapOf("tabs" to "#7c7bff", "stack" to "#38bdf8", "auth" to "#f472b6"),
            "screens" to list,
        )
        val html = template("snap.html")
            .replace("%%TITLE%%", escHtml(r.app.name))
            .replace("%%ACCENT%%", accent.filter { it.isLetterOrDigit() || it == '#' })
            .replace("%%COUNT%%", screens.size.toString())
            .replace("%%CSS%%", template("shell.css"))
            .replace("%%MANIFEST%%", hidePaths(Json.write(manifest), r.app.hostPaths).replace("<", "\\u003c"))
            .replace("%%GRAPH3D%%", template("graph3d.js"))
            .replace("%%SNAPJS%%", template("snap.js"))
            .replace("%%BLOBS%%", blobs.toString())
            .replace("%%LIVE%%", "")
        out.absoluteFile.parentFile?.mkdirs()
        out.writeText(html)
        return Summary(out, out.length(), screens.size, connections)
    }

    /** One painted element for the viewer; its picture, if any, stored once however often it appears. */
    private fun layer(l: Layer, images: HashMap<String, Pair<String, String>>, blobs: StringBuilder): Map<String, Any?> {
        val m = linkedMapOf<String, Any?>("k" to l.kind, "x" to l.bounds.l, "y" to l.bounds.t, "w" to l.bounds.w, "h" to l.bounds.h,
            "s" to if (l.scrolls) 1 else null)
        when (l.kind) {
            "box" -> {
                if (l.bg != 0) m["bg"] = css(l.bg)
                if (l.radius > 0.5f) m["r"] = round1(l.radius)
                if (l.borderW > 0f && l.border != 0) { m["bc"] = css(l.border); m["bw"] = round1(l.borderW) }
            }
            "text" -> {
                m["t"] = l.text; m["fs"] = round1(l.size); m["c"] = css(l.color)
                if (l.weight != 400) m["fw"] = l.weight
                if (l.italic) m["it"] = 1
                if (l.mono) m["mono"] = 1
                if (Math.abs(l.spacing) > 0.001f) m["ls"] = Math.round(l.spacing * 1000) / 1000.0
            }
            "img" -> l.img?.let { bytes ->
                val key = java.security.MessageDigest.getInstance("SHA-1").digest(bytes).joinToString("") { "%02x".format(it) }
                val (id, type) = images.getOrPut(key) {
                    val (data, t) = if (opaque(bytes)) compress(bytes, Int.MAX_VALUE) else bytes to "image/png"
                    val id = "op-l-" + images.size
                    blobs.append("<script type=\"application/x-onepeek-img\" id=\"").append(id).append("\">")
                        .append(Base64.getEncoder().encodeToString(data)).append("</script>\n")
                    id to t
                }
                m["img"] = id; m["type"] = type
            }
        }
        if (l.shadow > 0.5f) m["sh"] = round1(l.shadow)
        return m
    }

    /** No see-through pixels, so it can go in as a (much smaller) JPEG. Small pictures stay PNG. */
    private fun opaque(png: ByteArray): Boolean {
        val img = runCatching { ImageIO.read(ByteArrayInputStream(png)) }.getOrNull() ?: return false
        if (img.width * img.height < 120 * 120) return false
        if (!img.colorModel.hasAlpha()) return true
        for (y in 0 until img.height step 3) for (x in 0 until img.width step 3) if (img.getRGB(x, y) ushr 24 != 255) return false
        return true
    }

    private fun css(argb: Int): String {
        val a = argb ushr 24
        return if (a == 255) "#%06x".format(argb and 0xffffff)
        else "rgba(%d,%d,%d,%s)".format(argb shr 16 and 255, argb shr 8 and 255, argb and 255, Math.round(a / 255.0 * 1000) / 1000.0)
    }
    private fun round1(v: Float) = Math.round(v * 10) / 10.0

    /** Screenshots go in as JPEG at phone resolution: a few dozen KB each instead of a MB of PNG. */
    fun compress(png: ByteArray, maxWidth: Int): Pair<ByteArray, String> {
        val src = runCatching { ImageIO.read(ByteArrayInputStream(png)) }.getOrNull() ?: return png to "image/png"
        val k = minOf(1.0, maxWidth.toDouble() / src.width)
        val w = (src.width * k).toInt().coerceAtLeast(1); val h = (src.height * k).toInt().coerceAtLeast(1)
        val img = BufferedImage(w, h, BufferedImage.TYPE_INT_RGB)
        val g = img.createGraphics()
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC)
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY)
        g.drawImage(src, 0, 0, w, h, null)
        g.dispose()
        val writer = ImageIO.getImageWritersByFormatName("jpeg").next()
        val param = writer.defaultWriteParam.apply { compressionMode = ImageWriteParam.MODE_EXPLICIT; compressionQuality = 0.84f }
        val buf = ByteArrayOutputStream()
        ImageIO.createImageOutputStream(buf).use { ios -> writer.output = ios; writer.write(null, IIOImage(img, null, null), param) }
        writer.dispose()
        return buf.toByteArray() to "image/jpeg"
    }

    private fun template(name: String): String =
        Packer::class.java.getResourceAsStream("/onepeek-viewer/$name")?.use { it.readBytes().toString(Charsets.UTF_8) }
            ?: throw OnepeekException("The viewer file $name is missing from this build of onepeek.")

    private fun round(v: Double) = Math.round(v * 10000) / 10000.0
    private fun escHtml(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
}

/** A tiny JSON writer: maps, lists, strings, numbers, booleans, null. */
object Json {
    fun write(v: Any?): String = StringBuilder().also { w(it, v) }.toString()
    private fun w(sb: StringBuilder, v: Any?) {
        when (v) {
            null -> sb.append("null")
            is String -> str(sb, v)
            is Number, is Boolean -> sb.append(v.toString())
            is Map<*, *> -> {
                sb.append('{'); var first = true
                for ((k, x) in v) { if (x == null) continue; if (!first) sb.append(','); first = false; str(sb, k.toString()); sb.append(':'); w(sb, x) }
                sb.append('}')
            }
            is Iterable<*> -> { sb.append('['); var first = true; for (x in v) { if (!first) sb.append(','); first = false; w(sb, x) }; sb.append(']') }
            else -> str(sb, v.toString())
        }
    }
    private fun str(sb: StringBuilder, s: String) {
        sb.append('"')
        for (c in s) when {
            c == '"' -> sb.append("\\\""); c == '\\' -> sb.append("\\\\")
            c == '\n' -> sb.append("\\n"); c == '\r' -> sb.append("\\r"); c == '\t' -> sb.append("\\t")
            c < ' ' || c == ' ' || c == ' ' -> sb.append(String.format("\\u%04x", c.code))
            else -> sb.append(c)
        }
        sb.append('"')
    }
}
