package io.github.rudrasamadhiya.onepeek.runner

import java.io.File
import java.io.FilterInputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL
import java.net.URLConnection
import java.net.URLStreamHandler
import java.security.MessageDigest

/**
 * Keeps the pictures the app downloads, on disk under build/onepeek. While exploring, the app is started
 * again and again and would fetch every picture each time; big hosts turn away clients that ask that often.
 * Asking once is kinder to the server and makes later runs independent of the network.
 *
 * Image loaders switch Java's own response cache off, so this sits under them: every http(s) connection
 * made with java.net goes through [CachingConnection]. Only whole, successful image downloads are kept;
 * everything else goes to the network exactly as before.
 */
internal object ImageCache {
    private var dir: File? = null

    fun install(at: File) {
        if (dir != null) return
        at.mkdirs()
        // Downloads a previous run didn't finish.
        at.listFiles { f -> f.name.endsWith(".part") }?.forEach { it.delete() }
        // The JDK's own handlers, to make the real connections with.
        val real = listOf("http", "https").associateWith { p ->
            val f = URL::class.java.getDeclaredField("handler").apply { isAccessible = true }
            f.get(URL("$p://example.com/")) as URLStreamHandler
        }
        URL.setURLStreamHandlerFactory { p ->
            val h = real[p] ?: return@setURLStreamHandlerFactory null
            object : URLStreamHandler() {
                private val open = URLStreamHandler::class.java.getDeclaredMethod("openConnection", URL::class.java).apply { isAccessible = true }
                private val openVia = URLStreamHandler::class.java.getDeclaredMethod("openConnection", URL::class.java, Proxy::class.java).apply { isAccessible = true }
                override fun openConnection(u: URL): URLConnection = CachingConnection(u, open.invoke(h, u) as HttpURLConnection)
                override fun openConnection(u: URL, proxy: Proxy): URLConnection = CachingConnection(u, openVia.invoke(h, u, proxy) as HttpURLConnection)
                override fun getDefaultPort() = if (p == "https") 443 else 80
            }
        }
        dir = at
    }

    fun key(u: URL) = MessageDigest.getInstance("SHA-1").digest(u.toString().toByteArray()).joinToString("") { "%02x".format(it) }
    fun body(u: URL) = dir?.let { File(it, key(u)) }
    fun type(u: URL) = dir?.let { File(it, key(u) + ".type") }
}

/** The app's connection: answered from the kept picture when there is one, otherwise the real one. */
internal class CachingConnection(u: URL, private val real: HttpURLConnection) : HttpURLConnection(u) {
    private val hit: File? get() = ImageCache.body(url)?.takeIf { method == "GET" && it.isFile && ImageCache.type(url)?.isFile == true }
    private var method = "GET"
    private val kept by lazy { hit }

    override fun connect() { if (kept == null) real.connect() }
    override fun disconnect() { if (kept == null) real.disconnect() }
    override fun usingProxy() = kept == null && real.usingProxy()

    override fun getResponseCode() = if (kept != null) 200 else real.responseCode
    override fun getResponseMessage(): String? = if (kept != null) "OK" else real.responseMessage
    override fun getContentType(): String? = kept?.let { ImageCache.type(url)!!.readText() } ?: real.contentType
    override fun getContentLength() = kept?.length()?.toInt() ?: real.contentLength
    override fun getContentLengthLong() = kept?.length() ?: real.contentLengthLong
    override fun getContentEncoding(): String? = if (kept != null) null else real.contentEncoding
    override fun getHeaderField(name: String?): String? = when {
        kept == null -> real.getHeaderField(name)
        name.equals("Content-Type", true) -> contentType
        name.equals("Content-Length", true) -> contentLengthLong.toString()
        else -> null
    }
    override fun getHeaderField(n: Int): String? = if (kept != null) (if (n == 0) "HTTP/1.1 200 OK" else null) else real.getHeaderField(n)
    override fun getHeaderFieldKey(n: Int): String? = if (kept != null) null else real.getHeaderFieldKey(n)
    override fun getHeaderFields(): MutableMap<String?, MutableList<String>> =
        if (kept != null) mutableMapOf(null to mutableListOf("HTTP/1.1 200 OK"), "Content-Type" to mutableListOf(contentType ?: ""), "Content-Length" to mutableListOf(contentLengthLong.toString()))
        else real.headerFields
    override fun getErrorStream(): InputStream? = if (kept != null) null else real.errorStream
    override fun getOutputStream(): OutputStream = real.outputStream

    override fun getInputStream(): InputStream {
        kept?.let { return it.inputStream() }
        val input = real.inputStream
        val ct = real.contentType
        if (method != "GET" || real.responseCode != 200 || ct == null || !ct.startsWith("image/") || real.contentEncoding != null) return input
        val body = ImageCache.body(url) ?: return input
        // Its own file per download: the app may fetch the same picture twice at once.
        val tmp = File.createTempFile(body.name, ".part", body.parentFile)
        val out = tmp.outputStream()
        val want = real.contentLengthLong
        // The picture is written down as the app reads it; kept only if it arrived whole.
        return object : FilterInputStream(input) {
            var failed = false
            override fun read(): Int = runCatching { super.read() }.onFailure { failed = true }.getOrThrow().also { if (it >= 0) out.write(it) }
            override fun read(b: ByteArray, off: Int, len: Int): Int =
                runCatching { super.read(b, off, len) }.onFailure { failed = true }.getOrThrow().also { if (it > 0) out.write(b, off, it) }
            override fun close() {
                runCatching { super.close() }
                out.close()
                val whole = !failed && tmp.length() > 0 && (want < 0 || tmp.length() == want)
                val moved = whole && runCatching {
                    java.nio.file.Files.move(tmp.toPath(), body.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING)
                }.isSuccess
                // The type last: a picture counts as kept only once both are there.
                if (moved) runCatching { ImageCache.type(url)!!.writeText(ct) } else tmp.delete()
            }
        }
    }

    // Settings go to the real connection.
    override fun setRequestMethod(m: String) { method = m; real.requestMethod = m }
    override fun getRequestMethod(): String = method
    override fun setRequestProperty(k: String, v: String?) = real.setRequestProperty(k, v)
    override fun addRequestProperty(k: String, v: String?) = real.addRequestProperty(k, v)
    override fun getRequestProperty(k: String): String? = real.getRequestProperty(k)
    override fun getRequestProperties(): MutableMap<String, MutableList<String>> = real.requestProperties
    override fun setConnectTimeout(t: Int) = real.setConnectTimeout(t)
    override fun getConnectTimeout() = real.connectTimeout
    override fun setReadTimeout(t: Int) = real.setReadTimeout(t)
    override fun getReadTimeout() = real.readTimeout
    override fun setUseCaches(b: Boolean) = real.setUseCaches(b)
    override fun getUseCaches() = real.useCaches
    override fun setDoInput(b: Boolean) = real.setDoInput(b)
    override fun getDoInput() = real.doInput
    override fun setDoOutput(b: Boolean) = real.setDoOutput(b)
    override fun getDoOutput() = real.doOutput
    override fun setInstanceFollowRedirects(b: Boolean) = real.setInstanceFollowRedirects(b)
    override fun getInstanceFollowRedirects() = real.instanceFollowRedirects
    override fun setChunkedStreamingMode(n: Int) = real.setChunkedStreamingMode(n)
    override fun setFixedLengthStreamingMode(n: Int) = real.setFixedLengthStreamingMode(n)
    override fun setFixedLengthStreamingMode(n: Long) = real.setFixedLengthStreamingMode(n)
}
