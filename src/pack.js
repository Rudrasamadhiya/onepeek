/**
 * Packs an Expo web export + the screen graph into ONE self-contained HTML file.
 * Every script, image, font and the Skia engine is gzipped, base64'd and
 * embedded; the viewer unpacks them in the browser (DecompressionStream).
 */
const { scrubRecording } = require('./scrub');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { TYPES } = require('./serve');

const RT = path.join(__dirname, 'runtime');
const COMPRESSIBLE = /\.(js|css|json|svg|ttf|otf|wasm|txt|html|map)$/i;

function listFiles(dir, base = dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push({ abs: p, url: '/' + path.relative(base, p).replace(/\\/g, '/') });
  }
  return out;
}

const ICONS = {
  restart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M7 7.5l3.5 8.5M17 7.5l-3.5 8.5M7.5 6h9"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
};

/** Make the app read its URL from onepeek's virtual address bar. */
function rewriteBundle(code, assetUrls) {
  code = code
    .replace(/\bwindow\.location\b/g, '__opLoc')
    .replace(/\bwindow\.history\b/g, '__opHist')
    .replace(/\bglobalThis\.location\b/g, '__opLoc')
    .replace(/\bglobalThis\.history\b/g, '__opHist')
    .replace(/(^|[^.\w$'"])location\.(href|pathname|search|hash|origin|host|hostname|protocol|assign|replace|reload)\b/g, '$1__opLoc.$2')
    .replace(/(^|[^.\w$'"])history\.(pushState|replaceState|state|go|back|forward|length)\b/g, '$1__opHist.$2')
    // Packages built for ES modules (zustand 4, Vite-style env checks) read import.meta;
    // the app runs as a classic script, where that is a syntax error for the whole bundle.
    .replace(/\bimport\.meta\b/g, '__opImportMeta');
  // Asset URLs in the bundle → blob URLs at runtime.
  code = code.replace(/(["'])(\/(?:assets|_expo)\/[^"'\s]+?)\1/g, (m, q, u) => {
    const clean = decodeURI(u.split('?')[0]);
    return assetUrls.has(clean) || assetUrls.has(u) ? `__OP_U(${q}${u}${q})` : m;
  });
  return code;
}

// Expo "server" output has no index.html (a server renders it). Write the page the
// server would: Expo's runtime, the shared chunk, then the entry, and the CSS.
function synthIndex(dir) {
  const jsDir = path.join(dir, '_expo', 'static', 'js', 'web');
  const cssDir = path.join(dir, '_expo', 'static', 'css');
  const js = fs.existsSync(jsDir) ? fs.readdirSync(jsDir) : [];
  const pick = (re) => js.filter((f) => re.test(f)).map((f) => `/_expo/static/js/web/${f}`);
  const scripts = [...pick(/^__expo-metro-runtime-.*\.js$/), ...pick(/^__common-.*\.js$/), ...pick(/^entry-.*\.js$/)];
  if (!scripts.length) throw new Error(`No web bundle found in ${dir}. Run with --verbose to see Expo's output.`);
  const css = fs.existsSync(cssDir) ? fs.readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => `<link rel="stylesheet" href="/_expo/static/css/${f}">`).join('') : '';
  return `<!DOCTYPE html><html><head><style>html,body,#root{height:100%;margin:0}body{overflow:hidden}#root{display:flex}</style>${css}</head><body><div id="root"></div>${scripts.map((s) => `<script src="${s}" defer></script>`).join('')}</body></html>`;
}

function pack({ exportDir, graph, outFile, app, projectRoot, recording, splash, accent, allowNetwork, signedIn, iconFamilies, onProgress, map = true }) {
  // Expo "server" output keeps the web app in client/.
  if (!fs.existsSync(path.join(exportDir, 'index.html')) && fs.existsSync(path.join(exportDir, 'client', '_expo'))) exportDir = path.join(exportDir, 'client');
  const indexHtml = fs.existsSync(path.join(exportDir, 'index.html')) ? fs.readFileSync(path.join(exportDir, 'index.html'), 'utf8') : synthIndex(exportDir);
  const head = (indexHtml.match(/<head[^>]*>([\s\S]*?)<\/head>/i) || [, ''])[1]
    .replace(/<script[^>]*src=[^>]*><\/script>/gi, '')
    .replace(/<link[^>]*rel="?(icon|shortcut icon|manifest)"?[^>]*>/gi, '')
    .replace(/<meta[^>]*(charset|viewport)[^>]*>/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, '');
  const body = (indexHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i) || [, '<div id="root"></div>'])[1]
    .replace(/<script[^>]*src=[^>]*><\/script>/gi, '')
    .replace(/<noscript>[\s\S]*?<\/noscript>/gi, '');
  const scriptSrcs = [...indexHtml.matchAll(/<script[^>]*src="([^"]+)"/gi)].map((m) => m[1]);
  const cssLinks = [...indexHtml.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/gi)].map((m) => m[1]);

  const all = listFiles(exportDir).filter((f) => !['/index.html', '/metadata.json', '/favicon.ico'].includes(f.url) && !f.url.endsWith('.map'));
  const bundleSet = new Set(scriptSrcs.map((s) => s.split('?')[0]));
  // Everything except the entry bundles is an asset, including the route chunks Expo
  // loads on demand (/_expo/static/js/web/_layout-….js): they are served from the file too.
  const assets = all.filter((f) => !bundleSet.has(f.url));
  const isChunk = (u) => /^\/_expo\/static\/js\/.*\.js$/.test(u);
  const assetUrls = new Set(assets.map((a) => a.url));

  const files = {};
  const blobs = [];
  const weights = []; // what each file adds to the HTML (base64)
  let n = 0;
  const totalFiles = 4 + all.length;
  const add = (id, buf, meta) => {
    if (onProgress) onProgress(Object.keys(files).length + 1, totalFiles, (meta.url || id).split('/').pop());
    const gz = COMPRESSIBLE.test(meta.url || id) || meta.forceGz;
    const data = gz ? zlib.gzipSync(buf, { level: 9 }) : buf;
    files[id] = { ...meta, gz, size: buf.length };
    weights.push({ url: meta.url || id, bytes: Math.ceil(data.length / 3) * 4 });
    blobs.push(`<script type="application/x-onepeek" id="op-d-${id}">${data.toString('base64')}</script>`);
  };

  add('frame', Buffer.from(fs.readFileSync(path.join(RT, 'frame.js'), 'utf8')), { url: 'frame.js' });
  add('net', Buffer.from(fs.readFileSync(path.join(RT, 'net.js'), 'utf8')), { url: 'net.js' });
  if (recording) add('recording', Buffer.from(JSON.stringify(scrubRecording(recording))), { url: 'recording.json' });

  const bundles = [];
  for (const src of scriptSrcs) {
    const abs = path.join(exportDir, src.split('?')[0]);
    if (!fs.existsSync(abs)) continue;
    const id = 'js' + n++;
    add(id, Buffer.from(rewriteBundle(fs.readFileSync(abs, 'utf8'), assetUrls)), { url: src, kind: 'bundle' });
    bundles.push(id);
  }
  let css = '';
  for (const href of cssLinks) {
    const abs = path.join(exportDir, href.split('?')[0]);
    if (fs.existsSync(abs)) css += fs.readFileSync(abs, 'utf8') + '\n';
  }

  // Assets: skip icon fonts the app never uses, store identical files once.
  const byHash = new Map();
  let skipped = 0;
  for (const a of assets) {
    if (a.url.endsWith('.css') && cssLinks.includes(a.url)) continue;
    const fam = a.url.match(/vector-icons\/.*\/Fonts\/([A-Za-z0-9_]+)\.[0-9a-f]+\.ttf$/);
    if (fam && iconFamilies && !iconFamilies.has(fam[1].split('_')[0])) { skipped += fs.statSync(a.abs).size; continue; }
    const buf = isChunk(a.url) ? Buffer.from(rewriteBundle(fs.readFileSync(a.abs, 'utf8'), assetUrls)) : fs.readFileSync(a.abs);
    const h = require('crypto').createHash('sha1').update(buf).digest('hex');
    if (byHash.has(h)) { files[byHash.get(h)].urls.push(a.url); continue; }
    const id = 'a' + n++;
    byHash.set(h, id);
    add(id, buf, { url: a.url, urls: [a.url], kind: 'asset', type: TYPES[path.extname(a.url).toLowerCase()] || 'application/octet-stream' });
  }

  // Skia on the web needs the CanvasKit engine before the app starts.
  const usesSkia = [...scriptSrcs, ...assets.filter((a) => isChunk(a.url)).map((a) => a.url)].some((s) => {
    const abs = path.join(exportDir, s.split('?')[0]);
    return fs.existsSync(abs) && fs.readFileSync(abs, 'utf8').includes('CanvasKit');
  });
  if (usesSkia) {
    let ckDir = null;
    try { ckDir = path.dirname(require.resolve('canvaskit-wasm/package.json', { paths: [projectRoot, path.join(projectRoot, 'node_modules/@shopify/react-native-skia')] })); } catch {}
    if (ckDir) {
      const full = fs.existsSync(path.join(ckDir, 'bin/full/canvaskit.wasm')) ? 'bin/full' : 'bin';
      add('canvaskitjs', fs.readFileSync(path.join(ckDir, full, 'canvaskit.js')), { url: 'canvaskit.js' });
      add('canvaskitwasm', fs.readFileSync(path.join(ckDir, full, 'canvaskit.wasm')), { url: 'canvaskit.wasm', forceGz: true });
    }
  }

  const colors = { tabs: '#7c7bff', stack: '#38bdf8', auth: '#f472b6', drawer: '#a3e635', modal: '#fbbf24', dynamic: '#34d399' };
  const manifest = {
    app, graph, files, bundles,
    head: head + (css ? `<style>${css}</style>` : ''),
    body,
    colors,
    device: { w: 390, h: 844 },
    allowNetwork: !!allowNetwork,
    signedIn: !!signedIn,
    noMap: !map,
  };

  const icon = app.icon || '';
  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(app.name)} · interactive preview</title>
<meta name="description" content="${esc(app.name)}: tap through every screen of the app, right in your browser.">
<meta name="generator" content="onepeek">
${icon ? `<link rel="icon" href="${icon}">` : ''}
<style>:root{--accent:${accent || '#6d5cff'};--splash:${splash || '#ffffff'}}
${fs.readFileSync(path.join(RT, 'shell.css'), 'utf8')}</style>
</head><body${map ? '' : ' class="op-nomap"'}>
<div id="op-bg"></div>
<div id="op-app">
  <section id="op-stage">
    <div id="op-phone"><div id="op-screen"><div id="op-status"><span id="op-time">9:41</span><span id="op-island"></span><span id="op-sys"><svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="18" height="9" rx="2"/><rect x="25" y="4.5" width="1.6" height="4" rx=".8" opacity=".45"/></svg></span></div>
      <div id="op-loader">${icon ? `<img src="${icon}" alt="">` : ''}<div id="op-load-track"><div id="op-load-bar"></div></div><div id="op-load-status">Unpacking…</div></div>
    </div></div>
  </section>
  <aside id="op-side">
    <header id="op-top">
      ${icon ? `<img src="${icon}" alt="">` : ''}
      <div><div id="op-title">${esc(app.name)}</div><div id="op-stats"></div></div>
      <div id="op-actions">
        <button class="op-pill" id="op-back" title="Back">${ICONS.back}Back</button>
        <button class="op-pill" id="op-restart" title="Restart the app">${ICONS.restart}Restart</button>
        <button class="op-pill" data-toggle="show-list" title="All screens">${ICONS.list}Screens</button>
        <button class="op-pill op-close" data-toggle="show-map" title="Close">${ICONS.close}</button>
      </div>
    </header>
    <div id="op-mapwrap">
      <canvas id="op-graph"></canvas>
      <div id="op-legend"><span><i class="op-dot" style="background:${colors.tabs};color:${colors.tabs}"></i>Tab</span><span><i class="op-dot" style="background:${colors.stack};color:${colors.stack}"></i>Screen</span><span><i class="op-dot" style="background:${colors.dynamic};color:${colors.dynamic}"></i>Detail</span><span><i class="op-dot" style="background:${colors.auth};color:${colors.auth}"></i>Sign-in</span></div>
      <div id="op-maphint">Drag to orbit · scroll to zoom · click a screen to open it</div>
      <div id="op-panel"><div id="op-current"><div class="op-muted">Loading…</div></div></div>
    </div>
    <footer id="op-bottom"><span id="op-path">/</span><span id="op-brand">Made with <b>onepeek</b></span></footer>
  </aside>
</div>
<div id="op-dock">
  ${map ? `<button data-toggle="show-map" aria-label="Screen map">${ICONS.map}</button>` : `<button aria-label="Back" onclick="document.getElementById('op-back').click()">${ICONS.back}</button>`}
  <button data-toggle="show-list" aria-label="All screens">${ICONS.list}</button>
  <button id="op-restart-m" aria-label="Restart" onclick="document.getElementById('op-restart').click()">${ICONS.restart}</button>
</div>
<div id="op-listwrap" data-toggle="show-list"><div id="op-listbox"><input id="op-search" placeholder="Search ${graph.routes.length} screens…" autocomplete="off"><div id="op-list"></div></div></div>
<div id="op-tip"></div>
<script type="application/json" id="op-manifest">${JSON.stringify(manifest).replace(/</g, '\\u003c')}</script>
${blobs.join('\n')}
${map ? `<script>${fs.readFileSync(path.join(RT, 'graph3d.js'), 'utf8')}</script>` : ''}
<script>${fs.readFileSync(path.join(RT, 'shell.js'), 'utf8')}</script>
</body></html>`;
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, html);
  // What takes the space, for the summary.
  const KIND = [[/\.(mp3|m4a|aac|wav|ogg|opus|flac|caf)$/i, 'audio'], [/\.(mp4|mov|webm|m4v)$/i, 'video'], [/\.(png|jpe?g|gif|webp|svg|bmp|ico|heic|avif)$/i, 'images'], [/\.(ttf|otf|woff2?)$/i, 'fonts'], [/\.(js|wasm|css|json)$/i, 'code'], [/\.(riv|lottie)$|lottie/i, 'animations']];
  const byKind = {};
  for (const w of weights) {
    const k = (KIND.find(([re]) => re.test(w.url)) || [null, 'other'])[1];
    byKind[k] = byKind[k] || { bytes: 0, count: 0 };
    byKind[k].bytes += w.bytes; byKind[k].count++;
  }
  const largest = weights.slice().sort((a, b) => b.bytes - a.bytes).slice(0, 5);
  return { bytes: Buffer.byteLength(html), files: Object.keys(files).length, skipped, byKind, largest };
}

function esc(s) { return String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

module.exports = { pack, rewriteBundle, synthIndex };
