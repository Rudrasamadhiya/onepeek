/* Network record / replay for fetch and XMLHttpRequest.
 *   record → real requests; each response is kept (window.__onepeekRec.net)
 *   replay → answered from the recording, nothing leaves the device
 * Runs before the app bundle. */
(function (w) {
  var boot = w.__onepeekBoot || {};
  var MODE = boot.mode || 'live';
  if (MODE === 'live') return;
  var rec = (w.__onepeekRec = w.__onepeekRec || {});
  rec.net = rec.net || [];
  var recorded = (boot.recording && boot.recording.net) || [];
  // Handled by the Firebase adapters (or pure noise): never recorded or replayed.
  var SKIP = /firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseinstallations|firebaselogging|google-analytics|googletagmanager|app-measurement|sentry\.io|\/__onepeek\//;
  var VOLATILE = /^(_|t|ts|time|timestamp|nonce|cb|cachebuster|rand|random|zx|rid|sid|gsessionid|aid|ofs|key|token|access_token|apikey|api_key|sig|signature)$/i;

  function norm(url) {
    try {
      var u = new URL(url, w.location ? w.location.href : 'https://app.onepeek/');
      var q = [];
      u.searchParams.forEach(function (v, k) { if (!VOLATILE.test(k)) q.push(k + '=' + v); });
      q.sort();
      return u.host + u.pathname + (q.length ? '?' + q.join('&') : '');
    } catch (e) { return String(url); }
  }
  function hash(s) { s = s || ''; var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function pathOnly(k) { return k.split('?')[0]; }

  var byKey = {}, byPath = {}, used = {};
  recorded.forEach(function (r) {
    var k = r.m + ' ' + r.k;
    (byKey[k + ' ' + r.b] = byKey[k + ' ' + r.b] || []).push(r);
    (byKey[k] = byKey[k] || []).push(r);
    (byPath[r.m + ' ' + pathOnly(r.k)] = byPath[r.m + ' ' + pathOnly(r.k)] || []).push(r);
  });
  function find(method, url, body) {
    var k = method + ' ' + norm(url);
    var list = byKey[k + ' ' + hash(body)] || byKey[k] || byPath[method + ' ' + pathOnly(norm(url))] || (method !== 'GET' && byPath['GET ' + pathOnly(norm(url))]);
    if (!list) return null;
    // Same request repeated: walk through the recorded answers in order, then keep the last.
    var n = used[k] || 0;
    used[k] = n + 1;
    return list[Math.min(n, list.length - 1)];
  }
  // A write nobody recorded (signing in, verifying an OTP, placing an order…) gets a
  // demo success instead of a network error, so the flow carries on in the preview.
  // Reads still come only from the recording.
  var AUTH = /(auth|login|log-in|signin|sign-in|signup|sign-up|register|otp|verify|session|token|oauth)/i;
  function b64u(o) { try { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); } catch (e) { return 'e30'; } }
  function demoReply(method, url, body) {
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return null;
    var b = {};
    try { b = JSON.parse(body) || {}; } catch (e) { try { new URLSearchParams(body).forEach(function (v, k) { b[k] = v; }); } catch (e2) {} }
    if (typeof b !== 'object' || Array.isArray(b)) b = {};
    var path = pathOnly(norm(url)).replace(/^[^/]*/, '');
    var now = new Date().toISOString();
    var out;
    if (AUTH.test(path)) {
      var user = { id: 'demo-user', _id: 'demo-user', uid: 'demo-user', name: b.name || 'Demo user', email: b.email || 'demo@example.com', phone: b.phone || b.phoneNumber || '', role: b.role || 'user', createdAt: now };
      var jwt = b64u({ alg: 'none', typ: 'JWT' }) + '.' + b64u({ sub: 'demo-user', name: user.name, iat: Math.floor(Date.now() / 1000), exp: 4102444800 }) + '.demo';
      out = { success: true, ok: true, message: 'Signed in (onepeek preview)', user: user, owner: user, customer: user, profile: user,
        accessToken: jwt, refreshToken: 'demo-refresh', token: jwt, access_token: jwt, refresh_token: 'demo-refresh', jwt: jwt, expiresIn: 86400,
        devOtp: b.otp || '123456', verified: true, isNewUser: false };
      out.data = Object.assign({}, out);
    } else {
      var id = 'demo-' + Math.random().toString(36).slice(2, 10);
      var item = Object.assign({}, b, { id: b.id || id, _id: b.id || id, createdAt: now, updatedAt: now, status: b.status || 'placed' });
      out = Object.assign({ success: true, ok: true, data: item }, item);
      var seg = path.split('/').filter(function (x) { return x && !/^\d+$|^v\d+$|^api$/.test(x); }).pop();
      if (seg) out[seg.replace(/ies$/, 'y').replace(/s$/, '')] = item;
    }
    return { s: method === 'POST' && !AUTH.test(path) ? 201 : 200, ct: 'application/json', t: JSON.stringify(out) };
  }
  function bodyText(b) {
    if (b == null) return '';
    if (typeof b === 'string') return b;
    if (b instanceof URLSearchParams) return b.toString();
    try { return JSON.stringify(b); } catch (e) { return ''; }
  }
  // blob:/data: URLs and the packed app's own files are never network traffic.
  var passThrough = function (url) { return /^(blob:|data:)/.test(String(url)) || (w.__OP_U && w.__OP_U(String(url)) !== String(url)); };

  var realFetch = w.fetch && w.fetch.bind(w);
  w.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input && (input.url || String(input));
    var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var body = bodyText(init && init.body);
    if (passThrough(url) || SKIP.test(url)) return MODE === 'replay' && !passThrough(url) ? Promise.reject(new TypeError('offline')) : realFetch(input, init);
    if (MODE === 'record') {
      return realFetch(input, init).then(function (res) {
        var ct = res.headers.get('content-type') || '';
        if (/json|text|xml|javascript|graphql/.test(ct) || !ct) {
          res.clone().text().then(function (t) {
            if (t.length < 2e6) rec.net.push({ m: method, k: norm(url), b: hash(body), s: res.status, ct: ct, t: t });
          }).catch(function () {});
        }
        return res;
      });
    }
    var hit = find(method, url, body);
    if (!hit) {
      if (boot.allowNetwork && realFetch) return realFetch(input, init);
      hit = demoReply(method, url, body);
      if (!hit) return Promise.reject(new TypeError('Network request failed (offline preview)'));
    }
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(new Response(hit.t, { status: hit.s, headers: { 'content-type': hit.ct || 'application/json' } })); }, 60 + Math.random() * 120);
    });
  };

  var X = w.XMLHttpRequest;
  if (X) {
    var open = X.prototype.open, send = X.prototype.send;
    X.prototype.open = function (m, u) { this.__op = { m: String(m).toUpperCase(), u: String(u) }; return open.apply(this, arguments); };
    X.prototype.send = function (body) {
      var x = this, op = x.__op;
      if (!op || x.__opAsset || passThrough(op.u) || SKIP.test(op.u)) return send.apply(this, arguments);
      if (MODE === 'record') {
        x.addEventListener('load', function () {
          try {
            var t = x.responseType === '' || x.responseType === 'text' ? x.responseText : x.responseType === 'json' ? JSON.stringify(x.response) : null;
            if (t != null && t.length < 2e6) rec.net.push({ m: op.m, k: norm(op.u), b: hash(bodyText(body)), s: x.status, ct: x.getResponseHeader('content-type') || '', t: t });
          } catch (e) {}
        });
        return send.apply(this, arguments);
      }
      var hit = find(op.m, op.u, bodyText(body));
      if (!hit && boot.allowNetwork) return send.apply(this, arguments);
      if (!hit) hit = demoReply(op.m, op.u, bodyText(body));
      var def = function (k, v) { try { Object.defineProperty(x, k, { value: v, configurable: true }); } catch (e) {} };
      setTimeout(function () {
        if (!hit) { def('readyState', 4); def('status', 0); x.dispatchEvent(new Event('error')); if (x.onerror) x.onerror(new Event('error')); x.dispatchEvent(new Event('loadend')); return; }
        var resp = hit.t;
        if (x.responseType === 'json') { try { resp = JSON.parse(hit.t); } catch (e) { resp = null; } }
        def('readyState', 4); def('status', hit.s); def('statusText', 'OK'); def('responseText', hit.t); def('response', resp); def('responseURL', op.u);
        x.getResponseHeader = function (h) { return /content-type/i.test(h) ? hit.ct : null; };
        x.getAllResponseHeaders = function () { return 'content-type: ' + hit.ct + '\r\n'; };
        if (x.onreadystatechange) x.onreadystatechange(new Event('readystatechange'));
        x.dispatchEvent(new Event('readystatechange'));
        if (x.onload) x.onload(new Event('load'));
        x.dispatchEvent(new Event('load'));
        x.dispatchEvent(new Event('loadend'));
      }, 60 + Math.random() * 120);
    };
  }

  if (MODE === 'replay') {
    // WebSockets have nothing to talk to offline: they connect, then stay silent.
    if (!boot.allowNetwork && w.WebSocket) {
      w.WebSocket = function (url) {
        var s = this; s.url = url; s.readyState = 0; s.send = function () {}; s.close = function () { s.readyState = 3; };
        s.addEventListener = function () {}; s.removeEventListener = function () {};
        setTimeout(function () { s.readyState = 1; s.onopen && s.onopen({}); }, 50);
      };
      w.WebSocket.CONNECTING = 0; w.WebSocket.OPEN = 1; w.WebSocket.CLOSING = 2; w.WebSocket.CLOSED = 3;
    }
    // Saved app storage (AsyncStorage on web = localStorage): onboarding flags, settings, caches.
    var st = boot.recording && boot.recording.storage;
    if (st) try { Object.keys(st).forEach(function (k) { if (w.localStorage.getItem(k) == null) w.localStorage.setItem(k, st[k]); }); } catch (e) {}
  }
})(window);
