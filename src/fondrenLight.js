import * as T from 'three';
import { X,Z,F } from './fondrenPlan.js';
import { occlusion } from './hallKit.js';

// Surface IDs travel with the vertex colours, so tiled walls, upholstery,
// frosted windows and lights can all share the same draw call.
const surface=n=>new T.Color(n,0,0);
export const glazed=surface(6), terrazzo=surface(7), marble=surface(8), carpet=surface(9),
  daylight=surface(10), ceiling=surface(11), oak=surface(12), brass=surface(13),
  brick=surface(14), masonry=surface(15);
let texture;
function noise(){
  if(texture)return texture;
  const pixels=new Uint8Array(256*256);
  let seed=152;
  for(let i=0;i<pixels.length;i++)pixels[i]=(seed=Math.imul(seed,1664525)+1013904223)>>>24;
  texture=new T.DataTexture(pixels,256,256,T.RedFormat);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function scienceMaterial(outside=false){
  const mat=outside?new T.MeshStandardMaterial({vertexColors:true,roughness:.83}):new T.MeshBasicMaterial({vertexColors:true});
  const base=new T.Vector3(40,3,21), w=424,h=52,d=112;
  const field=outside?null:occlusion(mat,w,h,d,base);
  const sun=mat.userData.sun={value:1};
  mat.customProgramCacheKey=()=>outside?'scienceQuad':'scienceRooms';
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{grainMap:{value:noise()},solids:{value:field},base:{value:base},sunlight:sun,
      scaleField:{value:new T.Vector3(5/w,5/h,5/d)},anchor:{value:new T.Vector3(X,F,Z)}});
    sh.vertexShader='varying vec3 fp,fn;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      fp=position; fn=normal;
      #ifdef USE_INSTANCING
        fp=(instanceMatrix*vec4(position,1.)).xyz;
        fn=mat3(instanceMatrix)*normal;
      #endif`);
    sh.fragmentShader=`
      uniform highp sampler3D solids;
      uniform sampler2D grainMap;
      uniform vec3 base,scaleField,anchor;
      uniform float sunlight;
      varying vec3 fp,fn;
      float scatter(vec2 uv){return texture2D(grainMap,uv/256.).r-.5;}
      float seam(vec2 grid,float width,float offset){
        vec2 radius=fwidth(grid);
        grid.x+=offset*mod(floor(grid.y),2.);
        vec2 line=smoothstep(vec2(.0),radius+width,abs(fract(grid+.5)-.5));
        return (1.-line.x*line.y)*(1.-smoothstep(.15,.85,max(radius.x,radius.y)));
      }
      vec2 period(vec2 xy,vec2 pitch){return mod(xy+pitch*.5,pitch)-pitch*.5;}
    `+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=normalize(fn),p=fp;
      vec2 uv=abs(n.y)>.68?p.xz:vec2(p.x*n.z-p.z*n.x,p.y);
      float x=p.x,y=p.y,z=p.z;
      float tag=diffuseColor.r;
      vec3 c=diffuseColor.rgb;
      float fine=scatter(uv*142.), cloud=scatter(uv*3.8);
      ${outside?`
        if(tag>13.9){
          bool red=tag<14.5;
          vec2 g=uv/(red?vec2(.24,.082):vec2(1.15,.52));

          float block=scatter(floor(g+vec2(.5*mod(floor(g.y),2.),0.))+.5);
          c=red?vec3(.37,.122,.082):vec3(.68,.58,.465);
          c*=1.+block*(red?.51:.1)+fine*.24+.09*cloud;
          c=mix(c,red?vec3(.57,.415,.31):vec3(.32,.27,.21),seam(g,red?.104:.016,.5)*.64);
        }
        c*=.62+.38*smoothstep(-2.6,-.55,y);
        if(abs(x)<1.74 && z<.88)c*=.49+.51*smoothstep(-1.57,.88,z);
        if(tag>13.9 && tag<14.5)c*=.84;
        c*=1.-.33*exp(-abs(y-3.33)*6.);
        diffuseColor.rgb=c;
      `:interiorLight}
    `);
  };
  return mat;
}

// Local fixture and window lighting also runs when phone shadows are off.
// Reflect the troffer grid in the polished floor using the eye's mirror ray.
const interiorLight=`
  bool lobby=abs(x)<5.77;
  bool room=x>6. && x<36.8 && z> -7.84;
  float windowX=mod(x-7.98+1.75,3.5)-1.75;
  float occ=textureLod(solids,(p+base+n*.173)*scaleField,1.33).r+
    textureLod(solids,(p+base+n*.43)*scaleField,2.66).r;
  float ao=exp(-1.58*occ);
  vec3 eye=cameraPosition-anchor, v=normalize(eye-p);
  vec3 light=vec3(.81,.805,.79)*(.98+.31*n.y+.09*n.x-.065*n.z);
  vec3 shine=vec3(0.);
  if(lobby){
    float lampD=length(vec2(abs(x)-3.82,z+5.52));
    light*=vec3(.93,.795,.666);
    if(y<.025 && n.y>.97){
      vec2 t=vec2(abs(x)-3.91,z+5.78);
      float chair=length(vec2(max(abs(t.x),abs(t.y))-.855,min(abs(t.x),abs(t.y))));
      ao*=1.-.52*exp(-dot(t,t)*1.16)-.26*exp(-chair*chair*14.);
      vec2 glint=p.xz-v.xz*2.95/max(.08,v.y);
      glint=vec2(abs(glint.x)-3.82,.48*(glint.y+5.52));
      shine+=vec3(.57,.416,.217)*exp(-dot(glint,glint)*1.78);
    }
    light+=vec3(1.8,1.33,.79)*(exp(-lampD*.91-abs(y-3.12)*1.2)+.105*exp(-lampD*.39));
    light+=vec3(.64,.71,.93)*sunlight*exp(-max(.0,-z-2.)*.41);
    light+=vec3(.51,.72,1.1)*(.3+.7*sunlight)*smoothstep(2.,5.,y)*smoothstep(10.,17.,-z);
    light+=vec3(.54,.43,.31)*exp(-abs(x)*.66-abs(z+13.)*.6);
  }else{
    vec2 pitch=room?vec2(3.,2.42):vec2(3.,48.);
    vec2 center=room?vec2(7.8,-4.17):vec2(8.,-9.54);
    float ceilingY=room?3.63:2.82;
    vec2 d=period(p.xz-center,pitch);
    light+=vec3(.69,.72,.78)*exp(-.55*dot(d,d)-abs(y-ceilingY)*.67);
    if(room){
      light*=x<21.?vec3(.73,.717,.754):vec3(.96,.945,.914);
      float depth=max(0.,-z-.58);
      float wash=exp(-depth*.53-.53*windowX*windowX)*sunlight;
      light+=vec3(.94,1.22,1.6)*wash*(.86-.55*n.z);
      if(x<21.){
        vec2 beam=vec2(mod(x+.42*depth-6.23,3.5)-1.75,y+.64*depth);
        vec2 edge=smoothstep(vec2(.0),vec2(.052)+.006*depth,vec2(.81,1.19)-abs(beam-vec2(.0,2.02)));
        float bars=smoothstep(.007,.042,abs(mod(beam.y-2.02+.2,.4)-.2));
        light+=vec3(4.,3.5,2.87)*(.24+.76*bars)*sunlight*edge.x*edge.y*(.19+.81*smoothstep(.01,.07,abs(beam.x)))*(.2+max(.0,dot(n,vec3(.4,.64,.88))));
      }
      float row=mod(x-(x>21.?25.86:10.06)+.683,1.366)-.683;
      float seat=abs(abs(z+4.195)-1.835);
      seat=min(seat,abs(seat-.99));
      float h=y-(x>20.4?.0:x>16.17?.64:x>13.44?.32:.0);
      if(h<.03 && x>(x>21.?25.2:9.38) && x<(x>21.?34.61:18.9) && !(x>16.9 && x<21. && z< -4.))
        ao*=1.-.62*exp(-6.*row*row-8.*seat*seat);
      light+=vec3(.01,.17,.83)*exp(-length(p-vec3(x>21.?23.15:7.35,1.18,x>21.?-2.18:-6.18))*3.);
    }else if(n.y>.92 && abs(tag-7.)<.1){
      vec2 reflection=p.xz-v.xz*(ceilingY-y)/max(.08,v.y);
      vec2 spec=period(reflection-center,pitch);
      shine=vec3(.34,.35,.38)*exp(-dot(spec*vec2(.96,1.86),spec*vec2(.96,1.86)))*smoothstep(.06,.3,v.y);
    }
    light+=vec3(.31,.51,.87)*sunlight*smoothstep(39.,43.5,x);
  }
  if(tag>5.5){
    if(tag<6.5){
      vec2 grid=uv/vec2(.424,.201);
      c=vec3(.86,.807,.737)*(.98+.046*cloud-.31*seam(grid,.021,.5));
      shine+=vec3(.095)*pow(1.-abs(dot(n,v)),3.);
    }else if(tag<7.5){
      float rim=smoothstep(1.08,1.097,abs(z+9.54));
      if(z< -11.2 && x>37.)rim=1.-smoothstep(.0,.01,min(.715-abs(x-38.74),.742-abs(z+14.22)));
      c=mix(vec3(.595,.538,.479),vec3(.185,.157,.135),rim)*(1.+.62*fine+.31*scatter(uv*239.));
    }else if(tag<8.5){
      c=vec3(.647,.537,.425)*(1.+.13*cloud+.09*scatter(uv*vec2(18.,4.))+.089*fine-.15*seam(uv/.82,.006,.0));
      shine=vec3(.115,.104,.09)*exp(-abs(x)*.75);
    }else if(tag<9.5){
      c=vec3(.113,.119,.134)*(1.+.59*fine+.21*cloud-.17*seam(uv/.53,.015,.0)+.21*scatter(uv*vec2(62.,10.)));
    }else if(tag<10.5){
      c=mix(vec3(.13,.22,.35),vec3(2.1,2.78,3.55)*(.82+.16*y+.28*cloud),sunlight);
      light=vec3(1.);ao=1.;
    }else if(tag<11.5){
      c=vec3(.91,.9,.885)*(1.+.2*fine-.36*seam(uv/vec2(.60,1.21),.019,.0));
    }else if(tag<12.5){
      c=vec3(.594,.323,.166)*(1.+.14*cloud+.21*scatter(uv*vec2(74.,3.)));
    }else{
      c=vec3(.64,.408,.19)*(.85+.54*n.y+.37*sin(14.*n.y));
      shine=vec3(.79,.64,.47)*pow(abs(reflect(-v,n).y),10.);
    }
  }else if(c.b>c.r*2. && tag<.04){
    shine+=vec3(.052,.062,.083)*(.28+pow(1.-abs(dot(n,v)),3.));
  }else if(tag>2.){light=vec3(1.);ao=1.;}
  diffuseColor.rgb=(c*light+shine)*ao;
`;
