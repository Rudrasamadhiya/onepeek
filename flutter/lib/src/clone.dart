import 'dart:convert';
import 'dart:io';

import 'crawler.dart' show OnepeekException;

/// The real app in one HTML page: the web build's code, the CanvasKit engine and the assets,
/// gzipped inside the page. A small loader answers Flutter's file requests from them, so the app
/// runs from a file, offline, with no server.
String cloneHtml(Directory web, {required String title, File? font}) {
  final files = <String, String>{};
  void add(String key, List<int> bytes) => files[key] = base64.encode(GZipCodec(level: 9).encode(bytes));

  final root = web.absolute.path;
  for (final f in web.listSync(recursive: true).whereType<File>()) {
    final rel = f.absolute.path.substring(root.length + 1).replaceAll('\\', '/');
    if (rel.startsWith('assets/')) add(rel, f.readAsBytesSync());
  }
  // main.dart.js, or main.dart.<hash>.js when the build hashes its file names.
  final main = File('$root/main.dart.js').existsSync()
      ? File('$root/main.dart.js')
      : web.listSync().whereType<File>().where((f) => RegExp(r'main\.dart\.[^/\]*\.js$').hasMatch(f.path)).firstOrNull;
  if (main == null) throw OnepeekException('The web build in ${web.path} has no main.dart.js. Build it with: flutter build web');
  add('main.dart.js', main.readAsBytesSync());
  for (final need in ['canvaskit/canvaskit.js', 'canvaskit/canvaskit.wasm']) {
    final f = File('$root/$need');
    if (!f.existsSync()) throw OnepeekException('The web build has no $need. Build it with: flutter build web --no-web-resources-cdn');
    add(need, f.readAsBytesSync());
  }
  if (font != null && font.existsSync()) add('roboto', font.readAsBytesSync());

  final data = jsonEncode(files).replaceAll('</', '<\\/');
  final extras = _pageExtras(File('$root/index.html'));
  return '''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<base href="./">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${_esc(title)}</title>
<style>html,body{margin:0;height:100%;background:#fff;overflow:hidden}
#op-wait{position:fixed;inset:0;display:grid;place-items:center;font:500 14px system-ui,sans-serif;color:#888}</style>
</head><body><div id="op-wait">Starting ${_esc(title)}…</div>
$extras
<script id="op-files" type="application/json">$data</script>
<script>$_boot</script>
</body></html>''';
}

/// What the app's own web page adds besides Flutter: scripts a plugin needs (a maps or payments SDK and
/// its settings) and stylesheets. Flutter's loader, the service worker and the app's code are left out:
/// the file starts the app itself.
String _pageExtras(File index) {
  if (!index.existsSync()) return '';
  final html = index.readAsStringSync().replaceAll(RegExp(r'<!--.*?-->', dotAll: true), '');
  final flutter = RegExp(r'flutter_bootstrap|flutter\.js|main\.dart|serviceWorker|_flutter\b|flutter_service_worker', caseSensitive: false);
  final out = StringBuffer();
  for (final m in RegExp(r'<script\b[^>]*>.*?</script>', dotAll: true, caseSensitive: false).allMatches(html)) {
    if (!flutter.hasMatch(m.group(0)!)) out.writeln(m.group(0));
  }
  for (final m in RegExp(r'''<link\b[^>]*rel=["']stylesheet["'][^>]*>|<style\b[^>]*>.*?</style>''', dotAll: true, caseSensitive: false).allMatches(html)) {
    out.writeln(m.group(0));
  }
  return out.toString();
}

String _esc(String s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const _boot = r'''
(async () => {
  const F = JSON.parse(document.getElementById('op-files').textContent);
  const cache = {};
  const bytes = (k) => cache[k] ??= (async () => {
    const bin = Uint8Array.from(atob(F[k]), (c) => c.charCodeAt(0));
    const out = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(out).arrayBuffer());
  })();
  const text = async (k) => new TextDecoder().decode(await bytes(k));
  const type = (k) => k.endsWith('.wasm') ? 'application/wasm' : k.endsWith('.json') ? 'application/json'
    : k.endsWith('.js') ? 'text/javascript' : k === 'roboto' ? 'font/ttf' : 'application/octet-stream';
  const keys = Object.keys(F);
  const find = (u) => {
    const s = decodeURIComponent(String(u instanceof Request ? u.url : u)).split(/[?#]/)[0];
    if (F.roboto && /fonts\.gstatic\.com\/s\/roboto\//i.test(s)) return 'roboto';
    // Addresses made from about:srcdoc come out as "about:assets/…": compare without the scheme too.
    const bare = s.replace(/^[a-z][\w+.-]*:(?!\/\/)/i, '').replace(/^(\.?\/)+/, '');
    return keys.find((k) => s === k || bare === k || s.endsWith('/' + k)) || null;
  };
  // Inside the viewer the app's page has no address of its own (about:srcdoc), so the browser refuses
  // the routes Flutter writes into it. Keep the history entry, without the address.
  for (const m of ['pushState', 'replaceState']) {
    const real = history[m].bind(history);
    history[m] = (state, title, url) => { try { return real(state, title, url); } catch (e) { return real(state, title); } };
  }
  const realFetch = window.fetch.bind(window);
  window.fetch = async (u, o) => {
    const k = find(u);
    return k ? new Response(await bytes(k), { headers: { 'Content-Type': type(k) } }) : realFetch(u, o);
  };
  // Apps with clean addresses (no #) read their page from the address, after the page's <base>. Make
  // the base this file's own address, so the app starts on its home page wherever the file is opened.
  document.querySelector('base')?.setAttribute('href', location.href.split(/[?#]/)[0].replace(/\/?$/, '/'));
  const run = (code) => { const s = document.createElement('script'); s.textContent = code; document.head.appendChild(s); s.remove(); };

  // The engine, started here from the packed wasm; Flutter uses window.flutterCanvasKit when it's set.
  const ckUrl = URL.createObjectURL(new Blob([await bytes('canvaskit/canvaskit.js')], { type: 'text/javascript' }));
  const ck = await import(ckUrl);
  const CanvasKitInit = ck.default || window.CanvasKitInit;
  const wasm = await bytes('canvaskit/canvaskit.wasm');
  window.flutterCanvasKit = await CanvasKitInit({
    locateFile: (f) => 'canvaskit/' + f,
    instantiateWasm: (imports, done) => {
      WebAssembly.instantiate(wasm, imports).then((r) => done(r.instance, r.module));
      return {};
    },
  });

  window._flutter = { loader: { didCreateEngineInitializer: async (engine) => {
    const app = await engine.initializeEngine({ renderer: 'canvaskit', assetBase: './' });
    document.getElementById('op-wait')?.remove();
    await app.runApp();
    // Inside the viewer, turn on Flutter's accessibility tree: the viewer reads it to follow the app
    // on the screen map.
    if (window.parent !== window) {
      // With the tree on, Flutter puts a real <input> over each text field; make a click on it give it focus.
      const focusField = (e) => {
        const t = e.target;
        if (t && /^(INPUT|TEXTAREA)$/.test(t.tagName) && document.activeElement !== t) setTimeout(() => t.focus(), 0);
      };
      document.addEventListener('pointerup', focusField, true);
      document.addEventListener('click', focusField, true);
      let tries = 0;
      const on = setInterval(() => {
        const p = document.querySelector('flt-semantics-placeholder');
        if (p) p.click();
        if (document.querySelector('flt-semantics') || ++tries > 40) clearInterval(on);
      }, 250);
    }
  } } };
  run(await text('main.dart.js'));
})().catch((e) => {
  const w = document.getElementById('op-wait');
  if (w) w.textContent = "Couldn't start the app: " + (e && e.message || e);
  console.error(e);
});
''';
