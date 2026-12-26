import * as T from 'three';
import { X,Z,stops,liftX,liftZ,ground } from './rotundaPlan.js';
import { kit,both,lamp } from './hallKit.js';
import { say } from './lite.js';

const labels=['G','1','2','3'];
const titles=['Ground floor','Rotunda','Gallery','McCord Auditorium'];
const wood=0x663724,oak=0x914f32,gold=0xc19658,steel=0x8b8780,black=0x262229;
const ease=t=>t*t*(3-2*t);

function cabin(scene,F){
  const mat=new T.MeshBasicMaterial({vertexColors:true});
  mat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 loc, norm;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      loc=position; norm=normal;`);
    sh.fragmentShader='varying vec3 loc, norm;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=loc;
      float light=.75+.24*norm.y+.12*norm.x+.14*norm.z;
      float v=p.y;
      vec3 c=diffuseColor.rgb;
      if(c.r<1.5){
        if(c.r>.18 && c.r<.4 && abs(c.g-c.r)<.05){
          float h=p.x+.21*sin(p.y*2.);
          light+=.26*sin(h*4.)+.16*cos(h*9.)+.012*sin(p.y*120.)*(1.-smoothstep(.006,.015,fwidth(p.y)));
        } else if(c.r>c.b*2.) light+=.074*sin((p.x+p.z)*137.+sin(p.y*1.76));
        diffuseColor.rgb*=light*(.54+.46*smoothstep(.0,.45,abs(v)));
      }`);
  };
  const parts=(name)=>kit(scene,F,name,mat);
  const car=parts('East elevator');
  const {box,post}=car;
  box(0xb39b81,2.88,.16,2.28,0,-.059,-1.16);
  box(0xf3e9d5,2.88,.134,2.28,0,2.71,-1.15);
  box(wood,2.9,2.68,.11,0,1.34,-2.245);
  for(let k=-2;k<=2;k++)box(oak,.541,2.26,.044,k*.557,1.357,-2.172);
  for(const y of [.149,.94,2.56])box(gold,2.86,.068,.132,0,y,-2.13);
  car.sign('D A L L A S    H A L L',0,1.73,-2.136,1.72,.24);
  for(const s of both){
    box(wood,.14,2.66,2.27,s*1.46,1.33,-1.16);
    for(const z of [-.49,-1.16,-1.83])box(oak,.042,2.26,.633,s*1.38,1.357,z);
    for(const y of [.149,.94,2.56])box(gold,.13,.068,2.14,s*1.34,y,-1.08);
    box(lamp,.29,.056,1.77,s*.87,2.627,-1.16);
    box(steel,.59,2.62,.09,s*1.154,1.31,-.139);
    box(black,.235,.74,.057,s*1.108,1.36,-.214);
    for(let j=0;j<4;j++)post(gold,.064,.047,s*1.11,1.15+j*.145,-.257);
  }
  box(steel,2.86,.263,.19,0,2.51,-.1);
  car.sign('EAST   •   ELEVATOR',0,2.492,-.21,1.39,.206,Math.PI);
  const group=car.finish();
  group.position.set(X+liftX,F,Z+liftZ);
  const docks=stops.map((h,i)=>{
    const deck=parts(titles[i]+' landing');
    const {box,sign}=deck;
    for(const s of both){
      box(0xe9d7bb,1.104,4.13,.24,1.45*s,2.065,-.08);
      box(0xe9d7bb,.19,4.13,2.46,1.81*s,2.065,-1.15);
      box(wood,.27,2.72,.25,1.004*s,1.36,.046);
      box(gold,.049,2.45,.19,.881*s,1.226,.061);
      box(steel,.345,.19,.29,1.021*s,.095,.073);
      box(black,.142,.401,.092,1.347*s,1.16,.063);
      box(lamp,.068,.071,.038,1.347*s,1.21,.128);
    }
    box(0xe9d7bb,2.12,1.8,.25,0,3.27,-.076);
    box(wood,2.53,.36,.26,0,2.589,.057);
    box(steel,1.84,.036,.282,0,.014,.003);
    sign('ELEVATOR    •    '+labels[i],0,2.582,.202,2.02,.298);
    const frame=deck.finish();
    frame.position.set(X+liftX,F+h,Z+liftZ);
    const doors=both.map(s=>{
      const leaf=parts('Sliding door');
      leaf.box(steel,.89,2.43,.075,s*.445,1.216,0);
      leaf.box(black,.018,2.422,.081,s*.009,1.21,0);
      const mesh=leaf.finish();
      frame.add(mesh);
      mesh.position.set(0,0,0);
      return mesh;
    });
    return {frame,doors};
  });
  return (show,y,at,fraction,riding,h)=>{
    group.visible=show && (riding || Math.abs(y-stops[at])<1.5 && fraction>0);
    group.position.y=F+h;
    docks.forEach(({frame,doors},i)=>{
      frame.visible=show && (riding ? i===at : Math.abs(y-stops[i])<2.3);
      frame.position.y=F+(riding && i===at?h:stops[i]);
      for(let j=0;j<2;j++)doors[j].position.x=i===at?both[j]*.88*fraction:0;
    });
  };
}

export function makeLift(scene,F,wall){
  const x=liftX,z=liftZ;
  for(const s of both){
    wall(x+s*.86,x+s*1.95,z-.24,z+.084,ground-.25,14);
    wall(x+s*1.34,x+s*1.86,z-2.31,z-.15,ground-.25,14);
  }
  wall(x-1.39,x+1.39,z-2.37,z-2.16,ground-.25,14);
  const gates=stops.map(y=>wall(x-.91,x+.91,z-.117,z+.065,y-.33,y+3.3));
  let at=1,h=0,opening=0,ride=null,request=-1,render,panel,line,buttons,last;
  function display(i,travel){
    if(!panel){
      panel=document.createElement('div');panel.id='eastLift';
      line=document.createElement('div');panel.append(line);
      buttons=labels.map((label,k)=>{
        const key=document.createElement('button');
        key.textContent=label;
        key.setAttribute('aria-label',titles[k]);
        key.onclick=()=>{request=k;};
        panel.append(key);
        return key;
      });
      document.getElementById('hud').append(panel);
    }
    const text=travel?'Going to '+titles[i]:say('Choose floor  ·  0–3','Choose floor','D-pad  ←  ↑  ↓  →');
    if(text!==last || panel.hidden){
      panel.hidden=false;
      line.textContent=last=text;
      buttons.forEach((b,k)=>{
        b.disabled=travel || k===i;
        b.classList.toggle('current',k===i);
      });
    }
  }
  const reset=()=>{
    if(panel)panel.hidden=true;
    if(ride)h=stops[at];
    ride=null;request=-1;
  };
  const lift={
    get sealed(){return !!ride && opening===0;},
    get controls(){return !!panel && !panel.hidden;},
    reset,
    draw(show,y){
      if(show && !render)render=cabin(scene,F);
      render?.(show,y,at,opening,lift.sealed,h);
    },
    step(p,input,dt,camera){
      const dx=p.pos.x-X-x, dz=p.pos.z-Z-z, y=p.pos.y-F;
      if(!ride && !opening && (Math.abs(dx)>2.1 || Math.abs(dz)>3.5))return false;
      if(!ride){
        const i=stops.findIndex(v=>y>=v-.24 && y<v+1.4);
        const near=Math.abs(dx)<2.06 && dz<3.41 && dz> -2.41 && i>=0;
        if(near && i!==at){
          gates[at].minY=F+stops[at]-.33;
          opening=0;
          at=i;
          h=stops[i];
        }
        opening=T.MathUtils.clamp(opening+dt*(near?1.95:-1.62),0,1);
        gates[at].minY=opening>.94?Infinity:F+h-.33;
        if(!near || dz>-.37 || !p.grounded || opening<.94){
          if(lift.controls)reset();
          return false;
        }
        display(at,false);
        const key=labels.findIndex((_,j)=>input.hit('Digit'+j));
        const to=key<0?request:key;
        request=-1;
        if(to<0 || to===at)return false;
        ride={to,start:h,duration:.77+Math.abs(stops[to]-h)*.182,t:0,dx,dz,
          yaw:Math.atan2(Math.sin(p.camYaw),Math.cos(p.camYaw)),pitch:p.camPitch,eye:camera.position.clone()};
        gates[at].minY=F+h-.33;
        display(to,true);
      }
      const r=ride;
      r.t+=dt;
      const t=ease(T.MathUtils.clamp((r.t-.61)/r.duration,0,1));
      const turn=ease(Math.min(1,Math.max(0,(r.t-.33)/1.08)));
      const centre=ease(Math.min(1,r.t/.49));
      h=T.MathUtils.lerp(r.start,stops[r.to],t);
      if(t===1)at=r.to;
      opening=T.MathUtils.clamp(Math.max(1-r.t/.61,(r.t-.61-r.duration)/.61),0,1);
      p.pos.set(X+x+r.dx*(1-centre),F+h,Z+z+T.MathUtils.lerp(r.dz,-1.03,centre));
      p.yaw=p.camYaw=r.yaw*(1-turn);p.camPitch=T.MathUtils.lerp(r.pitch,.078,turn);
      p.speed=p.vy=0;p.vel.set(0,0);p.vel3.set(0,0,0);
      p.model.position.copy(p.pos);p.model.rotation.y=p.yaw;
      p.eyeY=p.pos.y+1.6;
      // Keep the trailing camera inside the car while crossing slabs.
      p.camDistSmooth=1.01;
      const shoulder=.29;
      const side=shoulder*Math.cos(p.camYaw), forward=shoulder*Math.sin(p.camYaw);
      camera.position.set(p.pos.x-side-Math.sin(p.camYaw)*.98,p.eyeY+.089,p.pos.z+forward-Math.cos(p.camYaw)*.98);
      camera.position.lerp(r.eye,1-ease(Math.min(1,r.t/.39)));
      camera.lookAt(p.pos.x-side,p.eyeY,p.pos.z+forward);
      if(t===1 && opening===1){
        gates[at].minY=Infinity;
        ride=null;
        display(at,false);
      }
      return true;
    }
  };
  return lift;
}
