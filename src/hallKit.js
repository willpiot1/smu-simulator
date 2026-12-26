// Static millwork is drawn in batches. Signs share a single glyph atlas.
import * as T from 'three';
import { mergeParts } from './mergeParts.js';
import { box as block } from './classical.js';
import { X,Z } from './rotundaPlan.js';
import { staticBatch,fixedBatch } from './visibility.js';
import { LITE, slim } from './lite.js';

export const both=[-1,1], pi=Math.PI, lamp=new T.Color(4.5,3.68,2.65);
export function kit(scene,y,name,material,x=X,z=Z){
  const root=new T.Group(), parts=[], panels=[];
  root.position.set(x,y,z);
  root.name=name;
  scene.add(root);
  const add=(c,g)=>{
    const color=new T.Color(c), arr=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<arr.length;i+=3)color.toArray(arr,i);
    g.setAttribute('color',new T.BufferAttribute(arr,3));
    if(g.type==="BoxGeometry")material.userData.stamp?.(g);
    parts.push(g);
  };
  const box=(c,...p)=>add(c,block(...p));
  const post=(c,r,h,x,y,z,n=12)=>add(c,new T.CylinderGeometry(r,r,h,n).translate(x,y,z));
  function batch(){
    const g=mergeParts(parts,['position','normal','color']);
    parts.length=0;
    const mesh=new T.Mesh(g,material);
    root.add(mesh);
    return mesh;
  }
  function sign(text,x,y,z,w,h,angle=0,style){
    panels.push({text,x,y,z,w,h,angle,style});
  }
  function finish(){
    if(parts.length)batch();
    if(panels.length){
      const canvas=document.createElement('canvas');
      canvas.width=512;
      canvas.height=64*panels.length;
      const ctx=canvas.getContext('2d');
      const labels=panels.map(({text,x,y,z,w,h,angle,style},i)=>{
        const v=64*i;
        ctx.fillStyle=style?.background || '#312421';ctx.fillRect(0,v,512,64);
        ctx.strokeStyle='#c89957';ctx.lineWidth=2;ctx.strokeRect(4,v+4,504,56);
        ctx.textAlign='center';ctx.fillStyle='#fbe4ba';ctx.font=style?.font || '32px Georgia,serif';
        ctx.fillText(text,256,v+43,style?.width || 480);
        const plane=new T.PlaneGeometry(w,h).rotateY(angle).translate(x,y,z);
        const uv=plane.attributes.uv;
        for(let j=0;j<4;j++){
          if(style?.width)uv.setX(j,.5+(uv.getX(j)-.5)*style.width/512);
          uv.setY(j,1-(i+1-uv.getY(j))/panels.length);
        }
        return plane;
      });
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
      root.add(new T.Mesh(mergeParts(labels),new T.MeshBasicMaterial({map})));
    }
    slim(root);
    if(LITE && material.userData.stamp){
      root.updateWorldMatrix(true,true);
      const cull=root.children.filter(o=>!o.isInstancedMesh && o.geometry?.index?.count>3500).map(o=>staticBatch(o));
      for(const o of root.children)if(o.isInstancedMesh)cull.push(fixedBatch(o));
      root.userData.cull=view=>{ for(const update of cull)update(view); };
    }
    delete material.userData.stamp;
    return root;
  }
  return {root,box,post,add,batch,sign,finish};
}

// Wall washes and soft pools under the fixtures are evaluated in building
// coordinates, independent of shadow-map settings. No extra light passes.
export function occlusion(mat,w,h,d,origin){
  // Build one small occlusion field when each room is visited. Mip levels
  // let a pair of texture reads shade trim, baseboards and furniture feet.

  const data=new Uint8Array(w*h*d);

  const field=new T.Data3DTexture(data,w,h,d);
  field.format=T.RedFormat;
  field.generateMipmaps=true;
  field.minFilter=T.LinearMipmapLinearFilter;
  field.magFilter=T.LinearFilter;
  field.needsUpdate=true;
  const a=new T.Vector3(),b=a.clone(),max=new T.Vector3(w,h,d);
  mat.userData.stamp=g=>{
    g.computeBoundingBox();
    const cell=(v,pos)=>v.copy(pos).add(origin).multiplyScalar(5).round().clampScalar(0,w).min(max);
    cell(a,g.boundingBox.min);cell(b,g.boundingBox.max);
    for(let z=a.z;z<b.z;z++)for(let y=a.y;y<b.y;y++){
      const i=(z*h+y)*w;
      data.fill(255,i+a.x,i+b.x);
    }
  };
  return field;
}
export function roomLight(mc){
  const mat=new T.MeshBasicMaterial({vertexColors:true});
  const w=mc?128:320,h=32,d=mc?80:152;
  const origin=new T.Vector3(mc?-8:32,.24,mc?8:19);
  const field=occlusion(mat,w,h,d,origin);
  mat.customProgramCacheKey=()=>mc?'musicHall':'lowerHall';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 hp,hn;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      hp=position;
      #ifdef USE_INSTANCING
        hp=(instanceMatrix*vec4(position,1.)).xyz;
      #endif
      hn=normal;`);
    shader.uniforms.solids={value:field};
    shader.uniforms.base={value:origin};
    shader.uniforms.scaleField={value:new T.Vector3(5/w,5/h,5/d)};
    shader.fragmentShader='uniform highp sampler3D solids; uniform vec3 base,scaleField; varying vec3 hp,hn;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=normalize(hn), p=hp;
      float x=p.x,y=p.y,z=abs(p.z);
      vec2 uv=abs(n.y)>.7?p.xz:vec2(p.x*n.z-p.z*n.x,p.y);
      vec2 grid=uv/.68, aa=fwidth(grid);
      vec2 seam=smoothstep(vec2(.004),.009+aa,abs(fract(grid+.5)-.5));
      float detail=1.-smoothstep(.001,.014,max(aa.x,aa.y));
      float grain=mix(.5,fract(52.982*fract(dot(floor(uv*123.),vec2(.06711,.00584)))),detail);
      float occl=textureLod(solids,(p+base+n*.168)*scaleField,1.36).r+
        textureLod(solids,(p+base+n*.39)*scaleField,2.7).r;
      float darken=exp(-1.49*occl);
      vec3 light=vec3(.68,.63,.55)*(.94+n.y*.41-n.x*.13+n.z*.08);
      float ao=.62+.38*smoothstep(.015,.33,y);
      ${mc?`
        float vault=5.79-.019*z*z;
        float lateral=mod(x-12.9+1.725,3.45)-1.725;
        float spot=length(vec2(lateral,mod(z+1.35,2.7)-1.35));
        light+=vec3(1.3,1.15,.86)*exp(-spot*1.38-abs(y-vault)*1.33);
        light+=vec3(.44,.45,.42)*(.69+n.x*.42);
        float wash=abs(x-31.6)*1.9+abs(y-3.24)*1.36+max(0.,z-5.64)*5.;
        light+=vec3(2.5,2.36,1.65)*exp(-wash);
        light+=vec3(1.6,1.31,.94)*exp(-abs(z-6.56)*1.3-abs(y-3.01)*1.8-lateral*lateral);
        light*=.62+.19*smoothstep(24.,31.,x);
        light*=.68+.32*smoothstep(.0,.7,abs(y-3.17)+max(0.,6.35-z));
        if(x>31.14 && x<31.2 && z<3.22 && y>1.27 && y<4.89){
          light=vec3(.59,.6,.61)*(.87+.18*exp(-.22*z*z));
          darken=.95;
        }
        float row=mod(x-13.62+.5025,1.005)-.5025;
        if(y<.025){
          ao=.86-.61*exp(-14.*row*row)*step(13.15,x)*step(x,27.18)*smoothstep(.58,1.08,z)*(1.-smoothstep(5.25,5.79,z));
          ao*=.48+.52*smoothstep(0.,.6,7.26-z);
        }
        if(z>.82 && z<5.5 && x>13.25 && x<27.1 && y<1.16 && y>.025){
          light*=.48+.58*smoothstep(.25,1.,y);
          light+=vec3(.08,.06,.045)*pow(abs(n.y),5.);
        }
        if(x>28.3 && y<.31 && z<4.25){
          light+=.095*sin(uv.x*67.+floor(uv.y*7.)*6.);
          ao=.95-.45*exp(-length((p.xz-vec2(29.72,2.95))*2.));
        }
      `:`
        float radius=length(p.xz);
        bool wing=abs(x)>9.64;
        vec2 d=wing?vec2(mod(abs(x)-11.+2.,4.)-2.,min(z,abs(z-4.4))):
          vec2(abs(abs(x)-3.42),abs(z-3.42));
        float bulb=dot(d,d);
        float ring=abs(radius-6.29);
        light+=vec3(1.65,1.22,.73)*(exp(-bulb*.59-abs(y-3.48)*1.25)+.24*exp(-bulb*.29));
        if(!wing)light+=vec3(1.05,.84,.54)*exp(-ring*1.98-abs(y-3.26)*2.);
        light+=vec3(.28,.42,.61)*exp(-max(0.,(wing?7.28:9.5)-z)*.56);
        light+=vec3(.42,.36,.32)*(1.-smoothstep(0.,6.3,radius));
        if(y<.02){
          float edge=wing?min(abs(z-1.66),7.22-z):min(9.5-abs(x),9.5-z);
          ao=.64+.34*smoothstep(.0,.68,edge);
          ao*=.86+.14*seam.x*seam.y;
          if(!wing){
            float a=atan(p.z,p.x);
            float leg=length(vec2(ring,cos(a*4.)*1.65));
            ao*=.36+.64*smoothstep(.19,1.27,leg);
            vec2 plank=p.xz*vec2(.58,6.5);
            plank.x+=fract(floor(plank.y)*.618);
            vec2 board=floor(plank);
            float stain=fract(sin(dot(board,vec2(17.3,3.2)))*211.38);
            float fibre=sin(uv.y*124.+sin(uv.x*5.+stain*9.)*2.);
            float joint=smoothstep(.0,.026,min(fract(plank.x)*7.,fract(plank.y)));
            diffuseColor.rgb=vec3(.41,.207,.106)*(.76+.36*stain+.086*detail*fibre)*(.83+.17*joint);
            light+=vec3(.44,.34,.25)*exp(-abs(p.x)*.78)*smoothstep(1.,3.,z);
          }
        }
      `}
      if(diffuseColor.r<2.)diffuseColor.rgb*=light*ao*darken*(.9+.18*grain);
    `);
  };
  return mat;
}
