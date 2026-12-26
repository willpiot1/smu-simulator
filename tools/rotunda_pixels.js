// Loaded in Chromium through Vite, with the same Three.js instance as the hall.
import * as T from 'three';
import { buildInterior } from '../src/rotundaInterior.js';
import { mobileView } from '../src/visibility.js';

export async function compare() {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(65,390/844,.08,300);
  const renderer=new T.WebGLRenderer({antialias:true});
  renderer.setSize(585,1266);
  const gl=renderer.getContext();
  const ready=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Interior textures timed out')),15000);
    T.DefaultLoadingManager.onLoad=()=>{clearTimeout(timer);resolve();};
    T.DefaultLoadingManager.onError=reject;
  });
  const room=buildInterior(scene,0);
  await ready;
  room.userData.light.sun.value.set(.7,.45,.55).normalize();
  const pixels=new Uint8Array(585*1266*4), reference=pixels.slice();
  function draw(frustum,buffer) {
    room.userData.cull(frustum);
    renderer.render(scene,camera);
    gl.readPixels(0,0,585,1266,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
    return renderer.info.render.triangles;
  }
  const tests=[];
  for(const [x,y,z,tx,ty,tz] of [
    [0,1.6,8,0,4,-6],[0,1.6,7.95,.08,4,-6],[0,1.6,7.9,.16,4,-6],
    [0,1.6,-5,0,5,-13],[0,6.4,7,0,1,-2],[0,1.5,1,0,11,0],
    [-7.9,1.6,2.8,-6.5,1.5,7],[-27.6,2.3,-2,-27.6,4,-6],[0,10.8,7,0,14,-5],
    [-16,1.6,0,-30,1,0],[15,1.6,0,30,1,0],[0,1.6,8,0,4,-6]
  ]) {
    camera.position.copy(room.position).add(new T.Vector3(x,y,z));
    camera.lookAt(room.position.clone().add(new T.Vector3(tx,ty,tz)));
    const drawn=draw(mobileView(camera,renderer,'low'),pixels);
    const full=draw(null,reference);
    let delta=0;
    for(let i=0;i<pixels.length;i++) if(pixels[i]!==reference[i]) delta++;
    tests.push({x,y,z,drawn,full,delta});
  }
  return tests;
}
