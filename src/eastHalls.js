import * as T from 'three';
import * as K from './classical.js';
import { surfaceMaterial } from './pbr.js';
import { stairFlight } from './buildings.js';
import { hedge } from './planting.js';
import { terrainHeight } from './terrain.js';

const CARUTH = 'Caruth Hall', HAROLD = 'Harold Clark Simmons Hall', ANNETTE = 'Annette Caldwell Simmons Hall';

// The surveyed roof outlines include the porticoes. Follow the masonry
// behind them so the covered walks are open all the way up to the doors.
export function eastFootprint(name) {
  switch (name) {
    case CARUTH: return [[144.3,329.5],[144.9,300.4],[168.9,277.4],[195.7,278],[195.3,299.2],[176.8,298.8],[166,309.1],[165.6,329.9]];
    case HAROLD: return [[191.6,65.6],[217.4,65.6],[217.4,117.1],[191.6,117.1]];
    case ANNETTE: return [[218.4,30.6],[241.4,30.6],[241.4,24.4],[247.2,24.4],[247.2,21],[258.2,21],[258.2,24.4],[263.7,24.4],[263.7,30.6],[270.3,30.6],[270.3,53.3],[218.4,53.3]];
  }
}

const pi = Math.PI;
const clay = surfaceMaterial('brick',{color:'#ffdeca',scale:1.03,side:T.DoubleSide});
const lime = K.stone('#e4ded0');
const trim = K.stone('#f1e9dc');
const metal = new T.MeshStandardMaterial({color:'#ad8650',metalness:.57,roughness:.36});
const gold = new T.MeshStandardMaterial({color:'#ffc34d',metalness:.57,roughness:.33,flatShading:true});
const glass = new T.MeshStandardMaterial({color:'#243848',roughness:.17,metalness:.33});
const slate = new T.MeshStandardMaterial({color:'#554f57',side:T.DoubleSide,roughness:.72});

// Local +z points out of each door. Bake transforms into a handful of
// batches per building so each hall is independently frustum culled.
function elevation(site, name, x,z, angle, lettering) {
  const world = site.world, b = world.findNamed(name);
  const F = b.floor, H = b.h - F, group = new T.Group();
  group.position.set(x,F,z);
  group.rotation.y = angle;
  const n=[Math.sin(angle),Math.cos(angle)], t=[n[1],-n[0]];
  const at=(u,d)=>[x+t[0]*u+n[0]*d, z+t[1]*u+n[1]*d];
  const parts = new Map();
  function add(mat,geometry) {
    if(!parts.has(mat)) parts.set(mat,[]);
    parts.get(mat).push(geometry);
  }
  const box=(mat,...args)=>add(mat,K.box(...args));
  function drum(mat,r,h,y,d,segments=8,rt=r) {
    add(mat,new T.CylinderGeometry(rt,r,h,segments).rotateY(pi/segments).translate(0,y+h/2,d));
  }
  function label(text,w,h,y,d,arc=0) {
    const map=lettering(text,true);
    const g=new T.PlaneGeometry(w,h,arc?36:1,1);
    const p=g.attributes.position;
    if(arc) for(let i=0;i<p.count;i++) {
      const a=p.getX(i)/arc;
      p.setXYZ(i,Math.sin(a)*arc,p.getY(i),(Math.cos(a)-1)*arc);
    }
    g.computeVertexNormals();
    const sign=new T.Mesh(g,new T.MeshStandardMaterial({map,transparent:true,depthWrite:false}));
    sign.position.set(0,y,d);
    group.add(sign);
  }
  function rail(y,d,half,radius=0) {
    const point=(u,v)=>radius ? [Math.sin(u/radius)*radius,v,d+radius*(Math.cos(u/radius)-1)] : [u,v,d];
    const count=Math.ceil(half*2/.36);
    for(let i=0;i<=count;i++) {
      const u=half*(2*i/count-1);
      const g=i%8 ? new T.CylinderGeometry(.063,.089,.68,6) : new T.BoxGeometry(.21,.72,.21);
      add(trim,g.translate(...point(u,y+.38)));
    }
    for(const dy of [.07,.73]) {
      if(radius) add(trim,new T.CylinderGeometry(radius+.12,radius+.12,.13,56,1,true,-half/radius,2*half/radius).translate(0,y+dy,d-radius));
      else box(trim,half*2+.28,.13,.26,0,y+dy,d);
    }
  }
  function entrance(w=3.05, height=3.6) {
    box(lime,w+1.2,height+.52,.23,0,(height+.52)/2,.14);
    box(glass,w,height,.08,0,height/2,.294);
    for(let i=-4;i<=4;i++) box(trim,i%2?.035:.103,height,.082,i*w/8,height/2,.37);
    for(const v of [.23,.98,1.78,2.59,3.08,height]) box(trim,w,.08,.09,0,v,.37);
    for(const s of [-1,1]) {
      box(lime,.115,2.65,.12,s*w*.27,1.325,.423);
      box(trim,w*.232,.28,.117,s*w*.136,.143,.405);
    }
    box(lime,w,.15,.16,0,2.65,.418);
    for(const side of [-1,1]) {
      box(metal,.044,.8,.082,side*.114,1.28,.446);
      box(trim,.32,height+.19,.32,side*(w/2+.26),height/2,.28);
    }
    box(trim,w+1.51,.2,.6,0,height+.34,.23);
    box(lime,w+1.76,.09,.66,0,height+.49,.22);
  }
  function column(u,d,r,h,base=0) {
    const profile=[[1.32,0],[1.32,.34],[1.15,.39],[1.19,.52],[1,.68]];
    const points=profile.map(([a,y])=>new T.Vector2(a*r,y*r));
    for(const [a,y] of [[.97,h*.35],[.86,h-.84*r],[.99,h-.75*r],[.9,h-.64*r],[1.17,h-.25*r],[1.17,h]])
      points.push(new T.Vector2(a*r,y));
    add(lime,new T.LatheGeometry(points,24).translate(u,base,d));
    box(trim,r*2.7,.16,r*2.7,u,base+h-.076,d);
    box(lime,r*2.8,.19,r*2.8,u,base+.095,d);
    world.addCircleCollider(...at(u,d),r+.09,F+base+h);
  }
  function steps(half,landing) {
    stairFlight(world,site.stairBuf,[x,z],t,n,half,F,landing,'georgian',(_,end,rise)=>{
      for(const s of [-1,1]) {
        const u=half*.35*s;
        const slope=Math.atan2(rise,end-landing);
        if (name===CARUTH) {
          const length=Math.hypot(rise,end-landing);
          add(trim,K.box(.59,.17,length+.14).rotateX(slope).translate(s*(half+.2),.5-rise/2,(landing+end)/2));
          box(trim,.59,.17,landing,s*(half+.2),.5,landing/2);
        }
        add(metal,K.box(.046,.055,Math.hypot(rise,end-landing)+.18).rotateX(slope).translate(u,.92-rise/2,(landing+end)/2));
        for(const f of [.06,.5,.94]) box(metal,.04,.96,.04,u,.45-rise*f,landing+(end-landing)*f);
      }
    });
  }
  function tower(base,d,r) {
    const pane=2*r*Math.tan(pi/8);
    drum(lime,r*1.14,.34,base,d);
    drum(trim,r*1.04,.64,base+.34,d);
    drum(glass,r,3.22,base+.98,d);
    for(let i=0;i<8;i++) {
      const a=i*pi/4;
      function face(mat,w,h,u,y) {
        add(mat,K.box(w,h,.11,u,base+y,r*.932).rotateY(a).translate(0,0,d));
      }
      face(lime,pane*.25,3.27,pane*.39,2.59);
      face(trim,.048,2.98,0,2.50);
      for(let j=1;j<8;j++) face(trim,pane*.78,.044,0,1+j*.39);
      add(trim,new T.TorusGeometry(pane*.354,.081,5,16,pi).translate(0,base+3.25,r*.968).rotateY(a).translate(0,0,d));
    }
    drum(lime,r*1.13,.20,base+4.17,d);
    drum(trim,r*1.19,.15,base+4.37,d);
    drum(gold,r*1.13,1.74,base+4.52,d,8,r*.47);
    drum(gold,r*.47,.38,base+6.26,d,8,.12);
    drum(metal,.081,1.84,base+6.62,d,8,.014);
    add(gold,new T.SphereGeometry(.145,10,8).translate(0,base+6.8,d));
    const [a,c]=at(0,d);
    site.extraAnchors.push(new T.Vector3(a,F+base+8.45,c));
  }
  function gable(hw,base,rise,d,material) {
    const shape = new T.Shape([new T.Vector2(-hw,0),new T.Vector2(hw,0),new T.Vector2(0,rise)]);
    add(material,new T.ShapeGeometry(shape).translate(0,base,d));
    for(const s of [-1,1]) {
      const rake = -s*Math.atan2(rise,hw);
      const beam=(mat,h,depth,y,front)=>add(mat,K.box(Math.hypot(rise,hw)+.4,h,depth).rotateZ(rake).translate(s*hw/2,base+rise/2+y,front));
      beam(lime,.31,.54,0,d);
      beam(trim,.124,.72,.192,d);
      const count=Math.round(hw/.32);
      for(let i=0;i<count;i++) {
        const f=(i+.5)/count;
        add(trim,K.box(.145,.16,.18).rotateZ(rake).translate(s*hw*f,base+rise*(1-f)-.19,d+.11));
      }
    }
  }
  function hip(width,depth,d,h,rise) {
    const w=width/2, a=d-depth/2, c=d+depth/2, l=Math.max(.1,w-depth*.44);
    const p=[[-w,h,a],[w,h,a],[w,h,c],[-w,h,c],[-l,h+rise,d],[l,h+rise,d]];
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([0,4,5,0,5,1,1,5,2,2,5,4,2,4,3,3,4,0].flatMap(i=>p[i]),3));
    g.computeVertexNormals();
    add(slate,g);
  }
  function oculus(y,d,r) {
    add(glass,new T.CircleGeometry(r,36).translate(0,y,d));
    add(trim,new T.TorusGeometry(r,.095,6,36).translate(0,y,d+.026));
    for(let i=0;i<4;i++) add(lime,K.box(.28,.34,.24,0,r,0).rotateZ(i*pi/2).translate(0,y,d+.05));
  }
  function finish() {
    for(const [mat,batch] of parts) {
      // The architectural merge strips UVs for world-space materials.
      // Keep each printed banner's own UVs and indexed plane.
      const mesh = new T.Mesh(batch.length===1 ? batch[0] : K.merge(batch),mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.staticTile = true;
      group.add(mesh);
    }
    group.name=name;
    site.group.add(group);
  }
  return {H,F,at,add,box,drum,label,rail,entrance,column,steps,tower,gable,hip,oculus,finish,b};
}

function caruth(site,lettering) {
  // West corner facing the Lyle sign, perpendicular to the NW bevel.
  const a=elevation(site,CARUTH,156.9,288.9,Math.atan2(-23,-24),lettering);
  const h=a.H, porch=9.12;
  a.steps(9.2,8.2);
  a.entrance();
  a.gable(9.16,h-.16,5.08,.51,clay);
  a.oculus(h+1.48,.59,1.035);
  // Half ellipse in plan, crowned by the stone balustrade.
  for(const [y,r,height,mat] of [[0,7.32,.24,trim],[.24,7.15,.83,lime],[1.07,7.43,.18,trim],[1.25,7.52,.14,lime]]) {
    a.add(mat,new T.CylinderGeometry(r,r,height,64,1,false,-pi/2,pi).translate(0,porch+y+height/2,0));
    a.box(mat,2*r,height,.24,0,porch+y+height/2,.08);
  }
  for(const v of [-1.07,-.355,.355,1.07]) a.column(6.5*Math.sin(v),6.5*Math.cos(v),.51,porch);
  a.rail(porch+1.39,7.07,10.93,7.07);
  a.label('C A R U T H   H A L L',10.9,.86,porch+.66,7.183,7.18);
  a.hip(33.9,21.3,-10.58,h,5.1);
  a.drum(lime,2.31,3.36,h+3.89,-8.85);
  a.tower(h+7.2,-8.85,2.03);
  // Hip roofs on the two perpendicular wings running around the court.
  for(const [u,d,angle] of [[155.25,315.4,pi/2+.02],[181.8,288.5,-.02]]) {
    const wing=elevation(site,CARUTH,u,d,angle,lettering);
    wing.hip(29,21.9,0,h+.015,4.53);
    for (const off of [-11.8,11.8]) {
      wing.box(clay,1.34,5.3,1.34,off,h+2.57,0);
      wing.box(trim,1.43,.18,1.43,off,h+5.25,0);
    }
    wing.finish();
  }
  a.b.arrival=[...a.at(0,22),Math.atan2(23,24)];
  a.b.sub='Bobby B. Lyle School of Engineering';
  // Tripartite second-floor window behind the portico.
  a.box(trim,4.37,2.48,.23,0,7.03,.29);
  for (const u of [-1.31,0,1.31]) {
    a.box(glass,1.23,2.14,.13,u,7.03,.46);
    for (const x of [-.205,.205]) a.box(trim,.032,2.14,.045,u+x,7.03,.54);
    for (let j=-2;j<=2;j++) a.box(trim,1.23,.033,.045,u,7.03+j*.345,.54);
  }
  // Low lettered masonry screen beside the walk.
  for(const s of [-1,1]) {
    const u=s*11.3, d=14.3, [x,z]=a.at(u,d), y=terrainHeight(x,z)-a.F;
    // Give the sign its bowed plan, brick shoulders and arched coping.
    const sag=x=>s<0 ? .64*Math.max(0,1-(x/5.25)**2)**2 : 0;
    const head=x=>s<0 ? .96+.86*Math.max(0,1-(x/4.9)**2)**2 : .9;
    function screen(mat,w,thick,depth,base,top) {
      const g=new T.BoxGeometry(w,1,thick,32,1,1), p=g.attributes.position;
      for(let j=0;j<p.count;j++) {
        const x=p.getX(j);
        p.setXYZ(j,u+x,y+(p.getY(j)>0?top(x):base(x)),d+depth+p.getZ(j)+sag(x));
      }
      g.computeVertexNormals(); a.add(mat,g);
    }
    screen(clay,10.5,.58,0,()=>-.64,head);
    screen(lime,10.5,.74,0,head,v=>head(v)+.14);
    if (s===-1) {
      screen(lime,6.82,.073,.313,()=>.26,()=>1.13);
      for(const [i,str] of ['B O B B Y   B .   L Y L E','SCHOOL OF ENGINEERING'].entries()) {
        const g=new T.PlaneGeometry(6.55,.47,32,1), p=g.attributes.position;
        for(let j=0;j<p.count;j++) p.setZ(j,sag(p.getX(j)));
        g.computeVertexNormals();
        const plaque=new T.Mesh(g,new T.MeshStandardMaterial({map:lettering(str,true),transparent:true,depthWrite:false}));
        plaque.rotation.y=Math.atan2(-23,-24);
        const [px,pz]=a.at(u,d+.36);
        plaque.position.set(px,a.F+y+.88-.37*i,pz);
        site.group.add(plaque);
      }
    }
    for(let j=0;j<8;j++) {
      const l=-5.25+10.5*j/8, r=l+10.5/8;
      site.world.addPolyCollider([[l,-.29],[r,-.29],[r,.34],[l,.34]].map(([v,b])=>a.at(u+v,d+b+sag(v))),a.F+y+head((l+r)/2));
    }
  }
  a.finish();

  const e=elevation(site,CARUTH,171.4,303.95,Math.atan2(10.3,10.8),lettering);
  const deck=4.48;
  site.world.addZone('Hillcrest Foundation Amphitheater',
    [e.at(-9,deck),e.at(9,deck),e.at(9,15),e.at(-9,15)]);
  Object.assign(site.world.named[0], {
    arrival:[...e.at(0,15),Math.atan2(-10.3,-10.8)],sub:'Caruth Hall · Lyle School of Engineering'
  });
  e.entrance();
  for(const x of [-5.4,-1.8,1.8,5.4]) e.column(x,3.23,.48,9.18);
  e.box(lime,14.28,1.04,4.44,0,9.7,2.22);
  e.box(trim,14.65,.24,4.66,0,10.34,2.33);
  e.rail(10.45,4.19,7);
  for (const side of [-1,1]) {
    const c=document.createElement('canvas');
    c.width=192; c.height=384;
    const ctx=c.getContext('2d');
    ctx.fillStyle=side<0?'#16448d':'#b92c39'; ctx.fillRect(0,0,192,384);
    ctx.fillStyle='#fff6ed'; ctx.textAlign='center';
    ctx.font='bold 63px Georgia'; ctx.fillText('SMU',96,87);
    ctx.fillRect(28,110,136,3);
    ctx.font='24px Georgia'; ctx.fillText('L Y L E',96,152);
    ctx.font='15px sans-serif'; ctx.fillText('ENGINEERING',96,184);
    ctx.strokeStyle='#fff7'; ctx.lineWidth=1.4;
    for(let i=0;i<14;i++){
      ctx.beginPath(); ctx.moveTo(0,202+i*11); ctx.bezierCurveTo(85,380-i*8,98,80+i*29,192,260+i*9); ctx.stroke();
    }
    const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace;
    e.add(new T.MeshStandardMaterial({map,side:T.DoubleSide}),new T.PlaneGeometry(1.55,3.1).translate(3.63*side,7.01,4.13));
    e.box(metal,1.71,.045,.06,3.63*side,8.59,4.13);
    for(const dx of [-.66,.66]) e.box(metal,.017,.60,.017,3.63*side+dx,8.89,4.13);
  }
  e.label('C A R U T H   H A L L',10,.78,9.76,4.47);
  e.box(lime,14.89,.84,deck,0,-.42,deck/2);
  e.box(glass,14.9,4,1,0,-2.3,.55);
  for(let i=-3;i<=3;i++) e.box(lime,.67,4.35,deck,(i)*2.39,-2.22,deck/2);
  for(let i=-3;i<3;i++) {
    const u=(i+.5)*2.39;
    const arch=new T.Shape();
    arch.moveTo(-.87,-1.73); arch.quadraticCurveTo(0,-.93,.87,-1.73);
    arch.lineTo(.87,-.78);arch.lineTo(-.87,-.78);arch.closePath();
    e.add(lime,new T.ExtrudeGeometry(arch,{depth:3.6,bevelEnabled:false}).translate(u,0,.85));
  }
  e.label('HILLCREST FOUNDATION AMPHITHEATER',10.8,.61,-.48,deck+.015);
  e.rail(0,4.31,7.1);
  // Lamplit piers and a paved apron under the arcade.
  const bronze = new T.MeshStandardMaterial({color:'#373531',metalness:.42,roughness:.57});
  const lantern = new T.MeshStandardMaterial({color:'#efdaba',emissive:'#ffdfa3',emissiveIntensity:.41});
  for(let i=-3;i<=3;i++) {
    const u=i*2.39;
    e.box(bronze,.18,.43,.14,u,-1.79,deck+.065);
    e.box(lantern,.171,.25,.158,u,-1.83,deck+.12);
    e.box(bronze,.233,.071,.211,u,-1.65,deck+.12);
    e.box(bronze,.204,.058,.196,u,-1.98,deck+.12);
  }
  // Bare earth slopes by over a metre across these bays. Follow the
  // survey under the piers and carry the stone down the centre aisle.
  const paving=new T.PlaneGeometry(14.96,14,32,32).rotateX(-pi/2);
  const nodes=paving.attributes.position;
  const surface=(u,d)=>terrainHeight(...e.at(u,d))+.108;
  for(let i=0;i<nodes.count;i++) {
    const d=8+nodes.getZ(i);
    const half=7.48-6.16*T.MathUtils.smoothstep(d,6.5,9.15);
    const u=nodes.getX(i)*half/7.48;
    nodes.setXYZ(i,u,surface(u,d)-e.F,d);
  }
  paving.computeVertexNormals();
  e.add(lime,paving);
  site.world.addHeightPatch(164,185,296,318,(x,z)=>{
    const u=(10.8*(x-171.4)-10.3*(z-303.95))/Math.hypot(10.8,10.3);
    const d=(10.3*(x-171.4)+10.8*(z-303.95))/Math.hypot(10.8,10.3);
    const half=7.48-6.16*T.MathUtils.smoothstep(d,6.5,9.15);
    return Math.abs(u)<half && d>1 && d<15 ? surface(u,d) : null;
  });
  const rim=[e.at(-7.5,0),e.at(7.5,0),e.at(7.5,deck),e.at(-7.5,deck)];
  site.world.addPolyCollider(rim,e.F+.66);
  // Fan the limestone tiers up the surveyed slope. Sample the ground at
  // every joint instead of cutting a horizontal ring through the hillside.
  const terrace = new T.BufferGeometry(), verts=[], edges=[];
  function tierHeight(u,d,v,w,i) {
    return Math.max(terrainHeight(...e.at(u,d)),terrainHeight(...e.at(v,w)))-e.F+.34+i*.046;
  }
  for (const side of [-1,1]) for(let i=0;i<4;i++) {
    const radius=7.7+i*.94;
    let last, prev;
    for(let j=0;j<=18;j++){
      const angle=side*(.25+.93*j/18);
      const point=r=>[Math.sin(angle)*r,1.4+Math.cos(angle)*r];
      const [u,d]=point(radius),[v,w]=point(radius+.93);
      const y=tierHeight(u,d,v,w,i);
      // Cast a fine shadow line just below each limestone seat. Cap
      // the open cut at the aisle rather than leaving a hollow shell.
      const lip=[u-.014*Math.sin(angle),y-.057,d-.014*Math.cos(angle)];
      const joint=[lip[0],lip[1]-.063,lip[2]];
      if(prev) edges.push(...prev[0],...lip,...joint,...prev[0],...joint,...prev[1]);
      prev=[lip,joint];
      const row=[[u,y-.77,d],[u,y,d],[v,y,w],[v,y-.77,w]];
      if(last) for(let k=0;k<3;k++) verts.push(...last[k],...row[k],...row[k+1],...last[k],...row[k+1],...last[k+1]);
      if(j===0 || j===18) verts.push(...row[0],...row[1],...row[2],...row[0],...row[2],...row[3]);
      last=row;
    }
  }
  terrace.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  terrace.computeVertexNormals();
  const seats=surfaceMaterial('stone',{color:'#ded6c8',side:T.DoubleSide});
  e.add(seats,terrace);
  const seams=new T.BufferGeometry();
  seams.setAttribute('position',new T.Float32BufferAttribute(edges,3));
  seams.computeVertexNormals();
  e.add(new T.MeshStandardMaterial({color:'#948776',side:T.DoubleSide,roughness:.95}),seams);
  for(const side of [-1,1]) {
    const points=[];
    for(const r of [7.96,9.34,10.94]) {
      const u=side*Math.sin(.263)*r, d=1.4+Math.cos(.263)*r;
      const y=tierHeight(u,d,u+.12*side,d+.47,Math.floor((r-7.7)/.94));
      e.add(metal,new T.CylinderGeometry(.029,.029,1.08,8).translate(u,y+.388,d));
      points.push(new T.Vector3(u,y+.92,d));
    }
    e.add(metal,new T.TubeGeometry(new T.CatmullRomCurve3(points),12,.043,8));
  }
  site.world.addHeightPatch(162,192,299,324,(x,z)=>{
    const u=(10.8*(x-171.4)-10.3*(z-303.95))/Math.hypot(10.8,10.3);
    const d=(10.3*(x-171.4)+10.8*(z-303.95))/Math.hypot(10.8,10.3)-1.4;
    const r=Math.hypot(u,d), angle=Math.abs(Math.atan2(u,d));
    if(angle<.25||angle>1.18||r<7.7||r>=11.46)return null;
    const i=Math.floor((r-7.7)/.94);
    const y=q=>terrainHeight(...e.at(u*q/r,1.4+d*q/r));
    return Math.max(y(7.7+i*.94), y(8.63+i*.94))+.34+i*.046;
  });
  e.finish();
}

function simmons(site,lettering) {
  const e=elevation(site,HAROLD,217.4,91.35,pi/2,lettering);
  const h=e.H, base=4.2;
  e.steps(4.1,5.35);
  e.entrance(3,3.1);
  e.box(lime,16.8,base+.38,4.97,0,base/2-.19,2.485);
  e.box(trim,17.22,.29,5.23,0,base,2.615);
  e.box(lime,5.5,4.07,5.01,0,2,2.51);
  for(const side of [-1,1]) {
    for(let i=0;i<12;i++) e.box(trim,.095,.74,.1,side*(1.99+i*.38),base+.47,4.92);
    e.box(trim,4.71,.13,.24,side*4.09,base+.87,4.92);
    for(const u of [4,6.4]) {
      for(const v of [-.74,0,.74]) e.box(trim,.09,3,.15,side*u+v,1.76,5.08);
      for(const y of [.28,1.32,2.31,3.2]) e.box(trim,1.55,.09,.15,side*u,y,5.08);
      e.add(glass,new T.CircleGeometry(.73,20,0,pi).translate(side*u,3.21,5.06));
      e.add(trim,new T.TorusGeometry(.75,.085,6,20,pi).translate(side*u,3.21,5.13));
    }
    for(const u of [4,6.4]) e.box(glass,1.45,2.87,.07,u*side,1.73,4.99);
  }
  // Door in the rusticated stone podium.
  e.box(glass,2.56,3.06,.08,0,1.53,5.074);
  for(let i=-2;i<=2;i++) e.box(trim,.09,3.1,.11,.64*i,1.55,5.14);
  for(const v of [.18,2.46,3.06]) e.box(trim,2.64,.09,.12,0,v,5.14);
  for(const u of [-6.34,-2.15,2.15,6.34]) e.column(u,3.95,.61,h-base-1.25,base+.12);
  e.box(lime,16.4,1.18,5.62,0,h-.55,2.81);
  e.box(trim,16.85,.23,5.82,0,h+.12,2.91);
  e.label('HAROLD CLARK SIMMONS HALL',14,.85,h-.55,5.64);
  e.gable(8.31,h+.27,3.6,5.64,lime);
  for(const s of [-1,1]) {
    e.add(slate,K.box(9.37,.23,6.38).rotateZ(-s*.409).translate(s*4.14,h+2.19,2.8));
    e.box(lime,.44,3.41,5.85,s*1.84,1.72,2.95);
    e.box(metal,.15,.44,.12,s*1.63,1.42,5.13);
  }
  e.hip(52.3,26.58,-12.9,h,5.84);
  e.drum(lime,3.12,3.46,h+4.29,-10.5);
  e.tower(h+7.7,-10.5,2.59);
  for(const side of [-1,1]) {
    for(const u of [10.6,16.4]) {
      const x=side*u;
      e.box(trim,1.85,2.2,3.47,x,h+1.71,-2.8);
      e.box(glass,1.32,1.53,.14,x,h+1.94,-1.01);
      for(const v of [-.24,.24]) e.box(trim,.048,1.55,.08,x+v,h+1.94,-.91);
      for(const v of [1.61,2.13]) e.box(trim,1.34,.049,.08,x,h+v,-.91);
      for(const s of [-1,1]) e.add(trim,K.box(1.52,.21,4.3).rotateZ(-s*.644).translate(x+s*.59,h+3.2,-2.63));
    }
    const z=side*25.73;
    const bay=(mat,r,H,y)=>e.add(mat,new T.CylinderGeometry(r,r,H,48).translate(z,y,-12.9));
    bay(glass,5.32,10.92,5.4);
    for(const y of [.25,10.62,11.05]) bay(lime,5.72,.43,y);
    for(let i=0;i<=18;i++) {
      const a=i*pi/18;
      e.box(trim,i%3?.087:.33,10.46,i%3?.087:.33,z+side*5.32*Math.sin(a),5.41,-12.9+5.32*Math.cos(a));
    }
    for(let y=1;y<10.6;y+=1.02) bay(trim,5.37,.073,y);
    site.world.addCircleCollider(...e.at(z,-12.9),5.34,e.F+11.4);
  }
  for(const side of [-1,1]) {
    const [x,z]=e.at(side*10.45,6.29);
    const h=hedge(.94,.55,6.4);
    h.position.set(x,terrainHeight(x,z)-.075,z);
    h.rotation.y=0;
    site.group.add(h);
  }
  e.b.arrival=[246,91.35,-pi/2];
  e.finish();

  const a=elevation(site,ANNETTE,244.35,53.3,0,lettering);
  a.entrance();
  a.steps(6.67,4.39);
  for(const u of [-5.34,-1.84,1.84,5.34]) a.column(u,3.3,.52,11.98);
  a.box(trim,14.18,1.17,4.54,0,12.56,2.27);
  a.box(lime,14.6,.24,4.8,0,13.24,2.4);
  a.label('ANNETTE CALDWELL SIMMONS HALL',13,.74,12.64,4.562);
  a.box(clay,13.53,1.19,4.26,0,13.91,2.13);
  const crest=new T.Shape();
  crest.moveTo(-4.77,14.39);crest.quadraticCurveTo(0,19.35,4.77,14.39);crest.closePath();
  a.add(clay,new T.ExtrudeGeometry(crest,{depth:1.28,bevelEnabled:false}).translate(0,0,2.98));
  const curve=new T.QuadraticBezierCurve3(new T.Vector3(-4.77,14.43,4.26),new T.Vector3(0,19.39,4.26),new T.Vector3(4.77,14.43,4.26));
  a.add(trim,new T.TubeGeometry(curve,32,.134,8));
  a.oculus(15.17,4.29,.69);
  a.b.arrival=[244.35,78,pi];
  a.finish();
}
export function eastHalls(site,lettering) {
  (site.clearings ||= []).push([151,283,9],[142,274,6],[178,311,10],[187,309,5.9],[222,91,9],[244,58,7]);
  caruth(site,lettering);
  simmons(site,lettering);
}
