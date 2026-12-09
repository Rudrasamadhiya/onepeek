// Google Sign-In has no browser build. In a onepeek preview the sign-in is
// already recorded, so the button just reports a cancelled attempt.
const statusCodes = { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', IN_PROGRESS: 'IN_PROGRESS', PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE', SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED' };
const boot = (typeof window !== 'undefined' && window.__onepeekBoot) || {};
// In the offline preview, Google sign-in succeeds as the recorded user (firebase/auth adapter does the rest).
const demo = boot.mode === 'replay';
const who = (boot.recording && boot.recording.auth) || { email: 'demo@onepeek.app', displayName: 'Demo User' };
const ok = () => ({ type: 'success', data: { idToken: 'onepeek', serverAuthCode: null, scopes: [], user: { id: 'onepeek', email: who.email, name: who.displayName, photo: who.photoURL || null, givenName: null, familyName: null } } });
const GoogleSignin = {
  configure() {},
  hasPlayServices: async () => true,
  signIn: async () => (demo ? ok() : { type: 'cancelled', data: null }),
  signInSilently: async () => ({ type: 'noSavedCredentialFound', data: null }),
  signOut: async () => null,
  revokeAccess: async () => null,
  getCurrentUser: () => null,
  hasPreviousSignIn: () => false,
  getTokens: async () => ({ idToken: 'onepeek', accessToken: 'onepeek' }),
};
const GoogleSigninButton = () => null;
GoogleSigninButton.Size = { Icon: 0, Standard: 1, Wide: 2 };
GoogleSigninButton.Color = { Dark: 0, Light: 1 };
module.exports = { GoogleSignin, GoogleSigninButton, statusCodes, isSuccessResponse: (r) => r && r.type === 'success', isErrorWithCode: (e) => !!(e && e.code), isCancelledResponse: (r) => r && r.type === 'cancelled', isNoSavedCredentialFoundResponse: (r) => r && r.type === 'noSavedCredentialFound' };
