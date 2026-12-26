// Shared by player collision, map routing and the two overlapping waypoints.
export const deck=-6.06, patio=deck-4.2;
export function belowDeck(x,y,z){
  return x>95.38 && x<117.56 && z>187.98 && z<216.02 && y<deck-1.35;
}

const descent=[[92,186.3],[96.94,186.3],[96.94,193.68],[99.55,193.68],
  [99.55,201.91],[105.76,201.91],[105.76,212.43]];

export function terraceGuide(p,goal){
  const down=goal.name==='Hughes-Trigg Terrace';
  const below=belowDeck(p.x,p.y,p.z);
  const stair=p.x>95.65 && p.x<98.2 && p.z>=188 && p.z<192.58;
  if(!below && !stair && !down)return null;
  // Approach from the path network until within sight of the top landing.
  if(!below && !stair && (p.x<87 || p.x>117.55 || p.z<183 || p.z>218))
    return {x:96.94,z:186.3};
  let path=[[p.x,p.z]];
  if(!below && !stair && p.x>=95.4 && p.z>=188){
    if(p.x>111)path.push([114.2,202]);
    path.push([92,202]);
  }
  // Identify the current leg by level first. The bridge crosses leg 5.
  let i=0;
  if(stair)i=2;
  else if(below){
    if(p.z<194.84 && p.x<100.85)i=p.z<192.58?2:3;
    else if(p.x<100.9 && p.z<201.91)i=4;
    else i=p.z>202.4?6:5;
  }else if(p.z<188.1 && p.x>=92)i=1;
  const pin=down?goal:{x:92,z:186.3};
  if(down)path.push(...descent.slice(i));
  else path.push(...descent.slice(0,i).reverse());
  return {...pin,path};
}
