// One RGB plan per storey. Red holds solid footprints, green tracks actual
// fixtures and blue stores projected window light. Each mip is a wider penumbra.
// The moving camera only samples these maps. No dynamic lights or mirror pass.
import * as T from 'three';
import { preloadView } from './rotundaFinish.js';

let grain;
function surface(){
  if(grain)return grain;
  // Mip-filtered, seamless stock shared by the eight floors. Pack stone,
  // quarter-sawn grain, and fine textile flecks into a single lookup.
  const size=256,bytes=new Uint8Array(size*size*4);
  let seed=91;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const wave=Float32Array.from({length:size},(_,i)=>Math.sin(i*Math.PI/128));
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const at=(i+size*j)*4;
    const bend=wave[(i+3*j)&255]*.8+wave[(7*i-2*j)&255]*.27;
    const v=Math.sin((i-2*j)*Math.PI/128+bend*1.9+wave[(9*j+i)&255]*.44);
    const noise=random()-.5;
    bytes[at]=146+v*33+noise*49-79/(1+450*(v-.47)**2);
    bytes[at+1]=127+wave[(j*12+Math.round(bend*29))&255]*38+noise*65+wave[(j*47+i)&255]*17;
    bytes[at+2]=random()*255;
    bytes[at+3]=255;
  }
  grain=new T.DataTexture(bytes,size,size);
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.generateMipmaps=true;
  grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipmapLinearFilter;
  grain.needsUpdate=true;
  return grain;
}

export function material(blanton,i,H){
  const mat=new T.MeshBasicMaterial({vertexColors:true});
  const canvas=document.createElement('canvas');
  canvas.width=960;canvas.height=624;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.globalCompositeOperation='lighter';
  const field=new T.CanvasTexture(canvas);
  field.flipY=false;
  field.onUpdate=()=>{canvas.width=canvas.height=1;};
  mat.addEventListener('dispose',()=>field.dispose());
  const exterior=preloadView();
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{occluders:{value:field},surfaces:{value:surface()},campus:{value:exterior},
      room:{value:new T.Vector3(H,blanton?1:0,i)}});
    shader.vertexShader='varying vec3 hp,hn,eyePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      hp=position; hn=normal;
      eyePos=(transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz))-hp;`);
    shader.fragmentShader='varying vec3 hp,hn,eyePos; uniform sampler2D occluders,surfaces,campus;uniform vec3 room;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=normalize(hn),eye=normalize(eyePos),c=diffuseColor.rgb;
      float x=hp.x,y=hp.y,z=hp.z,H=room.x;
      bool bl=room.y>.5;
      bool foyer=bl && abs(x)<10.4 && (room.z==1.||room.z==2.);
      bool isFlat=abs(n.y)>.7;
      vec2 uv=isFlat?hp.xz:vec2(dot(hp.xz,vec2(n.z,-n.x)),hp.y);
      vec2 aa=fwidth(uv);
      vec3 tex=texture2D(surfaces,uv*.55).rgb-.5;
      float r=length(hp.xz*vec2(1.,.77));
      vec2 size=vec2(80.,52.);
      vec2 coord=(hp.xz+vec2(40.,26.))/size;
      vec3 close=textureLod(occluders,coord+n.xz*.19/size,1.3).rgb;
      vec3 farField=textureLod(occluders,coord+n.xz*.55/size,3.95).rgb;
      float top=abs(H-y);
      float contact=exp(-max(y,0.)*4.6);
      float ao=(close.r*1.067+farField.r*.53)*contact+farField.r*(.532-.411*smoothstep(1.,3.3,y))+.51*exp(-top*4.);
      vec3 warm=vec3(1.,.883,.682),sky=vec3(.67,.86,1.);

      vec3 lit=vec3(.478,.453,.391)*(.92+.46*n.y+.154*n.z-.19*n.x);
      lit+=warm*(.59*farField.g+close.g*(.089+1.45*exp(-top*2.26)));
      lit+=sky*(1.12*farField.b+.61*close.b);
      if(foyer){
        float rim=abs(r-3.64);
        lit+=vec3(.102,.093,.05)+warm*(2.12*exp(-rim*2.83-top*1.63)+.328*exp(-abs(x)*.36));
        if(abs(x)>1.92&&abs(x)<6.04&&abs(z)>7.55&&abs(z)<9.89)
          lit+=warm*.89*exp(-abs(y-2.29)*1.64);
        if(room.z==1. && r<3.5)lit+=vec3(.16,.16,.14);
        lit*=.81;
        lit+=warm*.79*exp(-abs(y-2.36)*2.-abs(abs(x)-4.25)*2.-abs(abs(z)-2.72)*1.8);
      }
      if(c.b>3.7 && c.r<3.){
        // Borrow the game's existing tree-lined campus panoramas. Offset the
        // ray by the window position so successive panes share the same view.
        vec2 ray=vec2(dot(eye.xz,vec2(n.z,-n.x)),eye.y);
        vec2 tile=vec2(step(0.,n.x+n.z),step(.65,n.z));
        vec2 st=.5+vec2(uv.x*.027,(y-2.)*.059-room.z*.061)-ray*vec2(.54,.73);
        vec3 view=texture2D(campus,(tile+clamp(st,.022,.978))*.5).rgb;
        diffuseColor.rgb=vec3(.45,.53,.63)+view*4.85;
      }else if(c.r>3.){
        diffuseColor.rgb=c*(.72+.44*abs(dot(eye,n)));
      }else{
        float gloss=.008;
        bool wood=c.r>c.b*1.8 && c.r>c.g*1.5 && c.r<.73;
        if(wood){
          c*=.92+.59*tex.g+.15*tex.r;
          gloss=.031;
        }else c*=1.+.094*tex.r+.056*tex.b;
        if(y<.04 && y>-.01 && n.y>.95){
          bool carpet=y>.004 && !(room.z==0.&&!bl&&x<0.&&abs(x)-z>18.);
          if(carpet){
            vec2 tileId=floor(uv*1.75);
            c*=.99+tex.b*.46+tex.r*.22+.058*sin(dot(tileId,vec2(7.23,39.12)));
            gloss=0.;
          }else{
            vec2 grid=bl?vec2(uv.x+uv.y,uv.y-uv.x)/.91:uv*1.16;
            vec2 width=abs(aa)*1.48;
            vec2 joints=abs(fract(grid+.5)-.5);
            vec2 seam=smoothstep(vec2(.001),width+.009,joints);
            c*=.7+.3*seam.x*seam.y;
            c*=1.+.19*tex.r+.043*sin(dot(floor(grid),vec2(43.52,13.25)));
            if(foyer){
              vec2 dots=abs(mod(uv+.91,1.82)-.91);
              c*=.155+.845*smoothstep(.09,.098+aa.x,max(dots.x,dots.y));
              if(room.z==1.)c*=.043+.957*smoothstep(.785,.8+aa.x,length(uv));
            }
            // A soft projected reflection picks up furniture and the
            // overhead light plan, using only stationary filtered footprints.
            vec2 slope=eye.xz/max(.19,eye.y);
            vec3 refl=textureLod(occluders,coord-slope*.42/size,2.56).rgb;
            vec3 lamps=textureLod(occluders,coord-slope*H/size,3.48).rgb;
            lit+=.37*warm*lamps.g+sky*.33*refl.b;
            ao+=.32*refl.r;
            gloss=.036;
            if(foyer&&room.z==1.){
              float inset=1.-smoothstep(.74,.77+aa.x,length(uv));
              c=mix(c,vec3(.021,.012,.012),inset);
              gloss-=.019*inset;
            }
          }
        }else if(top<.022 && n.y<-.9 && (!bl||abs(x)>10.4)){
          vec2 joint=abs(fract(uv/vec2(1.22,.61)+.5)-.5);
          vec2 seam=smoothstep(vec2(.001),aa*1.5+.008,joint);
          c*=.72+.28*seam.x*seam.y;
        }
        if(foyer && room.z==2.){
          vec2 local=hp.xz-vec2(0.,6.244);
          if(y<.046 && y>.015 && n.y>.98){
            // A narrow repeating lozenge border, filtered as it recedes.
            vec2 edge=vec2(1.515,1.985)-abs(local);
            float m=min(edge.x,edge.y);
            float u=edge.x<edge.y?local.y:local.x;
            float motif=abs(fract(u*5.+.5)-.5)+abs(m-.172)*4.8;
            float fade=1.-smoothstep(.012,.072,max(aa.x,aa.y));
            vec3 band=mix(vec3(.53,.324,.129),vec3(.085,.028,.011),smoothstep(.35,.39,motif));
            band=mix(band,vec3(.22,.019,.012),smoothstep(.47,.51,motif));
            if(m>.041 && m<.298)c=mix(vec3(.31,.141,.049),band,fade)*(.935+tex.b*.38);
          }
          if(abs(y-.778)<.003&&abs(local.x)<.622&&abs(local.y)<1.682&&n.y>.97){
            // A blurred virtual image of the fixed cachepot in the varnish.
            vec2 dir=eye.xz/max(.12,eye.y);
            float h=clamp(dot(local,dir)/max(.01,dot(dir,dir)),0.,.185);
            float penumbra=length(local-dir*h);
            float clearcoat=smoothstep(.045,.22+.25*h,penumbra);
            lit+=vec3(1.37,1.28,.97)*clearcoat;
            ao+=1.87*exp(-length(local)*10.);
            gloss=.075*clearcoat;
          }
        }
        // Broad highlights on the curved leather edges and vertical
        // streaks on the lacquered frame of the Blanton library cabinets.
        if(y<1.06 && c.b>=c.r*.78 && c.r<.16 && y>.17){
          float edge=1.-abs(dot(eye,n));
          gloss=.013+.048*edge;
          lit+=vec3(.55,.51,.42)*max(0.,n.y);
        }
        if(foyer&&room.z==1.&&abs(z)>7.5&&abs(z)<9.71&&abs(x)>2.25&&abs(x)<5.89&&y<2.52&&wood){
          float shine=smoothstep(.81,1.,sin(7.*x+eye.x*2.3+y*.33));
          lit+=vec3(.43,.27,.19)*shine;
          gloss+=shine*.095;
        }
        float grazing=1.-abs(dot(eye,n));
        vec3 sheen=(.19+2.21*grazing*grazing)*gloss*mix(vec3(1.),lit,.44);
        vec3 value=(c*lit+sheen)*exp(-ao*1.13);
        diffuseColor.rgb=value*mix(.64,1.,smoothstep(.015,.276,max(c.r,max(c.g,c.b))));
      }
    `);
  };
  mat.customProgramCacheKey=()=>'east-rooms-2';
  function transform(x,z,c,s){
    ctx.setTransform(c*12,-s*12,s*12,c*12,480+x*12,312+z*12);
  }
  function stamp(x,y,z,w,h,d,c,s){
    if(y<0||y-h/2>1.06||h<.023||w*d<.00052)return;
    transform(x,z,c,s);
    ctx.fillStyle=y-h/2<.06?'#e40000':y-h/2<.15?'#560000':'#230000';
    const bleed=w*d<.015?.067:.038;
    ctx.fillRect(-w/2-bleed,-d/2-bleed,w+2*bleed,d+2*bleed);
  }
  function pool(x,z,c,s,window){
    transform(x,z,c,s);
    if(window){
      ctx.transform(1,0,.36,1,0,0);
      const sky=ctx.createLinearGradient(0,0,0,6);
      sky.addColorStop(0,'#0000de');sky.addColorStop(1,'#000000');
      ctx.fillStyle=sky;
      ctx.fillRect(-1.4,0,2.8,6);
      ctx.fillStyle='#000091';
      for(let u=0;u<4;u++)for(let v=0;v<6;v++)ctx.fillRect(-1.03+.53*u,1.29+.474*v,.46,.416);
    }else{
      const falloff=ctx.createRadialGradient(0,0,0,0,0,3.2);
      falloff.addColorStop(0,'#00ff00');falloff.addColorStop(.33,'#007900');falloff.addColorStop(1,'#000000');
      ctx.fillStyle=falloff;ctx.fillRect(-3.2,-3.2,6.4,6.4);
    }
  }
  return {mat,stamp,pool};
}
