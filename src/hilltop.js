// Dallas Hall to Bishop Boulevard. Coordinates are metres in the campus
// survey, +z south. The path axis bends slightly at each end of the Quad.
import * as T from 'three';
import * as K from './classical.js';
import { terrainHeight } from './terrain.js';
import { hedge, mulchMaterial } from './planting.js';

function add(group, parts, material, shadow = true) {
  const mesh = new T.Mesh(K.merge(parts),material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// The aerial detector splits overlapping crowns and misses trees in deep
// shade. Trace the inner rows and the gaps at the spoke paths separately.
// Keep lidar heights where the canopy and trunk appear in the same place.
export function hilltopTrees(landmarks, list) {
  const w = landmarks.world;
  for (let i=list.length-1; i>=0; --i) {
    const [x,z] = list[i];
    if ((z>63 && z<225 && Math.abs(x+18)<39) ||
        (z>=225 && z<276 && x>-49 && x<7) ||
        (z>=276 && z<413 && Math.abs(x-landmarks.boulevardXAt(z))<12)) list.splice(i,1);
  }
  const rows = [
    // Edges of the long lawns, broken at the crossing to McFarlin and Fondren.
    [-47,73,6.2],[-48,85,7.8],[-49,101,7.2],[-48,114,7.4],[-49,126,6.5],
    [-49,144,7.1],[-50,156,6.5],[-48,169,7.7],[-50,187,8.2],[-50,199,9],[-51,214,9],
    [9,73,8.1],[9,85,7.9],[9,99,6.8],[8,111,7.5],[8,125,7.9],
    [7,147,7.6],[7,160,7.8],[6,172,7.3],[5,190,8.1],[4,204,9],[4,219,8.6],
    // Paired stands around the Centennial walk and the north drive.
    [-36,192,7.4],[-36,206,8.5],[-37,217,8.6],[-39,228,8.8],
    [-3,194,7.7],[-3,211,8.4],[-3,224,8.2],[-1,232,7.8],
    [-46,262,6.2],[-34,263,6.4],[-14,263,5.8],[-4,264,6.2],[4,260,7.6]
  ];
  // North median: the two lines of oaks are inside the kerbs, not
  // centred on either one-way lane. Leave the tip and crosswalks open.
  for (const [z,west,east] of [[293,6.5,7],[307,7.2,6.5],[321,7,8.5],[337,6.6,7.5],
    [351,6.5,7.1],[365,6.8,6.9],[378,7.4,7.7],[391,7.2,7.2],[404,6.5,7.3]]) {
    const x = landmarks.boulevardXAt(z);
    rows.push([x-7.7,z,west],[x+7.35,z+1.25,east]);
  }
  const wells = [], surveyed = w.data.trees;
  for (const [x,z,r] of rows) {
    if (list.some(([a,b]) => Math.abs(x-a)<4 && Math.abs(b-z)<4)) continue;
    let h = 0;
    if (w.data.treeFormat==='x,z,r,h') {
      for (let i=0; i<surveyed.length; i+=4) {
        if (Math.abs(surveyed[i]-x)<4 && Math.abs(surveyed[i+1]-z)<5) h = Math.max(h,surveyed[i+3]);
      }
    }
    // Clear the diagonal walks even when their centre crosses a tree row.
    search: for (const u of [x,x-2.6,x+2.6]) for (const d of [0,-1,1,-2,2,-3,3,-4,4]) {
      if (w.onPavement(u,z+d,.72) || w.solidAt(u,terrainHeight(u,z+d)+1,z+d)) continue;
      const radius = r*(1+.086*Math.sin(x*1.22+z));
      list.push([u,z+d,radius,Math.max(h,4.5+radius*1.05+1.36*Math.sin(z*.354-x))]);
      if (z>224 && z<276) {
        const ring = new T.CircleGeometry(1.59,32).rotateX(-Math.PI/2).translate(u,0,z+d);
        const a = ring.attributes.position;
        for(let i=0; i<a.count; i++) a.setY(i,terrainHeight(a.getX(i),a.getZ(i))+.058);
        wells.push(ring);
      }
      break search;
    }
  }
  if (wells.length) add(landmarks.group,wells,mulchMaterial(),false);
}

export function flagCourt(site, p, y, plants) {
  const stone = [], bronze = [], plant = [], limestone = K.stone('#d7cbb8');
  const turn = (l,steps=64) => K.lathe(l,steps).translate(p.x,y,p.z);
  stone.push(turn([[1.74,-.67],[1.74,.21],[1.69,.25],[1.36,.25],[1.36,.39],[1.31,.43],
    [.98,.43],[.98,.5],[.87,.55],[.8,.62],[.76,.97],[.85,1.01],[.85,1.12],[.8,1.16],[.35,1.16]]));
  bronze.push(turn([[.52,1.14],[.52,1.22],[.44,1.24],[.36,1.33],[.31,1.43],[.3,1.71],[.26,1.76],[.16,1.76]]));
  site.world.addCircleCollider(p.x,p.z,.91,y+1.86);
  site.world.addHeightPatch(p.x-1.74,p.x+1.74,p.z-1.74,p.z+1.74,(x,z) => {
    const r = Math.hypot(x-p.x,z-p.z);
    return r<1.36 ? y+.43 : r<1.74 ? y+.25 : null;
  });
  // Two D-shaped grass panels and their continuous cast-stone kerbs.
  // At grade the grass is part of the plaza material, sharing its shadows.
  const grade = (geo,h) => {
    const a = geo.attributes.position;
    for(let i=0; i<a.count; i++) a.setY(i,a.getY(i)+terrainHeight(a.getX(i),a.getZ(i))+h);
    geo.computeVertexNormals();
    return geo;
  };
  for (const side of [-1,1]) {
    const path = [[p.x+side*3.25,p.z-4.1]];
    for (let i=0; i<=32; i++) {
      const a = i*Math.PI/32;
      path.push([p.x+side*(6.1+4.1*Math.sin(a)),p.z-4.1*Math.cos(a)]);
    }
    path.push([p.x+side*3.25,p.z+4.1]);
    for (let i=1; i<=7; i++) path.push([p.x+side*3.25,p.z+4.1-i*1.025]);
    if (side===1) path.reverse();
    stone.push(grade(K.moulding([[-.13,-.18],[-.13,.11],[-.1,.14],[.1,.14],[.13,.11],[.13,-.18]].reverse(),path,true),0));
    for (const dz of [-2.37,2.37]) {
      const x=p.x+side*3.81,z=p.z+dz;
      bronze.push(new T.CylinderGeometry(.197,.21,.09,20).translate(x,terrainHeight(x,z)+.042,z));
    }
  }
  // Inlaid circular paving and a low, round-ended planting bed on the
  // approach. There is a clear path on each side.
  const cx = -19.45, cz = 210.3;
  for(const [r,w] of [[4.51,.47],[1.32,.18]]) {
    stone.push(grade(new T.RingGeometry(r-w,r+w,64,2).rotateX(-Math.PI/2).translate(cx,0,cz),.049));
  }
  for (const r of [3.88,5.14,1.61]) {
    bronze.push(grade(new T.RingGeometry(r-.036,r+.036,64).rotateX(-Math.PI/2).translate(cx,0,cz),.051));
  }
  const x=-19.62, z=219.1, base=terrainHeight(x,z);
  const oval = [];
  for (const s of [1,-1]) for (let i=0; i<=16; i++) {
    const a = i*Math.PI/16;
    oval.push([x+s*(3.04+1.55*Math.sin(a)),z-s*1.55*Math.cos(a)]);
  }
  stone.push(K.moulding([[-.12,-.48],[-.12,.19],[-.08,.23],[.08,.23],[.12,.19],[.12,-.48]].reverse(),oval,true).translate(0,base,0));
  plant.push(K.box(6.08,.4,3.1,x,base-.04,z));
  for (const side of [-1,1]) plant.push(new T.CylinderGeometry(1.55,1.55,.4,32).translate(x+side*3.04,base-.04,z));
  const shrubs = hedge(.97,.46,7.15);
  shrubs.position.set(x,base+.14,z);
  site.group.add(shrubs);
  for (let i=-20; i<=20; i++) for(let k=-6; k<=6; k++) {
    if (Math.hypot(Math.max(0,Math.abs(i*.21)-3.04),k*.21)>1.34 || Math.abs(k)<=2 && Math.abs(i)<17) continue;
    plants.push([x+i*.21+.046*Math.sin(k*13+i),base+.155,z+k*.21+.05*Math.cos(i*9+k),Math.abs(k)>=5 ? '#fff4dd':'#b31a31']);
  }
  for(let i=-3;i<=3;i++) site.world.addCircleCollider(x+i,z,1.47,base+.61);
  add(site.group,plant,mulchMaterial(),false);
  add(site.group,stone,limestone);
  add(site.group,bronze,new T.MeshStandardMaterial({color:'#966e41',metalness:.6,roughness:.39}));
}

// High-detail flutes, scrolls and leaves are identical across a portico.
// Keep one indexed prototype for the main view and cached phone shadows.
export function colonnade(group,geometry,material,n,order,r,h) {
  const row = new T.InstancedMesh(geometry,material,n);
  row.castShadow = row.receiveShadow = true;
  row.userData.colonnade = row.userData.fixedBatch = true;
  // Retain the 24 flutes at middle distance. Scrollwork returns on approach.
  row.userData.columnRange = 30;
  if (order) row.userData.distantColumn = () => K.distantColumn(order,r,h);
  group.add(row);
  return row;
}

export function dallasWings(site,b) {
  const trim = [], lime=K.stone(), deck=b.h-.12, floor=b.floor;
  const columns=colonnade(site.group,K.column('tuscan',.348,deck-floor-1.03),lime,14,'tuscan',.348,deck-floor-1.03);
  const spindles=colonnade(site.group,K.lathe([[.081,0],[.082,.08],[.046,.11],[.09,.23],[.04,.5],[.074,.62]],8),lime,84);
  let column=0, spindle=0;
  for (const [s,x,z] of [[-1,-49.48,21.06],[1,21,23.13]]) {
    // Fit the two curved ends to their own survey centres. The east and
    // west wings are skewed by 1.5 degrees relative to the south porch.
    const at = (t,r) => [x+s*r*Math.sin(Math.PI*t),z-s*r*Math.cos(Math.PI*t)];
    const arch = Array.from({length:41},(_,i)=>at(i/40,7.08));
    const profile = pts => K.moulding(pts.map(([u,v])=>[u,deck+v]),arch);
    trim.push(profile([[-1.83,-1.03],[.08,-1.03],[.08,-.89],[.17,-.88],[.17,-.79],[.1,-.73],
      [.1,-.35],[.26,-.27],[.26,-.2],[.38,-.16],[.38,0],[-1.84,0]]),
      profile([[-.32,0],[.22,0],[.22,.16],[-.32,.16],[-.32,0]]),
      profile([[-.28,.78],[.19,.78],[.19,.91],[.22,.91],[.22,.96],[-.28,.96],[-.28,.78]]),
      K.moulding([[-1.65,floor-3.5],[.07,floor-3.5],[.07,floor-.23],[.21,floor-.18],[.21,floor],[-1.65,floor]],arch));
    for (let i=0;i<=6;i++) {
      const t=(i+.22)/6.44,[a,d]=at(t,6.91);
      columns.setMatrixAt(column++,new T.Matrix4().makeRotationY(-Math.PI*t).setPosition(a,floor,d));
      trim.push(new T.BoxGeometry(.44,1,.45).rotateY(-Math.PI*t).translate(a,deck+.51,d));
      site.world.addCircleCollider(a,d,.44,deck);
    }
    for (let i=0;i<42;i++) {
      const [a,d]=at((i+.5)/42,7.04);
      spindles.setMatrixAt(spindle++,new T.Matrix4().makeTranslation(a,deck+.16,d));
    }
    // Projecting cornices above the long ranks of windows.
    const ax = s>0 ? -1.8 : -49.2, az = s>0 ? 13.3 : 12.1;
    for(const t of [0,1]) {
      const f = s>0 ? 23 : 22.5;
      const d = t ? az+18.04 : az;
      const line = [[ax,d],[ax+f,d+.6]];
      if (t) line.reverse();
      trim.push(K.moulding([[0,b.h-.28],[.24,b.h-.28],[.35,b.h-.21],[.42,b.h-.21],
        [.42,b.h+.08],[-.14,b.h+.08]],line));
    }
  }
  add(site.group,trim,lime);
}

export function southSteps(group,half,run,rise,front,colH) {
  const stone = [], seams = [], length=Math.hypot(run,rise);
  for (const side of [-1,1]) {
    // Raked cheek walls follow the actual stair pitch including the
    // sloping landing below, with a short level cap at each end.
    const x = side*(half+.68);
    const wall = K.box(.62,rise+.77,run,x,-rise/2-.15,front+run/2);
    const a=wall.attributes.position;
    for(let i=0; i<a.count; i++) if(a.getY(i)>0) a.setY(i,.22-rise*(a.getZ(i)-front)/run);
    wall.computeVertexNormals();
    stone.push(wall,new T.BoxGeometry(.75,.14,length+.08)
      .rotateX(Math.atan2(rise,run)).translate(x,.253-rise/2,front+run/2));
    for (const d of [0,1]) {
      const z=front+d*run, y=.34-rise*d;
      stone.push(K.box(.79,.91,.73,x,y-.49,z),K.box(.89,.105,.84,x,y,z));
    }
    // Recessed panel and projecting stop on each door jamb.
    for(const u of [1.39,1.81]) stone.push(K.box(.06,5.27,.085,u*side,2.65,.39));
    stone.push(K.box(.63,.38,.56,1.62*side,.19,.25),K.box(.68,.15,.6,1.62*side,5.07,.27));
  }
  // Cut joints across the porch and returns of the soffit beams.
  for(let i=-7;i<=7;i++) seams.push(K.box(.013,.008,front,1.28*i,.004,front/2));
  for(let i=1;i<=5;i++) seams.push(K.box(19.9,.007,.013,0,.002,1.21*i));
  for(const z of [.28,2.12,4.14]) stone.push(K.box(16.36,.24,.25,0,colH+.435,z));
  add(group,stone,K.stone(K.CASTSTONE));
  add(group,seams,K.stone('#7b7266'),false);
}
