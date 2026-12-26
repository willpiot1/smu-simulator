// Four campus walk-throughs, aligned to the surveyed east wall of Clements
// and the path from Fondren Library to the oval on the Cox north lawn.
// All dimensions below are estimates in metres in the campus coordinate system.
import { flattenTerrain } from './terrain.js';

import { deck, patio } from './terraceRoute.js';
export { deck, patio };
export const shaddock=-8.26;
export const rect=(a,b,c,d)=>[[a,c],[b,c],[b,d],[a,d]];
export const pits=[
  [95.4,117.54,188,216], // Hughes-Trigg, open to the sky
  [84,89.75,216.34,219.31], // lower east entry to Clements
  [88.2,90.8,304.45,311.16] // east return of Shaddock
];
export const cutGround=coord=>pits.map(([a,b,c,d])=>
  `if(${coord}.x>${a.toFixed(3)} && ${coord}.x<${b.toFixed(3)} && ${coord}.y>${c.toFixed(3)} && ${coord}.y<${d.toFixed(3)}) discard;`
).join('\n');
export function inWalk(x,z){
  return x>83.4 && x<118 && z>187 && z<225 || x>75 && x<92 && z>301 && z<313 ||
    x>92 && x<112.5 && z>275 && z<303;
}

// start x,z, direction, run, width, tread count, start and end levels
export const flights=[
  [96.94,188,0,1,4.56,2.32,12,deck,deck-2.1],
  [99.55,194.84,0,1,4.56,2.26,12,deck-2.1,patio],
  [89.62,212.25,-1,0,3.63,3.62,11,deck,deck+1.87],
  [89.75,217.825,-1,0,3.57,2.72,11,deck,deck-1.87],
  [89.5,304.45,0,1,4.08,2.32,12,shaddock,shaddock-2.04]
];
export function walkLevel(x,z,ref){
  if(x<83.3 || x>117.55 || z<187.98 || z>311.17 || z>225 && z<304.43)return null;
  // Keep roof travel and landings on the existing building height model.
  if(ref!=null && ref>1)return null;
  for(const [a,b,dx,dz,len,w,n,lo,hi] of flights){
    const u=(x-a)*dx+(z-b)*dz;
    if(u>=0 && u<len && Math.abs((x-a)*dz-(z-b)*dx)<=w*.5+.02)
      return lo+(hi-lo)*(Math.floor(n*u/len)+1)/n;
  }
  if(z>=188 && z<=216 && x>=95.4){
    if(x<100.82 && z<194.85)return deck-2.1;
    if((x>=111 || z>=200 && z<=204) && (ref==null || ref>deck-1.35))return deck;
    return patio;
  }
  if(x>=84 && x<=86 && z>210.43 && z<214.07)return deck+1.87;
  if(x>=84 && x<=89.75 && z>=216.34 && z<=219.31)return deck-1.87;
  if(x>=88.2 && x<=90.8 && z>=304.45 && z<=311.16)return shaddock-2.04;
  return null;
}

export function prepareEastWalk(world){
  const pad=(a,b,c,d,y)=>flattenTerrain(rect(a,b,c,d),y-.16,8,(x,z)=>x>=a && x<=b && z>=c && z<=d);
  pad(81,118,185,221,deck);
  pad(76,93,300,313,shaddock);
  const buildings=world.data.buildings.map(b=>{
    if(!b.n && b.p[0]===35.4 && b.p[1]===205.5)return {...b,n:'Clements Hall'};
    if(b.n!=='Hughes-Trigg Student Center')return b;
    // The aerial outline spans the open court. Recess the shell, roof
    // and collision together. Two stacked arcades replace this wall.
    const i=b.p.findIndex((x,j)=>x===103.7 && b.p[j+1]===228.2);
    const p=b.p.slice();
    p.splice(i+2,0,104.03,216,117.5,216,117.5,188,104.78,188);
    return {...b,p};
  });
  const roads=world.data.roads.map(r=>{
    if(r.t!=='foot')return r;
    const [x,z]=r.p;
    if(x===92.4 && z===174.8)return {...r,w:3.4,eastWalk:true,p:[x,z,92,186.3,92,202,92,212.25,91.4,233.9,91.3,237.5]};
    if(x===95.7 && z===259.5)return {...r,w:4.1,p:[x,z,96.1,237.6]};
    if(x===2.1 && z===263.7)return {...r,w:3.25,p:[...r.p.slice(0,-2),92.9,283.7]};
    if(x===94.5 && z===298.9)return {...r,eastWalk:true,w:3.1};
    return r;
  });
  const add=(w,...p)=>roads.push({t:'foot',eastWalk:true,w,p});
  add(4,92,202,95.4,202);
  add(3.62,92,212.25,89.62,212.25);
  add(2.44,92,217.83,89.75,217.83);
  add(2.64,92,186.3,96.94,186.3,96.94,187.98);
  add(3.1,94.5,298.9,93,300.9,89.5,302.32,89.5,304.45);
  add(2.75,89.5,302.32,85.4,302.28,82,302.28,76,302.1,68,301.7,55.7,296.7);
  world.data={...world.data,buildings,roads};
}
