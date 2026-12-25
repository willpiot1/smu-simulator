import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// The film cuts between these rooms. The doors here connect them to the two
// ends of the existing overlook without adding portals or a second scene.
export function buildOverlook({M,box,cyl,beam,block,geom,label,chandelier,level,flush,daylight}) {
  const {plaster,milk,stone,iron,gold,walnut,wood,ink,glow,shade,finish}=M;
  const pi=Math.PI;
  const sides=[-1,1], navy=finish('#1f335e','textile'),red=finish('#a51e34','textile');
  const leather=finish('#222027','textile',.42), sage=finish('#abb9ab','textile');
  const floor=finish('#b28251','parquet'),carpet=finish('#675e60','carpet');
  const cushion=(m,x,y,z,w,h,d,a=0)=>geom(m,new RoundedBoxGeometry(w,h,d,1,.069).rotateY(a).translate(x,y,z));
  const stop=(x,z,w,d,h)=>block(x,z,w,d,level+h,level-.15);
  const contact=(x,z,w,d)=>shade(x,z,w,d,.78,true);
  function chair(x,z,a) {
    // a points out from the table, towards the backrest.
    const part=(m,u,y,v,w,h,d)=>box(m,x+u*Math.cos(a)+v*Math.sin(a),level+y,z-u*Math.sin(a)+v*Math.cos(a),w,h,d,a);
    for(const s of sides) {
      for(const q of sides)part(iron,s*.214,.235,q*.204,.032,.47,.032);
      part(iron,s*.216,.774,.221,.033,.668,.036);
    }
    part(leather,0,.454,0,.485,.084,.471);
    part(leather,0,.768,.225,.43,.483,.071);
    part(iron,0,1.109,.221,.461,.034,.036);
    contact(x,z,.85,.88);
  }
  // Frames, cornices, kick plates and luminous window reveals.
  function shell(s,ceiling) {
    const z=27.18*s;
    box(s>0?carpet:floor,98.48,4.24,z,19.55,.32,12.91);
    box(plaster,98.5,ceiling+.082,z,19.9,.164,12.83);
    box(plaster,98.5,(level+ceiling)/2,33.5*s,19.7,ceiling-level,.32);
    stop(98.5,33.5*s,19.84,.38,7);
    for(const x of [88.85,108.1]){
      box(plaster,x,(level+ceiling)/2,z,.32,ceiling-level,12.65);
      stop(x,z,.38,12.72,7);
      for(const y of [4.51,5.39,ceiling-.18])box(milk,x,y,z,.493,.123,12.65);
    }
    for(const y of [4.51,5.39,ceiling-.18])box(milk,98.5,y,s*33.28,19.2,.12,.23);
    for(let i=0;i<10;i++)for(const k of sides){
      const x=89.85+i*1.92;
      box(milk,x+k*.871,4.952,s*33.31,.043,.68,.139);
      box(milk,x,4.952+k*.34,s*33.31,1.78,.047,.14);
    }
    for(const x of [90.12,93.8,97.5,101.1,104.3,106.9])for(const d of [22.87,26.82,31.24])
      cyl(glow,x,ceiling-.02,s*d,.063,.03,.063,10);
    // Passage from the overlook. Repeat the head casing on the inside.
    for(const k of sides)box(milk,104.66+k*1.301,5.97,s*20.84,.165,3.14,.635);
    box(milk,104.66,7.49,s*20.84,2.861,.151,.618);
    label(s>0?'EVENT HALL':'LOUNGE   •   BOARDROOM',104.66,7.695,s*20.576,2.42,.206,s>0?pi:0);
  }
  function windowBay(x,z,width,height) {
    const s=x>99?-1:1, mid=5.29+height/2;
    box(daylight,x,mid,z,.05,height,width);
    for(const k of sides){
      box(milk,x+.11*s,mid+k*height/2,z,.375,.148,width+.29);
      box(milk,x+.083*s,mid,z+k*width/2,.219,height,.178);
      box(stone,x+.18*s,mid,z+k*(width/2+.18),.38,height+.44,.22);
    }
    for(let j=-3;j<=3;j++)box(milk,x+.064*s,mid,z+j*width/8,.073,height,j%2?.025:.066);
    for(let j=1;j<6;j++)box(milk,x+.063*s,5.29+j*height/6,z,.067,j===4?.111:.026,width);
  }
  // 06:00. Twin ranks of rings above banquet rounds with fluted cloths.
  shell(1,11.27);
  for(let i=0;i<5;i++) {
    const x=90.78+3.84*i;
    for(const s of sides){
      box(milk,x+1.709*s,7.83,33.14,.248,6.76,.32);
      box(milk,x+1.58*s,6.241,33.14,.072,3.489,.167);
    }
    box(ink,x,9.648,33.118,3.106,1.467,.122);
    for(let j=-4;j<=4;j++)box(milk,x+.336*j,9.648,33.037,.03,1.462,.06);
    for(let j=-2;j<=2;j++)box(milk,x,9.648+j*.359,33.037,3.186,.047,.06);
    for(const y of [8.35,8.86,10.471])box(milk,x,y,33.046,3.87,.131,.26);
    cyl(gold,x+1.709,7.22,32.928,.096,.103);
    for(const s of sides)cyl(glow,x+1.709,7.22+s*.141,32.928,.079,.147);
  }
  for(const z of [22.74,25.62,28.5,31.38])windowBay(107.88,z,2.29,4.98);
  for(const x of [93.01,98.52,104.03])for(const z of [24.38,30.02])
    chandelier(x,9.42,z,1.245,11.26,12);
  const cloth=new T.CylinderGeometry(1,1.097,.697,128,1,true);
  const p=cloth.attributes.position;
  for(let i=0;i<p.count;i++){
    const r=1+.022*Math.cos(i%129*pi*.5)*(.51-p.getY(i));
    p.setXYZ(i,p.getX(i)*r,p.getY(i),p.getZ(i)*r);
  }
  cloth.computeVertexNormals();
  for(let i=0;i<4;i++)for(let j=0;j<2;j++) {
    const x=91.47+i*4.52,z=24.67+j*5.69;
    const m=(i+j)%3?navy:red;
    geom(m,cloth.clone().translate(x,4.855,z));
    cyl(m,x,5.215,z,1.015,.043,1.009,52);
    for(let k=0;k<9;k++){
      const a=(k+.21*i)*2*pi/9;
      const u=x+1.308*Math.sin(a),v=z+1.308*Math.cos(a);
      chair(u,v,a);stop(u,v,.46,.46,1.075);
    }
    stop(x,z,1.87,1.87,.83);contact(x,z,3.46,3.46);
  }
  // Repeated casings along the event gallery. One actual passage at
  // the east end gives onto the overlook.
  for(let j=0;j<4;j++) {
    const x=90.91+j*3.471;
    box(stone,x,7.09,21.088,2.981,5.386,.134);
    box(milk,x,6.021,21.18,2.766,3.145,.087);
    box(ink,x,8.895,21.165,2.756,1.48,.079);
    for(let k=-3;k<=3;k++)box(milk,x+.382*k,8.895,21.228,.052,1.496,.059);
    for(let k=-2;k<=2;k++)box(milk,x,8.895+.352*k,21.228,2.778,.058,.059);
    for(const s of sides)box(milk,x+1.586*s,7.234,21.195,.183,5.657,.352);
    for(const y of [7.69,8.12,9.712,10.026])box(milk,x,y,21.236,3.32,.116,.34);
    box(gold,x-.065,5.441,21.286,.112,.047,.098);
    box(gold,x+.065,5.441,21.286,.112,.047,.098);
    box(stone,x,6.047,21.231,.036,3.176,.027);
  }
  for(let i=0;i<9;i++) {
    box(milk,89.087,6.283,21.829+i*1.313,.145,3.738,.055);
  }
  for(const y of [5.44,7.42,8.17])box(milk,89.092,y,27.19,.151,.08,12.27);
  for(const x of [94.23,102.59]){
    cyl(iron,x,10.91,27.24,.033,.72);
    cushion(milk,x,10.516,27.24,.607,.222,.476);
    box(ink,x,10.529,27.49,.163,.123,.062);
  }
  flush(1);

  // 05:54 and 06:02. A reception room and adjacent boardroom.
  shell(-1,8.29);
  box(plaster,98.62,6.346,-28.68,.247,3.91,9.59);
  stop(98.62,-28.68,.28,9.59,4);
  box(milk,98.62,6.326,-23.91,.44,3.901,.217);
  for(const x of [89.05,107.88])for(const z of [-24.81,-28.27,-31.63])windowBay(x,z,1.86,2.51);
  for(const z of [-25.57,-30.44])chandelier(103.47,7.49,z,.99,8.28,12);
  // Floor standards flank the stone mantel. A folded strip of cloth
  // curves away from the pole, with the stripes following its creases.
  for(const side of sides) {
    const z=-27.02+side*1.86;
    cyl(gold,99.68,5.703,z,.023,2.58);
    cyl(gold,99.68,4.45,z,.196,.098,.124);
    cyl(gold,99.68,7.034,z,.054,.121,.012);
    stop(99.68,z,.34,.34,1.84);
    for(let k=0;k<16;k++){
      const t=k/16, w=.043, u=99.69+.118*Math.sin(7*t);
      const v=z+side*.55*t;
      const a=side*.82*Math.cos(t*7);
      if(side>0) {
        box(t<.35?navy:milk,u,6.29,v,.058,1.244,w,a);
        if(t>=.35)box(red,u+.014,5.983,v,.066,.622,w,a);
      }else{
        for(let i=0;i<13;i++)box(t<.48&&i>5?navy:i%2?milk:red,u,5.55+i*.109,v,.061,.113,w,a);
      }
    }
  }
  for(const z of [-24.65,-29.34]){
    box(milk,99.02,6.18,z,.51,3.3,1.32);
    box(stone,99.281,6.18,z,.054,3.04,1.108);
    for(let j=0;j<6;j++)box(milk,99.407,4.702+j*.561,z,.271,.048,1.18);
  }
  // Striped border in the reception carpet and a pair of side tables.
  for(const s of sides) {
    const z=-26.91+1.454*s;
    cyl(walnut,101.54,4.941,z,.351,.072,.352,30);
    cyl(walnut,101.54,4.682,z,.069,.459);
    cyl(walnut,101.54,4.478,z,.246,.08);
    stop(101.54,z,.69,.69,.59);contact(101.54,z,1.03,.96);
    for(let j=0;j<3;j++)box(j===2?red:navy,101.5,5.003+j*.044,z,.303,.04,.247,j*.24);
    box(gold,103.078,4.434,-26.91+s*1.952,4.78,.007,.023);
  }
  // Stone fireplace and raised paneling.
  box(milk,98.96,6.26,-27.02,.44,3.74,2.714);
  box(iron,99.19,5.156,-27.02,.079,1.51,2.04);
  box(ink,99.24,4.438,-27.02,.92,.075,2.31);
  for(const y of [6.04,6.31,7.94])box(milk,99.21,y,-27.02,.33,.119,2.82);
  for(const s of sides)box(milk,99.23,7.1,-27.02+s*1.25,.107,1.589,.091);
  stop(99.14,-27.02,.82,2.84,1.65);
  box(finish('#852436','rug'),103.078,4.416,-26.91,5.28,.026,4.43);
  for(const s of sides){
    box(gold,103.078,4.433,-26.91+s*2.045,4.98,.008,.054);
    box(gold,103.078+s*2.471,4.433,-26.91,.052,.008,4.13);
    const z=-26.91+s*1.454;
    for(const q of sides) {
      cushion(sage,103.11+q*.544,5.096,z+s*.253,.994,.435,.215);
      cushion(milk,103.11+q*.793,5.098,z+s*.102,.315,.315,.211,.16*q);
    }
    cushion(sage,103.11,4.693,z,2.11,.462,.861);
    cushion(sage,103.11,5.074,z+s*.382,2.17,.698,.223);
    for(const k of sides){
      cushion(sage,103.11+k*.997,4.997,z,.237,.454,.828);
      cushion(milk,103.11+k*.439,4.921,z,.86,.116,.594);
    }
    stop(103.11,z,2.14,.998,1.081);contact(103.11,z,3.19,1.72);
  }
  cyl(walnut,103.11,4.902,-26.91,.609,.092,.611,36);
  cyl(walnut,103.11,4.651,-26.91,.169,.444);
  cyl(walnut,103.11,4.492,-26.91,.434,.098);
  stop(103.11,-26.91,1.12,1.12,.59);
  box(walnut,106.06,5.659,-33.124,1.363,2.52,.125);
  box(milk,106.06,5.65,-33.04,1.214,2.5,.078);
  box(gold,105.62,5.41,-32.964,.196,.042,.055);
  for(const y of [5.102,6.155])box(stone,106.06,y,-32.992,.947,.798,.029);
  const foliage=finish('#3c6241');
  cyl(ink,106.57,4.711,-30.1,.226,.59,.344);
  for(let j=0;j<24;j++){
    const a=j*2.4, y=5.46+j*.067;
    const r=.42+.154*Math.cos(j*4);
    beam(walnut,[106.57,4.94,-30.1],[106.57+Math.sin(a)*r,y,-30.1+r*Math.cos(a)],.016);
    geom(foliage,new T.SphereGeometry(1,9,4).scale(.089,.048,.251).rotateX(.36).rotateY(a)
      .translate(106.57+Math.sin(a)*r,y,-30.1+r*Math.cos(a)));
  }
  stop(106.57,-30.1,.662,.662,1.78);
  for(const x of [99.26,106.78]){
    box(walnut,x,4.901,-31.95,.908,.916,2.32);
    stop(x,-31.95,1,2.37,1);
    cyl(gold,x,5.638,-31.86,.128,.561,.059);
    cyl(glow,x,5.976,-31.86,.232,.314,.141);
  }
  box(walnut,103.33,5.174,-31.47,3.06,.09,1.16);
  stop(103.33,-31.47,3.14,2.65,1.09);
  for(const s of sides)for(const d of sides){
    chair(103.33+d*.81,-31.47+s*.911,s>0?0:pi);
    box(walnut,103.33+d*1.32,4.798,-31.47+s*.428,.082,.796,.082);
  }
  // Hollow rectangle of walnut tables and linear pendants.
  box(carpet,93.82,4.412,-28.17,9.07,.023,9.28);
  for(const s of sides) {
    for(const axis of [0,1]) {
      const x=93.82+axis*s*2.417,z=-28.17+(1-axis)*s*2.845;
      box(walnut,x,5.182,z,axis?.91:5.749,.094,axis?4.75:.935);
      stop(x,z,axis?2.28:6.04,axis?5.34:2.273,1.07);
      for(let j=-2;j<=2;j++){
        const u=x+(1-axis)*j*1.005,v=z+axis*j*.945;
        chair(u+axis*.779*s,v+(1-axis)*.823*s,axis?pi*s/2:s>0?0:pi);
        if(j%2===0)box(iron,u,4.785,v,axis?.706:.066,.729,axis?.066:.722);
      }
    }
    const x=93.82+s*1.569;
    for(const q of sides){
      beam(iron,[x,8.29,-28.17+q*2.15],[x,7.706,-28.17+q*2.15],.014);
      box(glow,x+q*.59,7.686,-28.17,.062,.044,4.36);
      box(glow,x,7.686,-28.17+q*2.15,1.191,.044,.067);
    }
  }
  for(const z of [-25.55,-28.2,-30.85]){
    box(walnut,98.37,6.34,z,.218,2.82,2.17);
    box(ink,98.24,6.34,z,.061,2.65,1.98);
    for(let i=0;i<6;i++)box(milk,98.18,5.03+.517*i,z,.26,.041,1.98);
    for(let j=0;j<4;j++) for(let k=0;k<9;k++) {
      const h=.278+.124*Math.sin(j*1.1+k);
      box([wood,red,navy,milk][(k*3+j)%4],98.155,5.05+.517*j+h/2,z-.814+k*.186,.142,h,.154);
    }
  }
  // Arched light over the end of the board table.
  box(daylight,93.82,5.377,-33.107,4.401,1.36,.048);
  geom(daylight,new T.CircleGeometry(2.2,56,0,pi).translate(93.82,6.044,-33.087));
  geom(milk,new T.RingGeometry(2.2,2.344,56,1,0,pi).translate(93.82,6.044,-33.052));
  for(const d of [-1,0,1])box(milk,93.82+d*.986,6.308,-33.02,.124,d===0?3.736:3.251,.136);
  flush(-1);
}
