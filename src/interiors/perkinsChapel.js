import { hall, sides, gold, ivory, red, walnut } from './hallKit.js';

export function build(site) {
  const floor=(x,z)=>Math.min(.6,Math.max(0,(-9-z)*.5));
  const {box,column,solidBox,tiles,portal,windows,chandelier,glow,finish}=hall(site,16,10,10,floor);
  box(0,-.1,0,16,.2,32,tiles('#cf9b69',true));
  portal(10,4,tiles('#b25e46',false,true));
  windows(-12,8,4.9,6);
  box(0,.018,.5,2.45,.035,19,red);
  for(const s of sides) {
    for(let i=0;i<10;i++) {
      const z=7-i*1.55;
      solidBox(s*4,.48,z,4.8,.12,.6,walnut);
      box(s*4,.61,z+.28,4.8,.81,.09,ivory);
      box(s*4,1.04,z+.28,4.87,.085,.13,walnut);
      for(const t of sides) {
        box(s*4+t*2.36,.52,z,.13,1.04,.73,ivory);
        box(s*4+t*2.36,1.05,z,.17,.08,.77,walnut);
      }
    }
    for(let z=-15;z<10;z+=.42) box(s*7.66,9.25,z,.4,.27,.19,ivory);
    for(const x of [2.8,6.3]) {
      column(s*x,4.7,-13,.82,8.2,ivory);
      for(let j=0;j<12;j++) column(s*x+.39*Math.cos(j*.524),4.7,-13+.39*Math.sin(j*.524),.085,7.7,'#e3d9c4');
      for(const y of [.87,8.55]) box(s*x,y,-13,1.14,.5,1.14,ivory);
    }
    solidBox(s*4.6,1.28,-11.1,1.22,1.36,1,walnut);
    box(s*4.6,2,-11.1,1.4,.14,1.13,gold);
    box(s*4.6,1.3,-10.59,.89,.85,.04,'#9c5e3f');
    box(s*4.55,3.6,-14.6,3.4,.4,2,walnut);
    for(let i=-7;i<=7;i++) {
      const h=4.75-Math.abs(i)*.39;
      column(s*4.55+i*.18,3.8+h/2,-14,.16,h,i%3?'#c2c8cc':gold);
      column(s*4.55+i*.18,4.35,-14,.17,.09,walnut);
    }
    column(s*1.25,1.96,-12,.1,.66,ivory);
    column(s*1.25,2.33,-12,.08,.14,glow);
  }
  for(let i=0;i<4;i++) box(0,.075*(i+1),-12.5-i*.15,16,.15*(i+1),7-i*.3,ivory);
  solidBox(0,1.12,-12,3.5,1.04,1.15,walnut);
  box(0,1.66,-12,3.7,.08,1.25,ivory);
  box(0,4.18,-14,.2,3.6,.16,gold);
  box(0,4.95,-14,2.06,.2,.16,gold);
  for(const z of [-6,1,7]) chandelier(z,6.4);
  return finish();
}
