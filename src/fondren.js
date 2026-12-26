import * as T from 'three';
import { X,Z,F,porch,flightAt,height,rows,classrooms,farWall,nearWall,wingEnd,upper } from './fondrenPlan.js';
import { buildScienceFront, buildScienceInterior } from './fondrenModel.js';

const rect=(a,b,c,d)=>[[X+a,Z+c],[X+b,Z+c],[X+b,Z+d],[X+a,Z+d]];
const smooth=T.MathUtils.smoothstep;
export function installScience(world){
  const wall=(a,b,c,d,h=8,min=-3.5)=>{
    const col=world.addPolyCollider(rect(a,b,c,d),F+h);
    col.minY=F+min;
    return col;
  };
  const open=(px,py,pz)=>{
    const x=px-X,z=pz-Z,y=py-F;
    if(y>7.1 || y< -2.85 || x< -39.34 || x>43.81 || z< -20.72 || z>1.12)return false;
    return height(x,z)!=null;
  };
  const inside=p=>p.z<Z-1.92 && open(p.x,p.y,p.z);
  world.addHeightPatch(X-40,X+44,Z-21,Z+5,(px,pz)=>{
    const h=height(px-X,pz-Z);
    return h==null?null:F+h;
  });
  for(const s of [-1,1]){
    wall(s*1.67,s*6.24,-1.98,.95);
    wall(s*1.11,s*1.72,-2.09,-1.7);
    wall(s*3.88,s*7.13,.82,1.04,.27);
    wall(s*3.94,s*7.16,4.89,5.07,.15);
    wall(s*5.68,s*5.96,-7.98,-1.81);
    wall(s*5.68,s*5.96,-20.48,farWall);
    wall(s*2.16,s*5.68,-7.67,-7.27,1.13);
    wall(s*2.83,s*5.04,-6.99,-4.77,1.17);
    wall(s*2.03,s*2.21,-16.91,farWall,3.99);
    wall(s*4.46,s*5.7,-16.91,farWall);
  }
  wall(-3.43,3.43,4.99,6.16,-1.68);
  wall(-4.61,4.61,4.76,5,.04);
  wall(-5.7,5.7,-20.67,-20.45);
  wall(-2.2,2.2,-17.13,-16.62,upper+1.03);
  wall(-39.31,-39.05,farWall,nearWall);
  wall(-39.1,-5.6,farWall-.2,farWall);
  wall(-39.1,-5.6,nearWall,nearWall+.2);
  wall(5.65,37.3,farWall-.2,farWall);
  wall(5.66,6.12,nearWall,-1.79);
  wall(20.4,21.9,nearWall,-.12);
  wall(36.63,37.95,nearWall,-.12);
  for(const r of classrooms){
    wall(r.left,r.door-r.half,nearWall,nearWall+.21);
    wall(r.door+r.half,r.right,nearWall,nearWall+.21);
    wall(r.left,r.right,-.55,-.33);
    wall(r.left+.86,r.left+1.65,r.consoleZ-.76,r.consoleZ+.76,1.25);
    rows(r,(x,y,z)=>wall(x-.47,x+.24,z-.33,z+.33,y+1.27,y-.85).cameraPass=true);
  }
  wall(11.22,12.38,-11.15,-10.66,1.02);
  wall(16.55,17.62,-8.47,-7.94,.94);
  wall(-7.41,-6.11,-11.14,-10.36,2.03);
  wall(17.91,18.1,-7.75,-5.32,1.57);
  wall(17.94,18.13,-5.39,-4.37,1.57);
  wall(19.61,20.41,-6.68,-5.29,1.57).cameraPass=true;
  wall(37.27,43.77,-7.94,-7.72);
  wall(37.26,37.79,-15.4,farWall);
  wall(37.39,43.7,-15.44,-15.21);
  wall(39.64,43.65,-13.23,-12.99);
  wall(39.64,39.85,-13.2,-10.81);
  wall(43.51,43.74,-15.39,-7.93);
  wall(39.8,43.6,-10.86,-10.62);
  const building=world.findNamed('Fondren Science');
  building.arrival=[X,Z+16.5,Math.PI];
  (world.doorPts ||= []).push([X,Z+1,9,0,1,1,0,7,true,'campus']);
  for(const [name,x,z,yaw] of [
    ['Fondren Science Lobby',0,-4,Math.PI],
    ['Fondren Science 153',17.34,-4.12,-Math.PI/2],
    ['Fondren Science 152',33.9,-4.15,-Math.PI/2]
  ]){
    world.addZone(name,rect(x-1,x+1,z-1,z+1));
    Object.assign(world.named[0],{arrival:[X+x,Z+z,yaw,F+height(x,z)],sub:'Fondren Science · First floor'});
  }
  const entry=new T.Box3(new T.Vector3(X-1.18,F-.12,Z-2.04),new T.Vector3(X+1.18,F+2.74,Z-1.71));
  const view=new T.Frustum(), matrix=new T.Matrix4();
  let interior;
  const front=buildScienceFront(world);
  world.science={
    title:'Inside Fondren Science',
    open,inside,
    area(p){
      if(!inside(p))return null;
      const x=p.x-X,z=p.z-Z;
      const room=z>nearWall && classrooms.find(r=>x>r.left && x<r.right);
      const name=room?'Fondren Science '+room.number:x>wingEnd?'East Stair':
        x>5.7?'Science East Hall':x< -5.7?'Science West Hall':z<farWall?'Science Grand Stair':'Fondren Science Lobby';
      return {name,sub:'Fondren Science',kind:'place',major:false};
    },
    stairView(p){return flightAt(p.x-X,p.z-Z)?1:0;},
    stairDirection(p){
      const f=flightAt(p.x-X,p.z-Z);
      return f?Math.sign(f.b-f.a)*f.dz:0;
    },
    bodyHeight(p){return F+height(p.x-X,p.z-Z,true);},
    blocksCamera(p){
      const x=p.x-X,z=p.z-Z,y=p.y-F;
      if(Math.abs(x)<1.7 && z> -2.33)return y>2.57 || Math.abs(x)>1.05;
      if(Math.abs(x)<5.7)return y>(z<farWall?6.48:3.84);
      if(x>=wingEnd)return y>2.79;
      if(z>nearWall+.08)return y>3.47;
      return y>2.69;
    },
    update(p,camera,sky,frustum){
      const cam=camera.position,here=inside(p),viewing=inside(cam);
      const near=Math.hypot(p.x-X,p.z-Z+1.92);
      const crossing=(p.z-Z+1.92)*(cam.z-Z+1.92)<=0;
      const fraction=p.y>F+2 || p.y<F+porch-.25?0:crossing && near<4?1:1-smooth(near,2.3,4.35);
      front.swing(fraction);
      front.root.visible=Math.abs(cam.x-X)<310 && Math.abs(cam.z-Z)<310;
      if(!interior && (here || viewing || near<12 && p.y<F+4))interior=buildScienceInterior(world);
      if(!interior)return;
      let portal=false;
      if(fraction){
        if(!frustum){
          camera.updateMatrixWorld();
          view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        }
        portal=(frustum||view).intersectsBox(entry);
      }
      interior.root.visible=here || viewing || portal;
      if(!interior.root.visible)return;
      if(viewing)sky.rain.visible=false;
      if(here && viewing && !portal)world.root.visible=false;
      interior.update(p,cam,sky,frustum);
    }
  };
}
