/**
 * Makes a recording safe to share. Recorded sign-ins carry real credentials
 * (Supabase / Firebase / OAuth access and refresh tokens, cookies). The preview
 * only needs the app to *believe* it is signed in, so every token is replaced:
 *   - JWTs keep their header and claims (user id, role) so the app reads the same
 *     user, but get a far-future expiry and no valid signature: no server accepts them;
 *   - refresh tokens, cookies, API keys in headers become placeholders.
 * Expiry is pushed forward so SDKs don't try to refresh (they are offline).
 * Recorded answers are matched by URL and body, never by token, so replay is unchanged.
 */
const FAR = Math.floor(Date.now() / 1000) + 10 * 365 * 24 * 3600;
const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
const SECRET_KEY_RE = /^(refresh_?token|provider_?(refresh_)?token|id_?token|access_?token|session_?token|api_?key|apikey|secret|client_secret|password|cookie|set-cookie|authorization|x-api-key)$/i;
const EXPIRY_KEY_RE = /^(expires_at|expiresAt|expirationTime|exp)$/;

const b64u = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function fakeJwt(jwt) {
  try {
    const [h, p] = jwt.split('.');
    const claims = JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (claims.exp) claims.exp = FAR;
    delete claims.session_id;
    return `${h}.${b64u(JSON.stringify(claims))}.${b64u('onepeek-demo-not-a-real-signature')}`;
  } catch {
    return 'onepeek-demo-token';
  }
}

function scrubValue(v, key) {
  if (v == null) return v;
  if (typeof v === 'string') {
    if (key && SECRET_KEY_RE.test(key) && !/^(access_?token|id_?token|authorization)$/i.test(key)) return 'onepeek-demo';
    let out = v.replace(JWT_RE, fakeJwt);
    // JSON stored as text (AsyncStorage, localStorage, response bodies): scrub inside it.
    if (/^\s*[{[]/.test(out)) {
      try { return JSON.stringify(scrubValue(JSON.parse(out))); } catch {}
    }
    if (key && /^authorization$/i.test(key)) out = out.replace(/^(Bearer|Basic)\s+(?!eyJ).*$/i, '$1 onepeek-demo');
    return out;
  }
  if (typeof v === 'number' && key && EXPIRY_KEY_RE.test(key)) return v > 1e12 ? FAR * 1000 : FAR;
  if (typeof v === 'number' && key === 'expires_in') return FAR - Math.floor(Date.now() / 1000);
  if (Array.isArray(v)) return v.map((x) => scrubValue(x));
  if (typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = scrubValue(v[k], k);
    return o;
  }
  return v;
}

/** A copy of the recording with every credential replaced. */
function scrubRecording(rec) {
  if (!rec) return rec;
  const out = scrubValue(JSON.parse(JSON.stringify(rec)));
  out.scrubbed = true;
  return out;
}

module.exports = { scrubRecording };
