// One local light field per visited storey. The field comes from the same
// boxes as the furniture and walls, including those in the diagonal wings.
import * as T from 'three';
import { kit } from './hallKit.js';

export const flightX=-5.65, run=8.4, half=1.19;
export const sides=[-1,1], pi=Math.PI;
export const plaster=0xeee5d6, ivory=0xfff8eb, oak=0xb87d44, cherry=0x722e20,
  steel=0x414145, brass=0xb38c55, ink=0x22242d, blue=0x1c3858, wine=0x8c2433,
  light=new T.Color(4,3.63,2.88), daylight=new T.Color(2.6,3.3,3.9);

function material(blanton,i,H){
  const mat=new T.MeshBasicMaterial({vertexColors:true});
  // A mipmapped plan gives soft footprint shadows without a shadow pass.
  const canvas=document.createElement('canvas');
  canvas.width=960;canvas.height=624;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='black';ctx.fillRect(0,0,960,624);
  const field=new T.CanvasTexture(canvas);
  field.flipY=false;
  field.onUpdate=()=>{canvas.width=canvas.height=1;};
  mat.addEventListener('dispose',()=>field.dispose());
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{occluders:{value:field},room:{value:new T.Vector3(H,blanton?1:0,i)}});
    shader.vertexShader='varying vec3 hp,hn,eyePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      hp=position; hn=normal; eyePos=(modelViewMatrix*vec4(position,1.)).xyz;`);
    shader.fragmentShader='varying vec3 hp,hn,eyePos; uniform sampler2D occluders;uniform vec3 room;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=normalize(hn);
      float x=hp.x,y=hp.y,z=hp.z,H=room.x;
      bool bl=room.y>.5;
      vec2 coord=(hp.xz+vec2(40.,26.))/vec2(80.,52.);
      vec2 offset=n.xz/vec2(80.,52.);
      float nearOccl=textureLod(occluders,coord+offset*.16,1.67).r;
      float farOccl=textureLod(occluders,coord+offset*.41,3.85).r;
      float ao=(nearOccl*.79+farOccl*.87)*exp(-max(y,0.)*3.65)
           +.41*farOccl+.13*exp(-abs(H-y)*4.);
      vec2 uv=abs(n.y)>.6?hp.xz:vec2(dot(hp.xz,vec2(n.z,-n.x)),hp.y);
      vec2 grid=vec2(uv.x+uv.y,uv.y-uv.x)/.96;
      vec2 aa=fwidth(grid);
      float blur=1.-smoothstep(.01,.052,max(aa.x,aa.y));
      float grain=blur*(fract(52.982*fract(dot(floor(uv*138.),vec2(.06711,.00584))))-.5);
      vec2 nearLamp=mod(hp.xz+2.,4.)-2.;
      float d=dot(nearLamp,nearLamp);
      vec3 lit=vec3(.684,.631,.552)*(.82+.48*n.y+.16*n.z-.171*n.x);
      lit+=vec3(1.34,1.17,.91)*(.19*exp(-d*.32)+.59*exp(-d*.86-abs(H-y)*1.53));
      float r=length(hp.xz*vec2(1.,.78));
      bool foyer=bl && abs(x)<10.4;
      if(foyer){
        lit+=vec3(.11,.104,.097)+vec3(2.15,1.98,1.42)*exp(-abs(r-3.66)*2.-abs(H-y)*1.8);
        lit+=vec3(.34,.276,.21)*exp(-abs(x)*.16);
        lit+=vec3(.54,.64,.79)*exp(-abs(20.-abs(z))*.39);
      }else{
        float across=bl?abs(z):abs((abs(x)+z-12.)*.7071);
        float wash=exp(-abs(across-10.5)*.44);
        lit+=vec3(.49,.69,.86)*wash;
      }
      vec3 c=diffuseColor.rgb;
      if(y<.012 && y>-.01 && n.y>.95){
        vec2 joints=abs(fract(grid+.5)-.5);
        vec2 seam=smoothstep(vec2(.002),aa+.011,joints);
        c*=.82+.18*seam.x*seam.y;
        if(foyer){
          float lounge=length((abs(hp.xz)-vec2(1.31,5.37))*vec2(.99,1.08));
          float side=length((abs(hp.xz)-vec2(2.29,4.31)));
          if(room.z==1.)ao+=.86*exp(-1.31*min(lounge*lounge,side*side));
          vec2 dots=abs(mod(uv+.96,1.92)-.96);
          c*=.25+.75*smoothstep(.084,.093+aa.x,max(dots.x,dots.y));
          c*=1.-.49*(1.-smoothstep(.12,.14+aa.x,abs(r-5.43)));
        }
        vec3 eye=normalize(eyePos);
        lit+=vec3(.46,.4,.34)*pow(1.-abs(dot(eye,normalize(mat3(viewMatrix)*vec3(0.,1.,0.)))),4.);
      }
      if(foyer){
        float rim=abs(r-4.68);
        lit*=.91-.283*exp(-rim*1.2-abs(y-H)*2.3);
        if(abs(y-H)<.025)lit+=vec3(.69,.624,.48)*exp(-abs(r-3.3)*1.73);
        if(abs(x)>1.92&&abs(x)<6.04&&abs(z)>8.04&&abs(z)<9.89)
          lit+=vec3(.75,.614,.372)*exp(-abs(y-2.28)*1.81);
      }
      if(c.r<2.){
        if(c.r>c.g*1.9)c*=1.+.075*blur*sin(128.*uv.y+sin(uv.x*5.)*2.);
        diffuseColor.rgb=c*lit*exp(-ao*1.28)*(1.+grain*.153);
      }
    `);
  };
  mat.customProgramCacheKey=()=>'east-rooms-1';
  const stamp=(x,y,z,w,h,d,c,s)=>{
    if(y<0||y-h/2>1.06||h<.023||w*d<.002)return;
    ctx.setTransform(c*12,-s*12,s*12,c*12,480+x*12,312+z*12);
    ctx.fillStyle='white';
    ctx.globalAlpha=y-h/2<.15?.84:.29;
    ctx.fillRect(-w/2-.046,-d/2-.046,w+.092,d+.092);
  };
  return {mat,stamp};
}

const unit=new T.BoxGeometry();
export function roomKit(scene,hall,i,H){
  const {mat,stamp}=material(hall.blanton,i,H);
  const base=kit(scene,hall.levels[i],hall.name+' '+i,mat,hall.x,hall.z);
  base.root.rotation.y=hall.yaw;
  const walls=[],zones=[],seats=[];
  // Stream rectangular details directly into indexed batches. Avoid creating
  // and transforming a separate Three geometry for each chair leg or spindle.
  let count=0,curves=0;
  const sections=[];
  function section(name,build){
    function drain(){
      flush();
      if(curves){base.batch();curves=0;}
    }
    drain();
    const first=base.root.children.length;
    build();
    drain();
    sections.push({name,meshes:base.root.children.slice(first)});
  }
  const pos=new Float32Array(512*72),nor=pos.slice(),rgb=pos.slice(),indices=new Uint16Array(512*36);
  const color=new T.Color();
  for(let k=0;k<indices.length;k++)indices[k]=unit.index.array[k%36]+24*Math.floor(k/36);
  function flush(){
    if(!count)return;
    const g=new T.BufferGeometry();
    for(const [n,v] of [['position',pos],['normal',nor],['color',rgb]])
      g.setAttribute(n,new T.BufferAttribute(v.slice(0,count*72),3));
    g.setIndex(new T.BufferAttribute(indices.slice(0,count*36),1));
    base.root.add(new T.Mesh(g,mat));count=0;
  }
  function frame(X,Z,A){
    const C=Math.cos(A),S=Math.sin(A);
    function part(x,z,a=0){return frame(X+x*C+z*S,Z+z*C-x*S,A+a);}
    function zone(name,x,z,w,d){
      zones.push((u,v)=>Math.abs((u-X)*C-(v-Z)*S-x)<w/2&&Math.abs((u-X)*S+(v-Z)*C-z)<d/2?name:null);
    }
    function seat(pose){
      const [x,z]=hall.at(X,Z);
      seats.push({x,z,y:hall.levels[i],yaw:hall.yaw+A,pose});
    }
    function block(w,d,x,z,low=false){
      if(low)stamp(X+x*C+z*S,.44,Z+z*C-x*S,w,.62,d,C,S);
      walls.push({x:X+x*C+z*S,z:Z+z*C-x*S,w:w/2,d:d/2,c:C,s:S,bound:Math.hypot(w,d)/2,low});
    }
    function box(t,w,h,d,u,y,v){
      if(!Number.isFinite(w+h+d+u+y+v+X+Z+A))throw Error([w,h,d,u,y,v,X,Z,A].join());
      const x=X+u*C+v*S,z=Z+v*C-u*S;
      const p=unit.attributes.position.array,n=unit.attributes.normal.array;
      color.set(t);
      stamp(x,y,z,w,h,d,C,S);
      for(let j=0,k=count*72;j<72;j+=3,k+=3){
        pos[k]=x+p[j]*w*C+p[j+2]*d*S;pos[k+1]=y+p[j+1]*h;pos[k+2]=z+p[j+2]*d*C-p[j]*w*S;
        nor[k]=n[j]*C+n[j+2]*S;nor[k+1]=n[j+1];nor[k+2]=n[j+2]*C-n[j]*S;
        color.toArray(rgb,k);
      }
      if(++count===512)flush();
    }
    function add(t,g){curves++;base.add(t,g.rotateY(A).translate(X,0,Z));}
    function sign(t,x,y,z,w,h,a=0,bg='#48271e'){
      if(!Number.isFinite(x+y+z+w+h+a+X+Z+A))throw Error([t,x,y,z,w,h,a,X,Z,A].join());
      base.sign(t,X+x*C+z*S,y,Z+z*C-x*S,w,h,A+a,{background:bg});
    }
    return {box,add,sign,part,seat,zone,block,H,i,hall,flush,section};
  }
  function finish(){flush();return {walls,zones,seats,H,sections,root:base.finish()};}
  return {...frame(0,0,0),finish};
}
