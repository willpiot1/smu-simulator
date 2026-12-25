import * as T from 'three';
import { shopSurvey } from './storefronts.js';
import { shopMaterial, roomIndex } from './shopWindows.js';
import { terrainHeight } from './terrain.js';
import { applyLamplight } from './nightlight.js';
import { slim } from './lite.js';

const palette={tile:'f2ebd9',cream:'e3d4bb',buff:'c7a77e',rust:'92533c',red:'a15c48'};
const white='f7edda',dark='262725',brass='c59a56',stone='d6c8af',iron='293337';
const colors=new Map();
function pigment(c) {
  if(!colors.has(c))colors.set(c,new T.Color('#'+c));
  return colors.get(c);
}

// Unit local coordinates: +x to the viewer's right, +z towards the viewer.
// One opaque indexed draw per block includes glazing, lettering and pavement.
class Block {
  pos=[]; uv=[]; colour=[]; index=[]; finish=[];
  quad(a,b,c,d,tint,kind=0,u=0,v=0,w=1,h=1) {
    const n=this.finish.length, {r,g,b:blue}=pigment(tint);
    this.pos.push(...a,...b,...c,...d);
    this.index.push(n,n+1,n+2,n+2,n+3,n);
    this.finish.push(kind,kind,kind,kind);
    this.colour.push(r,g,blue,r,g,blue,r,g,blue,r,g,blue);
    this.uv.push(u,v,u+w,v,u+w,v+h,u,v+h);
  }
  mesh(material) {
    const g=new T.BufferGeometry();
    g.setIndex(this.index);
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new T.Uint8BufferAttribute(this.colour.map(x=>Math.round(x*255)),3,true));
    g.setAttribute('finish',new T.Uint8BufferAttribute(this.finish,1));
    g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    applyLamplight(mesh,terrainHeight(-14,34));
    slim(mesh);
    return mesh;
  }
}

function buildBay(batch,s){
  const {x,z,nx,nz,width:w,trim,awning:a,use,door,y0}=s;
  const front=(u,y,d)=>[x+nz*u+nx*d,y+y0,z-nx*u+nz*d];
  const grade=(u,d)=>{
    const [X,,Z]=front(u,0,d);
    return terrainHeight(X,Z)-y0+.205;
  };
  const q=batch.quad.bind(batch);
  function panel(c,u,y,d,l,h,k=0,uv=[0,0,l,h]) {
    const left=u-l/2,right=u+l/2,b=y-h/2,t=y+h/2;
    q(front(left,b,d),front(right,b,d),front(right,t,d),front(left,t,d),c,k,...uv);
  }
  function box(c,u,y,d,l,h,f,k=0,closed=false) {
    const left=u-l/2,right=u+l/2,b=y-h/2,t=y+h/2,back=d-f/2,out=d+f/2;
    const A=front(left,b,out),B=front(right,b,out),C=front(right,t,out),D=front(left,t,out);
    const E=front(left,b,back),F=front(right,b,back),G=front(right,t,back),H=front(left,t,back);
    q(A,B,C,D,c,k,left,b,l,h);
    q(E,A,D,H,c,k,0,b,f,h);q(B,F,G,C,c,k,0,b,f,h);
    q(D,C,G,H,c,k,left,0,l,f);q(E,F,B,A,c,k,left,0,l,f);
    if(closed)q(F,E,H,G,c,k,0,b,l,h);
  }
  function disc(c,u,y,d,r,k=0) {
    for(let j=0;j<24;j+=2){
      const at=i=>front(u+r*Math.cos(i*Math.PI/12),y+r*Math.sin(i*Math.PI/12),d);
      q(at(j),at(j+1),at(j+2),front(u,y,d),c,k);
    }
  }
  const brick=s.wall==='red'||s.wall==='rust', shell=palette[s.wall], face=brick?1:2;
  const frame=['deli','bakery','boutique'].includes(use)?trim:use==='bank'?iron:dark;
  const D=w*door,H=Math.max(4.67,s.height),half=w/2;
  const hood=a!=='none'&&a!=='blade', special=['deco','burger','seven','fuel','donuts'].includes(a);
  const jamb=Math.min(w*.085,brick?.48:.32);
  // A full depth return connects the new plane to the inset/stepped survey wall.
  const depth=s.depth;
  box(shell, 0,H/2-1,.06-depth/2,w,H+2,depth,face,!s.backed);
  box(white,0,H-.096,.12,w+.02,.192,.37,2);
  box(stone,0,H-.282,.086,w,.128,.26,2);
  box(shell,0,.11,.114,w-.008,.56,.174,face);
  // Lower sashes, display plinths and recessed transomed doors.
  const doorWidth=Math.min(w*.34,w>12?1.83:1.19);
  const left=D-doorWidth/2,right=D+doorWidth/2;
  for(const [l,r] of [[-half+jamb,left],[left,right],[right,half-jamb]]){
    const len=r-l,mid=(l+r)/2,entry=l===left;
    if(len<.18)continue;
    const sill=entry?.025:use==='diner'?.71:use==='bank'?.55:.28;
    const top=hood?3.12:3.36,d=entry?.117:.215;
    panel('101110',mid,1.45,d-.025,len,3.6);
    panel('eeeeee',mid,(sill+top)/2,d,len,top-sill,10+roomIndex(use),[l+8,sill,len,top-sill]);
    const n=entry?(len>1.64?2:1):Math.max(1,Math.round(len/(use==='deli'?1.1:1.74)));
    for(let j=0;j<=n;j++)box(frame,l+j*len/n,(sill+top)/2,d+.043,.064,top-sill,.087);
    for(const h of [sill,2.38,top])box(frame,mid,h,d+.046,len,h===2.38?.097:.081,.095);
    if(entry) {
      box('867764',mid,.027,d+.12,len,.063,.42);
      box(brass,mid,.158,d+.057,len,.219,.041);
      for(let j=0;j<n;j++)box('d4c5a1',n===2?mid+(j-.5)*.28:l+.18,1.115,d+.137,.038,.67,.07,0,true);
      if(s.address)panel('ffffff',mid,2.63,d+.066,.57,.19,3,s.address);
      panel('e6d2a8',mid,1.84,d+.03,.28,.19);
      panel(trim,mid,1.84,d+.036,.253,.159);
      for(let j=-1;j<=1;j++)panel(white,mid,1.84+j*.028,d+.044,j?.12:.19,.011);
    }else{
      box(shell,mid,sill/2-.22,.164,len,sill+.4,.16,face);
      box(stone,mid,sill-.062,.236,len,.114,.192,2);
      if(use==='deli'||use==='gallery')for(let j=1;j<2*n;j++)
        box(frame,l+j*len/(2*n),2.756,.267,.032,.695,.041);
    }
  }
  for(const u of [-half+jamb*.5,half-jamb*.5]){
    box(shell,u,H*.5-.4,.149,jamb,H+.4,.23,face);
    box(stone,u,.19,.195,jamb+.046,.48,.24,2);
    box(white,u,3.27,.184,jamb+.054,.16,.26,2);
  }
  for(const u of [left,right])box(frame,u,1.57,.197,.119,3.13,.206);
  box(frame,0,3.243,.185,w-jamb*2,.192,.245);
  if(H>6.36 && !special) {
    const n=Math.max(1,Math.round(w/3.07)),h=Math.min(1.83,H-5.78);
    const y=H-.92-h/2;
    for(let j=0;j<n;j++){
      const u=-half+(j+.5)*w/n,l=Math.min(w/n*.62,1.54);
      box(stone,u,y,.102,l+.17,h+.22,.126,2);
      panel('2a3a40',u,y,.18,l,h);
      panel('49565c',u,y+h*.18,.193,l-.08,h*.55);
      const blinds=.38+.31*Math.sin((x+z+j)*35);
      panel('8d938d',u,y+h*(.47-blinds*.5),.196,l-.09,h*blinds,8,[0,0,1,1]);
      for(const dir of [-1,1]){
        box(frame,u+dir*l*.5,y,.194,.06,h,.071);
        if(a==='bavaria')box('2f503f',u+dir*(l*.5+.244),y,.211,.39,h,.158);
      }
      box(frame,u,y,.214,.045,h,.066);
      box(frame,u,y,.212,l,.056,.058);
      box(white,u,y-h/2-.059,.195,l+.25,.103,.228);
    }
  }
  function marquee(y,len,h,d) {
    if(!s.sign)return;
    box(frame,0,y,d-.058,len+.112,h+.105,.171);
    panel('ffffff',0,y,d+.046,len,h,3,s.sign);
  }
  const signW=Math.min(w-.69,Math.max(3.8,s.title.length*.46,s.small.length*.31),6.95);
  if(!special){
    if(s.sign)marquee(4.007,signW,Math.min(1.065,signW*.24),.344);
    else {
      // A blank frieze instead of a made-up business name.
      box(stone,0,4.07,.117,w-.17,.138,.29,2);
      if(brick)for(let j=-1;j<=1;j++)box(shell,j*.33,3.81,.114,.18,.29,.137);
    }
  }
  // Angled cloth, individual seams and contrasting valances.
  if(hood&&!special&&a!=='flat'){
    const stripe=['stripe','paris','bavaria','toy'].includes(a);
    const n=stripe?Math.ceil(w/.26)|1:1;
    const projection=a==='bavaria'?1.87:1.48;
    for(let j=0;j<n;j++){
      const l=-half+.19+j*(w-.38)/n,r=l+(w-.38)/n,c=j%2===1?white:trim;
      q(front(l,2.78,projection),front(r,2.78,projection),front(r,3.53,.17),front(l,3.53,.17),c);
      panel(c,(l+r)/2,2.65,projection,r-l,.264);
      if(stripe&&a!=='toy'){
        // A hem is one bent strip, not a stack of coplanar discs.
        const edge=(u,y)=>front(u,y,projection);
        for(let j=0;j<3;j++){
          const p=t=>edge(l+(r-l)*t,2.518-.086*Math.sin(t*Math.PI));
          q(p(j/3),p((j+1)/3),edge(l+(r-l)*(j+1)/3,2.519),edge(l+(r-l)*j/3,2.519),c);
        }
      }
    }
    for(const dir of [-1,1]){
      const u=(half-.19)*dir;
      const A=front(u,2.76,projection),B=front(u,3.53,.17),C=front(u,2.76,.17);
      q(A,dir>0?C:B,dir>0?B:C,A,trim);
    }
    box('26231e',0,2.736,.838,w-.4,.048,1.34,0,true);
  }else if(a==='flat'||special){
    const len=w-.065, over=a==='deco'?2.38:a==='burger'?2.08:1.44;
    box(trim,0,3.021,over/2,len,.26,over,0,true);
    box(white,0,2.905,over/2,len,.085,over+.054,2,true);
    if(special){
      const band=a==='seven'?['db541c','fbf2ce','14734c']:a==='fuel'?['fac80d','ffdc1a','cd2524']:[trim,white,trim];
      band.forEach((c,i)=>box(c,0,3.17+i*.125,over/2,len,.126,over+.029,0,true));
      if(a!=='deco'&&a!=='donuts')marquee(3.992,signW,Math.min(1.18,signW*.235),over+.023);
      if(a==='deco'){
        // Rounded Streamline Moderne end, stepped crown and red neon reveals.
        for(let i=0;i<3;i++){
          const l=w-1.1-i*2,h=4.59+i*.39;
          box(white,0,h,.31,l,.43,.55,2);
          box(trim,0,h+.093,.62,l,.073,.072,6);
        }
        for(const dir of [-1,1]){
          for(let i=0;i<3;i++)box(trim,dir*(half-.36-i*.206),2.35,.26,.113,4.7,.19,6);
          for(let i=0;i<3;i++)box(white,dir*5.79,3.69+i*.192,over-.026,4.64,.078,.08,6);
        }
      }
      if(a==='donuts'){
        disc('bb3328',0,4.29,.27,.82);
        disc('f5be8e',0,4.29,.29,.658,6);
        disc('5d3425',0,4.29,.305,.23);
      }
    }
    for(let u=-half+1;u<half-.4;u+=1.88)
      box('ffd699',u,2.846,over-.37,.2,.05,.18,6);
  }
  if(a==='bavaria'){
    for(const j of [-1,1]){
      box('493628',j*(half-.54),H/2,.322,.194,H,.17);
      for(let k=0;k<5;k++){
        const u=j*(k+.5)*(w-1.35)/10;
        box('503427',u,H-.52,.34,.094,.84,.19);
      }
    }
    box('533626',0,H-.85,.34,w-.97,.195,.182);
    box('523427',0,4.76,.32,w-.51,.125,.18);
  }
  if(a==='coffee'||a==='blade'){
    const u=half-.85;
    box(iron,u,3.83,.873,.09,.085,1.27,0,true);
    box(trim,u,3.215,1.122,.175,1.09,1.09,0,true);
    for(const dir of [-1,1])for(let i=0;i<3;i++)
      box(white,u+dir*.097,3.22+(i-1)*.154,1.122,.028,.059,i===1?.66:.38,0,true);
  }
  // Slabs follow the terrain independently of level shop lintels.
  const span=Math.ceil(w/1.7),run=s.walk;
  for(let i=0;i<span;i++){
    const l=-half+w*i/span,r=-half+w*(i+1)/span;
    for(let j=0;j<3;j++){
      const f=j*run/3,b=(j+1)*run/3;
      const p=(u,d)=>front(u,grade(u,d),d);
      q(p(l,b),p(r,b),p(r,f),p(l,f),'c6b8a5',5,l,b,r-l,f-b);
      if(j===2)q(front(l,grade(l,b)-.25,b),front(r,grade(r,b)-.25,b),p(r,b),p(l,b),stone);
    }
  }
  if(s.apron){
    // Parking apron from the sidewalk lip to the surveyed bend in Hillcrest.
    // Two metre segments keep the asphalt seated on the sloping terrain.
    function apron(u,t,dy=0){
      const d=run+(s.apron(z-u)-x-run)*t;
      return front(u,grade(u,d)-.107+dy,d);
    }
    for(let i=0;i<span;i++){
      const l=-half+w*i/span,r=-half+w*(i+1)/span;
      for(let j=0;j<3;j++){
        const f=j/3,b=f+1/3;
        q(apron(l,b),apron(r,b),apron(r,f),apron(l,f),'676460',2,l,b*6,r-l,-2);
      }
    }
    // Stall lines run across adjacent property boundaries.
    for(let i=Math.ceil((z-half)/2.77);i*2.77<z+half;i++){
      const u=z-i*2.77;
      if(s.apron(z-u)-x-run<4.64)continue;
      for(let j=0;j<3;j++){
        const b=.31*(j+1),f=b-.31;
        q(apron(u-.04,b,.019),apron(u+.04,b,.019),apron(u+.04,f,.019),apron(u-.04,f,.019),'c9c4af');
      }
    }
  }
  if(s.name){
    const n=Math.max(1,Math.floor(w/3));
    for(let i=0;i<n;i++){
      const u=w*((i+.5)/n-.5);
      box(iron,u,4.82,.36,.044,.048,.56);
      box(dark,u,4.773,.641,.236,.091,.194);
      box('ffe6b8',u,4.72,.641,.175,.028,.15,6);
    }
  }
  // Fold the trim around the exposed Daniel Avenue and Rankin corners.
  // Local +u is north on the east fronts, so -u is the south return.
  if(a==='bavaria'||a==='deco'||a==='burger'||s.name==='Cotton Island'){
    const bav=a==='bavaria', len=bav?37.74:a==='deco'?3.72:a==='burger'?14.93:23.69;
    const flank=bav?'6d4730':a==='deco'?trim:frame;
    const side=(c,d,y,l,h,f=.17,k=0)=>box(c,-half-f/2-.033,y,d,f,h,l,k,true);
    side(shell,-len/2,H/2-.87,len,H+1.74,.104,face);
    side(flank,-len/2,.32,len,.69,.193);
    side(stone,-len/2,.75,len,.128,.228);
    side(white,-len/2,H-.13,len,.26,.332,2);
    side(flank,-len/2,H-.51,len,.125,.205);
    if(bav){
      side(flank,-len/2,4.31,len,.19,.167);
      for(let j=0;j<9;j++){
        const d=-.33-j*4.47;
        side(flank,d,H*.5,.18,H-.36,.215);
        if(j===8)continue;
        for(const y of [2.39,H-1.91]){
          if(j===1&&y===2.39)continue;
          side(stone,d-2.14,y,2.48,2.13,.176);
          side(dark,d-2.14,y,2.28,1.95,.19);
          for(const dir of [-1,1]){
            side('394749',d-2.14+dir*.54,y,1.01,1.76,.217);
            side('294435',d-2.14+dir*1.56,y,.46,2,.232);
          }
          side(flank,d-2.14,y+.18,2.28,.077,.248);
          side(white,d-2.14,y-1.04,2.66,.138,.308);
        }
      }
      const atSide=(d,y)=>front(-half-.28,y,d);
      q(atSide(-8.56,1.93),atSide(-5.28,1.93),atSide(-5.28,2.85),atSide(-8.56,2.85),'ffffff',3,...s.sign);
    }
  }
  if(a==='deco'||a==='burger'||a==='donuts'){
    const red='b6271f',lime='fbf0d1',l=a==='deco'?8.1:6.56;
    const y=a==='donuts'?H-1.62:5.77;
    if(a==='donuts'){
      for(let i=0;i<3;i++)box(red,0,H-1.26+i*.21,.213,w-.49,.074,.064);
      for(const dir of [-1,1])box(red,dir*(half-.412),H/2,.205,.13,H-.49,.181);
      box(lime,0,y,.285,l,1.82,.294,2);
      marquee(y,l-.24,1.59,.529);
    } else if(a==='deco'){
      // Raised fin, enamel edge, concentric bands and return sign.
      const u=w*.296;
      for(const [l,h,c,d] of [[1.32,4.18,red,.33],[1.09,3.97,white,.38],[.75,3.8,red,.413]])
        box(c,u,6.45,d,l,h,1.17,0,true);
      for(let i=0;i<6;i++)box(lime,u,5.04+i*.531,1.027,.63,.073,.06,6);
      box(red,0,4.13,2.3,7.73,1.58,.37,0,true);
      marquee(4.13,7.45,1.39,2.55);
      for(let j=0;j<20;j++)box(lime,(j-9.5)*.85,2.847,2.25,.062,.063,.062,6);
    }else{
      for(let j=0;j<Math.round(w/.27);j++) {
        const u=.14-half+j*.27;
        panel(j%2?red:white,u,.56,.267,.27,.26);
        panel(j%2?white:red,u,.30,.267,.27,.26);
      }
    }
  }
  // Pier lanterns, downspouts, and permanent metal planters, clear of entries.
  if(w>7 && (s.sign||brick)){
    const pipe=half-.105;
    box('554c41',pipe,1.71,.312,.074,3.42,.072);
    for(const y of [.48,2.63])box(frame,pipe,y,.35,.135,.057,.061);
    for(const dir of [-1,1]){
      const u=dir*(half-jamb*.56);
      box(frame,u,2.03,.344,.14,.41,.177);
      box('ffd896',u,2.04,.477,.134,.224,.155,6,true);
      for(const t of [-1,1])box(frame,u,2.04+t*.137,.477,.224,.049,.236);
    }
  }
  if(s.planter){
    const u=s.pot,d=.77,h=grade(u,d);
    box('302c26',u,h+.264,d,.674,.577,.627,0,true);
    box('665643',u,h+.54,d,.729,.074,.685,0,true);
    for(let i=0;i<4;i++){
      const base=h+.55+i*.191;
      const r=.365-i*.026,rr=i===3?.099:r+.014;
      for(let j=0;j<8;j++){
        const at=(t,r,y)=>front(u+r*Math.cos(t*.785398),y,d+r*Math.sin(t*.785398));
        q(at(j+1,r,base),at(j,r,base),at(j,rr,base+.205),at(j+1,rr,base+.205),
          i<2?'70804a':'c4c571',7,.23*j,i*.193,.24,.22);
      }
    }
  }
  if(s.lamp){
    const u=half-.71,d=s.walk-.42,h=grade(u,d);
    const post=(y,l,r,c=iron,k=0)=>box(c,u,h+y,d,r,l,r,k,true);
    post(.28,.76,.237);post(1.96,3.36,.092);post(.755,.128,.16);
    post(3.28,.22,.136);post(3.41,.07,.396);post(3.72,.56,.299,'ffe7b8',6);
    for(const i of [-1,1])for(const j of [-1,1])box(iron,u+i*.152,h+3.72,d+j*.152,.035,.584,.035,0,true);
    post(4.04,.101,.458);post(4.132,.092,.307);post(4.23,.165,.088);
  }
  if(s.furniture) patio({s,box,q,front,grade,half});
}

function patio({s,box,q,front,grade,half}){
  const u=s.seat,d=2.2,h=grade(u,d);
  const metal='30342f';
  // Two slatted chairs, a cafe table and contrasting umbrella panels.
  box(metal,u,h+.36,d,.077,.72,.077,0,true);
  box('98704a',u,h+.746,d,.76,.06,.72,0,true);
  for(const dir of [-1,1]){
    const t=u+dir*.69;
    for(const dx of [-.185,.185])for(const dz of [-.185,.185])
      box(metal,t+dx,h+.226,d+dz,.031,.513,.031,0,true);
    for(let i=-2;i<3;i++)box('976943',t+i*.093,h+.46,d,.081,.042,.454,0,true);
    for(const dz of [-.2,.2])box(metal,t+dir*.21,h+.682,d+dz,.04,.48,.04,0,true);
    for(let j=0;j<3;j++)box('986643',t+dir*.21,h+.685+j*.093,d,.044,.079,.44,0,true);
  }
  if(half>5){
    box(brass,u,h+1.65,d,.042,2.22,.042,0,true);
    const rim=(i,r,y)=>front(u+r*Math.cos(i*Math.PI/4),y+h,d-r*Math.sin(i*Math.PI/4));
    for(let i=0;i<8;i++){
      const A=rim(i,1.17,2.13),B=rim(i+1,1.17,2.13),C=rim(i+1,.04,2.67),D=rim(i,.04,2.67);
      const col=i%2?'e9d7b4':s.trim;
      q(A,B,C,D,col);q(D,C,B,A,col);
      q(rim(i,1.17,2.034),rim(i+1,1.17,2.034),B,A,col);
    }
  }
}

const at=(s,u,d)=>[s.x+s.nz*u+s.nx*d,s.z-s.nx*u+s.nz*d];
const frontPoint=(s,x,z)=>(x-s.x)*s.nx+(z-s.z)*s.nz;

// Match a bay to its backing shell by location instead of relying on OSM
// export indices. Retain the existing lidar roof, returns and collision.
export function prepareShops(world,toPts,inside) {
  const shops=shopSurvey(), blocks=new Map(), shells=new Map();
  const hillcrest=world.data.roads.find(r=>r.n==='Hillcrest Avenue'&&Math.min(...r.p.filter((_,i)=>i%2)) < -226 && Math.max(...r.p.filter((_,i)=>i%2)) > -149);
  function curb(z) {
    const p=hillcrest.p;
    for(let j=2;j<p.length;j+=2)if(z>=p[j+1] && z<=p[j-1]){
      const t=(z-p[j-1])/(p[j+1]-p[j-1]);
      return p[j-2]+t*(p[j]-p[j-2])-hillcrest.w/2;
    }
    return -205;
  }
  const shapes=world.data.buildings.filter(b=>b.k==='other'&&b.p[0]<-165&&b.p[0]>-390&&b.p[1]<440&&b.p[1]>-655)
    .map(b=>({b,pts:toPts(b.p)}));
  for(const s of shops){
    s.y0=terrainHeight(...at(s,s.door*s.width,.5))+.205;
    s.walk=s.nx===0?2.68:s.street==='Snider Plaza'?3.84:4.12;
    s.furniture=['diner','cafe','deli','bakery'].includes(s.use)&&s.nx!==0&&s.width>7.75;
    if(s.nx===1&&s.x>-220&&s.z>-340)s.walk=(s.awning==='deco'?-207.72:-209.45)-s.x;
    if(s.nx===1&&s.x<-302&&s.z>-330)s.walk=-303.54-s.x;
    if(s.nx===-1&&s.x<-270&&s.z>-430)s.walk=s.x+280.6;
    s.walk=Math.max(2.7,Math.min(6.7,s.walk));
    if(hillcrest&&s.nx===1&&s.x>-220&&s.z>-330&&s.z<-146)s.apron=curb;
    s.lamp=s.width>9 && !!s.name && (s.use==='cafe'||s.use==='deli'||s.use==='market'||s.use==='diner');
    s.planter=s.width>7 && (!!s.name||s.use==='boutique');
    s.pot=(s.door>=0?-1:1)*(s.width/2-.68);
    s.seat=(s.door>=0?-1:1)*(s.width*.5-1.62);
    const body=shapes.find(({pts})=>inside(...at(s,0,-1.26),pts)) ||
      shapes.find(({pts})=>inside(...at(s,0,-3.7),pts));
    s.backed=!!body;
    s.depth=body?.b.n==="Bubba's Cooks Country"?2.7:body?1.49:15;
    if(body) {
      if(!shells.has(body.b))shells.set(body.b,[]);
      shells.get(body.b).push(s);
    }
    s.height=5.3;
    s.arrival=[...at(s,0,s.walk-.41),Math.atan2(-s.nx,-s.nz)];
    const key=s.nx+':'+Math.floor(s.z/57)+':'+Math.floor(s.x/95);
    if(!blocks.has(key))blocks.set(key,{box:new T.Box3(),bays:[]});
    const block=blocks.get(key);block.bays.push(s);
    for(const dir of [-1,1]) {
      const [x,z]=at(s,dir*s.width/2,0);
      block.box.expandByPoint(new T.Vector3(x,s.y0,z));
    }
  }
  const chunks=Array.from(blocks.values());
  for(const b of chunks) {
    for(const s of b.bays) {
      const radius=s.awning==='bavaria'?38:s.name==='Cotton Island'?24:s.depth;
      for(const u of [-s.width/2,s.width/2]){
        const [x,z]=at(s,u,-radius);
        b.box.expandByPoint(new T.Vector3(x,s.y0,z));
      }
    }
    b.box.expandByVector(new T.Vector3(5,10,5));
  }
  let material;
  return {shops,shells,chunks,
    install(){
      for(const s of shops){
        const half=s.width/2;
        const pts=[at(s,-half,.226),at(s,half,.226),at(s,half,-s.depth),at(s,-half,-s.depth)];
        const c=world.addPolyCollider(pts,s.y0+s.height);
        if(s.lamp)world.addCircleCollider(...at(s,half-.71,s.walk-.42),.123,s.y0+4.22);
        if(s.planter)world.addCircleCollider(...at(s,s.pot,.77),.36,s.y0+1.19);
        if(s.furniture)world.addCircleCollider(...at(s,s.seat,2.2),.91,s.y0+2.1);
        const [x,z]=at(s,0,s.walk);
        world.addHeightPatch(Math.min(x,c.minx),Math.max(x,c.maxx),Math.min(z,c.minz),Math.max(z,c.maxz),(x,z)=>{
          const v=frontPoint(s,x,z);
          if(v>=0&&v<=s.walk)return terrainHeight(x,z)+.205;
        });
      }
    },
    nearest(x,z){
      if(x< -355||x> -195||z< -620||z>390)return;
      for(const s of shops)if(s.name){
        const v=frontPoint(s,x,z);
        if(v>=0&&v<s.walk+2 && Math.abs((x-s.x)*s.nz-(z-s.z)*s.nx)<s.width/2)
          return {name:s.name,sub:[s.number||'',s.street].join(' ').trim(),kind:'place',major:false};
      }
    },
    update(camera,frustum){
      let next=null,nearest=201;
      const build=chunk=>{
        material??=shopMaterial(shops);
        const b=new Block();
        for(const s of chunk.bays)buildBay(b,s);
        chunk.mesh=b.mesh(material);
        chunk.mesh.name='University Park storefronts';
        chunk.mesh.visible=false;
        world.root.add(chunk.mesh);
        this.onBlock?.(chunk.mesh);
      };
      for(const chunk of chunks) {
        const dist=chunk.box.distanceToPoint(camera);
        const draw=dist<182&&(!frustum||frustum.intersectsBox(chunk.box));
        if(!chunk.mesh){
          if(draw)build(chunk);
          else if(dist<nearest){nearest=dist;next=chunk;}
        }
        if(chunk.mesh)chunk.mesh.visible=draw;
      }
      // Stage only one offscreen block per frame as the district approaches.
      if(next)build(next);
    }
  };
}
