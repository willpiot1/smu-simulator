import * as T from 'three';
import { kit, both, pi } from './hallKit.js';
import { box as block } from './classical.js';
import { bar, rod, board } from './furniture.js';
import { inscription } from './coxFinish.js';
import { surfaceMaterial,scan } from './pbr.js';
import { flowers } from './planting.js';
import { terrainHeight } from './terrain.js';
import { deck, patio, shaddock, flights, rect, inWalk } from './eastWalkPlan.js';

export { kitFor, face, rail, tuft, brick, paving, wall, light };
const iron='#252827',stone='#d6cbb6',ivory='#f4eee1',glass='#33404a',dark='#151d21',cap='#e6dbc6';
const gravel=new T.Color(5,0,0), light=new T.Color(6,0,0);
const brick=Symbol(), paving=new T.Color(3,0,0), wall=new T.Color(4,0,0);

// Batch trim and furniture separately from the running-bond masonry.
// Shade the patio below grade even when the realtime sun map is disabled.
function finishMaterial(mat,trim){
  const setup=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'eastWalk'+trim;
  mat.onBeforeCompile=function(sh,renderer){
    setup.call(this,sh,renderer);
    sh.vertexShader='varying vec3 walkP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n walkP=position;');
    sh.uniforms.walkStone={value:scan('concreteD')};
    sh.fragmentShader='varying vec3 walkP; uniform sampler2D walkStone;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      ${trim?`
        if(diffuseColor.r>5.5){
          diffuseColor.rgb=vec3(9.,8.,6.2);
        }else if(diffuseColor.r>4.5){
          vec2 uv=walkP.xz;
          vec3 grit=texture2D(walkStone,uv*.86).rgb;
          vec3 mottling=texture2D(walkStone,uv*.123).rgb;
          diffuseColor.rgb=vec3(.5,.382,.237)*(.28+grit*1.69)*(.68+mottling);
          vec2 grain=uv*39.;
          vec2 footprint=fwidth(grain);
          float fleck=fract(dot(fract(floor(grain)*vec2(.1387,.09731)),vec2(115.83,48.9)));
          diffuseColor.rgb*=1.+(fleck-.5)*.68*(1.-smoothstep(.5,1.45,max(footprint.x,footprint.y)));
        }else if(diffuseColor.r>2.){
          bool vertical=diffuseColor.r>3.5;
          vec2 uv=vertical?vec2(walkP.x+walkP.z,walkP.y):walkP.xz;
          vec2 grid=uv/(vertical?vec2(1.25,.55):vec2(2.5,2.));
          vec2 aa=fwidth(grid);
          vec2 line=smoothstep(vec2(.0006),aa+.005,abs(fract(grid+.5)-.5));
          vec3 grit=texture2D(walkStone,uv*.38).rgb;
          diffuseColor.rgb=vec3(.54,.496,.42)*(.59+grit*1.12)*(walkP.y< -10.254?1.:.61+.39*line.x*line.y);
        }`:''}
      if(walkP.x>95. && walkP.z<217. && walkP.z>187.){
        float under=1.-smoothstep(1.6,3.3,abs(walkP.z-202.));
        float shade=smoothstep(111.42,112.36,walkP.x);
        if(walkP.x>112.3 && walkP.y< -1.){
          vec2 gap=vec2(walkP.x-114.25,mod(walkP.z+2.,8.)-4.);
          diffuseColor.rgb*=.6+.64*exp(-.47*dot(gap,gap))*vec3(1.,.91,.77);
        }
        float sun=smoothstep(-9.3,-6.33,walkP.y);
        diffuseColor.rgb*=mix(.71-.27*under,1.,sun)*(1.-.38*shade);
        diffuseColor.rgb*=.69+.31*smoothstep(-10.36,-9.82,walkP.y);
        if(walkP.y< -10.254){
          // Reddish pavers and soft contact around the rows of cafe tables.
          vec2 q=walkP.xz*vec2(4.,8.);
          vec2 aa=fwidth(q);
          q.x+=.5*mod(floor(q.y),2.);
          vec2 d=smoothstep(vec2(.001),aa+.041,abs(fract(q+.5)-.5));
          vec2 dist=abs(walkP.xz-vec2(106.19,202.));
          float x=min(abs(dist.x-2.81),abs(walkP.x-114.65));
          float z=min(abs(dist.y-4.62),abs(dist.y-11.17));
          float ao=1.-.64*exp(-.67*x*x-1.23*z*z);
          diffuseColor.rgb*=vec3(.74,.48,.424)*ao*(.88+.12*d.x*d.y);
        }
      }
    `);
  };
  return mat;
}
function kitFor(world,name,shade=finishMaterial){
  const detail=kit(world.root,0,name,shade(new T.MeshStandardMaterial({vertexColors:true,roughness:.79}),true),0,0);
  const masonry=kit(world.root,0,name+' · Brick',shade(surfaceMaterial('brick',{color:'#eac7aa',scale:1.05}),false),0,0);
  const add=(c,g)=>c===brick?masonry.add('#fff',g):detail.add(c,g);
  const box=(c,...args)=>add(c,block(...args));
  function solid(a,b,c,d,h=30,min=-100){
    const item=world.addPolyCollider(rect(a,b,c,d),h);
    item.minY=min;
    return item;
  }
  function text(label,x,y,z,w,h,angle){
    const m=new T.Mesh(new T.PlaneGeometry(w,h),inscription(label,w/h));
    m.rotation.y=angle;m.position.set(x,y,z);
    detail.root.add(m);
  }
  function finish(){
    for(const part of [detail,masonry]){
      const root=part.finish();
      for(const child of root.children)if(!child.material.transparent){
        child.castShadow=child.receiveShadow=true;
        child.userData.staticTile=true;
      }
    }
  }
  return {box,add,solid,text,finish,post:detail.post,polygon:world.addPolyCollider.bind(world)};
}

// Local +z points out of the facade. One set of joinery parts works on
// both sides of the court as well as on the two ends of the walk.
function face(k,x,y,z,angle){
  const geo=(c,g)=>k.add(c,g.rotateY(angle).translate(x,y,z));
  const panel=(c,...args)=>geo(c,block(...args));
  function sash(u,v,w,h,round=false,tint=glass){
    panel(iron,w+.17,h+.14,.08,u,v,.045);
    panel(ivory,w+.087,h+.07,.081,u,v,.083);
    panel(tint,w-.075,h-.061,.025,u,v,.136);
    for(let i=-1;i<=1;i++)panel(ivory,.026,h,.025,u+i*w*.245,v,.157);
    for(let i=-2;i<=2;i++)panel(ivory,w,i===0?.069:.027,.029,u,v+i*h/6,.159);
    panel(cap,w+.25,.117,.294,u,v-h/2-.089,.109);
    if(!round){
      panel(stone,.21,.206,.104,u,v+h/2+.156,.078);
      return;
    }
    const top=v+h/2,r=w/2;
    geo(tint,new T.CircleGeometry(r,24,0,pi).translate(u,top,.113));
    geo(ivory,new T.RingGeometry(r-.052,r+.041,28,1,0,pi).translate(u,top,.15));
    geo('#764634',new T.RingGeometry(r+.041,r+.257,28,1,0,pi).translate(u,top,.056));
    panel(stone,.21,.317,.135,u,top+r+.132,.124);
    for(let i=1;i<=5;i++)geo(ivory,bar([u,top,.159],[u+r*Math.cos(i*pi/6),top+r*Math.sin(i*pi/6),.159],.016,5));
  }
  function door(u,v,paint,black=false){
    panel(dark,2.14,2.586,.148,u,v+1.293,.08);
    for(const s of both){
      const a=u+s*.492;
      panel(paint,.958,2.46,.128,a,v+1.23,.135);
      for(let i=0;i<3;i++)panel(black?'#293436':'#60543e',.71,.622,.035,a,v+.561+i*.696,.215);
      panel('#ad9061',.051,.349,.071,u+s*.112,v+1.16,.273);
    }
    panel(cap,2.36,.158,.278,u,v+2.604,.107);
  }
  return {geo,panel,sash,door};
}
function rail(k,x,z,x2,z2,y,y2=y,h=1.058,c=iron){
  const n=Math.ceil(Math.hypot(x2-x,z2-z)/.156);
  for(let i=0;i<=n;i++){
    const f=i/n;
    k.post(c,i%8===0 || i===n?.031:.014,h,x+f*(x2-x),y+f*(y2-y)+h/2,z+f*(z2-z),5);
  }
  for(const dy of [.118,h])k.add(c,bar([x,y+dy,z],[x2,y2+dy,z2],dy===h?.038:.021,7));
}
function steps(k,i){
  const [x,z,dx,dz,len,w,n,a,b]=flights[i];
  const tread=len/n;
  for(let j=0;j<n;j++){
    const h=a+(j+1)*(b-a)/n, u=(j+.5)*tread;
    const depth=i===2?h-deck+.31:.36;
    k.box(stone,dx?tread:w,depth,dx?w:tread,x+u*dx,h-depth/2,z+u*dz);
    const edge=u-Math.sign(b-a)*(tread-.034)/2;
    k.box('#998877',dx?.032:w,.014,dx?w:.032,x+edge*dx,h-.003,z+edge*dz);
  }
}
function coping(k,a,b,c,d,top,low,m=brick){
  const w=b-a,l=d-c,x=(a+b)/2,z=(c+d)/2;
  k.box(m,w,top-low,l,x,(top+low)/2,z);
  k.box(cap,w+.082,.126,l+.082,x,top,z);
  k.solid(a,b,c,d,top+.065);
}
function bridge(k){
  const {box,solid}=k;
  box(paving,15.67,.449,4,103.155,deck-.2245,202);
  box(paving,6.55,.449,28,114.265,deck-.2245,202);
  for(const [l,r,a,b] of [[95.4,111,200,204],[111,117.5,188,216]])
    solid(l,r,a,b,deck,deck-.45);
  for(const z of [200.074,203.926]){
    rail(k,95.27,z,111.4,z,deck);
    solid(95.23,111.39,z-.053,z+.053,deck+1.13,deck-.21);
  }
  for(const z of [188,204]){
    const end=z+12;
    rail(k,111.075,z,111.075,end,deck);
    solid(111,111.155,z,end,deck+1.12,deck-.31);
  }
  // Close the cut in the terrain under the western bridge abutment.
  // Leave the walking surface above the abutment free of collision.
  box(brick,.4,4.03,4.12,95.44,patio+1.81,202);
  solid(95.24,95.64,199.94,204.06,deck-.449);
  // Two offset stair runs and the full-width landing between them.
  steps(k,0);steps(k,1);
  box(paving,5.44,.364,2.28,98.1,deck-2.282,193.7);
  box(brick,5.43,2.1,.212,98.1,patio+.935,194.71);
  box(brick,5.51,2.14,4.62,98.14,patio+1,190.29);
  coping(k,98.14,98.42,188,192.55,deck+.07,patio);
  coping(k,98.43,100.87,188,192.49,deck+.09,patio);
  coping(k,100.75,101.04,188,194.84,deck+.14,patio);
  coping(k,100.75,101.04,194.84,199.43,deck-1.42,patio);
  coping(k,95.42,98.34,194.84,199.96,deck-.91,patio);
  rail(k,95.99,188,95.99,192.56,deck,deck-2.1,.923);
  rail(k,98.52,194.84,98.52,199.4,deck-2.1,patio,.923);
  for(const [a,b] of [[188,200],[204,216]]){
    coping(k,95.16,95.66,a,b,deck-.063,patio-.41);
    rail(k,95.39,a,95.39,b,deck);
    solid(95.23,95.52,a,b,deck+1.12);
  }
  coping(k,98.13,104.92,187.81,188.16,deck+.069,patio-.38);
  rail(k,98.27,188,104.79,188,deck);
  solid(98.16,104.8,187.9,188.1,deck+1.11);
  coping(k,95.52,104.11,215.83,216.14,deck+.058,patio-.36);
  rail(k,95.32,216,104.1,216,deck);
  solid(95.47,104.1,215.81,216.1,deck+1.1);
  // Narrow planted returns beside each stair.
  for(const [x,z,w,d,y] of [[99.57,190.23,2.12,4.06,deck+.153],[97.02,197.4,2.35,4.7,deck-.847]]){
    box('#433726',w,.092,d,x,y+.009,z);
    for(const s of both){
      box(cap,.125,.177,d+.21,x+s*w/2,y+.076,z);
      box(cap,w,.177,.125,x,y+.076,z+s*d/2);
    }
    for(let i=0;i<11;i++)tuft(k,x+.589*Math.sin(4*i),y,z+d*(i-5)/12,.39+.165*Math.cos(i));
  }
  // Fan the three retaining walls out into the south corner.
  const bow=(v)=>3.19*Math.pow(Math.max(0,(v-210)/5.9),2);
  const warp=(g)=>{
    const p=g.attributes.position;
    for(let j=0;j<p.count;j++)p.setX(j,p.getX(j)+(p.getX(j)<95.65?0:bow(p.getZ(j))));
    g.computeVertexNormals();
    return g;
  };
  for(let i=0;i<3;i++){
    const x=95.71+i*1.11,y=deck-.58-1.09*i,z=204.65+i*.56;
    const len=215.85-z;
    const course=(mat,a,b,lo,hi)=>{
      const g=new T.BoxGeometry(b-a,hi-lo,len,1,1,16).translate((a+b)*.5,(lo+hi)*.5,z+len/2);
      k.add(mat,warp(g));
    };
    course('#493d2f',i?x:95.55,x+.96,y-.16,y);
    course(wall,x+.93,x+1.12,patio-.11,y+.08);
    course(cap,x+.891,x+1.16,y+.021,y+.143);
    const edge=Array.from({length:17},(_,j)=>[x+1.12+bow(z+j*len/16),z+j*len/16]);
    k.polygon([...edge,[x+.92+bow(215.85),215.85],...edge.slice(0,-1).reverse().map(([u,v])=>[u-.2,v])],y+.143);
    coping(k,x,x+.93,z,z+.22,y+.08,patio-.11,wall);
    for(let j=0;j<14;j++){
      const v=z+.63+(len-1.19)*j/13;
      tuft(k,x+bow(v)+.44+.18*Math.sin(j*4),y,v,.43+i*.243+.114*Math.cos(j));
      if(i && j%4===2)tuft(k,x+bow(v)+.54,y,v,1.17+.27*i);
    }
  }
}
function arcade(k){
  const {box,solid,add}=k;

  box(paving,22.46,.326,28.28,106.53,patio-.163,202);
  box(brick,.36,18.22,28,117.64,patio+8.95,202);
  box(wall,.418,4.29,28,117.61,patio+1.97,202);
  const back=face(k,117.385,0,202,-pi/2);
  for(const y of [deck,patio]){
    for(let i=-3;i<=3;i++){
      if(i===0 || Math.abs(i)===3)back.door(4*i,y,dark,true);
      else back.sash(4*i,y+1.65,1.85,1.86,true,'#243138');
    }
  }
  for(let i=-3;i<=3;i++){
    const z=202+i*4;
    for(const [y,top] of [[patio,deck-.445],[deck,deck+5.356]]){
      const spring=y+(y===deck?2.84:1.936);
      const width=1.533;
      const spandrel=new T.Shape();
      spandrel.moveTo(-width,top);spandrel.lineTo(-width,spring);
      spandrel.absarc(0,spring,width,pi,0,true);spandrel.lineTo(width,top);spandrel.closePath();
      add(brick,new T.ExtrudeGeometry(spandrel,{depth:.793,bevelEnabled:false,curveSegments:16})
        .rotateY(-pi/2).translate(112.23,0,z));
      add('#703d2d',new T.RingGeometry(width,width+.276,28,1,0,pi).rotateY(-pi/2).translate(111.415,spring,z));
      for(let j=0;j<=22;j++){
        const angle=j*pi/22;
        add('#c69975',bar([111.411,spring+width*Math.sin(angle),z+width*Math.cos(angle)],
          [111.411,spring+(width+.265)*Math.sin(angle),z+(width+.265)*Math.cos(angle)],.009,4));
      }
    }
    if(i%2===0)for(const y of [deck-.5,deck+5.331])box(light,.46,.072,.46,114.25,y,z);
  }
  for(let j=0;j<=7;j++){
    const z=188+4*j;
    box(brick,.796,9.5,.939,111.834,patio+4.75,z);
    solid(111.43,112.23,z-.47,z+.47);
    box(stone,.892,.13,1,111.837,deck+2.76,z);
  }
  box(brick,6.11,8.01,28.16,114.484,deck+9.36,202);
  const top=face(k,111.42,0,202,-pi/2);
  for(const v of [deck+7.03,deck+10.68])for(let j=-3;j<=3;j++)top.sash(4*j,v,1.38,2.12);
  box(ivory,6.74,.59,28.26,114.26,7.178,202);
  box(stone,.45,.207,28.18,111.382,deck+5.422,202);
  for(const s of both){
    const z=202+s*14,edge=s===1?104.03:104.78;
    const facade=face(k,edge,0,z,s===1?pi:0);
    const w=117.6-edge;
    box(brick,w,13.54,.371,edge+w/2,deck+6.762,z+s*.164);
    box(wall,w,4.34,.397,edge+w/2,patio+2.044,z+s*.162);
    box(ivory,w,.61,.75,edge+w/2,7.161,z+s*.12);
    box(stone,w,.198,.52,edge+w/2,deck+.09,z+s*.105);
    for(let j=0;j<3;j++){
      const u=-s*(1.804+j*3.87);
      facade.sash(u,deck+2.23,1.936,2.59,true);
      for(const h of [6.665,10.388])facade.sash(u,deck+h,1.449,2.217);
      if(j===1)facade.door(u,patio,dark,true);
      else facade.sash(u,patio+1.583,1.257,1.663,true);
    }
  }
}

// Fan-shaped yucca leaves with a central fold and drooping tips.
function tuft(k,x,y,z,h,color){
  const p=[];
  for(let i=0;i<19;i++){
    const a=i*2.399+x+z,b=.33+.69*i/19,dx=Math.cos(a)*h*b,dz=Math.sin(a)*h*b;
    const v=(s,t,dy)=>[x+dx*s+dz*t,y+dy*h,z+dz*s-dx*t];
    const start=v(0,0,0),left=v(.49,-.094,.99-.33*b),right=v(.49,.094,.99-.33*b);
    const mid=v(.518,0,.89-.33*b),end=v(.81,0,1.46-b);
    for(const [u,w] of [[left,mid],[mid,right]]){
      p.push(...start,...u,...w,...u,...end,...w,...start,...w,...u,...w,...end,...u);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();
  k.add(color || ['#637439','#78813d','#4e642f'][Math.abs(Math.floor(41*x+31*z))%3],g);
}
function cafe(k){
  const {post,add,solid}=k;
  const enamel='#f2f0e7';
  const floor=patio;
  function table(x,z,shade=false,high=false){
    const h=high?1.09:.748;
    post(enamel,high?.388:.537,.048,x,floor+h,z,24);
    post(enamel,.045,h,x,floor+h/2,z);
    solid(x-.43,x+.43,z-.43,z+.43,floor+h+.06);
    for(const s of both){
      add(enamel,bar([x-.255,floor+.045,z-s*.255],[x+.255,floor+.045,z+s*.255],.029));
    }
    const count=high?0:shade?4:2+(Math.floor(z+x)%2);
    for(let i=0;i<count;i++){
      const a=2*pi*i/count+.45*Math.cos(13*x+z+i),d=.85+.093*Math.sin(3*z+i);
      const u=x+d*Math.cos(a),v=z-d*Math.sin(a);
      const seat=(g)=>add(enamel,g.rotateY(a).translate(u,floor,v));
      post(enamel,.242,.035,u,floor+.45,v,14);
      for(const t of both){
        seat(rod([[-.192,.01,t*.205],[-.161,.42,t*.163],[.161,.42,t*.163],[.192,.01,t*.205]],.018,8,5));
        seat(bar([.17,.436,t*.163],[.231,.82,t*.199],.017));
      }
      for(let j=0;j<3;j++)seat(block(.032,.05,.419,.217+.009*j,.67+j*.065,0));
      solid(u-.216,u+.216,v-.23,v+.23,floor+.87);
    }
    if(shade){
      post(iron,.029,2.61,x,floor+1.316,z);
      const material=['#888593','#c4bdba'];
      for(let i=0;i<10;i++){
        const a=i*pi/5;
        const panel=new T.ConeGeometry(1.63,.541,3,1,true,a,pi/5).translate(x,floor+2.381,z);
        add(material[i%2],panel);
        const lining=panel.clone();
        lining.index.array.reverse();
        lining.computeVertexNormals();
        add('#958f88',lining);
        add(iron,bar([x,floor+2.59,z],[x+1.603*Math.sin(a),floor+2.073,z+1.603*Math.cos(a)],.012));
      }
    }
  }
  for(const x of [103.38,109]){
    for(const z of [190.8,197.25,206.5,213.14])table(x,z,z===190.8 && x===109 || z===213.14 && x===103.38);
    table(x-.57,209.78,false,true);
  }
  for(const z of [194,210])table(114.65,z);
}
function court(k,world){
  const blooms=[];
  bridge(k);
  arcade(k);
  cafe(k);
  const {post,box}=k;
  for(const s of both){
    post(ivory,.323,1.018,110.56,deck+.509,202+s*1.405,24);
    post(iron,.272,.036,110.56,deck+1.02,202+s*1.405,20);
    k.solid(110.24,110.88,202+s*1.405-.32,202+s*1.405+.32,deck+1.04,deck-.08);
    for(let j=0;j<9;j++){
      const z=202+s*(2.8+j*1.29);
      box('#584d37',.655,.12,1.306,94.819,deck-.044,z);
      for(let i=0;i<9;i++){
        const x=94.79+.147*Math.sin(i*3.52+z),v=z+i*.149-.595;
        blooms.push([x,deck+.005,v,i%4?'#f8f5eb':'#654da4']);
      }
    }
  }
  flowers(world.root,blooms);
}
function clements(k,h){
  const {box,solid,add,post,text}=k;
  const facade=face(k,84.54,0,212.25,pi/2);
  box(brick,.91,h-deck-1.4,21.92,84.104,(h+deck+1.14)/2,213.44);
  box(wall,.947,4.147,21.91,84.102,deck-.48,213.44);
  for(const [y,w,d] of [[h-.38,.282,1.335],[h-.158,.186,1.624],[h-.641,.089,1.222],[deck+1.53,.122,1.166],[deck+6.82,.083,1.083]])
    box(stone,d,w,21.945,84.16,y,213.44);
  for(let i=-3;i<=2;i++){
    const u=3.46*i;
    if(i!==0){
      facade.sash(u,deck+3.627,1.822,2.58,true,i%2?'#535f63':'#495466');
      if(i!==-2 && i!==-1)facade.sash(u,deck+.39,1.432,1.287);
    }
    for(const y of [8.27,12.048])facade.sash(u,deck+y,1.335,2.16,false,i%2?glass:'#53616c');
  }
  steps(k,2);
  box(paving,1.641,2.146,3.724,85.187,deck+.797,212.25);
  const sill=deck+1.87;
  facade.panel(ivory,2.62,2.61,.15,0,sill+1.298,.127);
  facade.panel('#877f71',1.34,2.525,.095,0,sill+1.26,.184);
  facade.panel(ivory,1.294,2.49,.093,0,sill+1.245,.206);
  for(const s of both){
    for(const [v,height] of [[.425,.622],[1.211,.708],[2.046,.725]]){
      facade.panel('#c5bda9',.522,height,.026,s*.297,sill+v,.254);
      facade.panel(ivory,.478,height-.06,.031,s*.297,sill+v,.263);
    }
    facade.panel('#6f817f',.365,1.824,.056,s*.949,sill+1.541,.207);
    facade.panel(cap,.449,.079,.091,s*.949,sill+.607,.224);
  }
  facade.panel(iron,.056,.32,.081,-.561,sill+1.063,.299);
  for(const s of both){
    rail(k,89.63,212.25+s*1.767,86,212.25+s*1.767,deck+.125,deck+1.932);
    rail(k,86,212.25+s*1.767,84.51,212.25+s*1.767,deck+1.932);
    solid(84.38,89.64,212.25+s*1.71,212.25+s*1.85,deck+3);
    facade.panel(ivory,.255,3.315,.327,s*1.476,deck+3.498,.135);
    facade.panel(cap,.112,2.529,.152,s*1.218,deck+3.163,.18);
    post(ivory,.086,3.446,85.92,deck+3.588,212.25+s*1.56);
    add(iron,bar([84.64,deck+6.23,212.25+s*1.63],[86.225,deck+5.351,212.25+s*1.63],.026));
  }
  for(const [r,v,h] of [[1.887,5.147,.253],[1.97,5.397,.063],[2.026,5.459,.105]]){
    const profile=new T.Shape();
    profile.moveTo(-r,0);profile.lineTo(-r,1.796);
    profile.bezierCurveTo(-r*.57,1.796,-r*.52,2.215,0,2.215);
    profile.bezierCurveTo(r*.52,2.215,r*.57,1.796,r,1.796);
    profile.lineTo(r,0);profile.closePath();
    facade.geo(ivory,new T.ExtrudeGeometry(profile,{depth:h,bevelEnabled:false}).rotateX(pi/2).translate(0,deck+v+h,0));
  }
  post(iron,.131,.103,85.51,deck+5.106,212.25);
  post(light,.109,.12,85.51,deck+5.021,212.25);
  box(ivory,.254,.638,2.966,84.712,deck+4.833,212.25);
  text('C L E M E N T S   H A L L',84.855,deck+4.82,212.25,2.58,.249,pi/2);
  steps(k,3);
  box(paving,2.316,.243,3.014,85.066,deck-1.991,217.825);
  facade.door(-5.575,deck-1.87,ivory);
  for(const z of [216.34,219.31])coping(k,84.379,89.77,z-.124,z+.124,deck+.55,deck-2.21);
  for(const z of [205.67,206.47,207.27,208.07]){
    add(iron,rod([[85.32,deck,z],[85.32,deck+.741,z],[85.747,deck+.92,z],[86.17,deck+.741,z],[86.17,deck,z]],.031,14));
  }
  for(const z of [209.29,215.123,220.36])for(let j=0;j<5;j++)tuft(k,85.27+.86*j,deck-.12,z,.512);
}

function shaddockHall(k){
  const {box,add,solid,text}=k, y=shaddock;
  const f=face(k,81.94,y,304.56,pi);
  box(brick,12.16,10.45,4.06,81.94,y+4.688,306.554);
  solid(75.86,88.024,304.54,308.82,y+11.92);
  box(wall,12.23,1.36,4.183,81.94,y+.023,306.554);
  const gable=new T.Shape([new T.Vector2(-6.12,9.68),new T.Vector2(0,12.82),new T.Vector2(6.12,9.68)]);
  f.geo(brick,new T.ExtrudeGeometry(gable,{depth:4.22,bevelEnabled:false}).translate(0,0,-4.207));
  for(const s of both){
    for(const [h,c,w,d] of [[11.39,'#54515a',.166,4.96],[11.277,ivory,.213,.48],[11.112,stone,.17,.389]])
      f.geo(c,block(7.227,w,d).rotateZ(-s*.475).translate(s*3.135,h,d>1?-2.012:.27));
    for(const u of [1.534,4.675]){
      f.panel(cap,.394,8.75,.39,u*s,5.065,.175);
      f.panel(ivory,.592,.246,.514,u*s,9.177,.199);
    }
  }
  for(const u of [-3.096,0,3.096]){
    f.panel(cap,1.828,8.39,.091,u,4.86,.035);
    for(const v of [3.679,5.954,8.912])f.panel(ivory,1.898,.141,.231,u,v,.093);
    f.sash(u,2.264,1.411,2.553,false,'#54675b');
    f.sash(u,7.413,1.411,2.553,false,'#859baa');
  }
  for(const [v,h,w] of [[9.565,.621,12.474],[9.967,.212,12.98],[9.16,.119,12.72]])f.panel(cap,w,h,.518,0,v,.181);
  text('SHADDOCK HALL',81.94,y+9.546,304.107,4.885,.418,pi);
  for(let j=-20;j<=20;j++)f.panel(ivory,.143,.134,.153,j*.306,9.844,.451);
  // The stairs turn from the lawn walk to a recessed pair of glazed doors.
  steps(k,4);
  box(paving,2.662,.242,2.78,89.5,y-2.161,309.916);
  box(wall,2.882,3.479,.209,89.5,y-.598,311.22);
  face(k,89.5,y-2.04,311.047,pi).door(0,0,ivory);
  solid(88.021,90.94,311.012,311.38,y+1.12);
  for(const s of both){
    const x=89.5+1.32*s;
    coping(k,x-.151,x+.151,304.489,311.42,y+.111,y-2.49,wall);
    for(const [z,v] of [[304.61,.948],[308.62,-1.09],[310.69,-1.102]]){
      if(v>0) k.post(iron,.03,1.188,x-.249*s,y+.346,z);
      else add(iron,bar([x,y+v,z],[x-.254*s,y+v,z],.027));
    }
    add(iron,bar([x-.249*s,y+.94,304.55],[x-.249*s,y-1.102,308.63],.03));
    add(iron,bar([x-.249*s,y-1.102,308.63],[x-.249*s,y-1.102,310.72],.03));
  }
  for(const x of [75.874,77.04,79.078,81.104,83.636,86.095,87.42]){
    tuft(k,x,y-.185,303.907,.62);
  }
}

const grove=[
  [97.8,281.2],[103.1,280.1],[106.74,283.69],[98.61,286.69],[104.62,288.2],
  [96.99,292.44],[102.48,294.635],[108.37,292.87],[99.023,298.146]
];
export function groveTrees(list){
  for(let i=list.length-1;i>=0;i--){
    const [x,z]=list[i];
    if(inWalk(x,z) || x>86 && x<106 && z>224 && z<274)list.splice(i,1);
  }
  list.push([99.77,190.36,1.774,5.193],[88.54,199.31,6.22,13.45],[88.41,205.05,5.52,11.82],[87.7,222.47,6.79,13.1],
    [89.54,239.21,7.47,14.33],[101.28,243.91,6.6,12.63],[90.644,251.53,6.77,13.67],
    [100.43,253.549,7.71,14.98],[92.91,267.18,6.37,13.47],[104.54,266.5,5.666,12.32],
    ...grove.map(([x,z],i)=>[x,z,2.05+(i%3)*.249,6.4+i%4*.581]));
}

function commonsWalk(k){
  const {add,box,post,solid}=k;
  // Decomposed granite under the trees, raised just above the triangulated
  // aerial surface. Concentric rings follow the local grade.
  const x=102.27,z=289.416;
  const patch=new T.RingGeometry(.001,1,48,7).rotateX(-pi/2),p=patch.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=x+p.getX(i)*8.82,v=z+p.getZ(i)*13.255;
    p.setXYZ(i,u,terrainHeight(u,v)+.077,v);
  }
  patch.computeVertexNormals();add(gravel,patch);
  for(let i=0;i<grove.length;i++){
    const [x,z]=grove[i],y=terrainHeight(x,z);
    post(iron,.222,.127,x,y+1.886,z);
    add(iron,new T.CylinderGeometry(.222,.251,.081,18).translate(x,y+1.795,z));
    post('#efe8d3',.239,.034,x,y+1.746,z);
  }
  for(const [x,z,a] of [[97.28,283.8,.38],[101.72,282.85,1.047],[107.988,286.6,-.42],
    [101.56,287.31,.63],[98.21,289.6,-.39],[104.275,291.92,-.9],[106.372,296.46,.167],[98.22,295.315,.19]]){
    const y=terrainHeight(x,z);
    add('#bfaa89',block(2.28,.52,.621).rotateY(a).translate(x,y+.254,z));
    add(stone,board(2.29,.082,.642,.019).rotateY(a).translate(x,y+.549,z));
    const col=k.polygon(rect(-1.14,1.14,-.31,.31).map(([u,v])=>
      [x+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)]),y+.59);
    col.cameraPass=true;
  }
  for(const [x,z] of [[97.61,278.5],[109.55,289.22],[95.11,294.621],[105.212,299.26]]){
    const y=terrainHeight(x,z);
    box(iron,.271,.452,.271,x,y+.226,z);
    box('#fdf3da',.241,.398,.24,x,y+.624,z);
    for(const s of both)for(const t of both)post(iron,.018,.42,x+s*.099,y+.63,z+t*.106,6);
  }
  for(const [x,z] of [[89.34,232.2],[99.36,246.15],[90.51,268.977]]){
    const y=terrainHeight(x,z);
    post('#bda984',.343,.887,x,y+.444,z,24);
    post(stone,.378,.103,x,y+.91,z,24);
    post(iron,.268,.021,x,y+.971,z,20);
    solid(x-.31,x+.31,z-.31,z+.31,y+.97);
  }
}

export function buildEastWalk(world){
  const hall=world.findNamed('Clements Hall');
  const k=kitFor(world,'Hughes-Trigg west terrace');
  court(k,world);k.finish();
  const east=kitFor(world,'Clements east steps');
  clements(east,hall.h);east.finish();
  const south=kitFor(world,'Shaddock Hall and grove');
  shaddockHall(south);commonsWalk(south);south.finish();

  hall.arrival=[92,212.25,-pi/2];
  for(const [name,area,arrival] of [
    ['Hughes-Trigg Terrace',rect(95.41,117.47,188,215.95),[105.8,212.43,pi,patio]],
    ['Hughes-Trigg Bridge',rect(90.3,111.1,200,204),[92,202,pi/2]],
    ['Shaddock Hall',rect(75.8,90.91,301.33,311.55),[88.2,286.52,-.338]]
  ]){
    world.addZone(name,area);
    Object.assign(world.named[0],{arrival,sub:name==='Shaddock Hall'?'Cox School of Business':'Hughes-Trigg Student Center'});
  }
}
