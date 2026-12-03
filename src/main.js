import * as THREE from 'three';
import { World, loadWorldData } from './world.js';
import { Landmarks } from './landmarks.js';
import { Sky } from './sky.js';
import { Player, Input } from './player.js';
import { Scooters } from './scooters.js';
import { NPCs } from './npcs.js';
import { Games } from './games.js';
import { UI, store } from './ui.js';
import { randomLook } from './characters.js';
import { Post } from './post.js';
import { GameDay, CelebrationOfLights, gameDaySeason, lightsSeason } from './events.js';
import { Passport } from './passport.js';
import { Traffic } from './traffic.js';

const $ = (id) => document.getElementById(id);
const ui = new UI();
const canvas = $('game');
// About / credits (works from the title screen and the pause menu)
const showAbout = (on) => $('about').classList.toggle('hidden', !on);
$('btnAbout').onclick = () => showAbout(true);
$('btnAbout2').onclick = () => showAbout(true);
$('btnAboutClose').onclick = () => showAbout(false);

// Bail out politely when WebGL 2 isn't available (old browsers, blocked GPUs)
const hasWebGL2 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (!hasWebGL2) {
  $('boot').remove();
  $('noWebGL').classList.remove('hidden');
  throw new Error('WebGL 2 unavailable');
}
const coarse0 = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, coarse0 ? 1.5 : 2));
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  ui.banner('Graphics reset by the browser', 'Reload the page to keep playing');
});
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.93;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 9000);
let post = null;
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  post?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

const coarsePointer = matchMedia('(pointer: coarse)').matches;
const settings = Object.assign({ gameDay: 'auto', lights: 'auto', time: 'real', wx: 'real', shadows: !coarsePointer, names: true, sens: 1, quality: coarsePointer ? 'low' : 'high', traffic: 'real' }, store.get('settings', {}));
let look = store.get('look', null) || randomLook();
let playerName = store.get('name', '');

async function boot() {
  ui.bootProgress(0.05, 'Loading the Hilltop…');
  const data = await loadWorldData((f) => ui.bootProgress(0.05 + f * 0.6, 'Downloading campus…'));
  await frame();
  ui.bootProgress(0.7, 'Raising Dallas Hall…');
  await frame();
  const world = new World(scene, data);
  await world.build();
  ui.bootProgress(0.8, 'Planting live oaks…');
  await frame();
  const landmarks = new Landmarks(scene, world);
  landmarks.build();
  world.buildEntrances();
  landmarks.planting();
  ui.bootProgress(0.88, 'Waking up the students…');
  await frame();
  const sky = new Sky(scene, renderer);
  post = new Post(renderer, scene, camera);
  const scooters = new Scooters(scene, world, landmarks);
  const npcs = new NPCs(scene, world, matchMedia('(pointer: coarse)').matches ? 50 : 100);
  const traffic = new Traffic(scene, world, { coarse: matchMedia('(pointer: coarse)').matches });
  ui.traffic = traffic;
  const player = new Player(scene, world, look, landmarks, scooters);
  player.ui = ui;
  // start on the open centre walk of the Main Quad, facing Dallas Hall up the hill
  player.teleport(-16, 168, Math.PI);
  const input = new Input(canvas);
  const games = new Games({ scene, world, landmarks, player, npcs, ui });
  ui.buildMinimap(world);
  ui.bootProgress(1, 'Pony up!');
  const gameDay = new GameDay(scene, world, landmarks, npcs);
  const lights = new CelebrationOfLights(scene, world, landmarks, npcs);
  const passport = new Passport(world, landmarks, ui);
  start({ world, landmarks, scooters, sky, npcs, player, input, games, gameDay, lights, passport, traffic });
}
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

function start(S) {
  const { world, landmarks, sky, npcs, player, input, games, gameDay, lights, passport, traffic } = S;
  let mode = 'title'; // title | customize | play | paused
  let t = 0;
  const clock = new THREE.Clock();
  const coarse = matchMedia('(pointer: coarse)').matches;

  // ----- settings -----
  const applySettings = () => {
    sky.timeMode = settings.time; sky.wxMode = settings.wx;
    renderer.shadowMap.enabled = settings.shadows;
    sky.sun.castShadow = settings.shadows;
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    ui.showNames = settings.names;
    post?.setQuality(settings.quality);
    traffic.setQuality(settings.quality);
    traffic.setMode(settings.traffic);
    player.sens = settings.sens;
    $('setTime').value = settings.time; $('setWx').value = settings.wx; $('setShadows').checked = settings.shadows;
    $('setNames').checked = settings.names; $('setSens').value = settings.sens; $('setQuality').value = settings.quality;
    $('setGameDay').value = settings.gameDay; $('setLights').value = settings.lights; $('setTraffic').value = settings.traffic;
    gameDay.setActive(settings.gameDay === 'on' || (settings.gameDay === 'auto' && gameDaySeason()));
    lights.setActive(settings.lights === 'on' || (settings.lights === 'auto' && lightsSeason()));
    store.set('settings', settings);
  };
  applySettings();
  $('setTime').onchange = (e) => { settings.time = e.target.value; applySettings(); };
  $('setWx').onchange = (e) => { settings.wx = e.target.value; applySettings(); };
  $('setShadows').onchange = (e) => { settings.shadows = e.target.checked; applySettings(); };
  $('setNames').onchange = (e) => { settings.names = e.target.checked; applySettings(); };
  $('setQuality').onchange = (e) => { settings.quality = e.target.value; applySettings(); };
  $('setSens').oninput = (e) => { settings.sens = Number(e.target.value); applySettings(); };
  $('setGameDay').onchange = (e) => { settings.gameDay = e.target.value; applySettings(); };
  $('setLights').onchange = (e) => { settings.lights = e.target.value; applySettings(); };
  $('setTraffic').onchange = (e) => { settings.traffic = e.target.value; applySettings(); };
  passport.onToggle = (on) => { input.enabled = !on && mode === 'play'; };
  const pause = (on) => {
    if (on && mode !== 'play') return;
    mode = on ? 'paused' : 'play';
    $('settings').classList.toggle('hidden', !on);
    input.enabled = !on;
    if (on) player.iron.silence();
  };
  $('btnSettings').onclick = () => pause(true);
  $('btnResume').onclick = () => pause(false);
  $('btnTitle').onclick = () => { pause(false); player.iron.forceOff(player); player.leftIron(camera); games.current?.cancel(); games.current = null; ui.gameEnd(); mode = 'title'; ui.showTitle(true); };

  // ----- title / customize -----
  ui.showTitle(true);
  // ?shot renders the title fly-over without UI (used to make the social preview image)
  if (new URLSearchParams(location.search).has('shot')) for (const id of ['titleMenu', 'titleCaption', 'attrib']) $(id).style.visibility = 'hidden';
  $('btnPlay').onclick = () => { mode = 'play'; ui.showTitle(false); input.enabled = true; canvas.focus(); if (gameDay.active) ui.banner('It’s Game Day on the Hilltop!', 'Tailgate on the Boulevard, then catch Peruna’s touchdown run at Ford Stadium');
    else if (lights.active) ui.banner('Happy holidays from the Hilltop', 'The Celebration of Lights is on the Main Quad after dark · L: Campus Passport');
    else ui.banner('Welcome to the Hilltop', coarse ? 'Stick to move · SCOOT to ride · Hold WEB to swing' : 'WASD move · R e-scooter · Hold F or Right-Click to web-swing · X Spidey suit · I Iron Man'); };
  $('btnCustomize').onclick = () => {
    mode = 'customize';
    ui.showCustomize(true);
    ui.buildCustomizer(look, playerName, (l) => { look = { ...l }; player.setLook(look); store.set('look', look); });
  };
  $('btnCustomDone').onclick = () => {
    playerName = $('custName').value.trim().slice(0, 16);
    store.set('name', playerName);
    ui.showCustomize(false);
    mode = 'title';
  };
  $('btnTour').onclick = () => games.start('tour');
  $('btnPeruna').onclick = () => games.start('peruna');
  $('btnGiveUp').onclick = () => games.giveUp();
  $('chatBtn').onclick = () => openChat();
  if (coarse) $('touch').classList.remove('hidden');

  // ----- chat -----
  const me = { key: 'player', isPlayer: true, bubble: '', bubbleT: 0, pos: player.pos };
  const openChat = () => {
    input.enabled = false;
    ui.openChat((msg) => {
      me.bubble = msg; me.bubbleT = 5;
      ui.log(playerName || 'You', msg);
      const n = npcs.nearest(player.pos, 22);
      if (n) setTimeout(() => {
        const reply = /peruna/i.test(msg) ? 'Peruna? Last I saw he was headed toward the stadium.' : /tag/i.test(msg) ? 'Tag? Press T next to me if you dare.' : ui.randomReply();
        npcs.say(n, reply, 4.5); ui.log(n.name, reply);
      }, 900 + Math.random() * 900);
    });
    const restore = setInterval(() => { if (!ui.chatOpen) { input.enabled = mode === 'play'; clearInterval(restore); } }, 100);
  };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Escape') {
      if (!$('about').classList.contains('hidden')) return showAbout(false);
      if (passport.open) return passport.show(false);
      if (mode === 'play') pause(true); else if (mode === 'paused') pause(false);
    }
    if (e.code === 'Enter' && mode === 'play' && !ui.chatOpen) { e.preventDefault(); openChat(); }
  });

  // ----- bystanders react to the Iron Man suit -----
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  player.iron.onEvent = (type, info) => {
    if (type === 'online') ui.banner('Iron Man suit online', coarse ? 'JUMP to take off · IRON to land / suit down' : 'Space take off · W fly · Shift afterburner · V helmet view · I suit down');
    const lines = {
      suitup: ['Wait… is that a SUIT?', 'No way. NO WAY.', 'Somebody get a video of this!'],
      online: ['Iron Man goes to SMU?!', 'Best. Commute. Ever.', 'Is that… Tony Stark?'],
      land: ['Superhero landing!! 🔥', 'The three-point landing!', 'Ok that was SO cool.', 'Did you see that?!'],
      boom: ['WHAT was that boom?!', 'Did a jet just go over the Quad?'],
    }[type === 'land' && !info?.hero ? '' : type];
    if (!lines) return;
    const n = npcs.nearest(player.pos, type === 'boom' ? 120 : 30);
    if (n) setTimeout(() => { npcs.say(n, pick(lines), 3.5); ui.log(n.name, n.bubble); }, 350 + Math.random() * 500);
  };

  // ----- title camera -----
  const titleCam = (dt) => {
    const c = landmarks.dallasHallTop || new THREE.Vector3(0, 20, 0);
    const a = t * 0.04 + 0.4;
    const r = 150;
    camera.position.set(c.x + Math.sin(a) * r, 62, c.z + Math.cos(a) * r);
    camera.lookAt(c.x, 14, c.z);
    ui.setCaption(Math.sin(a) > 0.6 ? 'DALLAS HALL  ·  EST. 1915' : Math.cos(a) > 0 ? 'THE MAIN QUAD  ·  LOOKING NORTH' : 'THE HILLTOP  ·  UNIVERSITY PARK, TX');
    void dt;
  };
  const customizeCam = () => {
    const p = player.pos;
    camera.position.set(p.x + Math.sin(player.yaw) * 4.2 - Math.cos(player.yaw) * 1.6, p.y + 1.7, p.z + Math.cos(player.yaw) * 4.2 + Math.sin(player.yaw) * 1.6);
    camera.lookAt(p.x - Math.cos(player.yaw) * 0.8, p.y + 1.1, p.z + Math.sin(player.yaw) * 0.8);
  };

  // ----- loop -----
  let first = true, hudT = 0;
  const loop = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    if (mode === 'play') {
      if (input.hit('KeyX') && player.iron.active) ui.banner('Iron Man suit is on', 'Press I to take the armor off first');
      else if (input.hit('KeyX')) {
        const order = ['student', 'spidey', 'stealth'];
        const next = order[(order.indexOf(look.suit || 'student') + 1) % order.length];
        look = { ...look, suit: next };
        player.setLook(look);
        store.set('look', look);
        const label = next === 'spidey' ? 'Spider-Mustang Suit' : next === 'stealth' ? 'Stealth Suit' : 'SMU Student Outfit';
        ui.banner(label, next === 'student' ? 'Back in campus casuals' : 'Hold F or Right-Click to web-swing · G to web-zip');
      }
      player.noHeli = !!games.current;
      player.update(dt, input, camera);
      games.update(dt, t, input);
      passport.update(dt, player);
      if (input.hit('KeyL')) passport.show(!passport.open);
    } else if (mode === 'customize') {
      player.yaw += dt * 0.6;
      player.model.rotation.y = player.yaw;
      player.model.position.copy(player.pos);
      customizeCam();
    } else if (mode === 'title') titleCam(dt);
    if (mode !== 'paused') npcs.update(dt, player.pos, t, games);
    if (mode !== 'paused') traffic.update(dt, mode === 'title' ? camera.position : player.pos, sky.dallasHours(), sky.night, mode === 'play' ? player : null, camera);
    // in the helicopter, keep the sun's shadow box on the ground below rather than up in the air
    const focus = player.flying ? new THREE.Vector3(player.pos.x, world.groundHeight(player.pos.x, player.pos.z), player.pos.z) : player.pos;
    sky.update(dt, mode === 'play' || mode === 'customize' ? focus : (landmarks.dallasHallTop || player.pos), t);
    landmarks.update(t, sky.night);
    gameDay.update(dt, t, player, ui);
    lights.update(dt, t, mode === 'play' ? player : { pos: camera.position }, sky.night, ui, mode === 'play');
    landmarks.updateTreeLOD(camera.position);
    for (const m of world.wallMats) m.emissiveIntensity = sky.night * 1.1;
    me.bubbleT -= dt;
    me.name = playerName || 'You';

    if (mode === 'play' || mode === 'paused') {
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.25;
        ui.setArea(world.areaAt(player.pos.x, player.pos.z));
        ui.setClock(sky.clockText(), sky.weatherText());
        ui.setRideHint(player);
      }
      ui.updateAbilities(player, camera);
      ui.drawMinimap(player, npcs, [...games.markers(), ...passport.markers()], t);
      const people = npcs.list.filter((n) => n.model.visible).map((n) => ({ key: n.id, name: n.name, pos: n.pos, bubble: n.bubble, bubbleT: n.bubbleT, ref: n }));
      people.push(me);
      ui.updateLabels(camera, people, games);
    } else ui.updateLabels(camera, [], null);

    post.render(sky.night);
    input.endFrame();
    if (first) { first = false; ui.bootDone(); }
    requestAnimationFrame(loop);
  };
  loop();
  if (import.meta.env.DEV) window.__smu = { ...S, renderer, scene, camera, post }; // dev-only debugging handle
}

boot().catch((e) => {
  console.error(e);
  ui.bootProgress(1, 'Something went wrong loading the campus. Please reload the page.');
});
