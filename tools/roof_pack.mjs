import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { deepStrictEqual } from 'node:assert';
import { ShapeUtils, Vector2 } from 'three';
import { unpackRoofs } from '../src/elevation.js';

// Campus dormers still need the original eave polygons. Houses only need
// indexed triangles. Run the same triangulation here, once per release.
export function packedRoofs() {
  return {
    name:'pack-residential-roofs', apply:'build', enforce:'pre',
    load(id) {
      if (!id.endsWith('/src/data/roofs.json')) return;
      const {buildings}=JSON.parse(readFileSync(id.replace(/roofs.json$/, 'world.json')));
      const data=JSON.parse(readFileSync(id)), parts=[], expected={};
      for (const [key,{v,f}] of Object.entries(data)) {
        if (buildings[key].k!=='house') continue;
        const tri=[];
        for (const poly of f) {
          const points=poly.map(i=>new Vector2(v[3*i],v[3*i+1]));
          for (const [a,b,c] of ShapeUtils.triangulateShape(points,[]))
            tri.push(poly[a],poly[c],poly[b]);
        }
        if(v.length>255*3 || tri.length>65535) continue;
        const cm=v.map(n=>Math.round(n*100));
        const part=Buffer.alloc(13+v.length*2+tri.length);
        part.writeUInt16LE(+key);
        part[2]=v.length/3;
        part.writeUInt16LE(tri.length,3);
        part.writeInt32LE(cm[0],5);
        part.writeInt32LE(cm[1],9);
        for(let i=0;i<v.length;i++)
          part.writeInt16LE(cm[i]-(i%3===2?0:cm[i%3]),13+i*2);
        part.set(tri,13+v.length*2);
        parts.push(part);
        expected[key]={v,tri};
        delete data[key];
      }
      data.packed=deflateRawSync(Buffer.concat(parts),{level:9}).toString('base64');
      deepStrictEqual(unpackRoofs({packed:data.packed}),expected);
      return JSON.stringify(data);
    },
  };
}
