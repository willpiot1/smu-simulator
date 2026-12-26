// Local metres. +z faces the quad. See docs/dallas-hall.md for sources.
export const X=-14.9, Z=21.6, level=4.8, top=9.1, well=5.5;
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
// At any (x,z) the two stacked doglegs can be several metres apart.
// Use the walker's previous height to select a flight in either direction.
export function stairHeight(x,z,y,smooth=false) {
  const t=Math.min(1,Math.max(0,(stair.start-z)/stair.run));
  const k=x>stair.split?t:2-t;
  const f=(smooth?Math.min(2,k+.5/stair.steps):Math.ceil(k*stair.steps)/stair.steps)*.5;
  const low=level*f, high=level+(top-level)*f;
  if(x>stair.split && y>top-.8) return top;
  return y>(low+high)/2?high:low;
}
