/* The onepeek viewer for recorded apps (Kotlin, Java, Swift…): every screen is a
 * screenshot from the real app, and every button onepeek tapped is a hotspot that
 * opens the screen it led to. Same phone frame, list and 3D map as the JS viewer.
 * When the file also carries the real app (Flutter), the phone runs it live and the
 * screenshots are what the map and list open. */
(function () {
  var M = JSON.parse(document.getElementById('op-manifest').textContent);
  var $ = function (s) { return document.querySelector(s); };
  var DEVICE = M.device || { w: 390, h: 844 };
  var COLORS = M.colors || { tabs: '#7c7bff', stack: '#38bdf8', auth: '#f472b6' };
  var byId = {};
  M.screens.forEach(function (s) { byId[s.id] = s; });
  // Menus, dialogs and drawers open over a screen: they aren't pages of their own in the list or the map.
  var PAGES = M.screens.filter(function (s) { return !s.over; });
  function home(id) { var s = byId[id]; return s && s.over && byId[s.over] ? home(s.over) : id; }
  var edges = [];
  M.screens.forEach(function (s) {
    (s.spots || []).forEach(function (p) { if (p.to && byId[p.to] && p.to !== s.id) edges.push({ from: s.id, to: p.to, label: p.label || '' }); });
  });

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  function src(s) { var el = document.getElementById('op-i-' + s.id); return el ? 'data:' + (s.type || 'image/jpeg') + ';base64,' + el.textContent.trim() : ''; }

  // ── the phone ──────────────────────────────────────────────────────────
  var host = $('#op-snap'), flashEl = $('#op-flash');
  var stack = [], cur = null, graph = null, flashT = 0;
  function show(id, dir) {
    var s = byId[id];
    if (!s) return;
    cur = s;
    host.innerHTML = '';
    if (s.page) { buildPage(s, s.over ? null : dir); return afterShow(s); }
    var img = new Image();
    img.alt = s.name;
    img.draggable = false;
    img.src = src(s);
    if (dir) img.className = dir === 'back' ? 'op-back' : 'op-in';
    host.appendChild(img);
    (s.spots || []).forEach(function (p) {
      var b = document.createElement('button');
      b.className = 'op-spot' + (p.ext ? ' op-ext' : '');
      b.style.left = p.x * 100 + '%'; b.style.top = p.y * 100 + '%';
      b.style.width = p.w * 100 + '%'; b.style.height = p.h * 100 + '%';
      b.title = p.ext ? (p.label || 'Button') + ' · opens outside the app' : (p.label || 'Button') + (p.to && byId[p.to] ? ' → ' + byId[p.to].name : '');
      b.setAttribute('aria-label', p.label || 'Button');
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (p.ext) return flash('This opens ' + p.ext + ', outside the app.');
        if (p.to && byId[p.to]) open(p.to);
      });
      host.appendChild(b);
    });
    afterShow(s);
  }
  function afterShow(s) {
    $('#op-path').textContent = s.name;
    if (graph) graph.select(s.id);
    renderScreen(s);
  }

  // ── rebuilt screens ────────────────────────────────────────────────────
  // The fixed bars come from the screenshot; the scrolling area is a real scroller holding the whole
  // content; text, buttons, fields and toggles are real elements laid exactly over their pictures.
  function blobSrc(id, type) { var el = document.getElementById(id); return el ? 'data:' + (type || 'image/jpeg') + ';base64,' + el.textContent.trim() : ''; }
  function buildPage(s, dir) {
    var pg = s.page, W = host.clientWidth || DEVICE.w, k = W / pg.px, H = host.clientHeight || DEVICE.h;
    var shot = src(s), content = pg.ctype ? blobSrc('op-c-' + s.id, pg.ctype) : '';
    var real = !!(pg.layers && pg.layers.length);
    var root = document.createElement('div');
    root.className = 'op-pg' + (real ? ' op-real' : '') + (dir ? (dir === 'back' ? ' op-back' : ' op-in') : '');
    if (!real) root.style.backgroundImage = 'url("' + shot + '")';
    host.appendChild(root);
    var layer = root, scroller = null, inner = null;
    // A rebuilt screen: the fixed elements under the scrolling area first, then the area, then the rest.
    var drawn = real ? pg.layers.map(function (l) { return { l: l, el: paintLayer(l, k) }; }) : [];
    if (real) drawn.forEach(function (d, i) { if (!d.l.s && (pg.at < 0 || i < pg.at)) root.appendChild(d.el); });
    if ((content || (real && pg.at >= 0)) && pg.bottom > pg.top) {
      scroller = document.createElement('div');
      scroller.className = 'op-pg-scroll';
      scroller.style.top = pg.top * k + 'px';
      scroller.style.height = (pg.bottom - pg.top) * k + 'px';
      inner = document.createElement('div');
      inner.className = 'op-pg-content';
      inner.style.height = pg.h * k + 'px';
      if (content) { var img = new Image(); img.src = content; img.alt = ''; img.draggable = false; inner.appendChild(img); }
      drawn.forEach(function (d) { if (d.l.s) inner.appendChild(d.el); });
      scroller.appendChild(inner);
      root.appendChild(scroller);
      var bar = document.createElement('div'); bar.className = 'op-pg-bar'; root.appendChild(bar);
      dragScroll(scroller, bar, pg.top * k);
    }
    if (real) drawn.forEach(function (d, i) { if (!d.l.s && pg.at >= 0 && i >= pg.at) root.appendChild(d.el); });
    if (real) requestAnimationFrame(function () { fitText(drawn, k); });
    // A popup: the screen under it stays as it was; only the popup's own elements come in, animated.
    var over = s.over && byId[s.over] && byId[s.over].page && real ? popup(s, pg, drawn, root, k, H) : null;
    // The painted text inside a field, hidden while the field is typed in.
    function textIn(p) {
      return drawn.filter(function (d) {
        var l = d.l; if (l.k !== 'text' || !!l.s !== !!p.s) return false;
        var cx = l.x + l.w / 2, cy = l.y + l.h / 2;
        return cx >= p.x && cx <= p.x + p.w && cy >= p.y && cy <= p.y + p.h;
      });
    }
    function imgIn(p) {
      return drawn.filter(function (d) {
        var l = d.l; return l.k === 'img' && !!l.s === !!p.s && l.x >= p.x - 2 && l.y >= p.y - 2 && l.x + l.w <= p.x + p.w + 2 && l.y + l.h <= p.y + p.h + 2;
      })[0];
    }
    var place = function (el, p) {
      if (over && !p.s) {
        // Under the popup's shade nothing can be tapped: a tap there closes the popup instead.
        var cx = p.x + p.w / 2, cy = p.y + p.h / 2, b = over.box;
        if (cx < b.x || cx > b.x + b.w || cy < b.y || cy > b.y + b.h) return;
      }
      el.style.left = p.x * k + 'px'; el.style.top = p.y * k + 'px';
      el.style.width = p.w * k + 'px'; el.style.height = p.h * k + 'px';
      (over && !p.s ? over.body : p.s && inner ? inner : root).appendChild(el);
    };
    // Where each button leads: the recorded hotspots, matched by position (or by what the button says).
    var spots = (s.spots || []).map(function (p) {
      var y = p.y * pg.px * (s.page.ratio || (H / W)), x = p.x * pg.px;
      var hh = p.h * pg.px * (H / W), ww = p.w * pg.px;
      return { cx: x + ww / 2, cy: y + hh / 2, sp: p, used: false };
    });
    function spotFor(p) {
      var cx = p.x + p.w / 2, cy = p.y + p.h / 2 + (p.s ? pg.top : 0), best = null, d = 1e9;
      spots.forEach(function (q) {
        var dd = Math.abs(q.cx - cx) + Math.abs(q.cy - cy);
        if (dd < d && dd < Math.max(p.w, p.h) * 0.6) { d = dd; best = q; }
      });
      if (!best && p.t) best = spots.filter(function (q) { return !q.used && q.sp.label && q.sp.label === p.t; })[0] || null;
      if (best) best.used = true;
      return best && best.sp;
    }
    (pg.parts || []).forEach(function (p) {
      if (p.k === 'text' && real) {
        // The words are already on the screen; this makes them selectable.
        var sel = document.createElement('span');
        sel.className = 'op-txt'; sel.textContent = p.t; sel.style.lineHeight = p.h * k + 'px';
        sel.style.fontSize = Math.max(8, Math.min(p.h * k * 0.72, 28)) + 'px';
        place(sel, p);
      } else if (p.k === 'text') {
        var t = document.createElement('span');
        t.className = 'op-txt'; t.textContent = p.t;
        t.style.fontSize = Math.max(8, Math.min(p.h * k * 0.72, 28)) + 'px';
        t.style.lineHeight = p.h * k + 'px';
        place(t, p);
      } else if (p.k === 'field' && real) {
        // The field as drawn stays (its box, outline and label are layers); typing happens right where
        // the app's own text sits, in its font, size and colour.
        var ts = textIn(p), first = ts.filter(function (d) { return d.l.t !== p.hint || ts.length === 1; })[0] || ts[0];
        var lineH = first ? first.l.h : Math.min(p.h, 24 / k * 2);
        var multi = p.h > lineH * 2.6;
        var f = document.createElement(multi ? 'textarea' : 'input');
        f.className = 'op-field op-field-real';
        if (!multi) f.type = p.pw ? 'password' : 'text';
        f.value = p.t || ''; f.disabled = !!p.off;
        f.setAttribute('aria-label', p.hint || p.t || 'Text field');
        var padL = first ? Math.max(0, first.l.x - p.x) : Math.min(16 / k, p.w * 0.05);
        var padT = first ? Math.max(0, first.l.y - p.y) : (multi ? 12 / k : (p.h - lineH) / 2);
        f.style.padding = padT * k + 'px ' + padL * k + 'px 0 ' + padL * k + 'px';
        f.style.lineHeight = lineH * k + 'px';
        f.style.fontSize = (first ? first.l.fs : lineH * 0.6) * k + 'px';
        if (first && first.l.fw) f.style.fontWeight = first.l.fw;
        f.addEventListener('focus', function () {
          if (f.classList.contains('op-on')) return;
          f.classList.add('op-on');
          ts.forEach(function (d) { d.el.style.visibility = 'hidden'; });
          var c = ts.filter(function (d) { return d.l.t !== p.hint; })[0] || first;
          f.style.color = c ? c.l.c : 'inherit';
        });
        place(f, p);
      } else if (p.k === 'field') {
        var f = document.createElement('input');
        f.className = 'op-field'; f.type = p.pw ? 'password' : 'text';
        f.value = p.t || ''; f.disabled = !!p.off;
        f.setAttribute('aria-label', p.hint || p.t || 'Text field');
        f.style.fontSize = Math.max(12, Math.min(p.h * k * 0.34, 18)) + 'px';
        f.style.padding = '0 ' + Math.max(10, p.h * k * 0.3) + 'px';
        f.addEventListener('focus', function () { paintField(f, p, root, inner); });
        // Typing covers only the inside of the field, so its outline and floating label stay visible.
        var ix = Math.min(p.w * 0.03, 12 / k) + 2 / k, iy = p.h * 0.22;
        place(f, { x: p.x + ix, y: p.y + iy, w: p.w - ix * 2, h: p.h - iy * 2, s: p.s });
        f.style.padding = '0 ' + Math.max(6, p.h * k * 0.3 - ix * k) + 'px';
      } else if (p.k === 'toggle') {
        var b = document.createElement('button');
        b.className = 'op-tog'; b.type = 'button'; b.setAttribute('role', 'switch');
        b.setAttribute('aria-checked', p.on ? 'true' : 'false'); b.setAttribute('aria-label', p.t || 'Toggle');
        var square = p.w < p.h * 1.4;
        var flip = document.createElement('span'); flip.className = square ? 'op-tick' : 'op-flip';
        if (square) flip.style.background = p.on ? 'var(--op-tog-bg,#fff)' : 'var(--accent)';
        else if (real) { var pic = imgIn(p); flip = null; b._pic = pic && pic.el; }
        else { flip.style.backgroundImage = 'url("' + (p.s ? content : shot) + '")'; }
        if (flip) b.appendChild(flip);
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          if (!flip) {
            // The switch's own picture, mirrored, so its knob moves across.
            if (b._pic) b._pic.style.transform = b._pic.style.transform ? '' : 'scaleX(-1)';
          } else if (!square && !flip.style.backgroundSize) sizeFlip(flip, p, k, pg, W, H);
          b.classList.toggle('op-flipped');
          b.setAttribute('aria-checked', String(b.classList.contains('op-flipped') ? !p.on : !!p.on));
        });
        place(b, p);
      } else if (p.k === 'button') {
        var sp = spotFor(p);
        var btn = document.createElement('button');
        btn.className = 'op-press'; btn.type = 'button';
        btn.setAttribute('aria-label', p.t || 'Button');
        btn.title = sp && sp.ext ? (p.t || 'Button') + ' · opens outside the app' : (p.t || 'Button') + (sp && sp.to && byId[sp.to] ? ' → ' + byId[sp.to].name : '');
        btn.style.borderRadius = Math.min(p.h * k / 2, 14) + 'px';
        btn.addEventListener('pointerdown', function (e) { ripple(btn, e); });
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (scroller && scroller._moved) return;
          // A button greyed out until a form is filled in still leads where onepeek went through it.
          // In a menu or dialog, a choice that leads nowhere new closes it, as it does in the app.
          if (s.over && !(sp && (sp.to || sp.ext))) return setTimeout(back, 120);
          if (p.off && !(sp && (sp.to || sp.ext))) return flash('This button is turned off until the form is filled in.');
          if (sp && sp.ext) return flash('This opens ' + sp.ext + ', outside the app.');
          if (sp && sp.to && byId[sp.to] && sp.to !== s.id) return setTimeout(function () { open(sp.to); }, 120);
          flash(sp ? 'This button stays on this screen.' : 'onepeek didn\'t open this one while exploring.');
        });
        place(btn, p);
        // A button the app lets you drag around (onepeek moved it while exploring): it follows the finger here too.
        if (s.drag && s.drag.some(function (r) { return Math.abs(r[0] - p.x) < 6 && Math.abs(r[1] - p.y) < 6; })) draggable(btn, p, drawn, k, root);
      }
    });
    // Hotspots that no element accounts for (a tap area onepeek used): keep them tappable.
    spots.forEach(function (q) {
      if (q.used || (!q.sp.to && !q.sp.ext)) return;
      var p = q.sp, b = document.createElement('button');
      b.className = 'op-press'; b.type = 'button'; b.setAttribute('aria-label', p.label || 'Button');
      b.style.left = p.x * 100 + '%'; b.style.top = p.y * 100 + '%'; b.style.width = p.w * 100 + '%'; b.style.height = p.h * 100 + '%';
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (p.ext) return flash('This opens ' + p.ext + ', outside the app.');
        if (p.to && byId[p.to]) open(p.to);
      });
      root.appendChild(b);
    });
  }
  // The popup's elements are the ones its screen doesn't have; they go into a layer of their own that
  // animates in the way the app's own does: a drawer slides from the side, a sheet rises, a menu or
  // dialog grows from where it's anchored. The rest of the screen is the same one already showing.
  function popup(s, pg, drawn, root, k, H) {
    var key = function (l) { return [l.k, l.x, l.y, l.w, l.h, l.t || '', l.bg || '', l.img || ''].join('|'); };
    var under = {};
    byId[s.over].page.layers.forEach(function (l) { under[key(l)] = (under[key(l)] || 0) + 1; });
    var mine = drawn.filter(function (d) { if (d.l.s) return false; var kk = key(d.l); if (under[kk]) { under[kk]--; return false; } return true; });
    if (!mine.length) return null;
    var full = function (l) { return l.k === 'box' && l.w >= pg.px * 0.98 && l.h >= (pg.top || H / k) * 0.9 && l.x <= 1 && l.y <= 1; };
    var dims = mine.filter(function (d) { return full(d.l) && /rgba|#[0-9a-f]{8}/i.test(d.l.bg || ''); });
    var body = mine.filter(function (d) { return dims.indexOf(d) < 0; });
    var box = body.reduce(function (b, d) {
      var l = d.l; return { x: Math.min(b.x, l.x), y: Math.min(b.y, l.y), r: Math.max(b.r, l.x + l.w), b: Math.max(b.b, l.y + l.h) };
    }, { x: 1e9, y: 1e9, r: -1e9, b: -1e9 });
    box = { x: box.x, y: box.y, w: box.r - box.x, h: box.b - box.y };
    var PH = H / k;
    var kind = box.x <= 2 && box.h >= PH * 0.8 && box.w < pg.px * 0.999 ? 'drawer'
      : box.x <= 2 && box.h >= PH * 0.8 ? 'drawer'
      : box.y + box.h >= PH - 2 && box.w >= pg.px * 0.9 ? 'sheet' : 'pop';
    var wrap = document.createElement('div'); wrap.className = 'op-over op-over-' + kind;
    var shade = document.createElement('div'); shade.className = 'op-over-shade';
    // A drawer's shade is drawn by the app as one big translucent rectangle that isn't kept as an element.
    if (kind === 'drawer' && !dims.length) shade.style.background = 'rgba(0,0,0,.32)';
    dims.forEach(function (d) { shade.appendChild(d.el); });
    shade.addEventListener('click', function (e) { e.stopPropagation(); back(); });
    var b = document.createElement('div'); b.className = 'op-over-body';
    if (kind === 'pop') b.style.transformOrigin = (box.x + box.w / 2 > pg.px / 2 ? (box.x + box.w) * k + 'px ' : box.x * k + 'px ') + box.y * k + 'px';
    if (kind === 'drawer') b.style.setProperty('--op-from', -(box.x + box.w) * k + 'px');
    body.forEach(function (d) { b.appendChild(d.el); });
    wrap.appendChild(shade); wrap.appendChild(b); root.appendChild(wrap);
    return { body: b, box: box };
  }
  // Everything drawn inside the button moves with it; a drag doesn't count as a tap.
  function draggable(btn, p, drawn, k, root) {
    var group = drawn.filter(function (d) {
      var l = d.l; return !l.s && l.x >= p.x - 2 && l.y >= p.y - 2 && l.x + l.w <= p.x + p.w + 2 && l.y + l.h <= p.y + p.h + 2;
    }).map(function (d) { return d.el; });
    group.push(btn);
    var dx = 0, dy = 0, sx = 0, sy = 0, ox = 0, oy = 0, on = false, moved = false;
    btn.classList.add('op-drag-me');
    btn.addEventListener('pointerdown', function (e) { on = true; moved = false; sx = e.clientX; sy = e.clientY; ox = dx; oy = dy; btn.setPointerCapture(e.pointerId); });
    btn.addEventListener('pointermove', function (e) {
      if (!on) return;
      var nx = ox + e.clientX - sx, ny = oy + e.clientY - sy;
      if (!moved && Math.abs(nx - ox) + Math.abs(ny - oy) < 6) return;
      moved = true;
      // Kept on the screen, as the app keeps it.
      nx = Math.max(-p.x * k, Math.min(root.clientWidth - (p.x + p.w) * k, nx));
      ny = Math.max(-p.y * k, Math.min(root.clientHeight - (p.y + p.h) * k, ny));
      dx = nx; dy = ny;
      group.forEach(function (el) { el.style.translate = dx + 'px ' + dy + 'px'; });
    });
    btn.addEventListener('pointerup', function () { on = false; });
    btn.addEventListener('pointercancel', function () { on = false; });
    btn.addEventListener('click', function (e) { if (moved) { e.stopImmediatePropagation(); moved = false; } }, true);
  }
  // One painted element of a rebuilt Android screen.
  function paintLayer(l, k) {
    var el;
    if (l.k === 'img') {
      el = new Image(); el.className = 'op-li'; el.alt = ''; el.draggable = false;
      el.src = blobSrc(l.img, l.type);
    } else if (l.k === 'text') {
      el = document.createElement('div'); el.className = 'op-lt';
      el.textContent = l.t;
      el.style.fontSize = l.fs * k + 'px'; el.style.lineHeight = l.h * k + 'px'; el.style.color = l.c;
      if (l.fw) el.style.fontWeight = l.fw;
      if (l.it) el.style.fontStyle = 'italic';
      if (l.mono) el.style.fontFamily = 'ui-monospace,Menlo,Consolas,monospace';
      if (l.ls) el.style.letterSpacing = l.ls + 'em';
    } else {
      el = document.createElement('div'); el.className = 'op-l';
      if (l.bg) el.style.background = l.bg;
      if (l.r) el.style.borderRadius = Math.min(l.r, l.w / 2, l.h / 2) * k + 'px';
      if (l.bw) el.style.border = Math.max(1, l.bw * k) + 'px solid ' + l.bc;
    }
    if (l.sh && l.k !== 'text') el.style.boxShadow = '0 ' + (l.sh * k * 0.35) + 'px ' + (l.sh * k) + 'px rgba(0,0,0,.18)';
    el.style.left = l.x * k + 'px'; el.style.top = l.y * k + 'px';
    if (l.k !== 'text') el.style.width = l.w * k + 'px';
    el.style.height = l.h * k + 'px';
    return el;
  }
  // The browser's font is a little wider or narrower than the phone's: stretch each line to the phone's width.
  function fitText(drawn, k) {
    drawn.forEach(function (d) {
      if (d.l.k !== 'text') return;
      var want = d.l.w * k, got = d.el.scrollWidth;
      if (got > 0 && Math.abs(got - want) > Math.max(1, want * 0.015)) d.el.style.transform = 'scaleX(' + Math.min(1.25, Math.max(0.75, want / got)) + ')';
    });
  }
  function ripple(btn, e) {
    var r = btn.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, el = document.createElement('span');
    el.className = 'op-rip';
    el.style.width = el.style.height = d + 'px';
    el.style.left = (e.clientX - r.left - d / 2) / (r.width / btn.offsetWidth || 1) + 'px';
    el.style.top = (e.clientY - r.top - d / 2) / (r.height / btn.offsetHeight || 1) + 'px';
    btn.appendChild(el);
    setTimeout(function () { el.remove(); }, 550);
  }
  // A switch flipped: its own picture, mirrored, so the knob moves to the other side.
  function sizeFlip(flip, p, k, pg, W, H) {
    var fullH = p.s ? pg.h * k : H;
    flip.style.backgroundSize = W + 'px ' + fullH + 'px';
    flip.style.backgroundPosition = (-p.x * k) + 'px ' + (-p.y * k) + 'px';
  }
  // A text field being typed in: cover the picture of the field with its own colour, then show real text.
  function paintField(f, p, root, inner) {
    if (f.classList.contains('op-on')) return;
    f.classList.add('op-on');
    var img = p.s && inner ? inner.querySelector('img') : null;
    var probe = new Image();
    probe.onload = function () {
      try {
        var c = document.createElement('canvas'), x = c.getContext('2d');
        c.width = probe.naturalWidth; c.height = probe.naturalHeight;
        x.drawImage(probe, 0, 0);
        var sx = probe.naturalWidth / cur.page.px;
        var py = (p.y + p.h / 2) * sx, px = (p.x + Math.min(p.w * 0.04, 10)) * sx;
        var d = x.getImageData(Math.round(px) + 2, Math.round(py), 1, 1).data;
        var lum = 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2];
        f.style.background = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
        f.style.color = lum > 140 ? '#1d1b20' : '#f4f4f6';
      } catch (e) { f.style.background = '#fff'; f.style.color = '#111'; }
    };
    probe.src = img ? img.src : src(cur);
  }
  // Scroll by dragging with a mouse too, with a little momentum, plus a thin scrollbar while moving.
  function dragScroll(el, bar, top) {
    var y0 = 0, s0 = 0, v = 0, last = 0, lastY = 0, down = false, raf = 0, hideT = 0;
    function showBar() {
      var h = el.clientHeight, sh = el.scrollHeight;
      if (sh <= h + 1) return;
      var bh = Math.max(24, h * h / sh);
      bar.style.height = bh + 'px';
      bar.style.top = top + (h - bh) * el.scrollTop / (sh - h) + 'px';
      bar.classList.add('on');
      clearTimeout(hideT); hideT = setTimeout(function () { bar.classList.remove('on'); }, 700);
    }
    el.addEventListener('scroll', showBar, { passive: true });
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || /INPUT/.test(e.target.tagName)) return;
      down = true; el._moved = false; y0 = lastY = e.clientY; s0 = el.scrollTop; v = 0; last = performance.now();
      cancelAnimationFrame(raf);
    });
    window.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dy = e.clientY - y0, now = performance.now();
      if (Math.abs(dy) > 5) { el._moved = true; el.classList.add('op-drag'); }
      if (el._moved) {
        var scale = el.getBoundingClientRect().height / el.offsetHeight || 1;
        el.scrollTop = s0 - dy / scale;
        v = (lastY - e.clientY) / scale / Math.max(1, now - last) * 16;
        lastY = e.clientY; last = now;
      }
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false; el.classList.remove('op-drag');
      if (el._moved) {
        (function glide() { if (Math.abs(v) < 0.5) return; el.scrollTop += v; v *= 0.94; raf = requestAnimationFrame(glide); })();
        setTimeout(function () { el._moved = false; }, 0);
      }
    });
  }
  function open(id) {
    var to = byId[id];
    // Opening a popup over the screen it belongs to: no page change, the popup animates in.
    var inPlace = to && to.over && cur && (cur.id === to.over || cur.over === to.over);
    if (cur && cur.over && !inPlace) { stack.push(cur.over); } else if (cur && !(inPlace && cur.over)) stack.push(cur.id);
    show(id, inPlace ? null : 'in'); closeOverlays(); setLive(false);
  }
  function back() {
    if (isLive()) { try { live.contentWindow.history.back(); } catch (e) {} return; }
    var b = host.querySelector('.op-over');
    if (b && cur && cur.over) {
      // Close the popup the way it came in, then the screen under it is what's left.
      var under = cur.over;
      if (stack.length && stack[stack.length - 1] === under) stack.pop();
      b.classList.add('op-out');
      return setTimeout(function () { show(under, null); }, 200);
    }
    if (stack.length) show(stack.pop(), 'back'); else flash('This is the first screen.');
  }
  function restart() {
    if (live) { startLive(); setLive(true); stack = []; show(M.start, null); return; }
    stack = []; show(M.start, 'back');
  }

  // ── the real app, when the file carries it ─────────────────────────────
  var liveSrc = document.getElementById('op-live-app'), live = null;
  function isLive() { return document.body.classList.contains('op-live'); }
  function setLive(on) { if (live) document.body.classList.toggle('op-live', !!on); }
  function startLive() {
    if (!liveSrc) return;
    if (live) live.remove();
    live = document.createElement('iframe');
    live.id = 'op-live';
    live.title = M.app && M.app.name || 'App';
    live.setAttribute('allow', 'clipboard-read; clipboard-write');
    live.srcdoc = liveSrc.textContent.replace(/<\/op-script/g, '</script').replace(/<!op--/g, '<!--');
    $('#op-screen').insertBefore(live, $('#op-snap'));
  }
  // Follow the live app on the map: read what its screen says (Flutter's accessibility tree) and pick
  // the recorded screen it matches best: same title, same buttons and bars.
  var norm = function (t) { return String(t).toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim(); };
  function liveTexts() {
    var doc; try { doc = live.contentDocument; } catch (e) { return null; }
    if (!doc) return null;
    var els = doc.querySelectorAll('flt-semantics');
    if (!els.length) return null;
    var h = (live.contentWindow && live.contentWindow.innerHeight) || 1, texts = {}, title = '';
    for (var i = 0; i < els.length; i++) {
      var el = els[i], r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      var own = '';
      for (var c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 3) own += c.nodeValue;
      var t = (el.getAttribute('aria-label') || own).trim();
      if (!t || t.length > 40) continue;
      var role = el.getAttribute('role') || '';
      var tap = /button|tab|link|menuitem|checkbox|switch/.test(role) || el.hasAttribute('flt-tappable');
      if (tap || r.top < h * 0.2 || r.top > h * 0.85) texts[norm(t)] = 1;
      if (!title && role === 'heading' && r.top < h * 0.25) title = norm(t);
    }
    return { title: title, texts: texts };
  }
  function match(seen) {
    var best = null, bestScore = 0.34;
    M.screens.forEach(function (s) {
      var t = s.texts || [], hit = 0, n = Object.keys(seen.texts).length;
      t.forEach(function (x) { if (seen.texts[x]) hit++; });
      var score = hit / Math.max(1, t.length + n - hit) + (s.title && s.title === seen.title ? 0.4 : 0);
      if (score > bestScore) { bestScore = score; best = s; }
    });
    return best;
  }
  var lastSeen = '';
  setInterval(function () {
    if (!live || !isLive()) return;
    var seen = liveTexts();
    if (!seen) return;
    var key = seen.title + '|' + Object.keys(seen.texts).sort().join('|');
    if (key === lastSeen) return;
    lastSeen = key;
    var s = match(seen);
    if (!s || (cur && cur.id === s.id)) return;
    cur = s;
    $('#op-path').textContent = s.name;
    if (graph) graph.select(s.id);
    renderScreen(s);
  }, 600);

  if (liveSrc) {
    document.body.classList.add('op-has-live');
    startLive();
    setLive(true);
    $('#op-golive').addEventListener('click', function (e) { e.stopPropagation(); setLive(true); lastSeen = ''; });
  }
  function go(s) { if (!s) return; if (cur && cur.id === s.id) return closeOverlays(); open(s.id); }
  function closeOverlays() {
    document.body.classList.remove('show-list');
    if (window.matchMedia('(max-width: 820px)').matches) document.body.classList.remove('show-map');
  }
  function flash(msg) {
    flashEl.textContent = msg;
    flashEl.classList.add('on');
    clearTimeout(flashT);
    flashT = setTimeout(function () { flashEl.classList.remove('on'); }, 2200);
  }
  // A tap that hits no recorded button: show where the buttons are.
  host.addEventListener('click', function () {
    if (isLive()) return;
    document.body.classList.add('op-hints');
    flash(cur && cur.spots && cur.spots.length ? 'The highlighted parts are tappable in this preview.' : 'Nothing on this screen leads anywhere else.');
    setTimeout(function () { document.body.classList.remove('op-hints'); }, 1400);
  });

  // ── side panel ─────────────────────────────────────────────────────────
  function renderScreen(s) {
    var outs = edges.filter(function (e) { return e.from === s.id; });
    var ins = uniq(edges.filter(function (e) { return e.to === s.id; }).map(function (e) { return e.from; }));
    var seen = {};
    var rows = outs.filter(function (e) { var k = e.to + '|' + e.label; if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 40).map(function (e) {
      return '<button class="op-edge" data-go="' + esc(e.to) + '"><span class="op-btn-label">' + esc(e.label || 'Button') + '</span><span class="op-arrow">→</span><span class="op-target">' + esc(byId[e.to].name) + '</span></button>';
    }).join('');
    var ext = (s.spots || []).filter(function (p) { return p.ext; }).map(function (p) { return '<div class="op-muted">' + esc(p.label || 'Button') + ' → opens ' + esc(p.ext) + '</div>'; }).join('');
    var from = ins.slice(0, 12).map(function (id) { return '<button class="op-chip" data-go="' + esc(id) + '">' + esc(byId[id].name) + '</button>'; }).join('');
    $('#op-current').innerHTML =
      '<div class="op-cur-head"><span class="op-dot" style="background:' + (COLORS[s.kind] || '#8b8cff') + '"></span><div><div class="op-cur-name">' + esc(s.name) + '</div><div class="op-cur-path">' + esc(s.activity || '') + '</div></div></div>' +
      (rows ? '<div class="op-sec">Buttons on this screen</div>' + rows : '<div class="op-muted">No buttons on this screen lead to another screen.</div>') + ext +
      (from ? '<div class="op-sec">Reached from</div><div class="op-chips">' + from + '</div>' : '');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-go]');
    if (b && byId[b.getAttribute('data-go')]) go(byId[b.getAttribute('data-go')]);
  });

  // ── screen list ────────────────────────────────────────────────────────
  function renderList(q) {
    q = (q || '').toLowerCase();
    $('#op-list').innerHTML = PAGES.filter(function (s) { return !q || (s.name + ' ' + (s.activity || '')).toLowerCase().indexOf(q) >= 0; }).map(function (s) {
      return '<button class="op-list-row" data-go="' + esc(s.id) + '"><span class="op-dot" style="background:' + (COLORS[s.kind] || '#8b8cff') + '"></span><span>' + esc(s.name) + '</span><span class="op-list-path">' + esc(s.activity || '') + '</span></button>';
    }).join('');
  }
  $('#op-search').addEventListener('input', function (e) { renderList(e.target.value); });
  renderList('');

  // ── 3D map ─────────────────────────────────────────────────────────────
  var tip = $('#op-tip');
  if (/embed/.test(location.hash)) document.body.classList.add('op-embed');
  function startGraph() {
    if (!window.Graph3D) return;
    var pairs = {}, links = [];
    edges.forEach(function (e) { var a = home(e.from), b = home(e.to), k = a + '>' + b; if (a === b || pairs[k]) return; pairs[k] = 1; links.push({ source: a, target: b }); });
    graph = new window.Graph3D($('#op-graph'), {
      nodes: PAGES.map(function (s) { return { id: s.id, label: s.name, kind: s.kind }; }),
      links: links,
    }, {
      colors: COLORS,
      insetRight: function () { var p = $('#op-panel'); return window.matchMedia('(max-width: 1180px)').matches ? 0 : p.offsetWidth + 20; },
      onSelect: function (n) { go(byId[n.id]); },
      onHover: function (n) {
        if (!n) { tip.classList.remove('on'); return; }
        var s = byId[n.id];
        var outs = uniq(edges.filter(function (e) { return e.from === s.id; }).map(function (e) { return e.to; })).length;
        tip.innerHTML = '<b>' + esc(s.name) + '</b><span>' + esc(s.activity || '') + '</span><span>' + outs + ' destinations · tap to open</span>';
        tip.classList.add('on');
      },
    });
    if (cur) graph.select(cur.id);
  }
  document.addEventListener('mousemove', function (e) { tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px'; });

  // ── phone sizing ───────────────────────────────────────────────────────
  function fit() {
    var phone = $('#op-phone');
    if (window.matchMedia('(max-width: 820px)').matches) { phone.style.transform = ''; phone.style.width = ''; phone.style.height = ''; return; }
    var stage = $('#op-stage').getBoundingClientRect(), bez = 14;
    var k = Math.min((stage.height - 40) / (DEVICE.h + bez * 2), (stage.width - 40) / (DEVICE.w + bez * 2), 1.15);
    phone.style.width = DEVICE.w + bez * 2 + 'px';
    phone.style.height = DEVICE.h + bez * 2 + 'px';
    phone.style.transform = 'scale(' + k + ')';
  }
  window.addEventListener('resize', fit);
  fit();

  // ── controls ───────────────────────────────────────────────────────────
  $('#op-back').addEventListener('click', back);
  $('#op-restart').addEventListener('click', restart);
  document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'Escape' || e.key === 'Backspace') back();
  });
  document.querySelectorAll('[data-toggle]').forEach(function (b) {
    b.addEventListener('click', function (e) {
      if (b.id === 'op-listwrap' && e.target !== b) return;
      var c = b.getAttribute('data-toggle'), on = !document.body.classList.contains(c);
      document.body.classList.remove('show-map', 'show-list');
      if (on) document.body.classList.add(c);
      setTimeout(function () { if (graph) graph.resize(); }, 50);
    });
  });
  $('#op-stats').textContent = PAGES.length + ' screens · ' + uniq(edges.map(function (e) { return home(e.from) + '>' + home(e.to); }).filter(function (k) { var p = k.split('>'); return p[0] !== p[1]; })).length + ' connections';

  show(M.start, null);
  $('#op-loader').classList.add('gone');
  startGraph();
})();
