import { BufferGeometry, BufferAttribute } from 'three';

// Join triangle lists and indexed primitives without expanding boxes,
// columns and mouldings into triangle soup first. Keep vertex attributes
// together so UV seams, normal splits and draw order survive unchanged.
export function mergeParts(parts, names = Object.keys(parts[0].attributes)) {
  let vertices = 0, corners = 0;
  for (const g of parts) {
    vertices += g.attributes.position.count;
    corners += g.index?.count ?? g.attributes.position.count;
  }
  const result = new BufferGeometry();
  for (const name of names) {
    const src = parts[0].attributes[name];
    const values = new src.array.constructor(vertices * src.itemSize);
    let offset = 0;
    for (const g of parts) {
      const attr = g.attributes[name];
      if (!attr || attr.itemSize !== src.itemSize || attr.normalized !== src.normalized ||
          attr.isInterleavedBufferAttribute || attr.array.constructor !== src.array.constructor) {
        throw new Error('Incompatible static geometry attribute: '+name);
      }
      values.set(attr.array, offset);
      offset += attr.array.length;
    }
    result.setAttribute(name, new BufferAttribute(values, src.itemSize, src.normalized));
  }
  if (parts.some(g=>g.index)) {
    const indices = vertices < 65536 ? new Uint16Array(corners) : new Uint32Array(corners);
    let base = 0, offset = 0;
    for (const g of parts) {
      const index = g.index?.array, n = g.attributes.position.count;
      if (index) {
        for (let j=0;j<index.length;j++) indices[offset++] = base+index[j];
      } else {
        for (let j=0;j<n;j++) indices[offset++] = base+j;
      }
      base += n;
    }
    result.setIndex(new BufferAttribute(indices,1));
  }
  return result;
}
