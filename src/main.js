import { compactUnseen } from './staticBuffers.js';
import { reached, guide } from './indoorMap.js';
import { Directions } from './directions.js';
import { bakeGroundShade, footShadows } from './grounding.js';
import { touchUI } from './touch.js';
import { GamepadControl } from './gamepad.js';
import { LITE, RECOVERING, say, slim } from './lite.js';
import { campusSun } from './campusSun.js';
import { campusBatches, mobileView } from './visibility.js';
import { mergeStill } from './batch.js';
import { applyLamplight } from './nightlight.js';
import { terrainHeight } from './terrain.js';
import * as THREE from 'three';
import { World, loadWorldData } from './world.js';
import { Landmarks } from './landmarks.js';
import { wallNight, preloadSurfaces } from './pbr.js';
import { Sky, TIME_PRESETS, sunTimes, seasonDates } from './sky.js';
import { Player, Input } from './player.js';
import { Scooters } from './scooters.js';
import { NPCs } from './npcs.js';
import { Games } from './games.js';
import { UI, store } from './ui.js';
import { randomLook } from './characters.js';
import { Post } from './post.js';
import { Grass } from './grass.js';
import { GameDay, CelebrationOfLights, gameDaySeason, lightsSeason } from './events.js';
import { Passport } from './passport.js';
import { Traffic } from './traffic.js';
import { Places } from './places.js';
import { MapPaths } from './mapPaths.js';
import { campusInteriors } from './interiors/campusInteriors.js';

const $ = (id) => document.getElementById(id);
const ui = new UI();
const canvas = $('game');
// About / credits (works from the title screen and the pause menu)
const showAbout = (on) => $('about').classList.toggle('hidden', !on);
$('btnAbout').onclick = () => showAbout(true);
$('btnAbout2').onclick = () => showAbout(true);
$('btnAboutClose').onclick = () => showAbout(false);

// Bail out politely when WebGL 2 isn't available (old browsers, blocked GPUs)
const context = canvas.getContext('webgl2', {
  alpha: true, antialias: !RECOVERING, powerPreference: 'high-performance',
});
if (!context) {
  $('boot').remove();
  $('noWebGL').classList.remove('hidden');
  throw new Error('WebGL 2 unavailable');
}
const coarse0 = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas, context });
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
const settings = Object.assign({ gameDay: 'auto', lights: 'off', time: 'morning', wx: 'real', season: 'summer', shadows: !coarsePointer, names: false, padDead: 14, padPitch: 'normal', padSprint: 'toggle', sens: 1, quality: coarsePointer ? 'low' : 'high', traffic: 'real' }, store.get('settings', {}));
settings.time = { 8: 'morning', 13: 'noon', 18.6: 'golden', 21.5: 'night' }[settings.time] || settings.time; // older saves stored hours
const returning = !!store.get('look', null);
if (LITE) { settings.quality = 'low'; if (RECOVERING) settings.shadows = false; $('setQuality').closest('label').remove(); } // the other levels need more memory than a phone allows
let look = store.get('look', null) || randomLook();
let playerName = store.get('name', '');

async function boot() {
  ui.bootProgress(0.05, 'Loading the Hilltop…');
  const loading = loadWorldData((f) => ui.bootProgress(0.05 + f * 0.6, 'Downloading campus…'));
  preloadSurfaces();
  const data = await loading;
  ui.bootProgress(0.7, 'Raising Dallas Hall…');
  await frame();
  const world = new World(scene, data);
  await world.build(undefined, LITE ? frame : null);
  slim(world.root);
  if (world.cox) slim(world.cox.commons.room);
  ui.bootProgress(0.8, 'Planting live oaks…');
  await frame();
  const landmarks = new Landmarks(scene, world);
  landmarks.build();
  if (LITE) await frame();
  world.buildEntrances();
  landmarks.planting();

  ui.bootProgress(0.88, 'Waking up the students…');
  await frame();
  const sky = new Sky(scene, renderer);
  post = new Post(renderer, scene, camera, world.cox?.commons, world);
  const grass = RECOVERING ? null : new Grass(scene, world, landmarks);
  if (grass) post.water.hidden.push(grass.mesh);
  // Parked scooters, the sky shader and distant towers cannot contribute
  // to an enclosed view. Keep lights and the ridden model independent.
  const outside = new THREE.Group();
  scene.add(outside);
  outside.add(sky.dome, ...sky.skyline);
  const scooters = new Scooters(outside, world, landmarks);
  const npcs = new NPCs(scene, world, matchMedia('(pointer: coarse)').matches ? (RECOVERING ? 14 : 34) : 145, landmarks.benchSpots);
  const traffic = new Traffic(scene, world, { coarse: matchMedia('(pointer: coarse)').matches });
  ui.traffic = traffic;
  const player = new Player(scene, world, look, landmarks, scooters);
  player.ui = ui;
  // start on the open centre walk of the Main Quad, facing Dallas Hall up the hill
  player.teleport(-16, 168, Math.PI);
  const input = new Input(canvas);
  const games = new Games({ scene, world, landmarks, player, npcs, ui });
  ui.buildMinimap(world);
  ui.bootProgress(0.95, 'Finishing the quad…');
  if (LITE) await frame();
  const gameDay = new GameDay(scene, world, landmarks, npcs);
  const lights = new CelebrationOfLights(scene, world, landmarks, npcs);
  const passport = new Passport(world, landmarks, ui);
  const places = new Places(world);
  bakeGroundShade(world, landmarks);
  const paths = new MapPaths(world);
  world.releaseSurvey();
  mergeStill(landmarks.group, (t) => landmarks.update(t, 0));
  applyLamplight(scene, terrainHeight(-14, 34));
  slim(scene);
  ui.bootProgress(1, 'Pony up!');
  if (LITE) await frame();
  start({ world, landmarks, grass, scooters, outside, sky, npcs, player, input, games, gameDay, lights, passport, traffic, places, paths });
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
  // Verification only. Accumulate all render passes for a single gameplay frame.
  const observe = window.__smuVerifyFrame;
  if (observe) renderer.info.autoReset = false;
  const { world, landmarks, grass, sky, npcs, player, input, games, gameDay, lights, passport, traffic, places, paths } = S;
  const halls = campusInteriors(S, scene, ui, renderer, camera);
  let bigmap = {
    open:false,
    async show(on, student) {
      if (!on || this.loading) return;
      this.loading = true;
      try {
        const { BigMap } = await import('./bigmap.js');
        const map = new BigMap(world, places, paths);
        map.onTravel = this.onTravel;
        map.onWaypoint = this.onWaypoint;
        map.onToggle = this.onToggle;
        pad.bigmap = bigmap = map;
        if (mode === 'play') map.show(true, student);
      } catch (error) {
        console.error(error);
        ui.banner('Map unavailable', 'Check your connection and try again');
      } finally {
        this.loading = false;
      }
    }
  };
  const drawSun = !RECOVERING ? campusSun(world, landmarks) : null;
  const drawCampus = campusBatches(scene, world.bInfo);
  const personBounds = new THREE.Sphere(new THREE.Vector3(), 1.8);
  let mode = 'title'; // title | customize | world | play | paused
  let flowFrom = 'title'; // where the Character → World setup was opened from
  let t = 0;
  const clock = new THREE.Clock();
  const coarse = matchMedia('(pointer: coarse)').matches;

  // ----- settings -----
  const applySettings = () => {
    sky.timeMode = settings.time; sky.wxMode = settings.wx;
    landmarks.setSeason(seasonNow(settings.season));
    sky.seasonDate = seasonDates[settings.season];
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
  $('btnTitle').onclick = () => { halls.leave(); pause(false); player.iron.forceOff(player); player.leftIron(camera); games.current?.cancel(); games.current = null; ui.gameEnd(); goStep('title'); };

  // ----- title → Character → World → Enter campus -----
  const goStep = (step) => {
    $('titleMenu').classList.toggle('hidden', step !== 'title');
    $('titleCaption').classList.toggle('hidden', step !== 'title');
    $('customize').classList.toggle('hidden', step !== 'character');
    $('worldSetup').classList.toggle('hidden', step !== 'world');
    $('hud').classList.toggle('hidden', step !== 'play');
    if (step === 'title') { mode = 'title'; flowFrom = 'title'; input.enabled = false; }
    else if (step === 'character') { mode = 'customize'; if (coarse) player.yaw = 0.35; ui.buildCustomizer(look, playerName, onLook); }
    else if (step === 'world') { mode = 'world'; buildWorldSetup(); }
  };
  const onLook = (l) => { look = { ...l }; player.setLook(look); applyLamplight(player.model, terrainHeight(-14, 34)); store.set('look', look); };
  const saveName = () => { playerName = $('custName').value.trim().slice(0, 16); store.set('name', playerName); };
  const enterCampus = () => {
    const resumed = flowFrom === 'pause';
    mode = 'play'; goStep('play'); input.enabled = true; canvas.focus();
    if (coarse) player.yaw = player.camYaw;
    if (resumed) return;
    if (LITE) store.set('look', look);
    const hilltop = {
      '#fincher-east':['Fincher East Terrace',-.07],
      '#centennial':['Centennial Pavilion',.025],
      '#collins':['Collins Terrace',-.06],
      '#blanton':['Laura Lee Blanton Building',-.164],
      '#blanton-fountain':['Blanton Fountain',.11],
      '#engineering-garden':['Engineering Garden',.09],
      '#amphitheater':['Hillcrest Foundation Amphitheater',-.1],
      '#caruth':['Caruth Hall',-.12],
      '#east-walk':['Hughes-Trigg Bridge',.14],
      '#student-terrace':['Hughes-Trigg Terrace',.05],
      '#clements':['Clements Hall',-.12],
      '#shaddock':['Shaddock Hall',-.07],
      '#fondren-science':['Fondren Science',-.12],
      '#blanton-lobby':['Blanton Lobby',-.08],
      '#blanton-overlook':['Blanton Overlook',.08],
      '#blanton-110':['Blanton 110',.05],
      '#caruth-lobby':['Caruth Lobby',-.04],
      '#caruth-lounge':['Caruth Heritage Lounge',-.07],
      '#dig':['Deason Innovation Gym',.09],
      '#vester-hughes':['Vester Hughes Auditorium',.09],
      '#science-lobby':['Fondren Science Lobby',-.05],
      '#science-153':['Fondren Science 153',.13],
      '#science-152':['Fondren Science 152',.08],
      '#mccord':['McCord Auditorium',.04],
      '#dallas-ground':['Dallas Hall Ground Floor',.03],
      '#gallery':['Dallas Hall Upper Gallery',-.25],
      '#rotunda':['Dallas Hall Rotunda',-.255],
      '#dallas-hall':['Dallas Hall',-.156],
      '#quad':['Main Quad',.035],
      '#fountain':['Commons Fountain',-.025],
      '#flagpole':['The Flagpole',-.193],
      '#boulevard':['The Boulevard',.034],
    }[location.hash];
    if (hilltop) {
      const arrival = world.findNamed(hilltop[0])?.arrival;
      if (arrival) {
        player.teleport(...arrival);
        player.camPitch = hilltop[1];
        return;
      }
    }
    if (location.hash === '#rankin') {
      player.teleport(-530,-425,-1.91);
      player.camPitch = -.025;
      return;
    }
    if (location.hash === '#snider' || location.hash === '#hillcrest') {
      const snider=location.hash==='#snider';
      // A portrait screen crops the marquee head-on. Approach along the
      // sidewalk, leaving space above the lettering for the minimap.
      if (camera.aspect < 1) {
        if (snider) player.teleport(-304.38, -149.62, -2.24);
        else player.teleport(-208.13, -212.14, -2.69);
        player.camPitch = snider ? .014 : -.035;
      } else {
        const destination = snider ? 'Snider Plaza' : "Bubba's Cooks Country";
        player.teleport(...places.search(destination)[0].entry.arrival);
      }
      ui.banner(snider?'Snider Plaza':'Hillcrest Avenue','University Park · Explore the shops on foot');
      return;
    }
    if (location.hash === '#cox' && world.cox) {
      player.teleport(...places.search('Arnold Commons')[0].entry.arrival);
      ui.banner('SMU Cox School of Business', 'Overlook ahead · Study room and lower level to the left');
      return;
    }
    if (gameDay.active) ui.banner('It’s Game Day on the Hilltop!', 'Tailgate on the Boulevard, then catch Peruna’s touchdown run at Ford Stadium');
    else if (lights.active) ui.banner('Happy holidays from the Hilltop', 'The Celebration of Lights is on the Main Quad after dark' + say(' · L: Campus Passport', '', ' · D-pad ▾: Campus Passport'));
    else if (coarse) ui.banner('Welcome to the Hilltop', 'Drag to look around · Tap Walk to change rides');
  };
  $('btnPlay').onclick = () => { flowFrom = 'title'; goStep('character'); };
  $('btnQuick').classList.toggle('hidden', !returning && !LITE);
  if (LITE && !returning) $('btnQuick').textContent = 'FREE ROAM';
  $('btnQuick').onclick = () => { flowFrom = 'title'; enterCampus(); };
  $('btnShuffle').onclick = () => { onLook({ ...randomLook(), suit: look.suit || 'student' }); ui.buildCustomizer(look, $('custName').value, onLook); };
  $('btnCustomBack').onclick = () => { saveName(); if (flowFrom === 'pause') { goStep('play'); mode = 'play'; pause(true); } else goStep('title'); };
  $('btnCustomDone').onclick = () => { saveName(); goStep('world'); };
  // flying from the pause menu skipped the character step, so Back returns to the pause menu
  $('btnWorldBack').onclick = () => { if (flowFrom === 'pause' && (player.flying || player.iron.active)) { goStep('play'); mode = 'play'; pause(true); } else goStep('character'); };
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
    const st = sunTimes(sky.seasonDate);
    const live = sky.timeMode; sky.timeMode = 'real'; const now = sky.dallasHours(); sky.timeMode = live;
    chips('wsTime', [
      ['real', 'Live Dallas time', '#c8102e', fmtHours(now)],
      ['dawn', 'Dawn', '#f2a27a', fmtHours(TIME_PRESETS.dawn(st))],
      ['morning', 'Morning', '#f4d27a', fmtHours(TIME_PRESETS.morning(st))],
      ['noon', 'Noon', '#9fd0ff', fmtHours(TIME_PRESETS.noon(st))],
      ['afternoon', 'Afternoon', '#ffda9d', fmtHours(TIME_PRESETS.afternoon(st))],
      ['golden', 'Golden hour', '#f0a040', fmtHours(TIME_PRESETS.golden(st))],
      ['sunset', 'Sunset', '#ffb19e', fmtHours(TIME_PRESETS.sunset(st))],
      ['dusk', 'Dusk', '#9a78c8', fmtHours(TIME_PRESETS.dusk(st))],
      ['night', 'Night', '#2a3570', fmtHours(TIME_PRESETS.night(st))],
    ], 'time');
    chips('wsWx', [['real', 'Live'], ['clear', 'Clear'], ['cloudy', 'Overcast'], ['rain', 'Rain'], ['haze', 'Haze']], 'wx');
    chips('wsSeason', [['live', `Live · ${cap(seasonNow('live'))}`], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn'], ['winter', 'Winter']], 'season');
  };
  // ?shot renders the title fly-over without UI (used to make the social preview image)
  if (new URLSearchParams(location.search).has('shot')) for (const id of ['titleMenu', 'titleCaption', 'attrib']) $(id).style.visibility = 'hidden';

  // ----- full-screen map (M), waypoint and fast travel -----
  let waypoint = null;
  const directions = new Directions(world);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2, 2, 160, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffc53d', transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
  );
  beam.visible = false;
  scene.add(beam);
  const setWaypoint = (p) => {
    const arrival = p?.entry?.arrival;
    waypoint = p && { x: arrival?.[0] ?? p.x, z: arrival?.[1] ?? p.z, name: p.name, lower: p.entry?.lower, fincher: p.entry?.fincher };
    beam.visible = false;
  };
  bigmap.onToggle = (on) => { input.enabled = !on && mode === 'play'; if (on) player.iron.silence(); };
  bigmap.onWaypoint = (p) => { setWaypoint(p); bigmap.show(false); ui.banner('Waypoint set', `${p.name} · follow the gold route`); };
  bigmap.onTravel = (p) => {
    if (player.flying || player.iron.active) return 'Land and suit down first to fast-travel';
    if (games.current) return 'No fast travel during a challenge';
    if (p.entry?.site) {
      setWaypoint(null);
      bigmap.show(false);
      halls.enter(p.entry.site, p.entry.direct);
      return null;
    }
    halls.leave();
    const [x, z, facing, entryY] = p.entry?.arrival ?? places.freeSpot(p.x, p.z);
    const d = Math.hypot(p.x - x, p.z - z);
    player.teleport(x, z, facing ?? (d > 0.5 ? Math.atan2(p.x - x, p.z - z) : player.yaw),entryY);
    setWaypoint(null);
    hudT = passport.t = 0; // refresh both the location and passport on the first frame after travel
    bigmap.show(false);
    if (!p.pin) ui.areaTitle(p.name, p.sub || '', t);
    return null;
  };
  for (const b of document.querySelectorAll('#travelBar button')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (mode === 'play') input.pressed.add(b.dataset.code); });
  }
  const activities = $('activities');
  const showActivities = (open) => {
    activities.setAttribute('aria-expanded', String(open));
    activities.querySelector('span').textContent = open ? '−' : '+';
  };
  activities.onclick = () => showActivities(activities.getAttribute('aria-expanded') !== 'true');
  $('gamesPanel').addEventListener('click', () => showActivities(false));
  $('btnTour').onclick = () => games.start('tour');
  $('btnCoffee').onclick = () => games.start('coffee');
  $('btnPeruna').onclick = () => games.start('peruna');
  $('btnGiveUp').onclick = () => games.giveUp();
  $('chatBtn').onclick = () => openChat();

  // ----- chat -----
  const me = { key: 'player', isPlayer: true, bubble: '', bubbleT: 0, pos: player.pos };
  const speak = (msg) => {
    me.bubble = msg; me.bubbleT = 5;
    ui.log(playerName || 'You', msg);
    const n = npcs.nearest(player.pos, 22);
    if (n) setTimeout(() => {
      const reply = /peruna/i.test(msg) ? 'Peruna? Last I saw he was headed toward the stadium.' : /tag/i.test(msg) ? say('Tag? Press T next to me if you dare.', 'Tag? Press T next to me if you dare.', 'Tag? Press □ next to me if you dare.') : ui.randomReply();
      npcs.say(n, reply, 4.5); ui.log(n.name, reply);
    }, 900 + Math.random() * 900);
  };
  const openChat = () => {
    input.enabled = false;
    ui.openChat(speak);
    const restore = setInterval(() => { if (!ui.chatOpen) { input.enabled = mode === 'play'; clearInterval(restore); } }, 100);
  };
  if (coarse) ui.touch = touchUI({ ui, input, playing: () => mode === 'play', pause: () => pause(true), openMap: () => { if (mode === 'play') bigmap.show(true, player); }, openChat });
  const updateFeet = footShadows(scene, world, player, npcs);
  const pad = ui.pad = new GamepadControl({ settings, savePad: () => store.set('settings', settings), input, ui, player, games, bigmap, places, passport, mode: () => mode, pause, speak });
  addEventListener('keydown', (e) => {
    if ($('padSetup').open || e.target.tagName === 'INPUT') return;
    if (bigmap.open) {
      if (e.code === 'KeyM' || e.code === 'Escape') { e.preventDefault(); bigmap.show(false); }
      else if (e.key === '/' || e.code === 'KeyF') { e.preventDefault(); $('bmSearch').focus(); }
      return;
    }
    if (e.code === 'KeyM' && mode === 'play' && !ui.chatOpen && !passport.open) { bigmap.show(true, player); return; }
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
    if (type === 'online') ui.banner('Iron Man suit online', say('Space take off · W fly · Shift afterburner · V helmet view · I suit down', 'Tap Fly to take off', 'R2 take off and fly · L3 afterburner · △ helmet view · □ suit down'));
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
    // A slow arc above the quad keeps the portico in the right half of the menu.
    const a = .32 + Math.sin(t * .052) * .28;
    const r = 81 + 6 * Math.cos(t * .065);
    camera.position.set(c.x + Math.sin(a) * r, 19 + Math.sin(t * .07) * 4, c.z + Math.cos(a) * r);
    const shift = coarse && innerHeight > innerWidth ? 0 : Math.min(32, camera.aspect * 15);
    camera.lookAt(c.x - shift * Math.cos(a), 11, c.z + shift * Math.sin(a));
    ui.setCaption('DALLAS HALL    /    1915');
    void dt;
  };
  const camYaw0 = 0.35; // they start out facing it
  const customizeCam = () => {
    const p = player.pos;
    if (coarse && innerHeight > innerWidth) { // the panel covers the lower half: frame them in the upper one
      camera.position.set(p.x + Math.sin(camYaw0) * 5, p.y + 1.2, p.z + Math.cos(camYaw0) * 5);
      camera.lookAt(p.x, p.y - 0.5, p.z);
      return;
    }
    camera.position.set(p.x + Math.sin(player.yaw) * 4.2 - Math.cos(player.yaw) * 1.6, p.y + 1.7, p.z + Math.cos(player.yaw) * 4.2 + Math.sin(player.yaw) * 1.6);
    camera.lookAt(p.x - Math.cos(player.yaw) * 0.8, p.y + 1.1, p.z + Math.sin(player.yaw) * 0.8);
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
    if (!LITE) keepPace(); // Preserve the selected phone pixel ratio, including during startup.
    if (!onScreen) { clock.getDelta(); requestAnimationFrame(loop); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    pad.update(dt);
    if (mode === 'play') {
      if (input.hit('KeyX') && player.iron.active) ui.banner('Iron Man suit is on', say('Press I to take the armor off first', 'Switch to Walk first', 'Press □ to take the armor off first'));
      else if (input.hit('KeyX')) {
        const order = ['student', 'spidey', 'stealth'];
        const next = order[(order.indexOf(look.suit || 'student') + 1) % order.length];
        look = { ...look, suit: next };
        player.setLook(look);
        applyLamplight(player.model, terrainHeight(-14, 34));
        store.set('look', look);
        const label = next === 'spidey' ? 'Spider-Mustang Suit' : next === 'stealth' ? 'Stealth Suit' : 'SMU Student Outfit';
        ui.banner(label, next === 'student' ? 'Back in campus casuals' : say('Hold F or Right-Click to web-swing · G to web-zip', 'Hold Swing to web-swing', 'Hold R2 to web-swing · ○ to web-zip'));
      }
      player.noHeli = !!games.current;
      const atDoor = halls.update();
      player.update(dt, input, camera);
      if (!atDoor) games.update(dt, t, input);
      passport.update(dt, player);
      if (input.hit('KeyL')) passport.show(!passport.open);
    } else if (mode === 'customize') {
      player.yaw += dt * (coarse ? 0.35 : 0.6);
      player.model.rotation.y = player.yaw;
      player.model.position.copy(player.pos);
      customizeCam();
    } else if (mode === 'title' || (mode === 'world' && flowFrom === 'title')) titleCam(dt);
    else if (mode === 'world') {
      const p = player.pos, a = t * 0.06;
      camera.position.set(p.x + Math.sin(a) * 46, p.y + 26, p.z + Math.cos(a) * 46);
      camera.lookAt(p.x, p.y + 4, p.z);
    }
    if (world.interior) {
      // A separate render list keeps outdoor shadows, water, traffic and
      // vegetation out of both the CPU update and the GPU submission.
      const hall = world.interior;
      ui.touch?.indoors(true);
      ui.setArea(world.areaAt(player.pos.x, player.pos.z, player.pos.y), t);
      ui.updateTravel(player);
      ui.updateAbilities(player, camera);
      ui.updateLabels(camera, [], null);
      ui.drawMinimap(player, npcs, [], t, null, null);
      if (bigmap.open) bigmap.tick(dt, player, [], null, null);
      else renderer.render(hall.scene, camera);
      hudT = 0;
      input.endFrame();
      requestAnimationFrame(loop);
      return;
    }
    if (mode !== 'paused') npcs.update(dt, player.pos, t, games);
    // Three builds the render list before onBeforeRender. Pick the current
    // distance here too, including the first frame after fast travel.
    const frustum = mobileView(camera, renderer, post.quality);
    for (const n of npcs.list) {
      if (!n.model.visible) continue;
      personBounds.center.copy(n.model.position).y += .95;
      n.model.userData.mesh.visible = !frustum || frustum.intersectsSphere(personBounds);
      if (n.model.userData.mesh.visible) n.model.userData.selectDetail?.(camera, n.model.position);
    }
    if (mode !== 'paused') traffic.update(dt, mode === 'title' ? camera.position : player.pos, sky.dallasHours(), sky.night, mode === 'play' ? player : null, camera, frustum);
    // in the helicopter, keep the sun's shadow box on the ground below rather than up in the air
    const focus = player.flying ? new THREE.Vector3(player.pos.x, world.groundHeight(player.pos.x, player.pos.z), player.pos.z) : player.pos;
    const scenic = mode === 'title' || (mode === 'world' && flowFrom === 'title');
    if (observe) renderer.info.reset();
    sky.update(dt, scenic ? (landmarks.dallasHallTop || player.pos) : focus, t, camera);
    world.updateEntries(player.pos,camera.position,dt,sky);
    world.cox?.commons.update(player.pos,camera.position,dt,sky,frustum);
    world.rotunda?.update(player.pos,camera.position,sky,frustum,camera);
    world.science?.update(player.pos,camera,sky,frustum);
    world.eastRooms?.update(player.pos,sky,frustum,camera);
    S.outside.visible = world.root.visible;
    ui.touch?.indoors(!!world.walkHallAt(player.pos));
    grass?.update(camera.position, t, world.groundHeight(camera.position.x, camera.position.z));
    landmarks.group.visible=world.root.visible;
    if(!world.root.visible && grass) grass.mesh.visible=false;
    landmarks.update(t, sky.night);
    gameDay.update(dt, t, player, ui);
    lights.update(dt, t, mode === 'play' ? player : { pos: camera.position }, sky.night, ui, mode === 'play');
    traffic.scene.visible = world.root.visible;
    if (world.root.visible) {
      world.shops.update(camera.position,frustum);
      world.homes.update(camera.position,frustum);
      drawCampus(frustum, camera.position);
      landmarks.updateTreeLOD(camera.position, t, camera.fov, frustum);
    }
    landmarks.forest?.bake(renderer);
    drawSun?.(renderer, sky, camera);
    for (const m of world.wallMats) m.emissiveIntensity = sky.night * 1.1;
    wallNight.value = sky.night;
    me.bubbleT -= dt;
    me.name = playerName || 'You';

    if (mode === 'play' || mode === 'paused') {
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.25;
        ui.setArea(world.eastRooms?.area(player.pos) ?? world.science?.area(player.pos) ?? world.rotunda?.area(player.pos) ?? world.lower?.area(player.pos) ?? places.fincherArea(player.pos) ?? world.areaAt(player.pos.x, player.pos.z, player.pos.y), t, world.inCampus(player.pos.x, player.pos.z));
        if (reached(player.pos, waypoint)) { ui.banner('You made it', waypoint.name); setWaypoint(null); }
        ui.setClock(sky.clockText(), sky.weatherText());
        ui.setRideHint(player);
      }
      ui.updateAbilities(player, camera);
      ui.updateTravel(player);
      const pin = guide(world, player.pos, waypoint);
      const markers = [...games.markers(), ...passport.markers()];
      if (pin) markers.push({x:pin.x, z:pin.z, color:'#ffb400', r:5});
      const goal = games.current?.kind === 'coffee' ? guide(world, player.pos, markers[0]) : pin;
      const path = player.flying || player.iron.flying ? null : goal?.path ?? directions.route(player.pos, goal);
      beam.visible = !!pin && !pin.path;
      if (beam.visible && (beam.position.x!==pin.x || beam.position.z!==pin.z || !beam.position.y))
        beam.position.set(pin.x,world.groundHeight(pin.x,pin.z)+80,pin.z);
      const localMarkers = world.lower?.contains(player.pos.x,player.pos.y,player.pos.z)
        ? (goal ? [{x:goal.x,z:goal.z,color:'#ffb400',r:5}] : []) : markers;
      ui.drawMinimap(player, npcs, localMarkers, t, path, goal);
      if (bigmap.open) bigmap.tick(dt, player, markers, path, goal);
      if (beam.visible) beam.material.opacity = 0.4 + Math.sin(t * 2.5) * 0.12;
      const people = npcs.list.filter((n) => n.model.visible).map((n) => ({ key: n.id, name: n.name, pos: n.pos, bubble: n.bubble, bubbleT: n.bubbleT, ref: n }));
      people.push(me);
      ui.updateLabels(camera, people, games);
    } else ui.updateLabels(camera, [], null);

    npcs.clearSight(camera.position, player);
    updateFeet(camera.position, sky);
    if (!bigmap.open) {
      const started = observe ? performance.now() : 0;
      post.render(sky.night);
      if (mode === 'play') observe?.(renderer, player.pos, LITE, started);
    }
    input.endFrame();
    if (first) {
      first = false;
      compactUnseen(scene);
      ui.bootDone();
      if (import.meta.env.PROD && import.meta.env.MODE !== 'standalone' && LITE && 'serviceWorker' in navigator) {
        // Best effort only. Private mode or a full disk must never block play.
        navigator.serviceWorker.register('./phone-worker.js').catch(() => {});
      }
    }
    requestAnimationFrame(loop);
  };
  // The touch shortcut can be tapped before the module even arrives. Skip
  // compiling and rendering the cinematic camera when heading straight into play.
  if (LITE && $('bootRoam').disabled) enterCampus();
  $('bootRoam').onclick = enterCampus;
  loop();
  if (import.meta.env.DEV) window.__smu = { ...S, get bigmap() { return bigmap; }, pad, renderer, scene, camera, post, wallNight, THREE }; // dev-only debugging handle
}

boot().catch((e) => {
  console.error(e);
  ui.bootProgress(1, 'Something went wrong loading the campus. Please reload the page.');
});
