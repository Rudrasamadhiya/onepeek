/**
 * firebase/firestore, wrapped by onepeek.
 *   live    → the real SDK, untouched
 *   record  → the real SDK; every read result is also saved for the preview
 *   replay  → no network at all: reads come from the recording, writes stay in memory
 * Mode comes from window.__onepeekBoot.mode (set by the onepeek runtime).
 */
const real = require('firebase/firestore');

const boot = (typeof window !== 'undefined' && window.__onepeekBoot) || {};
const MODE = boot.mode || 'live';
if (MODE === 'live') { module.exports = real; } else {

const rec = (window.__onepeekRec = window.__onepeekRec || { firestore: { docs: {}, queries: {} } });
const store = MODE === 'replay' ? ((boot.recording && boot.recording.firestore) || { docs: {}, queries: {} }) : rec.firestore;
const keys = new WeakMap();

// ── keys ─────────────────────────────────────────────────────────────────
function enc(v) {
  if (v == null || typeof v !== 'object') return JSON.stringify(v);
  if (v instanceof real.Timestamp) return 'ts';
  if (v instanceof real.DocumentReference) return 'ref:' + v.path;
  if (Array.isArray(v)) return '[' + v.map(enc).join(',') + ']';
  if (v._methodName) return v._methodName;
  return '{' + Object.keys(v).sort().map((k) => k + ':' + enc(v[k])).join(',') + '}';
}
function keyOf(x) {
  if (!x) return '';
  if (keys.has(x)) return keys.get(x);
  if (x.type === 'document' || x instanceof real.DocumentReference) return 'd:' + x.path;
  if (x.type === 'collection' || x instanceof real.CollectionReference) return 'q:' + x.path;
  return 'q:?';
}
// "loose" key: same collection + same filter fields, values ignored (dates, ids change between runs)
const loose = (k) => k.replace(/=([^|]*)/g, '=').replace(/limit\(\d+\)/g, 'limit');

function track(fn, mk) {
  return function () {
    const out = fn.apply(this, arguments);
    try { if (out && typeof out === 'object') keys.set(out, mk.apply(null, [out].concat([].slice.call(arguments)))); } catch (e) {}
    return out;
  };
}

const W = Object.assign({}, real);
W.collection = track(real.collection, (o) => 'q:' + o.path);
W.collectionGroup = track(real.collectionGroup, (o, db, id) => 'g:' + id);
W.doc = track(real.doc, (o) => 'd:' + o.path);
W.where = track(real.where, (o, f, op, v) => `where(${f}${op}=${enc(v)})`);
W.orderBy = track(real.orderBy, (o, f, d) => `orderBy(${f},${d || 'asc'})`);
W.limit = track(real.limit, (o, n) => `limit(${n})`);
W.limitToLast = track(real.limitToLast, (o, n) => `limitToLast(${n})`);
W.startAt = track(real.startAt, () => 'startAt=');
W.startAfter = track(real.startAfter, () => 'startAfter=');
W.endAt = track(real.endAt, () => 'endAt=');
W.endBefore = track(real.endBefore, () => 'endBefore=');
W.and = track(real.and, (o, ...cs) => 'and(' + cs.map((c) => keys.get(c) || '?').join(',') + ')');
W.or = track(real.or, (o, ...cs) => 'or(' + cs.map((c) => keys.get(c) || '?').join(',') + ')');
W.query = track(real.query, (o, base, ...cs) => keyOf(base) + '|' + cs.map((c) => keys.get(c) || '?').join('|'));

// ── (de)serialise values ─────────────────────────────────────────────────
function ser(v) {
  if (v == null || typeof v !== 'object') return v;
  if (v instanceof real.Timestamp) return { __t: 'ts', s: v.seconds, n: v.nanoseconds };
  if (v instanceof real.DocumentReference) return { __t: 'ref', p: v.path };
  if (v instanceof real.GeoPoint) return { __t: 'geo', a: v.latitude, o: v.longitude };
  if (real.Bytes && v instanceof real.Bytes) return { __t: 'bytes', b: v.toBase64() };
  if (v instanceof Date) return { __t: 'ts', s: Math.floor(v.getTime() / 1000), n: (v.getTime() % 1000) * 1e6 };
  if (Array.isArray(v)) return v.map(ser);
  const o = {};
  for (const k in v) o[k] = ser(v[k]);
  return o;
}
let dbRef = null;
function de(v) {
  if (v == null || typeof v !== 'object') return v;
  if (v.__t === 'ts') return new real.Timestamp(v.s, v.n);
  if (v.__t === 'ref') return dbRef ? real.doc(dbRef, v.p) : { path: v.p, id: v.p.split('/').pop() };
  if (v.__t === 'geo') return new real.GeoPoint(v.a, v.o);
  if (v.__t === 'bytes') return real.Bytes.fromBase64String(v.b);
  if (Array.isArray(v)) return v.map(de);
  const o = {};
  for (const k in v) o[k] = de(v[k]);
  return o;
}

if (MODE === 'record') {
  // ── record: pass through, keep a copy of what came back ─────────────────
  const saveDoc = (s) => { if (s && s.ref) store.docs[s.ref.path] = s.exists() ? ser(s.data()) : null; };
  const saveQuery = (k, qs) => {
    store.queries[k] = qs.docs.map((d) => d.ref.path);
    qs.docs.forEach(saveDoc);
  };
  W.getDoc = W.getDocFromServer = W.getDocFromCache = async function (ref) { const s = await real.getDoc(ref); saveDoc(s); return s; };
  W.getDocs = W.getDocsFromServer = W.getDocsFromCache = async function (q) { const s = await real.getDocs(q); saveQuery(keyOf(q), s); return s; };
  W.getCountFromServer = async function (q) { const s = await real.getCountFromServer(q); store.queries['count:' + keyOf(q)] = s.data().count; return s; };
  W.onSnapshot = function (target) {
    const args = [].slice.call(arguments);
    const k = keyOf(target);
    const i = args.findIndex((a, j) => j > 0 && (typeof a === 'function' || (a && typeof a.next === 'function')));
    if (i > 0) {
      const orig = args[i];
      const tap = (s) => { try { if (s && s.docs) saveQuery(k, s); else saveDoc(s); } catch (e) {} };
      args[i] = typeof orig === 'function' ? function (s) { tap(s); return orig(s); } : Object.assign({}, orig, { next: (s) => { tap(s); orig.next && orig.next(s); } });
    }
    return real.onSnapshot.apply(null, args);
  };
  module.exports = W;
} else {
  // ── replay: answer from the recording, keep writes in memory ────────────
  const listeners = new Set();
  const notify = () => setTimeout(() => listeners.forEach((l) => l()), 0);
  const meta = { fromCache: true, hasPendingWrites: false, isEqual: () => true };

  W.getFirestore = function () { const db = real.getFirestore.apply(null, arguments); dbRef = dbRef || db; return db; };
  W.initializeFirestore = function (app, settings, id) {
    try { const db = real.initializeFirestore(app, Object.assign({}, settings, { localCache: undefined }), id); dbRef = dbRef || db; return db; } catch (e) { return W.getFirestore(app, id); }
  };
  ['enableNetwork', 'disableNetwork', 'clearIndexedDbPersistence', 'enableIndexedDbPersistence', 'enableMultiTabIndexedDbPersistence', 'waitForPendingWrites', 'terminate'].forEach((n) => { W[n] = async () => {}; });

  function docSnap(ref) {
    const path = ref.path;
    const raw = Object.prototype.hasOwnProperty.call(store.docs, path) ? store.docs[path] : null;
    const data = raw == null ? undefined : de(raw);
    return {
      id: ref.id, ref, metadata: meta,
      exists: () => data !== undefined,
      data: () => (data === undefined ? undefined : de(raw)),
      get: (f) => String(f).split('.').reduce((o, k) => (o == null ? undefined : o[k]), data),
    };
  }
  function findQuery(k) {
    if (store.queries[k]) return store.queries[k];
    const lk = loose(k);
    const hit = Object.keys(store.queries).find((x) => !x.startsWith('count:') && loose(x) === lk);
    if (hit) return store.queries[hit];
    // last resort: every recorded doc directly in that collection
    const coll = k.replace(/^q:/, '').split('|')[0];
    if (coll && !coll.startsWith('g:')) {
      const depth = coll.split('/').length + 1;
      return Object.keys(store.docs).filter((p) => p.startsWith(coll + '/') && p.split('/').length === depth && store.docs[p] != null);
    }
    return [];
  }
  function querySnap(q) {
    const k = keyOf(q);
    const paths = (findQuery(k) || []).filter((p) => store.docs[p] != null);
    const docs = paths.map((p) => docSnap(dbRef ? real.doc(dbRef, p) : { path: p, id: p.split('/').pop() }));
    return {
      docs, size: docs.length, empty: !docs.length, metadata: meta, query: q,
      forEach: (f, t) => docs.forEach(f, t),
      docChanges: () => docs.map((d, i) => ({ type: 'added', doc: d, oldIndex: -1, newIndex: i })),
    };
  }
  const isDoc = (x) => x && (x.type === 'document' || x instanceof real.DocumentReference);
  const snapOf = (x) => (isDoc(x) ? docSnap(x) : querySnap(x));

  W.getDoc = W.getDocFromServer = W.getDocFromCache = async (ref) => docSnap(ref);
  W.getDocs = W.getDocsFromServer = W.getDocsFromCache = async (q) => querySnap(q);
  W.getCountFromServer = async (q) => {
    const k = keyOf(q);
    const n = store.queries['count:' + k] != null ? store.queries['count:' + k] : querySnap(q).size;
    return { data: () => ({ count: n }) };
  };
  W.getAggregateFromServer = async (q, spec) => {
    const s = querySnap(q);
    const out = {};
    Object.keys(spec || {}).forEach((name) => {
      const a = spec[name];
      const vals = s.docs.map((d) => Number(d.get(a._internalFieldPath ? a._internalFieldPath.canonicalString() : a.fieldPath)) || 0);
      out[name] = a.aggregateType === 'count' ? s.size : a.aggregateType === 'sum' ? vals.reduce((x, y) => x + y, 0) : vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
    });
    return { data: () => out };
  };
  W.onSnapshot = function (target) {
    const args = [].slice.call(arguments, 1);
    const cb = args.find((a) => typeof a === 'function' || (a && typeof a.next === 'function'));
    const next = typeof cb === 'function' ? cb : cb && cb.next && cb.next.bind(cb);
    let live = true;
    const fire = () => { if (live && next) try { next(snapOf(target)); } catch (e) { console.error(e); } };
    setTimeout(fire, 0);
    listeners.add(fire);
    return () => { live = false; listeners.delete(fire); };
  };

  // writes
  function resolveValue(cur, v) {
    if (v && typeof v === 'object' && v._methodName) {
      const m = v._methodName.replace(/^FieldValue\./, '');
      if (m === 'serverTimestamp') return ser(real.Timestamp.now());
      if (m === 'increment') return (Number(cur) || 0) + Number(v._operand != null ? v._operand : v.operand || 0);
      if (m === 'arrayUnion') { const a = Array.isArray(cur) ? cur.slice() : []; (v._elements || []).forEach((e) => { const s = ser(e); if (!a.some((x) => JSON.stringify(x) === JSON.stringify(s))) a.push(s); }); return a; }
      if (m === 'arrayRemove') { const rm = (v._elements || []).map((e) => JSON.stringify(ser(e))); return (Array.isArray(cur) ? cur : []).filter((x) => rm.indexOf(JSON.stringify(x)) < 0); }
      if (m === 'deleteField' || m === 'delete') return undefined;
    }
    return ser(v);
  }
  function applyFields(base, data, dotted) {
    const out = JSON.parse(JSON.stringify(base || {}));
    Object.keys(data || {}).forEach((k) => {
      const parts = dotted ? k.split('.') : [k];
      let o = out;
      for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] && typeof o[parts[i]] === 'object' ? o[parts[i]] : {}; o = o[parts[i]]; }
      const last = parts[parts.length - 1];
      const val = data[k] && typeof data[k] === 'object' && !data[k]._methodName && !(data[k] instanceof real.Timestamp) && !Array.isArray(data[k]) && !(data[k] instanceof real.DocumentReference) && !dotted
        ? applyFields(o[last], data[k], false)
        : resolveValue(o[last], data[k]);
      if (val === undefined) delete o[last]; else o[last] = val;
    });
    return out;
  }
  const setD = (ref, data, opts) => { store.docs[ref.path] = opts && (opts.merge || opts.mergeFields) ? applyFields(store.docs[ref.path], data, false) : applyFields({}, data, false); addToQueries(ref.path); notify(); };
  const updD = (ref, data) => { store.docs[ref.path] = applyFields(store.docs[ref.path], data, true); notify(); };
  const delD = (ref) => { store.docs[ref.path] = null; notify(); };
  function addToQueries(path) {
    const coll = path.split('/').slice(0, -1).join('/');
    Object.keys(store.queries).forEach((k) => {
      if (k.replace(/^q:/, '').split('|')[0] === coll && Array.isArray(store.queries[k]) && store.queries[k].indexOf(path) < 0) store.queries[k].unshift(path);
    });
  }
  W.setDoc = async (ref, data, opts) => setD(ref, data, opts);
  W.updateDoc = async (ref, data, ...rest) => {
    if (typeof data === 'string' || (data && data._internalPath)) { const o = {}; const all = [data, ...rest]; for (let i = 0; i < all.length; i += 2) o[String(all[i])] = all[i + 1]; data = o; }
    updD(ref, data);
  };
  W.deleteDoc = async (ref) => delD(ref);
  W.addDoc = async (coll, data) => { const ref = real.doc(coll); setD(ref, data); return ref; };
  W.writeBatch = () => {
    const ops = [];
    const b = {
      set: (r, d, o) => { ops.push(() => setD(r, d, o)); return b; },
      update: (r, d) => { ops.push(() => updD(r, d)); return b; },
      delete: (r) => { ops.push(() => delD(r)); return b; },
      commit: async () => ops.forEach((f) => f()),
    };
    return b;
  };
  W.runTransaction = async (db, fn) => {
    const tx = {
      get: async (r) => docSnap(r),
      set: (r, d, o) => { setD(r, d, o); return tx; },
      update: (r, d) => { updD(r, d); return tx; },
      delete: (r) => { delD(r); return tx; },
    };
    return fn(tx);
  };
  module.exports = W;
}
}
