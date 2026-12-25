import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from 'three';

function display(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  const g=c.getContext('2d');
  draw(g,w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  return new T.MeshBasicMaterial({map,color:new T.Color(1.5,1.52,1.62)});
}
const pi=Math.PI;
function directory(g,w,h) {
  const fill=g.createLinearGradient(0,0,0,h);
  fill.addColorStop(0,'#0d2a68');fill.addColorStop(.66,'#175dc5');fill.addColorStop(1,'#091b42');
  g.fillStyle=fill;g.fillRect(0,0,w,h);
  g.fillStyle='#fff';g.font='56px Georgia';g.fillText('SMU',26,102);
  g.fillStyle='#ff364e'; g.fillRect(26,132,w-54,8);
  g.fillStyle='white'; g.font='24px Arial';g.fillText('COX SCHOOL',26,189);
  g.font='19px Arial';g.fillText('OF BUSINESS',26,218);
  g.font='bold 18px Arial';
  ['COMMONS','BISTRO','OVERLOOK','FINCHER','QUADRANGLE'].forEach((t,i)=>{
    g.fillText(t,26,318+i*55);g.fillText(['·','→','↑','↑','←'][i],211,318+i*55);
  });
  for(let j=0;j<24;j++) for(let k=0;k<10;k++){
    g.fillStyle='rgba(135,228,255,'+(.14+.31*Math.cos(.7*k-.35*j)**2)+')';
    g.fillRect(8+25*k,661+j*16,12,7);
  }
}
function market(g,w,h) {
  g.fillStyle='#0e2036';g.fillRect(0,0,w,h);
  g.font='bold 23px Arial';g.fillStyle='#bddfee';g.fillText('MARKET  /  OVERVIEW',22,39);
  g.strokeStyle='#263954';
  for(let i=0;i<7;i++){g.beginPath();g.moveTo(20,70+i*29);g.lineTo(495,70+i*29);g.stroke()}
  for(let i=0;i<76;i++) {
    const y=187+18*Math.sin(i*.23)+12*Math.cos(i*.78)-1.4*i;
    g.fillStyle=i%5?'#4cdec2':'#ef667a'; g.fillRect(20+i*6.2,y,4,14);
    g.fillRect(20+i*6.2,286-11*(1+Math.sin(i*78)),4,27);
  }
  g.fillStyle='#75bfde'; g.fillRect(0,294,w,5);
}
// Painted campus study for the gilded frames at the ends of the gallery.
function campus(g,w,h) {
  const air=g.createLinearGradient(0,0,0,h);
  air.addColorStop(0,'#263951');air.addColorStop(.55,'#d19059');air.addColorStop(1,'#3c3121');
  g.fillStyle=air;g.fillRect(0,0,w,h);
  const rect=(color,x,y,b,d)=>{g.fillStyle=color;g.fillRect(x,y,b,d)};
  function dab(color,x,y,r) {g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,2*pi);g.fill()}
  dab('#dfae60',362,183,58);
  rect('#723b27',36,314,440,142);
  rect('#382222',183,291,148,146);
  dab('#c59d62',256,262,59);
  rect('#ead9a9',191,260,129,48);
  rect('#a97841',245,188,21,23);
  for(let i=0;i<6;i++) rect('#ebcb88',176+30*i,318,11,119);
  for(const side of [-1,1])for(let i=0;i<3;i++)rect('#251e1b',251+side*(104+32*i),352,12,54);
  g.fillStyle='#e7b777';g.beginPath();g.moveTo(153,319);g.lineTo(256,267);g.lineTo(359,319);g.fill();
  rect('#cc8b54',162,437,188,9);
  let seed=142;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<440;i++) {
    const x=rnd()**2*112, z=rnd()*236;
    dab(['#232622','#34321c','#654521'][i%3],i%2?x:w-x,z+176,.14*z+rnd()*29);
  }
  for(let i=0;i<5000;i++) rect('rgba(255,225,169,.07)',rnd()*w,rnd()*h,11*rnd(),5*rnd());
}

function overview(g,w,h) {
  const sky=g.createLinearGradient(0,0,w,0);
  sky.addColorStop(0,'#112a71');sky.addColorStop(1,'#1752bc');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  g.fillStyle='#c21133';g.fillRect(w-210,0,210,h);
  g.fillStyle='#fff';g.font='bold 36px Arial';g.fillText('SMU  /  COX',62,92);
  g.font='62px Georgia';g.fillText('Cox Family Commons',62,224);
  g.font='bold 23px Arial';g.fillText('FINCHER    •    OVERLOOK    /    LEVEL 2',62,316);
  g.font='bold 28px Arial';g.fillText('EVENTS',w-163,91);
  for(let i=0;i<3;i++){
    g.font='bold 19px Arial';g.fillText(['Case study','Finance lab','Career panel'][i],w-165,185+i*84);
    g.font='19px Arial';g.fillText(['10 AM','1 PM','4 PM'][i],w-165,211+i*84);
  }
  for(let i=0;i<15;i++){
    g.fillStyle=i%2?'#559de1':'#6bbfee';
    const n=60+i*9+70*Math.sin(i*.53)**2;
    g.fillRect(722+i*29,339-n,19,n);
  }
}

export function furnish({M,box,beam,cyl,panel,block,label,geom,level,seats}) {
  const {wood,walnut,gold,iron,ink,shade,glow,plaster,milk,stone,finish}=M;
  const news=display(1400,440,overview),board=display(256,1024,directory), ticker=display(512,300,market);
  const silver=finish('#b4b6b9','metal',.43,.35), red=finish('#991a35'),blue=finish('#213d62');
  const fabric=['#53535a','#a48832','#759694','#393835'].map(c=>finish(c));
  for(const j of [-2,-1,1,2]) {
    const z=j*4.88-Math.sign(j)*1.52;
    box(iron,88.58,1.48,z,.21,2.8,.71);
    for(const s of [-1,1]) panel(board,88.58+.112*s,1.48,z,.68,2.72,s*pi/2);
    block(88.58,z,.25,.71,2.94);
  }
  function chair(x,y,z,s,up) {
    for(const dx of [-.226,.226])for(const dz of [-.21,.21])
      box(walnut,x+dx,y+.24,z+dz,.044,.48,.045);
    box(wood,x,y+.435,z,.52,.069,.52);
    box(up?ink:walnut,x,y+.479,z,.48,.047,.48);
    for(const dx of [-.23,.23]) beam(wood,[x+dx,y+.44,z+s*.21],[x+dx,y+1.03,z+s*.32],.026);
    box(wood,x,y+.797,z+s*.28,.49,.44,.057);
    box(up?ink:walnut,x,y+.794,z+s*.244,.418,.375,.021);
    box(up?ink:walnut,x,y+.794,z+s*.315,.418,.375,.021);
    shade(x,z,.86,.84,.63,up);
  }
  function desk(x,z,w,y,id) {
    const up=y>1;
    box(id%2?walnut:wood,x,y+.757,z,w,.082,1.31);
    box(walnut,x,y+.692,z,w-.12,.066,1.19);
    for(const side of [-1,1]) for(const k of [-1,1]) {
      beam(iron,[x+side*(w/2-.4),y,z+k*.56],[x+side*(w/2-.22),y+.707,z-k*.46],.036);
    }
    const count=Math.floor(w/.94);
    shade(x,z,w*1.36,2.61,.56,up);
    block(x,z,w,2.43,y+.99,y-.13);
    for(let j=0;j<count;j++) for(const s of [-1,1]) {
      const k=j*2+id+(s>0?1:0);
      const u=x+(.5+j-count/2)*w/count,v=z+s*(.934+.06*Math.sin(k*44));
      chair(u,y,v,s,up);
      if(k%3!==0 && k%7!==0) {
        seats.push([u,v-s*.065,y,s>0?pi:0,'study']);
        const t=z+s*.358;
        box(silver,u,y+.819,t,.434,.022,.289);
        box(ink,u,y+.834,t-s*.026,.386,.011,.155);
        box(iron,u,y+.964,t-s*.139,.434,.276,.019);
        box(silver,u,y+.964,t-s*.153,.432,.275,.01);
        panel(k%4?ticker:news,u,y+.964,t-s*.127,.408,.248,s>0?0:pi);
      } else if(k%2) {
        box(k%5?blue:red,u,y+.827,z+s*.35,.248,.057,.314,k*.29);
        box(milk,u,y+.863,z+s*.35,.238,.016,.3,k*.29);
      }
      if(k%5===0) {
        box(milk,u-.29,y+.804,z+.329*s,.19,.009,.267,.11*s);
        box(blue,u-.307,y+.814,z+.336*s,.015,.012,.183,-.27*s);
      }
      if(k%4!==0) {
        cyl(k%2?milk:blue,u+.32,y+.888,z+s*.434,.039,.176,.057,12);
        cyl(iron,u+.32,y+.98,z+s*.434,.061,.019,.061,12);
      }
    }
  }
  for (const s of [-1,1]) {
    desk(93.31,4.79*s,5.82,.034,5+s);
    desk(104.53,9.72*s,3.28,level,2+s);
    desk(94.76,18.19*s,4.72,level,7+s);
  }
  function cushion(m,x,y,z,l,h,w,r=.078) {
    geom(m,new RoundedBoxGeometry(l,h,w,2,r).translate(x,y,z));
    M.stamp(x,y,z,l,h,w);
  }
  // Clusters of upholstered club chairs and low brass-legged tables.
  for(const s of [-1,1]) for(const x of [92.06,96.45]) {
    const z=s*10.87;
    box(walnut,x,.44,z,2.12,.083,1.07);
    box(blue,x-.42,.51,z+.18,.35,.052,.26,.14);
    box(milk,x-.43,.547,z+.15,.327,.02,.236,-.07);
    cyl(milk,x+.5,.563,z-.12,.044,.153,.056);
    cyl(iron,x+.5,.647,z-.12,.061,.025);
    for(const a of [-1,1])for(const b of [-1,1])box(gold,x+a*.88,.226,z+b*.455,.036,.42,.036);
    block(x,z,2.5,3.96,1);
    shade(x,z,3.91,4.61,.42);
    for(const side of [-1,1]) for(const dx of [-.61,.61]){
      const u=x+dx,v=z+side*1.41;
      const mat=fabric[(side+s+(dx>0?1:0)+(x>94?1:0)+4)%4];
      box(iron,u,.19,v,.78,.29,.72);
      cushion(mat,u,.348,v,.94,.22,.88);
      cushion(mat,u,.48,v-.063*side,.73,.114,.69,.057);
      cushion(mat,u,.749,v+side*.36,.924,.68,.23,.11);
      cushion(mat,u,.816,v+side*.23,.65,.52,.14);
      for(const q of [-1,1]) cushion(mat,u+q*.408,.54,v,.16,.51,.813);
      shade(u,v,1.39,1.5,.67);
      if(side*s<0&&dx<0) seats.push([u,v-.215*side,.034,side>0?pi:0,'lounge']);
    }
  }
  // Bistro counter and the warm recess behind the end arch.
  box(walnut,94.61,1.87,20.48,9.61,3.7,.19);
  box(wood,94.5,.564,18.42,7.46,1.13,.91);
  box(stone,94.5,1.15,18.42,7.54,.095,1.03);
  block(94.5,19.26,7.59,2.7,1.78);
  for(let j=-30;j<=30;j++)box(walnut,94.5+j*.12,.57,17.95,.036,1.1,.04);
  // Back bar with a central menu and two lit bays for coffee tins.
  const menu=display(1200,480,(g,w,h)=>{
    g.fillStyle='#132834'; g.fillRect(0,0,w,h);
    g.strokeStyle='#d4a960'; g.lineWidth=3;
    g.strokeRect(15,15,w-30,h-30);
    g.textAlign='center';
    for (const [i,items] of [
      ['COFFEE','Espresso','Americano','Cappuccino','Vanilla latte'],
      ['COLD','Cold brew','Iced matcha','Peach tea','Lemonade'],
      ['BAKERY','Butter croissant','Blueberry muffin','Banana bread','Bagel']
    ].entries()) {
      const x=214+386*i;
      g.fillStyle='#edc387'; g.font='bold 41px Georgia'; g.fillText(items[0],x,101);
      g.fillRect(x-55,131,110,3);
      g.fillStyle='#fff6e9'; g.font='36px Georgia';
      items.slice(1).forEach((item,j)=>g.fillText(item,x,206+63*j));
    }
  });
  box(gold,94.5,2.34,20.28,3.85,1.57,.16);
  panel(menu,94.5,2.34,20.185,3.78,1.51,pi);
  for(const y of [1.27,1.92,2.57]) for(const s of [-1,1]){
    const x=94.5+s*3.1;
    box(wood,x,y,20.12,2.09,.074,.52);
    box(glow,x,y-.04,19.93,2.04,.035,.047);
    for(let j=0;j<10;j++) {
      const u=x+(j-4.5)*.19, h=j<4?.305:.238;
      cyl([red,blue,milk,gold][(Math.floor(j/4)+Math.round(y*3))%4],u,y+.04+h/2,20.06,.072,h,.072,12);
      cyl(gold,u,y+.04+h,20.06,.075,.026,.075,12);
      cyl(milk,u,y+.03+h*.54,20.06,.073,.038,.073,12);
    }
  }
  // Espresso machine, nested cups, point of sale and pastry cabinet.
  cushion(iron,96.84,1.44,18.46,1.13,.48,.57,.068);
  box(silver,96.84,1.51,18.17,1.08,.19,.03);
  box(gold,96.84,1.36,18.17,1.07,.028,.03);
  for(let j=0;j<6;j++){
    const x=96.42+j*.165;
    cyl(milk,x,1.742,18.42,.053,.125,.044);
    cyl(milk,x,1.802,18.42,.055,.022);
    for(let k=0;k<5;k++)cyl(j%2?blue:milk,95.41+j*.126,1.264+k*.021,18.44,.039,.132,.055,12);
  }
  box(ink,94.23,1.218,18.47,.38,.04,.28);
  box(iron,94.23,1.34,18.47,.108,.23,.1);
  cushion(iron,94.23,1.46,18.46,.396,.252,.079,.024);
  box(blue,94.23,1.46,18.412,.361,.22,.02);
  label('SMU',94.23,1.46,18.4,.198,.074,pi);
  for(const y of [1.24,1.49,1.74]) {
    box(iron,92.18,y,18.4,1.84,.036,.584);
    if(y>1.7)continue;
    for(let j=0;j<8;j++){
      const x=91.46+j*.206;
      cyl(walnut,x,y+.058,18.28,.052,.079,.069,10);
      geom(y>1.3?wood:gold,new T.SphereGeometry(.082,12,8).scale(1,.71,1).translate(x,y+.096,18.28));
    }
  }
  for(const x of [91.28,93.08])for(const z of [18.115,18.675])box(gold,x,1.49,z,.035,.52,.035);
  box(glow,92.18,1.708,18.145,1.74,.015,.03);
  panel(new T.MeshBasicMaterial({color:0xb9e6fc,transparent:true,opacity:.13,depthWrite:false}),92.18,1.49,18.098,1.77,.48,pi);
  for(const x of [91.87,97.21]){
    cyl(iron,x,3.33,18.3,.018,1.38);
    cyl(gold,x,2.7,18.3,.25,.296,.109);
    cyl(glow,x,2.56,18.3,.221,.043);
  }
  box(wood,94.55,3.36,-20.48,8.74,.79,.32);
  label('B01    /    B02    /    B03',94.55,3.36,-20.308,3.55,.32,0);
  for(const s of [-1,1]){
    box(wood,94.55+s*3.06,1.5,-20.49,2.62,3.04,.32);
    box(gold,94.55+s*1.78,1.5,-20.28,.063,3.04,.08);
    panel(board,94.55+s*2.79,1.67,-20.31,.56,2.19,0);
  }
  label('JUSTIN B. COX FAMILY COMMONS OVERLOOK',108.03,7.61,0,7.06,.312);
  box(iron,108.01,6.18,0,.11,2.15,6.93);
  panel(display(1400,440,overview),107.945,6.18,0,6.81,2.01);
  const painting=display(512,614,campus);
  for(const s of [-1,1]) for(const x of [94.55,104.66]){
    const z=s*20.54;
    box(walnut,x,6.12,z,1.89,2.21,.136);
    box(gold,x,6.12,z-s*.104,1.83,2.16,.094);
    box(ink,x,6.12,z-s*.166,1.69,2.02,.041);
    panel(painting,x,6.12,z-s*.201,1.61,1.94,s>0?pi:0);
    box(gold,x,7.31,z-.34*s,.88,.082,.108);
    box(glow,x,7.258,z-.34*s,.83,.031,.071);
  }
}
