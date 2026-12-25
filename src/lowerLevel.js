import * as T from 'three';
import { buildLectureWing } from './lectureWing.js';

import { axis, start, steps, rise, flights, tread, floorY, contains, stair, roomAt, southAt, levelAt } from './classrooms.js';

export function lowerLevel(world) {
  const seats=[], root=new T.Group();
  root.name='Cox · lower level';
  root.position.y=floorY;
  world.scene.add(root);
  const level=world.lower={
    seats,contains,stair,
    height(x,z,y) { return contains(x,y,z)?floorY+levelAt(x,z):null; },
    bodyHeight(p) {
      if(!stair(p.x,p.z)) return p.y;
      for(const a of flights) if(p.z>=a-tread/2&&p.z<=a+tread*steps) {
        return floorY+Math.min(steps,(p.z-a)/tread+.5)*rise+(a===start?0:steps*rise);
      }
      return p.y;
    },
    view(p) {
      const {smoothstep}=T.MathUtils;
      return smoothstep(p.z,314.2,317.6)*(1-smoothstep(p.z,328.65,332.9))*
        (1-smoothstep(Math.abs(p.x-axis),1.3,2.44));
    },
    area(p) {
      if(!contains(p.x,p.y,p.z))return;
      const r=p.z<311?roomAt(p.x):p.z>316.3?southAt(p.x):null;
      return {kind:'place',major:true,name:r? r.id+' · '+r.name:'Cox Lower Level',
        sub:r?'Cox School of Business · Lower level':p.z>316?'Fincher stairs':'Classrooms B01 – B06'};
    },
    update(p,cam) {
      const below=contains(p.x,p.y,p.z);
      root.visible=below || cam.x>78&&cam.x<112&&cam.z>310&&cam.z<374&&cam.y<4;
      // Outdoors is completely occluded below the last flight. Omit it
      // there, including its shadow casters, to keep dense classes affordable.
      world.root.visible=!(below && (cam.z<318 || cam.x<92.7) && (p.z<318 || p.x<92.7) && cam.y<floorY+4.2);
      // From inside a room the only other room potentially in sight is
      // directly across the corridor. Keep both sides at the threshold.
      for(const {group,room} of halls) {
        const visibleFrom=v=>v.z>=309.8 && v.z<=317.5 ||
          v.x>room.left-1.3 && v.x<room.right+1.3;
        group.visible=below && (visibleFrom(p) || visibleFrom(cam));
      }
    }
  };
  const halls=buildLectureWing(world,root,seats,flights);
  return level;
}
