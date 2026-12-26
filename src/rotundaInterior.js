import { appointments } from './rotundaRooms.js';
import * as T from 'three';
import * as K from './classical.js';
import { mergeParts } from './mergeParts.js';
import { bar } from './furniture.js';
import { LITE, slim } from './lite.js';
import { staticBatch } from './visibility.js';
import { finishes } from './rotundaFinish.js';
import { X,Z,ground,level,well,top,stair,stairsEnd,floors,aisle,wingDepth,wingEnd,passages } from './rotundaPlan.js';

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
  const mat=finishes(room.userData.light={
    night:{value:0}, sun:{value:new T.Vector3()}, clouds:{value:0}
  });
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
      // Split diagonal walls along their long axis, so the contact shadow
      // follows the bench instead of filling its entire bounding rectangle.
      if(centre.y<9.8) {
        const {width,depth}=g.parameters, normal=g.attributes.normal;
        const dx=normal.getX(0), dz=normal.getZ(0);
        if(Math.abs(dx*dz)>.05 && width>.4){
          for(let u=.09-width/2;u<width/2;u+=.18)
            mat.userData.stamp(centre.x+u*dx,centre.y,centre.z+u*dz,depth+.1,size.y,depth+.1);
        } else mat.userData.stamp(...centre.toArray(),...size.toArray());
      }
    }
    parts.push(g);
  }
  const box=(col,...args)=>add(col,K.box(...args));
  const cylinder=(col,r,h,x,y,z,n=16)=>add(col,new T.CylinderGeometry(r,r,h,n).translate(x,y,z));
  const beam=(col,a,b,r)=>add(col,bar(a,b,r));
  const ring=(col,profile)=>add(col,K.lathe(profile,96));
  const sphere=(col,r,x,y,z)=>add(col,new T.SphereGeometry(r,12,8).translate(x,y,z));
  const batches=[];
  const batch=()=>{
    const mesh=new T.Mesh(mergeParts(parts,['position','normal','color']),mat);
    batches.push(mesh);
    room.add(mesh);
    parts.length=0;
  };
  const slab=(y,r)=>{
    const shape=new T.Shape();
    shape.moveTo(-9.55,-9.72);shape.lineTo(9.55,-9.72);shape.lineTo(9.55,9.55);shape.lineTo(-9.55,9.55);
    const hole=new T.Path();hole.absarc(0,0,r,0,tau,true);
    shape.holes.push(hole);
    for(const dy of [0,-.36]) add(stone,new T.ShapeGeometry(shape,48).rotateX(-pi/2).translate(0,y+dy,0));
    ring(ivory,[[r+.25,y-.43],[r,y-.43],[r,y],[r+.19,y]]);
  };
  const radial=(c,a,r,u,y,w,h,d)=>add(c,K.box(w,h,d,u,y,r).rotateY(a));
  const trim=(r,y,h,c)=>ring(c,[[r+.14,y],[r,y],[r,y+h],[r+.14,y+h]]);

  box(stone,19.2,.18,19.26,0,-.09,.17);
  box(border,2.75,.08,.56,0,-.036,9.95);
  slab(level,well);slab(top,6.33);
  for(const [r,y] of [[well,level],[6.33,top]]){
    for(const t of [-.53,-.41,-.08])trim(r-.091,y+t,.078,ivory);
    trim(r-.035,y-.45,.052,brass);
  }
  // Eight paired, fluted piers tie the two lower storeys together.
  // Diagonal fields enclose the main floor between the axial passages.
  for(let i=0;i<8;i++){
    const a=pi*(i+.5)/4;
    radial(plaster,a,6.07,0,4.31,1.67,8.62,.68);
    for(const s of sides){
      radial(ivory,a,5.69,s*.45,4.25,.79,8.5,.18);
      for(let j=-3;j<=3;j++)radial(0xe6d7c1,a,5.594,s*.45+j*.098,4.23,.048,7.58,.018);
      for(const [y,h,w] of [[.13,.26,.915],[.31,.11,.90],[8.08,.19,.85],[8.25,.13,.96],[8.42,.16,1.03]]){
        radial(y<1?border:y<8.39?brass:ivory,a,5.74,s*.45,y,w,h,.50);
      }
    }
    for(const t of sides)for(let j=-3;j<=3;j++)
      radial(brass,a,5.507,t*.45+j*.109,7.97,.066,.178,.096);
    radial(ivory,a,6.12,0,8.6,2.03,.22,.85);
    radial(new T.Color(6.5,0,0),a,6.15,0,8.90,1.83,.275,.084);
    for(let j=-5;j<=5;j++) radial(ivory,i*pi/4+j*.05,5.443,0,4.48,.12,.12,.048);
    if(i%2)continue;
    const b=a+pi/8;
    radial(plaster,b,6.19,0,2.19,3.9,4.38,.33);
    for(const s of sides) {
      radial(0xcbbaa2,b,6,s*1.27,2.19,.077,3.8,.084);
      radial(stone,b,6,0,2.19+s*1.88,2.6,.069,.089);
    }
    radial(border,b,5.97,0,.097,3.4,.19,.11);
    radial(0x691d1f,b,5.64,0,.437,2.6,.13,.54);
    for(const u of [-1.15,1.15]) for(const v of [5.44,5.84])
      radial(walnut,b,v,u,.19,.075,.38,.075);
  }
  batch();

  // Fine rounded iron frames on the second floor. The third floor
  // instead has turned ivory balusters and a dark continuous cap.
  const loop=new T.Shape();
  loop.moveTo(-.105,-.276);loop.lineTo(-.105,.276);
  loop.absarc(0,.276,.105,pi,0,true);loop.lineTo(.105,-.276);
  loop.absarc(0,-.276,.105,0,pi,true);
  const tube=[];
  const pts=loop.getPoints(5);
  for(const p of pts)tube.push(new T.Vector3(p.x,p.y,0));
  const oval=new T.TubeGeometry(new T.CatmullRomCurve3(tube.slice(0,-1),true),24,.017,4,true);
  for(let i=0;i<128;i++){
    const a=i*tau/128;
    if(i%16===8)continue;
    add(0xc3ac88,oval.clone().translate(0,level+.514,well+.105).rotateY(a));
    radial(0xb49a75,a,well+.105,.134,level+.51,.023,.94,.041);
  }
  for(const y of [.098,.934,1.025])add(y>1?dark:brass,circle(well+.105,level+y,y>1?.057:.029));
  // The modern view through the north gallery is unobstructed.
  // An ornamental gilded lunette faces the entry above the balustrade.
  const crestY=11.52;
  add(walnut,new T.CircleGeometry(1.17,36).translate(0,crestY,-8.811));
  for(const r of [.64,1.10])add(brass,new T.TorusGeometry(r,.031,6,36).translate(0,crestY,-8.78));
  for(const s of sides){
    for(let i=0;i<9;i++){
      const a=i*.24;
      add(brass,new T.SphereGeometry(.074,6,4).scale(1,2,.4).rotateZ(-s*(a-.52))
        .translate(s*.742*Math.sin(a),crestY-.734*Math.cos(a),-8.741));
    }
    beam(brass,[0,10.86,-8.72],[s*.83,10.68,-8.72],.037);
  }
  for(let j=0;j<10;j++){
    const a=j*pi/5;
    beam(brass,[.24*Math.sin(a),crestY+.24*Math.cos(a),-8.712],[.51*Math.sin(a),crestY+.51*Math.cos(a),-8.712],.022);
  }
  sphere(brass,.184,0,crestY,-8.74);
  const baluster=K.lathe([[.078,0],[.077,.086],[.041,.173],[.06,.42],[.027,.69],[.08,.78]],8);
  for(let i=0;i<160;i++) {
    const a=i*tau/160;
    if(i%20===10)radial(ivory,a,6.53,0,top+.52,1.1,1.05,.48);
    if(Math.abs(i%20-10)>2)add(ivory,baluster.clone().translate(...polar(6.53,top+.115,a)));
  }
  trim(6.38,top,.13,ivory);trim(6.37,top+.88,.111,ivory);trim(6.34,top+.99,.08,dark);
  batch();

  // The longitudinal section shows the high drum behind the upper walk.
  // Eight arched recesses frame the doors and their glazed fanlights.
  const upperR=9.35;
  for(let j=0;j<8;j++){
    const a=pi*j/4;
    if(j===2 || j===6){
      radial(plaster,a,upperR+.15,0,14.04,7.9,3.72,.30);
      for(const s of sides)radial(plaster,a,upperR+.15,s*2.73,10.65,2.42,3.13,.3);
    } else radial(plaster,a,upperR+.15,0,12.47,7.9,6.82,.3);
    const arch=(col,r,z)=>add(col,new T.CircleGeometry(r,36,0,pi).translate(0,12.35,z).rotateY(a));
    const sideDoor=j===2||j===6;
    arch(border,1.61,9.315);
    arch(glass,1.39,9.263);
    add(ivory,new T.TorusGeometry(1.51,.148,8,36,pi).translate(0,12.35,9.19).rotateY(a));
    for(let k=1;k<10;k++) {
      const t=k*pi/10;
      add(ivory,bar([0,12.35,9.18],[1.41*Math.cos(t),12.35+1.41*Math.sin(t),9.18],.024,6).rotateY(a));
    }
    radial(ivory,a,9.18,0,12.33,3.22,.18,.19);
    if(!sideDoor){
      radial(stone,a,9.22,0,10.72,3.18,3.24,.24);
      radial(ivory,a,9.053,0,10.6,2.26,3.04,.14);
      for(const s of sides) {
        radial(border,a,8.975,.51*s,10.58,.97,2.91,.062);
        for(const y of [9.69,10.89])radial(plaster,a,8.93,.51*s,y,.87,y<10?.85:1.46,.061);
        radial(brass,a,8.858,s*.122,10.19,.054,.33,.078);
      }
    }
    for(const s of sides){
      radial(ivory,a,9.12,s*1.53,10.7,.26,3.24,.33);
      radial(stone,a,9.1,s*2.99,12.31,.25,6.44,.38);
      radial(brass,a,9.028,s*2.23,11.53,.157,.56,.25);
      radial(bulb,a,8.91,s*2.23,11.74,.208,.32,.14);
    }
  }
  // Inner dome with twenty radial panels and no suspended fixture.
  // A broad, luminous surround separates the plaster from the glass.
  ring(new T.Color(6.5,0,0),[[10.24,15.55],[9.07,15.55],[8.8,15.85],[8.67,16.11],[8.4,16.23]]);
  for(const [r,y,c] of [[9.02,15.45,ivory],[8.85,15.63,brass],[8.64,15.88,ivory],[8.53,16.08,brass],[8.36,16.23,bulb]]){
    add(c,circle(r,y,.105));
  }
  const shell=[[8.4,16.23],[7.46,17.15],[6.31,18.02],[4.71,18.93],[3.37,19.42]];
  ring(new T.Color(4.5,0,0),shell);
  for(let i=0;i<20;i++){
    const a=i*tau/20;
    for(let j=1;j<shell.length;j++){
      const [r,h]=shell[j-1], [r1,h1]=shell[j];
      beam(ivory,polar(r,h-.04,a),polar(r1,h1-.04,a),.067);
    }
    beam(brass,polar(3.35,19.34,a),polar(1.44,19.49,a),.018);
  }
  for(const [r,h] of [[7.46,17.15],[3.37,19.41],[1.44,19.5]]) {
    add(ivory,circle(r,h-.053,.105));add(brass,circle(r+.094,h-.112,.024));
  }
  ring(new T.Color(1.75,1.54,1.12),[[3.42,19.42],[1.39,19.57]]);
  add(new T.Color(5.5,0,0),new T.CircleGeometry(1.43,80).rotateX(pi/2).translate(0,19.55,0));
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
  function windowBay(x,z,a,y,w,h,arched=false) {
    const put=(c,u,b,v,l,t,d)=>add(c,K.box(l,t,d,u,b,v).rotateY(a).translate(x,y,z));
    put(border,0,h/2,.084,w+.28,h+.24,.14);
    put(glass,0,h/2,.17,w,h,.056);
    const n=w>2 ? 4:Math.round(w/.41),m=h>2 ? 6:2;
    for(let i=0;i<=n;i++) put(ivory,(i/n-.5)*w,h/2,.22,i===0 || i===n ? .077:.034,h+.08,.09);
    for(let k=0;k<=m;k++) put(ivory,0,h*k/m,.212,w+.12,k%3 ? .029:.065,.081);
    put(ivory,0,-.095,.2,w+.47,.148,.46);
    for(const s of sides) put(ivory,s*(w/2+.126),h/2,.206,.16,h+.28,.18);
    if(!arched) {
      put(ivory,0,h+.15,.2,w+.45,.16,.21);
      return;
    }
    // Continue the rectangular sash into a radiating fanlight. Each
    // semicircle is in the same local plane as its mullions.
    const r=w/2;
    const arch=(c,g,v)=>add(c,g.translate(0,h,v).rotateY(a).translate(x,y,z));
    arch(border,new T.CircleGeometry(r+.14,32,0,pi),.158);
    arch(glass,new T.CircleGeometry(r,32,0,pi),.199);
    arch(ivory,new T.TorusGeometry(r+.09,.095,8,32,pi),.218);
    for(let i=1;i<6;i++){
      const t=pi*i/6;
      arch(ivory,bar([0,0,0],[r*Math.cos(t),r*Math.sin(t),0],.021,6),.234);
    }
    arch(ivory,new T.RingGeometry(.19,.23,16,1,0,pi),.26);
    put(stone,0,h+r+.1,.24,.17,.24,.24);
  }
  function sconce(x,y,z,a) {
    function put(c,g){add(c,g.rotateY(a).translate(x,y,z));}
    put(brass,K.box(.15,.48,.09,0,0,.08));
    put(brass,K.box(.055,.051,.31,0,-.16,.21));
    put(bulb,new T.CylinderGeometry(.109,.097,.38,12).translate(0,.1,.32));
    for(const h of [-.137,.295]) put(brass,new T.CylinderGeometry(.123,.121,.071,12).translate(0,h,.32));
  }
  // The south vestibule and the north passage share the axis of the seal.
  // Ground-floor visitors pass between paired piers into each corridor.
  const wood=0x66402b;
  function door(x,z,a,y,w=1.31){
    const put=(c,u,h,v,l,t,d)=>add(c,K.box(l,t,d,u,h,v).rotateY(a).translate(x,y,z));
    put(stone,0,1.61,.064,w+.37,3.22,.13);
    put(wood,0,1.52,.155,w,3.04,.091);
    put(0x42423e,0,2.75,.21,w-.16,.43,.052);
    for(const h of [.55,1.68])put(0x845637,0,h,.216,w-.21,h<1?.78:1.16,.038);
    put(brass,w*.35,1.06,.278,.22,.047,.11);
    put(ivory,0,3.22,.14,w+.52,.13,.28);
  }
  for(const s of sides){
    wall(s*5.42,9.62,pi,8.19,0,9.1);
    wall(s*5.65,-9.45,0,7.77,0,9.1);
    wall(s*1.78,-13.78,-s*pi/2,9,0,9.1);
    for(const v of sides){
      wall(s*9.5,v*5.55,-s*pi/2,7.92,0,9.1);
      wall(s*1.79,v*7.79,-s*pi/2,3.68,0,4.42);
      if(s<0 && v>0){
        // The Hyer seminar room occupies the southwest corner of the oval.
        wall(-6.44,aisle,pi,1.12,0,4.44);
        wall(-9.15,aisle,pi,.7,0,4.44);
        wall(-7.9,aisle,pi,1.8,3,1.44,false);
        for(const u of sides)box(wood,.12,3,.39,-7.9+u*.9,1.5,aisle+.12);
        box(wood,2.02,.14,.43,-7.9,3,aisle+.12);
        // Wainscot and raised panels on the back of the diagonal wall.
        for(const [y,h,c] of [[.15,.3,walnut],[.62,.75,stone],[1.04,.088,ivory],[1.12,.063,border],[4.16,.17,ivory]])
          radial(c,-pi/4,6.42,0,y,5.99,h,.15);
        for(let j=-2;j<=2;j++){
          for(const t of sides) {
            radial(stone,-pi/4,6.41,j*1.13+t*.49,2.61,.045,2.29,.14);
            radial(stone,-pi/4,6.41,j*1.13,2.61+t*1.13,1.01,.045,.14);
          }
        }
        for(const u of [-6.95,-3.72])windowBay(u,9.62,pi,.59,1.61,2.13,true);
      } else {
        wall(s*3.91,v*7.52,v<0?0:pi,4.2,0,4.38);
        wall(s*7.53,v*3.87,-s*pi/2,4.63,0,4.38);
        wall(s*7.75,v*aisle,v>0?pi:0,3.56,0,4.42);
      }
      door(s*9.5,v*5.3,-s*pi/2,level);
      door(s*5.62,v>0?9.62:-9.45,v>0?pi:0,level);
    }
    for(const zz of [-15.8,-11.69])door(s*1.78,zz,-s*pi/2,0,1.06);
    for(const y of [0,level]){
      for(const v of sides)sconce(s*9.5,y+2.35,2.49*v,-s*pi/2);
      for(const v of sides){
        const offset=s<0 && v>0 && y===0 ? 5.33 : 3.12;
        sconce(s*offset,y+2.38,v>0?9.62:-9.45,v>0?pi:0);
      }
    }
    wall(s*1.33,9.846,-s*pi/2,.47,0,3,false);
  }
  wall(0,9.62,pi,2.68,2.87,6.29,false);
  windowBay(0,9.62,pi,3.12,2.37,.86);
  windowBay(0,9.62,pi,5.56,3.01,2.61);
  box(wood,2.82,.19,.35,0,2.9,9.6);
  for (const s of sides) box(wood,.18,2.97,.37,s*1.405,1.485,9.6);
  wall(0,-18.27,0,3.85,0,9.13);
  for(const s of sides){
    box(wood,.126,2.81,.27,1.21*s,1.405,-10.21);
    box(ivory,.18,3.62,.34,1.31*s,1.81,-10.21);
    box(ivory,.32,.17,.51,1.34*s,3.58,-10.14);
  }
  box(wood,2.45,.12,.21,0,2.78,-10.2);
  windowBay(0,-10.25,0,2.9,2.24,.54);
  box(0x813a2a,.52,.22,.14,0,3.84,-9.42);
  windowBay(0,-18.27,0,.82,2.43,2.35);
  // Two open leaves on the sightline from the south entrance.
  for(const s of sides){
    box(walnut,.112,2.78,1.08,s*1.13,1.39,-10.69);
    box(brass,.086,.51,.047,s*1.04,1.18,-11.07);
    box(wood,.057,2.51,.056,s*.93,1.26,-17.43);
  }
  box(walnut,1.91,.085,.46,0,.76,-17.43);
  postBin();
  function postBin(){
    cylinder(0x675e50,.271,.77,-2.43,.386,-4.52);
    cylinder(0x211f1d,.292,.135,-2.43,.81,-4.52);
  }
  for(const s of sides){
    box(wood,.1,3.07,.15,1.17*s,1.535,-17.96);
    box(wood,.073,3.07,.15,.037*s,1.535,-17.96);
    box(wood,1.14,.37,.15,.61*s,.196,-17.96);
    box(brass,.93,.055,.1,.61*s,1.09,-17.84);
  }
  box(wood,2.46,.12,.15,0,2.73,-17.96);
  windowBay(0,-18.27,0,5.56,1.38,2.15);
  for(const y of [0,level]){
    box(stone,3.58,.21,8.86,0,y-.11,-13.89);
    box(ivory,3.58,.28,8.86,0,y+4.45,-13.89);
    for(const z of [-8.24,-10.71,-14.31,-16.91])
      box(new T.Color(3.71,4.65,5.07),1.04,.059,1.19,0,y+(y?3.87:4.26),z);
    for(const u of sides)box(ivory,.29,3.55,.26,1.51*u,y+1.775,-9.68);
    box(ivory,3.42,.64,.26,0,y+3.86,-9.68);
    box(ivory,2.85,.11,.22,0,y+2.88,-9.68);
    for(const u of sides)box(ivory,.057,.72,.15,u*1.2,y+3.22,-9.68);
  }
  for(let j=0;j<4;j++){
    const a=pi*j/2;
    for(const h of [level,top]){
      radial(ivory,a,5.8,0,h-.65,3.39,.33,.53);
      for(let k=-7;k<=7;k++)sphere(bulb,.048,...polar(5.49,h-.635,a+k*.038));
    }
  }
  batch();

  // Double-loaded corridors run down the centre of each wing. Room
  // partitions are interrupted at real openings shared with collision.
  for(const s of sides) {
    const end=wingEnd, mid=(9.5+end)*.5;
    for(const [j,y] of floors.entries()){
      if(s>0 && j===2)continue; // McCord occupies this whole wing
      const ceiling=(floors[j+1]??13.14)-.36, h=ceiling-y;
      if(j===0){
        // Leave both flights open down to the lower ground floor.
        box(stone,end-9.49,.18,wingDepth+aisle,s*mid,y-.09,(wingDepth-aisle)/2);
        const edge=s>0?end:-stair.right;
        box(stone,edge-9.49,.18,wingDepth-aisle,s*(edge+9.5)/2,y-.09,-(wingDepth+aisle)/2);
      } else {
        box(stone,end-9.49,.33,aisle*2,s*mid,y-.165,0);
      }
      if(j===2 || !j)box(ivory,end-9.49,.24,aisle*2,s*mid,ceiling+.12,0);
      wall(s*end,0,-s*pi/2,2*aisle,y,h,false);
      windowBay(s*end,0,-s*pi/2,y+.87,1.99,2.4);
      for(const d of sides){
        const z=d*aisle, a=d>0?pi:0;
        const split=s<0 && d<0;
        let x=9.5;
        const lift=s>0 && d<0;
        const edge=split?26.4:lift?28.22:end;
        for(const u of j===0?passages:[]){
          wall(s*(x+u-.9)/2,z,a,u-.9-x,y,h,false);
          wall(s*u,z,a,1.8,y+3,h-3,false);
          for(const v of sides)box(wood,.11,3,.36,s*(u+v*.914),1.5,z);
          box(wood,2.03,.14,.38,s*u,3,z);
          x=u+.9;
        }
        wall(s*(x+edge)/2,z,a,edge-x,y,h,false);
        box(border,edge-x,.14,.09,s*(x+edge)/2,y+.07,z-d*.051);
        if(j>0) for(const u of [12.3,17.2,23.1])door(s*u,z,a,y);
        if(split)wall(-31.6,z,a,.8,y,h,false);
        if(lift){
          wall(31.78,z,a,.44,y,h,false);
          wall(30,z,a,3.56,y+3,h-3,false);
          for(const v of sides)box(wood,.1,3,.31,29.89+v*1.68,y+1.5,z);
          box(wood,3.54,.13,.37,29.89,y+3,z);
          if(j){
            box(stone,3.8,.24,3.32,30,y-.12,-3.27);
            box(ivory,3.8,.24,3.32,30,ceiling+.12,-3.27);
            for(const v of sides)wall(30+v*1.79,-3.32,-v*pi/2,3.42,y,h);
            box(bulb,.88,.038,.44,30,ceiling-.02,-3.27);
          }
        }
        if(j)continue;
        const stop=split?26.4:end;
        box(ivory,stop-9.5,.24,wingDepth-aisle,s*(9.5+stop)*.5,ceiling+.12,d*(aisle+wingDepth)/2);
        wall(s*(9.5+stop)/2,d*wingDepth,a,stop-9.5,0,h);
        for(const u of [12,15.9,19.8,23.7,27.6,30.75]){
          if(u<stop-1 && !(lift && u>28))windowBay(s*u,d*wingDepth,a,.53,1.66,2.14,true);
        }
        // The stair enclosure already supplies the west end wall of the
        // northwest room. A second wall there would bury the handrail.
        wall(s*9.5,d*(wingDepth+aisle)*.5,s*pi/2,wingDepth-aisle,0,h,false);
        if(!split)wall(s*stop,d*(wingDepth+aisle)*.5,-s*pi/2,wingDepth-aisle,0,h,false);
      }
      for(const u of [11.63,15.73,19.83,23.93,28.03]){
        box(bulb,.94,.049,.62,s*u,ceiling-.029,0);
        box(ivory,.092,.17,3.26,s*(u+.81),ceiling-.067,0);
      }
      batch();
    }
  }
  // West switchback. Each pair of flights wraps a narrow centre rail.
  const {left,split,right,steps,run,start}=stair;
  const width=(right-left)/2;
  for(const x of [left,right])wall(x,-4.46,x===left?pi/2:-pi/2,5.69,ground,12.71-ground,false);
  wall(split,-wingDepth,0,width*2,ground,12.73-ground,false);
  box(ivory,2*width,.23,5.7,split,12.9,-4.46);
  for(const [j,y] of [ground,0,level].entries()){
    const rise=(floors[j]-y)/2;
    box(stone,2*width,.23,wingDepth+stairsEnd,split,y+rise-.115,(stairsEnd-wingDepth)/2);
    windowBay(split,-wingDepth,0,y+rise+.74,2.73,2.51);
    for(const d of sides){
      const up=d>0,x=split+d*width/2,rail=split+d*.084;
      const h=i=>y+rise*((up?0:1)+i/steps);
      const z=i=>(up?start:stairsEnd)-d*run*i/steps;
      // Continuous sloping soffit under the stone treads.
      add(ivory,new T.BoxGeometry(width,.19,Math.hypot(run,rise))
        .rotateX(d*Math.atan2(rise,run)).translate(x,h(steps/2)-.245,z(steps/2)));
      for(let i=0;i<steps;i++){
        box(stone,width,.31,run/steps,x,h(i+1)-.155,z(i+.5));
        box(0xb7a998,width,.032,.055,x,h(i+1)-.014,z(i)-d*.024);
        add(charcoal,oval.clone().scale(1,.93,1).rotateY(pi/2).translate(rail,h(i+.5)+.53,z(i+.5)));
        box(charcoal,.032,.91,.031,rail,h(i)+.439,z(i));
        if(i%5===1)box(brass,.19,.071,.067,x+d*1.125,h(i)+.83,z(i));
      }
      for(const offset of [.17,.91,1])beam(offset===1?dark:charcoal,[rail,h(0)+offset,z(0)],[rail,h(steps)+offset,z(steps)],offset===1?.053:.023);
      for(const i of [0,steps]){
        cylinder(charcoal,.054,.94,rail,h(i)+.47,z(i));
        beam(walnut,[x+d*1.04,h(i)+.9,z(i)],[x+d*1.2,h(i)+.9,z(i)],.043);
      }
      beam(walnut,[x+d*1.04,h(0)+.9,z(0)],[x+d*1.04,h(steps)+.9,z(steps)],.043);
    }
    beam(dark,[split-.085,y+rise+1,stairsEnd],[split+.085,y+rise+1,stairsEnd],.054);
  }
  box(stone,width,.16,run,split+width/2,top-.08,start-run/2);
  box(stone,width,.16,run,split-width/2,ground-.08,start-run/2);
  for(const [d,y] of [[-1,ground],[1,top]]){
    box(ivory,width,3.53,.18,split+d*width/2,y+1.765,start-.1);
  }
  batch();
  appointments({room,box,add,cylinder,beam,sphere,bulb,batch});
  batch();
  delete mat.userData.stamp;
  slim(room);
  scene.add(room);
  // Pack after slim() so its one-shot upload hook cannot discard the
  // dynamic index buffer. Bounds stay in world space for the life of the hall.
  if(LITE) {
    room.updateWorldMatrix(true,true);
    const updates=batches.map(mesh=>staticBatch(mesh));
    room.userData.cull=frustum=>{ for(const update of updates) update(frustum); };
  }
  return room;
}
