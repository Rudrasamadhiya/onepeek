/**
 * Metro config onepeek hands to Expo (SDK 50+) through EXPO_OVERRIDE_METRO_CONFIG.
 * It loads the app's own metro config (or Expo's default) untouched, then adds
 * onepeek's web resolution rules (src/resolver.js). Nothing in the app's folder
 * is changed.
 */
const fs = require('fs');
const path = require('path');
const { applyWebResolver, shimsDir } = require('./resolver');

const projectRoot = process.env.ONEPEEK_PROJECT;
const depsDir = process.env.ONEPEEK_DEPS;
const stubs = JSON.parse(process.env.ONEPEEK_STUBS || '[]');
const fromProject = (id) => require(require.resolve(id, { paths: [projectRoot] }));

let config;
const own = ['metro.config.js', 'metro.config.cjs'].map((f) => path.join(projectRoot, f)).find((f) => fs.existsSync(f));
if (own) config = require(own);
else config = fromProject('expo/metro-config').getDefaultConfig(projectRoot);

config.watchFolders = [...(config.watchFolders || []), ...(depsDir ? [depsDir] : []), shimsDir];
applyWebResolver({
  resolver: config.resolver,
  root: projectRoot,
  depsDir,
  stubs,
  mode: 'expo',
  // The parent onepeek process reads these from the build log (or Metro's output).
  report: (name, kind) => {
    if (process.env.ONEPEEK_BUILD_LOG) { try { fs.appendFileSync(process.env.ONEPEEK_BUILD_LOG, `!${kind}\t${name}\n`); return; } catch {} }
    if (kind === 'stub') process.stdout.write(`\n[onepeek] auto-stub ${name}\n`);
  },
});

// Report each file as Metro compiles it (src/transformer.js wraps the transform
// worker; the app's Babel transformer, and Expo's fast path, are left alone).
if (process.env.ONEPEEK_BUILD_LOG) {
  process.env.ONEPEEK_UPSTREAM_WORKER = require.resolve(config.transformerPath || 'metro-transform-worker', { paths: [projectRoot] });
  config.transformerPath = require.resolve('./transformer');
  config.cacheVersion = require('./transform-version')(config.cacheVersion);
}

module.exports = config;
