import { deflateSync, inflateSync } from 'three/examples/jsm/libs/fflate.module.js';

export function drop() { this.array = null; }

// A large fraction of the static campus hasn't reached the GPU when play
// begins. Keep those streams lossless and compressed until their first upload.
// The renderer already has bounds, counts and formats for visibility tests.
function deferUpload(attribute, bytes, Type, length) {
  Object.defineProperty(attribute, 'array', {
    configurable: true, enumerable: true,
    get() {
      const array = new Type(length);
      inflateSync(bytes, {out: new Uint8Array(array.buffer)});
      Object.defineProperty(this, 'array', {value: array, writable: true});
      return array;
    }
  });
}

export function compactUnseen(scene) {
  const visited = new Set();
  function pack(a) {
    if (!a || a.onUploadCallback !== drop || visited.has(a)) return;
    visited.add(a);
    const v = a.array;
    if (!v || v.byteLength < 8192) return;
    const packed = deflateSync(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), {level: 1});
    if (packed.length < v.byteLength * .85) deferUpload(a, packed, v.constructor, v.length);
  }
  scene.traverse(({geometry:g}) => {
    if (!g) return;
    for (const attribute of Object.values(g.attributes)) pack(attribute);
    pack(g.index);
  });
}
