/* Runs inside the app iframe before the app bundle.
 * - A virtual address bar (location + history), so routing works wherever the
 *   file is opened (file://, a chat preview, a web server).
 * - Safe storage: in-memory fallback when the browser blocks localStorage.
 * - __OP_U(url): asset URL → blob URL from the packed file.
 * Exposes window.__onepeek for the shell. */
(function (w) {
  var ORIGIN = 'https://app.onepeek';
  var cfg = w.__onepeekBoot || {};
  var entries = [{ url: cfg.initialPath || '/', state: null }];
  var idx = 0;
  var listeners = [];
  function rel(u) {
    if (u == null) return entries[idx].url;
    var x = new URL(String(u), ORIGIN + entries[idx].url);
    return x.pathname + x.search + x.hash;
  }
  function changed() { for (var i = 0; i < listeners.length; i++) try { listeners[i](entries[idx].url); } catch (e) {} }
  var hist = {
    get length() { return entries.length; },
    get state() { return entries[idx].state; },
    scrollRestoration: 'auto',
    pushState: function (s, t, u) { entries = entries.slice(0, idx + 1); entries.push({ url: rel(u), state: s }); idx++; changed(); },
    replaceState: function (s, t, u) { entries[idx] = { url: rel(u), state: s }; changed(); },
    go: function (n) {
      n = n || 0;
      var t = idx + n;
      if (t < 0 || t >= entries.length || n === 0) return;
      idx = t;
      setTimeout(function () {
        var ev;
        try { ev = new w.PopStateEvent('popstate', { state: entries[idx].state }); } catch (e) { ev = new w.Event('popstate'); }
        w.dispatchEvent(ev);
        changed();
      }, 0);
    },
    back: function () { hist.go(-1); },
    forward: function () { hist.go(1); },
  };
  function U() { return new URL(ORIGIN + entries[idx].url); }
  var loc = {
    get href() { return ORIGIN + entries[idx].url; }, set href(v) { hist.pushState(null, '', v); },
    get origin() { return ORIGIN; }, protocol: 'https:', host: 'app.onepeek', hostname: 'app.onepeek', port: '',
    get pathname() { return U().pathname; }, set pathname(v) { hist.pushState(null, '', v); },
    get search() { return U().search; }, get hash() { return U().hash; }, set hash(v) { hist.replaceState(entries[idx].state, '', U().pathname + U().search + '#' + String(v).replace(/^#/, '')); },
    assign: function (u) { hist.pushState(null, '', u); }, replace: function (u) { hist.replaceState(null, '', u); },
    reload: function () { if (w.parent && w.parent.__onepeekShell) w.parent.__onepeekShell.reload(); },
    toString: function () { return this.href; }, ancestorOrigins: [],
  };
  w.__opLoc = loc;
  w.__opHist = hist;

  // Storage that never throws.
  function memStorage() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; },
      clear: function () { m = {}; }, key: function (i) { return Object.keys(m)[i] || null; },
      get length() { return Object.keys(m).length; },
    };
  }
  ['localStorage', 'sessionStorage'].forEach(function (k) {
    var ok = false;
    try { var s = w[k]; s.setItem('__op', '1'); s.removeItem('__op'); ok = true; } catch (e) {}
    // Every open of the preview starts from the same state, isolated from other files.
    if (!ok || cfg.mode === 'replay') try { Object.defineProperty(w, k, { value: memStorage(), configurable: true }); } catch (e) {}
  });

  // A preview exists to show the designed motion: the app always sees "full motion".
  if (!cfg.respectReducedMotion && w.matchMedia) {
    var mm = w.matchMedia.bind(w);
    w.matchMedia = function (q) {
      if (/prefers-reduced-motion/.test(q)) {
        var wantsReduce = /reduce/.test(q);
        return {
          matches: !wantsReduce, media: q, onchange: null,
          addListener: function () {}, removeListener: function () {},
          addEventListener: function () {}, removeEventListener: function () {}, dispatchEvent: function () { return false; },
        };
      }
      return mm(q);
    };
  }

  // ── virtual file system: "/assets/…" → blob URL of the packed copy ──────
  var urls = cfg.urls || {};
  function lookup(u) {
    if (typeof u !== 'string' || !u || u.charAt(0) === 'b' && u.indexOf('blob:') === 0) return null;
    var k = u;
    if (urls[k]) return urls[k];
    k = k.replace(/^[a-z]+:\/\/[^/]*/i, '').replace(/^file:\/\/\/[A-Za-z]:/, '').split('#')[0].split('?')[0];
    try { k = decodeURI(k); } catch (e) {}
    if (urls[k]) return urls[k];
    var i = k.indexOf('/assets/');
    if (i > 0 && urls[k.slice(i)]) return urls[k.slice(i)];
    return null;
  }
  w.__OP_U = function (u) { return lookup(u) || u; };
  // Stand-in for import.meta (see pack.js rewriteBundle): a production build, like the app's.
  w.__opImportMeta = { env: { MODE: 'production', PROD: true, DEV: false, SSR: false, BASE_URL: '/' }, url: ORIGIN + '/', resolve: function (s) { return String(s); } };
  function hookSetter(proto, prop, map) {
    var d = proto && Object.getOwnPropertyDescriptor(proto, prop);
    if (!d || !d.set) return;
    Object.defineProperty(proto, prop, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, map(v)); } });
  }
  var mapUrl = function (v) { return lookup(v) || v; };
  var mapCss = function (v) {
    return typeof v === 'string' && v.indexOf('url(') >= 0 ? v.replace(/url\((['"]?)([^'")]+)\1\)/g, function (m, q, u) { var b = lookup(u); return b ? 'url("' + b + '")' : m; }) : v;
  };
  hookSetter(w.HTMLImageElement && w.HTMLImageElement.prototype, 'src', mapUrl);
  hookSetter(w.HTMLImageElement && w.HTMLImageElement.prototype, 'srcset', mapUrl);
  hookSetter(w.HTMLMediaElement && w.HTMLMediaElement.prototype, 'src', mapUrl);
  hookSetter(w.HTMLSourceElement && w.HTMLSourceElement.prototype, 'src', mapUrl);
  hookSetter(w.HTMLLinkElement && w.HTMLLinkElement.prototype, 'href', mapUrl);
  // Route chunks loaded on demand (<script src="/_expo/static/js/…">) come from the file too.
  hookSetter(w.HTMLScriptElement && w.HTMLScriptElement.prototype, 'src', mapUrl);
  ['backgroundImage', 'background', 'maskImage', 'webkitMaskImage', 'listStyleImage', 'content'].forEach(function (p) { hookSetter(w.CSSStyleDeclaration.prototype, p, mapCss); });
  var setProp = w.CSSStyleDeclaration.prototype.setProperty;
  w.CSSStyleDeclaration.prototype.setProperty = function (n, v, pr) { return setProp.call(this, n, mapCss(v), pr); };
  var setAttr = w.Element.prototype.setAttribute;
  w.Element.prototype.setAttribute = function (n, v) {
    if (n === 'src' || n === 'href' || n === 'xlink:href' || n === 'poster') v = mapUrl(v);
    else if (n === 'style') v = mapCss(v);
    return setAttr.call(this, n, v);
  };
  var Audio = w.Audio;
  if (Audio) { w.Audio = function (src) { return src === undefined ? new Audio() : new Audio(mapUrl(src)); }; w.Audio.prototype = Audio.prototype; }
  var FF = w.FontFace;
  if (FF) { w.FontFace = function (fam, src, desc) { return new FF(fam, typeof src === 'string' ? mapCss(src) : src, desc); }; w.FontFace.prototype = FF.prototype; }
  var insertRule = w.CSSStyleSheet && w.CSSStyleSheet.prototype.insertRule;
  if (insertRule) w.CSSStyleSheet.prototype.insertRule = function (r, i) { return insertRule.call(this, mapCss(r), i); };
  var textSet = Object.getOwnPropertyDescriptor(w.Node.prototype, 'textContent');
  Object.defineProperty(w.HTMLStyleElement.prototype, 'textContent', { configurable: true, get: textSet.get, set: function (v) { textSet.set.call(this, mapCss(v)); } });
  var realFetch = w.fetch && w.fetch.bind(w);
  if (realFetch) w.fetch = function (input, init) {
    var u = typeof input === 'string' ? input : input && input.url;
    var b = lookup(u);
    return realFetch(b || input, b ? undefined : init);
  };
  var xOpen = w.XMLHttpRequest && w.XMLHttpRequest.prototype.open;
  if (xOpen) w.XMLHttpRequest.prototype.open = function (m, u) { var a = [].slice.call(arguments); var b = lookup(u); if (b) { a[1] = b; this.__opAsset = true; } return xOpen.apply(this, a); };

  // ── how the shell drives navigation, for each kind of router ───────────
  w.__onepeek = {
    path: function () { return entries[idx].url; },
    onPath: function (f) { listeners.push(f); },
    route: null, // React Navigation: current screen name
    go: function (p, name, params) {
      var r = w.__onepeekRouter;
      if (r && r.push) { try { r.push(p); return; } catch (e) {} }
      var nav = w.__onepeekNav;
      if (nav && name) {
        try {
          // Nested screens arrive as navigate(parent, { screen: child }) from the map.
          nav.navigate(name, params || {});
          return;
        } catch (e) { console.warn('[onepeek] cannot open', name, e); }
      }
      hist.pushState(null, '', p);
      w.dispatchEvent(new w.Event('popstate'));
    },
    back: function () {
      var r = w.__onepeekRouter;
      if (r && r.canGoBack && r.canGoBack()) return r.back();
      var nav = w.__onepeekNav;
      if (nav && nav.canGoBack && nav.canGoBack()) return nav.goBack();
      hist.back();
    },
    setRoute: function (name) { w.__onepeek.route = name; for (var i = 0; i < listeners.length; i++) try { listeners[i](entries[idx].url, name); } catch (e) {} },
  };
})(window);
