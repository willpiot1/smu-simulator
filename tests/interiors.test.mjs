import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Scene, Vector3 } from 'three';
import { interiors, campusInteriors } from '../src/interiors/campusInteriors.js';

const expected = [
  ['Fondren Library',114.4,101.1,'Centennial Reading Room'],
  ['Perkins Chapel',-128.1,631.1,'Sanctuary'],
  ['Hughes-Trigg Student Center',138,204.8,'Commons & Varsity'],
  ['Meadows Museum',35.1,777.5,'Spanish Galleries'],
  ['Moody Coliseum',380.5,548.2,'David B. Miller Court'],
  ['McFarlin Memorial Auditorium',-112.6,135,'Main Theater'],
];

test('campus catalog has six distinct lazy halls and exterior doorways',()=>{
  assert.deepEqual(interiors.map(s=>[s.name,s.cx,s.cz,s.room]),expected);
  for (const site of interiors) {
    assert.equal(typeof site.load,'function');
    assert.ok(site.lobby && site.door.length===3 && site.door.every(Number.isFinite));
    const distance=Math.hypot(site.door[0]-site.cx,site.door[1]-site.cz);
    assert.ok(distance>5 && distance<65);
  }
});

for(const site of interiors) test(site.name+' walk, camera boundary and disposal',async()=>{
  const {build}=await site.load();
  const hall=build(site);
  const {scene,group,bounds,exit}=hall;
  assert.ok(group instanceof Group && scene instanceof Scene && group.parent===scene);
  assert.ok(bounds.minX<exit.x && exit.x<bounds.maxX && exit.z===bounds.maxZ);
  const {cx,cz,depth,arrival}=site;
  assert.equal(hall.area(cx,cz+depth-4).sub,site.lobby);
  assert.equal(hall.area(cx,cz+arrival).sub,site.room);
  const p=new Vector3(cx,0,cz+depth-1);
  // Walk around the south basket support on the way to the court.
  const aisle=site.name==='Moody Coliseum'?2:0;
  for(const direction of [-1,1]) {
    const from=direction<0?depth-1:arrival, to=direction<0?arrival:depth-1;
    let y=hall.height(cx,cz+from);
    for(let z=from;direction*(to-z)>=0;z+=direction*.125) {
      p.set(cx+aisle,y,cz+z);
      assert.equal(hall.collide(p,.35),false,'blocked at '+z);
      const h=hall.height(p.x,p.z);
      assert.ok(Number.isFinite(h) && Math.abs(y-h)<.25);
      y=h;
    }
  }
  p.set(cx,0,cz+arrival);
  assert.equal(hall.collide(p,.35),false);
  p.z=exit.z+.2;
  assert.ok(hall.blocksCamera(p) && hall.collide(p,.35) && p.z<exit.z);
  const owned=new Map();
  const track=r=>{
    if(owned.has(r)) return;
    owned.set(r,0);
    r.addEventListener('dispose',()=>owned.set(r,owned.get(r)+1));
  };
  assert.ok(group.children.length>0);
  for(const mesh of group.children) {
    assert.ok(mesh.isInstancedMesh && mesh.count>0);
    track(mesh); track(mesh.geometry); track(mesh.material);
    if(mesh.material.map) track(mesh.material.map);
  }
  assert.ok([...owned.keys()].some(r=>r.isCanvasTexture));
  hall.dispose();
  assert.equal(group.parent,null);
  assert.equal(scene.children.length,0);
  for(const [resource,count] of owned) assert.equal(count,1,resource.type);
});

test('leaving during an import cancels the pending visit before allocation',async()=>{
  let release, built=false;
  const manager=campusInteriors({world:{}});
  const visit=manager.enter({load:()=>new Promise(resolve=>{ release=resolve; })});
  manager.leave();
  release({build(){built=true;}});
  await visit;
  assert.equal(built,false);
});
