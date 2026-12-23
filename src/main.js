import { initAudio, pauseAudio, setVolume } from './audio.js';
import { Planner } from './planner.js';
import { period } from './week.js';
import { touchUI } from './touch.js';
import { LITE, RECOVERING, say, slim } from './lite.js';
import { mergeStill } from './batch.js';
import { applyLamplight } from './nightlight.js';
import { terrainHeight } from './terrain.js';
import * as THREE from 'three';
import { World, loadWorldData } from './world.js';
import { Landmarks } from './landmarks.js';
import { wallNight } from './pbr.js';
import { Sky, TIME_PRESETS, sunTimes } from './sky.js';
import { Player, Input } from './player.js';
import { Scooters } from './scooters.js';
import { NPCs } from './npcs.js';
import { Games } from './games.js';
import { UI, store } from './ui.js';
import { randomLook, animatePerson } from './characters.js';
import { Post } from './post.js';
import { Grass } from './grass.js';
import { GameDay, CelebrationOfLights, gameDaySeason, lightsSeason } from './events.js';
import { Passport } from './passport.js';
import { Traffic } from './traffic.js';
import { Places } from './places.js';
import { BigMap } from './bigmap.js';

const $ = (id) => document.getElementById(id);
const ui = new UI();
initAudio();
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
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !RECOVERING, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, RECOVERING ? 1 : coarse0 ? 1.5 : 2));
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  ui.banner('Graphics reset by the browser', 'Reload the page to keep playing');
});
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.AgXToneMapping; // gentler highlights and truer brick reds than ACES
renderer.toneMappingExposure = 1.3;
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
const settings = Object.assign({ volume: 0.7, gameDay: 'auto', lights: 'auto', time: 'real', wx: 'real', season: 'live', shadows: !coarsePointer, names: true, sens: 1, quality: coarsePointer ? 'low' : 'high', traffic: 'real' }, store.get('settings', {}));
settings.time = { 8: 'morning', 13: 'noon', 18.6: 'golden', 21.5: 'night' }[settings.time] || settings.time; // older saves stored hours
const returning = !!store.get('look', null);
if (LITE) { settings.quality = 'low'; if (RECOVERING) settings.shadows = false; $('setQuality').closest('label').remove(); } // the other levels need more memory than a phone allows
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
  slim(world.root);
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
  const grass = coarse0 ? null : new Grass(scene, world, landmarks);
  const scooters = new Scooters(scene, world, landmarks);
  const npcs = new NPCs(scene, world, matchMedia('(pointer: coarse)').matches ? (RECOVERING ? 14 : 34) : 100, landmarks.benchSpots);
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
  const places = new Places(world);
  const bigmap = new BigMap(world, places);
  const planner = new Planner({ scene, world, places, player, npcs, games, sky, lights, gameDay, ui });
  games.onWin = (kind) => planner.bonus(kind);
  passport.onStamp = () => planner.bonus('passport');
  mergeStill(landmarks.group, (t) => landmarks.update(t, 0));
  applyLamplight(scene, terrainHeight(-14, 34));
  slim(scene);
  start({ world, landmarks, grass, scooters, sky, npcs, player, input, games, gameDay, lights, passport, traffic, places, bigmap, planner });
}
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const cap = (w) => w[0].toUpperCase() + w.slice(1);
/** 'live' follows the month in Dallas; anything else is a fixed season. */
function seasonNow(s) {
  if (s !== 'live') return s;
  const m = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', month: 'numeric' }).format(new Date()));
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 9 ? 'summer' : m >= 10 && m <= 11 ? 'autumn' : 'winter';
}

function start(S) {
  const { world, landmarks, grass, sky, npcs, player, input, games, gameDay, lights, passport, traffic, places, bigmap, planner } = S;
  let mode = 'title'; // title | customize | world | play | paused
  let flowFrom = 'title'; // where the Character → World setup was opened from
  let t = 0;
  const clock = new THREE.Clock();
  const coarse = matchMedia('(pointer: coarse)').matches;

  const playing = () => mode === 'play' && input.enabled;
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotion = () => {
    const reduce = settings.reduceMotion ?? systemMotion.matches;
    document.body.classList.toggle('reduceMotion', reduce);
    $('setMotion').checked = reduce;
    player.reduceMotion = bigmap.reduceMotion = reduce;
  };
  systemMotion.addEventListener('change', applyMotion);
  $('setMotion').onchange = (e) => {
    settings.reduceMotion = e.target.checked;
    applyMotion();
    store.set('settings', settings);
  };
  applyMotion();
  const syncTime = () => {
    sky.timeMode = settings.time === 'planner' ? ['morning', 'noon', 'dusk'][period(planner.state)] : settings.time;
  };
  planner.onChange = syncTime;
  planner.canOpen = playing;
  planner.onMap = (spot) => { bigmap.show(true, player); bigmap.select(spot, true); };

  // ----- settings -----
  const applySettings = () => {
    setVolume(settings.volume);
    $('setVolume').value = settings.volume;
    syncTime(); sky.wxMode = settings.wx;
    landmarks.setSeason(seasonNow(settings.season));
    renderer.shadowMap.enabled = settings.shadows;
    sky.sun.castShadow = settings.shadows;
    ui.showNames = settings.names;
    post?.setQuality(settings.quality);
    grass?.setQuality(settings.quality);
    traffic.setQuality(settings.quality);
    traffic.setMode(settings.traffic);
    player.sens = settings.sens;
    $('setTime').value = settings.time; $('setWx').value = settings.wx; $('setShadows').checked = settings.shadows;
    $('setNames').checked = settings.names; $('setSens').value = settings.sens; if ($('setQuality')) $('setQuality').value = settings.quality;
    $('setSeason').value = settings.season;
    $('setGameDay').value = settings.gameDay; $('setLights').value = settings.lights; $('setTraffic').value = settings.traffic;
    gameDay.setActive(settings.gameDay === 'on' || (settings.gameDay === 'auto' && gameDaySeason()));
    lights.setActive(settings.lights === 'on' || (settings.lights === 'auto' && lightsSeason()));
    store.set('settings', settings);
  };
  applySettings();
  $('setVolume').oninput = (e) => {
    settings.volume = Number(e.target.value);
    setVolume(settings.volume);
    store.set('settings', settings);
  };
  $('setTime').onchange = (e) => { settings.time = e.target.value; applySettings(); };
  $('setWx').onchange = (e) => { settings.wx = e.target.value; applySettings(); };
  $('setShadows').onchange = (e) => { settings.shadows = e.target.checked; applySettings(); scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); };
  $('setSeason').onchange = (e) => { settings.season = e.target.value; applySettings(); };
  $('setNames').onchange = (e) => { settings.names = e.target.checked; applySettings(); };
  if ($('setQuality')) $('setQuality').onchange = (e) => { settings.quality = e.target.value; applySettings(); };
  $('setSens').oninput = (e) => { settings.sens = Number(e.target.value); applySettings(); };
  $('setGameDay').onchange = (e) => { settings.gameDay = e.target.value; applySettings(); };
  $('setLights').onchange = (e) => { settings.lights = e.target.value; applySettings(); };
  $('setTraffic').onchange = (e) => { settings.traffic = e.target.value; applySettings(); };
  const overlay = (on) => {
    input.enabled = !on && mode === 'play';
    $('hud').inert = on;
    pauseAudio(on && !planner.open);
    if (on) { player.iron.silence(); player.heli.audio(false); }
    else canvas.focus({ preventScroll: true });
  };
  passport.onToggle = planner.onToggle = bigmap.onToggle = overlay;
  ui.onChatClose = () => { input.enabled = mode === 'play'; pauseAudio(!input.enabled); };
  const pause = (on) => {
    if (on && mode !== 'play') return;
    mode = on ? 'paused' : 'play';
    $('settings').classList.toggle('hidden', !on);
    overlay(on);
  };
  $('btnSettings').onclick = () => pause(true);
  $('btnResume').onclick = () => pause(false);
  $('btnTitle').onclick = () => {
    pause(false);
    games.current?.cancel(); games.current = games.offer = null;
    ui.hideOffer(); ui.gameEnd(); ui.prompt(null);
    player.heli.flying = player.heli.landing = player.heli.mesh.visible = false;
    player.heli.rotor = 0;
    player.dismount();
    player.teleport(-16, 168, Math.PI);
    player.model.visible = true;
    player.leftIron(camera);
    setWaypoint(null);
    goStep('title');
  };

  // ----- title → Character → World → Enter campus -----
  let previewAngle = 0;
  const goStep = (step) => {
    $('titleMenu').classList.toggle('hidden', step !== 'title');
    $('titleCaption').classList.toggle('hidden', step !== 'title');
    $('customize').classList.toggle('hidden', step !== 'character');
    $('worldSetup').classList.toggle('hidden', step !== 'world');
    $('hud').classList.toggle('hidden', step !== 'play');
    if (step === 'title') { pauseAudio(true); mode = 'title'; flowFrom = 'title'; input.enabled = false; }
    else if (step === 'character') { mode = 'customize'; previewAngle = 0; ui.buildCustomizer(look, playerName, onLook); }
    else if (step === 'world') { mode = 'world'; buildWorldSetup(); }
  };
  const onLook = (l) => { look = { ...l }; player.setLook(look); store.set('look', look); };
  const saveName = () => { playerName = $('custName').value.trim().slice(0, 16); store.set('name', playerName); };
  const enterCampus = () => {
    const resumed = flowFrom === 'pause';
    mode = 'play'; goStep('play'); overlay(false);
    if (!resumed) player.yaw = player.camYaw;
    planner.refresh();
    store.set('look', look);
    $('btnQuick').classList.remove('hidden');
    if (resumed) return;
    if (gameDay.active) ui.banner('It’s Game Day on the Hilltop!', 'Tailgate on the Boulevard, then catch Peruna’s touchdown run at Ford Stadium');
    else if (lights.active) ui.banner('Happy holidays from the Hilltop', 'The Celebration of Lights is on the Main Quad after dark' + say(' · L: Campus Passport', ''));
    else ui.banner('Welcome to the Hilltop', coarse ? 'Move with your left thumb. Drag right to look. Tap the planner under the clock to meet classmates.' : 'WASD move · 1–4 travel · J student planner · M campus map');
  };
  $('btnPlay').onclick = () => { flowFrom = 'title'; goStep('character'); };
  $('btnQuick').classList.toggle('hidden', !returning);
  $('btnQuick').onclick = () => { flowFrom = 'title'; enterCampus(); };
  $('btnShuffle').onclick = () => { onLook({ ...randomLook(), suit: look.suit || 'student' }); ui.buildCustomizer(look, $('custName').value, onLook); };
  $('btnCustomBack').onclick = () => { saveName(); if (flowFrom === 'pause') { goStep('play'); mode = 'play'; pause(true); } else goStep('title'); };
  $('btnCustomDone').onclick = () => { saveName(); goStep('world'); };
  $('btnWorldBack').onclick = () => {
    if (flowFrom === 'pause' && (player.flying || player.iron.active)) { goStep('play'); mode = 'play'; pause(true); }
    else goStep('character');
  };
  $('btnEnter').onclick = () => enterCampus();
  $('btnEditChar').onclick = () => {
    $('settings').classList.add('hidden');
    flowFrom = 'pause';
    goStep(player.flying || player.iron.active ? 'world' : 'character'); // the model is hidden in the helicopter or the armor
  };
  goStep('title');

  // World step: pick a time of day, weather and season, and watch the campus change behind the panel
  const fmtHours = (h) => { h = ((h % 24) + 24) % 24; let hh = Math.floor(h); const mm = Math.floor((h - hh) * 60); const ap = hh >= 12 ? 'PM' : 'AM'; hh = hh % 12 || 12; return `${hh}:${String(mm).padStart(2, '0')} ${ap}`; };
  const chips = (id, items, key) => {
    const box = $(id);
    box.innerHTML = '';
    for (const [v, label, dot, small] of items) {
      const b = document.createElement('button');
      b.className = settings[key] === v ? 'sel' : '';
      if (dot) { const d = document.createElement('span'); d.className = 'dot'; d.style.background = dot; b.appendChild(d); }
      b.appendChild(document.createTextNode(label));
      if (small) { const s = document.createElement('small'); s.textContent = small; b.appendChild(s); }
      b.onclick = () => { settings[key] = v; applySettings(); buildWorldSetup(); };
      box.appendChild(b);
    }
  };
  const buildWorldSetup = () => {
    const st = sunTimes();
    const live = sky.timeMode; sky.timeMode = 'real'; const now = sky.dallasHours(); sky.timeMode = live;
    chips('wsTime', [
      ['planner', 'Follow planner', '#49c2bc'],
      ['real', 'Live Dallas time', '#c8102e', fmtHours(now)],
      ['dawn', 'Dawn', '#f2a27a', fmtHours(TIME_PRESETS.dawn(st))],
      ['morning', 'Morning', '#f4d27a', fmtHours(TIME_PRESETS.morning(st))],
      ['noon', 'Noon', '#9fd0ff', fmtHours(TIME_PRESETS.noon(st))],
      ['golden', 'Golden hour', '#f0a040', fmtHours(TIME_PRESETS.golden(st))],
      ['dusk', 'Dusk', '#9a78c8', fmtHours(TIME_PRESETS.dusk(st))],
      ['night', 'Night', '#2a3570', fmtHours(TIME_PRESETS.night(st))],
    ], 'time');
    chips('wsWx', [['real', 'Live'], ['clear', 'Clear'], ['cloudy', 'Overcast'], ['rain', 'Rain']], 'wx');
    chips('wsSeason', [['live', `Live · ${cap(seasonNow('live'))}`], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter']], 'season');
  };
  // ?shot renders the title fly-over without UI (used to make the social preview image)
  if (new URLSearchParams(location.search).has('shot')) for (const id of ['titleMenu', 'titleCaption', 'attrib']) $(id).style.visibility = 'hidden';

  // ----- full-screen map (M), waypoint and fast travel -----
  let waypoint = null;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2, 2, 160, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffc53d', transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
  );
  beam.visible = false;
  scene.add(beam);
  const setWaypoint = (p) => {
    waypoint = p && { x: p.x, z: p.z, name: p.name };
    beam.visible = !!p;
    if (p) beam.position.set(p.x, world.groundHeight(p.x, p.z) + 80, p.z);
  };
  bigmap.onWaypoint = (p) => { setWaypoint(p); bigmap.show(false); ui.banner('Waypoint set', `${p.name} · follow the gold beam`); };
  bigmap.onTravel = (p) => {
    if (player.flying || player.iron.active) return 'Land and suit down first to fast-travel';
    if (games.current) return 'No fast travel during a challenge';
    const [x, z] = p.meetup && !world.solidAt(p.x, p.y + 1, p.z + 2.4)
      ? [p.x, p.z + 2.4] : places.freeSpot(p.x, p.z);
    const d = Math.hypot(p.x - x, p.z - z);
    player.teleport(x, z, d > 0.5 ? Math.atan2(p.x - x, p.z - z) : player.yaw);
    setWaypoint(null);
    bigmap.show(false);
    if (p.meetup) { planner.refresh(); planner.show(); }
    else if (!p.pin) setTimeout(() => ui.areaTitle(p.name, p.sub || ''), 250);
    return null;
  };
  for (const b of document.querySelectorAll('#travelBar button')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (playing()) input.pressed.add(b.dataset.code); });
  }
  $('minimapWrap').onclick = () => { if (playing()) bigmap.show(true, player); };
  $('minimapWrap').onkeydown = (e) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault(); e.stopPropagation(); $('minimapWrap').click();
    }
  };
  $('prompt').onclick = () => { if (playing()) input.pressed.add('KeyT'); };
  $('btnTour').onclick = () => games.start('tour');
  $('btnPeruna').onclick = () => games.start('peruna');
  $('btnGiveUp').onclick = () => games.giveUp();
  $('chatBtn').onclick = () => openChat();

  // ----- chat -----
  const me = { key: 'player', isPlayer: true, bubble: '', bubbleT: 0, pos: player.pos };
  const openChat = () => {
    if (!playing()) return;
    input.enabled = false;
    pauseAudio(true);
    ui.openChat((msg) => {
      me.bubble = msg; me.bubbleT = 5;
      ui.log(playerName || 'You', msg);
      const n = npcs.nearest(player.pos, 22);
      if (n) setTimeout(() => {
        const reply = /peruna/i.test(msg) ? 'Peruna? Last I saw he was headed toward the stadium.' : /tag/i.test(msg) ? 'Tag? Press T next to me if you dare.' : ui.randomReply();
        npcs.say(n, reply, 4.5); ui.log(n.name, reply);
      }, 900 + Math.random() * 900);
    });
  };
  if (coarse) ui.touch = touchUI({ ui, input, playing, overlay, openPlanner: () => planner.show(), pause: () => pause(true), openMap: () => { if (mode === 'play') bigmap.show(true, player); }, openChat });
  addEventListener('keydown', (e) => {
    if ((e.target.tagName === 'INPUT' && e.code !== 'Escape') || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
    if (planner.open) { if (e.code === 'KeyJ') planner.close(); return; }
    if (ui.touch?.open) { if (e.code === 'Escape') ui.touch.close(); return; }
    if (passport.open) { if (e.code === 'Escape' || e.code === 'KeyL') passport.show(false); return; }
    if (bigmap.open) {
      if (e.code === 'KeyM' || e.code === 'Escape') { e.preventDefault(); bigmap.show(false); }
      else if (e.key === '/' || e.code === 'KeyF') { e.preventDefault(); $('bmSearch').focus(); }
      return;
    }
    if (e.target.tagName === 'SELECT' && e.code !== 'Escape') return;
    if (e.code === 'KeyJ' && playing()) { planner.show(); return; }
    if (e.code === 'KeyM' && playing()) { bigmap.show(true, player); return; }
    if (e.code === 'Escape') {
      if (!$('about').classList.contains('hidden')) return showAbout(false);
      if (mode === 'play') pause(true); else if (mode === 'paused') pause(false);
    }
    if (e.code === 'Enter' && e.target.tagName !== 'BUTTON' && playing()) { e.preventDefault(); openChat(); }
  });

  // ----- bystanders react to the Iron Man suit -----
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  player.iron.onEvent = (type, info) => {
    if (type === 'online') ui.banner('Iron Man suit online', coarse ? 'Tap Fly to take off' : 'Space take off · W fly · Shift afterburner · V helmet view · I suit down');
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
  const titleCam = () => {
    const c = landmarks.dallasHallTop || new THREE.Vector3(0, 20, 0);
    const portrait = camera.aspect < 1;
    const time = player.reduceMotion ? 0 : t;
    const a = 0.24 + Math.sin(time * 0.046) * 0.68;
    const r = (portrait ? 128 : 112) + 12 * Math.cos(time * 0.07);
    camera.position.set(c.x + Math.sin(a) * r, 48 + Math.cos(time * 0.09) * 7, c.z + Math.cos(a) * r);
    // Keep the dome clear of the desktop title at the left, centered between controls on phones.
    const offset = portrait || mode !== 'title' ? 0 : Math.min(46, 21 * camera.aspect);
    camera.lookAt(c.x - Math.cos(a) * offset, portrait ? 11 : 14, c.z + Math.sin(a) * offset);
    ui.setCaption(a > 0.55 ? 'DALLAS HALL  ·  EST. 1915' : 'THE MAIN QUAD  ·  LOOKING NORTH');
  };
  const customizeCam = () => {
    const p = player.pos;
    const portrait = camera.aspect < 1 || innerWidth <= 640;
    const a = 0.35;
    const d = portrait ? 4.7 : 3.8;
    camera.position.set(p.x + Math.sin(a) * d, p.y + 1.35, p.z + Math.cos(a) * d);
    const offset = portrait ? 0 : Math.min(1.6, camera.aspect * 0.85);
    camera.lookAt(p.x - Math.cos(a) * offset, p.y + (portrait ? -0.52 : 1.04), p.z + Math.sin(a) * offset);
  };

  // ----- loop -----
  let first = true, hudT = 0;
  // Embedded in a page and scrolled away: stop simulating and drawing until it is back in view.
  let onScreen = true;
  new IntersectionObserver((es) => { onScreen = es[es.length - 1].isIntersecting; }).observe(canvas);
  // If the machine cannot hold a smooth frame rate, trade sharpness for speed: first resolution, then post effects.
  const pace = { t: 0, n: 0, last: performance.now(), min: 1, warm: 0 };
  const keepPace = () => {
    const now = performance.now(), ms = now - pace.last; pace.last = now;
    if (ms > 400 || document.hidden || mode === 'paused' || bigmap.open) { pace.t = pace.n = 0; return; } // tab switch or stall, not load
    if ((pace.warm += ms) < 4000) return;
    pace.t += ms; pace.n++;
    if (pace.t < 2500) return;
    const avg = pace.t / pace.n, pr = renderer.getPixelRatio(); pace.t = pace.n = 0;
    if (avg < 24) return;
    if (pr > pace.min + 0.01) { renderer.setPixelRatio(Math.max(pace.min, pr * (avg > 40 ? 0.65 : 0.8))); renderer.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight); pace.warm = 2500; }
    else if (post.quality === 'high' && avg > 30) { post.setQuality('medium'); pace.warm = 2500; }
  };
  const loop = () => {
    keepPace();
    if (!onScreen) { clock.getDelta(); requestAnimationFrame(loop); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    // A map or planner covers the action. Keep the last campus frame and freeze challenge time.
    if (bigmap.open || planner.open || passport.open || ui.touch?.open) {
      if (bigmap.open) bigmap.tick(dt, player, [...games.markers(), ...passport.markers(), ...planner.markers(),
        ...(waypoint ? [{ ...waypoint, color: '#ffb400' }] : [])]);
      input.endFrame();
      requestAnimationFrame(loop);
      return;
    }
    t += dt;
    if (playing()) {
      if (input.hit('KeyX') && player.iron.active) ui.banner('Iron Man suit is on', say('Press I to take the armor off first', 'Switch to Walk first'));
      else if (input.hit('KeyX')) {
        const order = ['student', 'spidey', 'stealth'];
        const next = order[(order.indexOf(look.suit || 'student') + 1) % order.length];
        look = { ...look, suit: next };
        player.setLook(look);
        store.set('look', look);
        const label = next === 'spidey' ? 'Spider-Mustang Suit' : next === 'stealth' ? 'Stealth Suit' : 'SMU Student Outfit';
        ui.banner(label, next === 'student' ? 'Back in campus casuals' : say('Hold F or Right-Click to web-swing · G to web-zip', 'Hold Swing to web-swing'));
      }
      player.noHeli = !!games.current;
      player.update(dt, input, camera);
      games.update(dt, t, input);
      passport.update(dt, player);
      if (input.hit('KeyL')) passport.show(!passport.open);
    } else if (mode === 'customize') {
      if (!player.reduceMotion) previewAngle += dt * 0.45;
      player.model.rotation.y = 0.35 + previewAngle;
      player.model.userData.pose = 'walk';
      player.model.userData.riding = false;
      animatePerson(player.model, 0, dt);
      player.model.position.copy(player.pos);
      customizeCam();
    } else if (mode === 'title' || (mode === 'world' && flowFrom === 'title')) titleCam();
    else if (mode === 'world') {
      const p = player.pos, a = player.reduceMotion ? 0.35 : t * 0.06;
      camera.position.set(p.x + Math.sin(a) * 46, p.y + 26, p.z + Math.cos(a) * 46);
      camera.lookAt(p.x, p.y + 4, p.z);
    }
    const simulating = playing() || mode === 'title' || (mode === 'world' && flowFrom === 'title');
    if (simulating) npcs.update(dt, player.pos, t, games);
    planner.animate(t, mode === 'play', player.reduceMotion);
    if (simulating) traffic.update(dt, mode === 'title' ? camera.position : player.pos, sky.dallasHours(), sky.night, mode === 'play' ? player : null, camera);
    // in the helicopter, keep the sun's shadow box on the ground below rather than up in the air
    const focus = player.flying ? new THREE.Vector3(player.pos.x, world.groundHeight(player.pos.x, player.pos.z), player.pos.z) : player.pos;
    const scenic = mode === 'title' || (mode === 'world' && flowFrom === 'title');
    sky.update(dt, scenic ? (landmarks.dallasHallTop || player.pos) : focus, t, camera);
    grass?.update(camera.position, t, world.groundHeight(camera.position.x, camera.position.z));
    landmarks.update(t, sky.night);
    if (simulating) gameDay.update(dt, t, player, ui);
    if (simulating) lights.update(dt, t, playing() ? player : { pos: camera.position }, sky.night, ui, playing());
    landmarks.updateTreeLOD(camera.position, t);
    landmarks.forest?.bake(renderer);
    for (const m of world.wallMats) m.emissiveIntensity = sky.night * 1.1;
    wallNight.value = sky.night;
    me.bubbleT -= dt;
    me.name = playerName || 'You';

    if (mode === 'play' || mode === 'paused') {
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.25;
        ui.setArea(world.areaAt(player.pos.x, player.pos.z), t, world.inCampus(player.pos.x, player.pos.z));
        if (waypoint && Math.hypot(waypoint.x - player.pos.x, waypoint.z - player.pos.z) < 14) { ui.banner('You made it', waypoint.name); setWaypoint(null); }
        ui.setClock(sky.clockText(), sky.weatherText());
        ui.setRideHint(player);
        planner.refresh();
      }
      ui.updateAbilities(player, camera);
      ui.updateTravel(player);
      const markers = [...games.markers(), ...passport.markers(), ...planner.markers(), ...(waypoint ? [{ x: waypoint.x, z: waypoint.z, color: '#ffb400', r: 5 }] : [])];
      ui.drawMinimap(player, npcs, markers, t);
      if (beam.visible) beam.material.opacity = player.reduceMotion ? 0.4 : 0.4 + Math.sin(t * 2.5) * 0.12;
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
  if (import.meta.env.DEV) window.__smu = { ...S, renderer, scene, camera, post, wallNight, THREE }; // dev-only debugging handle
}

boot().catch((e) => {
  console.error(e);
  ui.bootProgress(1, 'Something went wrong loading the campus. Please reload the page.');
});
