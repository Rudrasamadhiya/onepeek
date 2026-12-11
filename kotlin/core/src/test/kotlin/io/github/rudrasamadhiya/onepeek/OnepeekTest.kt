package io.github.rudrasamadhiya.onepeek

import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class OnepeekTest {
    private val pkg = "dev.onepeek.cornershop"

    @Test fun `parses a uiautomator dump`() {
        val xml = """junk<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
            <node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="a.b" content-desc="" clickable="false" enabled="true" bounds="[0,0][1080,2400]">
              <node index="0" text="Phone number" hint="Phone number" resource-id="a.b:id/phone" class="android.widget.EditText" package="a.b" content-desc="" clickable="true" enabled="true" password="false" bounds="[60,600][1020,760]"/>
              <node index="1" text="" resource-id="" class="android.view.View" package="a.b" content-desc="" clickable="true" enabled="true" bounds="[60,900][1020,1050]">
                <node index="0" text="Fresh apples" resource-id="" class="android.widget.TextView" package="a.b" content-desc="" clickable="false" enabled="true" bounds="[100,940][600,1000]"/>
              </node>
            </node></hierarchy>
UI hierchary dumped to: /dev/tty"""
        val root = assertNotNull(UiDump.parse(xml))
        assertEquals(Rect(0, 0, 1080, 2400), root.bounds)
        val field = root.all().first { it.editable }
        assertEquals("", field.text, "a hint shown as text is not typed text")
        assertEquals("Phone number", field.hint)
        val row = root.all().first { it.cls == "android.view.View" }
        assertEquals("Fresh apples", row.label(), "Compose rows take their label from the text inside")
        assertNull(UiDump.parse("ERROR: could not get idle state."))
    }

    @Test fun `a launcher window listed after the app doesn't mean we left the app`() {
        // Seen on a OnePlus phone with Android 16: the dump lists the launcher as a second window.
        val xml = """<hierarchy rotation="0">
            <node text="" class="android.widget.FrameLayout" package="a.b" clickable="false" bounds="[0,0][1080,2400]"><node text="Transfer" class="android.widget.TextView" package="a.b" bounds="[400,2200][600,2300]"/></node>
            <node text="" class="android.widget.FrameLayout" package="com.android.launcher" clickable="false" bounds="[0,0][1080,120]"/>
            </hierarchy>"""
        assertEquals("a.b", UiDump.parse(xml)!!.pkg)
        // A permission prompt over the app still counts as somewhere else.
        val prompt = xml.replace("com.android.launcher", "com.google.android.permissioncontroller")
        assertEquals("com.google.android.permissioncontroller", UiDump.parse(prompt)!!.pkg)
    }

    @Test fun `escapes text for adb input`() {
        assertEquals("demo%s\\&%suser\\'s", AdbDevice.escapeInput("demo & user's"))
    }

    @Test fun `tells screens apart, but not the same screen with other numbers`() {
        val app = FakeApp(pkg)
        app.launch(pkg)
        val login = app.dump()
        val a = Crawler.sig(UiDump.parse(login)!!, "x/.A")
        val b = Crawler.sig(UiDump.parse(login.replace("Welcome back", "Welcome back 2")).let { it!! }, "x/.A")
        assertNotNull(Crawler.score(a, b), "a number in the title doesn't make a new screen")
        val c = Crawler.sig(UiDump.parse(login)!!, "x/.B")
        assertNull(Crawler.score(a, c), "another activity is another screen")
    }

    @Test fun `crawls every screen of the fake shop and never presses dangerous buttons`() {
        val app = FakeApp(pkg)
        val log = mutableListOf<String>()
        val r = Crawler(app, Options(pkg, name = "Corner Shop", log = { log += it })).run()
        val names = r.screens.map { it.name }.toSet()
        println(log.joinToString("\n"))
        for (n in listOf("Welcome back", "Verify number", "Corner Shop", "Search", "Your cart", "Profile", "Product", "Offers", "Checkout", "Address", "Settings"))
            assertTrue(n in names, "missing screen \"$n\"; found $names")
        assertTrue("Payment done" !in names, "Pay now must never be pressed")
        assertTrue(app.tapped.none { it == "Log out" || it == "Pay now" }, "tapped: ${app.tapped}")
        assertEquals(r.start, r.screens.first { it.name == "Welcome back" }.id)

        val byName = r.screens.associateBy { it.name }
        fun to(from: String, label: String) = byName.getValue(from).spots.firstOrNull { it.label == label }
        assertEquals(byName.getValue("Verify number").id, to("Welcome back", "Continue")?.to, "typed a phone number, so Continue works")
        assertEquals(byName.getValue("Corner Shop").id, to("Verify number", "Verify")?.to)
        assertEquals(byName.getValue("Product").id, to("Corner Shop", "Fresh apples")?.to)
        assertEquals("the browser", to("Profile", "Help centre")?.external)
        assertEquals("auth", byName.getValue("Welcome back").kind)
        assertEquals("tabs", byName.getValue("Your cart").kind)
        assertTrue(r.screens.size <= 12, "duplicates: $names")
    }

    @Test fun `packs the crawl into one html file`() {
        val app = FakeApp(pkg)
        val r = Crawler(app, Options(pkg, name = "Corner Shop")).run()
        val out = File("build/test-out/corner-shop.html")
        val sum = Packer.pack(r, out)
        val html = out.readText()
        assertTrue(html.startsWith("<!DOCTYPE html>"))
        assertTrue("%%" !in html, "every template slot is filled")
        assertTrue(html.contains("\"name\":\"Corner Shop\""))
        assertEquals(r.screens.size, Regex("id=\"op-i-s\\d+\"").findAll(html).count())
        assertTrue(html.contains("window.Graph3D") || html.contains("Graph3D"))
        assertTrue(sum.connections >= 10, "connections: ${sum.connections}")
        println("wrote ${out.absolutePath} (${sum.bytes / 1024} KB, ${sum.screens} screens, ${sum.connections} connections)")
    }

    @Test fun `paths of the computer that ran the app don't reach the page`() {
        val json = Json.write(mapOf("t" to "Folder Documents C:\\Users\\someone\\AppData\\Local\\Temp\\robolectric-1", "u" to "D:\\proj\\build\\onepeek\\tmp\\x"))
        val out = Packer.hidePaths(json, listOf("C:\\Users\\someone" to "/sdcard", "D:\\proj\\build\\onepeek\\tmp" to "/data", "C:\\" to "/", "D:\\" to "/"))
        assertTrue("someone" !in out && "proj" !in out, out)
        assertTrue(out.contains("Folder Documents /sdcard"), out)
        // A path the app cut short still goes.
        val cut = Packer.hidePaths(Json.write(mapOf("t" to "Notebook D:\\proj\\build\\one")), listOf("D:\\proj\\build\\onepeek\\tmp" to "/data"))
        assertTrue("proj" !in cut && cut.contains("Notebook /data"), cut)
        // The rest of a path that wrapped onto its own line.
        val tail = Packer.hidePaths(Json.write(mapOf("t" to "build\\onepeek\\tmp\\robolectric-1", "u" to "a/b and 50/50")), listOf("D:\\proj\\build\\onepeek\\tmp" to "/data"))
        assertTrue("onepeek" !in tail && tail.contains("a/b and 50/50"), tail)
    }
}
