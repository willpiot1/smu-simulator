import * as THREE from 'three';
import { mergeParts } from './mergeParts.js';
import { terrainHeight } from './terrain.js';
import { hedgeMaterial, leafyBorder } from './planting.js';
import { rng } from './world.js';

// Metres across (u) and out from (d) the southwest face of the rotunda.
export const front = (u,d) => [333+(u-d)*Math.SQRT1_2,698+(u+d)*Math.SQRT1_2];
const swing = u => 27.5 + .0126*(u-8)**2;
const path = (w,points) => ({t:'foot',w,rec:true,p:points.flat()});
export const stairs = { left:-6.1, right:4.16 };

export function forecourtPaths() {
  // Tie the brick arc and both stair approaches into the mapped footways.
  const arc = [[274.4,715.8],[281.3,711.7],[287.2,710.3]];
  for (let u=-22;u<=20;u+=2) arc.push(front(u,swing(u)));
  arc.push([327.8,735.3]);
  return [
    {...path(8.6,arc),pavers:true},
    path(5.5,[front(stairs.left,15.75),front(stairs.left,18.4),front(-13,swing(-13)-1.4),front(-14,swing(-14))]),
    path(5.5,[front(stairs.right,15.75),front(stairs.right,18.4),front(4,swing(4))]),
    path(3.1,[front(-7.8,17.5),front(stairs.left,18.4),front(stairs.right,18.4),front(6.8,17.5)]),
    path(3.2,[front(16,swing(16)),front(18,19),[350,725]]),
    path(4.4,[[309.6,731.8],front(8,swing(8))]),
    path(4.8,[front(10,30),front(13.5,32.4)]),
    // Rack court has a clear aisle down the middle.
    path(9.6,[front(-26,21.2),front(-26,35.2)]),
    path(5.8,[front(-19,25.3),front(-19,33.7)]),
    path(4.5,[front(-26,29.6),front(-22,swing(-22))]),
    path(3.2,[front(-22,26),front(-19,26.8),front(-14,swing(-14))]),
  ];
}

export function buildForecourt(world,group) {
  const R=rng(77), yaw=-Math.PI/4, v=(u,d,y) => {
    const [x,z]=front(u,d);
    return new THREE.Vector3(x,y,z);
  };
  const foot=(u,d) => world.groundHeight(...front(u,d));
  const standard=(color,metalness=.05,roughness=.68)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
  const steel=standard(0x243039,.5,.44), rubber=standard(0x17151c), silver=standard(0xb9b9b1,.66,.25);
  const parts=new Map();
  function add(m,g) {
    if(!parts.has(m)) parts.set(m,[]);
    parts.get(m).push(g);
  }
  function pipe(m,a,b,r,segments=6) {
    const delta=b.clone().sub(a);
    const g=new THREE.CylinderGeometry(r,r,delta.length(),segments);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
    add(m,g.translate(...a.clone().lerp(b,.5).toArray()));
  }
  const instances=(g,m,matrices) => {
    const mesh=new THREE.InstancedMesh(g,m,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    mesh.receiveShadow=mesh.castShadow=true;
    group.add(mesh);
    return mesh;
  };
  // Paired banks of loop racks. Narrow steel tubing, reflector strips,
  // crossed spokes and chain rings still read when the player walks up.
  const colors=[0x17c9ec,0xd52440,0x1ab7af,0xefe2cf,0x2f8fc5,0x1b3348];
  const bikes=[],paints=[];
  const contacts=world.dedman.bikeContacts=[];
  for (const d of [22.9,29.2]) {
    for(let j=0;j<9;j++) {
      const u=-29.42+j*.855, y=foot(u,d);
      const angle=.68, du=Math.sin(angle), dd=Math.cos(angle);
      const rack=(t,h)=>v(u+du*t,d+dd*t,y+h);
      const points=[rack(-.33,-.02)];
      for(let i=0;i<=12;i++){
        const theta=i*Math.PI/12;
        points.push(rack(-.33*Math.cos(theta),.55+.33*Math.sin(theta)));
      }
      points.push(rack(.33,-.02));
      add(steel,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.031,7));
      for (const side of [-1,1]) {
        const p=rack(side*.33,.018);
        add(steel,new THREE.CylinderGeometry(.095,.095,.045,10).translate(...p.toArray()));
      }
      if((j+(d>25?2:0))%4===0 || j===7) continue;
      const side=R()<.48?-1:1;
      const bu=u+.16*dd+side*.11*du, bd=d-.16*du+side*.11*dd;
      const p=v(bu,bd,foot(bu,bd)+.01);
      const heading=yaw+angle+(side<0?Math.PI:0)+R()*.2-.1;
      const lean=side*(.075+R()*.068);
      bikes.push(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,heading,lean,'YXZ')).setPosition(p));
      contacts.push({p,heading});
      paints.push(new THREE.Color(colors[Math.floor(R()*colors.length)]));
    }
    world.addPolyCollider([front(-29.85,d-1.05),front(-22,d-1.05),front(-22,d+1.05),front(-29.85,d+1.05)],foot(-26,d)+1.02);
  }
  // Build one low-poly bicycle in its own local coordinates, then instance
  // each material. These parked bikes don't need the rider's animated rig.
  const paint=standard(0xffffff,.32,.34);
  function bicycle() {
    const pos=(y,z,x=0)=>new THREE.Vector3(x,y,z);
    const tube=(m,p,q,r)=>pipe(m,pos(...p),pos(...q),r);
    for(const z of [-.54,.54]) {
      const ring=(m,r,t)=>add(m,new THREE.TorusGeometry(r,t,6,32).rotateY(Math.PI/2).translate(0,.347,z));
      ring(rubber,.324,.025);
      ring(silver,.296,.01);
      for(let j=0;j<14;j++) {
        const a=j*Math.PI/7;
        tube(silver,[.347,z,j%2?.025:-.025],[.347+.295*Math.sin(a),z+.295*Math.cos(a)],.0027);
      }
    }
    const pedal=[.29,-.08],saddle=[.765,-.208],bar=[.72,.35];
    for(const [a,b] of [[pedal,saddle],[saddle,bar],[bar,pedal],[bar,[.62,.38]]]) tube(paint,a,b,.033);
    for(const s of [-1,1]) {
      const back=[.347,-.54,s*.048];
      tube(paint,saddle,back,.013);tube(paint,pedal,back,.013);
      tube(paint,[.63,.38,s*.037],[.347,.54,s*.046],.014);
      tube(steel,[.29,-.08,s*.07],[.29+s*.152,-.08,s*.07],.013);
      tube(rubber,[.29+s*.152,-.08,s*.07],[.29+s*.152,-.08,s*.17],.023);
      tube(silver,[.968,.35],[1,.258,s*.28],.014);
      tube(rubber,[1,.258,s*.28],[1,.258,s*.38],.021);
      tube(steel,[.29+s*.086,-.08,.05],[.347+s*.04,-.54,.05],.007);
    }
    add(silver,new THREE.TorusGeometry(.086,.009,5,18).rotateY(Math.PI/2).translate(.05,.29,-.08));
    add(rubber,new THREE.SphereGeometry(1,12,6).scale(.105,.036,.157).translate(0,.929,-.259));
    tube(silver,saddle,[.914,-.259],.017);
    tube(silver,bar,[.977,.31],.018);
  }
  const racks=parts.get(steel);
  parts.clear();
  bicycle();
  const batch = list => mergeParts(list);
  for(const [m,geos] of parts) {
    const mesh=instances(batch(geos),m,bikes);
    if(m===paint) paints.forEach((c,i)=>mesh.setColorAt(i,c));
  }
  parts.clear();
  parts.set(steel,racks);

  // Direction boards on the grass edge, facing the brick promenade.
  const sign=document.createElement('canvas'); sign.width=384;sign.height=512;
  const ctx=sign.getContext('2d');
  ctx.fillStyle='#172d46'; ctx.fillRect(0,0,384,512);
  ctx.fillStyle='#ad2643';ctx.fillRect(0,0,384,96);
  ctx.fillStyle='white';ctx.textAlign='center';ctx.font='bold 65px Georgia';ctx.fillText('SMU',192,71);
  ctx.font='bold 67px sans-serif';ctx.fillText('DEDMAN',192,214);
  ctx.font='bold 51px sans-serif';ctx.fillText('CENTER',192,277);
  ctx.font='bold 154px sans-serif';ctx.fillText('↑',192,437);
  const map=new THREE.CanvasTexture(sign);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const signMat=new THREE.MeshStandardMaterial({map});
  for (const u of [-4.9,-1.9,1.03]) {
    const d=swing(u)-4.15, y=foot(u,d), p=v(u,d,y);
    for(const side of [-1,1]) {
      const g=new THREE.BoxGeometry(.62,.79,.058).rotateX(-side*.27).translate(0,.556,side*.142).rotateY(yaw);
      add(steel,g.translate(...p.toArray()));
      for(const dx of [-.278,.278]) pipe(steel,v(u+dx,d+side*.305,y-.04),v(u+dx,d,y+.98),.026);
    }
    const face=new THREE.PlaneGeometry(.54,.7).rotateX(-.27).translate(0,.566,.182).rotateY(yaw);
    const panel=new THREE.Mesh(face,signMat);panel.position.copy(p);panel.receiveShadow=true;group.add(panel);
    world.addCircleCollider(p.x,p.z,.36,y+.98);
  }
  for (const [m,geos] of parts) {
    const mesh=new THREE.Mesh(batch(geos),m);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }

  // Mixed-height mass planting. Break up the edges of the hedges with
  // lighter foliage, and vary the density through each planting bed.
  const foliage=[], tint=[];
  function bush(x,y,z,w,h,d,color) {
    foliage.push(new THREE.Matrix4().makeRotationY((x+z)*9).scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z));
    tint.push(new THREE.Color(color).multiplyScalar(.67+R()*.48));
  }
  function border(u0,d0,u1,d1,w,h,color) {
    const n=Math.ceil(Math.hypot(u1-u0,d1-d0)/.26);
    for(let i=0;i<n;i++) {
      const t=i/n, u=u0+(u1-u0)*t+(R()-.5)*w, d=d0+(d1-d0)*t+(R()-.5)*w;
      const [x,z]=front(u,d), y=terrainHeight(x,z);
      if (world.onPavement(x,z,.3)) continue;
      const r=w*(.33+.32*R()), b=h*(.53+.63*R());
      bush(x,y+b*.22,z,r*1.35,b*.71,r*1.29,color);
      if (i%2===0) bush(x+.32,y+b*.18,z+.34,r*.92,b*.51,r*.88,0x9bbf69);
      if(i%3===0) world.addCircleCollider(x,z,r*.59,y+b*.91);
    }
  }
  border(-35,16.9,-12,13.8,1.6,1.22,0xbcda86);
  border(-22,22,-10.95,15,1.45,1.25,0xb1c277);
  border(-20.7,24.35,-13,19.6,1.36,.8,0xf3d482);
  border(-21.9,23.5,-12,16.9,1.46,1.14,0xf1c589);
  border(10,16.8,14.75,24.6,1.88,1.21,0xcebf83);
  border(13.8,17.1,20.2,14.5,1.32,.95,0xc5e798);
  for(let u=-23;u<=18;u+=.37) {
    const d=swing(u)+5.7+R()*.9,[x,z]=front(u,d);
    if(world.onPavement(x,z,.84)) continue;
    bush(x,terrainHeight(x,z)+.24,z,1.18,.49+.43*R(),1.25,0xbddf81);
  }
  // The median slopes down with the treads. Keep the sightline to the
  // doors over the glossy bronze-green crowns.
  for(let j=0;j<155;j++) {
    const u=-3.1+R()*4.03,d=13+R()*3.07;
    const [x,z]=front(u,d);
    bush(x,-9.18-.329*(d-13),z,.36,.21+R()*.28,.345,j%3===0?0xffaa41:0xfcee47);
  }
  // A scatter of golden flower heads peeks through the groundcover.
  const bloom=new THREE.SphereGeometry(1,6,3).scale(.035,.023,.035);
  const petals=[];
  for(let i=0;i<960;i++) {
    const u=-3.1+R()*4.1,d=13.04+R()*3.09;
    const p=v(u,d,-8.79-.329*(d-13)+.16*R());
    petals.push(new THREE.Matrix4().makeTranslation(p.x,p.y,p.z));
  }
  instances(bloom,standard(0xffcb24),petals).castShadow=false;
  const shrubs=instances(new THREE.IcosahedronGeometry(1,1),hedgeMaterial(),foliage);
  tint.forEach((c,i)=>shrubs.setColorAt(i,c));
  leafyBorder(group,foliage,tint);
}

// Local foot traffic stays in its lane between the rails before merging
// with the main walk. Use distance along the circuit for even spacing.
export function recCircuits() {
  const across = Array.from({length:10}, (_,i)=>4-2*i);
  const turns = [
    [-14,29.9],[-7.4,18.7],[-7.25,16.5],[-7.25,12.35],[-6,10.9],[-3.45,9.4],
    [-1.22,7.62],[-.86,4.58],[.1,3.73],[1.1,4.65],[1.45,7.53],[2.94,10.96],
    [3.05,13],[3.05,16.26],[3.67,19.39],[4.05,25.1],
    ...across.map(u=>[u,swing(u)-.72])
  ];
  const reverse = turns.map(([u,d],i)=>{
    if (i>=16) return [u,d+1.78];
    if (i<4) return [u+2.24,d];
    if (i===4) return [-5,11.61]; // turn before the centre handrail
    if (i>10) return [u+2.34,d];
    return [u,d+2.08];
  }).reverse();
  const outer = [
    ...Array.from({length:19},(_,i)=>[16-i*2,swing(16-i*2)-2.3]),
    [-21,33.5],[-21.8,35.4],
    ...Array.from({length:19},(_,i)=>[-20+i*2,swing(-20+i*2)+2.33]),
    [17.5,29.4],[17.8,27.7],
  ];
  return [turns,reverse,outer].map(path=>path.map(([u,d])=>front(u,d)));
}
