import { makeLift } from './rotundaLift.js';
import { auditorium, lowerHall } from './rotundaWings.js';
import { X,Z,level,top,ground,stops,studyBays,groundRooms,groundWalls,groundFurniture,columns,seats,apron,stage,liftX,liftZ,well,tables,stair,stairsEnd,wingDepth,wingEnd,aisle,passages,inStair,stairHeight } from './rotundaPlan.js';
import * as T from 'three';
import { box, merge } from './classical.js';
import { preloadView } from './rotundaFinish.js';
import { buildInterior } from './rotundaInterior.js';

const smooth=T.MathUtils.smoothstep;
const rect=(a,b,c,d)=>[[a,c],[b,c],[b,d],[a,d]].map(([x,z])=>[X+x,Z+z]);

function doorPair(scene,F) {
  const bronze=new T.MeshStandardMaterial({color:0x332822,roughness:.42,metalness:.35});
  const brass=new T.MeshStandardMaterial({color:0xd1a463,roughness:.33,metalness:.58});
  const glass=new T.MeshStandardMaterial({color:0x35454b,roughness:.18,metalness:.24});
  const leaves=[-1,1].map(s=>{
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
  return (fraction,fromInside,night)=>{
    for(let i=0;i<2;i++) leaves[i].rotation.y=(i===0?1:-1)*fraction*1.59;
    // Backlight the glazing from the quad until the doors swing clear.
    const sun=fromInside?(1-night)*(1-fraction):0;
    glass.emissive.setRGB(.35*sun,.45*sun,.48*sun);
  };
}

export function installRotunda(world,F) {
  const updateDoors=doorPair(world.scene,F);
  if(['#rotunda','#gallery','#mccord','#dallas-ground'].includes(location.hash))preloadView();
  // Retain the surveyed polygon for aerial collision and the roof. Carve
  // only the occupied volumes, with separate walls at the cut edges.
  function open(px,py,pz) {
    const x=px-X,a=Math.abs(x),z=pz-Z,y=py-F;
    if(y<ground-.3 || y>15.2)return false;
    if(inStair(x,z))return y<12.67;
    if(y<-.48)return (a<9.74 && z> -9.72 && z<9.72) ||
      (a<1.99 && z>=-18.31 && z< -9) || (a<32.18 && Math.abs(z)<wingDepth+.19);
    if(x>9.28 && x<32.21 && Math.abs(z)<wingDepth+.19 && y>top-.55)return true;
    if(y>12.57)return false;
    if(x>28.12 && x<31.9 && z> -wingDepth && z<0)return true;
    if(a<9.8 && z>=-9.7 && z<=9.99)return true;
    if(a<1.49 && z>=9.68 && z<12 && y<2.87)return true;
    if(a<2 && z>=-18.6 && z< -9 && y<8.8)return true;
    return a<wingEnd+.3 && (Math.abs(z)<aisle+.22 ||
      a>9.3 && Math.abs(z)<wingDepth+.23 && (y<4.44 || inStair(x,z)));
  }
  function inside(p) {
    return p.z<32.13 && open(p.x,p.y,p.z);
  }
  const polygon=(pts,low,high)=>{
    const col=world.addPolyCollider(pts,F+high);
    col.minY=F+low;
    return col;
  };
  const wall=(a,b,c,d,low=-.5,high=12.6)=>polygon(rect(a,b,c,d),low,high);
  const radial=(a,r,u,w,d,lo,hi)=>{
    const s=Math.sin(a), c=Math.cos(a);
    polygon([[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>[
      X+(u+w*i/2)*c+(r+d*j/2)*s,Z+(r+d*j/2)*c-(u+w*i/2)*s
    ]),lo,hi);
  };
  for(let j=0;j<8;j++){
    radial((j+.5)*Math.PI/4,5.97,0,1.74,.75,-.5,top);
    if(j%2===1){
      radial(j*Math.PI/4,5.78,0,3.74,.84,-.5,level-.34);
      radial(j*Math.PI/4,9.04,0,8.12,.39,top-.27,12.6);
    }
  }
  for(const s of [-1,1]){
    wall(s*1.32,s*9.7,9.61,10.1);
    wall(s*1.77,s*9.7,-9.71,-9.44);
    wall(s*1.77,s*1.97,-18.41,-9.44,-.5,top);
    wall(s*1.75,s*2.1,5.54,9.72,-.5,4.5);
    wall(s*1.75,s*2.1,-9.72,-5.54,-.5,4.5);
    wall(s*wingEnd,s*(wingEnd+.2),-wingDepth,wingDepth,-.5,15.3);
    wall(s*9.3,s*9.72,-9.55,-aisle);
    wall(s*9.3,s*9.72,aisle,9.55);
    for(const d of [-1,1]){
      const split=d<0 && s<0;
      const partition=(a,b,lo,hi)=>wall(s*a,s*b,d*aisle,d*(aisle+.24),lo,hi);
      if(s<0 && d>0){
        partition(5.5,7.06,-.5,4.52);
        partition(8.74,passages[0]-.85,-.5,4.52);
      } else partition(5.5,passages[0]-.85,-.5,4.52);
      partition(passages[0]+.85,passages[1]-.85,-.5,4.52);
      const edge=split?-stair.right:s>0 && d<0?28.22:wingEnd;
      partition(passages[1]+.85,edge,-.5,4.52);
      partition(9.42,edge,3.04,s>0?top-.1:12.6);
      wall(s*9.5,s*wingEnd,d*wingDepth,d*(wingDepth+.18),-.5,15.3);
    }
  }
  wall(-2,2,-18.44,-17.9,-.5,top);
  wall(-9.44,9.44,-9.55,-8.96,top-.28);
  wall(-9.44,9.44,8.96,9.55,top-.28);
  wall(-1.35,1.35,9.61,10.05,2.85);
  const {left,split,right,start}=stair;
  wall(left-.22,left,-wingDepth,start,ground-.3);
  wall(right,right+.22,-wingDepth,start,ground-.3);
  wall(split-.09,split+.09,stairsEnd,start,ground-.3);
  wall(-wingEnd,left,start-.24,start);
  wall(left,split,start-.24,start,ground-.3,-.8);
  wall(split,right,start-.24,start,top-.42);
  const lowerWall=(a,b,c,d)=>wall(a,b,c,d,ground-.3,-.36);
  groundWalls(lowerWall);
  for(const [x,z] of columns)lowerWall(x-.28,x+.28,z-.28,z+.28);
  for(const angle of studyBays)radial(Math.PI-angle,5.58,0,1.356,.389,ground-.3,ground+2.85);
  lowerWall(-1.21,1.21,-4.37,4.37);
  groundFurniture((x,z,type)=>{
    const w=type==='shelf'?1.51:1.13;
    const h=type==='shelf'?2.37:1.23;
    const d=type==='desk'?1.04:type==='shelf'?.23:.53;
    wall(x-w,x+w,z-d,z+d,ground-.3,ground+h);
  });
  // The two seating banks have a clear path between every row.
  for(const x of seats)for(const s of [-1,1]){
    wall(x-.08,x+.08,s*.89,s*5.45,top-.18,top+1.24).cameraPass=true;
  }
  for(const s of [-1,1]){
    wall(11.65,11.89,s*1.36,s*wingDepth,top-.24,15.1);
    wall(9.4,11.75,s*aisle,s*(aisle+.19),top-.28,15.1);
  }
  wall(29.7,30.99,-2.32,1.61,top,top+1.64);
  wall(29.4,30.12,2.49,3.38,top,top+1.74);
  wall(28.03,28.22,liftZ,-aisle,level-.25,top-.22);
  wall(31.78,32,liftZ,-aisle,level-.25,top-.22);
  const lift=makeLift(world.scene,F,wall);
  for(const [y,r] of [[level,well+.12],[top,6.59]]){
    const guard=world.addCircleCollider(X,Z,r,F+y+2.1);
    guard.minY=F+y-.32;
    guard.cameraPass=true;
  }
  world.addHeightPatch(X-wingEnd,X+wingEnd,Z-18.33,Z+10.1,(px,pz,ref)=>{
    const x=px-X,z=pz-Z,y=ref==null?0:ref-F;
    if(y>top-.74 && x>=stage && x<wingEnd && Math.abs(z)<apron)
      return F+top+(x<stage+.34?.14:.28);
    if(!open(px,F,pz))return null;
    if(inStair(x,z))return F+stairHeight(x,z,y);
    if (y>top-.74 && x*x+z*z>6.33**2 && open(px,F+top,pz)) return F+top;
    if (y>level-.74 && x*x+z*z>well*well && open(px,F+level,pz)) return F+level;
    return F;
  });
  for(const [x,z,w,d] of tables) {
    const l=x<0 ? w/2 : 1.04, r=w/2, b=x<0 ? 1 : d/2;
    wall(x-l,x+r,z-b,z+b,0,1.12);
  }
  // Step the collision footprint in at the ends of the oval table.
  wall(-8.93,-3.81,6.04,7.44,0,1.09);
  wall(-8.48,-4.26,5.63,7.85,0,1.09);
  wall(-7.99,-4.75,5.14,8.34,0,1.09);
  wall(28.87,29.54,3.08,3.95,0,1.23);
  wall(-32,-31.38,2.21,6.72,0,3.38);
  const title='Dallas Hall Rotunda';
  for(const [name,h,z,label] of [
    ['Dallas Hall Upper Gallery',top,7.24,'Third floor'],
    ['Dallas Hall Gallery',level,7.27,'Second floor'],
    [title,0,4.25,'Main floor']
  ]){
    world.addZone(name,rect(-9.5,9.5,-9.45,9.6));
    // Offset the ground arrival to keep the seal visible beside the avatar.
    const arrival=h ? [X,Z+z,Math.PI,F+h] : [X-.86,Z+z,Math.PI-.058,F];
    Object.assign(world.named[0],{arrival,sub:'Dallas Hall · '+label});
  }
  for(const [name,arrival,sub] of [
    ['Dallas Hall Ground Floor',[X-1.71,Z+5.32,Math.PI-.249,F+ground],'Ground floor'],
    ['McCord Auditorium',[X+15.86,Z,Math.PI/2,F+top],'Third floor']
  ]){
    world.addZone(name,arrival[3]>F?rect(11.8,32,-7.28,7.28):rect(-9,9,-9,9));
    Object.assign(world.named[0],{arrival,sub:'Dallas Hall · '+sub});
  }
  const entrance=new T.Box3(new T.Vector3(X-1.45,F-.15,31.11),new T.Vector3(X+1.45,F+3,31.94));
  const mcDoor=new T.Box3(new T.Vector3(X+11.54,F+top-.1,Z-1.5),new T.Vector3(X+12,F+top+3.1,Z+1.5));
  const doorView=new T.Frustum(), projection=new T.Matrix4();
  let room, lower, mc;
  world.rotunda={
    open,inside,lift,
    hidesUpperFloors(pos){
      return lift.sealed || (pos.y<F-1 && pos.x-X> -23 && inside(pos));
    },
    belowHeight(px,pz,ref) {
      if(ref==null || ref>F+1.3 || Math.abs(px-X)>32.18)return;
      const x=px-X,z=pz-Z,y=ref-F;
      if(inStair(x,z))return F+stairHeight(x,z,y);
      if(y< -1.5 && open(px,ref,pz))return F+ground;
    },
    area(p) {
      if(!inside(p)) return null;
      const x=p.x-X,z=p.z-Z,y=p.y-F;
      const lowerName=y< -1 && Math.abs(z)>aisle && !inStair(x,z) &&
        groundRooms.find(([a,b,s])=>x>a && x<b && s*z>aisle)?.[3];
      const name=inStair(x,z)?'West Stair':Math.abs(x-liftX)<1.66 && z<liftZ?'East Elevator':
        lowerName || (y< -1?(Math.abs(x)<9.5 && z> -9.5?'Thomson Study Area':'Dallas Hall Ground Floor'):x>11.7 && y>=top-.25?'McCord Auditorium':
        z< -9.45?'North Passage':
        y<4.4 && z>aisle && x< -2 && x> -9.5 && z-x>8.64?'Hyer Seminar Room':
        x>9.5?'East Wing':x< -9.5?'West Wing':y>top-.54?'Dallas Hall Upper Gallery':
        y>level-.54?'Dallas Hall Gallery':title);
      return {name,sub:'Dallas Hall',kind:'place',major:false};
    },
    bodyHeight(p) {
      const x=p.x-X,z=p.z-Z;
      if(!inStair(x,z))return;
      const h=F+stairHeight(x,z,p.y-F,true);
      if(Math.abs(h-p.y)<.11) return h;
    },
    stairView(p) {
      const x=p.x-X, z=p.z-Z;
      if(x<left || x>right || z< -wingDepth || p.y<F+ground-.22 || p.y>F+top+1.2)return 0;
      return (1-smooth(z,start,start+1.1))*smooth(z,stairsEnd-1.06,stairsEnd);
    },
    stairDirection(p) {return p.x-X>split?-1:1;},
    blocksCamera(p) {
      const x=p.x-X,z=p.z-Z,y=p.y-F;
      if(z>9.55 && z<10.25) return y>2.74 || Math.abs(x)>1.21;
      if(inStair(x,z)){
        const h=stairHeight(x,z,y);
        return y<h+.12 && y>h-.54;
      }
      if(x>28 && z<liftZ && stops.some(h=>y-h>2.51 && y-h<4.06))return true;
      if(y<0)return y>-.66;
      if(x>9.48 && y>=top)return y>top+5.48-.019*z*z;
      const r2=x*x+z*z;
      return (y>level-.48 && y<level+.12 && r2>well*well) ||
        (y>top-.48 && y<top+.12 && r2>6.33**2) || (Math.abs(x)>9.35 && y>12.6);
    },
    update(pos,cam,sky,frustum,camera) {
      const here=inside(pos), viewing=inside(cam);
      const distance=Math.hypot(pos.x-X,pos.z-31.72);
      const crossing=(pos.z-31.72)*(cam.z-31.72)<0 && Math.abs(pos.x-X)<2.36;
      const fraction=pos.y>F+2.2 || pos.y<F-.65 ? 0 : (crossing && distance<5.4 ? 1 : 1-smooth(distance,3.95,6.34));
      updateDoors(fraction,viewing,sky.night);
      if(!room && distance<40 && pos.y<F+6)preloadView();
      if(!room && (here || viewing || distance<19 && pos.y<F+6)){
        room=buildInterior(world.scene,F);
      }
      if(!room) return;
      this.active=here || viewing || fraction>0;
      // Other graphics modes keep the full shadow pass. They still need
      // the doorway test when the camera turns up towards the interior dome.
      let view=frustum;
      if(!view && fraction && camera) {
        camera.updateMatrixWorld();
        view=doorView.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      }
      const doorInFrame=!view || view.intersectsBox(entrance);
      room.visible=here || viewing || (fraction>0 && doorInFrame);
      // The closed car can cross a slab without exposing either level.
      const y=pos.y-F, x=pos.x-X;
      const travelling=lift.sealed;
      const onStairs=x< -22 && pos.z-Z<2;
      const seeLow=room.visible && !travelling && (y< -1 || onStairs && y<1.3);
      const seeTop=room.visible && !travelling && y>top-.8;
      // In the auditorium only the west doorway can reveal the rotunda.
      // Keep the room itself intact but skip the hidden campus interiors.
      const inMc=seeTop && cam.x-X>12.02 && x>12.02;
      const hideRotunda=inMc && frustum && !frustum.intersectsBox(mcDoor);
      if(seeLow && !lower)lower=lowerHall(world.scene,F);
      if(seeTop && !mc)mc=auditorium(world.scene,F);
      if(lower){
        lower.visible=seeLow;
        if(seeLow)lower.userData.cull?.(frustum);
      }
      if(mc){
        mc.visible=seeTop;
        if(seeTop)mc.userData.cull?.(frustum);
      }
      lift.draw(room.visible,y);
      if(!room.visible) return;
      if(hideRotunda || travelling || y< -1 && !onStairs && cam.x-X> -25)room.visible=false;
      if(viewing) sky.rain.visible=false;
      // The leaves and all interior surfaces live outside the outdoor
      // batches. Once the door shuts, stop drawing the entire campus.
      if(here && viewing && (!fraction || !doorInFrame)) world.root.visible=false;
      if(room.visible)room.userData.cull?.(frustum);
      const light=room.userData.light;
      light.night.value=sky.night;
      light.sun.value.copy(sky.uniforms.sunDir.value);
      light.clouds.value=sky.uniforms.cloudy.value;
    }
  };
}
