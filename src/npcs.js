import * as THREE from 'three';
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
  constructor(scene, world, count = 70) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    const R = rng(42);
    const names = NAMES.slice().sort(() => R() - 0.5);
    for (let i = 0; i < count; i++) {
      const look = randomLook(R);
      const model = makePerson(look);
      scene.add(model);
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
    this.R = R;
  }

  pickNext(n, R = Math.random) {
    const adj = this.world.graph.adj[n.to].filter((j) => this.world.graph.ok[j]);
    let next = adj.length ? adj[Math.floor(R() * adj.length)] : n.to;
    if (adj.length > 1 && next === n.from) next = adj[Math.floor(R() * adj.length)];
    n.from = n.to; n.to = next;
  }

  nearest(pos, maxD) {
    let best = null, bd = maxD;
    for (const n of this.list) {
      if (n.mode === 'hidden' || n.mode === 'scripted') continue; // the marching band keeps marching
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
    n.pos.y = gh;
    const want = Math.atan2(dx, dz);
    let a = want - n.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    n.yaw += a * Math.min(1, dt * 8);
    n.curSpeed = Math.hypot(n.pos.x - ox, n.pos.z - oz) / Math.max(dt, 1e-4);
    return d - step;
  }

  update(dt, playerPos, t, game) {
    for (const n of this.list) {
      const dp = Math.hypot(n.pos.x - playerPos.x, n.pos.z - playerPos.z);
      const far = dp > 220;
      if (n.mode === 'hidden') { n.model.visible = false; continue; }
      n.model.visible = !far;
      if (game && game.controls(n)) {
        // the active mini-game moves this NPC
      } else if (n.mode === 'idle' || n.mode === 'scripted') {
        // event extras: tailgaters / carolers stand around, the band is moved by its event
        if (n.mode === 'idle') n.curSpeed = 0;
      } else if (n.mode === 'walk') {
        if (n.pause > 0) { n.pause -= dt; n.curSpeed = 0; }
        else {
          const [tx, tz] = this.world.graph.nodes[n.to];
          const [fx, fz] = this.world.graph.nodes[n.from];
          // walk slightly to one side of the path so people pass each other
          const ex = tx - fx, ez = tz - fz, el = Math.hypot(ex, ez) || 1;
          const left = this.steer(n, tx - (ez / el) * n.side, tz + (ex / el) * n.side, n.speed, far ? Math.min(dt * 4, 0.5) : dt);
          if (left < 0.4) {
            this.pickNext(n);
            if (Math.random() < 0.04) n.pause = 2 + Math.random() * 5;
          }
        }
      }
      if (far) continue;
      n.model.position.copy(n.pos);
      n.model.rotation.y = n.yaw;
      if (n.cheer > 0) { n.cheer -= dt; animatePerson(n.model, 0, dt); cheer(n.model, t); }
      else animatePerson(n.model, n.curSpeed, dt);

      // idle chatter near the player
      n.cool -= dt;
      if (n.cool < 0 && dp < 16 && !game?.busy) {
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
