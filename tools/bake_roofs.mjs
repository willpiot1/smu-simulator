// Bake hip roofs: node tools/bake_roofs.mjs  (needs `npm run dev` on port 5179 and Google Chrome)
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = process.env.PORT || 5179;
const html = execFileSync(chrome, ['--headless=new', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'bake-'))}`, '--virtual-time-budget=120000',
  '--dump-dom', `http://localhost:${port}/tools/bake-roofs.html`], { maxBuffer: 1 << 30, timeout: 300000 }).toString();
const m = html.match(/<pre id="out">([\s\S]*?)<\/pre>/);
if (!m || m[1] === 'pending') throw new Error('bake page did not finish');
const json = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const out = JSON.parse(json);
writeFileSync(join(root, 'src/data/roofs.json'), JSON.stringify(out.roofs));
console.log(`baked ${out.ok} roofs (${out.fail} failed) -> src/data/roofs.json`);
