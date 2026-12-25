// Both packed meshes start with a length-prefixed JSON directory. Each
// attribute starts at a 4-byte boundary. Keep padding and all LODs intact.
export function meshLayout(bytes, visit) {
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4+headerLength)));
  const base = (headerLength+7) & ~3;
  for (const part of header.pieces || header) {
    let start = base + part.o;
    const field = (width, lanes, count) => {
      const end = start + width*lanes*count;
      if (end > bytes.length) throw new Error('Incomplete model data');
      visit(bytes.subarray(start,end), width, lanes, count);
      start = (end+3) & ~3;
    };
    field(2,3,part.v); // XYZ positions
    field(1,3,part.v); // normals
    start = (start+part.v+3) & ~3; // material IDs
    if (header.pieces) field(2,2,part.v); // UVs
    start += 8*part.v; // bone indices and weights
    for (const count of part.i) field(2,3,count/3);
  }
}

// The compressor stores signed steps in component order, then separates
// high and low bytes. Undo the predictor in place using one scratch slice.
export function restoreMesh(buffer) {
  const bytes = new Uint8Array(buffer);
  let scratch = new Uint8Array(0);
  meshLayout(bytes, (field,width,lanes,count) => {
    if (scratch.length < field.length) scratch = new Uint8Array(field.length);
    scratch.set(field);
    const half = lanes*count;
    const out = width===2 ? new Uint16Array(buffer,field.byteOffset,half) : field;
    for (let k=0;k<lanes;k++) {
      let prev=0;
      for (let i=0,j=k*count;i<count;i++,j++) {
        const delta = width===2 ? scratch[j] | (scratch[j+half]<<8) : scratch[j];
        prev += (delta>>>1) ^ -(delta&1);
        out[i*lanes+k] = prev;
      }
    }
  });
  return buffer;
}
