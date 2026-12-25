import * as T from 'three';

// The three interiors are interpretations of supplied photographs. Room
// numbers, connections and dimensions are for navigation in the game.
export const rooms = [
  {id:'B01', name:'Case Classroom', left:50, right:65, rise:.16, topic:'Valuing a business'},
  {id:'B02', name:'Leadership Hall', left:65, right:84, rise:.20, topic:'BLI 1110 CMC Class 13'},
  {id:'B03', name:'Strategy Seminar', left:84, right:101, rise:0, topic:'Choosing strategies for change'}
];
// South of the concourse. These connections and numbers are for gameplay.
// The room sections follow the trading lab, auditorium and vaulted reading
// gallery in the Cox film. Keep the original three classroom IDs stable.
export const southRooms = [
  {rows:[319.4,321.36,323.32,325.28], id:'B04', name:'Trading Lab', left:50,right:65, rise:.10, topic:'Financial markets'},
  {rows:[318.95,320.01,321.07,322.13,323.19,324.25,325.31,326.37], id:'B05', name:'Auditorium', left:65,right:83, rise:.16, topic:'Guest lectures'},
  {rows:[], id:'B06', name:'Reading Gallery', left:83,right:92.7, rise:0, topic:'Group study'}
];
export const southAt=x=>southRooms.find(r=>x>=r.left&&x<=r.right);

export const floorY=-15.216;
export const axis=94.55, tread=.32, start=316.4, steps=20, rise=.1755;
export const flights=[start,start+steps*tread+1];
export const rows=[298.9,301.18,303.46,305.74,308.02];
export const center=r=>(r.left+r.right)/2;
export const roomAt=x=>rooms.find(r=>x>=r.left&&x<=r.right);
export function levelAt(x,z) {
  if(z>316.2 && x<92.7) {
    const r=southAt(x);
    return r ? -r.rise*r.rows.filter(row=>z>row-.53).length : 0;
  }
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
  return z<=316.3 || x<92.7 ? y<floorY+3.9 : stair(x,z)&&y<floorY+levelAt(x,z)+3.8;
}
