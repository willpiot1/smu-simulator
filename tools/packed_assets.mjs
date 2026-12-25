import { gunzipSync, gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { meshLayout, restoreMesh } from '../src/packedLayout.js';

function encodeMesh(input) {
  const original = gunzipSync(input);
  const bytes = Uint8Array.from(original);
  meshLayout(bytes, (field,width,lanes,count) => {
    const data = width===2 ? new Uint16Array(field.slice().buffer) : field.slice();
    const shift=32-8*width;
    for (let k=0;k<lanes;k++) {
      let prev=0;
      for (let i=0,j=k*count;i<count;i++,j++) {
        const value=data[i*lanes+k];
        const step=((value-prev)<<shift)>>shift;
        const delta=(step<<1) ^ (step>>31);
        field[j]=delta;
        if (width===2) field[j+lanes*count]=delta>>>8;
        prev=value;
      }
    }
  });
  const compressed = gzipSync(bytes,{level:9});
  const unpacked = restoreMesh(Uint8Array.from(gunzipSync(compressed)).buffer);
  if (!original.equals(Buffer.from(unpacked))) throw Error('Model round trip failed');
  return compressed;
}

// An ordinary file host may not compress JSON. Send the survey and the
// model data already compressed, with no server-specific configuration.
export function packedAssets(standalone) {
  return {
    name:'packed-assets', apply:'build', enforce:'pre',
    load(id) {
      if (!/\/src\/(assets\/people\/(people|horses)\.bin|data\/world\.json)\?url$/.test(id)) return;
      const path=id.split('?')[0];
      const input=readFileSync(path);
      const world=path.endsWith('.json');
      const data=world ? gzipSync(input,{level:9}) : encodeMesh(input);
      if (standalone) return 'export default "data:application/octet-stream;base64,'+data.toString('base64')+'"';
      const ref=this.emitFile({type:'asset',name:world?'world.bin':basename(path),source:data});
      return 'export default import.meta.ROLLUP_FILE_URL_'+ref;
    }
  };
}
