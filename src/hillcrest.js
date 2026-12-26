// The two upper walks follow the perpendicular wings of Caruth. The
// lower floor, tiers and aisles share a centre just behind the arcade.
import * as T from 'three';
import {kitFor,wall,paving} from './eastWalk.js';
import {finish} from './centennialFinish.js';
import {bar} from './furniture.js';
import {terrainHeight} from './terrain.js';

const ox=166,oz=299,half=Math.PI/4;
const low=-11.02,high=-7.91,inner=19.1,outer=27.5;
const stone='#ddd4c3',lip='#f1e9d9',steel='#888782';
const point=(r,a)=>[ox+r*Math.cos(a),oz+r*Math.sin(a)];
const stairs=(h,i)=>low+(h-low)*i/24;

// Five ranges along each arc. Keep both end aisles parallel with the
// building and a central aisle of constant width between the seat banks.
function limits(r){
  const a=Math.asin(4.37/r),b=Math.asin(6.93/r),c=half-Math.asin(1.34/r);
  return [a,b,c,2*half-c,2*half-b,2*half-a];
}
function rim(x,z){
  const blend=T.MathUtils.smoothstep(Math.hypot(x-ox,z-oz),outer,31.74);
  return high+(terrainHeight(x,z)+.068-high)*blend;
}
export function buildHillcrest(world,e){
  const k=kitFor(world,'Hillcrest · auditorium court',finish);
  const {add,box,post}=k;
  const deck=e.F;
  world.belowHillcrest=(x,y,z)=>x>165 && x<186 && z>298 && z<319 && y<deck-1.11;
  // Project the limestone floor under the arches. Paired piers admit
  // the player up to the recessed doors on the lower level.
  box(new T.Color(9,0,0),21.15,.224,21.15,176.105,low-.112,309.12);
  world.addHeightPatch(165.53,186.68,298.55,319.69,()=>low);
  for(let i=-3;i<=3;i++){
    const u=i*2.39;
    world.addPolyCollider([[u-.335,.48],[u+.335,.48],[u+.335,4.47],[u-.335,4.47]].map(p=>e.at(...p)),deck-.82);
  }
  const frame=new T.MeshStandardMaterial({color:steel});
  for(let i=-3;i<3;i++){
    const u=(i+.5)*2.39;
    for(const a of [-.726,0,.726])e.box(frame,.051,2.5,.051,u+a,-3.046,1.067);
  }
  const boundary=(a,b)=>world.addPolyCollider([e.at(-7.5,a),e.at(7.5,a),e.at(7.5,b),e.at(-7.5,b)],deck+.8);
  boundary(.01,1.06);
  const fascia=boundary(4.15,4.5);
  fascia.minY=deck-.85;
  world.addHeightPatch(165,182,298,315,(x,z,ref)=>{
    const dx=x-171.4,dz=z-303.95;
    const u=(10.8*dx-10.3*dz)/Math.hypot(10.8,10.3),d=(10.3*dx+10.8*dz)/Math.hypot(10.8,10.3);
    return Math.abs(u)<=7.49 && d>=-.07 && d<=4.5 && (ref==null || ref>deck-1.11)?deck:null;
  });
  // The stair at each end rises from the garden level to the portico.
  // The parapet protects the drop to the seating below.
  for(const right of [true,false]){
    const p=(a,b)=>right?[ox+a,oz+b]:[ox+b,oz+a];
    const part=(color,a,b,l,w,y,h)=>{
      const [x,z]=p(a,b);
      box(color,right?l:w,h,right?w:l,x,y,z);
    };
    const barrier=(a,b,c,d,y)=>world.addPolyCollider([p(a,c),p(a,d),p(b,d),p(b,c)],y);
    const patch=(a,b,c,d,fn)=>{
      const [x,z]=p(a,c),[u,v]=p(b,d);
      world.addHeightPatch(x,u,z,v,(x,z,ref)=>fn(right?x-ox:z-oz,ref));
    };
    const end=right?29.4:30.35,start=end-3.24;
    const top=right?-7.92:-8.66,steps=right?7:10;
    // Meet the diagonal colonnade at its outer pier. A rectangular
    // corner here would bury the two end arches behind the wing walls.
    const corner=e.at(right?7.425:-7.425,4.48);
    const first=right?corner[0]-ox:corner[1]-oz;
    const back=e.at(right?7.425:-7.425,-.64);
    const wedge=[back,corner,p(first,-.59),p(first-3.9,-.59)];
    const shape=new T.Shape(wedge.map(([x,z])=>new T.Vector2(x,-z)));
    add(stone,new T.ExtrudeGeometry(shape,{depth:deck-low,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,low,0));
    world.addPolyCollider(wedge,deck);
    patch(first-3.92,first,-.55,3.36,(_,ref)=>ref==null||ref>deck-1.11?deck:null);
    part(wall,(first+start)/2,1.92,start-first,4.91,(deck+low)/2,deck-low);
    part(paving,(first+start)/2,1.94,start-first,4.89,deck-.059,.12);
    patch(first,start,-.46,4.37,()=>deck);
    const width=end-first;
    part(wall,(end+first)/2,4.16,width,.448,(low+deck+.95)/2,deck+.95-low);
    part(lip,(end+first)/2,4.16,width+.039,.529,deck+.962,.11);
    barrier(first,end,3.92,4.39,deck+1);
    const side=right?3.86:3.84;
    add(steel,bar([p(first,side)[0],deck+.79,p(first,side)[1]],[p(start,side)[0],deck+.79,p(start,side)[1]],.042));
    for(let i=0;i<steps;i++){
      const t=3.24/steps,a=start+(i+.5)*t,y=deck+(top-deck)*(i+1)/steps;
      part(stone,a,1.72,t,4.36,(low+y)/2,y-low);
    }
    patch(start,end,-.46,4,a=>deck+(top-deck)*(a-start)/3.24);
    const [x,z]=p(start,side),[u,v]=p(end,side);
    add(steel,bar([x,deck+.79,z],[u,top+.79,v],.041));
    for(let i=0;i<=steps;i+=steps)post(steel,.033,.82,i?u:x,(i?top:deck)+.41,i?v:z);
    // Tie this landing into the pavement at the surveyed grade.
    part(stone,end+.87,1.9,1.75,4.9,top-.33,.66);
    patch(end,end+1.74,-.55,4.35,()=>top);
  }
  // Each narrow strip has an indexed height in the collision function
  // below. The walking line interpolates successive risers for the camera.
  const faces=[],seams=[],nosing=[];
  function quad(list,a,b,c,d){list.push(...a,...b,...c,...a,...c,...d);}
  function arc(r,band,f,h){
    const a=limits(r);
    const [x,z]=point(r,a[band]+(a[band+1]-a[band])*f);
    return [x,typeof h==='number'?h:h(x,z),z];
  }
  for(let band=0;band<5;band++){
    const aisle=band%2===0,n=aisle?24:8,segments=aisle?4:19;
    for(let i=0;i<=n;i++){
      const r=inner+(outer-inner)*i/n,back=i===n?31.74:r+(outer-inner)/n;
      const h=i===n?high:stairs(high,(i+1)*24/n);
      const prev=i===n?high:stairs(high,i*24/n);
      const split=i===n?5:1;
      for(let j=0;j<segments;j++){
        const a=j/segments,b=(j+1)/segments;
        const at=(f,y)=>arc(r,band,f,y);
        if(i<n){
          quad(faces,at(b,h),at(a,h),at(a,prev-.04),at(b,prev-.04));
          quad(seams,arc(r-.005,band,a,h-.068),arc(r-.005,band,b,h-.068),arc(r-.005,band,b,h-.046),arc(r-.005,band,a,h-.046));
          quad(nosing,arc(r-.013,band,b,h),arc(r-.013,band,a,h),arc(r-.013,band,a,h-.047),arc(r-.013,band,b,h-.047));
        }
        for(let m=0;m<split;m++){
          const pt=(v,f)=>arc(r+(back-r)*v/split,band,f,i===n&&v>0?rim:h);
          quad(faces,pt(m,a),pt(m,b),pt(m+1,b),pt(m+1,a));
          if(i===n&&m===split-1)quad(faces,pt(m+1,b),pt(m+1,a),arc(back,band,a,low),arc(back,band,b,low));
        }
        if(!aisle && i<n)for(const edge of [0,1])if(j===0){
          const p=(r,y)=>arc(r,band,edge,y);
          quad(faces,p(r,h),p(back,h),p(back,prev-.15),p(r,prev-.15));
          quad(faces,p(r,prev-.15),p(back,prev-.15),p(back,h),p(r,h));
        }
      }
    }
  }
  for(const [array,c] of [[faces,stone],[seams,'#877d6e'],[nosing,lip]]){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(array,3));
    g.computeVertexNormals();add(c,g);
  }
  world.addHeightPatch(170.37,198,303.37,331,(x,z)=>{
    const dx=x-ox,dz=z-oz,r=Math.hypot(dx,dz);
    if(r>31.74)return null;
    if(r<inner)return low;
    if(r>=outer)return rim(x,z);
    const aisle=Math.min(dx,dz)<6.93 || Math.abs(dx-dz)<1.34*Math.SQRT2;
    const t=(r-inner)/(outer-inner);
    return low+(high-low)*(aisle?t:Math.ceil(8*t)/8);
  });
  for(const band of [0,2,4]){
    const at=(i)=>arc(inner+(outer-inner)*i/24,band,.5,stairs(high,i));
    for(let i=0;i<=24;i+=4){
      const [x,y,z]=at(i);
      post(steel,.032,1.01,x,y+.55,z,7);
      world.addCircleCollider(x,z,.044,y+1.03);
      if(i===24)continue;
      const [u,h,v]=at(i+4);
      add(steel,bar([x,y+1.04,z],[u,h+1.04,v],.042));
    }
  }
  k.finish();
}
