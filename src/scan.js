/**
 * Static scan of a React Native / Expo project: every screen, and every
 * button / link that takes the user from one screen to another.
 * No code is run; source files are parsed with Babel.
 *
 *   expo-router        app/ or src/app/ file routes
 *   react-navigation   <Stack.Screen name component> / createXNavigator({...})
 */
const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const EXTS = ['.tsx', '.ts', '.jsx', '.js'];
const IGNORE_DIRS = new Set(['node_modules', '.git', '.expo', 'android', 'ios', 'dist', 'build', 'web-build', '.next']);

const { readJsonc: readJSON } = require('./jsonc');

function parseFile(file) {
  try {
    return parse(fs.readFileSync(file, 'utf8'), {
      sourceType: 'module', errorRecovery: true,
      plugins: ['jsx', 'typescript', 'classProperties', 'decorators-legacy', 'dynamicImport', 'optionalChaining', 'nullishCoalescingOperator'],
    });
  } catch { return null; }
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (EXTS.includes(path.extname(e.name)) && !/\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

// ── import resolution (relative + tsconfig paths aliases) ─────────────────
function makeResolver(root) {
  const ts = readJSON(path.join(root, 'tsconfig.json')) || readJSON(path.join(root, 'jsconfig.json')) || {};
  const co = ts.compilerOptions || {};
  const base = path.join(root, co.baseUrl || '.');
  const aliases = Object.entries(co.paths || {}).map(([k, v]) => [k.replace(/\*$/, ''), path.join(base, String(v[0] || '').replace(/\*$/, ''))]);
  if (!aliases.some(([k]) => k === '@/')) aliases.push(['@/', root + path.sep]);
  if (!aliases.some(([k]) => k === '~/')) aliases.push(['~/', root + path.sep]);
  const tryFile = (p) => {
    for (const cand of [p, ...EXTS.map((e) => p + e), ...EXTS.map((e) => path.join(p, 'index' + e))]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    }
    return null;
  };
  return (from, spec) => {
    if (spec.startsWith('.')) return tryFile(path.resolve(path.dirname(from), spec));
    for (const [k, target] of aliases) if (spec.startsWith(k)) return tryFile(path.join(target, spec.slice(k.length)));
    return null;
  };
}

// ── expo-router routes from the file tree ─────────────────────────────────
function expoRoutes(appDir) {
  const files = walk(appDir);
  const routes = [];
  const layouts = [];
  for (const f of files) {
    const rel = path.relative(appDir, f).replace(/\\/g, '/').replace(/\.(tsx|ts|jsx|js)$/, '');
    const base = rel.split('/').pop();
    if (/\.(web|native|ios|android)$/.test(rel)) continue;
    if (base === '_layout') { layouts.push({ dir: rel.replace(/\/?_layout$/, ''), file: f }); continue; }
    if (base.startsWith('+') && base !== '+not-found') continue;
    const segs = rel.split('/');
    const groups = segs.filter((s) => /^\(.*\)$/.test(s)).map((s) => s.slice(1, -1));
    const urlSegs = segs.filter((s) => !/^\(.*\)$/.test(s) && s !== 'index');
    const routePath = '/' + urlSegs.join('/');
    // index screens: the component's own name says more ("Splash", "Studio") than "Home".
    let name = prettyName(rel);
    if (base === 'index') {
      const m = fs.readFileSync(f, 'utf8').match(/export\s+default\s+(?:async\s+)?function\s+([A-Z]\w*)/);
      if (m && !/^(Index|Page|Screen|Route|Default)$/.test(m[1])) name = prettyScreen(m[1]);
    }
    routes.push({
      id: rel, path: routePath, file: f, groups,
      dynamic: urlSegs.some((s) => s.startsWith('[')),
      name,
    });
  }
  // Which routes are tabs: children of a layout that renders <Tabs>.
  for (const l of layouts) {
    const src = fs.readFileSync(l.file, 'utf8');
    l.kind = /<\s*(Tabs|NativeTabs|MaterialTopTabs|Drawer)\b/.test(src) ? (src.includes('Drawer') ? 'drawer' : 'tabs') : 'stack';
  }
  for (const r of routes) {
    const parent = layouts.filter((l) => r.id.startsWith(l.dir ? l.dir + '/' : '') && r.id.split('/').length === (l.dir ? l.dir.split('/').length + 1 : 1));
    r.container = parent[0] ? parent[0].kind : 'stack';
  }
  // Two screens on one URL (app/index and app/(tabs)/index): open the hidden one by its
  // group-qualified href, which expo-router accepts ("/(tabs)"), and tell their names apart.
  const byPath = {};
  for (const r of routes) (byPath[r.path] = byPath[r.path] || []).push(r);
  for (const list of Object.values(byPath)) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.groups.length - b.groups.length);
    for (const r of list.slice(1)) {
      r.href = '/' + r.id.split('/').filter((x) => x !== 'index').join('/');
      if (list.filter((x) => x.name === r.name).length > 1 && r.groups.length) r.name += ` (${r.groups[r.groups.length - 1]})`;
    }
  }
  return { routes, layouts };
}

function prettyName(rel) {
  const segs = rel.split('/').filter((s) => !/^\(.*\)$/.test(s));
  let last = segs[segs.length - 1];
  if (last === 'index') last = segs[segs.length - 2] || 'home';
  // unit/[id] → "Unit", [id] alone → "Detail": the folder says what it is, the param doesn't.
  if (/^\[.*\]$/.test(last)) {
    const parent = segs[segs.length - 2];
    last = parent && !/^\[.*\]$/.test(parent) ? parent : last.replace(/^\[(\.\.\.)?(.*)\]$/, '$2') + ' detail';
  }
  return last.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Turn a link target ("/exam/123", "/exam/${id}", {pathname:'/exam/[paperId]'}) into a route id.
function matchRoute(target, routes) {
  if (!target) return null;
  let t = target.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (!t.startsWith('/')) return null;
  // strip group segments written explicitly, e.g. /(tabs)/dashboard
  t = '/' + t.split('/').filter((s) => s && !/^\(.*\)$/.test(s)).join('/');
  const tSegs = t.split('/').filter(Boolean);
  let best = null;
  for (const r of routes) {
    const rSegs = r.path.split('/').filter(Boolean);
    const catchAll = rSegs.length && /^\[\.\.\./.test(rSegs[rSegs.length - 1]);
    if (!catchAll && rSegs.length !== tSegs.length) continue;
    let score = 0;
    let ok = true;
    for (let i = 0; i < rSegs.length; i++) {
      const rs = rSegs[i];
      const ts = tSegs[i];
      if (/^\[\.\.\./.test(rs)) { score += 0; break; }
      if (ts === undefined) { ok = false; break; }
      if (rs === ts) score += 3;
      else if (rs.startsWith('[') || ts === '*' || ts.startsWith('[')) score += 1;
      else { ok = false; break; }
    }
    if (ok && (!best || score > best.score)) best = { r, score };
  }
  return best ? best.r.id : null;
}

// ── source → navigation calls ──────────────────────────────────────────────
const NAV_METHODS = new Set(['push', 'replace', 'navigate', 'dismissTo', 'reset', 'setParams', 'back', 'goBack', 'dismiss', 'dismissAll', 'popToTop']);

function literalTarget(node) {
  if (!node) return null;
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'TemplateLiteral') {
    return node.quasis.map((q, i) => q.value.cooked + (i < node.expressions.length ? '*' : '')).join('');
  }
  if (node.type === 'ObjectExpression') {
    const p = node.properties.find((x) => x.key && (x.key.name === 'pathname' || x.key.value === 'pathname'));
    if (p) return literalTarget(p.value);
    const s = node.properties.find((x) => x.key && (x.key.name === 'screen' || x.key.name === 'name'));
    if (s) return literalTarget(s.value);
  }
  if (node.type === 'ConditionalExpression') return literalTarget(node.consequent) || literalTarget(node.alternate);
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const l = literalTarget(node.left);
    return l ? l + '*' : null;
  }
  return null;
}

function jsxText(node, out = []) {
  if (!node) return out;
  if (node.type === 'JSXText') { const t = node.value.trim(); if (t) out.push(t); }
  if (node.type === 'JSXExpressionContainer' && node.expression) {
    const e = node.expression;
    if (e.type === 'StringLiteral') out.push(e.value);
    if (e.type === 'TemplateLiteral') out.push(e.quasis.map((q) => q.value.cooked).join('…').trim());
  }
  if (node.type === 'JSXElement') {
    for (const a of node.openingElement.attributes || []) {
      if (a.type !== 'JSXAttribute' || !a.value) continue;
      const n = a.name && a.name.name;
      if (['title', 'label', 'accessibilityLabel', 'aria-label', 'text', 'placeholder'].includes(n)) {
        if (a.value.type === 'StringLiteral') out.push(a.value.value);
        else if (a.value.expression && a.value.expression.type === 'StringLiteral') out.push(a.value.expression.value);
      }
    }
    for (const c of node.children || []) jsxText(c, out);
  }
  if (node.type === 'JSXFragment') for (const c of node.children || []) jsxText(c, out);
  return out;
}

function elementName(n) {
  const o = n.openingElement.name;
  if (o.type === 'JSXIdentifier') return o.name;
  if (o.type === 'JSXMemberExpression') return `${o.object.name}.${o.property.name}`;
  return '?';
}

// Label of the control that triggers a navigation: the text inside the nearest
// JSX element that has the handler, or the icon name if there is no text.
function triggerLabel(p) {
  let el = p.findParent((x) => x.isJSXElement());
  for (let hops = 0; el && hops < 4; hops++) {
    const texts = jsxText(el.node).filter(Boolean);
    if (texts.length) return { label: texts.join(' ').replace(/\s+/g, ' ').slice(0, 60), element: elementName(el.node) };
    const icon = (el.node.openingElement.attributes || []).find((a) => a.name && a.name.name === 'name' && a.value && a.value.type === 'StringLiteral');
    if (icon) return { label: `icon:${icon.value.value}`, element: elementName(el.node) };
    el = el.findParent((x) => x.isJSXElement());
  }
  // handler defined as a function: use its name ("goToResults")
  const fn = p.findParent((x) => x.isFunction());
  const decl = fn && fn.parentPath && fn.parentPath.isVariableDeclarator() ? fn.parentPath.node.id.name : fn && fn.node.id && fn.node.id.name;
  return { label: decl ? decl.replace(/([A-Z])/g, ' $1').trim() : '', element: null };
}

function navCalls(file, ast) {
  const calls = [];
  const imports = [];
  traverse(ast, {
    ImportDeclaration(p) { imports.push(p.node.source.value); },
    CallExpression(p) {
      const c = p.node.callee;
      if (c.type === 'Import' && p.node.arguments[0] && p.node.arguments[0].type === 'StringLiteral') imports.push(p.node.arguments[0].value);
      if (c.type !== 'MemberExpression' && c.type !== 'OptionalMemberExpression') return;
      const m = c.property && (c.property.name || c.property.value);
      if (!NAV_METHODS.has(m)) return;
      const objSrc = c.object.type === 'Identifier' ? c.object.name : c.object.type === 'MemberExpression' && c.object.property ? c.object.property.name : '';
      if (!/router|navigation|nav|navigator|Router/i.test(objSrc)) return;
      const target = ['back', 'goBack', 'dismiss', 'dismissAll', 'popToTop'].includes(m) ? `<${m}>` : literalTarget(p.node.arguments[0]);
      if (!target) return;
      calls.push({ target, method: m, line: p.node.loc && p.node.loc.start.line, ...triggerLabel(p) });
    },
    JSXOpeningElement(p) {
      const name = p.node.name.name || (p.node.name.property && p.node.name.property.name);
      const href = p.node.attributes.find((a) => a.type === 'JSXAttribute' && a.name && a.name.name === 'href');
      if (!href || !href.value) return;
      const target = href.value.type === 'StringLiteral' ? href.value.value : literalTarget(href.value.expression);
      if (!target) return;
      const isRedirect = name === 'Redirect';
      const el = p.parentPath;
      const texts = jsxText(el.node);
      calls.push({ target, method: isRedirect ? 'redirect' : 'link', line: p.node.loc && p.node.loc.start.line, label: texts.join(' ').slice(0, 60), element: name });
    },
  });
  return { calls, imports };
}

// ── react-navigation (non-expo-router) screens ────────────────────────────
// <Stack.Screen name="Home" component={HomeScreen} />, <Tab.Screen name="Cart">{() => <Cart />}</Tab.Screen>,
// and React Navigation 7's static config: createNativeStackNavigator({ screens: { Home: HomeScreen } }).
function reactNavigationRoutes(root, files, onFile) {
  const routes = [];
  const seen = new Set();
  const kindOf = (creator) => (/Tab/i.test(creator) ? 'tabs' : /Drawer/i.test(creator) ? 'drawer' : 'stack');
  files.forEach((f, i) => {
    if (onFile) onFile(i, files.length, f);
    const src = fs.readFileSync(f, 'utf8');
    if (!/\.Screen\b|create\w*Navigator/.test(src)) return;
    const ast = parseFile(f);
    if (!ast) return;
    const importsByName = {};
    const navVars = {}; // Tab → 'tabs'
    const add = (nm, navigator, kind, compName, inComponent) => {
      if (!nm || seen.has(nm)) return;
      seen.add(nm);
      routes.push({ id: nm, path: nm, name: prettyScreen(nm), navigator, componentName: compName, importSpec: compName && importsByName[compName], declaredIn: f, inComponent, groups: [], container: kind });
    };
    const compFromJSX = (node) => {
      let name = null;
      const visit = (n) => {
        if (!n || name) return;
        if (n.type === 'JSXElement') { const o = n.openingElement.name; if (o.type === 'JSXIdentifier' && /^[A-Z]/.test(o.name)) { name = o.name; return; } (n.children || []).forEach(visit); }
        else if (n.type === 'ArrowFunctionExpression' || n.type === 'FunctionExpression') visit(n.body);
        else if (n.type === 'JSXExpressionContainer') visit(n.expression);
        else if (n.type === 'BlockStatement') n.body.forEach((s) => s.type === 'ReturnStatement' && visit(s.argument));
        else if (n.type === 'ParenthesizedExpression') visit(n.expression);
      };
      visit(node);
      return name;
    };
    traverse(ast, {
      ImportDeclaration(p) {
        for (const s of p.node.specifiers) importsByName[s.local.name] = p.node.source.value;
      },
      VariableDeclarator(p) {
        const init = p.node.init;
        if (!init || init.type !== 'CallExpression' || init.callee.type !== 'Identifier' || !/^create\w*Navigator$/.test(init.callee.name)) return;
        const kind = kindOf(init.callee.name);
        if (p.node.id.type === 'Identifier') navVars[p.node.id.name] = kind;
        // static API
        const cfg = init.arguments[0];
        const screens = cfg && cfg.type === 'ObjectExpression' && cfg.properties.find((x) => x.key && (x.key.name === 'screens' || x.key.value === 'screens'));
        if (screens && screens.value.type === 'ObjectExpression') {
          for (const s of screens.value.properties) {
            const nm = s.key && (s.key.name || s.key.value);
            let v = s.value;
            if (v && v.type === 'ObjectExpression') { const sc = v.properties.find((x) => x.key && x.key.name === 'screen'); v = sc && sc.value; }
            add(nm, p.node.id.name, kind, v && v.type === 'Identifier' ? v.name : null);
          }
        }
      },
      JSXElement(p) {
        const n = p.node.openingElement.name;
        if (!(n.type === 'JSXMemberExpression' && n.property.name === 'Screen')) return;
        const attrs = p.node.openingElement.attributes;
        const attr = (k) => attrs.find((a) => a.name && a.name.name === k);
        const name = attr('name');
        const nm = name && (name.value.type === 'StringLiteral' ? name.value.value : name.value.expression && (name.value.expression.value || (name.value.expression.quasis && name.value.expression.quasis[0].value.cooked)));
        const comp = attr('component') || attr('getComponent');
        let compName = comp && comp.value.expression && (comp.value.expression.name || compFromJSX(comp.value.expression));
        if (!compName) compName = compFromJSX({ type: 'JSXElement', openingElement: { name: { type: 'JSXMemberExpression' } }, children: p.node.children });
        // The component this navigator is drawn in (function Tabs() { <Tab.Navigator>… }):
        // a screen whose component is Tabs is the parent of these screens.
        const fn = p.getFunctionParent();
        let inComponent = fn && fn.node.id && fn.node.id.name;
        if (!inComponent && fn && fn.parentPath && fn.parentPath.node.type === 'VariableDeclarator' && fn.parentPath.node.id.type === 'Identifier') inComponent = fn.parentPath.node.id.name;
        add(nm, n.object.name, navVars[n.object.name] || kindOf(n.object.name), compName, inComponent || null);
      },
    });
  });
  return routes;
}

function prettyScreen(nm) {
  return String(nm).replace(/Screen$/, '').replace(/[-_]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\b\w/g, (c) => c.toUpperCase()).trim() || nm;
}

// Find where a component used by a screen is defined: imported file, or this file.
function componentFile(r, resolve) {
  if (r.importSpec) return resolve(r.declaredIn, r.importSpec) || r.declaredIn;
  return r.declaredIn;
}

function scan(root, { onProgress } = {}) {
  const progress = onProgress || (() => {});
  root = path.resolve(root);
  const resolve = makeResolver(root);
  const appDir = ['app', 'src/app'].map((d) => path.join(root, d)).find((d) => fs.existsSync(d) && walk(d).some((f) => /_layout\.|index\./.test(f)));
  const pkg = readJSON(path.join(root, 'package.json')) || {};
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  let routes = [];
  let router = 'unknown';
  if (appDir && deps['expo-router']) {
    router = 'expo-router';
    routes = expoRoutes(appDir).routes;
  } else {
    router = 'react-navigation';
    const files = walk(root);
    routes = reactNavigationRoutes(root, files, (i, n, f) => progress('Finding screens', i + 1, n, path.relative(root, f)));
    for (const r of routes) r.file = componentFile(r, resolve);
    // Nesting: a screen whose component file declares another navigator is that navigator's parent.
    for (const r of routes) {
      const parent = (r.inComponent && routes.find((p) => p !== r && p.componentName === r.inComponent && p.file === r.declaredIn))
        || routes.find((p) => p !== r && p.file && p.file === r.declaredIn && p.declaredIn !== r.declaredIn);
      if (parent) r.parent = parent.id;
    }
  }

  // Parse each screen and the local components it pulls in (to depth 3).
  const cache = new Map();
  const info = (f) => {
    if (!cache.has(f)) { const ast = parseFile(f); cache.set(f, ast ? navCalls(f, ast) : { calls: [], imports: [] }); }
    return cache.get(f);
  };
  const edges = [];
  const seenEdge = new Set();
  for (const [i, r] of routes.entries()) {
    progress('Mapping', i + 1, routes.length, `${r.name}  ${r.path}`);
    if (!r.file) continue;
    const visited = new Set();
    const queue = [[r.file, 0, null]];
    while (queue.length) {
      const [f, depth, via] = queue.shift();
      if (visited.has(f)) continue;
      visited.add(f);
      const { calls, imports } = info(f);
      for (const c of calls) {
        let to = null;
        if (c.target.startsWith('<')) to = c.target;
        else if (router === 'expo-router') to = matchRoute(c.target, routes);
        else to = routes.find((x) => x.id === c.target) ? c.target : null;
        if (!to || to === r.id) continue;
        const key = `${r.id}|${to}|${c.label}|${via || ''}`;
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);
        edges.push({ from: r.id, to, label: c.label || '', element: c.element || null, method: c.method, via, file: path.relative(root, f).replace(/\\/g, '/'), line: c.line, raw: c.target });
      }
      if (depth < 3) {
        for (const spec of imports) {
          const target = resolve(f, spec);
          if (target && !target.includes('node_modules') && !(appDir && target.startsWith(appDir))) {
            queue.push([target, depth + 1, via || path.basename(target).replace(/\.\w+$/, '')]);
          }
        }
      }
    }
  }

  // Entry: index route or first route.
  const entry = (routes.find((r) => r.path === '/') || routes[0] || {}).id || null;
  return {
    app: { name: pkg.name, root },
    router,
    entry,
    routes: routes.map(({ file, declaredIn, importSpec, inComponent, ...r }) => ({ ...r, file: file ? path.relative(root, file).replace(/\\/g, '/') : null })),
    edges,
  };
}

module.exports = { scan, matchRoute };

if (require.main === module) {
  const out = scan(process.argv[2] || '.');
  console.log(JSON.stringify({ router: out.router, routes: out.routes.length, edges: out.edges.length }, null, 1));
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
}
