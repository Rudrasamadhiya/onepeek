import 'dart:math' as math;
import 'ui.dart';

/// What onepeek needs from a running app. [BrowserDevice] is the real one; tests use a fake.
abstract class Device {
  Future<UiNode?> read();
  Future<List<int>> screenshot();
  Future<void> tap(int x, int y);
  /// A finger drag from one point to another (pages, carousels). Devices that can't swipe do nothing.
  Future<void> swipe(int x1, int y1, int x2, int y2) async {}
  Future<void> back();
  Future<void> type(String text);
  Future<void> launch();
  Future<void> stop();
  Future<void> pause(int ms) => Future.delayed(Duration(milliseconds: ms));
}

class OnepeekException implements Exception {
  final String message;
  OnepeekException(this.message);
  @override
  String toString() => message;
}

/// What to crawl and how far.
class Options {
  final String name;
  final int maxScreens, maxTapsPerScreen, timeLimitSec;
  final RegExp skip;
  final Map<String, String> inputs;
  final void Function(String) log;

  Options({
    required this.name,
    this.maxScreens = 60,
    this.maxTapsPerScreen = 30,
    this.timeLimitSec = 15 * 60,
    RegExp? skip,
    Map<String, String>? inputs,
    void Function(String)? log,
  })  : skip = skip ?? defaultSkip,
        inputs = inputs ?? Map.of(defaultInputs),
        log = log ?? ((_) {});

  /// Never tapped: a real app could charge, post or delete.
  static final defaultSkip = RegExp(
      r'\b(log ?out|sign ?out|delete|remove|uninstall|deactivate|unsubscribe|pay|pay now|purchase|buy( now)?|subscribe|place order|confirm order|checkout now|send|post|publish|share|call|report|block)\b',
      caseSensitive: false);

  /// Typed into empty fields, by keyword found in the field's hint, label or id. Passwords only if you give one.
  static const defaultInputs = {
    'otp': '123456', 'code': '123456', 'pin': '1234',
    'email': 'demo@example.com', 'mail': 'demo@example.com',
    'phone': '9876543210', 'mobile': '9876543210', 'number': '9876543210',
    'name': 'Demo User', 'user': 'demo', 'search': 'demo',
    'address': '1 Demo Street', 'city': 'Demo City', 'zip': '100001', 'pincode': '100001',
  };
}

/// How to find a tapped element again on a later visit.
class Locator {
  final String resId, label, cls;
  final Rect bounds;
  /// A swipe to the next page rather than a tap.
  final bool swipe;
  Locator(this.resId, this.label, this.cls, this.bounds, {this.swipe = false});
}

class Spot {
  final Rect bounds;
  final String label;
  final String? to, external;
  Spot(this.bounds, this.label, {this.to, this.external});
}

class Screen {
  final String id;
  String name;
  final Sig signature;
  final List<int> image;
  final int width, height;
  final List<Locator> path;
  String kind = 'stack';
  final spots = <Spot>[];
  Screen(this.id, this.name, this.signature, this.image, this.width, this.height, this.path);
}

class CrawlResult {
  final Options app;
  final List<Screen> screens;
  final String start;
  final List<String> warnings;
  CrawlResult(this.app, this.screens, this.start, this.warnings);
}

/// What identifies a screen: its title, and how many of each kind of element it has.
class Sig {
  final String title;
  final Set<String> struct, texts;
  Sig(this.title, this.struct, this.texts);
}

/// Opens the app, taps every button breadth-first, and records each new screen and where every button leads.
class Crawler {
  final Device d;
  final Options o;
  final screens = <Screen>[];
  final _warnings = <String>[];
  final _clock = Stopwatch()..start();
  Crawler(this.d, this.o);

  bool _timeUp() => _clock.elapsed.inSeconds > o.timeLimitSec;

  Future<CrawlResult> run() async {
    await d.stop();
    await d.launch();
    final first = await _settle();
    if (first == null) throw OnepeekException("The app opened, but its screen couldn't be read.");
    final start = await _capture(first, const []);
    o.log('+ ${start.name}');
    final queue = <Screen>[start];
    while (queue.isNotEmpty && !_timeUp() && screens.length < o.maxScreens) {
      await _explore(queue.removeAt(0), queue);
    }
    if (_timeUp()) _warnings.add('Stopped after ${o.timeLimitSec ~/ 60} minutes; some screens may be missing (raise --minutes).');
    if (screens.length >= o.maxScreens) _warnings.add('Stopped at ${o.maxScreens} screens (raise --max-screens for more).');
    _markKinds();
    return CrawlResult(o, List.of(screens), start.id, List.of(_warnings));
  }

  Future<void> _explore(Screen s, List<Screen> queue) async {
    if (!await _ensureAt(s)) {
      _warnings.add('Couldn\'t get back to "${s.name}" to try its buttons.');
      return;
    }
    // Fill the form first: buttons like "Continue" are often disabled until the fields have text.
    var here = await _settle();
    if (here == null) return;
    if (await _fillInputs(here)) here = await _settle() ?? here;
    final targets = _tapTargets(here).take(o.maxTapsPerScreen).toList();
    if (targets.isEmpty) return _swipeThrough(s, here, queue);
    for (var i = 0; i < targets.length; i++) {
      final t = targets[i];
      if (_timeUp() || screens.length >= o.maxScreens) return;
      if (i > 0 && !await _ensureAt(s)) {
        _warnings.add('Lost the way back to "${s.name}" after $i taps.');
        return;
      }
      final now = await _settle();
      if (now == null) continue;
      await _fillInputs(now);
      final node = _find(await _settle() ?? now, t);
      if (node == null) continue;
      await d.tap(node.bounds.cx, node.bounds.cy);
      await d.pause(400);
      final after = await _settle();
      if (after == null) continue;
      final label = t.label.isEmpty ? 'Button' : t.label;
      if (after.pkg != 'app') {
        s.spots.add(Spot(t.bounds, label, external: _outsideName(after.pkg)));
        o.log('  $label -> outside the app (${after.pkg})');
        await d.back();
        await d.pause(500);
        continue;
      }
      final known = _identify(after);
      if (known?.id == s.id) continue; // nothing changed: a toggle, a field, a no-op
      Screen target;
      if (known != null) {
        target = known;
      } else {
        target = await _capture(after, [...s.path, t]);
        queue.add(target);
        o.log('+ ${target.name}  ($label on ${s.name})');
      }
      if (!s.spots.any((p) => p.to == target.id && p.label == label)) s.spots.add(Spot(t.bounds, label, to: target.id));
    }
  }

  /// A screen with nothing to tap is often a set of pages to swipe through (a welcome tour, a gallery),
  /// with a button only on the last page. Swipe until the screen changes or a button turns up, then tap it.
  Future<void> _swipeThrough(Screen s, UiNode here, List<Screen> queue) async {
    final w = here.bounds.w, h = here.bounds.h;
    if (w <= 0 || h <= 0) return;
    final steps = <Locator>[];
    var now = here;
    for (var i = 0; i < 8 && !_timeUp() && screens.length < o.maxScreens; i++) {
      final step = Locator('', 'Swipe', '', Rect(w ~/ 2 - 1, h ~/ 2 - 1, w ~/ 2 + 1, h ~/ 2 + 1), swipe: true);
      await _do(now, step);
      steps.add(step);
      final after = await _settle();
      if (after == null || after.pkg != 'app') return;
      now = after;
      final known = _identify(after);
      if (known?.id != s.id) {
        _link(s, known ?? await _newScreen(after, [...s.path, ...steps], 'Swipe', s, queue), step.bounds, 'Swipe');
        return;
      }
      // A button that turned up, or else the page itself when it can be tapped (a tour's last page).
      final whole = after.all().where((n) => n.clickable && n.enabled && n.pkg == 'app' && n.bounds.contains(Rect(w ~/ 2, h ~/ 2, w ~/ 2, h ~/ 2))).lastOrNull;
      final t = _tapTargets(after).firstOrNull ?? (whole == null ? null : Locator(whole.resId, whole.label(), whole.cls, whole.bounds));
      if (t == null) continue;
      final node = _find(after, t);
      if (node == null) continue;
      await d.tap(node.bounds.cx, node.bounds.cy);
      await d.pause(400);
      final next = await _settle();
      if (next == null || next.pkg != 'app') return;
      final label = t.label.isEmpty ? 'Button' : t.label;
      final k = _identify(next);
      if (k?.id == s.id) continue;
      _link(s, k ?? await _newScreen(next, [...s.path, ...steps, t], label, s, queue), t.bounds, label);
      return;
    }
  }

  Future<Screen> _newScreen(UiNode root, List<Locator> path, String label, Screen from, List<Screen> queue) async {
    final target = await _capture(root, path);
    queue.add(target);
    o.log('+ ${target.name}  ($label on ${from.name})');
    return target;
  }

  void _link(Screen s, Screen target, Rect bounds, String label) {
    if (!s.spots.any((p) => p.to == target.id && p.label == label)) s.spots.add(Spot(bounds, label, to: target.id));
  }

  /// Do one step of a path: a swipe from right to left across the middle, or a tap on its button.
  Future<bool> _do(UiNode here, Locator step) async {
    if (step.swipe) {
      final w = here.bounds.w, h = here.bounds.h;
      await d.swipe((w * 0.85).round(), h ~/ 2, (w * 0.15).round(), h ~/ 2);
      await d.pause(500);
      return true;
    }
    final node = _find(here, step);
    if (node == null) return false;
    await d.tap(node.bounds.cx, node.bounds.cy);
    await d.pause(400);
    return true;
  }

  /// Get to screen [s]: it may be there already, one Back away, or a replay from launch.
  Future<bool> _ensureAt(Screen s) async {
    var now = await _settle();
    if (now != null && _identify(now)?.id == s.id) return true;
    await d.back();
    await d.pause(400);
    now = await _settle();
    if (now != null && now.pkg == 'app' && _identify(now)?.id == s.id) return true;
    await d.stop();
    await d.launch();
    // Replay the taps that led here. A step whose button is gone was already done (an app that
    // remembers the sign-in opens past it), so skip it; stop as soon as the screen is reached.
    for (final step in s.path) {
      final here = await _settle();
      if (here == null) return false;
      if (_identify(here)?.id == s.id) return true;
      if (!step.swipe) await _fillInputs(here);
      await _do(step.swipe ? here : await _settle() ?? here, step);
    }
    now = await _settle();
    return now != null && _identify(now)?.id == s.id;
  }

  /// Read the screen once it stops changing.
  Future<UiNode?> _settle() async {
    String? prev;
    UiNode? root;
    // Stable = two reads in a row alike. A screen with nothing between its top and bottom bars is
    // usually still loading (a list from the network), so give it longer.
    for (var i = 0; i < 18; i++) {
      final r = await d.read();
      if (r != null) {
        root = r;
        final f = r.fingerprint();
        if (f == prev && (i >= 6 || !_blank(r))) return r;
        prev = f;
      }
      await d.pause(250);
    }
    return root;
  }

  /// Nothing to read or tap in the middle of the screen (between 15% and 85% of its height).
  bool _blank(UiNode root) {
    final h = root.bounds.h;
    if (h <= 0) return false;
    return !root.all().any((n) =>
        (n.text.trim().isNotEmpty || n.desc.trim().isNotEmpty || n.clickable) && n.bounds.cy > h * 0.15 && n.bounds.cy < h * 0.85);
  }

  Future<Screen> _capture(UiNode root, List<Locator> path) async {
    final img = await d.screenshot();
    final s = Screen('s${screens.length}', _uniqueName(_nameOf(root, path)), sig(root), img,
        math.max(1, root.bounds.w), math.max(1, root.bounds.h), path);
    screens.add(s);
    return s;
  }

  Screen? _identify(UiNode root) {
    final now = sig(root);
    Screen? best;
    double bestScore = -1;
    for (final s in screens) {
      final v = score(s.signature, now);
      if (v != null && v > bestScore) {
        best = s;
        bestScore = v;
      }
    }
    return best;
  }

  List<Locator> _tapTargets(UiNode root) {
    final screen = root.bounds;
    final nodes = root.all().where((n) =>
        n.clickable && n.enabled && !n.editable && n.pkg == 'app' && n.bounds.area > 0 &&
        screen.contains(n.bounds) && n.bounds.area < screen.area * 0.6);
    final seen = <Rect>{};
    final out = [
      for (final n in nodes)
        if (seen.add(n.bounds)) Locator(n.resId, n.label(), n.cls, n.bounds)
    ].where((l) => !o.skip.hasMatch(l.label) && !o.skip.hasMatch(l.resTailWords)).toList();
    // Navigation first: bottom bars and top bars lead to the most new screens. Buttons that move a
    // form forward (Continue, Sign in…) last: past a sign-in there's often no coming back.
    int bar(Locator l) => _forward.hasMatch(l.label) ? 2 : (l.bounds.t > screen.h * 0.85 || l.bounds.b < screen.h * 0.15) ? 0 : 1;
    out.sort((a, b) {
      final c = bar(a).compareTo(bar(b));
      if (c != 0) return c;
      final t = a.bounds.t.compareTo(b.bounds.t);
      return t != 0 ? t : a.bounds.l.compareTo(b.bounds.l);
    });
    return out;
  }

  UiNode? _find(UiNode root, Locator l) {
    final c = root.all().where((n) => n.clickable && n.enabled && n.pkg == 'app').toList();
    for (final n in c) {
      if (l.resId.isNotEmpty && n.resId == l.resId && n.label() == l.label) return n;
    }
    for (final n in c) {
      if (l.label.isNotEmpty && n.label() == l.label) return n;
    }
    for (final n in c) {
      if (n.bounds == l.bounds) return n;
    }
    UiNode? near;
    var best = 40;
    // Nearby element of the same kind, but never one that says something else.
    for (final n in c.where((n) => n.cls == l.cls && (l.label.isEmpty || n.label().isEmpty || n.label() == l.label))) {
      final dist = (n.bounds.cx - l.bounds.cx).abs() + (n.bounds.cy - l.bounds.cy).abs();
      if (dist < best) {
        best = dist;
        near = n;
      }
    }
    return near;
  }

  /// Type demo values into empty fields, so buttons like "Continue" get past forms.
  Future<bool> _fillInputs(UiNode root) async {
    var typed = false;
    for (final f in root.all().where((n) => n.editable && n.enabled && n.pkg == 'app' && n.bounds.area > 0 && n.text.trim().isEmpty)) {
      final key = [f.hint, f.desc, f.resTail, f.label()].join(' ').toLowerCase();
      String? value;
      if (f.password) {
        value = o.inputs['password'];
      } else {
        for (final e in o.inputs.entries) {
          if (key.contains(e.key.toLowerCase())) {
            value = e.value;
            break;
          }
        }
      }
      if (value == null) continue;
      await d.tap(f.bounds.cx, f.bounds.cy);
      await d.pause(200);
      await d.type(value);
      await d.pause(200);
      typed = true;
    }
    return typed;
  }

  /// The screen's title; failing that, what the button that led here says; failing that, the app's name.
  String _nameOf(UiNode root, List<Locator> path) {
    final t = titleOf(root) ?? (path.isEmpty ? o.name : labelName(path.last.label)) ?? o.name;
    return t.replaceAll(RegExp(r'\s+'), ' ').trim().let((s) => s.length > 32 ? s.substring(0, 32) : s);
  }

  /// A button's label as a screen name: without "Tab 2 of 5", prices and counts; the first few words.
  static String? labelName(String label) {
    var t = label.replaceAll(RegExp(r'\b[Tt]ab \d+ of \d+\b'), '').replaceAll(RegExp(r'[\$₹€£¥]\s?[\d.,]+|\d+%\s*off|\b\d[\d.,]*\b'), ' ');
    t = t.replaceAll(RegExp(r'\s+'), ' ').trim();
    if (t.length < 2) return null;
    final words = t.split(' ');
    return words.length > 4 ? words.take(4).join(' ') : t;
  }

  String _uniqueName(String n) {
    if (!screens.any((s) => s.name == n)) return n;
    var i = 2;
    while (screens.any((s) => s.name == '$n $i')) {
      i++;
    }
    return '$n $i';
  }

  String _outsideName(String pkg) {
    if (pkg.startsWith('mailto')) return 'an email app';
    if (pkg.startsWith('tel')) return 'the phone dialer';
    if (pkg.contains('maps')) return 'Maps';
    return 'the browser';
  }

  void _markKinds() {
    final auth = RegExp(r'(log ?in|sign ?in|sign ?up|register|otp|verif|welcome|onboard|auth|password)', caseSensitive: false);
    for (final s in screens) {
      if (auth.hasMatch(s.name)) s.kind = 'auth';
    }
    // Screens opened from a bottom bar are tabs.
    for (final s in screens) {
      for (final sp in s.spots) {
        final t = screens.where((x) => x.id == sp.to).firstOrNull;
        if (t != null && sp.bounds.t > s.height * 0.85 && t.kind != 'auth') t.kind = 'tabs';
      }
    }
  }

  static final _forward = RegExp(r'^\s*(continue|next|sign ?in|log ?in|sign ?up|register|verify|submit|get started|start|done|finish|confirm|proceed|let.?s go)\b', caseSensitive: false);
  static final _numbers = RegExp(r'^[\d\s:.,%₹$€£+-]+$');

  /// The screen's title: an app-bar heading, else the biggest fixed text near the top.
  static String? titleOf(UiNode root) {
    final h = root.bounds.h;
    final heading = root.all().where((n) => n.cls == 'Heading' && n.text.trim().length >= 2 && n.bounds.t < h * 0.25).firstOrNull;
    if (heading != null) return heading.text.trim();
    UiNode? best;
    for (final n in root.all()) {
      final t = (n.text.trim().isEmpty ? n.desc : n.text).trim();
      if (t.length >= 2 && t.length <= 32 && n.bounds.t < h * 0.25 && (n.bounds.t > h * 0.03 || n.bounds.h >= h * 0.03) &&
          !n.clickable && !n.editable && !_numbers.hasMatch(t)) {
        if (best == null || n.bounds.h > best.bounds.h) best = n;
      }
    }
    return best == null ? null : (best.text.trim().isEmpty ? best.desc : best.text).trim();
  }

  static Sig sig(UiNode root) {
    final h = math.max(1, root.bounds.h);
    final counts = <String, int>{};
    final struct = <String>{}, texts = <String>{};
    for (final n in root.all()) {
      final k = '${n.cls}|${n.resTail}';
      final i = (counts[k] ?? 0) + 1;
      counts[k] = i;
      struct.add('$k#$i');
      // What the buttons say, and the fixed text in the top and bottom bars, tells screens apart.
      final t = n.clickable ? n.label() : (n.text.trim().isEmpty ? n.desc : n.text).trim();
      if (t.isNotEmpty && t.length <= 40 && (n.clickable || n.bounds.t < h * 0.2 || n.bounds.t > h * 0.85)) texts.add(_norm(t));
    }
    return Sig(titleOf(root)?.let(_norm) ?? '', struct, texts);
  }

  static String _norm(String t) => t.toLowerCase().replaceAll(RegExp(r'\d+'), '#').replaceAll(RegExp(r'\s+'), ' ');

  /// How alike two screens are (higher is closer), or null if they are different screens.
  static double? score(Sig a, Sig b) {
    final st = jaccard(a.struct, b.struct);
    final drop = {a.title, b.title};
    final tx = jaccard(a.texts.difference(drop), b.texts.difference(drop));
    // Different titles: only the same screen showing other content (one product vs another).
    if (a.title.isNotEmpty && b.title.isNotEmpty && a.title != b.title) return (st >= 0.95 && tx >= 0.75) ? st + tx : null;
    return (st >= 0.75 && tx >= 0.4) ? st + tx : null;
  }

  static double jaccard(Set<String> a, Set<String> b) {
    if (a.isEmpty && b.isEmpty) return 1.0;
    final inter = a.where(b.contains).length;
    return inter / (a.length + b.length - inter);
  }
}

extension on Locator {
  String get resTailWords => resId.split('/').last.replaceAll('_', ' ');
}

extension _Let<T> on T {
  R let<R>(R Function(T) f) => f(this);
}
