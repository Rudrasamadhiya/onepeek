import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'crawler.dart';
import 'ui.dart';

/// Chrome or Edge already on this computer. Flutter's own CHROME_EXECUTABLE is honoured.
String? findBrowser([String? given]) {
  final env = Platform.environment;
  final candidates = <String?>[
    given,
    env['CHROME_EXECUTABLE'],
    env['CHROME_PATH'],
    if (Platform.isWindows) ...[
      for (final base in [env['ProgramFiles'], env['ProgramFiles(x86)'], env['LOCALAPPDATA']])
        if (base != null) ...[
          '$base\\Google\\Chrome\\Application\\chrome.exe',
          '$base\\Microsoft\\Edge\\Application\\msedge.exe',
          '$base\\Chromium\\Application\\chrome.exe',
        ],
    ],
    if (Platform.isMacOS) ...[
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    ],
    if (Platform.isLinux)
      for (final n in ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'])
        for (final d in (env['PATH'] ?? '').split(':'))
          if (d.isNotEmpty) '$d/$n',
  ];
  for (final c in candidates) {
    if (c != null && c.isNotEmpty && File(c).existsSync()) return c;
  }
  return null;
}

/// Serves a `flutter build web` folder on 127.0.0.1.
class WebServer {
  final HttpServer _server;
  final String _base;
  WebServer._(this._server, this._base);
  /// Where the app opens: under its `<base href>`, when its page sets one (an app built to be hosted at
  /// a sub-path, like GitHub Pages, looks for its files there).
  String get url => 'http://127.0.0.1:${_server.port}$_base';

  static const _types = {
    'html': 'text/html; charset=utf-8', 'js': 'text/javascript', 'mjs': 'text/javascript', 'json': 'application/json',
    'wasm': 'application/wasm', 'css': 'text/css', 'png': 'image/png', 'jpg': 'image/jpeg', 'jpeg': 'image/jpeg',
    'gif': 'image/gif', 'webp': 'image/webp', 'svg': 'image/svg+xml', 'ico': 'image/x-icon', 'otf': 'font/otf',
    'ttf': 'font/ttf', 'woff': 'font/woff', 'woff2': 'font/woff2', 'map': 'application/json', 'bin': 'application/octet-stream',
  };

  static Future<WebServer> serve(Directory root) async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    final index = File('${root.path}${Platform.pathSeparator}index.html');
    final m = index.existsSync() ? RegExp(r'''<base\s+href=["']([^"']*)["']''').firstMatch(index.readAsStringSync()) : null;
    var base = m?.group(1) ?? '/';
    if (!base.startsWith('/')) base = '/$base';
    if (!base.endsWith('/')) base = '$base/';
    server.listen((req) async {
      var path = Uri.decodeComponent(req.uri.path);
      if (base != '/' && path.startsWith(base)) path = path.substring(base.length - 1);
      if (path.endsWith('/')) path += 'index.html';
      var f = File('${root.path}${path.replaceAll('/', Platform.pathSeparator)}');
      // Unknown paths are app routes (path URL strategy): serve the app.
      if (!f.existsSync() || !f.absolute.path.startsWith(root.absolute.path)) f = File('${root.path}${Platform.pathSeparator}index.html');
      final ext = f.path.split('.').last.toLowerCase();
      req.response.headers.set('content-type', _types[ext] ?? 'application/octet-stream');
      req.response.headers.set('cache-control', 'no-store');
      await req.response.addStream(f.openRead());
      await req.response.close();
    });
    return WebServer._(server, base);
  }

  Future<void> close() => _server.close(force: true);
}

/// A minimal Chrome DevTools Protocol client: one WebSocket, flattened sessions.
class Cdp {
  final WebSocket _ws;
  int _id = 0;
  final _pending = <int, Completer<Map<String, dynamic>>>{};
  final _events = StreamController<Map<String, dynamic>>.broadcast();
  Cdp._(this._ws) {
    _ws.listen((raw) {
      final m = jsonDecode(raw as String) as Map<String, dynamic>;
      final id = m['id'];
      if (id is int) {
        final c = _pending.remove(id);
        if (c == null) return;
        if (m['error'] != null) {
          c.completeError(OnepeekException('Browser: ${m['error']['message']}'));
        } else {
          c.complete((m['result'] as Map?)?.cast<String, dynamic>() ?? {});
        }
      } else {
        _events.add(m);
      }
    }, onDone: () {
      for (final c in _pending.values) {
        c.completeError(OnepeekException('The browser closed.'));
      }
      _pending.clear();
    });
  }

  Stream<Map<String, dynamic>> get events => _events.stream;

  static Future<Cdp> connect(String wsUrl) async => Cdp._(await WebSocket.connect(wsUrl));

  Future<Map<String, dynamic>> send(String method, [Map<String, dynamic>? params, String? session]) {
    final id = ++_id;
    final c = Completer<Map<String, dynamic>>();
    _pending[id] = c;
    _ws.add(jsonEncode({'id': id, 'method': method, 'params': params ?? {}, if (session != null) 'sessionId': session}));
    return c.future.timeout(const Duration(seconds: 60), onTimeout: () {
      _pending.remove(id);
      throw OnepeekException("The browser didn't answer ($method).");
    });
  }

  Future<void> close() => _ws.close();
}

/// The Flutter web app running in a headless Chrome on this computer: no phone, no emulator.
class BrowserDevice extends Device {
  final String browserPath, appUrl;
  final bool show;
  final int width, height;
  Process? _proc;
  Directory? _profile;
  Cdp? _cdpOrNull;
  Cdp get _cdp => _cdpOrNull!;
  bool _closed = false;
  late final String _target, _session;
  String? _outside;
  final _popups = <String>[];

  BrowserDevice(this.browserPath, this.appUrl, {this.show = false, this.width = 390, this.height = 844});

  /// The browser's own profile folder for this run: deleted by [close]. Folders left by runs that
  /// crashed or were killed are swept here, once they are a day old.
  static const _prefix = 'onepeek-browser-';

  Future<void> start() async {
    await _sweep();
    final profile = _profile = await Directory.systemTemp.createTemp(_prefix);
    final proc = _proc = await Process.start(browserPath, [
      if (!show) '--headless=new',
      '--remote-debugging-port=0', '--user-data-dir=${profile.path}', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-sync', '--mute-audio', '--hide-scrollbars', '--disable-features=Translate',
      '--window-size=$width,$height', 'about:blank',
    ]);
    proc.stdout.drain<void>();
    proc.stderr.drain<void>();
    final portFile = File('${profile.path}${Platform.pathSeparator}DevToolsActivePort');
    for (var i = 0; i < 150 && !(portFile.existsSync() && portFile.readAsStringSync().contains('\n')); i++) {
      await Future.delayed(const Duration(milliseconds: 100));
    }
    if (!portFile.existsSync()) throw OnepeekException("Couldn't start the browser at $browserPath.");
    final lines = portFile.readAsLinesSync();
    _cdpOrNull = await Cdp.connect('ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}');
    await _cdp.send('Target.setDiscoverTargets', {'discover': true});
    _target = (await _cdp.send('Target.createTarget', {'url': 'about:blank'}))['targetId'] as String;
    _session = (await _cdp.send('Target.attachToTarget', {'targetId': _target, 'flatten': true}))['sessionId'] as String;
    _cdp.events.listen(_onEvent);
    await _page('Page.enable');
    await _page('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 2, 'mobile': false});
  }

  void _onEvent(Map<String, dynamic> e) {
    final p = (e['params'] as Map?)?.cast<String, dynamic>() ?? {};
    if (e['method'] == 'Target.targetCreated') {
      final info = (p['targetInfo'] as Map).cast<String, dynamic>();
      if (info['type'] == 'page' && info['openerId'] == _target) {
        // window.open: a link out of the app (url_launcher on the web).
        _outside = (info['url'] as String?)?.isNotEmpty == true ? info['url'] as String : 'a new tab';
        _popups.add(info['targetId'] as String);
      }
    } else if (e['method'] == 'Page.javascriptDialogOpening' && e['sessionId'] == _session) {
      // alert(), confirm() and prompt() stop every script on the page until answered: close them.
      _page('Page.handleJavaScriptDialog', {'accept': true}).catchError((_) => <String, dynamic>{});
    } else if (e['method'] == 'Page.frameNavigated' && e['sessionId'] == _session) {
      final frame = (p['frame'] as Map).cast<String, dynamic>();
      final url = frame['url'] as String? ?? '';
      if (frame['parentId'] == null && url != 'about:blank' && !url.startsWith(appUrl)) _outside = url;
    }
  }

  Future<Map<String, dynamic>> _page(String method, [Map<String, dynamic>? params]) => _cdp.send(method, params, _session);

  Future<dynamic> _eval(String js) async {
    final r = await _page('Runtime.evaluate', {'expression': js, 'returnByValue': true, 'awaitPromise': true});
    if (r['exceptionDetails'] != null) return null;
    return (r['result'] as Map?)?['value'];
  }

  /// The page's title (MaterialApp.title sets it), for naming the file.
  Future<String> title() async => (await _eval('document.title') as String?)?.trim() ?? '';

  @override
  Future<void> launch() async {
    _outside = null;
    await _page('Page.navigate', {'url': appUrl});
    // Flutter only builds its accessibility tree when asked: press its hidden "Enable accessibility" button.
    for (var i = 0; i < 300; i++) {
      final state = await _eval('''(() => {
        if (document.querySelector('flt-semantics')) return 'ready';
        const p = document.querySelector('flt-semantics-placeholder');
        if (p) { p.click(); return 'clicked'; }
        return 'loading';
      })()''');
      if (state == 'ready') break;
      await Future.delayed(const Duration(milliseconds: 100));
    }
    await pause(600);
  }

  @override
  Future<void> stop() async {
    for (final t in _popups) {
      await _cdp.send('Target.closeTarget', {'targetId': t}).catchError((_) => <String, dynamic>{});
    }
    _popups.clear();
    _outside = null;
    await _page('Page.navigate', {'url': 'about:blank'});
  }

  @override
  Future<void> back() async {
    if (_outside != null) {
      final wasPopup = _popups.isNotEmpty;
      await stop();
      if (!wasPopup) await launch(); // the app itself navigated away: come back to it
      return;
    }
    await _eval('history.back()');
    await pause(400);
  }

  @override
  Future<void> tap(int x, int y) async {
    final p = {'x': x, 'y': y, 'button': 'left', 'clickCount': 1};
    await _page('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': x, 'y': y});
    await _page('Input.dispatchMouseEvent', {'type': 'mousePressed', ...p});
    await Future.delayed(const Duration(milliseconds: 40));
    await _page('Input.dispatchMouseEvent', {'type': 'mouseReleased', ...p});
  }

  /// A touch drag: Flutter pages and carousels follow fingers, not mouse drags.
  @override
  Future<void> swipe(int x1, int y1, int x2, int y2) async {
    Map<String, dynamic> at(num x, num y) => {'touchPoints': [{'x': x, 'y': y}]};
    await _page('Input.dispatchTouchEvent', {'type': 'touchStart', ...at(x1, y1)});
    const n = 8;
    for (var i = 1; i <= n; i++) {
      await Future.delayed(const Duration(milliseconds: 16));
      await _page('Input.dispatchTouchEvent', {'type': 'touchMove', ...at(x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n)});
    }
    await _page('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': <Object>[]});
  }

  @override
  Future<void> type(String text) => _page('Input.insertText', {'text': text});

  @override
  Future<List<int>> screenshot() async {
    await pause(250); // let ripples and page transitions finish
    final r = await _page('Page.captureScreenshot', {'format': 'jpeg', 'quality': 84});
    return base64Decode(r['data'] as String);
  }

  /// Flutter's semantics tree, as onepeek's element tree.
  @override
  Future<UiNode?> read() async {
    final o = _outside;
    if (o != null) {
      return UiNode(pkg: o.startsWith('mailto:') ? 'mailto' : o.startsWith('tel:') ? 'tel' : o, bounds: Rect(0, 0, width, height));
    }
    final raw = await _eval(_readJs);
    if (raw is! List || raw.isEmpty) return null;
    UiNode build(List n) => UiNode(
          cls: n[0] as String, text: n[1] as String, hint: n[2] as String,
          clickable: n[3] as bool, enabled: n[4] as bool, checkable: n[5] as bool, password: n[6] as bool,
          bounds: Rect(n[7] as int, n[8] as int, n[9] as int, n[10] as int),
          resId: n[11] as String, children: [for (final c in n[12] as List) build(c as List)],
        );
    return UiNode(cls: 'Window', bounds: Rect(0, 0, width, height), children: [for (final n in raw) build(n as List)]);
  }

  static const _readJs = r'''(() => {
    const all = [...document.querySelectorAll('flt-semantics')];
    if (!all.length) return [];
    const parentOf = el => el.parentElement ? el.parentElement.closest('flt-semantics') : null;
    const kids = new Map();
    for (const el of all) { const p = parentOf(el); if (!kids.has(p)) kids.set(p, []); kids.get(p).push(el); }
    const own = el => {
      let s = '';
      for (const c of el.childNodes) {
        if (c.nodeType === 3) s += c.textContent;
        else if (c.nodeType === 1 && !c.matches('flt-semantics, flt-semantics-container, input, textarea') && !c.querySelector('flt-semantics')) s += ' ' + c.textContent;
      }
      return s.replace(/\s+/g, ' ').trim();
    };
    const node = el => {
      const r = el.getBoundingClientRect();
      const role = (el.getAttribute('role') || '').toLowerCase();
      const input = [...el.querySelectorAll('input, textarea')].find(i => i.closest('flt-semantics') === el);
      const tag = el.firstElementChild ? el.firstElementChild.tagName : '';
      const heading = role === 'heading' || /^H[1-6]$/.test(tag) || /^H[1-6]$/.test(el.tagName);
      const clickRoles = ['button', 'link', 'tab', 'checkbox', 'switch', 'radio', 'menuitem', 'option'];
      const cls = input ? 'EditText' : heading ? 'Heading' : role === 'button' ? 'Button' : role === 'link' ? 'Link'
        : role === 'tab' ? 'Tab' : role === 'checkbox' ? 'CheckBox' : role === 'switch' ? 'Switch' : role === 'radio' ? 'Radio'
        : role === 'img' ? 'Image' : 'View';
      const text = input ? (input.value || '') : (el.getAttribute('aria-label') || own(el));
      const hint = input ? (input.getAttribute('aria-label') || input.placeholder || el.getAttribute('aria-label') || '') : '';
      return [cls, text, hint,
        !!input || clickRoles.includes(role) || el.hasAttribute('flt-tappable'),
        el.getAttribute('aria-disabled') !== 'true' && !(input && input.disabled),
        el.hasAttribute('aria-checked') || ['checkbox', 'switch', 'radio'].includes(role),
        !!input && input.type === 'password',
        Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom),
        el.getAttribute('flt-semantics-identifier') || '',
        (kids.get(el) || []).map(node)];
    };
    return (kids.get(null) || []).map(node);
  })()''';

  /// Close the browser and delete its profile folder. Safe to call more than once, and after a
  /// [start] that failed half way.
  Future<void> close() async {
    if (_closed) return;
    _closed = true;
    final cdp = _cdpOrNull, proc = _proc, profile = _profile;
    if (cdp != null) {
      await cdp.send('Browser.close').timeout(const Duration(seconds: 5)).catchError((_) => <String, dynamic>{});
      await cdp.close().catchError((_) {});
    }
    if (proc != null) {
      proc.kill();
      await proc.exitCode.timeout(const Duration(seconds: 5), onTimeout: () {
        proc.kill(ProcessSignal.sigkill);
        return -1;
      });
    }
    if (profile != null) await removeDir(profile);
  }

  /// Delete a folder, waiting for processes that are still letting go of files in it (Chrome's
  /// helpers on Windows outlive the browser by a moment).
  static Future<bool> removeDir(Directory d) async {
    for (var i = 0; i < 20; i++) {
      try {
        if (d.existsSync()) await d.delete(recursive: true);
        return true;
      } on FileSystemException {
        await Future.delayed(const Duration(milliseconds: 250));
      }
    }
    return !d.existsSync();
  }

  static Future<void> _sweep() async {
    try {
      final old = DateTime.now().subtract(const Duration(days: 1));
      await for (final e in Directory.systemTemp.list(followLinks: false)) {
        final name = e.uri.pathSegments.where((s) => s.isNotEmpty).lastOrNull ?? '';
        if (e is Directory && name.startsWith(_prefix) && e.statSync().modified.isBefore(old)) {
          try {
            await e.delete(recursive: true);
          } catch (_) {}
        }
      }
    } catch (_) {}
  }
}
