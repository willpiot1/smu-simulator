import { buildOverlook } from './overlook.js';
import { lowerLevel } from './lowerLevel.js';
import * as T from 'three';
import { mergeParts } from './mergeParts.js';
import {finishes} from './commonsFinish.js';
import {furnish} from './commonsFurniture.js';
import {inscription} from './coxFinish.js';

const pi=Math.PI, level=4.4;
export function buildCommons({world,group,Y,Z,solid,materials}) {
  // Local x faces into Fincher. The long axis of the atrium is parallel
  // to the courtyard glass. z=0 is the sightline to the main stair.
  const room=new T.Group();
  room.name='Justin B. Cox Family Commons';
  // Leave the rooms in the scene when the opaque end suites occlude
  // the campus. Keep the same transform and phone geometry packing.
  room.position.copy(group.position);
  world.scene.add(room);
  const M=finishes();
  const {stone,milk,plaster,gold,iron,floor,upper,glow,reveal,brick,shade}=M;
  const batches=new Map(), seats=[],doors=[],flights=[];
  const geom=(m,g)=>{
    if(!batches.has(m)) batches.set(m,[]);
    batches.get(m).push(g);
  };
  const unit=new T.BoxGeometry();
  function box(m,x,y,z,l,h,w,a=0) {
    if(!m.isMeshBasicMaterial&&l*h*w>.004) M.stamp(x,y,z,l,h,w);
    const g=unit.clone().scale(l,h,w);
    if(a) g.rotateY(a);
    geom(m,g.translate(x,y,z));
  }
  function cyl(m,x,y,z,r,h,top=r,n=24) {
    geom(m,new T.CylinderGeometry(top,r,h,n).translate(x,y,z));
  }
  function beam(m,a,b,r) {
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.CylinderGeometry(r,r,v.length(),8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    geom(m,g.translate(...a.map((f,i)=>(f+b[i])/2)));
  }
  function panel(m,x,y,z,w,h,a=-pi/2) {
    geom(m,new T.PlaneGeometry(w,h).rotateY(a).translate(x,y,z));
  }
  const label=(s,...args)=>panel(inscription(s,args[3]/args[4]),...args);
  function block(x,z,l,w,h=11.55,from=-2) {
    const c=solid(x-l/2,z-w/2,l,w,h);
    c.minY=Y+from;
    return c;
  }
  const patch=(x,z,l,w,h)=>world.addHeightPatch(x,x+l,Z+z,Z+z+w,()=>Y+h);
  const area=(x,z,w,d)=>[[x,Z+z],[x+w,Z+z],[x+w,Z+z+d],[x,Z+z+d]];
  const lower=lowerLevel(world);
  const eastViews=[-16,16].map(d=>new T.Box3(new T.Vector3(107.6,Y,Z+d-1.3),new T.Vector3(109.1,Y+3.15,Z+d+1.3)));
  // The main line of sight to campus from the atrium. Include the complete
  // west glazing and its surrounds, so rotation never reveals a missing bay.
  const windows=new T.Box3(new T.Vector3(82,Y-1,Z-13),new T.Vector3(88.8,Y+11.5,Z+13));
  const inside=p=>lower.contains(p.x,p.y,p.z) || p.x>82.7&&p.x<108.56&&Math.abs(p.z-Z)<(p.x<87.96?12.35:p.y>Y+3.5?33.6:20.9)&&p.y<Y+11.6;
  const overhead=(x,z)=>x>=88 && (Math.abs(z)>=14.65||x>101.35&&Math.abs(z)>1.67);
  world.cox.commons={room,zone:area(83,-20.8,25.4,41.6),inside,seats,
    approach(p) {
      if(inside(p)) return 1;
      if(p.x>=82.7 || p.y>Y+3) return 0;
      return T.MathUtils.smoothstep(p.x,78,82.7)*(1-T.MathUtils.smoothstep(Math.abs(p.z-Z),1.5,3.5));
    },
    // Feet and collision use the individual treads. The head and hips
    // travel up the line through their centres instead of popping up a riser.
    bodyHeight(p) {
      if(lower.stair(p.x,p.z))return lower.bodyHeight(p);
      const z=Math.abs(p.z-Z);
      if(p.x>98.26 && p.x<100.04 && z>3.44 && z<5.01){
        const h=Y+.034+Math.min(4,(5.015-z)/.35)*.154;
        if(Math.abs(p.y-h)<.09)return h;
      }
      if(z<1.8) for(const {start,end,dx,base,rise,w} of flights) {
        if(p.x<start-dx/2 || p.x>end || z>w/2) continue;
        const h=Y+base+Math.min(p.x-start+dx/2,end-start)*rise/dx;
        if(Math.abs(p.y-h)<rise*.55) return h;
      }
      return p.y;
    },
    stairWeight(p) {
      if(lower.stair(p.x,p.z))return lower.view(p);
      if(p.x>98.26 && p.x<100.04 && Math.abs(p.z-Z)<5)return 1;
      if (p.x<94.7 || p.x>106.55 || Math.abs(p.z-Z)>1.73) return 0;
      return T.MathUtils.smoothstep(p.x,94.7,95.7)*(1-T.MathUtils.smoothstep(p.x,105.3,106.55));
    },
    // Ease the follow view onto the slope before crossing the low
    // soffit. At the landing the player's normal orbit is restored.
    stairView(p) {
      const lateral=T.MathUtils.smoothstep(p.x,97.82,98.48)*(1-T.MathUtils.smoothstep(p.x,99.92,100.47))*
        (1-T.MathUtils.smoothstep(Math.abs(p.z-Z),2.8,5.46));
      return Math.max(lateral,T.MathUtils.smoothstep(p.x,94.12,99.02)*(1-T.MathUtils.smoothstep(p.x,102.35,106.4))*
        (1-T.MathUtils.smoothstep(Math.abs(p.z-Z),.95,2.04)));
    },
    blocksCamera(p){
      const y=p.y-Y,z=p.z-Z;
      if(Math.abs(z)>20.78&&y>level) return y>(z<0?8.12:11.01);
      if(Math.abs(z)<3.64 && p.x>98 && p.x<100.1 && y>3.23 && y<5.24)return true;
      return (overhead(p.x,z)&&y<level+.18&&y>level-.56) ||
        (Math.abs(z)<1.75&&p.x>=97.3&&p.x<99.31&&y>3.32&&y<5.27) ||
        (p.x<88.35 && p.x>87.6&&y>3.04) || (p.x<88&&y>6.8);
    },
    update(pos,cam,dt,sky,frustum) {
      lower.update(pos,cam);
      if(inside(cam)) sky.rain.visible=false;
      room.visible=world.root.visible && Math.abs(cam.x-92)<121&&Math.abs(cam.z-Z)<103;
      if(inside(cam) && Math.abs(cam.z-Z)>21.12 && cam.y>Y+level &&
         Math.abs(pos.z-Z)>20.46 && inside(pos)) world.root.visible=false;
      if(!room.visible) return;
      if(frustum && inside(pos) && inside(cam) && cam.x>89 && !frustum.intersectsBox(windows) && !eastViews.some(box=>frustum.intersectsBox(box)))
        world.root.visible=false;
      for(const [sign,wing] of wings) {
        wing.visible=inside(cam) && cam.y>Y+3.15 && sign*(cam.z-Z)>-20.9;
      }
      skyPanel.color.setRGB(1.88,2.27,2.68).multiplyScalar(1-.982*sky.night);
      daylight.color.copy(skyPanel.color);
      frost.opacity=.52-.48*sky.night;
      const dist=Math.hypot(pos.x-83.1,pos.z-Z);
      // Keep the leaves apart until the trailing camera has cleared the glass.
      const through=dist<6.3&&(pos.x-83.3)*(cam.x-83.3)<=0 && Math.abs(cam.z-Z)<1.65;
      const open=through?1:1-T.MathUtils.smoothstep(dist,2.51,5.85);
      for(const d of doors) {
        const target=d.userData.side*(.75+1.48*open);
        d.position.z=T.MathUtils.damp(d.position.z,target,16,dt);
      }
    }
  };
  // The middle pair of glass doors slide behind the fixed sidelights.
  for(const s of [-1,1]) {
    const door=new T.Group(); room.add(door); doors.push(door);
    door.position.set(83.32,0,s*.75); door.userData.side=s;
    const part=(m,x,y,z,l,h,w)=>{
      const mesh=new T.Mesh(new T.BoxGeometry(l,h,w),m);
      mesh.position.set(x,y,z); door.add(mesh);
    };
    part(materials.glazing,0,1.47,0,.02,2.89,1.5);
    for(const k of [-1,1]) {
      part(iron,0,1.48,k*.716,.083,2.96,.061);
      part(gold,k*.13,1.17,-s*.58,.043,.77,.042);
      for(const y of [.82,1.52]) part(gold,k*.07,y,-s*.58,.15,.044,.043);
    }
    for(const y of [.13,1.78,2.89]) part(iron,0,y,0,.078,y===.13?.24:.058,1.5);
    block(83.1,s*7.05,.46,11.1,7.2);
    block(85.63,s*12.36,5.36,.57,8.64);
    block(88,s*16.45,.58,8.46);
    box(stone,88.63,5.75,s*16.88,.94,11.5,8.92);
    block(88.66,16.88*s,.95,8.92);
    box(plaster,88.8,7.72,s*13.67,.89,7.4,2.13);
    box(milk,89.04,4.09,s*13.67,.57,.27,2.13);
    for(let j=0;j<7;j++) box(reveal,89.111,.44+j*.53,s*13.58,.026,.02,2.02);
  }
  box(iron,83.32,2.98,0,.34,.18,3.32);
  box(iron,85.14,.045,0,3.27,.025,3.17);
  box(floor,85.53,-.066,0,5.12,.20,24.25);
  box(floor,98.2,-.066,0,20.41,.20,41.5);
  patch(82.95,-12.14,5.15,24.28,.034);
  patch(88,-20.8,20.45,41.6,.034);
  box(plaster,98.1,11.54,0,20.6,.22,41.75);
  for(const [z,width] of [[0,29.6],[-19.1,3.8],[19.1,3.8]]){
    box(plaster,108.25,5.7,z,.41,11.54,width);
    block(108.45,z,1.05,width);
    box(stone,108,.18,z,.21,.16,width);
  }
  for(const sign of [-1,1]){
    box(plaster,108.25,7.25,sign*16,.41,8.5,2.4);
    block(108.45,sign*16,1.05,2.4,11.55,3);
  }
  // The overlook wraps around both ends. The floor below is still
  // accessible. Use the feet height to distinguish the two walks.
  world.addHeightPatch(88,108.2,Z-33.5,Z+33.5,(x,z,y)=>
    y!=null && y>Y+level-.87 && overhead(x,z-Z)?Y+level:null);
  for(const s of [-1,1]) {
    box(upper,98.19,4.22,17.73*s,20.3,.36,6.16);
    box(upper,104.81,4.22,8.15*s,6.92,.36,13);
    for(const [x,w] of [[95.66,15.42],[107.17,2.46]]){
      box(plaster,x,7.92,s*20.84,w,7.04,.44);
      block(x,s*20.84,w,.53,11.5,4.34);
    }
    box(plaster,104.66,9.46,s*20.84,2.58,4,.44);
    block(104.66,s*20.84,2.58,.46,11.46,7.43);
    box(plaster,98.15,3.725,s*20.84,20.46,1.35,.44);
    block(98.24,s*20.86,20.57,.53,4.4,3.05);
    if(s>0){
      box(plaster,98.15,1.525,20.84,20.46,3.05,.44);
      block(98.24,20.86,20.57,.59,3.05);
    } else {
      for(const [x,l] of [[90.36,4.88],[102.36,12.12]]) {
        box(plaster,x,1.52,-20.84,l,3.06,.44);
        block(x,-20.84,l,.56,3.05);
      }
    }
    // Upper corridor with a dropped ceiling and panelled piers.
    box(plaster,104.84,8.27,10.27*s,7.04,.32,21.22);
    box(plaster,95,8.27,17.86*s,14,.32,6.1);
    for(const z of [4.4,9.45,14.6,19.94]) {
      box(milk,104.85,7.97,s*z,6.7,.31,.48);
      for(const x of [101.96,107.83]) {
        box(plaster,x,6.17,s*z,.43,3.64,.49);
        box(milk,x,7.74,s*z,.61,.19,.67);
        box(stone,x,4.57,s*z,.59,.31,.62);
        block(x,z*s,.53,.53,8.2,3.99);
      }
    }
    for(const x of [89.16,94.62,100.1]) box(milk,x,7.99,s*17.84,.45,.25,6.04);
    for(const y of [4.55,7.96]) box(stone,108,y,s*10.22,.21,.16,20.4);
  }
  // Brass-capped iron guards, including the paired bowed spindles.
  function rail(x,z,x2,z2,y,y2=y) {
    const span=Math.hypot(x2-x,z2-z), n=Math.ceil(span/1.24);
    const at=(k,h)=>[x+k*(x2-x),y+(y2-y)*k+h,z+k*(z2-z)];
    for(const h of [.092,.94,1.07]) beam(h>1?gold:iron,at(0,h),at(1,h),h>1?.035:.023);
    for(let i=0;i<=n*5;i++){
      if(i%5===2||i%5===3) continue;
      const u=i/(n*5);
      beam(iron,at(u,.044),at(u,1.062),i%5?.013:.024);
    }
    for(let i=0;i<n;i++) {
      const u=(i+.5)/n;
      for(const side of [-1,1]) {
        let last;
        for(let k=0;k<=6;k++){
          const p=at(u+side*(.172-.218*Math.sin(k*pi/6))/span,.096+.842*k/6);
          if(last) beam(iron,last,p,.014);
          last=p;
        }
      }
      const [a,b,c]=at(u,.524);
      geom(iron,new T.SphereGeometry(.067,9,6).scale(1,1.98,1).translate(a,b,c));
    }
  }
  const sides=[-1,1];
  // The cafe and the opposite lobby sit below matching fanlights.
  for(const s of sides) {
    const z=14.83*s, cx=94.55, a=s>0?pi:0;
    const r=3.37, spring=7.13, h=11.46;
    for(const side of sides) {
      const x=cx+side*4.99;
      box(stone,x,5.75,z,3.24,11.5,.5);
      block(x,z,3.24,.56);
      for(let i=0;i<7;i++) box(reveal,x,.55*i+.45,z-.255*s,3.23,.023,.02);
      box(milk,cx+side*(r+.125),7.32,z,.25,6.8,.7);
    }
    const surround=new T.Shape();
    surround.moveTo(-r,h); surround.lineTo(-r,spring);
    surround.absarc(0,spring,r,pi,0,true); surround.lineTo(r,h); surround.closePath();
    geom(plaster,new T.ExtrudeGeometry(surround,{depth:.57,bevelEnabled:false}).translate(cx,0,z-.285));
    for(const k of [1,-1]) geom(milk,new T.RingGeometry(r,r+.19,56,1,0,pi).rotateY(k>0?0:pi).translate(cx,spring,z+k*.31));
    geom(reveal,new T.CircleGeometry(r-.065,48,0,pi).rotateY(a).translate(cx,spring,z+.15*s));
    for(const x of [-2.05,0,2.05]) {
      const t=Math.sqrt(r*r-x*x);
      box(plaster,cx+x,spring+t/2,z,.14,t,.37);
    }
    for(const y of [3.48,7.04]) {
      box(plaster,cx,y,z,6.82,y<4?1.66:.23,.64);
      for(const dy of [-.11,.09]) box(milk,cx,y+dy,z,7.22,.072,.78);
    }
    label(s>0?'FAMILY OVERLOOK LOBBY':'FINCHER MEMORIAL BUILDING',cx,3.82,z-s*.332,4.63,.29,a);
    if(s>0) label('BISTRO',cx,2.98,z-.336,1.38,.27,a);
    else {
      // Glazed wall of the international study room. Keep the gap in
      // the centre open for the path to the lower level.
      for(const d of sides){
        const x=cx+d*2.3;
        const glass=new T.MeshBasicMaterial({transparent:true,color:0xabcde5,opacity:.12,depthWrite:false,side:T.DoubleSide});
        panel(glass,x,1.35,z,2.1,2.63,0);
        for(const y of [.112,2.29,2.63])box(milk,x,y,z,2.16,.094,.16);
        for(const dx of [-1.07,.17,1.04])box(milk,x+d*dx,1.356,z,.091,2.67,.17);
        block(x,z,2.16,.136,2.71);
      }
      box(milk,cx,2.29,z,2.51,.094,.16);
    }
    rail(cx-r,z,cx+r,z,level);
    block(cx,z,6.8,.37,5.55,3.99);
    block(cx,z,6.8,.53,4.34,2.65);
  }

  // Three incised stone bays and three brick upper openings on each
  // side of the curved stair. Rails are visible from both floors.
  const velvet=M.finish('#273f72','banquette');
  for(const s of sides) {
    for(let i=0;i<3;i++) {
      const z=s*(5.97+3.33*i);
      box(M.ink,102.94,1.99,z,.34,4.01,3.32);
      box(glow,101.91,3.632,z,.93,.051,.072);
      box(M.walnut,101.96,1.84,z,1.06,.077,1.55);
      box(iron,102.37,2.26,z,.062,.59,.98);
      box(M.reveal,102.32,2.26,z,.021,.536,.931);
      box(M.ink,102.39,2.01,z,.07,.38,.061);
      for(const side of sides) {
        box(M.wood,102.46,2.05,z+side*.61,.234,.317,.056);
        box(M.walnut,102.39,2.01,z+side*.54,.244,.244,.046);
      }
      box(stone,101.75,.57,z,1.46,1.1,3.34);
      box(milk,101.76,3.89,z,1.4,.48,3.36);
      box(glow,101.22,3.594,z,.076,.045,1.58);
      box(plaster,101.812,6.061,z+1.665*s,.112,3.22,1.644);
      box(plaster,101.815,7.881,z,.11,.461,3.331);
      box(milk,101.83,4.492,z,.152,.182,3.333);
      block(101.83,z,1.54,3.36,4.4);
      box(brick,101.52,9.51,z,.47,3.85,3.38);
      for(const d of sides)box(milk,101.61,6.09,z+.828*d,.636,3.086,.097);
      box(milk,101.61,7.618,z,.66,.093,1.72);
      rail(101.26,z-.81,101.26,z+.81,4.39);
      rail(101.09,z-.81,101.09,z+.81,1.13);
      block(101.52,z,.51,3.34,8,4);
      box(milk,101.28,9.32,z,.22,1.84,1.41);
      box(reveal,101.14,9.32,z,.08,1.61,1.19);
      for(let k=-1;k<=1;k++) {
        box(milk,101.08,9.32,z+k*.39,.05,1.6,.034);
        box(milk,101.08,9.32+k*.4,z,.05,.038,1.22);
      }
    }
    for(let i=0;i<=3;i++) {
      const z=s*(4.305+3.33*i);
      box(brick,101.52,6.03,z,.47,3.22,1.66);
      if(i<3){
        box(gold,102.002,6.65,z,.13,.115,.196);
        for(const d of sides)cyl(glow,102.02,6.65+d*.143,z,.066,.143);
      }
      box(stone,101.86,2.06,z,1.69,4.1,1.66);
      for(let k=0;k<7;k++) box(reveal,101.009,k*.53+.42,z,.03,.025,1.65);
    }
    box(stone,101.46,4.1,s*9.48,1.13,.51,11.06);
    box(milk,101.37,4.37,s*9.48,1.45,.092,11.06);
    // Narrow upholstered banquette along the base of the old wall.
    box(M.walnut,100.37,.247,s*9.43,.73,.44,9.97);
    box(velvet,100.34,.5,s*9.43,.76,.12,9.97);
    box(velvet,100.73,.82,s*9.43,.14,.69,9.97);
    for(let j=0;j<9;j++) {
      const z=s*(5.11+j*1.08);
      box(velvet,100.56,.86,z,.22,.54,1.039);
      box(gold,100.35,.362,z,.55,.03,1.054);
    }
    block(100.42,s*9.43,.82,9.97,.98);
    shade(100.73,s*9.43,2.32,13,.68);
  }

  // Circular stair breast, with a true opening through its centre.
  const arc=(mat,r,y,h,start,sweep)=>{
    const g=new T.CylinderGeometry(r,r,h,64,1,true,start,sweep);
    geom(mat,g.translate(101.5,y,0));
    const t=new T.RingGeometry(r-.47,r,64,1,start,sweep);
    geom(mat,t.rotateX(-pi/2).rotateY(-pi/2).translate(101.5,y+h/2,0));
  };
  const radius=4.18,cut=Math.asin(1.77/radius);
  for(const s of sides) {
    // 03:14–03:18 in the section view: two lateral openings below
    // the drum meet the first landing before the enclosed flight.
    for(const [lo,hi] of [[cut,.706],[1.226,pi/2]]) {
      const start=s>0?-pi/2+lo:-pi/2-hi;
      arc(stone,radius,1.67,3.34,start,hi-lo);
      for(let i=0;i<6;i++) arc(reveal,radius+.014,.47+i*.525,.027,start,hi-lo);
      for(let j=0;j<4;j++) {
        const a=lo+(hi-lo)*(j+.5)/4;
        const x=101.5-(radius-.19)*Math.cos(a),z=s*(radius-.19)*Math.sin(a);
        box(stone,x,1.72,z,.343,3.44,.39,s*a);
        block(x,z,.37,.395,4.28);
      }
    }
    // Recessed panels, pilaster returns, and paired little ground lights.
    for(const a of [cut,.706,1.226]) {
      const x=101.5-4.185*Math.cos(a),z=s*4.185*Math.sin(a);
      box(milk,x,2.08,z,.103,4.16,.119,s*a);
    }
    for(const a of [.566,1.349]) {
      const x=101.5-4.38*Math.cos(a),z=s*4.38*Math.sin(a);
      cyl(iron,x,.04,z,.147,.012);cyl(glow,x,.049,z,.11,.011);
    }
    // Short flights open onto both study areas.
    const u=99.15;
    for(let j=0;j<4;j++){
      const z=s*(4.665-j*.35), h=.034+.154*(j+1);
      box(stone,u,h/2,z,1.749,h,.35);
      box(milk,u,h-.019,z+s*.019,1.75,.038,.371);
      box(reveal,u,h-.051,z+s*.181,1.75,.016,.015);
      patch(u-.875,z-.175,1.75,.35,h);
    }
    box(stone,u,.325,s*2.58,1.75,.65,1.72);
    patch(u-.875,s*2.58-.86,1.75,1.73,.65);
    for(const dx of [-.864,.864]){
      const x=u+dx;
      box(stone,x,1.685,s*2.46,.16,3.37,1.48);
      block(x,s*2.46,.16,1.48,4.21);
      for(let i=0;i<6;i++)box(reveal,x,.46+i*.48,s*2.46,.174,.023,1.45);
      block(x,s*3.995,.065,1.63,1.73);
      beam(gold,[x,1.04,s*4.92],[x,1.68,s*3.41],.038);
      beam(gold,[x,1.68,s*3.41],[x,1.68,s*2.66],.038);
      for(const [z,h] of [[4.81,1.08],[3.42,1.68]])beam(iron,[x,.046,s*z],[x,h,s*z],.028);
    }
    box(plaster,u,3.35,s*2.53,1.9,.133,1.93);
    cyl(glow,u,3.268,s*2.51,.084,.043);
    box(stone,100.4,1.73,2.85*s,.76,3.46,2.11);
    block(100.4,2.85*s,.76,2.11,4.3);
    const x=97.76;
    box(stone,x,1.95,s*1.94,.69,3.92,.43);
    box(milk,x-.39,2.09,s*1.94,.097,4.1,.37);
    block(x,1.94*s,.84,.45,8.1);
    box(stone,100.97,2.07,s*1.79,2.22,4.14,.22);
    block(102.51,1.755*s,5.18,.18,5.48);
    for(let k=0;k<7;k++)box(reveal,100.94,.52+k*.48,s*1.667,2.15,.024,.047);
    const cx=98.58,z=2.1*s;
    box(plaster,101.26,9.91,s*2.29,.18,1.76,1.25);
    box(reveal,101.14,9.91,s*2.29,.101,1.55,1.09);
    for(let k=-1;k<=1;k++)box(milk,101.068,9.91,s*2.29+k*.291,.062,1.6,.033);
    for(let k=-2;k<=2;k++)box(milk,101.068,9.91+k*.294,s*2.29,.062,.032,1.09);
    cyl(plaster,cx,7.87,z,.45,6.86,.412,44);
    for(const [y,r,h] of [[4.51,.59,.21],[4.67,.542,.12],[4.8,.486,.14],[11.15,.51,.17],[11.31,.57,.19]]) cyl(milk,cx,y,z,r,h);
    block(cx,z,.9,.91,11.5,4.01);
    rail(101.63,s*1.54,105.25,s*1.54,1.96,level);
    cyl(iron,105.25,level+.53,s*1.54,.044,1.09);
    beam(gold,[105.25,level+1.07,s*1.54],[105.19,level+1.07,s*1.81],.035);
    beam(iron,[105.25,level+.94,s*1.54],[105.19,level+.94,s*1.81],.027);
    for(const y of [level+1.07,level+.09]) beam(iron,[102.18,y,s*1.81],[101.82,y,s*1.81],.023);
    cyl(iron,101.82,level+.56,s*1.81,.043,1.04);
    box(milk,101.58,9.78,s*2.96,.46,3.38,1.28);
  }
  arc(stone,radius,3.83,1.02,-pi,pi);
  for(const [r,y,h] of [[4.18,11.28,.4],[4.3,11.05,.09],[4.39,11.17,.11],[4.26,10.96,.068]])
    arc(milk,r,y,h,-pi,pi);
  box(milk,101.18,9.91,0,.18,1.76,1.25);
  box(reveal,101.06,9.91,0,.101,1.55,1.09);
  for(let k=-1;k<=1;k++)box(milk,100.983,9.91,k*.291,.06,1.58,.033);
  for(let k=-2;k<=2;k++)box(milk,100.983,9.91+k*.294,0,.06,.033,1.09);
  for(const [r,y,h] of [[4.23,4.09,.14],[4.38,4.29,.21],[4.4,4.42,.08]]) arc(milk,r,y,h,-pi,pi);
  box(plaster,98.55,3.82,0,1.43,.57,3.86);
  // The curved parapet caps the drum. Cut its return short above the
  // stairs to preserve more than two metres of clear height at every tread.
  arc(milk,4.215,3.378,.11,-pi,pi);
  // Solid half-round guard with continuous inside and outside faces.
  function guard(m,y,r,h,width) {
    const g=new T.Shape();
    g.absarc(0,0,r,pi*.5,pi*1.5,false);
    g.absarc(0,0,r-width,1.5*pi,.5*pi,true);
    g.closePath();
    geom(m,new T.ExtrudeGeometry(g,{depth:h,bevelEnabled:false,curveSegments:44}).rotateX(-pi/2).translate(101.5,y,0));
  }
  guard(stone,3.342,4.147,.981,.726);
  guard(milk,4.31,4.317,.137,1.051);
  guard(milk,3.958,3.417,.445,.938);
  guard(stone,4.335,2.58,.854,.221);
  guard(milk,5.162,2.636,.114,.333);
  guard(milk,4.393,2.611,.143,.299);
  for(const s of sides) {
    rail(102.18,s*1.81,105.19,s*1.81,level);
    block(103.62,s*1.81,3.14,.068,5.51,4);
    box(stone,101.79,4.75,s*1.76,.52,.87,.41);
    box(milk,101.79,5.19,s*1.76,.54,.105,.52);
    box(stone,100.66,4.12,2.76*s,1.86,.51,1.96);
    box(milk,100.64,4.39,2.77*s,1.95,.104,2.02);
    box(plaster,101.22,4.89,3.1*s,.4,.95,2.36);
    box(milk,101.22,5.36,3.1*s,.61,.12,2.4);
    box(plaster,101.51,6.57,4.01*s,.56,4.54,.79);
  }
  box(plaster,101.51,10.07,0,.58,3.37,8.78);
  box(milk,101.47,8.48,0,.84,.21,8.93);
  box(milk,101.47,8.68,0,.76,.16,8.84);
  box(milk,101.47,8.88,0,.7,.11,8.7);
  // First four treads, pause, then the long rising flight.
  function run(start,count,dx,base,rise,w) {
    flights.push({start,end:start+count*dx,dx,base,rise,w});
    for(let i=0;i<count;i++){
      const x=start+dx*i, top=base+(i+1)*rise;
      box(stone,x+dx/2,top/2,0,dx,top,w);
      box(milk,x+dx/2-.022,top-.022,0,dx+.04,.045,w);
      box(reveal,x-.004,top-.059,0,.025,.021,w);
      patch(x,-w/2,dx,w,top);
    }
  }
  run(95.86,4,.37,.034,.154,3.55);
  box(stone,98.56,.325,0,2.44,.65,3.52); patch(97.34,-1.76,2.44,3.52,.65);
  run(99.78,20,.276,.65,(level-.65)/20,3.32);
  box(upper,106.88,4.21,0,3.16,.38,3.32); patch(105.3,-1.66,3.16,3.32,level);
  for(const s of sides) {
    block(96.68,s*1.71,1.81,.085,1.76);
    for(const x of [95.91,97.39]) beam(iron,[x,x<96?.052:.65,s*1.71],[x,x<96?1.14:1.72,s*1.71],.032);
    beam(gold,[95.74,1.07,s*1.71],[97.51,1.77,s*1.71],.046);
    beam(gold,[97.51,1.77,s*1.71],[98.18,1.72,s*1.57],.044);
    beam(gold,[99.77,1.72,s*1.57],[101.72,3.1,s*1.57],.044);
  }
  shade(96.29,0,2.6,5.11,.36);
  // Deep window reveals above the entrance vestibule. Align the divisions
  // with the exterior sash so that the courtyard stays visible from within.
  for(let k=-3;k<=2;k++) {
    const z=(k+.5)*4.88;
    box(stone,88.14,1.86,z,.74,3.75,1.28);
    block(88.14,z,.79,1.28,4);
    for(let j=0;j<7;j++)box(reveal,88.516,.41+.47*j,z,.016,.023,1.28);
    box(milk,88.16,7.49,z,.76,7.75,.69);
    for(const y of [3.95,11.22]) box(plaster,88.22,y,z,.91,.25,.93);
    shade(88.19,z,1.99,2.22,.41);
  }
  box(stone,88.05,3.61,0,1.08,.81,25.58);
  box(milk,88.11,4.06,0,1.3,.14,25.62);
  for(let j=-2;j<=2;j++){
    box(milk,88.56,3.61,4.88*j,.057,.54,3.48);
    box(plaster,88.61,3.61,4.88*j,.069,.29,.91);
    for(let u=-2;u<=2;u++)box(reveal,88.65,3.61+u*.046,4.88*j,.021,.024,.85);
  }

  box(milk,88.22,11.24,0,.91,.45,25.4);
  box(plaster,85.46,3.52,0,4.87,.26,24.1);
  for(let k=-2;k<=2;k++) {
    const z=k*4.88;
    for(const s of sides){
      box(milk,88.23,7.6,z+2.026*s,.83,7.01,.18);
      box(plaster,88.59,7.61,z+2.138*s,.243,6.94,.127);
      for(const y of [4.26,10.97])box(milk,88.49,y,z+2.44*s,.53,.186,.86);
    }
    // 03:08: the windows read as one tall light with a shallow transom
    // and two strong mullions, not two equal storeys.
    for(let j=-5;j<=5;j++){
      box(milk,88.575,7.64,z+j*.386,.091,6.96,Math.abs(j)===3?.103:.024);
    }
    for(let j=1;j<=8;j++)box(milk,88.578,4.154+.768*j,z,.108,j===7?.15:.026,4.04);
    box(milk,88.42,9.53,z,.34,.17,4.04);
    box(milk,88.51,4.179,z,.49,.099,4.09);
  }
  // The rear of the cornice and slate roof are just behind this
  // clerestory. A luminous pane screens them, leaving the trees visible below.
  const skyPanel=new T.MeshBasicMaterial({vertexColors:true});
  const frost=new T.MeshBasicMaterial({color:0xccedff,transparent:true,depthWrite:false,opacity:.48});
  for(let j=-2;j<=2;j++) {
    const g=new T.PlaneGeometry(4.22,4.23,1,3);
    const colors=[];
    for(const v of [[1,1,1],[.91,.99,1],[.78,.87,.97],[.59,.69,.84]])colors.push(...v,...v);
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geom(skyPanel,g.rotateY(pi/2).translate(88.513,9.096,j*4.88));
    panel(frost,88.509,5.577,j*4.88,4.16,2.816,pi/2);
  }
  function chandelier(x,y,z,r,ceiling,n) {
    cyl(gold,x,ceiling-.07,z,.31,.14);
    cyl(gold,x,y+(ceiling-y)*.83,z,.028,(ceiling-y)*.34);
    cyl(gold,x,y+(ceiling-y)*.66,z,r*.13,.125);
    for(const [dy,size] of [[0,.048],[-.072,.019],[.072,.019]]) {
      geom(gold,new T.TorusGeometry(r,size,8,72).rotateX(pi/2).translate(x,y+dy,z));
    }
    geom(gold,new T.CylinderGeometry(r,r,.145,80,1,true).translate(x,y,z));
    for(let j=0;j<n;j++) {
      const a=j*2*pi/n, u=x+r*Math.cos(a), v=z+r*Math.sin(a);
      if(j%3===0) beam(gold,[x,y+(ceiling-y)*.66,z],[u,y+.06,v],.011);
      cyl(gold,u,y,v,.092,.146);
      cyl(gold,u,y+.291,v,.085,.017);
      for(let k=1;k<5;k++){
        const b=a+k*pi*2/n/5;
        cyl(gold,x+(r+.006)*Math.cos(b),y,z+(r+.006)*Math.sin(b),.016,.163,.016,7);
      }
      cyl(glow,u,y+.183,v,.084,.21,.084,16);
      cyl(glow,u,y-.142,v,.081,.088,.081,16);
    }
  }
  for(const z of [-8.65,0,8.65]) chandelier(93.78,7.83,z,1.51,11.42,15);
  for(const z of [-12.74,-5.05,5.05,12.74]) chandelier(104.52,7.48,z,1.04,8.12,12);
  for(const z of [-17.84,17.84]) chandelier(94.5,7.32,z,1.17,8.13,12);
  for(const z of [-9.76,-4.88,0,4.88,9.76]) chandelier(85.65,2.88,z,.61,3.39,9);
  for(let i=-6;i<=6;i++) {
    for(const x of [89.25,96.83,100.02]) cyl(glow,x,11.411,i*2.21,.065,.035);
    for(const x of [102.93,106.64]) cyl(glow,x,8.093,i*3.14,.052,.028);
    if(i) for(const s of sides) cyl(glow,94.45+i*.92,4.008,16.16*s,.057,.085);
  }
  for(const x of [98,99.03]) cyl(glow,x,3.508,0,.076,.06);
  furnish({M,box,beam,cyl,panel,block,label,geom,level,seats});
  const wings=new Map(), daylight=new T.MeshBasicMaterial();
  function flush(side) {
    const target=side?new T.Group():room;
    if(side){
      target.name=side>0?'Event Hall':'Lounge and Boardroom';
      wings.set(side,target);
      room.add(target);
    }
    for(const [m,list] of batches) {
      const mesh=new T.Mesh(mergeParts(list),m);
      mesh.receiveShadow=true;
      mesh.castShadow=!m.isMeshBasicMaterial&&!m.transparent;
      target.add(mesh);
    }
    batches.clear();
  }
  flush();
  buildOverlook({M,box,cyl,beam,block,geom,label,chandelier,level,flush,daylight});
}
