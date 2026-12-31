import * as THREE from 'three';
import { makePony, animatePony } from './characters.js';

let actx = null;
export function beep(freq = 660, dur = 0.12, type = 'sine', vol = 0.08) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g).connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  } catch { /* no audio */ }
}
const fanfare = () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.09), i * 120));
export function fmtTime(s) {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}
const best = {
  get(k) { try { return Number(localStorage.getItem('smusim.best.' + k)) || null; } catch { return null; } },
  set(k, v) { try { localStorage.setItem('smusim.best.' + k, String(v)); } catch { /* ignore */ } },
};

// ---------------------------------------------------------------- Tag
class Tag {
  constructor(ctx, npc, playerIt) {
    Object.assign(this, ctx);
    this.npc = npc;
    this.it = playerIt ? 'player' : 'npc';
    this.time = 45;
    this.swapCool = 1.5;
    this.npcFreeze = playerIt ? 0 : 1.5;
    this.kind = 'tag';
    this.busy = true;
    this.player.noBike = true;
    npc.mode = 'game';
    this.ui.gameStart(`TAG · vs ${npc.name}`, [], '');
    this.ui.banner(playerIt ? `You're it! Tag ${npc.name}.` : `${npc.name} is it — run!`, '45 seconds · whoever is it at the end loses');
    beep(880, 0.15, 'square', 0.05);
  }
  controls(n) { return n === this.npc; }
  update(dt) {
    const p = this.player.pos, n = this.npc;
    this.time -= dt;
    this.swapCool -= dt;
    const d = Math.hypot(p.x - n.pos.x, p.z - n.pos.z);
    if (this.npcFreeze > 0) { this.npcFreeze -= dt; n.curSpeed = 0; }
    else if (this.it === 'npc') this.npcs.steer(n, p.x, p.z, 6.5, dt);
    else {
      // flee: pick the clearest direction roughly away from the player
      const away = Math.atan2(n.pos.x - p.x, n.pos.z - p.z);
      let dir = away;
      for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.2, -2.2]) {
        const a = away + off;
        const tx = n.pos.x + Math.sin(a) * 3, tz = n.pos.z + Math.cos(a) * 3;
        if (!this.world.solidAt(tx, 1, tz) && !this.world.solidAt(n.pos.x + Math.sin(a) * 1.5, 1, n.pos.z + Math.cos(a) * 1.5)) { dir = a; break; }
      }
      n.fleeDir = n.fleeDir === undefined ? dir : n.fleeDir + Math.atan2(Math.sin(dir - n.fleeDir), Math.cos(dir - n.fleeDir)) * Math.min(1, dt * 6);
      const sp = d < 12 ? 6.1 : 3.5;
      this.npcs.steer(n, n.pos.x + Math.sin(n.fleeDir) * 5, n.pos.z + Math.cos(n.fleeDir) * 5, sp, dt);
    }
    if (d < 1.15 && this.swapCool <= 0) {
      this.swapCool = 1.6;
      if (this.it === 'player') { this.it = 'npc'; this.npcFreeze = 1.5; this.npcs.say(n, 'Hey! Ok, ok…', 2); this.ui.banner(`Tagged ${n.name}! Now run!`); }
      else { this.it = 'player'; this.player.frozen = 1.2; this.npcs.say(n, 'Tag, you’re it!', 2); this.ui.banner(`${n.name} got you — you're it!`); }
      beep(this.it === 'player' ? 330 : 990, 0.14, 'square', 0.05);
    }
    this.ui.gameTimer(fmtTime(Math.max(0, this.time)));
    this.ui.gameHint(this.it === 'player' ? `YOU'RE IT · ${Math.round(d)} m away` : `${n.name.toUpperCase()} IS IT · run!`);
    if (this.time <= 0) {
      const won = this.it === 'npc';
      if (won) { fanfare(); n.cheer = 0; this.ui.banner('You win! 🐎', `${n.name} was it when time ran out`); this.npcs.say(n, 'Rematch. Tomorrow. Flagpole.', 4); }
      else { beep(220, 0.4, 'sawtooth', 0.05); n.cheer = 2.5; this.ui.banner(`${n.name} wins`, 'You were it when time ran out'); this.npcs.say(n, 'Pony up, loser! 😄', 4); }
      this.end();
    }
  }
  end() { this.npc.mode = this.npc.homeMode || 'walk'; this.npc.fleeDir = undefined; this.player.noBike = false; this.done = true; }
  cancel() { this.end(); }
  markers() { return [{ x: this.npc.pos.x, z: this.npc.pos.z, color: this.it === 'npc' ? '#ffd84a' : '#ff4d6d', r: 4 }]; }
  isIt(n) { return n === this.npc && this.it === 'npc'; }
}

// ---------------------------------------------------------------- Hilltop Tour speedrun
class Tour {
  constructor(ctx) {
    Object.assign(this, ctx);
    this.kind = 'tour';
    this.busy = true;
    this.t = 0;
    this.cps = this.landmarks.checkpoints.map((c) => ({ ...c, done: false }));
    this.beams = this.cps.map((c) => {
      const g = new THREE.Group();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 120, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ff3355', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      beam.position.y = 60;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.18, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
      ring.position.y = 0.4;
      g.add(beam, ring);
      g.position.set(c.x, this.world.groundHeight(c.x, c.z), c.z);
      this.scene.add(g);
      return g;
    });
    const b = best.get('tour');
    this.ui.gameStart('HILLTOP TOUR', this.cps.map((c) => c.name), b ? `Best: ${fmtTime(b)}` : 'Visit every landmark, any order');
    this.ui.banner('Hilltop Tour — GO!', `${this.cps.length} landmarks · any order · the bike is allowed`);
    beep(880, 0.2, 'triangle', 0.08);
  }
  controls() { return false; }
  update(dt, t) {
    this.t += dt;
    const p = this.player.pos;
    let nearestI = -1, nd = Infinity;
    this.cps.forEach((c, i) => {
      if (c.done) return;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < nd) { nd = d; nearestI = i; }
      if (d < 7.5) {
        c.done = true;
        this.beams[i].visible = false;
        beep(1046, 0.15, 'triangle', 0.09);
        const left = this.cps.filter((q) => !q.done).length;
        this.ui.banner(`✓ ${c.name}`, left ? `${left} to go` : '');
      }
    });
    this.beams.forEach((b, i) => { b.children[1].rotation.y = t; b.children[0].material.opacity = 0.18 + Math.sin(t * 3 + i) * 0.06; });
    this.ui.gameTimer(fmtTime(this.t));
    this.ui.gameList(this.cps.map((c, i) => ({ text: c.name + (c.done ? '' : ` · ${Math.round(Math.hypot(p.x - c.x, p.z - c.z))} m`), done: c.done, next: i === nearestI })));
    if (this.cps.every((c) => c.done)) {
      const prev = best.get('tour');
      const rec = !prev || this.t < prev;
      if (rec) best.set('tour', this.t);
      fanfare();
      this.ui.banner(`Tour complete · ${fmtTime(this.t)}`, rec ? 'NEW PERSONAL BEST' : `Best ${fmtTime(prev)}`);
      for (const n of this.npcs.list) if (Math.hypot(n.pos.x - p.x, n.pos.z - p.z) < 25) n.cheer = 2;
      this.end();
    }
  }
  end() { this.beams.forEach((b) => this.scene.remove(b)); this.done = true; }
  cancel() { this.end(); }
  markers() { return this.cps.filter((c) => !c.done).map((c) => ({ x: c.x, z: c.z, color: '#ff3355', r: 4, ring: true })); }
}

// ---------------------------------------------------------------- Find Peruna
class Peruna {
  constructor(ctx) {
    Object.assign(this, ctx);
    this.kind = 'peruna';
    this.busy = true;
    this.t = 0;
    this.pony = makePony();
    this.scene.add(this.pony);
    const p = this.player.pos;
    const node = this.world.randomNode(Math.random, [p.x, p.z], [180, 380]);
    const [x, z] = this.world.graph.nodes[node];
    this.n = { pos: new THREE.Vector3(x, 0, z), from: node, to: node, yaw: 0, curSpeed: 0, mode: 'game' };
    this.npcs.pickNext(this.n);
    this.stamina = 8;
    this.hintT = 0;
    this.hint = null;
    this.ui.gameStart('FIND PERUNA', [], '');
    this.ui.banner('Peruna got loose!', 'Find SMU’s mascot and bring him home');
    beep(700, 0.2, 'triangle', 0.08);
  }
  controls() { return false; }
  update(dt, t) {
    this.t += dt;
    const p = this.player.pos, n = this.n;
    const d = Math.hypot(p.x - n.pos.x, p.z - n.pos.z);
    let speed;
    if (d < 24 && this.stamina > 0) {
      // bolt away
      this.stamina -= dt;
      const away = Math.atan2(n.pos.x - p.x, n.pos.z - p.z);
      let dir = away;
      for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
        const a = away + off;
        if (!this.world.solidAt(n.pos.x + Math.sin(a) * 3, 0.8, n.pos.z + Math.cos(a) * 3)) { dir = a; break; }
      }
      speed = 6.3;
      this.npcs.steer(n, n.pos.x + Math.sin(dir) * 5, n.pos.z + Math.cos(dir) * 5, speed, dt);
      if (Math.random() < dt * 0.4) beep(300 + Math.random() * 80, 0.08, 'sawtooth', 0.025);
    } else {
      if (this.stamina <= 0) { this.stamina -= dt; if (this.stamina < -2.5) this.stamina = 8; }
      else this.stamina = Math.min(8, this.stamina + dt * 0.8);
      const [tx, tz] = this.world.graph.nodes[n.to];
      speed = this.stamina <= 0 ? 0.6 : 1.6;
      if (this.npcs.steer(n, tx, tz, speed, dt) < 0.4) this.npcs.pickNext(n);
    }
    this.pony.position.copy(n.pos);
    this.pony.rotation.y = n.yaw;
    animatePony(this.pony, n.curSpeed, dt);

    this.hintT -= dt;
    if (this.hintT <= 0) {
      this.hintT = 12;
      const a = Math.random() * 6.28, r = Math.random() * 35;
      this.hint = { x: n.pos.x + Math.cos(a) * r, z: n.pos.z + Math.sin(a) * r };
      this.hintArea = this.world.areaAt(n.pos.x, n.pos.z).name;
    }
    this.ui.gameTimer(fmtTime(this.t));
    const b = best.get('peruna');
    this.ui.gameHint(d < 45 ? `Peruna spotted! ${Math.round(d)} m${this.stamina <= 0 ? ' · he’s winded!' : ''}` : `Last seen near ${this.hintArea}${b ? ` · best ${fmtTime(b)}` : ''}`);
    if (d < 1.9) {
      const prev = best.get('peruna');
      const rec = !prev || this.t < prev;
      if (rec) best.set('peruna', this.t);
      fanfare();
      this.ui.banner(`You caught Peruna! Pony up! 🐎`, `${fmtTime(this.t)}${rec ? ' · NEW PERSONAL BEST' : ''}`);
      for (const q of this.npcs.list) if (Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 30) q.cheer = 2.5;
      this.caught = 3;
      this.busy = false;
    }
    if (this.caught !== undefined) { this.caught -= dt; if (this.caught <= 0) this.end(); }
  }
  end() { this.scene.remove(this.pony); this.done = true; }
  cancel() { this.end(); }
  markers() {
    const d = Math.hypot(this.player.pos.x - this.n.pos.x, this.player.pos.z - this.n.pos.z);
    if (d < 45) return [{ x: this.n.pos.x, z: this.n.pos.z, color: '#ffd84a', r: 5 }];
    return this.hint ? [{ x: this.hint.x, z: this.hint.z, color: '#ffd84a', r: 50, area: true }] : [];
  }
}

// One pickup and three hand-offs. Only the next stop shows on the maps.
class CoffeeRun {
  constructor(ctx) {
    Object.assign(this, ctx);
    this.kind = 'coffee';
    this.busy = true;
    this.index = 0;
    this.t = 0;
    this.record = best.get(this.kind);
    // Checkpoints exist only during the challenge. Keep the timed route on
    // the same paths without registering shops, vendors or obstacles.
    this.stops = [
      { name: 'Main Quad', x: -6.37, z: 146.89 },
      { name: 'Fondren Library', x: 45.2, z: 101.52 },
      { name: 'Hughes-Trigg Student Center', x: 120.44, z: 244.46 },
      { name: 'The Boulevard', x: -26.44, z: 309.35 },
    ].map(s => ({ ...s, y: this.world.groundHeight(s.x, s.z) }));
    this.ui.gameStart('COFFEE RUN', this.stops.map(s => s.name), 'Pick up the order on the Main Quad');
    this.ui.banner('Coffee Run', 'Follow the amber marker to the fountain on the Main Quad');
    this.pin = new THREE.Mesh(new THREE.OctahedronGeometry(.32),
      new THREE.MeshStandardMaterial({color: '#ffc255', emissive: '#e07b13', roughness: .28}));
    this.scene.add(this.pin);
    this.refresh();
  }
  controls() { return false; }
  refresh() {
    const s = this.stops[this.index];
    this.pin.position.set(s.x, s.y + 3.1, s.z);
    this.ui.gameHint((this.index ? 'Deliver to ' : 'Pick up on the ') + s.name +
      (this.record ? ' · Best ' + fmtTime(this.record) : ''));
    this.ui.gameList(this.stops.map((item,i) => ({
      text:item.name + (i === this.index ? ' · ' + Math.ceil(this.distance()) + ' m' : ''),
      next:i === this.index, done:i < this.index
    })));
  }
  distance() {
    const p = this.player.pos, s = this.stops[this.index];
    return Math.hypot(p.x-s.x,p.z-s.z);
  }
  update(dt, t) {
    this.t += dt;
    this.pin.rotation.y = t * 1.6;
    this.pin.position.y = this.stops[this.index].y + 3.1 + Math.sin(t*2)*.1;
    this.ui.gameTimer(fmtTime(this.t));
    const s = this.stops[this.index];
    if (this.distance() > 2.7 || this.player.flying || Math.abs(this.player.pos.y-s.y)>1.25) {
      if (Math.floor(this.t*4) !== Math.floor((this.t-dt)*4)) this.refresh();
      return;
    }
    beep(880, .12);
    this.index++;
    if (this.index === this.stops.length) {
      const record = !this.record || this.t < this.record;
      if (record) best.set(this.kind,this.t);
      this.ui.banner('All three orders delivered · ' + fmtTime(this.t), record ? 'New personal best' : 'Best ' + fmtTime(this.record));
      this.cancel();
    } else {
      const next = this.stops[this.index];
      this.ui.banner('Next · ' + next.name, Math.ceil(this.distance()) + ' m');
      this.refresh();
    }
  }
  markers() {
    const {x,z} = this.stops[this.index];
    return [{x,z,color:'#f4a433',r:7}];
  }
  cancel() {
    this.scene.remove(this.pin);
    this.pin.geometry.dispose();
    this.pin.material.dispose();
    this.done = true;
  }
}

// ---------------------------------------------------------------- manager
export class Games {
  constructor(ctx) {
    this.ctx = ctx;
    this.current = null;
    this.offerCool = 50;
    this.offer = null;
  }
  get busy() { return !!this.current?.busy; }
  controls(n) { return this.current?.controls(n); }
  isIt(n) { return this.current?.isIt?.(n); }
  markers() { return this.current?.markers() || []; }
  start(kind, arg, arg2) {
    if (this.ctx.world.interior) return this.ctx.ui.banner('Exit to campus to start a challenge');
    if (this.current) this.current.cancel();
    this.ctx.ui.hideOffer();
    this.offer = null;
    this.current = kind === 'coffee' ? new CoffeeRun(this.ctx) : kind === 'tag' ? new Tag(this.ctx, arg, arg2) : kind === 'tour' ? new Tour(this.ctx) : new Peruna(this.ctx);
  }
  giveUp() {
    if (!this.current) return;
    this.current.cancel();
    this.current = null;
    this.ctx.ui.gameEnd();
    this.ctx.ui.banner('Gave up', 'Try again any time');
  }
  update(dt, t, input) {
    const { player, npcs, ui } = this.ctx;
    if (this.current) {
      this.current.update(dt, t);
      if (this.current.done) { this.current = null; ui.gameEnd(); }
      if (input.hit('KeyH') || input.hit('KeyP') || input.hit('KeyJ')) ui.banner('Finish or give up first', 'Hold on, one game at a time');
      ui.prompt(null);
      return;
    }
    if (input.hit('KeyH')) return this.start('tour');
    if (input.hit('KeyP')) return this.start('peruna');
    if (input.hit('KeyJ')) return this.start('coffee');
    // Landing and exiting a vehicle take priority over nearby interactions.
    // Otherwise a bystander at touchdown can turn a dismount into a tag game.
    if (player.flying || player.iron.active) {
      ui.prompt(null);
      if (this.offer) { this.offer = null; ui.hideOffer(); }
      return;
    }
    const near = npcs.nearest(player.pos, 4.5);
    if (near && !this.offer) {
      ui.prompt('T', `Challenge ${near.name} to tag`);
      if (input.hit('KeyT')) {
        npcs.say(near, ['You’re on!', 'Oh it is SO on.', 'Bet.', 'Ok but no bikes.'][Math.floor(Math.random() * 4)], 2);
        this.start('tag', near, true);
      }
    } else ui.prompt(null);
    // occasionally someone nearby challenges you
    this.offerCool -= dt;
    if (this.offerCool <= 0 && !this.offer) {
      this.offerCool = 70 + Math.random() * 60;
      const n = npcs.nearest(player.pos, 14);
      if (n) {
        this.offer = n;
        npcs.say(n, 'Hey! Tag? You’re it first 😈', 5);
        ui.showOffer(`${n.name} challenges you to tag`, () => this.start('tag', n, true), () => { this.offer = null; });
        setTimeout(() => { if (this.offer === n) { this.offer = null; ui.hideOffer(); } }, 9000);
      }
    }
  }
}
