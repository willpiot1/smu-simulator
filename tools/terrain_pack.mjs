import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { unpackTerrain } from '../src/elevation.js';

// Store the difference from the left neighbour, then the difference from
// the previous row. Smooth slopes become long runs of tiny residuals.
export function packedTerrain() {
  return {
    name: 'pack-elevations',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('/src/data/terrain.json')) return;
      const grid = JSON.parse(readFileSync(id, 'utf8'));
      const raw = Buffer.from(grid.cm, 'base64');
      const h = new Int16Array(Uint8Array.from(raw).buffer);
      for (let i = h.length - 1; i > 0; i--) if (i % grid.nx) h[i] -= h[i - 1];
      for (let i = h.length - 1; i >= grid.nx; i--) h[i] -= h[i - grid.nx];
      grid.residuals = deflateRawSync(h, { level: 9 }).toString('base64');
      delete grid.cm;
      const restored = unpackTerrain(grid);
      if (!raw.equals(Buffer.from(restored.buffer, restored.byteOffset, restored.byteLength))) {
        throw new Error('Terrain did not round-trip exactly');
      }
      return JSON.stringify(grid);
    },
  };
}
