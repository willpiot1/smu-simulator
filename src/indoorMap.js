import { rooms, center, roomAt, rows, axis, flights, steps, tread, contains } from './classrooms.js';

// A surface waypoint at the same x,z as a classroom must stay active while
// the player is downstairs. Likewise, only crossing the room threshold
// counts as arriving in class, even from the adjacent corridor.
export function reached(p, goal) {
  if (!goal) return false;
  const below = contains(p.x, p.y, p.z);
  if (below !== !!goal.lower) return false;
  if (!below) return Math.hypot(goal.x-p.x, goal.z-p.z) < 14;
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
    } else if (p.z > 316 && goal.lower) {
      path.push([axis, corridor]);
    }
    if (p.z < 316 || goal.lower) path.push([pin.x, corridor]);
    path.push([pin.x, pin.z]);
    return {...pin, path};
  }
  if (!goal.lower) return goal;
  if (!world.cox.commons.inside(p)) return {x:81, z:351};
  const path = [[p.x,p.z]];
  if (p.z > 338) {
    if (p.x < 89.4) path.push([89.7,351]);
    path.push([89.7,337.45]);
  }
  if (p.z > 336.5) path.push([axis,337.45]);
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
  label(axis,328.25,'UP');
}
