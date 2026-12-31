import { hall, sides, gold, ivory, blue, red, walnut } from './hallKit.js';

export function build(site) {
  const floor=(x,z)=>z<=-7?3.6:Math.abs(x)<4 && z<0?-z*3.6/7:0;
  const {box,solidBox,column,tiles,stairs,sign,windows,glow,finish}=hall(site,24,10,6,floor);
  const timber='#c28c58', cloth='#647789';
  box(0,-.12,0,24,.24,32,tiles('#f6f1e8'));
  box(0,1.8,-11.5,24,3.6,9,tiles('#be8556',true));
  windows(-14,13,7.4,3.8,false);
  stairs(0,-7,3.6,8,timber);
  for(let x=-11.7;x<12;x+=.38) box(x,9.74,0,.16,.52,32,timber);
  for(let z=-14;z<15;z+=5) box(0,9.36,z,16,.09,.14,glow);
  sign('SMU    HUGHES-TRIGG',0,8.65,-6.77,8,1.12,ivory,red);
  for(const s of sides) {
    for(let j=0;j<3;j++) {
      const z=3+j*3.3,x=s*8.6;
      solidBox(x,.42,z,2.85,.84,1.15,timber);
      for(const a of sides) {
        solidBox(x,.26,z+a,2.9,.52,.62,cloth);
        box(x,.76,z+a*1.26,2.9,.6,.17,j%2?blue:red);
      }
      box(s*10,7,z,1.52,4,.09,j%2?red:blue);
      sign('SMU',s*10,6.5,z+.07,1.4,.65,j%2?red:blue);
    }
    for(const x of [5,9]) {
      column(s*x,4,-11,.22,.8,walnut);
      column(s*x,4.43,-11,2,.1,timber);
      for(const a of sides) {
        solidBox(s*x,3.87,-11+a*1.24,.66,.54,.64,cloth);
        box(s*x,4.34,-11+a*1.51,.66,.52,.12,blue);
      }
    }
    sign(s<0?'HILLTOP LIVE':'MUSTANG WEEK',s*7,2.6,-6.76,4,1.2,s<0?blue:red);
  }
  solidBox(0,4.17,-14,7,1.14,1.5,walnut);
  box(0,4.8,-14,7.2,.15,1.68,ivory);
  sign('THE VARSITY',0,6,-15.8,6,1.12,red);
  solidBox(-9,2,-5.8,4.5,4,1.7,tiles('#e6d7c4'));
  box(-9,1.18,-4.9,3,1.72,.16,'#281d1a');
  for(let i=0;i<14;i++) box(-10.3+i*.2,.68,-4.78,.13,.48+.23*Math.sin(i*5),.12,glow,0,.26);
  box(-9,2.26,-4.83,4.8,.2,.53,gold);
  for(const x of [-10.4,-7.6]) {
    solidBox(x,.24,-2.2,1.1,.48,1.1,cloth);
    box(x,.73,-1.73,1.1,.53,.19,cloth);
    for(const a of sides) box(x+a*.49,.55,-2.2,.15,.41,1.1,cloth);
  }
  return finish();
}
