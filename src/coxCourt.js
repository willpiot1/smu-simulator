import * as T from 'three';
import { buildGarden } from './millerGarden.js';
import { pavingMaterial } from './pbr.js';
import { trailingPlants,mulchMaterial } from './planting.js';
import letters from './data/cox-sign.json';
import { terrainHeight } from './terrain.js';

// Fixed outlines of the school name set in Liberation Serif. Each contour
// starts with a point, then lines or quadratic curves, ending at a null.
function monumentLetters() {
  const path=new T.ShapePath();
  let start=true;
  for(const p of letters) {
    if(!p) { path.currentPath.closePath(); start=true; continue; }
    if(start) path.moveTo(...p);
    else if(p.length===2) path.lineTo(...p);
    else path.quadraticCurveTo(...p);
    start=false;
  }
  const type=new T.ExtrudeGeometry(path.toShapes(),{depth:142,curveSegments:5,bevelSize:7,
    bevelThickness:9,bevelSegments:1});
  type.computeBoundingBox();
  const size=type.boundingBox.getSize(new T.Vector3());
  return type.center().scale(11.5/size.x,.455/size.y,.055/size.z).rotateY(-Math.PI/2);
}

export function buildCourt({world,group,Y,Z,box,cyl,beam,solid,add,text,materials}) {
  const {stone,trim,iron,bronze,cream,timber,lamp,dark}=materials;
  const paving=pavingMaterial('walk',-.6);
  paving.polygonOffset=false;
  paving.side=T.FrontSide;
  paving.shadowSide=T.BackSide;
  let seed=2024;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function floor(x,z,l,w,y) {
    box(paving,x+l/2,y-.52,z+w/2,l,1.04,w);
    world.addHeightPatch(x,x+l,z+Z,z+Z+w,()=>Y+y);
  }
  floor(21,-20.5,67,41,0);
  // Low rise to the terrace, with step-free paths on the two outside edges.
  for(let i=0;i<5;i++) {
    const x=18.5+i*.5,y=(i-4)*.163;
    floor(x,-10.49,.5,20.98,y);
    box(stone,x+.034,y-.091,0,.094,.178,20.98);
    box(trim,x+.036,y-.031,0,.129,.07,20.98);
  }
  for (const s of [-1,1]) {
    // The west doors have their own short flights. A sloped walk on
    // the lawn side of the rail reaches the same level without stairs.
    function approach(a,b,end,landing) {
      const left=s<0?-b:a, width=b-a;
      const ramp=new T.BoxGeometry(end-11,1,width,20,1,10);
      const height=(x,z)=>T.MathUtils.lerp(terrainHeight(x,z)-Y+.075,landing,(x-11)/(end-11));
      const p=ramp.attributes.position;
      for(let i=0;i<p.count;i++) p.setY(i,p.getY(i)-.5+height(p.getX(i)+(end+11)/2,p.getZ(i)+Z+left+width/2));
      ramp.computeVertexNormals();
      add(paving,ramp.translate((end+11)/2,0,left+width/2));
      world.addHeightPatch(11,end,Z+left,Z+left+width,(x,z)=>Y+height(x,z));
    }
    approach(10.5,15.66,21,0);
    approach(15.66,20.5,19,-.59);
    // Close the exposed vertical edges with stone. Mapping the horizontal
    // paver texture down the sides leaves a line of unstable normals.
    for(const u of [10.5,15.66]) {
      const border=new T.BoxGeometry(10,.96,.065,24,1,1);
      const p=border.attributes.position;
      for(let i=0;i<p.count;i++) {
        const x=p.getX(i)+16;
        const y=T.MathUtils.lerp(terrainHeight(x,Z+s*u)-Y+.075,0,(x-11)/10);
        p.setY(i,p.getY(i)-.48+y+.009);
      }
      border.computeVertexNormals();
      add(stone,border.translate(16,0,s*u));
    }
    for(let i=0;i<4;i++) {
      const x=19+i*.5,y=(i-3)*.1475;
      floor(x,s<0?-20.5:15.67,.5,4.83,y);
      box(stone,x+.02,y-.085,s*18.08,.09,.167,4.83);
      box(trim,x+.044,y-.029,s*18.08,.161,.064,4.83);
    }
    for(const z of [15.66,20.34]) {
      const w=z*s;
      const points=[[18.42,.34],[18.98,.34],[20.92,.93],[21.45,.93]];
      for(let j=1;j<points.length;j++) {
        const [x,h]=points[j-1],[x1,h1]=points[j];
        beam(iron,[x,h,w],[x1,h1,w],.037);
      }
      for(const [x,h] of points) {
        const base=x<19?-.59:0;
        cyl(iron,x,(h+base)/2,w,.031,h-base);
        cyl(bronze,x,base+.041,w,.069,.083);
      }
      solid(18.43,w-.044,3,.088,.94);
    }
    // Screen the risers where the stepped and sloping approaches meet.
    box(stone,19.99,-.54,s*15.66,2.02,1.1,.118);
    box(trim,19.99,.045,s*15.66,2.06,.074,.15);
    box(stone,22,.31,6.59*s,1.92,1.42,9.48);
    box(trim,22,1.052,6.59*s,2.02,.12,9.59);
    text('DAVID B. MILLER BUSINESS QUADRANGLE',21.028,.76,6.59*s,8.98,.37);
    solid(21.01,s*6.59-4.74,1.98,9.48,1.13);
  }
  // The engraved sign sits in a low bank of boxwood. Players can walk
  // around either end and take the central break in the retaining walls.
  box(stone,14.5,-.31,0,.51,1.92,12.84);
  box(cream,14.5,.691,0,.529,.084,12.86);
  // Flush joints between the larger ashlar blocks under the coping.
  for(const [z,span] of [[0,13.78],[-9.84,1.36],[9.84,1.36]]) {
    const x=15.83;
    box(stone,x,-.197,z,.37,1.87,span);
    box(trim,x,.781,z,.43,.098,span+.028);
    for(let w=1.96;w<span-.3;w+=1.96) box(cream,x-.189,.2,z+w-span/2,.015,1.05,.028);
    solid(x-.2,z-span/2,.4,span,.83);
  }
  // A paved landing drains gently to the two gaps beside the sign.
  const apron=new T.BoxGeometry(2.48,.53,20.98,1,1,16);
  const rise=(x,z)=>Math.max(terrainHeight(x,z)-Y+.055,T.MathUtils.lerp(terrainHeight(x,z)-Y+.05,-.805,(x-16.02)/2.48));
  const ap=apron.attributes.position;
  for(let j=0;j<ap.count;j++) ap.setY(j,ap.getY(j)-.265+rise(17.26+ap.getX(j),Z+ap.getZ(j)));
  apron.computeVertexNormals();
  add(paving,apron.translate(17.26,0,0));
  world.addHeightPatch(16.02,18.5,Z-10.5,Z+10.5,(x,z)=>Y+rise(x,z));

  add(new T.MeshStandardMaterial({color:'#151715',roughness:.46,metalness:.45}),
    monumentLetters().translate(14.219,.18,0));
  solid(13.15,-6.95,2.85,13.9,.75);
  const mulch=mulchMaterial();
  const bed=new T.PlaneGeometry(4.87,21,17,88).rotateX(-Math.PI/2);
  const bp=bed.attributes.position;
  const contact=[];
  for(let i=0;i<bp.count;i++) {
    const x=bp.getX(i)+13.205,z=bp.getZ(i);
    if (bp.getX(i)<-2.4) bp.setX(i,bp.getX(i)+.055*Math.sin(z*7.6));
    bp.setY(i,terrainHeight(x,Z+z)-Y+.042);
    const v=1-.76*T.MathUtils.smoothstep(x,10.77,11.3);
    contact.push(v,v,v);
  }
  mulch.vertexColors=true;
  bed.setAttribute("color",new T.Float32BufferAttribute(contact,3));
  bed.computeVertexNormals();
  add(mulch,bed.translate(13.205,0,0));
  const shrubs=[];
  for(let i=0;i<574;i++) {
    const z=(rand()-.5)*21,x=11.14+rand()*3.05, y=terrainHeight(x,z+Z)-Y;
    if (Math.abs(z)<7 && Math.hypot(x-11.23,z-Math.round((z-2)/4)*4-2)<.56) continue;
    const r=.23+rand()*.214,h=.093+rand()*.138+(x-11)*.032+(Math.abs(z)>6.65?.054:0);
    const m=new T.Matrix4().makeRotationY(rand()*6).scale(new T.Vector3(r,h,r))
      .setPosition(x,Y+y+h*.65+.033,z+Z);
    shrubs.push({m,c:new T.Color(.58+rand()*.7,.72+rand()*.55,.52+rand()*.48)});
  }
  // Smaller runners break up the boundary where mulch meets the turf.
  for(let i=0;i<110;i++) {
    const z=20.63*(rand()-.5),x=10.86+rand()*.33;
    if(Math.abs(z)<7 && Math.abs(z-Math.round((z-2)/4)*4-2)<.4) continue;
    const size=.14+rand()*.17;
    const m=new T.Matrix4().makeRotationY(rand()*6).scale(new T.Vector3(size,size*.48,size))
      .setPosition(x,terrainHeight(x,Z+z)+.09,Z+z);
    shrubs.push({m,c:new T.Color(.72,.74+rand()*.36,.42)});
  }
  // Dark, low cores ground the stems and cast their contact shadows.
  const plant=new T.InstancedMesh(new T.IcosahedronGeometry(.655,1),
    new T.MeshStandardMaterial({color:0x172211,roughness:1}),shrubs.length);
  shrubs.forEach(({m,c},i)=>{plant.setMatrixAt(i,m);plant.setColorAt(i,c);});
  plant.userData.fixedBatch=true;
  plant.castShadow=plant.receiveShadow=true;world.root.add(plant);
  trailingPlants(world.root,shrubs);
  for (const z of [-6,-2,2,6]) {
    const y=terrainHeight(11.23,z+Z)-Y+.067;
    cyl(bronze,11.23,y-.005,z,.2,.058);
    cyl(materials.well,11.23,y+.025,z,.142,.009);
  }
  // Face the sides of the terrace and cap the raised edges in stone.
  for(const s of [-1,1]) {
    box(stone,23.15,-.29,20.41*s,4.3,.82,.29);
    box(trim,23.15,.14,20.41*s,4.33,.1,.34);
    for(let i=0;i<7;i++) box(cream,21.01,.31,(2.75+i*1.36)*s,.025,1.33,.018);
  }
  buildGarden({world,Y,Z,add,box,text,solid,materials,rand});
  // Campus lanterns, optical bollards, and slatted teak seating.
  for(const s of [-1,1]) {
    for(const [x,z] of [[15.86,10.08],[39.32,5.17],[72.8,7.7]]) {
      const y=x<21?.85:x<41?-.395:-.18;
      const w=s*z;
      cyl(iron,x,y+1.89,w,.097,3.78,.055,14);
      const base=x<21?.78:x<41?.24:0;
      cyl(iron,x,base+.214,w,.161,.48,.127,16);
      cyl(iron,x,base+.054,w,.20,.118,.194,16);
      for(const [h,r,t] of [[3.35,.105,.21],[3.52,.165,.12],[4.03,.255,.055]]) cyl(iron,x,y+h,w,r,t,r,12);
      cyl(lamp,x,y+3.784,w,.159,.464,.23,6);
      cyl(iron,x,y+4.114,w,.28,.14,.045,6);
      cyl(iron,x,y+4.23,w,.043,.164,.017,8);
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3,u=Math.cos(a),v=Math.sin(a);
        beam(iron,[x+u*.16,y+3.54,w+v*.16],[x+u*.241,y+4.02,w+v*.241],.017);
      }
      world.cox.lamps.push([x,Z+w]);world.addCircleCollider(x,Z+w,.165,Y+y+4.29);
    }
    for (const [x,z] of [[26.4,3.95],[26.4,8.14],[37.68,5.29],[37.67,9.63]]) {
      box(bronze,x,.444,z*s,.31,.89,.31);box(lamp,x,.911,z*s,.287,.072,.287);box(iron,x,.994,z*s,.32,.1,.32);
      world.addCircleCollider(x,Z+z*s,.2,Y+1);
    }
    for (const x of [28.43,78.16]) for(const z of (x>70?[7.92,10.48]:[4.99,8.04,13.7])) {
      const w=z*s;
      for(const offset of [-1.02,1.02]) {
        for (const side of [-1,1]) box(iron,x+.224*side,.23,w+offset,.072,.46,.072);
        box(iron,x,.46,w+offset,.65,.078,.074);
      }
      for(let k=0;k<6;k++) box(timber,x-.25+k*.1,.518,w,.086,.064,2.39);
      for(let k=0;k<=18;k++) box(timber,x+.256,.762,w-1.105+k*.123,.068,.53,.076);
      box(timber,x+.256,1.056,w,.081,.086,2.37);
      solid(x-.31,w-1.18,.62,2.36,1.09);
    }
    // Shade on the two outside lawns. Keep branches clear of the steps.
    const tx=16.44,tz=Z+s*22.47,ty=terrainHeight(tx,tz);
    world.cox.trees.push({x:tx,y:ty,z:tz,r:3.65,h:s<0?13.7:12.6,yaw:rand()*6,color:new T.Color(.92,1.04,.68)});
    world.addCircleCollider(tx,tz,.23,ty+6);
    for(const [x,z,h] of [[80.67,11.28,4.45],[49.68,15.25,4.89],[71.38,17.6,4.81],[80.54,8.62,4.41]]) {
      const w=s*z;
      cyl(stone,x,.174,w,.875,.35,.9,32);
      cyl(dark,x,.349,w,.782,.048,.782,32);
      world.addCircleCollider(x,Z+w,.78,Y+h*.46);
      world.cox.trees.push({x,y:Y+.32,z:Z+w,r:h*.144,h,yaw:rand()*Math.PI*2,color:new T.Color(.76,.84,.69)});
    }
  }
}
