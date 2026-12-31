import { hall, gold, ivory, walnut, sides } from './hallKit.js';

export function build(site) {
  const floor=(x,z)=>z<=3?3.4:Math.abs(x)<3.5 && z<10?(10-z)*3.4/7:0;
  const {box,ring,column,solidBox,stairs,desk,sign,tiles,texture,glow,finish}=hall(site,20,11,3,floor,'#fcf9ee');
  const stone=tiles('#e9d3b7');
  box(0,-.1,0,20,.2,36,stone);
  box(0,1.7,-7.5,20,3.4,21,tiles('#c79158',true));
  stairs(10,3,3.4,7,stone,3);
  desk(6.9,11,'MEADOWS MUSEUM');
  sign('SPANISH GALLERIES',0,8.28,3.25,6,.71,'#65323b');
  for(let z=-15;z<3;z+=6) {
    box(0,10.85,z,14,.25,4.4,ivory);
    box(0,10.7,z,13,.09,3.6,glow);
    for(let x=-6;x<=6;x+=2) box(x,10.62,z,.06,.09,3.6,gold);
  }
  box(0,7.1,-17.91,19.9,7.4,.14,'#682838');
  // Original small oil-study compositions. Layer broken strokes over a
  // coloured ground to suggest drapery, sky and faces at viewing distance.
  function painting(i) {
    return texture(256,320,c=>{
      const palette=['#231910','#652b24','#41627b','#b66b47','#f4cf9c','#e3d7b2'];
      let seed=i+45;
      const rand=()=> (seed=seed*48271%2147483647)/2147483647;
      c.fillStyle=palette[i%3]; c.fillRect(0,0,256,320);
      for(let k=0;k<1100;k++) {
        const x=rand()*256,y=rand()*320;
        c.globalAlpha=.08+rand()*.17;
        c.fillStyle=palette[y<150?(k+i)%6:k%3];
        c.fillRect(x,y,rand()*23,rand()*14);
      }
      c.globalAlpha=.93;
      for(let j=0;j<(i%3)+1;j++) {
        const x=128+(j-i%3/2)*76,y=81+rand()*78;
        for(const [dx,dy,w,h,col] of [[0,105,65,106,1+i%3],[-6,0,30,42,0],[3,2,22,32,4],[11,-4,6,3,0],[23,80,32,12,5]]) {
          c.fillStyle=palette[col]; c.beginPath();
          if(i===4) { c.moveTo(x+dx-w,y+dy); c.lineTo(x+w,y-h); c.lineTo(x+dx,y+dy+h); }
          else c.ellipse(x+dx,y+dy,w,h,-.32,0,Math.PI*2);
          c.fill();
        }
      }
      for(let k=0;k<5000;k++) {
        c.fillStyle=k%2?'#ffffff12':'#100d0924';
        c.fillRect(rand()*256,rand()*320,6,2);
      }
    },.26);
  }
  for(const [i,name] of ['Goya','Velázquez','El Greco','Murillo','Picasso'].entries()) {
    const side=i<3?0:i===3?-1:1, x=side?side*9.8:(i-1)*5.7,z=side?-8:-17.65, yaw=-side*Math.PI/2;
    for(const [offset,w,h,color] of [[0,3.36,4.16,walnut],[.06,3.28,4.08,gold],[.12,2.97,3.77,'#6c411c'],[.17,2.88,3.68,gold],[.22,2.72,3.52,painting(i)]])
      box(x-side*offset,6.4,z+(side?0:offset),w,h,.055,color,yaw);
    sign(name,x-side*.23,4.08,z+(side?0:.23),1.23,.34,ivory,walnut,yaw);
  }
  for(const s of sides) {
    solidBox(s*5,3.65,-6,1.12,.5,4.1,walnut);
    box(s*5,3.96,-6,1.2,.16,4.18,'#3c2920');
  }
  solidBox(0,4,-8,2,1.2,2,ivory);
  column(0,4.74,-8,1.23,.28,walnut);
  ring(0,6,-8,1.22,.22,gold);
  ring(.42,6.88,-8,.72,.16,'#38645e');
  return finish();
}
