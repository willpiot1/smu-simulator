import { buildCommons } from './commons.js';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flattenTerrain } from './terrain.js';
import { coxFinishes, inscription } from './coxFinish.js';
import { buildCourt } from './coxCourt.js';

// Metres east of the Boulevard in the campus coordinate system. z is
// relative to the centre line through the monument and the lantern.
const Z=351, Y=-8.23, pi=Math.PI;
export { gardenWalk as coxWalk, crowWalk } from './millerGarden.js';
// Cross the upper terrace, taking the two end stairs and sloping
// approaches in opposite directions. The outer line clears the corner piers.
export const terraceWalk=[[23.78,-16.9],[23.78,16.9],[23,17.8],[12.9,17.8],
  [12,16.9],[12,13.86],[12.9,12.96],[24.3,12.96],[25.1,12.1],
  [25.1,-12.1],[24.3,-12.96],[12.9,-12.96],[12,-13.86],[12,-16.9],
  [12.9,-17.8],[23,-17.8]].map(([x,z])=>[x,Z+z]);
const names=['Fincher Building','Maguire Building','Crow Building'];
const rect=(x,z,l,w)=>[[x,Z+z],[x+l,Z+z],[x+l,Z+z+w],[x,Z+z+w],[x,Z+z]];
export function prepareCox(world) {
  const halls=names.map(n=>world.data.buildings.find(b=>b.n===n));
  if (halls.some(b=>!b)) return;
  const pad=rect(30,-21,79,42);
  flattenTerrain(pad,Y-.38,8,(x,z)=>x>=30 && x<=109 && Math.abs(z-Z)<=21);
  // The mapped walks used to run through the piers of the new arcades.
  // Preserve their Boulevard connections, then join the two approaches.
  const roads=world.data.roads.map(r=>{
    if (r.t!=='foot' || r.p.length!==4 || ![74.9,75.5].includes(r.p[2]) || Math.abs(r.p[3]-Z)>18) return r;
    const side=Math.sign(r.p[3]-Z);
    return {...r,cox:true,p:[...r.p.slice(0,2),23,Z+side*14,32,Z+side*11,74,Z+side*11]};
  });
  roads.push({t:'foot',w:2.6,cox:true,p:[74,Z-11,74,Z,74,Z+11]});
  world.data={...world.data,roads};
  return {halls,trees:[],lamps:[],spire:new T.Vector3(98,Y+28,351),zone:rect(2,-19.3,86,38.6),garden:rect(30,-13.65,49,27.3)};
}

export function buildCox(world) {
  const group=new T.Group();
  group.name='David B. Miller Business Quadrangle';
  group.position.set(0,Y,Z); world.root.add(group);
  const materials=coxFinishes();
  const {brick,stone,trim,roof,shadow,bronze,lamp,pane,gold,dark,cream,chamfer}=materials;
  // Group opaque details into batches, including the hundreds of little
  // sash bars, dentils and arch voussoirs. The lettering stays separate.
  const batches=new Map();
  function add(m,g) {
    if (!batches.has(m)) batches.set(m,[]);
    batches.get(m).push(g);
  }
  const unit=new T.BoxGeometry();
  function box(m,x,y,z,l,h,w,angle=0) {
    const g=unit.clone().scale(l,h,w);
    if (angle) g.rotateY(angle);
    add(m,g.translate(x,y,z));
  }
  function cyl(m,x,y,z,r,h,top=r,n=24) {
    add(m,new T.CylinderGeometry(top,r,h,n).translate(x,y,z));
  }
  function beam(m,a,b,r) {
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const g=new T.CylinderGeometry(r,r,v.length(),7);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));
    add(m,g.translate(...a.map((f,i)=>(f+b[i])/2)));
  }
  function solid(x,z,l,w,h,name,ridge=h) {
    const pts=rect(x,z,l,w).slice(0,4);
    const col=world.addPolyCollider(pts,Y+h,name);
    if (!name) return col;
    const cx=x+l/2,cz=Z+z+w/2;
    col.binfo={pts,style:'cox',name,F:Y,top:Y+h,ridge:Y+ridge,cx,cz,area:l*w,main:true,gmin:Y-2};
    world.bInfo.push(col.binfo);
    return col;
  }
  function text(label,x,y,z,w,h,angle=-pi/2) {
    const m=new T.Mesh(new T.PlaneGeometry(w,h),inscription(label,w/h));
    m.position.set(x,y,z);m.rotation.y=angle; m.receiveShadow=true; group.add(m);
  }
  // Coordinates on a wall, with positive local depth pointing outside.
  function face(x,z,a) {
    const c=Math.cos(a),s=Math.sin(a);
    function place(m,u,y,d,w,h,l) { box(m,x+c*u+s*d,y,z-s*u+c*d,w,h,l,a); }
    place.geo=(m,g)=>add(m,g.rotateY(a).translate(x,0,z));
    return place;
  }
  function sash(at,u,y,w=1.46,h=2.53,cols=3,rows=5) {
    const mid=y+h/2;
    at(shadow,u,mid,.025,w+.18,h+.22,.085);
    at(pane,u,mid,.079,w,h,.03);
    for (let j=0;j<=cols;j++) at(trim,u+w*(j/cols-.5),mid,.116,j===0||j===cols?.085:.029,h+.08,.06);
    for (let j=0;j<=rows;j++) at(trim,u,y+j*h/rows,.122,w+.1,j===0||j===rows?.085:j===Math.floor(rows/2)?.068:.027,.064);
    at(stone,u,y-.084,.125,w+.38,.146,.33);
    at(brick,u,y+h+.19,.089,w+.33,.29,.18);
    for(let j=-5;j<=5;j++) at(chamfer,u+j*(w+.3)/11,y+h+.19,.185,.014,.28,.012);
  }
  function column(x,z,h,r) {
    box(stone,x,.17,z,r*2.56,.34,r*2.56);
    cyl(stone,x,h/2,z,r,h-.62,r*.84);
    for(const [y,k,t] of [[.4,1.23,.16],[.53,1.1,.1],[h-.48,.96,.09],[h-.3,1.13,.19]])
      cyl(trim,x,y,z,k*r,t);
    box(stone,x,h-.09,z,r*2.39,.18,r*2.39);
    world.addCircleCollider(x,z+Z,r*1.13,Y+h);
  }
  function course(x,z,l,w,eave) {
    for(const [dy,d,h,m] of [[-.36,.07,.16,stone],[-.2,.14,.14,shadow],[-.08,.24,.19,stone],[.065,.43,.095,trim],[.17,.47,.14,stone]])
      box(m,x,eave+dy,z,l+2*d,h,w+2*d);
  }
  function gable(at,y,width,rise,depth) {
    const a=width/2;
    const triangle=new T.Shape([new T.Vector2(-a,y),new T.Vector2(a,y),new T.Vector2(0,y+rise)]);
    at.geo(brick,new T.ExtrudeGeometry(triangle,{depth,bevelEnabled:false}).translate(0,0,-depth));
    for(const s of [-1,1]) {
      const rot=-s*Math.atan2(rise,a),span=Math.hypot(a,rise);
      const slope=(m,h,b,dy,d)=>at.geo(m,new T.BoxGeometry(span+.43,h,b).rotateZ(rot).translate(s*a/2,y+rise/2+dy,d));
      slope(roof,.23,depth+.68,.14,-depth/2);
      slope(trim,.17,.23,.05,.39);
      slope(stone,.23,.36,-.125,.19);
      slope(trim,.09,.14,-.32,.1);
      for (let i=0;i<span/.23;i++) {
        const f=(i+.36)*.23/span;
        at.geo(stone,new T.BoxGeometry(.13,.16,.21).rotateZ(rot).translate(s*a*f,y+rise*(1-f)-.24,.14));
      }
    }
    at(stone,0,y,.2,width+.88,.19,.46);
    at(trim,0,y-.22,.16,width+.5,.12,.32);
  }

  // Fincher's long slate ridge with a row of seven west-facing dormers.
  // Shell around the atrium. Keep a continuous roof for aerial travel.
  for(const sign of [-1,1]) {
    if(sign>0) {
      box(brick,98.5,.84,27.5,21,6.54,13);
      box(brick,98.5,11.76,27.5,21,.48,13);
      for(const x of [88.25,108.75])box(brick,x,7.82,27.5,.5,7.46,13);
      box(brick,98.5,7.82,33.82,21,7.46,.36);
      box(stone,98.5,-.9,27.55,21.2,2.86,13.1);
    } else {
      // The north wing encloses the stairwell.
      box(brick,98.5,10.27,-27.5,21,3.46,13);
      for(const x of [88.25,108.75])box(brick,x,6.32,-27.5,.5,4.58,13);
      box(brick,98.5,6.32,-33.82,21,4.58,.36);
      for(const x of [88.25,108.75]) {
        box(brick,x,1.38,-27.5,.5,5.65,13);
        box(stone,x,-.9,-27.55,.7,2.86,13.1);
      }
      box(brick,98.5,1.38,-33.8,21,5.65,.4);
      box(stone,98.5,-.9,-33.86,21.2,2.86,.48);
    }
    solid(88,sign*27.5-6.5,21,13,4.3);
    solid(88,sign*27.5-6.5,21,13,12).minY=Y+(sign>0?11.3:8.3);
  }
  // East entrances through the study room and the bistro.
  for(const [u,span] of [[0,29.6],[-19.1,3.8],[19.1,3.8]]){
    box(brick,108.72,4.8,u,.56,14.4,span);
    box(stone,108.8,-.9,u,.6,2.86,span);
  }
  for(const sign of [-1,1])box(brick,108.72,7.51,16*sign,.56,8.98,2.4);
  box(brick,88.24,10.27,0,.48,3.46,42);
  box(brick,98.5,11.79,0,21,.42,42);
  course(98.5,0,21,68,12);
  gable(face(98.5,-34,pi),12.1,21,4.65,68);
  solid(88,-34,21,68,12.2,names[0],16.75).minY=Y+11.55;
  for(let k=-113;k<=113;k++) box(trim,87.85,11.71,.295*k,.25,.18,.149);
  const west=face(88,0,-pi/2),east=face(109,0,pi/2);
  for(let j=-8;j<=8;j++) {
    const u=j*3.85;
    sash(west,u,8.84,1.55,2.36);
    for (const y of [1,4.92,8.84]) {
      if(Math.abs(u)>19.6)sash(east,u,y,1.74,2.4);
      if(Math.abs(u)>19.6) sash(west,u,y,1.64,2.41);
    }
  }
  for(let j=-3;j<=3;j++) {
    const z=j*4.44;
    box(cream,92.6,13.56,z,4.61,2.41,1.28);
    box(roof,92.6,14.81,z,4.81,.12,1.57);
    sash(face(90.295,z,-pi/2),0,12.97,.88,1.49,2,3);
  }
  for(const s of [-1,1]) {
    for(const z of [s*19.15,s*31.45]) {
      box(brick,95,14.55,z,3.6,5.7,1.2);
      box(stone,95,17.45,z,3.86,.35,1.46);
    }
    const end=face(98.5,s*34,s<0?pi:0);
    for(const u of [-7.3,-3.65,0,3.65,7.3]) for(const y of [1,4.92,8.84]) sash(end,u,y,1.6,2.34);
  }
  // Open lantern, balustrades, gilded dome and ball finial.
  box(brick,98,16.85,0,4.22,3.94,4.22);
  for(const [h,w,t] of [[18.5,4.54,.26],[18.78,4.87,.27],[19.51,4.45,.18]]) box(stone,98,h,0,w,t,w);
  for(const s of [-1,1]) for(let j=-8;j<=8;j++) {
    for(const [x,z] of [[s*2.09,j*.25],[j*.25,s*2.09]]) cyl(cream,98+x,19.2,z,.067,.69,.071,8);
  }
  for(const [y,r,h,m] of [[19.91,1.98,.69,stone],[20.27,2.11,.16,trim],[24.02,1.77,.26,bronze],
    [24.24,1.87,.21,trim],[24.56,1.62,.44,stone],[24.86,1.69,.11,trim],[25.45,1.42,.2,stone],[25.82,1.21,.63,gold]])
    cyl(m,98,y,0,r,h,r,48);
  for(let i=0;i<8;i++) {
    const a=(i+.5)*pi/4, x=98+1.39*Math.cos(a),z=1.39*Math.sin(a);
    cyl(stone,x,22.11,z,.196,3.8,.157);
    for (const y of [20.49,23.81]) cyl(trim,x,y,z,.245,.23);
  }
  for(let i=0;i<38;i++) cyl(cream,98+1.41*Math.sin(i*pi/19),25.19,1.41*Math.cos(i*pi/19),.054,.55,.05,6);
  add(gold,new T.SphereGeometry(1.21,40,16,0,2*pi,0,pi/2).translate(98,26.11,0));
  cyl(gold,98,27.64,0,.057,.88,.026);
  add(gold,new T.SphereGeometry(.168,16,12).translate(98,27.67,0));

  // A recessed, two-storey glazed pavilion with a room behind the mullions.
  const {glazing}=materials;
  box(cream,85.42,7.86,0,5.48,1.51,25.48);
  for (const s of [-1,1]) box(stone,85.43,3.6,s*12.36,5.41,7.24,.55);
  solid(83,-12.55,5.1,25.1,8.74,names[0]).minY=Y+7.12;
  for(let j=-2;j<=2;j++) {
    const z=4.88*j;
    // Leave the central pair open for the automatic door leaves.
    const bottom=j?0:2.96;
    box(glazing,83.15,3.6+bottom/2,z,.018,7.12-bottom,4.08);
    for(let k=-4;k<=4;k++) {
      const y=!j && Math.abs(k)<3?bottom:0;
      box(trim,83.06,3.59+y/2,z+k*.5,.15,7.19-y,k%2===0?.074:.034);
    }
    for(let k=j?0:5;k<=12;k++) box(trim,83.05,.06+k*.59,z,.17,k%3===0?.092:.038,4.07);
    if(!j) for(const sign of [-1,1]) {
      box(glazing,83.15,1.48,sign*1.78,.018,2.96,.56);
      for(let k=0;k<5;k++) box(trim,83.05,.06+k*.59,sign*1.78,.17,.048,.55);
    }
    for(const side of [-1,1]) box(cream,83.035,3.62,z+side*2.06,1.04,7.29,.15);
    if(j!==2) {
      const u=z+2.44;
      box(stone,83.14,3.58,u,1.34,7.16,.84);
      for (const h of [.25,6.99]) box(cream,83.12,h,u,1.57,.37,1.02);
      for (let k=1;k<=8;k++) box(chamfer,82.465,k*.79,u,.02,.015,.85);
    }
    if(j) for(const side of [-1,1]) box(bronze,82.923,1.29,z+side*.14,.073,.61,.047);
  }
  course(85.11,0,5.69,25.8,8.63);
  box(stone,82.4,7.98,0,.64,1.02,25.5);
  text('JOSEPH WYLIE FINCHER MEMORIAL BUILDING',82.062,7.94,0,11.36,.48);
  for (const s of [-1,1]) {
    const z=s*16.25;
    box(brick,86.5,3.62,z,5.05,10,7.15);
    solid(84,z-3.575,4,7.15,8.8,names[0]);
    course(86.5,z,5,7.2,8.64);
    box(stone,83.85,7.98,z,.45,.9,7.11);
    if (s<0) text('KIM AND WILLIAM C. SHADDOCK HALL',83.61,7.94,z,6.14,.32);
    const portal=face(83.99,z,-pi/2);
    portal(stone,0,2.49,.17,4.15,4.98,.41);
    portal(pane,0,2.65,.39,3.34,4.15,.05);
    for(const u of [-1.63,0,1.63]) portal(trim,u,2.38,.46,.13,4.7,.16);
    for(const y of [.16,3.42,4.75]) portal(trim,0,y,.48,3.42,.16,.17);
    portal.geo(pane,new T.CircleGeometry(1.88,32,0,pi).translate(0,4.8,.28));
    portal.geo(stone,new T.RingGeometry(1.88,2.19,32,1,0,pi).translate(0,4.8,.32));
    for(let k=-3;k<=3;k++) {
      const q=Math.sqrt(1.88**2-(k*.46)**2);
      portal(trim,k*.46,4.8+q/2,.34,.054,q,.1);
    }
    portal(trim,0,5.63,.34,3.34,.063,.11);
    // Fanlight, door stiles, kick plates and paired pulls.
    for (const dx of [-1.21,-.81,-.41,.41,.81,1.21]) portal(trim,dx,4.05,.46,.049,1.17,.1);
    for (const dx of [-1.22,-.81,-.4,.4,.81,1.22]) portal(trim,dx,1.96,.46,.046,2.83,.1);
    for (const y of [1.26,2.02,2.72]) portal(trim,0,y,.46,3.3,.05,.1);
    portal(bronze,0,.35,.47,3.34,.37,.12);
    for(const dx of [-.16,.16]) portal(gold,dx,1.36,.58,.046,.61,.19);
    portal(stone,0,7.02,.34,.38,.62,.38);
  }
  const voussoirs=['#914934','#703926','#99533b','#743b31'].map(color=>new T.MeshStandardMaterial({color,roughness:.87}));
  function opening(arc,u,radius,depth) {
    const r=radius,spring=3.16;
    const span=new T.Shape();
    span.moveTo(-r,5.27);span.lineTo(-r,spring);
    span.absarc(0,spring,r,pi,0,true);span.lineTo(r,5.27);span.closePath();
    arc.geo(brick,new T.ExtrudeGeometry(span,{depth,bevelEnabled:false,curveSegments:22}).translate(u,0,.09-depth));
    arc.geo(chamfer,new T.RingGeometry(r,r+.415,64,1,0,pi).translate(u,spring,.116));
    for (const [inner,outer,n] of [[r,r+.189,53],[r+.203,r+.414,59]]) {
      for(let i=0;i<n;i++) {
        const wedge=new T.RingGeometry(inner,outer,3,1,i*pi/n,pi/n-.0058);
        arc.geo(voussoirs[(i*7+Math.floor(i/3))%4],wedge.translate(u,spring,.137));
      }
    }
    const key=new T.Shape([new T.Vector2(-.109,spring+r-.06),new T.Vector2(.109,spring+r-.06),
      new T.Vector2(.155,spring+r+.62),new T.Vector2(-.155,spring+r+.62)]);
    arc.geo(stone,new T.ExtrudeGeometry(key,{depth:.242,bevelEnabled:false}).translate(u,0,.016));
  }
  // Paired arcades. The spandrels have actual openings, including the
  // soffit and the return into the covered walk.
  for (const s of [-1,1]) {
    const name=names[s<0?1:2], a=s<0?0:pi;
    const z=19.65*s;
    box(brick,54.5,3.86,s*32.34,43,11.92,25.38);
    solid(33,z-(s<0?25.38:0),43,25.38,9.86,name,13.7);
    box(stone,54.5,-.62,s*32.34,43.2,2.46,25.55);
    course(54.5,s*32.34,43,25.38,9.78);
    // The long ridge runs parallel to the quadrangle. The little roofs
    // over the sash windows emerge from the pitch facing the lawn.
    gable(face(33,s*32.34,-pi/2),9.88,25.38,5.04,43);
    for(const x of [41.7,45.54,49.38,53.22,57.06,60.9,64.74,68.58,72.42]) {
      box(cream,x,11.34,s*23.86,1.62,2.22,5.92);
      box(roof,x,12.49,s*23.86,1.9,.13,6.16);
      sash(face(x,s*20.9,a),0,10.62,1.12,1.51,2,3);
    }
    const wing=face(54.5,z,a),outside=face(54.5,s*45.03,a+pi);
    for (let i=-5;i<=5;i++) {
      for (const y of [1.25,5.8]) {
        if (Math.abs(i*3.78+s*6)>4.55) sash(wing,i*3.78,y,1.62,2.55);
        sash(outside,i*3.78,y);
      }
    }
    for (const x of [33,76]) {
      const street=face(x,s*32.34,x===33?-pi/2:pi/2);
      for(let i=-3;i<=3;i++) for(const y of [1.25,5.8]) sash(street,i*3.53,y);
    }
    // The narrow connector ties the wings back to Fincher Hall.
    box(brick,82,3.94,s*31.4,12.1,11.88,21.9);
    solid(76,s*31.4-10.95,12,21.9,9.87,name,12.83);
    gable(face(82,s*20.45,a),9.76,12,3.05,21.9);
    course(82,s*31.4,12,21.9,9.68);
    for(const k of [-1,0,1]) for(const y of [1.26,5.74]) {
      sash(face(82,s*20.45,a),k*3.6,y);
      sash(face(82,s*42.35,a+pi),k*3.6,y);
    }
    // Deep stacks set back from the inner eaves, with weathering
    // courses, limestone copings and a dark flue on top.
    function stack(x,z,w,l,top) {
      const base=10;
      box(brick,x,(base+top)/2,z,w,top-base,l);
      box(brick,x,top-.29,z,w+.11,.21,l+.11);
      box(stone,x,top,z,w+.21,.35,l+.21);
      box(shadow,x,top+.2,z,w-.28,.05,l-.28);
    }
    for(const x of [46,64]) stack(x,s*27.05,1.48,2.61,15.85);
    for(const x of [39.7,74.3]) stack(x,s*22.53,1.34,2.46,14.25);
    stack(26.56,s*23.97,1.29,3.52,18.14);
    stack(25.83,s*29.67,1.27,2.95,17.26);
    // Raised western bay under the short secondary roof behind the pediment.
    box(brick,27.05,12.56,s*25.27,4.48,1.39,11.87);
    course(27.05,s*25.27,4.48,11.87,13.26);
    gable(face(24.81,s*25.27,-pi/2),13.39,11.87,2.38,5.7);
    const arc=face(32,s*15.42,a);
    for (let i=-40;i<=40;i++) arc(trim,i*.184,11.47,.215,.091,.17,.16);
    // The end pavilion projects beyond the old campus footprint. The
    // return carries the upper hall over an open, barrel-vaulted gallery.
    box(brick,32,8.56,s*23.31,15,6.62,15.78);
    box(brick,28.75,1.63,s*25.48,8.5,7.28,11.44);
    box(stone,28.75,-.48,s*25.48,8.64,2.05,11.62);
    solid(24.5,s*25.48-5.72,8.5,11.44,11.87,name,16.92);
    course(32,s*23.31,15,15.78,11.73);
    gable(arc,11.87,15,5.05,15.78);
    const endWall=face(24.5,s*23.31,-pi/2);
    const sideOpening=-s*5.22;
    opening(endWall,sideOpening,1.67,.87);
    sash(endWall,sideOpening,7.23,1.6,2.87);
    for (const t of [-1,0,1]) {
      const u=s*(2.1+3.65*t);
      sash(endWall,u,1.14,1.53,3.23);
      sash(endWall,u,7.23,1.54,2.87);
    }
    endWall(stone,-s*3.21,3.16,.086,.81,.14,.18);
    endWall(stone,-s*3.21,2.37,.076,.45,.64,.12);
    endWall(bronze,-s*3.21,2.37,.151,.32,.43,.05);
    for(const h of [2.29,2.38,2.47]) endWall(cream,-s*3.21,h,.182,.22,.015,.01);
    // Corner conductor heads, vertical downpipes and wall straps.
    for(const w of [20.38,30.92]) {
      const z=s*w;
      cyl(bronze,24.32,5.66,z,.068,11.36);
      box(bronze,24.32,11.12,z,.31,.46,.32);
      box(shadow,24.31,11.31,z,.35,.09,.37);
      for(const y of [.59,3.16,6.24,9.65]) box(bronze,24.38,y,z,.23,.055,.23);
      beam(bronze,[24.32,.48,z],[24.07,.14,z],.07);
    }
    for(const x of [26.8,30.8]) {
      sash(face(x,s*19.76,a),0,1.18,1.81,3.02);
      for (const y of [1.14,7.33]) sash(face(x,s*31.2,a+pi),0,y,1.71,3.11);
    }
    for(const u of [-7.075,-2.36,2.36,7.075]) {
      const x=32+u;
      box(brick,x,2.81,s*15.92,.85,5.64,1.06);
      box(stone,x,.27,s*15.92,1.05,.57,1.21);
      box(stone,x,3.15,s*15.92,.99,.14,1.24);
      solid(x-.5,s*15.92-.6,1,1.2,5.6);
    }
    for (const u of [-4.72,0,4.72]) {
      opening(arc,u,1.94,1.07);
      sash(arc,u,7.06,1.73,2.94);
      const x=32-s*u;
      cyl(bronze,x,4.85,s*17.8,.055,1.04);
      cyl(bronze,x,4.31,s*17.8,.56,.14);
      add(lamp,new T.SphereGeometry(.52,20,8,0,2*pi,pi/2,pi/2).scale(1,.51,1).translate(x,4.28,s*17.8));
    }
    // Curved limestone porch around the two-storey entry recess.
    const px=60.5, radius=4.63;
    const semi=(m,y,r,h)=>add(m,new T.CylinderGeometry(r,r,h,64,1,false,a-pi/2,pi).translate(px,y,z));
    for(const [m,y,r,h] of [[trim,7.64,5.02,.18],[stone,8.3,5.04,1.16],[chamfer,8.9,5.13,.095],
      [stone,9.06,5.21,.24],[trim,9.23,5.32,.12],[roof,9.31,5.03,.09]]) semi(m,y,r,h);
    for (let i=0;i<6;i++) {
      const theta=a+(i-2.5)*.535;
      column(px+radius*Math.sin(theta),z+radius*Math.cos(theta),7.56,.345);
    }
    const title=s<0?'THE CARY M. MAGUIRE BUILDING':'THE TRAMMELL CROW BUILDING';
    const plaque=new T.Mesh(new T.CylinderGeometry(5.07,5.07,.61,64,1,true,a-1.34,2.68),inscription(title,22));
    plaque.position.set(px,8.29,z);group.add(plaque);
    for(let i=0;i<=64;i++) {
      const theta=a+(i-32)*.047;
      box(trim,px+5.125*Math.sin(theta),8.87,z+5.125*Math.cos(theta),.12,.14,.15,theta);
    }
    const entry=face(px,z,a);
    entry(stone,0,3.8,.17,7.3,7.64,.47);
    entry(trim,0,3.56,.47,3.89,.18,.37);
    // A shallow segmental pediment springing from the door surround.
    const arch=new T.Shape();
    arch.moveTo(-1.82,3.66);arch.quadraticCurveTo(0,5.19,1.82,3.66);arch.closePath();
    entry.geo(cream,new T.ExtrudeGeometry(arch,{depth:.18,bevelEnabled:false}).translate(0,0,.38));
    for(let i=-20;i<20;i++) {
      const u=(i+.5)*1.82/20, y=4.425-.765*(u/1.82)**2;
      const slope=-1.53*u/(1.82*1.82);
      entry.geo(trim,new T.BoxGeometry(.097*Math.hypot(1,slope),.143,.34).rotateZ(Math.atan(slope)).translate(u,y,.602));
    }
    for (const u of [-1.5,1.5]) entry(trim,u,1.72,.49,.216,3.48,.312);
    entry(shadow,0,1.73,.426,2.88,3.46,.073);
    entry(trim,0,1.69,.488,2.74,3.38,.087);
    entry(pane,0,2.99,.543,2.47,.47,.044);
    for(const u of [-.66,.66]) {
      for (const y of [1.11,2.16]) {
        entry(cream,u,y,.552,1.14,.86,.085);
        entry(pane,u,y,.602,.99,.704,.034);
        entry(trim,u,y,.63,.038,.715,.05);
        entry(trim,u,y,.63,1,.04,.05);
      }
      entry(bronze,u,.242,.56,1.145,.26,.059);
      entry(bronze,u*.22,1.26,.71,.043,.55,.043);
      for(const y of [1.01,1.51]) entry(bronze,u*.22,y,.63,.042,.043,.206);
    }
    for(let i=-4;i<=4;i++) for(const k of [-1,1]) {
      entry.geo(trim,new T.BoxGeometry(.017,.63,.032).rotateZ(k*.7).translate(i*.258,2.99,.582));
    }
    for(const [u,y,h] of [[-2.62,4.83,2.25],[0,4.83,2.25],[2.62,4.83,2.25],
      [-2.62,.79,2.14],[2.62,.79,2.14]]) {
      entry(shadow,u,y+h/2,.425,1.39,h+.22,.06);
      entry(pane,u,y+h/2,.477,1.23,h,.04);
      for(let i=-2;i<=2;i++) entry(trim,u+i*.31,y+h/2,.532,Math.abs(i)===2?.094:.027,h+.12,.118);
      for(let i=0;i<=6;i++) entry(trim,u,y+i*h/6,.537,1.3,i%3?.025:.083,.13);
      entry(stone,u,y-.1,.53,1.53,.157,.39);
    }
    solid(px-3.65,s*19.25-.48,7.3,.96,7.55);
  }
  const locations=[[86,0],[60.5,-12],[60.5,12]];
  world.cox.halls.forEach(({p,n},i)=>{
    const pts=[];
    for(let j=0;j<p.length;j+=2) pts.push([p[j],p[j+1]]);
    const xs=pts.map(t=>t[0]),zs=pts.map(t=>t[1]);
    const [x,z]=locations[i];
    world.named.push({name:n,pts,minx:Math.min(...xs),maxx:Math.max(...xs),minz:Math.min(...zs),maxz:Math.max(...zs),
      floor:Y,h:Y+(i?10:12),arrival:i?[x,Z+z,i===1?pi:0]:[77,Z,pi/2]});
  });
  buildCourt({world,group,Y,Z,box,cyl,beam,solid,add,text,materials});
  buildCommons({world,group,Y,Z,solid,materials});
  for(const [m,geos] of batches) {
    const geometry=mergeGeometries(geos.map(g=>g.index?g.toNonIndexed():g));
    const mesh=new T.Mesh(geometry,m);
    mesh.receiveShadow=true;
    mesh.userData.staticTile=true;
    mesh.castShadow=m!==lamp && m!==pane && m!==glazing;
    group.add(mesh);
  }
  batches.clear();
}
