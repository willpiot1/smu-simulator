import views from './assets/dallas-views.webp?url';
import * as T from 'three';

// Mosaic drawn once at the resolution of the floor in a close view.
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
export function seal() {
  const c=canvas(1024), pi=Math.PI;
  c.translate(512,512);
  const cream='#ece1c3', blue='#193657', red='#9f3130', gilt='#bf9552';
  function disk(r,col) {
    c.fillStyle=col;c.beginPath();c.arc(0,0,r,0,pi*2);c.fill();
  }
  for (const [r,col] of [[512,blue],[492,gilt],[484,cream],[470,blue],[458,cream],
    [449,blue],[344,gilt],[336,cream],[324,red],[314,cream],[291,blue],[283,cream]]) disk(r,col);
  function arc(text,r,a,span,size,color,direction=1) {
    for(let i=0;i<text.length;i++){
      c.save();c.rotate(a+direction*span*(i/(text.length-1)-.5));
      c.translate(0,-r);
      if(direction<0)c.rotate(pi);
      c.font='bold '+size+'px Georgia,serif';
      c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
      c.fillText(text[i],0,0);
      c.restore();
    }
  }
  arc('SOUTHERN METHODIST UNIVERSITY',395,0,4.23,60,cream);
  arc('1911',395,pi,.67,75,cream,-1);
  arc('VERITAS LIBERABIT VOS',236,pi,2.58,29,blue,-1);
  for(const s of [-1,1]){
    c.save();c.scale(s,1);
    c.fillStyle=gilt;
    c.beginPath();
    for(let i=0;i<10;i++){
      const a=pi*.2*i,r=i%2?12:31;
      c.lineTo(262+Math.sin(a)*r,296-Math.cos(a)*r);
    }
    c.fill();
    c.strokeStyle=blue;c.lineWidth=6;
    c.beginPath();c.moveTo(20,177);c.bezierCurveTo(161,145,285,7,193,-123);c.stroke();
    for (let i=0;i<12;i++) {
      c.save();c.rotate(1.04-i*.144);c.translate(0,-238);
      c.rotate(-.9);c.fillStyle=blue;
      c.beginPath();c.ellipse(0,0,27,9,0,0,pi*2);c.fill();c.restore();
    }
    // Two pages of an open book, with gilt page edges.
    for (const [dy,col] of [[13,blue],[5,gilt],[0,cream]]) {
      c.save();c.translate(0,dy);c.beginPath();
      c.moveTo(0,-10);c.quadraticCurveTo(51,-41,151,-25);c.lineTo(151,92);
      c.quadraticCurveTo(51,78,0,111);c.closePath();c.fillStyle=col;c.fill();c.lineWidth=4;c.stroke();c.restore();
    }
    c.lineWidth=3;
    for (let j=0;j<6;j++){
      c.beginPath();c.moveTo(19,8+j*14);c.quadraticCurveTo(67,-13+j*14,131,-6+j*14);c.stroke();
    }
    c.restore();
  }
  c.fillStyle=red;
  c.fillRect(-10,-235,20,188);c.fillRect(-70,-184,140,20);
  for(let j=-512;j<=512;j+=6) {
    c.fillStyle='rgba(94,78,64,.19)';c.fillRect(-512,j,1024,.8);c.fillRect(j,-512,.8,1024);
  }
  return texture(c);
}

function stone() {
  const c=canvas(512), data=c.createImageData(512,512);
  let seed=703;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Seamless mineral clouds and finer aggregates in the stone.
  for(let y=0;y<512;y++) for(let x=0;x<512;x++){
    const a=x*Math.PI/256,b=y*Math.PI/256;
    const v=Math.sin(5*a-3*b+2*Math.sin(2*b+a)+.48*Math.sin(9*a+4*b))+.38*Math.sin(14*a+10*b);
    const n=225+v*5-11*Math.pow(Math.max(0,v*.72),8)+random()*20;
    const i=(y*512+x)*4;
    data.data[i]=data.data[i+1]=data.data[i+2]=n;data.data[i+3]=255;
  }
  c.putImageData(data,0,0);
  const map=texture(c);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

// Broad daylight, falloff under the balcony, wall washers, tile seams
// and a view-dependent highlight. No shadow map per sconce or downlight.
export function finishes(light) {
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
  const rock=stone();
  // Four captures from the simulator at Dallas Hall. Project each onto
  // the sash along the view ray, rather than rendering four extra cameras.
  const outside=new T.TextureLoader().load(views);
  outside.colorSpace=T.SRGBColorSpace;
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
    sh.uniforms.evening=light;
    sh.vertexShader='varying vec3 localP, localN;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      localP=position; localN=normal;`);
    sh.fragmentShader='uniform sampler2D outside; uniform highp sampler3D density; uniform sampler2D marble; uniform float evening; varying vec3 localP, localN;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=localP,n=normalize(localN)*(gl_FrontFacing ? 1. : -1.);
      vec3 eye=cameraPosition-hallOrigin;
      vec3 gridPos=p+vec3(30.8,.6,19.);
      vec3 cell=vec3(1./61.6,1./13.6,1./29.6);
      float cover=textureLod(density,(gridPos+n*.16)*cell,1.26).r*.78+
        textureLod(density,(gridPos+n*.37)*cell,2.38).r*.9+
        textureLod(density,(gridPos+n*.76)*cell,3.52).r*.67;
      float r=length(p.xz);
      vec2 uv=abs(n.y)>.64?p.xz:vec2(p.x+p.z,p.y);
      float grain=texture2D(marble,uv*.28).r;
      bool lit=diffuseColor.r>1.5;
      bool windowPane=diffuseColor.b>1.7 && !lit;
      float foot=p.y>4.65?p.y-4.8:p.y;
      bool wing=abs(p.x)>9.46;
      float ao=.68+.32*smoothstep(0.,.48,abs(foot));
      float edge=wing?min(5.64-abs(p.z),30.-abs(p.x)):min(9.5-abs(p.x),min(9.64-p.z,p.z+8.));
      float ambient=.57+.38*n.y+.14*n.x+.1*n.z;
      float pool=1.-smoothstep(3.5,8.,r);
      vec3 light=vec3(1.14,1.04,.9)*ambient+vec3(.26,.235,.214);
      light+=vec3(.66,.75,.90)*(pool+.34*smoothstep(4.,10.,p.y))*(.7+.5*n.y-.32*n.x)*(1.-.84*evening);
      light+=vec3(.55,.56,.52)*smoothstep(10.,18.,-p.z);
      if (wing) light+=vec3(.27,.28,.31);
      if(p.y<4.73 && !wing) light*=.77+.23*smoothstep(.0,.74,abs(p.y-4.36));
      float pane=abs(mod(abs(p.x)-11.9+1.985,3.97)-1.985);
      if(wing){
        float reach=5.64-abs(p.z);
        light+=vec3(.63,.82,1.14)*exp(-reach*.48-pane*pane*.5)*(1.-evening);
        light+=vec3(1.,.72,.38)*exp(-abs(p.y-4.25)*1.5-.45*pane*pane-.67*abs(p.z));
      }
      // Broad penumbra from the sash and alternating shafts of daylight.
      float beyond=(wing?5.42:9.43)-p.z;
      vec2 sun=vec2(p.x+.62*beyond,p.y+.69*beyond);
      float u=wing?abs(mod(abs(sun.x)-11.9+1.985,3.97)-1.985):abs(abs(abs(sun.x)-4.65)-1.55);
      float v=abs(mod(sun.y,4.8)-2.5);
      float beam=(1.-smoothstep(.55,.98,u))*(1.-smoothstep(.96,1.44,v))*(1.-smoothstep(9.,10.,sun.y));
      beam*=.58+.42*smoothstep(.0,.14,abs(mod(u+.2,.4)-.2));
      beam*=.61+.39*smoothstep(.0,.11,abs(mod(v+.24,.48)-.24));
      if (beyond>0.) light+=vec3(2.7,2.44,1.88)*(1.-evening)*beam*max(0.,dot(n,vec3(.48,.55,.69)));
      if(wing || edge<.68) {
        float d=wing?pane:p.z< -7.65 ? min(abs(abs(p.x)-3.88),abs(abs(p.x)-7.29)) :
          min(abs(abs(p.z)-6.8),abs(abs(p.z)-2.69));
        light+=vec3(1.95,1.05,.41)*exp(-d*d*1.3-abs(foot-2.48)*1.33);
      }
      if (n.y>.82 && (abs(p.y)<.02 || abs(p.y-4.8)<.02)) {
        vec2 grid=p.xz/.78;
        vec2 dist=abs(fract(grid+.5)-.5);
        vec2 seams=1.-smoothstep(vec2(.001),vec2(.003)+fwidth(grid)*.64,dist);
        float joint=max(seams.x,seams.y);
        light*=1.-joint*.3;
        ao=.74+.26*smoothstep(.0,.65,abs(edge));
        if (wing) {
          float q=p.x<0.?5.5:2.94;
          float t=clamp(floor((abs(p.x)-(p.x<0.?13.8:13.4))/q+.5),0.,p.x<0.?2.:4.);
          float dx=abs(p.x)-(p.x<0.?13.8:13.4)-q*t;
          vec2 seat=p.x<0.?vec2(abs(dx)-.861,abs(abs(p.z)-3.26)-.79):
             vec2(dx+.62,abs(abs(abs(p.z)-3.16)-.46)-.46);
          vec2 legs=abs(abs(seat)-.21);
          ao*=1.-.26*exp(-dot(seat,seat)*6.)-.31*exp(-dot(legs,legs)*67.);
          vec2 desk=max(vec2(0.),abs(vec2(dx,abs(p.z)-(p.x<0.?3.26:3.16)))-(p.x<0.?vec2(1.55,.53):vec2(.45,1.53)));
          ao*=1.-.32*exp(-dot(desk,desk)*4.);
        }
        vec3 view=normalize(cameraPosition-(p+hallOrigin));
        vec3 reflection=reflect(-view,vec3(0.,1.,0.));
        vec2 hit=p.xz+reflection.xz*(8.8-p.y)/max(.08,reflection.y);
        light+=vec3(1.,.86,.61)*.64*exp(-abs(length(hit)-1.68)*1.75);
        light+=vec3(.22,.25,.27)*pow(1.-view.y,2.);
      }
      // Dark red oak, deeper moulding lines and narrow, satin highlights.
      bool wood=diffuseColor.r>2.6*diffuseColor.g && diffuseColor.r<.4;
      if(wood) {
        float w=abs(n.y)>.65?p.z:p.y;
        diffuseColor.rgb*=.86+.059*sin(w*51.+grain*8.)+.03*cos(w*71.+grain*13.);
      }
      ao*=max(.24,1.03-cover*1.17);
      light*=vec3(.46,.47,.50);
      if(windowPane) {
        vec3 ray=normalize(p-eye);
        bool north=p.z<0.;
        vec2 base=vec2(north?0.:.5,wing?0.:.5);
        float lateral=wing ? p.x-sign(p.x)*19.8 : p.x;
        vec2 lookup=vec2((north?1.:-1.)*(ray.x*.403+lateral*.015),ray.y*.51+(foot-2.)*.034);
        vec2 imageUV=base+clamp(.5+lookup,.028,.972)*.5;
        vec3 exterior=texture2D(outside,imageUV).rgb;
        vec3 daylight=vec3(.24,.26,.28)+exterior*2.35;
        if(p.y>9.6 || abs(n.x)>.78) daylight=vec3(1.21,1.48,1.9);
        diffuseColor.rgb=mix(daylight,vec3(.024,.045,.095)+exterior*.27,evening);
      } else if(!lit) {
        diffuseColor.rgb*=light*ao*(.32+.77*grain)*mix(vec3(1.),vec3(.84,.77,.71),evening);
      }
    `);
    sh.uniforms.hallOrigin={value:mat.userData.origin};
    sh.fragmentShader='uniform vec3 hallOrigin;\n'+sh.fragmentShader;
  };
  return mat;
}
