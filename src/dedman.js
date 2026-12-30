import * as THREE from 'three';
import { mergeParts } from './mergeParts.js';
import { flattenTerrain, terrainHeight } from './terrain.js';
import { pointInPoly, toPts } from './world.js';
import { nightUniforms } from './nightlight.js';
import { NOISE, surfaceMaterial } from './pbr.js';
import { front, buildForecourt, forecourtPaths } from './forecourt.js';
import { hedgeMaterial } from './planting.js';
import { waterMaterial } from './water.js';

// Survey coordinates are metres east and south of Dallas Hall. Y values in
// the model are relative to the pool terrace. The entrance faces southwest.
const NAME = 'Dedman Center for Lifetime Sports';
const Y = -9.34, A = -Math.PI / 4, TAU = Math.PI * 2;
const polar = (r, a) => [333 + Math.sin(a + A) * r, 698 + Math.cos(a + A) * r];
const offset = (x, z, a, u, d) => [x + Math.cos(a)*u + Math.sin(a)*d, z - Math.sin(a)*u + Math.cos(a)*d];
const arc = (r, a, b, n) => Array.from({ length:n+1 }, (_,i) => polar(r, a + (b-a)*i/n));
const west = Array.from({ length:33 }, (_,i) => {
  const z = 645 + 1.62*i;
  return [344 - Math.sqrt(41**2 - (z-668)**2), z];
});
const terraceOutline = turns => [...west, front(-9,13), front(7,13), ...turns, [348,692], [348,645]];
const deck = terraceOutline(arc(14.76,.56,2.31,32));
const rect = (x,z,w,d) => [[x,z],[x+w,z],[x+w,z+d],[x,z+d]];

const upperDeck = terraceOutline([polar(14.76,.56), ...arc(9.43,.56,2.31,32), [342.42,697.5]]);

export function prepareDedman(world) {
  const building = world.data.buildings.find(b => b.n === NAME);
  if (!building) return;
  const pool = world.waterPolys.find(p => pointInPoly(314.5,667.6,p));
  if (pool) world.waterPolys = world.waterPolys.filter(p => p !== pool);
  const pad = rect(302,644,40,45);
  flattenTerrain(pad, Y-.24, 6, (x,z) => pointInPoly(x,z,pad));
  // Tie the lower plaza into the existing Mustang Mall footpath graph.
  // Keep generated roads out of the imported map (also used on restarts).
  const paths = [
    {t:'foot',w:2.58,p:[347.7,699.99,349,700.9,349,703.2,350.1,707.2,352.1,713.7,350,725,344.9,737.2]},
    ...forecourtPaths(),
  ];
  world.data = { ...world.data, roads:[...world.data.roads,...paths] };
  return { building, pool, deck };
}

function canvasMap(w,h,paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// The floor pattern lives below the rippled surface. It shares the same
// refracted sampling point as the grout, so the mosaic moves with the tiles.
function poolTiles() {
  return canvasMap(1024,512,g => {
    g.fillStyle='#155595'; g.fillRect(0,0,1024,512);
    g.fillStyle='#7ed5fa';
    g.beginPath(); g.moveTo(0,157); g.quadraticCurveTo(512,33,1024,157);
    g.lineTo(1024,488); g.lineTo(0,488); g.fill();
    g.fillStyle='#25394a';
    for (const x of [185,345,685,845]) for (const y of [148,405]) {
      g.beginPath(); g.arc(x,y,4,0,TAU); g.fill();
    }
    // Running pony mosaic on the recreation pool floor.
    g.save(); g.translate(291,163); g.scale(1.14,1.17);
    g.fillStyle='#cd2850';
    g.fill(new Path2D('M53 55 L40 54 18 66 33 45 18 42 51 33 63 14 66 30 80 21 77 35 Q112 29 143 54 Q167 64 208 56 Q245 41 271 60 Q292 39 312 47 Q352 65 380 41 L362 65 383 58 Q357 85 327 71 L341 83 Q308 81 296 67 Q282 58 278 72 L293 94 336 98 352 114 379 129 383 143 366 138 337 119 290 115 252 105 265 125 305 135 319 155 305 155 284 145 241 139 210 107 Q179 117 139 105 L104 146 72 161 52 179 33 176 49 158 86 131 99 105 70 112 33 103 8 109 0 98 29 87 70 92 99 78 85 58 70 57 41 78 27 73 Z'));
    g.restore();
  });
}

function nameplate() {
  const map = canvasMap(2048,256,g => {
    g.fillStyle='#d1bfa6'; g.fillRect(0,0,2048,256);
    g.textAlign='center'; g.font='bold 157px Georgia, serif';
    const letters='DEDMAN CENTER';
    for (let i=0;i<letters.length;i++) {
      const x = 124+i*150;
      g.fillStyle='#faecd2'; g.fillText(letters[i],x+3,181);
      g.fillStyle='#492b14'; g.fillText(letters[i],x,177);
    }
  });
  return new THREE.MeshStandardMaterial({ map, roughness:.74 });
}

// Thin reflective glazing. Project through the facade to a recessed back
// wall and ceiling, with a view-dependent canopy reflected on the outside.
function recGlass() {
  const m=new THREE.MeshStandardMaterial({color:'#18232c',roughness:.16,metalness:.28});
  m.onBeforeCompile=sh=>{
    sh.uniforms.uNight=nightUniforms.uLampK;
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      uniform float uNight;
      ${NOISE}`).replace('#include <emissivemap_fragment>',`
      vec3 V=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
      vec3 P=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
      float nv=max(.09,dot(N,V));
      float h=P.y+9.34;
      vec2 T=vec2(N.z,-N.x);
      float u=dot(P.xz,T);
      vec2 q=vec2(u,h)-vec2(dot(V.xz,T),V.y)*3.2/nv;
      float pane=h21(floor(vec2(u,h*.39)));
      float skyEdge=.04+.27*fbm2(vec2(u*.24-4.*dot(V.xz,T),h*.09))-.043*h;
      vec3 R=reflect(-V,N);
      float viewSky=smoothstep(skyEdge-.03,skyEdge+.03,R.y+.025*pane);
      vec3 trees=vec3(.018,.049,.038)*(.58+vnoise(vec2(u,h)*5.+R.xy*7.));
      vec3 outside=mix(trees,vec3(.12,.30,.42),viewSky);
      outside=mix(outside,vec3(.14,.17,.19),smoothstep(.07,.26,-R.y));
      float slat=smoothstep(.415,.49,abs(fract(q.x*.34)-.5));
      float band=1.-smoothstep(.035,.07,abs(fract(q.y*.23)-.78));
      vec3 inside=mix(vec3(.012,.021,.027),vec3(.052,.063,.058),slat);
      inside+=vec3(1.,.83,.56)*band*(.065+.52*uNight)*(1.-slat);
      float shade=smoothstep(3.8,8.8,distance(P.xz,vec2(333.,698.)));
      totalEmissiveRadiance=(inside+outside*(.21+.41*pow(1.-nv,2.))*(1.-uNight))*(.64+.52*pane)*(.31+.69*shade);
      `);
  };
  return m;
}

// Bake the occlusion of the deep roof overhang into the stone and the
// brick, which are otherwise lit by the full hemisphere even in the porch.
function porchShade(mat) {
  const prev=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.onBeforeCompile=function(sh,renderer) {
    prev.call(this,sh,renderer);
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 recP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      float recR=length(recP.xz-vec2(333.,698.));
      float cover=(1.-smoothstep(4.95,7.48,recR))*(1.-smoothstep(-4.5,-4.,recP.y));
      outgoingLight*=1.-cover*.83;
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey=()=>key+'RecShade';
  return mat;
}

export function buildDedman(world) {
  if (!world.dedman) return;
  const { building, pool } = world.dedman;
  const group = new THREE.Group();
  group.name = NAME; group.position.y = Y;
  world.root.add(group);
  buildForecourt(world,world.root);
  // Batch by finish. Everything except the sign and cylindrical brickwork
  // uses world-space texture coordinates.
  const batches = new Map();
  function add(m,g) {
    if (!batches.has(m)) batches.set(m,[]);
    batches.get(m).push(g);
  }
  function mesh(m,g) {
    const obj = new THREE.Mesh(g,m);
    obj.castShadow = !m.userData.water; obj.receiveShadow = true;
    group.add(obj);
  }
  const finish = (color,roughness=.75,metalness=.04) => new THREE.MeshStandardMaterial({color,roughness,metalness});
  const brick = surfaceMaterial('brick',{color:'#ffe5cf'});
  const roundBrick = surfaceMaterial('brick',{color:'#ffe5cf',uv:true,side:THREE.DoubleSide});
  const stone = surfaceMaterial('stone',{color:'#e0d2ba',scale:.62});
  const roof = surfaceMaterial('stone',{color:'#dedfdc',scale:.48,roof:true});
  const paving = surfaceMaterial('stone',{color:'#d5bea4',scale:.48,roof:true});
  const bronze = finish('#42383a',.47,.54), rail = finish('#252932',.47,.55);
  const copper = finish('#4e505c',.47,.4), slate = finish('#50495a',.65,.16);
  const trim = finish('#dbd8cb',.4,.36), glass = recGlass();
  const dark = finish('#1c2630'), blue = finish('#305a86'), fabric = finish('#93bad5');
  for (const m of [brick,stone,trim,bronze,dark]) porchShade(m);
  const box = (m,x,y,z,w,h,d,a=0) => add(m,new THREE.BoxGeometry(w,h,d).rotateY(a).translate(x,y,z));
  const cyl = (m,x,y,z,r,h,n=16) => add(m,new THREE.CylinderGeometry(r,r,h,n).translate(x,y,z));
  const up = new THREE.Vector3(0,1,0);
  function rod(m,p,q,r=.028,n=6) {
    const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p)), len=v.length();
    const g = new THREE.CylinderGeometry(r,r,len,n);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,v.normalize()));
    add(m,g.translate(...p.map((c,i)=>(q[i]+c)/2)));
  }
  const pt = ([x,z],y) => [x,y,z];
  const local = (x,z,a) => (m,u,y,d,w,h,b) => box(m,...pt(offset(x,z,a,u,d),y),w,h,b,a);
  function block(pts,h,roofTop=false) {
    const col = world.addPolyCollider(pts,h+Y+(roofTop ? .15 : 0),NAME);
    if (roofTop) col.binfo = {pts,top:Y+h,ridge:Y+h,style:'rec',name:NAME};
  }
  function bar(p,q,y,h,w,m) {
    const dx=q[0]-p[0], dz=q[1]-p[1];
    box(m,(p[0]+q[0])/2,y,(p[1]+q[1])/2,Math.hypot(dx,dz)+.012,h,w,-Math.atan2(dz,dx));
  }
  function panel(m,pts,base,top) {
    const shape=new THREE.Shape(pts.map(([x,z])=>new THREE.Vector2(x,-z)));
    const geo=new THREE.ExtrudeGeometry(shape,{depth:top-base,bevelEnabled:false});
    add(m,geo.rotateX(-Math.PI/2).translate(0,base,0));
  }
  const footprint=toPts(building.p);
  const info={name:NAME,pts:footprint,cx:365,cz:660,minx:325.4,maxx:416,minz:598.4,maxz:725.5,
    h:Y+13.6,floor:Y,arrival:[...front(5.2,20.8),Math.PI*.75]};
  world.named.push(info);
  // The forecourt and outdoor pool belong to the same searchable place.
  // Extend its hit area without expanding the solid building footprint.
  world.named.push({ name:NAME, area:true, minx:302, maxx:349, minz:644, maxz:720,
    pts:[...west, front(-9,13),front(-9,21.6),front(7,21.6),front(7,13),
      ...arc(14.76,.56,2.31,26),[348,692],[348,645]] });

  world.bInfo.push({...info,style:'rec',F:Y,top:info.h,area:7500,main:true});
  // A bank of tall lights behind projecting mullions. Local +Z faces out.
  function lights(x,z,a,w,y,h,n,door=false) {
    const at=local(x,z,a);
    at(dark,0,y+h/2,.035,w+.22,h+.2,.11);
    at(glass,0,y+h/2,.105,w,h,.05);
    for(let i=0;i<=n;i++) at(trim,w*(i/n-.5),y+h/2,.18,i===0||i===n ? .12 : .068,h+.08,.14);
    for (const f of [0,door ? .77 : .63,1]) at(trim,0,y+h*f,.18,w+.12,.074,.14);
    if(door) {
      for(let i=1;i<n;i+=2) for(const s of [-1,1]) {
        const u=w*(i/n-.5)+s*.13;
        at(bronze,u,1.14,.32,.038,.53,.05);
        for(const yy of [.9,1.38]) at(bronze,u,yy,.25,.04,.04,.16);
      }
      at(trim,0,.1,.18,w,.17,.12);
    } else at(stone,0,y-.09,.13,w+.38,.16,.37);
  }
  function hall(x,z,w,d,h) {
    box(brick,x+w/2,(h-2)/2,z+d/2,w,h+2,d);
    box(stone,x+w/2,-.35,z+d/2,w+.1,2.04,d+.1);
    for (const yy of [h-1.42,h-.08]) box(stone,x+w/2,yy,z+d/2,w+.17,.13,d+.17);
    box(roof,x+w/2,h+.035,z+d/2,w-.32,.07,d-.32);
    for(const s of [-1,1]) {
      box(stone,x+w/2,h+.16,z+d/2+s*(d/2-.06),w+.23,.32,.28);
      box(stone,x+w/2+s*(w/2-.06),h+.16,z+d/2,.28,.32,d-.15);
    }
    block(rect(x,z,w,d),h+.07,true);
  }
  hall(351.8,611.3,64.2,38.9,13.6);
  hall(368.3,598.4,32.2,13,11.8);
  hall(368.1,650.2,32.7,67.2,12.1);
  // Projecting end bay on the athletics wing.
  hall(364.7,709.6,3.4,7.8,10.47);
  lights(364.7,713.5,-Math.PI/2,4.8,5.13,2.55,5);
  lights(364.7,713.5,-Math.PI/2,4.8,1.14,2.62,5);
  box(stone,364.6,4.45,713.5,.35,.17,7.94);
  for (const z of [710.07,716.93]) {
    box(brick,364.48,4.74,z,.56,8.56,.77);
    box(stone,364.48,8.98,z,.73,.18,.94);
  }
  hall(374.8,717.4,18.1,8,9.2);
  hall(333.3,644.5,34.8,13.96,11.24);
  hall(342,658.46,26.1,39.54,9.42);
  hall(333,676,9,22,8.28);
  hall(327.5,658.5,14.5,17.5,8.96);
  for(const z of [617,626.5,636,651.8,659.2,667.6,676,684.4,692.8,701.2,709.6]) {
    if(z===709.6) continue;
    const x=z<644?351.8:z<657?333.3:368.1;
    lights(x,z,-Math.PI/2,z>657?6.87:7.5,z<644?6.8:5.52,2,7);
  }
  for (const x of [359,370,381,392,403]) lights(x,611.3,Math.PI,8.6,6.7,2.4,7);
  for (const z of [620,632,644,658,670,682,694,706]) lights(z<650?416:400.8,z,Math.PI/2,8.2,6.7,2.3,7);
  lights(383.85,725.4,0,7,0,3.6,6,true);
  // Pool hall gable, end wall and glazed doors.
  const gable=new THREE.Shape([new THREE.Vector2(-8.75,0),new THREE.Vector2(8.75,0),new THREE.Vector2(0,2.52)]);
  add(brick,new THREE.ExtrudeGeometry(gable,{depth:14.65,bevelEnabled:false}).rotateY(-Math.PI/2).translate(342,9,667.25));
  for(const s of [-1,1]) {
    const slope=-s*Math.atan2(2.52,8.75);
    for(const [x,w,h,m] of [[334.65,14.85,.16,slate],[327.29,.29,.27,stone]]) {
      add(m,new THREE.BoxGeometry(w,h,9.44).rotateX(-slope).translate(x,10.29,667.25+s*4.43));
    }
  }
  const face=local(327.5,667.25,-Math.PI/2);
  face(stone,0,3.52,.14,11,.86,.34);
  for (const u of [-5.45,-1.54,1.54,5.45]) face(stone,u,3.72,.16,.32,7.56,.38);
  for (const u of [-3.5,0,3.5]) {
    lights(327.5,667.25+u,-Math.PI/2,u===0?2.7:3.55,0,3.15,4,true);
    lights(327.5,667.25+u,-Math.PI/2,u===0?2.7:3.55,4,u===0?3.32:3.16,4);
  }
  // Shallow segmental arch over the central lights.
  const arcTop = new THREE.Shape();
  arcTop.moveTo(-1.39,0); arcTop.quadraticCurveTo(0,1.55,1.39,0);
  add(glass,new THREE.ShapeGeometry(arcTop).rotateY(-Math.PI/2).translate(327.36,7.34,667.25));
  for(let i=-8;i<8;i++) {
    const u=i/8,v=(i+1)/8;
    rod(stone,[327.27,8.14-.79*u*u,667.25+u*1.43],[327.27,8.14-.79*v*v,667.25+v*1.43],.108,8);
  }
  for(const u of [-.675,0,.675]) face(trim,u,7.64,.2,.067,.69-.28*u*u,.1);
  add(stone,new THREE.CylinderGeometry(.46,.46,.13,32).rotateZ(Math.PI/2).translate(327.29,10.07,667.25));
  for (const [x,z,w] of [[353,670,11],[378,659,13],[385,694,8],[363,623,8],[393,636,7]]) {
    const h=x<368&&z>650?9.49:z<650?13.67:12.77;
    box(brick,x,h+.78,z,w,1.55,6);
    box(roof,x,h+1.62,z,w+.28,.16,6.25);
    for(const s of [-1,1]) {
      const xx=x+s*w*.23;
      box(rail,xx,h+2.24,z,w*.34,1.2,2);
      for(let j=0;j<7;j++) box(trim,xx,h+1.81+.15*j,z,w*.34+.04,.055,2.04);
      box(roof,xx,h+2.9,z,w*.34+.14,.12,2.12);
      cyl(rail,xx,h+2.98,z,.7,.06,20);
      cyl(trim,xx,h+.43,z+4.78,.3,.81);
      cyl(rail,xx,h+.82,z+4.78,.39,.12);
    }
  }

  const lamp = new THREE.MeshStandardMaterial({color:0xe8d5aa,emissive:0xffd18a,emissiveIntensity:.86});
  // Round-topped gym windows. Individual stone voussoirs follow the arch.
  function arched(x,z,a) {
    const at=local(x,z,a), r=1.06, spring=4.33;
    at(glass,0,3.04,.13,r*2,2.6,.14);
    add(glass,new THREE.CircleGeometry(r,26,0,Math.PI).rotateY(a).translate(...pt(offset(x,z,a,0,.2),spring)));
    for(const s of [-1,1]) at(stone,s*(r+.1),3.04,.19,.21,2.65,.36);
    for (let j=0;j<13;j++) {
      const t=Math.PI*(j+.5)/13;
      add(stone,new THREE.BoxGeometry(.278,j===6 ? .4 : .23,.36).rotateZ(t-Math.PI/2).rotateY(a)
        .translate(...pt(offset(x,z,a,(r+.1)*Math.cos(t),.2),spring+(r+.1)*Math.sin(t))));
    }
    for(const u of [-.52,0,.52]) {
      const h=2.6+Math.sqrt(r*r-u*u);
      at(trim,u,1.74+h/2,.25,.066,h,.07);
    }
    for(const y of [2.55,3.43,spring]) at(trim,0,y,.25,2.12,.058,.08);
    at(stone,0,1.69,.13,2.66,.2,.55);
  }
  for (const x of [342,345.6,349.2,352.8,356.4,360,363.6,367.2]) arched(x,698,0);
  for (const z of [679.5,683.1,686.7,690.3]) arched(333,z,-Math.PI/2);
  // Raised return, roof lantern and high ribbon windows of the gym.
  hall(346,649,13,8.4,13.55);
  box(glass,352.5,13.75,653.2,10.6,.49,5.8);
  for(const s of [-1,1]) {
    add(trim,new THREE.BoxGeometry(10.9,.1,3.17).rotateX(.29*s).translate(352.5,14.44,653.2+s*1.48));
    for(let j=-4;j<=4;j++) add(rail,new THREE.BoxGeometry(.046,.13,3.2).rotateX(.29*s).translate(352.5+j*1.12,14.48,653.2+s*1.48));
  }
  for(const z of [663.4,671.8,680.2,688.6,697,705.4,713.8]) {
    box(brick,368.07,5.96,z,.38,11.88,.55);
    box(bronze,367.85,6.06,z,.094,12.12,.1);
  }
  // A recessed bank of doors with glazed returns that splay out to
  // meet the drum. Leave the covered path in front of them open.
  const vestibule = [front(-6.76,2.18),front(-3.5,.22),front(3.5,.22),front(6.76,2.18),
    front(6.76,-2.8),front(3.5,-4),front(-3.5,-4),front(-6.76,-2.8)];
  panel(brick,vestibule,-.25,5.2); block(vestibule,5.2);
  lights(...front(0,.22),A,5.9,.01,3.7,6,true);
  const entry=local(333,698,A);
  entry(rail,0,3.97,.57,6.66,.18,.98);
  for (const s of [-1,1]) {
    lights(...front(s*5.13,1.2),A-s*Math.atan2(1.96,3.26),3.36,.52,3.17,4);
    entry(trim,s*3.23,2.12,.3,.24,4.3,.25);
    entry(dark,s*2.25,2.72,.44,.6,.37,.055);
  }
  // Cylindrical UVs in metres keep the mortar courses continuous.
  function drum(r,y,h,start=-Math.PI,end=Math.PI) {
    const geom = new THREE.CylinderGeometry(r,r,h,Math.ceil(112*(end-start)/TAU),1,true,A+start,end-start);
    const uv = geom.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*r*(end-start),y+uv.getY(i)*h);
    mesh(roundBrick,geom.translate(333,y+h/2,698));
  }
  for(const s of [-1,1]) {
    const a=s<0?-1.19:.52, b=s<0?-.52:1.19;
    const pier=[...arc(7.38,a,b,17),...arc(6.41,b,a,17)];
    block(pier,5.13);
    panel(stone,pier,-.08,1.06);
    panel(brick,[...arc(7.28,a,b,17),...arc(6.38,b,a,17)],1,5.15);
    drum(7.32,1.03,4.1,a,b);
    for(const t of [a,b]) {
      const [x,z]=polar(7.1,t);
      box(stone,x,.56,z,.78,1.12,.78,A+t);
      cyl(stone,x,2.96,z,.254,3.86,24);
      for(const yy of [1.11,1.24,4.83,4.99]) cyl(stone,x,yy,z,.323,.11,24);
      world.addCircleCollider(x,z,.42,Y+5);
    }
    const at=local(...polar(7.39,s*.68),A+s*.68);
    at(bronze,0,2.46,.03,.17,.5,.12);
    at(rail,0,2.73,.23,.35,.12,.5);
    at(lamp,0,2.6,.28,.24,.19,.26);
  }
  // Stepped limestone fascia and a darker recessed soffit, visible from
  // both stairways. The mullions remain illuminated behind the columns.
  cyl(stone,333,5.14,698,7.59,.32,112);
  cyl(bronze,333,4.99,698,7.42,.06,112);
  cyl(stone,333,4.966,698,7.28,.045,112);
  for (const r of [5.42,6.2]) {
    const ring=new THREE.TorusGeometry(r,.035,5,96).rotateX(Math.PI/2);
    add(bronze,ring.translate(333,4.942,698));
  }
  drum(7.48,5.3,2.37);
  for (const [r,y,h] of [[7.59,6.1,.13],[7.63,7.68,.2],[7.14,8.23,.99]]) cyl(y>8?bronze:stone,333,y,698,r,h,112);
  mesh(nameplate(),new THREE.CylinderGeometry(7.51,7.51,.94,44,1,true,A-.496,.992).translate(333,6.88,698));
  const silhouette = i => new THREE.Vector2(7.2*i/12,10.91-2.16*(i/12)**1.81);
  add(copper,new THREE.LatheGeometry(Array.from({length:13},(_,i)=>silhouette(12-i)),96).translate(333,0,698));
  cyl(bronze,333,8.74,698,7.24,.13,96);
  for(let i=0;i<72;i++) {
    const seam=[];
    for (let j=1;j<=12;j++) {
      const {x:r,y}=silhouette(j);
      seam.push(new THREE.Vector3(...pt(polar(r,i*TAU/72),y+.018)));
    }
    add(bronze,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam),12,.03,4));
  }
  cyl(rail,333,10.95,698,.65,.14,32);
  cyl(copper,333,11.06,698,.4,.12,32);
  world.addHeightPatch(325,341,690,706,(x,z,refY)=>{
    if (refY==null || refY<Y+8) return null;
    const t=Math.hypot(x-333,z-698)/7.2;
    return t<=1 ? Y+10.91-2.16*t**1.81 : null;
  });
  // Terrace with a real opening for the water and a continuous retaining wall.
  const contour = pts => pts.map(([x,z])=>new THREE.Vector2(x,-z));
  const terrace = new THREE.Shape(contour(upperDeck));
  if (pool) terrace.holes.push(new THREE.Path(contour(pool)));
  add(paving,new THREE.ExtrudeGeometry(terrace,{depth:1.6,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,-1.6,0));
  world.addHeightPatch(302,349,644,714,(x,z)=>pointInPoly(x,z,upperDeck)?Y:null);
  cyl(stone,333,.017,698,7.74,.034,96);
  cyl(bronze,...pt(front(0,4.18),.039),1.59,.018,64);
  cyl(dark,...pt(front(0,4.18),.051),1.47,.012,64);
  for(const t of [-1.57,-1.07,-.56,0,.56,1.07,1.57]) {
    cyl(rail,...pt(polar(5.8,t),4.931),.174,.055);
    cyl(lamp,...pt(polar(5.8,t),4.896),.13,.028);
  }
  function fence(points,h,solid=false,base=0) {
    for (let i=1;i<points.length;i++) {
      const p=points[i-1],q=points[i];
      const n=Math.ceil(Math.hypot(p[0]-q[0],p[1]-q[1])/(solid ? .15 : 1.4));
      for(const yy of [.14,h-.05]) bar(p,q,base+yy,.047,.05,rail);
      for(let k=0;k<n;k++) {
        const x=p[0]+(q[0]-p[0])*k/n, z=p[1]+(q[1]-p[1])*k/n;
        const t=k===0 ? .057 : .021;
        box(rail,x,base+h/2,z,t,h,t);
      }
      const a=-Math.atan2(q[1]-p[1],q[0]-p[0]);
      block([offset(...p,a,0,-.04),offset(...q,a,0,-.04),offset(...q,a,0,.04),offset(...p,a,0,.04)],h+base);
    }
    if (!solid) box(rail,...pt(points.at(-1),base+h/2),.057,h,.057);
  }
  fence(west,1.76,true);
  fence([west[0],[333,645]],1.76,true);
  for (let i=1;i<west.length;i++) {
    const p=west[i-1],q=west[i];
    bar(p,q,-.31,.87,.59,brick);
    bar(p,q,.16,.14,.7,stone);
    const a=-Math.atan2(q[1]-p[1],q[0]-p[0]);
    const length=Math.hypot(q[0]-p[0],q[1]-p[1]);
    const g=new THREE.BoxGeometry(.94,.85,length+.19,3,3,3).rotateY(a+Math.PI/2);
    add(hedgeMaterial(),g.translate((p[0]+q[0])*.5-.72,-.06,(p[1]+q[1])*.5));
  }
  // Split stair with a central planting bed and paired metal handrails.
  const count=7, tread=.41, rise=.153;
  for(let j=0;j<count;j++) {
    const y=-rise*(j+1), d=13+(j+.5)*tread;
    entry(paving,-1,y-.41,d,16,.82,tread);
    entry(stone,-1,y-.038,d+tread/2,16,.076,.066);
  }
  world.addHeightPatch(314,330,699,716,(x,z)=>{
    const d=(333-x+z-698)*Math.SQRT1_2, u=(x-333+z-698)*Math.SQRT1_2;
    return Math.abs(u+1)<=8 && d>=13 && d<13+count*tread ? Y-rise*(1+Math.floor((d-13)/tread)) : null;
  });
  for(const u of [-8.55,-6.1,-3.83,1.85,4.16,6.55]) {
    const p=front(u,12.8), q=front(u,16.15);
    block([front(u-.035,12.8),front(u+.035,12.8),front(u+.035,16.15),front(u-.035,16.15)],.91);
    for(const yy of [.5,.94]) rod(rail,pt(p,yy),pt(q,yy-count*rise),.035);
    for(const d of [12.8,14.4,16.15]) {
      const y=-(d-12.8)*count*rise/3.35;
      rod(rail,pt(front(u,d),y-.16),pt(front(u,d),y+.94),.036);
    }
  }
  // Follow the fall of the two flights with the median's brick edging.
  for (const [u,w] of [[-1,4.94],[-9.69,2.02],[7.81,1.97]]) {
    const median=u===-1;
    const length=median ? 3.58 : 5.22;
    const d=median ? 14.61 : 14.88;
    const slope=median ? .329 : .087;
    function course(m,y,width,h,len) {
      const shape=new THREE.BoxGeometry(width,h,len);
      const pos=shape.attributes.position;
      for(let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)-slope*(d+pos.getZ(i)-13));
      shape.computeVertexNormals();
      add(m,shape.rotateY(A).translate(...pt(front(u,d),y)));
    }
    course(brick,median?-.52:-.46,w,1.3,length);
    course(stone,median ? .139 : .197,w+.08,.07,length+.04);
    course(median?brick:hedgeMaterial(),median ? .193 : .285,w-.36,.122,length-.33);
    const left=u-w/2,right=u+w/2;
    block([front(left,d-length/2),front(right,d-length/2),front(right,d+length/2),front(left,d+length/2)],.65);
  }
  // A pair of concentric ramps winds down from the stair landing. Match
  // the grade in the mesh, rail footings and collision height function.
  const rampY = t => -.62 * THREE.MathUtils.clamp((t-.97)/1.34,0,1);
  const rampAngle = (x,z) => Math.atan2(x-333,z-698)-A;
  const onRamp = (x,z) => {
    const r=Math.hypot(x-333,z-698), t=rampAngle(x,z);
    return r>=9.38 && r<=14.76 && t>=.56 && t<=2.31001;
  };
  world.addHeightPatch(329,349,698,714,(x,z)=>onRamp(x,z)?Y+rampY(rampAngle(x,z)):null);
  const slopeParts = new Map();
  for(const m of [paving,brick,stone,rail]) slopeParts.set(m,batches.get(m).length);
  const rails = [[9.45,8,32],[12.16,3,27],[14.4,1,27]];
  const turn = i => .56 + 1.75*i/32;
  for(let i=0;i<32;i++) {
    const t=turn(i), end=turn(i+1);
    panel(paving,[polar(9.43,t),polar(14.76,t),polar(14.76,end),polar(9.43,end)],-1.5,0);
    for (const [r,first,last] of rails) {
      if (i < first || i >= last) continue;
      const a=polar(r,t), b=polar(r,end);
      bar(a,b,.103,.206,.32,brick);
      bar(a,b,.224,.056,.35,stone);
    }
  }
  for (const [r,first,last] of rails) fence(arc(r,turn(first),turn(last),last-first),1.04,false,.2);
  for(const [m,start] of slopeParts) for(const part of batches.get(m).slice(start)) {
    const pos=part.attributes.position;
    for(let i=0;i<pos.count;i++) pos.setY(i,pos.getY(i)+rampY(rampAngle(pos.getX(i),pos.getZ(i))));
    part.computeVertexNormals();
  }
  // The last two metres are a shared landing where both lanes turn
  // east toward the walk. The rear retaining wall is flush with the gym.
  panel(paving,[polar(9.43,2.31),polar(14.76,2.31),[347.75,697.8],[342.42,697.8]],-1.35,-.62);
  const apron = [polar(14.74,2.31),polar(14.74,2.04),[349.5,701.7],[349.5,698]];
  panel(paving,apron,-1.22,-.54);
  world.addHeightPatch(347,350,698,703,(x,z)=>pointInPoly(x,z,apron)?Y-.54:null);
  fence([west.at(-1),front(-9,13)],1.76,true);

  if (pool) {
    const water=world.flatPolyGeo([pool],-.09,new THREE.Color('white'));
    mesh(waterMaterial({swim:true,deep:.68,floorMap:poolTiles(),bounds:[308,658,13,20]}),water);
    for (let i=0;i<pool.length;i++) bar(pool[i],pool[(i+1)%pool.length],-.073,.19,.33,stone);
    block(pool,.42);
  }
  // Poolside loungers face the water. Use thin frames beneath the sling.
  for(let i=0;i<15;i++) {
    const z=659.96+i*1.07, x=322.26+.12*Math.sin(i*1.4);
    box(blue,x-.29,.38,z,1.42,.079,.69);
    add(blue,new THREE.BoxGeometry(.82,.08,.69).rotateZ(.68).translate(x+.72,.63,z));
    for(const s of [-1,1]) {
      const l=z+s*.363;
      rod(trim,[x-1.01,.38,l],[x+.42,.38,l]);
      rod(trim,[x+.42,.38,l],[x+1.06,.89,l]);
      for (const k of [-.77,.65]) rod(trim,[x+k*.65,.37,l],[x+k,.02,l]);
    }
  }
  block(rect(321.1,659.5,2.34,15.95),.64);
  const umbrellas = [[312,653.6],[316.8,682.4],[324,650]];
  for(const [x,z] of umbrellas) {
    cyl(rail,x,1.38,z,.041,2.78);
    cyl(blue,x,.81,z,.84,.08,32);
    add(fabric,new THREE.ConeGeometry(1.62,.52,8).translate(x,2.51,z));
    for(let j=0;j<8;j++) {
      const a=j*TAU/8;
      rod(blue,[x,2.8,z],[x+Math.sin(a)*1.62,2.25,z+Math.cos(a)*1.62],.021);
    }
    for(const s of [-1,1]) {
      box(blue,x+s*1.13,.48,z,.54,.08,.55);
      box(blue,x+s*1.39,.77,z,.065,.54,.55);
      for(const t of [-1,1]) box(rail,x+s*1.13,.235,z+t*.19,.47,.464,.032);
    }
    world.addCircleCollider(x,z,1.26,Y+1.18);
  }
  // Planting, benches, tables and their paving insets.
  const earth=finish('#614630'), turf=finish('#778343'), straw=finish('#d3b97b');
  let seed=97;
  function rand() {
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    return seed/4294967296;
  }
  // Curved ribbons widen at the root and taper to a point. The outer
  // leaves arch lower. The taller stalks carry light, branched seed heads.
  const sage=finish('#9da343'), blades = new Map([[straw,[]],[turf,[]],[sage,[]]]);
  function bunch(x,y,z,r) {
    for(let i=0;i<108;i++) {
      const a=rand()*TAU, plume=i%11===0, s=plume?.2+.37*rand():rand();
      const h=r*(plume?1.04+.33*rand():.69+rand()*.51), w=plume?.007:.009+.012*rand();
      const q=(t,d=0)=>pt(offset(x,z,a,d,r*s*(.14+.92*t*t)),y+h*(t-.58*s*t*t));
      const list=blades.get(plume?straw:i%4===0?sage:turf);
      let l=q(0,-w),b=q(0,w);
      for (const t of [.36,.67,.87,1]) {
        const width=w*(1-t*t), L=q(t,-width),B=q(t,width);
        list.push(...l,...b,...L);
        if (t<1) list.push(...L,...b,...B);
        l=L; b=B;
      }
      if (!plume) continue;
      const p=q(1), seed=blades.get(straw);
      for(let k=0;k<13;k++) {
        const t=k/13, theta=a+2.4*k;
        const stem=(f,d)=>pt(offset(p[0],p[2],theta,d,.058*f*(1-t)),p[1]+r*(.236*t+.108*f));
        seed.push(...stem(0,0),...stem(.5,.013),...stem(1,0),...stem(0,0),...stem(1,0),...stem(.5,-.013));
      }
    }
  }
  for(const u of [-9.69,7.81]) for(let i=0;i<9;i++) {
    const [x,z]=front(u,12.68+i*.53);
    bunch(x,.29-i*.046,z,.81+rand()*.53);
  }
  for(let i=0;i<16;i++) {
    const t=.94+i*.071, [x,z]=polar(16.21,t);
    const y=terrainHeight(x,z)-Y;
    add(hedgeMaterial(),new THREE.IcosahedronGeometry(1.38+rand()*.26,2).scale(1,.69+.16*rand(),1).translate(x,y+.55,z));
    world.addCircleCollider(x,z,1.28,Y+y+1.54);
  }
  // Screen the service court. A pedestrian cut-through remains between
  // the walk and the red brick wing.
  for(let j=0;j<10;j++) {
    const z=700.6+j*1.5, x=365.3+.58*Math.sin(j*.9);
    const y=terrainHeight(x,z)-Y;
    const r=.98+rand()*.54;
    add(hedgeMaterial(),new THREE.IcosahedronGeometry(r,2).scale(1,1.02,1).translate(x,y+.84,z));
    world.addCircleCollider(x,z,r*.87,Y+y+1.6);
  }
  for (const [u0,d0,u1,d1] of [[-10.04,17.9,-15.2,25.7],[8.35,18,9.55,23.4],[-20.4,23.6,-11.3,16.1]]) {
    for(let i=0;i<26;i++) {
      const f=i/26,[x,z]=front(u0+(u1-u0)*f+rand()*.61,d0+(d1-d0)*f+rand()*.6);
      bunch(x,terrainHeight(x,z)-Y,z,.57+rand()*.39);
    }
  }
  // Crape myrtle beds beside the gate and the pool hall.
  for(const [x,z,r] of [[324,691,3.7],[317.5,647.5,2.51],[353.8,701,1.75]]) {
    cyl(brick,x,-.14,z,r,1.07,48);
    cyl(stone,x,.4,z,r+.025,.085,48);
    cyl(earth,x,.45,z,r-.29,.05,48);
    for(let i=0;i<30;i++) {
      const a=TAU*i/30;
      const px=x+(r-.58)*Math.cos(a), pz=z+(r-.58)*Math.sin(a);
      add(hedgeMaterial(),new THREE.IcosahedronGeometry(.51+rand()*.38,1).translate(px,.62,pz));
      if(i%2===0) bunch(px,1.07,pz,.57+rand()*.35);
    }
    world.addCircleCollider(x,z,r,Y+.91);
  }
  for(const [mat,verts] of blades) {
    mat.side=THREE.DoubleSide;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    g.computeVertexNormals();
    add(mat,g);
  }
  const paver = surfaceMaterial('brick',{color:'#ebc2b4',scale:1.22});
  for(const [x,z] of umbrellas) {
    cyl(stone,x,.012,z,2.68,.024,40);
    cyl(paver,x,.031,z,2.52,.02,40);
  }
  // Curved limestone terraces and raised flower pots at the shallow side.
  for(const [a,b,r] of [[5,21,1.08],[4,22,.54]]) {
    const band=west.slice(a,b).map(([x,z])=>[x+r,z]);
    for(let i=1;i<band.length;i++) {
      const p=band[i-1],q=band[i], h=r>1 ? .32 : .64;
      bar(p,q,h*.5,h,.63,stone);
      bar(p,q,h,.08,.67,trim);
    }
  }
  for (let j=9;j<20;j+=2) {
    const [px,z]=west[j], x=px+1.87;
    add(stone,new THREE.CylinderGeometry(.39,.28,.41,16).translate(x,.21,z));
    cyl(earth,x,.43,z,.33,.024);
    bunch(x,.45,z,.48);
    for(let i=0;i<12;i++) add(straw,new THREE.IcosahedronGeometry(.069,0).translate(x+rand()*.48-.24,.76+rand()*.18,z+rand()*.48-.24));
  }
  // Soft local contact where narrow furniture and trees meet the paving.
  // This survives the lower graphics tier with moving shadows disabled.
  const aoMap = canvasMap(64,64,g=>{
    const color=g.createRadialGradient(32,32,0,32,32,32);
    color.addColorStop(0,'#271b18b0'); color.addColorStop(.52,'#271b185b'); color.addColorStop(1,'#271b1800');
    g.fillStyle=color; g.fillRect(0,0,64,64);
  });
  const shadows=[];
  const shadeAt=(x,z,w,d,y=.012)=>shadows.push(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2).translate(x,y,z));
  for(let i=0;i<15;i++) shadeAt(322.29,659.96+i*1.07,3.6,1.45);
  for(const [x,z] of umbrellas) shadeAt(x,z,4.98,3,.058);
  for(const [x,z,r] of [[324,691,10.3],[317.5,647.5,6.35],[353.8,701,4.8]]) shadeAt(x,z,r,r);
  for(const s of [-1,1]) shadeAt(...polar(7.08,.45*s),1.9,1.9,.047);
  const contact=new THREE.Mesh(mergeParts(shadows),new THREE.MeshBasicMaterial({map:aoMap,transparent:true,depthWrite:false,opacity:.66}));
  contact.userData.skipMirror=true;
  group.add(contact);
  for(const [m,list] of batches) {
    mesh(m,mergeParts(list,['position','normal']));
  }
  blades.clear();
  batches.clear();
}
