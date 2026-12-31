import { eastFootprint } from './eastHalls.js';
import * as THREE from 'three';
import { groundShade } from './grounding.js';
import { COMPACT, pick, release } from './lite.js';
import roofData from './data/roofs.json';
import { unpackRoofs } from './elevation.js';
import frontages from './data/homes.json';
import { wallMaterial, surfaceMaterial, scan, NOISE } from './pbr.js';
import { cutGround } from './eastWalkPlan.js';
import { F as scienceFloor } from './fondrenPlan.js';
import { terrainHeight, terrainUnder, TERRAIN_BOUNDS } from './terrain.js';

// ---------------------------------------------------------------------------
// Procedural facade textures. Each texture covers 4 bays x 4 floors.
// ---------------------------------------------------------------------------
export const STYLE = {
  campus: { bay: 3.4, floor: 3.9 }, // SMU Collegiate Georgian: red brick, white 6-over-6 sash windows, stone lintels
  campusArch: { bay: 3.4, floor: 3.9 }, // campus brick with round-arched ground-floor windows in brick recesses (Hughes-Trigg)
  stone: { bay: 3.6, floor: 4.4 }, // limestone (Highland Park UMC etc.)
  bush: { bay: 4.8, floor: 5.4 }, // Bush Center: Cordova Cream limestone piers + dark brick panels with lattice screens
  commons: { bay: 3.6, floor: 4.2 }, // 2014 Residential Commons: cream rusticated ground floor, brick above, arched top floor (one tile = 16.8 m)
  gothic: { bay: 4.4, floor: 4.0 }, // Highland Park UMC: buff stone, buttressed bays, tall pointed lancets (one tile = 16 m elevation)
  meadows: { bay: 5.0, floor: 4.2 }, // Meadows Museum: orange-red brick, giant cast-stone pilasters, arched windows (one tile = whole elevation)
  house: { bay: 4.2, floor: 3.3 }, // University Park houses (tinted by vertex colour)
  other: { bay: 3.2, floor: 3.6 }, // commercial / modern
};
const TEX = 1024;

function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

/** Paint a facade: returns { color, height (for normals), rough, lit } canvases. */
function paintFacade(style) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = TEX; return c; };
  const color = mk(), height = mk(), rough = mk(), lit = mk();
  const g = color.getContext('2d'), h = height.getContext('2d', { willReadFrequently: true }), r = rough.getContext('2d'), l = lit.getContext('2d');
  const R = rnd(style.length * 131 + 7);
  const { bay, floor } = STYLE[style];
  const pxm = TEX / (bay * 4), pym = TEX / (floor * 4); // px per metre
  const arcade = style === 'campusArch';
  if (arcade) style = 'campus';
  l.fillStyle = '#000'; l.fillRect(0, 0, TEX, TEX);
  r.fillStyle = '#e6e6e6'; r.fillRect(0, 0, TEX, TEX);
  h.fillStyle = '#808080'; h.fillRect(0, 0, TEX, TEX);

  // ---- wall surface ----
  if (style === 'campus' || style === 'house') {
    const course = 0.075 * pym, blen = 0.225 * pxm;
    g.fillStyle = style === 'campus' ? '#cfc6b4' : '#d8d2c8'; // light buff-gray mortar
    g.fillRect(0, 0, TEX, TEX);
    h.fillStyle = '#484848'; h.fillRect(0, 0, TEX, TEX);
    let row = 0;
    for (let y = 0; y < TEX; y += course, row++) {
      const flemish = false; // SMU halls are laid in running bond
      const off = row % 2 ? blen * 0.5 : 0;
      for (let x = -off; x < TEX; x += blen) {
        let c;
        if (style === 'campus') {
          // Hyer's four-colour blend of hard-burned red-brown brick (campus standard since Dallas Hall)
          const v = R();
          const blend = v < 0.42 ? [139, 68, 52] : v < 0.64 ? [110, 51, 40] : v < 0.78 ? [94, 46, 38] : [168, 85, 62];
          const j = (R() - 0.5) * 14;
          const base = [blend[0] + j + (R() - 0.5) * 10, blend[1] + j * 0.5 + (R() - 0.5) * 6, blend[2] + j * 0.4 + (R() - 0.5) * 5];
          c = `rgb(${base.map((q) => Math.max(0, Math.min(255, q | 0))).join(',')})`;
        } else {
          const t = 224 + (R() - 0.5) * 24; c = `rgb(${t | 0},${(t - 2) | 0},${(t - 5) | 0})`;
        }
        const bw = flemish && R() < 0.3 ? blen * 0.52 : blen;
        g.fillStyle = c;
        g.fillRect(x + 1, y + 1, bw - 1.8, course - 1.4);
        const hv = 158 + (R() - 0.5) * 26;
        h.fillStyle = `rgb(${hv | 0},${hv | 0},${hv | 0})`;
        h.fillRect(x + 1, y + 1, bw - 1.8, course - 1.4);
        const rv = 215 + (R() - 0.5) * 30;
        r.fillStyle = `rgb(${rv | 0},${rv | 0},${rv | 0})`;
        r.fillRect(x + 1, y + 1, bw - 1.8, course - 1.4);
      }
    }
    // subtle limestone belt course / stringcourse at floor 1 on Georgian campus buildings
    if (style === 'campus') {
      const beltY = 3 * floor * pym - 10;
      g.fillStyle = '#e7dfd0'; g.fillRect(0, beltY, TEX, 14);
      g.fillStyle = 'rgba(40,30,22,0.22)'; g.fillRect(0, beltY + 14, TEX, 6);
      h.fillStyle = '#dcdcdc'; h.fillRect(0, beltY, TEX, 14);
      r.fillStyle = '#d4d4d4'; r.fillRect(0, beltY, TEX, 14);
    }
  } else if (style === 'stone') {
    g.fillStyle = '#cfc3a7'; g.fillRect(0, 0, TEX, TEX);
    h.fillStyle = '#555555'; h.fillRect(0, 0, TEX, TEX);
    const bh = 0.55 * pym, bl = 1.35 * pxm;
    let row = 0;
    for (let y = 0; y < TEX; y += bh, row++) for (let x = row % 2 ? -bl / 2 : 0; x < TEX; x += bl) {
      const t = (R() - 0.5) * 16;
      g.fillStyle = `rgb(${(222 + t) | 0},${(210 + t) | 0},${(184 + t) | 0})`;
      g.fillRect(x + 1.5, y + 1.5, bl - 3, bh - 3);
      h.fillStyle = '#b4b4b4'; h.fillRect(x + 2, y + 2, bl - 4, bh - 4);
      const rv = 200 + (R() - 0.5) * 24;
      r.fillStyle = `rgb(${rv | 0},${rv | 0},${rv | 0})`;
      r.fillRect(x + 1.5, y + 1.5, bl - 3, bh - 3);
    }
  } else {
    g.fillStyle = '#e2e0dc'; g.fillRect(0, 0, TEX, TEX);
    for (let y = 0; y < TEX; y += pym * floor) {
      g.fillStyle = '#c8c5be'; g.fillRect(0, y, TEX, 6);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, y + 6, TEX, 5);
    }
  }

  if (style === 'bush') { paintBush(g, h, r, l, R, pxm, pym, bay, floor); return { color, height, rough, lit }; }
  if (style === 'meadows') { paintMeadows(g, h, r, l, R, pxm, pym, bay); return { color, height, rough, lit }; }
  if (style === 'gothic') { paintGothic(g, h, r, l, R, pxm, pym, bay); return { color, height, rough, lit }; }
  if (style === 'commons') { paintCommons(g, h, r, l, R, pxm, pym, bay); return { color, height, rough, lit }; }

  // ---- windows ----
  for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
    const x0 = bx * bay * pxm, y0 = (3 - fy) * floor * pym; // canvas y grows downward; floor 0 at bottom
    if (arcade && fy === 0) { archedWindow(g, h, r, l, R, x0 + (bay / 2) * pxm, y0 + floor * pym, pxm, pym); continue; }
    let ww, wh, sill;
    if (style === 'campus') { ww = 1.18; wh = 2.18; sill = 0.92; }
    else if (style === 'stone') { ww = 1.55; wh = 3.0; sill = 0.8; }
    else if (style === 'house') { if ((bx + fy) % 3 === 2) continue; ww = 1.02; wh = 1.55; sill = 0.92; }
    else { ww = bay * 0.9; wh = 1.75; sill = 0.92; }
    const wx = x0 + ((bay - ww) / 2) * pxm, wy = y0 + (floor - sill - wh) * pym, W = ww * pxm, H = wh * pym;
    const trim = style === 'other' ? '#8c949c' : '#f6f3ec';
    // soft drop shadow behind sill & lintel
    g.fillStyle = 'rgba(22,16,12,0.22)';
    g.fillRect(wx - 8, wy + H + 10, W + 16, 8);
    // trim + lintel + sill
    g.fillStyle = trim; g.fillRect(wx - 6, wy - 6, W + 12, H + 12);
    h.fillStyle = '#cfcfcf'; h.fillRect(wx - 6, wy - 6, W + 12, H + 12);
    if (style === 'campus' || style === 'stone') {
      // splayed limestone flat arch with projecting keystone
      g.fillStyle = '#ebe4d4'; g.fillRect(wx - 13, wy - 24, W + 26, 18);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(wx - 13, wy - 7, W + 26, 3);
      g.fillStyle = '#f5f1e8'; g.fillRect(wx + W / 2 - 8, wy - 27, 16, 23);
      g.fillStyle = '#ebe4d4'; g.fillRect(wx - 11, wy + H + 5, W + 22, 10); // projecting sill
      h.fillStyle = '#e0e0e0'; h.fillRect(wx - 13, wy - 24, W + 26, 18); h.fillRect(wx - 11, wy + H + 5, W + 22, 10);
      r.fillStyle = '#d8d8d8'; r.fillRect(wx - 13, wy - 24, W + 26, 18); r.fillRect(wx - 11, wy + H + 5, W + 22, 10);
    }
    if (style === 'house') {
      const shCol = R() < 0.5 ? '#26352d' : '#262f3e';
      g.fillStyle = shCol;
      g.fillRect(wx - 6 - W * 0.42, wy - 5, W * 0.38, H + 10);
      g.fillRect(wx + W + 10, wy - 5, W * 0.38, H + 10);
      // shutter louver lines
      g.fillStyle = 'rgba(0,0,0,0.22)';
      for (let ly = wy; ly < wy + H; ly += 6) {
        g.fillRect(wx - 4 - W * 0.42, ly, W * 0.34, 2);
        g.fillRect(wx + W + 12, ly, W * 0.34, 2);
      }
    }
    // recessed glass with realistic sky reflection + subtle interior room depth
    const grd = g.createLinearGradient(0, wy, 0, wy + H);
    grd.addColorStop(0, '#8ba4bc');
    grd.addColorStop(0.32, '#4a5f75');
    grd.addColorStop(0.65, '#2b3949');
    grd.addColorStop(1, '#1c2530');
    g.fillStyle = grd; g.fillRect(wx, wy, W, H);
    // subtle interior blinds / upper room depth
    if (R() < 0.55) {
      g.fillStyle = 'rgba(220,214,200,0.18)';
      g.fillRect(wx + 2, wy + 2, W - 4, H * (0.18 + R() * 0.28));
    }
    // deep shadow reveal at top & sides of recessed window
    g.fillStyle = 'rgba(10,14,20,0.45)';
    g.fillRect(wx, wy, W, 6);
    g.fillRect(wx, wy, 4, H);
    h.fillStyle = '#282828'; h.fillRect(wx, wy, W, H);
    r.fillStyle = '#1c1c1c'; r.fillRect(wx, wy, W, H); // crisp reflective glass
    // muntins (6-over-6 sash for Georgian; mullions for modern)
    g.fillStyle = trim;
    if (style === 'other') { for (let k = 1; k < 4; k++) g.fillRect(wx + (W * k) / 4 - 2, wy, 4, H); }
    else {
      g.fillRect(wx, wy + H / 2 - 3, W, 6);
      for (let k = 1; k < 3; k++) g.fillRect(wx + (W * k) / 3 - 1.5, wy, 3, H);
      for (const fy2 of [0.25, 0.75]) g.fillRect(wx, wy + H * fy2 - 1.5, W, 3);
    }
    // lit-at-night version (warm varied interior glow)
    if (R() < 0.45) {
      const lg = l.createLinearGradient(0, wy, 0, wy + H);
      const warm = R() < 0.5;
      lg.addColorStop(0, warm ? '#ffe8b5' : '#ffd88a');
      lg.addColorStop(1, warm ? '#e8a852' : '#d99640');
      l.fillStyle = lg;
      l.fillRect(wx + 2, wy + 2, W - 4, H - 4);
      // muntin shadows over lit glass
      l.fillStyle = '#221810';
      l.fillRect(wx, wy + H / 2 - 2.5, W, 5);
      for (let k = 1; k < 3; k++) l.fillRect(wx + (W * k) / 3 - 1.2, wy, 2.4, H);
    }
  }
  return { color, height, rough, lit };
}

/** Round-arched ground-floor window set in a shadowed brick recess with a rubbed-brick arch ring and stone keystone. */
function archedWindow(g, h, r, l, R, cx, yb, pxm, pym) {
  const Y = (m) => yb - m * pym; // metres above floor -> canvas y
  const path = (c, hw, spring, bottom) => {
    c.beginPath(); c.moveTo(cx - hw * pxm, Y(bottom)); c.lineTo(cx - hw * pxm, Y(spring));
    c.ellipse(cx, Y(spring), hw * pxm, hw * pym, 0, Math.PI, 0); c.lineTo(cx + hw * pxm, Y(bottom)); c.closePath();
  };
  const spring = 2.45, ring = 1.18, rec = 0.95, gw = 0.7;
  // arch ring of lighter rubbed brick with radial joints
  path(g, ring, spring, spring); g.fillStyle = '#a65c43'; g.fill();
  g.save(); path(g, ring, spring, spring); g.clip();
  g.strokeStyle = 'rgba(214,200,178,0.85)'; g.lineWidth = 1.6;
  for (let k = 0; k <= 22; k++) {
    const a = Math.PI + (k / 22) * Math.PI;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * rec * pxm, Y(spring) + Math.sin(a) * rec * pym);
    g.lineTo(cx + Math.cos(a) * (ring + 0.05) * pxm, Y(spring) + Math.sin(a) * (ring + 0.05) * pym); g.stroke();
  }
  g.restore();
  h.fillStyle = '#9a9a9a'; path(h, ring, spring, spring); h.fill();
  // recess: brick continues inside, in shadow
  path(g, rec, spring, 0.05); g.fillStyle = 'rgba(28,16,10,0.42)'; g.fill();
  path(h, rec, spring, 0.05); h.fillStyle = '#2e2e2e'; h.fill();
  g.fillStyle = 'rgba(20,10,6,0.35)'; g.fillRect(cx - rec * pxm, Y(spring), rec * 2 * pxm, 7); // soffit shadow
  // keystone
  g.fillStyle = '#efe8da'; g.fillRect(cx - 0.13 * pxm, Y(spring + ring + 0.04), 0.26 * pxm, (ring - rec + 0.1) * pym);
  h.fillStyle = '#e8e8e8'; h.fillRect(cx - 0.13 * pxm, Y(spring + ring + 0.04), 0.26 * pxm, (ring - rec + 0.1) * pym);
  // white frame, then glass
  path(g, gw + 0.07, spring + 0.1, 0.62); g.fillStyle = '#f6f3ec'; g.fill();
  const grd = g.createLinearGradient(0, Y(spring + gw + 0.1), 0, Y(0.7));
  grd.addColorStop(0, '#8ba4bc'); grd.addColorStop(0.35, '#4a5f75'); grd.addColorStop(0.7, '#2b3949'); grd.addColorStop(1, '#1c2530');
  path(g, gw, spring + 0.1, 0.7); g.fillStyle = grd; g.fill();
  path(h, gw + 0.07, spring + 0.1, 0.62); h.fillStyle = '#343434'; h.fill();
  path(r, gw, spring + 0.1, 0.7); r.fillStyle = '#1c1c1c'; r.fill();
  // muntins: transom at the springing, fanlight rays, 6-over-6 below
  g.fillStyle = '#f6f3ec'; g.strokeStyle = '#f6f3ec'; g.lineWidth = 3;
  g.fillRect(cx - gw * pxm, Y(spring + 0.1) - 3, gw * 2 * pxm, 6);
  g.fillRect(cx - gw * pxm, Y(1.62) - 3, gw * 2 * pxm, 6);
  for (const f of [-1 / 3, 1 / 3]) g.fillRect(cx + f * gw * pxm - 1.5, Y(spring + 0.1), 3, (spring + 0.1 - 0.7) * pym);
  for (const m of [1.16, 2.04]) g.fillRect(cx - gw * pxm, Y(m) - 1.5, gw * 2 * pxm, 3);
  for (const a of [Math.PI * 1.25, Math.PI * 1.5, Math.PI * 1.75]) {
    g.beginPath(); g.moveTo(cx, Y(spring + 0.1)); g.lineTo(cx + Math.cos(a) * gw * pxm, Y(spring + 0.1) + Math.sin(a) * gw * pym); g.stroke();
  }
  // limestone sill
  g.fillStyle = '#ebe4d4'; g.fillRect(cx - (gw + 0.2) * pxm, Y(0.62), (gw + 0.2) * 2 * pxm, 0.12 * pym);
  h.fillStyle = '#e0e0e0'; h.fillRect(cx - (gw + 0.2) * pxm, Y(0.62), (gw + 0.2) * 2 * pxm, 0.12 * pym);
  if (R() < 0.5) {
    const lg = l.createLinearGradient(0, Y(spring + gw), 0, Y(0.7));
    lg.addColorStop(0, '#ffe8b5'); lg.addColorStop(1, '#e8a852');
    path(l, gw - 0.03, spring + 0.1, 0.73); l.fillStyle = lg; l.fill();
    l.fillStyle = '#221810'; l.fillRect(cx - gw * pxm, Y(spring + 0.1) - 2.5, gw * 2 * pxm, 5); l.fillRect(cx - gw * pxm, Y(1.62) - 2.5, gw * 2 * pxm, 5);
  }
}

function brickFill(g, h, r, R, pym, pxm, mortar, colour) {
  const course = 0.075 * pym, blen = 0.225 * pxm;
  g.fillStyle = mortar; g.fillRect(0, 0, TEX, TEX);
  h.fillStyle = '#484848'; h.fillRect(0, 0, TEX, TEX);
  let row = 0;
  for (let y = 0; y < TEX; y += course, row++) for (let x = row % 2 ? -blen / 2 : 0; x < TEX; x += blen) {
    const [cr, cg, cb] = colour(R());
    const j = (R() - 0.5) * 12;
    g.fillStyle = `rgb(${Math.max(0, cr + j) | 0},${Math.max(0, cg + j * 0.5) | 0},${Math.max(0, cb + j * 0.4) | 0})`;
    g.fillRect(x + 1, y + 1, blen - 1.8, course - 1.4);
    const hv = 158 + (R() - 0.5) * 26; h.fillStyle = `rgb(${hv | 0},${hv | 0},${hv | 0})`; h.fillRect(x + 1, y + 1, blen - 1.8, course - 1.4);
    const rv = 215 + (R() - 0.5) * 30; r.fillStyle = `rgb(${rv | 0},${rv | 0},${rv | 0})`; r.fillRect(x + 1, y + 1, blen - 1.8, course - 1.4);
  }
}

/** Dressed stone with coursed joints over a rectangle (canvas px). */
function ashlarRect(g, h, r, R, x, y, w, hh, course, base, joint = 'rgba(90,78,60,0.35)') {
  g.fillStyle = base; g.fillRect(x, y, w, hh);
  h.fillStyle = '#c8c8c8'; h.fillRect(x, y, w, hh);
  r.fillStyle = '#cfcfcf'; r.fillRect(x, y, w, hh);
  for (let yy = y + hh; yy > y; yy -= course) {
    const t = (R() - 0.5) * 10;
    g.fillStyle = `rgba(${t > 0 ? '255,250,240' : '120,105,80'},${Math.abs(t) * 0.012})`; g.fillRect(x, Math.max(y, yy - course), w, Math.min(course, yy - y));
    g.fillStyle = joint; g.fillRect(x, yy - 1.5, w, 2);
    h.fillStyle = '#707070'; h.fillRect(x, yy - 1.5, w, 2);
  }
}

function glass(g, h, r, x, y, w, hh) {
  const grd = g.createLinearGradient(0, y, 0, y + hh);
  grd.addColorStop(0, '#8ba4bc'); grd.addColorStop(0.35, '#4a5f75'); grd.addColorStop(0.7, '#2b3949'); grd.addColorStop(1, '#1c2530');
  g.fillStyle = grd; g.fillRect(x, y, w, hh);
  g.fillStyle = 'rgba(10,14,20,0.45)'; g.fillRect(x, y, w, 6); g.fillRect(x, y, 4, hh);
  h.fillStyle = '#282828'; h.fillRect(x, y, w, hh);
  r.fillStyle = '#1c1c1c'; r.fillRect(x, y, w, hh);
}

function litGlass(l, R, x, y, w, hh, p = 0.5) {
  if (R() > p) return;
  const lg = l.createLinearGradient(0, y, 0, y + hh);
  lg.addColorStop(0, '#ffe8b5'); lg.addColorStop(1, '#e0a24e');
  l.fillStyle = lg; l.fillRect(x + 2, y + 2, w - 4, hh - 4);
}

/** George W. Bush Presidential Center (Robert A.M. Stern, 2013): Cordova Cream limestone piers and spandrels
 *  framing dark red-brown brick panels; tall windows in dark bronze, some behind perforated brick lattice. */
function paintBush(g, h, r, l, R, pxm, pym, bay, floor) {
  brickFill(g, h, r, R, pym, pxm, '#7a6a5e', (v) => (v < 0.5 ? [107, 58, 46] : v < 0.8 ? [92, 50, 40] : [122, 68, 52]));
  const LIME = '#d8ccae', BRONZE = '#3a3029';
  for (let fy = 0; fy < 4; fy++) {
    const yb = TEX - fy * floor * pym, yt = yb - floor * pym; // canvas y of floor bottom / top
    const ground = fy % 2 === 0; // tile rows alternate: tall glazed lower storey, screened upper storey
    for (let bx = 0; bx < 4; bx++) {
      const x0 = bx * bay * pxm, pw = 1.1 * pxm;
      // window in the brick panel
      const ww = (ground ? 2.6 : 1.7) * pxm, wx = x0 + pw + ((bay - 1.1) * pxm - ww) / 2;
      const wy = yb - (ground ? 4.9 : 4.6) * pym, wh = (ground ? 3.8 : 3.2) * pym;
      g.fillStyle = 'rgba(20,12,8,0.4)'; g.fillRect(wx - 7, wy - 7, ww + 14, wh + 14); // deep reveal
      glass(g, h, r, wx, wy, ww, wh);
      litGlass(l, R, wx, wy, ww, wh, 0.6);
      g.fillStyle = BRONZE;
      g.fillRect(wx - 4, wy - 4, ww + 8, 6); g.fillRect(wx - 4, wy + wh - 2, ww + 8, 6);
      g.fillRect(wx - 4, wy, 6, wh); g.fillRect(wx + ww - 2, wy, 6, wh);
      const mull = ground ? 3 : 2;
      for (let k = 1; k < mull; k++) g.fillRect(wx + (ww * k) / mull - 2, wy, 4, wh);
      g.fillRect(wx, wy + wh * (ground ? 0.78 : 0.7), ww, 4);
      if (!ground && bx % 2 === 1) { // perforated brick lattice screen
        const cs = 0.3 * pxm, rs = 0.15 * pym;
        for (let yy = wy + 4, row = 0; yy < wy + wh - rs; yy += rs, row++) for (let xx = wx + 4 + (row % 2 ? cs / 2 : 0); xx < wx + ww - cs * 0.6; xx += cs) {
          g.fillStyle = R() < 0.5 ? '#6b3a2e' : '#5e3328'; g.fillRect(xx, yy, cs * 0.55, rs * 0.7);
          h.fillStyle = '#9a9a9a'; h.fillRect(xx, yy, cs * 0.55, rs * 0.7);
          r.fillStyle = '#d0d0d0'; r.fillRect(xx, yy, cs * 0.55, rs * 0.7);
          l.fillStyle = '#000'; l.fillRect(xx, yy, cs * 0.55, rs * 0.7);
        }
      }
      // limestone lintel + sill
      ashlarRect(g, h, r, R, wx - 10, wy - 0.45 * pym, ww + 20, 0.38 * pym, 0.38 * pym, LIME);
      ashlarRect(g, h, r, R, wx - 8, wy + wh + 4, ww + 16, 0.18 * pym, 0.18 * pym, '#e2d8bd');
      // full-height limestone pier at the bay's left edge (soft shadow on its right)
      ashlarRect(g, h, r, R, x0, yt, pw, yb - yt, 0.6 * pym, LIME);
      g.fillStyle = 'rgba(30,20,12,0.22)'; g.fillRect(x0 + pw, yt, 7, yb - yt);
    }
    // limestone spandrel / string course at the floor line
    ashlarRect(g, h, r, R, 0, yb - 0.95 * pym, TEX, 0.95 * pym, 0.95 * pym / 2, LIME);
    g.fillStyle = 'rgba(30,20,12,0.25)'; g.fillRect(0, yb - 0.95 * pym - 5, TEX, 5);
  }
}

/** Residential Commons (2014), from photos of Ware/Armstrong: a cream rusticated cast-stone ground floor, white
 *  string courses, red-brown brick upper floors with white-framed sash windows, arch-headed windows on the top floor. */
function paintCommons(g, h, r, l, R, pxm, pym, bay) {
  const Y = (m) => TEX - m * pym;
  brickFill(g, h, r, R, pym, pxm, '#cfc6b4', (v) => (v < 0.42 ? [139, 68, 52] : v < 0.64 ? [118, 55, 43] : v < 0.8 ? [100, 48, 39] : [160, 80, 60]));
  // ground floor: rusticated cast stone (deep horizontal channels)
  ashlarRect(g, h, r, R, 0, Y(3.6), TEX, 3.6 * pym, 0.45 * pym, '#e9e1cf', 'rgba(90,78,60,0.55)');
  for (let y = 0.45; y < 3.6; y += 0.45) { g.fillStyle = 'rgba(70,60,45,0.35)'; g.fillRect(0, Y(y) - 2, TEX, 4); h.fillStyle = '#505050'; h.fillRect(0, Y(y) - 2, TEX, 4); }
  // string courses + top band
  for (const [y0, hh] of [[3.6, 0.42], [12.9, 0.28]]) { ashlarRect(g, h, r, R, 0, Y(y0 + hh), TEX, hh * pym, hh * pym, '#f2eee5'); g.fillStyle = 'rgba(30,20,12,0.25)'; g.fillRect(0, Y(y0), TEX, 5); }
  ashlarRect(g, h, r, R, 0, Y(16.8), TEX, 0.8 * pym, 0.8 * pym, '#f2eee5');
  const win = (cx, y0, w, hh, arched, stone) => {
    const x = cx - (w / 2) * pxm, top = Y(y0 + hh), H = hh * pym, W = w * pxm, rad = W / 2;
    g.fillStyle = stone ? '#d9cfbb' : '#f4f1ea'; // surround
    g.beginPath();
    if (arched) { g.moveTo(x - 7, Y(y0) + 7); g.lineTo(x - 7, top + rad); g.arc(cx, top + rad, rad + 7, Math.PI, 0); g.lineTo(x + W + 7, Y(y0) + 7); }
    else g.rect(x - 7, top - 7, W + 14, H + 14);
    g.fill();
    g.save(); g.beginPath();
    if (arched) { g.moveTo(x, Y(y0)); g.lineTo(x, top + rad); g.arc(cx, top + rad, rad, Math.PI, 0); g.lineTo(x + W, Y(y0)); g.closePath(); }
    else g.rect(x, top, W, H);
    g.clip(); glass(g, h, r, x, top, W, H);
    g.fillStyle = '#f4f1ea';
    g.fillRect(cx - 2, top, 4, H); g.fillRect(x, top + H * (arched ? 0.42 : 0.5) - 2, W, 4); // sash muntins
    g.restore();
    litGlass(l, R, x, top + (arched ? rad : 0), W, H - (arched ? rad : 0), 0.5);
    if (!arched && !stone) { g.fillStyle = '#ece6da'; g.fillRect(x - 10, Y(y0) + 4, W + 20, 9); } // sill
  };
  for (let bx = 0; bx < 4; bx++) {
    const cx = (bx + 0.5) * bay * pxm;
    win(cx, 0.9, 1.35, 2.1, false, true);
    for (const y0 of [4.6, 7.7, 10.8]) win(cx, y0, 1.3, 1.85, false, false);
    win(cx, 13.6, 1.3, 2.05, bx % 2 === 1, false);
  }
}

/** French Gothic Revival church walls: coursed buff stone, a buttress on every bay line, tall two-light
 *  pointed lancets with a quatrefoil in the head, a low aisle window beneath. */
function paintGothic(g, h, r, l, R, pxm, pym, bay) {
  const Y = (m) => TEX - m * pym;
  ashlarRect(g, h, r, R, 0, 0, TEX, TEX, 0.5 * pym, '#dccfb1', 'rgba(110,96,70,0.32)');
  for (let y = 0; y < TEX; y += 0.5 * pym) for (let x = (Math.floor(y / (0.5 * pym)) % 2) * 0.6 * pxm; x < TEX; x += 1.2 * pxm) { // head joints
    g.fillStyle = 'rgba(110,96,70,0.25)'; g.fillRect(x, y, 2, 0.5 * pym);
    const t = (R() - 0.5) * 18; g.fillStyle = `rgba(${t > 0 ? '255,248,230' : '120,100,70'},${Math.abs(t) * 0.006})`; g.fillRect(x + 2, y + 2, 1.2 * pxm - 3, 0.5 * pym - 3);
  }
  const lancet = (cx, w, y0, y1, fill) => { // pointed arch path, springing at y1 - w*0.87 (metres)
    const sp = Y(y1 - w * 0.866), top = Y(y1), L = cx - (w / 2) * pxm, Rr = cx + (w / 2) * pxm, rad = w * pxm;
    g.beginPath(); g.moveTo(L, Y(y0)); g.lineTo(L, sp);
    g.arcTo(L, top + (sp - top) * 0.25, cx, top, rad * 0.9); g.lineTo(cx, top);
    g.arcTo(Rr, top + (sp - top) * 0.25, Rr, sp, rad * 0.9); g.lineTo(Rr, Y(y0)); g.closePath();
    g.fillStyle = fill; g.fill();
  };
  for (let bx = 0; bx < 4; bx++) {
    const cx = (bx + 0.5) * bay * pxm;
    // tall clerestory lancet with moulded surround
    lancet(cx, 2.2, 3.5, 9.9, '#cbbd9c');
    lancet(cx, 1.8, 3.75, 9.65, '#2e3a48');
    const grd = g.createLinearGradient(0, Y(9.65), 0, Y(3.75));
    grd.addColorStop(0, 'rgba(150,120,170,0.35)'); grd.addColorStop(0.5, 'rgba(90,70,120,0.25)'); grd.addColorStop(1, 'rgba(160,60,60,0.2)');
    lancet(cx, 1.8, 3.75, 9.65, grd); // hint of stained glass
    g.fillStyle = '#cbbd9c'; g.fillRect(cx - 3, Y(8.3), 6, 4.6 * pym); // central mullion
    g.strokeStyle = '#cbbd9c'; g.lineWidth = 5; g.beginPath(); g.arc(cx, Y(8.75), 0.4 * pxm, 0, Math.PI * 2); g.stroke(); // quatrefoil ring
    for (let k = 0; k < 4; k++) g.fillRect(cx - 0.9 * pxm, Y(7.6 - k * 1.0), 0.9 * pxm * 2, 3); // lead bars
    l.fillStyle = 'rgba(255,190,120,0.8)'; l.fillRect(cx - 0.85 * pxm, Y(8.9), 1.7 * pxm, 5.1 * pym);
    h.fillStyle = '#303030'; h.fillRect(cx - pxm, Y(9.9), 2 * pxm, 6.2 * pym);
    r.fillStyle = '#202020'; r.fillRect(cx - pxm, Y(9.9), 2 * pxm, 6.2 * pym);
    // low aisle window
    lancet(cx, 1.1, 0.8, 2.9, '#cbbd9c'); lancet(cx, 0.85, 0.95, 2.75, '#2c3644');
    // sill course
    ashlarRect(g, h, r, R, 0, Y(3.5), TEX, 0.3 * pym, 0.3 * pym, '#e6dabf');
  }
  // buttresses on the bay lines (stepping back with sloped set-offs)
  for (let bx = 0; bx <= 4; bx++) {
    const x = bx * bay * pxm;
    for (const [y0, y1, w] of [[0, 4.5, 0.9], [4.5, 8, 0.75], [8, 16, 0.6]]) {
      ashlarRect(g, h, r, R, x - (w / 2) * pxm, Y(y1), w * pxm, (y1 - y0) * pym, 0.5 * pym, '#e2d6ba');
      g.fillStyle = 'rgba(40,30,20,0.28)'; g.fillRect(x + (w / 2) * pxm, Y(y1), 7, (y1 - y0) * pym);
      g.fillStyle = '#efe5cc'; g.fillRect(x - (w / 2) * pxm, Y(y1) - 6, w * pxm, 6);
    }
  }
  // corbel table + parapet band at the top of the tile
  ashlarRect(g, h, r, R, 0, Y(16), TEX, 0.8 * pym, 0.4 * pym, '#e6dabf');
  for (let x = 6; x < TEX; x += 0.6 * pxm) { g.fillStyle = 'rgba(40,30,20,0.3)'; g.fillRect(x, Y(15.2), 0.3 * pxm, 8); }
}

/** Meadows Museum (Hartman-Cox, 2001): orange-red brick, giant-order cast-stone pilasters with simplified
 *  Ionic capitals, tall round-arched windows with stone archivolts, heavy entablature. Tile = whole 16.8 m wall. */
function paintMeadows(g, h, r, l, R, pxm, pym, bay) {
  brickFill(g, h, r, R, pym, pxm, '#cbbfae', (v) => (v < 0.45 ? [154, 74, 55] : v < 0.75 ? [140, 66, 48] : v < 0.9 ? [170, 86, 62] : [120, 56, 42]));
  const CAST = '#ebe3d2', Y = (m) => TEX - m * pym;
  // cast-stone base and entablature
  ashlarRect(g, h, r, R, 0, Y(1.1), TEX, 1.1 * pym, 0.55 * pym, '#e2d8c4');
  ashlarRect(g, h, r, R, 0, Y(16.8), TEX, (16.8 - 13.9) * pym, 0.7 * pym, CAST, 'rgba(90,78,60,0.18)');
  g.fillStyle = 'rgba(40,28,20,0.3)'; g.fillRect(0, Y(13.9), TEX, 6); // shadow under architrave
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, Y(14.6), TEX, 3); g.fillRect(0, Y(15.2), TEX, 3); // fasciae
  for (let bx = 0; bx < 4; bx++) {
    const x0 = bx * bay * pxm, cx = x0 + (bay / 2) * pxm;
    // tall round-arched window
    const aw = 2.1 * pxm, ax = cx - aw / 2, sill = Y(2.0), spring = Y(8.4), rad = aw / 2;
    g.save(); g.beginPath(); g.moveTo(ax, sill); g.lineTo(ax, spring); g.arc(cx, spring, rad, Math.PI, 0); g.lineTo(ax + aw, sill); g.closePath();
    // archivolt ring
    g.save(); g.lineWidth = 0.32 * pxm; g.strokeStyle = CAST; g.stroke(); g.restore();
    h.save(); h.beginPath(); h.moveTo(ax, sill); h.lineTo(ax, spring); h.arc(cx, spring, rad, Math.PI, 0); h.lineTo(ax + aw, sill); h.lineWidth = 0.32 * pxm; h.strokeStyle = '#d0d0d0'; h.stroke(); h.restore();
    g.clip(); h.save(); h.beginPath(); h.moveTo(ax, sill); h.lineTo(ax, spring); h.arc(cx, spring, rad, Math.PI, 0); h.lineTo(ax + aw, sill); h.closePath(); h.clip();
    r.save(); r.beginPath(); r.rect(ax, spring - rad, aw, sill - spring + rad); r.clip();
    glass(g, h, r, ax, spring - rad, aw, sill - spring + rad);
    g.fillStyle = '#f2eee6'; // white muntins: transom at the springline + two mullions + fan bars
    g.fillRect(ax, spring - 2, aw, 5);
    for (const f of [1 / 3, 2 / 3]) g.fillRect(ax + aw * f - 2, spring - rad, 4, sill - spring + rad);
    for (let yy = spring + (sill - spring) / 4; yy < sill; yy += (sill - spring) / 4) g.fillRect(ax, yy - 1.5, aw, 3);
    g.restore(); h.restore(); r.restore();
    litGlass(l, R, ax, spring, aw, sill - spring, 0.4);
    g.fillStyle = CAST; g.fillRect(cx - 0.2 * pxm, spring - rad - 0.2 * pym, 0.4 * pxm, 0.55 * pym); // keystone
    ashlarRect(g, h, r, R, ax - 0.25 * pxm, sill, aw + 0.5 * pxm, 0.22 * pym, 0.22 * pym, CAST); // sill
    // square attic window between the arch and the entablature
    const qw = 1.4 * pxm, qy = Y(12.4);
    g.fillStyle = CAST; g.fillRect(cx - qw / 2 - 9, qy - 9, qw + 18, 1.4 * pym + 18);
    glass(g, h, r, cx - qw / 2, qy, qw, 1.4 * pym);
    g.fillStyle = '#f2eee6'; g.fillRect(cx - 2, qy, 4, 1.4 * pym); g.fillRect(cx - qw / 2, qy + 0.7 * pym - 2, qw, 4);
    litGlass(l, R, cx - qw / 2, qy, qw, 1.4 * pym, 0.4);
    // giant-order pilaster on the bay line (drawn twice at the seam so it tiles)
    for (const px of bx === 0 ? [0, TEX] : [x0]) {
      const pw = 0.85 * pxm;
      ashlarRect(g, h, r, R, px - pw / 2 - 6, Y(1.8), pw + 12, 0.7 * pym, 0.35 * pym, CAST); // pilaster base
      ashlarRect(g, h, r, R, px - pw / 2, Y(13.2), pw, (13.2 - 1.8) * pym, 0.6 * pym, CAST, 'rgba(90,78,60,0.15)');
      g.fillStyle = 'rgba(40,26,18,0.28)'; g.fillRect(px + pw / 2, Y(13.2), 6, (13.2 - 1.8) * pym);
      // simplified Ionic capital: abacus + paired volutes
      ashlarRect(g, h, r, R, px - pw / 2 - 10, Y(13.9), pw + 20, 0.7 * pym, 0.35 * pym, '#f1ebdf');
      g.fillStyle = 'rgba(80,66,48,0.55)';
      for (const s of [-1, 1]) { g.beginPath(); g.arc(px + s * (pw / 2 - 2), Y(13.45), 0.16 * pym, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = 'rgba(80,66,48,0.55)'; g.stroke(); }
      h.fillStyle = '#d8d8d8'; h.fillRect(px - pw / 2 - 10, Y(13.9), pw + 20, 0.7 * pym);
    }
  }
}

function heightToNormal(canvas, strength = 2.2) {
  const W = canvas.width, H = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(W, H);
  const row = W * 4, dst = img.data;
  for (let y = 0; y < H; y++) {
    const prev = (y === 0 ? H - 1 : y - 1) * row;
    const next = (y === H - 1 ? 0 : y + 1) * row;
    for (let x = 0, i = y * row; x < row; x += 4, i += 4) {
      const dx = (src[x === row - 4 ? i + 4 - row : i + 4] / 255 - src[x ? i - 4 : i - 4 + row] / 255) * strength;
      const dy = (src[next + x] / 255 - src[prev + x] / 255) * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      dst[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      dst[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      dst[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      dst[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function tex(canvas, srgb) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function facadeMaterial(style) {
  const p = paintFacade(style);
  return new THREE.MeshStandardMaterial({
    vertexColors: true, map: tex(p.color, true), normalMap: tex(heightToNormal(p.height, 2.6), false), normalScale: new THREE.Vector2(0.58, 0.58),
    roughnessMap: tex(p.rough, false), roughness: 1, metalness: style === 'other' ? 0.14 : 0.06,
    emissiveMap: tex(p.lit, true), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0,
  });
}

/** Cut-limestone ashlar for building plinths: one tile = 2.4 m x 1.2 m (two 0.6 m courses). */
let ashlar;
export function ashlarMaterial() {
  if (ashlar) return ashlar.clone();
  const S = 512, c = document.createElement('canvas'), hc = document.createElement('canvas');
  c.width = hc.width = S; c.height = hc.height = S / 2;
  const g = c.getContext('2d'), h = hc.getContext('2d', { willReadFrequently: true }), R = rnd(1203);
  g.fillStyle = '#b9b09e'; g.fillRect(0, 0, S, S / 2);
  h.fillStyle = '#404040'; h.fillRect(0, 0, S, S / 2);
  const rowH = S / 4, blk = S / 2;
  for (let r = 0; r < 2; r++) for (let k = -1; k < 3; k++) {
    const x = k * blk + (r % 2) * blk / 2, y = r * rowH;
    const v = 226 + (R() - 0.5) * 18;
    g.fillStyle = `rgb(${v | 0},${(v - 7) | 0},${(v - 22) | 0})`; g.fillRect(x + 2, y + 2, blk - 4, rowH - 4);
    h.fillStyle = '#b0b0b0'; h.fillRect(x + 2, y + 2, blk - 4, rowH - 4);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 2, y + 2, blk - 4, 3);
  }
  for (let i = 0; i < 5000; i++) {
    const v = 150 + R() * 100;
    g.fillStyle = `rgba(${v | 0},${(v - 8) | 0},${(v - 22) | 0},${0.15 + R() * 0.2})`;
    g.fillRect(R() * S, R() * S / 2, 1.5, 1.5);
  }
  const map = tex(c, true);
  ashlar = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: tex(heightToNormal(hc, 2.0), false), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.92, metalness: 0 });
  return ashlar.clone();
}

/** Scanned slate laid up the slope; flat roofs get weathered membrane with ponding stains and seams. */
function roofMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tD: { value: scan('slateD') }, tN: { value: scan('slateN') }, tC: { value: scan('concreteD') } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP, vRN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = (modelMatrix * vec4(position, 1.)).xyz; vRN = mat3(modelMatrix) * normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRP, vRN; uniform sampler2D tD, tN, tC; ${NOISE} vec3 rNb = vec3(0); float rR = .8;`)
      .replace('#include <color_fragment>', `{
        vec3 N = normalize(vRN); if (N.y < 0.) N = -N;
        if (N.y < .995) {
          vec3 T = normalize(vec3(N.z, 0., -N.x)), B = cross(N, T); // T along the eave, B up the slope
          vec2 q = vec2(dot(vRP, T), dot(vRP, B)) / 3.; q.y = fract(q.y) * .925; // skip the scan's ridge strip
          vec2 g = vec2(dot(vRP, T), dot(vRP, B)) / 3.; vec2 dx = dFdx(g), dy = dFdy(g);
          vec3 c = textureGrad(tD, q, dx, dy).rgb, nr = textureGrad(tN, q, dx, dy).rgb;
          float l = dot(c, vec3(.33)) / .115;
          diffuseColor.rgb = vColor * mix(vec3(l), c / .115, .5) * (.80 + .4 * fbm2(g * .9)) * .92;
          vec2 t = (nr.rg * 2. - 1.) * 1.5; rNb = T * t.x + B * t.y; rR = .62;
        } else {
          vec2 q = vRP.xz; float pond = smoothstep(.42, .72, fbm2(q * .13)); float d = dot(texture2D(tC, q * .21).rgb, vec3(.33)) / .30;
          float fw = fwidth(q.x) + fwidth(q.y); float seam = (1. - smoothstep(.02, .02 + fw, abs(mod(q.x, 3.) - 1.5))) * clamp(.05 / fw, 0., 1.);
          diffuseColor.rgb = vColor * mix(1., d, .5) * (.95 - .30 * pond) * (1. - .22 * seam); rR = .9;
        }
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rR;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rNb, 0.)).xyz);');
  };
  return mat;
}

// ---------------------------------------------------------------------------
// Geometry builder
// ---------------------------------------------------------------------------
const C = (hex) => new THREE.Color(hex);
function polyArea(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; a += x1 * z2 - x2 * z1; } return a / 2; }

/** Membrane (white) roofs, huge footprints and garages get flat roofs; everything else gets a hip roof. */
function underCanopy(b) {
  if (!b.rc) return false;
  const c = parseInt(b.rc.slice(1),16);
  return ((c>>8)&255) > (c>>16)+5 && ((c>>8)&255) > (c&255)+5;
}

export function isFlatRoof(b, pts) {
  // A bright shingle roof can resemble a white membrane from above.
  // Prefer measured inward slope. A canopy-coloured return over a house
  // can also be the top of an oak, which is a poor guide to a flat roof.
  if (b.k === 'house') {
    if (b.lf === 0) return false;
    if (!b.flat && (underCanopy(b) || (pts.length > 5 && b.lf === 1))) return false;
  }
  if (b.flat || b.k === 'parking') return true; // bright membrane roof in the aerial photo, or a garage
  if (b.lf != null) return b.lf === 1; // measured by lidar (tools/build_lidar.py)
  return Math.abs(polyArea(pts)) > 9000;
}

export class Buf {
  constructor(uv, worldUVScale = 0) { this.pos = []; this.col = []; this.uv = uv ? [] : null; this.worldUVScale = worldUVScale; this.wall = null; }
  tri(a, b, c, col, uvs) {
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.col.push(col.r, col.g, col.b);
    if (this.uv) {
      if (uvs) this.uv.push(...uvs);
      else if (this.worldUVScale) {
        const s = this.worldUVScale;
        this.uv.push(a[0] * s, a[2] * s, b[0] * s, b[2] * s, c[0] * s, c[2] * s);
      } else this.uv.push(0, 0, 0, 0, 0, 0);
    }
  }
  /** Wall panel: uv in metres (0..L, y0..y1 above the first floor); wall = [length, height, bays, storeys]. */
  wallQuad(a, b, c, d, col, L, y0, y1, wall, x = 0) {
    this.quad(a, b, c, d, col, [x, y0, x+L, y0, x+L, y1, x, y1]);
    this.wall ||= [];
    for (let i = 0; i < 6; i++) this.wall.push(...wall);
  }
  quad(a, b, c, d, col, uvs) { // a-b-c-d counter-clockwise seen from the front
    this.tri(a, b, c, col, uvs && [uvs[0], uvs[1], uvs[2], uvs[3], uvs[4], uvs[5]]);
    this.tri(a, c, d, col, uvs && [uvs[0], uvs[1], uvs[4], uvs[5], uvs[6], uvs[7]]);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.wall) g.setAttribute('aWall', new THREE.Float32BufferAttribute(this.wall, 4));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** Triangulate a horizontal polygon at height y into buf (facing up). */
function cap(buf, pts, y, col) {
  const v2 = pts.map(([x, z]) => new THREE.Vector2(x, z));
  let tris = [];
  try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch { return; }
  for (const t of tris) {
    const [a, b, c] = t.map((i) => v2[i]);
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const o = cross > 0 ? [a, c, b] : [a, b, c];
    buf.tri([o[0].x, y, o[0].y], [o[1].x, y, o[1].y], [o[2].x, y, o[2].y], col);
  }
}

/** Centred, rounded, de-duplicated, counter-clockwise closed ring for the skeleton (or null). */
export function cleanRing(pts) {
  if (pts.length > 80) return null;
  let ox = 0, oy = 0;
  for (const [x, z] of pts) { ox += x; oy -= z; }
  ox /= pts.length; oy /= pts.length;
  let ring = pts.map(([x, z]) => [Math.round((x - ox) * 100) / 100, Math.round((-z - oy) * 100) / 100]);
  // drop near-duplicates and nearly collinear points
  for (let pass = 0; pass < 3; pass++) {
    const out = [];
    for (let i = 0; i < ring.length; i++) {
      const p = ring[(i - 1 + ring.length) % ring.length], c = ring[i], n = ring[(i + 1) % ring.length];
      const ax = c[0] - p[0], ay = c[1] - p[1], bx = n[0] - c[0], by = n[1] - c[1];
      const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la < 0.3) continue;
      if (Math.abs(ax * by - ay * bx) / (la * lb) < 0.06 && ax * bx + ay * by > 0) continue;
      out.push(c);
    }
    ring = out;
  }
  if (ring.length < 3) return null;
  if (polyArea(ring) < 0) ring.reverse();
  ring.push(ring[0]);
  return { pts: ring, ox, oy };
}

/** Hip roof from the straight skeleton. Returns false if the skeleton failed. */
const roofs=unpackRoofs(roofData);

function skeletonRoof(slateBuf, trimBuf, baked, h, pitch, maxRise, col, dormers, dormerCol = col) {
  // baked by tools/bake_roofs.mjs: vertices [x, y(north), t] and one polygon per footprint edge
  if (!baked) return false;
  if (baked.tri) {
    const {v,tri}=baked, points=new Array(v.length/3), cap=maxRise/pitch;
    for(let i=0;i<v.length;i+=3) points[i/3]=[v[i],h+Math.min(v[i+2],cap)*pitch,-v[i+1]];
    for(let i=0;i<tri.length;i+=3) slateBuf.tri(points[tri[i]],points[tri[i+1]],points[tri[i+2]],col);
    return true;
  }
  const sk = { vertices: [], polygons: baked.f };
  for (let i = 0; i < baked.v.length; i += 3) sk.vertices.push([baked.v[i], baked.v[i + 1], baked.v[i + 2]]);
  const tcap = maxRise / pitch;
  const V = sk.vertices.map(([x, y, t]) => [x, h + Math.min(t, tcap) * pitch, -y]);
  for (const poly of sk.polygons) {
    const v2 = poly.map((i) => new THREE.Vector2(sk.vertices[i][0], sk.vertices[i][1]));
    let tris = [];
    try { tris = THREE.ShapeUtils.triangulateShape(v2, []); } catch { continue; }
    for (const t of tris) slateBuf.tri(V[poly[t[0]]], V[poly[t[2]]], V[poly[t[1]]], col);
    // dormers along long eaves
    if (dormers) {
      const eave = poly.filter((i) => sk.vertices[i][2] < 1e-6);
      if (eave.length !== 2) continue;
      const [a, b] = eave.map((i) => sk.vertices[i]);
      const ax = a[0], az = -a[1], bx = b[0], bz = -b[1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 11) continue;
      // inward direction = toward the face's highest vertex
      const top = poly.reduce((m, i) => (sk.vertices[i][2] > sk.vertices[m][2] ? i : m), poly[0]);
      const tx = sk.vertices[top][0], tz = -sk.vertices[top][1];
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      let nx = -dz, nz = dx; // perpendicular
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if ((tx - mx) * nx + (tz - mz) * nz < 0) { nx = -nx; nz = -nz; }
      const depthMax = Math.min(...poly.map((i) => sk.vertices[i][2]).filter((t) => t > 0.5), 99);
      if (depthMax < 3.2) continue;
      const n = Math.floor((L - 4) / 4.4);
      for (let k = 0; k < n; k++) {
        const s = 2 + (L - 4) * ((k + 0.5) / n);
        const cx = ax + dx * s + nx * 1.5, cz = az + dz * s + nz * 1.5;
        dormer(trimBuf, cx, cz, h + 1.5 * pitch, dx, dz, -nx, -nz, dormerCol);
      }
    }
  }
  return true;
}

const WHITE = C('#ddd6c6'), GLASS = C('#2c3644');
function dormer(buf, cx, cz, y0, dx, dz, ox, oz, slate) {
  // front face at (cx, cz) facing outward (ox, oz); width 1.5, wall 1.5 tall, depth 1.9
  const w = 0.75, H = 1.5, D = 1.9, peak = 0.75;
  const P = (u, y, d) => [cx + dx * u - ox * d, y0 + y, cz + dz * u - oz * d];
  buf.quad(P(-w, 0, 0), P(w, 0, 0), P(w, H, 0), P(-w, H, 0), WHITE);
  buf.tri(P(-w, H, 0), P(w, H, 0), P(0, H + peak, 0), WHITE);
  const gw = 0.42, gb = 0.2, gt = H - 0.18;
  const f = -0.02;
  buf.quad(P(-gw, gb, f), P(gw, gb, f), P(gw, gt, f), P(-gw, gt, f), GLASS);
  for (const s of [-1, 1]) buf.quad(P(s * w, 0, 0), P(s * w, 0, D), P(s * w, H, D), P(s * w, H, 0), WHITE);
  buf.quad(P(-w - 0.12, H - 0.05, -0.15), P(0, H + peak, -0.15), P(0, H + peak, D), P(-w - 0.12, H - 0.05, D), slate);
  buf.quad(P(0, H + peak, -0.15), P(w + 0.12, H - 0.05, -0.15), P(w + 0.12, H - 0.05, D), P(0, H + peak, D), slate);
}

/** Mansard: steep slate slopes from the eave up to an inset flat top, with dormers along the longer sides. */
function mansard(slateBuf, trimBuf, pts, h, rise, inset, slateCol, dormerCol, topCol) {
  const N = pts.length;
  let A = 0;
  for (let i = 0; i < N; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % N]; A += x1 * z2 - x2 * z1; }
  const inward = (dx, dz) => (A > 0 ? [-dz, dx] : [dz, -dx]);
  const dir = (i) => { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % N], L = Math.hypot(bx - ax, bz - az) || 1; return [(bx - ax) / L, (bz - az) / L, L]; };
  const inner = pts.map(([x, z], i) => {
    const [d1x, d1z] = dir((i - 1 + N) % N), [d2x, d2z] = dir(i);
    const n1 = inward(d1x, d1z), n2 = inward(d2x, d2z);
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    const f = Math.min(2.2, 1 / Math.max(0.2, k)) * inset; // miter, clamped at sharp corners
    return [x + (n1[0] + n2[0]) * f, z + (n1[1] + n2[1]) * f];
  });
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const [ax, az] = pts[i], [bx, bz] = pts[j], [cx2, cz2] = inner[j], [dx2, dz2] = inner[i];
    slateBuf.quad([ax, h, az], [bx, h, bz], [cx2, h + rise, cz2], [dx2, h + rise, dz2], slateCol);
    trimBuf.quad([ax, h - 0.35, az], [bx, h - 0.35, bz], [bx, h + 0.05, bz], [ax, h + 0.05, az], WHITE); // cornice band
  }
  cap(trimBuf, inner, h + rise, topCol.clone().lerp(C('#c9c6bd'), 0.5));
  for (let i = 0; i < N; i++) {
    const [dx, dz, L] = dir(i);
    if (L < 7) continue;
    const [nx, nz] = inward(dx, dz);
    const n = Math.floor((L - 3) / 4.6);
    for (let k = 0; k < n; k++) {
      const u = (L - (n - 1) * 4.6) / 2 + k * 4.6;
      const px = pts[i][0] + dx * u + nx * inset * 0.28, pz = pts[i][1] + dz * u + nz * inset * 0.28;
      dormer(trimBuf, px, pz, h + rise * 0.28, dx, dz, -nx, -nz, dormerCol);
    }
  }
}

/**
 * Build every building mesh into 300 m tiles. Uses b.rc (roof colour sampled from the aerial photo)
 * and b.flat (bright membrane roof) from tools/build_imagery.py.
 */
export function buildBuildingMeshes(world, root, { displayName, STONE }) {
  const R = rnd(1915);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const mats = { bush: facadeMaterial('bush'), meadows: facadeMaterial('meadows'), gothic: facadeMaterial('gothic') }; // one-off elevations stay painted
  world.wallMats.push(...Object.values(mats));
  for (const s of ['campus', 'campusArch', 'stone', 'commons', 'house', 'other']) mats[s] = wallMaterial(s);
  const roofMat = surfaceMaterial('stone', { vertexColors: true, side: THREE.DoubleSide, scale: 0.5, roof: true });
  const slateMat = roofMaterial(), plinthMat = ashlarMaterial();
  const brickChimney = C('#8b4434');
  const houseWalls = ['#f1e8da', '#c98c74', '#ece4d6', '#b07a62', '#e3ddd2', '#d2b8a0', '#f4efe6', '#c9a98d', '#a5695a'];
  const otherWalls = ['#dedad2', '#c9c4ba', '#e6e0d6', '#bfc4c8', '#d4c2a8'];
  const tiles = new Map();
  const tileFor = (x, z) => {
    const k = Math.floor(x / 300) + ',' + Math.floor(z / 300);
    let t = tiles.get(k);
    if (!t) tiles.set(k, (t = { walls: { campus: new Buf(true), campusArch: new Buf(true), stone: new Buf(true), bush: new Buf(true), meadows: new Buf(true), gothic: new Buf(true), commons: new Buf(true), house: new Buf(true), other: new Buf(true) }, roof: new Buf(false), slate: new Buf(false), plinth: new Buf(true) }));
    return t;
  };
  // Real projecting stonework. Keep it instanced by block so raking
  // sunlight reveals the profile without one draw call per window.
  const trim = new Map(), drains = new Map(), block = new THREE.BoxGeometry();
  const limestone = surfaceMaterial('stone', { color: '#e2d7c2', scale: 0.7 });
  const stats = { skeleton: 0, flat: 0, fail: 0 };
  world.bInfo = [];

  world.data.buildings.forEach((b, bi) => {
    if (b.k === 'stadium' || b.k==='roof' && b.p[0]===142.4 && b.p[1]===375.5) return;
    const collins=b.n==='James M. Collins Executive Education Center';
    let pts = [];
    for (let i = 0; i < b.p.length; i += 2) pts.push([b.p[i], b.p[i + 1]]);
    const east = eastFootprint(b.n), harold = b.n === 'Harold Clark Simmons Hall';
    if (east) pts = east;
    if (polyArea(pts) > 0) pts = pts.reverse(); // clockwise in x/z => outward-facing walls
    const area = Math.abs(polyArea(pts));
    let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x; cz += z; } cx /= pts.length; cz /= pts.length;
    const T = tileFor(cx, cz);
    const name = b.n ? displayName(b.n) : '';
    // seat the building on the slope: floor level just above the uphill side, plinth down to the lowest ground
    const ground = terrainUnder(pts);
    const roofC = b.rc ? C(b.rc) : C('#7d8285');
    if (b.k === 'roof') { cap(T.roof, pts, ground.mean + b.h, C('#dedbd4')); return; }

    const campus = b.k === 'campus' || (b.n && world.inCampus(cx, cz) && b.k !== 'house') || (world.inCampus(cx, cz) && b.k === 'other' && area > 600);
    const style = /^(Armstrong|Kathy Crow|Crum|Loyd|Ware) Commons$/.test(b.n || '') ? 'commons' : b.n === 'George W. Bush Presidential Center' ? 'bush' : b.n === 'Meadows Museum' ? 'meadows' : b.n === 'Highland Park United Methodist Church' ? 'gothic' : STONE[b.n] ? 'stone' : campus ? 'campus' : b.k === 'house' ? 'house' : 'other';
    const dallas = b.n === 'Dallas Hall', science=b.n==='Fondren Science';
    const clements=b.n==='Clements Hall', trigg=b.n==='Hughes-Trigg Student Center';
    const bay = dallas ? 3.72 : b.bay ?? STYLE[style].bay, floor = b.storey ?? STYLE[style].floor, plain = b.bay || b.n === 'Dallas Hall' ? 0.25 : 0; // plain: brick corners, no stone quoins
    let tint;
    if (style === 'campus') { const v = 0.92 + R() * 0.12; tint = new THREE.Color(v, v * (0.97 + R() * 0.05), v * (0.97 + R() * 0.05)); }
    else if (style === 'stone' || style === 'bush' || style === 'meadows' || style === 'gothic' || style === 'commons') tint = C('#ffffff');
    else if (style === 'house') tint = C(pick(houseWalls));
    else tint = C(pick(otherWalls));

    if (dallas) tint.setRGB(1.24,1.09,.98);
    if (b.n==='Laura Lee Blanton Building' || b === world.dedman?.building || world.cox?.halls.includes(b)) return; // preserve seeded colour sequence for later halls
    const georgian = style === 'campus' || style === 'stone' || style === 'bush' || style === 'meadows' || style === 'gothic' || style === 'commons';
    const raise = georgian ? 0.85 : style === 'house' ? 0.5 : 0.12; // Georgian halls sit up on a raised basement
    const F = science ? scienceFloor : ground.max + raise + (b.n === 'Caruth Hall' ? .71 : 0); // taller entrance stair at Lyle
    // eave line (absolute): measured by lidar where available, otherwise estimated from floors/type
    const flatRoof = east ? b.n !== 'Annette Caldwell Simmons Hall' : isFlatRoof(b, pts);
    const lidar = b.lt != null;
    let h = harold ? F+15 : b.n === 'Caruth Hall' ? F+14.5 : Math.max(F + 2.6, lidar ? (flatRoof ? b.lt : b.le) : ground.max + b.h);
    const residence = style === 'house' && frontages[bi];
    let home, rise;
    if (style === 'house') {
      const canopy = underCanopy(b);
      if (canopy) {
        // Avoid green shingles from foliage in the overhead image.
        const v = .075 + roofC.g*.46;
        roofC.setRGB(v*1.04, v, v*.98);
      }
      if (!flatRoof && roofs[bi] && b.lf === 1) {
        // When lidar could not separate the roof from trees it reports one
        // top elevation. Split that height between the roof and occupied floors.
        const height = Math.min(h-F, canopy ? 10.85 : 12.35);
        rise = Math.min(4.4, Math.sqrt(area)*.20, Math.max(1.15,height*.34));
        h = F+Math.max(2.83, height-rise);
      } else if (canopy) h = Math.min(h,F+8.15);
      if (residence) {
        home = world.homes.add(pts, residence, F, h, flatRoof, b.lp, roofC);
        tint.set('#'+home.wall);
      }
    }
    const bottom = ground.min - 0.5;
    const base = F; // limestone plinth below the first floor
    const corniceH = georgian ? 0.9 : 0;
    const wallTop = h - corniceH;
    const retail = world.shops?.shells.get(b);
    if (retail) {
      tint.set('#c8b39c');
      for (const shop of retail) shop.height = Math.min(h - shop.y0 + .84, 8.86);
    }
    const plinthC = georgian ? C('#dcd3c0') : tint.clone().multiplyScalar(0.86);
    // a share of the larger halls (and Hughes-Trigg) carry round-arched ground-floor windows
    let nh = 0; for (const ch of b.n || '') nh = (nh * 31 + ch.charCodeAt(0)) >>> 0;
    const arcade = harold || !east && style === 'campus' && (b.n === 'Hughes-Trigg Student Center' || b.n === 'Dallas Hall' || (b.n && area > 900 && nh % 10 < 4 && !/Parking|Garage|Coliseum|Service|Dallas Hall/.test(b.n)));
    // Store the joinery pattern in the fractional part of the floor count.
    // All the walls of a single building share a vocabulary, including the returns.
    const pattern = home ? home.style : harold ? 6 : east ? 5 : style !== 'campus' || b.n === 'Dallas Hall' ? 0 : 1 + ((nh || bi) % 4);
    const W = T.walls[arcade && !science ? 'campusArch' : style];
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.05) continue;
      // Fondren's south pavilion has a vaulted opening cut through the
      // basement and first storey. Its facade replaces these three runs.
      if(science && az>=-74.81 && bz>=-74.81 && Math.min(ax,bx)>=74 && Math.max(ax,bx)<=116.11)continue;
      if(collins && Math.max(az,bz)<430.4)continue;
      if(clements && Math.min(ax,bx)>83 && L>20)continue;
      if(trigg && (ax===117.5 || bx===117.5))continue;
      if (retail) {
        // The display windows sit outside a solid street-level wall. Only
        // carry the office window shader above the retail cornice.
        const split = h - F > 9.8 ? F + 5.3 : h;
        T.roof.quad([ax,base,az],[bx,base,bz],[bx,split,bz],[ax,split,az],tint);
        if (split < h) W.wallQuad([ax,split,az],[bx,split,bz],[bx,h,bz],[ax,h,az],
          tint,L,0,h-split,[L,h-split,Math.max(1,Math.round(L/bay)),Math.max(1,Math.round((h-split)/floor))]);
      } else if (mats[style].map) {
        const su = bay * 4, sv = floor * 4;
        const ua = u / su, ub = (u + L) / su, va = 0, vb = (wallTop - F) / sv; // floors counted from the first floor
        W.quad([ax, base, az], [bx, base, bz], [bx, wallTop, bz], [ax, wallTop, az], tint, [ua, va, ub, va, ub, vb, ua, vb]);
      } else { // whole bays fitted to this wall, clear of the corner stones; whole storeys fitted to its height
        const H = wallTop - F, clear = L < 3 ? 0 : 1;
        const yt = georgian ? h - 0.3 : wallTop; // the frieze and dentils are part of the panel
        const entry = home && residence[0] === i;
        const northGable = dallas && az<3 && bz<3;
        const southPorch = dallas && az===31.6 && bz===31.6;
        const bays = southPorch ? 7 : northGable ? 3 : dallas && L<2.1 ? 0 : entry ? residence[1] : L < 1.7 ? 0 : Math.max(clear, Math.round((L - (georgian ? 0.8 : 0)) / bay));
        const floors = dallas ? 3 : home ? home.floors : east ? 3 : Math.max(1, Math.round(H / floor));
        // Fractional bay count identifies the opening occupied by the entry.
        const slot = entry ? (residence[2]+1)/32 : plain;
        if ((!COMPACT || dallas) && style === 'campus' && L > 2.5 && H / floors > 2.8 && bays && L / bays > 2.15) {
          const key = Math.floor(cx / 140) + ':' + Math.floor(cz / 140);
          if (!trim.has(key)) trim.set(key, []);
          const parts = trim.get(key), dx = (bx-ax)/L, dz = (bz-az)/L;
          const piece = (u, y, w, height, depth, batch = parts, standOff = depth * .44) => {
            const m = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx));
            m.scale(new THREE.Vector3(w, height, depth));
            m.setPosition(ax + u * dx - dz * standOff, y, az + u * dz + dx * standOff);
            batch.push(m);
          };
          const fh = H / floors;
          for (let floorIndex = 0; floorIndex < floors; floorIndex++) {
            const arch = arcade && !floorIndex;
            const sill = arch ? .42 : fh > 6.5 ? 1.6 : .85;
            const span = arch ? 1.66 : fh > 6.5 ? 2.12 : 1.38;
            const rise = Math.min(fh - sill - .55, fh > 6.5 ? Math.min(6.4,fh-3.2) : floors > 2 && floorIndex === floors-1 ? 1.55 : 2.15);
            const y = F + floorIndex * fh + sill;
            for (let j = 0; j < bays; j++) {
              const u = southPorch ? L*.5 + [-10.025,-6.2,-3.1,0,3.1,6.2,10.025][j]
                : northGable ? L*.5 + (j-1)*3.4 : (j + .5) * L / bays;
              if (southPorch && j===3 && floorIndex<2) continue;
              piece(u, y-.079, span, .145, .135);
              if (arch) {
                piece(u, y + Math.min(2.95, fh - sill - .55) + .115, .2, .285, .105);
              } else if (pattern === 1) {
                piece(u, y + rise + .12, span + .05, .24, .085);
                piece(u, y + rise + .265, span + .21, .065, .165);
              } else if (pattern !== 3) {
                piece(u, y + rise + .165, .19, .39, .082);
                if (pattern === 4 && !floorIndex) {
                  piece(u, y + rise + .39, span + .25, .073, .19);
                  for (const side of [-1, 1]) piece(u + side * (span/2 - .07), y + rise + .21, .12, .3, .14);
                }
              }
              if (pattern === 2 && floorIndex > 0) {
                piece(u, y-.44, span-.18, .52, .046);
                piece(u, y-.44, span-.41, .32, .068);
              }
            }
          }
          if (pattern === 4 && bays > 4 && L/bays >= 2.85) {
            for (let j = 1; j < bays; ++j) {
              if ((Math.min(j,bays-j)-1) % 3) continue;
              piece(j*L/bays, F+H/2, .38, H, .14);
              piece(j*L/bays, F+.18, .52, .36, .215);
              piece(j*L/bays, wallTop-.12, .56, .24, .22);
            }
          }
          // Copper leaders outside the end bays, with straps and collector heads.
          if (L > 8 && L/bays > 2.8 && H > 4) {
            if (!drains.has(key)) drains.set(key, []);
            const metal = drains.get(key);
            for (const u of [.28,L-.28]) {
              piece(u, F+H*.5-.18, .098, H+.35, .10, metal, .21);
              piece(u, wallTop-.14, .29, .28, .25, metal, .19);
              piece(u, wallTop-.285, .19, .095, .165, metal, .2);
              piece(u, F-.36, .155, .18, .24, metal, .27);
              for (let j=0; j<floors; ++j) piece(u, F+fh*(j+.16), .165, .06, .29, metal, .14);
            }
          }
          piece(L/2, wallTop + .086, L, .095, .145);
          if (floors > 1 && L > 5) piece(L/2, F+fh-.1, L, .105, .10);
        }
        if (northGable || southPorch) {
          // The three central window stacks span only part of the north
          // pavilion. Leave full-height brick shoulders on either side.
          // On the south, align the central five stacks with the gaps
          // between the columns so no half-arches meet the doorframe.
          const cut = (L-(northGable ? 10.2 : 15.5))/2;
          const edge = northGable ? 0 : 1;
          const pt = (u,y) => [ax+(bx-ax)*u/L,y,az+(bz-az)*u/L];
          for(const [a,b,n] of [[0,cut,edge],[cut,L-cut,bays-2*edge],[L-cut,L,edge]]) {
            const doorway = southPorch && n===5;
            const panel = [b-a,H,n+slot,floors+(doorway ? 7/16 : 0)];
            if (doorway) {
              // Preserve the original facade UVs across the real opening.
              const lintel=F+2.9, mid=(a+b)/2;
              for (const [l,r] of [[a,mid-1.34],[mid+1.34,b]]) {
                W.wallQuad(pt(l,F),pt(r,F),pt(r,lintel),pt(l,lintel),tint,r-l,0,2.9,panel,l-a);
              }
              W.wallQuad(pt(a,lintel),pt(b,lintel),pt(b,yt),pt(a,yt),tint,b-a,2.9,yt-F,panel);
            } else W.wallQuad(pt(a,base),pt(b,base),pt(b,yt),pt(a,yt),tint,b-a,0,yt-F,panel);
          }
        } else W.wallQuad([ax, base, az], [bx, base, bz], [bx, yt, bz], [ax, yt, az], tint, L, 0, yt - F,
          [L, H, (east ? Math.round(L / (harold ? 4.24 : 3.64)) + .25 : bays + slot), floors + pattern/16]);
      }
      const pa = u / 2.4, pb = (u + L) / 2.4;
      T.plinth.quad([ax, bottom, az], [bx, bottom, bz], [bx, base, bz], [ax, base, az], plinthC, [pa, bottom / 1.2, pb, bottom / 1.2, pb, base / 1.2, pa, base / 1.2]);
      if (georgian) { // water-table moulding at the top of the plinth
        const mx = (-(bz - az) / L) * 0.12, mz = ((bx - ax) / L) * 0.12;
        T.roof.quad([ax + mx, base - 0.25, az + mz], [bx + mx, base - 0.25, bz + mz], [bx + mx, base, bz + mz], [ax + mx, base, az + mz], C('#cfc5b0'));
        T.roof.quad([ax + mx, base, az + mz], [bx + mx, base, bz + mz], [bx, base, bz], [ax, base, az], C('#cfc5b0'));
      }
      if (corniceH) {
        // frieze + projecting corona (white wood/stone cornice)
        const nx = (-(bz - az) / L) * 0.38, nz = ((bx - ax) / L) * 0.38;
        const CW = style === 'gothic' ? C('#e2d6ba') : WHITE; // Gothic: a plain stone corbel course, not a white Georgian cornice
        if (mats[style].map) T.roof.quad([ax, wallTop, az], [bx, wallTop, bz], [bx, h - 0.3, bz], [ax, h - 0.3, az], CW);
        T.roof.quad([ax, h - 0.3, az], [bx, h - 0.3, bz], [bx + nx, h - 0.3, bz + nz], [ax + nx, h - 0.3, az + nz], C('#dcd8ce'));
        T.roof.quad([ax + nx, h - 0.3, az + nz], [bx + nx, h - 0.3, bz + nz], [bx + nx, h, bz + nz], [ax + nx, h, az + nz], CW);
        T.roof.quad([ax + nx, h, az + nz], [bx + nx, h, bz + nz], [bx, h, bz], [ax, h, az], CW);
      }
      u += L;
    }

    // roof
    let done = false;
    let ridgeH = h;
    if (!flatRoof) {
      let pitch = style === 'house' ? 0.62 : 0.5;
      let maxRise = style === 'house' ? Math.min(5, 1.6 + Math.sqrt(area) * 0.18) : 6.5;
      if (lidar && b.lp) { // measured slope and ridge height
        pitch = Math.min(1.3, Math.max(0.2, b.lp));
        maxRise = Math.min(georgian ? 8 : 12, Math.max(0.8, b.lt - h));
      }
      if (rise) {
        maxRise = rise;
        pitch = Math.min(1.12, Math.max(.42, rise / (Math.sqrt(area)*.26)));
      }
      if (dallas) { pitch = .097; maxRise = .92; } // the dome (modelled separately) skews its lidar ridge
      let slate = roofC.clone();
      // aerial photo roof colours are hazy: deepen them a touch
      slate.multiplyScalar(0.88);
      // 2014 Residential Commons: Evergreen "royal purple" slate with copper dormer roofs
      const resCommons = /^(Armstrong|Kathy Crow|Crum|Loyd|Ware) Commons$/.test(b.n || '');
      if (resCommons) slate = C('#4a4846');
      if (dallas) slate = C('#748187');
      done = roofs[bi] && skeletonRoof(T.slate, T.roof, roofs[bi], h, pitch, maxRise, slate, ((georgian && h >= 9) || resCommons) && b.n !== 'Dallas Hall', resCommons ? C('#7fae98') : slate);
      if (done) {
        stats.skeleton++;
        ridgeH = h + maxRise * 0.72;
        // Classic Collegiate Georgian brick chimneys on campus halls (except Dallas Hall / Chapel / Bush)
        if (style === 'campus' && area > 450 && area < 6000 && b.n !== 'Dallas Hall' && b.n !== 'Perkins Chapel') {
          const chY = h + maxRise * 0.6;
          orientedBox(T.roof, [cx, cz], [1, 0], [0, 1], -0.65, 0.65, -0.5, 0.5, h, chY + 2.2, C('#e5dfd0'), brickChimney);
          orientedBox(T.roof, [cx, cz], [1, 0], [0, 1], -0.78, 0.78, -0.62, 0.62, chY + 2.15, chY + 2.4, WHITE, WHITE);
        }
      } else stats.fail++;
    }
    if (!done && b.gable && pts.length === 4) { // a plain gabled hall: brick gables over the two longest walls, slate between
      const len = pts.map(([x, z], i) => Math.hypot(pts[(i + 1) % 4][0] - x, pts[(i + 1) % 4][1] - z)), k0 = len[0] + len[2] > len[1] + len[3] ? 0 : 1, top = b.lt, P = (i) => pts[(k0 + i) % 4], mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const g0 = mid(P(0), P(1)), g1 = mid(P(2), P(3)), v = ([x, z], y) => [x, y, z], slate = roofC.clone().multiplyScalar(0.88), run = Math.hypot(len[k0] / 2, top - h), dp = len[k0 + 1];
      T.slate.quad(v(P(1), h), v(P(2), h), v(g1, top), v(g0, top), slate, [0, 0, dp, 0, dp, run, 0, run]); T.slate.quad(v(P(3), h), v(P(0), h), v(g0, top), v(g1, top), slate, [0, 0, dp, 0, dp, run, 0, run]);
      for (const [p, q, g] of [[P(0), P(1), g0], [P(2), P(3), g1]]) { const L = len[k0], n = [-(q[1] - p[1]) / L, (q[0] - p[0]) / L], o = (c, y, d) => [c[0] + n[0] * d, y, c[1] + n[1] * d];
        W.wallQuad(v(p, h), v(q, h), v(g, top), v(g, top), tint, L, 0, top - h, [L, top - h, 0.25, 1]);
        for (const [s, e] of [[p, g], [g, q]]) { const ys = s === g ? top : h, ye = e === g ? top : h; T.roof.quad(o(s, ys - 0.5, 0.25), o(e, ye - 0.5, 0.25), o(e, ye + 0.15, 0.25), o(s, ys + 0.15, 0.25), WHITE); T.roof.quad(o(s, ys + 0.15, 0.25), o(e, ye + 0.15, 0.25), o(e, ye + 0.15, -0.3), o(s, ys + 0.15, -0.3), WHITE); } } // raking cornice
      ridgeH = top; done = true;
    }
    if (!done && /^(Armstrong|Kathy Crow|Crum|Loyd|Ware) Commons$/.test(b.n || '')) {
      // the photo sees their flat membrane tops; the halls are really slate mansards ringed with copper dormers
      mansard(T.slate, T.roof, pts, h, 3.4, 3.0, C('#4a4846'), C('#7fae98'), roofC);
      ridgeH = h + 3.4;
      done = true;
      stats.skeleton++;
    }
    if (!done) {
      cap(T.slate, pts, h, roofC);
      stats.flat++;
      if (area > 250 && !east && style !== 'house') {
        const coping = style === 'gothic' ? C('#e2d6ba') : georgian ? WHITE : tint.clone().multiplyScalar(0.9);
        for (let i = 0; i < pts.length; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
          T.roof.quad([ax, h, az], [bx, h, bz], [bx, h + 0.8, bz], [ax, h + 0.8, az], coping);
        }
      }
    }
    if (east) ridgeH = h + (harold ? 5.84 : 5.1);
    // Keep the Collins roof and aerial footprint intact over the lobby.
    let shell=pts;
    if(collins){
      shell=pts.slice();
      const i=shell.findIndex(([x])=>x===130.3);
      const opening=[[146,430],[146,439.8],[166,439.8],[166,430.19]];
      if(shell[(i+1)%shell.length][0]===166.6)shell.splice(i+1,0,...opening);
      else shell.splice(i,0,...opening.reverse());
    }
    const col = world.addPolyCollider(shell, ridgeH + 0.4, name);
    if (dallas) world.dallasShell = col;
    if (science) world.scienceShell=col;
    col.binfo = { pts, F, top: h, ridge: ridgeH, cx, cz, gmin: ground.min, style, area, name, retail: !!retail, bespoke: b.n==='J. Lindsay Embrey Engineering Building' || collins || clements || trigg || science || !!east || !!retail || !!home, main: !!b.n };
    world.bInfo.push(col.binfo);
    if (name) world.named.push({ name, pts, minx: col.minx, maxx: col.maxx, minz: col.minz, maxz: col.maxz, h, floor: F, cx, cz });
  });
  const patina = new THREE.MeshStandardMaterial({color: 0x59746a, metalness: .48, roughness: .54});
  for (const [batches, material] of [[trim, limestone], [drains, patina]]) for (const matrices of batches.values()) {
    const mesh = new THREE.InstancedMesh(block, material, matrices.length);
    matrices.forEach((m,i) => mesh.setMatrixAt(i,m));
    mesh.userData.fixedBatch = true;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  const addTile = mesh => {
    mesh.userData.buildingTile = true;
    root.add(mesh);
  };
  for (const t of tiles.values()) {
    for (const [style, buf] of Object.entries(t.walls)) if (buf.pos.length) addTile(buf.mesh(mats[style]));
    if (t.roof.pos.length) addTile(t.roof.mesh(roofMat));
    if (t.slate.pos.length) addTile(t.slate.mesh(slateMat));
    if (t.plinth.pos.length) addTile(t.plinth.mesh(plinthMat));
  }
  for (const table of [roofs, frontages]) for (const key in table) delete table[key];
  return stats;
}

// ---------------------------------------------------------------------------
// Aerial-photo ground
// ---------------------------------------------------------------------------
const tileUrls = import.meta.glob('./data/imagery/*.webp', { eager: true, query: '?url', import: 'default' });

function detailNoise() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const R = rnd(99);
  for (let i = 0; i < img.data.length; i += 4) { const v = 200 + R() * 55; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return release(t);
}

export function buildAerialGround(root, manifest, onTile, lawn) {
  const noise = detailNoise();
  const loader = new THREE.TextureLoader();
  const patch = (m) => {
    m.onBeforeCompile = (sh) => {
      groundShade(sh, 'vWXZ');
      sh.uniforms.uNoise = { value: noise };
      sh.uniforms.uGrass = { value: scan('turfD') }; sh.uniforms.uGrassN = { value: scan('turfN') }; sh.uniforms.uConc = { value: scan('concreteD') }; sh.uniforms.uAsph = { value: scan('asphaltD') };
      sh.uniforms.uLawn = { value: lawn?.tex ? release(lawn.tex) : null };
      sh.uniforms.uLawnRect = { value: lawn?.rect ?? new THREE.Vector4(0, 0, 0, 0) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWXZ = (modelMatrix * vec4(transformed,1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ; uniform sampler2D uNoise, uGrass, uGrassN, uConc, uAsph, uLawn; uniform vec4 uLawnRect; vec3 gN = vec3(0.); float gR = .96;\n' + NOISE)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 c = diffuseColor.rgb;
          // lift the baked-in tree shadows so they don't read as mud at street level
          c = pow(c, vec3(0.82));
          float l = dot(c, vec3(0.3, 0.59, 0.11));
          vec3 cS = pow(texture2D(map, vMapUv, 3.2).rgb * diffuse, vec3(0.82)); float lS = dot(cS, vec3(0.3, 0.59, 0.11)), lW = dot(pow(texture2D(map, vMapUv, 5.6).rgb * diffuse, vec3(0.82)), vec3(0.3, 0.59, 0.11)); // softened photo: smooth outlines for unmapped paving
          ${cutGround('vWXZ')}
          // Opening under Fincher's north wing for the descending stairs.
          if(abs(vWXZ.x-94.55)<1.88 && vWXZ.y>316.65 && vWXZ.y<330.4) discard;
          float green = smoothstep(0.018, 0.034, c.g - max(c.r, c.b) * 0.96 + (vnoise(vWXZ * 7.0) - 0.5) * 0.02);
          // mapped lawns are mown turf whatever the photo shows (dry patches, baked shadows, blur): only bright
          // unmapped paving inside them survives
          vec3 lawnRG = texture2D(uLawn, (vWXZ - uLawnRect.xy) * uLawnRect.zw).rgb;
          float lawnRaw = lawnRG.r;
          float eN = (vnoise(vWXZ * 9.0) - 0.5) * 0.10 + (vnoise(vWXZ * 31.0) - 0.5) * 0.06; float lawnM = smoothstep(0.66, 0.89, lawnRaw + eN);                       // mapped lawn
          float campusU = smoothstep(0.3, 0.45, lawnRaw) * (1.0 - lawnM);    // campus ground nobody mapped
          // two rotated layers of scanned bermuda, swapped by noise so no tile shows
          vec2 gq = mat2(0.809, 0.588, -0.588, 0.809) * vWXZ; float gw = smoothstep(0.35, 0.65, vnoise(vWXZ * 0.37));
          vec3 gt = mix(texture2D(uGrass, vWXZ / 1.6).rgb, texture2D(uGrass, gq / 2.1 + 0.31).rgb, gw);
          float gl = dot(gt, vec3(0.33)) / 0.073;
          green = max(green, lawnM); // the photo's walks are a metre off the mapped ones, so mapped lawn is all lawn
          green = max(green, max(lawnM + campusU, smoothstep(0.004, 0.02, max(lawnRG.b, lawnRG.g)))); // nobody mapped a surface here, so it is planted: photo-derived paving only ever read as stains
          float broad = fbm2(vWXZ * 0.047), mid = texture2D(uNoise, vWXZ * 0.31).r, fine = texture2D(uNoise, vWXZ * 1.7).r;
          float gd = length(vWXZ - cameraPosition.xz);
          float dry = smoothstep(0.50, 0.78, fbm2(vWXZ * 0.16 + 11.0));
          float microFade = 1.0 - smoothstep(14.0, 56.0, gd);
          float blade = texture2D(uNoise, vWXZ * 5.6).r;
          float blades = fine * 0.45 + blade * 0.55;
          float thatch = smoothstep(0.54, 0.86, dry * 0.45 + mid * 0.30 + (1.0 - blades) * 0.25);
          vec3 turf = gt * vec3(0.72, 1.13, 1.1) * mix(vec3(0.80, 0.90, 0.82), vec3(1.16, 1.10, 1.04), broad) * mix(vec3(1.0), vec3(1.30, 1.06, 0.95), dry * 0.55);
          turf *= 0.88 + 0.23 * smoothstep(-0.44, 0.44, sin(vWXZ.x * 1.75 + vWXZ.y * 0.13 + broad)) * (1.0 - smoothstep(60.0, 220.0, gd)); // mower passes
          // Broken patches of straw, clump depth and fine blade variation across the lawn.
          float fleck = smoothstep(.34,.74, .48*dry + .28*mid + .24*fine);
          turf *= (.62 + .76*broad + .24*(mid-.5)) * mix(vec3(.92,1.,.95),vec3(1.52,1.16,.84),fleck);
          turf *= mix(1.0, 0.74 + 0.52 * blades, microFade * 0.85);
          turf = mix(turf, turf * vec3(1.34, 1.14, 0.74), thatch * (0.26 + 0.24 * microFade));
          turf *= mix(0.86 + 0.30 * l, 1.0, lawnM);
          // Fallen leaf litter in deep shade, feathering into live turf.
          float occlusion = texture2D(uShade, (vWXZ-uBounds.xy)*uBounds.zw).r;
          float litter = 1. - smoothstep(.31,.54,occlusion + (fine-.5)*.145);
          turf = mix(turf,vec3(.145,.077,.037)*(.45+gl*.53+.52*mid),litter);
          // unmapped campus paving: the photo's tone over a real surface
          vec3 cc = texture2D(uConc, vWXZ / 3.0).rgb; float cl = dot(cc, vec3(0.33)) / 0.30;
          vec3 pave = vec3(0.50, 0.44, 0.355) * mix(1.0, cl, 0.8) * clamp(0.45 + l * 1.15, 0.5, 1.15) * (0.88 + 0.24 * fbm2(vWXZ * 0.6));
          c = mix(c, pave, campusU);
          c = mix(mix(vec3(l), c, 1.04), turf, green * mix(0.92, 1.0, lawnM));
          c *= mix(0.9 + 0.12 * mid, 1.0, green);
          vec3 gnA = texture2D(uGrassN, vWXZ / 1.55).rgb * 2.0 - 1.0;
          vec2 gn = gnA.xy * 1.32 + vec2(blade - 0.5, fine - 0.5) * 0.42;
          gN = vec3(gn.x, 0.0, -gn.y) * green * (1.0 - smoothstep(10.0, 60.0, gd));
          gR = mix(0.95, mix(0.96, 0.78, smoothstep(0.44, 0.84, blades) * microFade * (1.0 - thatch) * (1.0 - litter)), green);
          // red brick-paver plazas: running bond with cast-stone bands every 6 m and a limestone kerb at the edge
          float plaza = lawnRG.g;
          if (plaza > 0.02) {
            float dist = length(vWXZ - cameraPosition.xz);
            vec2 bp = vWXZ / vec2(0.21, 0.105);
            float row = floor(bp.y);
            bp.x += mod(row, 2.0) * 0.5;
            vec2 cell = floor(bp), f = fract(bp), fw = max(fwidth(bp), vec2(1e-4));
            float hsh = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
            vec3 brick = hsh < 0.45 ? vec3(0.205, 0.078, 0.050) : hsh < 0.75 ? vec3(0.255, 0.105, 0.068) : hsh < 0.9 ? vec3(0.150, 0.062, 0.046) : vec3(0.300, 0.140, 0.092);
            brick *= (0.88 + 0.24 * fine) * mix(1.0, cl, 0.7) * (0.80 + 0.40 * fbm2(vWXZ * 0.33));
            vec2 edge = min(f, 1.0 - f) / fw;
            float joint = 1.0 - smoothstep(0.6, 1.6, min(edge.x * 0.55, edge.y));
            vec3 sand = vec3(0.36, 0.31, 0.24);
            joint *= 1.0 - smoothstep(0.12, 0.35, max(fw.x, fw.y)); // joints thinner than a pixel: let the brick colour win
            vec3 pav = mix(brick, sand, joint * 0.85);
            // distant: the pattern averages out to an even warm red
            pav = mix(pav, vec3(0.222, 0.090, 0.060) * (0.80 + 0.40 * fbm2(vWXZ * 0.33)), smoothstep(45.0, 160.0, dist));
            vec2 band = abs(fract(vWXZ / 6.0 + 0.5) - 0.5) * 6.0;
            float bandM = 1.0 - smoothstep(0.17, 0.17 + fwidth(vWXZ.x) * 1.5, min(band.x, band.y));
            vec3 stone = vec3(0.52, 0.46, 0.365) * (0.92 + 0.12 * fine) * mix(1.0, cl, 0.6);
            // The flagpole court is a much lighter paver field with two
            // grass islands cut out of it. Share the terrain material so
            // there is no competing surface at the curb or extra draw.
            if (abs(vWXZ.x+20.) < 29. && vWXZ.y>200. && vWXZ.y<295.) {
              vec2 q = abs(vWXZ - vec2(-20.2,248.7));
              float island = max(3.25-q.x, length(vec2(max(q.x-6.1,0.),q.y))-4.1);
              float aa = max(.01, fwidth(island));
              pav = mix(pav,stone,vWXZ.y<224.6 ? .38 : .76);
              pav = mix(turf,pav,smoothstep(-aa,aa,island));
            } else pav = mix(pav,stone,bandM);
            float kerb = 1.0 - smoothstep(0.52, 0.62, plaza);
            pav = mix(pav, stone * 1.08, kerb);
            // keep the photo's light (tree / building shade) but softened; real shadows fall on top
            pav *= mix(1.0, clamp(l / 0.5, 0.6, 1.1), 0.55);
            float pf = max(fwidth(plaza), 0.01); c = mix(c, pav, smoothstep(0.22 - pf, 0.22 + pf, plaza));
          }
          // asphalt lots with a poured concrete kerb
          float lot = lawnRG.b;
          if (lot > 0.02) {
            vec3 as = mix(texture2D(uAsph, vWXZ / 2.6).rgb, texture2D(uAsph, gq / 3.3 + 0.17).rgb, gw); float al = dot(as, vec3(0.33));
            vec3 ap = vec3(0.066, 0.065, 0.064) * mix(1.0, al / 0.13, 0.7) * (0.82 + 0.36 * broad) * (0.92 + 0.16 * fine);
            ap *= 1.0 - 0.22 * smoothstep(0.55, 0.95, vnoise(vWXZ * 0.9 + 5.0) * 0.6 + vnoise(vWXZ * 3.7) * 0.4) ; // oil and patching
            vec3 kb = vec3(0.40, 0.375, 0.33) * mix(1.0, cl, 0.6);
            ap = mix(kb, ap, smoothstep(0.66, 0.70, lot));
            float lf = max(fwidth(lot), 0.004); float lm = smoothstep(0.49 - lf, 0.49 + lf, lot); ap *= 1.0 - 0.45 * smoothstep(0.545, 0.50, lot); c = mix(c, ap, lm); gN *= 1.0 - lm;
          }
          diffuseColor.rgb = c;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .18; reflectedLight.indirectSpecular *= .32;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN, 0.0)).xyz);');
    };
  };
  for (const t of manifest.tiles) {
    const url = tileUrls[`./data/imagery/${t.f}`];
    if (!url) continue;
    const map = release(loader.load(pick(t.f.replace('.webp', ''), url), () => onTile?.()));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = COMPACT ? 2 : 8;
    // Square exports in geographic degrees extend past the north and
    // south edges of each metric tile. Match the frontage survey crop.
    const latitudeScale = 111320 * Math.cos(32.84545 * Math.PI / 180) / 110540;
    map.repeat.y = latitudeScale;
    map.offset.y = (1-latitudeScale)*.5;
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.97, metalness: 0 });
    patch(mat);
    const seg = t.hi ? 128 : 64; // 3 m / 6 m vertex spacing
    const g = new THREE.PlaneGeometry(t.s, t.s, seg, seg);
    g.rotateX(-Math.PI / 2);
    const gp = g.attributes.position, cxT = t.x + t.s / 2, czT = t.z + t.s / 2;
    for (let i = 0; i < gp.count; i++) gp.setY(i, terrainHeight(gp.getX(i) + cxT, gp.getZ(i) + czT));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.userData.gridCells = seg;
    m.position.set(t.x + t.s / 2, 0, t.z + t.s / 2);
    m.receiveShadow = true;
    root.add(m);
  }
  // beyond the imagery
  const fg = new THREE.PlaneGeometry(9000, 9000, 150, 150).rotateX(-Math.PI / 2);
  const fp = fg.attributes.position, B = TERRAIN_BOUNDS;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i);
    const inside = x > B.x0 + 30 && x < B.x1 - 30 && z > B.z0 + 30 && z < B.z1 - 30;
    if (!inside) { fp.setY(i, terrainHeight(x, z) - 0.25); continue; }
    // under the photo tiles: stay below the lowest ground within one 60 m cell, or the coarse plane
    // bridges narrow dips like the US-75 cutting and hides the freeway
    let lo = Infinity;
    for (let dx = -60; dx <= 60; dx += 5) for (let dz = -60; dz <= 60; dz += 5) lo = Math.min(lo, terrainHeight(x + dx, z + dz));
    fp.setY(i, lo - 2);
  }
  fg.computeVertexNormals();
  const far = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: '#737670', roughness: 1 }));
  far.userData.gridCells = 150;
  // Terminate the coarse plane behind the mapped ground, where the
  // atmospheric treeline can take over. Texture the last visible strip
  // so the fog does not paint a solid straight line under the skyline.
  far.material.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec2 beltXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n beltXZ = position.xz;');
    sh.fragmentShader = 'varying vec2 beltXZ;\n' + sh.fragmentShader.replace('#include <common>',
      '#include <common>\n' + NOISE).replace('#include <fog_fragment>', `
      #include <fog_fragment>
      ${cutGround('beltXZ')}
      if(abs(beltXZ.x-94.55)<1.88 && beltXZ.y>316.65 && beltXZ.y<330.4) discard;
      #ifdef USE_FOG
        float mist = smoothstep(880., 1580., vFogDepth);
        if (mist > .001) {
          float edge = fbm2(beltXZ*.018);
          if (vFogDepth > 1570. + 430.*edge) discard;
          gl_FragColor.rgb *= mix(vec3(1.), vec3(.66,.77,.78) + .28*edge, mist);
        }
      #endif`);
  };
  far.receiveShadow = true;
  root.add(far);
}

// ---------------------------------------------------------------------------
// Entrances: doors plus steps from the ground up to the raised first floor.
// Doors come from OSM entrance nodes and from footpaths that end at a wall.
// ---------------------------------------------------------------------------
export function orientedBox(buf, P, t, n, u0, u1, d0, d1, y0, y1, col, sideCol = col) {
  const pt = (u, d, y) => [P[0] + t[0] * u + n[0] * d, y, P[1] + t[1] * u + n[1] * d];
  buf.quad(pt(u0, d0, y1), pt(u1, d0, y1), pt(u1, d1, y1), pt(u0, d1, y1), col); // top
  buf.quad(pt(u0, d1, y0), pt(u1, d1, y0), pt(u1, d1, y1), pt(u0, d1, y1), sideCol); // front
  buf.quad(pt(u0, d0, y0), pt(u0, d1, y0), pt(u0, d1, y1), pt(u0, d0, y1), sideCol);
  buf.quad(pt(u1, d1, y0), pt(u1, d0, y0), pt(u1, d0, y1), pt(u1, d1, y1), sideCol);
}

function closestEdge(info, x, z) {
  const pts = info.pts;
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
    const ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
    if (L < 2.2) continue;
    const tt = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (L * L)));
    const px = ax + ex * tt, pz = az + ez * tt, d = Math.hypot(px - x, pz - z);
    if (!best || d < best.d) best = { d, i, ax, az, bx, bz, L, s: tt * L, px, pz };
  }
  return best;
}

/**
 * A flight of steps leaving a wall/podium edge at P (unit vectors t along the edge, n outward),
 * from level F down to the terrain, with an optional landing. Adds geometry to buf and a walkable patch.
 */
export function stairFlight(world, buf, P, t, n, half, F, landing, style, finish, raked = false) {
  const georgian = style === 'georgian';
  const tread = 0.32;
  const gAt = (x, z) => world.groundHeight(x, z); // terrain plus porticoes / other steps
  let G = gAt(P[0] + n[0] * (landing + 1), P[1] + n[1] * (landing + 1));
  let rise = F - G;
  if (rise < 0.15 || rise > 4.5) return false;
  let k = Math.max(1, Math.round(rise / 0.165));
  const runOut = landing + (k - 1) * tread;
  G = gAt(P[0] + n[0] * (runOut + 0.3), P[1] + n[1] * (runOut + 0.3));
  rise = F - G;
  if (rise < 0.15) return false;
  k = Math.max(1, Math.round(rise / 0.165));
  const r = rise / k, dEnd = landing + (k - 1) * tread;
  const fx = P[0] + n[0] * (dEnd + 0.2), fz = P[1] + n[1] * (dEnd + 0.2);
  if (world.solidAt(fx, G + 0.5, fz)) return false; // would run into another building
  const stone = C(georgian ? '#d8d1c1' : style === 'house' ? '#bbb4a8' : '#c8c4bb');
  const riserC = stone.clone().multiplyScalar(0.68);
  const yb = Math.min(G, terrainHeight(fx, fz)) - 0.4;
  if (landing > 0) orientedBox(buf, P, t, n, -half, half, 0, landing, yb, F, stone, riserC);
  for (let i = 1; i < k; i++) orientedBox(buf, P, t, n, -half, half, landing + (i - 1) * tread, landing + i * tread, yb, F - i * r, stone, riserC);
  if (k === 1 && landing === 0) orientedBox(buf, P, t, n, -half, half, 0, tread, yb, F - r * 0.5, stone, riserC);
  if (georgian && k > 2) {
    // Slab nosings project past a recessed, shaded joint. Only the faces
    // are needed for these details, even on the wide Dallas Hall steps.
    const seam = stone.clone().multiplyScalar(.27);
    for (let i=1; i<k; ++i) {
      const end = landing+i*tread, y = F-i*r;
      const pt = (u,d,v) => [P[0]+t[0]*u+n[0]*d, v, P[1]+t[1]*u+n[1]*d];
      const strip = (a,b,d,lo,hi,c) => buf.quad(pt(a,d,lo),pt(b,d,lo),pt(b,d,hi),pt(a,d,hi),c);
      strip(-half,half,end+.006,y-.078,y-.038,seam);
      strip(-half,half,end+.025,y-.039,y+.002,stone);
      buf.quad(pt(-half,end,y),pt(half,end,y),pt(half,end+.025,y+.002),pt(-half,end+.025,y+.002),stone);
      for (let u=-half+1.3; u<half-.1; u+=1.3) strip(u,u+.015,end+.009,y-r,y-.039,seam);
    }
  }
  if (georgian && k > 2) { // low stone cheek walls
    for (const side of [-1, 1]) {
      if (raked) {
        // The south stair has its own continuous rake, wider than the
        // generic stepped coping. Keep its collision boundary in sync.
        for (let d=0; d<=dEnd+.22; d+=.56) world.addCircleCollider(
          P[0]+t[0]*side*(half+.56)+n[0]*d, P[1]+t[1]*side*(half+.56)+n[1]*d, .48, F+.4);
        continue;
      }
      const u0 = side < 0 ? -half - 0.4 : half, u1 = side < 0 ? -half : half + 0.4;
      if (landing > 0) orientedBox(buf, P, t, n, u0, u1, 0, landing, yb, F + 0.45, stone, riserC);
      for (let i = 1; i < k; i++) orientedBox(buf, P, t, n, u0, u1, landing + (i - 1) * tread, landing + i * tread, yb, F + 0.45 - i * r, stone, riserC);
      for (let d = 0.3; d < dEnd; d += 0.8) world.addCircleCollider(P[0] + (t[0] * (u0 + u1)) / 2 + n[0] * d, P[1] + (t[1] * (u0 + u1)) / 2 + n[1] * d, 0.22, F + 0.4);
    }
  }
  const corners = [[-half, 0], [half, 0], [half, dEnd + 0.01], [-half, dEnd + 0.01]].map(([u, d]) => [P[0] + t[0] * u + n[0] * d, P[1] + t[1] * u + n[1] * d]);
  const xs = corners.map((c) => c[0]), zs = corners.map((c) => c[1]);
  const P0 = P[0], P1 = P[1], end = Math.max(dEnd, tread);
  world.addHeightPatch(Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), (x, z) => {
    const u = (x - P0) * t[0] + (z - P1) * t[1], d = (x - P0) * n[0] + (z - P1) * n[1];
    if (Math.abs(u) > half || d < -0.5 || d > end) return null;
    if (d <= landing) return F;
    return F - Math.ceil((d - landing) / tread) * r;
  });
  finish?.(half, dEnd, rise, k);
  return true;
}

export function buildEntrances(world, root) {
  const buf = new Buf(false);
  const doors = new Buf(false);
  const cands = [];
  for (const p of world.data.pois) if (p.t === 'entrance') cands.push({ x: p.x, z: p.z, main: !!p.m, osm: true });
  for (const r of world.data.roads) {
    if (r.t !== 'foot' || r.s) continue;
    const n = r.p.length;
    cands.push({ x: r.p[0], z: r.p[1] }, { x: r.p[n - 2], z: r.p[n - 1] });
  }
  const per = new Map();
  for (const c of cands) {
    let best = null;
    for (const col of world.nearArea(c.x, c.z, 3)) {
      if (!col.binfo || col.binfo.bespoke || ['rec','cox'].includes(col.binfo.style)) continue;
      const e = closestEdge(col.binfo, c.x, c.z);
      if (e && e.d < (c.osm ? 3 : 2.2) && (!best || e.d < best.e.d)) best = { info: col.binfo, e };
    }
    if (!best) continue;
    const list = per.get(best.info) || [];
    if (list.some((q) => Math.hypot(q.e.px - best.e.px, q.e.pz - best.e.pz) < 7)) continue;
    const cap = best.info.style === 'house' ? 2 : 5;
    if (list.length >= cap) continue;
    list.push({ ...best, main: c.main });
    per.set(best.info, list);
  }
  // every sizeable campus hall gets at least a main door on the side facing its nearest path
  for (const info of world.bInfo) {
    if (info.bespoke || per.has(info) || info.area < 400 || !['campus', 'stone', 'bush', 'meadows', 'gothic', 'commons'].includes(info.style)) continue;
    let cx = 0, cz = 0; for (const [x, z] of info.pts) { cx += x; cz += z; } cx /= info.pts.length; cz /= info.pts.length;
    if (!world.graphIds?.length) break;
    const [nx0, nz0] = world.graph.nodes[world.nearestNode(cx, cz)];
    const e = closestEdge(info, nx0, nz0);
    if (!e || e.d > 45) continue;
    per.set(info, [{ info, e: { ...e, s: e.L / 2, px: (e.ax + e.bx) / 2, pz: (e.az + e.bz) / 2 }, main: true }]);
  }
  let steps = 0, doorsN = 0;
  for (const [info, list] of per) {
    const georgian = ['campus', 'stone', 'bush', 'meadows', 'gothic', 'commons'].includes(info.style);
    for (const { e, main } of list) {
      const t = [(e.bx - e.ax) / e.L, (e.bz - e.az) / e.L];
      const n = [-t[1], t[0]]; // outward for the clockwise footprint
      const wide = georgian ? (main || info.area > 2500 ? 5.2 : 3.6) : info.style === 'house' ? 1.6 : 2.6;
      const half = Math.min(wide / 2, e.L / 2 - 0.35);
      if (half < 0.6) continue;
      const sAlong = Math.max(half + 0.3, Math.min(e.L - half - 0.3, e.s));
      const P = [e.ax + t[0] * sAlong, e.az + t[1] * sAlong];
      // The six-column porch has a full-height portal and its own stair.
      if (info.name==='Dallas Hall' && Math.abs(P[1]-31.6)<.1 && Math.abs(P[0]+14.9)<5) continue;
      (world.doorPts ||= []).push([P[0], P[1], half + 1.8, n[0], n[1], t[0], t[1], half, georgian && (main || info.area > 1500), info.style]); // keep foundation planting clear of entries
      const F = info.F;
      // door + surround
      const dh = georgian ? 2.9 : 2.2, dw = Math.min(half * 2 - 0.4, georgian ? 1.9 : 1.0);
      const dpt = (u, y, d = 0.05) => [P[0] + t[0] * u + n[0] * d, y, P[1] + t[1] * u + n[1] * d];
      doors.quad(dpt(-dw / 2 - 0.22, F), dpt(dw / 2 + 0.22, F), dpt(dw / 2 + 0.22, F + dh + 0.3), dpt(-dw / 2 - 0.22, F + dh + 0.3), C('#f3efe6'));
      doors.quad(dpt(-dw / 2, F, 0.08), dpt(dw / 2, F, 0.08), dpt(dw / 2, F + dh, 0.08), dpt(-dw / 2, F + dh, 0.08), C(georgian ? '#2f3d33' : '#4a3a2e'));
      if (georgian) { // recessed twin leaves, brass rails, divided lights and a moulded hood
        const part = (x, y, w, h, depth, color) =>
          orientedBox(doors, P, t, n, x-w/2, x+w/2, .08, depth, F+y, F+y+h, C(color));
        const frame = '#dcd3c0';
        for (const sign of [-1, 1]) {
          const x = sign * dw / 4;
          part(x, .08, dw*.47, 2.24, .095, '#162526');
          for (const y of [.18,.60]) {
            part(x, y, dw*.38, .36, .11, '#475148');
            part(x, y+.035, dw*.34, .29, .125, '#243633');
          }
          part(x, 1.06, dw*.37, 1.15, .112, '#263f4a');
          part(x, 1.06, .032, 1.15, .135, '#28332e');
          for (const y of [1.43,1.82]) part(x,y,dw*.37,.036,.135,'#28332e');
          part(sign*.085,.84,.046,.41,.18,'#cca562');
          part(sign*(dw/2+.12),0,.18,dh+.3,.19,frame);
          part(sign*(dw/2+.12),dh+.13,.29,.15,.245,frame);
        }
        part(0,dh-.59,dw,.07,.16,frame);
        for (let k=-2;k<=2;k++) part(k * dw/6,dh-.55,.025,.51,.14,frame);
        doors.quad(dpt(-dw / 2, F + dh - 0.55, 0.1), dpt(dw / 2, F + dh - 0.55, 0.1), dpt(dw / 2, F + dh - 0.05, 0.1), dpt(-dw / 2, F + dh - 0.05, 0.1), C('#9fb3c4'));
        orientedBox(doors, P, t, n, -dw / 2 - 0.45, dw / 2 + 0.45, 0, 0.45, F + dh + 0.3, F + dh + 0.55, C('#f3efe6'));
      }
      doorsN++;
      if (stairFlight(world, buf, P, t, n, half, info.F, georgian ? 1.5 : 1.0, georgian ? 'georgian' : info.style)) steps++;
    }
  }
  if (buf.pos.length) {
    const steps = buf.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }));
    steps.userData.staticTile = true;
    root.add(steps);
  }
  if (doors.pos.length) {
    const m = doors.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.castShadow = false;
    m.userData.staticTile = true;
    root.add(m);
  }
  return { doors: doorsN, stairs: steps };
}

/** OSM `highway=steps`: real flights of stairs that follow the slope. */
export function buildStepWays(world, root) {
  const buf = new Buf(false);
  const stone = C('#cfc8b8'), riser = C('#b3ac9d');
  for (const r of world.data.roads) {
    if (!r.s) continue;
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], bx = r.p[i], bz = r.p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      let ha = terrainHeight(ax, az), hb = terrainHeight(bx, bz);
      // build from the high end down so each riser faces downhill
      let P = [ax, az], dir = [(bx - ax) / L, (bz - az) / L];
      if (hb > ha) { P = [bx, bz]; dir = [-dir[0], -dir[1]]; [ha, hb] = [hb, ha]; }
      const rise = ha - hb; // ha is now the top
      const half = Math.max(0.9, r.w / 2);
      const n = [dir[1], -dir[0]];
      if (rise < 0.15) continue;
      const k = Math.max(2, Math.round(rise / 0.16)), run = L / k, rr = rise / k;
      const yb = hb - 0.5;
      for (let s = 0; s < k; s++) orientedBox(buf, P, n, dir, -half, half, s * run, (s + 1) * run, yb, ha - s * rr, stone, riser);
    }
  }
  if (buf.pos.length) {
    const steps = buf.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }));
    steps.userData.staticTile = true;
    root.add(steps);
  }
}
