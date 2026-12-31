import { groundShade } from './grounding.js';
import * as THREE from 'three';
import { COMPACT, pick, release } from './lite.js';
import brickD from './assets/pbr/brick_d.webp?url';
import brickN from './assets/pbr/brick_n.webp?url';
import brickId from './assets/pbr/brick_id.png?url';
import slateD from './assets/pbr/slate_d.webp?url';
import slateN from './assets/pbr/slate_n.webp?url';
import concreteD from './assets/pbr/concrete_d.webp?url';
import concreteN from './assets/pbr/concrete_n.webp?url';
import asphaltD from './assets/pbr/asphalt_d.webp?url';
import asphaltN from './assets/pbr/asphalt_n.webp?url';
import barkD from './assets/pbr/bark_d.webp?url';
import barkN from './assets/pbr/bark_n.webp?url';

import leafD from './assets/pbr/leaf_d.webp?url';
import leafN from './assets/pbr/leaf_n.webp?url';
import turfD from './assets/pbr/turf_d.webp?url';
import turfN from './assets/pbr/turf_n.webp?url';
import hedgeD from './assets/pbr/hedge_d.webp?url';
import hedgeN from './assets/pbr/hedge_n.webp?url';
import sprigD from './assets/pbr/sprig_d.webp?url';
import bloomD from './assets/pbr/bloom_d.webp?url';

// Photo-scanned surfaces (Poly Haven, CC0). *_n packs the normal's xy in RG and roughness in B.
const URLS = { brickD, brickN, brickId, slateD, slateN, concreteD, concreteN, asphaltD, asphaltN, barkD, barkN, leafD, leafN, turfD, turfN, hedgeD, hedgeN, sprigD, bloomD };
const cache = new Map(), loader = new THREE.TextureLoader();
// Start decoding while the campus is being assembled, before shader compilation.
export function preloadSurfaces() {
  for (const name of Object.keys(URLS)) scan(name);
}

export function scan(name) {
  let t = cache.get(name);
  if (t) return t;
  t = release(loader.load(pick(name.replace(/[DN]$/, (c) => '_' + c.toLowerCase()), URLS[name])));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = COMPACT ? 4 : 8;
  if (name.endsWith('D')) t.colorSpace = THREE.SRGBColorSpace;
  if (name === 'brickId') { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  cache.set(name, t);
  return t;
}

/** Shared by every wall: 0 by day, 1 after dark (rooms light up). */
export const wallNight = { value: 0 };

export const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm2(vec2 p){ return vnoise(p)*.55 + vnoise(p*2.13+7.1)*.3 + vnoise(p*4.31+3.7)*.15; }
`;

const KIND = { campus: 0, campusArch: 1, stone: 2, house: 3, other: 4, commons: 5 };

/**
 * Walls with real window geometry computed per pixel: the view ray is traced into each opening, so reveals, sash bars,
 * glass and the rooms behind it sit at true depth, and the sun casts the lintel's and sill's shadows.
 * Needs per-vertex `uv` = metres along the wall / above the first floor and `aWall` = (wall length, height, bays, storeys).
 */
export function wallMaterial(style) {
  const kind = KIND[style];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tBrick: { value: scan('brickD') }, tBrickN: { value: scan('brickN') }, tBrickId: { value: scan('brickId') },
      tStone: { value: scan('concreteD') }, tStoneN: { value: scan('concreteN') }, uWN: wallNight,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWall; flat varying vec4 vWall; varying vec3 vWP; flat varying vec3 vWN; varying vec2 vWM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall; vWM = uv; vWP = (modelMatrix * vec4(position, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
#define KIND ${kind}
flat varying vec4 vWall; varying vec3 vWP; flat varying vec3 vWN; varying vec2 vWM;
uniform sampler2D tBrick, tBrickN, tBrickId, tStone, tStoneN; uniform float uWN;
${NOISE}
vec3 fN = vec3(0,0,1); float fRough = .9, fSun = 1., fGlass = 0., fAO = 1.; vec3 fEmis = vec3(0);
vec4 fwall; // set in main: interpolation-safe copy

float sdBox2(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
// opening of half-width hw from y=0 to y=h; arched openings have a half-round head
float sdOpen(vec2 p, float hw, float h, float arch){
  if (arch > .5) { float s = h - hw; if (p.y > s) return length(p - vec2(0., s)) - hw; return max(abs(p.x) - hw, -p.y); }
  return sdBox2(p - vec2(0., h*.5), vec2(hw, h*.5));
}
vec2 sdGrad(vec2 p, float hw, float h, float arch){ const float e = .004;
  return normalize(vec2(sdOpen(p+vec2(e,0),hw,h,arch)-sdOpen(p-vec2(e,0),hw,h,arch), sdOpen(p+vec2(0,e),hw,h,arch)-sdOpen(p-vec2(0,e),hw,h,arch)) + 1e-6); }
float cov(float d, float px){ return clamp(.5 - d / px, 0., 1.); }
float bar(float x, float hw, float px){ return clamp((hw - abs(x)) / px + .5, 0., 1.) * min(1., 2.*hw/px); }

vec3 brickWall(vec2 p, float px, vec3 tint, out vec3 n, out float r){
  vec3 c = texture2D(tBrick, p).rgb; vec3 nr = texture2D(tBrickN, p).rgb;
  float id = texture2D(tBrickId, p).r;
  // neighbouring bricks differ: the scan's bricks are re-fired from Hyer's four-colour blend, one by one
  float h = fract(id * 37.13 + (id > .48 ? h21(floor(p)) : 0.));
  float isB = step(.05, id);
  vec3 k = h < .40 ? vec3(.92,.80,.78) : h < .62 ? vec3(.62,.58,.62) : h < .78 ? vec3(.46,.47,.54) : h < .92 ? vec3(1.20,1.06,.94) : vec3(1.45,1.42,1.25);
  float far = smoothstep(.012, .05, px);
  vec3 kk = mix(mix(vec3(1.24,1.17,1.07), k, isB), vec3(.90,.83,.82), far);
  c *= kk;
  // broad tonal drift of a hundred-year-old wall
  float w = fbm2(p * .23) ; c *= .84 + .32 * w; c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.02,.98,.93), .10 + .10 * vnoise(p * .7));
  n = vec3((nr.rg * 2. - 1.) * vec2(1.64) * (1. - far * .58), 1.); r = mix(.72, .95, nr.b);
  return c * tint * vec3(1.03, .84, .78);
}
vec3 stoneCol(vec2 p, vec3 base, out vec3 n, out float r){
  vec3 s = texture2D(tStone, p * .55).rgb; vec3 nr = texture2D(tStoneN, p * .8).rgb; float l = dot(s, vec3(.33)) / .30;
  vec3 c = base * mix(1., l, .38); c *= .90 + .2 * fbm2(p * 1.7);
  n = vec3((nr.rg * 2. - 1.) * .7, 1.); r = .86; return c;
}
// dressed blocks: course height ch, block length bl, V joints
vec3 ashlar(vec2 p, float ch, float bl, vec3 base, float px, float depth, out vec3 n, out float r){
  float row = floor(p.y / ch); float off = fract(row * .5) * bl + h21(vec2(row, 3.)) * bl * .3;
  vec2 cell = vec2(floor((p.x + off) / bl), row), f = vec2(mod(p.x + off, bl), mod(p.y, ch));
  vec3 c = stoneCol(p + h21(cell) * 7., base, n, r); float hh = h21(cell + 5.);
  c *= mix(vec3(.93,.92,.90), vec3(1.05,1.03,.99), hh);
  vec2 e = min(f, vec2(bl, ch) - f); float d = min(e.x, e.y); float jw = .006 + depth;
  float vis = clamp(jw * 2.5 / px, 0., 1.);
  float j = (1. - smoothstep(jw, jw + max(.006, px), d)) * vis;
  c *= 1. - j * .5; fAO *= 1. - .35 * j;
  float bev = (1. - smoothstep(jw, jw + .02 + depth, d)) * vis * (depth > .01 ? 1.3 : .5);
  if (e.y < e.x) n.y += (f.y < ch*.5 ? -1. : 1.) * bev; else n.x += (f.x < bl*.5 ? -1. : 1.) * bev;
  return c;
}

/** Ray-traced room behind the glass. ro: point on the glass in the room's box, rd: direction into the wall (z > 0). */
vec3 room(vec2 q, vec3 rd, vec2 lo, vec2 hi, float seed, float glow){
  float D = 4.6; vec3 ird = 1. / (rd + vec3(1e-5));
  vec3 t1 = (vec3(lo, 0.) - vec3(q, 0.)) * ird, t2 = (vec3(hi, D) - vec3(q, 0.)) * ird, tm = max(t1, t2);
  float t = min(min(tm.x, tm.y), tm.z); vec3 h = vec3(q, 0.) + rd * t;
  float a = h21(vec2(seed, 1.7)); vec3 paint = a < .4 ? vec3(.62,.58,.50) : a < .7 ? vec3(.50,.52,.52) : vec3(.60,.50,.38);
  vec3 c = paint; float fall = exp(-h.z * .42);
  if (t == tm.y) { if (rd.y < 0.) c = vec3(.20,.13,.08); else { c = vec3(.66); vec2 g = abs(fract(vec2(h.x*.6, h.z*.45)) - .5);
      if (g.x < .30 && g.y < .20) return mix(c * .10 * fall, vec3(1.25,1.05,.75), glow); } }
  else if (t == tm.z) { float s = h.y - lo.y; float bk = step(h21(vec2(floor(h.x*9.), floor(s*2.6)) + seed), .75);
      if (h21(vec2(seed, 9.)) < .55 && s < 2.1) c = mix(vec3(.10,.07,.05), mix(vec3(.35,.12,.08), vec3(.12,.18,.28), h21(vec2(floor(h.x*22.), seed))), bk); }
  // daylight reaches in from the window side; lamps fill the room at night
  return c * (.16 * fall + .012) * (1. - glow) + c * vec3(1.0,.72,.40) * glow * (.55 + .35 * (h.y - lo.y) / (hi.y - lo.y));
}
`)
      .replace('#include <color_fragment>', /* glsl */`
{
  vec3 N = normalize(vWN), T = vec3(N.z, 0., -N.x);
  vec2 p = vWM; float L = vWall.x, H = vWall.y, nb = floor(vWall.z + .1), nf = max(1., floor(vWall.w + .5));
  float bw = L / max(nb, 1.), fh = H / nf;
  vec3 V = normalize(cameraPosition - vWP); vec3 Vt = vec3(dot(V, T), V.y, max(dot(V, N), .03));
  vec2 fwp = abs(dFdx(p)) + abs(dFdy(p)); float px = max(max(fwp.x, fwp.y), 1e-4);
  vec3 Lt = vec3(0., .7, .7);
  #if NUM_DIR_LIGHTS > 0
    vec3 lw = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz; Lt = vec3(dot(lw, T), lw.y, max(dot(lw, N), .02));
  #endif
  float fl = clamp(floor(p.y / fh), 0., nf - 1.), bi = clamp(floor(p.x / bw), 0., max(nb - 1., 0.));
  vec2 c = vec2(p.x - (bi + .5) * bw, p.y - fl * fh); // from the bay's centre line, above this floor
  float pattern = floor(fract(vWall.w) * 16. + .5);
  float wallSeed = h21(floor(vWall.xy * 7.3 + .001) + floor(abs(vWN.xz)*12. + .01) + pattern); vec2 cell = vec2(bi, fl) + wallSeed * 91.;
  float ground = step(fl, .5), top = step(nf - 1.5, fl) * step(1.5, nf);

  // ---- window proportions by building type ----
  float hw = .58, wh = 2.15, sill = .85, arch = 0., D = .15, casing = .055, ringW = 0.; vec2 grid = vec2(3., 4.); float has = step(.5, nb);
  vec3 trim = vec3(.80,.78,.72), stoneBase = vec3(.60,.545,.44); float lintel = 1., shut = 0.;
#if KIND == 0 || KIND == 1
  if (nf > 2.5 && top > .5) { wh = 1.55; grid.y = 4.; }
  if (pattern == 1.) { grid = vec2(2., 3.); D = .19; casing = .074; }
  if (pattern == 2.) { grid = vec2(3., 6.); trim = vec3(.52,.50,.41); }
  if (pattern == 3.) { grid = vec2(2., 2.); trim = vec3(.13,.16,.14); lintel = 0.; }
  if (pattern == 5. || pattern == 6.) { hw=.69; wh=2.25; sill=1.; casing=.073; grid=vec2(3.,6.); D=.22; }
  if (pattern == 4.) { grid = vec2(3., 5.); D = .215; }
  if (fh > 6.5) { hw = .95; wh = min(6.4, fh - 3.2); sill = 1.6; grid = vec2(4., 10.); casing = .34; D = .30; } // assembly halls: one tall stone-framed window per bay
  #if KIND == 1
    // The height of the south doorway at Dallas Hall occupies the
    // lower two centre bays. The third-storey sash remains above it.
    if (pattern == 7. && bi == 2. && fl < 2.) has = 0.;
    if (ground > .5) { arch = 1.; hw = .72; wh = min(2.95, fh - .75); sill = .42; ringW = .24; lintel = 0.; grid = vec2(3., 5.); D = .24; }
  #endif
#elif KIND == 2
  hw = .72; wh = 2.7; sill = .75; D = .28; grid = vec2(2., 4.);
#elif KIND == 3
  hw = .565; wh = 1.76; sill = .68; lintel = 0.; grid = vec2(3., 5.); D = .14;
  float doorBay = floor(fract(vWall.z)*32.+.5)-1.;
  if (pattern == 0.) { shut=step(2.36,bw); lintel=1.; }
  if (pattern == 1.) { hw=.70; grid=vec2(2.,4.); trim=vec3(.08,.06,.045); }
  if (pattern == 2.) { hw=.76; wh=2.15; arch=ground; ringW=.164; trim=vec3(.12,.109,.095); }
  if (pattern == 3.) { hw=.96; wh=1.92; grid=vec2(3.,2.); trim=vec3(.045,.043,.042); casing=.08; }
  if (pattern == 4.) { hw=.76; grid=vec2(2.,4.); shut=step(3.1,bw); wh=1.92; }
  if (pattern == 7.) { hw=.77; wh=2.02; grid=vec2(4.,5.); casing=.09; }
  if (ground>.5 && bi==doorBay) has=0.;
  // Only omit an occasional secondary window. Keep the street rhythm.
  if (doorBay<0. && L>7.) has*=step(.12,h21(cell*1.7));
#elif KIND == 4
  hw = bw * (wallSeed < .5 ? .5 : .40); wh = 1.75; sill = .85; lintel = 0.; grid = vec2(3., 1.); trim = vec3(.13,.14,.15); casing = .04; D = .12;
#elif KIND == 5
  hw = .60; wh = 1.95; sill = .85; if (top > .5 && nf > 2.5) { arch = step(.5, mod(bi, 2.)); } if (ground > .5) { sill = .7; }
#endif
  if (pattern == 6. && ground > .5) { arch=1.; hw=.96; wh=3.55; grid=vec2(4.,7.); sill=.47; D=.147; ringW=.17; }
  if (pattern == 5. && abs(bi+.5-nb*.5)<.6) {
    // Only the principal elevations have a door. Caruth's second-storey
    // tripartite window has a solid surround, replacing the generic sash.
    bool caruth=distance(vWP.xz,vec2(156.9,288.9))<3.;
    bool entrance=caruth || distance(vWP.xz,vec2(171.4,303.95))<3. || distance(vWP.xz,vec2(244.35,53.3))<3.;
    if ((ground>.5 && entrance) || (caruth && fl==1.)) has=0.;
  }
  wh = min(wh, fh - sill - .55); hw = min(hw, bw * .5 - (KIND == 4 ? 0. : .22)); if (wh < .5 || hw < .22) has = 0.;
  vec2 o = c - vec2(0., sill); float sd = has > .5 ? sdOpen(o, hw, wh, arch) : 9.;

  // ---- wall surface ----
  vec3 n = vec3(0,0,1), wc; float rr = .9; vec3 tint = vColor.rgb;
#if KIND == 0 || KIND == 1
  vec3 kiln = pattern == 1. ? vec3(1.04,.90,.80) : pattern == 2. ? vec3(.77,.74,.77) :
              pattern == 3. ? vec3(1.12,1.17,1.02) : vec3(1.);
  wc = brickWall(p, px, tint * kiln, n, rr);
  if (pattern == 3. && has > .5 && arch < .5) {
    // Vertical soldier course over the opening. Fade the mortar at subpixel widths.
    float head = cov(max(abs(o.x) - hw - .12, abs(o.y - wh - .115) - .115), px);
    float joint = bar(mod(o.x, .082)-.041, .005, px);
    vec3 clay = vec3(.245,.074,.046) * (.74+.4*h21(cell + floor(o.x/.082)));
    wc = mix(wc, mix(clay, vec3(.42,.37,.30), joint), head);
  }
  if (pattern == 6. && ground > .5) {
    wc = ashlar(p,.49,1.2,vec3(.78,.737,.645),px,.007,n,rr);
    wc = mix(wc,vec3(.78,.737,.645),.33);
  }
  float belt = nf > 1.5 && pattern != 5. ? abs(p.y - (fh + .10)) - .13 : 9.;
  float bc = cov(belt, px);
  if (bc > 0.) { vec3 n2; float r2; vec3 s = stoneCol(p, stoneBase * 1.05, n2, r2); n2.y += (smoothstep(-.03, 0., belt)) * sign(p.y - fh - .10) * .8; wc = mix(wc, s, bc); n = mix(n, n2, bc); }
  float bs = p.y - (fh - .03); // drip shadow under the belt
  if (bs < 0. && nf > 1.5) fSun *= 1. - smoothstep(-.05 * Lt.y / Lt.z - .01, -.05 * Lt.y / Lt.z, bs) * .9;
#elif KIND == 2
  wc = ashlar(p, .42, 1.05, vec3(.62,.555,.43) * tint, px, 0., n, rr);
#elif KIND == 3
  if (pattern==2.) wc=ashlar(p,.28,.68,tint,px,.004,n,rr);
  else if (pattern==4.) {
    wc=stoneCol(p,tint,n,rr);
    float board = mod(p.y,.175);
    wc *= .94+.48*board-.38*bar(board-.009,.009,px);
    n.y += .105;
  } else if (pattern==3.) wc=stoneCol(p,tint,n,rr);
  else {
    vec3 b = brickWall(p, px, vec3(1), n, rr);
    float bl = dot(b, vec3(.33));
    wc = min(tint * mix(.40+bl*3.4,.67+bl*1.76,step(.46,dot(tint,vec3(.33)))), vec3(.9));
  }
  fAO *= .58+.42*smoothstep(0.,.52,H-p.y);
  if (doorBay>=0. && ground>.5 && bi==doorBay) {
    // Dark threshold remains readable even outside the porch draw radius.
    wc *= .55+.45*smoothstep(.55,1.48,abs(c.x));
    float door=sdBox2(c-vec2(0.,1.11),vec2(.5,1.11));
    wc=mix(wc,vec3(.057,.037,.025),cov(door,px));
  }
#elif KIND == 4
  if (wallSeed < .45) wc = brickWall(p, px, vec3(1.05), n, rr) * mix(vec3(1), tint, .5); else { wc = ashlar(p, fh * .5, 2.4, tint * .72, px, .004, n, rr); }
#elif KIND == 5
  if (ground > .5) { wc = ashlar(p, .45, 1.1, vec3(.70,.645,.53), px, .012, n, rr); }
  else { wc = brickWall(p, px, vec3(1.0,.97,.95), n, rr); float b1 = abs(p.y - fh - .16) - .2; float bb = cov(b1, px); vec3 n2; float r2; if (bb > 0.) { vec3 s = stoneCol(p, vec3(.74,.70,.61), n2, r2); wc = mix(wc, s, bb); n = mix(n, n2, bb);} }
#endif
#if KIND == 0 || KIND == 1
  if (L > 4.4 && H > 4.4 && p.y < H && fract(vWall.z + .01) < .1) { // limestone quoins, long and short alternately
    float ex = min(p.x, L - p.x), qh = .52, r0 = floor(p.y / qh), qy = mod(p.y, qh), ql = mod(r0, 2.) < .5 ? .62 : .36;
    float dq = max(ex - ql, abs(qy - qh * .5) - qh * .5 + .012); float cq = cov(dq, px);
    if (cq > 0.) { vec3 n2; float r2; vec3 s = stoneCol(p + r0 * 3.1, stoneBase * (.98 + .14 * h21(vec2(r0, wallSeed))), n2, r2);
      float e1 = smoothstep(-.03, -.008, dq); if (qy < .03 || qy > qh - .03) n2.y += (qy < qh * .5 ? -1. : 1.) * e1; else if (ex > ql - .04) n2.x += (p.x < L * .5 ? 1. : -1.) * e1;
      wc = mix(wc, s, cq); n = mix(n, n2, cq); }
    else fAO *= mix(1., .82, clamp(1. - dq / .04, 0., 1.));
  }
#endif
#if KIND == 0 || KIND == 1 || KIND == 2 || KIND == 5
  if (p.y > H) { // entablature: architrave fillet, frieze, dentil course
    float y = p.y - H; vec3 n2; float r2; wc = stoneCol(p, vec3(.66,.62,.53), n2, r2); n = n2; has = 0.;
    float f1 = abs(y - .10); n.y += (1. - smoothstep(.0, .03, f1)) * .9; wc *= 1. - .25 * bar(y - .075, .01, px);
    float dx = mod(p.x, .2) - .1, on = step(.40, y) * step(y, .56);
    float d = cov(max(abs(dx) - .06, abs(y - .48) - .08), px);
    vec2 sh = vec2(mod(p.x + Lt.x / Lt.z * .08, .2) - .1, y + Lt.y / Lt.z * .08);
    float sd2 = cov(max(abs(sh.x) - .06, abs(sh.y - .48) - .08), px);
    fSun *= mix(1. - sd2 * .9, 1., d); float far = smoothstep(.04, .12, px); fAO *= mix(mix(1., mix(.45, 1., d), on), mix(1., .75, on), far);
  }
#endif
  // soot and rain: darker under the eaves, splash-back near the ground
  float streak = vnoise(vec2(p.x * 2.3, p.y * .16));
  wc *= 1. - .20 * smoothstep(1.4, 0., H - p.y) * step(p.y, H) * (.4 + streak) - .14 * smoothstep(.9, 0., p.y) * (.5 + vnoise(p * 3.));
  if (has > .5) {
    float under = smoothstep(1.3, 0., -o.y) * step(o.y, 0.) * smoothstep(.12, 0., abs(abs(o.x) - hw - .02)); wc *= 1. - .16 * under * streak;
    // stone surround
    float sillD = sdBox2(o - vec2(0., -.075), vec2(hw + .11, .075));
    float px2 = px;
  #if KIND != 4
    vec2 so = o + Lt.xy / Lt.z * .055; // the sill stands proud and throws a line of shade
    float ss = sdBox2(so - vec2(0., -.075), vec2(hw + .11, .075)); if (sillD > 0. && sd > 0.) fSun *= 1. - cov(ss, max(px, .01)) * .92;
    float dS = sillD;
    if (lintel > .5 && arch < .5) {
      float ly = o.y - wh; float splay = hw + .07 + max(ly, 0.) * .34;
      float dl = max(abs(o.x) - splay, abs(ly - .17) - .17);
      float dk = max(abs(o.x) - (.085 + max(ly, 0.) * .10), abs(ly - .19) - .22);
      if (pattern == 1.) dS = min(dS, max(abs(o.x) - hw - .11, abs(ly-.12)-.12));
      else dS = min(dS, min(dl, dk));
      float kj = bar(abs(o.x) - (.085 + max(ly,0.)*.10), .005, px) * step(0., ly + .03) * step(ly, .42);
      wc *= 1. - .3 * kj * step(dl, 0.);
    }
    #if KIND == 5
      dS = min(dS, sd - .10);
    #endif
    #if KIND == 3
      dS = min(dS, sd - .07);
    #endif
    float cs = cov(dS, px2);
    if (cs > 0.) { vec3 n2; float r2; vec3 s = stoneCol(p + 3., KIND == 3 ? vec3(.74,.73,.69) : stoneBase * 1.12, n2, r2);
      float bev = smoothstep(-.018, -.002, dS); vec2 gd = vec2(0., sign(o.y - (o.y > wh * .5 ? wh + .17 : -.075))); n2.xy += gd * bev * .7;
      wc = mix(wc, s, cs); n = mix(n, n2, cs); rr = mix(rr, r2, cs); }
    if (ringW > 0. && o.y > wh - hw) { // rubbed-brick arch with a stone key
      float rg = abs(sd - ringW * .5) - ringW * .5; float a = atan(o.x, o.y - (wh - hw)); float cr = cov(rg, px);
      float jn = bar(mod(a * (hw + ringW * .5) + .04, .08) - .04, .006, px); vec3 b = vec3(.30,.105,.062) * (.85 + .3 * h21(vec2(floor((a * (hw + ringW*.5) + .04) / .08), bi)));
      b = pattern==6. ? stoneBase*(1.09-.13*jn) : mix(b, vec3(.42,.37,.30), jn); float key = cov(abs(a) * (hw + .12) - .10, px); b = mix(b, stoneBase * 1.12, key); wc = mix(wc, b, cr); }
    if (shut > .5) { float sx = abs(o.x) - hw - .07 - .24; float dsh = max(abs(sx) - .22, abs(o.y - wh * .5) - wh * .5 - .03); float cc = cov(dsh, px);
      vec3 sc = wallSeed < .7 ? vec3(.022,.034,.028) : vec3(.022,.028,.045); float lv = mod(o.y, .05); n.y = mix(n.y, (lv / .05 - .4) * 1.2 * clamp(.03/px,0.,1.), cc * step(abs(sx), .17)); wc = mix(wc, sc, cc); rr = mix(rr, .5, cc); }
  #endif
    // corner darkening where wall meets the opening
    fAO *= .58 + .42 * smoothstep(0., .16, abs(sd));
    // ---- inside the opening ----
    if (sd < px) {
      vec2 sl = -Vt.xy / Vt.z; vec2 q = o + sl * D; float sq = sdOpen(q, hw, wh, arch);
      vec3 ic, in_ = vec3(0,0,1); float ir = .5, ig = 0., isun = 1., iao = 1.; vec3 iem = vec3(0);
      vec2 ls = Lt.xy / Lt.z;
      if (sq > 0.) { // a reveal: brick jamb, stone sill or soffit
        float s0 = min(sd, 0.); float z = clamp(D * s0 / (s0 - sq), 0., D); vec2 hp = o + sl * z;
        vec2 gr = sdGrad(hp, hw, wh, arch); in_ = vec3(-gr, .02); vec3 nn; float r2;
        ic = (gr.y < -.5 || KIND == 5 || KIND == 2) ? stoneCol(vec2(hp.x, z), stoneBase * 1.1, nn, r2) : KIND == 4 ? trim : KIND == 3 ? vec3(.72,.70,.66) : texture2D(tBrick, vec2(z, hp.y)).rgb * vec3(.82,.75,.72);
        ir = .86; iao = mix(.92, .36, z / D); isun = cov(sdOpen(hp + ls * z, hw, wh, arch), max(.012, px));
      } else {
        // painted sash: casing, meeting rail, glazing bars
        float wpx = px * 1.0; float fr = cov(-(sq + casing), wpx); // 1 on casing
        float my = wh * .5; vec2 g = vec2(hw * 2. / grid.x, wh / grid.y); vec2 gq = vec2(q.x + hw, q.y);
        float gx = abs(mod(gq.x + g.x * .5, g.x) - g.x * .5), gy = abs(mod(gq.y + g.y * .5, g.y) - g.y * .5);
        float bw2 = KIND == 4 ? .025 : .0125; float mu = max(bar(gx, bw2, wpx), grid.y > 1.5 ? bar(gy, bw2, wpx) : 0.);
        if (KIND != 4 && KIND != 2 && arch < .5) mu = max(mu, bar(q.y - my, .028, wpx));
        if (arch > .5) mu = max(mu, bar(q.y - (wh - hw), .03, wpx));
        bool fan = pattern == 6. && arch > .5;
        if (fan && q.y > wh-hw) {
          vec2 hub=vec2(q.x,q.y-wh+hw);
          float radius=length(hub);
          float spoke=radius*sin(6.*atan(hub.y,hub.x))/6.;
          mu=max(bar(hub.y,.047,wpx),max(bar(spoke,.026,wpx),bar(radius-.22,.036,wpx)));
        }
        float wood = max(fr, mu);
        // glass
        vec2 pane = floor(gq / g); float ps = h21(pane + cell * 3.1);
        vec2 tilt = (vec2(ps, fract(ps * 17.3)) - .5) * .022 + (vec2(vnoise(q * 3.1 + ps * 9.), vnoise(q * 3.1 + 20. + ps * 9.)) - .5) * .018;
        float litP = h21(cell + 13.7); float glow = uWN * step(litP, KIND == 3 ? .5 : .42) * (.55 + .45 * h21(cell + 2.));
        vec3 rd = vec3(sl, 1.); vec3 rm = room(vec2(q.x, q.y + sill), rd, vec2(-bw * .5, .0), vec2(bw * .5, fh - .15), h21(cell), glow);
        // blinds drawn part-way, sitting just inside the glass
        float bh = h21(cell + 4.4); vec2 bq = q + sl * .06; float bot = wh * (1. - (bh < .35 ? 0. : bh < .8 ? (bh - .35) * 1.3 : 1.));
        float bl = cov(bot - bq.y, px); float slat = .84 + .16 * smoothstep(.2, .8, abs(fract(bq.y / .05) * 2. - 1.)) ; slat = mix(slat, .92, smoothstep(.01, .04, px));
        vec3 blc = vec3(.50,.48,.43) * slat * (.30 * (1. - uWN) + glow * vec3(.9,.62,.32)); if (KIND == 4) bl *= .5;
        if (KIND == 3 || ((KIND == 0 || KIND == 1) && h21(cell + 18.9) > .72)) {
          float curtain = cov(hw * (.28 + bh*.58) - abs(bq.x), px);
          float fold = .84 + .16 * cos(bq.x * 37. + bh*5.) * (1. - smoothstep(.012,.08,px));
          vec3 cloth = mix(vec3(.54,.37,.24),vec3(.63,.64,.58),step(.4,bh));
          rm = mix(rm, cloth * fold * (.34*(1.-uWN) + glow * vec3(.85,.59,.33)), curtain);
        } else rm = mix(rm, blc, bl);
        float gsun = cov(sdOpen(q + ls * D, hw, wh, arch), max(.012, px));
        // A wavering treeline in old glass breaks up the repeated dark panes.
        vec3 R = reflect(-V,N);
        float az = atan(R.x,R.z);
        float skyline = .09 + .32 * fbm2(vec2(az * 13.,wallSeed*7.)) - vWP.y * .015;
        float viewSky = smoothstep(skyline-.055,skyline+.055,R.y+tilt.y*3.);
        vec3 outdoor = mix(vec3(.009,.021,.019), vec3(.21,.315,.41), viewSky);
        rm = mix(rm * .74, outdoor, (.34 + .50 * pow(1. - Vt.z, 2.)) * (1. - uWN));
        if (fan) rm = mix(rm,vec3(.011,.026,.043)+outdoor*.19,.8*(1.-glow));
        iem = rm * (1. - wood); ic = mix(vec3(.004,.006,.006), trim, wood); ir = mix(.045 + .34*smoothstep(.05,.41,px), .48, wood); ig = 1. - wood; isun = gsun;
        in_ = normalize(vec3(tilt * (1. - wood), 1.));
        // moulded edges of the frame catch light
        in_.xy -= sdGrad(q, hw, wh, arch) * fr * smoothstep(casing-.02, casing, -sq) * .58;
        iao = mix(.42, .94, smoothstep(0., .20, -sq));
      }
      float k = cov(sd, px);
      wc = mix(wc, ic, k); n = mix(n, in_, k); rr = mix(rr, ir, k); fGlass = ig * k; fSun = mix(fSun, isun, k); fAO = mix(fAO, iao, k); fEmis = iem * k;
    }
  }
  diffuseColor.rgb = wc; fN = normalize(n); fRough = rr;
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <normal_fragment_maps>', `{ vec3 Nw = normalize(vWN), Tw = vec3(Nw.z, 0., -Nw.x);
        normal = normalize((viewMatrix * vec4(Tw * fN.x + vec3(0,1,0) * fN.y + Nw * fN.z, 0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = fEmis;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = mix(material.specularColor, vec3(.09), fGlass);')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= fSun;'))
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= fAO; reflectedLight.indirectSpecular *= mix(fAO, 1., fGlass);');
  };
  m.customProgramCacheKey = () => 'wall' + kind;
  return m;
}

/** Same surfaces without windows, for hand-built geometry. Texture by world position (box projection). */
export function surfaceMaterial(kind, { color = '#ffffff', scale = 1, rough = 1, vertexColors = false, side = THREE.FrontSide, uv = false, joints = null, roof = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, vertexColors, side, roughness: rough, metalness: 0 });
  if (uv) m.defines = { USE_UV: '' };
  const [d, n] = { brick: ['brickD', 'brickN'], stone: ['concreteD', 'concreteN'], bark: ['barkD', 'barkN'] }[kind];
  const mean = { brick: 'vec3(1.)', stone: 'vec3(.30)', bark: 'vec3(1.)' }[kind];
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tD: { value: scan(d) }, tN: { value: scan(n) }, uS: { value: scale } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP, vSN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vSP = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vSN = mat3(modelMatrix) * mat3(instanceMatrix) * normal;
        #else
          vSP = (modelMatrix * vec4(position, 1.)).xyz; vSN = mat3(modelMatrix) * normal;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSP, vSN; uniform sampler2D tD, tN; uniform float uS; ${NOISE} vec3 sNr; vec3 sAx; vec2 sUv;`)
      .replace('#include <map_fragment>', `vec3 aN = abs(vSN); sAx = step(aN.yzx, aN) * step(aN.zxy, aN);
        ${kind === 'stone' && !uv ? `vec3 bw = pow(aN, vec3(8.)); bw /= bw.x + bw.y + bw.z; sUv = vSP.xz; // blend the three projections so curved work shows no seam
        vec3 sc = texture2D(tD, vSP.zy * uS).rgb * bw.x + texture2D(tD, vSP.xz * uS).rgb * bw.y + texture2D(tD, vSP.xy * uS).rgb * bw.z;
        vec3 qx = texture2D(tN, vSP.zy * uS).rgb * 2. - 1., qy = texture2D(tN, vSP.xz * uS).rgb * 2. - 1., qz = texture2D(tN, vSP.xy * uS).rgb * 2. - 1.;
        sNr = (vec3(0., qx.y, qx.x) * bw.x + vec3(qy.x, 0., -qy.y) * bw.y + vec3(qz.x, qz.y, 0.) * bw.z) * .6;`
        : `sUv = ${uv ? 'vUv' : 'sAx.y > .5 ? vSP.xz : sAx.x > .5 ? vSP.zy : vSP.xy'}; vec3 sc = texture2D(tD, sUv * uS).rgb; sNr = texture2D(tN, sUv * uS).rgb;`}
        ${kind === 'stone' ? `float sl = dot(sc, vec3(.33)) / .30; diffuseColor.rgb *= mix(1., sl, .4);${roof ? ` if (vSN.y > .7) { // welded membrane: 3 m sheets, faint ponding and dust
          float px = fwidth(vSP.x) + fwidth(vSP.z) + 1e-4, sm = abs(fract(vSP.x / 3.05 + .5) - .5) * 3.05, sh2 = h21(vec2(floor(vSP.x / 3.05 + .5), floor(vSP.z / 22.))); sm = min(sm, abs(fract(vSP.z / 22.) - .5 + .5) * 22.);
          diffuseColor.rgb *= (.95 + .07 * sh2) * (1. - .20 * (1. - smoothstep(.03, .03 + px, sm)) * min(1., .06 / px)) * (1. - .10 * smoothstep(.45, .8, fbm2(vSP.xz * .13)) ); }` : ''} diffuseColor.rgb *= (.88 + .24 * fbm2(${uv ? 'sUv' : '(vSP.xz + vSP.y * vec2(.7, .3))'} * 1.3));` : 'diffuseColor.rgb *= sc * 1.25 * (.86 + .28 * fbm2(sUv * .3));'}
        ${joints ? `{ vec2 r = vSP.xz - vec2(${joints[0].toFixed(3)}, ${joints[1].toFixed(3)}); float l = length(r), a = atan(r.y, r.x) / 6.2831853, ring = floor((l - ${joints[2].toFixed(3)}) / .92), n = floor(6.2831853 * (${joints[2].toFixed(3)} + (ring + .5) * .92) / 1.05); // flagstones in rings round the basin
          float s = a * n + ring * .5, px = fwidth(l) + 1e-4; float e = min(abs(fract((l - ${joints[2].toFixed(3)}) / .92 + .5) - .5) * .92, abs(fract(s + .5) - .5) / n * 6.2831853 * l); float j = (1. - smoothstep(.006, .006 + px * 1.2, e)) * clamp(.02 / px, 0., 1.);
          diffuseColor.rgb *= (.86 + .26 * h21(vec2(ring, floor(s)))) * (1. - .55 * j); }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `${kind === 'stone' ? `float roughnessFactor = clamp(roughness * (.82 + .30 * fbm2(vSP.xz * .75 + vSP.y * .45)), .52, .98);` : '#include <roughnessmap_fragment>'}`)
      .replace('#include <normal_fragment_maps>', `{ ${kind === 'stone' && !uv ? 'vec3 b = sNr;' : `vec2 t = (sNr.rg * 2. - 1.) * ${kind === 'stone' ? '.6' : '1.1'}; vec3 b = sAx.y > .5 ? vec3(t.x, 0., -t.y) : sAx.x > .5 ? vec3(0., t.y, t.x) : vec3(t.x, t.y, 0.);`}
        normal = normalize(normal + (viewMatrix * vec4(b, 0.)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'surf' + kind + uv + roof + (joints || '');
  return m;
}

/** Roads and walks. Scans are laid in world space so junctions run through; walks share a single expansion-joint grid across intersections. */
export function pavingMaterial(kind, off) {
  const road = kind === 'road';
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    groundShade(sh, 'vPP.xz');
    Object.assign(sh.uniforms, { tD: { value: scan(road ? 'asphaltD' : 'concreteD') }, tN: { value: scan(road ? 'asphaltN' : 'concreteN') } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAcross; varying vec3 vPP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAcross = uv.x; vPP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vAcross; varying vec3 vPP; uniform sampler2D tD, tN; ${NOISE} vec3 pN = vec3(0., 1., 0.); float pR = .9;`)
      .replace('#include <map_fragment>', road ? `{
        vec2 q = vPP.xz; vec3 a = texture2D(tD, q / 4.).rgb, b = texture2D(tD, q.yx / 6.7 + .37).rgb; float w = smoothstep(.35, .65, vnoise(q * .19));
        vec3 c = mix(a, b, w); float l = dot(c, vec3(.33)) / .25; float br = fbm2(q * .11), px = fwidth(q.x) + fwidth(q.y);
        c = vec3(.128, .127, .125) * mix(1., l, .8) * (.72 + .56 * br);
        // utility cuts and tar-sealed cracks
        vec2 cr = q * .16 + (vec2(vnoise(q * .5), vnoise(q * .5 + 9.)) - .5) * 1.1; float cd = abs(vnoise(cr * 1.3) - .5) / 1.3; float tar = (1. - smoothstep(.0018, .0018 + px * .12 + .001, cd)) * step(.52, vnoise(q * .045 + 3.)) * clamp(.03 / px, 0., 1.);
        c *= 1. - .62 * tar; pR = mix(.93, .55, tar);
        vec3 n = mix(texture2D(tN, q / 4.).rgb, texture2D(tN, q.yx / 6.7 + .37).rgb, w) * 2. - 1.; pN = normalize(vec3(n.x * .9, 1., -n.y * .9)); diffuseColor.rgb = c; }`
        : kind === 'promenade' ? `{
        // Concentric stretcher courses. Keep the seams and the footpath's
        // darker edge continuous across the fan triangles at each bend.
        vec2 rel=vPP.xz-vec2(333.,698.);
        vec2 p=vec2(rel.x+rel.y,rel.y-rel.x)*.70710678;
        float x=p.x-8.;
        float across=(p.y-27.5-.0126*x*x)*inversesqrt(1.+.000635*x*x);
        float along=x*(1.+.000103*x*x)-across*.025*x;
        // The west end ties into the circular edge of Doak Walker Plaza.
        float west=1.-smoothstep(282.,291.,vPP.x);
        across=mix(across,23.3-length(vPP.xz-vec2(285.7,733.6)),west);
        float apron=abs(across);
        vec2 q=vec2(along,across)*vec2(4.,8.);
        vec2 px=max(fwidth(q),vec2(.001));
        q.x+=.5*mod(floor(q.y),2.);
        float seed=h21(floor(q));
        vec2 d=abs(fract(q)-.5);
        vec2 seam=smoothstep(vec2(.486,.468)-.48*px,vec2(.5)+.48*px,d)*clamp(.7/px,0.,1.);
        float fade=1.-smoothstep(.44,1.5,max(px.x,px.y));
        vec3 worn=texture2D(tD,vPP.xz*.44).rgb;
        float clay=smoothstep(3.38,3.42,apron);
        vec3 c=mix(vec3(.314,.097,.068),vec3(.092,.084,.083),clay);
        c*=1.+(.72*seed-.36)*fade;
        c*=.87+.24*fbm2(vPP.xz*.23);
        c*=.74+.87*worn;
        diffuseColor.rgb=mix(c,vec3(.117,.083,.068),max(seam.x,seam.y)*.72);
        pR=.78; vec2 n=texture2D(tN,vPP.xz*.57).rg-.5;
        pN=normalize(vec3(n.x,1.,-n.y)); }`
        : `{
        vec2 q = vPP.xz; vec2 slab = q / vec2(2.4,1.8);
        vec2 px = max(fwidth(q),vec2(.0001));
        vec3 s = texture2D(tD, q / 3.).rgb, s2 = texture2D(tD, q.yx / 5.3 + .4).rgb;
        float l = dot(mix(s, s2, .5), vec3(.33)) / .30;
        float shSlab = h21(floor(slab));
        vec3 slabTint = mix(vec3(.96,.95,.98), vec3(1.04,1.01,.96), shSlab);
        vec3 c = vec3(.57,.49,.395) * slabTint * mix(1.,l,.84) * (.82 + .36*fbm2(q*.42)) * (.91 + .17*shSlab);
        vec2 e = abs(fract(slab + .5) - .5) * vec2(2.4,1.8);
        vec2 groove = (1. - smoothstep(vec2(.006),.010+px,e)) * min(.024/px,vec2(1.));
        c *= 1. - .58 * max(groove.x,groove.y) - .15 * (1.-smoothstep(.01,.068,min(e.x,e.y)));
        // An occasional repaired seam and pale aggregate at worn joints.
        float wear = vnoise(q * 6.4 + 21.);
        float grain = vnoise(q * 19. + 7.);
        float verge = smoothstep(.44,.51,abs(vAcross-.5)+.038*(wear-.5));
        c *= mix(vec3(1.),vec3(.64,.69,.49),verge);
        float chips = (1. - smoothstep(.01,.065,min(e.x,e.y))) * smoothstep(.56,.85,wear);
        float nearSlab = 1. - smoothstep(.018,.082,max(px.x,px.y));
        float hairline = abs(vnoise(q*1.15+vnoise(q*5.)*.27)-.48);
        float crack = (1.-smoothstep(.002,.008+max(px.x,px.y),hairline)) * smoothstep(.63,.81,vnoise(q*.76));
        c *= (.83 + .28*vnoise(q*1.3)) * (1.+nearSlab*(.16*wear-.08+.08*(grain-.5)-.35*chips-.31*crack));
        c = mix(c,c*vec3(.83,.79,.74),smoothstep(.48,.76,fbm2(q*.21+4.)));
        // The fire lane east of Fincher has brick fields with stepped
        // cream bands. The walks into Centennial change to small gray tiles.
        if(q.x>115. && q.x<181. && q.y>313. && q.y<417.8){
          float across=abs(q.x-123.25+.020*(q.y-351.));
          float band=abs(mod(q.y-335.+4.,8.)-4.);
          bool lane=across<4.12 && q.y<401.;
          vec2 p=lane?vec2(q.x+.02*q.y,q.y)*vec2(5.,9.):q*3.48;
          vec2 span=fwidth(p);
          if(lane)p.x+=mod(floor(p.y),2.)*.5;
          float pale=step(across,.17)+step(2.96,across)+step(band,.27)+
            step(abs(across-1.59),.19)+step(abs(across-1.59),.57)*step(band,1.14);
          vec3 color=lane?mix(vec3(.295,.136,.103),vec3(.555,.493,.418),min(1.,pale)):vec3(.431,.399,.359);
          vec2 seam=smoothstep(vec2(.012),span+.039,abs(fract(p+.5)-.5));
          float fade=1.-smoothstep(.39,1.26,max(span.x,span.y));
          c=color*(.61+.39*l)*(1.+fade*(.221*(h21(floor(p))-.5)-.38*(1.-seam.x*seam.y)));
          if(lane && (abs(q.y-331.)<.044 || abs(q.y-371.)<.044))c*=.24;
        }
        // The broad east-west crossing between Clements and Cox changes
        // from poured concrete to pale interlocking blocks with a border.
        if(q.x>6. && q.x<157. && abs(q.y-257.83-q.x*.017)<3.52){
          vec2 u=vec2(q.x,q.y-q.x*.017-257.83);
          vec2 cell=u*vec2(4.,5.25);
          vec2 span=fwidth(cell);
          cell.x+=.5*mod(floor(cell.y),2.);
          float inset=smoothstep(.23,.32,abs(fract(cell.y)-.5));
          cell.x+=.072*inset;
          vec2 edge=smoothstep(vec2(.015),span+.044,abs(fract(cell+.5)-.5));
          float fade=1.-smoothstep(.35,1.1,max(span.x,span.y));
          float block=.96+fade*(.18*(h21(floor(cell))-.5)-.41*(1.-edge.x*edge.y));
          vec3 paver=vec3(.417,.377,.348)*block*(.52+.48*l);
          c=mix(paver,c,smoothstep(3.14,3.17,abs(u.y)));
        }
        vec3 n = texture2D(tN, q / 1.7).rgb * 2. - 1.; float br = sin(q.y * 420.) * clamp(.004 / px.y - .5, 0., 1.) * .10;
        pN = normalize(vec3(n.x * .85 + br, 1., -n.y * .85)); pR = mix(.76, .95, clamp(wear * .6 + fbm2(q * .35) * .4, 0., 1.)); diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pR;')
      .replace('#include <normal_fragment_maps>', '{ vec3 up = normalize(normal); if (dot(up, (viewMatrix * vec4(0., 1., 0., 0.)).xyz) < 0.) up = -up; normal = normalize(up + (viewMatrix * vec4(pN.x, 0., pN.z, 0.)).xyz); }');
  };
  m.customProgramCacheKey = () => 'pave' + kind;
  return m;
}
