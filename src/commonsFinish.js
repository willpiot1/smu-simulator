import * as T from 'three';
import { coxLights } from './coxFinish.js';
import { surfaceMaterial } from './pbr.js';

// Paint soft contact and cove shading on two plans, one for each floor.
// Static, world-space coordinates keep the stone grain steady underfoot.
function floorMap() {
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=1152;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,768,1152);
  ctx.scale(768/28,1152/70); ctx.translate(-82,35);
  const shadow=(x,z,l,w,strength=.44)=>{
    ctx.save(); ctx.translate(x,z); ctx.scale(l,w);
    const g=ctx.createRadialGradient(0,0,0,0,0,.8);
    g.addColorStop(0,'rgba(0,0,0,'+strength+')');
    g.addColorStop(.45,'rgba(0,0,0,'+strength*.69+')');
    g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g; ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  };
  const tex=new T.CanvasTexture(canvas);
  tex.flipY=false;
  return {tex,shadow};
}

// A small density volume for the static structure. A filtered sample
// just outside each surface estimates how much of the hemisphere is
// blocked by the nearby floor, soffits, columns and furniture.
function occlusionVolume() {
  const w=140,h=64,d=350;
  const data=new Uint8Array(w*h*d);
  const stamp=(x,y,z,l,t,b)=>{
    const min=(v,r)=>Math.max(0,Math.floor((v-r/2)*5));
    const max=(v,r,a)=>Math.min(a,Math.ceil((v+r/2)*5));
    const i=min(x-82,l),j=min(y+.4,t),k=min(z+35,b);
    const a=max(x-82,l,w),c=max(y+.4,t,h),e=max(z+35,b,d);
    const opacity=255*Math.min(1,l*5,t*5,b*5);
    for(let u=k;u<e;u++) for(let v=j;v<c;v++){
      const offset=w*(v+h*u);
      for(let q=offset+i;q<offset+a;q++) data[q]=Math.max(data[q],opacity);
    }
  };
  const volume=new T.Data3DTexture(data,w,h,d);
  volume.format=T.RedFormat;
  volume.minFilter=T.LinearMipmapLinearFilter;
  volume.magFilter=T.LinearFilter;
  volume.generateMipmaps=true;
  volume.needsUpdate=true;
  return {stamp,volume};
}

export function finishes() {
  const {stamp,volume}=occlusionVolume();
  const floors=[floorMap(),floorMap()];
  function finish(color,kind='matte',roughness=.77,metalness=.025) {
    const m=kind==='brick'?surfaceMaterial('brick',{color,scale:1.04}):
      new T.MeshStandardMaterial({color,roughness,metalness});
    const prev=m.onBeforeCompile, key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'Commons'+kind;
    m.onBeforeCompile=function(sh,r) {
      prev.call(this,sh,r);
      sh.uniforms.uLate=coxLights;
      sh.uniforms.uDensity={value:volume};
      sh.uniforms.uPlan={value:floors[kind==='upper'||kind==='carpet'||kind==='parquet'||kind==='rug'?1:0].tex};
      const floor=kind==='floor'||kind==='upper';
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
        uniform float uLate;
        uniform highp sampler3D uDensity;
        float occ(vec3 p,float lod){
          return textureLod(uDensity,(p-vec3(82.,-.4,-35.))/vec3(28.,12.8,70.),lod).r;
        }
        uniform sampler2D uPlan;
        float grain(vec2 q) {
          vec3 p=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }`)
        .replace('#include <opaque_fragment>',`
          vec3 P=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz-vec3(0.,-8.23,351.);
          vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
          float z=abs(P.z), d=abs(P.x-88.);
          float day=1.-uLate;
          float edge=min((z>20.75?33.45:20.65)-z,108.-P.x);
          float open=1.-smoothstep(13.8,16.7,z);
          float ledge=1.-smoothstep(99.,103.,P.x);
          float light=day*open*ledge;
          float wash=exp(-.058*d)*light*(.64-.34*N.x+.24*N.y);
          float coves=exp(-abs(P.y-4.1)*1.8)*open;
          float spot=exp(-pow(abs(mod(P.z+2.44,4.88)-2.44),2.)*.48);
          vec3 bounce=vec3(1.,.827,.69)*(.28+.092*N.y+.12*(1.-open*ledge));
          bounce+=vec3(.78,.91,1.)*wash*(.36+.23*spot);
          bounce+=vec3(1.,.77,.52)*(.14*coves+.18*spot*exp(-.32*abs(P.x-101.5)));
          float column=length(vec2(P.x-101.5,z));
          float uplight=length(vec2(column-4.24,z-2.13));
          bounce+=vec3(1.,.78,.5)*2.6*exp(-uplight*uplight*4.-P.y*1.28);
          // Cove wash, pools around the two ranks of pendant fixtures,
          // and the grazing light under the reading-room cornices.
          float longZ=abs(mod(P.z+4.325,8.65)-4.325);
          float ring=length(vec2(P.x-93.78,longZ));
          float lampDist=length(vec2(P.x-104.52,abs(z-8.87)-3.845));
          float study=exp(-.65*lampDist*lampDist)*exp(-1.15*abs(P.y-8.));
          float ceiling=exp(-.244*ring*ring-.8*abs(P.y-11.26));
          float spill=exp(-.26*lampDist*lampDist-abs(P.y-5.)*.26)*smoothstep(3.8,4.6,P.y);
          float down=length(vec2(abs(P.x-94.45),z-16.16));
          float end=exp(-.11*down*down-.34*P.y);
          float baseLight=exp(-.6*abs(P.x-101.27)-.73*abs(P.y-2.3))*spot;
          float luminous=study*2.8+ceiling*1.12+end*1.78+.71*spill+baseLight*.72;
          bounce+=vec3(1.,.762,.503)*luminous;
          float hall=1.-smoothstep(2.7,4.37,P.y);
          float stair=exp(-.12*pow(abs(P.x-99.),2.)-.57*z*z)*hall;
          bounce+=vec3(1.,.78,.51)*stair*.29;
          float pane=smoothstep(3.8,5.4,P.y)*exp(-.69*d)*open;
          bounce+=vec3(.22,.28,.364)*pane*day;
          float falloff=exp(-abs(P.y-2.)*.28)*exp(-abs(P.x-94.)*.21);
          bounce+=vec3(1.98,1.24,.54)*falloff*smoothstep(14.8,18.18,P.z);
          float sconce=length(vec2(abs(P.x-101.94),mod(P.z+.05,3.33)-1.665));
          bounce+=vec3(1.,.85,.61)*exp(-1.48*sconce*sconce-abs(P.y-2.7)*.74);
          bounce+=vec3(1.,.86,.67)*smoothstep(83.,85.,P.x)*(1.-smoothstep(85.,88.,P.x))*.33;
          float nearest=length(vec2(mod(P.x-88.67+1.92,3.84)-1.92,mod(P.z+1.105,2.21)-1.105));
          bounce+=vec3(1.,.85,.67)*exp(-nearest*nearest*2.1)*smoothstep(10.45,11.42,P.y);
          // Sun through the western muntins. Project the openings on the
          // floor and stair wall with a broad penumbra on the distant edges.
          #if NUM_DIR_LIGHTS > 0
            vec3 S=(vec4(directionalLights[0].direction,0.)*viewMatrix).xyz;
            vec3 W=P+S*((88.-P.x)/min(S.x,-.05));
            float u=abs(mod(W.z+2.44,4.88)-2.44);
            float sun=smoothstep(4.,4.35,W.y)*(1.-smoothstep(10.7,11.22,W.y))
              *(1.-smoothstep(1.86,2.18,u))*(1.-smoothstep(11.92,12.54,abs(W.z)));
            sun*=smoothstep(.14,.53,-S.x)*smoothstep(88.,89.,P.x)*(1.-smoothstep(101.,102.,P.x));
            sun*=.48+.52*smoothstep(.0,.17,abs(mod(u+.49,.98)-.49));
            sun*=.67+.33*smoothstep(.0,.12,abs(mod(W.y+.44,.88)-.44));
            bounce+=sun*max(0.,dot(S,N))*directionalLights[0].color*.34;
          #endif
          // Cool sky light on the carved limestone; narrow warm strips
          // on the desk bays and the plaster face of the overlook.
          float alcove=abs(mod(z-4.305,3.33)-1.665);
          float lit=exp(-1.36*abs(P.x-101.31))*smoothstep(4.21,4.86,z)*open;
          float lamp=exp(-4.6*abs(P.y-3.62))*(1.-smoothstep(.69,1.02,alcove));
          bounce+=vec3(1.,.73,.38)*lit*lamp*2.75;
          float wallLamp=exp(-1.86*abs(P.y-6.68)-4.3*pow(abs(1.665-alcove),2.));
          bounce+=vec3(1.,.73,.45)*wallLamp*lit*3.;
          bounce+=day*vec3(.03,.135,.268)*open*ledge*max(0.,.5-.5*N.x);
          bounce+=vec3(1.,.72,.38)*exp(-abs(P.x-99.)*1.65-abs(z-2.64)*1.54-.77*abs(P.y-2.94));
          if(P.y>4.4 && P.x>101.72 && z<20.58) {
            float bay=abs(mod(z-4.305,3.33)-1.665);
            float wall=exp(-1.7*abs(P.x-101.93));
            bounce+=vec3(1.,.71,.39)*wall*3.3*exp(-1.94*abs(P.y-6.64)-3.93*pow(abs(1.665-bay),2.));
          }
          if(P.z< -15. && P.y<4.02) {
            float u=mod(P.x-97.32,.584)-.292;
            bounce+=vec3(.66,.74,1.13)*smoothstep(16.,20.,z)*exp(-abs(P.y-2.6))*(.25+.6*exp(-50.*u*u));
          }
          if (z>20.61 && P.y>4.37) {
            float window=exp(-.24*min(108.-P.x,P.x-89.));
            float rz=mod(z-21.36,2.88)-1.44;
            float tableLight=exp(-.34*pow(abs(mod(P.x-90.26,5.51)-2.755),2.)
              -.31*pow(abs(mod(z-21.56,5.64)-2.82),2.));
            bounce=vec3(1.,.846,.74)*(.325+.174*N.y+.78*tableLight)
              +day*window*vec3(.62,.81,1.)*(.64+.64*exp(-rz*rz))*(.93+.22*N.y);
            if(P.z>0.) bounce+=vec3(1.,.79,.54)*exp(-abs(z-33.12)-1.5*abs(P.y-7.22)-2.6*pow(abs(mod(P.x-90.57,3.84)-1.92),2.))*3.4;
            else bounce+=vec3(1.,.71,.41)*exp(-abs(P.y-5.9)*1.41-abs(z-31.86)-.97*min(abs(P.x-99.26),abs(P.x-106.78)))*2.37;
          }
          vec2 texel=P.xz+P.y*vec2(.67,1.);
          vec3 albedo=diffuseColor.rgb;
          float ao=(.73+.27*smoothstep(0.,.65,P.y))*(.74+.26*smoothstep(.0,1.3,edge));
          ${floor?`
            vec2 q=P.xz*vec2(1.05,1.48);
            vec2 px=max(vec2(.0001),fwidth(q));
            vec2 seam=1.-smoothstep(vec2(.0),px+vec2(.002),abs(fract(q+.5)-.5));
            float joint=max(seam.x*min(.65,.004/px.x),seam.y*min(.65,.004/px.y));
            float chips=grain(floor(q*87.));
            float visible=1.-smoothstep(.004,.015,max(px.x,px.y));
            albedo*=.964+.073*grain(floor(q))-.62*joint+visible*(.185*(chips-.45)-.29*step(.935,chips));
            ao*=texture2D(uPlan,(P.xz-vec2(82.,-35.))/vec2(28.,70.)).r;
            // Reflected light from the tall western bays on satin limestone.
            vec3 ray=reflect(normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz),N);
            vec3 hit=P+ray*((88.-P.x)/min(-.01,ray.x));
            float window=smoothstep(2.,5.,hit.y)*(1.-smoothstep(9.,14.,hit.y))
              *(1.-smoothstep(1.1,2.55,abs(mod(hit.z+2.44,4.88)-2.44)));
            bounce+=vec3(.32,.38,.45)*window*light*smoothstep(.08,.6,-ray.x);
          `:''}
          ${kind==='oak'?`
            float grainLine=sin(131.*texel.y+2.3*sin(texel.x*3.+texel.y*8.));
            albedo*=1.+.07*grainLine+.09*grain(floor(texel*vec2(2.,107.)));
          `:''}
          ${kind==='stone'?`
            albedo*=.972+.056*grain(floor(texel*121.));
          `:''}
          ${kind==='rug'?`
            vec2 q=abs(P.xz-vec2(103.078,-26.91));
            vec2 p=fract(q*2.+.5)-.5;
            float diamond=abs(p.x)+abs(p.y);
            float motif=sin(24.*diamond)*sin(14.*p.x)*sin(14.*p.y);
            albedo*=.58+.29*grain(floor(q*186.))+.31*motif;
            albedo+=vec3(.256,.129,.065)*(1.-smoothstep(.012,.054,abs(diamond-.29)));
            albedo=mix(albedo,vec3(.038,.019,.041),.66*smoothstep(1.68,1.82,max(q.x-.427,q.y)));
            ao*=texture2D(uPlan,(P.xz-vec2(82.,-35.))/vec2(28.,70.)).r;
          `:''}
          ${kind==='parquet'?`
            vec2 tile=floor(P.xz*2.);
            vec2 q=mod(tile.x+tile.y,2.)<1.?P.xz:P.zx;
            vec2 plank=floor(q*vec2(2.,12.));
            ao*=texture2D(uPlan,(P.xz-vec2(82.,-35.))/vec2(28.,70.)).r;
            albedo*=.75+.34*grain(plank)+.11*grain(floor(q*vec2(12.,240.)));
          `:''}
          ${kind==='carpet'?`
            vec2 q=P.xz*1.37;
            albedo*=.72+.19*grain(floor(q))+.29*grain(floor(q*114.));
            ao*=texture2D(uPlan,(P.xz-vec2(82.,-35.))/vec2(28.,70.)).r;
          `:''}
          ${kind==='banquette'?`
            vec2 loop=mat2(.82,.57,-.57,.82)*P.zy*vec2(3.6,4.7);
            vec2 f=abs(fract(loop)-.5);
            float line=min(min(f.x,f.y),abs(f.x-f.y)*.7);
            albedo+=vec3(.15,.19,.25)*(1.-smoothstep(.005,.022+fwidth(line),line))
              *(1.-smoothstep(.01,.22,length(fwidth(loop))));
          `:''}
          ${kind==='textile'?`
            vec2 weave=vec2(abs(N.x)>.65?P.z:P.x,abs(N.y)>.65?P.z:P.y)*vec2(61.,57.);
            float thread=sin(6.28*weave.x)*cos(6.28*weave.y);
            albedo*=1.+.135*thread*(1.-smoothstep(.11,.56,length(fwidth(weave))));
          `:''}
          float density=.53*occ(P+N*.37,1.37)+.34*occ(P+N*.67,2.27)+.30*occ(P+N*1.28,3.34);
          ao*=clamp(1.062-1.39*density,.31,1.);
          outgoingLight=ao*(outgoingLight*${kind==='metal'?'.48':'.22'}+albedo*bounce);
          #include <opaque_fragment>`);
    };
    return m;
  }
  const glow=new T.MeshBasicMaterial({color:new T.Color(6.3,4.07,2.26)});
  return {stamp,finish,glow,shade:(x,z,l,w,s,upper=false)=>floors[upper?1:0].shadow(x,z,l,w,s),
    stone:finish('#d9d3cd','stone'), milk:finish('#fff8ec'),plaster:finish('#eee8e3'),
    gold:finish('#987546','metal',.31,.68), iron:finish('#28242a','metal',.39,.44),
    floor:finish('#cfc5bf','floor',.39),upper:finish('#c5b6a3','upper'),
    wood:finish('#b48050','oak'), walnut:finish('#624431','oak'),ink:finish('#393435'),
    reveal:finish('#a38e79'),brick:finish('#b8a9a5','brick')};
}
