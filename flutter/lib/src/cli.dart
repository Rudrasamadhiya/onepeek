import 'dart:convert';
import 'dart:io';
import 'browser.dart';
import 'crawler.dart';
import 'clone.dart';
import 'packer.dart';

const version = '0.1.0';

const _help = '''
onepeek: turn your Flutter app into one HTML file anyone can tap through, with a 3D map of every screen.

Usage: onepeek [project folder] [options]

It builds the app for the web, opens it in Chrome or Edge on this computer (hidden), fills in forms,
taps every button it can reach, and writes one file. No phone, no emulator.

Options:
  -o, --out <file>       where to write it (default: build/onepeek/<app>.html)
  -n, --name <name>      the app's name in the file (default: the app's title)
      --max-screens <n>  stop after this many screens (default 60)
      --minutes <n>      stop after this many minutes (default 15)
      --input key=value  text to type in fields whose label contains key (repeatable),
                         e.g. --input email=me@test.dev --input password=demo1234
      --accent <#hex>    the viewer's accent color
      --web-dir <dir>    use this web build instead of running `flutter build web`
      --chrome <path>    which Chrome/Edge to use (default: the one installed)
      --show             show the browser window while it works
      --screenshots-only don't put the running app in the file, only the screenshots
                         (a much smaller file: about 0.3 MB instead of 5 MB)
  -h, --help             this help
  -v, --version          print the version
''';

Future<int> run(List<String> args) async {
  String? project, out, name, webDir, chrome, accent;
  var maxScreens = 60, minutes = 15;
  var show = false, live = true;
  final inputs = <String, String>{};
  for (var i = 0; i < args.length; i++) {
    final a = args[i];
    String next() {
      if (i + 1 >= args.length) throw OnepeekException('$a needs a value.');
      return args[++i];
    }

    switch (a) {
      case '-h' || '--help':
        stdout.write(_help);
        return 0;
      case '-v' || '--version':
        stdout.writeln(version);
        return 0;
      case '-o' || '--out':
        out = next();
      case '-n' || '--name':
        name = next();
      case '--max-screens':
        maxScreens = int.tryParse(next()) ?? (throw OnepeekException('--max-screens needs a number.'));
      case '--minutes':
        minutes = int.tryParse(next()) ?? (throw OnepeekException('--minutes needs a number.'));
      case '--input':
        final kv = next().split('=');
        if (kv.length < 2) throw OnepeekException('--input needs key=value, e.g. --input email=me@test.dev');
        inputs[kv[0].toLowerCase()] = kv.sublist(1).join('=');
      case '--accent':
        accent = next();
      case '--web-dir':
        webDir = next();
      case '--chrome':
        chrome = next();
      case '--show':
        show = true;
      case '--screenshots-only':
        live = false;
      default:
        if (a.startsWith('-')) throw OnepeekException('Unknown option $a. Run onepeek --help.');
        project = a;
    }
  }

  final root = Directory(project ?? '.').absolute;
  final pubspec = File('${root.path}/pubspec.yaml');
  if (webDir == null && !pubspec.existsSync()) {
    final handed = await _handoff(root, {'--out': out, '--name': name, '--accent': accent});
    if (handed != null) return handed;
    throw OnepeekException('No pubspec.yaml in ${root.path}. Run onepeek in your Flutter project folder.');
  }
  final browser = findBrowser(chrome) ??
      (throw OnepeekException('Chrome or Edge wasn\'t found. Install one, or pass --chrome <path> (or set CHROME_EXECUTABLE).'));

  // 1. The app, built for the web.
  final web = webDir != null ? Directory(webDir).absolute : Directory('${root.path}/build/web');
  if (webDir == null) {
    if (!Directory('${root.path}/web').existsSync()) {
      throw OnepeekException('This project has no web support yet. Add it once with:\n  flutter create --platforms web .\nthen run onepeek again.');
    }
    stdout.writeln('- Building the app for the web (flutter build web)...');
    final b = await Process.run('flutter', ['build', 'web', '--release', '--no-web-resources-cdn'], workingDirectory: root.path, runInShell: true);
    if (b.exitCode != 0) {
      stderr.writeln(b.stdout);
      stderr.writeln(b.stderr);
      throw OnepeekException('flutter build web failed (see above). onepeek needs the app to build for the web.');
    }
  }
  if (!File('${web.path}/index.html').existsSync()) throw OnepeekException('No index.html in ${web.path}.');

  // 2. Serve it and open it in a hidden browser.
  final server = await WebServer.serve(web);
  final dev = BrowserDevice(browser, server.url, show: show);
  // Ctrl+C ends the program without running `finally`: close the browser and delete its folder first.
  final stop = ProcessSignal.sigint.watch().listen((_) async {
    stderr.writeln('\nStopped.');
    await dev.close();
    await server.close();
    exit(130);
  });
  try {
    await dev.start();
    await dev.launch();
    final title = await dev.title();
    final String appName = name ?? (title.isNotEmpty ? title : _pubspecName(pubspec));
    stdout.writeln('- Walking through $appName...');
    final started = DateTime.now();
    final r = await Crawler(dev, Options(
      name: appName, maxScreens: maxScreens, timeLimitSec: minutes * 60,
      inputs: {...Options.defaultInputs, ...inputs}, log: stdout.writeln,
    )).run();
    for (final w in r.warnings) {
      stdout.writeln('Warning: $w');
    }
    final slug = appName.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), '');
    final file = File(out ?? '${root.path}/build/onepeek/${slug.isEmpty ? 'app' : slug}.html');
    String? app;
    if (live) {
      stdout.writeln('- Packing the running app into the file...');
      app = cloneHtml(web, title: appName, font: await _roboto());
    }
    final s = pack(r, file, accent: accent ?? '#6d5cff', live: app);
    final secs = DateTime.now().difference(started).inSeconds;
    stdout.writeln('Done: ${s.file.absolute.uri.toFilePath()}  ${(s.bytes / 1048576).toStringAsFixed(1)} MB, ${s.screens} screens, ${s.connections} connections, ${secs}s');
    return 0;
  } finally {
    await stop.cancel();
    await dev.close();
    await server.close();
  }
}

/// A React Native or Expo app: onepeek for those is on npm. Say so, and offer to run it with the same
/// options. Returns null when the folder isn't one, otherwise the exit code to end with.
Future<int?> _handoff(Directory root, Map<String, String?> shared) async {
  final pkg = File('${root.path}/package.json');
  if (!pkg.existsSync() || !RegExp(r'"(react-native|expo)"\s*:').hasMatch(pkg.readAsStringSync())) return null;
  stdout.writeln('\nThis is a React Native app. onepeek for Flutter builds Flutter apps; React Native and Expo have their own onepeek, on npm.');
  final args = ['--yes', 'onepeek@latest', for (final e in shared.entries) if (e.value != null) ...[e.key, e.value!]];
  // Without a terminal to ask (CI, scripts), go ahead: running onepeek here asked for a build.
  if (stdin.hasTerminal && stdout.hasTerminal) {
    stdout.write('Run onepeek for React Native? (Y/n) ');
    String answer;
    try {
      answer = (stdin.readLineSync() ?? '').trim().toLowerCase();
    } on StdinException {
      answer = ''; // a terminal Dart can't read from (some Windows shells): go ahead, as without one
      stdout.writeln();
    }
    if (answer.isNotEmpty && !answer.startsWith('y')) {
      stdout.writeln('\nTo run it yourself:\n  npx onepeek');
      return 1;
    }
  }
  stdout.writeln('\n› npx ${args.skip(1).join(' ')}\n');
  try {
    final p = await Process.start('npx', args, workingDirectory: root.path, runInShell: true, mode: ProcessStartMode.inheritStdio);
    return await p.exitCode;
  } on ProcessException {
    stdout.writeln("Node.js isn't on this computer's PATH. Install it (https://nodejs.org), then run: npx onepeek");
    return 1;
  }
}

String _pubspecName(File pubspec) {
  final m = RegExp(r'^name:\s*(\S+)', multiLine: true).firstMatch(pubspec.existsSync() ? pubspec.readAsStringSync() : '');
  final n = m?.group(1) ?? 'App';
  return n.split('_').where((w) => w.isNotEmpty).map((w) => w[0].toUpperCase() + w.substring(1)).join(' ');
}

/// Flutter's default font. The web build downloads it from Google Fonts at startup; the file carries
/// the copy that ships with the Flutter SDK instead, so it works offline.
Future<File?> _roboto() async {
  try {
    final r = await Process.run('flutter', ['--version', '--machine'], runInShell: true);
    final root = (jsonDecode(r.stdout as String) as Map)['flutterRoot'] as String?;
    final f = File('$root/bin/cache/artifacts/material_fonts/roboto-regular.ttf');
    return root != null && f.existsSync() ? f : null;
  } catch (_) {
    return null;
  }
}
