import { appointments } from './rotundaRooms.js';
import * as T from 'three';
import * as K from './classical.js';
import { mergeParts } from './mergeParts.js';
import { bar } from './furniture.js';
import { slim } from './lite.js';
import { seal, finishes } from './rotundaFinish.js';
import { X,Z,level,steps,run,well } from './rotundaPlan.js';

const pi=Math.PI, tau=2*pi, ivory=0xf6ebd6, stone=0xe0cdb4, plaster=0xebd9bd, dark=0x332621;
const walnut=0x613723, brass=0xb68b47, charcoal=0x2e3031, border=0x776044;
const glass=new T.Color(1.45,1.83,2.31), bulb=new T.Color(3.7,2.65,1.48);
const sides=[-1,1];
const polar=(r,y,a)=>[Math.sin(a)*r,y,Math.cos(a)*r];
const circle=(r,y,rad)=>new T.TorusGeometry(r,rad,6,96).rotateX(pi/2).translate(0,y,0);

export function buildInterior(scene,F) {
  const room=new T.Group();
  room.name='Dallas Hall Rotunda';
  room.position.set(X,F,Z);
  const mat=finishes(room.userData.light={value:0});
  mat.userData.origin=room.position;
  const parts=[];
  function add(col,g) {
    const c=new T.Color(col),n=g.attributes.position.count;
    const a=new Float32Array(n*3);
    for(let i=0;i<n;i++) c.toArray(a,i*3);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    if(g.type==='BoxGeometry' && g.parameters.depth>=.07 && g.parameters.width>=.09) {
      g.computeBoundingBox();
      const centre=g.boundingBox.getCenter(new T.Vector3()), size=g.boundingBox.getSize(new T.Vector3());
      mat.userData.stamp(...centre.toArray(),...size.toArray());
    }
    parts.push(g);
  }
  const box=(col,...args)=>add(col,K.box(...args));
  const cylinder=(col,r,h,x,y,z,n=16)=>add(col,new T.CylinderGeometry(r,r,h,n).translate(x,y,z));
  const beam=(col,a,b,r)=>add(col,bar(a,b,r));
  const ring=(col,profile)=>add(col,K.lathe(profile,96));
  const sphere=(col,r,x,y,z)=>add(col,new T.SphereGeometry(r,12,8).translate(x,y,z));
  const batch=()=>{
    room.add(new T.Mesh(mergeParts(parts,['position','normal','color']),mat));
    parts.length=0;
  };
  const slab=(col,y,r)=>{
    const shape=new T.Shape();
    shape.moveTo(-9.54,-9.72);shape.lineTo(9.54,-9.72);shape.lineTo(9.54,8.13);shape.lineTo(-9.54,8.13);
    const hole=new T.Path();hole.absarc(0,0,r,0,tau,true);
    shape.holes.push(hole);
    add(col,new T.ShapeGeometry(shape,24).rotateX(-pi/2).translate(0,y,0));
  };
  // A common stone datum extends out to the bronze threshold.
  box(stone,19.2,.18,17.96,0,-.09,.82);
  box(border,2.75,.08,.56,0,-.036,9.95);
  slab(stone,level,well);slab(plaster,level-.37,well);
  slab(ivory,9.56,5.49);
  ring(ivory,[[well+.25,4.33],[well,4.33],[well,4.8],[well+.19,4.8]]);
  for(const [y,r] of [[0,3.16],[0,3.36],[0,4.84],[level,5.99],[level,6.14]]){
    add(r===3.16?dark:border,new T.RingGeometry(r,r+.069,128).rotateX(-pi/2).translate(0,y+.006,0));
  }
  const mosaic=new T.Mesh(new T.CircleGeometry(2.58,128).rotateX(-pi/2),
    new T.MeshBasicMaterial({map:seal(),polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  mosaic.position.y=.006;
  room.add(mosaic);
  for (let i=0;i<48;i++){
    const a=i*tau/48;
    add(i%2?border:brass,K.box(.16,.006,.16).rotateY(pi/4).translate(0,.004,2.87).rotateY(a));
  }
  // Piers below the balcony. Use the same angular pitch for the
  // stair sightline, upper lights, rim rosettes and the dome ribs.
  const column=K.column('tuscan',.351,4.32);
  for(let j=0;j<8;j++){
    const a=(j+.5)*pi/4;
    const [x,,z]=polar(5.76,0,a);
    add(ivory,column.clone().translate(x,0,z));
    mat.userData.stamp(x,2.17,z,.62,4.34,.62);
    mat.userData.stamp(x,7.1,z,.45,4.8,.45);
    add(brass,circle(.327,3.97,.024).translate(x,0,z));
    add(ivory,K.box(1.05,.16,1.05,x,4.32,z));
    add(stone,K.box(.47,4.4,.47,x,7.43,z));
    box(ivory,.72,.17,.72,x,9.48,z);
    box(ivory,.65,.23,.65,x,5.16,z);
    cylinder(ivory,.264,4.23,x,7.32,z);
    box(ivory,.68,.26,.68,x,4.94,z);
  }
  for(const y of [4.37,4.67,4.8,9.57,9.78]){
    const r=y<5?well:5.49;
    ring(ivory,[[r+.2,y-.07],[r-.035,y-.07],[r-.09,y+.01],[r-.09,y+.048],[r+.23,y+.048]]);
    add(brass,circle(r-.027,y-.083,.018));
  }
  // Black iron gallery guard and a polished continuous handrail.
  const rim=well+.2;
  for(let j=0;j<112;j++){
    const a=j*tau/112;
    add(charcoal,K.box(j%7 ? .027:.065,1.07,.046,0,level+.53,rim).rotateY(a));
    if (j%7===0) sphere(brass,.076,...polar(rim,level+1.13,a));
    if (j%2===0) {
      const loop=new T.TorusGeometry(.236,.019,5,14).scale(.93,1.46,1);
      add(charcoal,loop.translate(0,level+.54,rim).rotateY(a+tau/112));
    }
  }
  for (const y of [.092,.926,1.04]) add(y>1?walnut:charcoal,circle(rim,level+y,y>1 ? .064:.028));
  add(brass,circle(rim,level+.99,.027));

  // Recessed lantern windows and a shallow coffered dome below the roof deck.
  ring(plaster,[[5.54,9.51],[5.54,10.76],[5.21,10.99],[4.3,11.58],[3.1,11.98],[1.31,12.34],[0,12.38]]);
  for(let i=0;i<24;i++){
    const a=i*tau/24;
    const bay=(c,w,h,r,y,d)=>add(c,K.box(w,h,d,0,y,r).rotateY(a));
    bay(border,1.14,1.02,5.45,10.21,.07);
    bay(glass,.99,.87,5.39,10.21,.05);
    bay(ivory,.045,.89,5.35,10.21,.056);
    bay(ivory,1,.048,5.35,10.24,.056);
    add(ivory,K.box(.19,1.27,.19,0,10.21,5.385).rotateY(a+pi/24));
    const b=a+pi/24;
    for(const [[r,y],[R,h]] of [
      [[5.28,10.84],[4.23,11.48]],[[4.23,11.48],[3.03,11.89]],[[3.03,11.89],[1.25,12.23]]
    ]) beam(ivory,polar(r,y,b),polar(R,h,b),.065);
    sphere(brass,.089,...polar(3.66,11.62,a));
  }
  for (const [r,y] of [[5.34,10.76],[5.22,10.85],[4.23,11.5],[3.03,11.9],[1.25,12.22]]){
    add(ivory,circle(r,y,.091));add(brass,circle(r-.086,y,.015));
  }
  cylinder(glass,1.22,.05,0,12.22,0,48);
  // Suspended brass electroliers with opal globes and turned sockets.
  cylinder(brass,.045,2.06,0,11.2,0);
  add(brass,K.lathe([[.02,8.63],[.23,8.74],[.17,8.84],[.07,9],[.05,10],[.21,10.1],[.14,10.32],[.02,10.4]],24));
  for(const [r,y,n] of [[1.56,8.91,16],[.85,9.7,8]]){
    for(const h of [y,y-.13]) add(brass,circle(r,h,.038));
    for(let j=0;j<n;j++){
      const a=j*tau/n;
      if(j%2===0) beam(brass,[0,10.23,0],polar(r,y,a),.017);
      if(j%4===0) beam(brass,[0,y-.12,0],polar(r,y-.12,a),.029);
      cylinder(brass,.077,.21,...polar(r,y-.05,a));
      sphere(bulb,.14,...polar(r,y+.16,a));
    }
  }
  // A low stone curb anchors the balusters.
  ring(stone,[[5.15,level],[5.15,level+.084],[5.44,level+.084],[5.44,level]]);
  batch();

  // Interior wall runs: local +z points into the room.
  function wall(x,z,a,w,lo=0,h=9.62,panels=true){
    const place=(col,u,y,v,b,t,d)=>add(col,K.box(b,t,d,u,y,v).rotateY(a).translate(x,0,z));
    place(plaster,0,lo+h/2,-.13,w,h,.26);
    if(!panels)return;
    for(let y=lo;y<lo+h-.5;y+=level){
      place(stone,0,y+.51,.017,w,1.02,.06);
      for (const [t,b,c] of [[.11,.22,border],[.28,.05,ivory],[.99,.08,ivory],[1.07,.045,border],[4.08,.16,ivory],[4.23,.09,stone],[4.33,.14,ivory]]) {
        place(c,0,y+t,.053,w,b,.11);
      }
      const n=Math.ceil(w/1.24);
      for(let i=1;i<n;i++) place(ivory,w*(i/n-.5),y+.63,.058,.046,.68,.046);
    }
  }
  function windowBay(x,z,a,y,w,h) {
    const put=(c,u,b,v,l,t,d)=>add(c,K.box(l,t,d,u,b,v).rotateY(a).translate(x,y,z));
    put(border,0,h/2,.084,w+.28,h+.24,.14);
    put(glass,0,h/2,.17,w,h,.056);
    const n=Math.round(w/.41),m=Math.round(h/.5);
    for(let i=0;i<=n;i++) put(ivory,(i/n-.5)*w,h/2,.22,i%3 ? .034:.077,h+.08,.09);
    for(let k=0;k<=m;k++) put(ivory,0,h*k/m,.212,w+.12,k%3 ? .029:.065,.081);
    put(ivory,0,-.095,.2,w+.47,.148,.46);
    for(const s of sides) put(ivory,s*(w/2+.126),h/2,.206,.16,h+.28,.18);
    put(ivory,0,h+.15,.2,w+.45,.16,.21);
  }
  function sconce(x,y,z,a) {
    function put(c,g){add(c,g.rotateY(a).translate(x,y,z));}
    put(brass,K.box(.15,.48,.09,0,0,.08));
    put(brass,K.box(.055,.051,.31,0,-.16,.21));
    put(bulb,new T.CylinderGeometry(.109,.097,.38,12).translate(0,.1,.32));
    for(const h of [-.137,.295]) put(brass,new T.CylinderGeometry(.123,.121,.071,12).translate(0,h,.32));
  }
  for(const s of sides){
    wall(s*5.42,9.62,pi,8.19);
    wall(s*5.87,-8,0,7.32,0,4.38);
    wall(s*7.87,-8,0,3.32,4.36,5.29);
    wall(s*9.5,5.81,-s*pi/2,7.62);
    wall(s*9.5,-5,-s*pi/2,6);
    wall(s*9.5,0,-s*pi/2,4,4.4,5.22);
    wall(s*6.25,-13.16,-s*pi/2,10.32,4.36,5.4);
    for(const x of [3.1,6.2]){
      windowBay(x*s,9.62,pi,1.24,1.41,2.48);
      windowBay(x*s,9.62,pi,6.01,1.41,2.8);
    }
    for(const x of [3.88,7.29]) sconce(x*s,2.4,-8,0);
    for(const y of [2.42,7.24]) for(const z of [-6.8,-2.69,2.69,6.8]) sconce(9.5*s,y,z,-s*pi/2);
    for(const x of [2.94,7.55]) windowBay(9.5*s,x-7.56,-s*pi/2,6.16,1.6,2.4);
    wall(s*1.33,9.846,-s*pi/2,.47,0,3,false);
  }
  wall(0,9.62,pi,2.68,2.87,6.8,false);
  box(walnut,2.82,.19,.35,0,2.9,9.6);
  for (const s of sides) box(walnut,.18,2.97,.37,s*1.405,1.485,9.6);
  windowBay(0,9.62,pi,6.01,1.41,2.8);
  // Central stair and return aisles around the open stairwell.
  wall(0,-18.27,0,12.55,level,4.98);
  windowBay(0,-18.27,0,5.35,4.5,3.5);
  for(const x of [-4.55,4.55]) windowBay(x,-18.27,0,5.87,1.64,2.79);
  box(ivory,12.68,.22,10.5,0,9.67,-13.2);
  box(stone,12.58,.35,2.68,0,level-.175,-17.02);
  for(const s of sides){
    box(stone,4.16,.35,7.78,s*4.23,level-.175,-11.82);
    box(stone,.16,4.44,7.74,s*2.145,2.22,-11.87);
    for(const z of [-10.2,-14.85]) sconce(s*6.25,7.2,z,-s*pi/2);
    for(const [height,r,c] of [[1,.066,walnut],[.91,.028,brass],[.14,.029,charcoal]]) {
      beam(c,[s*1.928,height,-7.91],[s*1.928,level+height,-15.61],r);
      beam(c,[s*2.212,level+height,-7.93],[s*2.212,level+height,-15.68],r);
    }
    for(let i=0;i<=steps;i++){
      const f=i/steps,z=-8-run*f;
      for(const [x,h] of [[1.928,f*level],[2.212,level]]) cylinder(charcoal,i%steps ? .021:.052,1.02,s*x,h+.5,z,8);
    }
  }
  for(let i=0;i<steps;i++){
    const t=run/steps, h=level/steps, z=-8-t*(i+.5);
    box(i%2?stone:0xddc9b2,4.26,h,t,0,(i+.5)*h,z);
    box(ivory,4.25,.04,.079,0,(i+1)*h-.018,z+t/2);
    box(brass,4.23,.006,.024,0,(i+1)*h+.003,z+.068);
  }
  batch();
  for (const s of sides) {
    const x=s*19.8;
    box(stone,20.4,.16,11.46,x,-.08,0);
    box(ivory,20.66,.16,11.46,x,4.36,0);
    wall(30*s,0,-s*pi/2,11.29,0,4.39);
    for(const z of [-1,1]) {
      wall(x,z*5.62,z===1?pi:0,20.58,0,4.39);
      wall(s*9.52,z*3.82,s*pi/2,3.64,0,4.46);
      for(let i=0;i<5;i++)windowBay(s*(11.9+3.97*i),z*5.62,z===1?pi:0,1.28,1.61,2.28);
    }
    batch();
  }
  appointments({room,box,add,cylinder,beam,sphere,bulb});
  batch();
  slim(room);
  scene.add(room);
  return room;
}
