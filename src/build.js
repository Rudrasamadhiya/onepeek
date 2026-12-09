const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { scan, matchRoute } = require('./scan');
const { pack } = require('./pack');
const crypto = require('crypto');
const { Progress } = require('./progress');
const { projectGraph } = require('./project-graph');
const { BuildView, printSummary } = require('./buildview');
const { detectBackends, describeBackends } = require('./backends');
const log = require('./log');

const AUTH_RE = /(^|\/|-)(login|log-in|signin|sign-in|signup|sign-up|register|otp|verify|forgot|reset-password|welcome|onboarding|auth)\b/i;
const AUTH_NAME_RE = /^(Login|LogIn|SignIn|Signin|SignUp|Signup|Register|Otp|OTP|Verify\w*|ForgotPassword|ResetPassword|Welcome|Onboarding\w*|Auth\w*)(Screen)?$/;

const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const versionOf = (root, id) => { try { return require(require.resolve(`${id}/package.json`, { paths: [root] })).version; } catch { return null; } };
const major = (v) => (v ? parseInt(String(v).replace(/^[^\d]*/, ''), 10) : null);

// The `expo` package's own CLI entry: stable across SDKs, wherever npm put @expo/cli.
function expoCli(root) {
  try { return require.resolve('expo/bin/cli', { paths: [root] }); } catch {}
  try { return require.resolve('@expo/cli/build/bin/cli', { paths: [root] }); } catch {}
  throw new Error(`Couldn't find the Expo CLI in ${root}. Run \`npm install\` in the app first.`);
}

/** What kind of app is this, and how do we bundle it? */
function detect(root) {
  const pkg = readJSON(path.join(root, 'package.json'));
  if (!pkg) throw new Error(`No package.json in ${root}. Run onepeek inside your app's folder or pass --project.`);
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  if (!deps['react-native'] && !deps.expo) throw new Error(`${pkg.name || root} doesn't look like a React Native app (no react-native or expo in package.json).`);
  if (!fs.existsSync(path.join(root, 'node_modules'))) throw new Error('node_modules is missing. Run `npm install` (or yarn / pnpm install) in the app first.');
  const expoVersion = deps.expo ? versionOf(root, 'expo') : null;
  const sdk = major(expoVersion);
  const rn = versionOf(root, 'react-native');
  let kind = 'react-native';
  if (deps.expo) kind = sdk >= 50 ? 'expo' : 'expo-legacy';
  return { pkg, deps, kind, sdk, rn, react: versionOf(root, 'react') };
}

function readAppConfig(root, kind) {
  let expo = {};
  const aj = readJSON(path.join(root, 'app.json')) || {};
  if (kind !== 'react-native') {
    expo = aj.expo || aj;
    if (!fs.existsSync(path.join(root, 'app.json')) && ['app.config.js', 'app.config.ts'].some((f) => fs.existsSync(path.join(root, f)))) {
      const r = spawnSync(process.execPath, [expoCli(root), 'config', '--json', '--type', 'public'], { cwd: root, encoding: 'utf8' });
      try { expo = JSON.parse(r.stdout); } catch {}
    }
  } else {
    // Bare React Native: app.json has { name, displayName }; the icon lives in the Android project.
    expo = { name: aj.displayName || aj.name };
    const icon = ['xxxhdpi', 'xxhdpi', 'xhdpi'].map((d) => path.join(root, `android/app/src/main/res/mipmap-${d}/ic_launcher.png`)).find(fs.existsSync);
    if (icon) expo.icon = path.relative(root, icon);
  }
  return expo;
}

function dataUrl(file) {
  if (!file || !fs.existsSync(file)) return '';
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

/** Run a command, stream its output to a callback line by line, keep the tail for errors. */
function run(cmd, args, { cwd, env, onLine, verbose }) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, shell: process.platform === 'win32' && !/node(\.exe)?$/i.test(cmd), windowsHide: true });
    const tail = [];
    let buf = '';
    const eat = (d) => {
      const s = d.toString();
      if (verbose) process.stdout.write(s);
      buf += s;
      const parts = buf.split(/\r?\n|\r/);
      buf = parts.pop();
      for (const line of parts) {
        if (!line.trim()) continue;
        tail.push(line);
        if (tail.length > 60) tail.shift();
        if (onLine) onLine(line);
      }
    };
    child.stdout.on('data', eat);
    child.stderr.on('data', eat);
    child.on('close', (code) => { if (buf.trim()) { tail.push(buf); if (onLine) onLine(buf); } resolve({ code, tail }); });
    child.on('error', (e) => resolve({ code: 1, tail: [String(e)] }));
  });
}

/** react-dom + react-native-web matching the app's React, kept inside the app's node_modules/.cache. */
async function ensureWebDeps(root, reactVersion) {
  const has = (p) => fs.existsSync(path.join(root, 'node_modules', p, 'package.json'));
  if (has('react-dom') && has('react-native-web')) return null;
  const dir = path.join(root, 'node_modules', '.cache', 'onepeek', `deps-react-${reactVersion}`);
  if (fs.existsSync(path.join(dir, 'node_modules', 'react-native-web', 'package.json'))) return dir;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'onepeek-web-deps', private: true }));
  fs.writeFileSync(path.join(dir, 'index.js'), '');
  // react-native-web 0.19 supports React 18, 0.20+ React 18/19.
  const rnw = major(reactVersion) >= 19 ? '~0.21.0' : major(reactVersion) >= 18 ? '~0.19.13' : '~0.18.12';
  const p = new Progress('Fetching', {});
  p.update(null, null, `react-dom@${reactVersion}, react-native-web@${rnw} (one time per app)`);
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const r = await run(npm, ['install', '--no-audit', '--no-fund', '--legacy-peer-deps', '--loglevel=http', `react-dom@${reactVersion}`, `react-native-web@${rnw}`], {
    cwd: dir, env: process.env,
    onLine: (l) => { const m = l.match(/GET \d+ \S+\/(@?[^/\s]+(?:\/[^/\s-]+)?)/); p.update(null, null, m ? `downloading ${m[1]}` : l.slice(0, 70)); },
  });
  if (r.code !== 0) { p.stop('Could not fetch the browser renderer', false); throw new Error(r.tail.slice(-10).join('\n') + '\nCheck your network and try again.'); }
  p.stop('Browser renderer ready');
  return dir;
}

/** Icon font families the app's own code imports. null = can't tell, keep all. */
function usedIconFamilies(root) {
  const fams = new Set();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (['node_modules', '.git', 'android', 'ios', '.expo', 'dist', 'web-build'].includes(e.name) || e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(t|j)sx?$/.test(e.name)) {
        const src = fs.readFileSync(p, 'utf8');
        if (!/vector-icons/.test(src)) continue;
        for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@?(expo\/)?(react-native-)?vector-icons['"]/g)) m[1].split(',').forEach((x) => fams.add(x.trim().split(/\s+as\s+/)[0]));
        for (const m of src.matchAll(/vector-icons\/([A-Za-z0-9-]+)['"]/g)) fams.add(m[1]);
        if (/createIconSet/.test(src)) fams.add('createIconSet');
      }
    }
  };
  walk(root);
  if (fams.has('createIconSet') || fams.has('createIconSetFromIcoMoon') || fams.has('createIconSetFromFontello')) return null;
  return fams;
}

/** Fonts a native app links at build time: vector-icons fonts and the app's own fonts. */
function nativeFonts(root, families) {
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = families && new Set([...families].map(norm));
  const out = [];
  const seen = new Set();
  const addDir = (dir, filter) => {
    if (!fs.existsSync(dir)) return;
    for (const f of fs.readdirSync(dir)) {
      if (!/\.(ttf|otf)$/i.test(f)) continue;
      const fam = f.replace(/\.(ttf|otf)$/i, '');
      if (seen.has(fam) || (filter && !filter(fam))) continue;
      seen.add(fam);
      out.push({ family: fam, file: path.join(dir, f) });
    }
  };
  const iconFilter = (fam) => !want || [...want].some((w) => norm(fam).startsWith(w));
  addDir(path.join(root, 'node_modules/react-native-vector-icons/Fonts'), iconFilter);
  const scoped = path.join(root, 'node_modules/@react-native-vector-icons');
  if (fs.existsSync(scoped)) for (const d of fs.readdirSync(scoped)) addDir(path.join(scoped, d, 'fonts'), iconFilter);
  // The app's own fonts (react-native.config.js "assets", or the usual folders).
  const dirs = new Set(['assets/fonts', 'src/assets/fonts', 'app/assets/fonts', 'android/app/src/main/assets/fonts']);
  try {
    const rc = require(path.join(root, 'react-native.config.js'));
    for (const a of (rc && rc.assets) || []) dirs.add(a);
  } catch {}
  for (const d of dirs) addDir(path.join(root, d));
  return out;
}

async function bundleExpo(root, outDir, opts, depsDir, view) {
  const env = {
    ...process.env,
    ONEPEEK_PROJECT: root,
    ...(depsDir ? { ONEPEEK_DEPS: depsDir } : {}),
    ONEPEEK_STUBS: JSON.stringify(opts.stub || []),
    EXPO_OVERRIDE_METRO_CONFIG: path.join(__dirname, 'metro.config.js'),
    EXPO_NO_WEB_SETUP: '1',
    EXPO_NO_TELEMETRY: '1',
    CI: '1',
  };
  const args = [expoCli(root), 'export', '--platform', 'web', '--output-dir', outDir, ...(opts.minify === false ? ['--no-minify'] : []), ...(opts.clear ? ['--clear'] : [])];
  const p = view || new Progress('Bundling', { unit: 'files' });
  p.update(null, null, 'starting Metro');
  const stubbed = [];
  let phase = 'bundle';
  const r = await run(process.execPath, args, {
    cwd: root, env, verbose: opts.verbose,
    onLine: (l) => {
      const m = l.match(/(\d+(?:\.\d+)?)%\s*\((\d+)\/(\d+)\)/);
      if (m && phase === 'bundle') return p.update(+m[2], +m[3], l.replace(/[░▓█]+/g, '').replace(/\s+\d+(\.\d+)?%.*$/, '').trim());
      const s = l.match(/\[onepeek\] auto-stub (\S+)/);
      if (s) { stubbed.push(s[1]); if (p.stub) p.stub(s[1]); return p.update(null, null, `no browser version: ${s[1]} → stand-in`); }
      if (/Bundled \d+ms|Web Bundled/.test(l)) { phase = 'assets'; return p.update(null, null, 'bundled, writing files'); }
      if (/^›\s*(Assets|Files|web bundles)/i.test(l.trim())) { phase = 'assets'; return p.update(null, null, l.trim()); }
      if (phase === 'assets' && /\.\w{2,5}\s*\(/.test(l)) return p.update(null, null, 'copying ' + path.basename(l.trim().split(' (')[0]));
      if (/Starting Metro|Metro|Bundling/i.test(l)) p.update(null, null, l.trim().slice(0, 80));
    },
  });
  if (r.code !== 0) {
    p.stop('Bundling failed', false);
    const out = r.tail.filter((l) => !/░|▓/.test(l)).slice(-30).join('\n');
    const missing = out.match(/Unable to resolve (?:module )?["']?([^"'\s]+)["']?/);
    throw new Error(`${out}${missing ? `\n\nIf "${missing[1]}" is native-only, run again with --stub ${missing[1]}` : ''}`);
  }
  p.stop('Bundled');
  return stubbed;
}

async function prepare(opts) {
  const root = path.resolve(opts.project || '.');
  const info = detect(root);
  const expo = readAppConfig(root, info.kind);
  const name = opts.name || expo.name || info.pkg.name;
  const t0 = Date.now();
  log.title(`onepeek · ${name}`);
  const kindLabel = info.kind === 'expo' ? `Expo SDK ${info.sdk}` : info.kind === 'expo-legacy' ? `Expo SDK ${info.sdk} (direct Metro)` : `React Native ${info.rn} (bare)`;
  log.info(`${kindLabel} · React ${info.react}`);

  // 1 · map
  const mp = new Progress('Mapping', { unit: 'screens' });
  const graph = scan(root, { onProgress: (stage, i, n, detail) => { mp.label = stage === 'Mapping' ? 'Mapping' : 'Scanning'; mp.unit = stage === 'Mapping' ? 'screens' : 'files'; mp.update(i, n, detail); } });
  for (const r of graph.routes) {
    const auth = graph.router === 'expo-router' ? AUTH_RE.test(r.path) : AUTH_NAME_RE.test(r.id);
    r.kind = auth ? 'auth' : r.container === 'tabs' ? 'tabs' : r.dynamic ? 'dynamic' : 'stack';
  }
  graph.edges = graph.edges.filter((e) => !e.to.startsWith('<'));
  graph.entryPath = opts.start || (graph.router === 'expo-router' ? '/' : '/');
  mp.stop(`${graph.routes.length} screens, ${graph.edges.length} connections (${graph.router})`);
  if (!graph.routes.length) log.info('No screens found. The app still builds; the map will be empty.');

  const record = await wantsRecording(root, graph, opts);
  if (record) opts.recording = true;

  // 2 · every file of the app: what it is, and which screens need it
  const pg = projectGraph(root, graph);
  const c = pg.counts;
  log.ok(`${c.component} components · ${c.layout} layouts · ${c.screen} screens · ${c.hook + c.module} hooks & code ${log.dim('(.js .jsx .ts .tsx)')}`);
  // Where the app's data comes from, and how each source behaves in the offline file.
  const backends = detectBackends(root, pg);
  const rows = describeBackends(backends);
  if (rows.length) {
    log.ok(`Data: ${rows.map((r) => r.names.join(', ')).join(' · ')}`);
    for (const r of rows) log.info(`${r.names.join(', ')}: ${r.how}`);
    if (backends.hosts.length) log.info(`calls ${backends.hosts.join(', ')}`);
  } else log.ok('Data: none found (no API calls in the code)');
  log.info(opts.online ? 'Online mode: requests that were not recorded go to the network.' : 'The file works offline: nothing in it reaches the network.');

  // 3 · bundle the real app for the browser (or reuse the last build if nothing changed)
  const cacheDir = path.join(root, 'node_modules', '.cache', 'onepeek');
  const reuseDir = path.join(cacheDir, `export-${info.kind}`);
  const outDir = opts.fromExport ? path.resolve(opts.fromExport) : opts.exportDir ? path.resolve(opts.exportDir) : reuseDir;
  const stamp = fingerprint(root, opts, info);
  const stampFile = path.join(reuseDir, '.onepeek-build.json');
  let stubbed = [];
  let view = null;
  const last = !opts.fromExport && !opts.exportDir && !opts.clear && readJSON(stampFile);
  if (last && last.stamp === stamp && (fs.existsSync(path.join(reuseDir, 'index.html')) || fs.existsSync(path.join(reuseDir, 'client', '_expo')))) {
    stubbed = last.stubbed || [];
    view = { broken: last.broken || [], missing: last.missing || [], stubbed };
    log.ok(`Nothing changed since the last build: reusing it ${log.dim('(--clear rebuilds)')}`);
  } else if (!opts.fromExport) {
    const depsDir = await ensureWebDeps(root, info.react);
    fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    fs.mkdirSync(cacheDir, { recursive: true });
    const logFile = path.join(cacheDir, 'build.log');
    process.env.ONEPEEK_BUILD_LOG = logFile;
    process.env.ONEPEEK_PROJECT = root;
    view = new BuildView(pg, { logFile, root });
    if (info.kind === 'expo') stubbed = await bundleExpo(root, outDir, opts, depsDir, view);
    else {
      const { bundleWithMetro } = require('./bundle-metro');
      const fonts = info.kind === 'react-native' || !info.deps['@expo/vector-icons'] ? nativeFonts(root, opts.allAssets ? null : usedIconFamilies(root)) : [];
      if (info.kind === 'expo-legacy' && info.deps['expo-router']) process.env.EXPO_ROUTER_APP_ROOT = path.relative(path.dirname(require.resolve('expo-router/package.json', { paths: [root] })), path.join(root, fs.existsSync(path.join(root, 'src/app')) ? 'src/app' : 'app')).split(path.sep).join('/');
      stubbed = await bundleWithMetro(root, outDir, { depsDir, opts, pkg: info.pkg, isExpo: info.kind === 'expo-legacy', fonts, view });
    }
    for (const n of stubbed || []) view.stub(n);
    // Metro reuses its cached copy of a broken file, so it is only reported the first time:
    // remember problems until the file changes.
    const probFile = path.join(cacheDir, 'problems.json');
    const stampOf = (f) => { try { const st = fs.statSync(path.resolve(root, f.replace(/:\d+:\d+$/, ''))); return `${st.size}:${st.mtimeMs}`; } catch { return null; } };
    for (const b of view.broken) b.stamp = stampOf(b.file);
    for (const p of readJSON(probFile) || []) {
      if (p.stamp && p.stamp === stampOf(p.file) && !view.broken.some((b) => b.file === p.file)) view.broken.push(p);
    }
    try { fs.writeFileSync(probFile, JSON.stringify(view.broken)); } catch {}
    if (outDir === reuseDir) fs.writeFileSync(stampFile, JSON.stringify({ stamp, stubbed: view.stubbed, broken: view.broken, missing: view.missing }));
  }
  return { root, outDir, graph, name, expo, info, pg, view, t0, record };
}

async function build(opts) {
  const ctx = await prepare(opts);
  // The app signs in and nothing was recorded yet: record now, on the build we just made.
  if (ctx.record) return require('./record').record(opts, { prepare: async () => ctx, finish });
  return finish(ctx, opts);
}

/**
 * Before the build: an app with a sign-in screen and no recording would show empty
 * screens, so offer to record a demo session. Asked only in a terminal; --record and
 * --no-record answer it up front. Never asked in CI or scripts, so nothing waits forever.
 */
async function wantsRecording(root, graph, opts) {
  if (opts.recording || opts.record === false || opts.data) return false;
  if (fs.existsSync(path.resolve(root, '.onepeek/recording.json'))) return false;
  const signIn = graph.routes.filter((r) => r.kind === 'auth');
  if (!signIn.length) return false;
  if (opts.record === true) return true;
  if (!process.stdin.isTTY || !process.stdout.isTTY || process.env.CI) {
    log.info(`Sign-in screen found (${signIn[0].name}) and no recording: building with a demo user. \`onepeek record\` adds real data.`);
    return false;
  }
  const names = signIn.slice(0, 2).map((r) => r.name).join(', ');
  console.log('');
  return require('./prompt').select(`The app signs in (${names}) and has no recorded data yet. Record a demo session first?`, [
    { value: true, title: 'Yes, record real data', hint: 'opens on localhost: sign in with a demo account, visit screens, Save & build' },
    { value: false, title: 'No, build now', hint: 'screens open with a demo user and empty data' },
  ]);
}

function finish({ root, outDir, graph, name, expo, pg, view, t0 }, opts) {
  const outFile = path.resolve(opts.out || `${slug(name)}.html`);
  const icon = dataUrl(expo.icon && path.join(root, expo.icon)) || dataUrl(expo.web && expo.web.favicon && path.join(root, expo.web.favicon));
  const splashBg = (expo.splash && expo.splash.backgroundColor) || '#ffffff';
  const accent = opts.accent || expo.primaryColor || (expo.android && expo.android.adaptiveIcon && expo.android.adaptiveIcon.backgroundColor) || '#6d5cff';
  const recFile = path.resolve(root, opts.data || '.onepeek/recording.json');
  let recording = null;
  if (opts.data !== 'none' && fs.existsSync(recFile)) {
    recording = JSON.parse(fs.readFileSync(recFile, 'utf8'));
    const nDocs = Object.keys((recording.firestore && recording.firestore.docs) || {}).length;
    log.info(`Using recorded data: ${(recording.net || []).length} API responses, ${nDocs} Firestore docs${recording.auth ? ', signed in as ' + (recording.auth.displayName || recording.auth.uid) : ''}`);
    if (recording.paths) for (const p of recording.paths) { const r = graph.routes.find((x) => x.dynamic && matchRoute(p, graph.routes) === x.id); if (r && !r.sample) r.sample = p; }
  } else log.info('No recording: screens open with a demo user and empty data. `onepeek record` adds real data.');
  const iconFamilies = opts.allAssets ? null : usedIconFamilies(root);
  // What to write: the preview with the map (one file), the preview alone, or both.
  const kind = opts.output || 'map';
  const files = kind === 'both'
    ? [{ file: outFile, map: false }, { file: outFile.replace(/(\.html?)?$/i, '-map.html'), map: true }]
    : [{ file: outFile, map: kind !== 'app' }];
  const results = files.map((f, k) => {
    const pp = new Progress(files.length > 1 ? `Packing ${path.basename(f.file)}` : 'Packing', { unit: 'files' });
    const r = pack({
      exportDir: outDir, graph, outFile: f.file, projectRoot: root, app: { name, icon, version: expo.version || '' }, recording,
      allowNetwork: !!opts.online, signedIn: !!opts.signedIn, iconFamilies, splash: splashBg, accent, map: f.map,
      onProgress: (i, n, detail) => pp.update(i, n, detail),
    });
    pp.stop(`Packed ${r.files} files${files.length > 1 ? ` · ${f.map ? 'preview + map' : 'preview only'}` : ''}`);
    return r;
  });
  const res = results[0];
  // The export stays in node_modules/.cache/onepeek so an unchanged app is not rebuilt next time.
  if (res.skipped) log.info(`Left out ${(res.skipped / 1048576).toFixed(1)} MB of unused icon fonts (--all-assets keeps them)`);
  const mb = res.bytes / 1048576;
  const shown = path.relative(process.cwd(), outFile) || outFile;
  if (pg) printSummary(pg, graph, view, { file: shown, bytes: res.bytes, seconds: Math.round((Date.now() - (t0 || Date.now())) / 1000), byKind: res.byKind, largest: res.largest });
  else log.ok(`${shown}  ${log.bold(mb.toFixed(1) + ' MB')}`);
  for (let k = 1; k < files.length; k++) {
    log.ok(`${path.relative(process.cwd(), files[k].file) || files[k].file}  ${log.bold((results[k].bytes / 1048576).toFixed(1) + ' MB')}  ${log.dim(files[k].map ? 'preview + 3D map' : 'preview only')}`);
  }
  return { outFile, graph, bytes: res.bytes };
}

/** Changes whenever anything that goes into the bundle changes: app files, packages, onepeek itself, options. */
function fingerprint(root, opts, info) {
  const h = crypto.createHash('sha1');
  h.update(JSON.stringify({ kind: info.kind, stub: opts.stub || [], minify: opts.minify !== false, entry: opts.entry || '' }));
  const skip = new Set(['node_modules', '.git', '.expo', 'android', 'ios', 'dist', 'build', 'web-build', '.onepeek', '.next']);
  const add = (dir) => {
    let es;
    try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (skip.has(e.name) || (e.name.startsWith('.') && e.name !== '.env')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) add(p);
      else if (/\.html$/i.test(e.name) && dir === root) continue; // our own output
      else { try { const st = fs.statSync(p); h.update(`${p}|${st.size}|${st.mtimeMs}\n`); } catch {} }
    }
  };
  add(root);
  for (const f of ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'node_modules/.package-lock.json']) {
    try { h.update(f + fs.statSync(path.join(root, f)).mtimeMs); } catch {}
  }
  // Only the parts of onepeek that shape the bundle (the packer and viewer don't).
  const own = ['resolver.js', 'metro.config.js', 'transformer.js', 'bundle-metro.js', 'transform-version.js'].map((f) => path.join(__dirname, f));
  for (const d of [path.join(__dirname, '..', 'shims'), path.join(__dirname, '..', 'shims', 'patches')]) {
    try { for (const f of fs.readdirSync(d)) own.push(path.join(d, f)); } catch {}
  }
  for (const f of own) { try { const st = fs.statSync(f); if (st.isFile()) h.update(path.basename(f) + st.mtimeMs); } catch {} }
  return h.digest('hex');
}

function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app'; }

module.exports = { build, prepare, finish, detect, readAppConfig };
