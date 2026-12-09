/* The onepeek viewer: unpacks the app from this file, runs it in a phone
 * frame, and draws the 3D screen map next to it. */
(function () {
  var M = JSON.parse(document.getElementById('op-manifest').textContent);
  var G = M.graph;
  var $ = function (s) { return document.querySelector(s); };
  var statusEl = $('#op-load-status'), barEl = $('#op-load-bar');
  var DEVICE = M.device || { w: 390, h: 844 };

  window.__onepeekShell = { reload: function () { boot(currentPath || G.entryPath || '/'); } };

  function b64ToBytes(b64) {
    var bin = atob(b64), len = bin.length, out = new Uint8Array(len);
    for (var i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function gunzip(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to open the preview (needs DecompressionStream).');
    var ds = new DecompressionStream('gzip');
    var buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(buf);
  }
  var cache = {};
  async function load(id) {
    if (cache[id]) return cache[id];
    var el = document.getElementById('op-d-' + id);
    var raw = b64ToBytes(el.textContent.trim());
    cache[id] = M.files[id].gz ? await gunzip(raw) : raw;
    return cache[id];
  }
  var textDec = new TextDecoder();

  // ── unpack once ────────────────────────────────────────────────────────
  var unpacked = null;
  async function unpack() {
    if (unpacked) return unpacked;
    var ids = Object.keys(M.files);
    var done = 0;
    var out = {};
    await Promise.all(ids.map(async function (id) {
      out[id] = await load(id);
      done++;
      barEl.style.transform = 'scaleX(' + (done / ids.length) + ')';
      statusEl.textContent = 'Unpacking ' + Math.round((done / ids.length) * 100) + '%';
    }));
    unpacked = out;
    return out;
  }

  // ── the app frame ──────────────────────────────────────────────────────
  var iframe = null, currentPath = null, recording;
  async function boot(initialPath) {
    var files = await unpack();
    var host = $('#op-screen');
    if (iframe) iframe.remove();
    iframe = document.createElement('iframe');
    iframe.setAttribute('title', M.app.name);
    iframe.setAttribute('allow', 'clipboard-write; fullscreen');
    host.appendChild(iframe);
    var w = iframe.contentWindow, d = iframe.contentDocument;
    hideCrash();
    curId = null;
    var bootedAt = Date.now();
    // A screen whose code throws while rendering takes the whole app down (blank page).
    // Notice that, and show what happened instead of a white phone.
    var onErr = function (msg) {
      lastError = String(msg || 'Unknown error').split(/\n/)[0].slice(0, 300);
      setTimeout(function () { if (iframe && iframe.contentWindow === w) checkCrash(d); }, 350);
    };
    d.open();
    d.write('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' + M.head + '</head><body>' + M.body + '</body></html>');
    d.close();
    // After open/close: document.open() drops every listener on the window.
    w.addEventListener('error', function (ev) { onErr((ev.error && ev.error.message) || ev.message); });

    // Assets become blob URLs owned by the frame.
    var urls = {};
    Object.keys(M.files).forEach(function (id) {
      var f = M.files[id];
      if (f.kind !== 'asset') return;
      var u = w.URL.createObjectURL(new w.Blob([files[id]], { type: f.type }));
      (f.urls || [f.url]).forEach(function (x) { urls[x] = u; });
    });
    if (recording === undefined) recording = M.files.recording ? JSON.parse(textDec.decode(files.recording)) : null;
    w.__onepeekBoot = { mode: 'replay', initialPath: initialPath || '/', urls: urls, recording: recording && JSON.parse(JSON.stringify(recording)), allowNetwork: M.allowNetwork, signedIn: M.signedIn };
    runScript(w, d, textDec.decode(files.frame));
    w.__onepeek.onPath(onPath);
    runScript(w, d, textDec.decode(files.net));
    if (M.files.canvaskitjs) {
      runScript(w, d, textDec.decode(files.canvaskitjs));
      var wasmUrl = w.URL.createObjectURL(new w.Blob([files.canvaskitwasm], { type: 'application/wasm' }));
      try {
        w.CanvasKit = await w.CanvasKitInit({ locateFile: function () { return wasmUrl; } });
      } catch (e) { console.warn('[onepeek] Skia failed to start', e); }
    }
    // Hand the screen to the app before it starts, so its own launch animation plays from frame one.
    var loader = $('#op-loader');
    loader.style.transition = 'none';
    loader.classList.add('gone');
    await new Promise(function (r) { requestAnimationFrame(function () { r(); }); });
    M.bundles.forEach(function (id) { runScript(w, d, textDec.decode(files[id])); });
    onPath(w.__onepeek.path());
    // Still nothing on screen a few seconds in: the start screen crashed on launch.
    setTimeout(function () { if (iframe && iframe.contentWindow === w) checkCrash(d, true); }, 6000 + Math.min(4000, Date.now() - bootedAt));
  }
  function runScript(w, d, code) {
    var s = d.createElement('script');
    s.textContent = code;
    d.head.appendChild(s);
  }

  // ── a screen that crashes: show it, let the viewer move on ─────────────
  var lastError = null, goodId = null, curId = null, crashed = {};
  function checkCrash(d, quiet) {
    var root = d.getElementById('root') || d.body;
    if (root && root.firstElementChild && root.getBoundingClientRect().height > 2) { lastError = null; return; }
    if (quiet && !lastError) return;
    var r = null;
    try { r = byId[iframe.contentWindow.__onepeekPending]; } catch (e) {}
    if (!r) try { var cr = iframe.contentWindow.__onepeekNav.getCurrentRoute(); r = cr && byId[cr.name]; } catch (e) {}
    r = r || byId[curId] || matchRoute(currentPath);
    // Back goes to the last screen that worked: the one on show when this one was opened.
    if (curId && r && curId !== r.id && !crashed[curId]) goodId = curId;
    if (r) { crashed[r.id] = lastError || 'Nothing was drawn'; curId = r.id; renderScreen(r); if (graph) graph.select(r.id); }
    showCrash(r, lastError);
  }
  function showCrash(r, msg) {
    var host = $('#op-screen');
    var el = $('#op-crash');
    if (!el) { el = document.createElement('div'); el.id = 'op-crash'; host.appendChild(el); }
    var canBack = goodId && byId[goodId] && (!r || goodId !== r.id);
    el.innerHTML = '<div class="op-crash-card"><div class="op-crash-icon">!</div><b>This screen hit an error</b>' +
      '<div class="op-crash-where">' + esc(r ? (r.path && r.path !== r.id ? r.name + ' · ' + r.path : r.name) : currentPath || '') + '</div>' +
      (msg ? '<code>' + esc(msg) + '</code>' : '') +
      '<div class="op-crash-note">The rest of the app works. It may need data that is not in this preview.</div>' +
      '<div class="op-crash-actions">' + (canBack ? '<button data-crash="back">Go back</button>' : '') +
      '<button data-crash="start">Start again</button><button data-crash="map">Pick another screen</button></div></div>';
    el.style.display = 'flex';
  }
  function hideCrash() { var el = $('#op-crash'); if (el) el.style.display = 'none'; }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-crash]');
    if (!b) return;
    var a = b.getAttribute('data-crash');
    if (a === 'back') reopen(byId[goodId]);
    else if (a === 'start') boot(G.entryPath || '/');
    else { hideCrash(); document.body.classList.add('show-map'); }
  });

  // ── route matching (same rules as the scanner) ─────────────────────────
  function matchRoute(p) {
    var t = (p || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
    var ts = t.split('/').filter(Boolean), best = null;
    G.routes.forEach(function (r) {
      var rs = r.path.split('/').filter(Boolean);
      var catchAll = rs.length && /^\[\.\.\./.test(rs[rs.length - 1]);
      if (!catchAll && rs.length !== ts.length) return;
      var score = 0, ok = true;
      for (var i = 0; i < rs.length; i++) {
        if (/^\[\.\.\./.test(rs[i])) break;
        if (ts[i] === undefined) { ok = false; break; }
        if (rs[i] === ts[i]) score += 3; else if (rs[i][0] === '[') score += 1; else { ok = false; break; }
      }
      if (ok && (!best || score > best.score)) best = { r: r, score: score };
    });
    return best && best.r;
  }

  var byId = {};
  G.routes.forEach(function (r) { byId[r.id] = r; });

  function onPath(p, name) {
    // React Navigation has no URLs: the screen comes by name (shims/react-navigation.js).
    var rn = G.router === 'react-navigation';
    var r = (name && byId[name]) || (rn ? byId[curId] || null : matchRoute(p));
    if (curId && (!r || r.id !== curId) && !crashed[curId]) goodId = curId;
    currentPath = p;
    curId = r ? r.id : null;
    $('#op-path').textContent = rn && r ? r.name : p;
    if (r && graph) graph.select(r.id);
    renderScreen(r);
  }

  function hrefFor(r) {
    if (r.sample) return r.sample;
    return (r.href || r.path).replace(/\[\.\.\.(\w+)\]/g, 'demo').replace(/\[(\w+)\]/g, 'demo') || '/';
  }
  // Start the app again and open screen r (the app's state is gone after a crash).
  function reopen(r) {
    if (!r) return boot(G.entryPath || '/');
    if (G.router !== 'react-navigation') return boot(hrefFor(r));
    boot(G.entryPath || '/').then(function () {
      var tries = 0;
      (function wait() {
        var nav = iframe && iframe.contentWindow.__onepeekNav;
        if (nav && (!nav.isReady || nav.isReady())) return setTimeout(function () { go(r); }, 100);
        if (tries++ < 50) setTimeout(wait, 100);
      })();
    });
  }
  function go(r) {
    if (!iframe) return;
    if (G.router === 'react-navigation') {
      // Open nested screens through their parents: navigate(top, {screen: …}).
      var chain = [r], seenP = {};
      while (chain[0].parent && byId[chain[0].parent] && !seenP[chain[0].parent]) { seenP[chain[0].parent] = 1; chain.unshift(byId[chain[0].parent]); }
      var params;
      for (var i = chain.length - 1; i > 0; i--) params = { screen: chain[i].id, params: params };
      iframe.contentWindow.__onepeek.go(null, chain[0].id, params);
    } else iframe.contentWindow.__onepeek.go(hrefFor(r));
    document.body.classList.remove('show-list');
    if (window.matchMedia('(max-width: 820px)').matches) document.body.classList.remove('show-map');
  }

  // ── side panel: the selected screen and its buttons ────────────────────
  function renderScreen(r) {
    var el = $('#op-current');
    if (!r) { el.innerHTML = '<div class="op-muted">Unmapped screen</div>'; return; }
    var outs = G.edges.filter(function (e) { return e.from === r.id && byId[e.to]; });
    var ins = G.edges.filter(function (e) { return e.to === r.id && byId[e.from]; });
    var seen = {};
    var rows = outs.filter(function (e) { var k = e.to + '|' + e.label; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 40).map(function (e) {
      return '<button class="op-edge" data-go="' + esc(e.to) + '"><span class="op-btn-label">' + esc(niceLabel(e)) + '</span><span class="op-arrow">→</span><span class="op-target">' + esc(byId[e.to].name) + '</span></button>';
    }).join('');
    var from = uniq(ins.map(function (e) { return e.from; })).slice(0, 12).map(function (id) {
      return '<button class="op-chip" data-go="' + esc(id) + '">' + esc(byId[id].name) + '</button>';
    }).join('');
    el.innerHTML =
      '<div class="op-cur-head"><span class="op-dot" style="background:' + (M.colors[r.kind] || '#8b8cff') + '"></span><div><div class="op-cur-name">' + esc(r.name) + '</div><div class="op-cur-path">' + esc(r.path) + '</div></div></div>' +
      (crashed[r.id] ? '<div class="op-crash-tag">⚠ Hit an error in this preview: ' + esc(crashed[r.id]) + '</div>' : '') +
      (rows ? '<div class="op-sec">Buttons on this screen</div>' + rows : '<div class="op-muted">No outgoing buttons found.</div>') +
      (from ? '<div class="op-sec">Reached from</div><div class="op-chips">' + from + '</div>' : '');
  }
  function niceLabel(e) {
    var l = (e.label || '').trim();
    if (/^icon:/.test(l)) return '⦿ ' + l.slice(5).replace(/-/g, ' ');
    return l || (e.via ? 'In ' + e.via : 'Action');
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]');
    if (b && byId[b.getAttribute('data-go')]) go(byId[b.getAttribute('data-go')]);
  });

  // ── screen list ────────────────────────────────────────────────────────
  function renderList(q) {
    q = (q || '').toLowerCase();
    $('#op-list').innerHTML = G.routes.filter(function (r) { return !q || (r.name + ' ' + r.path).toLowerCase().indexOf(q) >= 0; }).map(function (r) {
      return '<button class="op-list-row" data-go="' + esc(r.id) + '"><span class="op-dot" style="background:' + (M.colors[r.kind] || '#8b8cff') + '"></span><span>' + esc(r.name) + '</span><span class="op-list-path">' + esc(r.path) + '</span></button>';
    }).join('');
  }
  $('#op-search').addEventListener('input', function (e) { renderList(e.target.value); });
  renderList('');

  // ── graph ──────────────────────────────────────────────────────────────
  var graph = null;
  var tip = $('#op-tip');
  // Embedded on another page (file.html#embed): just the app, that page has its own controls.
  if (/embed/.test(location.hash)) document.body.classList.add('op-embed');

  function startGraph() {
    if (M.noMap || !window.Graph3D) return;
    var links = [];
    var pairs = {};
    G.edges.forEach(function (e) {
      if (!byId[e.from] || !byId[e.to]) return;
      var k = e.from + '>' + e.to;
      if (pairs[k]) return;
      pairs[k] = 1;
      links.push({ source: e.from, target: e.to, weak: !!e.via });
    });
    graph = new window.Graph3D($('#op-graph'), {
      nodes: G.routes.map(function (r) { return { id: r.id, label: r.name, kind: r.kind }; }),
      links: links,
    }, {
      colors: M.colors,
      insetRight: function () { var p = $('#op-panel'); return window.matchMedia('(max-width: 1180px)').matches ? 0 : p.offsetWidth + 20; },
      onSelect: function (n) { go(byId[n.id]); },
      onHover: function (n) {
        if (!n) { tip.classList.remove('on'); return; }
        var r = byId[n.id];
        var outs = uniq(G.edges.filter(function (e) { return e.from === r.id && byId[e.to]; }).map(function (e) { return e.to; })).length;
        tip.innerHTML = '<b>' + esc(r.name) + '</b><span>' + esc(r.path) + '</span><span>' + outs + ' destinations · tap to open</span>';
        tip.classList.add('on');
      },
    });
    if (currentPath) onPath(currentPath);
  }
  document.addEventListener('mousemove', function (e) { tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px'; });

  // ── phone sizing ───────────────────────────────────────────────────────
  function fit() {
    var phone = $('#op-phone');
    var mobile = window.matchMedia('(max-width: 820px)').matches;
    if (mobile) { phone.style.transform = ''; phone.style.width = ''; phone.style.height = ''; return; }
    var stage = $('#op-stage').getBoundingClientRect();
    var bez = 14;
    var s = Math.min((stage.height - 40) / (DEVICE.h + bez * 2), (stage.width - 40) / (DEVICE.w + bez * 2), 1.15);
    phone.style.width = DEVICE.w + bez * 2 + 'px';
    phone.style.height = DEVICE.h + bez * 2 + 'px';
    phone.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fit);
  fit();

  // ── status bar: tinted like the top edge of the current screen ─────────
  function tint() {
    try {
      var d = iframe && iframe.contentDocument;
      if (!d) return;
      var el = d.elementFromPoint(DEVICE.w / 2, 2), c = null;
      while (el && el !== d.documentElement) {
        var bg = getComputedStyle(el).backgroundColor;
        if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) { c = bg; break; }
        el = el.parentElement;
      }
      c = c || '#ffffff';
      var m = c.match(/[\d.]+/g).map(Number);
      var lum = (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255;
      var scr = $('#op-screen');
      scr.style.setProperty('--sbg', c);
      scr.style.setProperty('--sfg', lum > 0.6 ? '#0b0b10' : '#ffffff');
    } catch (e) {}
  }
  setInterval(tint, 400);

  // ── controls ───────────────────────────────────────────────────────────
  $('#op-restart').addEventListener('click', function () { boot(G.entryPath || '/'); });
  $('#op-back').addEventListener('click', function () { if (iframe) iframe.contentWindow.__onepeek.back(); });
  document.querySelectorAll('[data-toggle]').forEach(function (b) {
    b.addEventListener('click', function (e) {
      // The list's backdrop closes it; clicks inside the list box don't.
      if (b.id === 'op-listwrap' && e.target !== b) return;
      var c = b.getAttribute('data-toggle');
      var on = !document.body.classList.contains(c);
      document.body.classList.remove('show-map', 'show-list');
      if (on) document.body.classList.add(c);
      setTimeout(function () { if (graph) graph.resize(); }, 50);
    });
  });
  $('#op-stats').textContent = G.routes.length + ' screens · ' + G.edges.filter(function (e) { return byId[e.from] && byId[e.to]; }).length + ' connections';

  boot(G.entryPath || '/').catch(function (e) {
    statusEl.textContent = String(e && e.message || e);
    console.error(e);
  });
  startGraph();
})();
