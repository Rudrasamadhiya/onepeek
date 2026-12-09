/**
 * Metro keys its cache on the transform worker's file, but Expo (SDK 51+) puts its
 * own "supervising" worker in front of a custom one and keys on that instead, so a
 * changed src/transformer.js would be ignored and old compiled files reused.
 * cacheVersion is part of the key in every Metro and Expo version: put ours in it.
 */
const fs = require('fs');
const crypto = require('crypto');

module.exports = function onepeekCacheVersion(base) {
  let h = '';
  try { h = crypto.createHash('sha1').update(fs.readFileSync(require.resolve('./transformer'))).digest('hex').slice(0, 12); } catch {}
  return `${base || ''}:onepeek-${h}`;
};
