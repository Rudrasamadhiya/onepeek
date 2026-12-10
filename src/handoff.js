/**
 * onepeek on npm builds React Native and Expo apps. Run in a Flutter app, it says so and offers to run
 * onepeek for Flutter (from pub.dev) with the same options, so the build carries on.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const log = require('./log');
const { select } = require('./prompt');

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

/** 'flutter', 'android' or null (a React Native app, or something onepeek can't tell). */
function detect(dir) {
  const pkg = read(path.join(dir, 'package.json'));
  if (pkg && /"(react-native|expo)"\s*:/.test(pkg)) return null;
  const pubspec = read(path.join(dir, 'pubspec.yaml'));
  if (pubspec && /^\s*sdk:\s*flutter\b/m.test(pubspec)) return 'flutter';
  if (pkg) return null;
  const gradle = ['build.gradle', 'build.gradle.kts', 'app/build.gradle', 'app/build.gradle.kts'].map((f) => read(path.join(dir, f))).join('\n');
  if (/com\.android\.application|android\s*\{/.test(gradle)) return 'android';
  return null;
}

// Options both versions understand, as the Flutter version spells them.
const SHARED = { out: '--out', name: '--name', accent: '--accent' };

/** Run a command, through the shell on Windows (dart is a .bat there). */
function run(cmd, args, cwd) {
  const win = process.platform === 'win32';
  const q = (a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  const r = win
    ? spawnSync([cmd, ...args].map(q).join(' '), { cwd, stdio: 'inherit', shell: true })
    : spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  return r.error ? 1 : r.status ?? 1;
}

function quiet(cmd, args) {
  const r = spawnSync(process.platform === 'win32' ? [cmd, ...args].join(' ') : cmd, process.platform === 'win32' ? [] : args, { encoding: 'utf8', shell: process.platform === 'win32' });
  return r.status === 0 ? r.stdout || '' : null;
}

/**
 * Returns null when the app is one this version builds. Otherwise handles it (asks, hands off or explains)
 * and returns the exit code to end with.
 */
async function handoff(cmd, o) {
  const dir = path.resolve(o.project || '.');
  const kind = detect(dir);
  if (!kind) return null;

  if (kind === 'android') {
    console.log(`\n${log.bold('This is an Android app.')} onepeek on npm builds React Native and Expo apps.`);
    console.log(`onepeek for Android (Kotlin and Java) is coming soon as a Gradle plugin: ${log.cyan('https://github.com/Rudrasamadhiya/onepeek')}\n`);
    return 1;
  }

  console.log(`\n${log.bold('This is a Flutter app.')} onepeek on npm builds React Native and Expo apps; Flutter has its own onepeek, on pub.dev.`);
  if (cmd === 'map') {
    console.log(`The Flutter version has no map command. Build the file with ${log.cyan('dart pub global run onepeek')}.\n`);
    return 1;
  }
  const yes = await select('Run onepeek for Flutter?', [
    { value: true, title: 'Yes, run it', hint: 'installs it from pub.dev the first time', key: 'y' },
    { value: false, title: 'No', key: 'n' },
  ]);
  if (!yes) {
    console.log(`\nTo run it yourself:\n  ${log.cyan('dart pub global activate onepeek')}\n  ${log.cyan('dart pub global run onepeek')}\n`);
    return 1;
  }
  if (quiet('dart', ['--version']) === null) {
    console.log(`\n${log.bold("Dart isn't on this computer's PATH.")} Install Flutter (it includes Dart), then run this again: ${log.cyan('https://docs.flutter.dev/get-started/install')}\n`);
    return 1;
  }
  if (cmd === 'record') console.log(log.dim('The Flutter version has no record step: it signs in with --input email=… --input password=….'));

  const args = [];
  const skipped = [];
  for (const [k, v] of Object.entries(o)) {
    if (k === '_' || k === 'project' || k === 'output' || (k === 'stub' && !v.length)) continue;
    if (SHARED[k]) args.push(SHARED[k], String(v));
    else skipped.push(k);
  }
  if (skipped.length) console.log(log.dim(`Not used by the Flutter version: ${skipped.map((k) => '--' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())).join(', ')}`));

  if (!/^onepeek\b/m.test(quiet('dart', ['pub', 'global', 'list']) || '')) {
    console.log(`\n${log.cyan('›')} dart pub global activate onepeek`);
    const code = run('dart', ['pub', 'global', 'activate', 'onepeek'], dir);
    if (code !== 0) return code;
  }
  console.log(`\n${log.cyan('›')} dart pub global run onepeek ${args.join(' ')}`.trimEnd() + '\n');
  return run('dart', ['pub', 'global', 'run', 'onepeek', ...args], dir);
}

module.exports = { handoff, detect };
