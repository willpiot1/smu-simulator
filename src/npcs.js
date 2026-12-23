import * as THREE from 'three';
import { disposePerson } from './people.js';
import { makePerson, animatePerson, randomLook, cheer } from './characters.js';
import { rng } from './world.js';

const NAMES = ['Tripp', 'Mary Kate', 'Hayes', 'Sloane', 'Beau', 'Kennedy', 'Grayson', 'Caroline', 'Brooks', 'Avery', 'Walker', 'Ellie', 'Cole',
  'Margaret', 'Sutton', 'Reagan', 'Jackson', 'Blair', 'Preston', 'Collins', 'Davis', 'Lila', 'Harrison', 'Campbell', 'Luke', 'Anna Grace', 'Crockett',
  'Emerson', 'Ford', 'Parker', 'Mason', 'Riley', 'Hudson', 'Lauren', 'Shelby', 'Bennett', 'Cooper', 'Catherine', 'Wyatt', 'Madison', 'Jake',
  'Priya', 'Diego', 'Mei', 'Omar', 'Sofia', 'Andre', 'Hannah', 'Marcus', 'Isabella', 'Ethan', 'Zoe', 'Mateo', 'Nia', 'Sam', 'Lucas', 'Ava', 'Ben', 'Chloe', 'Leo'];

export const LINES = [
  'Pony up!',
  'You going Boulevarding Saturday?',
  'Parking in Moody garage cost me my soul.',
  'Fondren third floor. Silent. Sacred.',
  'Has anyone seen Peruna? He was just here.',
  'It’s 94 degrees in October. Classic Dallas.',
  'Whataburger run after this?',
  'I have a 9am in Dallas Hall and I’m still in bed. Spiritually.',
  'Meet me at the flagpole.',
  'Mockingbird Station after class?',
  'The Bush Center has free AC. Just saying.',
  'Snider Plaza froyo, who’s in?',
  'The Hilltop is technically a hill. Technically.',
  'Mustang Band is practicing again. Love that for us.',
  'Saw a cowboy hat in my Calc lecture today.',
  'The skyline from up here at sunset? Unreal.',
  'Traffic on Central is a personality trait.',
  'Is that a golf cart or a parking ticket coming?',
  'My Cox class has a group project. Pray for me.',
  'Hughes-Trigg for lunch?',
  'Did you see the stadium lights last night?',
  'Peruna has better hair than me.',
  'Rush week has me exhausted.',
  'Wait, is Perkins Chapel booked through 2031?',
  'University Park is not Dallas. Don’t tell them.',
];
export const REPLIES = ['Totally.', 'Pony up!', 'Ha, same.', 'Wait, are you in my Econ section?', 'Love that for you.', 'Say less.', 'Facts.',
  'Ok but have you tried the Fondren basement?', 'See you on the Boulevard!', 'Bless your heart.', 'Y’all are wild.', 'Big if true.', 'Mood.', 'Go Mustangs!'];

export class NPCs {
  constructor(scene, world, count = 70, benches = []) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    const R = rng(42);
    const names = NAMES.slice().sort(() => R() - 0.5);
    for (let i = 0; i < count; i++) {
      const look = randomLook(R);
      const model = makePerson(look);
      model.userData.look = look; scene.add(model);
      // most students hang around the heart of campus (Dallas Hall to the stadium)
      const node = R() < 0.65 ? world.randomNode(R, [40, 380], [0, 420]) : world.randomNode(R);
      const [x, z] = world.graph.nodes[node];
      const npc = {
        id: i, name: names[i % names.length] + (i >= names.length ? ` ${Math.floor(i / names.length) + 1}` : ''),
        model, pos: new THREE.Vector3(x, world.groundHeight(x, z), z), from: node, to: node, yaw: R() * 6.28,
        speed: 1.1 + R() * 0.6, pause: R() * 3, mode: 'walk', curSpeed: 0, side: (R() - 0.5) * 1.2,
        bubble: null, bubbleT: 0, cool: 5 + R() * 20,
      };
      this.pickNext(npc, R);
      this.list.push(npc);
    }
    this.settle(R, benches);
    this.R = R;
  }

  /** Not everyone is on the move: friends stop to talk beside the walks, share benches, or sit out on the lawn. */
  settle(R, benches) {
    const W = this.world, free = this.list.slice(0, Math.round(this.list.length * 0.46)), core = benches.filter(([x, z]) => x > -90 && x < 60 && z > 30 && z < 330);
    const ring = (kind, x, z, k, rad) => {
      const a0 = R() * 6.28;
      for (let i = 0; i < k && free.length; i++) { const a = a0 + (i / k) * 6.283 + (R() - 0.5) * 0.45, r = rad * (0.9 + R() * 0.25), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; this.place(free.pop(), kind, px, pz, a + Math.PI + (R() - 0.5) * 0.5); }
    };
    let turn = 0;
    for (let tries = 0; tries < 160 && free.length; tries++) {
      const what = turn % 5;
      if (what === 1 || what === 3) {
        if (!core.length) { turn++; continue; }
        const [x, z, a] = core.splice(Math.floor(R() * core.length), 1)[0], two = R() < 0.6;
        for (const u of two ? [-0.40, 0.44] : [(R() - 0.5) * 0.9]) if (free.length) this.place(free.pop(), 'sit', x + Math.sin(a) * u, z + Math.cos(a) * u, a + Math.PI / 2 - (two ? Math.sign(u) * 0.22 : 0));
        turn++; continue;
      }
      const [nx, nz] = W.graph.nodes[W.randomNode(R, [40, 330], [0, 420])], a = R() * 6.28, off = what === 4 ? 7 + R() * 5 : 2.2 + R() * 1.6, x = nx + Math.sin(a) * off, z = nz + Math.cos(a) * off;
      const y = W.groundHeight(x, z); if (W.onRoad(x, z, 1.4) || W.solidAt(x, y + 0.6, z) || W.solidAt(x + 1.2, y + 0.6, z) || W.solidAt(x - 1.2, y + 0.6, z) || Math.abs(W.groundHeight(x + 1, z) - y) > 0.12) continue;
      if (what === 4) ring('lawn', x, z, 2 + Math.floor(R() * 2.4), 0.95); else ring('talk', x, z, R() < 0.55 ? 2 : 3, 0.56);
      turn++;
    }
  }
  place(n, pose, x, z, yaw) {
    n.mode = n.homeMode = 'idle'; n.pose = pose; n.yaw = yaw; n.pos.set(x, this.world.groundHeight(x, z), z); n.home = n.pos.clone();
    const look = n.model.userData.look;
    if (pose !== 'talk' && look.backpack) { this.scene.remove(n.model); disposePerson(n.model); n.model = makePerson({ ...look, backpack: false }); this.scene.add(n.model); } // nobody leans back on a rucksack
    n.model.position.copy(n.pos); n.model.rotation.y = yaw;
  }

  pickNext(n, R = Math.random) {
    const adj = this.world.graph.adj[n.to].filter((j) => this.world.graph.ok[j]);
    let next = adj.length ? adj[Math.floor(R() * adj.length)] : n.to;
    if (adj.length > 1 && next === n.from) next = adj[Math.floor(R() * adj.length)];
    n.from = n.to; n.to = next;
  }

  nearest(pos, maxD, forTag = false) {
    let best = null, bd = maxD;
    for (const n of this.list) {
      if (n.mode === 'hidden' || n.mode === 'scripted' || (forTag && (n.host || Math.abs(n.pos.y - pos.y) > 3))) continue; // the marching band keeps marching
      const d = Math.hypot(n.pos.x - pos.x, n.pos.z - pos.z);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** Move n toward (tx, tz) at speed; returns distance remaining. */
  steer(n, tx, tz, speed, dt) {
    const dx = tx - n.pos.x, dz = tz - n.pos.z, d = Math.hypot(dx, dz);
    if (d < 1e-3) return 0;
    const step = Math.min(d, speed * dt);
    const ox = n.pos.x, oz = n.pos.z;
    n.pos.x += (dx / d) * step; n.pos.z += (dz / d) * step;
    this.world.collide(n.pos, 0.35);
    const gh = this.world.groundHeight(n.pos.x, n.pos.z);
    if (gh > n.pos.y + 0.6) { n.pos.x = ox; n.pos.z = oz; }
    else n.pos.y = gh;
    const want = Math.atan2(dx, dz);
    let a = want - n.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    n.yaw += a * Math.min(1, dt * 8);
    n.curSpeed = Math.hypot(n.pos.x - ox, n.pos.z - oz) / Math.max(dt, 1e-4);
    return Math.hypot(tx - n.pos.x, tz - n.pos.z);
  }

  update(dt, playerPos, t, game) {
    this.frame = ((this.frame || 0) + 1) & 3;
    for (const n of this.list) {
      const distanceSq = (n.pos.x - playerPos.x) ** 2 + (n.pos.z - playerPos.z) ** 2;
      const far = distanceSq > 220 ** 2;
      if (n.mode === 'hidden') { n.model.visible = false; continue; }
      n.model.visible = !far;
      if (game && game.controls(n)) {
        // the active mini-game moves this NPC
      } else if (n.mode === 'idle' || n.mode === 'scripted') {
        // event extras: tailgaters / carolers stand around, the band is moved by its event
        if (n.mode === 'idle') n.curSpeed = 0;
        if (n.home && n.pos.distanceToSquared(n.home) > 1) { // ran off during a game of tag: rejoin the walkers
          let b = 0, bd = 1e9; this.world.graph.nodes.forEach(([x, z], i) => { const d = (x - n.pos.x) ** 2 + (z - n.pos.z) ** 2; if (d < bd && this.world.graph.ok[i]) { bd = d; b = i; } });
          n.mode = n.homeMode = 'walk'; n.home = n.pose = null; n.from = n.to = b;
        }
      } else if (n.mode === 'walk') {
        // Accumulate actual wall time for distant walkers. Spread steering over
        // four frames without making an offscreen walk four times faster.
        const step = (n.pending || 0) + dt;
        if (far && step < 0.2 && ((n.id + this.frame) & 3)) { n.pending = step; continue; }
        n.pending = 0;
        if (n.pause > 0) { n.pause -= step; n.curSpeed = 0; }
        else {
          const [tx, tz] = this.world.graph.nodes[n.to];
          const [fx, fz] = this.world.graph.nodes[n.from];
          // walk slightly to one side of the path so people pass each other
          const ex = tx - fx, ez = tz - fz, el = Math.hypot(ex, ez) || 1;
          const left = this.steer(n, tx - (ez / el) * n.side, tz + (ex / el) * n.side, n.speed, step);
          if (left < 0.4) {
            this.pickNext(n);
            if (Math.random() < 0.04) n.pause = 2 + Math.random() * 5;
          }
        }
      }
      if (far) continue;
      n.model.position.copy(n.pos);
      n.model.rotation.y = n.yaw;
      const u = n.model.userData; if (n.pose !== undefined) { const still = n.mode === 'idle' && n.pose; u.pose = still && still !== 'talk' ? still : 'walk'; u.talk = still === 'talk'; }
      if (n.cheer > 0) { n.cheer -= dt; animatePerson(n.model, 0, dt); cheer(n.model, t); }
      else animatePerson(n.model, n.curSpeed, dt);

      // idle chatter near the player
      n.cool -= dt;
      if (n.cool < 0 && distanceSq < 16 ** 2 && !game?.busy) {
        const lines = n.lines || LINES;
        if (Math.random() < (n.lines ? 0.6 : 0.35)) this.say(n, lines[Math.floor(Math.random() * lines.length)]);
        n.cool = 18 + Math.random() * 30;
      }
      if (n.bubbleT > 0) n.bubbleT -= dt;
    }
  }

  say(n, text, secs = 4.5) { n.bubble = text; n.bubbleT = secs; }

  /** Add an event extra (tailgater, band member, caroler). mode: 'idle' stands still, 'scripted' is moved by the caller. */
  add({ look, x, z, yaw = 0, mode = 'idle', name, lines }) {
    const model = makePerson(look || randomLook());
    this.scene.add(model);
    const n = {
      id: 1000 + this.list.length, name: name || NAMES[this.list.length % NAMES.length], model, lines,
      pos: new THREE.Vector3(x, this.world.groundHeight(x, z), z), from: 0, to: 0, yaw,
      speed: 1.2, pause: 0, mode, homeMode: mode, curSpeed: 0, side: 0, bubble: null, bubbleT: 0, cool: 4 + Math.random() * 25, extra: true,
    };
    n.model.position.copy(n.pos); n.model.rotation.y = yaw;
    this.list.push(n);
    return n;
  }
  /** Show or hide a set of event extras. */
  setActive(list, on) { for (const n of list) { if (on && n.mode === 'hidden') n.mode = n.homeMode; else if (!on) { n.mode = 'hidden'; n.bubbleT = 0; } } }
}
