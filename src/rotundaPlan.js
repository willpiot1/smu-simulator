// Metres in the survey. Positive z points from the seal toward the Quad.
export const X=-14.9, Z=21.6, level=4.8, run=7.68, steps=26, well=5.15;
const both=[-1,1];

// The wings are interpretations. Keep both centre aisles clear, with
// each table group and its chairs occupying one collision rectangle.
export const tables=[
  ...[-13.8,-19.3,-24.8].flatMap(x=>both.map(s=>[x,s*3.26,3.25,1.14])),
  ...[13.4,16.34,19.28,22.22,25.16].flatMap(x=>both.map(s=>[x,s*3.16,.81,3.12]))
];
