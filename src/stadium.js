import * as THREE from 'three';
import { LITE } from './lite.js';
import { NOISE, scan, wallMaterial } from './pbr.js';
import { merge } from './furniture.js';

// Parts for Gerald J. Ford Stadium: window walls, glazed fronts, bench seating and a real grass field.

/** Collects flat brick wall panels that share the campus's Georgian wall shader. */
export class Panels {
  constructor(style = 'campus', bay = 3.4, floor = 3.9) { this.p = []; this.u = []; this.w = []; this.style = style; this.bay = bay; this.floor = floor; }
  /** a, b: ground points [x, z], outside on the right hand walking a -> b in x/z (clockwise); y0 to y1 tall. */
  add([ax, az], [bx, bz], y0, y1, bays) {
    const L = Math.hypot(bx - ax, bz - az), H = y1 - y0, n = bays ?? Math.max(1, Math.round((L - 0.8) / this.bay)), f = Math.max(1, Math.round(H / this.floor));
    const q = [[ax, y0, az, 0, 0], [bx, y0, bz, L, 0], [bx, y1, bz, L, H], [ax, y1, az, 0, H]];
    for (const k of [0, 1, 2, 0, 2, 3]) { this.p.push(q[k][0], q[k][1], q[k][2]); this.u.push(q[k][3], q[k][4]); this.w.push(L, H, n, f); }
    return this;
  }
  /** Four walls of a box centred on (0, z) in local space. */
  box(w, d, z, y0, y1) { const a = [-w / 2, z + d / 2], b = [w / 2, z + d / 2], c = [w / 2, z - d / 2], e = [-w / 2, z - d / 2]; return this.add(a, b, y0, y1).add(b, c, y0, y1).add(c, e, y0, y1).add(e, a, y0, y1); }
  mesh() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    f('position', this.p, 3); f('uv', this.u, 2); f('aWall', this.w, 4); f('color', new Array(this.p.length).fill(1), 3); g.computeVertexNormals();
    const m = new THREE.Mesh(g, wallMaterial(this.style)); m.castShadow = m.receiveShadow = true; m.name = 'panels'; return m;
  }
}

/** A glass front w x h with slim aluminium mullions, facing +z, centred on the origin. Returns [glassGeometry, frameGeometry]. */
export function glazing(w, h, every = 1.6, rows = 2) {
  const n = Math.round(w / every), fr = [];
  for (let i = 0; i <= n; i++) fr.push(new THREE.BoxGeometry(i % 4 ? 0.06 : 0.12, h, 0.12).translate(-w / 2 + (w * i) / n, 0, 0.05));
  for (let j = 0; j <= rows; j++) fr.push(new THREE.BoxGeometry(w, j % rows ? 0.06 : 0.12, 0.12).translate(0, -h / 2 + (h * j) / rows, 0.05));
  return [new THREE.PlaneGeometry(w, h), merge(fr)];
}

/** Bench-seat bowl. rows: list of { a0, a1 (front edge), b0, b1 (back edge) as [x, z], y, yPrev, aisle: [t0, t1] | null, chair }. */
export function seating(rows) {
  const conc = [], bench = [], chair = [], lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const quad = (o, a, b, c, d) => o.push(...a, ...b, ...c, ...a, ...c, ...d), at = ([x, z], y) => [x, y, z];
  const slab = (o, r, t0, t1, d0, d1, y, th) => { // plank along the row between depth fractions d0..d1
    const f = (t, d) => lerp(lerp(r.a0, r.a1, t), lerp(r.b0, r.b1, t), d), A = f(t0, d0), B = f(t1, d0), C = f(t1, d1), D = f(t0, d1);
    quad(o, at(A, y), at(B, y), at(C, y), at(D, y)); quad(o, at(A, y - th), at(B, y - th), at(B, y), at(A, y));
  };
  for (const r of rows) {
    quad(conc, at(r.a0, r.y), at(r.a1, r.y), at(r.b1, r.y), at(r.b0, r.y)); quad(conc, at(r.a0, r.yPrev), at(r.a1, r.yPrev), at(r.a1, r.y), at(r.a0, r.y));
    const runs = r.aisle ? [[0, r.aisle[0]], [r.aisle[1], 1]] : [[0, 1]];
    for (const [t0, t1] of runs) if (r.chair) {
      slab(chair, r, t0, t1, 0.50, 0.86, r.y + 0.43, 0.06);
      const f = (t, d) => lerp(lerp(r.a0, r.a1, t), lerp(r.b0, r.b1, t), d); quad(chair, at(f(t0, 0.86), r.y + 0.43), at(f(t1, 0.86), r.y + 0.43), at(f(t1, 0.96), r.y + 0.88), at(f(t0, 0.96), r.y + 0.88));
    } else slab(bench, r, t0, t1, 0.52, 0.84, r.y + 0.43, 0.05);
    if (r.aisle) slab(conc, r, r.aisle[0], r.aisle[1], 0, 0.5, r.y - (r.y - r.yPrev) / 2 + 0.22, 0.2);
  }
  const geo = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
  return [geo(conc), geo(bench), geo(chair)];
}

/** Pop-up sideline canopy: four poles, hipped fabric roof with a scalloped valance, two folding tables. */
export function canopy(color) {
  const g = new THREE.Group(), w = 2.2, d = 1.6, h = 2.25, P = [], q = (...v) => P.push(...v.flat());
  const top = 3.1, e = [[-w, h, -d], [w, h, -d], [w, h, d], [-w, h, d]];
  for (let k = 0; k < 4; k++) { const a = e[k], b = e[(k + 1) % 4]; q(b, a, [0, top, 0]); const n = 8; for (let i = 0; i < n; i++) { const f = (t, y) => [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t], t0 = i / n, t1 = (i + 1) / n, m = (t0 + t1) / 2; q(f(t0, h), f(t1, h), f(t1, h - 0.2), f(t0, h), f(t1, h - 0.2), f(t0, h - 0.2)); q(f(t0, h - 0.2), f(t1, h - 0.2), f(m, h - 0.29)); } }
  const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); c.computeVertexNormals();
  const cloth = new THREE.Mesh(c, new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide }));
  const poles = new THREE.Mesh(merge([...e.map(([x, , z]) => new THREE.CylinderGeometry(0.022, 0.022, h, 8).translate(x, h / 2, z)), new THREE.BoxGeometry(1.8, 0.04, 0.75).translate(-0.9, 0.74, 0), new THREE.BoxGeometry(1.8, 0.04, 0.75).translate(1.05, 0.74, 0), ...[-1.7, -0.1, 0.25, 1.85].map((x) => new THREE.BoxGeometry(0.03, 0.72, 0.6).translate(x, 0.36, 0))]), new THREE.MeshStandardMaterial({ color: '#c4c7ca', roughness: 0.45, metalness: 0.3 }));
  cloth.castShadow = poles.castShadow = cloth.receiveShadow = true; g.add(cloth, poles); return g;
}

/** Paint only, on a transparent sheet: 120 m x 59 m. */
function markings() {
  const W0 = LITE ? 2048 : 4096, S = W0 / 1200, c = document.createElement('canvas'); c.width = W0; c.height = Math.round(590 * S); const g = c.getContext('2d'); g.scale(S, S);
  const W = '#f4f4f0', block = '"Rockwell", "Roboto Slab", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#a5142a'; g.fillRect(52, 52, 90, 486); g.fillStyle = '#26459a'; g.fillRect(1058, 52, 90, 486);
  g.fillStyle = W; for (const [x, y, w, h] of [[34, 34, 1132, 18], [34, 538, 1132, 18], [34, 34, 18, 522], [1148, 34, 18, 522]]) g.fillRect(x, y, w, h);
  g.font = `700 66px ${block}`; for (const [x, a, t] of [[98, -1, 'MUSTANGS'], [1103, 1, 'MUSTANGS']]) { g.save(); g.translate(x, 295); g.rotate((a * Math.PI) / 2); g.scale(1.12, 1); g.fillText(t, 0, 3); g.restore(); }
  for (let y = 0; y <= 100; y++) {
    const x = 142 + y * 9.16;
    if (y % 5 === 0) g.fillRect(x - (y % 100 ? 0.6 : 1.1), 52, y % 100 ? 1.2 : 2.2, 486);
    else for (const z of [56, 229, 349, 528]) g.fillRect(x - 0.6, z, 1.2, 6.4);
    if (y % 10 === 0 && y % 100) { const n = String(y <= 50 ? y : 100 - y); g.font = `700 21px ${block}`; for (const [z, r] of [[134, Math.PI], [456, 0]]) { g.save(); g.translate(x, z); g.rotate(r); g.fillText(n[0], -9.5, 0); g.fillText(n[1], 9.5, 0); g.restore(); } }
  }
  g.font = `700 104px ${block}`; g.lineJoin = 'round'; g.save(); g.translate(600, 298); g.lineWidth = 13; g.strokeStyle = W; g.strokeText('SMU', 0, 0); g.lineWidth = 6; g.strokeStyle = '#26459a'; g.strokeText('SMU', 0, 0); g.fillStyle = '#a5142a'; g.fillText('SMU', 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

/** Mown bermuda with painted lines that sit on the blades. Plane is 120 x 59 with uv 0..1. */
export function fieldMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: markings(), roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tG: { value: scan('turfD') }, tGN: { value: scan('turfN') } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFP; uniform sampler2D tG, tGN; vec3 fgN; ${NOISE}`)
      .replace('#include <map_fragment>', `{ vec2 q = vFP.xz, r = mat2(.809, .588, -.588, .809) * q, f = vMapUv * vec2(120., 59.);
        vec3 g = mix(texture2D(tG, q / 1.4).rgb, texture2D(tG, r / 1.9 + .3).rgb, smoothstep(.35, .65, vnoise(q * .4))); float gl = dot(g, vec3(.33)) / .073;
        float band = floor((f.x - 14.2) / 4.58), lay = mod(band, 2.) * 2. - 1.; // mown every five yards, each pass leaning the other way
        vec3 V = normalize(cameraPosition - vFP); float lean = lay * (.10 + .10 * abs(V.x + V.z) * .7);
        g *= vec3(.62, .84, .60) * (1. + lean) * (.88 + .24 * fbm2(q * .09));
        float wear = smoothstep(.45, .75, fbm2(q * .35)) * (1. - smoothstep(5., 15., abs(f.y - 29.5))) * .28; g = mix(g, vec3(.105, .098, .05) * gl, wear);
        vec4 p = texture2D(map, vMapUv); float a = p.a * mix(1., smoothstep(.25, .75, gl * .62), .30); // paint thins between the blades
        diffuseColor.rgb = mix(g, p.rgb / max(p.a, .01) * .74 * mix(1., gl, .28), a * .93);
        float d = length(q - cameraPosition.xz); vec3 n = texture2D(tGN, q / 1.4).rgb * 2. - 1.; fgN = vec3(n.x, 0., -n.y) * .6 * (1. - smoothstep(8., 60., d)); }`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(fgN, 0.)).xyz);');
  };
  return m;
}
