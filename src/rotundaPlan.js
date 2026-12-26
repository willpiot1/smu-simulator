// Local metres. +z faces the quad. See docs/dallas-hall.md for sources.
export const X=-14.9, Z=21.6, ground=-4.2, level=4.8, top=9.1, well=5.5;
export const floors=[0,level,top];
export const stair={left:-31.2, split:-28.8, right:-26.4, start:-1.62, run:3.87, steps:13};
export const stairsEnd=stair.start-stair.run;
export const wingEnd=32, wingDepth=7.28, aisle=1.62;
export const passages=[11.3,21.95];
export const tables=[
  ...[-14.3,-18.25,-24.4].flatMap(x=>[-1,1].map(s=>[x,s*4.59,2.6,1.14])),
  ...[13.46,16.06,18.66,24.05,26.65].flatMap(x=>[-1,1].map(s=>[x,s*4.59,.81,3.12]))
];
export function inStair(x,z) {
  return x>stair.left && x<stair.right && z<stair.start && z>=-wingDepth-.1;
}
// At any (x,z) the stacked doglegs can be several metres apart.
// Use the walker's previous height to select a flight in either direction.
export function stairHeight(x,z,y,smooth=false) {
  const t=Math.min(1,Math.max(0,(stair.start-z)/stair.run));
  const k=x>stair.split?t:2-t;
  const f=(smooth?Math.min(2,k+.5/stair.steps):Math.ceil(k*stair.steps)/stair.steps)*.5;
  const basement=ground*(1-f), low=level*f, high=level+(top-level)*f;
  if(x>stair.split && y>top-.8) return top;
  if(x<stair.split && y<ground+.9) return ground;
  if(y<(basement+low)/2)return basement;
  return y>(low+high)/2?high:low;
}

export const stops=[ground,...floors], liftX=30, liftZ=-4.92;
export const seats=Array.from({length:14},(_,i)=>13.62+i*1.005);
export const stage=28.42, apron=3.78;
export const groundRooms=[
  [-26.4,-18,-1,'Print room'],[-18,-9.5,-1,'Reading room'],
  [-32,-20,1,'Seminar room'],[-20,-9.5,1,'English common room'],
  [9.5,18,-1,'Study carrels'],[18,27.9,-1,'Project room'],
  [9.5,22,1,'Writing workshop'],[22,32,1,'Reference room']
];

// Shared by the mesh and collision builders. G has a square central hall
// with an inscribed circular colonnade and a short axial north passage.
export function groundWalls(wall) {
  for(const s of [-1,1]){
    wall(s*9.5,s*9.7,-9.5,-aisle);
    wall(s*9.5,s*9.7,aisle,9.5);
    wall(s*9.5,s*32,wingDepth,wingDepth+.22);
    wall(s*32,s*32.2,-wingDepth,wingDepth);
    wall(s*1.8,s*9.5,-9.7,-9.5);
    wall(s*1.8,s*2,-18.2,-9.5);
  }
  wall(-9.5,9.5,9.5,9.7);
  wall(-1.8,1.8,-18.3,-18.1);
  wall(stair.right,-9.5,-wingDepth-.22,-wingDepth);
  wall(9.5,32,-wingDepth-.22,-wingDepth);
  wall(-32,stair.left,-wingDepth,stair.start);
  for(const [a,b,s] of groundRooms){
    const mid=(a+b)/2;
    wall(a,mid-.98,s*aisle,s*(aisle+.2));
    wall(mid+.98,b,s*aisle,s*(aisle+.2));
    if(b!==32 && b!==-9.5)wall(b-.1,b+.1,s*aisle,s*wingDepth);
  }
}
export const columns=Array.from({length:8},(_,i)=>{
  const angle=(i+.5)*Math.PI/4;
  return [6.32*Math.cos(angle),6.32*Math.sin(angle)];
});
export const studyBays=[.545,.785,1.025];
export function groundFurniture(item){
  for(const [a,b,s,name] of groundRooms){
    for(const f of [-1,1]){
      const x=(a+b)/2+f*(b-a)*.252;
      const lounge=name==='English common room';
      item(x,s*4.38,lounge?'sofa':name==='Print room'?'press':'desk',s);
      item(x,s*7.03,'shelf',s);
    }
  }
  for(const s of [-1,1]){
    item(3.61*s,3.66,'sofa',1);
    if(s<0)item(-3.61,-3.66,'display',-1);
    item(7.71*s,9.22,'shelf',1);
    item(7.71*s,-9.22,'shelf',-1);
  }
}
