import { belowDeck, terraceGuide } from './terraceRoute.js';
import { rooms, southRooms, southAt, center, roomAt, rows, axis, flights, steps, tread, contains } from './classrooms.js';

// A surface waypoint at the same x,z as a classroom must stay active while
// the player is downstairs. Likewise, only crossing the room threshold
// counts as arriving in class, even from the adjacent corridor.
export function reached(p, goal) {
  if (!goal) return false;
  if(goal.name==='Hughes-Trigg Terrace')return belowDeck(p.x,p.y,p.z) && Math.hypot(p.x-goal.x,p.z-goal.z)<4;
  if(belowDeck(p.x,p.y,p.z))return false;
  if(goal.name==='Hughes-Trigg Bridge')return p.x>=91 && p.x<=111 && Math.abs(p.z-202)<2;
  const below = contains(p.x, p.y, p.z);
  if (below !== !!goal.lower) return false;
  if(goal.fincher==='upper') return p.y>-4.62 && p.y<.5 && p.x>=89 && p.x<=108 &&
    (goal.z>351?p.z>371.94 && p.z<384.4:p.z<330.06 && p.z>317.6 && (p.x<98.62)===(goal.x<98.62));
  if(goal.fincher==='study')return p.y<-5.1 && p.z<336.2 && p.z>330.47 && p.x>89 && p.x<108;
  if(goal.fincher==='commons')return p.y<-5.1 && Math.hypot(p.x-goal.x,p.z-goal.z)<3.45;
  if (!below) return Math.hypot(goal.x-p.x, goal.z-p.z) < 14;
  if (goal.z>316.2) return p.z>316.3 && southAt(p.x)===southAt(goal.x);
  if (goal.z >= 311) return p.z >= 311 && p.z < 316;
  return p.z < 310.95 && roomAt(p.x) === roomAt(goal.x);
}

// Stop the outdoor route at the glass doors. Guide the player via the
// west side of the study tables and the unobstructed end of the lounge.
export function guide(world, p, goal) {
  if (!goal) return null;
  const corridor = 313.7;
  if (contains(p.x,p.y,p.z)) {
    const pin = goal.lower ? goal : {x:axis, z:330.5};
    const path = [[p.x,p.z]];
    if (p.z < 311 && roomAt(p.x)) {
      const x = center(roomAt(p.x));
      path.push([x,309.9], [x,corridor]);
    } else if(p.z>316.2 && southAt(p.x)) {
      const x=center(southAt(p.x));
      path.push([x,317.42],[x,corridor]);
    } else if (p.z > 316 && goal.lower) {
      path.push([axis, corridor]);
    }
    if (p.z <= 316.2 || southAt(p.x) || goal.lower) path.push([pin.x, corridor]);
    path.push([pin.x, pin.z]);
    return {...pin, path};
  }
  const terrace=terraceGuide(p,goal);
  if(terrace)return terrace;
  if (goal.fincher==='upper') {
    if(!world.cox.commons.inside(p)) return {x:81,z:351};
    const dir=goal.z>351?1:-1;
    const path=[[p.x,p.z]];
    if(p.y< -4.62 && p.x<95)path.push([89.79,351]);
    if(p.y< -4.62 || Math.abs(p.z-351)<2)path.push([106.9,351]);
    if(dir*(p.z-351)<20.9)path.push([106.9,351+dir*18.74],[104.66,351+dir*18.74]);
    path.push([104.66,351+dir*22.2],[goal.x,goal.z]);
    return {...goal,path};
  }
  if (!goal.lower && goal.fincher!=='study') return goal;
  if (!world.cox.commons.inside(p)) return {x:81, z:351};
  const path = [[p.x,p.z]];
  if (p.z > 338) {
    if (p.x < 89.4) path.push([89.7,351]);
    path.push([89.7,337.45]);
  }
  if (p.z > 336.5) path.push([axis,337.45]);
  if(goal.fincher==='study')return {...goal,path:[...path,[goal.x,goal.z]]};
  path.push([axis,330.3]);
  return {x:axis, z:330.3, path};
}

// Canvas coordinates here are metres, already transformed for camera yaw.
// Keep the labels upright at any bearing.
export function drawLowerMap(g, yaw) {
  const floor = '#dcd8ca', seat = '#87939b', wall = '#f8f6ed';
  const rect = (color,x,z,w,d) => { g.fillStyle=color; g.fillRect(x,z,w,d); };
  function label(x,z,text) {
    g.save();
    g.translate(x,z);
    g.rotate(Math.PI-yaw);
    g.font='bold 3.12px Arial, sans-serif';
    g.textAlign='center';
    g.textBaseline='middle';
    const width=g.measureText(text).width+2;
    rect('#24384b', -width/2,-1.96,width,3.92);
    g.fillStyle='white';
    g.fillText(text,0,.13);
    g.restore();
  }
  rect(wall,49.66,293.66,51.68,22.86);
  rect(floor,50,311,51,5.2);
  rect(wall,axis-2,316,4,14.5);
  rect('#b9bec3',axis-1.75,316,3.5,14.5);
  for (const a of flights) for (let i=0;i<steps;i+=2) rect('#526578',axis-1.75,a+i*tread,3.5,.18);
  for (const r of rooms) {
    const x=center(r), width=r.right-r.left;
    rect('#506172',r.left,294,width,17);
    rect('#e6e4db',r.left+.32,294.32,width-.64,16.36);
    rect(floor,x-1.1,310.5,2.2,.6);
    rect('#355486',x-4.2,294.35,8.4,.54);
    for (const s of [-1,1]) {
      if (r.rise) {
        const bank=width/2-2.74;
        for (const z of rows) rect(seat,x+s*(1.02+bank/2)-bank/2,z-.4,bank,.88);
      } else {
        g.fillStyle=seat;
        for (let i=0;i<3;i++) for (let j=0;j<2;j++) {
          g.beginPath();
          g.arc(x+s*(2.37+3.08*j),298.66+4.366*i+.438*j,.94,0,2*Math.PI);
          g.fill();
        }
      }
    }
    label(x,302.4,r.id);
  }
  for (const r of southRooms) {
    const x=center(r), w=r.right-r.left;
    rect('#506172',r.left,316.2,w,14.1);
    rect('#e6e4db',r.left+.26,316.46,w-.52,13.58);
    rect(floor,x-1.1,316,2.2,.6);
    for(const side of [-1,1]) {
      for(const z of r.rows) rect(seat,x+(side>0?.85:1.8-w/2),z,w/2-2.65,.52);
      if(!r.rise)for(const z of [319,322.7,326.4])rect(seat,x+side*2.26-.8,z,1.6,.9);
    }
    label(x,323.2,r.id);
  }
  label(axis,328.25,'UP');
}
