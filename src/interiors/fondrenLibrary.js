import { hall, sides, gold, ivory, walnut } from './hallKit.js';

export function build(site) {
  const rise=3.6, top=6, foot=13;
  const floor=(x,z)=>z<=top?rise:Math.abs(x)<3 && z<foot?(foot-z)*rise/7:0;
  const { box,column,solidBox,block,sign,tiles,stairs,windows,coffers,desk,amber,finish }=hall(site,18,12,top,floor);
  const oak='#ad7845', cherry='#86402b';
  box(0,-.1,0,18,.2,42,tiles('#ebd5b5'));
  box(0,rise/2,-7.5,18,rise,27,tiles('#d09558',true));
  stairs(foot,top,rise,6,ivory);
  desk(-5.8,13,'CIRCULATION');
  sign('CENTENNIAL READING ROOM',0,8.45,6.26,6.3,.8,walnut);
  windows(-18,3,9.1,4.2);
  coffers();
  for(let i=-3;i<=3;i++) {
    box(i*2.45,6.52,-20.83,2.34,5.86,.25,walnut);
    box(i*2.45,6.53,-20.67,2.13,5.63,.12,oak);
    box(i*2.45,6.53,-20.59,1.98,5.47,.06,walnut);
    box(i*2.45,9.55,-20.7,2.45,.28,.58,gold);
  }
  sign('FONDREN LIBRARY',0,7.1,-20.51,6,.83,walnut,ivory);
  const books=['#8f2d23','#325253','#c19a50','#3b4257','#5c3626','#857458'];
  // Deep recessed wall bays and bands of mixed cloth bindings.
  for(const s of sides) for(let i=0;i<10;i++) {
    const x=s*8.57,z=-19.6+i*2.55;
    solidBox(x,5.24,z,.68,3.28,2.5,walnut);
    for(let j=0;j<7;j++) {
      const y=rise+j*.46;
      box(s*8.38,y+.045,z,.89,.09,2.53,oak);
      for(let k=0;k<17;k++) {
        const h=.24+.12*((k*3+j)%7)/6;
        box(s*8.14,y+.09+h/2,z-1.13+k*.14,.26,h,.125,books[(k*k+j+i*k)%6]);
      }
    }
    box(s*8.37,5.24,z+1.22,.91,3.28,.1,oak);
    box(s*8.4,6.91,z,1.1,.22,2.55,oak);
  }
  for(const s of sides) for(let i=0;i<5;i++) {
    const x=s*4,z=1-i*4.5,n=i%2?2:3;
    block(x,z,n*1.15,2.7,4.65);
    box(x,3.62,z,n*1.15+.75,.035,3.55,'#784139');
    box(x,4.38,z,n*1.15,.11,1.35,cherry);
    for(const a of sides) {
      for(const b of sides) box(x+b*(n*.575-.18),3.98,z+a*.5,.11,.76,.11,walnut);
      for(let j=0;j<n;j++) {
        const u=x+(j-(n-1)/2)*1.08;
        box(u,4.07,z+a,.52,.09,.5,cherry);
        box(u,4.48,z+a*1.23,.52,.17,.07,cherry);
        for(const b of sides) {
          box(u+b*.21,4.07,z+a*1.21,.055,.94,.055,walnut);
          box(u+b*.21,3.84,z+a*.81,.06,.48,.06,walnut);
        }
      }
    }
    column(x,4.46,z,.16,.05,gold);
    column(x,4.66,z,.042,.42,gold);
    box(x,4.84,z,.34,.09,.14,amber);
    box(x,4.91,z,.42,.045,.20,gold);
  }
  return finish();
}
