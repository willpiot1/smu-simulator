import * as T from 'three';
import { buildLectureWing } from './lectureWing.js';

import { axis, start, steps, rise, flights, tread, floorY, contains, stair, roomAt, levelAt } from './classrooms.js';

export function lowerLevel(world) {
  const seats=[], root=new T.Group();
  root.name='Cox · lower level';
  root.position.y=floorY;
  world.scene.add(root);
  const level=world.lower={
    seats,contains,stair,
    height(x,z,y) { return contains(x,y,z)?floorY+levelAt(x,z):null; },
    bodyHeight(p) {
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
      const r=p.z<311?roomAt(p.x):null;
      return {kind:'place',major:true,name:r? r.id+' · '+r.name:'Cox Lower Level',
        sub:r?'Cox School of Business · Lower level':p.z>316?'Fincher stairs':'Classrooms B01 – B03'};
    },
    update(p,cam) {
      const below=contains(p.x,p.y,p.z);
      root.visible=below || cam.x>78&&cam.x<112&&cam.z>310&&cam.z<374&&cam.y<4;
      // Outdoors is completely occluded below the last flight. Omit it
      // there, including its shadow casters, to keep dense classes affordable.
      world.root.visible=!(below && cam.z<318 && p.z<318 && cam.y<floorY+4.2);
      for(const {group,room} of halls)group.visible=below &&
        (cam.z>=309.8 || p.z>=310.1 || roomAt(cam.x)===room || roomAt(p.x)===room);
    }
  };
  const halls=buildLectureWing(world,root,seats,flights);
  return level;
}
