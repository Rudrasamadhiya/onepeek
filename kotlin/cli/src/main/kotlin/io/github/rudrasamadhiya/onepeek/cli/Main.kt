package io.github.rudrasamadhiya.onepeek.cli

import io.github.rudrasamadhiya.onepeek.AdbDevice
import io.github.rudrasamadhiya.onepeek.Crawler
import io.github.rudrasamadhiya.onepeek.OnepeekException
import io.github.rudrasamadhiya.onepeek.Options
import io.github.rudrasamadhiya.onepeek.Packer
import java.io.File
import kotlin.system.exitProcess

const val VERSION = "0.1.0"

private val HELP = """
onepeek $VERSION · any Android app as one HTML file

  java -jar onepeek.jar --package com.example.app [options]

onepeek opens the app on a connected phone or emulator, visits every screen it
can reach, and writes one HTML file: the real screens with tappable buttons and
a 3D map of how they connect. Works for Kotlin, Java, Compose and XML apps.

Options
  -p, --package <id>     the app's package (applicationId), e.g. com.example.shop
      --apk <file>       install this APK first
  -o, --out <file>       where to write the HTML (default: <app>.html)
  -n, --name <text>      the app's name shown in the file
  -d, --device <serial>  which phone, when more than one is connected
      --max-screens <n>  stop after this many screens (default 60)
      --minutes <n>      stop after this many minutes (default 15)
      --input key=value  text to type in fields whose hint or id contains key
                         (repeatable), e.g. --input email=me@test.dev
      --accent <#hex>    the viewer's accent color
      --keep-animations  don't turn system animations off while crawling
      --adb <path>       adb to use (found automatically from ANDROID_HOME, the SDK or PATH)
  -h, --help             this help
  -v, --version          the version

It never taps buttons that look like they pay, post, send, share, delete or sign
out, and never types passwords unless you pass --input password=…
""".trimIndent()

fun main(argv: Array<String>) {
    try {
        run(argv)
    } catch (e: OnepeekException) {
        System.err.println("Error: ${e.message}")
        exitProcess(1)
    }
}

fun run(argv: Array<String>) {
    val a = argv.toMutableList()
    fun take(flag: String): String = a.removeFirstOrNull() ?: throw OnepeekException("$flag needs a value. See --help.")
    var pkg: String? = null; var apk: File? = null; var out: File? = null; var name: String? = null; var serial: String? = null; var adbPath: String? = null
    var maxScreens = 60; var minutes = 15; var accent = "#6d5cff"; var quiet = true
    val inputs = LinkedHashMap(Options.DEFAULT_INPUTS)
    while (a.isNotEmpty()) {
        when (val f = a.removeFirst()) {
            "-h", "--help" -> { println(HELP); return }
            "-v", "--version" -> { println(VERSION); return }
            "-p", "--package" -> pkg = take(f)
            "--apk" -> apk = File(take(f))
            "-o", "--out" -> out = File(take(f))
            "-n", "--name" -> name = take(f)
            "-d", "--device" -> serial = take(f)
            "--adb" -> adbPath = take(f)
            "--max-screens" -> maxScreens = take(f).toIntOrNull() ?: throw OnepeekException("--max-screens needs a number.")
            "--minutes" -> minutes = take(f).toIntOrNull() ?: throw OnepeekException("--minutes needs a number.")
            "--input" -> take(f).split('=', limit = 2).let { if (it.size != 2) throw OnepeekException("--input takes key=value."); inputs[it[0].lowercase()] = it[1] }
            "--accent" -> accent = take(f)
            "--keep-animations" -> quiet = false
            else -> throw OnepeekException("Unknown option $f. See --help.")
        }
    }
    val id = pkg ?: throw OnepeekException("Which app? Pass --package com.example.app (its applicationId). See --help.")
    val adb = adbPath ?: AdbDevice.findAdb()
    val device = AdbDevice.connect(adb, serial)
    if (apk != null) {
        if (!apk.isFile) throw OnepeekException("No APK at ${apk.path}")
        println("- Installing ${apk.name}..."); device.install(apk)
    }
    if (!device.installed(id)) throw OnepeekException("$id isn't installed on ${device.serial}. Install it, or pass --apk.")
    val opts = Options(pkg = id, name = name ?: Options(id).name, maxScreens = maxScreens, timeLimitSec = minutes * 60,
        inputs = inputs, quietAnimations = quiet, log = { println(it) })
    println("- Crawling $id on ${device.serial}. Leave the phone alone until it's done.")
    val result = Crawler(device, opts).run()
    val file = out ?: File(opts.name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').ifBlank { "app" } + ".html")
    val sum = Packer.pack(result, file, accent)
    result.warnings.forEach { println("Warning: $it") }
    println("Done: ${sum.file.path}  ${"%.1f".format(sum.bytes / 1048576.0)} MB, ${sum.screens} screens, ${sum.connections} connections")
}
