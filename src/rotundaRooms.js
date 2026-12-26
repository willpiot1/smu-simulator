import * as T from 'three';
import {box as block} from './classical.js';
import campus from './assets/campus-aerial.webp?url';
import { tables } from './rotundaPlan.js';

const wood=0x603420, oak=0x92572e, trim=0x351e16, cream=0xf7ebd5, gold=0xc6984e;
const leather=0x66332a, green=0x19504a, ink=0x1d2c3d, pi=Math.PI, both=[-1,1];
const palette=[0x973e2a,0x3d414d,0x8e6847,0x293846,0x5e3c30,0x294542,0xa58b60,0x824f4a];


export function appointments({room,box,add,cylinder,beam,sphere,bulb,batch}) {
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
  paintings(-9.5,2.24,6.7,pi/2,3.31);
  const sign=document.createElement('canvas');
  sign.width=128;sign.height=48;
  const ctx=sign.getContext('2d');
  ctx.fillStyle='#b12418';ctx.fillRect(0,0,128,48);
  ctx.fillStyle='white';ctx.font='bold 42px sans-serif';ctx.textAlign='center';
  ctx.fillText('EXIT',64,39);
  const exit=new T.CanvasTexture(sign);exit.colorSpace=T.SRGBColorSpace;
  poster(new T.MeshBasicMaterial({map:exit}),0,3.84,-9.34,.5,.19);
  batch();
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
  // Oval oak conference table, two turned pedestals, and ten chairs.
  for(const [y,w,d,c] of [[.702,1.96,.99,wood],[.776,2.04,1.06,oak]])
    add(c,new T.CylinderGeometry(1,1,.076,48).scale(w,1,d).translate(-6.37,y,6.74));
  for(const side of both){
    const x=-6.37+side*1.08;
    for(const [r,h,y] of [[.37,.1,.05],[.19,.61,.38],[.26,.12,.55]])cylinder(wood,r,h,x,y,6.74);
    ledger(x,.82,6.66,.33,side===1?ink:green);
  }
  for(let i=0;i<10;i++){
    const a=i*pi/5;
    chair(-6.37+2.34*Math.cos(a),6.74+1.39*Math.sin(a),-pi/2-a);
  }
  for(const x of [-7.35,-5.39]){
    beam(gold,[x,3.24,6.74],[x,4.44,6.74],.019);
    cylinder(gold,.21,.08,x,3.25,6.74);
    sphere(bulb,.193,x,3.07,6.74);
  }
  batch();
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
  batch();
  // West stacks. Different heights and brass spine bands break up the shelves.
  for(let k=-1;k<=1;k++){
    const z=4.46+k*1.42;
    box(trim,.28,3.19,1.41,-31.78,1.595,z);
    for(const j of both)box(wood,.51,3.17,.082,-31.66,1.585,z+j*.686);
    box(oak,.57,.16,1.43,-31.66,3.195,z);
    for(let j=0;j<7;j++){
      const y=.28+j*.41;
      box(oak,.51,.047,1.35,-31.66,y,z);
      for(let i=-6;i<=6;i++){
        const n=33*i+187*k+5*j;
        const h=.29+.067*Math.sin(n);
        box(palette[Math.abs(n)%8],.241,h,.089,-31.577,y+.027+h/2,z+i*.094);
        if(i%2)box(gold,.013,.017,.083,-31.45,y+h-.03,z+i*.094);
      }
    }
  }
  box(wood,.56,.27,4.36,-31.68,.14,4.46);
  batch();
  // Illustrated lecture board and oak lectern at the east end.
  box(oak,.22,2.44,5.14,31.81,2.22,4.46);
  box(0x203b35,.09,2.2,4.91,31.655,2.2,4.46);
  box(wood,.35,.081,5.04,31.52,1.08,4.46);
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
  poster(new T.MeshBasicMaterial({map}),31.59,2.2,4.46,4.88,1.99,-pi/2);
  box(wood,.51,1.045,.77,29.21,.522,3.52);
  box(oak,.62,.047,.86,29.21,1.049,3.52);
  // Pendants centre on the aisle. Their glass stays bright after sunset.
  for(const s of both)for(let i=0;i<5;i++){
    const x=s*(11.9+3.97*i);
    for (const z of [-4.46,4.46]){
      if(x< -26 && z<0)continue;
      beam(gold,[x,3.83,z],[x,4.38,z],.019);
      cylinder(gold,.17,.066,x,3.87,z);
      sphere(bulb,.158,x,3.716,z);
    }

  }
}
