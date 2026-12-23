// Inline the Vite build (JS + CSS) into one self-contained HTML file that runs
// from a double-click (file://), where browsers refuse to load external module scripts.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
let html = readFileSync(join(dist, 'index.html'), 'utf8');
const assets = readdirSync(join(dist, 'assets'));
for (const f of assets) {
  if (!f.endsWith('.js') && !f.endsWith('.css')) continue;
  const code = readFileSync(join(dist, 'assets', f), 'utf8');
  if (f.endsWith('.js')) {
    const re = new RegExp(`<script type="module" crossorigin src="\\./assets/${f.replace('.', '\\.')}"></script>`);
    if (!re.test(html)) throw new Error('script tag not found for ' + f);
    // </script> inside the bundle would end the tag early
    html = html.replace(re, () => `<script type="module">${code.replace(/<\/script/gi, '<\\/script')}</script>`);
  } else if (f.endsWith('.css')) {
    const re = new RegExp(`<link rel="stylesheet" crossorigin href="\\./assets/${f.replace('.', '\\.')}">`);
    if (!re.test(html)) throw new Error('stylesheet tag not found for ' + f);
    html = html.replace(re, () => `<style>${code}</style>`);
  }
}
// images referenced straight from index.html (the tab icon) aren't inlined by Vite: embed them as data URIs
const mime = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', svg: 'image/svg+xml' };
html = html.replace(/(href|src)="\.\/assets\/([^"]+\.(png|webp|jpg|svg))"/g, (m, attr, f, ext) =>
  `${attr}="data:${mime[ext]};base64,${readFileSync(join(dist, 'assets', f)).toString('base64')}"`);
html = html.replace(/<script>\s*\/\* file-redirect \*\/[\s\S]*?<\/script>/, '');
// Fail the build if Vite changes its markup or starts emitting a separate local dependency.
if (!html.includes('<script type="module">') || !html.includes('<style>') ||
    html.includes('/* file-redirect */') || /(?:src|href)=["'](?:\.\/)?assets\//.test(html) ||
    /url\(["']?(?:\.\/)?assets\//.test(html) || !html.includes('data:application/octet-stream;base64,')) {
  throw new Error('Incomplete standalone bundle. Check the entry script, styles and packed campus assets.');
}
const bytes = Buffer.byteLength(html);
if (bytes > 24 * 1024 ** 2) throw new Error('Standalone HTML exceeds its 24 MiB budget');
const out = join(root, 'SMU Simulator.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(bytes / 1024 / 1024).toFixed(1)} MiB)`);
