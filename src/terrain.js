import T from './data/terrain.json';

// USGS 3DEP bare-earth elevation (tools/build_terrain.py): metres relative to the ground at Dallas Hall.
// Convert the little-endian centimetres directly. Array.from on the decoded
// string builds a large temporary sequence on memory-constrained phones.
function decodeHeights(encoded) {
  const raw = atob(encoded);
  const heights = new Float32Array(raw.length / 2);
  for (let i = 0; i < heights.length; i++) {
    const cm = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
    heights[i] = (cm >= 0x8000 ? cm - 0x10000 : cm) / 100;
  }
  return heights;
}
const H = decodeHeights(T.cm);
const { x0, z0, step, nx, nz } = T;

/** Bilinear terrain height at (x, z). Outside the grid the edge value is extended. */
export function terrainHeight(x, z) {
  let fx = (x - x0) / step, fz = (z - z0) / step;
  fx = Math.max(0, Math.min(nx - 1.001, fx));
  fz = Math.max(0, Math.min(nz - 1.001, fz));
  const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  const i = iz * nx + ix;
  const a = H[i], b = H[i + 1], c = H[i + nx], d = H[i + nx + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

/** Min / max / mean of the terrain under a footprint (vertices plus samples along edges and the centre). */
export function terrainUnder(pts) {
  let mn = Infinity, mx = -Infinity, sum = 0, n = 0;
  const add = (x, z) => { const h = terrainHeight(x, z); mn = Math.min(mn, h); mx = Math.max(mx, h); sum += h; n++; };
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
    const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(L / 4));
    for (let s = 0; s < k; s++) add(ax + ((bx - ax) * s) / k, az + ((bz - az) * s) / k);
  }
  return { min: mn, max: mx, mean: sum / n };
}

/** Flatten the terrain inside a polygon to height h (feathered over `feather` metres outside). */
export function flattenTerrain(pts, h, feather = 9, inside) {
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  for (const [x, z] of pts) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
  const i0 = Math.max(0, Math.floor((minx - feather - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((maxx + feather - x0) / step));
  const j0 = Math.max(0, Math.floor((minz - feather - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((maxz + feather - z0) / step));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    if (inside(x, z)) { H[j * nx + i] = h; continue; }
    // distance to polygon edge for the feather
    let d = Infinity;
    for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
      const [ax, az] = pts[b], [bx, bz] = pts[a];
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      d = Math.min(d, Math.hypot(ax + ex * t - x, az + ez * t - z));
    }
    if (d < feather) { const w = 1 - d / feather; const k = j * nx + i; H[k] = H[k] * (1 - w * w) + h * w * w; }
  }
}

export const TERRAIN_BOUNDS = { x0, z0, x1: x0 + (nx - 1) * step, z1: z0 + (nz - 1) * step, ref: T.ref };
