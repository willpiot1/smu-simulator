// University Park. Keep the surveyed shells in the ordinary building tiles.
// Finer joinery, porches and planting share one indexed draw per nearby block.
import * as T from 'three';
import { Block } from './streetBatch.js';
import { terrainHeight } from './terrain.js';
import { scan, wallNight } from './pbr.js';

const cream='efe6d3', stone='d1c0a6', iron='282b2c', bronze='514237';
const masonry = [
  ['a76349','9a533e','eae0d0','934935'], ['97533c','b08062','965c46','b47d58'],
  ['dfc8a8','e5d7c3','c6ac8b','d9c4ae'], ['eae3d9','c6bdb3','e3d9c5','dcd5cb'],
  ['eee4ce','a9b5b4','ced1c8','d9c9af'], [], [], ['eee6d7','c59d79','b1664d','e3daca']
];
const doors=['234339','663326','3b2823','232d34','712c28','263748','503429'];

function finishes() {
  const m = new T.MeshStandardMaterial({ vertexColors:true, roughness:.76 });
  m.defines={USE_UV:''};
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{ foliage:{value:scan('hedgeD')}, stoneMap:{value:scan('concreteD')},
      roofMap:{value:scan('slateD')}, brickMap:{value:scan('brickD')}, dark:wallNight });
    const common='flat varying float surface; varying vec2 metres; varying vec3 wp;';
    sh.vertexShader=sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float finish;'+common)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nsurface=finish;metres=uv;wp=position;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>', '#include <common>\n'+common+`
      uniform sampler2D foliage, stoneMap, roofMap, brickMap;
      uniform float dark;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(surface==1.) {
          vec3 c=texture2D(foliage,vec2(wp.x+wp.z*.48,wp.z*.7+wp.y)*.88).rgb;
          diffuseColor.rgb*=c*4.28*(.27+.91*metres.y);
        } else if(surface==2.) {
          diffuseColor.rgb*=.56+texture2D(stoneMap,metres*.81).rgb*1.45;
        } else if(surface==3.) {
          diffuseColor.rgb*=.59+texture2D(roofMap,metres*.64).rgb*2.;
        } else if(surface==4.) {
          diffuseColor.rgb*=.45+dot(texture2D(brickMap,metres*.69).rgb,vec3(1.19));
        } else if(surface==5.) {
          vec3 eye=normalize(cameraPosition-wp);
          diffuseColor.rgb+=vec3(.08,.144,.19)*smoothstep(-.2,.3,-eye.y);
        } else if(surface==7.) {
          float line=abs(fract(metres.x*7.)-.5);
          diffuseColor.rgb*=.87+.13*smoothstep(.01,.047,line);
        }`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(surface==5.) totalEmissiveRadiance+=vec3(.4,.198,.061)*dark;
        if(surface==6.) totalEmissiveRadiance+=vec3(1.,.62,.25)*(.17+dark*3.6);`);
  };
  return m;
}

function point(s,u,d) { return [s.x+s.nz*u+s.nx*d,s.z-s.nx*u+s.nz*d]; }
function grade(s,u,d) { return terrainHeight(...point(s,u,d))-s.F; }
// Shared rings give the shrubs smooth normals. Keep their individual
// silhouettes ragged and vary the canopy, including within a planting bed.
function shrub(batch,x,y,z,r,h,seed) {
  const tone = Math.sin(seed*9.1);
  const c=new T.Color(tone<-.46?0x677d42:tone<.6?0x40592b:0x506e43);
  const n=batch.finish.length, sides=8;
  function vertex(a,w,v) {
    const noise=Math.sin(13.13*a+seed*7+v*21);
    const radius=r*w*(1+.121*noise);
    batch.pos.push(x+Math.cos(a)*radius,y+h*(v+.065*noise),z+Math.sin(a)*radius);
    batch.finish.push(1);
    batch.colour.push(c.r,c.g,c.b);
    batch.uv.push(a,v);
  }
  for(const [level,w,v] of [[0,.62,-.12],[1,1,.46],[2,.76,.82]]){
    for(let i=0;i<sides;i++){
      vertex(seed+i*Math.PI/4+.25*level,w,v);
      const a=n+sides*level+i,b=n+sides*level+(i+1)%sides;
      if(level===2)batch.index.push(b,a,n+3*sides);
      else batch.index.push(b,a,a+sides,b,a+sides,b+sides);
    }
  }
  vertex(seed,0,1.08);
}

function build(batch,s) {
  const {x,z,nx,nz,F,style,trim,wall,H,half,depth,steps,run,curb,seed}=s;
  const P=(u,y,d)=>[x+nz*u+nx*d,y+F,z-nx*u+nz*d];
  const q=batch.quad.bind(batch);
  const panel=(c,u,y,d,w,h,k=0)=>{
    const a=u-w/2,b=a+w;
    q(P(a,y,d),P(b,y,d),P(b,y+h,d),P(a,y+h,d),c,k,a,y,w,h);
  };
  // Heights are measured up from the threshold, depths out from the facade.
  function box(c,u,y,d,w,h,l,k=0,closed=false) {
    const a=u-w/2,b=a+w,t=y+h,f=d+l;
    const A=P(a,y,f),B=P(b,y,f),C=P(b,t,f),D=P(a,t,f);
    const E=P(a,y,d),G=P(b,y,d),I=P(b,t,d),J=P(a,t,d);
    q(A,B,C,D,c,k,a,y,w,h); q(E,A,D,J,c,k,0,y,l,h); q(B,G,I,C,c,k,0,y,l,h);
    q(D,C,I,J,c,k,a,d,w,l); q(E,G,B,A,c,k,a,d,w,l);
    if(closed)q(G,E,J,I,c,k,a,y,w,h);
  }
  const wood=doors[seed%doors.length], modern=style===3;
  const hood=Math.min(3.05,H/s.floors-.11), post=half-.14;
  const threshold = Math.min(2.26,hood-.3);
  // Framed panels, glazed transom, side lights, splayed reveals and hardware.
  panel('322922',0,0,.024,1.67,threshold+.16);
  box(wood,0,.01,.026,1.04,threshold,.052,7);
  for(const sign of [-1,1]){
    for(const j of [0,1]){
      const y=j?.93:.16,h=j?threshold-1.09:.62;
      panel(j&&(modern||style===4)?'405258':'39291f',sign*.239,y,.081,.391,h,j&&(modern||style===4)?5:0);
      if(!j||(!modern&&style!==4)) box(wood,sign*.239,y+.047,.082,.323,h-.09,.025);
    }
    panel('465964',sign*.642,.21,.048,.167,threshold-.26,5);
    for(let j=1;j<6;j++)panel(trim,sign*.642,.2+j*(threshold-.24)/6,.062,.184,.023);
    box(trim,sign*.547,0,.044,.054,threshold,.069);
    box(trim,sign*.8,0,.026,.136,threshold+.07,.164);
    const a=Math.min(.986,post-.13);
    if(a>.9){
      box(iron,sign*a,1.55,.027,.168,.37,.166);
      box('ffe9ab',sign*a,1.61,.181,.116,.227,.038,6);
    }
  }
  box('cda565',.39,.89,.113,.045,.24,.052);
  box(trim,0,threshold,.03,1.85,.14,.196);
  if(hood>threshold+.35)panel('435058',0,threshold+.147,.032,1.49,hood-threshold-.18,5);
  // Raised landing, risers and treads. Use the same cuts for collision.
  const bottom=Math.min(-s.drop-.27,grade(s,0,depth+run)-.25);
  box(wall,0,bottom,0,2*half,-bottom-.075,depth,4);
  box(stone,0,-.084,0,2*half+.09,.094,depth+.06,2);
  for(let i=0;i<steps;i++){
    const t=depth+i*run/steps, y=-s.drop*(i+1)/(steps+1);
    box(stone,0,bottom,t,Math.min(2.28,2*half),y-bottom,run/steps+.014,2);
  }
  if(steps>=3){
    const top=.89, low=top-s.drop*steps/(steps+1);
    for(const side of [-1,1]){
      const u=side*(Math.min(1.14,half)-.075);
      const bar=(a,d)=>P(u+side*a,top+(low-top)*(d-depth)/run,d);
      for(let i=0;i<=steps;i++){
        const d=depth+i*run/steps, foot=-s.drop*i/(steps+1), size=i===0||i===steps?.054:.026;
        box(iron,u,foot-.06,d-size,size,top+.06,size,0,true);
      }
      const rail=(i,d,v)=>{const p=bar(i,d);p[1]+=v;return p;};
      for(const a of [-1,1]){
        const b=a*.035, d=depth+run;
        const A=rail(b,depth,0),B=rail(b,d,0),C=rail(b,d,.06),D=rail(b,depth,.06);
        q(...(side*a>0?[B,A,D,C]:[A,B,C,D]),iron);
      }
      const end=depth+run;
      q(rail(-side*.035,end,.06),rail(side*.035,end,.06),rail(side*.035,depth,.06),rail(-side*.035,depth,.06),iron);
    }
  }
  // Low cap on the landing helps define the top step in shade.
  if(steps>=3 && half>1.52){
    for(const side of [-1,1]){
      const w=half-1.15, u=side*(1.15+w*.5);
      box(stone,u,.01,depth-.31,w,.27,.32,2,true);
      box(cream,u,.28,depth-.35,w+.04,.061,.4,2,true);
    }
  }
  const slab=(u,d,w)=>P(u,grade(s,u,d)+w,d);
  const start=depth+run-.13, end=curb-.15;
  const count=Math.max(1,Math.round((end-start)/1.38));
  const path=style===2?.96:modern?.91:.74;
  for(let j=0;j<count;j++){
    const d=start+(end-start)*j/count+.01, next=start+(end-start)*(j+1)/count;
    const a=path+(j===count-1?.16:0), y=.112;
    q(slab(-a,next,y),slab(a,next,y),slab(a,d,y),slab(-a,d,y),'cbbeb0',2,0,d,a*2,next-d);
    for(const k of [-a,a]){
      const [from,to]=k<0?[d,next]:[next,d];
      q(slab(k,from,-.1),slab(k,to,-.1),slab(k,to,y),slab(k,from,y),'998c7d');
    }
    if(j===count-1)q(slab(-a,next,-.1),slab(a,next,-.1),slab(a,next,y),slab(-a,next,y),'998c7d');
  }
  // A real roof overhang rather than a band painted across the wall.
  const reach=depth+.26, span=half+.19;
  const wide=(style===0||style===4)&&half>1.7;
  for (const i of wide?[-1,-.52,.52,1]:[-1,1]) {
    const u=i*post, size=style===2?.344:modern?.119:.196;
    box(modern?iron:trim,u,0,depth-.31,size,hood-.03,size,0,true);
    if(!modern){
      box(style===1?wall:stone,u,0,depth-.398,size+.16,style===1?.71:.245,size+.16,style===1?4:2,true);
      box(trim,u,hood-.245,depth-.367,size+.13,.187,size+.13,0,true);
    }
  }
  box(trim,0,hood-.126,-.06,span*2,.215,reach+.06,0,true);
  box(modern?iron:cream,0,hood+.07,-.055,span*2+.14,.082,reach+.14);
  const peak=hood+.15;
  // A shallow iron balcony on the narrow flat-fronted houses. Wider
  // traditional porches have a moulded entablature below the pediment.
  if(s.flat && s.floors>1 && (modern||style===7)){
    const top=peak+.91;
    for(const y of [peak+.085,top-.072,top]){
      box(iron,0,y,reach-.1,span*2,.041,.046,0,true);
      for(const side of [-1,1])box(iron,side*span,y,0,.039,.041,reach-.06,0,true);
    }
    for(let i=0;i<=20;i++)panel(iron,span*(i*.1-1),peak,reach-.079,.028,.92);
    for(const side of [-1,1]){
      for(let j=1;j<9;j++){
        const d=(reach-.08)*j/9;
        const p=(v,y)=>P(side*span,y,v);
        const a=p(d,peak),b=p(d+.028,peak),c=p(d+.028,top),e=p(d,top);
        q(...(side<0?[a,b,c,e]:[b,a,e,c]),iron);
      }
    }
  }else if(style===0||style===7){
    box(cream,0,hood-.16,reach,span*2+.04,.045,.06);
    for(let u=.06-span;u<span;u+=.21)box(trim,u,hood+.009,reach,.099,.061,.062);
  }
  function gable(u,base,r,height,d,back,col){
    const a=P(u-r,base,d),b=P(u+r,base,d),c=P(u,base+height,d);
    q(a,b,c,c,col,style===1?4:2,0,0,2*r,height);
    for (const side of [-1,1]){
      const x=u+side*(r+.13),A=P(x,base-.064,d+.12),B=P(u,base+height+.074,d+.12);
      const C=P(u,base+height+.074,back),D=P(x,base-.064,back);
      const ra=P(x,base-.19,d+.12),rb=P(u,base+height-.052,d+.12);
      q(...(side===-1?[A,B,C,D]:[B,A,D,C]),s.slate,3,0,0,r,d-back);
      q(...(side===-1?[ra,rb,B,A]:[rb,ra,A,B]),trim);
      q(...(side===-1?[A,D,P(x,base-.19,back),ra]:[D,A,ra,P(x,base-.19,back)]),trim);
    }
    if(r>1.2){
      for(let i=0;i<4;i++)panel(bronze,u,base+height*.3+i*.058,d+.022,.44-.036*i,.038);
    }
  }
  if(style===0||style===1||(style===7&&!s.flat)) gable(0,peak,span,span*(style===1?.83:.405),reach,-.09,style===1?wall:cream);
  else if(!modern){
    const a=P(-span,peak,reach), b=P(span,peak,reach), c=P(span*.63,peak+.64,-.08), d=P(-span*.63,peak+.64,-.08);
    q(a,b,c,d,s.slate,3,0,0,span*2,reach);
    q(b,P(span,peak,-.08),c,c,s.slate,3);
    q(P(-span,peak,-.08),a,d,d,s.slate,3);
  }
  // A cornice follows each individual forward-facing projection, even
  // where the street wall steps back between wings.
  for(const edge of s.fronts){
    const {a,b,length:l}=edge, dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l;
    const at=(t,h,v)=>[a[0]+dx*t-dz*v,h+F,a[1]+dz*t+dx*v];
    for(const [y,d,h,c] of [[H-.19,.21,.16,trim],[H-.04,.273,.092,modern?iron:trim]]){
      q(at(-.1,y,d),at(l+.1,y,d),at(l+.1,y+h,d),at(-.1,y+h,d),c);
      q(at(-.1,y+h,d),at(l+.1,y+h,d),at(l+.1,y+h,-.08),at(-.1,y+h,-.08),c);
      q(at(-.1,y,-.08),at(l+.1,y,-.08),at(l+.1,y,d),at(-.1,y,d),trim);
    }
    // Side returns and a stepped parapet on flat-roofed row houses.
    for(const t of [0,l]) {
      const v=t===0?-.102:l+.102;
      const A=at(v,H-.19,-.14),B=at(v,H-.19,.27),C=at(v,H+.05,.27),D=at(v,H+.05,-.14);
      q(...(t===0?[A,B,C,D]:[B,A,D,C]),trim);
    }
    if(s.flat){
      const h=.24+(seed%4)*.095;
      q(at(0,H,.02),at(l,H,.02),at(l,H+h,.02),at(0,H+h,.02),wall,modern?2:4,0,0,l,h);
      q(at(-.07,H+h,.087),at(l+.07,H+h,.087),at(l+.07,H+h+.08,.087),at(-.07,H+h+.08,.087),trim);
      q(at(-.07,H+h+.08,.087),at(l+.07,H+h+.08,.087),at(l+.07,H+h+.08,-.22),at(-.07,H+h+.08,-.22),trim);
    }
    if(l<2.2)continue;
    const spacing=.83+.061*(seed%5);
    const ground=(t,v)=>{
      const p=at(t,0,v);
      p[1]=terrainHeight(p[0],p[2])+.072;
      return p;
    };
    for(let j=spacing*.5;j<l-.21;j+=spacing){
      const p=ground(j,.88+Math.sin(seed+j*7)*.173), off=(p[0]-x)*nz-(p[2]-z)*nx;
      if(Math.abs(off)<half+.39)continue;
      const a=Math.max(j-spacing/2,0),b=Math.min(j+spacing/2,l);
      q(ground(a,1.51),ground(b,1.51),ground(b,.09),ground(a,.09),'503927',2,0,0,spacing,1.4);
      const variation=Math.sin(j*37+seed);
      shrub(batch,p[0],p[1]-.045,p[2],.713+.142*variation,.76+.17*(seed%3)+.237*variation,j+seed);
      if((seed+Math.floor(j))%3===0){
        const low=ground(j+.22,1.39);
        shrub(batch,low[0],low[1],low[2],.34,.39,seed-j);
      }
    }
  }
  if(s.gable)gable(s.gable.u,H-.025,s.gable.r,s.gable.r*.72,.204,-s.gable.r*1.48,wall);
}

export class Homes {
  constructor(world){
    this.world=world;
    this.cells=new Map();
    this.active=new Set();
    this.count=0;
  }
  add(pts,[edge,bays,j,tenths],F,h,flat,slope,roof){
    const a=pts[edge],b=pts[(edge+1)%pts.length],dx=b[0]-a[0],dz=b[1]-a[1];
    const width=Math.hypot(dx,dz),nx=-dz/width,nz=dx/width,frac=(j+.5)/bays;
    const x=a[0]+frac*dx,z=a[1]+frac*dz,H=h-F,curb=tenths*.1;
    const seed=Math.abs(Math.round(x*19)+Math.round(z*31)*7417);
    const floors=Math.max(1,Math.min(3,Math.round(H/3.25)));
    const style=flat?[3,7,3,4,0,2,3,7][(seed>>7)%8]:slope>.68?[1,7,2][seed%3]:[0,4,2,7,1,0,3,4][seed%8];
    const wall=masonry[style][(seed>>4)%4],trim=style===3?iron:style===1?'d3ba93':cream;
    const half=Math.min(width*Math.min(frac,1-frac)-.05,style===4?3.75:style===0?2.75:1.52);
    const depth=Math.min(curb*.4,style===4?2.25:1.46);
    const s={x,z,nx,nz,style,flat,wall,trim,seed,half,depth,curb,H,F,floors,slate:roof.getHexString(),fronts:[]};
    // Fit the risers to the grade at the actual toe of the flight.
    let run=.65,drop,steps;
    for(let i=0;i<3;i++){
      drop=Math.max(.23,-grade(s,0,depth+run)-.112);
      steps=Math.max(1,Math.ceil(drop/.17)-1);
      run=Math.min(curb*.34,.325*steps);
    }
    Object.assign(s,{drop,steps,run});
    for(let k=0;k<pts.length;k++){
      const p=pts[k],r=pts[(k+1)%pts.length],w=r[0]-p[0],d=r[1]-p[1],length=Math.hypot(w,d);
      if(length<.65||w*nz-d*nx<length*.78||(p[0]-x)*nx+(p[1]-z)*nz< -4.6)continue;
      s.fronts.push({a:p,b:r,length});
    }
    if(!flat&&[1,7].includes(style)&&width>4.4&&width<10.3&&floors>1)
      s.gable={u:width*(.5-frac),r:width*.49};
    const cell=Math.floor(x/48)*1024+Math.floor(z/48);
    if(!this.cells.has(cell))this.cells.set(cell,{lots:[],bounds:new T.Box3()});
    const block=this.cells.get(cell);
    block.lots.push(s);
    block.bounds.expandByPoint(new T.Vector3(x,F-drop,z));
    block.bounds.expandByPoint(new T.Vector3(x+nx*curb,F+H+4,z+nz*curb));
    for(const {a,b} of s.fronts)for(const v of [a,b])
      block.bounds.expandByPoint(new T.Vector3(v[0],F-drop,v[1]));
    const endX=x+nx*curb,endZ=z+nz*curb,pad=half+.16;
    this.world.addHeightPatch(Math.min(x,endX)-pad,Math.max(x,endX)+pad,
      Math.min(z,endZ)-pad,Math.max(z,endZ)+pad,(a,b)=>{
      const d=(a-x)*nx+(b-z)*nz,u=Math.abs((a-x)*nz-(b-z)*nx);
      if(d<0||d>curb-.15)return null;
      if(d>=depth+run)return u<=(style===2?.96:style===3?.91:.74)?terrainHeight(a,b)+.112:null;
      if(u>(d<depth?half:Math.min(half,1.14)))return null;
      return d<depth?F:F-drop*(1+Math.floor((d-depth)*steps/run))/(steps+1);
    });
    this.count++;
    return s;
  }
  update(camera,frustum){
    if(!this.ready){
      for(const b of this.cells.values())b.bounds.expandByScalar(2.4);
      this.ready=true;
    }
    let next,nearest=132;
    const show=b=>{
      if(!b.mesh){
        const block=new Block();
        for(const s of b.lots)build(block,s);
        this.material??=finishes();
        b.mesh=block.mesh(this.material);
        b.mesh.name='Residential entrances';
        this.world.root.add(b.mesh);
        b.release=this.onBlock?.(b.mesh);
        this.active.add(b);
      }
    };
    // Only probe blocks in the camera neighbourhood. The outer ring
    // accounts for the distance from each door to its curb.
    const cx=Math.floor(camera.x/48), cz=Math.floor(camera.z/48);
    for(let i=cx-4;i<=cx+4;i++)for(let j=cz-4;j<=cz+4;j++){
      const b=this.cells.get(i*1024+j);
      if(!b)continue;
      const d=b.bounds.distanceToPoint(camera);
      if (d>104) {
        if(b.mesh)b.mesh.visible=false;
        else if(d<nearest){nearest=d;next=b;}
        continue;
      }
      const visible=!frustum||frustum.intersectsBox(b.bounds)||d<23;
      if(visible)show(b);
      else if(!b.mesh&&d<nearest){nearest=d;next=b;}
      if(b.mesh)b.mesh.visible=visible;
    }
    for(const b of this.active){
      const d=b.bounds.distanceToPoint(camera);
      if(d>104)b.mesh.visible=false;
      if(d<165)continue;
      this.world.root.remove(b.mesh);
      b.release?.();
      b.mesh.geometry.dispose();
      b.release=b.mesh=null;
      this.active.delete(b);
    }
    if(next){show(next);next.mesh.visible=false;}
  }
}
