/**
 * Which backends the app talks to, read from package.json and the source.
 * Nothing is contacted. It decides how each one behaves in the offline file:
 *
 *   http     the SDK talks HTTPS (Supabase, AWS Amplify, GraphQL, REST, axios…):
 *            `onepeek record` saves the answers, the HTML replays them offline
 *   firebase Firestore / Auth: onepeek's own adapters record and replay them
 *   live     a socket kept open (Socket.io, Pusher, realtime): no socket in the
 *            offline file; the screen shows its recorded state
 *   device   storage on the phone (AsyncStorage, MMKV, SQLite…): browser storage,
 *            restored from the recording
 *   server   database drivers (MySQL, Postgres, MongoDB, Redis, Prisma…) cannot run
 *            inside a phone app: the app reaches them through an API, and that
 *            API is what gets recorded
 */
const fs = require('fs');
const path = require('path');

const KNOWN = [
  // [package or prefix, label, kind]
  ['@supabase/supabase-js', 'Supabase', 'http'],
  ['@supabase/', 'Supabase', 'http'],
  ['firebase', 'Firebase', 'firebase'],
  ['@react-native-firebase/', 'Firebase (native)', 'firebase'],
  ['aws-amplify', 'AWS Amplify', 'http'],
  ['@aws-amplify/', 'AWS Amplify', 'http'],
  ['@aws-sdk/', 'AWS SDK', 'http'],
  ['aws-sdk', 'AWS SDK', 'http'],
  ['@apollo/client', 'GraphQL (Apollo)', 'http'],
  ['urql', 'GraphQL (urql)', 'http'],
  ['graphql-request', 'GraphQL', 'http'],
  ['relay-runtime', 'GraphQL (Relay)', 'http'],
  ['axios', 'REST (axios)', 'http'],
  ['ky', 'REST (ky)', 'http'],
  ['@tanstack/react-query', 'React Query', 'http'],
  ['swr', 'SWR', 'http'],
  ['appwrite', 'Appwrite', 'http'],
  ['react-native-appwrite', 'Appwrite', 'http'],
  ['pocketbase', 'PocketBase', 'http'],
  ['parse', 'Parse', 'http'],
  ['@clerk/', 'Clerk', 'http'],
  ['@auth0/', 'Auth0', 'http'],
  ['react-native-auth0', 'Auth0', 'http'],
  ['convex', 'Convex', 'live'],
  ['@instantdb/', 'InstantDB', 'live'],
  ['socket.io-client', 'Socket.io', 'live'],
  ['pusher-js', 'Pusher', 'live'],
  ['@pusher/', 'Pusher', 'live'],
  ['ably', 'Ably', 'live'],
  ['mqtt', 'MQTT', 'live'],
  ['graphql-ws', 'GraphQL subscriptions', 'live'],
  ['@react-native-async-storage/async-storage', 'AsyncStorage', 'device'],
  ['react-native-mmkv', 'MMKV', 'device'],
  ['expo-sqlite', 'SQLite', 'device'],
  ['@op-engineering/op-sqlite', 'SQLite', 'device'],
  ['react-native-sqlite-storage', 'SQLite', 'device'],
  ['realm', 'Realm', 'device'],
  ['@nozbe/watermelondb', 'WatermelonDB', 'device'],
  ['expo-secure-store', 'SecureStore', 'device'],
  ['mysql', 'MySQL driver', 'server'],
  ['mysql2', 'MySQL driver', 'server'],
  ['pg', 'Postgres driver', 'server'],
  ['postgres', 'Postgres driver', 'server'],
  ['mongoose', 'Mongoose', 'server'],
  ['mongodb', 'MongoDB driver', 'server'],
  ['redis', 'Redis', 'server'],
  ['ioredis', 'Redis', 'server'],
  ['@prisma/client', 'Prisma', 'server'],
  ['drizzle-orm', 'Drizzle', 'server'],
  ['sequelize', 'Sequelize', 'server'],
  ['typeorm', 'TypeORM', 'server'],
  ['knex', 'Knex', 'server'],
];

const IGNORE_HOSTS = /(^|\.)(w3\.org|reactnative\.dev|reactjs\.org|react\.dev|expo\.dev|expo\.io|github\.com|githubusercontent\.com|googleapis\.com\/css|fonts\.g|schema\.org|example\.(com|org)|localhost|127\.0\.0\.1|apple\.com|google\.com|youtube\.com|play\.google|apps\.apple|npmjs|mozilla\.org|microsoft\.com|twitter\.com|x\.com|instagram\.com|facebook\.com|linkedin\.com|wa\.me|whatsapp\.com|t\.me)$/i;

function detectBackends(root, pg) {
  let pkg = {};
  try { pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch {}
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  const found = new Map(); // label → { label, kind, via }
  for (const d of deps) {
    const hit = KNOWN.find(([k]) => (k.endsWith('/') ? d.startsWith(k) : d === k));
    if (hit && !found.has(hit[1])) found.set(hit[1], { label: hit[1], kind: hit[2], via: d });
  }
  // The app's own code: plain fetch / WebSocket, and the hosts it calls.
  const hosts = new Map();
  let usesFetch = false, usesSocket = false;
  for (const n of (pg && pg.nodes && pg.nodes.values()) || []) {
    let src;
    try { src = fs.readFileSync(n.abs, 'utf8'); } catch { continue; }
    if (/\bfetch\s*\(/.test(src)) usesFetch = true;
    if (/new\s+WebSocket\s*\(/.test(src)) usesSocket = true;
    for (const m of src.matchAll(/['"`](https?|wss?):\/\/([a-z0-9.-]+\.[a-z]{2,})(?::\d+)?[^'"`\s]*/gi)) {
      const host = m[2].toLowerCase();
      if (IGNORE_HOSTS.test(host) || /\.(png|jpe?g|gif|svg|webp|mp3|mp4|ttf|otf|woff2?)$/i.test(m[0].slice(1, -1))) continue;
      hosts.set(host, (hosts.get(host) || 0) + 1);
    }
  }
  if (usesFetch && ![...found.values()].some((f) => f.kind === 'http')) found.set('REST (fetch)', { label: 'REST (fetch)', kind: 'http', via: 'fetch()' });
  if (usesSocket) found.set('WebSocket', { label: 'WebSocket', kind: 'live', via: 'new WebSocket' });
  // Supabase's realtime is a socket on top of HTTP.
  return {
    list: [...found.values()],
    hosts: [...hosts.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h).slice(0, 6),
  };
}

const HOW = {
  http: 'recorded, then replayed offline',
  firebase: 'recorded by onepeek’s Firebase adapter, replayed offline',
  live: 'live connection: not opened offline, screens show recorded data',
  device: 'phone storage → browser storage, restored from the recording',
  server: 'server-side library: runs on your server, its API is what gets recorded',
};

function describeBackends(b) {
  const lines = [];
  const byKind = {};
  for (const f of b.list) (byKind[f.kind] = byKind[f.kind] || []).push(f.label);
  for (const kind of ['http', 'firebase', 'live', 'device', 'server']) {
    if (byKind[kind]) lines.push({ kind, names: [...new Set(byKind[kind])], how: HOW[kind] });
  }
  return lines;
}

module.exports = { detectBackends, describeBackends };

if (require.main === module) {
  const { scan } = require('./scan');
  const { projectGraph } = require('./project-graph');
  const root = process.argv[2] || '.';
  const b = detectBackends(root, projectGraph(root, scan(root)));
  console.log(describeBackends(b), b.hosts);
}
