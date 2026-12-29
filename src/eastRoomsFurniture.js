import * as T from 'three';
import { bar } from './furniture.js';
import { sides,pi,plaster,ivory,oak,cherry,steel,brass,ink,blue,wine,light } from './eastRoomsKit.js';

// Shape the upholstery once. The separate faces share edge normals so a
// small number of triangles still give a continuous rounded highlight.
function cushion(w,h,d,r,crown=0){
  const g=new T.BoxGeometry(2,2,2,crown?4:3,3,3);
  const {position:p,normal:n}=g.attributes;
  const q=new T.Vector3(),edge=q.clone();
  for(let i=0;i<p.count;i++){
    q.fromBufferAttribute(p,i);
    edge.copy(q).multiplyScalar(3).clampScalar(-1,1);
    q.set(Math.trunc(q.x),Math.trunc(q.y),Math.trunc(q.z)).normalize();
    n.setXYZ(i,q.x,q.y,q.z);
    const x=edge.x*(w/2-r)+r*q.x;
    const y=edge.y*(h/2-r)+r*q.y-crown*(x*2/w)**2*Math.max(0,edge.y);
    p.setXYZ(i,x,y,edge.z*(d/2-r)+r*q.z);
  }
  return g;
}
const sofaBase=cushion(.94,.31,.82,.056).translate(0,.226,0),
  pillow=cushion(.728,.151,.68,.061).translate(0,.444,.089),
  back=cushion(.89,.866,.268,.113,.124).rotateX(-.155).translate(0,.563,-.307),
  roll=cushion(.18,.164,.88,.078).translate(0,.578,-.003),
  pad=cushion(.475,.077,.483,.033).translate(0,.464,0);
const walnut=0x49241d,leather=0x47434c,aluminum=0xaeb7be,maple=0xd5ae77;

export function plant({add,block,seed=0},size=1){
  block(.5,.5,0,0,true);
  add([0x765d43,0x735039,0x806746][seed%3],new T.CylinderGeometry(.29,.18,.47,12).translate(0,.235,0));
  add(0x392f23,new T.CylinderGeometry(.265,.265,.01,12).translate(0,.474,0));
  add(brass,new T.CylinderGeometry(.295,.289,.046,12,1,true).translate(0,.448,0));
  for(let i=0;i<20;i++){
    const len=(1.39-.04*i)*size,theta=i*2.4+seed;
    const geo=new T.PlaneGeometry(.12,len,1,5),p=geo.attributes.position;
    for(let j=0;j<p.count;j++){
      const f=Math.max(0,p.getY(j)/len+.5),x=p.getX(j);
      p.setXYZ(j,x*Math.sin(pi*f),.46+len*f-(.29+.019*i)*f**4,.057+(.18+i*.018)*f**1.7);
    }
    geo.computeVertexNormals();
    add([0x365428,0x516c32,0x748638][(seed+i)%3],geo.rotateY(theta));
  }
}
// A continuous cord follows the crown down the outside of the seat back.
const piping=new T.TubeGeometry(new T.CatmullRomCurve3([
  [-.413,.23],[-.416,.744],[-.359,.846],[0,.956],[.359,.846],[.416,.744],[.413,.23]
].map(([x,y])=>new T.Vector3(x,y,-.435-.155*(y-.563)))),18,.007,4);
export function lounge({box,add,block},c=leather){
  block(.99,.93,0,0,true);
  for(const s of sides)for(const t of sides)box(walnut,.076,.084,.076,.396*s,.043,.343*t);
  add(c,sofaBase.clone());
  add(c,pillow.clone());
  add(c,back.clone());
  add(0x39323b,piping.clone());
  for(const s of sides){
    box(c,.121,.421,.778,.411*s,.298,.002);
    add(c,roll.clone().translate(s*.426,0,0));
  }
}
// One gently bowed shell for all stackable classroom chairs.
const shell=new T.BoxGeometry(.468,.305,.046,2,1,1);
const shellPos=shell.attributes.position;
for(let j=0;j<shellPos.count;j++){
  const x=shellPos.getX(j),y=shellPos.getY(j);
  shellPos.setXYZ(j,x,.761+y-x*x*.28,shellPos.getZ(j)-.22-y*.145+x*x*.76);
}
shell.computeVertexNormals();
const crest=cushion(.492,.105,.059,.016,.017).translate(0,.912,-.225);
const armrest=cushion(.048,.046,.447,.017).rotateX(.053).translate(0,.683,-.014);
const spindle=new T.CylinderGeometry(.025,.015,.67,6).translate(0,.341,.174);
export function chair({box,add},c=blue,arm=false){
  for(const s of sides){
    if(arm){
      add(walnut,spindle.clone().translate(s*.203,0,0));
      add(walnut,armrest.clone().translate(s*.202,0,0));
      add(walnut,bar([s*.2,.015,-.222],[s*.2,.446,-.174],.022,5));
      add(walnut,bar([s*.2,.435,-.174],[s*.2,.932,-.224],.024,5));
    }else{
      box(steel,.027,.45,.038,s*.202,.231,.177);
      box(steel,.03,.834,.036,s*.202,.422,-.188);
    }
  }
  if(arm){
    box(walnut,.46,.05,.462,0,.399,0);
    add(walnut,crest.clone());
    for(const s of sides)add(walnut,bar([s*.067,.509,-.181],[s*.105,.905,-.22],.023,5));
    add(c,pad.clone());
  }else{
    box(c,.466,.063,.446,0,.46,0);
    add(c,shell.clone());
  }
}
export function desk({box,block},w,d,wood=oak){
  block(w,d,0,0,true);
  box(wood,w,.058,d,0,.749,0);
  for(const s of sides)for(const t of sides)box(steel,.046,.72,.046,s*(w/2-.104),.36,t*(d/2-.103));
  box(steel,w-.174,.079,.062,0,.681,0);
}
export function laptop({box,seed=0},y=.78){
  box(aluminum,.382,.016,.268,0,y+.006,0);
  box(ink,.35,.009,.14,0,y+.015,-.036);
  box(steel,.38,.241,.019,0,y+.126,-.134);
  box([0x38526f,0x264458,0x394459][seed%3],.355,.21,.009,0,y+.133,-.12);
  box(0x6c8194,.043,.207,.005,-.153,y+.133,-.113);
  for(let i=0;i<4;i++)box(i===1?0x6cd1c2:ivory,.205-.027*((i+seed)%4),.007,.005,-.013,y+.194-.021*i,-.112);
}
function folio({box},c=wine,y=.778){
  box(c,.271,.021,.324,0,y+.012,0);
  box(ivory,.226,.009,.281,.011,y+.026,.004);
  box(steel,.012,.012,.162,-.09,y+.036,.026);
}
export function meeting(k,w=4.2,c=cherry){
  const formal=c===0x4e2a20,wood=formal?walnut:c,n=Math.floor(w/.917);
  k.block(w,2.19,0,0,true);
  k.box(wood,w,.056,1.23,0,.75,0);
  k.box(wood,w-.142,.094,1.095,0,.678,0);
  for(const s of sides)for(const t of sides)k.box(wood,.079,.655,.079,s*(w/2-.143),.33,t*.5);
  for(let j=0;j<n;j++)for(const s of sides){
    const x=(j-(n-1)/2)*.92;
    chair(k.part(x,s*.904,s<0?0:pi),formal?0x88464b:0x732f36,true);
    if(formal)continue;
    if(j===1&&s===1){
      laptop(k.part(x,s*.31));
      k.part(x,s*.904,pi).seat('study');
    }else if((j+s+(k.seed||0))%3===0)folio(k.part(x,s*.375,s*.121),blue);
  }
}
export function books({box,block,seed=0},w=2.72){
  block(w,.49,0,0);
  const caseWood=0x692d21;
  box(0x45201c,w,2.53,.076,0,1.27,-.193);
  for(let j=0;j<6;j++){
    const y=.104+j*.398;
    box(caseWood,w,.042,.458,0,y,0);
    // Leave gaps in the display cases. Some bays hold an award or a
    // horizontal stack in place of the upright volumes.
    for(let a=0;a<6;a++){
      const x=(a-2.5)*w/6,m=(seed+17*j+13*a+a*j)%11;
      if(m<5 || j===5)continue;
      if(m===5){
        box(brass,.226,.19,.066,x,y+.116,.038);
        box(0xe7d5ab,.167,.131,.013,x,y+.126,.078);
      }else if(m===6){
        for(let i=0;i<3;i++)box([wine,plaster,blue][i],.271,.06,.214,x+i*.009,y+.052+i*.061,.03);
      }else for(let i=0;i<m-5;i++){
        const h=.216+.019*((i+j*a+seed)%5);
        box([blue,wine,0xb7985f,ivory,steel,0x38534b][(i+j+m)%6],.062,h,.218,x+.064*(i-1.95),y+.021+h/2,.021);
      }
    }
  }
  for(let i=-3;i<=3;i++){
    box(caseWood,.056,2.49,.491,i*w/6,1.26,0);
    if(i%2)for(const s of sides)box(brass,.017,.165,.031,i*w/6+s*.042,1.18,.267);
  }
  for(const y of [.072,.886,2.084,2.48])box(caseWood,w+.061,.064,.522,0,y,0);
  for(const t of sides)box(caseWood,.038,2.421,.047,t*(w/2-.068),1.27,.237);
  box(light,w-.127,.018,.268,0,2.436,.031);
}
export function screen({box,panel},title,y=1.85,w=4){
  box(ink,w,w*.5,.098,0,y,0);
  panel(title,w*.972,w*.473,y,.052);
}
const orange=0xe47629,cyan=0x338c97;
function spool({add},c,x,y,z){
  add(c,new T.CylinderGeometry(.096,.096,.197,12).rotateX(pi/2).translate(x,y,z));
  for(const s of sides)add(ink,new T.CylinderGeometry(.117,.117,.018,12).rotateX(pi/2).translate(x,y,z+s*.099));
}
function machine(k,x,y,id){
  const {box,add}=k;
  const c=[orange,cyan,0xd9b647,blue,0x9a4349][id%5];
  const frame=id<4?ink:plaster;
  box(frame,.661,.092,.59,x,y+.046,0);
  box(frame,.674,.107,.62,x,y+.67,0);
  for(const s of sides)for(const t of sides)box(frame,.043,.63,.043,x+s*.294,y+.332,.265*t);
  box(0x707781,.533,.033,.497,x,y+.158,0);
  box(steel,.584,.522,.032,x,y+.343,-.257);
  box(light,.493,.014,.034,x,y+.613,.131);
  // A print in progress, with the carriage at the height of the last layer.
  const h=.107+.035*(id%4),carriage=y+.237+h;
  box(aluminum,.548,.041,.027,x,carriage,-.052);
  box(ink,.107,.097,.095,x,carriage,0);
  add(brass,new T.CylinderGeometry(.022,.006,.023,6).translate(x,carriage-.06,0));
  add(c,new T.CylinderGeometry(.045,.098,h,6+id).translate(x,y+.174+h/2,0));
  box(0x6ba6e9,.132,.057,.014,x+.189,y+.665,.312);
  if(id<4)spool(k,c,x-.166,y+.831,-.043);
}
function drawerUnit({box},w,c){
  box(steel,w,.642,.67,0,.374,0);
  for(let j=0;j<4;j++){
    box(c,w-.032,.146,.029,0,.136+j*.157,.343);
    box(aluminum,w-.109,.019,.038,0,.181+j*.157,.365);
  }
}
function sewing(k){
  const {box,add}=k;
  box(0xc48874,.587,.009,.832,-.138,.784,.082);
  box(plaster,.694,.071,.326,0,.827,.07);
  box(ivory,.204,.424,.267,.21,1.04,.07);
  box(ivory,.625,.185,.234,0,1.216,.07);
  box(ivory,.135,.108,.205,-.225,1.08,.071);
  box(steel,.012,.165,.018,-.218,.943,.077);
  box(aluminum,.062,.019,.069,-.218,.871,.092);
  box(wine,.113,.077,.014,.17,1.215,.192);
  add(plaster,new T.CylinderGeometry(.077,.077,.071,14).rotateZ(pi/2).translate(.327,1.214,.066));
  add(wine,new T.CylinderGeometry(.043,.043,.094,8).translate(.108,1.356,.068));
  for(let j=0;j<2;j++)add([0xba905b,wine][j],new T.CylinderGeometry(.092,.092,.81,10).rotateZ(pi/2).translate(.014,.873,-.531+j*.195));
}
function bridge({box,add}){
  box(steel,1.53,.049,.476,0,.81,0);
  for(const s of sides){
    const z=s*.18;
    box(orange,1.16,.027,.03,0,1.12,z);
    for(let i=0;i<8;i++){
      const x=(i-4)*.184;
      add(orange,bar([x,i%2?1.12:.839,z],[x+.184,i%2?.839:1.12,z],.014,5));
    }
  }
}
function electronics({box,add}){
  box(0x427b75,.892,.013,.752,0,.785,.107);
  box(0xbec1bc,.548,.336,.341,0,.956,-.204);
  box(ink,.322,.247,.031,-.071,.966,-.031);
  box(0x174341,.284,.201,.008,-.071,.966,-.011);
  for(let i=0;i<8;i++){
    const x=i*.032-.198;
    add(0x85e7ca,bar([x,.96+.058*Math.sin(i*1.5),0],[x+.032,.96+.058*Math.sin((i+1)*1.5),0],.006,4));
  }
  for(let i=0;i<3;i++)add(steel,new T.CylinderGeometry(.029,.029,.043,8).rotateX(pi/2).translate(.184,.88+i*.085,-.017));
  box(0x123963,.312,.023,.207,.107,.804,.264);
  for(let i=0;i<4;i++)box(ink,.031,.037,.12,.016+.051*i,.831,.263);
}
function workshop(k,d){
  // Keep the equipment clear of the glazed store and its counter, and
  // preserve a sightline down the middle from the wide entry to the sign.
  for(const s of sides){
    const bank=k.part(s*3.731,s<0?-d/2+4.012:-d/2+1.61);
    desk(bank,4.67,1.054,aluminum);
    for(let j=-2;j<=2;j++)machine(bank,j*.879,.778,j+2+(s>0?5:0));
    for(const t of sides)drawerUnit(bank.part(t*1.519,.028),1.067,0x516675);
    bank.box(steel,2.192,.269,.059,0,2.1,0);
    bank.sign(s<0?'3D PRINTING':'PROTOTYPING',0,2.1,.042,2.156,.241,0,'#293b47');
    for(const t of sides)bank.box(steel,.021,k.H-2.21,.021,t*.895,(k.H+2.21)/2,0);
  }
  for(let j=0;j<4;j++){
    const s=j%2?1:-1,front=j>1;
    const work=k.part(s*2.966,front?2.677:-1.194);
    const {box,part}=work;
    desk(work,3.45,1.56,j===2?ivory:maple);
    drawerUnit(part(-1.06,.33),.973,j===2?aluminum:0x375a76);
    box(steel,3.378,.083,1.421,0,.675,0);
    // The benches share ceiling service drops, but each has a different job.
    work.add(steel,new T.CylinderGeometry(.138,.138,.114,10).rotateX(pi/2).translate(-1.356,k.H-.127,-.611));
    work.add(orange,new T.CylinderGeometry(.083,.083,.121,10).rotateX(pi/2).translate(-1.356,k.H-.127,-.611));
    box(steel,.014,k.H-1.87,.014,-1.356,(k.H+1.45)/2,-.611);
    box(orange,.1,.268,.108,-1.356,1.542,-.611);
    box(steel,.06,.161,.032,-1.356,1.531,-.555);
    if(j===0){
      electronics(part(-.67,.097));
      spool(work,orange,-1.317,.899,.376);
    }else if(j===1){
      for(let u=0;u<2;u++){
        const bins=part(-1.016+u*.758,.087);
        bins.box(steel,.744,.558,.37,0,1.059,0);
        for(let a=0;a<4;a++)for(let m=0;m<3;m++){
          bins.box(m===2?0x708b93:0x52616c,.162,.158,.036,a*.181-.27,.88+m*.179,.194);
          bins.box(ivory,.101,.04,.017,a*.181-.27,.893+m*.179,.218);
        }
      }
      for(let m=0;m<3;m++)spool(work,[orange,blue,0x638450][m],-1.129+.29*m,1.455,.065);
    }else if(j===2)sewing(part(.681,0));
    else bridge(part(-.665,.141,-.139));
    if(j!==2)laptop(part(.841,.346));
    else folio(part(-.72,.246,.176),blue);
    for(const t of sides)chair(part(.832,t*1.04,t<0?0:pi),front?blue:0xc85726);
    work.block(.569,2.573,.832,0,true);
    if(j===0||j===3)part(.832,1.04,pi).seat('study');
  }
}
// The doorway is always centred on +z. Keep a landing clear in front of
// it, even in the narrow admission suites. Side fixtures face into the room.
function bulletin(k,technical=false){
  const {box,seed}=k;
  // Freestanding boards clear the window sills in end rooms.
  k.block(2.47,.298,0,0);
  for(const side of sides){
    box(technical?aluminum:walnut,.047,1.06,.063,side*1.049,.542,0);
    box(steel,.051,.034,.431,side*1.049,.031,0);
  }
  box(technical?aluminum:walnut,2.47,1.28,.076,0,1.665,0);
  box(technical?0xe4ebe7:0xb38a5f,2.39,1.204,.015,0,1.665,.043);
  if(technical){
    box(aluminum,2.45,.032,.176,0,1.053,.027);
    for(let j=0;j<3;j++)box([wine,blue,ink][j],.13,.022,.019,-.735+j*.181,1.081,.079);
    for(let j=0;j<4;j++){
      const x=j*.555-.994;
      box(0xb9caca,.014,.926,.009,x,1.64,.054);
      box(0x4a6774,.265,.029,.008,x+.226,2.054,.056);
      for(let m=0;m<1+(seed+j)%4;m++)box([0xedd475,0x89b8bf,0xdb9a85][(j+m)%3],.143,.151,.008,x+.146+(m%2)*.173,1.87-.198*Math.floor(m/2),.056);
    }
  }else for(let j=0;j<6;j++){
    const x=j*.372-.936,y=1.741+.138*Math.sin(seed+j*2.2);
    box(j===3?0xb8d0cc:ivory,.324,.476,.009,x,y,.056);
    box([wine,blue,0x407869][(j+seed)%3],.287,.115,.008,x,y+.132,.063);
    box(steel,.205,.016,.008,x-.033,y+.028,.063);
    box(wine,.026,.028,.012,x,y+.233,.067);
  }
}
function carpet({box},w,d,c){
  box(c,w,.015,d,0,.016,0);
  for(const s of sides){
    box(0xb9a280,w-.215,.006,.033,0,.026,s*(d/2-.108));
    box(0xb9a280,.034,.006,d-.216,s*(w/2-.108),.026,0);
  }
}
function readingTable(k,c=walnut){
  k.block(1.46,1.46,0,0,true);
  k.add(c,new T.CylinderGeometry(.768,.762,.051,24).translate(0,.752,0));
  k.add(steel,new T.CylinderGeometry(.058,.075,.727,8).translate(0,.364,0));
  k.add(steel,new T.CylinderGeometry(.294,.393,.064,12).translate(0,.046,0));
  folio(k.part(.29,.061,-.28));
  for(const s of sides){
    const seat=k.part(0,s*1.061,s===1?pi:0);
    chair(seat,blue,true);
    seat.block(.528,.536,0,0,true);
  }
}
function resources(k,travel,archive){
  const {box,add,seed}=k;
  k.block(2.666,.635,0,0,true);
  box(0x392727,2.561,.764,.558,0,.403,0);
  box(walnut,2.627,.047,.605,0,.802,0);
  for(let j=-1;j<=1;j++)for(let m=0;m<2;m++){
    box(archive?0x7b817e:cherry,.831,.329,.037,.849*j,.243+m*.355,.282);
    box(brass,.264,.027,.055,.849*j,.326+m*.355,.329);
  }
  if(archive){
    box(plaster,.731,.408,.471,-.69,1.032,0);
    box(steel,.605,.128,.131,-.69,1.025,.176);
    box(ivory,.52,.017,.196,-.69,.971,.236);
    box(ink,.684,.053,.433,-.69,1.256,0);
  }else if(travel){
    // A globe with a tilted brass meridian.
    add(0x56828c,new T.SphereGeometry(.276,18,12).translate(-.746,1.239,0));
    add(brass,new T.TorusGeometry(.309,.011,5,24).rotateY(.41).translate(-.746,1.239,0));
    add(brass,bar([-.881,.936,0],[-.611,1.545,0],.012,6));
    add(walnut,new T.CylinderGeometry(.096,.183,.137,12).translate(-.746,.894,0));
  }else folio(k.part(-.653,0,.178),wine,.826);
  for(let j=0;j<7;j++){
    const x=.318+j*.11,h=.309+.04*(j%2);
    box([steel,wine,blue,0x537267][(seed+j)%4],.105,h,.241,x,.826+h/2,0);
    box(plaster,.075,.119,.008,x,1.03,.123);
  }
}
function welcome(k,w,d,name){
  const s=k.seed%2?1:-1,visit=name!=='Student Lounge';
  const q=k.part(-s*w*.085,-d*.091);
  carpet(q,4.257,3.57,visit?0x644046:0x385669);
  for(const a of sides)for(const b of sides){
    const seat=q.part(a*1.39,.673*b,-a*pi/2+a*b*.184);
    lounge(seat,a<0?leather:visit?0x65444a:blue);
    if(b===1&&a===s)seat.seat('lounge');
  }
  q.block(.814,1.61,0,0,true);
  q.box(walnut,.842,.078,1.631,0,.429,0);
  for(const t of sides)q.box(walnut,.713,.409,.07,0,.22,t*.633);
  folio(q.part(0,.315,.278),wine,.468);
  if(visit)resources(k.part(s*w*.209,-d/2+.784),false,false);
  else readingTable(k.part(s*w*.325,-.18));
  bulletin(k.part(-s*(w/2-.521),.688,s*pi/2));
  plant(k.part(-s*(w/2-.934),-d/2+1.15),1.35);
}
function office(k,w,d,name){
  const archive=/Records|Registrar|Financial/.test(name);
  const travel=/International|Abroad|Programs/.test(name);
  const advising=/Advising|Support|Success|Retention|Veterans/.test(name);
  const s=k.seed%2?1:-1,wood=k.hall.blanton?cherry:maple;
  const home=k.part(s*w*.139,archive?-.48:-.82,archive?0:s*.154);
  const wide=archive?3.421:2.54;
  desk(home,wide,.993,wood);
  home.box(wood,wide-.286,.519,.063,0,.441,.369);
  drawerUnit(home.part(-s*(wide/2-.52),0,pi),.627,archive?0x70767a:wood);
  laptop(home.part(.208,.017,pi));
  folio(home.part(-.52,.179,-.2),blue);
  chair(home.part(.162,-.813),steel);
  home.part(.162,-.813).seat('study');
  home.block(.62,.665,.162,-.813,true);
  if(archive){
    for(const t of sides)chair(home.part(t*.793,.826,pi),steel);
    home.block(2.278,.554,0,.826,true);
  }else for(const t of sides)lounge(home.part(t*.682,1.37,pi+t*.184),advising?blue:leather);
  if(advising&&!travel)books(k.part(s*w*.151,-d/2+.728));
  else resources(k.part(s*w*.147,-d/2+.764),travel,archive);
  if(archive)books(k.part(-s*(w/2-.76),-.94,s*pi/2));
  else if(w>8)readingTable(k.part(-s*w*.308,advising?-.658:.554),wood);
  else bulletin(k.part(-s*(w/2-.522),-.743,s*pi/2));
  plant(k.part(-s*(w/2-.913),-d/2+.97),travel?1.38:1.073);
}
function workstation(k,mode){
  const {box,seed}=k;
  box(ink,.251,.032,.217,0,.796,-.164);
  box(steel,.083,.334,.053,0,.961,-.176);
  box(ink,.682,.415,.046,0,1.219,-.17);
  box(mode?0x27394d:0x2b4144,.647,.362,.012,0,1.224,-.143);
  if(mode){
    for(let j=0;j<6;j++){
      const h=.054+.031*((j*j+seed*j+seed)%7);
      box(j===3?0xe7b65c:0x5bafbf,.055,h,.006,-.239+j*.09,1.098+h/2,-.135);
    }
  }else{
    box(0x617b84,.139,.342,.008,-.236,1.222,-.136);
    for(let j=0;j<5;j++)box(j%2?0xa1b395:0x7ea7b3,.191+.061*((j+seed)%4),.014,.006,.058,1.344-.041*j,-.136);
  }
  box(ink,.421,.022,.149,0,.791,.161);
  box(steel,.061,.037,.095,.291,.798,.157);
  chair(k.part(0,.712,pi+(seed%7-3)*.039),blue);
}
function laboratory(k,w,d,name){
  const rows=/Computing|Decision/.test(name),electronicsLab=/Systems|Research/.test(name);
  const analytics=/Data|Analytics|Decision/.test(name);
  for(const s of sides)for(let j=0;j<(rows?3:2);j++){
    const row=rows?k.part(s*w*.239,(j-1)*2.014):
      k.part(s*w*.269,(j-.5)*3.344,s*pi/2);
    desk(row,2.932,.926,electronicsLab?maple:0xb8bdc0);
    row.block(2.932,1.444,0,.258,true);
    workstation(row.part(-.703,0),analytics);
    if(electronicsLab){
      electronics(row.part(.627,-.055));
      chair(row.part(.627,.736,pi),steel);
    }else workstation(row.part(.704,0),analytics);
    if(j===1&&s<0)row.part(-.703,.712,pi).seat('study');
  }
  if(electronicsLab)resources(k.part(0,-d/2+.803),false,true);
  else bulletin(k.part(0,-d/2+.471),true);
}
function projects(k,w,d,name){
  const study=/Study|Planning/.test(name);
  const design=/Design|Capstone|Outreach|Team/.test(name);
  if(study){
    for(const s of sides)readingTable(k.part(s*2.217,s*.911));
    books(k.part(0,-d/2+.729),3.503);
  }else if(design){
    const axis=/Capstone|Senior/.test(name)?pi/2:0;
    for(const s of sides){
      const table=k.part(0,0,axis).part(0,s*1.788);
      desk(table,4.43,1.343,maple);
      if(s>0)bridge(table.part(.591,-.126));
      else electronics(table.part(-.737,0));
      laptop(table.part(-1.52,.308));
      for(const t of sides)for(const u of sides)chair(table.part(u*1.472,t*.929,t>0?pi:0),blue);
      table.block(4.43,2.324,0,0,true);
    }
  }else{
    const group=k.part(0,-.382,/Software|Graduate/.test(name)?pi/2:0);
    meeting(group,4.653,k.hall.blanton?cherry:oak);
    resources(k.part(0,-d/2+.819),false,false);
  }
  bulletin(k.part(w/2-.525,0,-pi/2),!study);
  plant(k.part(-w/2+.917,-d/2+.948));
}
function teach(k,w,d,type,name){
  const lecture=type==='lecture',count=lecture?6:3;
  if(!lecture)k.box(oak,3.87,k.H,.097,0,k.H/2,-d/2+.461);
  screen(k.part(0,-d/2+(lecture ? .18 : .58)),lecture?'VESTER HUGHES  /  LYLE':type==='reservable'?'B L A N T O N    /    '+name:name.toUpperCase(),1.98,lecture?6.174:3.41);
  const lect=k.part(-w*.235,-d/2+1.42);
  lect.box(oak,.79,1.09,.607,0,.545,0);
  lect.box(ink,.84,.077,.65,0,1.108,0);
  lect.block(.82,.65,0,0,true);
  laptop(lect.part(0,0,pi),1.16);
  if(type==='reservable'){
    // Six rows of three plus four. Leave the central aisle open from
    // the threshold all the way to the presentation area.
    for(let j=0;j<6;j++)for(const side of sides){
      const n=side<0?3:4,span=n*.588;
      const row=k.part(side*(.478+span/2),-d/2+2.69+j*1.047);
      desk(row,span,.436,0xcbbda8);
      row.block(span,.914,0,.239,true);
      for(let m=0;m<n;m++){
        const x=(m-(n-1)/2)*.588;
        chair(row.part(x,.456,pi+((row.seed+m)%3-1)*.051),steel);
        if((j+m+side+k.seed)%6===0){
          laptop(row.part(x,0));
          row.part(x,.456,pi).seat('study');
        }else if((j*5+k.seed+m)%7===1)folio(row.part(x,0,.1),wine);
      }
    }
    return;
  }
  for(let j=0;j<count;j++)for(const s of sides){
    const row=k.part(s*w*.241, -d*.5+2.93+j*(d-4.42)/(count-1));
    const span=w*.297;
    desk(row,span,.514,lecture?oak:0xc7b899);
    row.block(span,1.04,0,.258,true);
    for(let a=-1;a<=1;a++){
      chair(row.part(a*span*.31,.524,pi+.086*Math.sin(j*11+s*3+a)),lecture?wine:steel);
      if((a+j+3*s+k.seed)%4===0){
        laptop(row.part(a*span*.31,0));
        row.part(a*span*.31,.524,pi).seat('study');
      }else if((j*7+a+s+k.seed)%5===0){
        folio(row.part(a*span*.31,0,.17*s),blue);
        row.add(s>0?0x778d8e:0x943e2a,new T.CylinderGeometry(.043,.039,.197,10).translate(a*span*.31+.191,.878,-.109));
      }
    }
  }
}
export function furnish(k,w,d,type,name){
  const {part}=k;
  if(type==='service'){
    // Walk behind either end of the counter to reach the staff desks.
    const a=part(0,-1);
    a.block(6.52,.967,0,0);
    a.box(cherry,6.52,.971,.943,0,.489,0);
    a.box(ivory,6.63,.092,1.054,0,1.022,0);
    for(let j=-3;j<=3;j++)a.box(oak,.035,.873,.058,j*1.035,.51,.48);
    for(let j=-1;j<=1;j++){
      const deskX=2.114*j;
      a.box(steel,.127,.267,.074,deskX,1.183,-.14);
      a.box(ink,.689,.394,.069,deskX,1.408,-.14);
      a.box(oak,.084,1.53,.098,deskX+1.06,1.796,.447);
      chair(a.part(deskX,-.879),steel);
      a.sign(['REGISTRAR','MANE DESK','FINANCIAL SERVICES'][j+1],deskX,2.364,.443,1.952,.234,0,'#132a45');
    }
    a.box(oak,6.51,.084,.136,0,2.578,.447);
    a.box(oak,.084,1.53,.098,-3.174,1.796,.447);
    for(const t of sides){
      books(part(t*2.46,-d/2+.353));
      lounge(part(t*3.814,2.324,-t*pi/2),blue);
    }
    return;
  }
  if(type==='lecture'||type==='class'||type==='reservable')return teach(k,w,d,type,name);
  if(type==='maker')return workshop(k,d);
  if(type==='lab')return laboratory(k,w,d,name);
  if(/Visits|Lounge|Welcome|Briefing|Orientation/.test(name))return welcome(k,w,d,name);
  if(type==='studio'||/Planning|Outreach/.test(name))return projects(k,w,d,name);
  office(k,w,d,name);
}
