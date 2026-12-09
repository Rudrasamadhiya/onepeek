/**
 * Wraps Metro's transform worker (config.transformerPath), inside Metro's workers:
 *  - each file Metro compiles is written to a log the onepeek process reads, so
 *    the terminal can show "Building components/LiquidTabBar.tsx" live;
 *  - an app file with a code error (syntax error, bad JSX) does not stop the
 *    build: it is compiled as a screen that shows the error, and everything else
 *    is built as usual.
 * The app's Babel transformer is left alone (Expo's fast native path stays on),
 * and files that compile come out exactly as before.
 */
const fs = require('fs');

const upstream = require(process.env.ONEPEEK_UPSTREAM_WORKER);
const logFile = process.env.ONEPEEK_BUILD_LOG;

function note(line) {
  if (!logFile) return;
  try { fs.appendFileSync(logFile, line + '\n'); } catch {}
}

function errorModule(file, message) {
  return `
var React = require('react');
var RN = require('react-native');
var FILE = ${JSON.stringify(file)};
var MSG = ${JSON.stringify(String(message).slice(0, 600))};
function OnepeekCodeError() {
  var h = React.createElement;
  return h(RN.ScrollView, { style: { flex: 1, backgroundColor: '#fff5f5' }, contentContainerStyle: { padding: 24, paddingTop: 80 } },
    h(RN.Text, { style: { fontSize: 20, fontWeight: '700', color: '#b42318', marginBottom: 8 } }, 'This part has a code error'),
    h(RN.Text, { style: { fontSize: 13, color: '#7a271a', marginBottom: 16 } }, FILE),
    h(RN.Text, { style: { fontSize: 12, color: '#55160c', fontFamily: 'monospace' } }, MSG));
}
var target = { __esModule: true, default: OnepeekCodeError };
module.exports = typeof Proxy === 'undefined' ? target : new Proxy(target, {
  get: function (t, k) { return k in t ? t[k] : (k === 'then' || typeof k === 'symbol' ? undefined : OnepeekCodeError); },
});
`;
}

/**
 * Sign-in gates in React Navigation:  {!user ? <Stack.Screen name="Login"/> : <><Stack.Screen name="Home"/>…</>}
 * Until someone signs in, the other screens don't exist, so the preview couldn't open them.
 * Rewrite to  {cond ? <>{A}{B without A's names}</> : <>{B}{A without B's names}</>}:
 * the app still starts where it would, and every screen can be opened from the map.
 * `cond && <Screens/>` becomes the screens. Only the compiled output changes, never the file.
 */
function ungateScreens(src) {
  if (!/\.(Screen|Group)\b/.test(src) || !/\?|&&/.test(src)) return src;
  let parse, traverse;
  try { parse = require('@babel/parser').parse; traverse = require('@babel/traverse').default; } catch { return src; }
  let ast;
  try { ast = parse(src, { sourceType: 'module', plugins: ['jsx', 'typescript', 'classProperties', 'decorators-legacy'] }); } catch { return src; }
  const isScreenEl = (n) => n && n.type === 'JSXElement' && n.openingElement.name.type === 'JSXMemberExpression' && /^(Screen|Group)$/.test(n.openingElement.name.property.name);
  // True when a branch IS screens: <X.Screen/>, or a fragment of them (not a navigator that contains some).
  const unparen = (x) => (x && x.type === 'ParenthesizedExpression' ? unparen(x.expression) : x);
  const hasScreens = (n) => {
    n = unparen(n);
    if (!n) return false;
    if (isScreenEl(n)) return true;
    if (n.type === 'JSXFragment') return n.children.some((c) => hasScreens(c.type === 'JSXExpressionContainer' ? c.expression : c));
    if (n.type === 'ConditionalExpression') return hasScreens(n.consequent) || hasScreens(n.alternate);
    if (n.type === 'LogicalExpression') return hasScreens(n.right);
    return false;
  };
  // The <X.Screen> / <X.Group> elements a branch puts in the navigator, with their names.
  const screensOf = (n) => {
    const out = [];
    const take = (x) => {
      if (!x) return;
      if (x.type === 'ParenthesizedExpression') return take(x.expression);
      if (isScreenEl(x)) {
        const nameAttr = x.openingElement.attributes.find((a) => a.name && a.name.name === 'name');
        const name = nameAttr && nameAttr.value && (nameAttr.value.value || (nameAttr.value.expression && nameAttr.value.expression.value));
        out.push({ text: src.slice(x.start, x.end), name: name || null });
      } else if (x.type === 'JSXFragment') {
        x.children.forEach((c) => take(c.type === 'JSXExpressionContainer' ? c.expression : c));
      } else if (x.type === 'ConditionalExpression') { take(x.consequent); take(x.alternate); }
      else if (x.type === 'LogicalExpression') take(x.right);
    };
    take(n);
    return out;
  };
  const edits = [];
  traverse(ast, {
    JSXExpressionContainer(p) {
      const e = p.node.expression;
      if (!e || (e.type !== 'ConditionalExpression' && !(e.type === 'LogicalExpression' && e.operator === '&&'))) return;
      if (e.type === 'ConditionalExpression' && !(hasScreens(e.consequent) || hasScreens(e.alternate))) return;
      if (e.type === 'LogicalExpression' && !hasScreens(e.right)) return;
      if (e.type === 'LogicalExpression') {
        edits.push([e.start, e.end, `<>${screensOf(e.right).map((s) => s.text).join('')}</>`]);
      } else {
        const A = screensOf(e.consequent), B = screensOf(e.alternate);
        const names = (xs) => new Set(xs.map((s) => s.name).filter(Boolean));
        const an = names(A), bn = names(B);
        // The other branch's screens go in too, except sign-in screens: they stay out of the
        // signed-in set like in the real app, so a successful sign-in still moves on.
        const AUTH = /^(Login|LogIn|SignIn|Signin|SignUp|Signup|Register|Otp|OTP|Verify\w*|ForgotPassword|ResetPassword|Welcome|Onboarding\w*|Auth\w*)(Screen)?$/;
        const extra = (xs, have) => xs.filter((s) => !s.name || !have.has(s.name));
        const notAuth = (xs) => xs.filter((s) => !s.name || !AUTH.test(s.name));
        const authIn = (xs) => xs.some((s) => s.name && AUTH.test(s.name));
        // Whichever branch has the sign-in screens is the signed-out one.
        const plusA = (authIn(B) && !authIn(A) ? notAuth(extra(B, an)) : extra(B, an)).map((s) => s.text).join('');
        const plusB = (authIn(A) && !authIn(B) ? notAuth(extra(A, bn)) : extra(A, bn)).map((s) => s.text).join('');
        edits.push([e.start, e.end, `${src.slice(e.test.start, e.test.end)} ? <>${A.map((s) => s.text).join('')}${plusA}</> : <>${B.map((s) => s.text).join('')}${plusB}</>`]);
      }
      p.skip();
    },
  });
  if (!edits.length) return src;
  let out = src;
  for (const [s, e, t] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + t + out.slice(e);
  return out;
}

const isCodeError = (e) => e && /SyntaxError|Unexpected|Expected|Missing semicolon|Unterminated|JSX|Unclosed|Invalid left-hand/.test(String(e.name) + ' ' + String(e.message));

module.exports = Object.assign({}, upstream, {
  // transform(config, projectRoot, filename, data, options)
  async transform(config, projectRoot, filename, data, options) {
    note(filename);
    // The app's own navigation code: every screen reachable, signed in or not.
    if (/\.[jt]sx?$/.test(filename) && !/node_modules/.test(filename) && data) {
      const src = data.toString('utf8');
      const ungated = ungateScreens(src);
      if (ungated !== src) { arguments[3] = Buffer.from(ungated); note(`!ungated\t${filename}`); }
    }
    try {
      return await upstream.transform.apply(this, arguments);
    } catch (e) {
      // Packages and non-JS files are not ours to replace; only the app's own code.
      if (!/\.(m|c)?[jt]sx?$/.test(filename) || /node_modules/.test(filename) || !isCodeError(e)) throw e;
      const where = e.loc ? `:${e.loc.line}:${e.loc.column + 1}` : (String(e.message).match(/\((\d+):(\d+)\)/) ? `:${RegExp.$1}:${+RegExp.$2 + 1}` : '');
      const msg = String(e.message).split('\n')[0].replace(/^.*?: /, '');
      note(`!broken\t${filename}${where}\t${msg}`);
      const args = Array.from(arguments);
      args[3] = Buffer.from(errorModule(filename + where, msg));
      return upstream.transform.apply(this, args);
    }
  },
});

module.exports.ungateScreens = ungateScreens; // for tests
