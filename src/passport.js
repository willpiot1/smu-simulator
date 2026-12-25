import { pointInPoly } from './world.js';
import { store } from './ui.js';

const compact = matchMedia('(pointer: coarse), (max-width: 640px)');

// Campus passport: walk (bike, swing, fly) up to a landmark to read its card and collect its stamp.

const ENTRIES = [
  { id: 'dallas', name: 'Dallas Hall', find: ['Dallas Hall'], blurb: 'SMU’s first building, opened in 1915. Its copper dome and columned portico echo Jefferson’s Rotunda at the University of Virginia.' },
  { id: 'quad', name: 'The Main Quad', zone: 'Main Quad', blurb: 'The heart of the Hilltop, stretching south from Dallas Hall. Frisbee, picnics, and the Celebration of Lights all happen here.' },
  { id: 'flag', name: 'The Flagpole', point: 'flag', blurb: 'The classic “meet me at the flagpole” spot in the middle of campus.' },
  { id: 'fondren', name: 'Fondren Library', find: ['Fondren Library'], blurb: 'SMU’s main library on the Main Quad: quiet floors, group study, and a lot of late nights during finals.' },
  { id: 'perkins', name: 'Perkins Chapel', find: ['Perkins Chapel'], blurb: 'The white-steepled chapel on the north end of campus, one of the most popular wedding spots in Dallas.' },
  { id: 'htrigg', name: 'Hughes-Trigg Student Center', find: ['Hughes-Trigg Student Center'], blurb: 'The hub of student life: food, meeting rooms, and the place to run into friends between classes.' },
  { id: 'blvd', name: 'The Boulevard', zone: 'The Boulevard', blurb: 'Bishop Boulevard. On home-game Saturdays it fills with tents for “Boulevarding,” SMU’s famous tailgate.' },
  { id: 'moody', name: 'Moody Coliseum', find: ['Moody Coliseum'], blurb: 'Home of Mustang basketball since 1956.' },
  { id: 'ford', name: 'Gerald J. Ford Stadium', find: ['Gerald J. Ford Stadium'], blurb: 'Home of Mustang football since 2000. Listen for the crowd when Peruna takes his touchdown lap.' },
  { id: 'peruna', name: 'Peruna Plaza', zone: 'Peruna Plaza', blurb: 'A tribute to Peruna, SMU’s Shetland pony mascot since 1932.' },
  { id: 'doak', name: 'Doak Walker Statue', point: [285, 733], blurb: 'Doak Walker, SMU’s 1948 Heisman Trophy winner, frozen mid-stride outside Ford Stadium.' },
  { id: 'mustangs', name: 'The Mustangs Sculpture', point: [302, 516], blurb: 'A herd of bronze mustangs charging through the middle of campus.' },
  { id: 'meadows', name: 'Meadows Museum', find: ['Meadows Museum'], blurb: 'Home to one of the finest collections of Spanish art outside Spain.' },
  { id: 'bush', name: 'George W. Bush Presidential Center', find: ['George W. Bush Presidential Center'], blurb: 'The 43rd president’s library and museum, opened on campus in 2013.' },
  { id: 'commons', name: 'Residential Commons', find: ['Armstrong Commons', 'Crum Commons', 'Ware Commons', 'Kathy Crow Commons', 'Loyd Commons'], blurb: 'SMU’s neighborhood of residence halls on the south end of campus, opened in 2014.' },
  { id: 'cox', name: 'Cox Business Quad', zone: 'David B. Miller Business Quadrangle', blurb: 'The courtyard at the center of the Edwin L. Cox School of Business.' },
];

function edgeDist(x, z, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[j], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

export class Passport {
  constructor(world, landmarks, ui) {
    this.world = world; this.ui = ui;
    this.stamps = store.get('passport', {});
    this.target = null; this.current = null; this.t = 0;
    this.list = [];
    for (const e of ENTRIES) {
      const shapes = [];
      let x = 0, z = 0;
      if (e.find) for (const n of e.find) { const b = world.findNamed(n); if (b?.pts) shapes.push({ pts: b.pts, pad: 9 }); }
      if (e.zone) { const zn = world.findNamed(e.zone); if (zn?.pts) shapes.push({ pts: zn.pts, pad: 0 }); }
      if (e.point === 'flag' && landmarks.flagPos) { x = landmarks.flagPos.x; z = landmarks.flagPos.z; }
      else if (Array.isArray(e.point)) [x, z] = e.point;
      if (shapes.length) { const p = shapes[0].pts; x = p.reduce((a, q) => a + q[0], 0) / p.length; z = p.reduce((a, q) => a + q[1], 0) / p.length; }
      if (!shapes.length && !e.point) continue;
      this.list.push({ ...e, shapes, x, z });
    }
    this.buildUI();
    this.refreshCount();
  }

  get total() { return this.list.length; }
  get count() { return this.list.filter((e) => this.stamps[e.id]).length; }

  reach(e, x, z, flyPad) {
    if (e.shapes.length) return e.shapes.some((s) => pointInPoly(x, z, s.pts) || edgeDist(x, z, s.pts) < s.pad + flyPad);
    return Math.hypot(x - e.x, z - e.z) < 10 + flyPad;
  }

  update(dt, player) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25;
    const alt = player.altitude();
    if (alt > 110) { this.setCurrent(null); return; }
    const pad = player.flying ? 15 : 0;
    // points and buildings beat big zones (the Flagpole sits inside the Main Quad)
    const hits = this.list.filter((e) => this.reach(e, player.pos.x, player.pos.z, pad));
    hits.sort((a, b) => (a.zone ? 1 : 0) - (b.zone ? 1 : 0));
    this.setCurrent(hits[0] || null);
  }

  setCurrent(e) {
    if (e === this.current) return;
    this.current = e;
    const card = document.getElementById('placeCard');
    if (!e) { card.classList.add('hidden'); return; }
    const isNew = !this.stamps[e.id];
    if (isNew) {
      this.stamps[e.id] = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      store.set('passport', this.stamps);
      if (this.target === e) this.target = null;
      this.refreshCount();
    }
    // Keep progress and waypoint tracking on phones without interrupting play.
    if (compact.matches) return;
    if (isNew) this.chime(this.count === this.total);
    card.querySelector('.pcName').textContent = e.name;
    card.querySelector('.pcBlurb').textContent = e.blurb;
    card.querySelector('.pcStamp').textContent = isNew ? `STAMPED · ${this.count}/${this.total}` : `IN YOUR PASSPORT · ${this.count}/${this.total}`;
    card.classList.toggle('new', isNew);
    card.classList.remove('hidden');
    card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    clearTimeout(this.hideT);
    this.hideT = setTimeout(() => card.classList.add('hidden'), isNew ? 9000 : 6000);
    if (isNew && this.count === this.total) setTimeout(() => {
      if (!compact.matches) this.ui.banner('Hilltop Historian!', `You stamped all ${this.total} landmarks. Pony up!`);
    }, 1200);
  }

  chime(big) {
    try {
      this.actx ||= new (window.AudioContext || window.webkitAudioContext)();
      const ctx = this.actx, notes = big ? [523, 659, 784, 1046, 1318] : [784, 1046];
      notes.forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * 0.11;
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.07, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
        o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + 0.55);
      });
    } catch { /* no audio */ }
  }

  markers() {
    return this.target ? [{ x: this.target.x, z: this.target.z, color: '#2f7bff', r: 5, ring: true }] : [];
  }

  refreshCount() {
    const el = document.getElementById('passCount');
    if (el) el.textContent = `${this.count}/${this.total}`;
  }

  // ----- passport book -----
  buildUI() {
    const grid = document.getElementById('passGrid');
    this.open = false;
    this.render = () => {
      grid.innerHTML = '';
      for (const e of this.list) {
        const got = this.stamps[e.id];
        const b = document.createElement('button');
        b.className = 'stamp' + (got ? ' got' : '') + (this.target === e ? ' target' : '');
        b.innerHTML = `<span class="ring"><span class="nm"></span>${got ? `<span class="dt">${got}</span>` : '<span class="dt">NOT YET VISITED</span>'}</span>`;
        b.querySelector('.nm').textContent = e.name;
        b.title = got ? e.blurb : 'Set a waypoint on your minimap';
        b.onclick = () => {
          if (got) { document.getElementById('passInfo').textContent = `${e.name}: ${e.blurb}`; return; }
          this.target = e; this.show(false);
          if (!compact.matches) this.ui.banner(`Waypoint: ${e.name}`, 'Follow the blue ring on your minimap');
        };
        grid.appendChild(b);
      }
      document.getElementById('passTitleCount').textContent = `${this.count} OF ${this.total} STAMPS`;
      document.getElementById('passInfo').textContent = this.count === this.total ? 'Hilltop Historian: every landmark stamped.' : 'Visit a landmark to stamp it. Tap an empty stamp to set a waypoint.';
    };
    document.getElementById('btnPassport').onclick = () => this.show(!this.open);
    document.getElementById('btnPassClose').onclick = () => this.show(false);
  }

  show(on) {
    this.open = on;
    if (on) this.render();
    document.getElementById('passport').classList.toggle('hidden', !on);
    this.onToggle?.(on);
  }
}
