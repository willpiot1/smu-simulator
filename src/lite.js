import { drop } from './staticBuffers.js';
import RoadWorker from './roadWorker.js?worker&inline';
import { weld } from './weld.js';
import * as THREE from 'three';

// Phones and tablets give a web page a hard memory limit (Safari reloads the page past it, then gives up with
// "a problem repeatedly occurred"). Everything here keeps a touch device well under it. Static geometry packing is shared with desktop.
export const LITE = matchMedia('(pointer: coarse)').matches;
/** Set by gamepad.js while a controller is in use. */
export const hands = { pad: false };
/** Instructions worded for a keyboard, for thumbs, or for a controller. */
export const say = (keys, touch, pad) => (hands.pad && pad !== undefined ? pad : LITE ? touch : keys);

/** The previous visit in this tab died without closing: come back with less on screen rather than crash again. */
const RUN = 'smusim.run';
export const RECOVERING = (() => { try { const v = LITE && sessionStorage.getItem(RUN) === '1'; if (LITE) sessionStorage.setItem(RUN, '1'); return v; } catch { return false; } })();
if (LITE) {
  const mark = (v) => { try { sessionStorage.setItem(RUN, v); } catch { /* private mode */ } };
  addEventListener('pagehide', () => mark('0')); addEventListener('pageshow', (e) => { if (e.persisted) mark('1'); });
  document.addEventListener('visibilitychange', () => mark(document.hidden ? '0' : '1')); // a background tab being dropped is not a crash
}

const small = import.meta.glob('./assets/lite/*.webp', { eager: true, query: '?url', import: 'default' });
/** Half-size copy of a texture on touch devices (tools/make_lite_textures.py). */
export const COMPACT = LITE || (() => {
  try { return JSON.parse(localStorage.getItem('smusim.settings'))?.quality === 'low'; }
  catch { return false; }
})();
export const pick = (file, url) => (COMPACT && small[`./assets/lite/${file}.webp`]) || url;

function useIndex(g, result) {
  if (!result) return;
  for (const [name, array] of Object.entries(result.output)) {
    const { itemSize, normalized } = g.attributes[name];
    g.setAttribute(name, new THREE.BufferAttribute(array, itemSize, normalized));
  }
  g.setIndex(new THREE.BufferAttribute(result.index, 1));
}

function packNormals(g) {
  const normal = g.attributes.normal;
  if (!(normal?.array instanceof Float32Array)) return;
  const b = new Int8Array(normal.count * 4);
  for (let i = 0; i < normal.count; i++) {
    for (let k = 0; k < 3; k++) b[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, normal.array[i * 3 + k])) * 127);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(b, 4, true));
}

// Process large road meshes while the main thread is building architecture.
// Keep the source usable for collisions and for the serial fallback in slim
// when a browser denies workers. Only the compact results change ownership.
export function packRoads(root) {
  if (typeof Worker === 'undefined' || navigator.hardwareConcurrency < 4) return;
  const pending = root.children.filter(o => o.userData.roadBatch &&
    o.geometry.attributes.position.count > 30000).map(o => o.geometry);
  if (!pending.length) return;
  return new Promise(resolve => {
    let worker;
    const finish = () => { clearTimeout(timer); worker?.terminate(); resolve(); };
    const timer = setTimeout(finish, 8000);
    try {
      worker = new RoadWorker();
      worker.onerror = e => { e.preventDefault(); finish(); };
      worker.onmessageerror = finish;
      worker.onmessage = ({ data }) => {
        useIndex(pending.shift(), data);
        if (!pending.length) finish();
      };
      for (const g of pending) {
        packNormals(g);
        const attributes = {};
        for (const [k, a] of Object.entries(g.attributes)) attributes[k] = { array: a.array, itemSize: a.itemSize };
        worker.postMessage(attributes);
      }
    } catch { finish(); }
  });
}

const done = new WeakSet();
/** Pack still geometry small, and let go of the page's own copy of geometry and pictures once the graphics chip has them. */
export function slim(root) {
  const seen = new Map();
  root.traverse((o) => {
    const g = o.geometry;
    if (o.isMesh && g?.attributes.position && !g.userData.live && !done.has(g)) {
      done.add(g);
      const A = Object.values(g.attributes);
      if (!A.some((a) => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage) && !Object.keys(g.morphAttributes).length) {
        g.boundingSphere || g.computeBoundingSphere(); g.boundingBox || g.computeBoundingBox();
        packNormals(g);
        if (!g.index && !g.groups.length && g.drawRange.count === Infinity && g.attributes.position.count > 600) useIndex(g, weld(g.attributes));
        for (const a of [...Object.values(g.attributes), g.index]) a?.onUpload(drop);
      }
    }
    for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isCanvasTexture) seen.set(m[k], m[k].source);
  });
  for (const [t] of seen) {
    const c = t.image; if (done.has(t) || t.userData.draw || !c?.width) continue;
    done.add(t);
    if (COMPACT && c.width * c.height > 300000) { // half size is plenty at phone resolution
      const s = document.createElement('canvas'); s.width = c.width >> 1; s.height = c.height >> 1; const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height);
      t.source.data = s; c.width = c.height = 0;
    }
    release(t);
  }
}
/** Free a picture's pixels after its upload; only its size is remembered. */
export function release(t) {
  t.onUpdate = () => { const i = t.source.data; if (!i || !i.width || i.freed) return; t.source.data = { width: i.width, height: i.height, freed: true }; i.close?.(); if (i instanceof HTMLCanvasElement) i.width = i.height = 0; };
  return t;
}
