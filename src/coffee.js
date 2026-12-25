import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bar } from './furniture.js';

// The stalls and their regulars are fictional. Keep each vignette beside a
// mapped path so it can be reached without flying or cutting through a wall.
const stops = [
  ['Quad Coffee', 'Nico', -5.2, 145.8, -0.82, '#ad2033', 'Three orders ready. First up, the book stall.'],
  ['Book exchange', 'June', 50, 100, -1.45, '#20594f', 'Perfect timing. I just sold my last textbook!'],
  ['Student press', 'Andre', 120, 246, 2.86, '#234374', 'Thanks! I’ve got a deadline in ten minutes.'],
  ['Flower stand', 'Iris', -28, 309, 1.35, '#96552b', 'The dahlias are for you. See you tomorrow!'],
];

function shopSign(name, color) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0,0,768,192);
  g.strokeStyle = g.fillStyle = '#fff3d6'; g.lineWidth = 4; g.strokeRect(11,11,746,170);
  g.font = 'bold 74px Georgia, serif'; g.textAlign = 'center';
  g.fillText(name,384,104,688);
  g.font = 'bold 25px sans-serif'; g.fillText('T H E   H I L L T O P     •     D A L L A S',384,151);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0x464039 });
}

function stall(name, color, kind, wheelHeight) {
  const root = new THREE.Group(), pieces = [];
  const timber = '#965e36', dark = '#312c29', cream = '#f6e9c8', brass = '#ca9a56';
  function add(geometry, tint) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const c = new THREE.Color(tint), values = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) c.toArray(values, i);
    g.setAttribute('color', new THREE.BufferAttribute(values, 3));
    pieces.push(g);
  }
  function box(x,y,z,w,h,d,c) { add(new THREE.BoxGeometry(w,h,d).translate(x,y,z),c); }
  function round(x,y,z,top,base,h,c) { add(new THREE.CylinderGeometry(top,base,h,16).translate(x,y,z),c); }
  const width = 2.46;
  box(0,.55,0,width,.76,.89,timber);
  for (let i=0;i<17;i++) box((i-8)*.14,.55,.452,.132,.75,.024,i%3 ? '#ab7044' : '#99623d');
  box(0,.97,0,2.64,.095,1,cream);
  box(0,.205,0,2.5,.105,.96,dark);
  for (const x of [-1.14,1.14]) {
    for (const z of [-.36,.36]) round(x,1.35,z,.028,.035,2.18,brass);
    for (const side of [-1,1]) {
      const z = side*.49, h = wheelHeight(x,z)+.217;
      add(new THREE.TorusGeometry(.188,.036,8,36).translate(x,h,z),dark);
      add(new THREE.TorusGeometry(.153,.014,6,32).translate(x,h,z),brass);
      for(let j=0;j<6;j++) add(new THREE.BoxGeometry(.012,.30,.012).rotateZ(Math.PI*j/6).translate(x,h,z),brass);
      add(new THREE.CylinderGeometry(.047,.047,.14,16).rotateX(Math.PI/2).translate(x,h,z),dark);
      add(new THREE.CylinderGeometry(.027,.027,.15,16).rotateX(Math.PI/2).translate(x,h,z),brass);
    }
  }
  // Scalloped canvas awning with a pitched ridge and alternating fabric panels.
  for (let i=0;i<13;i++) {
    const x = (i-6)*.224, tint = i%2 ? cream : color;
    for (const s of [-1,1]) {
      add(new THREE.BoxGeometry(.224,.034,1.06).rotateX(s*.32).translate(x,2.48,s*.5-.18),tint);
      box(x,2.24,s*1-.18,.224,.17,.04,tint);
      add(new THREE.CylinderGeometry(.112,.112,.04,12).rotateX(Math.PI/2).translate(x,2.16,s*1-.18),tint);
    }
  }
  for (const x of [-1.24,1.24]) box(x,.54,0,.04,.67,.91,color);
  box(0,2.19,.365,2.74,.077,.077,dark);
  if (kind === 0) {
    box(-.59,1.29,0,.77,.515,.48,dark);
    box(-.59,1.5,0,.81,.09,.53,brass);
    for (const x of [-.77,-.47]) {
      box(x,1.27,.26,.12,.1,.07,brass);
      box(x,1.23,.345,.045,.045,.18,dark);
    }
    for (let j=0;j<5;j++) {
      const x=.04+j*.21, z=.14*Math.sin(j*5);
      round(x,1.11,z,.067,.047,.19,cream);
      round(x,1.12,z,.065,.06,.077,color);
      round(x,1.21,z,.073,.073,.021,dark);
    }
  } else if (kind === 3) {
    for (let i=0;i<6;i++) {
      const x = (i-2.5)*.37;
      round(x,1.17,0,.16,.118,.31,'#606e68');
      for (let j=0;j<14;j++) {
        const end = [x+Math.sin(j*8)*.168,1.48+.14*Math.cos(j*3+i),Math.cos(j*7)*.2];
        add(bar([x,1.2,0],end,.009,4),'#476633');
        add(new THREE.DodecahedronGeometry(.065).translate(...end), ['#f38b73','#f5c248','#fff2d6','#dc354c'][(i+j)%4]);
      }
    }
  } else {
    for (let i=0;i<6;i++) for (let j=0;j<4+i%3;j++) {
      const h = kind === 1 ? .049 : .022, x = (i-2.5)*.355, y = 1.019 + (j+.5)*h;
      box(x,y,.02,.324,h,.48,kind === 1 ? [color,brass,dark,'#983630'][(i+j)%4] : '#b4ada0');
      box(x,y,.027,.315,h*.7,.475,cream);
    }
  }
  const body = new THREE.Mesh(mergeGeometries(pieces), new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68}));
  body.castShadow = body.receiveShadow = true;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.77,.443),shopSign(name,color));
  sign.position.set(0,.6,.479);
  const lamps = [];
  for (let j=-4;j<=4;j++) lamps.push(new THREE.SphereGeometry(.044,10,6).translate(j*.28,2.105,.365));
  const string = new THREE.Mesh(mergeGeometries(lamps),new THREE.MeshStandardMaterial({emissive:0xffbd67,emissiveIntensity:2.8}));
  root.add(body,sign,string);
  return root;
}

export function campusMarket(scene,world,npcs,places) {
  return stops.map(([name,person,x,z,angle,color,line], i) => {
    const sx = Math.sin(angle), sz = Math.cos(angle);
    // Move a stand away from nearby walls, trees, steps and traffic.
    const room = (a,b) => {
      const y = world.groundHeight(a,b);
      if (world.onRoad(a,b,2)) return false;
      for (const u of [-1.3,0,1.3]) for (const d of [-1,0,1,2]) {
        const px = a + sx*d + sz*u, pz = b + sz*d - sx*u;
        if (world.solidAt(px,y+.55,pz) || Math.abs(world.groundHeight(px,pz)-y)>(d === 0 ? .075 : .24)) return false;
      }
      return true;
    };
    const origin = [x,z];
    for (let k=0; k<120 && !room(x,z); k++) {
      const r = Math.sqrt(k+1)*1.1;
      x=origin[0]+Math.cos(k*2.4)*r; z=origin[1]+Math.sin(k*2.4)*r;
    }
    const y = world.groundHeight(x,z), group = stall(name,color,i,
      (u,d) => world.groundHeight(x+sz*u+sx*d,z-sx*u+sz*d)-y);
    group.position.set(x,y,z); group.rotation.y=angle;
    scene.add(group);
    for (const u of [-.87,0,.87]) world.addCircleCollider(x+sz*u,z-sx*u,.55,y+1.5);
    const seller = npcs.add({name:person,x:x-sx*.84,z:z-sz*.84,yaw:angle,lines:[name+' is open!']});
    seller.pose = 'talk';
    seller.model.userData.phone = false;
    if (i===0 || i===2) {
      const guest = npcs.add({x:x+sx*1.14+sz*.89,z:z+sz*1.14-sx*.89,yaw:angle+Math.PI+.36});
      guest.pose = 'talk';
    }
    seller.vendor = true;
    const stop = {name,person,line,seller,x:x+sx*1.6,z:z+sz*1.6};
    places.list.push({name,sub:'Campus market',kind:'landmark',campus:true,x:stop.x,z:stop.z,size:3});
    return stop;
  });
}
