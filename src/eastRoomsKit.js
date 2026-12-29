// One local light field per visited storey. The field comes from the same
// boxes as the furniture and walls, including those in the diagonal wings.
import * as T from 'three';
import { kit } from './hallKit.js';

import { material } from './eastLight.js';
import { displays } from './eastDisplays.js';

export const flightX=-5.65, run=8.4, half=1.19;
export const sides=[-1,1], pi=Math.PI;
export const plaster=0xeee5d6, ivory=0xfff8eb, oak=0xb87d44, cherry=0x722e20,
  steel=0x414145, brass=0xb38c55, ink=0x22242d, blue=0x1c3858, wine=0x8c2433,
  light=new T.Color(4,3.63,2.88), daylight=new T.Color(2.6,3.3,3.9);

const unit=new T.BoxGeometry();
export function roomKit(scene,hall,i,H){
  const {mat,stamp,pool}=material(hall.blanton,i,H);
  const base=kit(scene,hall.levels[i],hall.name+' '+i,mat,hall.x,hall.z);
  base.root.rotation.y=hall.yaw;
  const walls=[],zones=[],seats=[],panels=[],glass=[];
  // Stream rectangular details directly into indexed batches. Avoid creating
  // and transforming a separate Three geometry for each chair leg or spindle.
  let count=0,curves=0;
  const sections=[];
  function section(name,build){
    function drain(){
      flush();
      if(curves){base.batch();curves=0;}
    }
    drain();
    const first=base.root.children.length;
    build();
    drain();
    sections.push({name,meshes:base.root.children.slice(first)});
  }
  const pos=new Float32Array(512*72),nor=pos.slice(),rgb=pos.slice(),indices=new Uint16Array(512*36);
  const color=new T.Color();
  for(let k=0;k<indices.length;k++)indices[k]=unit.index.array[k%36]+24*Math.floor(k/36);
  function flush(){
    if(!count)return;
    const g=new T.BufferGeometry();
    for(const [n,v] of [['position',pos],['normal',nor],['color',rgb]])
      g.setAttribute(n,new T.BufferAttribute(v.slice(0,count*72),3));
    g.setIndex(new T.BufferAttribute(indices.slice(0,count*36),1));
    base.root.add(new T.Mesh(g,mat));count=0;
  }
  function frame(X,Z,A){
    const C=Math.cos(A),S=Math.sin(A);
    function part(x,z,a=0){return frame(X+x*C+z*S,Z+z*C-x*S,A+a);}
    function zone(name,x,z,w,d){
      zones.push((u,v)=>Math.abs((u-X)*C-(v-Z)*S-x)<w/2&&Math.abs((u-X)*S+(v-Z)*C-z)<d/2?name:null);
    }
    function seat(pose){
      const [x,z]=hall.at(X,Z);
      seats.push({x,z,y:hall.levels[i],yaw:hall.yaw+A,pose});
    }
    function block(w,d,x,z,low=false){
      if(low)stamp(X+x*C+z*S,.44,Z+z*C-x*S,w,.62,d,C,S);
      walls.push({x:X+x*C+z*S,z:Z+z*C-x*S,w:w/2,d:d/2,c:C,s:S,bound:Math.hypot(w,d)/2,low});
    }
    function box(t,w,h,d,u,y,v){
      if(!Number.isFinite(w+h+d+u+y+v+X+Z+A))throw Error([w,h,d,u,y,v,X,Z,A].join());
      const x=X+u*C+v*S,z=Z+v*C-u*S;
      const p=unit.attributes.position.array,n=unit.attributes.normal.array;
      color.set(t);
      stamp(x,y,z,w,h,d,C,S);
      for(let j=0,k=count*72;j<72;j+=3,k+=3){
        pos[k]=x+p[j]*w*C+p[j+2]*d*S;pos[k+1]=y+p[j+1]*h;pos[k+2]=z+p[j+2]*d*C-p[j]*w*S;
        nor[k]=n[j]*C+n[j+2]*S;nor[k+1]=n[j+1];nor[k+2]=n[j+2]*C-n[j]*S;
        color.toArray(rgb,k);
      }
      if(++count===512)flush();
    }
    function add(t,g){curves++;base.add(t,g.rotateY(A).translate(X,0,Z));}
    function sign(t,x,y,z,w,h,a=0,bg='#48271e'){
      if(!Number.isFinite(x+y+z+w+h+a+X+Z+A))throw Error([t,x,y,z,w,h,a,X,Z,A].join());
      base.sign(t,X+x*C+z*S,y,Z+z*C-x*S,w,h,A+a,{background:bg});
    }
    function panel(title,w,h,y,z){
      const plane=new T.PlaneGeometry(w,h).rotateY(A).translate(X+z*S,y,Z+z*C);
      if(title)panels.push({title,plane});
      else glass.push(plane);
    }
    const seed=Math.abs(Math.round(X*61+Z*31+A*173+i*379));
    const illuminate=(window=false)=>pool(X,Z,C,S,window);
    return {illuminate,seed,box,add,sign,panel,part,seat,zone,block,H,i,hall,flush,section};
  }
  function finish(){
    flush();
    displays(base.root,panels,glass);
    return {walls,zones,seats,H,sections,root:base.finish()};
  }
  return {...frame(0,0,0),finish};
}
