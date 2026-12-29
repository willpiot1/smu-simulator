// Local +z faces the formal entrance. Measurements and inferred parts of
// the plans are listed in docs/blanton-caruth.md.
import * as T from 'three';
import { LITE } from './lite.js';
import { prepareInterior,interiorView } from './eastVisibility.js';
import { buildLevel } from './eastRoomsModel.js';

import { flightX,run,half } from './eastRoomsKit.js';

const pi=Math.PI;
function plan(name,x,z,yaw,levels,depth,doors,pins){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {name,x,z,yaw,levels,depth,doors,pins,blanton:name==='Blanton',
    at:(u,v)=>[x+c*u+s*v,z-s*u+c*v],
    local:(X,Z)=>[c*(X-x)-s*(Z-z),s*(X-x)+c*(Z-z)]};
}
// Door records are [horizontal centre, depth, floor index, outward sign,
// offset to exterior collision face, optionally transverse]. The arcade is recessed below the deck.
const B=20.325,C=Math.hypot(14.5,15.05)/2;
export function installEastRooms(world){
  const trim=interiorView();
  const deck=world.bInfo.find(b=>b.name==='Caruth Hall')?.F ?? -6.736;
  const plans=[
    plan('Blanton',202.075,375.4,pi/2,[-7.08,-3.84,.38,4.6],B,
      [[0,B,1,1,.53],[0,-B,0,-1,.53],[-.175,32.3,0,1,.61,true],[-.175,-32,0,-1,.61,true]],[
        ['Blanton Lobby',1,0,9,pi],['Blanton Overlook',2,3.85,6,pi+.42],
        ['Blanton 110',1,21.35,0,pi],['Blanton Advising',3,0,5,pi],
        ['Blanton Ground Hall',0,0,-11,0]]),
    plan('Caruth',164.15,296.425,Math.atan2(-14.5,-15.05),[-11.02,deck,deck+4.52,deck+9.04],C,
      [[0,C,1,1,.53],[0,-C,1,-1,1.44],[-1.195,-C,0,-1,1.52],[1.195,-C,0,-1,1.52]],[
        ['Caruth Lobby',1,0,6,pi],['Caruth Heritage Lounge',0,0,-6,0],
        ['Deason Innovation Gym',0,-18,-6,pi+.785],['Vester Hughes Auditorium',0,18,-6,pi-.785],
        ['Caruth Operations Research',2,0,6,pi],['Caruth Computer Science',3,0,6,pi]])];
  for(const h of plans){
    h.cache=new Map();
    h.openings=[-1,1].map(s=>{
      const a=h.blanton?10.4:14.96,b=h.blanton?0:-2.99;
      const [x,z]=h.at(a*s,b);
      return new T.Box3(new T.Vector3(x-2.5,h.levels[0],z-2.5),new T.Vector3(x+2.5,h.levels[3]+3,z+2.5));
    });
    for(const [name,i,u,v,a] of h.pins){
      const [x,z]=h.at(u,v);
      world.addZone(name,[[x-.6,z-.6],[x+.6,z-.6],[x+.6,z+.6],[x-.6,z+.6]]);
      Object.assign(world.named[0],{arrival:[x,z,a+h.yaw,h.levels[i]],sub:h.name+' · '+label(h,i)});
    }
  }
  function label(h,i){return !i && h.blanton?'Ground floor':'Floor '+(i+!h.blanton);}
  let hall=null,level=0,flight=null,actor=null;
  const shown=new Set();
  function get(h,i){
    if(!h.cache.has(i)){
      const floor=buildLevel(world.scene,h,i);
      floor.root.visible=false;
      if(LITE)prepareInterior(floor.root);
      // Spread occupants across the foyer and both wings in a stable order.
      floor.seats.sort((a,b)=>Math.hypot(a.x-h.x,a.z-h.z)-Math.hypot(b.x-h.x,b.z-h.z));
      h.cache.set(i,floor);
    }
    return h.cache.get(i);
  }
  function enter(h,i,p){
    hall=h;level=i;actor=p;flight=null;
    p.y=h.levels[i];
    get(h,i);
  }
  function leave(){hall=actor=flight=null;}
  function enterDoor(p){
    for(const h of plans){
      if(Math.abs(p.x-h.x)>26 || Math.abs(p.z-h.z)>34)continue;
      const [a,b]=h.local(p.x,p.z);
      for(const [x,z,i,dir,offset,side] of h.doors){
        const u=side?b:a,v=side?a:b;
        if(Math.abs(p.y-h.levels[i])>.72)continue;
        const d=dir*(v-z)-offset;
        if(Math.abs(u-x)<(i===0 && !h.blanton ? .63 : .91) && d>-.4 && d<0){
          enter(h,i,p);
          [p.x,p.z]=side?h.at(z-dir*.61,u):h.at(u,z-dir*.61);
          return true;
        }
      }
    }
    return false;
  }
  function step(p,r){
    if(!hall && !enterDoor(p))return null;
    const h=hall;
    let [u,v]=h.local(p.x,p.z);
    for(const [x,z,i,dir,offset,side] of h.doors){
      if(level===i && Math.abs((side?v:u)-x)<.99 && dir*((side?u:v)-z)>-.466){
        // Both sides of a threshold use the same walking heading.
        [p.x,p.z]=side?h.at(z+dir*(offset+.25),x):h.at(x,z+dir*(offset+.25));
        leave();return null;
      }
    }
    const last=h.levels.length-1;
    const lane=Math.abs(u-flightX)<half && Math.abs(v)<run/2;
    if(lane && flight===null){
      const base=v>0?level:level-1;
      if(base>=0 && base<last)flight=base;
    }
    if(flight!==null){
      u=T.MathUtils.clamp(u,flightX-half+r,flightX+half-r);
      if(Math.abs(v)>=run/2){level=flight+(v<0?1:0);flight=null;}
    }
    if(flight===null){
      const a=get(h,level).walls;
      for(const w of a){
        const x=u-w.x,z=v-w.z;
        if(Math.abs(x)>w.bound+r || Math.abs(z)>w.bound+r)continue;
        const dx=x*w.c-z*w.s,dz=z*w.c+x*w.s;
        const ax=w.w+r-Math.abs(dx),az=w.d+r-Math.abs(dz);
        if(ax<=0||az<=0)continue;
        const du=ax<az?Math.sign(dx||1)*ax:0,dv=az<=ax?Math.sign(dz||1)*az:0;
        u+=w.c*du+w.s*dv;v+=w.c*dv-w.s*du;
      }
    }
    [p.x,p.z]=h.at(u,v);
    return height(v);
  }
  function height(v){
    if(flight===null)return hall.levels[level];
    return T.MathUtils.lerp(hall.levels[flight],hall.levels[flight+1],T.MathUtils.clamp(.5-v/run,0,1));
  }
  let pending=null;
  const view=new T.Frustum(),projection=new T.Matrix4();
  const api={
    drawMap(g){
      const floor=get(hall,level);
      floor.map??=floorMap(hall,level,floor);
      g.save();g.translate(hall.x,hall.z);g.rotate(-hall.yaw);
      g.drawImage(floor.map,-40,-26,80,52);g.restore();
    },
    get title(){return 'Inside '+hall?.name;},
    get active(){return hall;},
    get seats(){return hall && flight===null?get(hall,level).seats:[];},
    footHeight(x,z){
      if(!hall)return;
      if(flight===null)return hall.levels[level];
      const v=hall.local(x,z)[1];
      const n=T.MathUtils.clamp(Math.floor((.5-v/run)*24),0,23);
      return T.MathUtils.lerp(hall.levels[flight],hall.levels[flight+1],(n+.5)/24);
    },
    get level(){return level;},
    get flight(){return flight;},
    inside:p=>p===actor,
    step,
    spawn(p,y){
      leave();
      if(y==null)return;
      for(const h of plans)for(const [,i,u,v] of h.pins){
        const [x,z]=h.at(u,v);
        if(Math.abs(y-h.levels[i])<.01&&Math.hypot(p.x-x,p.z-z)<.05)return enter(h,i,p);
      }
    },
    area(p){
      if(!hall)return;
      const [x,z]=hall.local(p.x,p.z);
      let room;
      for(const test of get(hall,level).zones)room=test(x,z)||room;
      if(room?.startsWith('106 '))room='Deason Innovation Gym';
      if(room?.startsWith('147 '))room='Vester Hughes';
      if(/^1[0-1]\d$/.test(room))room='Blanton '+room;
      return {name:flight!==null?hall.name+' Stair':room||hall.name+' Hall',
        sub:hall.name+' · '+label(hall,level),kind:'place',major:false};
    },
    stairView(){return flight!==null?1:0;},
    stairDirection(){return -1;},
    get yaw(){return hall.yaw;},
    bodyHeight(p){return height(hall.local(p.x,p.z)[1]);},
    blocksCamera(p){
      const [u,v]=hall.local(p.x,p.z);
      const y=p.y-height(v);
      if(y<.18 || y>get(hall,flight??level).H-.16)return true;
      if(flight!==null)return Math.abs(u-flightX)>half-.14;
      for(const w of get(hall,level).walls){
        if(w.low)continue;
        const x=u-w.x,z=v-w.z;
        if(Math.abs(x*w.c-z*w.s)<w.w+.14 && Math.abs(z*w.c+x*w.s)<w.d+.14)return true;
      }
      return Math.abs(v)>hall.depth-.19 && Math.abs(u)<3;
    },
    update(p,sky,frustum,camera){
      for(const root of shown)root.visible=false;
      shown.clear();
      if(pending){
        // Prepare at most one nearby storey per approach frame.
        const {h,i}=pending;pending=null;
        if(!hall || hall===h)get(h,i);
      }
      if(!hall){
        // Prepare the nearest entrance before the walker reaches the doors.
        for(const h of plans)if(Math.abs(p.x-h.x)<26&&Math.abs(p.z-h.z)<43){
          const [u,v]=h.local(p.x,p.z);
          for(const [x,z,i,,,side] of h.doors)if(Math.abs(p.y-h.levels[i])<1.5&&Math.hypot(x-(side?v:u),z-(side?u:v))<10){
            const next=[i,i+1,i-1].find(j=>h.levels[j]!=null&&!h.cache.has(j));
            if(next!=null)pending={h,i:next};
          }
        }
        return;
      }
      if(!frustum && camera){
        camera.updateMatrixWorld();
        frustum=view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      }
      world.root.visible=sky.rain.visible=false;
      const eye=camera?.position??p;
      const [x,z]=hall.local(eye.x,eye.z);
      const show=i=>{
        const {root,sections}=get(hall,i);
        if(LITE)for(const mesh of root.children)mesh.visible=true;
        for(const {name,meshes} of sections){
          // Adjacent rooms are separated by full depth floor slabs.
          // The gallery and staircase share a view into the neighbouring core.
          const wing=name!==0;
          const nearDoor=hall.blanton?x*name>9:x*name-z>16;
          const draw=!wing || ((i===level||flight===i||flight!==null&&flight+1===i)
            && (nearDoor||!frustum||frustum.intersectsBox(hall.openings[name>0?1:0])));
          for(const mesh of meshes)mesh.visible=draw;
        }
        if(LITE&&camera){
          const adjacent=flight===null&&i!==level;
          const upper=Math.max(level,i);
          trim(root,camera,x,z,adjacent?hall.levels[upper]-.1:null,hall.blanton&&upper===2);
        }
        root.visible=true;shown.add(root);
      };
      show(level);
      if(flight!==null || Math.abs(x)<18){
        if(level>0)show(level-1);
        if(level<3)show(level+1);
      }
      if(hall.blanton && (level===1||level===2) && Math.abs(x)>=18)show(3-level);
    }
  };
  world.eastRooms=api;
}

// Draw the same collision rectangles used by the walker once per level.
// The view rotates with the normal HUD so up is always the camera heading.
function floorMap(h,i,floor){
  const canvas=document.createElement('canvas');
  canvas.width=800;canvas.height=520;
  const g=canvas.getContext('2d');
  g.setTransform(10,0,0,10,400,260);
  g.fillStyle='#516369';
  if(h.blanton){
    g.fillRect(-32,-11.46,64.3,22.92);
    g.fillRect(-10.4,-B,20.8,B*2);
    if(i===2){
      g.fillStyle='#25393e';
      g.beginPath();g.ellipse(0,0,2.78,3.6,0,0,2*pi);g.fill();
    }
  }else{
    g.beginPath();g.moveTo(-16.54,C);g.lineTo(16.54,C);
    for(const [x,z] of [[22.42,4.48],[36.97,-10.06],[22.05,-25],[7.5,-C],[-7.5,-C],[-20.67,-23.62],[-35.59,-8.7],[-22.42,4.48]])g.lineTo(x,z);
    g.closePath();g.fill();
  }
  for(const w of floor.walls){
    g.setTransform(10*w.c,-10*w.s,10*w.s,10*w.c,400+w.x*10,260+w.z*10);
    g.fillStyle=w.low?'#36494f':'#efdec3';
    const a=Math.max(.17,w.w),b=Math.max(.17,w.d);
    g.fillRect(-a,-b,2*a,2*b);
  }
  g.setTransform(10,0,0,10,400,260);
  g.fillStyle='#ffd471';
  for(let j=0;j<14;j++)g.fillRect(flightX-half,j*.6-run/2,half*2,.343);
  g.fillStyle='#74f3b5';
  for(const [a,b,l,,,side] of h.doors)if(i===l){
    g.beginPath();g.arc(side?b:a,side?a:b,.94,0,pi*2);g.fill();
  }
  return canvas;
}
