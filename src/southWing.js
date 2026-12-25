import * as T from 'three';
import { center, levelAt, southRooms } from './classrooms.js';

const pi=Math.PI, oak='#b48554', trim='#f6efe1', dark='#202127', brass='#bd9052',
  plaster='#ded6cd', warm='#ffddad', steel='#868587', ink='#38363b';

// Southern rooms in the film, looking from the concourse towards +Z.
// The room widths are constrained by Fincher's existing stair enclosure.
export function southWing({box,round,tube,wall,opening,block,shadow,lamp,item,panel,
  placard,screenTexture,taskChair,seats,begin,finish,add,shell}) {
  const [lab,theater,study]=southRooms;
  const ticker=screenTexture(1536,96,(g,w,h)=>{
    g.fillStyle='#111823'; g.fillRect(0,0,w,h);
    ['DAL','TXN','LUV','F','XOM','T'].forEach((s,i)=>{
      g.fillStyle='white';g.font='bold 35px Arial';g.fillText(s,22+i*256,39);
      g.fillStyle=i%3===1?'#ff8480':'#5bf1bd';g.font='32px monospace';
      g.fillText(['48.71 +1.24','208.62 -1.12','35.29 +0.58','11.41 +0.05','120.13 -0.28','22.06 +0.14'][i],22+i*256,79);
    });
  });
  const market=screenTexture(896,472,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,w,h);
    grad.addColorStop(0,'#091732');grad.addColorStop(1,'#193581');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    g.fillStyle='#fff';g.font='bold 34px Georgia';g.fillText('SMU   /   COX',30,53);
    g.font='21px Arial';g.fillStyle='#bae0ff';g.fillText('EQUITIES      •      MARKET OVERVIEW',442,52);
    g.lineWidth=1.5;g.strokeStyle='#4664aa';
    for(let y=90;y<455;y+=50)g.strokeRect(30,y,577,48);
    for(let i=0;i<2;i++){
      g.beginPath();
      for(let j=0;j<140;j++)g.lineTo(31+j*4.12,377-j*(1.6-i*.6)+34*Math.sin(j*.14+i)+11*Math.sin(j*2.19)+8*Math.cos(j*.88));
      g.lineWidth=4;g.strokeStyle=i?'#ba96ff':'#53e3ff';g.stroke();
    }
    for(let i=0;i<12;i++){
      g.fillStyle='#bdcced';g.fillRect(643,i*29+94,76,10);
      g.fillStyle=i%3?'#4edbc7':'#e78491';g.fillRect(745,i*29+94,49+31*Math.sin(i*4),10);
    }
  });
  const desktop=screenTexture(512,276,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,w,h);
    sky.addColorStop(0,'#bae5ff');sky.addColorStop(1,'#96a6fa');
    g.fillStyle=sky;g.fillRect(0,0,w,h);
    for(let i=0;i<24;i++){
      const r=i*.093;
      g.beginPath();g.ellipse(249+Math.sin(r*4)*53,148,115,36+r*13,r,0,2*pi);
      g.fillStyle='hsl('+(223+i)+',78%,'+(31+Math.sin(r*7)*13)+'%)';g.fill();
      g.lineWidth=3;g.strokeStyle='#687eff';g.stroke();
    }
    g.fillStyle='#e5f6ff';g.fillRect(0,254,w,22);
    for(let j=0;j<6;j++){
      g.fillStyle='white';g.fillRect(12,10+j*38,14,17);
      g.fillStyle=['#5070ee','#20766c','#9753bd'][j%3];g.fillRect(188+j*24,259,12,12);
    }
  });
  const monitor=new T.PlaneGeometry(.506,.279).rotateY(pi);
  const seatBack=new T.BoxGeometry(1,1,1,6,1,1);
  const pos=seatBack.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)-pos.getX(i)**2*.23);
  seatBack.computeVertexNormals();
  for(const r of southRooms) {
    shell();
    const x=center(r), w=r.right-r.left, half=w/2, rows=r.rows;
    const height=r===study?4.85:r===theater?4.45:4;
    // Recessed entry with room signs on both sides of the opening.
    for(const s of [-1,1]) {
      const length=half-1.11, u=x+s*(half-length/2);
      wall(u,316.26,length,.22,height);
      box(oak,u,1.73,316.09,length,3.46,.13,0,'wood');
      box(dark,u,.072,316.01,length,.14,.05);
      wall(x+s*(half-.09),323.25,.18,14.12,height,-1.55);
    }
    wall(x,330.21,w,.22,height,-1.55);
    opening(x,316.26,2.22,0,height);
    panel(placard(r.id+'   '+r.name,'COX SCHOOL OF BUSINESS'),x-2.58,1.57,315.998,2.17,.59,pi);
    panel(placard(r.id,r.topic.toUpperCase()),x,2.987,316.108,1.94,.53,pi);
    panel(placard('EXIT','LOWER LEVEL'),x,2.987,316.409,1.42,.39);
    for(let i=0;i<=rows.length;i++) {
      const a=i?rows[i-1]-.53:316.2, b=i<rows.length?rows[i]-.53:330.26;
      const y=-r.rise*i;
      box(r===study?'#bfb9b1':r===theater?'#71444a':'#414859',x,y-.109,(a+b)/2,w,.218,b-a,0,'carpet');
      if(i)box(steel,x,y+r.rise-.011,a-.019,w,.023,.037,0,'metal');
    }
    finish();
    begin(r);
    box(trim,x,height+.09,323.2,w,.18,14.35);
    if(r===study) {
      gallery(x,half);
    } else {
      const y=levelAt(x,329), isLab=r===lab;
      // Bent tracks are made of tangent sections, following the audience.
      for(let i=0;i<4;i++)for(let j=-10;j<=10;j++){
        const pitch=(w-1.92)/21, dx=pitch*j, z=318.4+i*3.3+dx*dx*.018;
        box(ink,x+dx,height-.009,z,pitch*1.04,.025,.061,-.036*dx);
        if(j%2===0)tube(trim,x+dx,height-.025,z+.135,.068,.039,'lamp');
      }
      for(const s of [-1,1]){
        const u=x+s*(half-.33);
        for(let k=0;k<5;k++) {
          const z=317.6+k*2.76, bottom=levelAt(x,z+1.38);
          box(oak,u,(height+bottom)/2,z,.34,height-bottom,.54,0,'wood');
          box(oak,u,height-.19,z+1.27,.36,.38,2.6,0,'wood');
          lamp(u-s*.19,height-.39,z+1.32,.073,2.64,warm);
          box('#c1b4a5',u+s*.07,1.81,z+1.38,.12,2.97,2.05);
        }
        if(isLab)panel(ticker,u-s*.195,3.29,323.1,10.7,.612,-s*pi/2);
        else {
          tube(steel,x+s*1.77,4.09,325.31,.04,.75);
          round(trim,x+s*1.77,3.62,325.31,.68,.22,.49);
          box(dark,x+s*1.77,3.65,325.56,.16,.12,.04);
        }
      }
      const sw=isLab?10.74:7.38;
      box(oak,x,(height+y)/2,329.9,sw+.89,height-y,.39,0,'wood');
      box(dark,x,2.69,329.63,sw+.15,2.13,.18);
      if(isLab) {
        for(let j=-1;j<=1;j++)panel(j?desktop:market,x+j*sw/3,2.69,329.53,sw/3-.03,1.99,pi);
        box(trim,x,.68,329.654,7.8,1.32,.048);
        lamp(x,1.42,329.48,8.1,.157,warm);
      } else {
        box('#cec6c4',x,2.69,329.529,sw,1.99,.038);
        box(ink,x,3.83,329.56,sw+.37,.15,.33);
      }
      const podium=x-2.73;
      box(oak,podium,y+.528,328.64,1.28,1.056,.69,0,'wood');
      box(dark,podium,y+1.08,328.64,1.44,.067,.76);
      box(dark,podium,y+1.23,328.71,.49,.26,.045);
      block(podium,328.64,1.41,.77,y,1.31);
      shadow(podium,y,328.64,2.12,1.24);
      if(isLab)trading(x,rows,r);
      else auditorium(x,rows);
    }
    finish();
  }

  function auditorium(x,rows) {
    // A pale curved apron around the stage and rising capped side walls.
    for(const s of [-1,1]){
      for(let i=0;i<8;i++){
        const u=i*.781+.397, v=327.31-.009*u*u;
        box(trim,x+s*(1.02+u),-.879,v,.792,.844,.17,.018*u*s);
        box(oak,x+s*(1.02+u),-.43,v,.792,.083,.226,.018*u*s,'wood');
      }
      block(x+s*4.14,327.11,6.26,.553,-1.28,1.04);
      for(const z of rows){
        const y=levelAt(x,z);
        box(trim,x+s*7.802,y+.499,z,.116,.99,1.06);
        box(oak,x+s*7.802,y+1.003,z,.173,.062,1.09,0,'wood',.149);
        block(x+s*7.802,z,.16,1.06,y,1.04);
      }
    }
    box(oak,x,-.874,329.07,3.52,.814,.756,0,'wood');
    box(dark,x,-.436,329.07,3.62,.074,.812);
    block(x,329.07,3.64,.839,-1.28,.95);
    for(const s of [-1,1]){
      box(ink,x+s*.62,-.221,329.01,.567,.323,.054);
      box(steel,x+s*.62,-.331,329.043,.067,.227,.033);
    }
    const red='#ba1036';
    for(const z of rows)for(const s of [-1,1]) {
      const y=levelAt(x,z);
      for(let j=0;j<10;j++) {
        // Paired banks with side and central aisles. Stow the seats upright.
        const u=x+s*(1.12+j*.682);
        item(seatBack,oak,u,y+.645,z-.217,.602,.74,.082,0,'wood',-.128);
        item(seatBack,red,u,y+.669,z-.152,.563,.74,.119,0,'solid',-.128);
        round(red,u,y+.464,z+.088,.557,.139,.49);
        box(ink,u,y+.237,z-.063,.134,.432,.278);
        for(const d of [-1,1]){
          box(ink,u+d*.304,y+.31,z,.039,.57,.14);
          round(oak,u+d*.304,y+.63,z+.034,.064,.073,.51);
        }
        shadow(u,y,z,1.1,1.21,.68);
      }
      block(x+s*4.186,z,6.81,.73,y,1.026);
      lamp(x+s*7.81,y+.049,z-.43,.147,.046,warm);
    }
  }

  function trading(x,rows,r) {
    const screens=[[],[]];
    for(const z of rows)for(const s of [-1,1]) {
      const y=levelAt(x,z), u=x+s*3.34;
      box(trim,u,y+.766,z,4.87,.068,.739);
      box(oak,u,y+.49,z+.254,4.85,.491,.053,0,'wood');
      for(const d of [-1,1])box(ink,u+d*2.22,y+.36,z,.08,.72,.64);
      block(u,z-.276,4.91,1.32,y,1.24);
      for(let j=-2;j<=2;j++) {
        const a=u+j*.95,k=rows.indexOf(z)*5+j+2+(s>0?20:0);
        box(dark,a,y+.818,z+.115,.28,.026,.171);
        box(steel,a,y+.937,z+.147,.056,.25,.044);
        box(dark,a,y+1.083,z+.116,.54,.315,.045);
        box(ink,a,y+.817,z-.168,.388,.021,.141);
        screens[k%7===3||k%5===1?0:1].push(new T.Matrix4().makeTranslation(a,y+1.083,z+.091));
        // Use the common mesh-back office chair, without the laptop.
        taskChair(r,(du,dv)=>[a-du,z-dv],y,pi,0,.715);
        if(k%7===3)seats.push({x:a,z:z-.715,y,yaw:0,pose:'study',room:r});
      }
    }
    screens.forEach((list,j)=>{
      const instances=new T.InstancedMesh(monitor,j?desktop:market,list.length);
      list.forEach((m,i)=>instances.setMatrixAt(i,m));
      add(instances);
    });
  }

  function gallery(x,half) {
    // A shallow barrel vault with transverse plaster ribs.
    const vault=new T.CylinderGeometry(1,1,1,42,1,true,-.91,1.82)
      .rotateX(-pi/2);
    // Reverse the winding to expose the inside of the shell.
    const indices=vault.index.array;
    for(let i=0;i<indices.length;i+=3)[indices[i],indices[i+1]]=[indices[i+1],indices[i]];
    vault.computeVertexNormals();
    item(vault,trim,x,-1.11,323.21,5.93,5.93,13.91);
    for(const z of [317.49,321.2,324.91,328.62])item(vault,plaster,x,-1.11,z,5.84,5.84,.173);
    for(const s of [-1,1]) {
      const edge=x+s*(half-.45);
      for(let k=0;k<4;k++) {
        const z=317.49+k*3.71;
        box('#fcf6ed',edge,1.47,z,.66,2.94,1.32);
        box('#988878',edge-s*.083,1.42,z,.54,2.62,1.17);
        box(trim,edge,.127,z,.81,.25,1.51);
        box(trim,edge,2.82,z,.81,.27,1.51);
        for(let j=0;j<6;j++){
          box(trim,edge-s*.225,.28+j*.41,z,.35,.045,1.19);
          for(let b=0;b<8;b++){
            const h=.19+.118*Math.abs(Math.sin(k*30+j*12+b*4));
            if((j*3+b+k)%7<2)continue;
            box([oak,'#3a5370',dark,'#842230',trim][(j+b+k)%5],edge-s*.274,.302+j*.41+h/2,z-.49+b*.14,.167,h,.104);
          }
        }
        if(k<3) {
          const u=edge+s*.112;
          box('#88939a',u,1.31,z+1.855,.11,2.56,2.25);
          for(const q of [-1,0,1])box(trim,u-s*.074,1.31,z+1.855+q*1.08,.121,2.57,.067);
          box(trim,u,2.64,z+1.855,.36,.19,2.27);
          box(trim,u,2.97,z+1.855,.67,.21,3.74);
        }
      }
      for(let i=0;i<3;i++){
        const z=319.17+i*3.54, u=x+s*2.12;
        round(trim,u,.756,z,1.91,.087,1.151);
        tube(steel,u,.36,z,.084,.72);
        block(u,z,1.91,2.39,0,.85);
        shadow(u,0,z,3.1,2.17);
        for(const d of [-1,1])for(const side of [-1,1]){
          const a=u+.446*d;
          taskChair(study,(du,dv)=>[a+du*side,z+dv*side],0,side>0?0:pi,11+i*7+side*3+d+(s>0?17:0),.872);
        }
      }
    }
    for(const z of [319.2,322.84,326.48]) {
      tube(brass,x,4.45,z,.031,.694);
      for(let j=0;j<4;j++){
        const a=j*pi/2;
        box(brass,x+.498*Math.sin(a),3.857,z+.498*Math.cos(a),.017,.019,1.12,a,'metal',.467);
      }
      for(let j=0;j<20;j++){
        const a=pi*j/10, u=x+1.01*Math.sin(a),v=z+1.01*Math.cos(a);
        box(brass,u,3.61,v,.339,.138,.073,a,'metal');
        if(j%2===0)tube(trim,u,3.63,v,.074,.36,'lamp');
      }
    }
    for(const s of [-1,1]) {
      const u=x+s*3.17;
      box(trim,u,1.38,330.04,1.58,2.76,.19);
      box('#716052',u,1.31,329.916,1.39,2.62,.08,0,'wood');
      box(brass,u-s*.52,.96,329.837,.24,.045,.083);
      box(trim,u,2.78,330.017,1.68,.103,.266);
    }
    box(trim,x,2.85,330.041,3.97,.066,.173);
    for(const s of [-1,1])box(trim,x+s*1.95,1.45,330.041,.066,2.81,.173);
    box(oak,x,.76,329.21,5.91,.08,1.05,0,'wood');block(x,328.94,5.91,1.86,0,1.23);
    for(let i=-3;i<=3;i++){
      box(ink,x+i*.824,1.02,329.35,.081,.49,.084);
      box(dark,x+i*.824,1.24,329.31,.812,.448,.056);
      box(ink,x+i*.824,.819,328.942,.441,.032,.186);
      box(trim,x+i*.824+.406,1.131,329.21,.028,.671,.949);
      if(i%2===0)taskChair(study,(u,v)=>[x+i*.824-u,329.21-v],0,pi,0,.853);
      panel(i%3?desktop:market,x+i*.824,1.24,329.28,.797,.418,pi);
    }
  }
}
