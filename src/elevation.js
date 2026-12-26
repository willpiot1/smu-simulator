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

// Lossless local coordinates in centimetres, relative to the first eave.
export function unpackRoofs(data) {
  if (!data.packed) return data;
  const bytes=inflateSync(decode(data.packed));
  delete data.packed;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let pos=0;
  while(pos<bytes.length){
    const key=view.getUint16(pos,true), size=bytes[pos+2]*3, count=view.getUint16(pos+3,true);
    const x=view.getInt32(pos+5,true), y=view.getInt32(pos+9,true);
    pos+=13;
    const v=new Array(size);
    for(let i=0;i<size;i++,pos+=2)
      v[i]=(view.getInt16(pos,true)+(i%3===0?x:i%3===1?y:0))/100;
    data[key]={v,tri:Array.from(bytes.subarray(pos,pos+count))};
    pos+=count;
  }
  return data;
}
