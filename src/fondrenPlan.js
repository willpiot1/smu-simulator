// From the four Fondren walkthroughs. Local +z points out to the science quad.
// X follows the middle of the mapped U-shaped walk opposite the tower.
export const X=94.8,Z=-74.3,F=2.55;
export const classrooms=[
  {number:153,left:6.1,right:20.4,consoleZ:-6.18,door:18.83,half:.73},
  {number:152,left:21.9,right:36.65,consoleZ:-2.18,door:23.39,half:1.02}
];
export const corridor=-9.54, nearWall=-7.94, farWall=-11.14;
export const porch=-1.16;
export const wingEnd=37.3;
export const lobbySteps=17, upper=3.06;
export function rows(room,place){
  const raised=room.number===153;
  for(let i=0;i<7;i++){
    const x=room.left+3.96+i*1.366;
    for(const z of [-1.37,-2.36,-3.35,-5.04,-6.03,-7.02]){
      if(raised && x>16.9 && z< -4)continue;
      place(x,deskFloor(x,room),z);
    }
  }
}
export function deskFloor(x,room){
  return room.number===152?0:x>16.17?.64:x>13.44?.32:0;
}
// Surface and collision share the same tread lengths, including both side
// flights to the terrace and the landing where the east stair turns.
export function stairs(make){
  for(const s of [-1,1]){
    make(s*7.15,3,-s,0,3.15,3.96,8,s<0?-2.36:-2.53,porch);
    make(s*3.32,-11.14,0,-1,5.78,2.46,lobbySteps,0,upper);
  }
  make(0,.42,0,-1,2.24,3.39,7,porch,0);
  make(18.83,-6.69,0,1,1.4,1.54,4,0,.64);
  make(38.74,-10.85,0,-1,2.38,1.91,7,0,-1.26);
  make(39.7,-14.22,1,0,2.24,1.98,7,-1.26,-2.52);
}
const flights=[];
stairs((x,z,dx,dz,run,w,n,a,b)=>flights.push({x,z,dx,dz,run,w,n,a,b}));
export function flightAt(x,z){
  return flights.find(f=>{
    const u=(x-f.x)*f.dx+(z-f.z)*f.dz;
    return u>=0 && u<f.run && Math.abs((x-f.x)*f.dz-(z-f.z)*f.dx)<f.w*.5+.012;
  });
}
export function height(x,z,smooth=false){
  const f=flightAt(x,z);
  if(f){
    const u=((x-f.x)*f.dx+(z-f.z)*f.dz)/f.run;
    return f.a+(f.b-f.a)*(smooth?Math.min(1,u+.5/f.n):(Math.floor(u*f.n)+1)/f.n);
  }
  if(z>-.01 && z<4.98 && Math.abs(x)<4.01)return porch;
  if(Math.abs(x)<1.75 && z> -1.82 && z<=0)return porch;
  if(Math.abs(x)<5.91 && z<=-1.82 && z>=-20.7)return z< -16.91?upper:0;
  if(z>=farWall-.18 && z<=nearWall+.25 && x> -39.3 && x<wingEnd)return 0;
  if(z>nearWall-.01 && z<-.3)for(const room of classrooms){
    if(x<room.left || x>room.right)continue;
    if(room.number===153 && x>=17.99 && z< -5.28)return 0;
    if(room.number===153 && z>=-4.81 && z<=-3.58){
      for(const edge of [13.44,16.17])if(x>=edge-.28 && x<=edge)return deskFloor(edge,room)+.16;
    }
    return deskFloor(x,room);
  }
  if(x>=wingEnd && x<=43.8 && z> -15.56 && z< -7.53){
    if(z< -13.2)return x>41.9?-2.52:-1.26;
    return 0;
  }
  return null;
}
