import { hall, sides, red, blue, ivory, gold } from './hallKit.js';

export function build(site) {
  const {box,column,ring,solidBox,block,texture,tiles,glass,glow,sign,portal,finish}=hall(site,54,22,23,undefined,'#222939');
  const crimson='#cf1237';
  const mustang=c=>{
    c.fillStyle=crimson;
    c.beginPath();
    for(const [x,y] of [[-110,-14],[-72,-43],[-30,-34],[26,-38],[59,-74],[87,-77],[84,-65],[112,-43],[102,-34],[77,-43],[53,-8],[87,9],[62,42],[68,16],[34,13],[82,59],[67,59],[7,17],[-29,12],[-88,55],[-104,51],[-54,4],[-81,14],[-123,7],[-83,1],[-61,-21]]) c.lineTo(x,y);
    c.closePath(); c.fill();
  };
  const court=texture(768,1280,c=>{
    for(let i=0;i<96;i++) for(let j=-1;j<10;j++) {
      c.fillStyle=['#eabd82','#e8b576','#efc98e','#e5ba7d'][(i*17+j*7+Math.floor(i/3)+8)%4];
      c.fillRect(i*8,j*128+(i*37)%128,8,128);
    }
    c.translate(384,640);
    c.lineWidth=4; c.strokeStyle=blue;
    c.strokeRect(-305,-573,610,1146);
    c.beginPath(); c.moveTo(-305,0); c.lineTo(305,0); c.stroke();
    c.beginPath(); c.arc(0,0,74,0,Math.PI*2); c.stroke();
    mustang(c);
    for(let end=0;end<2;end++) {
      c.rotate(Math.PI);
      c.fillStyle=blue; c.fillRect(-75,-573,150,232);
      c.fillStyle=crimson; c.fillRect(-69,-567,138,220);
      c.beginPath(); c.arc(0,-341,73,0,Math.PI*2); c.stroke();
      c.beginPath(); c.moveTo(-264,-573); c.lineTo(-264,-449);
      c.arc(0,-509,271,Math.PI-.224,.224,true); c.lineTo(264,-573); c.stroke();
      c.fillStyle=blue; c.font='bold 31px Georgia'; c.textAlign='center';
      c.fillText('DAVID B. MILLER COURT',0,-592);
    }
  });
  court.map.anisotropy=4;
  box(0,-.12,0,54,.22,64,tiles('#bdb7ad'));
  box(0,0,0,19.2,.025,32,court);
  portal(23,7,tiles('#aa5744',false,true));
  const crest=texture(256,256,c=>{
    c.fillStyle=ivory; c.fillRect(0,0,256,256);
    c.translate(128,116); mustang(c);
    c.font='bold 50px Georgia'; c.textAlign='center'; c.fillStyle=blue; c.fillText('SMU',0,100);
  });
  for(const s of sides) {
    box(s*5.5,2.8,23.26,3,3,.09,crest);
    box(s*9,3,23.33,3,6,.1,glass);
    solidBox(0,1.65,s*15.46,.8,3.3,.94,blue);
    box(0,3.47,s*14.28,.28,.3,2.33,blue);
    box(0,3.48,s*13.12,1.83,1.07,.07,glass);
    for(const a of sides) {
      box(a*.9,3.48,s*13.12,.05,1.1,.11,ivory);
      box(0,3.48+a*.53,s*13.12,1.86,.05,.11,ivory);
    }
    ring(0,3.05,s*12.82,.23,.031,'#fe511a',Math.PI*2,true);
    for(let i=0;i<10;i++) column(.19*Math.sin(i*.628),2.86,s*12.82+.19*Math.cos(i*.628),.015,.38,ivory);
    solidBox(10,.36,s*6,1,.72,6,blue);
    box(10.44,.9,s*6,.12,.73,6,red);
    // Each bank has a continuous riser with aisles breaking the seat runs.
    block(s*18.8,0,14,35);
    for(const a of sides) block(a*10.75,s*20,14.5,6);
    for(let row=0;row<17;row++) {
      const h=.48*(row+1), x=12.3+row*.79, z=17.6+row*.77;
      box(s*x,h/2,0,.8,h,35,'#51545d');
      for(const a of sides) box(a*10.75,h/2,s*z,14.5,h,.78,'#51545d');
      for(let i=-26;i<=26;i++) {
        if(i%10===0) continue;
        const u=i*.65,col=row<6 || row===14?crimson:blue;
        box(s*x,h+.44,u,.21,.73,.57,col);
        box(s*(x-.16),h+.2,u,.46,.13,.57,col);
        if(Math.abs(u)>3.6) {
          box(u,h+.44,s*z,.57,.73,.21,col);
          box(u,h+.2,s*(z-.16),.57,.13,.46,col);
        }
      }
    }
    for(let i=-3;i<=3;i++) {
      box(s*15,15,i*4.7,2.54,4,.1, i%2?red:blue,Math.PI/2);
      sign('SMU',s*14.92,15.6,i*4.7,2,.75,i%2?red:blue,ivory,-s*Math.PI/2);
      sign('CHAMPIONS',s*14.92,14.5,i*4.7,2,.45,blue,gold,-s*Math.PI/2);
    }
  }
  for(let z=-20;z<=20;z+=5) {
    box(0,20,z,54,.54,.4,'#434c5c');
    for(let x=-16;x<=16;x+=4) column(x,19.58,z,.94,.32,glow);
  }
  column(0,16,0,.44,12,'#333744');
  box(0,10,0,6,4,6,blue);
  for(let i=0;i<4;i++) {
    const yaw=i*Math.PI/2;
    for(const [y,label,bg] of [[11,'SMU   MUSTANGS',red],[9.4,'72    2:16    68','#07111e']])
      sign(label,3.05*Math.sin(yaw),y,3.05*Math.cos(yaw),5.9,1.53,bg,ivory,yaw);
  }
  return finish();
}
