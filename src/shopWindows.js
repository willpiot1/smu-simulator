import * as T from 'three';
import { release } from './lite.js';
import { scan, wallNight } from './pbr.js';

// All retail blocks share two local atlases. No logo, webfont or photo requests.
function canvas(w,h) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c.getContext('2d');
}
function texture(g) {
  const t=new T.CanvasTexture(g.canvas);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return release(t);
}

function signs(list) {
  const columns=4,rows=Math.ceil(list.length/columns);
  const g=canvas(columns*512,rows*112+192);
  for(const [i,s] of list.entries()) {
    const x=(i%columns)*512,y=Math.floor(i/columns)*112;
    g.save();g.translate(x,y);
    const a=s.awning;
    const paper=['burger','donuts','paris','fuel','seven'].includes(a) || s.use==='studio'||s.title==='CVS pharmacy';
    const script=['Kuby’s','Sweet Paris','Baldo’s','JD’s Chippery','Olivella’s','Chick-fil-A','Indulgence'].includes(s.title);
    const color=paper?'#'+s.trim:s.title==='WELLS FARGO'?'#ffc851':'#fff5dc';
    g.fillStyle=paper?'#f5f0e4':'#'+s.trim;
    g.fillRect(0,0,512,112);
    if(script||s.use==='gallery'||a==='deco'||s.use==='bank'){
      g.strokeStyle=color; g.lineWidth=1.6;g.strokeRect(11,9,490,94);
    }
    g.textAlign='center';g.textBaseline='middle';
    function line(text,size,cy,max,style) {
      g.save();
      g.font=style.replace('@',size+'px');
      const w=g.measureText(text).width;
      g.translate(256,cy);g.scale(Math.min(max/w,1.6),1);
      g.fillStyle='rgba(17,10,9,.35)';g.fillText(text,1,2);
      g.fillStyle=color;g.fillText(text,0,0);
      g.restore();
    }
    const font=script?'italic bold @ Georgia, serif':
      ['gallery','bank','boutique'].includes(s.use)?'bold @ Georgia, serif':'900 @ Arial, sans-serif';
    line(s.title,s.small?55:64,s.small?41:58,451,font);
    if(s.small)line(s.small,23,83,409,'bold @ Arial, sans-serif');
    g.restore();
    // Address transoms share the unused lower strip of the sign atlas.
    if (s.number){
      const u=i%16*128,v=rows*112+Math.floor(i/16)*48;
      g.fillStyle='#202730';g.fillRect(u,v,128,48);
      g.font='bold 33px Arial, sans-serif';g.fillStyle='#f2e2c3';
      g.textAlign='center';g.textBaseline='middle';
      g.fillText(String(s.number),u+64,v+25);
      s.address=[(u+4)/g.canvas.width,1-(v+44)/g.canvas.height,120/g.canvas.width,40/g.canvas.height];
    }
    s.sign=[(x+6)/g.canvas.width,1-(y+106)/g.canvas.height,500/g.canvas.width,100/g.canvas.height];
  }
  return texture(g);
}

const types=['cafe','diner','market','boutique','studio','bakery','cycle','bank','rugs','clinic','gallery','deli'];
// Perspective-correct virtual display rooms. Paint only their far walls here.
// The floor, lit ceiling and exterior reflection move independently with the eye.
function displays() {
  const g=canvas(1536,576);
  let seed=58;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const rect=(color,...p)=>{g.fillStyle=color;g.fillRect(...p)};
  for(const [k,type] of types.entries()){
    g.save();g.translate(k%4*384,Math.floor(k/4)*192);
    g.beginPath();g.rect(0,0,384,192);g.clip();
    const dining=['diner','deli','cafe','bakery'].includes(type);
    const wall=['#956945','#722f29','#635347','#aa876c','#b2a493','#cc9066','#746759','#797c80','#926752','#95a09b','#b89d82','#86634d'][k];
    rect(wall,0,0,384,192);
    for(let i=0;i<384;i+=4)rect('rgba(16,9,8,.15)',i,0,rnd()*1.4,192);
    rect('#352721',0,176,384,16);
    rect('#271b16',0,0,384,17);
    for(let i=0;i<4;i++){
      const x=i*96;
      if(dining&&i<2){
        rect('#452d1b',x+3,20,90,64);rect('#202421',x+6,23,84,58);
        for(let j=0;j<9;j++)rect('#e3cf9f',x+13,29+j*5,20+rnd()*47,1.2);
      } else if(type==='market'||type==='deli'||type==='bakery'||type==='cafe'){
        rect('#2e1c12',x+2,31,92,127);
        for(let y=59;y<160;y+=24){
          for(let j=5;j<89;j+=7){
            const h=6+rnd()*14;
            rect(['#ad6024','#bf4734','#d2b566','#45786e','#ebe0c5'][Math.floor(rnd()*5)],x+j,y-h,5,h);
            rect('#fff6',x+j,y-h*.56,5,3);
          }
          rect('#b79368',x,y,96,4);
        }
      } else if(type==='boutique'){
        rect('#241a16',x+5,56,87,3);
        for(let j=7;j<84;j+=13){
          rect('#d7bb95',x+j+3,56,2,12);
          const col=['#384455','#d0b89b','#768b96','#923c26','#f3dcc0'][Math.floor(rnd()*5)];
          g.fillStyle=col;g.beginPath();g.moveTo(x+j+2,63);g.lineTo(x+j-4,78);g.lineTo(x+j+16,78);g.lineTo(x+j+8,63);g.fill();
          rect(col,x+j,72,12,28+rnd()*36);
          rect('#0a090833',x+j+8,75,3,30);
        }
      } else if(type==='cycle'){
        g.lineWidth=4;g.strokeStyle='#201815';
        for(let j of [21,74]){g.beginPath();g.arc(x+j,90,19,0,Math.PI*2);g.stroke()}
        g.strokeStyle='#e44219';g.beginPath();g.moveTo(x+21,90);g.lineTo(x+44,64);g.lineTo(x+61,64);g.lineTo(x+74,90);g.stroke();
      } else {
        rect('#46362d',x+15,31,66,72);
        rect(i%2?'#56707a':'#ceaf88',x+20,36,56,62);
        for(let j=0;j<6;j++)rect('#ffe0a944',x+24+rnd()*29,38+rnd()*46,18,14);
        rect('#4d3b34',x+6,116,84,36);
        rect('#eadbc9',x+4,113,88,5);
      }
      const light=g.createRadialGradient(x+47,10,2,x+47,10,88);
      light.addColorStop(0,'#ffdf91dd');light.addColorStop(1,'#ffc67900');rect(light,x-41,0,176,110);
      if(dining) {
        rect('#663f28',x,125,96,57);rect('#d8ac7c',x,124,96,4);
        for(let j=0;j<3;j++){
          rect('#302119',x+j*32+11,143,10,36);
          rect('#341f16',x+j*32+4,142,24,5);
        }
      }
    }
    g.restore();
  }
  return texture(g);
}
export const roomIndex=type=>types.indexOf(type);

export function shopMaterial(rows) {
  const board=signs(rows.filter(s=>s.name)), shops=displays();
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.74});
  m.defines={USE_UV:''};
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,{signs:{value:board},rooms:{value:shops},masonry:{value:scan('brickD')},
      hedge:{value:scan('hedgeD')},cement:{value:scan('concreteD')},night:wallNight});
    const vars='varying vec3 shopPoint; flat varying vec3 shopNormal; flat varying float kind; varying vec2 panel;';
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute float finish; '+vars)
      .replace('#include <begin_vertex>','#include <begin_vertex>\nshopPoint=position;shopNormal=normal;kind=finish;panel=uv;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      ${vars}
      uniform sampler2D signs, rooms, masonry, cement, hedge;
      uniform float night;
      vec3 shopLight=vec3(0.);
      vec3 displayGlass(float k) {
        vec3 eye=normalize(cameraPosition-shopPoint);
        float incidence=max(dot(eye,shopNormal),.18);
        vec2 slope=vec2(dot(eye.xz,vec2(shopNormal.z,-shopNormal.x)),eye.y)/incidence;
        // Back wall 3 m behind the glazing. Intersect floor / ceiling first.
        float depth=min(3.,max(panel.y,.001)/max(.0001,slope.y));
        depth=min(depth,(3.38-panel.y)/max(.0001,-slope.y));
        vec2 q=panel-slope*depth;
        vec2 coord=vec2(fract(q.x/6.76),clamp(q.y/3.38,.013,.987));
        vec2 offset=vec2(mod(k,4.),2.-floor(k/4.));
        vec3 room=texture2D(rooms,(offset+coord*vec2(.99,.98)+vec2(.005,.01))/vec2(4.,3.)).rgb;
        if(depth<2.999){
          vec2 tile=fract(vec2(q.x,depth)*1.4);
          room=mix(vec3(.098,.07,.046),vec3(.16,.12,.085),step(.02,min(tile.x,tile.y)));
          if(q.y>2.)room=vec3(.13,.10,.07)+vec3(2.,1.6,1.)*(1.-smoothstep(.016,.049,length(fract(vec2(q.x,depth)*.6)-.5)));
        }
        // Sky, distant cornice and tree line reflected across the shopfront.
        vec2 mirror=panel-12.*slope;
        float top=3.8+1.7*sin(floor(mirror.x/10.)*1.9);
        vec3 sky=mix(vec3(.58,.74,.88),vec3(.19,.42,.68),clamp(mirror.y*.06,0.,1.));
        vec3 masonryColor=mix(vec3(.09,.135,.17),vec3(.45,.355,.295),smoothstep(.32,.42,max(abs(fract(mirror.x*.39)-.5),abs(fract(mirror.y*.34)-.5))));
        vec3 scene=mix(masonryColor,sky,smoothstep(top-.09,top+.09,mirror.y));
        scene=mix(scene,vec3(.28,.275,.265),1.-smoothstep(-.1,.05,mirror.y));
        // Dark sill contact, pendant shades and pools of warm light inside.
        float edge=1.-smoothstep(2.25,3.3,panel.y);
        vec2 bulb=vec2(fract((panel.x-1.32*slope.x+k)*.42)-.5,panel.y-1.32*slope.y-2.24);
        float cone=1.-smoothstep(.046,.061,abs(bulb.x)+abs(bulb.y)*.25);
        room*=.34+.51*edge;
        room+=vec3(.38,.19,.064)*exp(-6.*length(bulb));
        if(bulb.y>-.046&&bulb.y<.16)room=mix(room,bulb.y<0.?vec3(3.,1.64,.54):vec3(.023),cone);
        float branch=length(vec2(fract((mirror.x+3.)/17.)-.5, (mirror.y-3.7)/13.));
        vec3 leaves=texture2D(hedge,mirror*.21).rgb;
        float crown=1.-smoothstep(.239,.29,branch-leaves.g*.49);
        scene=mix(scene,leaves*1.41,crown);
        float f=.084+.5*pow(1.-incidence,3.);
        return room*mix(.51,.79,night)*(1.-f)+scene*f*(1.-.94*night)*(.49+.51*edge);
      }
    `).replace('#include <color_fragment>',`#include <color_fragment>
      if(kind>9.) {
        shopLight=displayGlass(kind-10.);
        diffuseColor.rgb*=.035;
      } else if(kind==1.) {
        vec3 brick=texture2D(masonry,panel*.68).rgb;
        diffuseColor.rgb*=mix(.36,3.57,dot(brick,vec3(.333)));
      } else if(kind==2. || kind==5.) {
        float stone=dot(texture2D(cement,panel*.55).rgb,vec3(.333));
        diffuseColor.rgb*=.43+1.67*stone;
        if(kind==2.){
          vec2 ash=abs(fract(panel/vec2(1.26,.46)+.5)-.5);
          diffuseColor.rgb*=.81+.19*smoothstep(.002,.015,min(ash.x,ash.y));
        }
        if(kind==5.){
          vec2 p=panel/1.48,f=abs(fract(p+.5)-.5);
          float line=min(f.x,f.y),px=max(fwidth(p.x),fwidth(p.y));
          diffuseColor.rgb*=(1.-.44*(1.-smoothstep(.001,.005+px,line))*min(1.,.007/max(px,.0001)))*mix(.47,1.,smoothstep(0.,2.,panel.y));
        }
      } else if(kind==3.) {
        diffuseColor.rgb*=texture2D(signs,panel).rgb;
        shopLight=diffuseColor.rgb*(.135+night*.83);
      } else if(kind==7.) {
        diffuseColor.rgb*=texture2D(hedge,panel).rgb*3.6;
      } else if(kind==8.) {
        diffuseColor.rgb*=.57+.3*panel.y;
        diffuseColor.rgb*=.75+.25*smoothstep(0.,.006,abs(fract(panel.x*10.)-.5));
      } else if(kind==6.)shopLight=diffuseColor.rgb*(.38+night*2.4);
    `).replace('#include <opaque_fragment>','if(kind>9.) outgoingLight=shopLight;\n#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=shopLight;');
  };
  return m;
}
