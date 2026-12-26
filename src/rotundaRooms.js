import * as T from 'three';
import {box as block} from './classical.js';
import campus from './assets/campus-aerial.webp?url';
import { tables } from './rotundaPlan.js';

const wood=0x603420, oak=0x92572e, trim=0x351e16, cream=0xf7ebd5, gold=0xc6984e;
const leather=0x66332a, green=0x19504a, ink=0x1d2c3d, pi=Math.PI, both=[-1,1];
const palette=[0x973e2a,0x3d414d,0x8e6847,0x293846,0x5e3c30,0x294542,0xa58b60,0x824f4a];


function label(text,main=false){
  const c=document.createElement('canvas');
  c.width=768;c.height=96;
  const g=c.getContext('2d');
  g.fillStyle=main?'#432b1e':'#1b2a3f';g.fillRect(0,0,768,96);
  g.strokeStyle='#c49656';g.lineWidth=3;g.strokeRect(6,6,756,84);
  g.fillStyle='#f9dc9e';g.textAlign='center';g.textBaseline='middle';g.font='49px Georgia,serif';
  g.fillText(text,384,51,704);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map});
}

export function appointments({room,box,add,cylinder,beam,sphere,bulb}) {
  const poster=(m,x,y,z,w,h,a=0)=>{
    const o=new T.Mesh(new T.PlaneGeometry(w,h),m);
    o.position.set(x,y,z);o.rotation.y=a;
    room.add(o);
  };
  const picture=new T.TextureLoader().load(campus);
  picture.colorSpace=T.SRGBColorSpace;
  const print=new T.MeshBasicMaterial({map:picture,color:0xc5ad99});
  const paintings=(x,y,z,a,w)=>{
    const h=w*.396;
    for(const [d,c,offset] of [[.32,trim,.132],[.27,gold,.18],[.21,wood,.21],[.155,cream,.234],[.04,gold,.25]]){
      add(c,block(w+d,h+d,.046,0,0,offset).rotateY(a).translate(x,y,z));
    }
    poster(print,x+.28*Math.sin(a),y,z+.28*Math.cos(a),w,h,a);
  };
  function ledger(x,y,z,w,col) {
    box(col,w,.069,.235,x,y+.035,z);
    box(cream,w-.024,.045,.235,x,y+.036,z);
    box(col,w,.067,.018,x,y+.033,z-.116);
  }
  function bench(x,z,a) {
    const lay=(c,...args)=>add(c,block(...args).rotateY(a).translate(x,0,z));
    for(const d of both){
      lay(wood,.12,.95,.13,d*1.33,.485,-.24);
      lay(wood,.12,.64,.13,d*1.33,.32,.21);
      lay(oak,.16,.084,.7,d*1.33,.683,0);
      lay(gold,.11,.076,.12,d*1.33,.044,.21);
    }
    lay(wood,2.79,.13,.59,0,.376,0);
    lay(leather,2.61,.091,.51,0,.47,0);
    lay(wood,2.75,.085,.116,0,.935,-.25);
    for(let i=-7;i<=7;i++)lay(oak,.076,.51,.068,i*.164,.665,-.24);
  }
  for(const s of both) {
    // Walnut entrance casings and recessed door panels at the foot of the stair.
    const x=s*5.56;
    box(trim,2.32,3.35,.25,x,1.68,-7.878);
    box(wood,2.17,3.17,.12,x,1.61,-7.704);
    for(const j of both){
      box(oak,.105,3.25,.065,x+j*1.026,1.62,-7.608);
      for(const [h,t] of [[.54,.74],[1.84,1.44],[2.86,.31]]){
        box(trim,.913,t,.067,x+j*.493,h,-7.627);
        box(t===1.44?ink:oak,.82,t-.086,.065,x+j*.493,h,-7.596);
        if(t===1.44) for(const i of [-1,0,1]) box(wood,.82,.039,.042,x+j*.493,h+i*.36,-7.54);
      }
      box(gold,.058,.389,.088,x+j*.122,1.1,-7.516);
    }
    for (const [w,y,c] of [[2.38,3.23,wood],[2.56,3.45,wood],[2.72,3.56,oak],[2.73,3.62,gold]])
      box(c,w,.09,.48,x,y,-7.814);
    for(const z of [-4.78,4.78]){
      bench(8.86*s,z,-s*pi/2);
      box(wood,.74,.31,.36,s*9.24,4.11,z);
    }
    const a=-s*pi/2;
    const put=(c,w,h,d,x,y,z)=>add(c,block(w,h,d,x,y,z).rotateY(a).translate(s*9.5,0,0));
    for(const j of both) {
      put(wood,.25,3.24,.43,2.05*j,1.62,0);
      put(oak,.34,.19,.53,2.05*j,3.12,0);
      put(trim,.38,.33,.53,2.05*j,.17,0);
    }
    // A segmental arch over the opening to each wing.
    const shape=new T.Shape();
    shape.moveTo(-2.12,3.21); shape.quadraticCurveTo(0,4.86,2.12,3.21);
    shape.lineTo(2.12,4.5);shape.lineTo(-2.12,4.5);shape.closePath();
    add(wood,new T.ExtrudeGeometry(shape,{depth:.37,bevelEnabled:false}).translate(0,0,-.16).rotateY(a).translate(s*9.5,0,0));
    put(oak,4.76,.11,.61,0,4.29,0);
    put(gold,4.68,.05,.62,0,4.19,0);
    poster(label(s===1?'E A S T   W I N G':'W E S T   W I N G'),s*9.24,4.17,0,1.82,.227,a);
    // Pilasters support the gallery where the curved ironwork meets the north stair.
    box(cream,.46,4.38,.54,2.46*s,2.19,-7.83);
    for (const h of [.15,.39,3.81,4.11]) box(0xc1aa87,.63,.16,.73,2.46*s,h,-7.78);
    box(wood,.17,4.35,.31,2.13*s,2.175,-7.86);
    box(wood,.19,.17,7.69,2.127*s,4.64,-11.84);
    box(oak,.086,.079,7.69,2.023*s,4.76,-11.84);
    for(let k=0;k<5;k++){
      const z=-8.78-k*1.49,h=4.24-(k+.5)*.73;
      box(0xc6ad8d,.08,h,1.33,2.04*s,4.39-h/2,z);
    }
  }
  for(const s of both) beam(gold,[s*.89,7.46,-17.93],[s*.89,9.66,-17.93],.013);
  box(wood,2.22,.32,.116,0,7.44,-17.93);
  poster(label('←    G A L L E R Y    →'),0,7.44,-17.865,2.17,.271);
  box(wood,4.39,.41,.31,0,4.15,-7.86);
  poster(label('D A L L A S   H A L L    ·    1 9 1 5',true),0,4.15,-7.693,3.18,.39);
  // A pair of framed aerial studies on the upper return landings.
  paintings(-6.25,7.14,-12.54,pi/2,3.65);
  paintings(6.25,7.14,-12.54,-pi/2,3.65);

  function chair(x,z,a) {
    const piece=(c,...args)=>add(c,block(...args).rotateY(a).translate(x,0,z));
    for(const s of both){
      piece(wood,.051,.47,.05,s*.23,.231,.21);
      piece(wood,.056,.95,.052,s*.23,.477,-.211);
    }
    piece(wood,.55,.07,.52,0,.427,0);
    piece(leather,.49,.061,.45,0,.474,0);
    piece(wood,.53,.28,.061,0,.793,-.216);
    piece(oak,.405,.178,.021,0,.793,-.177);
  }
  for(const [i,[x,z,w,d]] of tables.entries()){
    box(oak,w,.072,d,x,.774,z);
    box(trim,w-.12,.119,d-.126,x,.704,z);
    for(const s of both)for(const t of both)
      box(wood,.092,.72,.092,x+s*(w/2-.107),.365,z+t*(d/2-.109));
    if(x<0) {
      for(const s of both) for(const t of both) chair(x+s*.861,z+t*.793,t===1?pi:0);
      // Cased green glass reading lamps and partially opened books.
      cylinder(gold,.127,.041,x,.829,z);
      cylinder(gold,.019,.375,x,1.01,z);
      add(green,new T.CylinderGeometry(.095,.095,.41,16,1,false,0,pi).rotateZ(pi/2).rotateX(-pi/2).translate(x,1.22,z));
      box(bulb,.34,.028,.129,x,1.19,z);
      for(let k=0;k<=i%3;k++)ledger(x+.64,.814+k*.069,z+.19,.34,palette[i+k]);
      box(cream,.42,.016,.28,x-.76,.82,z-.21);
      box(gold,.02,.021,.27,x-.72,.844,z-.22);
    } else {
      for(const k of [-1,0,1])chair(x-.62,z+k*.935,pi/2);
      ledger(x,.815,z+.72,.245,palette[i%8]);
      if(i%3) {
        box(0xa39e96,.24,.02,.36,x,.824,z-.11);
        box(ink,.025,.25,.364,x+.12,.951,z-.11);
        box(0x7693ad,.01,.21,.32,x+.104,.949,z-.11);
      }
    }
  }
  // West stacks. Different heights and brass spine bands break up the shelves.
  for(let k=-3;k<=3;k++){
    const z=k*1.42;
    box(trim,.28,3.19,1.41,-29.78,1.595,z);
    for(const j of both)box(wood,.51,3.17,.082,-29.66,1.585,z+j*.686);
    box(oak,.57,.16,1.43,-29.66,3.195,z);
    for(let j=0;j<7;j++){
      const y=.28+j*.41;
      box(oak,.51,.047,1.35,-29.66,y,z);
      for(let i=-6;i<=6;i++){
        const n=33*i+187*k+5*j;
        const h=.29+.067*Math.sin(n);
        box(palette[Math.abs(n)%8],.241,h,.089,-29.577,y+.027+h/2,z+i*.094);
        if(i%2)box(gold,.013,.017,.083,-29.45,y+h-.03,z+i*.094);
      }
    }
  }
  box(wood,.56,.27,10.08,-29.68,.14,0);
  // Illustrated lecture board and oak lectern at the east end.
  box(oak,.22,2.44,7.18,29.81,2.22,0);
  box(0x203b35,.09,2.2,6.91,29.655,2.2,0);
  box(wood,.35,.081,7.04,29.52,1.08,0);
  const c=document.createElement('canvas');c.width=1024;c.height=320;
  const g=c.getContext('2d');g.fillStyle='#203b35';g.fillRect(0,0,1024,320);
  g.fillStyle=g.strokeStyle='#e8e0c7';g.font='italic 38px Georgia,serif';
  g.fillText('Architecture of the Hilltop',48,80);
  g.fillRect(46,99,415,2);g.font='italic 26px Georgia,serif';
  for(const [i,line] of ['I.     The classical orders','II.    The portico','III.   The rotunda'].entries())g.fillText(line,54,150+i*52);
  g.lineWidth=3;g.beginPath();g.moveTo(537,128);g.lineTo(756,34);g.lineTo(975,128);g.closePath();g.stroke();
  for(let j=0;j<6;j++){const x=588+j*63;g.strokeRect(x,145,19,115);g.strokeRect(x-6,134,31,11);g.strokeRect(x-6,260,31,11);}
  g.strokeRect(539,271,434,12);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  poster(new T.MeshBasicMaterial({map}),29.59,2.2,0,6.88,2.15,-pi/2);
  box(wood,.51,1.045,.77,28.21,.522,1.52);
  box(oak,.62,.047,.86,28.21,1.049,1.52);
  // Pendants centre on the aisle. Their glass stays bright after sunset.
  for(const s of both)for(let i=0;i<5;i++){
    const x=s*(11.9+3.97*i);
    for (const z of [-3.26,0,3.26]){
      beam(gold,[x,3.83,z],[x,4.38,z],.019);
      cylinder(gold,.17,.066,x,3.87,z);
      sphere(bulb,.158,x,3.716,z);
    }
    box(cream,.268,.15,11.22,x+1.91*s,4.23,0);
  }
}
