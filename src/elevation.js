import { inflateSync } from 'three/examples/jsm/libs/fflate.module.js';

function decode(data) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data);
  const binary = atob(data), result = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
  return result;
}

// Development uses the raw survey. Both release formats use the same
// lossless grid, unpacked here before any terrain modifications.
export function unpackTerrain({ cm, residuals, nx }) {
  if (!residuals) return new Int16Array(decode(cm).buffer);
  const bytes = inflateSync(decode(residuals));
  const h = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  for (let i = nx; i < h.length; i++) h[i] += h[i - nx];
  for (let i = 1; i < h.length; i++) if (i % nx) h[i] += h[i - 1];
  return h;
}
