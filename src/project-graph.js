/**
 * The app's own source files, mapped before anything is built:
 *   - what each file is (screen, layout, component, hook, module)
 *   - what it imports from the app
 *   - which screens need it
 * Works on .js, .jsx, .ts and .tsx. Imports are read with a fast text scan
 * (no full parse), so this takes well under a second on a large app.
 */
const fs = require('fs');
const path = require('path');

const EXTS = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs'];
const IGNORE = new Set(['node_modules', '.git', '.expo', 'android', 'ios', 'dist', 'build', 'web-build', '.next', '.onepeek', 'coverage', '__tests__', '__mocks__']);
const IMPORT_RE = /(?:import\s+(?:type\s+)?(?:[\w*{}\s,]+\s+from\s+)?|export\s+(?:type\s+)?[\w*{}\s,]+\s+from\s+|require\s*\(\s*|import\s*\(\s*)['"]([^'"]+)['"]/g;

const { readJsonc: readJSON } = require('./jsonc');

function walk(dir, out = []) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (IGNORE.has(e.name) || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (EXTS.includes(path.extname(e.name)) && !/\.(d\.ts|test\.\w+|spec\.\w+)$/.test(e.name) && !/^(metro|babel|jest|eslint|tailwind|app)\.config\./.test(e.name)) out.push(p);
  }
  return out;
}

function makeResolver(root) {
  const ts = readJSON(path.join(root, 'tsconfig.json')) || readJSON(path.join(root, 'jsconfig.json')) || {};
  const co = ts.compilerOptions || {};
  const base = path.join(root, co.baseUrl || '.');
  const aliases = Object.entries(co.paths || {}).map(([k, v]) => [k.replace(/\*$/, ''), path.join(base, String(v[0] || '').replace(/\*$/, ''))]);
  if (!aliases.some(([k]) => k === '@/')) aliases.push(['@/', root + path.sep]);
  if (!aliases.some(([k]) => k === '~/')) aliases.push(['~/', root + path.sep]);
  const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
  const tryFile = (p) => {
    for (const c of [p, ...EXTS.map((e) => p + e), ...['.web', '.native', '.ios', '.android'].flatMap((pl) => EXTS.map((e) => p + pl + e)), ...EXTS.map((e) => path.join(p, 'index' + e))]) {
      if (isFile(c)) return c;
    }
    return null;
  };
  return (from, spec) => {
    if (spec.startsWith('.')) return tryFile(path.resolve(path.dirname(from), spec));
    for (const [k, target] of aliases) if (spec.startsWith(k)) return tryFile(path.join(target, spec.slice(k.length)));
    if (co.baseUrl && !spec.startsWith('@')) return tryFile(path.join(base, spec));
    return null;
  };
}

function kindOf(rel, src, screenFiles, layoutFiles, abs) {
  if (screenFiles.has(abs)) return 'screen';
  if (layoutFiles.has(abs) || /(^|\/)_layout\.\w+$/.test(rel) || /(^|\/)(navigation|navigators?|routes?)\//i.test(rel) || /Navigator\.\w+$/.test(rel)) return 'layout';
  const base = path.basename(rel).replace(/\.\w+$/, '').replace(/\.(web|native|ios|android)$/, '');
  if (/^use[A-Z]/.test(base) || /(^|\/)hooks?\//i.test(rel)) return 'hook';
  if (/(^|\/)(components?|ui|widgets?|elements?)\//i.test(rel)) return 'component';
  if (/(^|\/)(screens?|pages?|views?)\//i.test(rel)) return 'screen';
  // A PascalCase file that renders JSX is a component wherever it lives.
  if (/^[A-Z]/.test(base) && /<[A-Z][\w.]*[\s/>]/.test(src)) return 'component';
  if (/^(index|App)$/.test(base) && /AppRegistry|registerRootComponent/.test(src)) return 'entry';
  return 'module';
}

/**
 * @param root project folder
 * @param graph the screen map from scan.js (routes have `file`, relative to root)
 */
function projectGraph(root, graph) {
  root = path.resolve(root);
  const resolve = makeResolver(root);
  const files = walk(root);
  const screenFiles = new Set();
  const routeOf = new Map(); // abs file → route
  for (const r of (graph && graph.routes) || []) {
    if (!r.file) continue;
    const abs = path.resolve(root, r.file);
    screenFiles.add(abs);
    if (!routeOf.has(abs)) routeOf.set(abs, r);
  }
  const layoutFiles = new Set(files.filter((f) => /[\\/]_layout\.\w+$/.test(f)));

  const nodes = new Map();
  for (const abs of files) {
    let src = '';
    try { src = fs.readFileSync(abs, 'utf8'); } catch {}
    const rel = path.relative(root, abs).split(path.sep).join('/');
    const imports = new Set();
    for (const m of src.matchAll(IMPORT_RE)) {
      const spec = m[1];
      if (!spec.startsWith('.') && !/^[@~]\//.test(spec) && !spec.startsWith('@/')) {
        const t = resolve(abs, spec); // tsconfig aliases like "components/Button"
        if (t && !t.includes('node_modules')) imports.add(t);
        continue;
      }
      const t = resolve(abs, spec);
      if (t && !t.includes(`${path.sep}node_modules${path.sep}`)) imports.add(t);
    }
    nodes.set(abs, { abs, rel, size: Buffer.byteLength(src), kind: kindOf(rel, src, screenFiles, layoutFiles, abs), imports: [...imports], usedBy: new Set() });
  }

  // Each screen: every app file it needs (all the way down).
  const screens = [];
  for (const [abs, r] of routeOf) {
    const need = new Set();
    const stack = [abs];
    while (stack.length) {
      const f = stack.pop();
      if (need.has(f) || !nodes.has(f)) continue;
      need.add(f);
      for (const i of nodes.get(f).imports) if (!screenFiles.has(i) || i === abs) stack.push(i);
    }
    for (const f of need) nodes.get(f).usedBy.add(r.id);
    screens.push({ route: r, file: abs, rel: nodes.get(abs) ? nodes.get(abs).rel : r.file, need: [...need], size: [...need].reduce((s, f) => s + nodes.get(f).size, 0) });
  }
  // Layouts own the screens under them (expo-router) - count their needs too.
  const count = (k) => [...nodes.values()].filter((n) => n.kind === k).length;
  return {
    root, nodes, screens,
    counts: { screen: count('screen'), layout: count('layout'), component: count('component'), hook: count('hook'), module: count('module') + count('entry') },
  };
}

module.exports = { projectGraph };

if (require.main === module) {
  const { scan } = require('./scan');
  const root = process.argv[2] || '.';
  const t = Date.now();
  const pg = projectGraph(root, scan(root));
  console.log(pg.counts, `${Date.now() - t}ms`, pg.screens.slice(0, 3).map((s) => [s.route.name, s.need.length]));
}
