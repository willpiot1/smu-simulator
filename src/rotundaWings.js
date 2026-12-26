import * as T from 'three';
import { stage,apron,top,studyBays,ground,seats,columns,groundRooms,groundWalls,groundFurniture } from './rotundaPlan.js';
import { box as block } from './classical.js';
import { kit,roomLight,both,pi,lamp } from './hallKit.js';


const cream=0xefe6d5,stone=0xd5c4ab,oak=0x74452a,walnut=0x5c321f,bronze=0xad8253;
const black=0x262329,red=0x873831,ink=0x293a45,green=0x31544a;

// Cushioned theatre seats. A single shared back, cushion, frame and arm
// are repeated in two banks. The cushions fold up to open each row.
function seating(root,material){
  const {box,add,batch}=kit(root,0,'McCord seat template',material);
  function pad(c,w,h,d,r,x,y,angle){
    // A rounded silhouette and two bevel rings keep the headrest smooth
    // without spending triangles on the hidden faces between cushions.
    const shape=new T.Shape();
    const a=d/2-r,b=h/2-r;
    shape.moveTo(-a,-h/2);
    for(let i=0;i<4;i++)shape.absarc(i<2?a:-a,i%3?b:-b,r,(i-1)*pi/2,i*pi/2);
    const g=new T.ExtrudeGeometry(shape,{depth:w-.03,curveSegments:2,
      bevelSize:.012,bevelThickness:.015,bevelSegments:1});
    add(c,g.translate(0,0,-(w-.03)/2).rotateY(pi/2).rotateZ(angle).translate(x,y,0));
  }
  pad(black,.112,.847,.601,.054,0,.65,.103);
  pad(red,.112,.75,.54,.054,.062,.682,.103);
  pad(0x812d28,.125,.385,.524,.052,.184,.504,-.18);
  box(black,.18,.432,.069,0,.216,0);
  box(black,.286,.045,.154,.016,.024,0);
  for(const s of both){
    box(black,.13,.52,.029,.119,.38,s*.302);
    box(0x382826,.349,.056,.042,.201,.639,s*.302);
  }
  const source=batch();
  source.parent.removeFromParent();
  const chairs=new T.InstancedMesh(source.geometry,material,seats.length*14);
  const m=new T.Matrix4();
  let i=0;
  for(const x of seats)for(const s of both)for(let k=0;k<7;k++){
    chairs.setMatrixAt(i++,m.makeTranslation(x,0,s*(1.215+k*.65)));
  }
  root.add(chairs);
}

export function auditorium(scene,F){
  const mat=roomLight(true);
  const {root,box,post,add,sign,batch,finish}=kit(scene,F+top,'McCord Auditorium',mat);
  box(0x42434a,22.55,.27,14.56,20.76,-.135,0);
  box(cream,2.34,.24,3.32,10.64,3.76,0);
  box(cream,.4,2.26,3.4,9.65,4.89,0);
  box(cream,.15,5.92,14.6,32.075,2.96,0);
  for(const s of both){
    box(cream,2.35,3.76,.14,10.66,1.88,s*1.69);
    box(cream,.23,5.88,5.94,11.77,2.94,s*4.33);
    box(walnut,.43,2.96,.15,11.76,1.48,s*1.33);
    box(cream,20.22,5.48,.2,21.93,2.74,s*7.38);
    box(walnut,16.31,.22,.13,20.07,.11,7.19*s);
    box(cream,16.41,.65,1.3,20.06,3.56,6.68*s);
    for(const [y,h,d,c] of [[3.23,.09,1.36,stone],[3.84,.1,1.45,cream],[3.94,.09,1.52,stone]]){
      box(c,16.43,h,d,20.08,y,(7.28-d/2)*s);
    }
    // Tall walnut casings, drawn shades and the paired wood pilasters.
    for(const x of [12.9,16.35,19.8,23.25,26.7]){
      box(walnut,1.98,2.95,.11,x,1.54,s*7.18);
      box(0xc0b7a9,1.61,2.48,.04,x,1.51,s*7.11);
      for(const k of both)box(oak,.109,2.85,.18,x+k*.92,1.54,s*7.074);
      for(const y of [.21,2.83,2.94])box(oak,2.07,.105,.26,x,y,s*7.04);
      box(walnut,2.23,.054,.37,x,3.01,s*7.03);
      box(walnut,1.91,.063,.28,x,2.735,s*7.054);
      post(bronze,.18,.055,x,3.17,s*6.56);
      add(lamp,new T.SphereGeometry(.121,10,6).translate(x,3.046,s*6.56));
      if(x>14)for(const k of both){
        const u=x-1.725+k*.15;
        box(oak,.242,2.88,.18,u,1.61,s*7.13);
        for(const y of [.22,3.02])box(walnut,.286,.18,.233,u,y,s*7.11);
      }
      for(let k=0;k<5;k++)box(0x645948,1.53,.018,.075,x,3.47+k*.032,s*6.018);
    }
    for(const x of [12.04,27.94]){
      box(cream,.34,4.15,1.2,x,2.07,6.69*s);
      box(black,.209,1.74,.16,x,2.56,6.04*s);
    }
  }
  box(cream,.24,3.01,2.83,11.76,4.39,0);
  box(walnut,.48,.16,3.05,11.77,2.9,0);
  sign('McCORD  AUDITORIUM',11.62,3.245,0,2.76,.378,-pi/2);
  sign('DALLAS  HALL',11.903,3.24,0,2.52,.34,pi/2);
  batch();
  // Barrel ceiling with coffer ribs and a dark acoustic raft above the stage.
  const vault=z=>5.79-.019*z*z;
  for(let i=-8;i<8;i++){
    const z=(i+.5)*.92,a=Math.atan(.038*z),w=.924/Math.cos(a);
    const arc=(c,x,l,h,dy)=>add(c,new T.BoxGeometry(l,h,w).rotateX(a).translate(x,vault(z)+dy,z));
    arc(cream,19.88,16.1,.151,.075);
    arc(black,29.97,4.1,.18,.09);
    for(const x of [12.03,14.62,18.07,21.52,24.97,27.83,31.82]){
      arc(cream,x,.23,.21,-.066);
      arc(stone,x,.31,.053,-.18);
    }
  }
  for(let j=-2;j<=2;j++){
    const z=j*2.7;
    box(cream,4.26,.33,.164,29.9,vault(z)-.17,z);
    for(const x of [12.9,16.35,19.8,23.25,26.7]){
      post(stone,.158,.063,x,vault(z)-.028,z);
      post(lamp,.118,.04,x,vault(z)-.066,z);
    }
  }
  box(walnut,3.59,.24,apron*2,30.205,.12,0);
  box(0xad744a,3.31,.057,apron*2,30.365,.253,0);
  box(oak,.34,.145,apron*2,stage+.17,.072,0);
  box(bronze,.053,.033,apron*2,stage+.02,.131,0);
  for(const z of [-4.32,0,4.32]){
    box(stone,.18,1.63,3.83,31.87,1.955,z);
    box(0xe2ded3,.08,1.46,3.69,31.738,1.955,z);
    box(cream,.49,.173,3.83,31.715,3.36,z);
    box(lamp,.21,.024,3.53,31.606,3.254,z);
    box(0x847668,.21,.041,3.83,31.68,1.154,z);
  }
  for(const s of both)for(let i=0;i<4;i++){
    const z=s*(3.81+.49*i);
    add(black,new T.CylinderGeometry(.178,.178,.08,20).rotateZ(pi/2).translate(31.91,3.91,z));
    for(let j=-2;j<=2;j++)box(0x595558,.047,.012,.26,31.864,3.91+.045*j,z);
  }
  for(const s of both)for(const x of [14.04,22.81]){
    add(black,new T.BoxGeometry(.6,.057,.43).rotateX(s*.15).translate(x,vault(4.1)-.03,s*4.1));
  }
  box(black,.122,.058,6.64,31.19,1.207,0);
  box(black,.34,.24,6.95,31.29,4.98,0);
  box(black,.087,3.72,6.54,31.24,3.071,0);
  box(0xe2e0d9,.02,3.59,6.41,31.18,3.076,0);
  // Lectern, microphone, and the panel table in front of the projection screen.
  box(walnut,.62,1.08,.85,29.76,.82,2.96);
  box(oak,.06,.67,.63,29.43,.85,2.96);
  box(walnut,.81,.09,.98,29.76,1.4,2.96);
  post(black,.018,.34,29.59,1.60,2.74);
  box(black,.17,.06,.061,29.64,1.77,2.74);
  sign('S M U',29.39,1.03,2.96,.56,.155,-pi/2);
  box(oak,.73,.071,3.87,30.07,1.04,-.36);
  for(const s of both)for(const v of both)box(black,.054,.72,.055,30.07+s*.25,.656,-.36+v*1.72);
  for(const z of [-1.52,-.36,.8]){
    box(black,.55,.11,.56,30.64,.77,z);
    box(0x5b4b40,.085,.49,.56,30.88,1.061,z);
    for(const s of both)box(black,.38,.44,.032,30.64,.51,z+.222*s);
    post(0x9fb9c4,.037,.18,29.91,1.164,z+.21);
    post(cream,.027,.025,29.91,1.261,z+.21);
  }
  seating(root,mat);
  return finish();
}

export function lowerHall(scene,F){
  const {box,post,add,sign,batch,finish}=kit(scene,F+ground,'Dallas Hall ground floor',roomLight(false));
  const height=3.58;
  box(0xcbbba3,64,.2,14.56,0,-.1,0);
  for(const s of both)box(0xcbbba3,19,.2,2.22,0,-.1,s*8.39);
  box(0xcbbba3,3.6,.2,8.6,0,-.1,-13.8);
  box(cream,19.04,.16,19.04,0,3.66,0);
  box(cream,3.6,.16,8.6,0,3.66,-13.8);
  groundWalls((a,b,c,d)=>{
    const w=Math.abs(a-b), depth=Math.abs(c-d), x=(a+b)/2,z=(c+d)/2;
    box(cream,w,height,depth,x,height/2,z);
    for(const [y,h,c] of [[.084,.168,walnut],[.56,.78,stone],[.99,.08,bronze],[3.42,.18,stone],[3.55,.083,cream]]){
      box(c,w+.062,h,depth+.062,x,y,z);
    }
  });
  for(const [x,z] of columns){
    post(cream,.284,3.36,x,1.79,z,24);
    for(const [r,y,h,c] of [[.43,.09,.18,walnut],[.36,.231,.12,stone],[.315,.316,.05,cream],
      [.32,3.06,.062,bronze],[.36,3.15,.131,stone],[.414,3.263,.116,cream]]){
      post(c,r,h,x,y,z,24);
    }
  }
  for(const [r,y,h,c] of [[6.31,3.43,.22,stone],[6.31,3.287,.06,bronze]]){
    add(c,new T.TorusGeometry(r,h,6,96).rotateX(pi/2).translate(0,y,0));
  }
  // Thomson Study Area. The twelve lit fields stop short of the
  // faceted column, leaving a solid collar above the shared table.
  post(cream,.391,3.34,0,1.67,0,8);
  post(0xf8f3ec,.45,.93,0,.465,0,8);
  add(cream,new T.CylinderGeometry(.571,.39,.266,8).translate(0,3.35,0));
  post(stone,1.47,.128,0,3.502,0,12);
  for(let j=0;j<12;j++){
    const a=j*pi/6;
    add(lamp,new T.RingGeometry(1.62,6.15,3,1,a+.068,.388).rotateX(pi/2).translate(0,3.555,0));
  }
  for(const s of both){
    box(0x372c28,1.46,.093,3.92,0,.771,s*2.14);
    box(black,1.25,.154,3.81,0,.66,s*2.14);
    for(const d of both){
      for(const z of [.45,3.88])box(black,.071,.71,.071,d*.614,.356,s*z);
      for(let j=0;j<4;j++){
        const x=d*.953,z=s*(.85+j*.92);
        box(stone,.513,.083,.54,x,.483,z);
        box(cream,.075,.48,.544,x+d*.237,.762,z);
        for(const f of both){
          box(0xa29a95,.036,.948,.033,x+d*.226,.472,z+f*.246);
          box(0xa29a95,.036,.47,.033,x-d*.226,.237,z+f*.246);
          box(0x77695c,.516,.037,.038,x,.425,z+f*.246);
        }
      }
    }
  }
  // Place the study materials at hand height, clear of the shared column.
  for(const [d,z] of [[-1,-.85],[1,-2.69],[1,1.77],[-1,3.61]]){
    const x=d*.429;
    if(z===3.61 || z===-2.69){
      box(ink,.289,.018,.413,x,.829,z);
      for(const t of both){
        box(cream,.274,.016,.19,x,.846,z+t*.104);
        for(let j=0;j<9;j++)box(0xb3a792,.006,.003,.146,x-.099+j*.024,.855,z+t*.104);
      }
      box(bronze,.15,.013,.013,x,.828,z+.264);
    }else{
      box(0x96999f,.296,.023,.413,x,.83,z);
      box(black,.147,.006,.374,x-.052*d,.843,z);
      box(0x34383c,.018,.264,.412,x-.151*d,.967,z);
      box(0x829bbc,.012,.231,.388,x-.14*d,.968,z);
      box(0xbad1e3,.009,.189,.26,x-.131*d,.972,z);
      for(let i=0;i<7;i++)box(0x597186,.006,.009,.206-(i%3)*.014,x-.124*d,.907+.021*i,z);
    }
    post(d>0?ink:green,.044,.202,d*.299,.919,z-.31);
    post(black,.048,.023,d*.299,1.031,z-.31);
  }
  // Short angled bookcases follow the curve around the shared table.
  for(const a of studyBays){
    const place=(c,w,h,d,u,y,r)=>add(c,block(w,h,d,u,y,r).rotateY(pi-a));
    place(stone,1.369,2.86,.088,0,1.43,5.728);
    for(const s of both)place(cream,.082,2.84,.396,s*.646,1.42,5.548);
    for(let i=0;i<7;i++){
      const y=.134+i*.376;
      place(cream,1.31,.052,.392,0,y,5.55);
      let u=-.588;
      for(let k=0;k<13 && u<.547;k++){
        const key=Math.abs(Math.floor(103*Math.sin(a*37+i*56+k*12)));
        const w=Math.min(.589-u,.06+.016*(key%6)),h=.194+.019*(key%8);
        place([0x393244,0x9a6f30,0x44432f,0x6c2118,0xb2946c,0x314c67,0x433426][key%7],
          w-.008,h,.228,u+w/2,y+.023+h/2,5.49);
        if(k%3===0)place(bronze,w-.009,.019,.013,u+w/2,y+.12,5.37);
        u+=w;
      }
    }
    place(cream,1.395,.11,.453,0,2.789,5.55);
  }
  sign('THOMSON   STUDY   AREA',0,3.02,-9.393,3.22,.416);
  box(walnut,3.56,.53,.146,0,3.02,-9.485);
  batch();
  for(const z of [-10.92,-13.7,-16.85]){
    box(lamp,1.22,.042,.46,0,3.54,z);
    for(const s of both)box(stone,.15,3.52,.27,s*1.72,1.76,z);
  }
  // Light wells along the north passage and south wall of the central room.
  for(const [x,z,s] of [[0,-18.1,-1],[-3.66,9.5,1],[0,9.5,1],[3.66,9.5,1]]){
    box(walnut,2.36,2.53,.19,x,1.86,z-.09*s);
    box(0x9bb2c7,2.16,2.32,.09,x,1.86,z-.18*s);
    for(let i=-2;i<=2;i++){
      box(cream,.054,2.35,.082,x+i*.53,1.86,z-.23*s);
      box(cream,2.18,.05,.084,x,1.86+i*.56,z-.23*s);
    }
    box(cream,2.61,.127,.4,x,.635,z-.2*s);
  }
  for(const s of both){
    box(cream,22.53,.16,8.91,s*20.75,3.66,2.825);
    const w=s>0?22.53:16.9;
    box(cream,w,.16,5.67,s*(9.5+w*.5),3.66,-4.45);
    for(const x of [11,15,19,23,27,31]){
      box(0xb6aa94,1.33,.068,.59,s*x,3.537,0);
      box(lamp,1.23,.021,.52,s*x,3.49,0);
      box(cream,.23,.23,3.26,s*(x-.89),3.473,0);
    }
    box(cream,.39,.58,3.33,s*9.6,3.3,0);
    sign(s>0?'EAST WING    ·    ELEVATOR':'WEST WING    ·    STAIRS',s*9.38,3.28,0,2.84,.36,-s*pi/2);
    box(0x9a7953,.14,1.68,1.83,s*9.36,1.96,4.51);
    box(green,.09,1.52,1.68,s*9.26,1.96,4.51);
    for(let i=0;i<6;i++)box([cream,0xcc9a65,0x96b3bc][i%3],.02,.51,.391,s*9.196,1.64+Math.floor(i/3)*.62,3.96+(i%3)*.54);
  }
  batch();
  for(const [a,b,s,name] of groundRooms){
    const x=(a+b)/2;
    for(const v of both){
      box(walnut,.142,2.72,.43,x+v*.97,1.36,s*1.71);
      box(oak,.076,2.72,.49,x+v*1.01,1.36,s*1.71);
      box(lamp,1.41,.052,.58,x+v*(b-a)*.25,3.55,s*4.4);
    }
    box(cream,1.99,.92,.2,x,3.12,s*1.72);
    box(oak,2.35,.19,.46,x,2.67,s*1.71);
    sign(name.toUpperCase(),x,3.04,s*1.594,2.42,.328,s<0?0:pi);
    box(walnut,2.51,1.64,.139,x,1.93,7.18*s);
    box(green,2.35,1.48,.066,x,1.93,7.081*s);
    box(oak,2.49,.075,.201,x,1.157,7.04*s);
    for(let i=0;i<3;i++){
      const u=x+(i-1)*.715;
      box(cream,.55,.79,.064,u,1.97,7.026*s);
      box([ink,red,green][i],.459,.155,.036,u,2.213,6.988*s);
      for(let k=0;k<8;k++)box(0x86786b,.438-(k%3)*.056,.016,.049,u-.028*(k%3),2.064-.058*k,6.984*s);
    }
  }
  batch();
  groundFurniture((x,z,type,s)=>{
    if(type==='shelf'){
      const casing=Math.abs(x)<9.5?cream:walnut;
      box(casing,3,2.26,.37,x,1.13,z);
      for(const v of both)box(casing,.082,2.23,.43,x+v*1.47,1.12,z);
      for(let i=0;i<5;i++){
        box(casing,2.98,.048,.46,x,.268+i*.394,z);
        for(let j=-7;j<=7;j++){
          const seed=Math.floor(Math.abs(x*9))+i*13+j*3+Math.floor(15*Math.abs(Math.sin(i*j+x)));
          const h=.21+.102*Math.abs(Math.sin(seed));
          box([ink,red,0x875a35,0x927547,green,0x47292b,0x4d4c5c][seed%7],.162,h,.131,x+j*.18,.3+i*.394+h/2,z-s*.173);
        }
      }
      box(casing,3.15,.103,.5,x,2.28,z);
    }else if(type==='sofa'){
      for(const v of both){
        box(walnut,2.19,.223,.052,x,.209,z+v*.388);
        box(0x592c2a,.169,.607,.956,x+v*1.034,.407,z);
      }
      for(let j=-1;j<=1;j++){
        box(0x991c1b,.613,.231,.89,x+j*.63,.39,z);
        add(0x761820,new T.BoxGeometry(.609,.61,.225).rotateX(.12*s).translate(x+j*.63,.635,z+s*.347));
        if(j===1)add(0xb98e4a,new T.BoxGeometry(.373,.384,.18).rotateZ(.28).rotateX(.24*s).translate(x+.691,.706,z+s*.105));
      }
    }else{
      box(oak,2.24,.085,1.05,x,.815,z);
      box(walnut,2.12,.135,.935,x,.731,z);
      for(const k of both)for(const v of both)
        box(walnut,.095,.701,.095,x+k,.355,z+v*.411);
      if(type==='desk'){
        for(const v of both){
          box(walnut,.58,.45,.45,x,.236,z+v*.788);
          box(green,.56,.46,.084,x,.689,z+v*.99);
          box(cream,.422,.022,.33,x+.47*v,.878,z+.157);
        }
        post(bronze,.146,.037,x, .881,z);
        post(bronze,.019,.42,x,1.087,z);
        box(green,.431,.123,.181,x,1.32,z);
        box(lamp,.395,.045,.131,x,1.24,z);
      }else if(type==='press'){
        box(ink,1.37,.77,.712,x,1.226,z);
        box(cream,1.17,.251,.753,x,1.25,z);
        box(black,1.09,.182,.78,x,1.281,z);
        box(stone,1.42,.084,.75,x,1.634,z);
      }else{
        box(walnut,2.19,.237,.91,x,.97,z);
        for(let j=-2;j<=2;j++){
          box(j%2?red:ink,.362,.06,.56,x+j*.412,1.107,z);
          box(cream,.347,.045,.53,x+j*.412,1.15,z);
        }
        box(bronze,2.22,.045,.094,x,1.156,z+.473);
      }
    }
  });
  return finish();
}
