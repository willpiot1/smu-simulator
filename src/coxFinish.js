import * as T from 'three';
import { surfaceMaterial } from './pbr.js';
export const coxLights={value:0};

// Combine these contributions with the campus daylight and lamp atlas. The
// courtyard has its own low architectural lights, separate from the lamp posts.
function shade(material, key, code) {
  const setup=material.onBeforeCompile, base=material.customProgramCacheKey();
  material.onBeforeCompile=function(shader,renderer) {
    setup.call(this,shader,renderer);
    shader.uniforms.uCoxEvening=coxLights;
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCoxEvening;')
      .replace('#include <opaque_fragment>',`
        vec3 site=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz-vec3(0.,-8.23,351.);
        float lamps=.03+.97*uCoxEvening;
        ${code}
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>base+key;
  return material;
}

export function coxFinishes() {
  const finish=(color,roughness=.72,metalness=.02)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const stone=surfaceMaterial('stone',{color:'#e2d3bc',scale:.49});
  const brick=surfaceMaterial('brick',{color:'#ffdcbd',scale:1.04});
  const trim=finish('#f2e8d8',.53);
  const pane=finish('#233649',.27,.28);
  const bulb=finish('#fff3d1');
  bulb.emissive.setRGB(8.7,3.35,.48);
  const lobby=finish('#513222');
  shade(lobby,'Lobby',`
    float lights=smoothstep(5.,7.,site.y);
    outgoingLight+=vec3(1.,.52,.185)*(.016+.13*uCoxEvening+lights*.252);
  `);
  const glazing=finish('#527285',.13,.23);
  glazing.transparent=true;glazing.opacity=.51;glazing.depthWrite=false;
  shade(glazing,'LobbyGlass',`
    vec3 R=reflect(normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz),vec3(-1.,0.,0.));
    // Reflected tree line at the other end of the lawn. Reproject
    // each pane using the view ray, preserving the parallax at the doors.
    vec3 at=site+R*(42./max(.38,-R.x));
    float tree=6.6+1.8*sin(.47*at.z)+.96*sin(1.31*at.z)+.27*sin(3.57*at.z);
    float leaves=sin(at.z*7.5+at.y*.8)*sin(6.54*at.y);
    float above=smoothstep(-.57,.88,at.y-tree+.43*leaves);
    vec3 crown=mix(vec3(.013,.033,.016),vec3(.057,.11,.04),.5+.38*sin(at.z*1.6)+leaves*.12);
    vec3 reflection=mix(crown,vec3(.39,.52,.63),above);
    float tint=.82+.13*cos(2.6*floor(2.*site.z)+.82*floor(site.y/.59));
    outgoingLight=.06*outgoingLight+tint*reflection*(.97-.86*uCoxEvening);
    diffuseColor.a=(cameraPosition.x>83.2?.084:1.)*mix(.49-.15*smoothstep(3.9,5.1,site.y),.19,uCoxEvening);
  `);
  const well=finish('#344441',.34,.48);
  shade(well,'Well','outgoingLight+=vec3(1.,.73,.34)*9.3*uCoxEvening;');
  const lamp=finish('#ffebce');
  const roof=surfaceMaterial('stone',{color:'#5e5860',scale:.56});
  shade(roof,'Slate',`
    vec2 q=site.xz;
    if(abs(site.z)<18. && site.x>83.) q=q.yx;
    q*=vec2(3.75,5.);
    vec2 px=fwidth(q); q.x+=mod(floor(q.y),2.)*.5;
    vec2 d=abs(fract(q)-.5);
    float k=1.-smoothstep(.48,1.32,max(px.x,px.y));
    vec2 seam=smoothstep(.47-.5*px,.5+.5*px,d);
    outgoingLight*=1.+k*((fract(sin(dot(floor(q),vec2(41.37,37.1)))*343.7)-.5)*.24-.45*max(seam.x,seam.y));`);
  for (const m of [brick,trim,stone]) shade(m,'Quad',`
    float side=abs(site.z);
    float spot=abs(mod(site.z,4.)-2.);
    if(site.x<15. && side<6.5) outgoingLight+=vec3(.96,.69,.37)*(.04+lamps*.25)*exp(-spot*spot*.62);
    float portico=1.-smoothstep(4.,6.1,length(vec2(site.x-60.5,side-19.7)));
    float arch=(1.-smoothstep(4.4,5.45,site.y))*smoothstep(15.4,17.9,side)*(1.-smoothstep(6.6,8.6,abs(site.x-32.)));
    float shade=max(arch,portico*(1.-smoothstep(6.4,9.2,site.y)));
    outgoingLight*=mix(.72,1.,smoothstep(0.,1.1,site.y))*(1.-.51*shade);
    // Shadow at the reveal and a little warmth caught by the eaves.
    float lintel=(1.-smoothstep(.0,.5,abs(site.y-11.22)))*(1.-smoothstep(7.,8.,abs(site.x-32.)));
    outgoingLight*=1.-.33*lintel;
    outgoingLight+=lamps*vec3(.18,.077,.025)*arch;
    // Narrow violet washes graze the limestone between the lantern windows.
    float dx=abs(mod(site.z,4.88)-2.44);
    float h=max(site.y,.01);
    float beam=exp(-pow(dx/(.19+h*.13),2.))*exp(-h*.34);
    float lobby=(1.-smoothstep(12.4,13.,side))*(1.-smoothstep(.6,1.65,abs(site.x-83.)));
    vec3 violet=vec3(.255,.071,1.05);
    outgoingLight+=lamps*violet*(lobby*beam*1.57+portico*.48*smoothstep(1.,6.,site.y))*(1.-smoothstep(6.6,8.9,site.y));
    outgoingLight+=vec3(1.,.51,.18)*lamps*(arch*.29+smoothstep(17.,22.,site.y)*.22);
    `);
  shade(lamp,'Light', 'outgoingLight+=vec3(1.,.72,.38)*(.34+6.9*uCoxEvening);');
  shade(pane,'Sash',`
    vec3 N=normalize((vec4(normal,0.)*viewMatrix).xyz);
    vec3 R=reflect(normalize((vec4(-vViewPosition,0.)*viewMatrix).xyz),N);
    float across=abs(N.x)>.6?site.z:site.x;
    float room=fract(sin(floor(across*.32)*32.73+floor(site.y*.195))*607.);
    // Project the reflected ray toward the canopy across the walk.
    // The horizon shifts with the viewer instead of being fixed to the glass.
    vec3 virtualTree=site+R*18.;
    float u=abs(N.x)>.6?virtualTree.z:virtualTree.x;
    float crown=6.+2.4*sin(.42*u)+1.1*sin(.89*u+.74)+.48*sin(2.15*u);
    float edge=virtualTree.y-crown;
    float sky=smoothstep(-1.35,1.65,edge);
    // Slight deflection and tint changes over each divided light.
    float cell=floor(across*2.)*19.73+floor(site.y*1.7)*2.59;
    float tint=.915+.135*cos(cell);
    float haze=smoothstep(.05,.53,R.y);
    float blind=step(.71,room)*smoothstep(1.8,2.02,mod(site.y,4.85));
    float light=smoothstep(.47,.65,room);
    vec3 outside=mix(vec3(.032,.063,.05),mix(vec3(.23,.37,.51),vec3(.046,.179,.37),haze),sky);
    outside*=tint*(.8+.25*room);
    vec3 inside=vec3(.94,.53,.2)*light*(.06+.52*uCoxEvening);
    outgoingLight=outgoingLight*.21+outside*(.41+.36*sky)*(1.-uCoxEvening)+inside+blind*vec3(.047,.043,.037);
    `);
  return {stone,brick,trim,roof,pane,well,lamp,bulb,lobby,glazing,shadow:finish('#50392b'),bronze:finish('#282526',.46,.37),
    gold:finish('#d6a355',.32,.58),iron:finish('#253b39',.46,.42),
    timber:finish('#b07a4e'),chamfer:finish('#bca383'),dark:finish('#22262c'),cream:finish('#dcc8a5')};
}

// Letter recess, bright bevel, then the face. Transparent margins leave the
// same stone grain and joints visible behind the inscriptions.
export function inscription(text, aspect) {
  const c=document.createElement('canvas');
  c.width=2048; c.height=Math.max(64,Math.round(c.width/aspect));
  const g=c.getContext('2d');
  g.textAlign='center'; g.textBaseline='middle';
  g.font='160px "Times New Roman",serif';
  g.scale(c.width/(g.measureText(text).width+74),c.height/159);
  const x=(g.measureText(text).width+74)/2;
  g.fillStyle='#fff2de';
  g.shadowColor='rgba(20,14,9,.83)';g.shadowBlur=1;
  g.fillText(text,x+1.5,88);
  g.shadowBlur=0;
  g.fillStyle='#443122';g.fillText(text,x,85);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=8;
  return new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.63});
}
