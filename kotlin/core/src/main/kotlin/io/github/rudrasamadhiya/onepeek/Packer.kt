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

    fun pack(r: CrawlResult, out: File, accent: String = "#6d5cff", imageWidth: Int = 720): Summary {
        val screens = r.screens
        val blobs = StringBuilder()
        val list = ArrayList<Any?>()
        var connections = 0
        var deviceH = 844.0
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
            s.page?.let { pg ->
                // The rebuilt screen: the whole scrolling content as one tall image, and every element.
                val content = pg.content?.let { compress(it, imageWidth) }
                if (content != null) blobs.append("<script type=\"application/x-onepeek-img\" id=\"op-c-").append(s.id).append("\">")
                    .append(Base64.getEncoder().encodeToString(content.first)).append("</script>\n")
                entry["page"] = linkedMapOf(
                    "px" to s.width, "top" to pg.top, "bottom" to pg.bottom, "h" to pg.contentH,
                    "ctype" to content?.second,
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
            .replace("%%MANIFEST%%", Json.write(manifest).replace("<", "\\u003c"))
            .replace("%%GRAPH3D%%", template("graph3d.js"))
            .replace("%%SNAPJS%%", template("snap.js"))
            .replace("%%BLOBS%%", blobs.toString())
            .replace("%%LIVE%%", "")
        out.absoluteFile.parentFile?.mkdirs()
        out.writeText(html)
        return Summary(out, out.length(), screens.size, connections)
    }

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
