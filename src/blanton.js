// Blanton faces east down SMU Boulevard. The roof trace includes the
// colonnade, so the wall and player boundary stop behind that projection.
import * as T from 'three';
import { kitFor, face, rail, tuft, brick, paving, wall } from './eastWalk.js';
import { rect } from './eastWalkPlan.js';
import { box } from './classical.js';
import { bar, board } from './furniture.js';
import { terrainHeight, flattenTerrain } from './terrain.js';
import { pi,both } from './hallKit.js';
import { finish,pane } from './centennialFinish.js';
import { flowers, leafyBorder, hedgeRow } from './planting.js';

export const blanton='Laura Lee Blanton Building';
const stone='#e3dbca',cream='#f4ede1',iron='#242727',slate='#5b5456',glass='#33424a';
const plaza=-7.08, landing=plaza+3.24, axis=375.4;
const court=new T.Color(8,0,0);

export function prepareBlanton(world){
  // Level the promenade under the pool, leaving a short apron over the
  // transition to the existing north and south walks.
  flattenTerrain(rect(222,268,361,393),plaza-.219,5,(x,z)=>x>=222&&x<=268&&z>=361&&z<=393);
  // Survey grid samples beneath the amphitheater must clear the stage.
  const fan=[[163,296],[194,296],...Array.from({length:13},(_,i)=>[166+27*Math.cos(i*pi/24),299+27*Math.sin(i*pi/24)]),[163,328]];
  flattenTerrain(fan,-11.52,2.8,(x,z)=>x>163&&z>296&&Math.hypot(x-166,z-299)<27);
  const roads=world.data.roads.map(r=>{
    if(r.t!=='foot')return r;
    if(r.p[0]===201.2 && r.p[2]===177.2)return {...r,p:[201.2,302.4,196,301.3,177.2,301.1],covered:true};
    if(r.p[0]===169.1 && r.p[1]===309.6)return {...r,p:[168,309.6,167.8,329.9,166.8,338.6],covered:true};
    return r;
  });
  // Carry the garden crossing in front of the porch steps.
  for(const r of roads)if(r.p[0]===236.1 && r.p[1]===302.3 && r.p[2]===226.9){
    r.p=[236.1,302.3,234.2,304.9,226.9,305.56,220.4,305.49,205,302.4];
  }
  const path=(w,...p)=>roads.push({t:'foot',eastWalk:true,w,p});
  path(2.9,201.2,302.4,197.6,302.3,194.5,301.3);
  path(2.7,166.8,338.6,167.8,329.9,167.8,327.6);
  path(3,217.6,341.6,207,338.7,200.1,338.7);
  path(2.5,240.5,365,240.5,360.3,235.4,357.1);
  path(3.6,236.2,375.4,243.3,375.4);
  world.data={...world.data,roads};
}

export function nearBlanton(x,z){
  return (x>164 && x<199 && z>297 && z<333) || (x>199&&x<239&&z>302&&z<344)
    || (x>215 && x<281 && z>359 && z<394);
}
export function blantonTrees(list){
  for(let i=list.length-1;i>=0;i--)if(nearBlanton(...list[i]))list.splice(i,1);
  list.push([197.1,312.2,4.7,11.5],[192.5,325.2,4.5,12.5],[178.2,332.6,4.5,11],
    [206.7,319.5,5.2,11.4],[225.8,319.5,5.7,12],[225.9,333.8,4,9.5],
    [207.6,333,4.6,10.4],[215.4,311.5,3.68,8.2],[233.4,344,3.7,10.4]);
  for(const s of both)for(let j=0;j<9;j++){
    const x=300.7+j*10.2,z=378.38+s*(13.85+.86*Math.sin(j*14));
    if(!list.some(([u,v])=>Math.abs(x-u)<4.5 && Math.abs(z-v)<4.5))list.push([x,z,5.27+.61*Math.cos(j),10.84+Math.sin(j*4)]);
  }
  for(const s of both)for(let i=0;i<6;i++)list.push([224.65+i*10.25,377+s*(i<2?18.3:14.65),4.16+(i%3)*.44,10.2+i%3]);
}

function gable(f,w,base,rise,d,material){
  const shape=new T.Shape([new T.Vector2(-w,0),new T.Vector2(w,0),new T.Vector2(0,rise)]);
  f.geo(material,new T.ShapeGeometry(shape).translate(0,base,d));
  for(const s of both){
    const angle=-s*Math.atan2(rise,w),len=Math.hypot(w,rise);
    for(const [h,l,y,c] of [[.27,.52,0,stone],[.119,.68,.18,cream]])
      f.geo(c,box(len+.29,h,l).rotateZ(angle).translate(s*w/2,base+rise/2+y,d));
    const n=Math.ceil(w/.31);
    for(let j=0;j<n;j++){
      const t=(j+.5)/n;
      f.geo(cream,box(.16,.14,.18).rotateZ(angle).translate(s*w*t,base+rise*(1-t)-.176,d+.125));
    }
  }
}

function hall(world){
  const k=kitFor(world,blanton,finish),{box:slab,add}=k;
  const base=plaza-1.76,h=landing+13.4;
  const footprint=[[190.4,343.1],[213.4,343.1],[213.4,365],[222.4,365],[222.4,385.8],
    [213.4,385.8],[213.4,407.4],[190.4,407.4],[190.4,385.8],[181.75,385.8],[181.75,365],[190.4,365]];
  const shell=world.addPolyCollider(footprint,h+4.5,blanton);
  shell.binfo={pts:footprint,F:landing,top:h,ridge:h+4.5,cx:201.9,cz:axis,gmin:base,style:'campus',area:1810,name:blanton,bespoke:true,main:true};
  world.bInfo.push(shell.binfo);
  const approach=footprint.map(([x,z])=>[x===222.4?245.3:x,z]);
  world.named.push({name:blanton,pts:approach,minx:181.75,maxx:245.3,minz:343.1,maxz:407.4,
    h,floor:landing,cx:201.9,cz:axis,arrival:[244.45,axis,-pi/2],sub:'SMU Boulevard'});
  function mass(x,z,w,l,top){
    slab(brick,w,top-landing+.15,l,x,(top+landing-.15)/2,z);
    slab(wall,w+.15,landing-base,l+.15,x,(base+landing)/2,z);
    for(const [y,b,r,c] of [[landing,.21,.43,stone],[top-.45,.19,.41,stone],[top-.2,.24,.78,cream],[top,.12,1,stone]])
      slab(c,w+r,b,l+r,x,y,z);
  }
  mass(201.9,375.25,23,64.3,h-.14);
  mass(202.075,axis,40.65,20.8,h);
  for(const s of both){
    add(slate,box(12.83,.18,65.05).rotateZ(-s*.35).translate(201.9+s*5.94,h+2.02,375.25));
    add(slate,box(41.42,.17,11.76).rotateX(s*.41).translate(202.075,h+2.24,axis+5.34*s));
    const z=s<0?343.1:407.4;
    const end=face(k,201.9,landing,z,s<0?pi:0);
    gable(end,11.65,13.14,4.45,.05,brick);
    for(const side of both){
      end.panel(brick,1.13,6.1,1.19,.76*side,16.46,-.68);
      end.panel(stone,1.22,.17,1.28,.76*side,19.57,-.68);
    }
    end.panel('#352d28',.42,3,.14,0,15.6,.15);
    for(let j=-2;j<=2;j++)for(let i=0;i<3;i++)end.sash(j*3.77,2.04+4.18*i,1.42,2.39);
    const edge=face(k,201.9,landing,z+s*.13,s<0?pi:0);
    for(const side of both)for(let j=1;j<=2;j++)edge.sash(side*j*3.77,-1.6,1.28,1.71);
    edge.door(0,-3.24,cream,true);
    // Shallow round canopy over the end doors.
    for(const [r,dy,len,c] of [[3.24,.28,.43,stone],[3.4,.62,.22,cream],[3.53,.78,.12,stone]])
      edge.geo(c,new T.CylinderGeometry(r,r,len,28,1,false,-pi/2,pi).translate(0,dy,0));
    for(const side of both){
      const x=201.9+side*2.3;
      k.post(stone,.215,3.94,x,landing-1.51,z+s*1.69);
      world.addCircleCollider(x,z+s*1.69,.23,landing+.34);
    }
    for(const side of both){
      const x=201.9+side*11.5;
      const wing=face(k,x,landing,axis+s*21.19,side*pi/2);
      for(let j=-2;j<=2;j++){
        const u=3.91*j;
        wing.sash(u,-1.73,1.23,1.86);
        for(let i=0;i<3;i++){
          wing.sash(u,2.11+i*4.22,1.47,2.41,false,i===0&&j%2?'#918f82':glass);
          wing.panel(cream,1.83,.125,.21,u,3.4+i*4.22,.098);
        }
      }
      const ret=face(k,side>0?217.9:186.07,landing,axis+s*10.4,s<0?pi:0);
      for(const j of both)for(let i=0;i<3;i++)ret.sash(j*1.86,2.11+i*4.22,1.34,2.32);
    }
  }
  const front=face(k,222.4,landing,axis,pi/2);
  const back=face(k,181.75,landing,axis,-pi/2);
  for(const f of [front,back]){
    gable(f,10.66,13.39,4.76,.06,brick);
    for(let i=-2;i<=2;i++)for(let j=0;j<3;j++){
      if(!i&&!j)continue;
      f.sash(i*3.54,2.16+4.2*j,1.51,2.53,false,j===0&&Math.abs(i)===1?'#c2bfb4':j===2?'#27313a':pane);
      f.panel(cream,1.86,.163,.206,i*3.54,3.54+4.2*j,.099);
    }
  }
  // Student entrance opposite the visitor portico and landings at the
  // two end doors. Walkable steps bridge the small site grade changes.
  back.door(0,-3.24,cream,true);
  for(const [x,z,a,drop] of [[181.75,axis,-pi/2,1.05],[201.9,343.1,pi,.62],[201.9,407.4,0,.88]]){
    const f=face(k,x,plaza,z,a);
    const approach=(px,pz)=>(px-x)*Math.sin(a)+(pz-z)*Math.cos(a);
    const steps=Math.ceil(drop/.165),length=1.22+steps*.36;
    for(let i=0;i<=steps;i++){
      const d=i===0?.59:1.22+(i-.5)*.36;
      f.panel(paving,3.8,1.42,i===0?1.26:.36,0,-.71-drop*i/steps,d);
    }
    world.addHeightPatch(x-4,x+4,z-4,z+4,(px,pz)=>{
      const d=approach(px,pz);
      if(d<0||d>length||Math.abs((px-x)*Math.cos(a)-(pz-z)*Math.sin(a))>1.91)return null;
      return plaza-drop*Math.max(0,d-1.22)/(length-1.22);
    });
  }
  front.door(0,0,'#333234',true);
  front.panel('#27333b',2.09,.85,.15,0,3,.091);
  for(const s of both)front.panel(cream,.27,3.57,.42,s*1.25,1.79,.21);
  front.panel(stone,3.36,.26,.79,0,3.56,.31);
  gable(front,1.56,3.7,.68,.4,cream);
  front.geo('#473732',new T.CircleGeometry(.229,20).translate(0,3.93,.78));
  front.geo('#a78b56',new T.TorusGeometry(.207,.022,5,20).translate(0,3.93,.797));
  for(const s of both){
    front.panel(cream,.096,2.59,.149,s*.984,1.29,.257);
    front.panel('#a28458',.037,.756,.085,s*.095,1.19,.262);
    front.panel(cream,.052,2.59,.077,s*.044,1.29,.231);
    for(let j=0;j<3;j++)front.panel('#22333a',.786,.53,.053,s*.52,.55+.696*j,.24);
  }
  for(const d of [1.84,4.76]){
    for(const u of [-7.02,-3.51,0,3.51,7.02]){
      k.post('#53483e',.153,.076,222.4+d,landing+12.26,axis-u);
      k.post('#ffecd2',.113,.043,222.4+d,landing+12.207,axis-u);
    }
  }
  for(const s of both)front.panel('#ece4d5',.19,.21,8.04,s*9.82,12.174,4.05);


  const start=230.65,end=237.49;
  slab(wall,start-222.35,landing-base,20.63,(222.35+start)/2,(base+landing)/2,axis);
  slab(paving,8.25,.16,20.62,226.525,landing-.08,axis);
  world.addHeightPatch(222.4,end,axis-10.3,axis+10.3,(x,z)=>x<=start?landing:landing-3.24*Math.min(1,(x-start)/(end-start)));
  for(let i=0;i<18;i++){
    const x=start+.38*(i+.5),y=landing-.18*i;
    slab(cream,.38,y-plaza+.17,20.3,x,(y+plaza-.17)/2,axis);
    slab('#b3a998',.025,.038,20.3,x+.191,y-.05,axis);
  }
  for(const s of both){
    const z=axis+10.28*s;
    slab(wall,8.26,landing-base+.46,.39,226.51,(landing+base+.46)/2,z);
    add(stone,box(7.84,.17,.52).rotateZ(-Math.atan2(3.24,6.84)).translate(234.07,landing-1.09,z));
    for(let j=0;j<18;j++)slab(stone,.38,3.78-.18*j,.39,start+.19+j*.38,plaza+1.89-.09*j,z);
    k.solid(222.5,end,z-.19,z+.19,landing+.53);
    for(const d of [3.54,9.39]){
      const u=axis+s*d;
      rail(k,start,u,end,u,landing,plaza);
      for(let i=0;i<7;i++)world.addCircleCollider(start+i*1.14,u,.062,landing+.93-.54*i);
    }
  }
  // Six Ionic columns. Paired volutes, stacked bases and deep shadow
  // under the dentil cornice are visible from across the basin.
  for(let j=0;j<6;j++){
    const u=(j-2.5)*3.52,x=229.16,z=axis-u;
    const profile=[[.91,0],[.91,.18],[.81,.22],[.86,.31],[.85,.39],[.71,.53],[.73,.6],[.69,.68],[.655,3.5],[.545,11.59],[.67,11.68],[.64,11.79],[.77,11.87],[.77,12.28]];
    add(cream,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),24).translate(x,landing,z));
    slab(stone,1.89,.18,1.89,x,landing+.09,z);
    slab(cream,1.88,.21,1.88,x,landing+12.29,z);
    for(const side of both){
      const a=z+side*.68;
      add(cream,new T.CylinderGeometry(.334,.334,1.37,18).rotateZ(pi/2).translate(x,landing+11.94,a));
      add('#baa990',new T.TorusGeometry(.212,.039,6,16).rotateY(pi/2).translate(x+.699,landing+11.94,a));
      add(cream,new T.SphereGeometry(.103,8,6).translate(x+.689,landing+11.94,a));
    }
    world.addCircleCollider(x,z,.735,landing+12.4);
  }
  for(const [y,l,w,c] of [[12.39,.24,20.11,stone],[13.03,1.04,19.92,cream],[13.61,.136,20.22,stone],[13.81,.22,20.56,cream]]){
    front.panel(c,w,l,8.18,0,y,4.09);
    front.panel(c,w,.085,.235,0,y-l/2,8.18);
  }
  for(let j=-31;j<=31;j++)front.panel(cream,.166,.17,.32,j*.322,13.606,8.246);
  gable(front,10.34,13.94,2.84,8.218,stone);
  for(const s of both)front.geo(cream,box(10.87,.157,8.43).rotateZ(-s*.268).translate(5.19*s,15.36,4.12));
  k.text('LAURA LEE BLANTON BUILDING',230.6,landing+13.06,axis,16.81,.86,pi/2);
  k.finish();
}

function bench(world,k,x,z,angle=0,y=terrainHeight(x,z)){
  const f=face(k,x,y,z,angle);
  f.geo(cream,board(2.37,.147,.547,.058).translate(0,.457,0));
  for(const s of both){
    f.panel(stone,.36,.106,.465,.741*s,.065,0);
    f.geo(stone,new T.CylinderGeometry(.168,.114,.35,10).translate(.741*s,.224,0));
  }
  world.addPolyCollider(rect(-1.17,1.17,-.27,.27).map(([u,d])=>[x+Math.cos(angle)*u+Math.sin(angle)*d,z+Math.cos(angle)*d-Math.sin(angle)*u]),y+.53);
}

function fountain(world){
  const k=kitFor(world,'Blanton · Boulevard fountain',finish);
  const {box:slab,post,solid,add}=k;
  slab(court,44,.23,29.4,245,plaza-.115,377);
  world.addHeightPatch(223,267,362.3,391.7,()=>plaza);
  // The mapped water plane is shared with the normal reflection pass.
  // The clips show dormant brass nozzles, no plume or spray.
  const x=253.25,z=377.05,y=plaza+.235;
  for(const s of both)for(const along of [true,false]){
    const cx=x+(along?0:s*6.55),cz=z+(along?s*7.075:0);
    const w=along?13.7:.6,d=along?.65:13.5;
    slab('#725851',w,.352,d,cx,plaza+.157,cz);
    for(let i=-5;i<=5;i++)slab('#55403b',along?.016:w+.008,.311,along?d+.008:.016,cx+(along?i*1.18:0),plaza+.157,cz+(along?0:i*1.18));
    slab('#baa899',w+.013,.083,d+.013,cx,plaza+.374,cz);
    slab('#93746a',w+.027,.051,d+.027,cx,plaza+.429,cz);
    if(!along)for(let j=-6;j<=6;j++){
      slab('#483e36',.14,.011,.952,cx+s*.716,plaza+.004,z+j);
      for(let m=-5;m<=5;m++)slab('#887e74',.14,.011,.023,cx+s*.716,plaza+.012,z+j+m*.082);
    }
  }
  solid(246.4,260.1,369.65,384.45,plaza+.46);
  for(const [n,r] of [[1,0],[7,1.38],[14,2.82]]){
    for(let i=0;i<n;i++){
      const u=x+r*Math.sin(i*2*pi/n),v=z+r*Math.cos(i*2*pi/n);
      for(const [c,rad,h,dy] of [['#2d2921',.224,.111,-.049],['#443d31',.167,.156,.01],['#ab8e52',.124,.097,.094],['#c6ae70',.085,.053,.161],['#353126',.052,.009,.189]])
        post(c,rad,h,u,y+dy,v,10);
    }
  }
  for(const s of both){
    for(let i=0;i<5;i++)bench(world,k,242.2+i*5.62,377+s*13.51,0,plaza);
    if(s<0)for(let j=0;j<2;j++){
      const xx=237.41+j*1.15;
      add(iron,new T.TorusGeometry(.334,.036,7,13,pi).translate(xx,plaza+.638,363.71));
      for(const t of both)post(iron,.036,.66,xx+t*.334,plaza+.32,363.71,7);
      solid(xx-.363,xx+.363,363.67,363.75,plaza+1);
    }
    for(let j=0;j<3;j++)bench(world,k,217.21+j*2.98,axis+s*16.12);
    for(let j=0;j<13;j++){
      const u=242+j*2.15,v=377+s*15.19;
      tuft(k,u,terrainHeight(u,v),v,.53);
    }
  }
  // Square granite piers frame the boulevard sightline.
  for(let j=-3;j<=3;j++){
    const u=265.61,v=z+j*3.55;
    slab('#826961',.72,.745,.72,u,plaza+.372,v);
    slab('#b5977c',.77,.073,.77,u,plaza+.778,v);
    solid(u-.36,u+.36,v-.36,v+.36,plaza+.81);
  }
  k.finish();
}

// The south entrance lines up with the mapped doorway at the end of
// the garden spoke. Its proportions are estimated from the oblique view.
function embrey(world,k){
  const b=world.findNamed('J. Lindsay Embrey Engineering Building');
  if(!b)return;
  const x=227.34,z=299.70,y=b.floor,h=b.h-y;
  const f=face(k,x,y,z,0),{panel,sash,geo}=f;
  const height=terrainHeight(x,304.26)+.15;
  panel(wall,19.31,5.79,3.21,0,1.3,-1.607);
  panel(brick,19.16,h-4.1,3.21,0,(h+4.1)/2,-1.614);
  panel(cream,19.56,.176,3.42,0,4.21,-1.606);
  panel(cream,19.86,.32,3.66,0,h-.19,-1.54);
  gable(f,9.89,h,5.25,.067,brick);
  for(const s of both){
    geo(slate,box(11.47,.187,7.21).rotateZ(-s*.49).translate(s*5,h+2.65,-3.56));
    for(const u of [1.86,5.76,8.09]){
      sash(s*u,6.45,1.28,2.24);
      sash(s*u,h-2.11,1.28,2.24);
    }
    sash(s*7.68,1.78,1.37,2.48);
    panel('#514135',.65,.91,.09,s*2.37,1.58,.064);
  }
  geo('#272522',new T.CircleGeometry(.914,28).translate(0,h+1.52,.148));
  geo(stone,new T.TorusGeometry(.944,.105,6,28).translate(0,h+1.52,.181));
  for(let i=0;i<4;i++){
    geo(cream,box(.27,.38,.191,0,1.01,.236).rotateZ(i*pi/2).translate(0,h+1.52,0));
    const u=(i-1.5)*3.18;
    const profile=[[.62,0],[.62,.22],[.53,.26],[.58,.34],[.47,.46],[.41,8.34],[.54,8.47],[.56,8.59]];
    geo(cream,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),18).translate(u,0,1.97));
    panel(stone,1.28,.164,1.28,u,8.635,1.97);
    world.addCircleCollider(x+u,z+1.97,.52,y+8.64);
  }
  f.door(0,0,cream,true);
  panel(stone,11.53,.82,2.94,0,9.11,1.39);
  for(const dy of [8.78,9.44,9.66])panel(cream,11.94,.138,3.11,0,dy,1.42);
  panel(stone,11.84,1.68,2.82,0,-.85,1.4);
  for(let j=0;j<6;j++){
    const top=(height-y)*(j+1)/6;
    panel(stone,11.85,top+1.76,.313,0,(top-1.76)/2,2.81+(j+.5)*.313);
  }
  for(const s of both)rail(k,x+s*5.83,z+2.8,x+s*5.83,z+4.68,y,height);
  world.addHeightPatch(x-5.92,x+5.92,z,z+4.69,(_,d)=>y+(height-y)*Math.max(0,(d-z-2.81)/1.878));
  k.solid(x-9.61,x+9.61,z-3.17,z+.023,b.h);
}

function garden(world){
  const k=kitFor(world,'Engineering garden',finish);
  embrey(world,k);
  const x=216.25,z=324.6,blooms=[],plants=[],tints=[],hedges=[];
  function bush(u,h,v,r,i){
    plants.push(new T.Matrix4().makeScale(r,r*.77,r).setPosition(u,h,v));
    tints.push(new T.Color(['#759553','#91a249','#506c3b','#a0ab68'][i%4]));
  }
  // The radial paths in the survey circle a planted island with a low,
  // split-face stone rim. Leave the spokes and the fire lane clear.
  for(const [cx,cz,r,n] of [[x,z,3.51,39],[206.7,319.5,1.95,22],[225.8,319.5,1.95,22]]){
    const y=terrainHeight(cx,cz);
    k.post('#392c24',r,.47,cx,y-.078,cz,n);
    for(let i=0;i<n;i++){
      const a=i*2*pi/n,u=cx+r*Math.sin(a),v=cz+r*Math.cos(a),h=terrainHeight(u,v);
      k.add(i%3?stone:'#c6baa7',box(r*2*pi/n-.015,.408+.058*Math.sin(i*7),.36+.065*Math.cos(i*1.4)).rotateX(.047*Math.sin(i)).rotateY(a).translate(u,h+.098,v));
    }
    for(let j=0;j<n*2;j++){
      const a=2.4*j,d=(r-.4)*Math.sqrt((j+.5)/(n*2));
      const u=cx+Math.sin(a)*d,v=cz+Math.cos(a)*d;
      const tall=Math.sin(u*1.3+v*.7)>.28;
      tuft(k,u,y+.115,v,tall?.63+.34*Math.cos(j*7):.263+.12*Math.sin(j*4));
      bush(u,y+.29,v,.389+.101*Math.sin(j*17),j);
      if(!tall)bush(u+.175,y+.218,v+.186,.295,j+2);
      if(j%3===0)blooms.push([u,y+.175,v,j%2?'#ddcd8c':'#aa84cf']);
    }
    world.addCircleCollider(cx,cz,r+.16,y+.52);
  }
  for(const s of both){
    bench(world,k,209.1,324.6+s*2.07);
    bench(world,k,224,324.6+s*2.07);
    const a=s*.224;
    bench(world,k,216.4+11.14*Math.sin(a),324.61+14.46*Math.cos(a),a);
  }
  for(const side of both)for(let j=0;j<7;j++){
    const a=side*(.72+.126*j);
    const u=x+11.13*Math.sin(a),v=z-13.69*Math.cos(a);
    hedges.push({m:new T.Matrix4().makeRotationY(pi/2-a).setPosition(u,terrainHeight(u,v)-.065,v),c:new T.Color('#617d34')});
  }
  for(let j=0;j<13;j++){
    const a=.12+j*.103,u=166+32.99*Math.cos(a),v=299+32.99*Math.sin(a);
    hedges.push({m:new T.Matrix4().makeRotationY(-a).setPosition(u,terrainHeight(u,v)-.073,v),c:new T.Color('#50632d')});
    for(let i=-3;i<=3;i++){
      const t=a+i*.014;
      bush(166+32.24*Math.cos(t),terrainHeight(u,v)+.126,299+32.24*Math.sin(t),.382,i+3);
    }
  }
  hedgeRow(world.root,hedges,.79,.664,1.62);
  leafyBorder(world.root,plants,tints);
  flowers(world.root,blooms);
  // Red fire-lane stripe following the turn toward Caruth.
  const line=[[202.74,318],[201.15,324.5],[201.17,330.4],[203,335],[200.1,337.55],[190,337.55],[180,337.55],[168,337.55]];
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[c,d]=line[i],n=Math.ceil(Math.hypot(c-a,d-b));
    const pos=t=>[a+t*(c-a),b+t*(d-b)];
    for(let j=0;j<n;j++){
      const [u,v]=pos(j/n),[q,r]=pos((j+1)/n);
      const y=world.groundHeight(u,v),h=world.groundHeight(q,r);
      k.add('#ad413b',box(.107,.018,Math.hypot(q-u,r-v,h-y)+.013).rotateX(Math.atan2(y-h,Math.hypot(q-u,r-v))).rotateY(Math.atan2(q-u,r-v)).translate((u+q)/2,.008+(h+y)/2,(v+r)/2));
    }
  }
  k.finish();
}

export function buildBlanton(world){
  hall(world);
  fountain(world);
  garden(world);
  for(const [name,area,arrival,sub] of [
    ['Blanton Fountain',rect(245.3,268,366,388),[245.67,377.05,pi/2],'SMU Boulevard'],
    ['Engineering Garden',rect(200,233,306,341),[216.37,329.87,pi],'Between Blanton and Caruth Hall']
  ]){
    world.addZone(name,area);
    Object.assign(world.named[0],{arrival,sub});
  }
}
