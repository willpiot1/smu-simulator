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
  group.add(room);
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
  const inside=p=>lower.contains(p.x,p.y,p.z) || p.x>82.7&&p.x<108.56&&Math.abs(p.z-Z)<(p.x<87.96?12.35:20.9)&&p.y<Y+11.6;
  const overhead=(x,z)=>x>=88 && (Math.abs(z)>=14.65||x>101.35&&Math.abs(z)>1.67);
  world.cox.commons={zone:area(83,-20.8,25.4,41.6),inside,seats,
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
      if(z<1.8) for(const {start,end,dx,base,rise,w} of flights) {
        if(p.x<start-dx/2 || p.x>end || z>w/2) continue;
        const h=Y+base+Math.min(p.x-start+dx/2,end-start)*rise/dx;
        if(Math.abs(p.y-h)<rise*.55) return h;
      }
      return p.y;
    },
    stairWeight(p) {
      if(lower.stair(p.x,p.z))return lower.view(p);
      if (p.x<94.7 || p.x>106.55 || Math.abs(p.z-Z)>1.73) return 0;
      return T.MathUtils.smoothstep(p.x,94.7,95.7)*(1-T.MathUtils.smoothstep(p.x,105.3,106.55));
    },
    // Ease the follow view onto the slope before crossing the low
    // soffit. At the landing the player's normal orbit is restored.
    stairView(p) {
      return T.MathUtils.smoothstep(p.x,94.12,99.02)*(1-T.MathUtils.smoothstep(p.x,102.35,106.4))*
        (1-T.MathUtils.smoothstep(Math.abs(p.z-Z),.95,2.04));
    },
    blocksCamera(p){
      const y=p.y-Y,z=p.z-Z;
      return (overhead(p.x,z)&&y<level+.18&&y>level-.56) ||
        (Math.abs(z)<1.75&&p.x>=97.3&&p.x<99.31&&y>3.32&&y<5.27) ||
        (p.x<88.35 && p.x>87.6&&y>3.04) || (p.x<88&&y>6.8);
    },
    update(pos,cam,dt,sky) {
      lower.update(pos,cam);
      if(inside(cam)) sky.rain.visible=false;
      room.visible=Math.abs(cam.x-92)<121&&Math.abs(cam.z-Z)<103;
      if(!room.visible) return;
      skyPanel.color.setRGB(1.18,1.52,1.82).multiplyScalar(1-.982*sky.night);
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
  box(plaster,108.25,5.7,0,.41,11.54,42);
  block(108.45,0,1.05,42);
  // The overlook wraps around both ends. The floor below is still
  // accessible. Use the feet height to distinguish the two walks.
  world.addHeightPatch(88,108.2,Z-21,Z+21,(x,z,y)=>
    y!=null && y>Y+level-.87 && overhead(x,z-Z)?Y+level:null);
  for(const s of [-1,1]) {
    box(upper,98.19,4.22,17.73*s,20.3,.36,6.16);
    box(upper,104.81,4.22,8.15*s,6.92,.36,13);
    if(s>0) {
      box(plaster,98.15,5.67,20.84,20.46,11.52,.44);
      block(98.24,20.86,20.57,.59);
    } else {
      box(plaster,98.15,7.24,-20.84,20.46,8.38,.44);
      block(98.24,-20.86,20.57,.59,11.5,3);
      for(const [x,l] of [[90.36,4.88],[102.36,12.12]]) {
        box(plaster,x,1.52,-20.84,l,3.06,.44);
        block(x,-20.84,l,.56);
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
    for(const y of [.18,4.55,7.96]) box(stone,108,y,s*10.22,.21,.16,20.4);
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
    else label('CLASSROOMS   •   LOWER LEVEL',cx,2.98,z+.336,4.61,.30,a);
    rail(cx-r,z,cx+r,z,level);
    block(cx,z,6.8,.37,5.55,3.99);
    block(cx,z,6.8,.53,4.34,2.65);
  }

  // Three incised stone bays and three brick upper openings on each
  // side of the curved stair. Rails are visible from both floors.
  const velvet=M.finish('#324a69','textile');
  for(const s of sides) {
    for(let i=0;i<3;i++) {
      const z=s*(5.97+3.33*i);
      box(plaster,102.94,1.99,z,.34,4.01,3.52);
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
      block(101.83,z,1.54,3.36,4.4);
      box(brick,101.52,9.51,z,.47,3.85,3.38);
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
    const start=s>0?-pi/2+cut:-pi;
    arc(stone,radius,1.82,3.64,start,pi/2-cut);
    for(let i=0;i<7;i++) arc(reveal,radius+.014,.47+i*.525,.027,start,pi/2-cut);
    for(let j=0;j<8;j++) {
      const a=cut+(pi/2-cut)*(j+.5)/8;
      const x=101.5-(radius-.27)*Math.cos(a),z=s*(radius-.27)*Math.sin(a);
      box(stone,x,1.88,z,.44,3.76,.61,s*a);
      block(x,z,.61,.58,4.28);
    }
    const x=97.76;
    box(stone,x,1.95,s*1.94,.69,3.92,.43);
    box(milk,x-.39,2.09,s*1.94,.097,4.1,.37);
    block(x,1.94*s,.84,.45,8.1);
    box(stone,99.86,2.07,s*1.79,4.38,4.14,.22);
    block(101.45,1.755*s,7.34,.18,5.48);
    const cx=98.73,z=2.39*s;
    cyl(plaster,cx,7.87,z,.45,6.86,.412,44);
    for(const [y,r,h] of [[4.51,.59,.21],[4.67,.542,.12],[4.8,.486,.14],[11.15,.51,.17],[11.31,.57,.19]]) cyl(milk,cx,y,z,r,h);
    block(cx,z,.9,.91,11.5,4.01);
    rail(101.63,s*1.54,105.25,s*1.54,2.46,level);
    cyl(iron,105.25,level+.53,s*1.54,.044,1.09);
    beam(gold,[105.25,level+1.07,s*1.54],[105.19,level+1.07,s*1.81],.035);
    beam(iron,[105.25,level+.94,s*1.54],[105.19,level+.94,s*1.81],.027);
    for(const y of [level+1.07,level+.09]) beam(iron,[102.18,y,s*1.81],[101.82,y,s*1.81],.023);
    cyl(iron,101.82,level+.56,s*1.81,.043,1.04);
    box(milk,101.58,9.78,s*2.96,.46,3.38,1.28);
  }
  arc(stone,radius,3.83,1.02,-pi,pi);
  for(const [r,y,h] of [[4.23,4.09,.14],[4.38,4.29,.21],[4.4,4.42,.08]]) arc(milk,r,y,h,-pi,pi);
  box(plaster,98.55,3.82,0,1.43,.57,3.86);
  // The curved parapet caps the drum. Cut its return short above the
  // stairs to preserve more than two metres of clear height at every tread.
  arc(milk,4.215,3.378,.11,-pi,pi);
  for(let i=0;i<44;i++){
    const a=(i-21.5)*pi/44, c=Math.cos(a), t=Math.sin(a);
    box(stone,101.5-3.77*c,3.89,3.77*t,.78,1.03,.318,a);
    box(milk,101.5-3.91*c,4.38,3.91*t,.85,.15,.311,a);
    box(milk,101.5-3.04*c,4.14,3.04*t,.94,.52,.282,a);

  }
  // Solid half-round guard with continuous inside and outside faces.
  function guard(m,y,r,h,width) {
    const g=new T.Shape();
    g.absarc(0,0,r,pi*.5,pi*1.5,false);
    g.absarc(0,0,r-width,1.5*pi,.5*pi,true);
    g.closePath();
    geom(m,new T.ExtrudeGeometry(g,{depth:h,bevelEnabled:false,curveSegments:44}).rotateX(-pi/2).translate(101.5,y,0));
  }
  guard(stone,4.335,2.58,.854,.221);
  guard(milk,5.162,2.636,.114,.333);
  guard(milk,4.393,2.611,.143,.299);
  for(const s of sides) {
    rail(102.18,s*1.81,105.19,s*1.81,level);
    block(103.62,s*1.81,3.14,.068,5.51,4);
    box(stone,101.79,4.75,s*1.76,.52,.87,.41);
    box(milk,101.79,5.19,s*1.76,.54,.105,.52);
    box(stone,100.14,4.04,s*2.83,2.38,.69,2.34);
    box(stone,100.66,4.12,2.95*s,1.94,.51,2.48);
    box(milk,100.64,4.41,2.95*s,1.95,.104,2.52);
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
  box(stone,97.8,.325,0,.92,.65,3.52); patch(97.34,-1.76,.92,3.52,.65);
  run(98.26,22,.32,.65,(level-.65)/22,3.32);
  box(upper,106.88,4.21,0,3.16,.38,3.32); patch(105.3,-1.66,3.16,3.32,level);
  for(const s of sides) {
    block(96.68,s*1.71,1.81,.085,1.76);
    for(const x of [95.91,97.39]) beam(iron,[x,x<96?.052:.65,s*1.71],[x,x<96?1.14:1.72,s*1.71],.032);
    beam(gold,[95.74,1.07,s*1.71],[97.51,1.77,s*1.71],.046);
    beam(gold,[97.51,1.77,s*1.71],[98.26,1.72,s*1.57],.044);
    beam(gold,[98.26,1.72,s*1.57],[101.72,3.58,s*1.57],.044);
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
  box(milk,88.19,7.7,0,.86,1.24,25.55);
  box(milk,88.22,11.24,0,.91,.45,25.4);
  box(plaster,85.46,3.52,0,4.87,.26,24.1);
  for(let k=-2;k<=2;k++) {
    const z=k*4.88;
    box(plaster,88.22,8.19,z,.78,.23,4.2);
    for(const side of sides) {
      box(milk,88.2,9.57,z+side*2.06,.77,3.16,.18);
      box(milk,88.2,5.6,z+side*2.06,.76,3.18,.17);
    }
    for(let j=-4;j<=4;j++) {
      box(plaster,88.58,9.67,z+.49*j,.11,2.93,j%4?.035:.088);
      box(plaster,88.12,5.61,z+.49*j,.11,3.04,j%4?.035:.088);
    }
    for(const y of [4.97,5.85,6.73,9.17,10.13])box(plaster,y>8?88.58:88.11,y,z,.119,.046,4.09);
    box(milk,88.25,8.18,z,.86,.17,4.12);
  }
  // A high diffuse clerestory above the shallow glass pavilion.
  const skyPanel=new T.MeshBasicMaterial();
  for(let j=-2;j<=2;j++) box(skyPanel,88.51,9.57,j*4.88,.032,3.36,4.22);


  function chandelier(x,y,z,r,ceiling,n) {
    cyl(gold,x,ceiling-.07,z,.31,.14);
    cyl(gold,x,y+(ceiling-y)*.83,z,.028,(ceiling-y)*.34);
    cyl(gold,x,y+(ceiling-y)*.66,z,r*.13,.125);
    for(const [dy,size] of [[0,.078],[-.096,.026],[.096,.026]]) {
      geom(gold,new T.TorusGeometry(r,size,8,72).rotateX(pi/2).translate(x,y+dy,z));
    }
    geom(gold,new T.CylinderGeometry(r,r,.19,80,1,true).translate(x,y,z));
    for(let j=0;j<n;j++) {
      const a=j*2*pi/n, u=x+r*Math.cos(a), v=z+r*Math.sin(a);
      if(j%3===0) beam(gold,[x,y+(ceiling-y)*.66,z],[u,y+.06,v],.011);
      cyl(gold,u,y,v,.112,.19);
      cyl(gold,u,y+.291,v,.085,.017);
      for(let k=1;k<5;k++){
        const b=a+k*pi*2/n/5;
        cyl(gold,x+(r+.006)*Math.cos(b),y,z+(r+.006)*Math.sin(b),.016,.163,.016,7);
      }
      cyl(glow,u,y+.183,v,.084,.21,.084,16);
      cyl(glow,u,y-.142,v,.081,.088,.081,16);
    }
  }
  for(const z of [-8.65,0,8.65]) chandelier(93.78,7.49,z,1.62,11.42,18);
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
  for(const [m,list] of batches) {
    const g=mergeParts(list);
    const mesh=new T.Mesh(g,m);
    mesh.receiveShadow=true;
    mesh.castShadow=!m.isMeshBasicMaterial&&!m.transparent;
    room.add(mesh);
  }
}
