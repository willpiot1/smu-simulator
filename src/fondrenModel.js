import * as T from 'three';
import { kit, both, pi, lamp } from './hallKit.js';
import { box as block, lathe, balustrade } from './classical.js';
import { bar, board, rod } from './furniture.js';
import { X,Z,F,stairs,classrooms,rows,nearWall,farWall,corridor,porch,upper } from './fondrenPlan.js';
import { scienceMaterial,glazed,terrazzo,marble,carpet,daylight,ceiling,oak,brass,brick,masonry } from './fondrenLight.js';

const ivory='#eee8da',snow='#fffdf5',sand='#d4c6ac',iron='#252327',navy='#1f3149',
  steel='#acacac',walnut='#502f21',wine='#723537',base='#572b25',cool=new T.Color(3.35,3.54,3.99);
function slab(k,c,a,b,u,v,y,t=.18){
  k.box(c,b-a,t,v-u,(a+b)/2,y-t/2,(u+v)/2);
}
function partition(k,a,b,z,h,c){
  if(b<=a)return;
  k.box(c,b-a,h,.21,(a+b)/2,h/2,z);
  k.box(base,b-a,.13,.24,(a+b)/2,.065,z);
}
function lampPanel(k,x,z,h){
  k.box('#9e9e98',1.23,.04,.61,x,h-.018,z);
  k.box(cool,1.18,.018,.56,x,h-.044,z);
  for(const s of both)k.box(ivory,1.19,.028,.018,x,h-.059,z+s*.096);
  for(let j=-3;j<=3;j++)k.box(steel,.012,.025,.56,x+j*.15,h-.06,z);
}
// Each chair and writing tablet share one indexed template, with a little
// variation in yaw. The aisle and the landing stay free of chair legs.
function tablets(k,room,mat){
  // Do not stamp a template at the origin of the building's light field.
  const template=kit(k.root,0,'Tablet chair',new T.MeshBasicMaterial(),0,0);
  const {add,box}=template;
  for(const s of both){
    add(steel,rod([[-.25,.026,s*.224],[-.17,.396,s*.204],[.175,.396,s*.204],[.237,.026,s*.224]],.015,8,6));
    add(steel,bar([.17,.39,s*.21],[.256,.84,s*.21],.014,6));
    for(const t of both)box(iron,.042,.03,.042,t*.246,.026,s*.224);
  }
  add(navy,board(.46,.052,.458,.019).translate(-.004,.443,0));
  add(navy,board(.044,.326,.465,.017).rotateZ(-.134).translate(.219,.776,0));
  for(let i=0;i<7;i++)box('#384963',.017,.008,.397,.223+i*.005,.655+.033*i,0);
  add(steel,rod([[.12,.4,.222],[.071,.624,.247],[-.04,.699,.248],[-.393,.699,.24],[-.393,.699,-.099]],.016,11,6));
  add(walnut,board(.396,.026,.537).translate(-.317,.72,.049));
  add(oak,board(.4,.017,.541).translate(-.317,.737,.049));
  add(steel,bar([.104,.396,.192],[.094,.48,.237],.019));
  const prototype=template.batch();
  const g=prototype.geometry;
  prototype.material.dispose();
  k.root.remove(template.root);
  const desks=new T.InstancedMesh(g,mat,42);
  desks.count=0;
  rows(room,(x,y,z)=>{
    const a=Math.sin(8*x+14*z);
    desks.setMatrixAt(desks.count++,new T.Matrix4().makeRotationY(.142*a).setPosition(x,y+.006,z+.032*a));
  });
  k.root.add(desks);
  return desks;
}
function teachingWall(k,r){
  const {box,add,post}=k, a=r.left, x=a+1.25,z=r.consoleZ;
  box('#707576',.1,1.74,6.52,a+.074,1.624,-4.14);
  box('#ebece7',.088,1.65,6.45,a+.093,1.626,-4.14);
  box(steel,.16,.046,6.53,a+.154,.76,-4.14);
  for(let i=0;i<3;i++)box(['#852622',iron,'#284d8c'][i],.018,.02,.136,a+.213,.8,-3+i*.17);
  box('#161819',.137,1.24,2.12,a+.27,2.024,z);
  box('#202430',.018,1.16,2.04,a+.347,2.024,z);
  box(new T.Color(.12,1.12,.7),.012,.013,.024,a+.36,1.42,z+.84);
  box(walnut,.73,1,1.41,x,.5,z);
  box(oak,.752,.954,1.42,x,.56,z);
  box(iron,.82,.044,1.5,x,1.064,z);
  box(walnut,.018,.491,1.176,x+.38,.674,z);
  for(let j=-1;j<=1;j++){
    box(oak,.027,.46,.376,x+.394,.674,z+j*.392);
    box(steel,.034,.024,.136,x+.414,.808,z+j*.392);
  }
  box('#374051',.44,.05,.42,x,1.098,z+.42);
  add(iron,block(.056,.28,.395).rotateZ(-.67).translate(x,1.21,z-.362));
  add(new T.Color(.07,.58,2.83),block(.018,.24,.357).rotateZ(-.67).translate(x+.026,1.193,z-.362));
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)
    add(new T.Color(.48,1.26,3.14),block(.014,.04,.066).rotateZ(-.67).translate(x+.04+(j-1)*.046,1.187+(j-1)*.057,z-.49+i*.085));
  add(iron,rod([[x+.284,1.08,z+.48],[x+.284,1.36,z+.48],[x+.152,1.42,z+.48]],.009));
  post(steel,.026,.393,a+4.48,3.416,-4.17);
  box(ivory,.443,.186,.428,a+4.48,3.156,-4.17);
  add(iron,bar([a+4.21,3.154,-4.17],[a+4.286,3.154,-4.17],.071,16));
  for(let j=0;j<7;j++)box('#68615b',.007,.065,.013,a+4.253,3.15,-4.05+.018*j);
}
function classroom(k,r,mat){
  const {box,add}=k,a=r.left,b=r.right, raised=r.number===153;
  slab(k,carpet,a,b,-7.76,-.49,0);
  if(raised){
    slab(k,carpet,13.44,16.17,-7.76,-.49,.32,.32);
    slab(k,carpet,16.17,18.05,-7.76,-.49,.64,.64);
    slab(k,carpet,18.05,b,-5.29,-.49,.64,.64);
    slab(k,navy,19.60,b,-7.76,-5.29,.64,.64);
    for(const [x,y] of [[13.44,.32],[16.17,.64]]){
      box(iron,.054,.02,7.2,x+.027,y,-4.12);
      slab(k,carpet,x-.28,x,-4.81,-3.58,y-.16);
    }
    for(const x of [18.018,19.646]){
      const end=x<19?-4.41:-5.29;
      for(const z of [end,-6.61,-7.51])k.post(brass,.029,1.05,x,1.164,z);
      for(const y of [1.18,1.67])add(brass,bar([x,y,-7.64],[x,y,end],.028));
      add(brass,rod([[x,1.03,-7.21],[x,1.03,-6.78],[x,1.59,-5.37],[x,1.59,-5.04]],.024));
    }
  }
  slab(k,ceiling,a,b,-7.84,-.47,3.82,.19);
  for(const x of [a,b]){
    box('#edece7',.16,3.64,7.36,x+(x===a?-.08:.08),1.82,-4.132);
    box('#b6b5b1',.215,.65,7.36,x,3.3,-4.132);
    box(iron,.19,.118,7.3,x,.059,-4.13);
  }
  box('#dddcd8',b-a,3.64,.18,(a+b)/2,1.82,-.46);
  for(let x=7.98;x<b;x+=3.5){
    if(x<a+.85)continue;
    box(steel,1.854,2.56,.105,x,2.02,-.592);
    box(raised?daylight:'#d9d9d4',1.68,2.38,.082,x,2.02,-.652);
    if(raised){
      for(let i=-1;i<=1;i++)box(snow,.034,2.36,.042,x+i*.427,2.02,-.708);
      for(let i=-2;i<=2;i++)box(snow,1.674,i===0?.065:.029,.041,x,2.02+i*.397,-.715);
    }else box(steel,1.7,.038,.054,x,.846,-.7);
    box(ivory,1.99,.064,.34,x,.734,-.682);
  }
  for(let x=7.8;x<b-.68;x+=3){
    if(x<a+.7)continue;
    for(const z of [-6.59,-4.17,-1.75])lampPanel(k,x,z,3.63);
    for(let j=0;j<5;j++)box('#8f8f8c',.52,.025,.018,x,3.609,-5.46+j*.039);
  }
  // The corridor is tiled, but the teaching side is painted plaster.
  for(const [l,u] of [[a,r.door-r.half-.053],[r.door+r.half+.053,b]]){
    box('#eeeae3',u-l,3.63,.035,(l+u)/2,1.815,-7.693);
    box('#bab9b5',u-l,.64,.063,(l+u)/2,3.306,-7.693);
  }
  box('#bab9b5',r.half*2+.106,.64,.063,r.door,3.306,-7.693);
  teachingWall(k,r);
  const mesh=k.batch();
  const chairs=tablets(k,r,mat);
  return [mesh,chairs];
}

// Pivot around the jamb. Opening depends on approach distance from either
// side, so there is no extra action button covering the phone view.
function doors(scene,x,z,half,double,entry=false){
  const panels=[];
  const material=new T.MeshBasicMaterial({vertexColors:true});
  for(const s of double?both:[1]){
    const pivot=kit(scene,0,'Swing door',material,x+s*half,z);
    const {box,add}=pivot, w=double?half:2*half, mid=-s*w*.5;
    box(entry?ivory:wine,w-.003,2.28,.076,mid,1.142,0);
    for(const side of both){
      const knob=-s*(w-.12);
      if(double && s===1)box(entry?sand:'#cdb796',.039,2.28,.022,-w+.009,1.141,side*.048);
      if(entry || s===1){
        const ww=entry?w-.231:.296;
        box(iron,ww+.056,entry?1.09:.938,.018,mid,1.578,.045*side);
        box(entry?'#34424d':'#465164',ww,entry?1.034:.88,.013,mid,1.578,.06*side);
        if(entry){
          for(const j of both){
            box(ivory,.023,1.045,.019,mid+j*ww/6,1.578,.072*side);
            box(ivory,ww,.023,.019,mid,1.578+j*.172,.072*side);
            box(sand,.326,.69,.02,mid+j*.21,.551,.046*side);
            box(ivory,.293,.66,.013,mid+j*.21,.551,.065*side);
          }
        }
      }
      box('#ad824a',.073,.23,.048,knob,.991,side*.046);
      add('#c59858',bar([knob,.973,side*.047],[knob,.973,side*.137],.024));
      add('#e9bc74',bar([knob,.973,side*.137],[knob+(entry?0:s*.153),entry?1.194:.973,side*.137],.019));
    }
    panels.push([pivot.finish(),s]);
  }
  return t=>{for(const [p,s] of panels)p.rotation.y=s*t*(entry?-1:1)*pi*.48;};
}

function flight(k,x,z,dx,dz,run,w,n,a,b){
  const {box}=k, len=run/n, riser=(b-a)/n;
  const outside=z>0, side=x>37, small=x===18.83;
  for(let i=0;i<n;i++){
    const u=(i+.5)*len, y=a+(i+1)*riser;
    const xx=x+dx*u,zz=z+dz*u;
    const t=outside ? y+3.43 : .24+Math.abs(riser);
    box(outside?'#c4b8a0':side?terrazzo:small?navy:marble,dx?len:w,t,dx?w:len,xx,y-t/2,zz);
    const r=(len-.03)*Math.sign(riser)*.5;
    box(outside?'#998771':small?steel:'#625043',dx?.035:w,.022,dx?w:.035,xx-r*dx,y-.008,zz-r*dz);
  }
}
function guard(k,c,from,to,h,balusters=false){
  const {add,post}=k,[a,b,d]=from,[x,y,z]=to;
  const count=Math.ceil(Math.hypot(x-a,z-d)/(balusters?.21:.154));
  for(let i=0;i<=count;i++){
    const t=i/count, u=a+(x-a)*t,v=b+(y-b)*t,w=d+(z-d)*t;
    if(balusters){
      add(c,lathe([[.055,0],[.055,.09],[.035,.12],[.056,.23],[.064,.35],[.031,.49],[.028,.73],[.056,.79],[.056,.82]],8)
        .scale(1,h/.82,1).translate(u,v,w));
    }else post(c,.018,h+.04,u,v+h/2,w,6);
  }
  for(const v of [.014,h])add(c,bar([a,b+v,d],[x,y+v,z],.046,8));
  if(balusters)add('#b99964',bar([a,b+h+.043,d],[x,y+h+.043,z],.031));
}
function pendant(k,x,y,z,drop){
  const {add,post}=k;
  post(walnut,.018,drop,x,y+drop/2,z);
  post(brass,.131,.054,x,y+drop-.026,z);
  for(let i=0;i<6;i++){
    const u=x+.244*Math.sin(i*pi/3),v=z+.244*Math.cos(i*pi/3);
    add(brass,bar([x,y,z],[u,y-.131,v],.014));
    post(brass,.014,.46,u,y-.355,v);
    if(i%2===0)post(lamp,.034,.158,(x+u)/2,y-.37,(z+v)/2);
  }
  for(const h of [.137,.562])post(brass,.265,.045,x,y-h,z,6);
  post(walnut,.054,.079,x,y-.61,z);
}
function clock(k){
  const {add}=k;
  const dial=document.createElement('canvas');
  dial.width=dial.height=384;
  const ctx=dial.getContext('2d');
  ctx.fillStyle='#f3e6c7';ctx.fillRect(0,0,384,384);ctx.translate(192,192);
  ctx.fillStyle='#292015';ctx.textAlign='center';ctx.font='33px Georgia';
  for(const numeral of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']){
    ctx.fillText(numeral,0,-133);ctx.rotate(pi/6);
  }
  for(let i=0;i<60;i++){ctx.fillRect(-1.6,-186,3,i%5?6:12);ctx.rotate(pi/30);}
  ctx.rotate(.79);ctx.fillRect(-4,-130,8,157);ctx.rotate(-2.07);ctx.fillRect(-6,-93,12,122);
  const map=new T.CanvasTexture(dial);map.colorSpace=T.SRGBColorSpace;
  const face=new T.Mesh(new T.CircleGeometry(.586,64),new T.MeshBasicMaterial({map}));
  face.rotation.y=-pi/2;face.position.set(5.508,2.344,-5.47);k.root.add(face);
  add(walnut,new T.TorusGeometry(.623,.068,8,56).rotateY(-pi/2).translate(5.52,2.344,-5.47));
}
function lobby(k){
  const {box,post,add,sign}=k;
  slab(k,marble,-5.7,5.7,farWall,-1.88,0);
  slab(k,'#353331',-1.47,1.47,-3.8,-1.9,.016,.016);
  slab(k,ivory,-5.7,5.7,farWall,-1.89,4.2,.22);
  box(ivory,11.4,1.68,.245,0,3.116,-1.854);
  for(const z of [-2.21,-7.5,-10.94]){
    box(sand,11.5,.386,.44,0,3.785,z);
    for(const [h,d] of [[3.618,.495],[3.896,.61],[3.954,.69]])box(snow,11.5,.077,d,0,h,z);
  }
  for(const s of both){
    box(ivory,.23,1.2,3.36,s*5.718,3.4,corridor);
    box(ivory,4.62,3.94,.22,s*3.41,1.97,-1.835);
    box(sand,.102,2.289,.084,s*1.124,1.14,-1.974);
    box('#e4d9c7',.25,3.98,6.16,s*5.805,1.99,-4.89);
    box(sand,.3,1.08,6.08,s*5.8,.54,-4.89);
    for(const [h,w] of [[.1,.365],[1.08,.45],[1.148,.369],[3.67,.42],[3.82,.56],[3.925,.72]])
      box(ivory,w,.09,6.13,s*5.82,h,-4.89);
    for(const z of [-2.26,-7.48,-10.88]){
      box(ivory,.57,3.68,.53,s*5.426,1.84,z);
      for(const [h,w,t] of [[.11,.79,.22],[.605,.692,.77],[1.064,.77,.152],[1.185,.65,.061],[3.466,.69,.126],[3.568,.83,.095]])
        box(h<1?sand:snow,w,t,w,s*5.426,h,z);
      for(let j=-2;j<=2;j++)post(sand,.024,2.152,s*5.144,2.3,z+j*.083);
    }
    box(sand,3.37,1.016,.36,s*3.846,.508,-7.47);
    for(const y of [.103,.953,1.066])box(ivory,3.52,.098,.494,s*3.846,y,-7.47);
    for(const x of [2.33,3.65,5])box(ivory,.09,.858,.415,x*s,.535,-7.47);
    pendant(k,3.82*s,3.194,-5.52,.81);
    box(walnut,1.324,.071,1.313,s*3.91,.761,-5.78);
    post(iron,.075,.709,s*3.91,.355,-5.78);
    for(const [dx,dz] of [[0,1],[0,-1],[-s,0],[s,0]]){
      const x=3.91*s+.889*dx,z=-5.78+.842*dz;
      add(oak,board(.432,.038,.435,.015).translate(x,.459,z));
      add(oak,board(.446,.284,.042,.018).rotateY(dx*pi/2).translate(x+dx*.24,.789,z+dz*.24));
      for(const u of both)for(const v of both){
        const back=u===dx || v===dz;
        add(steel,bar([x+.209*u,.015,z+.209*v],[x+.185*u,back?.746:.45,z+.185*v],.015));
      }
    }
    box(iron,.675,.529,.104,-5.605,2.261,-5.47+s*.591);
    sign(s<0?'FONDREN SCIENCE':'SOUTHERN METHODIST',-5.54,2.328,-5.47+s*.591,.65,.133,pi/2);
    for(let i=0;i<6;i++)box('#ad8753',.012,.006,.417,-5.549,2.225-i*.024,-5.47+s*.591);
    // Double flight with a second-floor cross landing over the central doors.
    box(ivory,1.24,6.64,5.84,s*5.143,3.32,-14.014);
    box(sand,.261,.95,5.813,s*2.103,.475,-14.038);
    guard(k,ivory,[s*2.125,.15,farWall],[s*2.125,upper,-16.92],.906,true);
    for(const [z,y] of [[farWall,0],[-16.92,upper]]){
      box(ivory,.36,1.138,.353,s*2.108,y+.569,z);
      for(const yy of [.184,.948,1.139])box(sand,.418,.087,.42,s*2.108,y+yy,z);
    }
    add(brass,bar([s*4.412,1.038,farWall],[s*4.412,4.012,-16.92],.037));
    for(let i=0;i<17;i++){
      const t=(i+.5)/17;
      box(ivory,.23,upper*t,.34,s*2.125,upper*t/2,farWall-t*5.78);
    }
    box(walnut,1.066,2.601,.154,s*.54,1.3,-16.458);
    box('#728c94',.866,1.327,.075,s*.54,1.608,-16.34);
    for(let j=-1;j<=1;j++)box(walnut,.88,.035,.048,s*.54,1.608+j*.337,-16.293);
    box(walnut,.046,1.39,.048,s*.54,1.608,-16.29);
    box(brass,.046,.295,.09,s*.13,1.036,-16.27);
  }
  clock(k);
  slab(k,marble,-2.102,2.102,-16.69,farWall,0);
  box(ivory,4.221,3.06,.22,0,1.53,-16.68);
  // The stairs flank an open passage. Only the far landing spans the
  // stairwell. Its rail leaves the sight line to the transom clear.
  guard(k,ivory,[-2.07,upper,-16.858],[2.07,upper,-16.858],.921,true);
  box(sand,4.32,.218,.412,0,2.972,-16.679);
  box('#657277',2.14,.253,.061,0,2.734,-16.441);
  for(let j=-4;j<=4;j++)box(sand,.036,.28,.038,j*.266,2.734,-16.392);
  box(ivory,11.56,2.799,.196,0,5.261,-11.04);
  for(const y of [3.931,4.123,6.456])box(sand,11.552,.121,.325,0,y,-11.055);
  slab(k,marble,-5.722,5.722,-20.55,-16.92,upper);
  slab(k,snow,-5.722,5.722,-20.55,farWall,6.84,.22);
  box(ivory,11.4,3.61,.21,0,4.815,-20.551);
  for(const s of both)box(ivory,.2,3.6,3.67,s*5.77,4.83,-18.743);
  box(daylight,6.33,2.423,.076,0,4.889,-20.408);
  for(let i=-6;i<=6;i++)box(ivory,.046,2.423,.064,i*.522,4.889,-20.345);
  for(let i=-2;i<=2;i++)box(ivory,6.33,.044,.064,0,4.889+i*.48,-20.341);
  pendant(k,0,3.416,-12.78,3.213);
  k.batch();
}

function corridorWing(k,east){
  const {box,add,sign}=k;
  const a=east?5.68:-39.05,b=east?37.3:-5.68;
  slab(k,terrazzo,a,b,farWall,nearWall,0);
  slab(k,ceiling,a,b,farWall,nearWall,3.02,.2);
  partition(k,a,b,farWall-.105,2.86,glazed);
  if(east){
    let start=a;
    for(const r of classrooms){
      const l=r.door-r.half,u=r.door+r.half;
      slab(k,sand,l,u,nearWall-.01,nearWall+.24,.012);
      partition(k,start,l,nearWall+.105,3.67,glazed);
      box(whiteTrim,u-l,1.38,.21,r.door,2.97,nearWall+.105);
      for(const x of [l,u])box(whiteTrim,.097,2.34,.293,x,1.17,nearWall+.108);
      box(whiteTrim,u-l+.095,.097,.293,r.door,2.319,nearWall+.108);
      const x=u+.288;
      box('#473532',.257,.274,.026,x,1.563,-7.961);
      sign(String(r.number),x,1.599,-7.98,.253,.151,pi,{width:107,font:'bold 38px Arial'});
      sign('CLASSROOM',x,1.482,-7.98,.226,.052,pi,{width:246,font:'26px Arial'});
      start=u;
    }
    partition(k,start,b,nearWall+.105,3.67,glazed);
    // Two drinking fountains, fountain-height rails and the blue paper bin.
    for(const s of both){
      const x=11.79+s*.316,y=.868+.084*s;
      box(steel,.53,.42,.477,x,y-.21,-10.916);
      box('#d4d4d1',.556,.067,.515,x,y,-10.9);
      box('#4a4b4c',.28,.066,.023,x,y-.114,-10.661);
      add(steel,rod([[x,y,-11.04],[x,y+.14,-11.04],[x,y+.122,-10.956]],.023));
    }
    box('#1b4695',.554,.866,.486,17.305,.433,-8.196);
    box('#2d5da9',.613,.063,.512,17.305,.898,-8.196);
    box(iron,.355,.033,.21,17.305,.921,-8.196);
    k.post(oak,.175,.043,16.753,.657,-8.23);
    for(let i=0;i<3;i++)add(iron,bar([16.753,.65,-8.23],[16.753+.19*Math.sin(i*2.094),0,-8.23+.19*Math.cos(i*2.094)],.019));
    for(const [x,z] of [[14.83,-7.94],[26.9,-7.94],[31.5,-11.14],[35,-7.94]]){
      const d=z< -10?1:-1;
      box(sand,2.28,1.37,.071,x,1.48,z+d*.048);
      box('#9e7555',2.18,1.28,.027,x,1.48,z+d*.096);
      for(let j=-2;j<=2;j++){
        const h=1.43+.12*Math.sin(x+j);
        box(j%3?snow:'#dfbb6c',.34,.602,.013,x+.403*j,h,z+d*.12);
        box(j%2?'#5a3678':'#1e4c76',.272,.097,.012,x+.403*j,h+.211,z+d*.13);
        for(let q=0;q<6;q++)box('#665753',.258,.015,.011,x+.403*j,h+.079-q*.046,z+d*.13);
      }
    }
  }else {
    partition(k,a,b,nearWall+.105,2.84,glazed);
    box(daylight,.16,2.84,3.2,a,1.42,corridor);
    box('#25252a',1.27,2.03,.747,-6.76,1.015,-10.741);
    box('#131b28',.942,1.193,.059,-6.886,1.235,-10.346);
    box('#494b51',.78,.178,.061,-6.886,.379,-10.343);
    box(cool,.167,.103,.059,-6.27,1.38,-10.333);
    for(let j=0;j<5;j++){
      box(steel,.94,.025,.047,-6.886,.694+j*.223,-10.298);
      for(let i=0;i<7;i++)box(['#c4582c','#ebc856','#e3e0d6','#326194','#659037'][(i+j*3)%5],
        .094,.153,.025,-7.27+i*.128,.799+j*.223,-10.301);
    }
  }
  for(let x=a+.9;x<b-.75;x+=5.23){
    for(const s of both){
      if(x<a+1.6 || x>b-2.28 || east && s>0 || east && Math.abs(x-11.79)<1.3 || east && Math.abs(x-31.5)<2)continue;
      const z=corridor+s*1.588;
      box(sand,1.21,2.35,.084,x,1.175,z);
      box(wine,1.083,2.262,.083,x,1.131,z-s*.039);
      box(brass,.193,.053,.064,x+.365,1.05,z-s*.102);
    }
  }
  for(let x=-37;x<b;x+=3){
    if(x<a)continue;
    lampPanel(k,x,corridor,2.82);
    for(let j=-3;j<=3;j++)box('#6f6d67',.016,.026,.31,x+1.33+j*.048,2.802,corridor);
  }
  for(const z of [nearWall,farWall]){
    box(sand,b-a,.082,.135,(a+b)/2,2.44,z);
    box(ivory,b-a,.371,.104,(a+b)/2,2.634,z);
  }
  k.batch();
}
const whiteTrim='#ece2cc';
function eastStair(k){
  const {box,add,sign}=k;
  slab(k,terrazzo,37.3,43.6,-10.85,nearWall,0);
  slab(k,terrazzo,37.75,39.72,-15.21,-13.23,-1.26);
  slab(k,'#353133',41.94,43.61,-15.21,-13.23,-2.52);
  slab(k,ceiling,37.3,43.65,-15.33,nearWall,3.02,.2);
  partition(k,37.3,43.6,nearWall+.106,2.88,glazed);
  box(glazed,6.31,5.57,.221,40.48,.086,-15.32);
  box(glazed,.5,5.57,4.43,37.539,.086,-13.014);
  box(glazed,.31,5.57,7.61,43.666,.086,-11.613);
  box(glazed,3.89,2.67,2.377,41.61,-1.31,-12.041);
  guard(k,ivory,[39.72,.044,-10.771],[43.55,.044,-10.771],.979);
  guard(k,ivory,[39.72,.051,-10.771],[39.72,.051,-13.157],.979);
  add(steel,bar([39.72,-.26,-13.157],[41.93,-1.51,-13.157],.031));
  add(steel,bar([37.88,.941,-10.748],[37.88,-.284,-13.43],.032));
  add(steel,bar([39.7,-.285,-15.12],[41.94,-1.57,-15.12],.032));
  box(daylight,.04,2.093,1.768,43.485,1.6,-9.358);
  for(const s of both){
    const z=-14.219+s*.479;
    box(ivory,.097,2.371,.931,43.442,-1.326,z);
    box(daylight,.042,1.209,.556,43.37,-.918,z);
    for(let i=-1;i<=1;i++)box(snow,.039,.024,.556,43.342,-.918+i*.313,z);
    box(snow,.039,1.22,.023,43.342,-.918,z);
    box(brass,.12,.087,.817,43.326,-1.575,z);
  }
  lampPanel(k,38.82,-9.54,2.82);
  lampPanel(k,41,-14.22,2.82);
  box('#0c924a',.498,.26,.073,38.77,2.56,-10.97);
  sign('EXIT',38.77,2.56,-10.921,.47,.217,0,{background:'#088843',width:136,font:'bold 43px Arial'});
  for(const s of both){
    add(steel,bar([37.77,.33+s*.529,-12.089+s*1.15],[37.886,.33+s*.529,-12.089+s*1.15],.019));
    add(steel,bar([40.82+s*.936,-.927-s*.54,-15.235],[40.82+s*.936,-.927-s*.54,-15.104],.019));
  }
  k.batch();
}

export function buildScienceInterior(world){
  const mat=scienceMaterial();
  const k=kit(world.scene,F,'Fondren Science · First floor',mat,X,Z);
  stairs((x,z,...args)=>{if(z<0)flight(k,x,z,...args);});
  k.batch();
  const first=k.root.children.length;
  lobby(k);
  eastStair(k);
  corridorWing(k,false);
  const common=k.root.children.slice(first);
  corridorWing(k,true);
  const rooms=classrooms.map(r=>({r,meshes:classroom(k,r,mat),swing:doors(k.root,r.door,-7.847,r.half,r.number===152)}));
  const root=k.finish();
  return {root,update(p,cam,sky,frustum){
    mat.userData.sun.value=1-sky.night;
    root.userData.cull?.(frustum);
    let enclosed=false;
    for(const {r,meshes,swing} of rooms){
      const dist=q=>Math.hypot(q.x-X-r.door,q.z-Z+7.845);
      const inRoom=q=>q.x-X>r.left && q.x-X<r.right && q.z-Z>nearWall;
      const t=1-T.MathUtils.smoothstep(Math.min(dist(p),dist(cam)),1.27,2.88);
      swing(t);
      if(!t && inRoom(p) && inRoom(cam))enclosed=true;
      for(const part of meshes)part.visible=!!t || inRoom(p) || inRoom(cam);
    }
    // Closed doors occlude the entire hall. Keep shared stair, jamb and
    // corridor geometry, which form part of the classroom boundary.
    for(const m of common)m.visible=!enclosed;
  }};
}
function sash(k,x,y,z,w,h,tint){
  const {box}=k;
  box('#604b43',w+.14,h+.17,.126,x,y,z+.046);
  box(ivory,w+.075,h+.1,.104,x,y,z+.088);
  box(tint,w-.08,h-.091,.026,x,y,z+.153);
  for(let i=-1;i<=1;i++)box(snow,.021,h-.061,.022,x+i*(w-.07)/4,y,z+.172);
  for(let i=-2;i<=2;i++)box(snow,w-.079,i===0?.054:.023,.025,x,y+i*(h-.071)/6,z+.171);
  box(ivory,w+.2,.086,.244,x,y-h/2-.07,z+.105);
}
function lantern(k,x,y,z){
  const {add,post}=k;
  post(iron,.027,.42,x,y+.38,z);
  for(let i=0;i<6;i++){
    const a=i*pi/3;
    add(iron,bar([x+.214*Math.sin(a),y+.19,z+.214*Math.cos(a)],[x+.138*Math.sin(a),y-.22,z+.138*Math.cos(a)],.016));
  }
  add('#e3c586',new T.CylinderGeometry(.203,.126,.413,6).translate(x,y-.01,z));
  add(iron,lathe([[.04,-.37],[.04,-.304],[.163,-.239],[.163,-.209]],6).translate(x,y,z));
  add(iron,lathe([[.238,.173],[.238,.22],[.081,.345],[.019,.375]],6).translate(x,y,z));
}
function inscription(root){
  const panel=document.createElement('canvas');
  panel.width=1024;panel.height=64;
  const g=panel.getContext('2d');
  g.textAlign='center';g.font='46px Georgia,serif';g.fillStyle='#583829';
  g.fillText('FONDREN  SCIENCE  BUILDING',512,48,1010);
  const map=new T.CanvasTexture(panel);map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(8.9,.56),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  mesh.position.set(0,11.489,1.209);root.add(mesh);
}

function portico(k){
  const {box,add}=k;
  // An actual barrel vault, with the arched fanlight set into its far end.
  const arc=new T.Shape();
  arc.moveTo(-1.68,3.46);arc.lineTo(-1.68,1.23);
  arc.absarc(0,1.23,1.68,pi,0,true);arc.lineTo(1.68,3.46);arc.closePath();
  add(masonry,new T.ExtrudeGeometry(arc,{depth:2.84,bevelEnabled:false,curveSegments:24}).translate(0,0,-1.93));
  const fan=new T.Shape();
  fan.absarc(0,1.23,1.68,.69,pi-.69,false);fan.closePath();
  add('#242429',new T.ShapeGeometry(fan,28).translate(0,0,-1.883));
  add(ivory,new T.TorusGeometry(1.65,.057,6,24,pi-1.38).rotateZ(.69).translate(0,1.23,-1.839));
  box(ivory,2.594,.119,.159,0,2.323,-1.832);
  for(const s of both){
    box(masonry,4.54,6.86,2.84,3.95*s,.03,-.51);
    for(const y of [-1.22,-1.06,3.386])box(sand,4.62,.118,3.01,3.95*s,y,-.49);
    sash(k,4.16*s,1.147,.91,.714,1.493,'#384153');
    for(let i=-2;i<=2;i++)k.post(ivory,.019,1.54,s*4.16+i*.171,1.15,1.189,6);
    lantern(k,s*2.212,1.712,1.296);
    add(iron,bar([s*2.212,1.2,.91],[s*2.212,1.45,1.29],.042));
    box(iron,.13,.686,.09,s*2.212,1.211,.956);
    box(sand,.56,2.292,.157,1.398*s,1.146,-1.843);
    box(ivory,.103,2.283,.18,s*1.128,1.14,-1.787);
    box('#292b30',.335,1.296,.031,1.401*s,1.598,-1.74);
    box('#3b483b',.063,.686,.974,s*1.64,1.457,-.869);
    add(steel,bar([s*1.604,-.134,.37],[s*1.604,.98,-1.73],.026));
    for(const z of [1.136,4.849])guard(k,iron,[7.12*s,s<0?-2.23:-2.4,z],[4*s,porch,z],.919);
    add(sand,lathe([[.233,0],[.233,.09],[.121,.18],[.152,.236],[.251,.341],[.294,.651],[.243,.864],[.319,.931],[.32,.989],[.163,1.01],[0,1.034]],22)
      .translate(3.769*s,porch+1.203,4.788));
  }
  lantern(k,0,2.377,.426);
  slab(k,masonry,-4,4,.42,4.98,porch,2.4);
  slab(k,'#343338',-1.341,1.341,.54,1.99,porch+.018,.027);
  add(sand,balustrade([[-3.77,4.79],[3.77,4.79]],porch,1.099,false,.313));
  stairs((x,z,...args)=>{if(z>0)flight(k,x,z,...args);});
}

export function buildScienceFront(world){
  const k=kit(world.root,F,'Fondren Science · South pavilion',scienceMaterial(true),X,Z);
  const {box,add}=k;
  portico(k);
  // The short accessible-route placard and planting strip in front of the terrace.
  k.post(steel,.029,1.44,2.31,-1.685,5.83);
  box('#1d5098',.394,.633,.044,2.31,-1.156,5.83);
  box(ivory,.34,.294,.019,2.31,-1.291,5.859);
  k.sign('ACCESSIBLE',2.31,-.993,5.858,.366,.095,0,{background:'#1d5098',width:219,font:'bold 30px Arial'});
  k.sign('ROUTE',2.31,-1.083,5.858,.302,.083,0,{background:'#1d5098',width:165,font:'bold 30px Arial'});
  box(masonry,6.87,.49,1.181,0,-2.454,5.589);
  box('#4d452b',6.69,.062,1.056,0,-2.203,5.589);
  for(let i=0;i<65;i++){
    const x=-3.157+.199*i%6.32,z=5.28+.33*Math.floor(i/32)+.052*Math.sin(i*13);
    const y=-2.055+.051*Math.sin(i*5.22);
    add(['#48642a','#5d7433','#344f25'][i%3],new T.IcosahedronGeometry(.243,0).scale(1.14,.92,1.1).translate(x,y,z));
    for(const s of both)add((i+s)%3===0?'#ad2641':'#f9f2d7',new T.IcosahedronGeometry(.046,0).translate(x+.07*s,y+.173,z+.063*Math.sin(i)));
  }
  box(brick,12.44,8.857,1.91,0,7.883,-.046);
  for(const s of both){
    const edge=s<0?20.7:21.3, z=s<0?-.47:0;
    box(brick,edge-6.22,12.673,.579,s*(edge+6.22)/2,5.937,z-.286);
    box(masonry,edge-6.22,3.08,.604,s*(edge+6.22)/2,-1.92,z-.271);
    box(sand,edge-6.22,.174,.76,s*(edge+6.22)/2,-.383,z-.243);
    box(ivory,edge-6.22,.444,1.01,s*(edge+6.22)/2,12.081,z-.104);
    for(let i=0;i<5;i++){
      const x=s*(7.83+i*2.858);
      for(const [y,h] of [[1.628,2.678],[5.669,2.519],[9.643,1.961]]){
        sash(k,x,y,z,1.228,h,['#3e4a52','#56636a','#697379'][(i+Math.floor(y))%3]);
        box(sand,.241,.283,.138,x,y+h/2+.174,z+.069);
      }
      sash(k,x,-1.468,z+.072,1.02,.946,'#303742');
    }
    for(const y of [5.469,9.375]){
      sash(k,3.861*s,y,.912,1.229,y<7?2.37:1.977,y<7?'#47535a':'#343b42');
      if(y<7)box(sand,.236,.321,.155,3.861*s,6.841,1.002);
    }
    for(const x of [2.054*s,5.77*s]){
      box(sand,.706,7.411,.364,x,7.212,1.04);
      for(let j=-3;j<=3;j++)k.post('#c4b094',.038,6.79,x+.086*j,7.224,1.225,8);
      for(const [y,w,h] of [[3.665,.962,.219],[3.826,.843,.12],[10.701,.879,.172],[10.862,.99,.121]])
        box(ivory,w,h,.591,x,y,1.065);
      for(const side of both)add(sand,new T.TorusGeometry(.101,.048,6,18).translate(x+.351*side,10.64,1.343));
    }
    box(sand,.246,3.57,.424,s*1.071,5.334,1.14);
    add(sand,block(1.421,.12,.46).rotateZ(-s*.39).translate(s*.665,7.532,1.155));
    add(ivory,rod([[s*.68,13.814,1],[s*1.23,13.28,1],[s*1.83,13.693,1]],.081));
  }
  sash(k,0,5.672,1,1.734,2.72,'#45515c');
  sash(k,0,9.341,.912,1.292,2.145,'#333a44');
  add(sand,balustrade([[-1.073,1.369],[1.073,1.369]],3.481,.784,false,.236));
  for(const [y,w,h,d] of [[3.492,12.66,.128,.421],[7.173,2.642,.246,.632],[11.072,12.774,.205,.64],[11.489,12.648,.65,.464],[11.937,13.14,.155,.814],[12.282,13.413,.199,1.06]]){
    box(sand,w,h,d,0,y,.961);
  }
  for(let i=-22;i<=22;i++)box(ivory,.148,.165,.35,i*.29,12.091,1.277);
  const parapet=new T.Shape();
  parapet.moveTo(-5.43,12.369);parapet.lineTo(-5.43,13.69);
  parapet.quadraticCurveTo(0,15.89,5.43,13.69);parapet.lineTo(5.43,12.369);parapet.closePath();
  add(brick,new T.ExtrudeGeometry(parapet,{depth:.665,bevelEnabled:false}).translate(0,0,.287));
  add(ivory,rod([[-5.43,13.695,.959],[0,14.79,.959],[5.43,13.695,.959]],.083,26));
  add('#2b343a',new T.CircleGeometry(.611,32).translate(0,13.563,.986));
  add(sand,new T.TorusGeometry(.635,.115,8,32).translate(0,13.563,.992));
  for(let i=-2;i<=2;i++){
    const span=Math.sqrt(.356-.04*i*i)*2;
    box(ivory,span,.023,.051,0,13.563+i*.2,1.034);
    box(ivory,.023,span,.051,i*.2,13.563,1.033);
  }
  inscription(k.root);
  const root=k.finish();
  for(const m of root.children)if(m.material.vertexColors)m.castShadow=m.receiveShadow=true;
  const entry=new T.Group();
  entry.position.set(X,F,Z);world.scene.add(entry);
  const swing=doors(entry,0,-1.92,1.103,true,true);
  return {root,swing(t){entry.visible=root.visible;swing(t);}};
}
