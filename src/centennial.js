// East side of Cox, R. Gerald Turner Centennial Quadrangle and Collins.
// World metres, +z south. Heights are matched to the existing Commons floor.
import * as T from 'three';
import { kitFor, face, rail, tuft, brick, paving, wall, light } from './eastWalk.js';
import { rect } from './eastWalkPlan.js';
import { terrainHeight, flattenTerrain } from './terrain.js';
import { pi, both } from './hallKit.js';
import { bar, rod, board } from './furniture.js';
import { box } from './classical.js';
import { finish, pane } from './centennialFinish.js';
import { flowers } from './planting.js';
import { mergeParts } from './mergeParts.js';

const ivory='#f4efdf', stone='#d5cbb9', iron='#242d30', dark='#17232a', trim='#e3ddcf';
const entry=-8.196, lane=entry-1.8, terrace=-8.69;
const collins='James M. Collins Executive Education Center';

export const inLinks=(x,z)=>x>108 && x<130 && z>312 && z<391 ||
  x>129 && x<183 && z>415 && z<431 || Math.hypot(x-145.25,z-376.65)<6.2;
export function linkTrees(list){
  for(let i=list.length-1;i>=0;i--)if(inLinks(...list[i]))list.splice(i,1);
  list.push([130.7,348.2,3.15,8.9],[135.1,354.2,3.88,9.3],[131.7,374.14,5.5,12.4],
    [131.5,393.8,5.9,13.6],[138.86,423.3,4.8,10.6],[146.8,423.3,3.62,10.08],
    [166.2,422.8,3.44,9.73],[174.14,422.8,4.77,10.51]);
}

// The filmed approach fans out from the walk to the full stair width.
// Keep the middle clear between the curved limestone seat walls.
const angle=Math.atan2(-23,-24);
function lyle(u,d){
  return [156.9+u*Math.cos(angle)+d*Math.sin(angle),288.9-u*Math.sin(angle)+d*Math.cos(angle)];
}
function caruthGarden(world){
  const k=kitFor(world,'Caruth Hall · Forecourt',finish);
  const blooms=[],y=-8.42;
  const apron=new T.BoxGeometry(26,.242,9.38,24,1,8);
  const p=apron.attributes.position;
  for(let j=0;j<p.count;j++){
    const u=p.getX(j),d=p.getZ(j);
    if(d>0)p.setZ(j,d-2.43*(u/13)**2);
  }
  k.add(paving,apron.rotateY(angle).translate(lyle(0,14.48)[0],y-.121,lyle(0,14.48)[1]));
  world.addHeightPatch(130,160,264,292,(x,z)=>{
    const u=(x-156.9)*Math.cos(angle)-(z-288.9)*Math.sin(angle);
    const d=(x-156.9)*Math.sin(angle)+(z-288.9)*Math.cos(angle);
    return Math.abs(u)<13 && d>=9.79 && d<=19.17-2.43*(u/13)**2?y:null;
  });
  for(const s of both){
    for(let i=0;i<10;i++){
      const u=s*(2.82+i*.924),d=18.886-2.43*(u/13)**2;
      const [x,z]=lyle(u,d),a=angle+Math.atan(4.86*u/169);
      k.add(stone,box(.96,.51,.553).rotateY(a).translate(x,y+.173,z));
      k.add(trim,board(.965,.097,.651,.025).rotateY(a).translate(x,y+.463,z));
      world.addCircleCollider(x,z,.481,y+.51);
      const [px,pz]=lyle(u,d+1.183);
      tuft(k,px,terrainHeight(px,pz)-.04,pz,.365+.16*Math.cos(i*7));
    }
    for(let i=0;i<43;i++){
      const u=s*(6.28+i*.24),d=15.352+.32*Math.cos(i*3.75)+(s<0?.64*Math.max(0,1-((u+11.3)/5.25)**2)**2:0);
      const [x,z]=lyle(u,d),base=Math.max(terrainHeight(x,z),Math.abs(u)<13?y:-100);
      blooms.push([x,base,z,i%6?'#7966bc':'#e4d8fa']);
      if(i%2===0)tuft(k,x,base-.023,z,.311,'#425425');
    }
  }
  const [x,z]=lyle(11.3,14.63),base=terrainHeight(x,z);
  for(const [r,c,h] of [[.369,trim,.018],[.292,stone,.045],[.227,ivory,.065]])
    k.add(c,new T.CylinderGeometry(r,r,.059,28).rotateX(pi/2).translate(0,0,h).rotateY(angle).translate(x,base+.49,z));
  flowers(world.root,blooms);
  k.finish();
}

export function prepareCentennial(world){
  function pad(a,b,c,d,h,feather){
    flattenTerrain(rect(a,b,c,d),h,feather,(x,z)=>x>=a && x<=b && z>=c && z<=d);
  }
  flattenTerrain(rect(-14,14,9,20).map(([u,d])=>lyle(u,d)),-8.65,3,(x,z)=>{
    const dx=x-156.9,dz=z-288.9,d=dx*Math.sin(angle)+dz*Math.cos(angle);
    return Math.abs(dx*Math.cos(angle)-dz*Math.sin(angle))<14 && d>=9 && d<=20;
  });
  pad(111.5,127,314,389,lane-.16,3);
  pad(130,182.5,416,441,terrace-.19,5);
  pad(139,151,371,382,-9.87,4);
  const roads=world.data.roads.map(r=>{
    if(r.t!=='foot')return r;
    if(r.p[0]===120.5 && r.p[1]===485.7){
      // The brick fire lane runs past both Fincher entrances.
      return {...r,w:9.4,p:[...r.p.slice(0,10),122.1,408.4,122.2,404,122.8,376.1,122.96,367,
        123.3,348,123.5,338.6,123.58,335,124.5,290.7,124.91,274.9,125.1,260]};
    }
    if(r.p[0]===122.1 && r.p[1]===416.1)return {...r,w:3.2,p:[122.1,416.1,136.7,416.2,156.5,416.47,166.7,416.6,215.6,417.1]};
    return r;
  });
  const walk=(w,...p)=>roads.push({t:'foot',eastWalk:true,w,p});
  walk(3.9,124.91,274.9,132.1,273.1,138.77,269.97,141.65,272.99,147.46,279.05);
  walk(3.6,123.58,335,117.22,335);
  walk(3.6,122.96,367,117.22,367);
  walk(4.5,156.5,416.47,156.5,418.3);
  walk(3.71,117.47,335,117.47,367);
  walk(4.72,128.7,366.48,128.13,370.5,127.82,376.1,128.13,381.96,128.7,386.86);
  walk(3.2,156.5,376.6,156.5,397.3,156.5,416.47);
  world.data={...world.data,roads};
}

// A true opening through the spandrel. Shared by the Cox portals, pavilion
// and the short covered walks at either end of the Collins patio.
function arch(k,x,z,angle,y,r,spring,h,depth,material,edging){
  const f=face(k,x,y,z,angle);
  const shape=new T.Shape();
  shape.moveTo(-r,h);shape.lineTo(-r,spring);
  shape.absarc(0,spring,r,pi,0,true);shape.lineTo(r,h);shape.closePath();
  f.geo(material,new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:14}).translate(0,0,-depth));
  f.geo(edging,new T.RingGeometry(r-.012,r+.15,28,1,0,pi).translate(0,spring,.019));
  f.panel(trim,.21,.38,.127,0,spring+r+.12,.032);
  for(const s of both)f.panel(edging,.147,spring,.075,s*(r+.063),spring/2,0);
}

// Keep the four pairs of glass leaves in two instanced draws. The trailing
// camera holds a door open until it, too, has passed the threshold.
function entrances(world){
  const frames=[],glass=[],entries=[];
  const part=(w,h,d,x,y)=>frames.push(box(w,h,d,x,y,0));
  const half=.59;
  for(const s of both)part(.066,2.62,.094,s*.554,1.31);
  for(const [y,h] of [[.12,.24],[1.036,.074],[2.56,.12]])part(1.18,h,.092,0,y);
  glass.push(box(1.09,2.38,.016,0,1.38,0));
  for(const z of [-.131,.131]){
    frames.push(box(.042,.741,.047,.428,1.23,z));
    for(const h of [.92,1.54])frames.push(box(.042,.058,.137,.428,h,z*.5));
  }
  const leaves=[frames,glass].map((parts,i)=>{
    const mat=new T.MeshStandardMaterial(i?{color:'#8eabb2',roughness:.15,metalness:.27,transparent:true,opacity:.27,depthWrite:false}:
      {color:ivory,roughness:.37,metalness:.16});
    if(i){
      const canvas=document.createElement('canvas');
      canvas.width=256;canvas.height=80;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';ctx.font='bold 65px Georgia';
      ctx.fillText('SMU',83,63,160);
      ctx.beginPath();ctx.arc(43,41,31,0,2*pi);ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke();
      for(let j=0;j<4;j++)ctx.fillRect(28+j*9,33,4,22);
      ctx.fillRect(24,26,38,4);ctx.fillRect(24,58,38,3);
      const mark=new T.CanvasTexture(canvas);
      mat.onBeforeCompile=sh=>{
        sh.uniforms.mark={value:mark};
        sh.vertexShader='varying vec2 logoUV;\n'+sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n logoUV=(vec2(position.x*sign(position.z),position.y)-vec2(0.,1.64))/vec2(.59,.184)+.5;');
        sh.fragmentShader='uniform sampler2D mark; varying vec2 logoUV;\n'+sh.fragmentShader.replace('#include <opaque_fragment>', `
          vec2 st=vec2(gl_FrontFacing?logoUV.x:1.-logoUV.x,logoUV.y);
          float decal=texture2D(mark,st).a;
          vec3 R=reflect(normalize(-vViewPosition),normal);
          R=(vec4(R,0.)*viewMatrix).xyz;
          float skyline=smoothstep(.014,.14,R.y+.05*sin(R.x*14.)+.04*cos(R.z*31.));
          outgoingLight=mix(outgoingLight*.35+mix(vec3(.052,.08,.067),vec3(.43,.56,.72),skyline),vec3(.87),decal);
          diffuseColor.a=.15+.19*skyline+.63*decal;
          #include <opaque_fragment>`);
      };
    }
    const mesh=new T.InstancedMesh(mergeParts(parts,['position','normal']),mat,8);
    mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    world.root.add(mesh);
    return mesh;
  });
  const mat=new T.Matrix4();
  function place(e){
    for(const s of both){
      const a=s*(half+1.18*e.open);
      mat.makeRotationY(e.angle+(s>0?pi:0)).setPosition(e.x+a*Math.cos(e.angle),e.y,e.z-a*Math.sin(e.angle));
      for(const mesh of leaves){
        mesh.setMatrixAt(2*e.index+(s>0?1:0),mat);
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  world.updateEntries=(p,cam,dt,sky)=>{
    if(p.x>146 && p.x<166 && p.z>429.6 && p.z<439.8 && p.y<terrace+4)sky.rain.visible=false;
    for(const e of entries){
      const d=Math.hypot(p.x-e.x,p.z-e.z);
      if(d>9 && e.open===0)continue;
      const crossed=e.angle?(p.x-e.x)*(cam.x-e.x)<0:(p.z-e.z)*(cam.z-e.z)<0;
      const target=Math.abs(p.y-e.y)>2.6?0:crossed && d<5?1:1-T.MathUtils.smoothstep(d,1.45,3.6);
      if(e.open===target)continue;
      e.open=Math.abs(e.open-target)<.001?target:T.MathUtils.damp(e.open,target,18,dt);
      place(e);
    }
  };
  return (x,y,z,angle=0)=>{
    const e={x,y,z,angle,index:entries.length,open:0};
    entries.push(e);
    for(const mesh of leaves)mesh.count+=2;
    place(e);
  };
}

function steps(world,k,z){
  const start=113.55,run=3.72;
  for(let j=0;j<10;j++){
    const y=entry-j*.18,x=start+j*run/10;
    k.box(stone,.372,y-lane+.18,3.91,x+.186,(y+lane-.18)/2,z);
    k.box(trim,.05,.047,3.91,x+.355,y-.021,z);
    world.addHeightPatch(x,x+.372,z-1.96,z+1.96,()=>y);
  }
  for(const s of both){
    const v=z+s*1.94;
    rail(k,start,v,start+run,v,entry,lane,1.05);
    k.solid(start,start+run,v-.048,v+.048,entry+1.08);
  }
}

function fincher(world,door){
  const k=kitFor(world,'Fincher · East terrace',finish);
  const {add,box:slab,solid,text}=k;
  const x=112.97;
  const f=face(k,x,entry,351,pi/2);
  slab(wall,4.05,11.41,26.4,110.92,entry+3.54,351);
  solid(108.98,112.99,337.8,364.2,entry+9.26);
  for(const [y,h,d] of [[.05,.24,.22],[8.04,.15,.32],[9.18,.24,.43],[9.41,.16,.57]])
    f.panel(ivory,26.69,h,d,0,y,d/2);
  f.panel(trim,26.55,.99,.26,0,8.62,.149);
  text('JOSEPH WYLIE FINCHER MEMORIAL BUILDING',113.269,entry+8.6,351,17.68,.56,pi/2);
  for(let j=-2;j<=2;j++){
    const u=j*5.16;
    f.panel('#665e50',4.55,7.52,.118,u,3.947,.051);
    for(let i=-1;i<=1;i++){
      const a=u+1.46*i;
      f.panel(pane,1.412,7.29,.052,a,3.966,.13);
      for(const s of both)f.panel(ivory,.128,7.34,.141,a+s*.712,3.975,.205);
      for(const s of both)f.panel(trim,.025,7.32,.072,a+s*.233,3.975,.199);
      for(let h=0;h<=6;h++)f.panel(ivory,1.41,h===5||!h?.135:.046,.145,a,.325+h*1.218,.215);
    }
  }
  for(let j=0;j<=5;j++){
    const u=(j-2.5)*5.16;
    f.panel(trim,.53,7.94,.45,u,4,.206);
    for(const y of [.38,7.77])f.panel(ivory,.714,.32,.52,u,y,.239);
  }
  slab(wall,1.81,2.04,26.6,x+.829,entry-.93,351);
  slab(ivory,1.95,.17,26.82,x+.83,entry+.049,351);
  solid(112.93,114.78,337.69,364.31,entry+1.31);
  for(const h of [.24,1.18])slab(h>1?iron:trim,.076,.072,26.57,114.61,entry+h,351);
  for(let j=-12;j<=12;j++){
    const z=351+j*1.06;
    for(const s of both){
      k.post(ivory,.034,1.05,114.61,entry+.647,z+s*.488,6);
      for(const t of both)add(ivory,bar([114.61,entry+.71,z+s*.36],[114.61,entry+.71+t*.469,z],.021,5));
    }
  }
  text('EDWIN L. COX SCHOOL OF BUSINESS',114.759,entry-.529,351,13.37,.484,pi/2);
  text('DAVID B. MILLER BUSINESS QUADRANGLE',114.759,entry-1.13,351,11.45,.359,pi/2);
  slab('#44362b',.96,.093,25.98,115.24,lane-.024,351);
  for(let j=-10;j<=10;j++){
    const z=351+j*1.22;
    for(let n=0;n<3;n++)tuft(k,115.14+.118*Math.sin(4*n),lane,z+n*.26-.25,.389+.086*Math.cos(j*4+n),j%4?'#6d3639':'#465c2d');
  }
  for(const z of [331,371]){
    for(let j=0;j<56;j++)slab(iron,.051,.019,.14,119.63+j*.137,lane+.012,z);
    const u=z===331?119.78:119.09;
    slab(iron,1.405,.039,.031,u,lane+.016,z+.451);
  }
  for(const s of both){
    const z=351+16*s;
    slab(paving,5.56,2.13,5.6,110.82,entry-1.065,z);
    world.addHeightPatch(108.04,113.6,z-2.8,z+2.8,()=>entry);
    steps(world,k,z);
    // Three open arches around a covered landing.
    for(const t of both){
      const a=z+t*2.26;
      for(const b of [109.48,113.07]){
        slab(brick,.811,6.26,.812,b,entry+3.13,a);
        slab(wall,.846,1.11,.85,b,entry+.555,a);
        solid(b-.408,b+.408,a-.408,a+.408,entry+6.27);
      }
      arch(k,111.277,z+t*2.668,t>0?0:pi,entry,1.41,3.41,6.26,.811,brick,ivory);
    }
    arch(k,113.478,z,pi/2,entry,1.88,3.48,6.26,.82,brick,ivory);
    slab(trim,4.65,.23,5.55,111.265,entry+6.36,z);
    slab(light,.47,.087,.47,111.25,entry+6.211,z);
    for(const t of both){
      const a=z+t*1.547;
      slab(iron,.179,.554,.238,109.146,entry+2.443,a);
      slab(light,.115,.439,.184,109.251,entry+2.451,a);
    }
    const frame=face(k,109,entry,z,pi/2);
    for(const sign of both)frame.panel(ivory,.23,3.34,.99,1.27*sign,1.67,-.49);
    frame.panel(trim,2.846,.449,1.11,0,2.838,-.467);
    door(108.68,entry,z,pi/2);
    // Long accessible sloping approach on the outside of each portal.
    const length=15.4,edge=z+2.8*s,end=edge+s*length;
    const top=v=>entry-1.8*Math.abs((v-edge)/length);
    const slope=new T.BoxGeometry(2.88,2.15,length);
    const p=slope.attributes.position;
    for(let j=0;j<p.count;j++)if(p.getY(j)>0)p.setY(j,top(edge+s*length/2+p.getZ(j))-lane+.31);
    add(paving,slope.translate(111.22,lane-.31,edge+s*length/2));
    world.addHeightPatch(109.78,112.66,Math.min(edge,end),Math.max(edge,end),(_,v)=>top(v));
    for(const b of [109.87,112.57]){
      rail(k,b,edge,b,end,entry,lane);
      solid(b-.054,b+.054,Math.min(edge,end),Math.max(edge,end),entry+1.11);
    }
  }
  k.finish();
}

function quadrangle(world){
  const k=kitFor(world,'Centennial Quadrangle',finish);
  const {box:slab,post,solid,add,text}=k;
  const x=145.25,z=376.65,y=-9.686;
  // Eight open bays, octagonal drum and shallow seamed metal dome.
  post(paving,3.727,.28,x,y-.14,z,48);
  world.addHeightPatch(x-3.8,x+3.8,z-3.8,z+3.8,(a,b)=>Math.hypot(x-a,z-b)<3.73?y:null);
  for(let j=0;j<8;j++){
    const a=j*pi/4, b=a+pi/8,u=x+3.035*Math.sin(b),v=z+3.035*Math.cos(b);
    arch(k,x+3.019*Math.sin(a),z+3.019*Math.cos(a),a,y,.856,2.478,3.821,.421,trim,ivory);
    add(wall,box(.663,3.84,.659).rotateY(b).translate(u,y+1.92,v));
    world.addCircleCollider(u,v,.393,y+3.88);
    for(const h of [.16,2.44,3.684])add(ivory,box(.757,.199,.737).rotateY(b).translate(u,y+h,v));
  }
  for(const [h,r,w,c] of [[3.856,3.39,.247,ivory],[4.133,3.31,.379,stone],[4.395,3.503,.174,ivory]])
    add(c,new T.CylinderGeometry(r,r,w,8).rotateY(pi/8).translate(x,y+h,z));
  add('#7f8986',new T.SphereGeometry(3.25,32,12,0,2*pi,0,pi/2).scale(1,.41,1).translate(x,y+4.45,z));
  for(let i=0;i<16;i++)add('#667473',new T.TorusGeometry(3.27,.025,5,14,pi/2).scale(1,.41,1).rotateY(i*pi/8).translate(x,y+4.45,z));
  post('#a08c60',.059,.57,x,y+5.96,z);
  post(light,.228,.21,x,y+3.63,z,16);
  // The long curved stone seat faces the lane. Leave the axial path open.
  for(const s of both)for(let j=0;j<9;j++){
    const a=s*(.249+.083*j),u=x-15.55*Math.cos(a),v=z+15.55*Math.sin(a);
    const base=terrainHeight(u,v);
    add(stone,box(.664,.66,1.288).rotateY(a).translate(u,base+.137,v));
    add(ivory,board(.74,.1,1.285,.023).rotateY(a).translate(u,base+.517,v));
    world.addCircleCollider(u,v,.492,base+.56);
  }
  const u=129.11,v=353.1,b=terrainHeight(u,v);
  slab(brick,.627,1.274,5.89,u,b+.569,v);
  slab(ivory,.747,.131,6.06,u,b+1.252,v);
  slab(stone,.099,.816,4.381,u-.325,b+.75,v);
  text('R. GERALD TURNER',u-.388,b+.918,v,3.47,.342,-pi/2);
  text('CENTENNIAL QUADRANGLE',u-.388,b+.552,v,4.14,.325,-pi/2);
  for(const s of both){
    add(ivory,new T.CylinderGeometry(.28,.28,.054,28).rotateZ(pi/2).translate(u-.334,b+.715,v+2.54*s));
    for(const w of [.65,1.976])slab(iron,.237,.14,.24,u-.633,b+.089,v+w*s);
  }
  solid(u-.34,u+.34,v-2.96,v+2.96,b+1.33);
  k.finish();
}

function patioSet(k,x,z){
  const {post,add,solid}=k;
  const y=terrace;
  post(iron,.57,.049,x,y+.751,z,28);
  post('#8c8c82',.553,.014,x,y+.779,z,28);
  post(iron,.064,.747,x,y+.372,z);
  post(iron,.305,.081,x,y+.04,z,20);
  solid(x-.46,x+.46,z-.452,z+.452,y+.81);
  for(let i=0;i<4;i++){
    const a=i*pi/2+.29*Math.sin(i+x),u=x+.85*Math.sin(a),v=z+.85*Math.cos(a);
    const part=g=>add(iron,g.rotateY(a).translate(u,y,v));
    for(const s of both){
      part(rod([[s*.213,.01,-.25],[s*.213,.447,-.194],[s*.208,.464,.194],[s*.225,.01,.251]],.021,9,5));
      part(bar([s*.21,.441,.161],[s*.222,.88,.268],.023));
    }
    for(let j=-3;j<=3;j++)part(box(.445,.034,.045,0,.459,j*.059));
    for(let j=0;j<4;j++)part(box(.463,.059,.032,0,.592+j*.086,.201+j*.019));
    solid(u-.226,u+.226,v-.21,v+.21,y+.93);
  }
}

function executive(world,door){
  const k=kitFor(world,'Collins · Terrace and vestibule',finish);
  const {box:slab,add,post,solid,text}=k;
  const hall=world.findNamed(collins);
  const x=156.5,y=terrace,z=429.63,H=hall.h-y;
  const floor=(a,b,c,d)=>{
    slab(paving,b-a,.319,d-c,(a+b)/2,y-.1595,(c+d)/2);
    world.addHeightPatch(a,b,c,d,()=>y);
  };
  floor(130.29,182.16,418.3,430.36);
  floor(145.9,166.23,430.36,439.9);
  const f=face(k,x,y,z,pi);
  // Slender brick piers, limestone spandrels and recessed mullioned glazing.
  slab(brick,52.12,H-3.59,.68,156.29,y+3.66+(H-3.59)/2,z+.34);
  for(const [a,b] of [[130.23,155.29],[157.71,182.34]])
    slab(brick,b-a,4.18,.677,(a+b)/2,y+1.665,z+.34);
  slab(trim,2.53,1.12,.68,x,y+3.12,z+.34);
  for(let i=-4;i<=4;i++){
    const u=5.74*i,w=i===0?2.68:4.357;
    f.panel(stone,w+.17,H-(i?.38:3.11),.199,u,H/2+(i?0:1.384),.104);
    for(let j=0;j<3;j++){
      if(!i && !j)continue;
      const rise=(H-.72)/3,base=.069+j*rise;
      f.panel('#363c3f',w,rise-.486,.105,u,base+rise/2,.203);
      const cols=i?4:2;
      for(let l=0;l<cols;l++){
        const a=u+w*((l+.5)/cols-.5);
        for(const t of both){
          f.panel(pane,w/cols-.067,rise*.5-.335,.058,a,base+rise*.5+t*(rise*.25-.13),.284);
        }
        f.panel(trim,.059,rise-.446,.081,a-w/cols*.5,base+rise/2,.32);
      }
      for(const v of [.233,rise*.5,rise-.233])f.panel(ivory,w,.079,.066,u,base+v,.328);
    }
    if(i)f.panel(stone,w+.24,.212,.39,u,.104,.201);
    for(const s of both){
      const a=u+s*(w/2+.277);
      f.panel(brick,.49,H+.3,.58,a,H/2-.165,.245);
      f.panel(trim,.55,.432,.65,a,.214,.25);
    }
  }
  // The door pair is clear to floor level under the second-storey strip.
  for(const sign of both){
    const u=sign*1.289;
    f.panel(ivory,.193,2.81,.5,u,1.394,.244);
    f.panel(iron,.356,.83,.167,u*1.69,1.91,.182);
    f.panel(light,.26,.693,.176,u*1.69,1.91,.255);
  }
  f.panel(iron,52.36,.32,1.23,0,H-.064,.254);
  f.panel(trim,52.32,.264,.809,0,H-.388,.269);
  f.panel(ivory,2.83,.183,.57,0,2.685,.239);
  slab(iron,3.09,.022,1.627,x,y+.018,z-1.311);
  door(x,y,z-.29);
  door(x,y,z+2.874);
  const sides=new T.Mesh(new T.BoxGeometry(5.47,3.44,2.53),new T.MeshStandardMaterial({
    color:'#839393',metalness:.23,roughness:.135,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide
  }));
  // Retain only the side panes, so there is no sheet across the doors.
  sides.geometry.setDrawRange(0,12);
  sides.position.set(x,y+1.72,z+1.51);
  world.root.add(sides);
  for(const s of both){
    const a=x+1.993*s;
    slab(wall,1.58,3.773,.26,a,y+1.879,z+2.92);
    solid(a-.79,a+.79,z+2.79,z+3.05,y+3.85);
    for(const d of [.26,1.53,2.73])slab(ivory,.103,3.66,.09,x+2.75*s,y+1.83,z+d);
    for(const h of [.166,1.02,2.622,3.623])slab(ivory,.104,.092,2.795,x+2.75*s,y+h,z+1.529);
    solid(x+2.75*s-.077,x+2.75*s+.077,z,z+2.943,y+4);
  }
  slab(iron,3.34,.028,2.53,x,y+.019,z+1.421);
  slab(ivory,2.44,1.137,.243,x,y+3.165,z+2.88);
  slab('#e5d7be',20.3,.341,9.5,156,y+3.911,435.01);
  for(const a of [146.08,165.92])slab(wall,.25,4.1,9.5,a,y+1.948,435);
  slab('#bd9964',20.08,4.12,.34,156,y+1.966,439.6);
  for(let i=-5;i<=5;i++)slab('#896b47',.036,3.75,.03,156+i*1.74,y+1.86,439.415);
  text('SMU COX',156.5,y+2.463,439.36,3.19,.682,pi);
  text('EXECUTIVE EDUCATION',156.5,y+1.882,439.36,3.94,.34,pi);
  slab('#765539',5,1.08,1.05,x,y+.55,437.84);
  slab(stone,5.19,.094,1.22,x,y+1.105,437.84);
  solid(153.9,159.1,437.22,438.47,y+1.22);
  // Warm recessed display bays, a reception monitor and ring pendants.
  for(const s of both){
    const u=x+5.97*s;
    slab('#5e402d',4.02,2.77,.365,u,y+1.98,439.21);
    slab('#e3c99f',3.85,2.46,.173,u,y+1.98,439.02);
    for(let j=-2;j<=2;j++)for(let i=-1;i<=1;i++){
      slab('#47382f',.556,.628,.093,u+j*.716,y+1.99+i*.747,438.897);
      slab('#e2ddd1',.511,.579,.052,u+j*.716,y+1.99+i*.747,438.835);
      slab(['#8c695c','#504f43','#b39b74','#455463'][Math.abs(i*3+j)%4],.39,.418,.046,u+j*.716,y+2.013+i*.747,438.789);
    }
    slab(light,3.68,.057,.183,u,y+3.21,438.89);
    post(iron,.026,.832,u,y+3.33,435.96);
    add('#b99159',new T.TorusGeometry(.637,.048,6,28).rotateX(pi/2).translate(u,y+2.949,435.96));
    for(let i=0;i<8;i++)post(light,.073,.187,u+.636*Math.sin(i*pi/4),y+2.955,435.96+.636*Math.cos(i*pi/4),12);
  }
  slab(iron,.694,.421,.077,155.04,y+1.527,437.77);
  slab(iron,.088,.381,.082,155.04,y+1.281,437.77);
  for(let i=0;i<4;i++)slab(i%2?'#254269':ivory,.318,.029,.234,157.41,y+1.171+.03*i,437.72);
  for(const b of [431.16,434.85,438.12])for(const a of [148.68,152.5,156.5,160.5,164.15])
    post(light,.132,.067,a,y+3.724,b,16);
  for(const s of both){
    const a=x+s*6.1;
    for(const t of both){
      const b=435.96+t*1.889;
      slab('#45372c',3.15,.369,1.05,a,y+.207,b);
      add('#78543a',board(3.08,.239,1.02,.102).translate(a,y+.478,b));
      add('#78543a',board(3.08,.78,.32,.094).translate(a,y+.702,b+.44*t));
      solid(a-1.56,a+1.56,b-.61,b+.61,y+1.09);
    }
    slab('#4f392e',1.83,.42,.992,a,y+.21,435.96);
    solid(a-.93,a+.93,435.45,436.46,y+.59);
    const corner=x+s*21.175;
    for(let i=-1;i<=1;i++){
      const u=corner+i*2.79;
      arch(k,u,426.35,pi,y,1.158,2.665,4.515,.547,brick,stone);
      for(const t of both){
        slab(brick,.492,4.59,.584,u+t*1.396,y+2.294,426.629);
        solid(u+t*1.396-.246,u+t*1.396+.246,426.32,426.94,y+4.58);
      }
    }
    slab(stone,8.621,.259,3.65,corner,y+4.55,427.924);
    // Low screen and black railing terminate at the entrance walk.
    const mid=x+14.1*s;
    slab(brick,18.79,1.028,.56,mid,y+.389,418.47);
    slab(ivory,18.91,.133,.68,mid,y+.96,418.47);
    rail(k,mid-9.24,418.46,mid+9.24,418.46,y+1,y+1,.68);
    solid(mid-9.42,mid+9.42,418.18,418.77,y+1.73);
    post(iron,.177,.128,x+4.751*s,y+1.1,418.47);
    post(light,.149,.354,x+4.751*s,y+1.34,418.47);
    add(iron,new T.ConeGeometry(.222,.159,6).translate(x+4.751*s,y+1.591,418.47));
    for(const a of [x+s*9.7,x+s*17.64]){
      const b=a<x?423.3:422.8;
      add(trim,new T.CylinderGeometry(1.347,1.41,.28,36,1,true).translate(a,y+.139,b));
      add(ivory,new T.RingGeometry(1.044,1.35,36).rotateX(-pi/2).translate(a,y+.28,b));
      post('#473b31',1.062,.13,a,y+.062,b,32);
      world.addCircleCollider(a,b,1.335,y+.32);
      for(const t of both){
        post(stone,.138,.392,a+t*.69,y+.199,b+1.92);
        post(stone,.138,.392,a+t*.69,y+.199,b-1.92);
        add(ivory,board(2.19,.175,.52,.073).translate(a,y+.471,b+1.92*t));
        solid(a-1.1,a+1.1,b+1.92*t-.269,b+1.92*t+.269,y+.55);
      }
    }
    for(const d of [6.34,13.76])patioSet(k,x+s*d,421.822);
    patioSet(k,x+s*6.122,426.315);
  }
  k.finish();
}

export function buildCentennial(world){
  const door=entrances(world);
  caruthGarden(world);
  fincher(world,door);
  quadrangle(world);
  executive(world,door);
  world.findNamed(collins).arrival=[156.5,415.78,0];
  for(const [name,sub,area,arrival] of [
    ['Fincher East Terrace','Cox School of Business',rect(108.6,127.7,316.5,386),[124.75,342.5,-1.019]],
    ['R. Gerald Turner Centennial Quadrangle','Between Cox and Blanton',rect(127.7,181.55,339,415.3),[135.4,376.2,pi/2]],
    ['Centennial Pavilion','Centennial Quadrangle',rect(130.5,149.1,372.7,380.6),[134.88,376.15,pi/2]],
    ['Collins Terrace','Cox Executive Education Center',rect(130,182.25,415.3,439.76),[156.5,415.78,0]]
  ]){
    world.addZone(name,area);
    Object.assign(world.named[0],{arrival,sub});
  }
}
