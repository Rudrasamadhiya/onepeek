/* A dependency-free 3D force graph on a 2D canvas.
 * Screens are glowing spheres, buttons/links are arrows between them.
 * Drag to orbit, wheel / pinch to zoom, click a sphere to select it. */
(function (g) {
  function Graph3D(canvas, data, opts) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts || {};
    this.rotY = 0.6; this.rotX = -0.35; this.zoom = 1; this.auto = true;
    this.hover = null; this.selected = null; this.t0 = performance.now();
    this.setData(data);
    this.bind();
    this.resize();
    var self = this;
    (function loop(now) { self.frame(now); self.raf = requestAnimationFrame(loop); })(performance.now());
  }

  Graph3D.prototype.setData = function (data) {
    var nodes = data.nodes.map(function (n, i) {
      var phi = Math.acos(1 - 2 * (i + 0.5) / data.nodes.length);
      var th = Math.PI * (1 + Math.sqrt(5)) * i;
      return Object.assign({}, n, { x: 260 * Math.sin(phi) * Math.cos(th), y: 260 * Math.cos(phi), z: 260 * Math.sin(phi) * Math.sin(th), vx: 0, vy: 0, vz: 0, deg: 0 });
    });
    var byId = {};
    nodes.forEach(function (n) { byId[n.id] = n; });
    var links = [];
    data.links.forEach(function (l) {
      var s = byId[l.source], t = byId[l.target];
      if (!s || !t || s === t) return;
      s.deg++; t.deg++;
      links.push(Object.assign({}, l, { s: s, t: t }));
    });
    // Group pull: screens of the same group / tab bar cluster together.
    this.nodes = nodes; this.links = links; this.byId = byId;
    this.layout(420);
  };

  Graph3D.prototype.layout = function (iters) {
    var N = this.nodes, L = this.links;
    for (var it = 0; it < iters; it++) {
      var alpha = 1 - it / iters;
      for (var i = 0; i < N.length; i++) {
        var a = N[i];
        for (var j = i + 1; j < N.length; j++) {
          var b = N[j];
          var dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
          var d2 = dx * dx + dy * dy + dz * dz + 0.01;
          var f = 9000 / d2;
          var d = Math.sqrt(d2);
          dx /= d; dy /= d; dz /= d;
          a.vx += dx * f; a.vy += dy * f; a.vz += dz * f;
          b.vx -= dx * f; b.vy -= dy * f; b.vz -= dz * f;
        }
      }
      for (var k = 0; k < L.length; k++) {
        var l = L[k], s = l.s, t = l.t;
        var ex = t.x - s.x, ey = t.y - s.y, ez = t.z - s.z;
        var dist = Math.sqrt(ex * ex + ey * ey + ez * ez) + 0.01;
        var want = l.weak ? 200 : 120;
        var ff = (dist - want) * (l.weak ? 0.004 : 0.012);
        ex /= dist; ey /= dist; ez /= dist;
        s.vx += ex * ff * dist * 0.1; s.vy += ey * ff * dist * 0.1; s.vz += ez * ff * dist * 0.1;
        t.vx -= ex * ff * dist * 0.1; t.vy -= ey * ff * dist * 0.1; t.vz -= ez * ff * dist * 0.1;
      }
      for (var m = 0; m < N.length; m++) {
        var n = N[m];
        n.vx -= n.x * 0.004; n.vy -= n.y * 0.004; n.vz -= n.z * 0.004;
        var cap = 30 * alpha + 1;
        n.x += Math.max(-cap, Math.min(cap, n.vx)) * 0.5;
        n.y += Math.max(-cap, Math.min(cap, n.vy)) * 0.5;
        n.z += Math.max(-cap, Math.min(cap, n.vz)) * 0.5;
        n.vx *= 0.6; n.vy *= 0.6; n.vz *= 0.6;
      }
    }
    var R = 0;
    N.forEach(function (n) { R = Math.max(R, Math.sqrt(n.x * n.x + n.y * n.y + n.z * n.z)); });
    this.radius = R || 1;
  };

  Graph3D.prototype.resize = function () {
    var r = this.c.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = r.width; this.h = r.height; this.dpr = dpr;
    this.c.width = Math.max(1, r.width * dpr); this.c.height = Math.max(1, r.height * dpr);
  };

  Graph3D.prototype.project = function (n) {
    var cy = Math.cos(this.rotY), sy = Math.sin(this.rotY), cx = Math.cos(this.rotX), sx = Math.sin(this.rotX);
    var x = n.x * cy - n.z * sy;
    var z = n.x * sy + n.z * cy;
    var y = n.y * cx - z * sx;
    z = n.y * sx + z * cx;
    var inset = this.opts.insetRight ? this.opts.insetRight() : 0;
    var vw = this.w - inset;
    var scale = (Math.min(vw, this.h) * 0.44 / this.radius) * this.zoom;
    var cam = this.radius * 2.6;
    var p = cam / (cam + z);
    return { x: vw / 2 + x * scale * p, y: this.h / 2 + y * scale * p, z: z, p: p, s: scale * p };
  };

  Graph3D.prototype.bind = function () {
    var self = this, c = this.c, drag = null, pinch = null, moved = false;
    window.addEventListener('resize', function () { self.resize(); });
    if (window.ResizeObserver) new ResizeObserver(function () { self.resize(); }).observe(c);
    c.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY }; moved = false; self.auto = false; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      self.mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (!drag || pinch) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      self.rotY += dx * 0.006; self.rotX = Math.max(-1.4, Math.min(1.4, self.rotX + dy * 0.006));
      drag = { x: e.clientX, y: e.clientY };
    });
    c.addEventListener('pointerup', function () {
      if (!moved && self.hover && self.opts.onSelect) self.opts.onSelect(self.hover);
      drag = null;
      clearTimeout(self._resume); self._resume = setTimeout(function () { self.auto = true; }, 6000);
    });
    c.addEventListener('pointerleave', function () { self.mouse = null; });
    c.addEventListener('wheel', function (e) { e.preventDefault(); self.zoom = Math.max(0.35, Math.min(4, self.zoom * Math.exp(-e.deltaY * 0.0015))); }, { passive: false });
    c.addEventListener('touchstart', function (e) { if (e.touches.length === 2) pinch = { d: dist(e), z: self.zoom }; }, { passive: true });
    c.addEventListener('touchmove', function (e) { if (pinch && e.touches.length === 2) self.zoom = Math.max(0.35, Math.min(4, pinch.z * dist(e) / pinch.d)); }, { passive: true });
    c.addEventListener('touchend', function () { pinch = null; });
    function dist(e) { var a = e.touches[0], b = e.touches[1]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1; }
  };

  Graph3D.prototype.select = function (id) { this.selected = id; };

  Graph3D.prototype.focus = function (id) {
    var n = this.byId[id];
    if (!n) return;
    // Turn the camera so the node faces the viewer.
    var target = Math.atan2(n.x, -n.z) ;
    this._spinTo = -target + Math.PI;
  };

  Graph3D.prototype.frame = function (now) {
    var ctx = this.ctx, W = this.w, H = this.h, t = (now - this.t0) / 1000;
    if (!W || !H) return;
    if (this.auto) this.rotY += 0.0018;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var self = this;
    var P = {};
    this.nodes.forEach(function (n) { P[n.id] = self.project(n); });
    var sel = this.selected;
    var hov = this.hover && this.hover.id;
    var focusId = hov || sel;
    var colors = this.opts.colors || {};

    // links, far first
    var links = this.links.slice().sort(function (a, b) { return (P[b.s.id].z + P[b.t.id].z) - (P[a.s.id].z + P[a.t.id].z); });
    for (var i = 0; i < links.length; i++) {
      var l = links[i], a = P[l.s.id], b = P[l.t.id];
      var hot = focusId && (l.s.id === focusId || l.t.id === focusId);
      var out = focusId && l.s.id === focusId;
      var depth = Math.max(0.12, Math.min(1, (a.p + b.p) / 2 - 0.35));
      var alpha = focusId ? (hot ? 0.95 : 0.05) : 0.22 * depth;
      ctx.strokeStyle = hot ? (out ? (colors.out || '#7cf6ff') : (colors.in || '#ffb86b')) : 'rgba(170,180,255,1)';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = hot ? 1.6 : 1;
      // slight curve so A→B and B→A don't overlap
      var mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.12, my = (a.y + b.y) / 2 - (b.x - a.x) * 0.12;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
      if (hot) {
        // travelling pulse shows direction
        var k = (t * 0.8 + i * 0.137) % 1;
        var px = (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * mx + k * k * b.x;
        var py = (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * my + k * k * b.y;
        ctx.globalAlpha = 1; ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath(); ctx.arc(px, py, 2.6, 0, 6.283); ctx.fill();
        // arrow head near target
        var ang = Math.atan2(b.y - my, b.x - mx), rr = Math.max(4, 7 * b.s * 0.9);
        var hx = b.x - Math.cos(ang) * rr, hy = b.y - Math.sin(ang) * rr;
        ctx.beginPath(); ctx.moveTo(hx, hy);
        ctx.lineTo(hx - Math.cos(ang - 0.45) * 8, hy - Math.sin(ang - 0.45) * 8);
        ctx.lineTo(hx - Math.cos(ang + 0.45) * 8, hy - Math.sin(ang + 0.45) * 8);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // nodes, far first
    var order = this.nodes.slice().sort(function (a, b) { return P[b.id].z - P[a.id].z; });
    var hit = null;
    var linked = {};
    if (focusId) this.links.forEach(function (l) { if (l.s.id === focusId) linked[l.t.id] = 1; if (l.t.id === focusId) linked[l.s.id] = 1; });
    for (var j = 0; j < order.length; j++) {
      var n = order[j], p = P[n.id];
      var r = (4 + Math.sqrt(n.deg + 1) * 2.2) * Math.max(0.5, p.s * 0.9);
      var col = colors[n.kind] || '#8b8cff';
      var dim = focusId && n.id !== focusId && !linked[n.id];
      ctx.globalAlpha = dim ? 0.18 : Math.max(0.35, Math.min(1, p.p));
      if (n.id === sel) {
        var pulse = 1 + 0.25 * Math.sin(t * 4);
        var halo = ctx.createRadialGradient(p.x, p.y, r, p.x, p.y, r * 3.2 * pulse);
        halo.addColorStop(0, col + 'aa'); halo.addColorStop(1, col + '00');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2 * pulse, 0, 6.283); ctx.fill();
      }
      var grad = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.25, col); grad.addColorStop(1, shade(col));
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.283); ctx.fill();
      if (this.mouse && Math.hypot(this.mouse.x - p.x, this.mouse.y - p.y) < r + 5) hit = n;
      var showLabel = !dim && (n.id === sel || n.id === hov || linked[n.id] || (!focusId && p.p > 0.98) || this.nodes.length < 18);
      if (showLabel) {
        ctx.globalAlpha = dim ? 0.3 : 1;
        ctx.font = (n.id === sel || n.id === hov ? '600 13px ' : '500 11px ') + 'Inter, ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(8,10,25,0.75)';
        var tw = ctx.measureText(n.label).width;
        roundRect(ctx, p.x - tw / 2 - 6, p.y + r + 4, tw + 12, 18, 9); ctx.fill();
        ctx.fillStyle = n.id === sel ? '#fff' : '#d8dcff';
        ctx.fillText(n.label, p.x, p.y + r + 17);
      }
    }
    ctx.globalAlpha = 1;
    if (hit !== this.hover) {
      this.hover = hit;
      this.c.style.cursor = hit ? 'pointer' : 'grab';
      if (this.opts.onHover) this.opts.onHover(hit);
    }
  };

  function shade(hex) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) * 0.35, g2 = ((n >> 8) & 255) * 0.35, b = (n & 255) * 0.45;
    return 'rgb(' + (r | 0) + ',' + (g2 | 0) + ',' + (b | 0) + ')';
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  g.Graph3D = Graph3D;
})(window);
