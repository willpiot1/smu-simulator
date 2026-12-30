import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

// These requests normally wait for Three and the main bundle to execute.
// Preload the exact Vite URLs, with the same credentials as the game.
const phone = f => f.originalFileNames?.some(path => path.includes('/assets/lite/'));
export function phoneBuild() {
  return {
    name: 'phone-build',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const tags = [];
        for (const file of Object.keys(bundle)) {
          const attrs = { href: './' + file };
          if (/\/(world|people|horses)-.*\.bin$/.test(file)) {
            Object.assign(attrs, { rel: 'preload', as: 'fetch', crossorigin: '' });
          } else if (/\/portraits-.*\.webp$/.test(file)) {
            Object.assign(attrs, { rel: 'preload', as: 'image', crossorigin: '' });
          } else if (/\/campus-aerial-.*\.webp$/.test(file)) {
            // CSS background. Match its no-CORS request.
            Object.assign(attrs, { rel:'preload', as:'image', fetchpriority:'high' });
          } else if (phone(bundle[file]) && bundle[file].source.length >= 60000) {
            // Overlap the larger phone textures with parsing the scripts.
            // These must not compete with code, or load on desktop.
            Object.assign(attrs, { rel:'preload', as:'image', crossorigin:'',
              media:'(pointer: coarse)', fetchpriority:'low' });
          } else continue;
          tags.push({ tag: 'link', attrs, injectTo: 'head' });
        }
        return { html, tags };
      },
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        // Match lite.js pick(): don't download a second desktop copy of each
        // image. Rollup records the original names before adding content hashes.
        const files = Object.values(bundle).filter(f => f.fileName.startsWith('assets/'));
        // Cache procedural interiors only after a visit, including their shared kit.
        const lazy = files.filter(f => f.type === 'chunk' &&
          f.moduleIds.some(id => id.includes('/src/interiors/')) && !f.isEntry);
        const small = new Set(files.filter(phone).flatMap(f => f.originalFileNames.map(p => basename(p))));
        const assets = files.filter(f => !lazy.includes(f)).filter(f => phone(f) || !f.originalFileNames?.some(p => small.has(basename(p))))
          .map(f => f.fileName).sort();
        const worker = readFileSync(new URL('./phone_worker.js', import.meta.url), 'utf8');
        const version = createHash('sha256').update(bundle['index.html'].source).update(worker)
          .update(JSON.stringify(assets)).digest('hex').slice(0, 16);
        const source = `const version = '${version}', files = ${JSON.stringify(assets)}, optional = ${JSON.stringify(lazy.map(f=>f.fileName))};\n${worker}`;
        this.emitFile({ type: 'asset', fileName: 'phone-worker.js', source });
      },
    },
  };
}
