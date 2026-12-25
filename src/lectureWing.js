import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rooms,center,rows,floorY,levelAt } from './classrooms.js';
import { interiorMaterials } from './lectureLight.js';

const pi=Math.PI, plaster='#e5ddd1', chalk='#efefed', oak='#ad723a', white='#fffcf1',
      bronze='#986633', ink='#211f23', gray='#65656a', steel='#999c9f', trim='#bdb3a6',
      blue='#1d3f70', slate='#414f63', charcoal='#34343a', honey='#ffdb8c';
const boxGeo=new T.BoxGeometry(), cylinder=new T.CylinderGeometry(.5,.5,1,12);
const pad=new RoundedBoxGeometry(1,1,1,1,.11);
const circular=new T.CylinderGeometry(.5,.5,1,56);
const curveTop=new T.BoxGeometry(1,1,1,42,1,1);
const pos=curveTop.getAttribute('position');
// One continuous bowed worktop for each bank, including the nosing.
for(let j=0;j<pos.count;j++){
  const x=pos.getX(j)*4.76+3.4;
  pos.setZ(j,pos.getZ(j)-.017*x*x/.712);
}
curveTop.computeVertexNormals();
const curveLeft=curveTop.clone().scale(-1,1,1);
const idx=curveLeft.index.array;
for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
function screenTexture(w,h,draw) {
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,color:new T.Color(1.09,1.14,1.2)});
}

function slide(r) {
  return screenTexture(1024,540,(g,w,h)=>{
    g.fillStyle=r===rooms[1]?'#87aede':'#e9e7e4';g.fillRect(0,0,w,h);
    g.fillStyle='#192f59';g.fillRect(0,0,w,18);
    g.fillStyle='#ad2c44';g.fillRect(0,18,w,7);
    g.font='bold 26px Arial';g.fillText('SMU  /  COX',50,80);
    g.fillStyle='#253b63';g.font='bold 45px Georgia';
    g.fillText(r.topic,50,232);
    g.font='26px Arial';
    g.fillText(['Valuation and cash flow','Business Leadership Institute','Corporate strategy workshop'][rooms.indexOf(r)],50,290);
    g.fillStyle='#a62e48';g.fillRect(50,334,103,6);
    g.font='19px Arial';g.fillStyle='#506883';g.fillText('SCHOOL OF BUSINESS',50,493);
    if (r===rooms[1]) {
      g.fillStyle='#1e4273';g.font='bold 53px Georgia';g.fillText('BLI',803,287);
      g.beginPath();g.arc(854,268,104,0,Math.PI*2);g.lineWidth=4;g.strokeStyle='#bacfe5';g.stroke();return;
    }
    for(let i=0;i<8;i++) {
      const hh=82+28*i+42*Math.cos(i*2.3);
      g.fillStyle=i===7?'#ae3451':'#5977a3';g.fillRect(641+i*43,454-hh,31,hh);
    }
  });
}

function placard(title,sub) {
  return screenTexture(900,244,(g,w,h)=>{
    g.fillStyle='#0d2341';g.fillRect(0,0,w,h);
    g.fillStyle='#c39a66';g.fillRect(0,0,14,h);
    g.fillStyle='#fff8ea';g.font='61px Georgia';g.fillText(title,42,104,820);
    g.font='31px Arial';g.fillStyle='#c3d5eb';g.fillText(sub,44,177,812);
  });
}

export function buildLectureWing(world,root,seats,flights) {
  const {stamp,material}=interiorMaterials(), halls=[];
  let group=root;
  const batches=new Map();
  const screens=new Map(rooms.map(r=>[r,slide(r)]));
  const desktop=screenTexture(640,348,(g,w,h)=>{
    g.fillStyle='#144eae';g.fillRect(0,0,w,h);
    g.fillStyle='#083070';g.fillRect(0,306,w,42);
    g.font='44px Georgia';g.fillStyle='white';g.fillText('SMU  |  COX',195,183);
    for(let j=0;j<6;j++)g.fillRect(25,20+j*46,18,21);
  });
  function item(geo,color,x,y,z,w,h,d,a=0,kind='solid',tilt=0) {
    const m=material(kind);
    const key=m.id+':'+geo.id;
    if(!batches.has(key)) batches.set(key,{geo,m,items:[]});
    const q=new T.Quaternion().setFromEuler(new T.Euler(tilt,a,0,'YXZ'));
    const transform=new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d));
    batches.get(key).items.push([transform,new T.Color(color)]);
    if(kind!=='lamp')stamp(x,y,z,w,h,d);
    if(kind==='shadow')batches.get(key).items.at(-1)[1].setRGB(color,color,color);
  }
  function finish(){
    for(const {geo,m,items} of batches.values()){
      const mesh=new T.InstancedMesh(geo,m,items.length);
      items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
      group.add(mesh);
    }
    batches.clear();
  }
  function panel(m,x,y,z,w,h,a=0,tilt=0) {
    const b=new T.Mesh(new T.PlaneGeometry(w,h),m);b.rotation.set(tilt,a,0,'YXZ');b.position.set(x,y,z);group.add(b);
  }
  function block(x,z,w,d,y,h,a=0) {
    const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[
      x+i*w*.5*Math.cos(a)+j*d*.5*Math.sin(a),z+j*d*.5*Math.cos(a)-i*w*.5*Math.sin(a)]);
    const c=world.addPolyCollider(pts,floorY+y+h);
    c.minY=floorY+y-1.32;c.lower=true;
  }
  const box=(...args)=>item(boxGeo,...args);
  const round=(...args)=>item(pad,...args);
  const tube=(color,x,y,z,r,h,kind)=>item(cylinder,color,x,y,z,r*2,h,r*2,0,kind);
  function shadow(x,y,z,w,d,alpha=.44,a=0) {
    item(shadowPlane,alpha,x,y+.004,z,w,1,d,a,'shadow');
  }
  const shadowPlane=new T.PlaneGeometry().rotateX(-pi/2);
  const lamp=(x,y,z,w,d,color=white,a=0)=>box(color,x,y,z,w,.032,d,a,'lamp');
  function wall(x,z,w,d,top=4.25,base=-1.12,color=plaster) {
    box(color,x,(base+top)/2,z,w,top-base,d);
    block(x,z,w,d,base,top-base);
  }
  function opening(x,z,w,base,top) {
    box(plaster,x,(top+2.61)/2,z,w,top-2.61,.27);
    for(const s of [-1,1]){
      box(ink,x+s*w/2,1.32,z,.12,2.64,.34);
      box(steel,x+s*w/2,1.31,z,.064,2.59,.376,0,'metal');
    }
    box(steel,x,2.62,z,w+.12,.083,.373,0,'metal');
    box(steel,x,base+.008,z,w,.018,.27);
  }

  // Continuous two-flight stair from Fincher to the lower concourse.
  const lining=boxGeo.clone();
  const points=lining.attributes.position;
  for(let j=0;j<points.count;j++)points.setY(j,points.getY(j)+points.getZ(j)*.299);
  lining.computeVertexNormals();
  for(const s of [-1,1]){
    const x=94.55+s*1.84;
    wall(x,323.34,.22,14.24,10.54,-.2);
    for(let j=0;j<9;j++){
      const z=317.3+j*1.51, h=levelAt(94.55,z);
      item(lining,oak,x-s*.119,(z-316.4)*.507+1,z,.062,2.56,1.501,0,'wood');
      if(j%2===0)box(honey,x-s*.158,h+1.55,z,.05,.66,.075,0,'lamp');
    }
    for(const a of flights){
      const mid=a+3.2,h=levelAt(94.55,mid);
      box(bronze,x-s*.261,h+1.11,mid,.062,.061,7.31,0,'metal',-.502);
      for(let k=0;k<5;k++){
        const z=a+.16+k*1.514;
        box(ink,x-s*.198,levelAt(94.55,z)+.948,z,.19,.052,.046);
      }
    }
    box(bronze,x-s*.261,4.62,323.3,.062,.061,1.04,0,'metal');
  }
  for(let j=0;j<2;j++)for(let i=0;i<20;i++){
    const z=flights[j]+.32*(i+.5),y=levelAt(94.55,z);
    box(trim,94.55,y-.13,z,3.58,.26,.32);
    box(plaster,94.55,y-.022,z,3.58,.044,.327,0,'tile');
    box(gray,94.55,y+.001,z-.12,3.58,.003,.031);
  }
  for(const [z,y,d] of [[316.3,0,.2],[323.3,3.51,1],[330.12,7.02,.64]])box(plaster,94.55,y-.052,z,3.64,.104,d);
  box(plaster,94.55,7.26,323.35,3.74,.22,15.86,0,'solid',-.47);
  for(let j=0;j<8;j++){
    const z=317.43+1.67*j;
    lamp(94.55,7.088+(z-323.35)*.508,z,2.77,.093);
  }
  // Corridor and study alcoves.
  box('#cabfb2',75.5,-.065,313.59,51.3,.13,5.22,0,'tile');
  box(plaster,75.5,3.67,313.59,51.3,.16,5.21,0,'ceiling');
  wall(49.95,313.59,.24,5.4);
  wall(101.06,313.59,.24,5.4);
  wall(71.42,316.26,42.85,.22);
  wall(98.73,316.26,4.64,.22);
  for(const z of [311.68,315.46]){
    box(oak,75.49,3.47,z,51,.31,.94,0,'wood');
    lamp(75.49,3.309,z,50.96,.05,honey);
  }
  for(let j=0;j<18;j++){
    const x=51.8+j*2.8;
    tube(steel,x,3.55,313.58,.144,.085);
    tube(white,x,3.499,313.58,.119,.03,'lamp');
    if(x<92.5)box(oak,x,1.72,316.09,2.783,3.5,.137,0,'wood');
  }
  for(const r of rooms){
    const x=center(r);
    for(const s of [-1,1]){
      const w=(r.right-r.left)/2-1.1;
      wall(x+s*(1.1+w/2),311,w,.25);
      box(oak,x+s*(1.1+w/2),1.63,311.143,w,3.26,.08,0,'wood');
      box(ink,x+s*(1.1+w/2),.07,311.19,w,.14,.04);
    }
    opening(x,311,2.2,0,4.23);
    panel(placard(r.id+'   '+r.name,'COX SCHOOL OF BUSINESS'),x+2.57,1.59,311.2,2.19,.592);
    panel(placard(r.id,'CLASSROOM'),x,2.988,311.158,1.95,.53);
    // Parked pocket doors remain visible in their recesses.
    for(const s of [-1,1]) {
      box(oak,x+s*1.61,1.29,310.8,1.08,2.58,.082,0,'wood');
      box(ink,x+s*1.47,1.76,310.743,.224,1.01,.036);
      box(steel,x+s*1.61,1.01,310.69,.958,.068,.068,0,'metal');
    }
    if(x<85) {
      shadow(x,0,315.42,7.44,1.45,.74);
      round(blue,x,.69,315.82,4.88,1.03,.26);
      round('#557494',x,.431,315.48,4.82,.164,.78);
      box(ink,x,.19,315.51,4.69,.38,.62);
      block(x,315.54,4.9,.94,0,1.08);
      panel(screens.get(r),x,2.19,315.99,3.08,1.62,pi);
    }
  }
  // Recessed wayfinding and paired upholstered reading benches.
  const leaf=new T.SphereGeometry(.5,6,5);
  const guide=placard('COX    /    LOWER LEVEL','B01   CASE     B02   LEADERSHIP     B03   STRATEGY');
  panel(guide,86.7,1.95,315.974,4.8,1.30,pi);
  box(ink,86.7,1.95,316.003,4.89,1.39,.047);
  for(const x of [51.28,63.75,67.25,81.55,86.23,100.04]) {
    box(steel,x,.33,311.69,.575,.61,.575,0,'metal');
    block(x,311.69,.56,.58,0,1.38);
    shadow(x,0,311.69,1.47,1.45,.635);
    for(let i=0;i<29;i++){
      const a=2.4*i, tilt=.095+.845*(i%8)/8;
      const r=.38*Math.sin(tilt);
      item(leaf,i%2?'#446039':'#647443',x+r*Math.sin(a),.901+.114*Math.cos(i*14),311.69+r*Math.cos(a),
        .078,.79,.046,a,'solid',tilt);
    }
  }
  panel(placard('FINCHER  ↑','COMMONS   /   OVERLOOK'),94.55,3.014,316.114,3.22,.87,pi);
  box(ink,94.55,3.042,316.17,3.31,1.033,.081);
  panel(placard('←   B01    •    B02    •    B03','COX SCHOOL OF BUSINESS'),98.82,1.68,311.21,3.38,.92);
  finish();
  function projector(x,z) {
    tube(steel,x,3.76,z,.039,.55,'metal');
    round(chalk,x,3.42,z,.62,.22,.468);
    for(let i=0;i<11;i++)box(gray,x-.252+i*.024,3.42,z+.234,.011,.122,.009);
    box(ink,x+.156,3.421,z-.23,.142,.139,.04);
    box('#c7ddff',x+.156,3.421,z-.255,.085,.083,.012,0,'lamp');
  }
  function teachingWall(r) {
    const x=center(r), floor=levelAt(x,295), large=r===rooms[1], empty=r===rooms[0];
    const w=large?10.64:9.35, height=4.04-floor;
    box(oak,x,4.04-height/2,294.25,w,height,.38,0,'wood');
    shadow(x+1.98,floor,295.96,3.7,2.14,.72);
    box(ink,x,2.746,294.47,w-1.13,2.28,.144);
    const screenW=(w-1.38)*.5;
    if(empty) box('#c1c8cc',x,2.736,294.549,w-1.4,2.056,.021);
    else for(const s of [-1,1])panel(screens.get(r),x+s*(screenW+.045)/2,2.74,294.551,screenW,2.11);
    for(let j=-1;j<=1;j++) {
      const k=w/3-.21, u=x+(k+.07)*j;
      box(bronze,u,.584,294.49,k,1.812,.114,0,'metal');
      box(j===1?ink:chalk,u,.595,294.552,k-.087,1.69,.035);
      if(j===1&&!empty)panel(desktop,u,.595,294.585,k-.145,1.62);
      box(oak,u,-.244,294.598,k,.086,.217);
      lamp(u,1.488,294.563,k,.095,honey);
    }
    for(const s of [-1,1]){
      box(charcoal,x+s*(w*.5+.27),2.38,294.265,.34,1.21,.28);
      box(gray,x+s*(w*.5+.27),2.38,294.408,.267,1.133,.02,0,'mesh');
      if(r===rooms[2]) {
        const u=x+s*6.22;
        box(steel,u,1.22,294.17,1.22,2.51,.19);
        box(oak,u,1.19,294.279,1.09,2.396,.064,0,'wood');
        box(ink,u+.308,1.58,294.33,.19,.894,.036);
        box('#c3bdad',u+.308,1.58,294.354,.161,.86,.021);
        box(steel,u,1.03,294.37,.88,.08,.126,0,'metal');
        box(steel,u+.31,2.29,294.36,.32,.143,.106);
      }
    }
    const lx=x+1.98;
    block(lx,295.96,1.57,.83,floor,1.26);
    box(oak,lx,floor+.535,295.96,1.32,1.07,.726,0,'wood');
    box(ink,lx,floor+1.023,295.96,1.52,.074,.86);
    box(steel,lx,floor+.147,295.96,1.4,.085,.813,0,'metal');
    box(ink,lx,floor+1.216,295.89,.56,.313,.07);
    box(ink,lx+.49,floor+1.238,296.04,.018,.355,.018);
    if(!empty)seats.push({x:x-.68,z:295.62,y:floor,yaw:-.29,pose:'talk',room:r});
    if(large)for(const s of [-1,1]){
      const u=x+s*3.44;
      tube(ironColor,u,3.855,301.25,.041,.43);
      box(ink,u,2.964,301.25,2.57,1.416,.12);
      panel(screens.get(r),u,2.964,301.317,2.506,1.346);
    }
  }
  const ironColor='#38383c';
  function ceiling(r) {
    const cx=center(r),w=r.right-r.left, large=r===rooms[1];
    box(plaster,cx,4.142,302.56,w,.202,17.1,0,large?'solid':'ceiling');
    if(!large) {
      for(const s of [-1,1]){
        const x=cx+s*(w/2-1.17);
        box(plaster,x,3.801,302.56,2.34,.492,17.1);
        lamp(x,3.54,302.5,.096,16.6);
      }
      for(let j=0;j<7;j++) {
        const z=295.64+j*2.28;
        box(trim,cx,4.012,z,w-5.3,.055,.17);
        lamp(cx,3.97,z,w-5.37,.113);
        for(const s of [-1,1]){
          const x=cx+s*(w/2-3.324);
          if(j%2) for(let k=0;k<6;k++)box(gray,x,4.03,z+.62+k*.046,.52,.046,.027);
          else tube(gray,x,4.03,z+.71,.139,.04);
        }
      }
    } else {
      // Curved acoustic slots and a ring of recessed warm downlights.
      for(const d of [5,9.8,14.5])for(let i=-12;i<=12;i++) {
        const u=i*.711;
        const z=294+d-.025*u*u;
        const a=Math.atan(.05*u);
        box(ink,cx+u,4.022,z,.721/Math.cos(a),.046,.092,a);
        if(i%2===0){
          tube(trim,cx+u,4,z+.43,.138,.079);
          tube(white,cx+u,3.945,z+.43,.103,.035,'lamp');
        }
      }
    }
    for(const s of [-1,1])projector(cx+s*(large?1.42:2.41),large?303.23:300.74);
  }
  const laptop=screenTexture(512,300,(g,w,h)=>{
    g.fillStyle='#f3f2f0';g.fillRect(0,0,w,h);g.fillStyle='#134877';g.fillRect(0,0,w,42);
    g.fillStyle='#bfc9cf';g.fillRect(0,42,96,258);g.fillStyle='#526283';
    for(let i=0;i<15;i++)g.fillRect(134,66+12*i,247+60*Math.sin(i),4);
  });
  function bench(r,index,s,j,count) {
    const x=center(r), hall=r===rooms[1], seminar=r===rooms[2], vacant=r===rooms[0];
    const width=(r.right-r.left)/2-2.74, pitch=width/count;
    const dx=1.02+(j+.5)*pitch, a=s*Math.atan(dx*(hall?.016:.034));
    const z=rows[index]-(vacant?.017:.008)*dx*dx;
    const y=levelAt(x,rows[index]);
    const local=(u,v)=>[x+s*dx+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)];
    function part(col,u,h,v,w,b,d,kind='solid',geo=boxGeo,tilt=0) {
      const [X,Z]=local(u,v);
      item(geo,col,X,y+h,Z,w,b,d,a,kind,tilt);
    }
    const k=index*17+j*5+(s>0?3:0);
    const w=pitch/Math.cos(a)+(vacant?.012:-.026);
    if(vacant){
      if(!j)item(s<0?curveLeft:curveTop,chalk,x+s*3.4,y+.768,rows[index],4.76,.061,.712);
    }else part(chalk,0,.768,0,w,.061,.712);
    const [gx,gz]=local(0,.125);
    shadow(gx,y,gz,2.02,1.77,.38,a);
    part(vacant?ink:oak,0,.493,-.241,w-.062,.409,.046,'wood');
    part(ink,0,.804,-.13,.256,.015,.146);
    part(gray,0,.814,-.13,.208,.006,.054);
    for(const u of [-.418,.418]) {
      part(ironColor,u*pitch,.38,0,.043,.74,.103);
      part(ink,u*pitch,.04,0,.067,.055,.573);
    }
    const [X,Z]=local(0,vacant?0:.289);
    block(X,Z,w,vacant?.706:1.392,y,.845,a);
    if(vacant)return;
    taskChair(r,local,y,a,k,.746+.036*Math.cos(48*k));
  }
  function taskChair(r,local,y,a,k,v) {
    function part(col,u,h,d,w,b,depth,kind='solid',geo=boxGeo,tilt=0) {
      const [X,Z]=local(u,d);
      item(geo,col,X,y+h,Z,w,b,depth,a,kind,tilt);
    }
    const [cx,cz]=local(0,v);
    shadow(cx,y,cz,1.32,1.19,.46);
    tube(ink,cx,y+.26,cz,.046,.393);
    for(let m=0;m<5;m++){
      const b=m*pi*.4;
      box(charcoal,cx+.134*Math.sin(b),y+.093,cz+.134*Math.cos(b),.038,.043,.286,b);
      tube(ink,cx+.267*Math.sin(b),y+.05,cz+.267*Math.cos(b),.033,.083);
      shadow(cx+.267*Math.sin(b),y,cz+.267*Math.cos(b),.28,.24,.65);
    }
    part(charcoal,0,.429,v,.498,.111,.49,'solid',pad);
    part('#4c4845',0,.82,v+.269,.45,.555,.009,'mesh',boxGeo,.139);
    for(const b of [-1,1]){
      part(ink,b*.234,.819,v+.269,.036,.611,.043,'solid',pad,.139);
      part(charcoal,b*.253,.592,v,.035,.242,.066);
      part(ink,b*.26,.708,v,.048,.031,.231);
      part(ink,0,.82+b*.289,v+.269+b*.041,.49,.048,.058,'solid',pad);
    }
    if(r===rooms[2]?k%6===3:k%5===0 || k%11===2)return;
    seats.push({x:cx,z:cz,y,yaw:pi+a,pose:'study',room:r});
    const [hx,hz]=local(0,.104);
    shadow(hx,y+.8,hz,.786,.476,.87,a);
    if(k%4!==1) {
      part(k%3===0?steel:gray,0,.812,.124,.416,.018,.272);
      part(ink,0,.824,.087,.365,.01,.145);
      part(charcoal,0,.949,-.039,.417,.27,.016,'solid',boxGeo,-.153);
      const [px,pz]=local(0,-.027);
      panel(k%7===2?desktop:k%3?laptop:screens.get(r),px,y+.949,pz,.39,.24,a,-.153);
    } else {
      part(blue,0,.82,.096,.288,.039,.32);
      part(white,0,.844,.096,.267,.012,.307);
    }
    if(k%3===1) {
      const [bx,bz]=local(.362,.025);
      tube(k%2?blue:white,bx,y+.91,bz,.046,.224);
      tube(ink,bx,y+1.029,bz,.048,.024);
    }
    if(k%4===2 && r!==rooms[2]) {
      part(k%3?blue:ink,-.373,.239,v+.05,.229,.414,.313,'solid',pad);
      part(gray,-.373,.242,v+.21,.14,.018,.018);
    }
  }
  for(const r of rooms) {
    group=new T.Group();group.name=r.id+' · '+r.name;root.add(group);halls.push({room:r,group});
    const w=r.right-r.left,x=center(r),large=r===rooms[1];
    wall(x,294,w,.28);
    for(const s of [-1,1]){
      const u=x+s*(w*.5-.093);
      wall(u,302.5,.181,17);
      for(let j=0;j<6;j++){
        const z=296.42+j*2.28;
        const h=levelAt(x,z);
        box(large?oak:trim,u-s*.121,(h+4)/2,z,large?.26:.068,4-h,large?.65:.039,0,'wood');
        if(large){
          box(oak,u-s*.122,3.683,z+1.14,.25,.68,2.28,0,'wood');
          box(white,u-s*.133,2.465,z+1.14,.093,.216,.12,0,'lamp');
        }
      }
    }
    for(let i=0;i<=5;i++){
      const from=i?rows[i-1]-.67:294;
      const to=i<5?rows[i]-.67:311;
      const h=levelAt(x,(to+from)/2);
      box(slate,x,h-.116,(to+from)/2,w,.232,to-from,0,'carpet');
      if(i&&r.rise)box(steel,x,h-.015,from+.017,w,.035,.036,0,'metal');
    }
    teachingWall(r);
    ceiling(r);
    if(r===rooms[2]) {
      // Flat active-learning room. Leave a continuous centre path and
      // enough space to pass between clusters even with chairs occupied.
      for(const s of [-1,1])for(let i=0;i<3;i++)for(let j=0;j<2;j++) {
        const u=x+s*(2.37+3.08*j), z=298.66+4.366*i+(j?.438:0);
        item(circular,chalk,u,.763,z,1.878,.072,1.878);
        item(circular,gray,u,.718,z,1.836,.024,1.836);
        tube(ink,u,.37,z,.127,.71);tube(steel,u,.044,z,.49,.084,'metal');
        tube(ink,u,.804,z,.127,.012);
        shadow(u,0,z,2.86,2.86,.52);
        block(u,z,1.75,1.75,0,.836);
        for(let k=-1;k<=1;k++) {
          const a=k*1.16+.09*s*(i-1);
          const local=(du,dv)=>[u+du*Math.cos(a)+(.535+dv)*Math.sin(a),z-du*Math.sin(a)+(.535+dv)*Math.cos(a)];
          const [px,pz]=local(0,.74);
          block(px,pz,.52,.64,0,1.1,a);
          taskChair(r,local,0,a,42+i*9+j*3+k+(s>0?24:0),.697);
        }
      }
    } else for(let i=0;i<rows.length;i++)for(const s of [-1,1]){
      const count=large?6:5;
      for(let j=0;j<count;j++)bench(r,i,s,j,count);
    }
    finish();
  }
  return halls;
}
