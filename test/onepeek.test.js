// Unit tests for the parts of onepeek that need no Metro build: run with `npm test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

process.env.ONEPEEK_UPSTREAM_WORKER = path.join(__dirname, 'fake-worker.js');
const FIX = (name) => path.join(__dirname, 'fixtures', name);

test('jsonc: comments and trailing commas go, strings like "@/*" stay', () => {
  const { stripJsonc, readJsonc } = require('../src/jsonc');
  assert.deepEqual(JSON.parse(stripJsonc('{ // c\n "a": "@/*", /* b */ "u": "http://x", }')), { a: '@/*', u: 'http://x' });
  assert.deepEqual(readJsonc(path.join(FIX('router-app'), 'tsconfig.json')).compilerOptions.paths, { '@/*': ['./*'] });
});

test('scan: expo-router screens, dynamic routes and links', () => {
  const { scan } = require('../src/scan');
  const g = scan(FIX('router-app'));
  assert.equal(g.router, 'expo-router');
  const paths = g.routes.map((r) => r.path).sort();
  assert.deepEqual(paths, ['/', '/item/[id]', '/login', '/profile']);
  const edges = g.edges.map((e) => `${e.from}>${e.to}`);
  assert.ok(edges.includes('(tabs)/index>(tabs)/profile'), 'Link href');
  assert.ok(edges.includes('(tabs)/index>item/[id]'), 'router.push to a dynamic route');
});

test('scan: React Navigation screens and navigate()', () => {
  const { scan } = require('../src/scan');
  const g = scan(FIX('nav-app'));
  assert.equal(g.router, 'react-navigation');
  assert.deepEqual(g.routes.map((r) => r.id).sort(), ['Home', 'Login']);
  assert.ok(g.edges.some((e) => e.from === 'Login' && e.to === 'Home'));
});

test('transformer: a sign-in gate keeps every screen reachable', () => {
  const { ungateScreens } = require('../src/transformer');
  const src = require('fs').readFileSync(path.join(FIX('nav-app'), 'App.tsx'), 'utf8');
  const out = ungateScreens(src);
  assert.notEqual(out, src);
  const signedOut = out.slice(out.indexOf('!user ?'), out.indexOf(' : <>'));
  assert.match(signedOut, /name="Login"/);
  assert.match(signedOut, /name="Home"/, 'Home is added to the signed-out branch');
  const signedIn = out.slice(out.indexOf(' : <>'));
  assert.doesNotMatch(signedIn.slice(0, signedIn.indexOf('</>')), /name="Login"/, 'signing in still leaves Login');
  require('@babel/parser').parse(out, { sourceType: 'module', plugins: ['jsx', 'typescript'] });
});

test('transformer: a condition around the whole navigator is left alone', () => {
  const { ungateScreens } = require('../src/transformer');
  const src = 'const A = () => <View>{ready && (<Nav><Stack.Navigator><Stack.Screen name="A" component={X} /></Stack.Navigator></Nav>)}</View>;';
  assert.equal(ungateScreens(src), src);
});

test('scrub: tokens never leave the machine, claims stay readable', () => {
  const { scrubRecording } = require('../src/scrub');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', exp: 1 })}.real-signature`;
  const rec = { net: [{ url: 'https://api/x', body: JSON.stringify({ access_token: jwt, refresh_token: 'secret-refresh' }) }] };
  const out = JSON.stringify(scrubRecording(rec));
  assert.ok(!out.includes('real-signature'), 'signature replaced');
  assert.ok(!out.includes('secret-refresh'), 'refresh token replaced');
});

test('prompt: --output is validated, and no terminal means the default', async () => {
  const { askOutput } = require('../src/prompt');
  await assert.rejects(() => askOutput({ output: 'nope' }), /--output must be one of/);
  assert.equal(await askOutput({ output: 'both' }), 'both');
  if (!process.stdin.isTTY) assert.equal(await askOutput({}), 'map');
});

test('cli: --help prints usage', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'onepeek.js'), '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--output <kind>/);
  assert.match(r.stdout, /--no-record/);
});

test('spots Flutter and Android apps, and leaves React Native ones alone', () => {
  const fs = require('fs');
  const os = require('os');
  const { detect } = require('../src/handoff');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'onepeek-detect-'));
  try {
    const at = (name, files) => {
      const d = path.join(dir, name);
      for (const [f, s] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); }
      return detect(d);
    };
    assert.equal(at('flutter', { 'pubspec.yaml': 'name: a\ndependencies:\n  flutter:\n    sdk: flutter\n' }), 'flutter');
    assert.equal(at('dart', { 'pubspec.yaml': 'name: a\ndependencies:\n  path: any\n' }), null);
    assert.equal(at('android', { 'app/build.gradle.kts': 'plugins { id("com.android.application") }' }), 'android');
    assert.equal(at('expo', { 'package.json': '{"dependencies":{"expo":"^54.0.0"}}', 'pubspec.yaml': 'dependencies:\n  flutter:\n    sdk: flutter\n' }), null);
    assert.equal(at('rn-android', { 'package.json': '{"dependencies":{"react-native":"0.76.0"}}', 'android/build.gradle': 'android {}' }), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
