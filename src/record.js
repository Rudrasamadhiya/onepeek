/**
 * `onepeek record`: serve the browser build on localhost with recording on.
 * You sign in with a demo account and tap through the app; the responses it
 * gets are saved to .onepeek/recording.json and the HTML is rebuilt with them.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { TYPES } = require('./serve');
const log = require('./log');

async function record(opts, { prepare, finish }) {
  opts.recording = true;
  const ctx = await prepare(opts); // { root, outDir, graph, name, expo }
  const recFile = path.resolve(ctx.root, '.onepeek/recording.json');
  // Expo's server output puts the web files in client/ and writes no index.html.
  let webDir = ctx.outDir;
  if (!fs.existsSync(path.join(webDir, 'index.html')) && fs.existsSync(path.join(webDir, 'client', '_expo'))) webDir = path.join(webDir, 'client');
  const indexHtml = fs.existsSync(path.join(webDir, 'index.html')) ? fs.readFileSync(path.join(webDir, 'index.html'), 'utf8') : require('./pack').synthIndex(webDir);
  const inject = `<script>window.__onepeekBoot={mode:'record'}</script><script src="/__onepeek/net.js"></script><script src="/__onepeek/recorder.js"></script>`;
  const page = indexHtml.replace(/<script/i, inject + '<script');
  const rt = (f) => fs.readFileSync(path.join(__dirname, 'runtime', f));

  const writeRec = (body) => {
    fs.mkdirSync(path.dirname(recFile), { recursive: true });
    fs.writeFileSync(recFile, body);
    const ig = path.join(path.dirname(recFile), '.gitignore');
    if (!fs.existsSync(ig)) fs.writeFileSync(ig, '# recorded app data: may contain personal data\nrecording.json\n');
  };

  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (req.method === 'POST' && url.startsWith('/__onepeek/')) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        try {
          writeRec(body);
          const j = JSON.parse(body);
          log.ok(`Recording saved: ${j.net.length} API responses, ${Object.keys((j.firestore && j.firestore.docs) || {}).length} Firestore docs, ${j.paths.length} screens visited`);
          let file = null;
          if (url === '/__onepeek/save') file = path.basename(finish(ctx, opts).outFile);
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ ok: true, file }));
        } catch (e) { res.writeHead(500); res.end(String(e.message || e)); }
      });
      return;
    }
    if (url === '/__onepeek/net.js' || url === '/__onepeek/recorder.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end(rt(path.basename(url)));
    }
    let file = path.join(webDir, url);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory() || url === '/' || url === '/index.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(page);
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  // 8099, or the next free port if another onepeek (or anything else) holds it.
  let port = Number(opts.port || 8099);
  for (let tries = 0; ; tries++) {
    const err = await new Promise((r) => { server.once('error', r); server.listen(port, 'localhost', () => { server.removeListener('error', r); r(null); }); });
    if (!err) break;
    if (err.code !== 'EADDRINUSE' || tries > 20 || opts.port) throw new Error(err.code === 'EADDRINUSE' ? `Port ${port} is in use. Close the other program or pass --port <number>.` : err.message);
    port++;
  }
  // Same origin every time, so the browser keeps your demo sign-in between runs.
  console.log(`
  ${log.bold('Recording.')} Open ${log.cyan(`http://localhost:${port}`)} in your browser (Chrome works best):

    1. Sign in with a ${log.bold('demo account')}. Everything you see goes into the file you share.
    2. Open the screens you want people to see, especially the ones with data.
    3. Click ${log.bold('Save & build')} at the bottom of the page.

  Press Ctrl+C here when you're done.
`);
  void os;
  return new Promise(() => {});
}

module.exports = { record };
