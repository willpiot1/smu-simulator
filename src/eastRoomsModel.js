import * as T from 'three';
import { run,flightX,half,roomKit,pi,sides,ivory,plaster,oak,cherry,steel,brass,blue,ink,wine,light,daylight } from './eastRoomsKit.js';
import { plant,lounge,chair,meeting,desk,laptop,books,furnish,screen } from './eastRoomsFurniture.js';
import { centerpiece,galleryLight,engineering,toolLibrary,flank,sconce,sideTable,presentation } from './eastDetails.js';
import { bar } from './furniture.js';

const stone=0xd1c5b4, tile=0xebe2cf;
function wall(k,w,c=plaster){
  const {H,box,block}=k;
  box(c,w,H,.16,0,H/2,0);
  block(w,.16,0,0);
  for(const y of [.082,H-.093])box(ivory,w,.155,.23,0,y,0);
  if(k.hall.blanton)box(ivory,w,.069,.208,0,1.01,0);
}
function passage(k,w,name,opening=2.15){
  const {H,box,part,sign}=k;
  const wood=k.hall.blanton?cherry:oak;
  const top=Math.min(H-.31,2.63);
  for(const s of sides){
    wall(part(s*(w+opening)/4,0),(w-opening)/2);
    box(wood,.131,top,.246,s*opening/2,top/2,0);
    box(ivory,.047,top,.259,s*(opening/2+.082),top/2,0);
  }
  box(plaster,opening,H-top,.16,0,(top+H)/2,0);
  box(wood,opening+.19,.111,.247,0,top,0);
  if(name)sign(name,0,top+.174,.132,2.36,.26,0,k.hall.blanton?'#51261e':'#172e46');
}
function exit(k,w,name){
  wall(k,w);
  const {box,sign}=k;
  for(const s of sides){
    box(cherry,1.057,2.55,.082,s*.534,1.276,.16);
    box(0xa3aeae,.79,1.55,.023,s*.534,1.577,.209);
    for(const t of sides)box(ivory,.043,1.55,.032,s*.534+t*.278,1.577,.224);
    for(let j=0;j<4;j++)box(ivory,.778,.033,.032,s*.534,1.12+.34*j,.222);
    box(brass,.809,.069,.082,s*.534,1,.258);
    box(0x58241a,.768,.535,.032,s*.534,.401,.221);
    box(ivory,.146,2.64,.199,s*1.135,1.32,.169);
  }
  box(ivory,2.55,.16,.209,0,2.611,.174);
  sign('EXIT    /    '+name,0,2.816,.14,2.185,.242,0,'#78211c');
}
function windowBay({box,H,illuminate}){
  illuminate(true);
  const y=H*.514,b=H*.571;
  box(daylight,1.39,b,.034,0,y,.104);
  for(const s of sides)box(ivory,.126,b+.2,.24,s*.74,y,.153);
  for(const j of [-1,0,1])box(ivory,.037,b,.059,j*.35,y,.15);
  for(let j=-3;j<=3;j++)box(ivory,1.43,j%3?.031:.091,.086,0,y+b*j/6,.157);
  box(ivory,1.83,.112,.42,0,y-b/2-.071,.185);
  for(let i=0;i<5;i++)box(stone,1.57,.047,.145,0,y+b/2-.046*i,.231);
}
function lamp({add,H,illuminate},size=.36){
  illuminate();
  add(brass,new T.CylinderGeometry(.068,.042,.27,8).translate(0,H-.134,0));
  add(brass,new T.CylinderGeometry(size,size*.97,.062,20).translate(0,H-.244,0));
  add(brass,new T.CylinderGeometry(.072,.038,.061,12).translate(0,H-.274-size*.437,0));
  add(light,new T.SphereGeometry(size*.95,20,7,0,2*pi,pi/2,pi/2).scale(1,.462,1).translate(0,H-.269,0));
}
function stairs(k){
  const {box,block,add,hall,i,sign,H}=k;
  const rise=hall.levels[i+1]-hall.levels[i];
  const n=24,l=run/n;
  const top=i===3,bottom=!i;
  for(const s of sides){
    const x=s*half;
    block(.13,run+.06,x,0);
    box(ivory,.158,.218,run,x,.109,0);
    for(let j=0;j<=12;j++)box(steel,.031,.946,.031,x,.539,run/2-j*run/12);
    box(cherry,.095,.081,run+.108,x,1.042,0);
    if(top)continue;
    add(brass,bar([x,.97,run/2],[x,rise+.97,-run/2],.041));
    for(let j=0;j<=12;j++)box(steel,.034,.93,.034,x,rise*j/12+.477,run/2-j*run/12);
  }
  if(!top)for(let j=0;j<n;j++){
    const y=(j+.5)*rise/n,z=run/2-(j+.5)*l;
    box(stone,2*half,.289,l+.004,0,y-.144,z);
    box(brass,2*half-.071,.025,.046,0,y+.006,z+l/2-.025);
  }
  if(top||bottom){
    const z=run/2*(top?1:-1);
    block(2*half,.14,0,z);
    box(steel,2*half,1,.129,0,.5,z);
    box(cherry,2*half+.087,.074,.157,0,1,z);
  }
  for(const s of sides){
    const title=s===1?'UP':'DOWN',dest=i+s+(hall.blanton?0:1);
    if(dest<0 || (s===1?top:bottom))continue;
    box(steel,2.38,.266,.12,0,H-.185,s*run/2);
    sign(title+'    /    '+(dest||'G'),0,H-.184,s*(run/2+.071),1.64,.238,s===1?0:pi,'#182d3f');
  }
}
// Each row is read from the core towards the end of its wing. Room order
// and unnumbered studios are reconstructions, not a university directory.
const B=[
 [['Records','Enrollment Workshop','Student Support','Transfer Services'],['Campus Visits','Student Lounge','Orientation','Visitor Briefing']],
 [['101   Mane Desk','Student Financial Services','Registrar','Veterans'],['108','110','112','Admission','Welcome Room','Campus Visits']],
 [['International Office','Student Success','Intersessions','Retention'],['216   Abroad & Taos','Travel Seminar','Global Programs','International Advising']],
 [['University Advising','Transfer Advising','Student Success','Planning'],['Faculty Seminar','Advising Studio','Academic Workshop','Study Room']]
];
const C=[
 [['106   Deason Innovation Gym'],['147   Vester Hughes Auditorium']],
 [['253   Lyle Advising','Student Records','Engineering Outreach','Design Studio'],['Distance Education','Lyle Classroom','Team Projects','Engineering Seminar']],
 [['337   Operations Research','Decision Lab','Optimization','Graduate Seminar'],['Engineering Management','Systems Lab','Analytics','Capstone Studio']],
 [['445   Computer Science','Computing Lab','Software Studio','Senior Design'],['Research Lab','Graduate Projects','Data Science','Colloquium']]
];
function wing(k,s){
  const {hall,i,H,part,box,block}=k;
  const b=hall.blanton,L=b?(s<0?21.6:21.9):s<0?18.62:20.57;
  const W=b?11.46:10.55;
  const names=(b?B:C)[i][s<0?0:1];
  const studio=!i&&!b;
  box(b?tile:0xcbc4b6,W*2,.119,L,0,-.0595,-L/2);
  box(ivory,W*2,.114,L,0,H+.057,-L/2);
  if(b&&!i)exit(part(0,-L),W*2,s>0?'North':'South');
  else wall(part(0,-L),W*2);
  for(let j=-2;j<=2;j++)if(j||i)windowBay(part(4*j,-L));
  for(const t of sides){
    wall(part(t*W,-L/2,-t*pi/2),L);
    for(let j=0;j<5;j++)windowBay(part(t*W,-L*(j+.5)/5,-t*pi/2));
  }
  const rows=names.length===6?6:5;
  for(let j=0;j<rows;j++)for(let a=-2;a<=2;a++){
    const z=-L*(j+.5)/rows;
    if(b&&a===0)lamp(part(0,z),.277);
    else{
      part(a*3.94,z).illuminate();
      box(steel,1.34,.067,.451,a*3.94,H-.036,z);
      box(light,1.274,.038,.394,a*3.94,H-.078,z);
    }
  }
  if(studio){
    k.zone(names[0],0,-L/2,W*2,L);
    box(s<0?0x999a9b:0x575668,W*2-.42,.012,L-.31,0,.001,-L/2);
    if(s<0){
      furnish(part(0,-L/2),W*2,L,'maker');
      for(const t of sides){
        const bank=part(t*8.26,-9.56,-t*pi/2);
        desk(bank,5.46,1.11,steel);
        for(let a=-2;a<=2;a++){
          bank.box([steel,blue,oak][(a+2)%3],.81,.61,.88,a,.365,0);
          for(let j=0;j<3;j++)bank.box(ivory,.36,.032,.04,a,.208+j*.158,.452);
        }
        bank.box(steel,4.95,.92,.113,0,1.37,-.461);
        for(let j=-8;j<=8;j++){
          const x=j*.25;
          if(t<0){
            bank.box(j%3?0x70889a:0x364d67,.22,.23,.139,x,1.62,-.32);
            bank.box(ivory,.128,.054,.013,x,1.594,-.245);
          }else if(j%4!==0){
            bank.box(j%3?oak:0xa63620,.061,.253,.063,x,1.365,-.351);
            bank.box(0xabb1b3,j%3?.042:.168,.154,.042,x,1.56,-.354);
          }
        }
        bank.sign(t<0?'ELECTRONICS':'HAND TOOLS',0,1.976,-.397,2.5,.26);
      }
      // Maker storage, glass partition and consumables at the back.
      const store=part(-5.58,-L+1.12);
      toolLibrary(store);
      store.panel(null,8.22,H-.992,(H+.717)/2,.032);
      store.block(8.36,.1,0,0);
      for(let j=-3;j<=3;j++)store.box(ivory,.084,H,.123,j*1.353,H/2,0);
      for(const y of [1.02,2.991])store.box(ivory,8.34,.085,.16,0,y,0);
      store.box(oak,1.256,2.58,.174,2.71,1.29,0);
      store.box(steel,.348,.047,.114,2.374,1.112,.138);
      desk(store.part(-.986,.673),5.64,.806,steel);
      for(let j=0;j<9;j++)for(let m=0;m<4;m++){
        const x=-3.51+j*.574,y=.884+m*.214;
        store.box([0xb1bac3,blue,0x9fbcbb,0xd19331][(j+m*m)%4],.553,.192,.432,x,y,.649);
        store.box(ivory,.227,.077,.021,x,y,.871);
      }
      screen(part(.48,-L+.19),'DEASON INNOVATION GYM',2.33,3.57);
    }else{
      wall(part(0,-L+.46),W*2,0x796354);
      for(let j=-9;j<=9;j++)box(j%2?0x9e7957:0x805f47,.917,H,.069,j*1.08,H/2,-L+.593);
      presentation(part(0,-L*.52));
      furnish(part(0,-L/2+.741),W*1.536,L-1.482,'lecture');
      for(const t of sides)for(let j=0;j<6;j++){
        const a=part(t*7.978,-L+3.671+j*(L-5.902)/5);
        desk(a,2.63,.55,oak);
        a.block(2.63,1.08,0,.265,true);
        for(let m=-1;m<=1;m++)chair(a.part(.82*m,.52,pi),wine);
      }
    }
    return;
  }
  const aisle=1.86;
  for(const t of sides){
    const n=names.length/2,span=L/n,width=W-aisle;
    for(let j=0;j<n;j++){
      const label=names[j+(t>0?n:0)],z=-span*(j+.5),x=(W+aisle)*t/2;
      const type=label.startsWith('101')?'service':/^1\d\d$/.test(label)?'reservable':
        /Classroom|Distance|Workshop|Seminar/.test(label)?'class':
        /Lab|Data|Computing|Analytics/.test(label)?'lab':/Studio|Team|Study|Design|Programs|Projects/.test(label)?'studio':'office';
      passage(part(t*aisle,z,-t*pi/2),span,label,2.05);
      if(j>0){
        wall(part(x,-span*j),width);
        if(/^1\d\d$/.test(label))for(let m=-6;m<=6;m++)box(stone,.029,H,.183,x+m*.695,H/2,-span*j);
      }
      const r=part(x,z,-t*pi/2);
      r.zone(label,0,0,span,width);
      r.box(b?[0x777d81,0x72636b,0x727780,0x75676a][(i+j+(t>0?1:0))%4]:[0x566270,0x686772,0x746f67][(j+i)%3],span-.17,.011,width-.18,0,.002,0);
      if(type==='class'||type==='reservable')presentation(r.part(0,.471));
      furnish(r,span,width,type,label);
    }
  }
  if(i||!b)plant(part(-1.11,-L+.886));
  k.flush();
}
function slab(k,y,ceiling){
  const {hall,i,add}=k,b=hall.blanton,D=hall.depth,W=b?10.4:16.54;
  const shape=new T.Shape();
  shape.moveTo(-W,D);shape.lineTo(W,D);
  if(b)shape.lineTo(W,-D);
  else{shape.lineTo(7.5+14.92,-D+14.92);shape.lineTo(7.5,-D);}
  shape.lineTo(b?-W:-7.5,-D);
  if(!b)shape.lineTo(-22.42,-D+14.92);
  shape.closePath();
  if(ceiling?i<3:i>0){
    const h=new T.Path();
    h.moveTo(flightX-half,-run/2);h.lineTo(flightX+half,-run/2);h.lineTo(flightX+half,run/2);h.lineTo(flightX-half,run/2);h.closePath();
    shape.holes.push(h);
  }
  if(b&&i===(ceiling?1:2)){
    const hole=new T.Path();hole.absellipse(0,0,2.7,3.52,0,pi*2);shape.holes.push(hole);
  }
  const geo=new T.ExtrudeGeometry(shape,{depth:ceiling?.091:.104,bevelEnabled:false,curveSegments:36});
  geo.rotateX(pi/2).translate(0,y+(ceiling?.091:0),0);
  add(ceiling?ivory:tile,geo);
}
function oval(k,rx,rz,y,w,h,c,rail=false){
  const {add,box,block}=k;
  const n=72;
  for(let j=0;j<n;j++){
    const a=(j+.5)*2*pi/n,cs=Math.cos(a),sn=Math.sin(a);
    const p=k.part(rx*sn,rz*cs,Math.atan2(rz*sn,rx*cs));
    const length=2*Math.sin(pi/n)*Math.hypot(rx*cs,rz*sn);
    p.box(c,length+w*.063,h,w,0,y,0);
    if(rail){
      p.block(length,.132,0,0);
      p.box(ivory,length+.02,.132,.167,0,.07,0);
      for(const s of sides){
        p.box(ivory,.041,.908,.041,length*s*.249,.567,0);
        p.box(ivory,.062,.118,.062,length*s*.249,.329,0);
      }
      if(j%6===0){
        p.box(cherry,.124,1.144,.124,0,.57,0);
        p.add(cherry,new T.SphereGeometry(.09,8,6).translate(0,1.2,0));
      }
    }
  }
}
function arch(k,r,c){
  const {H,box,add}=k;
  const z=0,b=H-1.56;
  for(const s of sides){
    box(c,.359,b,.33,r*s,b/2,z);
    for(const y of [.17,b])box(ivory,.49,.179,.44,r*s,y,z);
    k.block(.38,.35,r*s,z);
  }
  const points=[];
  for(let j=0;j<33;j++)points.push(new T.Vector3(r*Math.cos(pi*j/32),b+1.017*Math.sin(pi*j/32),z));
  add(c,new T.TubeGeometry(new T.CatmullRomCurve3(points),32,.173,8));
  for(let j=0;j<32;j++){
    const x=(j-15.5)*r/16,y=b+1.017*Math.sqrt(1-(x/r)**2);
    box(plaster,r/16+.001,H-y,.155,x,(H+y)/2,z);
  }
}
function chandelier(k){
  k.illuminate();
  const {H,add}=k;
  add(brass,bar([0,H,0],[0,H-.86,0],.032));
  for(let j=0;j<3;j++){
    const a=j*2*pi/3,x=.573*Math.sin(a),z=.573*Math.cos(a);
    add(brass,bar([0,H-.819,0],[x,H-.806,z],.028));
    add(brass,new T.CylinderGeometry(.247,.22,.052,16).translate(x,H-.705,z));
    add(light,new T.SphereGeometry(.233,16,7,0,pi*2,pi/2,pi/2).scale(1,.599,1).translate(x,H-.722,z));
  }
  add(brass,new T.SphereGeometry(.088,12,8).translate(0,H-.867,0));
}
function wainscot(k,w){
  wall(k,w);
  flank(k,w);
  const {box,H}=k;
  for(const s of sides){
    box(0xe4d6c2,w-.012,.883,.034,0,.549,s*.098);
    for(let j=-1;j<=1;j++)box(ivory,.079,.897,.061,j*(w/2-.058),.55,.111*s);
    box(ivory,w,.086,.131,0,H-.22,s*.109);
    box(ivory,w,.046,.19,0,H-.136,s*.14);
    for(let j=0;j<Math.floor(w/.124);j++)box(ivory,.08,.064,.078,j*.124-w/2+.05,H-.288,s*.129);
  }
}
function blantonReturn(k,t,s){
  // Splayed casework either side of the axial corridor, with passage
  // behind the pilasters into the smaller seating areas.
  const f=k.part(t*4.108,s*8.856,(s<0?0:pi)+t*s*.24);
  wainscot(f,4.48);
  if(k.i===1){
    books(f.part(0,.346),3.38);
    f.panel(null,3.337,2.409,1.266,.583);
    for(const u of sides)f.box(ivory,.128,2.77,.583,u*1.782,1.383,.322);
    f.box(ivory,3.749,.134,.581,0,2.7,.328);
    f.box(ivory,3.63,.078,.625,0,2.59,.34);
  }
  for(const q of sides){
    const x=q*2.16;
    f.box(ivory,.238,k.H,.38,x,k.H/2,.016);
    for(const y of [.21,k.H-.349])f.box(ivory,.37,.239,.48,x,y,.016);
  }
  wainscot(k.part(t*1.965,s*12.098,pi/2),5.47);
  if(s>0)return;
  const end=k.part(0,s*19.94,s<0?0:pi);
  for(const j of sides){
    end.box(ivory,.689,.042,.036,t*.496,.472+j*.271,.096);
    end.box(ivory,.034,.559,.036,t*.496+j*.337,.472,.097);
  }
  end.box(cherry,.973,2.55,.113,t*.498,1.275,.01);
  end.box(0xc5c5b8,.702,1.54,.061,t*.498,1.557,.081);
  end.box(brass,.84,.055,.103,t*.498,.93,.116);
  end.box(ivory,.173,2.667,.173,t*1.097,1.33,.043);
  end.box(ivory,1.34,.153,.169,t*.636,2.63,.059);
}
function blanton(k){
  const {H,part,i,box,sign,hall}=k;
  const D=hall.depth;
  const names=['Blanton Ground Hall','Blanton Lobby','Blanton Overlook','Blanton Advising'];
  k.zone(names[i],0,0,20.8,2*D);
  for(const s of sides){
    const a=s<0?0:pi;
    const end=part(0,D*s,a);
    if(i===(s<0?0:1))exit(end,20.8,s>0?'Boulevard':'West');
    else wall(end,20.8);
    for(const t of sides){
      for(const x of [3.54,7.08])windowBay(end.part(t*x,0));
      wall(part(t*10.4,s*(D+11.46)/2,-t*pi/2),D-11.46);
      const q=part(t*6.38,s*14.68,a);
      q.box(i===2?0x7d3230:0x6f737f,6,.012,7.34,0,.004,0);
      if(i===1||i===0){
        for(const l of sides){
          lounge(q.part(l*1.527,0,-l*pi/2),0x454256);
          lounge(q.part(l*1.527,1.32,-l*pi/2),0x454256);
        }
        desk(q.part(0,.65),.778,1.944);
      }else meeting(q,3.46);
      lamp(q,.51);
      plant(part(t*9.242,s*18.704),1.51);
      const bay=part(t*4.108,s*8.856,a-t*s*.24);
      if(i===1)blantonReturn(k,t,s);
      else if(i===2){
        arch(bay,1.569,ivory);
        for(const q of sides)wainscot(bay.part(q*2.11,0),.761);
        wainscot(part(t*1.932,s*12.556,pi/2),6.343);
      }
      else screen(bay,s>0?'S M U    /    B L A N T O N':'STUDENT  SERVICES',1.87,3.12);
      plant(part(t*(i===1?5.44:6.178),s*(i===1?7.768:8.086)),1.53);
    }
    for(const d of [10.96,14.93,18.45])lamp(part(0,s*d));
    if(i===2){
      const entry=part(0,s*19.985,a);
      for(const t of sides){
        entry.box(cherry,1,.02+2.55,.111,t*.514,1.289,0);
        entry.box(0xc5beb2,.729,1.64,.058,t*.514,1.487,.079);
        entry.box(brass,.742,.084,.064,t*.514,1.014,.136);
      }
    }
    if(i===1){
      for(const t of sides){
        lounge(part(t*1.023,s*4.85,a-t*s*.153));
        lounge(part(t*2.29,s*4.31,-t*pi/2));
      }
      plant(part(3.672,s*5.23));
      if(s<0)part(1.023,s*4.85,a-s*.153).seat('lounge');
    }
    if(i===2){
      for(const t of sides){
        const pair=part(t*4.03,s*2.88,-t*pi/2);
        for(const u of sides)chair(pair.part(u*.359,0),0x364058,true);
        pair.block(1.293,.516,0,0,true);
      }
      for(const x of [-8.29,8.29])for(const m of [-1,1])chair(part(x,s*3.92+m*.41,-Math.sign(x)*pi/2));
    }
  }
  if(i===1||i===2){
    for(const t of sides){
      const side=part(t*4.48,0,-t*pi/2);
      if(t<0){
        wainscot(side,8.44);
        for(const d of sides)sconce(side.part(d*2.44,0));
      }
      else{
        for(const s of sides){
          const jamb=side.part(2.985*s,0);
          wainscot(jamb,2.49);
          sconce(jamb);
        }
        arch(side,1.57,ivory);
      }
    }
    galleryLight(k);
    oval(k,3.82,4.984,H-.09,.211,.209,ivory);
    oval(k,3.678,4.81,H-.032,.098,.072,light);

    if(i===1){
      oval(k,2.778,3.598,H-.132,.168,.531,plaster);
      oval(k,2.718,3.542,H-.416,.174,.076,ivory);
      oval(k,2.725,3.565,H-.141,.104,.072,ivory);
      for(const s of sides)lounge(part(3.784,s*1.23,-pi/2));
      sideTable(part(3.792,2.218));
    }else{
      oval(k,2.789,3.618,1.064,.103,.081,cherry,true);
      const furniture=part(0,6.244,pi/2);
      furniture.box(0x671f2a,3.97,.02,3.03,0,.011,0);
      for(const s of sides){
        furniture.box(0xd8b56a,3.84,.012,.092,0,.026,s*1.39);
        furniture.box(0xd8b56a,.092,.012,2.839,s*1.858,.026,0);
      }

      meeting(furniture,3.34,0x4e2a20);
      centerpiece(furniture);
      chandelier(k);
      for(const s of sides)lamp(part(0,-6.098*s),.443);
    }
  }else{
    for(const s of sides)meeting(part(4.642,s*3.82),4.124);
    for(const z of [-6,-2,2,6])lamp(part(0,z));
  }
  for(const t of sides){
    const wingFrame=part(t*10.4,0,-t*pi/2);
    const title=B[i][t<0?0:1][0];
    passage(wingFrame,22.92,title,3.24);
    sign(t<0?'STAIRS':'S M U',t*5.65,2.48,6.13,1.655,.249,0,'#42211e');
    box(ivory,1.852,.36,.067,t*5.65,2.48,6.065);
    for(const q of sides)box(brass,.025,H-2.56,.025,t*5.65+q*.702,(H+2.56)/2,6.06);
    k.section(t,()=>wing(wingFrame,t));
  }
}
function caruth(k){
  const {part,i,box,sign,hall,H}=k,D=hall.depth;
  k.zone(['Caruth Heritage Lounge','Caruth Lobby','Operations Research','Computer Science'][i],0,0,33,D*2);
  const front=part(0,D,pi),back=part(0,-D);
  if(i===1)exit(front,33.08,'Dyer');
  else wall(front,33.08);
  if(i===1)exit(back,15,'Terrace');
  else if(!i)for(const s of sides)exit(back.part(1.195*s,0),2.39,'Hillcrest');
  else wall(back,15);
  if(!i)for(const s of sides)wall(back.part(s*4.945,0),5.11);
  for(const s of sides){
    for(const j of [1.92,5.287,8.794,12.327,15.838]){
      const pier=front.part(s*j,0);
      pier.box(stone,.31,H,.198,0,H/2,.142);
      pier.box(ivory,.446,.234,.316,0,H-.212,.147);
      pier.box(ivory,.391,.289,.302,0,.145,.145);
      if(j===5.287||j===12.327)sconce(pier.part(0,.122));
    }
  }
  for(const s of sides){
    for(let j=1;j<=4;j++)windowBay(front.part(s*j*3.512,0));
    windowBay(back.part(4.781*s,0));
    const L=7.5+10.55/Math.SQRT2;
    const wingFrame=part(s*L,-D+10.55/Math.SQRT2,-s*pi/4);
    const cap=part(s*(16.54+22.42)/2,7.446,s*pi/4);
    wall(cap,8.52);
    const name=C[i][s<0?0:1][0];
    passage(wingFrame,21.1,name,i?3.28:4.68);
    k.section(s,()=>wing(wingFrame,s));
    const table=part(s*11.82,6.074,s*.31);
    table.box(0x4d5c6a,7.12,.021,4.974,0,.006,0);
    if(i>1)meeting(table,4.013,oak);
    else{
      for(const t of sides){
        lounge(table.part(t*1.75,0,-t*pi/2),blue);
        lounge(table.part(t*.761,1.365,pi),wine);
      }
      desk(table,1.836,.69);
      table.part(.761,1.365,pi).seat('lounge');
    }
    lamp(table,.427);
    plant(part(s*14.783,8.7),1.44);
    for(const j of [-1,0,1]){
      lamp(part(s*2.88,j*6.855),.347);
      lamp(part(s*7.74,j*6.855),.281);
    }
  }
  // The salvaged east door surround and brick feature wall reported
  // at the dedication belong to the first-floor student lounge.
  const panel=part(4.363,.248,-pi/2);
  if(!i){
    for(const t of sides){
      const side=panel.part(t*2.859,0);
      panel.box(stone,.25,H,.458,t*4.576,H/2,0);
      panel.box(ivory,.36,.212,.58,t*4.576,H-.148,0);
      side.box(0xd7bda8,3.42,H,.283,0,H/2,0);
      side.block(3.42,.29,0,0);
      for(let j=0;j<32;j++)for(let n=0;n<11;n++){
        const x=(n-5)*.309+(j%2?.061:-.061);
        side.box([0x834130,0x97553c,0x984f40,0x783a2a][(j*j+3*n+j*n)%4],.299,H/32-.012,.32,x,(j+.5)*H/32,0);
      }
      panel.box(stone,.392,3.29,.567,t*1.28,1.64,0);
      panel.box(ivory,.526,.244,.643,t*1.28,3.078,0);
    }
    for(const s of sides){
      panel.box(stone,3.399,.223,.477,s*2.882,.113,0);
      panel.box(stone,3.429,.223,.498,s*2.889,H-.115,0);
      panel.box(ivory,3.456,.069,.539,s*2.88,H-.257,0);
      sconce(panel.part(s*2.72,.086));
    }
    panel.box(stone,3.25,.62,.61,0,3.514,0);
    panel.box(ivory,3.57,.14,.716,0,3.861,0);
    panel.sign('C A R U T H    H A L L',0,3.511,.316,2.726,.318,0,'#735944');
    for(const s of sides){
      lounge(part(7.537,s*2.761,-pi/2),wine);
      const bench=panel.part(s*2.98,.862);
      bench.box(cherry,2.247,.119,.572,0,.398,0);
      bench.box(blue,2.17,.082,.551,0,.488,0);
      for(const t of sides)bench.box(stone,.174,.362,.493,t*.821,.186,0);
      bench.block(2.25,.58,0,0,true);
    }
  }else{
    engineering(panel.part(0,-.287,pi));
    panel.box(oak,6.754,H,.274,0,H/2,0);
    panel.block(6.74,.28,0,0);
    for(let j=-8;j<=8;j++)panel.box(cherry,.02,H,.314,j*.397,H/2,0);
    screen(panel.part(0,.196),['','L Y L E   /   ENGINEERING','OPERATIONS RESEARCH','COMPUTER SCIENCE'][i],2.386,4.715);
    desk(panel.part(0,1.667),4.025,.964);
    // Low return, brass reveal and a visitor writing ledge.
    panel.box(0x3a322c,3.98,.096,.908,0,.054,1.672);
    panel.box(brass,3.98,.029,.925,0,.692,1.677);
    panel.box(0x47362c,3.991,.26,.154,0,.852,2.037);
    panel.box(0xe2d9c6,4.109,.06,.414,0,1.013,2.042);
    panel.sign(i===1?'LYLE   /   INFORMATION':i===2?'OPERATIONS RESEARCH':'COMPUTER SCIENCE',0,.463,2.121,2.523,.245,0,'#283746');
    for(const s of sides)panel.box(0x735539,.139,.716,.981,s*1.957,.36,1.671);
    const leaflets=panel.part(-1.36,1.998);
    for(let j=0;j<3;j++){
      leaflets.box(j===1?blue:wine,.146,.216,.025,j*.169,1.165,0);
      leaflets.box(ivory,.115,.031,.012,j*.169,1.23,.013);
    }
    leaflets.box(steel,.529,.074,.114,.17,1.079,0);
    panel.box(oak,3.968,.67,.877,0,.38,1.67);
    laptop(panel.part(.83,1.65,pi));
    plant(panel.part(-2.617,1.489),1.33);
    meeting(part(8.82,-.33,pi/2),3.65,oak);
  }
}
export function buildLevel(scene,hall,i){
  const H=(hall.levels[i+1]??(hall.levels[i]+4.24))-hall.levels[i]-.203;
  const k=roomKit(scene,hall,i,H);
  slab(k,0,false);slab(k,H,true);
  k.section(0,()=>stairs(k.part(flightX,0)));
  if(hall.blanton)blanton(k);
  else caruth(k);
  return k.finish();
}
