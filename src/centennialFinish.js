// Static material batches use colour tags above 1 for stone, paving,
// glazing and lamps. Keep the extra shader work local to these buildings.
import * as T from 'three';
import { scan } from './pbr.js';
import { coxLights } from './coxFinish.js';

export const pane=new T.Color(7,0,0);
const reflection=`
  vec3 ray=normalize(walkP-cameraPosition);
  bool north=walkP.z>410.;
  vec3 n=north?vec3(0.,0.,-1.):vec3(1.,0.,0.);
  vec3 r=reflect(ray,n);
  vec3 at=walkP+r*(north?14.:29.)/max(.32,abs(dot(n,r)));
  float u=north?at.x:at.z;
  float h=at.y+9.;
  float crown=7.32+1.88*sin(u*.43)+1.02*sin(u*1.41)+.23*sin(u*5.17);
  float leaves=texture2D(walkStone,at.xy*.28+at.zy*.34).r;
  float sky=smoothstep(crown-.48,crown+.44,h+8.*(leaves-.3));
  float interior=.72+.28*cos(floor(walkP.x*1.2)+floor(walkP.z*1.7));
  vec3 yard=mix(vec3(.062,.089,.064)*(.43+leaves*1.9),vec3(.37,.502,.619),sky);
  yard=mix(vec3(.21,.207,.167),yard,smoothstep(-.48,.22,h));
  float glare=pow(1.-abs(dot(ray,n)),3.);
  outgoingLight=(yard*(.61+.32*glare)+vec3(.045,.049,.052))*interior*(1.-.9*evening);
  outgoingLight+=evening*vec3(.65,.364,.143)*pow(interior,7.);
`;

export function finish(mat,detail){
  const setup=mat.onBeforeCompile,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'Centennial'+detail;
  mat.onBeforeCompile=function(sh,renderer){
    setup.call(this,sh,renderer);
    sh.vertexShader='varying vec3 walkP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n walkP=position;');
    sh.uniforms.evening=coxLights;
    sh.uniforms.walkStone={value:scan('concreteD')};
    sh.fragmentShader='varying vec3 walkP; uniform float evening; uniform sampler2D walkStone;\n'+sh.fragmentShader;
    if(detail)sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(vColor.r>8.5){
        vec2 q=walkP.xz-vec2(176.,309.);
        vec2 uv=mat2(.724,.69,-.69,.724)*q;
        vec2 edge=abs(mod(uv+1.64,3.28)-1.64);
        vec2 tile=uv/.41;
        vec2 grout=smoothstep(vec2(.001),.014+fwidth(tile),abs(fract(tile+.5)-.5));
        vec3 grain=texture2D(walkStone,q*.42).rgb;
        float border=smoothstep(.183,.22,min(edge.x,edge.y));
        float ao=smoothstep(1.9,5.3,dot(q,vec2(.69,.724))+6.92);
        diffuseColor.rgb=vec3(.58,.51,.46)*(.55+grain*1.44)*(.6+.4*border)*(.68+.32*grout.x*grout.y)*(.48+.52*ao);
      }
      else if(vColor.r>7.5){
        vec2 q=walkP.xz-vec2(243.4,375.4);
        vec2 edge=abs(mod(q+2.48,4.96)-2.48);
        bool trim=min(edge.x,edge.y)<.174;
        vec2 uv=trim ? q/.348 : mat2(.707,-.707,.707,.707)*q/.247;
        vec2 aa=fwidth(uv);
        vec2 joint=smoothstep(vec2(.003),aa+.026,abs(fract(uv+.5)-.5));
        float wear=fract(dot(fract(floor(uv)*vec2(.179,.217)),vec2(26.52,48.9)));
        float fade=1.-smoothstep(.32,1.3,max(aa.x,aa.y));
        vec3 grain=texture2D(walkStone,q*.38).rgb;
        diffuseColor.rgb=(trim?vec3(.75,.692,.61):vec3(.43,.398,.375))*(.63+grain*1.17)*
          (1.+fade*(.174*(wear-.5)-.48*(1.-joint.x*joint.y)));
      }
      else if(vColor.r>5.5)diffuseColor.rgb=vec3(.34);
      else if(vColor.r>2.){
        bool vertical=vColor.r>3.5;
        bool patio=walkP.z>417. && walkP.z<429.62 && !vertical;
        vec2 uv=vertical?vec2(walkP.x+walkP.z,walkP.y):walkP.xz;
        if(walkP.z<300.)uv=vec2(.722*walkP.x-.692*walkP.z,.692*walkP.x+.722*walkP.z);
        vec2 grid=uv/(vertical?vec2(1.33,.615):patio?vec2(.435,.215):vec2(1.78,1.21));
        vec2 aa=fwidth(grid);
        if(patio)grid.x+=mod(floor(grid.y),2.)*.5;
        vec2 line=smoothstep(vec2(.001),aa+(patio?.029:.006),abs(fract(grid+.5)-.5));
        vec3 grain=texture2D(walkStone,uv*.47).rgb;
        float wear=fract(dot(fract(floor(grid)*vec2(.199,.169)),vec2(26.52,48.9)));
        float fade=1.-smoothstep(.32,1.16,max(aa.x,aa.y));
        vec3 base=vertical?vec3(.71,.64,.53):patio?vec3(.39,.362,.316):vec3(.58,.513,.43);
        diffuseColor.rgb=base*(.59+grain*1.28)*(1.+fade*(.12*(wear-.5)-.42*(1.-line.x*line.y)));
        if(patio){
          vec2 q=vec2(abs(walkP.x-156.5),walkP.z);
          float d=min(length(vec2(abs(q.x-10.05)-3.71,q.y-421.82)),length(vec2(q.x-6.12,q.y-426.32)));
          diffuseColor.rgb*=(1.-.51*exp(-.99*d*d))*(.72+.28*smoothstep(0.,1.2,429.62-q.y));
        }
      }
    `);
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',`
      // Occlusion under the deep Blanton porch, also present without
      // shadow maps on phones. The six column bases shade the landing.
      if(walkP.x>222.28 && walkP.x<230.71 && abs(walkP.z-375.4)<10.38 && walkP.y<8.58){
        float edge=min(230.71-walkP.x,10.38-abs(walkP.z-375.4));
        float cover=smoothstep(0.,5.,edge);
        float base=length(vec2(walkP.x-229.16,mod(walkP.z-375.4,3.52)-1.76));
        outgoingLight=mix(outgoingLight,outgoingLight*.28+diffuseColor.rgb*vec3(.125,.098,.075),cover);
        outgoingLight*=.68+.32*smoothstep(.72,1.72,base+abs(walkP.y+3.84));
      }
      if(walkP.z>429.78 && walkP.x>145.85 && walkP.x<166.12 && walkP.y< -4.6){
        vec2 spot=vec2(mod(walkP.x-154.5,4.)-2.,mod(walkP.z-433.04,3.65)-1.825);
        float wash=exp(-.71*dot(spot,spot));
        float edge=smoothstep(-8.69,-8.15,walkP.y);
        float window=exp(-.2*(walkP.x-156.5)*(walkP.x-156.5)-.34*(walkP.z-429.6));
        outgoingLight=outgoingLight*.29+diffuseColor.rgb*vec3(1.,.789,.545)*(.47+.31*wash+.11*edge);
        outgoingLight+=vec3(.41,.46,.52)*window*(1.-evening);
      }
      if(walkP.z>418. && walkP.z<429.78 && walkP.y> -8.69)
        outgoingLight+=diffuseColor.rgb*vec3(.216,.194,.157)*(1.-evening);
      ${detail?`if(vColor.r>6.5 && vColor.r<7.5){${reflection}}
      else if(vColor.r>5.5 && vColor.r<6.5)outgoingLight=vec3(4.,3.45,2.69);`:''}
      #include <opaque_fragment>
    `);
  };
  return mat;
}
