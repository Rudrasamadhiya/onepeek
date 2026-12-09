/**
 * firebase/auth, wrapped by onepeek.
 *   live    → the real SDK
 *   record  → the real SDK; the signed-in user's public profile is saved
 *   replay  → no network: the recorded user is signed in. Every sign-in
 *             method (email, phone OTP, Google, anonymous) accepts anything
 *             and signs in as that user, so a demo OTP like 12345 just works.
 */
const real = require('firebase/auth');

const boot = (typeof window !== 'undefined' && window.__onepeekBoot) || {};
const MODE = boot.mode || 'live';
if (MODE === 'live') { module.exports = real; } else {

const W = Object.assign({}, real);
const rec = (window.__onepeekRec = window.__onepeekRec || {});

if (MODE === 'record') {
  const save = (u) => {
    if (!u) return;
    rec.auth = { uid: u.uid, email: u.email, displayName: u.displayName, photoURL: u.photoURL, phoneNumber: u.phoneNumber, emailVerified: u.emailVerified, isAnonymous: u.isAnonymous, providerData: (u.providerData || []).map((p) => ({ providerId: p.providerId, uid: p.uid, email: p.email, displayName: p.displayName, photoURL: p.photoURL })), metadata: { creationTime: u.metadata && u.metadata.creationTime, lastSignInTime: u.metadata && u.metadata.lastSignInTime } };
    u.getIdTokenResult().then((t) => { rec.auth.claims = t.claims; }).catch(() => {});
  };
  W.onAuthStateChanged = function (auth, next, err, done) {
    const cb = typeof next === 'function' ? (u) => { save(u); next(u); } : Object.assign({}, next, { next: (u) => { save(u); next.next && next.next(u); } });
    return real.onAuthStateChanged(auth, cb, err, done);
  };
  W.onIdTokenChanged = function (auth, next, err, done) {
    const cb = typeof next === 'function' ? (u) => { save(u); next(u); } : next;
    return real.onIdTokenChanged(auth, cb, err, done);
  };
  module.exports = W;
} else {
  const saved = (boot.recording && boot.recording.auth) || {
    uid: 'onepeek-demo', email: 'demo@onepeek.app', displayName: 'Demo User', photoURL: null, phoneNumber: '+910000012345',
    emailVerified: true, isAnonymous: false, providerData: [], metadata: {}, claims: {},
  };
  let signedIn = !!boot.signedIn;
  const subs = new Set();
  const token = 'onepeek.demo.token';
  const user = Object.assign({}, saved, {
    providerId: 'firebase', tenantId: null, refreshToken: 'onepeek', metadata: Object.assign({ creationTime: new Date().toUTCString(), lastSignInTime: new Date().toUTCString() }, saved.metadata),
    getIdToken: async () => token,
    getIdTokenResult: async () => ({ token, claims: Object.assign({ user_id: saved.uid, email: saved.email }, saved.claims), authTime: new Date().toISOString(), issuedAtTime: new Date().toISOString(), expirationTime: new Date(Date.now() + 3600e3).toISOString(), signInProvider: 'password', signInSecondFactor: null }),
    reload: async () => {}, delete: async () => {}, toJSON: () => saved,
  });
  const current = () => (signedIn ? user : null);
  const emit = () => setTimeout(() => subs.forEach((f) => f(current())), 0);
  const patch = (auth) => {
    if (auth && !auth.__onepeek) {
      try { Object.defineProperty(auth, 'currentUser', { get: current, set() {}, configurable: true }); } catch (e) {}
      try { Object.defineProperty(auth, '__onepeek', { value: true }); } catch (e) {}
      auth.authStateReady = async () => {};
      auth.signOut = () => W.signOut(auth);
    }
    return auth;
  };
  W.getAuth = function () { return patch(real.getAuth.apply(null, arguments)); };
  W.initializeAuth = function (app, deps) {
    try { return patch(real.initializeAuth(app, Object.assign({}, deps, { persistence: real.inMemoryPersistence }))); } catch (e) { return W.getAuth(app); }
  };
  W.getReactNativePersistence = () => real.inMemoryPersistence;
  W.setPersistence = async () => {};
  const listen = (auth, next) => {
    const f = typeof next === 'function' ? next : (u) => next && next.next && next.next(u);
    subs.add(f);
    setTimeout(() => f(current()), 0);
    return () => subs.delete(f);
  };
  W.onAuthStateChanged = (auth, next) => listen(patch(auth), next);
  W.onIdTokenChanged = (auth, next) => listen(patch(auth), next);
  W.beforeAuthStateChanged = () => () => {};
  const signIn = async () => { signedIn = true; emit(); return { user, providerId: null, operationType: 'signIn' }; };
  ['signInWithEmailAndPassword', 'createUserWithEmailAndPassword', 'signInWithCredential', 'signInWithCustomToken', 'signInAnonymously', 'signInWithPopup', 'signInWithRedirect', 'linkWithCredential', 'reauthenticateWithCredential', 'signInWithEmailLink'].forEach((n) => { W[n] = signIn; });
  W.getRedirectResult = async () => null;
  W.signInWithPhoneNumber = async () => ({ verificationId: 'onepeek', confirm: signIn });
  W.linkWithPhoneNumber = W.signInWithPhoneNumber;
  W.RecaptchaVerifier = function () { return { render: async () => 0, verify: async () => 'onepeek', clear() {}, type: 'recaptcha' }; };
  W.PhoneAuthProvider = Object.assign(function () { return { verifyPhoneNumber: async () => 'onepeek' }; }, real.PhoneAuthProvider, { credential: () => ({ providerId: 'phone' }) });
  W.signOut = async () => { signedIn = false; emit(); };
  W.sendPasswordResetEmail = async () => {};
  W.sendEmailVerification = async () => {};
  W.sendSignInLinkToEmail = async () => {};
  W.isSignInWithEmailLink = () => false;
  W.updateProfile = async (u, p) => { Object.assign(user, p); emit(); };
  W.updateEmail = async (u, e) => { user.email = e; };
  W.updatePassword = async () => {};
  W.deleteUser = async () => { signedIn = false; emit(); };
  W.fetchSignInMethodsForEmail = async () => ['password'];
  W.verifyPasswordResetCode = async () => saved.email;
  W.confirmPasswordReset = async () => {};
  W.applyActionCode = async () => {};
  W.checkActionCode = async () => ({ data: { email: saved.email }, operation: 'VERIFY_EMAIL' });
  module.exports = W;
}
}
