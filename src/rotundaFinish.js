import { seal, oculus, plasterPanel } from './rotundaArt.js';
import views from './assets/dallas-views.webp?url';
import * as T from 'three';
import { release } from './lite.js';

// Procedural, repeating marble tile shared by plaster and floor surfaces.
function canvas(size) {
  const c=document.createElement('canvas');
  c.width=c.height=size;
  return c.getContext('2d');
}
function texture(ctx) {
  const t=new T.CanvasTexture(ctx.canvas);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}
function stone() {
  const c=canvas(512), data=c.createImageData(512,512);
  let seed=703;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Seamless mineral clouds and finer aggregates in the stone.
  // Integer frequencies share a 512-sample period.
  const wave=Float32Array.from({length:512},(_,i)=>Math.sin(i*Math.PI/256));
  for(let y=0;y<512;y++) for(let x=0;x<512;x++){
    const v=Math.sin((5*x-3*y)*Math.PI/256+2*wave[(2*y+x)&511]+.48*wave[(9*x+4*y)&511])+.38*wave[(14*x+10*y)&511];
    const t=Math.max(0,v*.72), t4=t*t*t*t;
    const n=225+v*5-11*t4*t4+random()*20;
    const i=(y*512+x)*4;
    const seam=Math.abs(Math.sin((x*2+y*3)*Math.PI/256+v*.44+wave[(4*x-3*y)&511]+.17*wave[(17*y+5*x+128)&511]));
    data.data[i]=n;
    data.data[i+1]=209+v*11+random()*19-33/(1+seam*seam*260);
    data.data[i+2]=255;
    data.data[i+3]=255;
  }
  c.putImageData(data,0,0);
  const map=texture(c);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

// Four captures from the simulator at Dallas Hall. Project each onto
// the sash along the view ray, rather than rendering four extra cameras.
let outside;
export function preloadView() {
  if(outside)return outside;
  outside=release(new T.TextureLoader().load(views));
  outside.colorSpace=T.SRGBColorSpace;
  return outside;
}
export function finishes(light) {
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
  const rock=release(stone()), mosaic=release(seal()), glass=release(oculus()), panel=release(plasterPanel());
  preloadView();
  // Coarse solids, filtered over several scales for the soft contact
  // shadows in the recesses. One byte per 20 cm voxel, uploaded once.
  const w=308,h=68,d=148, bytes=new Uint8Array(w*h*d);
  const density=new T.Data3DTexture(bytes,w,h,d);
  density.format=T.RedFormat;
  density.generateMipmaps=true;
  density.minFilter=T.LinearMipmapLinearFilter;
  density.magFilter=T.LinearFilter;
  density.needsUpdate=true;
  mat.userData.stamp=(x,y,z,l,t,b)=>{
    const cell=(u,m)=>Math.min(m,Math.max(0,Math.round(u*5)));
    const x0=cell(x+30.8-l/2,w),x1=cell(x+30.8+l/2,w);
    const y0=cell(y+.6-t/2,h),y1=cell(y+.6+t/2,h);
    const z0=cell(z+19-b/2,d),z1=cell(z+19+b/2,d);
    for(let k=z0;k<z1;k++) for(let j=y0;j<y1;j++){
      const i=w*(k*h+j);
      bytes.fill(255,i+x0,i+x1);
    }
  };
  mat.onBeforeCompile=sh=>{
    sh.uniforms.outside={value:outside};
    sh.uniforms.density={value:density};
    sh.uniforms.marble={value:rock};
    sh.uniforms.evening=light.night;
    sh.uniforms.solar=light.sun;
    sh.uniforms.overcast=light.clouds;
    sh.uniforms.mosaic={value:mosaic};
    sh.uniforms.oculus={value:glass};
    sh.uniforms.panel={value:panel};
    sh.vertexShader='varying vec3 localP, localN;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      localP=position; localN=normal;`);
    sh.fragmentShader='uniform sampler2D panel; uniform sampler2D oculus; uniform sampler2D mosaic; uniform vec3 solar; uniform float overcast; uniform sampler2D outside; uniform highp sampler3D density; uniform sampler2D marble; uniform float evening; varying vec3 localP, localN;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=localP,n=normalize(localN)*(gl_FrontFacing ? 1. : -1.);
      vec3 eye=cameraPosition-hallOrigin;
      vec3 gridPos=p+vec3(30.8,.6,19.);
      vec3 cell=vec3(1./61.6,1./13.6,1./29.6);
      float cover=p.y>12.9?0.:textureLod(density,(gridPos+n*.16)*cell,1.26).r*.78+
        textureLod(density,(gridPos+n*.37)*cell,2.38).r*.9+
        textureLod(density,(gridPos+n*.76)*cell,3.52).r*.67;
      float r=length(p.xz);
      vec2 uv=abs(n.y)>.64?p.xz:vec2(p.x*n.z-p.z*n.x,p.y);
      float grain=texture2D(marble,uv*.28).r;
      vec2 dxFloor=dFdx(p.xz),dyFloor=dFdy(p.xz);
      bool lit=diffuseColor.r>1.5;
      bool windowPane=diffuseColor.b>1.7 && !lit;
      float foot=p.y>9.?p.y-9.1:(p.y>4.65?p.y-4.8:p.y);
      bool wing=abs(p.x)>9.46 && p.y<13.;
      float ao=.68+.32*smoothstep(0.,.48,abs(foot));
      float edge=wing?min(7.28-abs(p.z),30.-abs(p.x)):min(9.5-abs(p.x),min(9.64-p.z,p.z+8.));
      float ambient=.52+.30*n.y+.135*n.x+.105*n.z;
      float pool=1.-smoothstep(3.5,8.,r);
      vec3 light=vec3(1.14,1.04,.9)*ambient+vec3(.26,.235,.214);
      light+=vec3(.66,.75,.90)*(pool+.34*smoothstep(4.,10.,p.y))*(.7+.5*n.y-.32*n.x)*(1.-.84*evening);
      light+=vec3(.55,.56,.52)*smoothstep(10.,18.,-p.z);
      if (wing) light+=vec3(.27,.28,.31);
      float passage=(1.-smoothstep(1.63,2.48,abs(p.x)))*smoothstep(4.93,8.23,-p.z);
      if(!wing && p.y<10.1){
        light*=mix(vec3(.49,.412,.331),vec3(.35,.625,.88),passage);
        light+=vec3(.23,.42,.65)*passage*exp(-abs(foot-3.91));
      }
      if(!wing && p.y<4.4){
        // Spill from the strings of lights above the passage heads.
        vec2 arc=abs(p.xz);
        float strip=max(0.,min(arc.x,arc.y)-1.41);
        float wash=abs(max(arc.x,arc.y)-5.5)+strip+abs(p.y-4.09)*.58;
        light+=vec3(.47,.31,.18)*exp(-wash*1.18);
        light+=vec3(.135,.09,.053)*exp(-.47*abs(r-5.64)-.42*abs(p.y-2.7));
      }
      if(p.y<4.73 && !wing) light*=.77+.23*smoothstep(.0,.74,abs(p.y-4.36));
      float pane=abs(mod(abs(p.x)-12.+1.95,3.9)-1.95);
      if(wing){
        float reach=7.28-abs(p.z);
        light+=vec3(.63,.82,1.14)*exp(-reach*.48-pane*pane*.5)*(1.-evening);
        light+=vec3(1.,.72,.38)*exp(-abs(p.y-4.25)*1.5-.45*pane*pane-.67*abs(p.z));
      }
      // Daylight enters the occupied rooms from the sides of each
      // corridor. Keep the hallways in the shade of the rooms above.
      if(wing && abs(p.z)>1.62 && p.y<4.4 && solar.z*p.z>0.){
        float travel=(7.06-abs(p.z))/max(.05,abs(solar.z));
        vec2 sun=p.xy+solar.xy*travel;
        float u=abs(mod(abs(sun.x)-12.+1.95,3.9)-1.95);
        float v=sun.y-.53;
        float pen=.027+.02*abs(travel);
        float radial=length(vec2(u,max(0.,v-2.14)));
        float beam=(1.-smoothstep(.83-pen,.83+pen,radial))*smoothstep(-pen,pen,v);
        float bars=min(abs(mod(u+.2075,.415)-.2075),abs(mod(v+.178,.356)-.178));
        beam*=1.-.69*(1.-smoothstep(.0,pen+.02,bars))*(1.-smoothstep(.04,.35,pen));
        light+=vec3(4.2,3.56,2.53)*beam*(1.-evening)*(1.-overcast)*max(0.,dot(n,solar))*smoothstep(.03,.16,abs(solar.z));
      }
      // Cool bounce from the seminar windows and the north passage.
      if(p.x< -2. && p.x> -9.5 && p.z-p.x>8.8 && p.y<4.4) {
        light+=vec3(.88,1.01,1.21)*exp((p.z-9.5)*.41)*(1.-evening)+.31;
      }
      if(p.z< -10.){
        float glow=exp(-.43*(18.3+p.z)-.48*p.x*p.x);
        light+=vec3(.98,1.22,1.6)*glow*(1.-evening);
      }
      if(p.y>9.5) {
        light+=vec3(.29,.33,.39)*smoothstep(5.4,8.8,r)*(1.-evening);
      }
      if(wing || edge<.68) {
        float d=wing?pane:p.z< -7.65 ? min(abs(abs(p.x)-3.88),abs(abs(p.x)-7.29)) :
          min(abs(abs(p.z)-6.8),abs(abs(p.z)-2.69));
        light+=vec3(1.95,1.05,.41)*exp(-d*d*1.3-abs(foot-2.48)*1.33);
      }
      bool brass=diffuseColor.r>.34 && diffuseColor.g<.39 && diffuseColor.b<.13 && !lit;
      if (n.y>.82 && abs(foot)<.02) {
        // Short, staggered arcs of marble around the octagonal bronze.
        // Use continuous derivatives across cuts in the slab texture.
        vec2 grid=p.xz/.61;
        bool centre=p.y<.02 && r<4.9;
        if(centre){
          float row=r/.49;
          float count=8.+4.*floor(row);
          grid=vec2(atan(p.z,p.x)*count*.159155+.5*floor(row),row);
        }
        vec2 dist=abs(fract(grid+.5)-.5);
        vec2 seams=1.-smoothstep(vec2(.001),vec2(.008)+(abs(dxFloor)+abs(dyFloor)),dist);
        float joint=max(seams.x,seams.y);
        vec2 scale=vec2(.38,.25);
        vec2 block=floor(grid);
        float vein=textureGrad(marble,p.xz*scale+block*.137,dxFloor*scale,dyFloor*scale).g;
        diffuseColor.rgb=vec3(.432,.29,.197)*(.59+.62*vein);
        if(centre){
          vec2 a=abs(p.xz);
          float octagon=max(max(a.x,a.y),.7071*(a.x+a.y));
          if(octagon<.88){
            vec2 k=vec2(1.,-1.)/1.674;
            diffuseColor.rgb=r<.837?textureGrad(mosaic,.5+p.xz*k,dxFloor*k,dyFloor*k).rgb*.41:
              vec3(.25,.13,.04)*(.63+smoothstep(.86,.877,octagon));
            brass=true;
            joint=0.;
          }
        }
        light*=1.-joint*.15;
        ao=.74+.26*smoothstep(.0,.65,abs(edge));
        if (wing && p.y<.1) {
          float x=abs(p.x);
          float dx=p.x<0.?x-(x<16.275?14.3:x<21.325?18.25:24.4)
                    :x-(x<14.76?13.46:x<17.36?16.06:x<21.355?18.66:x<25.35?24.05:26.65);
          vec2 seat=p.x<0.?vec2(abs(dx)-.861,abs(abs(p.z)-4.59)-.79):
             vec2(dx+.62,abs(abs(abs(p.z)-4.59)-.46)-.46);
          vec2 legs=abs(abs(seat)-.21);
          ao*=1.-.26*exp(-dot(seat,seat)*6.)-.31*exp(-dot(legs,legs)*67.);
          vec2 desk=max(vec2(0.),abs(vec2(dx,abs(p.z)-4.59))-(p.x<0.?vec2(1.29,.53):vec2(.45,1.53)));
          ao*=1.-.49*exp(-dot(desk,desk)*4.);
        }
        if(!wing && p.y<.1 && p.x< -2. && p.z>2.) {
          vec2 oval=(p.xz-vec2(-6.37,6.74))/vec2(2.14,1.21);
          float under=dot(oval,oval);
          ao*=.44+.56*smoothstep(.31,2.17,under);
        }
        vec3 view=normalize(eye-p);
        vec3 reflection=reflect(-view,vec3(0.,1.,0.));
        if(!wing && p.y<.1){
          vec2 hit=p.xz+reflection.xz*19.5/max(.05,reflection.y);
          light+=vec3(1.52,1.26,.95)*exp(-dot(hit,hit)*.046);
          light+=vec3(1.,.82,.61)*.68*exp(-abs(length(hit)-8.6)*.88);
          // Blue north glazing reflected across the polished floor.
          float reach=(-17.96-p.z)/min(-.001,reflection.z);
          vec2 glassHit=vec2(p.x+reflection.x*reach,reflection.y*reach);
          float stripe=exp(-glassHit.x*glassHit.x*.68)*smoothstep(.3,1.,glassHit.y)
            *(1.-smoothstep(2.9,5.8,glassHit.y));
          light+=vec3(.045,.39,1.45)*stripe;
          // Blurred images of the cornice lights in the polished stone.
          vec2 cornice=p.xz+reflection.xz*4.15/max(.05,reflection.y);
          vec2 spot=abs(cornice);
          light+=vec3(.92,.69,.39)*exp(-6.*abs(max(spot.x,spot.y)-5.5)-min(spot.x,spot.y));
        }
        light+=vec3(.32,.31,.28)*pow(max(0.,1.-view.y),2.);
      }
      if(brass) {
        vec3 ray=reflect(normalize(p-eye),n);
        float sheen=pow(max(0.,dot(ray,normalize(vec3(.23,.91,-.35)))),18.);
        light+=vec3(2.5,1.98,1.1)*(.13+sheen);
        if(r<1. && p.y<.1) {
          float shine=pow(max(0.,cos(atan(ray.z,ray.x)*8.+grain*.59)),12.);
          light+=vec3(2.1,1.54,.95)*(shine+.13);
        }
      }
      // Dark red oak, deeper moulding lines and narrow, satin highlights.
      bool wood=!brass && diffuseColor.r>2.6*diffuseColor.g && diffuseColor.r<.4;
      if(wood) {
        float w=abs(n.y)>.65?p.z:p.y;
        diffuseColor.rgb*=.86+.059*sin(w*51.+grain*8.)+.03*cos(w*71.+grain*13.);
      }
      ao*=max(.24,1.03-cover*1.17);
      light*=vec3(.46,.47,.50);
      if(diffuseColor.r>6.) {
        // Reuse the medallion in the plaster drawing for the friezes.
        bool rim=p.y>15.;
        float phase=atan(p.x,p.z)*(rim?15.278875:10.185916);
        float v=rim ? (p.y-15.82)*.31 : (p.y-8.90)*.66;
        vec2 st=vec2(phase,.684+v);
        vec2 dx=dFdx(st),dy=dFdy(st);
        dx.x-=round(dx.x);dy.x-=round(dy.x);
        st.x=.5+(fract(st.x)-.5)*.425;
        diffuseColor.rgb=textureGrad(panel,st,dx,dy).rgb*vec3(.89,.73,.49);
      } else if(diffuseColor.r>5.) {
        diffuseColor.rgb=texture2D(oculus,.5+p.xz/2.87).rgb*vec3(.79,1.26,1.63);
      } else if(diffuseColor.r>4.) {
        float phase=atan(p.x,p.z)*3.183099;
        vec2 reliefUV=vec2(phase,(8.4-r)/5.03);
        vec2 dx=dFdx(reliefUV),dy=dFdy(reliefUV);
        dx.x-=round(dx.x);dy.x-=round(dy.x);
        vec3 relief=textureGrad(panel,reliefUV,dx,dy).rgb;
        diffuseColor.rgb=relief*(.71+.52*pow(abs((r-5.87)*.395),3.));
      } else if(windowPane) {
        vec3 ray=normalize(p-eye);
        bool north=p.z<0.;
        vec2 base=vec2(north?0.:.5,wing?0.:.5);
        float lateral=wing ? p.x-sign(p.x)*19.8 : p.x;
        vec2 lookup=vec2((north?1.:-1.)*(ray.x*.403+lateral*.015),ray.y*.51+(foot-2.)*.034);
        vec2 imageUV=base+clamp(.5+lookup,.028,.972)*.5;
        vec3 exterior=texture2D(outside,imageUV).rgb;
        vec3 daylight=vec3(.24,.26,.28)+exterior*2.35;
        if(p.z< -16. && p.y<4.1)daylight=vec3(.009,.034,.118)+exterior*vec3(.053,.235,1.13);
        if(p.y>12.) daylight=vec3(.33,.31,.27)*(.87-.42*smoothstep(12.,13.9,p.y));
        diffuseColor.rgb=mix(daylight,vec3(.019,.032,.057)+exterior*.075,evening);
      } else if(!lit) {
        diffuseColor.rgb*=light*ao*(.32+.77*grain)*mix(vec3(1.),vec3(.71,.62,.54),evening);
      }
    `);
    sh.uniforms.hallOrigin={value:mat.userData.origin};
    sh.fragmentShader='uniform vec3 hallOrigin;\n'+sh.fragmentShader;
  };
  return mat;
}
