import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Scene, Vector2, Vector3, PerspectiveCamera } from 'three';
import { loadCampus } from '../tools/node-runtime.mjs';

const { World, Places, BigMap, Planner, terrainHeight, dallasDate, gameDaySeason, lightsSeason, NPCs, Games, fmtTime, Traffic, hourShare, Player, Input, UI,
  loadHorses, loadPeople, touchUI, preferences, savedLook, Sky, Post, Passport, store, randomLook,
  initAudio, setVolume, pauseAudio, beep } = await loadCampus('world', 'places', 'planner', 'npcs',
  'games', 'horse', 'characters', 'traffic', 'player', 'ui', 'touch', 'preferences', 'sky', 'post', 'passport', 'audio', 'bigmap', 'events', 'terrain');

const $ = (id) => document.getElementById(id);
const scene = new Scene();
const world = new World(scene, JSON.parse(readFileSync('src/data/world.json')));
world.buildGraph();
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async (url) => {
    const pack = url.match(/(horses|people)\.bin/)[0];
    return new Response(readFileSync('src/assets/people/' + pack));
  };
  await loadHorses();
  await loadPeople();
} finally {
  globalThis.fetch = originalFetch;
}
const npcs = new NPCs(scene, world, 0);
const landmarks = { checkpoints: [{ x: 0, z: 0, name: 'A' }, { x: 50, z: 0, name: 'B' }] };
const player = new Player(scene, world, randomLook(() => 0.5), landmarks);
const ui = new UI();
ui.banner = ui.reward = () => {};
const input = new Input($('game'));
const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 9000);
const games = new Games({ scene, world, player, npcs, ui, landmarks });
const spawn = () => player.teleport(-16, 168, Math.PI);
spawn();

test('control bindings in the entry point refer to unique HTML elements', () => {
  const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of readFileSync('src/main.js', 'utf8').matchAll(/\$\('([^']+)'\)/g)) assert.ok($(id), id);
});

test('settings migrate older times and recover from invalid selections, numbers and looks', () => {
  const s = preferences({ time: 18.6, wx: 'constructor', sens: null, volume: 0, reduceMotion: true }, true);
  assert.deepEqual([s.time, s.wx, s.sens, s.volume, s.reduceMotion], ['golden', 'real', 1, 0, true]);
  assert.equal(preferences({ time: 'planner' }, false).time, 'planner');
  assert.equal(savedLook(42), null);
  const look = randomLook();
  assert.deepEqual(savedLook(look), look);
  assert.notEqual(savedLook({ ...look, hat: 'missing' }).hat, 'missing');
  localStorage.setItem('smusim.week', '{broken');
  assert.equal(store.get('week', null), null);
});

test('Dallas clock handles midnight, the spring transition and a manual override', (t) => {
  const sky = Object.assign(Object.create(Sky.prototype), { timeMode: 'real' });
  let now = Date.parse('2026-03-08T06:01:00Z');
  t.mock.method(Date, 'now', () => now);
  assert.equal(sky.clockText(), '12:01 AM');
  now = Date.parse('2026-03-08T07:59:59Z');
  assert.equal(sky.clockText(), '1:59 AM');
  now += 1000;
  assert.equal(sky.clockText(), '3:00 AM');
  sky.timeMode = 'noon';
  assert.equal(sky.clockText(), '12:36 PM');
});

test('campus event boundaries are anchored to Dallas even when the UTC date has rolled over', () => {
  const at = (time) => dallasDate(Date.parse(time));
  assert.equal(gameDaySeason(at('2026-09-05T04:59:59Z')), false);
  assert.equal(gameDaySeason(at('2026-09-05T05:00:00Z')), true);
  assert.equal(gameDaySeason(at('2026-12-05T12:00:00Z')), false);
  assert.equal(lightsSeason(at('2026-11-20T05:59:59Z')), false);
  assert.equal(lightsSeason(at('2026-11-20T06:00:00Z')), true);
  assert.equal(lightsSeason(at('2027-01-01T05:59:59Z')), true);
  assert.equal(lightsSeason(at('2027-01-01T06:00:00Z')), false);
});

test('terrain samples match the signed centimetre grid and clamp beyond its edges', () => {
  const data = JSON.parse(readFileSync('src/data/terrain.json'));
  const cm = Buffer.from(data.cm, 'base64');
  for (let i = 0; i < data.nx * data.nz; i += 757) {
    const x = i % data.nx, z = Math.floor(i / data.nx);
    if (x === data.nx - 1 || z === data.nz - 1) continue;
    assert.equal(terrainHeight(data.x0 + x * data.step, data.z0 + z * data.step), Math.fround(cm.readInt16LE(i * 2) / 100));
  }
  assert.equal(terrainHeight(-1e6, -1e6), terrainHeight(data.x0, data.z0));
});

test('portrait thumbstick, pinch, held buttons and overlay reset work together', () => {
  let opened = 0;
  const menu = touchUI({
    ui, input, playing: () => input.enabled, overlay(on) { input.enabled = !on; },
    openPlanner() { opened++; },
  });
  const pointer = (id, type, pointerId, clientX, clientY) => {
    $(id).setPointerCapture = () => {};
    $(id).dispatchEvent(Object.assign(new window.Event(type, { bubbles: true }), {
      pointerId, pointerType: 'touch', clientX, clientY,
    }));
  };
  pointer('stickZone', 'pointerdown', 1, 100, 600);
  pointer('stickZone', 'pointermove', 1, 100, 490);
  assert.equal(input.stick.y, -1);
  pointer('tJump', 'pointerdown', 2);
  assert.ok(input.down('Space') && input.hit('Space'));
  pointer('tJump', 'pointercancel', 2);
  assert.ok(!input.down('Space'));
  pointer('game', 'pointerdown', 3, 210, 300);
  pointer('game', 'pointerdown', 4, 280, 300);
  pointer('game', 'pointermove', 4, 310, 300);
  assert.ok(input.wheel < 0 && !input.dragging);
  pointer('game', 'pointerup', 3, 210, 300);
  pointer('game', 'pointermove', 4, 320, 300);
  assert.equal(input.dx, 17);
  pointer('tWeb', 'pointerdown', 5);
  assert.ok(input.webHeld());
  $('tMenu').click();
  assert.ok(menu.open && !input.enabled);
  document.querySelectorAll('.sheetRow')[1].click();
  assert.ok(!menu.open && input.enabled && !input.webHeld());
  assert.deepEqual([input.stick.y, input.wheel, input.pressed.size, opened], [0, 0, 0, 1]);
  menu.ride('heli');
  assert.match($('tJump').textContent, /Up/);
  menu.ride('walk');
  assert.match($('tJump').textContent, /Jump/);
  assert.equal(document.querySelectorAll('#travelBar button').length, 5);
});

test('planner joins Cam on the Quad, rejects double taps, tracks a meetup and handles quota failure', (t) => {
  const dialog = $('planner');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  const planner = new Planner({ scene, world, player, npcs, games, ui, places: new Places(world),
    sky: { weather: () => ({ kind: 'clear' }) }, lights: {}, gameDay: {} });
  planner.onToggle = (open) => { input.enabled = !open; };
  planner.canOpen = () => input.enabled;
  $('weekButton').click();
  assert.ok(planner.open && !input.enabled);
  assert.match($('weekLabel').textContent, /Cam/);
  assert.equal(document.querySelectorAll('.weekCard').length, 3);
  const choice = document.querySelector('.here .weekChoice');
  choice.click();
  choice.click();
  assert.equal(planner.state.turn, 1);
  assert.match($('weekMessage').textContent, /changed/);
  assert.equal(store.get('week').bonds.social, 1);
  $('weekRecord').click();
  assert.match($('weekBody').textContent, /group chat/);
  $('weekToday').click();
  let selection;
  planner.onMap = (p) => { selection = p; };
  document.querySelector('.weekActions').lastChild.click();
  assert.ok(selection.meetup && selection.pin && !planner.open && input.enabled);
  assert.equal(planner.markers()[0].x, selection.x);
  player.teleport(selection.x, selection.z);
  planner.show();
  assert.ok(document.querySelector('.here'));
  planner.state = { ...planner.state, energy: 0, cash: 0 };
  planner.render();
  assert.ok(document.querySelector('.here .weekChoice:disabled'));
  assert.match(document.querySelector('.here .weekChoice:disabled').textContent, /Need/);
  document.querySelector('.weekRest').click();
  assert.equal(planner.state.turn, 1);
  t.mock.method(localStorage, 'setItem', () => { throw new Error('quota'); });
  document.querySelector('.weekRest.confirm').click();
  assert.equal(planner.state.turn, 2);
  assert.equal($('weekWarning').hidden, false);
  planner.close();
  spawn();
});

test('real campus footpaths, map search, safe landing and obstacle height', () => {
  assert.ok(world.graphIds.length > 100);
  assert.ok(world.graph.ok[world.nearestNode(-16, 168)]);
  const w = new World(new Scene(), {});
  const pts = [[-6, -6], [6, -6], [6, 6], [-6, 6]];
  w.named.push(w.addPolyCollider(pts, 12, 'Dallas Hall'));
  const places = new Places(w);
  assert.equal(places.search('háll dallas')[0].name, 'Dallas Hall');
  assert.equal(w.solidAt(0, 5, 0), true);
  assert.equal(w.solidAt(0, 16, 0), false);
  const [x, z] = places.freeSpot(0, 0);
  assert.ok(!w.solidAt(x, w.groundHeight(x, z) + 1, z));
  const tree = w.addCircleCollider(x, z, 1, 6);
  const pos = new Vector3(x, 0, z);
  assert.ok(w.collide(pos, 0.35));
  assert.ok(pos.x > x + 1);
  tree.h = -Infinity;
  assert.ok(!w.solidAt(x, 1, z));
});

test('map zoom preserves the point under the thumb and reopening clears captured pointers', () => {
  globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} };
  const map = new BigMap(world, new Places(world));
  map.show(true, player);
  const point = map.toWorld(96, 200);
  map.zoomAt(2, 96, 200);
  assert.ok(Math.hypot(...map.toScreen(...point).map((v, i) => v - [96, 200][i])) < 1e-6);
  map.canvas.setPointerCapture = () => {};
  const tap = (type, pointerId) => map.canvas.dispatchEvent(Object.assign(new window.Event(type),
    { pointerId, clientX: 120, clientY: 330 }));
  tap('pointerdown', 1);
  map.show(false);
  map.show(true, player);
  tap('pointerdown', 2);
  tap('pointerup', 2);
  assert.equal(map.sel.name, 'Dropped pin');
  map.onTravel = () => 'Finish the challenge first';
  $('bmTravel').click();
  assert.match($('bmCard').querySelector('.bmDist').textContent, /challenge/);
  map.show(false);
  delete globalThis.Path2D;
});

test('desktop aim reuses a stationary preview but recomputes for a turn and a swing', (t) => {
  const fwd = new Vector2(0, -1);
  const find = t.mock.method(player.web, 'findAnchor');
  for (let i = 0; i < 10; i++) player.web.updateTarget(player.pos, fwd);
  assert.equal(find.mock.callCount(), 1);
  fwd.set(1, 0);
  player.web.updateTarget(player.pos, fwd);
  player.web.attach(player.pos, player.vel3, fwd);
  assert.equal(find.mock.callCount(), 3);
  assert.ok(player.web.active);
  spawn();
  assert.ok(!player.web.active);
  player.web.targetAnchor = null;
});

test('camera responds to aspect, speed, reduced motion, walls and teleport', (t) => {
  const settle = () => { for (let i = 0; i < 100; i++) player.placeCamera(camera, 1 / 30); };
  settle();
  assert.ok(camera.fov > 66 && camera.fov < 70);
  camera.aspect = 16 / 9;
  player.speed = 80;
  settle();
  assert.ok(camera.fov <= 78 && camera.fov > 77);
  player.reduceMotion = true;
  settle();
  assert.ok(Math.abs(camera.fov - 60) < 0.05);
  t.mock.method(world, 'solidAt', () => true);
  player.placeCamera(camera, 1 / 60);
  assert.equal(player.camDistSmooth, 0.45);
  player.reduceMotion = false;
  spawn();
  assert.equal(player.followY, null);
  camera.aspect = innerWidth / innerHeight;
});

test('adaptive rendering uses exactly one device scale and half-size AO', () => {
  let width = 780, height = 1688;
  const renderer = { getPixelRatio: () => 2, getDrawingBufferSize: (v) => v.set(width, height) };
  const post = new Post(renderer, scene, camera);
  post.setQuality('low');
  assert.ok(!post.composer);
  post.setQuality('high');
  assert.equal(post.bloom.renderTargetBright.width, 390);
  assert.equal(post.ao.height, 844);
  width = 585; height = 1266;
  post.setSize();
  assert.equal(post.composer.readBuffer.width, width);
  assert.deepEqual([post.ao.width, post.ao.height], [293, 633]);
  post.setQuality('medium');
  assert.ok(!post.ao.enabled && post.bloom.enabled);
});

test('movement animates the student and vehicles, retains travel locks and resets velocity', () => {
  input.keys.add('KeyW');
  const z = player.pos.z;
  for (let i = 0; i < 45; i++) player.update(1 / 60, input, camera);
  assert.ok(player.pos.z < z && player.speed > 0);
  assert.equal(player.web.targetAnchor, null);
  input.keys.clear();
  for (const mode of ['bike', 'scooter', 'walk']) {
    player.selectTravel(mode, camera);
    player.update(1 / 60, input, camera);
    assert.equal(player.travelMode, mode);
    assert.equal(player.model.userData.pose, mode);
  }
  player.noHeli = true;
  player.selectTravel('heli', camera);
  assert.ok(!player.flying);
  player.noHeli = false;
  spawn();
  assert.equal(player.vel.length(), 0);
  assert.ok(player.grounded);
});

test('helicopter flight blocks challenge starts and a ground exit restores the avatar', () => {
  player.selectTravel('heli', camera);
  assert.ok(player.flying && !player.model.visible);
  games.start('tour');
  assert.equal(games.current, null);
  player.update(1 / 60, input, camera);
  assert.ok(camera.position.toArray().every(Number.isFinite));
  player.selectTravel('walk', camera);
  assert.ok(!player.flying && player.model.visible && player.grounded);
  spawn();
});

test('distant walkers cover one second of distance per second at a quarter of the steering calls', (t) => {
  const n = { id: 0, pos: new Vector3(0, 0, 0), model: {}, mode: 'walk', from: 0, to: 1, speed: 1.5, side: 0, yaw: 0 };
  const walkers = Object.assign(Object.create(NPCs.prototype), {
    list: [n], world: { graph: { nodes: [[0, 0], [15, 0]] }, collide() {}, groundHeight: () => 0 },
  });
  const steer = t.mock.method(walkers, 'steer');
  const far = new Vector3(300, 0, 0);
  for (let i = 0; i < 60; i++) walkers.update(1 / 60, far, i / 60);
  assert.ok(Math.abs(n.pos.x - 1.5) < 1e-6);
  assert.equal(steer.mock.callCount(), 15);
  assert.equal(n.model.visible, false);
});

test('tag excludes hosts, respects freeze, rewards wins once and clears restrictions on cancel', () => {
  const wins = [];
  games.onWin = (k) => wins.push(k);
  const opponent = npcs.add({ name: 'Test', x: -16, z: 168 });
  games.start('tag', { host: 'study' }, true);
  assert.ok(!games.current);
  games.start('tag', opponent, true);
  games.start('tour');
  assert.ok(player.noBike && games.controls(opponent));
  games.current.swapCool = 0;
  games.update(0.01, 0, input);
  assert.ok(games.isIt(opponent));
  games.current.time = 0.01;
  games.update(0.02, 1, input);
  assert.deepEqual(wins, ['tag']);
  assert.ok(!player.noBike && !games.current);
  games.start('tag', opponent, false);
  player.frozen = 1;
  games.giveUp();
  assert.equal(player.frozen, 0);
  assert.equal(opponent.mode, 'idle');
  games.start('tag', opponent, true);
  npcs.setActive([opponent], false);
  games.update(0.01, 1, input);
  assert.equal(opponent.mode, 'hidden');
  assert.ok(!games.current && !player.noBike);
  assert.deepEqual(wins, ['tag']);
});

test('tour accepts out-of-order visits, rejects high flyovers and disposes the checkpoint meshes', () => {
  assert.equal(fmtTime(59.96), '1:00.0');
  assert.equal(fmtTime(-1), '0:00.0');
  const wins = [], before = scene.children.length;
  games.onWin = (kind) => wins.push(kind);
  games.start('tour');
  assert.equal(scene.children.length, before + 2);
  let disposed = 0;
  for (const b of games.current.beams) for (const m of b.children) {
    m.geometry.addEventListener('dispose', () => disposed++);
    m.material.addEventListener('dispose', () => disposed++);
  }
  player.teleport(50, 0);
  player.pos.y += 20;
  games.update(0.1, 1, input);
  assert.equal(games.markers().length, 2);
  for (const x of [50, 0]) {
    player.teleport(x, 0);
    games.update(0.1, 2, input);
  }
  assert.deepEqual(wins, ['tour']);
  assert.equal(disposed, 8);
  assert.equal(scene.children.length, before);
  assert.ok(Number(localStorage.getItem('smusim.best.tour')) > 0);
  games.start('tour');
  games.giveUp();
  assert.equal(scene.children.length, before);
  spawn();
});

test('catching Peruna keeps the first time, awards once and ends after the celebration', () => {
  let count = 0;
  games.onWin = () => count++;
  games.start('peruna');
  const pony = games.current.pony;
  player.pos.copy(games.current.n.pos);
  games.update(0.1, 1, input);
  for (let i = 0; i < 32; i++) games.update(0.1, 1 + i / 10, input);
  assert.equal(count, 1);
  assert.equal(localStorage.getItem('smusim.best.peruna'), '0.1');
  assert.equal(games.current, null);
  assert.equal(pony.parent, null);
  spawn();
});

test('passport stamps once per landmark, clears a tracked pin and ignores high altitudes', () => {
  const passport = new Passport(world, { flagPos: { x: -15, z: 251 } }, ui);
  let count = 0;
  passport.onStamp = () => count++;
  passport.target = passport.list.find((e) => e.id === 'flag');
  const visitor = { pos: new Vector3(-15, 0, 251), altitude: () => 120 };
  passport.update(1, visitor);
  assert.equal(count, 0);
  visitor.altitude = () => 0;
  passport.update(1, visitor);
  passport.setCurrent(null);
  passport.update(1, visitor);
  clearTimeout(passport.hideT);
  assert.equal(count, 1);
  assert.equal(passport.markers().length, 0);
  assert.equal(passport.count, 1);
});

test('traffic follows a normalized daily cycle, populates real roads and clears visible instances', () => {
  const sum = Array.from({ length: 24 }, (_, i) => hourShare(i)).reduce((x, y) => x + y);
  assert.ok(Math.abs(sum - 1) < 1e-8);
  assert.equal(hourShare(-0.5), hourShare(23.5));
  assert.ok(hourShare(17) > hourShare(3));
  const traffic = new Traffic(new Scene(), world, { coarse: true });
  const pos = new Vector3(450, 0, 800);
  traffic.setQuality('low');
  traffic.setMode('heavy');
  for (let i = 0; i < 120; i++) traffic.update(1 / 60, pos, 17, 0.8, null, camera);
  assert.ok(traffic.cars.length > 0 && traffic.cars.length <= traffic.capNow);
  for (const car of traffic.cars) assert.ok([car.x, car.y, car.z, car.yaw].every(Number.isFinite));
  const car = traffic.cars[0];
  const pedestrian = { pos: new Vector3(car.x, car.y, car.z) };
  const initial = pedestrian.pos.clone();
  traffic.pushPlayer(pedestrian);
  assert.ok(initial.distanceTo(pedestrian.pos) >= car.wid / 2);
  pedestrian.pos.copy(initial);
  pedestrian.flying = true;
  traffic.pushPlayer(pedestrian);
  assert.deepEqual(pedestrian.pos, initial);
  traffic.setMode('off');
  assert.equal(traffic.dots().length, 0);
  assert.ok(traffic.types.every((type) => type.paint.count === 0 && type.tail.count === 0));
});

test('audio waits for a gesture, shares one context and respects silence and user volume', () => {
  let contexts = 0, notes = 0, level;
  const node = { connect() { return this; } };
  window.AudioContext = class {
    constructor() { contexts++; this.state = 'running'; this.currentTime = 0; }
    createGain() {
      return { ...node, gain: {
        cancelScheduledValues() {}, setTargetAtTime(v) { level = v; },
        setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
      } };
    }
    createOscillator() { return { ...node, frequency: {}, start() { notes++; }, stop() {} }; }
  };
  initAudio();
  pauseAudio(false);
  setVolume(0.4);
  assert.equal(contexts, 0);
  for (let i = 0; i < 2; i++) window.dispatchEvent(new window.Event('pointerdown'));
  assert.deepEqual([contexts, level], [1, 0.4]);
  beep();
  pauseAudio(true);
  beep();
  assert.equal(level, 0);
  pauseAudio(false);
  setVolume(0);
  beep();
  assert.equal(notes, 1);
});
