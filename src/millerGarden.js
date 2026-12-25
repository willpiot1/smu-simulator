import * as T from 'three';
import { NOISE, scan } from './pbr.js';
import { flowers, mulchMaterial, trailingPlants } from './planting.js';

// Metres in the courtyard's local frame. The end gaps keep a walkable
// line from the Boulevard through the lawn to the glass pavilion.
export const oval={x:56,z:351,a:12.55,b:8.2,y:-8.23+.053};
const {x:cx,a,b}=oval;
export const gardenWalk=Array.from({length:56},(_,i)=>{
  const theta=Math.PI*2*i/56;
  return [cx+15.54*Math.cos(theta),oval.z+10.87*Math.sin(theta)];
});

// Students enter between the planters, approach Crow, then return
// past the north border on a separate line from the oval circuit.
export const crowWalk=[
  [33,.35],[40,.35],[41.6,2.7],[43.4,6.2],[46.3,9.78],[49,11.62],
  [54,12.45],[57,12.85],[56.4,14.14],[55.6,14.94],[54,14.9],[53.2,13.14],
  [42.1,11.94],[40.6,8.17],[36,7.68],[32.8,6.3],[32.1,1.15]
].map(([x,z])=>[x,oval.z+z]);

function turf() {
  const m=new T.MeshStandardMaterial({roughness:.98,map:scan('turfD')});
  m.onBeforeCompile=sh=>{
    sh.uniforms.uGrassNormal={value:scan('turfN')};
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D uGrassNormal;
      ${NOISE}`)
      .replace('#include <map_fragment>',`
        vec2 p=vMapUv;
        vec3 t=mix(texture2D(map,p*.32).rgb,texture2D(map,mat2(.7,-.7,.7,.7)*p*.185).rgb,.39);
        float dry=fbm2(p*.22+.27*vnoise(p*.61));
        float blade=fbm2(p*1.37);
        float grain=sin(1.62*p.x+blade*.36);
        float wear=1.-smoothstep(.0,.85,(1.-length(p/vec2(${a},${b})))*9.);
        float value=mix(.72,1.24,blade)*(.87+.22*dry+.046*grain);
        vec3 grass=mix(vec3(.64,.95,.42),vec3(1.19,1.08,.71),smoothstep(.32,.82,dry+.13*wear));
        diffuseColor.rgb=t*grass*value;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 fiber=texture2D(uGrassNormal,vMapUv*.32).rg*2.-1.;
        normal=normalize(normal+mat3(viewMatrix)*vec3(fiber.x,0.,fiber.y)*.38);
      `)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        reflectedLight.directSpecular*=.13;
        reflectedLight.indirectSpecular*=.18;`);
  };
  return m;
}

export function buildGarden({world,Y,Z,add,box,text,solid,materials,rand}) {
  const {stone,trim,cream}=materials;
  const bed=mulchMaterial();
  const plants=[], blooms=[];
  const plant=(x,z,y,r,h)=>{
    const m=new T.Matrix4().makeRotationY(rand()*6.28).scale(new T.Vector3(r,h,r)).setPosition(x,Y+y,Z+z);
    plants.push({m,c:new T.Color(.63+rand()*.55,.72+rand()*.53,.55+rand()*.52)});
  };
  // Elliptical bands have independent inner and outer radii so the stone
  // edging remains a uniform width all around the walk.
  function band(material,start,end,height,from=0,to=Math.PI*2) {
    const count=Math.ceil((to-from)*35);
    const g=new T.RingGeometry(1,2,count,1,from,to);
    const pos=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<pos.count;i++){
      const t=from+(to-from)*(i%(count+1))/count;
      const d=i<=count?start:end;
      const x=(a+d)*Math.cos(t),z=(b+d)*Math.sin(t);
      pos.setXYZ(i,x,-z,0); uv.setXY(i,x,z);
    }
    // Flip winding after converting polar coordinates to the ground plane.
    const index=g.index.array;
    for(let i=0;i<index.length;i+=3) [index[i+1],index[i+2]]=[index[i+2],index[i+1]];
    add(material,g.rotateX(-Math.PI/2).translate(cx,height,0));
  }
  const grass=new T.CircleGeometry(1,220);
  const p=grass.attributes.position,uv=grass.attributes.uv;
  for(let i=0;i<p.count;i++) uv.setXY(i,p.getX(i)*a,-p.getY(i)*b);
  add(turf(),grass.scale(a,b,1).rotateX(-Math.PI/2).translate(cx,.053,0));
  world.addHeightPatch(cx-a,cx+a,Z-b,Z+b,(x,z)=>((x-cx)/a)**2+((z-Z)/b)**2<=1?oval.y:null);
  band(stone,-.012,.094,.045);
  const gap=.175;
  for(const s of [-1,1]){
    const theta=s<0?Math.PI:0;
    band(bed,.084,1.03,.029,theta+gap,theta+Math.PI-gap);
    band(cream,1.025,1.108,.05,theta+gap,theta+Math.PI-gap);
    // Two staggered rows of low groundcover with exposed mulch in the gaps.
    for(let i=0;i<100;i++) for(const offset of [.33,.75]){
      const t=gap+(Math.PI-2*gap)*(i+rand()*.76+.12)/100;
      const r=offset+rand()*.12-.06;
      plant(cx+(a+r)*Math.cos(t),s*(b+r)*Math.sin(t),.112,.184+rand()*.092,.098+rand()*.105);
    }
    for(const side of [-1,1]) {
      box(stone,cx+side*(a+.56)*Math.cos(gap),.02,s*(b+.56)*Math.sin(gap),1.13,.072,.11,-s*side*gap);
    }
    // Limestone planter walls at the two entrances, facing the forecourt.
    for(const [mid,w] of [[s<0?3.31:3.95,s<0?3.94:2.66],[9.92,1.16]]) {
      const z=mid*s;
      box(stone,38,.279,z,.28,.558,w);
      box(trim,38,.588,z,.304,.064,w+.02);
      for(const side of [-1,1]) {
        box(cream,37.853,.279,z+side*w*.293,.015,.535,.016);
        box(stone,38.78,.165,z+side*(w/2-.064),1.33,.33,.126);
      }
      box(bed,38.79,.139,z,1.36,.242,w-.24);
      box(stone,39.5,.1,z,.136,.2,w);
      solid(37.86,z-w/2,1.72,w,.621);
      if(w>3) text('KATY AND KYLE MILLER COURTYARD',37.836,.312,z+.156,w-.62,.214);
      for(let i=0;i<Math.floor(w*4);i++) {
        const u=z+(i+.55)*(w-.52)/Math.floor(w*4)-(w-.52)/2;
        for(const x of [38.38,39.19]) plant(x,u,.389,.226+rand()*.104,.167+rand()*.088);
        blooms.push([38.77,Y+.398+rand()*.059,Z+u,i%6?'#e91647':'#f9ead8']);
      }
    }
    // Separate evergreen borders along the Crow and Maguire walks,
    // leaving a wider crossing at each front door.
    for(const [x,len] of [[48.5,8.2],[68.4,6.2]]) {
      const w=s*14.2;
      box(bed,x,.039,w,len,.085,1.34);
      box(cream,x,.059,w-s*.71,len,.127,.093);
      for(let i=0;i<len/.28;i++) {
        const u=x-len/2+.14+.28*i;
        for(const k of [-1,1]) plant(u,w+.294*k,.2,.282+rand()*.13,.176+rand()*.177);
      }
    }
    // The two rows of benches by Fincher sit in front of an evergreen bed.
    box(bed,79.65,.035,7.86*s,1.27,.1,8.73);
    for(let i=0;i<32;i++) {
      const w=s*(3.78+i*.263);
      plant(79.45+rand()*.42,w,.22,.362,.26+rand()*.16);
    }
  }
  trailingPlants(world.root,plants);
  flowers(world.root,blooms);
}
