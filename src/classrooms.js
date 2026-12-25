import * as T from 'three';

// The three interiors are interpretations of supplied photographs. Room
// numbers, connections and dimensions are for navigation in the game.
export const rooms = [
  {id:'B01', name:'Case Classroom', left:50, right:65, rise:.16, topic:'Valuing a business'},
  {id:'B02', name:'Leadership Hall', left:65, right:84, rise:.20, topic:'BLI 1110 CMC Class 13'},
  {id:'B03', name:'Strategy Seminar', left:84, right:101, rise:0, topic:'Choosing strategies for change'}
];
export const floorY=-15.216;
export const axis=94.55, tread=.32, start=316.4, steps=20, rise=.1755;
export const flights=[start,start+steps*tread+1];
export const rows=[298.9,301.18,303.46,305.74,308.02];
export const center=r=>(r.left+r.right)/2;
export const roomAt=x=>rooms.find(r=>x>=r.left&&x<=r.right);
export function levelAt(x,z) {
  if (z>=311) {
    let y=0;
    for(const a of flights) y+=T.MathUtils.clamp(Math.ceil((z-a)/tread),0,steps)*rise;
    return y;
  }
  const r=roomAt(x);
  return r ? -r.rise*rows.filter(row=>z<row-.67).length : 0;
}
export const stair=(x,z)=>Math.abs(x-axis)<1.88 && z>316.1 && z<330.45;
export function contains(x,y,z) {
  if(y==null || x<49.5 || x>101.5 || z<293.5 || z>330.45) return false;
  return z<=316.3 ? y<floorY+3.9 : stair(x,z)&&y<floorY+levelAt(x,z)+3.8;
}
