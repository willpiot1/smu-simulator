import { hall, sides, red, gold, ivory, walnut } from './hallKit.js';

export function build(site) {
  const floor=(x,z)=>Math.max(0,Math.min(1.2,(z+10)*.05),Math.min(1,(-z-12)*.5));
  const {box,column,ring,block,portal,coffers,chandelier,tiles,glow,sign,finish}=hall(site,28,15,14,floor);
  box(0,.6,17.5,28,1.2,7,tiles('#e6dbce'));
  portal(14,6,ivory,1.2);
  ring(0,5,14.3,3,.17,gold,Math.PI);
  sign('McFARLIN   •   1926',0,6.12,14.26,4,.63,walnut);
  coffers(gold);
  for(const z of [-6,4,12]) chandelier(z,10.8);
  box(0,-.07,-15.5,28,.12,11,red);
  for(let i=0;i<48;i++) {
    const z=-9.75+i*.5;
    box(0,floor(0,z)-.06,z,28,.12,.5,red);
  }
  for(let row=0;row<16;row++) {
    const z=-8+row*1.32, y=floor(0,z);
    for(const s of sides) {
      block(s*6.15,z,9.5,.73,y+1.15);
      for(let j=0;j<14;j++) {
        const x=s*(1.68+j*.69);
        box(x,y+.28,z,.39,.56,.36,walnut);
        box(x,y+.51,z,.61,.16,.6,'#ae1830');
        box(x,y+.84,z+.26,.61,.82,.19,'#81102a');
        box(x,y+.76,z+.36,.49,.52,.03,'#631329');
        box(x+s*.32,y+.69,z,.08,.09,.68,walnut);
      }
    }
  }
  for(const s of sides) {
    for(let z=-9;z<14;z+=5) {
      column(s*13.48,6.7,z,.82,13.4,ivory);
      column(s*13.48,13.35,z,1.22,.64,gold);
      box(s*13.85,6.3,z+2.5,.2,5,3.8,walnut);
      box(s*13.28,4.3,z+2.5,1.42,1.35,4.1,ivory);
      box(s*13.28,5,z+2.5,1.48,.14,4.2,gold);
    }
    for(let x=5;x<=12;x+=3) {
      box(s*x,4.4,14.34,.15,.91,.25,gold);
      column(s*x,4.86,14.59,.31,.71,glow);
    }
    for(let i=0;i<24;i++) {
      const x=s*(6.8+i*.23);
      column(x,5.9,-15+.26*Math.sin(i*2),.52,9.8,i%2?'#68132b':red);
    }
    for(let x=9;x<=11;x++) {
      column(s*x,5.3,-14,.91,9.4,ivory);
      column(s*x,9.8,-14,1.14,.64,gold);
    }
  }
  for(let i=-22;i<=22;i++) {
    const x=i*.6,z=8.2-x*x*.027,yaw=Math.atan(.054*x);
    box(x,5.4,(z+14)/2,.64,.58,14-z,ivory);
    box(x,6.1,z,.69,1.5,.32,ivory,yaw);
    box(x,6.86,z,.71,.14,.38,gold,yaw);
    box(x,6.1,z-.2,.46,.89,.07,gold,yaw);
  }
  const stage=tiles('#b47846',true);
  for(let j=0;j<5;j++) box(0,.1*(j+1),-16.5-j*.2,28,.2*(j+1),9-j*.4,j===4?stage:walnut);
  box(0,6,-20.86,27,10,.18,'#281526');
  box(0,10.94,-15,26,2.5,.6,red);
  for(let i=-30;i<=30;i++) {
    const x=i*.4,y=10.16+2.8*Math.cos(x*.131);
    box(x,y,-14,.44,.48,.56,gold,0,-.35*Math.sin(x*.131));
    box(x,(15+y)/2,-14.45,.43,15-y,.4,ivory);
    if(i%3===0) column(x*.62,1.08,-14.2,.19,.15,glow);
  }
  return finish();
}
