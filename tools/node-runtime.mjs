// Exercise the real Vite asset imports and Three.js math in Node. No listening
// socket, watcher, graphics context, live weather request or rasterisation.
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { createServer } from 'vite';

export async function loadCampus(...names) {
  const { window, document } = parseHTML(readFileSync('index.html', 'utf8'));
  const storage = new Map();
  Object.assign(globalThis, {
    window, document, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2,
    matchMedia: (query) => ({ matches: query === '(pointer: coarse)' }),
    addEventListener: window.addEventListener.bind(window),
    localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) },
  });
  // Stop signs can still be instanced. Their texture pixels need a real canvas.
  document.createElement('canvas').constructor.prototype.getContext = () => ({
    fillRect() {}, beginPath() {}, lineTo() {}, closePath() {}, stroke() {}, fillText() {},
  });
  const vite = await createServer({
    configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, watch: null, hmr: false },
  });
  const modules = {};
  try {
    for (const name of names) Object.assign(modules, await vite.ssrLoadModule('/src/' + name + '.js'));
  } finally {
    await vite.close();
  }
  return modules;
}
