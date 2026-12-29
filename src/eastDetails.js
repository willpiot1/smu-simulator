import * as T from 'three';
import {pi,sides,light,ivory,brass,steel,ink,cherry} from './eastRoomsKit.js';

// Ribbed cachepot with a bromeliad. Curl each blade away from the rosette.
export function centerpiece({add},y=.778){
  const shape=[[.069,0],[.077,.017],[.103,.157],[.11,.174],[.11,.189],[.083,.189],[.083,.171],[0,.171]];
  add(0x532816,new T.LatheGeometry(shape.map(([x,z])=>new T.Vector2(x,z)),14).translate(0,y,0));
  for(let i=0;i<6;i++)add(0x965429,new T.CylinderGeometry(.081+i*.005,.083+i*.005,.012,14,1,true).translate(0,y+.026+.024*i,0));
  for(let i=0;i<28;i++){
    const flower=i>19;
    const geo=new T.PlaneGeometry(1,1,2,6),p=geo.attributes.position;
    for(let j=0;j<p.count;j++){
      const t=p.getY(j)+.5,x=p.getX(j);
      const u=flower?.088:.24+.084*Math.sin(i*7);
      const high=flower?.46+.11*Math.cos(i):.4+.029*(i%6);
      p.setXYZ(j,x*.072*Math.sin(pi*t),y+.168+high*t-u*(flower?.33:2.04)*t**2+Math.abs(x)*.021,u*t*t+.04*t);
    }
    geo.computeVertexNormals();
    add(flower?(i%2?0xce281b:0x9e1408):[0x537524,0x314316,0x6f9534][i%3],geo.rotateY(2.4*i));
  }
}

export function galleryLight(k){
  const {H,add,part}=k;
  // Recessed cans follow the ellipse. Alternate the two rings' spacing.
  for(let j=0;j<14;j++){
    const a=2*pi*(j+.5)/14,x=4.065*Math.sin(a),z=5.398*Math.cos(a);
    const f=part(x,z);
    f.add(0x938569,new T.CylinderGeometry(.102,.092,.022,12).translate(0,H-.012,0));
    f.add(light,new T.CircleGeometry(.076,12).rotateX(pi/2).translate(0,H-.025,0));
    f.illuminate();
  }
  for(const s of sides)for(const t of sides){
    const vent=part(s*2.77,t*5.53);
    vent.box(0xb9ad94,.591,.04,.455,0,H-.019,0);
    for(let j=0;j<4;j++)vent.box(j%2?ivory:0x685f51,.538-.083*j,.012,.393-.066*j,0,H-.045-.009*j,0);
  }
  if(k.i===1){
    // A paneled drum inside the oval, visible from the entrance below.
    for(let j=0;j<22;j++){
      const a=2*pi*j/22;
      const f=part(2.64*Math.sin(a),3.45*Math.cos(a),Math.atan2(3.45*Math.sin(a),2.64*Math.cos(a)));
      f.box(ivory,.047,.366,.072,0,H-.217,0);
    }
  }
}

// Engineered display scattered with mounted prototypes and scale models.
export function engineering(k){
  const {part,box,i}=k;
  if(i===1){
    // An airfoil in section on a pedestal facing the public side of the desk.
    const stand=part(0,.13);
    stand.box(0x243041,3.76,.17,.98,0,.087,0);
    stand.box(0xb0aca2,3.51,.61,.794,0,.455,0);
    stand.box(steel,3.77,.057,1,0,.782,0);
    for(let j=-1;j<=1;j++){
      stand.box(brass,.039,.43,.039,j*1.268,1.008,.034);
      stand.box(steel,.21,.022,.21,j*1.268,.832,.034);
    }
    const profile=new T.Shape();
    profile.moveTo(-.34,0);
    profile.bezierCurveTo(-.425,.12,-.187,.196,.413,.002);
    profile.quadraticCurveTo(.05,.048,-.34,0);
    for(let j=-8;j<=8;j++){
      const rib=new T.ExtrudeGeometry(profile,{depth:.033,bevelEnabled:false,curveSegments:7});
      stand.add(j%4?0xe6b16e:0xad5929,rib.rotateY(pi/2).translate(j*.18,1.192,0));
    }
    stand.box(brass,3.117,.042,.041,0,1.247,-.09);
    stand.sign('AERODYNAMICS     /     WING SECTION',0,.504,.408,2.26,.239,0,'#172d44');
  }else if(i===2){
    box(0x253141,3.94,.81,.867,0,.406,0);
    box(brass,4.041,.036,.927,0,.827,0);
    for(let j=0;j<15;j++){
      const h=.18+.9*(.5+.5*Math.sin(j*.6))+.12*(j%4);
      box(j===3?0xb94037:0x698ea2,.167,h,.54,(j-7)*.214,.848+h/2,0);
    }
  }else{
    for(const s of sides){
      const rack=part(s*.89,0);
      rack.box(0x202634,1.54,2.161,.72,0,1.08,0);
      for(let j=0;j<12;j++){
        rack.box(steel,1.42,.131,.748,0,.171+j*.166,0);
        for(let a=0;a<4;a++)rack.box((j+a)%5?0x74d0bd:0xe4aa57,.044,.029,.033,-.55+a*.081,.187+j*.166,.381);
      }
    }
  }
  k.block(3.99,1,0,0,i!==3);
}

// The workshop's tool library sits behind a glazed divider. Keep the mesh
// opaque, leaving actual sight lines through to the shelves and bins.
export function toolLibrary(k){
  const {box,part,H}=k;
  box(0x576371,8.39,.86,.132,0,.431,0);
  box(0x7f8891,8.39,.173,.132,0,H-.093,0);
  for(let j=-3;j<=3;j++){
    const x=j*1.334;
    box(0x444e59,1.317,2.25,.136,x,1.45,-.891);
    for(let r=0;r<4;r++){
      const y=.733+r*.447;
      box(0xc4c4b3,1.316,.047,.489,x,y,-.669);
      for(let n=0;n<4;n++){
        const f=part(x+(n-1.5)*.314,-.605);
        if((n+r+j)%5===0)continue;
        const h=.169+.036*((n+r+j+3)%4);
        f.box([0xaeb2aa,0x3c6e7e,0xcb8531,0xdbc39a][(r*3+n+j+3)%4],.298,h,.32,0,y+h/2+.024,0);
        f.box(ivory,.142,.073,.015,0,y+.126,.162);
      }
    }
  }
  k.sign('TOOL   LIBRARY',0,2.63,.092,2.14,.314,0,'#266278');
}

// Furniture and panels with a shallow relief that catches raking light.
export function flank(k,w){
  const {box,H}=k;
  const count=Math.ceil(w/1.7),step=w/count;
  for(let j=0;j<count;j++){
    const f=k.part((j+.5)*step-w/2,0);
    for(const t of sides){
      f.box(ivory,step-.164,.029,.029,0,.535+t*.304,.131);
      f.box(ivory,.033,.63,.029,t*(step/2-.092),.536,.131);
    }
  }
  for(const y of [H-.35,H-.404])box(0xe1d1b7,w,.031,.068,0,y,.11);
}
export function sconce({add,box,H}){
  box(0x584234,.13,.401,.08,0,2.271,.121);
  add(brass,new T.CylinderGeometry(.108,.079,.094,12).translate(0,2.165,.244));
  add(light,new T.CylinderGeometry(.098,.099,.302,12).translate(0,2.349,.244));
  add(brass,new T.CylinderGeometry(.11,.112,.027,12).translate(0,2.516,.244));
}
export function sideTable(k){
  k.block(.62,.58,0,0,true);
  k.box(cherry,.62,.043,.58,0,.545,0);
  k.box(0x4d261b,.597,.056,.551,0,.493,0);
  for(const s of sides)for(const t of sides)k.box(cherry,.045,.482,.045,s*.269,.241,t*.239);
  centerpiece(k,.57);
}
export function presentation(k){
  const {H,part,box}=k;
  // Ceiling-mount, lens, ventilation slots, and acoustic return.
  box(steel,.254,.047,.21,0,H-.027,0);
  box(steel,.054,.396,.054,0,H-.229,0);
  box(0xddd6bc,.524,.153,.418,0,H-.454,0);
  box(ink,.14,.094,.036,.132,H-.45,-.213);
  box(0x88bbce,.076,.068,.011,.138,H-.449,-.238);
  for(let i=0;i<5;i++)box(steel,.021,.063,.021,.053*i-.208,H-.452,.205);
  for(const s of sides){
    const vent=part(s*2.72,0);
    vent.box(0x606168,.72,.025,.441,0,H-.018,0);
    for(let j=0;j<6;j++)vent.box(ivory,.74,.018,.041,0,H-.038,(j-2.5)*.075);
  }
}
