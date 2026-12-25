/** Join identical corners of a triangle list into an index. */
export function weld(attributes) {
  const A = Object.values(attributes), pos = attributes.position, n = pos.array.length / pos.itemSize;
  const size = 1 << Math.ceil(Math.log2(n * 1.5)), table = new Int32Array(size).fill(-1);
  // Hash position directly. The equality check still compares every attribute
  // (including normals, colours and UV seams) before sharing any corner.
  const bits = new Int32Array(3), point = new Float32Array(bits.buffer);
  const first = new Uint32Array(n), index = new Uint32Array(n); let m = 0;
  const same = (i, j) => { for (const a of A) { const s = a.itemSize, v = a.array; for (let k = 0; k < s; k++) if (v[i * s + k] !== v[j * s + k]) return false; } return true; };
  for (let i = 0; i < n; i++) {
    point[0] = pos.array[i * 3] + 0; point[1] = pos.array[i * 3 + 1] + 0; point[2] = pos.array[i * 3 + 2] + 0;
    let h = 17;
    for (let k = 0; k < 3; k++) h = Math.imul(h ^ bits[k], 0x9e3779b1) ^ (h >>> 15);
    h ^= h >>> 13; let p = h & (size - 1);
    while (table[p] >= 0 && !same(first[table[p]], i)) p = (p + 1) & (size - 1);
    if (table[p] < 0) { first[m] = i; table[p] = m++; }
    index[i] = table[p];
  }
  if (m > n * 0.8) return;
  const output = {};
  for (const [k, a] of Object.entries(attributes)) {
    const s = a.itemSize, o = new a.array.constructor(m * s); for (let i = 0; i < m; i++) for (let q = 0; q < s; q++) o[i * s + q] = a.array[first[i] * s + q];
    output[k] = o;
  }
  return { output, index: m < 65535 ? new Uint16Array(index) : index };
}
