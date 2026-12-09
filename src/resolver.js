/**
 * Web resolution rules shared by both bundling paths (Expo export and plain Metro).
 *   - onepeek shims: router/navigation handles, Firebase adapters, native stand-ins
 *   - patches for gaps in libraries' own web builds
 *   - react-dom / react-native-web from onepeek's cache, one copy of react
 *   - metro mode: react-native → react-native-web, RN internals → web stand-ins
 *   - auto-stub: packages with native code and no browser version become no-ops
 */
const fs = require('fs');
const path = require('path');

const shimsDir = path.join(__dirname, '..', 'shims');

const SHIMS = {
  'expo-mcp-bridge': 'empty.js',
  'react-native-android-widget': 'empty.js',
  '@react-native-google-signin/google-signin': 'google-signin.js',
  'expo-quick-actions': 'empty.js',
  'expo-in-app-updates': 'empty.js',
  'expo-store-review': 'empty.js',
  'expo-updates': 'expo-updates.js',
  'expo-dev-client': 'empty.js',
  'expo-dev-menu': 'empty.js',
};
// Only the app's own imports (not libraries') get these.
const EXACT = {
  'expo-router': 'expo-router.js',
  'firebase/firestore': 'firebase-firestore.js',
  'firebase/auth': 'firebase-auth.js',
  '@react-navigation/native': 'react-navigation.js',
};
const PATCHES = [
  [/react-native-skia\/lib\/module\/skia\/web\/JsiSkFont\.js$/, 'skia-font.js'],
  [/react-native-web\/dist\/(cjs\/)?exports\/Alert\/index\.js$/, 'rnw-alert.js'],
];
// Native code but fine in a browser (pure-JS fallbacks or their own web build).
const WEB_OK = /^(react-native-web|react-native-vector-icons|@react-native-vector-icons\/.*|@expo\/vector-icons|react-native-svg|react-native-reanimated|react-native-worklets|react-native-gesture-handler|react-native-screens|react-native-safe-area-context|@react-native-async-storage\/async-storage|@react-native-community\/netinfo|@react-native-picker\/picker|@react-native-community\/slider|lottie-react-native|@shopify\/react-native-skia|@shopify\/flash-list|react-native-pager-view|react-native-linear-gradient|expo|expo-.*|@expo\/.*|@react-navigation\/.*|react-native-mmkv|@sentry\/react-native)$/;
const NATIVE_TOKENS = /\b(requireNativeComponent|TurboModuleRegistry\.(get|getEnforcing)|requireNativeModule|requireNativeViewManager|codegenNativeComponent|NativeModules\.\w+)/;

const pkgName = (id) => id.split('/').slice(0, id.startsWith('@') ? 2 : 1).join('/');

function applyWebResolver({ resolver, root, depsDir, stubs = [], mode = 'expo', rnwDir, assetRegistry, report }) {
  const shims = Object.assign({}, SHIMS);
  for (const s of stubs) shims[s] = 'empty.js';
  const fromDeps = new Set();
  if (depsDir) for (const p of ['react-dom', 'react-native-web']) if (!fs.existsSync(path.join(root, 'node_modules', p, 'package.json'))) fromDeps.add(p);
  const shared = new Set(['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'scheduler']);
  const autoStubbed = new Map();
  const nativeCache = new Map();
  const upstream = resolver.resolveRequest;
  const isApp = (origin) => !/[\\/]node_modules[\\/]/.test(origin) || origin.startsWith(path.join(root, 'node_modules', '.cache', 'onepeek'));
  const viaDeps = (context, name, platform) => context.resolveRequest({ ...context, originModulePath: path.join(depsDir, 'index.js') }, name, platform);
  const empty = { type: 'sourceFile', filePath: path.join(shimsDir, 'empty.js') };
  const missing = new Set();

  // Does this package need the native side to work, with nothing for the web?
  function nativeOnly(dir, name) {
    if (nativeCache.has(dir)) return nativeCache.get(dir);
    let verdict = false;
    try {
      const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const hasNative = ['android', 'ios'].some((d) => fs.existsSync(path.join(dir, d))) || fs.readdirSync(dir).some((f) => f.endsWith('.podspec'));
      if (hasNative && !WEB_OK.test(name) && !pj.browser && !(pj.dependencies || {})['react-native-web']) {
        let webFiles = false;
        let nativeCalls = false;
        let seen = 0;
        const walk = (d, depth) => {
          if (depth > 5 || seen > 400 || webFiles) return;
          for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            if (['node_modules', 'android', 'ios', 'example', 'docs', '__tests__', 'windows', 'macos'].includes(e.name)) continue;
            const p = path.join(d, e.name);
            if (e.isDirectory()) walk(p, depth + 1);
            else if (/\.(js|mjs|cjs|ts|tsx)$/.test(e.name) && !/\.d\.ts$/.test(e.name)) {
              seen++;
              if (/\.web\.(js|ts|tsx|mjs)$/.test(e.name)) { webFiles = true; return; }
              if (!nativeCalls && fs.statSync(p).size < 400000 && NATIVE_TOKENS.test(fs.readFileSync(p, 'utf8'))) nativeCalls = true;
            }
          }
        };
        walk(dir, 0);
        verdict = nativeCalls && !webFiles;
      }
    } catch {}
    nativeCache.set(dir, verdict);
    return verdict;
  }

  const base = (context, moduleName, platform) => (upstream || context.resolveRequest)(context, moduleName, platform);

  resolver.resolveRequest = (context, moduleName, platform) => {
    const origin = context.originModulePath || '';
    // onepeek's own shims import the real packages from the app.
    if (origin.startsWith(shimsDir) && !moduleName.startsWith('.')) {
      const ctx = { ...context, originModulePath: path.join(root, 'package.json') };
      if (mode === 'metro' && (moduleName === 'react-native' || moduleName === 'react-native-web')) return depsDir ? viaDeps(ctx, 'react-native-web', platform) : base(ctx, 'react-native-web', platform);
      if (fromDeps.has(pkgName(moduleName))) return viaDeps(context, moduleName, platform);
      return base(ctx, moduleName, platform);
    }
    if (platform !== 'web') return base(context, moduleName, platform);

    if (EXACT[moduleName] && isApp(origin)) return { type: 'sourceFile', filePath: path.join(shimsDir, EXACT[moduleName]) };
    const shim = shims[moduleName] || shims[pkgName(moduleName)];
    if (shim) return { type: 'sourceFile', filePath: path.join(shimsDir, shim) };
    if (shared.has(moduleName)) return { type: 'sourceFile', filePath: require.resolve(moduleName, { paths: [root] }) };

    if (mode === 'metro') {
      if (moduleName === 'react-native') return { type: 'sourceFile', filePath: path.join(shimsDir, 'react-native-plus.js') };
      if (/^(react-native\/Libraries\/Image\/AssetRegistry|@react-native\/assets-registry\/registry)$/.test(moduleName) && assetRegistry) return { type: 'sourceFile', filePath: assetRegistry };
      if (moduleName.startsWith('react-native/')) return empty; // RN internals: native-only
    }
    if (fromDeps.has(pkgName(moduleName))) return viaDeps(context, moduleName, platform);

    let res;
    try { res = base(context, moduleName, platform); }
    catch (e) {
      // A file the app imports is missing (typo, deleted file, package not installed):
      // build everything else and leave a blank stand-in, instead of failing the whole app.
      if (!isApp(origin) || /node_modules[\\/]\.cache[\\/]onepeek/.test(origin)) throw e;
      const key = `${moduleName} ← ${path.relative(root, origin).split(path.sep).join('/')}`;
      if (!missing.has(key)) { missing.add(key); if (report) report(key, 'missing'); }
      return empty;
    }
    if (res && res.filePath) {
      const p = res.filePath.split(path.sep).join('/');
      const hit = PATCHES.find(([re]) => re.test(p));
      if (hit) return { type: 'sourceFile', filePath: path.join(shimsDir, 'patches', hit[1]) };
      // Auto-stub native-only packages (bare imports only, decided once per package).
      if (!moduleName.startsWith('.') && !moduleName.startsWith('/')) {
        const name = pkgName(moduleName);
        const m = p.match(new RegExp('^(.*/node_modules/' + name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + ')/'));
        if (m && nativeOnly(m[1].split('/').join(path.sep), name)) {
          if (!autoStubbed.has(name)) { autoStubbed.set(name, true); if (report) report(name, 'stub'); }
          return empty;
        }
      }
    }
    return res;
  };
  return { resolver, shimsDir, autoStubbed };
}

module.exports = { applyWebResolver, shimsDir };
