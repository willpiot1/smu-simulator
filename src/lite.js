import * as THREE from 'three';

// Phones and tablets give a web page a hard memory limit (Safari reloads the page past it, then gives up with
// "a problem repeatedly occurred"). Everything here keeps a touch device well under it. Desktops are untouched.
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
export const pick = (file, url) => (LITE && small[`./assets/lite/${file}.webp`]) || url;

/** Join identical corners of a triangle list into an index. */
function weld(g) {
  const A = Object.values(g.attributes), n = A[0].count, S = A.reduce((s, a) => s + a.itemSize, 0);
  const key = new Int32Array(S), f = new Float32Array(key.buffer), size = 1 << Math.ceil(Math.log2(n * 1.5)), table = new Int32Array(size).fill(-1);
  const first = new Uint32Array(n), index = new Uint32Array(n); let m = 0;
  const same = (i, j) => { for (const a of A) { const s = a.itemSize, v = a.array; for (let k = 0; k < s; k++) if (v[i * s + k] !== v[j * s + k]) return false; } return true; };
  for (let i = 0; i < n; i++) {
    let c = 0, h = 17; for (const a of A) for (let k = 0; k < a.itemSize; k++) f[c++] = a.array[i * a.itemSize + k] + 0;
    for (let k = 0; k < S; k++) h = Math.imul(h ^ key[k], 0x9e3779b1) ^ (h >>> 15);
    h ^= h >>> 13; let p = h & (size - 1);
    while (table[p] >= 0 && !same(first[table[p]], i)) p = (p + 1) & (size - 1);
    if (table[p] < 0) { first[m] = i; table[p] = m++; }
    index[i] = table[p];
  }
  if (m > n * 0.8) return;
  for (const [k, a] of Object.entries(g.attributes)) {
    const s = a.itemSize, o = new a.array.constructor(m * s); for (let i = 0; i < m; i++) for (let q = 0; q < s; q++) o[i * s + q] = a.array[first[i] * s + q];
    g.setAttribute(k, new THREE.BufferAttribute(o, s, a.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(m < 65535 ? new Uint16Array(index) : index, 1));
}

const drop = function () { this.array = null; };
const done = new WeakSet();
/** Pack still geometry small, and let go of the page's own copy of geometry and pictures once the graphics chip has them. */
export function slim(root) {
  if (!LITE) return;
  const seen = new Map();
  root.traverse((o) => {
    const g = o.geometry;
    if (o.isMesh && g?.attributes.position && !g.userData.live && !done.has(g)) {
      done.add(g);
      const A = Object.values(g.attributes);
      if (!A.some((a) => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage) && !Object.keys(g.morphAttributes).length) {
        g.boundingSphere || g.computeBoundingSphere(); g.boundingBox || g.computeBoundingBox();
        const N = g.attributes.normal;
        if (N?.array instanceof Float32Array) { const c = N.count, b = new Int8Array(c * 4); for (let i = 0; i < c; i++) for (let k = 0; k < 3; k++) b[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, N.array[i * 3 + k])) * 127); g.setAttribute('normal', new THREE.BufferAttribute(b, 4, true)); }
        if (!g.index && !g.groups.length && g.drawRange.count === Infinity && g.attributes.position.count > 600) weld(g);
        for (const a of [...Object.values(g.attributes), g.index]) a?.onUpload(drop);
      }
    }
    for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isCanvasTexture) seen.set(m[k], m[k].source);
  });
  for (const [t] of seen) {
    const c = t.image; if (done.has(t) || t.userData.draw || !c?.width) continue;
    done.add(t);
    if (c.width * c.height > 300000) { // half size is plenty at phone resolution
      const s = document.createElement('canvas'); s.width = c.width >> 1; s.height = c.height >> 1; const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height);
      t.source.data = s; c.width = c.height = 0;
    }
    release(t);
  }
}
/** Free a picture's pixels after its upload; only its size is remembered. */
export function release(t) {
  if (!LITE) return t;
  t.onUpdate = () => { const i = t.source.data; if (!i || !i.width || i.freed) return; t.source.data = { width: i.width, height: i.height, freed: true }; if (i instanceof HTMLCanvasElement) i.width = i.height = 0; };
  return t;
}
