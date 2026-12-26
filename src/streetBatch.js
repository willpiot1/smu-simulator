import * as T from 'three';
import { terrainHeight } from './terrain.js';
import { applyLamplight } from './nightlight.js';
import { slim } from './lite.js';

const colors=new Map();
function pigment(c) {
  if(!colors.has(c))colors.set(c,new T.Color('#'+c));
  return colors.get(c);
}

// Unit local coordinates: +x to the viewer's right, +z towards the viewer.
// One opaque indexed draw per block includes all finishes.
export class Block {
  pos=[]; uv=[]; colour=[]; index=[]; finish=[];
  quad(a,b,c,d,tint,kind=0,u=0,v=0,w=1,h=1) {
    const n=this.finish.length, {r,g,b:blue}=pigment(tint);
    this.pos.push(...a,...b,...c,...d);
    this.index.push(n,n+1,n+2,n+2,n+3,n);
    this.finish.push(kind,kind,kind,kind);
    this.colour.push(r,g,blue,r,g,blue,r,g,blue,r,g,blue);
    this.uv.push(u,v,u+w,v,u+w,v+h,u,v+h);
  }
  mesh(material) {
    const g=new T.BufferGeometry();
    g.setIndex(this.index);
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new T.Uint8BufferAttribute(this.colour.map(x=>Math.round(x*255)),3,true));
    g.setAttribute('finish',new T.Uint8BufferAttribute(this.finish,1));
    g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    applyLamplight(mesh,terrainHeight(-14,34));
    slim(mesh);
    return mesh;
  }
}
