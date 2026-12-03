// Frame sink for the promo-video recorder: node tools/video/sink.mjs <outDir> [port]
// It also serves this folder's .js files (GET /rig.js), so the page can load the rig without Vite reloading it on edits.
// The page POSTs each JPEG frame to http://localhost:<port>/frame?n=<index>; frames land in <outDir>/f00000.jpg ...
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const out = process.argv[2];
const port = Number(process.argv[3] || 5191);
if (!out) { console.error('usage: node tools/video/sink.mjs <outDir> [port]'); process.exit(1); }
mkdirSync(out, { recursive: true });

createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.end(); return; }
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && /^\/[\w.-]+\.js$/.test(url.pathname) && existsSync(join(here, url.pathname))) {
    res.setHeader('Content-Type', 'text/javascript');
    res.setHeader('Cache-Control', 'no-store');
    res.end(readFileSync(join(here, url.pathname)));
    return;
  }
  if (req.method !== 'POST' || url.pathname !== '/frame') { res.statusCode = 404; res.end(); return; }
  const n = Number(url.searchParams.get('n'));
  if (!Number.isInteger(n) || n < 0 || n > 99999) { res.statusCode = 400; res.end(); return; }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    writeFileSync(join(out, `f${String(n).padStart(5, '0')}.jpg`), Buffer.concat(chunks));
    res.end('ok');
  });
}).listen(port, '127.0.0.1', () => console.log(`frame sink on http://127.0.0.1:${port} -> ${out}`));
