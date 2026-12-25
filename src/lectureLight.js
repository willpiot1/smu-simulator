import * as T from 'three';

// Diffuse transport for the windowless floor. A filtered occupancy field
// keeps contact shadows attached to desks, seat frames and wall reveals,
// including on phones without the screen-space occlusion pass.
export function interiorMaterials() {
  const nx=280,ny=64,nz=200, data=new Uint8Array(nx*ny*nz);
  const density=new T.Data3DTexture(data,nx,ny,nz);
  Object.assign(density,{format:T.RedFormat,magFilter:T.LinearFilter,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,needsUpdate:true});
  function stamp(x,y,z,w,h,d) {
    if (w*h*d<.001) return;
    const limits=(a,b,n)=>[Math.max(0,Math.floor(5*(a-b/2))),Math.min(n,Math.ceil(5*(a+b/2)))];
    const [i,m]=limits(x-48,w,nx),[j,k]=limits(y+1.6,h,ny),[l,o]=limits(z-292,d,nz);
    const opacity=255*Math.min(1,w*6,h*6,d*6);
    for(let u=l;u<o;u++)for(let v=j;v<k;v++) {
      const off=(v+u*ny)*nx;
      for(let a=off+i;a<off+m;a++)data[a]=Math.max(data[a],opacity);
    }
  }
  const materials=new Map();
  function material(kind) {
    if(materials.has(kind))return materials.get(kind);
    if(kind==='shadow') {
      const m=new T.ShaderMaterial({
        transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
        vertexShader:`varying vec3 q;
          void main(){q=vec3(uv*2.-1.,instanceColor.r);
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec3 q;
          void main(){float d=dot(q.xy,q.xy);
          gl_FragColor=vec4(.019,.015,.022,q.z*exp(-3.7*d)*(1.-smoothstep(.55,1.,d)));}`
      });
      materials.set(kind,m);return m;
    }
    const m=new T.ShaderMaterial({
      uniforms:{field:{value:density}},
      vertexShader:`
        varying vec3 P,N,C;
        void main(){
          vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
          mat3 R=mat3(instanceMatrix);
          N=normalize(R*(normal/vec3(dot(R[0],R[0]),dot(R[1],R[1]),dot(R[2],R[2]))));
          P=p; C=instanceColor;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying vec3 P,N,C;
        uniform highp sampler3D field;
        float occ(vec3 p,float lod){return textureLod(field,(p-vec3(48.,-1.6,292.))/vec3(56.,12.8,40.),lod).r;}
        float noise2(vec2 v){
          vec3 q=fract(vec3(v.xyx)*vec3(.1031,.11369,.13787));
          q+=dot(q,q.yzx+19.19);
          return fract((q.x+q.y)*q.z);
        }
        float grid(float a,float w) {
          float f=max(.0001,fwidth(a));
          return (1.-smoothstep(.0,f+w,abs(fract(a+.5)-.5)))*min(1.,w/f);
        }
        void main(){
          vec3 n=normalize(N);
          vec3 albedo=C;
          vec3 v=normalize(cameraPosition-P-vec3(0.,-15.216,0.));
          float rim=pow(1.-max(.0,dot(n,v)),3.);
          vec2 q=vec2(abs(n.x)>.65?P.z:P.x,abs(n.y)>.65?P.z:P.y);
          float grain=noise2(floor(q*157.))-.5;
          float fuzz=1.-smoothstep(.006,.04,length(fwidth(q)));
          albedo*=1.+.064*grain*fuzz;
          ${kind==='wood'?`
            float a=sin(q.x*71.+.86*sin(q.y*1.83+q.x*5.));
            albedo*=1.+.09*a+.13*noise2(floor(q*vec2(146.,2.)))+.059*sin(q.x*20.);
            albedo*=1.-.37*grid(q.x/1.18,.002);
          `:kind==='carpet'?`
            vec2 tile=floor(q*1.42);
            vec2 fiber=mod(tile.x+tile.y,2.)<1.?q:q.yx;
            vec2 angle=mat2(.86,-.52,.52,.86)*q;
            vec2 crack=abs(fract((angle+sin(angle.yx*37.)*.009+sin(angle.yx*13.)*.012)*3.2)-.5);
            float loop=min(crack.x,crack.y);
            albedo*=.83+.19*noise2(tile)+grain*fuzz*.58+.16*noise2(floor(fiber*vec2(72.,9.)));
            albedo+=.028*(1.-smoothstep(.001,.019,loop))*(.4+noise2(floor(q*16.)))*(1.-smoothstep(.02,.21,fwidth(loop)));
            albedo*=.88;
          `:kind==='ceiling'?`
            albedo*=1.-.77*max(grid(q.x/.62,.009),grid(q.y/1.24,.005));
          `:kind==='mesh'?`
            vec2 weave=q*vec2(103.,147.);
            float thread=max(grid(weave.x,.11),grid(weave.y,.13));
            float lod=smoothstep(.34,.93,length(fwidth(weave)));
            if(lod<.55 && thread<.18)discard;
            albedo*=mix(.42+thread*.49,.82,lod);
          `:kind==='tile'?`
            albedo*=1.-.34*max(grid(q.x*.96,.003),grid(q.y*1.34,.004));
            albedo+=.027*noise2(floor(q*2.));
          `:''}
          // Downlights, front cove, reflected projection and aisle lights.
          float front=P.z-294.;
          float cx=P.x<65.?57.5:P.x<84.?74.5:92.5;
          float halfW=cx<60.?7.5:cx<80.?9.5:8.5;
          float dx=abs(P.x-cx);
          float side=halfW-dx;
          float wall=exp(-1.35*abs(side));
          float row=abs(mod(P.z-294.5,2.28)-1.14);
          float spot=exp(-1.63*row*row);
          float up=max(n.y,0.);
          float occA=occ(P+n*.29,1.15)*.53+occ(P+n*.54,2.13)*.52+occ(P+n*1.04,3.16)*.32;
          float ao=clamp(1.03-occA*1.48,.19,1.);
          vec3 L=vec3(1.,.888,.795)*(.414+.28*up+.10*n.y-.082*n.z+.08*n.x);
          L+=vec3(.36,.39,.45)*(.41+.42*up-.22*n.z);
          if(P.z<311.14){
            float pool=exp(-.29*pow(abs(P.y-2.92),2.));
            L+=vec3(1.,.81,.64)*wall*pool*(.16+spot*.89);
            float bath=exp(-.8*max(.0,front)-1.03*abs(P.y-1.16))*(1.-smoothstep(3.5,5.48,dx));
            L+=vec3(1.,.60,.197)*bath*3.9;
            L+=vec3(.32,.51,.96)*exp(-.44*front-.14*dx)*(.45-.35*n.z);
            L+=vec3(1.,.9,.78)*(.14+.27*spot)*exp(-1.43*abs(P.y-4.));
            float base=exp(-.88*abs(P.y-1.8))*(1.-smoothstep(3.,5.1,dx));
            L+=base*exp(-.35*front)*vec3(.29,.22,.125);
            L*=.89+.17*spot;
            L*=1.-.36*exp(-abs(4.03-P.y)*3.-side*1.35);
            L*=1.-.39*exp(-abs(P.y)*1.8-side*2.);
            if (cx==74.5) {
              float arc=mod(front+.025*dx*dx-.63,4.75)-.43;
              float spotlit=exp(-2.*arc*arc-3.*pow(abs(mod(P.x-74.5+.71,1.422)-.71),2.));
              L+=vec3(1.,.8,.68)*.94*spotlit*smoothstep(3.,4.,P.y);
            }
          }else if(P.z>316.34 && P.x<92.7) {
            float center=P.x<65.?57.5:P.x<83.?74.:87.85;
            float span=P.x<65.?7.5:P.x<83.?9.:4.85;
            float edge=abs(span-abs(P.x-center));
            float dist=abs(330.-P.z);
            float cove=exp(-edge*1.2)*exp(-.82*abs(P.y-3.8));
            float task=exp(-.82*abs(P.y-1.1));
            L+=vec3(1.,.78,.47)*cove*(center==74.?4.3:1.83);
            if(center==57.5) {
              L+=vec3(.25,.51,1.)*task*exp(-.49*dist)*1.56;
              L+=vec3(.21,.35,.82)*task*exp(-2.*abs(mod(P.z-318.42,1.96)-.98))*.71;
            }
            if(center==87.85) L+=vec3(1.,.94,.8)*smoothstep(2.58,4.45,P.y)*1.29;
            L*=.95+.10*spot;
          }else{
            float along=abs(mod(P.x+1.4,2.8)-1.4);
            float cone=exp(-1.3*along*along);
            L+=vec3(1.,.73,.43)*(.13+.86*cone)*exp(-.68*abs(P.z-311.))*smoothstep(.0,2.9,P.y);
            L+=vec3(1.,.72,.42)*(.36+.34*spot)*exp(-1.55*abs(P.x-94.55));
          }
          if(P.z>311. && P.z<316.3) {
            L*=.93-.24*exp(-2.5*min(P.z-311.,316.3-P.z))*exp(-abs(P.y));
            L+=vec3(.29,.23,.17)*exp(-pow(abs(P.z-313.57),2.))*spot;
          }
          vec3 light=albedo*L*ao;
          vec3 ray=reflect(-v,n);
          float strip=exp(-24.*abs(ray.x-.09))*smoothstep(.1,.65,ray.y);
          light+=ao*(.018*rim+(.022+.063*rim)*strip);
          ${kind==='metal'?'light+=vec3(.16,.17,.18)*(strip+rim+.36*max(0.,ray.y));':''}
          ${kind==='lamp'?'light=albedo*4.1;':''}
          gl_FragColor=vec4(light,${kind==='mesh'?'.69':'1.'});
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    if(kind==='mesh'){m.transparent=true;m.depthWrite=false;}
    materials.set(kind,m);return m;
  }
  return {stamp,material};
}
