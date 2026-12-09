/* `onepeek record`: a small floating bar while you use the app in your browser. */
(function (w) {
  var rec = (w.__onepeekRec = w.__onepeekRec || {});
  var paths = [];
  var last = '';
  setInterval(function () {
    var p = location.pathname + location.search;
    if (p !== last) { last = p; if (paths.indexOf(p) < 0) paths.push(p); }
    if (n) n.textContent = (rec.net || []).length + ' responses · ' + Object.keys((rec.firestore && rec.firestore.docs) || {}).length + ' docs · ' + paths.length + ' screens';
  }, 500);

  function payload() {
    var storage = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (!/^firebase:|^__op/.test(k)) storage[k] = localStorage.getItem(k); } } catch (e) {}
    return JSON.stringify({ version: 1, recordedAt: new Date().toISOString(), net: rec.net || [], firestore: rec.firestore || null, auth: rec.auth || null, storage: storage, paths: paths });
  }
  function save() {
    btn.textContent = 'Saving…';
    fetch('/__onepeek/save', { method: 'POST', body: payload() }).then(function (r) { return r.json(); }).then(function (j) {
      btn.textContent = 'Saved ✓';
      msg.textContent = j.file ? 'Built ' + j.file : 'Recording saved';
      setTimeout(function () { btn.textContent = 'Save & build'; }, 2500);
    }).catch(function (e) { btn.textContent = 'Save & build'; msg.textContent = 'Save failed: ' + e; });
  }

  var bar = document.createElement('div');
  bar.innerHTML = '<span style="width:9px;height:9px;border-radius:50%;background:#ff4d6d;box-shadow:0 0 0 4px rgba(255,77,109,.25);animation:op-rec 1.2s infinite"></span>' +
    '<b style="font-weight:700">onepeek</b><span id="op-rec-n" style="opacity:.75"></span><span id="op-rec-msg" style="opacity:.75"></span>';
  bar.setAttribute('style', 'position:fixed;z-index:2147483647;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:8px 8px 8px 14px;border-radius:999px;background:rgba(12,14,28,.92);color:#fff;font:13px/1 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);backdrop-filter:blur(8px)');
  var btn = document.createElement('button');
  btn.textContent = 'Save & build';
  btn.setAttribute('style', 'border:0;border-radius:999px;padding:8px 14px;background:#6d5cff;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer');
  btn.onclick = save;
  bar.appendChild(btn);
  var st = document.createElement('style');
  st.textContent = '@keyframes op-rec{50%{opacity:.35}}';
  var n, msg;
  function mount() { document.head.appendChild(st); document.body.appendChild(bar); n = bar.querySelector('#op-rec-n'); msg = bar.querySelector('#op-rec-msg'); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  w.addEventListener('pagehide', function () { try { navigator.sendBeacon('/__onepeek/autosave', payload()); } catch (e) {} });
})(window);
