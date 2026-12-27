import * as T from 'three';
import { board,bar } from './furniture.js';
import { sides,pi,plaster,ivory,oak,cherry,steel,brass,ink,blue,wine,light } from './eastRoomsKit.js';

export function plant({box,add,block},size=1){
  block(.5,.5,0,0,true);
  add(0x776045,new T.CylinderGeometry(.29,.18,.47,12).translate(0,.235,0));
  add(0x392f23,new T.CylinderGeometry(.265,.265,.01,12).translate(0,.474,0));
  for(let i=0;i<21;i++){
    const len=(1.3-.031*i)*size,theta=i*2.4;
    const geo=new T.PlaneGeometry(.13,len,1,5),p=geo.attributes.position;
    for(let j=0;j<p.count;j++){
      const f=Math.max(0,p.getY(j)/len+.5);
      p.setXYZ(j,p.getX(j)*Math.sin(pi*f),.46+len*f-.37*f**4,.07+(.18+i*.018)*f**1.7);
    }
    geo.computeVertexNormals();
    add([0x3c621d,0x567735,0x6f8829][i%3],geo.rotateY(theta));
  }
}
export function lounge({box,add,block},c=0x5a5053){
  block(.96,.91,0,0,true);
  for(const s of sides)for(const t of sides)box(cherry,.074,.18,.074,.39*s,.09,.35*t);
  add(c,board(.87,.27,.8,.09).translate(0,.272,0));
  add(c,board(.72,.16,.67,.07).translate(0,.468,.094));
  add(c,board(.81,.74,.25,.11).rotateX(-.121).translate(0,.62,-.32));
  for(const s of sides)add(c,board(.155,.474,.82,.073).translate(.425*s,.456,.015));
}
export function chair({box},c=blue,arm=false){
  for(const s of sides)for(const t of sides)box(steel,.033,.45,.033,s*.191,.23,t*.179);
  box(c,.473,.075,.458,0,.46,0);
  if(arm){
    for(const side of sides){
      box(cherry,.052,.537,.049,side*.196,.704,-.199);
      box(cherry,.05,.22,.047,side*.196,.567,.169);
      box(cherry,.06,.048,.419,side*.196,.676,0);
    }
    box(cherry,.476,.145,.056,0,.921,-.204);
  }else box(c,.463,.369,.062,0,.72,-.204);
  for(const s of sides)box(steel,.03,.314,.035,s*.174,.604,-.17);
}
export function desk({box,block},w,d,wood=oak){
  block(w,d,0,0,true);
  box(wood,w,.064,d,0,.746,0);
  for(const s of sides)for(const t of sides)box(steel,.056,.72,.056,s*(w/2-.113),.36,t*(d/2-.115));
  box(steel,w-.174,.091,.065,0,.653,0);
}
export function laptop({box,add},y=.78){
  box(0xaaa9a8,.394,.02,.274,0,y,0);
  box(ink,.35,.014,.146,0,y+.012,-.036);
  box(steel,.38,.241,.02,0,y+.126,-.134);
  box(0x4469a7,.355,.21,.01,0,y+.133,-.12);
  for(let i=0;i<6;i++)box(ivory,.22-.022*(i%3),.009,.009,-.041,y+.194-.02*i,-.112);
}
export function meeting(k,w=4.2,c=cherry){
  desk(k,w,1.23,c);
  const n=Math.floor(w/.917);
  for(let j=0;j<n;j++)for(const s of sides){
    const x=(j-(n-1)/2)*.92;
    chair(k.part(x,s*.889,s<0?0:pi),0x5d2528,true);
    if(j===1&&s===1){
      laptop(k.part(x,s*.31));
      k.part(x,s*.89,pi).seat('study');
    }
    else k.box(ivory,.22,.012,.287,x,.788,s*.391);
  }
  k.block(w,2.12,0,0,true);
  k.add(brass,new T.CylinderGeometry(.104,.081,.165,10).translate(0,.864,0));
  for(let i=0;i<10;i++)k.add(0x4e7028,new T.SphereGeometry(.065,5,4).scale(1,2.6,1).rotateZ(.6).translate(-.08,1.05,0).rotateY(2.4*i));
}
export function books({box,block},w=2.72){
  block(w,.42,0,0);
  box(0x451d13,w,2.53,.12,0,1.27,-.139);
  for(let j=0;j<6;j++){
    const y=.115+j*.406;
    box(cherry,w,.049,.47,0,y,0);
    for(let a=0;a<3;a++){
      const x=(a-1)*w*.32;
      if((a+j)%3===0){
        box(brass,.228,.185,.134,x,y+.12,.012);
        box(0xffebbc,.166,.129,.014,x,y+.134,.084);
      }else for(let i=0;i<5;i++){
        const h=.2+.024*((i+j+a)%5);
        box([blue,wine,oak,ivory,steel][(i+j)%5],.061,h,.216,x+.071*(i-2),y+.025+h/2,0);
      }
    }
  }
  for(let i=-3;i<=3;i++){
    box(cherry,.054,2.49,.49,i*w/6,1.26,0);
    if(i%2)box(brass,.023,.159,.038,i*w/6,1.19,.263);
  }
  for(const y of [.094,.887,2.06,2.48])box(cherry,w+.081,.085,.52,0,y,0);
  box(light,w-.124,.021,.298,0,2.424,.012);
}
export function screen({box,sign},title,y=1.85,w=4){
  box(ink,w,w*.5,.098,0,y,0);
  box(blue,w*.97,w*.473,.026,0,y,.055);
  box(wine,w*.97,w*.051,.025,0,y-w*.19,.071);
  sign(title,0,y+.04,.081,w*.86,w*.12,0,'#163456');
  for(let j=0;j<7;j++)box(0x639cca,w*.008,w*(.103-.008*j),.01,-.436*w+.016*w*j,y+.149*w,.079);
}
export function machine({box,block},x,y=0){
  box(ink,.64,.063,.567,x,y+.035,0);
  box(steel,.674,.107,.62,x,y+.67,0);
  for(const s of sides)for(const t of sides)box(steel,.039,.63,.039,x+s*.294,y+.332,.265*t);
  box(0x707781,.55,.047,.53,x,y+.19,0);
  box(0x393d40,.583,.55,.032,x,y+.324,-.257);
  box(0xe7a035,.156,.13,.144,x,y+.274,0);
  box(ink,.094,.24,.095,x,y+.498,0);
  box(0x6ba6e9,.135,.058,.012,x+.189,y+.665,.312);
}
function printerBank(k){
  desk(k,4.24,.96,0xb1b7b6);
  for(let j=-2;j<=2;j++)machine(k,j*.786,.78);
}
function teach(k,w,d,type){
  const lecture=type==='lecture',count=lecture?6:3;
  if(!lecture)k.box(oak,3.87,k.H,.097,0,k.H/2,-d/2+.461);
  screen(k.part(0,-d/2+(lecture ? .18 : .58)),lecture?'VESTER HUGHES  /  LYLE':'S M U',1.98,lecture?6.174:3.41);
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
        chair(row.part(x,.456,pi),steel);
        if((j+m+side+3)%6===0){
          laptop(row.part(x,0));
          row.part(x,.456,pi).seat('study');
        }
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
      chair(row.part(a*span*.31,.524,pi),lecture?wine:steel);
      if((a+j+3*s)%4===0){
        laptop(row.part(a*span*.31,0));
        row.part(a*span*.31,.524,pi).seat('study');
      }
    }
  }
}
export function furnish(k,w,d,type,name){
  const {part,box}=k;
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
  if(type==='lecture'||type==='class'||type==='reservable')return teach(k,w,d,type);
  if(type==='maker'){
    for(const s of sides){
      printerBank(part(s*2.32,-d/2+.74));
      for(let j=0;j<2;j++){
        const work=part(s*2.44,j*3.23-.34);
        desk(work,3.2,1.46,ivory);
        work.box(blue,.91,.452,.91,-.68,.39,0);
        work.box(0x8baab9,.85,.038,1,-.63,.79,.04);
        if(j===0&&s<0){
          work.box(ivory,.693,.099,.327,-.67,.827,.07);
          work.box(ivory,.204,.459,.266,-.462,1.04,.07);
          work.box(ivory,.625,.185,.234,-.682,1.216,.07);
          work.box(steel,.026,.283,.027,-.915,1.018,.07);
          work.box(wine,.112,.079,.059,-.477,1.229,.183);
        }else for(let q=0;q<4;q++)work.box([wine,blue,oak,ink][q],.18,.102+.063*q,.177,-.86+q*.2,.846+.032*q,.064);
        laptop(work.part(.79,.21));
        if(j||s>0)work.part(.76,.93,pi).seat('study');
        for(const t of sides)chair(work.part(.76,t*.93,t<0?0:pi),j?blue:0xc85726);
      }
    }
    return;
  }
  if(type==='lab'){
    for(let j=-1;j<=1;j++)for(const s of sides){
      const a=part(s*w*.248,j*1.95);
      desk(a,w*.323,.889,0xb8bdc0);
      for(const t of sides){
        const x=t*w*.077;
        a.box(ink,.138,.41,.087,x,.976,-.17);
        a.box(ink,.684,.43,.057,x,1.21,-.17);
        a.box(0x355379,.65,.38,.011,x,1.21,-.136);
        a.box(ink,.38,.024,.134,x,.79,.11);
        chair(a.part(x,.719,pi));
      }
      a.block(w*.323,1.44,0,.251,true);
    }
    return;
  }
  const home=part(0,-d*.13);
  if(type==='office'){
    desk(home,2.46,1.04);
    laptop(home.part(.462,.08,pi));
    chair(home.part(.28,-.84),steel);
    home.part(.28,-.84).seat('study');
    for(const s of sides)lounge(home.part(s*.73,1.5,pi),blue);
    books(part(0,-d/2+.39));
  }else{
    meeting(home,w*.56,type==='studio'?oak:cherry);
    box(oak,3.96,k.H,.097,0,k.H/2,-d/2+.461);
    screen(part(0,-d/2+.58),name.toUpperCase(),1.84,3.66);
  }
  plant(part(w/2-.82,-d/2+.907));
}
