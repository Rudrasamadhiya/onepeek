package io.github.rudrasamadhiya.onepeek

/** What to crawl and how far. */
data class Options(
    val pkg: String,
    val name: String = pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() },
    val maxScreens: Int = 60,
    val maxTapsPerScreen: Int = 30,
    val timeLimitSec: Int = 15 * 60,
    /** Never tap elements whose label matches this (a real app could charge, post or delete). */
    val skip: Regex = DEFAULT_SKIP,
    /** Text typed into empty fields, by keyword found in the field's hint, label or id. */
    val inputs: Map<String, String> = DEFAULT_INPUTS,
    val quietAnimations: Boolean = true,
    val log: (String) -> Unit = {},
    /**
     * Names of folders that exist only on the computer running the app (its drive roots, its home folder).
     * A screen listing several of them is the computer's files, not the app's: it's never kept.
     */
    val hostNames: Set<String> = emptySet(),
    /** Paths on the computer running the app, and what to show instead, for any text that mentions them. */
    val hostPaths: List<Pair<String, String>> = emptyList(),
) {
    companion object {
        val DEFAULT_SKIP = Regex(
            "(?i)\\b(log ?out|sign ?out|delete|remove|uninstall|deactivate|unsubscribe|pay|pay now|purchase|buy( now)?|subscribe|place order|confirm order|checkout now|send|post|publish|share|call|report|block)\\b"
        )
        val DEFAULT_INPUTS = linkedMapOf(
            "otp" to "123456", "code" to "123456", "pin" to "1234",
            "email" to "demo@example.com", "mail" to "demo@example.com",
            "phone" to "9876543210", "mobile" to "9876543210", "number" to "9876543210",
            "name" to "Demo User", "user" to "demo", "search" to "demo",
            "address" to "1 Demo Street", "city" to "Demo City", "zip" to "100001", "pincode" to "100001",
            "title" to "Buy groceries", "subject" to "Buy groceries",
            "description" to "Milk, eggs and bread", "note" to "Milk, eggs and bread", "message" to "Hello from onepeek",
            "comment" to "Looks good", "detail" to "Milk, eggs and bread",
            "quantity" to "2", "qty" to "2", "amount" to "100", "price" to "100", "count" to "2",
        )
        /** Buttons that send a form (and change what other screens show). */
        val SUBMIT = Regex("""(?i)\b(save|add|create|done|submit|send|post|ok|confirm|update|apply|finish|next)\b|^\+$""")
        /** What goes in a field nothing above matches, so forms can still be saved. */
        const val ANY_FIELD = "Demo"
    }
}

/** How to find a tapped element again on a later visit. */
data class Locator(val resId: String, val label: String, val cls: String, val bounds: Rect)

class Spot(val bounds: Rect, val label: String, val to: String? = null, val external: String? = null)

class Screen(
    val id: String,
    var name: String,
    val activity: String,
    val signature: Crawler.Sig,
    val png: ByteArray,
    val width: Int,
    val height: Int,
    /** The taps that lead here from the first screen. */
    val path: List<Locator>,
    var kind: String = "stack",
) {
    /** Buttons that can be dragged around the screen (a floating bubble), where they were. */
    val drags = mutableListOf<Rect>()
    /** A menu, dialog, drawer or sheet: the id of the screen it opens over. */
    var over: String? = null
    val spots = mutableListOf<Spot>()
    /** The screen rebuilt from its parts (full scrolling content, every element), when the device can. */
    var page: Page? = null
}

class CrawlResult(val app: Options, val screens: List<Screen>, val start: String, val warnings: List<String>)

class Crawler(private val d: Device, private val o: Options, private val clock: () -> Long = System::currentTimeMillis) {
    private val screens = mutableListOf<Screen>()
    private val warnings = mutableListOf<String>()
    private val startedAt = clock()
    private fun timeUp() = clock() - startedAt > o.timeLimitSec * 1000L

    fun run(): CrawlResult {
        val restore = if (o.quietAnimations) runCatching { d.quietAnimations() }.getOrElse { {} } else ({})
        try {
            d.stop(o.pkg)
            d.launch(o.pkg)
            d.pause(1500)
            val first = settle() ?: throw OnepeekException("The app opened, but the screen couldn't be read. Unlock the phone and keep it awake, then run this again.")
            if (first.pkg != o.pkg) throw OnepeekException("${o.pkg} didn't come to the front (the screen shows ${first.pkg}). Is the app installed?")
            val start = capture(first, emptyList())
            o.log("+ ${start.name}")
            val queue = ArrayDeque(listOf(start))
            while (queue.isNotEmpty() && !timeUp() && screens.size < o.maxScreens) explore(queue.removeFirst(), queue)
            if (timeUp()) warnings += "Stopped after ${o.timeLimitSec / 60} minutes; some screens may be missing (raise the time limit)."
            if (screens.size >= o.maxScreens) warnings += "Stopped at ${o.maxScreens} screens (raise maxScreens for more)."
            markKinds()
            return CrawlResult(o, screens.toList(), start.id, warnings.toList())
        } finally {
            runCatching { restore() }
        }
    }

    private fun explore(s: Screen, queue: ArrayDeque<Screen>) {
        if (!ensureAt(s)) { warnings += "Couldn't get back to \"${s.name}\" to try its buttons."; return }
        // Fill the form first: buttons like "Continue" are often disabled until the fields have text.
        val here = settle()?.let { fillInputs(it); settle() ?: it } ?: return
        val targets = tapTargets(here).take(o.maxTapsPerScreen)
        val formHere = here.all().any { it.editable && it.enabled && it.pkg == o.pkg }
        var moved = false
        for ((i, t) in targets.withIndex()) {
            if (timeUp() || screens.size >= o.maxScreens) return
            if (i > 0 && !ensureAt(s, trustHere = !moved)) { warnings += "Lost the way back to \"${s.name}\" after ${i} taps."; return }
            moved = false
            val now = settle() ?: continue
            fillInputs(now)
            val before = settle() ?: now
            val node = find(before, t) ?: continue
            d.tap(node.bounds.cx, node.bounds.cy)
            d.pause(500)
            var after = settle() ?: continue
            val label = t.label.ifBlank { "Button" }
            if (after.pkg.isNotEmpty() && after.pkg != o.pkg) {
                s.spots += Spot(t.bounds, label, external = appName(after.pkg))
                o.log("  ${label} -> outside the app (${after.pkg})")
                d.back(); d.pause(600)
                continue
            }
            if (hostFiles(after)) {
                o.log("  ${label} -> files of this computer, not the app's: left out")
                d.back(); d.pause(500)
                continue
            }
            var known = identify(after)
            // A drawer, a bottom sheet or an expanded section: the screen is still there, with new buttons on it.
            if (known?.id == s.id && (actions(after) - actions(before)).size >= 2) known = null
            if (System.getProperty("onepeek.debugDir") != null) o.log("    tap '${t.label}' on ${s.name} @${node.bounds} -> ${known?.name ?: "NEW"} gained=${actions(after) - actions(before)} windows=${after.children.size}/${after.cls}")
            // A walkthrough: Next shows the next page of the same layout. Keep pressing it until the app moves on.
            var taps = 1
            if (known?.id == s.id && STEP.containsMatchIn(label)) {
                val act = d.activity() ?: ""
                var prev = sig(before, act).body
                // Pages of a walkthrough look alike (one may pass for a page already seen): go on while the
                // button is still there and each press shows something new.
                while (taps < 12 && known?.id != null && known?.activity == s.activity) {
                    val body = sig(after, act).body
                    if (body == prev) break // pressing it changes nothing
                    prev = body
                    val again = find(after, t) ?: break
                    d.tap(again.bounds.cx, again.bounds.cy); d.pause(500)
                    after = settle() ?: break
                    taps++
                    if (after.pkg.isNotEmpty() && after.pkg != o.pkg) break
                    known = identify(after)
                }
                if (taps > 1) o.log("  ${label} x$taps -> ${known?.name ?: "new screen"}")
            }
            // Looks like the same screen, but something opened or moved (a drawer still sliding in): start the next tap afresh.
            moved = actions(after) != actions(before) || taps > 1
            if (known?.id == s.id) continue // nothing changed: a toggle, a field, a no-op
            // A form sent from here, back on a screen already found that now shows something new (the task
            // just added in its list): that's the screen after the change, worth keeping as well.
            var after2: String? = null
            if (known != null && formHere && Options.SUBMIT.containsMatchIn(label)) {
                val base = known!!.name.substringBefore(" · ")
                val fresh = sig(after, d.activity() ?: "").body - known!!.signature.body
                if (fresh.isNotEmpty() && screens.count { it.name.startsWith("$base · ") } < 3) { after2 = "$base · " + (labelName(label) ?: "after"); known = null }
            }
            val target = known ?: capture(after, s.path + List(taps) { t }, s, after2).also { queue += it; o.log("+ ${it.name}  (${label} on ${s.name})") }
            if (s.spots.none { it.to == target.id && it.label == label }) s.spots += Spot(t.bounds, label, to = target.id)
        }
    }

    /** Get the phone to screen [s]: it may be there already, one Back away, or a replay from launch. */
    private fun ensureAt(s: Screen, trustHere: Boolean = true): Boolean {
        if (trustHere) settle()?.let { if (identify(it)?.id == s.id) return true }
        d.back(); d.pause(500)
        settle()?.let { if (it.pkg == o.pkg && identify(it)?.id == s.id) return true }
        d.stop(o.pkg); d.launch(o.pkg); d.pause(1500)
        // Replay the taps that led here. A step whose button is gone was already done (an app that
        // remembers the sign-in opens past it), so skip it; stop as soon as the screen is reached.
        for (step in s.path) {
            val now = settle() ?: return false
            if (identify(now)?.id == s.id) return true
            fillInputs(now)
            val node = find(settle() ?: now, step) ?: continue
            d.tap(node.bounds.cx, node.bounds.cy)
            d.pause(500)
        }
        return settle()?.let { identify(it)?.id == s.id } ?: false
    }

    // ── reading the screen ────────────────────────────────────────────────
    /** Read the screen once it stops changing. */
    private fun settle(): UiNode? {
        var prev: String? = null
        var root: UiNode? = null
        // Stable = two reads in a row alike. A screen with nothing between its top and bottom bars is
        // usually still loading (a tab whose list comes from a database or the network), so give it longer.
        for (i in 0 until 16) {
            val raw = d.dump()
            val r = UiDump.parse(raw)
            if (r != null) {
                root = r
                val norm = raw.replace(Regex("""\s+(focused|selected)="\w+""""), "")
                if (norm == prev && (i >= 5 || !blank(r))) return r
                prev = norm
            }
            d.pause(300)
        }
        return root
    }

    /** Nothing to read or tap in the middle of the screen (between 15% and 85% of its height). */
    private fun blank(root: UiNode): Boolean {
        val h = root.bounds.h
        if (h <= 0) return false
        return root.all().none { n ->
            (n.text.isNotBlank() || n.desc.isNotBlank() || n.clickable) && n.bounds.cy > h * 0.15 && n.bounds.cy < h * 0.85
        }
    }

    private fun capture(root: UiNode, path: List<Locator>, from: Screen? = null, name: String? = null): Screen {
        if (d.keyboardShown()) { d.back(); d.pause(400) }
        val tree = settle() ?: root
        val png = d.screenshot()
        val act = d.activity() ?: ""
        val s = Screen("s${screens.size}", uniqueName(name ?: nameOf(tree, act, path)), act.substringAfter('/'), sig(tree, act), png,
            tree.bounds.w.coerceAtLeast(1), tree.bounds.h.coerceAtLeast(1), path)
        s.page = runCatching { d.page() }.getOrNull()
        // Opened over the screen it came from: the viewer shows it as a popup there, not as a page.
        if (from != null && overlay(tree)) s.over = from.over ?: from.id
        screens += s
        if (s.over == null) runCatching { s.drags += draggables(tree, s) }
        return s
    }

    private fun identify(root: UiNode): Screen? {
        val now = sig(root, d.activity() ?: "")
        return screens.mapNotNull { s -> score(s.signature, now)?.let { s to it } }.maxByOrNull { it.second }?.first
    }

    /**
     * Small floating buttons that follow the finger (a chat bubble, a movable + or mic button): each one is
     * dragged once, and kept as draggable only if it really moved; then it's put back where it was.
     */
    private fun draggables(root: UiNode, s: Screen): List<Rect> {
        val screen = root.bounds
        // Inside a list a drag scrolls the list, which would look like the button moving.
        val scrolling = root.all().filter { it.scrollable }.flatMap { it.all().toList() }.toSet()
        val cands = root.all().filter {
            it.clickable && it.enabled && !it.editable && it.pkg == o.pkg && it !in scrolling && onScreen(root, it) &&
                it.bounds.w in 32..260 && it.bounds.h in 32..260 && it.bounds.w.toDouble() / it.bounds.h in 0.6..1.7 &&
                it.bounds.t > screen.h * 0.15
        }.take(3).toList()
        val out = ArrayList<Rect>()
        for (c in cands) {
            val b = c.bounds
            val tx = if (b.cx > screen.w / 2) b.cx - 160 else b.cx + 160
            val ty = if (b.cy > screen.h / 2) b.cy - 160 else b.cy + 160
            if (!d.drag(b.cx, b.cy, tx, ty)) break
            val now = settle() ?: break
            val moved = now.all().filter { it.clickable && it.cls == c.cls && it.label() == c.label() }
                .minByOrNull { Math.abs(it.bounds.cx - tx) + Math.abs(it.bounds.cy - ty) }
            if (moved != null && Math.abs(moved.bounds.cx - b.cx) + Math.abs(moved.bounds.cy - b.cy) > 60 &&
                Math.abs(moved.bounds.cx - tx) + Math.abs(moved.bounds.cy - ty) < 140) {
                out += b
                d.drag(moved.bounds.cx, moved.bounds.cy, b.cx, b.cy); settle()
            } else if (identify(now)?.id != s.id) break // the drag did something else: leave the rest
        }
        return out
    }

    /** A dialog or menu window, or a drawer or sheet with a shade under it covering the screen. */
    private fun overlay(root: UiNode): Boolean {
        if (root.cls == "window" && root.children.count { it.pkg == o.pkg } > 1) return true
        val screen = root.bounds
        val all = root.all().toList()
        val shade = all.indexOfLast { it !== root && it.clickable && it.bounds.area >= screen.area * 0.9 && it.pkg == o.pkg }
        return shade >= 0 && all.drop(shade + 1).any { it.clickable }
    }

    /** The app is showing the computer's own folders (a file browser gone up past its storage). */
    private fun hostFiles(root: UiNode): Boolean {
        if (o.hostNames.isEmpty()) return false
        val shown = root.all().flatMap { sequenceOf(it.text, it.desc) }.map { it.trim() }.filter { it.isNotEmpty() }.toSet()
        return shown.count { t -> o.hostNames.any { n -> t == n || t.startsWith("$n ") || t.startsWith("Folder $n") } } >= 3
    }

    private fun actions(root: UiNode): Set<String> =
        root.all().filter { it.clickable && it.enabled && it.pkg == o.pkg && onScreen(root, it) }.map { it.label() }.filter { it.isNotBlank() }.toSet()

    private fun tapTargets(root: UiNode): List<Locator> {
        val screen = root.bounds
        // With a dialog or menu open, its buttons are what there is to try: a tap outside it only closes it.
        val scope = if (root.cls == "window") root.children.lastOrNull { it.pkg == o.pkg } ?: root else root
        // A drawer or sheet over the screen has a shade under it that covers the whole screen: what's
        // under the shade can't be tapped, so only what's drawn after it counts.
        val all = scope.all().toList()
        val shade = all.indexOfLast { it.clickable && it.bounds.area >= screen.area * 0.9 && it !== scope }
        val nodes = all.drop(shade + 1).filter { n ->
            n.clickable && n.enabled && !n.editable && n.pkg == o.pkg && n.bounds.area > 0 &&
                screen.contains(n.bounds) && n.bounds.area < screen.area * 0.6
        }.toList()
        val seen = HashSet<Rect>()
        return nodes.map { Locator(it.resId, it.label(), it.cls, it.bounds) }
            .filter { seen.add(it.bounds) }
            .filterNot { o.skip.containsMatchIn(it.label) || o.skip.containsMatchIn(it.resId.substringAfterLast('/').replace('_', ' ')) }
            // Navigation first: bottom bars and top bars lead to the most new screens. Buttons that move a
            // form forward (Continue, Sign in…) last: past a sign-in there's often no coming back.
            .sortedWith(compareBy({ if (FORWARD.containsMatchIn(it.label)) 2 else if (it.bounds.t > screen.h * 0.85 || it.bounds.b < screen.h * 0.15) 0 else 1 }, { it.bounds.t }, { it.bounds.l }))
    }

    private fun find(root: UiNode, l: Locator): UiNode? {
        val cands = root.all().filter { it.clickable && it.enabled && it.pkg == o.pkg }.toList()
        return cands.firstOrNull { l.resId.isNotEmpty() && it.resId == l.resId && it.label() == l.label }
            ?: cands.firstOrNull { l.label.isNotEmpty() && it.label() == l.label }
            ?: cands.firstOrNull { it.bounds == l.bounds }
            // Nearby element of the same kind, but never one that says something else.
            ?: cands.filter { it.cls == l.cls && (l.label.isEmpty() || it.label().isEmpty() || it.label() == l.label) }.minByOrNull { Math.abs(it.bounds.cx - l.bounds.cx) + Math.abs(it.bounds.cy - l.bounds.cy) }
                ?.takeIf { Math.abs(it.bounds.cx - l.bounds.cx) + Math.abs(it.bounds.cy - l.bounds.cy) < 40 }
    }

    /** Type demo values into empty fields, so buttons like "Continue" get past forms. */
    private fun fillInputs(root: UiNode) {
        var typed = false
        for (f in root.all().filter { it.editable && it.enabled && it.pkg == o.pkg && it.bounds.area > 0 && it.text.isBlank() }) {
            val key = listOf(f.hint, f.desc, f.resTail, f.label()).joinToString(" ").lowercase()
            // A search box isn't part of a form: typing into one opens search over the whole screen.
            if (key.contains("search")) continue
            val value = if (f.password) o.inputs["password"] else o.inputs.entries.firstOrNull { key.contains(it.key.lowercase()) }?.value ?: Options.ANY_FIELD
            if (value == null) continue
            d.tap(f.bounds.cx, f.bounds.cy); d.pause(250)
            d.type(value); d.pause(250)
            typed = true
        }
        if (typed && d.keyboardShown()) { d.back(); d.pause(400) }
    }

    // ── naming and grouping ───────────────────────────────────────────────
    /** The screen's title; failing that, what the button that led here says; failing that, its activity's name. */
    private fun nameOf(root: UiNode, act: String, path: List<Locator>): String {
        // A dialog or menu over a screen: it has the screen's title under it, so name it after its button.
        val over = root.cls == "window" && root.children.count { it.pkg == root.pkg } > 1
        if (over) path.lastOrNull()?.let { labelName(it.label) }?.let { return clean(it) }
        // The same title as a screen already found (a drawer open over it, a sheet): name it after its button.
        titleOf(root)?.let { t -> val c = clean(t); if (screens.none { it.name == c }) return c else path.lastOrNull()?.let { labelName(it.label) }?.let { return clean(it) }; return c }
        if (path.isEmpty() && o.name.isNotBlank()) return clean(o.name)
        path.lastOrNull()?.let { labelName(it.label) }?.let { return clean(it) }
        val a = act.substringAfterLast('.').removeSuffix("Activity").removeSuffix("Fragment")
        return a.replace(Regex("([a-z])([A-Z])"), "$1 $2").ifBlank { "Screen" }
    }
    private fun labelName(label: String): String? {
        val t = label.replace(Regex("""\b[Tt]ab \d+ of \d+\b"""), "").replace(Regex("""^(?i)(open|show|view|go to)\s+(?=\S)"""), "")
            .replace(Regex("""[${'$'}₹€£¥]\s?[\d.,]+|\d+%\s*off|\b\d[\d.,]*\b"""), " ")
            .replace(Regex("""\s+"""), " ").trim()
        if (t.length < 2) return null
        val words = t.split(' ')
        return if (words.size > 4) words.take(4).joinToString(" ") else t
    }
    private fun clean(s: String): String {
        val t = s.replace(Regex("\\s+"), " ").trim()
        if (t.length <= 32) return t
        // Cut at a word, not in the middle of one.
        val cut = t.take(33).lastIndexOf(' ')
        return (if (cut >= 12) t.take(cut) else t.take(32)).trimEnd(' ', ':', ',', '-', '·')
    }
    private fun uniqueName(n: String): String {
        if (screens.none { it.name == n }) return n
        var i = 2
        while (screens.any { it.name == "$n $i" }) i++
        return "$n $i"
    }
    private fun appName(pkg: String) = when {
        pkg.contains("chrome") || pkg.contains("browser") -> "the browser"
        pkg.contains("dialer") || pkg.contains("telecom") -> "the phone dialer"
        pkg.contains("gm") || pkg.contains("mail") -> "an email app"
        pkg.contains("maps") -> "Maps"
        pkg.contains("packageinstaller") || pkg.contains("permissioncontroller") -> "a permission prompt"
        else -> pkg
    }

    private fun markKinds() {
        val auth = Regex("(?i)(log ?in|sign ?in|sign ?up|register|otp|verif|welcome|onboard|auth|password)")
        for (s in screens) if (auth.containsMatchIn(s.name) || auth.containsMatchIn(s.activity)) s.kind = "auth"
        // Screens opened from a bottom bar are tabs.
        for (s in screens) for (sp in s.spots) {
            val t = screens.firstOrNull { it.id == sp.to } ?: continue
            if (sp.bounds.t > s.height * 0.85 && t.kind != "auth") t.kind = "tabs"
        }
    }

    /** What identifies a screen: its activity, its title, and how many of each kind of element it has. */
    data class Sig(val activity: String, val title: String, val struct: Set<String>, val texts: Set<String>, val windows: Int = 1,
                   /** All the words shown, to notice a screen that now shows more (an item just added). */
                   val body: Set<String> = emptySet())

    companion object {
        private val TITLE_ID = Regex("(?i)(toolbar|title|action_bar|app_bar|header)")
        /** The button that turns the page of a walkthrough. */
        private val STEP = Regex("""(?i)^\s*(next|skip|continue)\b|^\s*[›>→]\s*$""")
        private val FORWARD = Regex("(?i)^\\s*(continue|next|sign ?in|log ?in|sign ?up|register|verify|submit|get started|start|done|finish|confirm|proceed|let.?s go)\\b")
        private val NUMBERS = Regex("^[\\d\\s:.,%₹\$€£+-]+\$")

        /** The screen's title: a toolbar/title element, else the biggest fixed text near the top. */
        fun titleOf(root: UiNode): String? {
            val h = root.bounds.h
            // Only what is on screen: a closed drawer often stays laid out just past the edge.
            val seen = { n: UiNode -> n.bounds.w > 0 && n.bounds.l >= root.bounds.l - 2 && n.bounds.r <= root.bounds.r + 2 }
            root.all().firstOrNull { n -> TITLE_ID.containsMatchIn(n.resTail) && n.text.isNotBlank() && seen(n) }?.let { return it.text }
            // A toolbar or action bar whose title is an unnamed text inside it.
            root.all().filter { TITLE_ID.containsMatchIn(it.resTail) && it.text.isBlank() && it.bounds.t < h * 0.25 }
                .firstNotNullOfOrNull { bar -> bar.all().firstOrNull { !it.clickable && it.text.trim().length in 2..40 && !NUMBERS.matches(it.text) }?.text }
                ?.let { return it }
            return root.all().filter { n ->
                n.text.length in 2..32 && seen(n) && n.bounds.t < h * 0.25 && (n.bounds.t > h * 0.03 || n.bounds.h >= h * 0.03) && n.bounds.h < h * 0.1 && !n.clickable && !NUMBERS.matches(n.text)
            }.maxByOrNull { it.bounds.h }?.text
        }

        fun sig(root: UiNode, activity: String): Sig {
            val h = root.bounds.h.coerceAtLeast(1)
            val counts = HashMap<String, Int>()
            val struct = HashSet<String>()
            val texts = HashSet<String>()
            // With a dialog or menu open, it's what's shown: two menus over the same screen are two screens.
            val apps = if (root.cls == "window") root.children.filter { it.pkg == root.pkg } else emptyList()
            val shown = if (apps.size > 1) apps.last() else root
            for (n in shown.all()) {
                // What's off screen (a closed drawer, the next page of a pager) isn't part of what's shown.
                if (n !== root && !onScreen(root, n)) continue
                val k = n.cls.substringAfterLast('.') + "|" + n.resTail
                val i = (counts[k] ?: 0) + 1; counts[k] = i
                struct += "$k#$i"
                // What the buttons say, and the fixed text in the top and bottom bars, tells screens apart.
                val t = if (n.clickable) n.label() else n.text.ifBlank { n.desc }.trim()
                if (t.isNotEmpty() && t.length <= 40 && (n.clickable || n.bounds.t < h * 0.2 || n.bounds.t > h * 0.85)) texts += norm(t)
            }
            // A dialog or menu open over the screen is another window: that's a different screen.
            val windows = if (root.cls == "window") root.children.count { it.pkg == root.pkg }.coerceAtLeast(1) else 1
            val body = shown.all().filter { onScreen(root, it) && !it.editable }.map { it.text.ifBlank { it.desc }.trim() }
                .filter { it.length in 2..60 }.map(::norm).toSet()
            return Sig(activity.substringAfter('/'), titleOf(root)?.let(::norm) ?: "", struct, texts, windows, body)
        }

        /** The middle of [n] is on the screen. */
        fun onScreen(root: UiNode, n: UiNode): Boolean {
            val b = n.bounds; val r = root.bounds
            return b.w > 0 && b.h > 0 && b.cx >= r.l && b.cx < r.r && b.cy >= r.t && b.cy < r.b
        }

        private fun norm(t: String) = t.lowercase().replace(Regex("\\d+"), "#").replace(Regex("\\s+"), " ")

        /** How alike two screens are (higher is closer), or null if they are different screens. */
        fun score(a: Sig, b: Sig): Double? {
            if (a.activity.isNotEmpty() && b.activity.isNotEmpty() && a.activity != b.activity) return null
            if (a.windows != b.windows) return null
            val st = jaccard(a.struct, b.struct)
            val tx = jaccard(a.texts - a.title - b.title, b.texts - a.title - b.title)
            // Different titles: only the same screen showing other content (one product vs another),
            // with the same layout and the same buttons.
            if (a.title.isNotEmpty() && b.title.isNotEmpty() && a.title != b.title) return if (st >= 0.95 && tx >= 0.75) st + tx + 0.5 * jaccard(a.body, b.body) else null
            // The words shown break ties: a list before and after an item was added.
            return if (st >= 0.75 && tx >= 0.4) st + tx + 0.5 * jaccard(a.body, b.body) else null
        }

        fun jaccard(a: Set<String>, b: Set<String>): Double {
            if (a.isEmpty() && b.isEmpty()) return 1.0
            val inter = a.count { it in b }
            return inter.toDouble() / (a.size + b.size - inter)
        }
    }
}
