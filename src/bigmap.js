import { drawLowerMap, reached } from './indoorMap.js';
import { contains, roomAt, southAt } from './classrooms.js';
import { drawDirections } from './directions.js';
import { toPts, pointInPoly, displayName } from './world.js';

const $ = (id) => document.getElementById(id);
const MIN_S = 0.22, MAX_S = 7; // screen px per meter
const COL = {
  bg: '#d9d7c6', campus: '#cfdcb4', grass: '#b5d394', pitch: '#9fc97c', parking: '#d3d1c9', plaza: '#f1eadb', water: '#8cc6ea',
  stadium: '#c9bfae', road: '#fffdf7', roadCase: '#c4bba8', foot: '#f6efdf', bld: '#e7e0d1', bldLine: '#c9bfae',
  campusBld: '#c97a5e', campusLine: '#9a5640', ink: '#3a2c24', inkSoft: '#6a5d52', red: '#c8102e',
};

/** Full-screen campus map (M): pan, zoom, search places, set a waypoint or fast-travel. */
export class BigMap {
  constructor(world, places) {
    this.world = world;
    this.places = places;
    this.open = false;
    this.view = { x: 0, z: 0, s: 1.4 };
    this.fly = null; // animated recentre target
    this.sel = null;
    this.labelBoxes = [];
    this.baseDirty = true;
    this.canvas = $('bmCanvas');
    this.g = this.canvas.getContext('2d');
    this.base = document.createElement('canvas');
    this.bg = this.base.getContext('2d');
    this.buildPaths();
    this.bindUI();
    addEventListener('resize', () => { if (this.open) this.resize(); });
  }

  buildPaths() {
    const d = this.world.data;
    const poly = (path, pts) => { pts.forEach(([x, z], i) => (i ? path.lineTo(x, z) : path.moveTo(x, z))); path.closePath(); };
    this.pCampus = null;
    if (this.world.campus) { this.pCampus = new Path2D(); poly(this.pCampus, this.world.campus); }
    this.pAreas = {};
    for (const a of d.areas) {
      if (!COL[a.t]) continue;
      poly((this.pAreas[a.t] ||= new Path2D()), toPts(a.p));
    }
    // roads grouped by type and width so each group is one stroke
    this.pRoads = new Map();
    for (const r of d.roads) {
      if (r.t !== 'road' && r.t !== 'foot') continue;
      const key = `${r.t}|${Math.round(r.w * 2) / 2}`;
      let e = this.pRoads.get(key);
      if (!e) this.pRoads.set(key, (e = { t: r.t, w: Math.round(r.w * 2) / 2, path: new Path2D() }));
      toPts(r.p).forEach(([x, z], i) => (i ? e.path.lineTo(x, z) : e.path.moveTo(x, z)));
    }
    this.roadGroups = [...this.pRoads.values()];
    this.pBld = new Path2D(); this.pCampusBld = new Path2D();
    for (const bd of d.buildings) {
      if (bd.k === 'stadium') continue;
      const pts = toPts(bd.p);
      const campus = bd.k === 'campus' || (bd.n && this.world.inCampus(pts[0][0], pts[0][1]) && bd.k !== 'house');
      poly(campus ? this.pCampusBld : this.pBld, pts);
    }
    // label candidates, most important first
    const rank = (p) => (p.campus ? 0 : 4) + (p.kind === 'landmark' && !/^Sculpture/.test(p.sub) ? 0 : p.kind === 'area' ? 1 : p.kind === 'building' ? 2 : p.road ? 5 : 3) - Math.min(1, p.size / 300);
    this.labels = this.places.list.slice().sort((a, b) => rank(a) - rank(b));
  }

  // ---------- view ----------
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    this.W = W; this.H = H; this.dpr = dpr;
    for (const c of [this.canvas, this.base]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
    this.baseDirty = true;
  }
  toScreen(x, z) { const v = this.view; return [(x - v.x) * v.s + this.W / 2, (z - v.z) * v.s + this.H / 2]; }
  toWorld(sx, sy) { const v = this.view; return [(sx - this.W / 2) / v.s + v.x, (sy - this.H / 2) / v.s + v.z]; }
  clampView() {
    const b = this.world.data.bounds, v = this.view;
    v.s = Math.min(MAX_S, Math.max(MIN_S, v.s));
    v.x = Math.min(b[2], Math.max(b[0], v.x));
    v.z = Math.min(b[3], Math.max(b[1], v.z));
    this.baseDirty = true;
  }
  zoomAt(f, sx = this.W / 2, sy = this.H / 2) {
    const [wx, wz] = this.toWorld(sx, sy);
    this.view.s *= f;
    this.clampView();
    const [nx, nz] = this.toWorld(sx, sy);
    this.view.x += wx - nx; this.view.z += wz - nz;
    this.fly = null;
    this.clampView();
  }

  show(on, player) {
    this.open = on;
    $('bigmap').classList.toggle('hidden', !on);
    if (on) {
      this.player = player;
      this.resize();
      this.view.x = player.pos.x; this.view.z = player.pos.z;
      if (contains(player.pos.x, player.pos.y, player.pos.z)) {
        this.view.x = 75.5;
        this.view.z = 311;
        this.view.s = Math.min(MAX_S, this.W/57, this.H/42);
      }
      this.clampView();
      $('bmSearch').value = '';
      this.showResults([]);
    } else {
      $('bmSearch').blur();
    }
    this.onToggle?.(on);
  }

  // ---------- input ----------
  bindUI() {
    const c = this.canvas;
    const ptrs = new Map();
    let moved = 0, pinch = null;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      moved = 0;
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: this.view.s };
      }
      $('bmSearch').blur();
    });
    c.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2 && pinch) {
        const [a, b] = [...ptrs.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.zoomAt((pinch.s * d) / pinch.d / this.view.s, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        moved += 10;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      this.view.x -= dx / this.view.s; this.view.z -= dy / this.view.s;
      this.fly = null;
      this.clampView();
    });
    const up = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (e.type === 'pointerup' && moved < 6 && ptrs.size === 0) this.clickAt(e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomAt(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    $('bmIn').onclick = () => this.zoomAt(1.5);
    $('bmOut').onclick = () => this.zoomAt(1 / 1.5);
    $('bmLocate').onclick = () => { this.fly = { x: this.player.pos.x, z: this.player.pos.z }; };
    $('bmClose').onclick = () => this.show(false);
    $('bmWaypoint').onclick = () => { if (this.sel) this.onWaypoint?.(this.sel); };
    $('bmTravel').onclick = () => {
      const err = this.sel && this.onTravel?.(this.sel);
      if (err) { const d = $('bmCard').querySelector('.bmDist'); d.textContent = err; d.classList.add('err'); this._cardT = 2.5; }
    };

    const inp = $('bmSearch');
    let results = [], hi = 0;
    inp.addEventListener('input', () => { results = this.places.search(inp.value); hi = 0; this.showResults(results, hi); });
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (results.length) { hi = (hi + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length; this.showResults(results, hi); }
      } else if (e.key === 'Enter') {
        if (results[hi]) { this.select(results[hi], true); inp.blur(); }
      } else if (e.key === 'Escape') {
        if (inp.value) { inp.value = ''; results = []; this.showResults([]); } else { inp.blur(); this.show(false); }
      }
    });
    this.pickResult = (i) => { if (results[i]) this.select(results[i], true); inp.blur(); };
  }

  showResults(list, hi = 0) {
    const box = $('bmResults');
    box.innerHTML = '';
    box.classList.toggle('hidden', !list.length);
    list.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'bmResult' + (i === hi ? ' hi' : '');
      b.setAttribute('role', 'option');
      const n = document.createElement('b'); n.textContent = p.name;
      const s = document.createElement('span'); s.textContent = p.sub || kindLabel(p);
      b.append(n, s);
      b.onpointerdown = (e) => e.preventDefault(); // keep focus until the click lands
      b.onclick = () => { this.pickResult(i); this.showResults([]); };
      box.appendChild(b);
    });
  }

  clickAt(sx, sy) {
    if (this.showPlan) {
      const [x,z] = this.toWorld(sx,sy);
      const room = z>316.2 ? southAt(x) : roomAt(x);
      if (room && z>=294 && z<=330.2) {
        const name = z<311 || z>316.2 ? room.id : 'Cox Lower Level';
        return this.select(this.places.list.find(p => p.entry?.lower && p.name.startsWith(name)),false);
      }
    }
    // a label under the cursor?
    for (const L of this.labelBoxes) {
      if (sx >= L.x0 - 4 && sx <= L.x1 + 4 && sy >= L.y0 - 4 && sy <= L.y1 + 4) return this.select(L.p, false);
    }
    const [x, z] = this.toWorld(sx, sy);
    // a named building or zone?
    for (const n of this.world.named) {
      if (x < n.minx || x > n.maxx || z < n.minz || z > n.maxz || !pointInPoly(x, z, n.pts)) continue;
      const p = this.places.list.find((q) => q.name === displayName(n.name));
      if (p) return this.select(p, false);
    }
    this.select({ name: 'Dropped pin', sub: this.world.areaAt(x, z).name, x, z, pin: true }, false);
  }

  select(p, fly) {
    this.sel = p;
    this.showResults([]);
    $('bmCard').classList.remove('hidden');
    $('bmCard').querySelector('.bmName').textContent = p.name;
    $('bmCard').querySelector('.bmSub').textContent = p.sub || kindLabel(p);
    if (fly) {
      this.fly = p.entry?.lower
        ? {x:75.5,z:311,s:Math.min(MAX_S,this.W/57,this.H/42)}
        : {x:p.x,z:p.z,s:Math.max(this.view.s,p.road ? 1.2 : 2)};
    }
    this.baseDirty = true;
    this.updateCard();
  }

  updateCard() {
    if (!this.sel || !this.player) return;
    const m = Math.hypot(this.sel.x - this.player.pos.x, this.sel.z - this.player.pos.z);
    const ft = m * 3.281, mi = m / 1609.34;
    const dist = mi >= 0.1 ? `${mi.toFixed(mi < 1 ? 2 : 1)} mi` : `${Math.round(ft / 10) * 10} ft`;
    const walk = Math.max(1, Math.round(m / 1.35 / 60));
    const el = $('bmCard').querySelector('.bmDist');
    el.classList.remove('err');
    const target = {...this.sel, lower:this.sel.entry?.lower};
    el.textContent = reached(this.player.pos,target) ? 'You are here'
      : target.lower && contains(this.player.pos.x,this.player.pos.y,this.player.pos.z) ? 'Cox Lower Level'
      : target.lower ? 'Via the Fincher stairs' : `${dist} · ${walk} min walk`;
  }

  // ---------- drawing ----------
  drawBase() {
    const g = this.bg, v = this.view, dpr = this.dpr, s = v.s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = COL.bg; g.fillRect(0, 0, this.W, this.H);
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (this.W / 2 - v.x * s), dpr * (this.H / 2 - v.z * s));
    if (this.pCampus) { g.fillStyle = COL.campus; g.fill(this.pCampus); }
    for (const t of ['grass', 'pitch', 'parking', 'plaza', 'stadium', 'water']) if (this.pAreas[t]) { g.fillStyle = COL[t]; g.fill(this.pAreas[t]); }
    g.lineCap = g.lineJoin = 'round';
    const px = 1 / s; // one screen pixel in meters
    if (s > 0.45) for (const r of this.roadGroups) {
      if (r.t !== 'foot') continue;
      g.strokeStyle = COL.foot; g.lineWidth = Math.max(r.w * 0.7, 1.2 * px); g.stroke(r.path);
    }
    for (const pass of ['case', 'fill']) for (const r of this.roadGroups) {
      if (r.t !== 'road') continue;
      const w = Math.max(r.w * 0.85, 2.4 * px);
      g.strokeStyle = pass === 'case' ? COL.roadCase : COL.road;
      g.lineWidth = pass === 'case' ? w + 1.6 * px : w;
      g.stroke(r.path);
    }
    g.fillStyle = COL.bld; g.fill(this.pBld);
    if (s > 0.8) { g.strokeStyle = COL.bldLine; g.lineWidth = 0.8 * px; g.stroke(this.pBld); }
    g.fillStyle = COL.campusBld; g.fill(this.pCampusBld);
    g.strokeStyle = COL.campusLine; g.lineWidth = 0.9 * px; g.stroke(this.pCampusBld);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const {x,y,z} = this.player.pos;
    this.showPlan = s>=4 && (this.sel?.entry?.lower || contains(x,y,z));
    this.drawLabels(g);
    if (this.showPlan) {
      g.save();
      g.translate(this.W/2-v.x*s,this.H/2-v.z*s);
      g.scale(s,s);
      drawLowerMap(g,Math.PI);
      g.restore();
    }
    this.baseDirty = false;
  }

  drawLabels(g) {
    const s = this.view.s, placed = [];
    this.labelBoxes = [];
    const hit = (b) => placed.some((q) => b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0);
    g.textBaseline = 'middle';
    for (const p of this.labels) {
      const sculpture = /^Sculpture/.test(p.sub || '');
      const landmark = p.kind === 'landmark' && !sculpture;
      const need = landmark ? (p.campus ? 0.3 : 0.9) : sculpture ? 2.6 : p.road ? 1.1 : p.kind === 'area' ? 0.5 : p.campus ? (p.size > 70 ? 0.6 : 1.0) : 1.7;
      if (s < need) continue;
      const [x, y] = this.toScreen(p.x, p.z);
      if (x < -80 || x > this.W + 80 || y < -30 || y > this.H + 30) continue;
      const font = landmark ? '700 13px Inter, sans-serif' : p.road ? 'italic 500 11px Inter, sans-serif' : p.kind === 'area' ? '600 12px Inter, sans-serif' : `${p.campus ? 600 : 500} 11.5px Inter, sans-serif`;
      g.font = font;
      const w = g.measureText(p.name).width, dot = landmark || sculpture ? 9 : 0;
      const b = { x0: x - (w + dot) / 2, x1: x + (w + dot) / 2, y0: y - 8, y1: y + 8, p };
      if (this.showPlan) {
        const [left,top]=this.toScreen(49,293),[right,bottom]=this.toScreen(102,331);
        if (p.entry?.lower || b.x1>left && b.x0<right && b.y1>top && b.y0<bottom) continue;
      }
      if (hit(b)) continue;
      placed.push(b); this.labelBoxes.push(b);
      if (dot) {
        g.beginPath(); g.arc(b.x0 + 3.5, y, sculpture ? 2.6 : 3.5, 0, Math.PI * 2);
        g.fillStyle = sculpture ? '#7a6a5c' : COL.red; g.fill();
        g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
      }
      g.textAlign = 'left';
      g.lineWidth = 3.2; g.strokeStyle = 'rgba(255,252,244,0.92)'; g.lineJoin = 'round';
      g.strokeText(p.name, b.x0 + dot, y);
      g.fillStyle = p.road ? COL.inkSoft : COL.ink;
      g.fillText(p.name, b.x0 + dot, y);
    }
  }

  /** Called every frame while open. */
  tick(dt, player, markers, path, goal) {
    if (!this.open) return;
    this.player = player;
    if (this.fly) {
      const v = this.view, f = 1 - Math.exp(-dt * 7);
      v.x += (this.fly.x - v.x) * f; v.z += (this.fly.z - v.z) * f;
      if (this.fly.s) v.s += (this.fly.s - v.s) * f;
      this.clampView();
      if (Math.hypot(this.fly.x - v.x, this.fly.z - v.z) * v.s < 0.5 && (!this.fly.s || Math.abs(this.fly.s - v.s) < 0.01)) this.fly = null;
    }
    if (this.baseDirty) this.drawBase();
    const g = this.g, dpr = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.base, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = performance.now() / 1000;
    drawDirections(g, path, player.pos, goal, (x,z) => this.toScreen(x,z), 1);
    for (const mk of markers) {
      const [x, y] = this.toScreen(mk.x, mk.z);
      g.beginPath(); g.arc(x, y, mk.area ? mk.r * this.view.s : 6, 0, Math.PI * 2);
      g.globalAlpha = mk.area ? 0.3 : 1;
      g.fillStyle = mk.color; g.fill();
      g.globalAlpha = 1;
      if (!mk.area) { g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
    }
    if (this.sel) {
      const [x, y] = this.toScreen(this.sel.x, this.sel.z);
      const bob = Math.sin(t * 4) * 2;
      g.save(); g.translate(x, y - 2 + bob);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(0, 2 - bob, 6, 2.2, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = COL.red; g.strokeStyle = '#fff'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-4, -8, -11, -14, -11, -22); g.arc(0, -22, 11, Math.PI, 0); g.bezierCurveTo(11, -14, 4, -8, 0, 0); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -22, 4, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // you: a pulsing ring and an arrow pointing where you face
    const [px, py] = this.toScreen(player.pos.x, player.pos.z);
    const pulse = (t % 1.6) / 1.6;
    g.beginPath(); g.arc(px, py, 8 + pulse * 18, 0, Math.PI * 2);
    g.fillStyle = `rgba(53,76,161,${0.35 * (1 - pulse)})`; g.fill();
    g.save(); g.translate(px, py); g.rotate(Math.PI - player.yaw); // yaw π faces north (screen up)
    g.fillStyle = '#354ca1'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 3.5); g.lineTo(-8, 8); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // scale bar
    const ft = niceFeet(110 / this.view.s * 3.281), w = (ft / 3.281) * this.view.s;
    const sx = 20, sy = this.H - 26;
    g.fillStyle = 'rgba(255,252,244,0.85)'; g.fillRect(sx - 6, sy - 18, w + 12, 28);
    g.strokeStyle = COL.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, sy - 4); g.lineTo(sx, sy); g.lineTo(sx + w, sy); g.lineTo(sx + w, sy - 4); g.stroke();
    g.fillStyle = COL.ink; g.font = '600 10px Inter, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(ft >= 5280 ? `${ft / 5280} mi` : `${ft} ft`, sx, sy - 7);
    // compass
    g.font = '700 12px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,252,244,0.9)'; g.beginPath(); g.arc(this.W - 34, this.H - 34, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = COL.red; g.fillText('N', this.W - 34, this.H - 34);
    this._cardT = (this._cardT || 0) - dt;
    if (this._cardT <= 0) { this._cardT = 0.3; this.updateCard(); }
  }
}

function kindLabel(p) {
  return p.pin ? 'Dropped pin' : p.road ? 'Street' : p.kind === 'landmark' ? 'Landmark' : p.kind === 'area' ? 'Area' : p.campus ? 'Campus building' : 'Building';
}
function niceFeet(ft) {
  for (const n of [50, 100, 200, 300, 500, 1000, 2000, 2640, 5280]) if (n >= ft * 0.7) return n;
  return 5280;
}
