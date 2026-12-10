#!/usr/bin/env node
const log = require('../src/log');

const HELP = `
${log.violet('onepeek')}  your whole app in one HTML file

${log.bold('Usage')}
  npx onepeek [build] [options]     build <app-name>.html from the app in this folder
  npx onepeek record                sign in once with a demo account; real data goes into the file
  npx onepeek map [--json file]     just print the screen / button map
  npx onepeek serve <file.html>     open a built file on http://localhost

${log.bold('Options')}
  --project <dir>     app folder (default: current folder)
  --out <file>        output file (default: <app-name>.html)
  --output <kind>     map: preview + 3D map in one file · app: preview only
                      both: <app>.html (preview) + <app>-map.html (with map)
                      (asked when you don't pass it)
  --start <path>      screen to open first (default: /)
  --name <text>       app name shown in the viewer
  --accent <#hex>     viewer accent color
  --data <file|none>  recording to embed (default: .onepeek/recording.json)
  --record            app signs in and nothing is recorded yet: record first
  --no-record         build with a demo user, don't ask
  --online            let unrecorded requests reach the network
  --stub <module>     treat a native-only module as a no-op (repeatable)
  --no-minify         readable bundle, for debugging
  --clear             clear Metro's cache first
  --verbose           show Metro's output
`;

function parse(argv) {
  const o = { _: [], stub: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2);
    if (k === 'no-minify') o.minify = false;
    else if (k === 'no-record') o.record = false;
    else if (k === 'record') o.record = true;
    else if (k === 'signed-in') o.signedIn = true;
    else if (k === 'all-assets') o.allAssets = true;
    else if (['clear', 'verbose', 'keep', 'help', 'online', 'signed-in', 'all-assets'].includes(k)) o[k] = true;
    else if (k === 'stub') o.stub.push(argv[++i]);
    else o[k.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = argv[++i];
  }
  return o;
}

(async () => {
  const o = parse(process.argv.slice(2));
  const cmd = o._[0] || 'build';
  if (o.help || cmd === 'help') return console.log(HELP);
  try {
    // A Flutter or Android app: say so, and offer the onepeek that builds it.
    if (['build', 'record', 'map'].includes(cmd)) {
      const code = await require('../src/handoff').handoff(cmd, o);
      if (code !== null) process.exit(code);
    }
    if (cmd === 'build') {
      const { build } = require('../src/build');
      o.output = await require('../src/prompt').askOutput(o);
      await build(o);
    } else if (cmd === 'record') {
      const { prepare, finish } = require('../src/build');
      o.output = await require('../src/prompt').askOutput(o);
      await require('../src/record').record(o, { prepare, finish });
    } else if (cmd === 'map') {
      const { scan } = require('../src/scan');
      const { Progress } = require('../src/progress');
      let bar = null, stage = null;
      const g = scan(o.project || '.', {
        onProgress(s, i, n, detail) {
          if (s !== stage) { if (bar) bar.stop(stage === 'Mapping' ? 'Mapped' : 'Found screens'); stage = s; bar = new Progress(s, { total: n, unit: 'files' }); }
          bar.update(i, n, detail);
        },
      });
      if (bar) bar.stop(`Mapped ${g.routes.length} screens`);
      if (o.json) require('fs').writeFileSync(o.json, JSON.stringify(g, null, 2));
      const byId = Object.fromEntries(g.routes.map((r) => [r.id, r]));
      for (const r of g.routes) {
        const outs = g.edges.filter((e) => e.from === r.id && byId[e.to]);
        console.log(`${log.bold(r.name)} ${log.dim(r.path)}`);
        const seen = new Set();
        for (const e of outs) {
          const k = e.to + e.label;
          if (seen.has(k)) continue;
          seen.add(k);
          console.log(`   ${log.dim('├')} ${e.label || log.dim('(action)')} ${log.cyan('→')} ${byId[e.to].name}`);
        }
      }
      console.log(`\n${g.routes.length} screens, ${g.edges.length} connections`);
    } else if (cmd === 'serve') {
      const path = require('path');
      const file = path.resolve(o._[1] || '.');
      const { serve } = require('../src/serve');
      const port = Number(o.port || 4800);
      await serve(path.dirname(file), port, { index: path.basename(file) });
      log.ok(`http://127.0.0.1:${port}/`);
    } else {
      console.log(HELP);
      process.exitCode = 1;
    }
  } catch (e) {
    log.err(e.message || e);
    if (o.verbose && e.stack) console.error(e.stack);
    process.exitCode = 1;
  }
})();
