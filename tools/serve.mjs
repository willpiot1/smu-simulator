// Serve only the compiled game. Prepare both compressed representations
// once at launch, so even a cold Safari visit doesn't wait for compression.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.bin': 'application/octet-stream',
};
const files = new Map();
for (const name of ['index.html', 'phone-worker.js', 'og.jpg', ...readdirSync('dist/assets').map(s => 'assets/'+s)]) {
  const type = types[extname(name)];
  if (!type) continue;
  const body = readFileSync('dist/'+name);
  const variants = { identity: body };
  if (type.startsWith('text/')) {
    variants.br = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } });
    variants.gzip = gzipSync(body);
  }
  files.set('/'+name, { type, variants });
}

createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, {Allow:'GET, HEAD'}).end();
    return;
  }
  const path = req.url.split('?', 1)[0];
  const file = files.get(path === '/' ? '/index.html' : path);
  if (!file) return res.writeHead(404).end();
  const { type, variants } = file;
  const headers = {
    'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  let encoding = 'identity';
  if (variants.br) {
    headers.Vary = 'Accept-Encoding';
    const accepted = (req.headers['accept-encoding'] || '').split(',').map(s => s.trim().toLowerCase());
    for (const option of ['br','gzip']) {
      if (accepted.includes(option)) {
        headers['Content-Encoding'] = encoding = option;
        break;
      }
    }
  }
  const body = variants[encoding];
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body);
}).listen(Number(process.env.PORT || 3000), '0.0.0.0', function () {
  console.log('Serving SMU Simulator on port', this.address().port);
});
