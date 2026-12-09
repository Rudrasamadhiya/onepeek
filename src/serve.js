// Tiny static file server with SPA fallback (used for `onepeek serve` and record mode).
const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.webm': 'audio/webm', '.flac': 'audio/flac', '.lottie': 'application/zip',
};

function serve(dir, port, { onPost, index = 'index.html' } = {}) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (req.method === 'POST' && onPost) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        Promise.resolve(onPost(url, Buffer.concat(chunks).toString('utf8')))
          .then((out) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(out ?? { ok: true })); })
          .catch((e) => { res.writeHead(500); res.end(String(e)); });
      });
      return;
    }
    let file = path.join(dir, url);
    if (!file.startsWith(path.resolve(dir))) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dir, index);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

module.exports = { serve, TYPES };

if (require.main === module) {
  const [dir, port = '4800', index] = process.argv.slice(2);
  serve(path.resolve(dir), Number(port), { index }).then(() => console.log(`serving ${dir} on http://127.0.0.1:${port}`));
}
