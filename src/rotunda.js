import { X,Z,level,steps,run,well,tables } from './rotundaPlan.js';
import * as T from 'three';
import { box, merge } from './classical.js';
import { buildInterior } from './rotundaInterior.js';

const smooth=T.MathUtils.smoothstep;
const rect=(a,b,c,d)=>[[a,c],[b,c],[b,d],[a,d]].map(([x,z])=>[X+x,Z+z]);

function doorPair(scene,F) {
  const bronze=new T.MeshStandardMaterial({color:0x332822,roughness:.42,metalness:.35});
  const brass=new T.MeshStandardMaterial({color:0xd1a463,roughness:.33,metalness:.58});
  const glass=new T.MeshStandardMaterial({color:0x35454b,roughness:.18,metalness:.24});
  return [-1,1].map(s=>{
    const pivot=new T.Group(), w=1.325;
    scene.add(pivot);
    pivot.position.set(X+s*w,F,Z+10.12);
    function part(material,geometry) {
      const m=new T.Mesh(geometry.translate(-s*w/2,0,0),material);
      m.receiveShadow=true;
      pivot.add(m);
    }
    const frame=[], fittings=[box(w-.16,.27,.158,0,.22,0)];
    for (const x of [-.60,0,.60]) frame.push(box(x===0 ? .071:.12,2.86,.14,x,1.43,0));
    for (const y of [.24,1.18,2.08,2.79]) frame.push(box(w,y===.24 ? .48:.108,.131,0,y,0));
    for (const face of [-1,1]) {
      for (const y of [.86,1.49]) fittings.push(box(.041,.045,.125,-s*.447,y,face*.125));
      fittings.push(new T.CylinderGeometry(.029,.029,.72,10).translate(-s*.447,1.18,face*.185));
    }
    part(bronze,merge(frame));
    part(brass,merge(fittings));
    part(glass,box(1.24,2.73,.039,0,1.43,0));
    return pivot;
  });
}

export function installRotunda(world,F) {
  const leaves=doorPair(world.scene,F);
  // Retain the surveyed polygon for aerial collision and the roof. Carve
  // only the occupied volumes, with separate walls at the cut edges.
  const volume=(a,z,y)=> (a<9.86 && z>=-8.32 && z<=9.99) ||
    (a<6.63 && z>=-18.65 && z<-7.7) || (a<30.35 && Math.abs(z)<5.97 && y<4.56);
  function open(px,py,pz) {
    const a=Math.abs(px-X), z=pz-Z, y=py-F;
    if (y<-.48 || y>12.57) return false;
    return volume(a,z,y) || (a<1.49 && z>=9.68 && z<12 && y<2.87);
  }
  function inside(p) {
    return p.z<32.13 && open(p.x,p.y,p.z);
  }
  const wall=(a,b,c,d,low=-.5,high=10)=>{
    const col=world.addPolyCollider(rect(a,b,c,d),F+high);
    col.minY=F+low;
  };
  const circle=(x,z,r,low,high)=>{
    const col=world.addCircleCollider(X+x,Z+z,r,F+high);
    col.minY=F+low;
    return col;
  };
  for (const s of [-1,1]) {
    wall(s*1.32,s*9.7,9.61,10.1);
    wall(s*6.26,s*9.7,-8.26,-8);
    wall(s*6.25,s*6.56,-18.4,-8);
    wall(s*9.5,s*9.76,-8,-2);
    wall(s*9.5,s*9.76,2,9.85);
    wall(s*9.5,s*9.76,-2,2,3.61);
    wall(s*2.04,s*2.25,-15.73,-7.98);
    wall(s*30,s*30.32,-5.78,5.78);
    for (const dir of [-1,1]) wall(s*9.5,s*30,dir*5.62,dir*5.91);
  }
  wall(-6.4,6.4,-18.57,-18.27);
  wall(-1.35,1.35,9.61,10.05,2.85);
  wall(-6.28,-2.21,-8.3,-8,-.5,4.49);
  wall(2.21,6.28,-8.3,-8,-.5,4.49);
  for(let j=0;j<8;j++){
    const a=(j+.5)*Math.PI/4;
    circle(Math.sin(a)*5.76,Math.cos(a)*5.76,.435,-.5,9.56);
  }
  // The guard keeps jumpers on the gallery but leaves the camera free
  // to look across the open well from behind the rail.
  circle(0,0,well+.2,level-.32,level+2.1).cameraPass=true;
  world.addHeightPatch(X-30.1,X+30.1,Z-18.33,Z+10.1,(px,pz,ref)=>{
    const a=Math.abs(px-X),z=pz-Z;
    if(a>9.56) return Math.abs(z)<=5.67?F:null;
    if(z<-8 && a>6.3 || z>9.68 && a>1.38) return null;
    if (z< -8 && a<2.16) return F+level*Math.min(1,Math.ceil((-8-z)/run*steps)/steps);
    if (ref!=null && ref>F+level-.74 && a*a+z*z>well*well) return F+level;
    return F;
  });
  for(const [x,z,w,d] of tables) {
    const l=x<0 ? w/2 : 1.04, r=w/2, b=x<0 ? 1 : d/2;
    wall(x-l,x+r,z-b,z+b,0,1.12);
  }
  for(const s of [-1,1]) for(const z of [-4.78,4.78]) wall(s*8.54,s*9.32,z-1.4,z+1.4,0,1);
  wall(27.87,28.54,1.08,1.95,0,1.23);
  wall(-2.46,2.46,-18.35,-17.88,level-.23,level+4);
  wall(-30,-29.38,-5.04,5.04);
  const title='Dallas Hall Rotunda';
  world.addZone(title,rect(-9.5,9.5,-8,9.6));
  Object.assign(world.named[0],{arrival:[X,Z+4.25,Math.PI],sub:'Dallas Hall · Main floor'});
  world.addZone('Dallas Hall Gallery',rect(-6.2,6.2,-18.25,-8.1));
  Object.assign(world.named[0],{arrival:[X+1,Z+6.86,Math.PI,F+level],sub:'Dallas Hall · Upper level'});
  const entrance=new T.Box3(new T.Vector3(X-1.45,F-.15,31.11),new T.Vector3(X+1.45,F+3,31.94));
  let room;
  world.rotunda={
    open,inside,
    area(p) {
      if(!inside(p)) return null;
      const x=p.x-X;
      const name=p.z<Z-8 ? 'North Stair' : p.y>F+level-.54 ? 'Dallas Hall Gallery'
        : x>9.5 ? 'East Wing' : x< -9.5 ? 'West Wing' : title;
      return {name,sub:'Dallas Hall',kind:'place',major:false};
    },
    bodyHeight(p) {
      if (Math.abs(p.x-X)>2.03 || p.z>Z-7.84 || p.z<Z-8-run) return;
      const h=F+level*T.MathUtils.clamp((Z-p.z-8)/run+.5/steps,0,1);
      if(Math.abs(h-p.y)<.11) return h;
    },
    stairView(p) {
      return (1-smooth(Math.abs(p.x-X),1.88,2.5))*smooth(Z-p.z,5.86,8)*(1-smooth(Z-p.z,15.4,17.86));
    },
    blocksCamera(p) {
      const x=p.x-X,z=p.z-Z,y=p.y-F;
      if(z>9.55 && z<10.25) return y>2.74 || Math.abs(x)>1.21;
      if(Math.abs(x)>9.35) return y>4.07;
      if(z< -8 && Math.abs(x)<2.14) return y<level*Math.min(1,(-z-8)/run)+.23;
      return (y>level-.43 && y<level+.08 && x*x+z*z>well*well) || y>9.43 && x*x+z*z>30;
    },
    update(pos,cam,sky,frustum) {
      const here=inside(pos), viewing=inside(cam);
      const distance=Math.hypot(pos.x-X,pos.z-31.72);
      const crossing=(pos.z-31.72)*(cam.z-31.72)<0 && Math.abs(pos.x-X)<2.36;
      const fraction=pos.y>F+2.2 ? 0 : (crossing && distance<5.4 ? 1 : 1-smooth(distance,3.95,6.34));
      for(let i=0;i<2;i++) leaves[i].rotation.y=(i===0?1:-1)*fraction*1.59;
      if(!room && (here || viewing || distance<19 && pos.y<F+6)){
        room=buildInterior(world.scene,F);
      }
      if(!room) return;
      this.active=here || viewing || fraction>0;
      room.visible=this.active;
      if(!room.visible) return;
      if(viewing) sky.rain.visible=false;
      // The leaves and all interior surfaces live outside the outdoor
      // batches. Once the door shuts, stop drawing the entire campus.
      if(here && viewing && (!fraction || (frustum && !frustum.intersectsBox(entrance)))) world.root.visible=false;
      room.userData.light.value=sky.night;
    }
  };
}
