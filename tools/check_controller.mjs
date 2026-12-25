// Plays the game in headless Chrome with a pretend PS4 DualShock 4: every menu, then walking, webs, wheels, flying, map and pause.
//   npm run check:controller                 (screenshots: add CHECK_SHOTS=/some/folder)
// Needs Google Chrome (CHROME=/path) and playwright-core (PLAYWRIGHT_CORE=/path/to/playwright-core if it isn't installed here).
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const lib = [process.env.PLAYWRIGHT_CORE, 'playwright-core', '/workspace/toy-opus-passes/_tools/node_modules/playwright-core'].find((p) => { try { return p && require.resolve(p); } catch { return false; } });
if (!lib) { console.error('playwright-core not found: npm install --no-save playwright-core, or set PLAYWRIGHT_CORE'); process.exit(2); }
const { chromium } = require(lib);
const chrome = [process.env.CHROME, '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
const SHOTS = process.env.CHECK_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let failed = 0, passed = 0;
const ok = (cond, what, info = '') => { cond ? passed++ : failed++; console.log(`${cond ? '  ok  ' : ' FAIL '} ${what}${cond || info === '' ? '' : `  (${JSON.stringify(info)})`}`); };

const server = await createServer({ root: new URL('..', import.meta.url).pathname, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const X = 0, O = 1, SQ = 2, TRI = 3, L1 = 4, R1 = 5, L2 = 6, R2 = 7, OPT = 9, L3 = 10, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;

async function open(options, connected = true) {
  const context = await browser.newContext(options), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(180000);
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // no network in the check: a calm answer for the live weather, nothing for the web font
  await page.route(/googleapis|gstatic/, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route(/open-meteo/, (r) => r.fulfill({ json: { current: { temperature_2m: 75, weather_code: 0, cloud_cover: 5, wind_speed_10m: 4, precipitation: 0 } } }));
  await page.addInitScript((on) => {
    if (!localStorage.getItem('smusim.settings')) localStorage.setItem('smusim.settings', JSON.stringify({ time: 'noon', wx: 'clear', season: 'summer', gameDay: 'off', lights: 'off', quality: 'low', shadows: false, traffic: 'light' }));
    const s = window.__ds4 = { on, b: new Array(18).fill(0), a: [0, 0, 0, 0] };
    navigator.getGamepads = () => (s.on ? [{
      id: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', mapping: 'standard', index: 0, connected: true, timestamp: performance.now(),
      buttons: s.b.map((v) => ({ value: v, pressed: v > 0.1, touched: v > 0 })), axes: s.a.slice(),
    }, null, null, null] : [null, null, null, null]);
    window.__n = 0; const tick = () => { window.__n++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }, connected);
  await page.goto(url);
  await page.waitForFunction(() => window.__smu && !document.getElementById('boot'), null, { timeout: 300000 });
  // software 3D takes seconds a frame: play the real game loop, but only draw when a picture is wanted
  await page.evaluate(() => { const { post } = window.__smu, draw = post.render.bind(post); window.__draw = false; post.render = (...a) => { if (window.__draw) { draw(...a); window.__drawn = true; } }; });
  const T = {
    page, errors, close: () => context.close(),
    frames: async (n = 2) => { const at = await page.evaluate(() => window.__n); await page.waitForFunction((k) => window.__n >= k, at + n); },
    get: (fn, a) => page.evaluate(fn, a),
    until: (fn, a, ms = 60000) => page.waitForFunction(fn, a, { timeout: ms }).then(() => true, () => false),
    btn: async (i, v = 1) => { await page.evaluate(([k, x]) => { window.__ds4.b[k] = x; }, [i, v]); await T.frames(2); },
    tap: async (i) => { await T.btn(i, 1); await T.btn(i, 0); },
    axes: async (...a) => { await page.evaluate((x) => { window.__ds4.a = x; }, a); await T.frames(2); },
    visible: (id) => page.evaluate((k) => !document.getElementById(k).classList.contains('hidden'), id),
    hi: () => page.evaluate(() => { const e = document.querySelector('.padFocus'); return e && (e.id || e.querySelector('select,input')?.id || e.textContent); }),
    shot: async (name) => {
      if (!SHOTS) return;
      await page.evaluate(() => { window.__drawn = false; window.__draw = true; });
      if (await T.visible('bigmap')) await T.frames(2); else await page.waitForFunction(() => window.__drawn);
      await page.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
      await page.evaluate(() => { window.__draw = false; });
    },
  };
  return T;
}

async function desktop() {
  console.log('\nTitle to campus');
  const T = await open({ viewport: { width: 960, height: 640 } });
  const { tap, btn, axes, get, until, frames, visible, hi } = T;
  ok(await get(() => document.getElementById('padToast').textContent) === 'PS4 Controller Connected', 'connecting shows a toast');
  ok(!(await get(() => document.body.classList.contains('pad'))), 'hints stay hidden until the pad is used');
  await tap(DOWN);
  ok(await hi() === 'btnPlay', 'first press shows the highlight on PLAY', await hi());
  await tap(DOWN); ok(await hi() === 'btnAbout', 'D-pad down moves it', await hi());
  await axes(0, -1, 0, 0); await axes(0, 0, 0, 0); ok(await hi() === 'btnPlay', 'left stick up moves it back', await hi());
  await tap(DOWN); await tap(X); ok(await visible('about'), '× opens About');
  await tap(O); ok(!(await visible('about')) && await hi() === 'btnAbout', '○ closes it, highlight where it was', await hi());
  await tap(UP); await tap(X); ok(await visible('customize') && await hi() === 'btnCustomDone', '× on PLAY opens Character, NEXT ready', await hi());
  await tap(UP); await tap(RIGHT);
  ok(await get(() => document.querySelector('.padFocus').closest('.cRow') !== null), 'up reaches the outfit rows');
  const shirt = () => get(() => localStorage.getItem('smusim.look'));
  await tap(LEFT); await tap(X); const a = await shirt(); await tap(RIGHT); await tap(X); ok(a !== await shirt(), '× picks outfits', a);
  await tap(TRI); ok(await shirt() !== a, '△ shuffles');
  await tap(O); ok(await visible('titleMenu'), '○ goes back to the title');
  await tap(OPT); await tap(OPT); ok(await visible('worldSetup'), 'OPTIONS steps forward to World');
  await tap(UP); await tap(X); ok(await get(() => document.querySelector('.padFocus')?.classList.contains('sel') && JSON.parse(localStorage.getItem('smusim.settings')).season !== 'live'), 'a season can be picked, highlight stays put');
  await tap(DOWN); await tap(RIGHT); ok(await hi() === 'btnEnter', 'highlight reaches ENTER CAMPUS', await hi());
  await btn(X, 1); ok(await visible('hud'), '× enters the campus');
  await frames(3); ok(await get(() => window.__smu.player.grounded), 'the same press does not also jump'); await btn(X, 0);
  ok((await get(() => document.getElementById('rideHint').textContent)).includes('WEB-SWING'), 'PlayStation hints on the HUD');

  console.log('\nOn foot');
  const P = () => get(() => { const p = window.__smu.player; return { x: p.pos.x, y: p.pos.y, z: p.pos.z, cam: p.camYaw, pitch: p.camPitch, dist: p.camDist, sp: Math.hypot(p.vel.x, p.vel.y), veh: p.travelMode }; });
  let s = await P();
  await axes(0.08, -0.08, 0.08, 0.08); await frames(6); let e = await P();
  ok(Math.hypot(e.x - s.x, e.z - s.z) < 0.02 && e.cam === s.cam && e.pitch === s.pitch, 'stick drift inside the dead zone does nothing');
  await axes(0, -0.5, 0, 0); await frames(14); e = await P(); const slow = e.sp;
  ok(Math.hypot(e.x - s.x, e.z - s.z) > 0.2, 'left stick walks', { s, e });
  await axes(0, -1, 0, 0); await frames(14); const walk = (await P()).sp; ok(walk > slow * 1.4, 'further is faster', { slow, walk });
  await tap(L3); await frames(12); const run = (await P()).sp; ok(run > walk * 1.4, 'L3 sprints', { walk, run });
  await axes(0, 0, 0, 0); await frames(10); await axes(0, -1, 0, 0); await frames(14); ok((await P()).sp < walk * 1.15, 'stopping ends the sprint');
  await btn(L2); await frames(12); ok((await P()).sp > walk * 1.4, 'L2 sprints while held'); await btn(L2, 0);
  await axes(0, 0, 0, 0); await frames(10);
  s = await P(); await axes(0, 0, 0.3, 0); await frames(8); const fine = Math.abs((await P()).cam - s.cam);
  await axes(0, 0, 0, 0); s = await P(); await axes(0, 0, 1, 0); await frames(8); const quick = (await P()).cam - s.cam;
  ok(fine > 0 && quick < 0 && -quick > fine * 5, 'right stick looks: fine near the centre, fast at the edge', { fine, quick });
  await axes(0, 0, 0, 0); s = await P(); await axes(0, 0, 0, -1); await frames(4); await axes(0, 0, 0, 0); ok((await P()).pitch < s.pitch, 'right stick up looks up');
  s = await P(); await tap(11); ok((await P()).dist !== s.dist, 'R3 zooms');
  s = await P(); await btn(11); await frames(50); await btn(11, 0);
  ok((await P()).dist === s.dist && await get(() => {
    const p = window.__smu.player;
    return Math.cos(p.yaw - p.camYaw) > .999 && Math.abs(p.camPitch - .125) < .01;
  }), 'holding R3 recentres the camera without zooming');
  await btn(X, 1); ok(await until(() => !window.__smu.player.grounded, null, 15000), '× jumps'); await btn(X, 0);
  await until(() => window.__smu.player.grounded);
  await btn(R2, 1); ok(await until(() => window.__smu.player.web.active, null, 20000), 'R2 swings a web (primary action)');
  await T.shot('desktop-swing');
  await btn(R2, 0); ok(await until(() => !window.__smu.player.web.active, null, 20000), 'letting go of R2 lets go of the web');
  await until(() => window.__smu.player.grounded);
  await tap(O); ok(await until(() => window.__smu.player.web.zipping || !window.__smu.player.grounded, null, 10000), '○ web-zips');
  await until(() => window.__smu.player.grounded && !window.__smu.player.web.zipping);
  const suit = () => get(() => JSON.parse(localStorage.getItem('smusim.look')).suit); const s0 = await suit(); await tap(TRI); ok(await suit() !== s0, '△ changes suit');

  console.log('\nPause');
  await tap(OPT); ok(await visible('settings') && await hi() === 'btnResume', 'OPTIONS pauses, RESUME ready', await hi());
  s = await P(); await axes(0, -1, 0, 0); await axes(0, 0, 0, 0); ok(await hi() !== 'btnResume' && (await P()).z === s.z, 'the stick moves the highlight, not the player', await hi());
  for (let i = 0; i < 24 && await hi() !== 'setTime'; i++) await tap(UP);
  const was = await get(() => document.getElementById('setTime').value); await tap(RIGHT);
  ok(await get((w) => document.getElementById('setTime').value !== w && JSON.parse(localStorage.getItem('smusim.settings')).time !== w, was), 'left / right change a setting'); await tap(LEFT);
  await T.shot('desktop-pause-settings');
  for (let i = 0; i < 22 && await hi() !== 'btnPadSetup'; i++) await tap(DOWN);
  await tap(X);
  ok(await get(() => document.getElementById('padSetup').open && document.getElementById('padLive').textContent === 'Connected'), 'DualShock setup opens with live connection status');
  await T.shot('desktop-controller');
  await tap(RIGHT); await tap(DOWN); await tap(RIGHT); await tap(DOWN); await tap(RIGHT);
  const saved = await get(() => JSON.parse(localStorage.getItem('smusim.settings')));
  ok(saved.padDead === 16 && saved.padPitch === 'invert' && saved.padSprint === 'hold', 'controller preferences persist', saved);
  await tap(O); ok(await hi() === 'btnPadSetup', '○ returns to pause from controller setup', await hi());
  await tap(O);
  // Start still so leftover momentum from the zip cannot mask stick drift.
  await get(() => window.__smu.player.teleport(-16, 168, Math.PI));
  await frames(8);
  s = await P(); await axes(0, -.15, 0, -1); await frames(6); await axes(0, 0, 0, 0); e = await P();
  ok(e.pitch > s.pitch && Math.hypot(e.x - s.x, e.z - s.z) < .02, 'inverted look and adjusted dead zone applied in game', {s,e});
  await axes(0,-1,0,0); await frames(15); await btn(L3); await frames(12);
  const heldSpeed = (await P()).sp;
  await btn(L3,0); await frames(16);
  ok(heldSpeed > (await P()).sp * 1.35, 'hold mode ends the sprint on L3 release');
  await axes(0,0,0,0); await frames(8);
  await tap(OPT); for (let i = 0; i < 22 && await hi() !== 'btnPadSetup'; i++) await tap(UP);
  await tap(X); await tap(LEFT); await tap(DOWN); await tap(LEFT); await tap(DOWN); await tap(LEFT); await tap(OPT);
  await tap(O); ok(!(await visible('settings')), '○ resumes');
  await tap(OPT); await tap(OPT); ok(!(await visible('settings')), 'OPTIONS resumes too');

  console.log('\nTravel');
  await get(() => window.__smu.player.teleport(-16, 168, Math.PI));
  await tap(R1); ok((await P()).veh === 'bike', 'R1 next: bike', await P());
  s = await P(); await btn(R2, 1); await frames(20); e = await P(); ok(e.sp > 4 && !(await get(() => window.__smu.player.web.active)), 'R2 is the throttle on wheels', e);
  await btn(L2, 1); await frames(20); ok((await P()).sp < e.sp * 0.3, 'L2 brakes'); await btn(L2, 0); await btn(R2, 0);
  await tap(R1); ok((await P()).veh === 'scooter', 'R1 next: e-scooter');
  await tap(L1); await tap(L1); ok((await P()).veh === 'walk', 'L1 goes back');
  await tap(L1); ok((await P()).veh === 'heli', 'L1 again: helicopter');
  await btn(R2, 1); ok(await until(() => window.__smu.player.heli.altitude() > 3, null, 120000), 'R2 lifts the helicopter off and flies');
  await get(() => { const { npcs, player } = window.__smu; npcs.list[0].pos.copy(player.pos); }); await frames(2);
  ok(await get(() => getComputedStyle(document.getElementById('prompt')).display === 'none'), 'no □ tag prompt while □ means land');
  await T.shot('desktop-heli'); await btn(R2, 0);
  await tap(OPT); await get(() => document.getElementById('btnEditChar').click()); await frames(2); await tap(O);
  ok(await visible('settings'), 'Back from World while flying returns to pause'); await tap(O);
  await tap(SQ);
  const flight = () => get(() => {
    const {player:{heli:h},pad} = window.__smu;
    const {x,y,z}=h.pos;
    return {mode:pad.context(),landing:h.landing,flying:h.flying,x,y,z,surface:h.surfaceBelow(x,z,y+.5)};
  });
  const descent = await flight();
  const landed = await until(() => !window.__smu.player.heli.flying, null, 180000);
  ok(landed, '□ lands', {descent,end:await flight()});
  await tap(LEFT); ok(await until(() => window.__smu.player.iron.state === 'ground', null, 120000), 'D-pad left suits up as Iron Man');
  await btn(R2, 1); ok(await until(() => window.__smu.player.iron.flying, null, 20000), 'R2 blasts off');
  await btn(L3, 1); ok(await until(() => window.__smu.player.iron.boosting, null, 20000), 'L3 lights the afterburner'); await btn(L3, 0); await btn(R2, 0);
  await tap(SQ); ok(await until(() => window.__smu.player.iron.state === 'ground', null, 240000), '□ lands the suit');
  await get(() => { const { npcs, player } = window.__smu; npcs.list[0].pos.copy(player.pos); });
  await frames(2);
  ok(!(await visible('prompt')), 'a student at touchdown cannot claim the dismount button');
  await tap(SQ); ok(await until(() => !window.__smu.player.iron.active, null, 120000), '□ takes it off');
  ok(await get(() => !window.__smu.games.current), 'exiting near a student does not start a challenge');

  console.log('\nMap, passport, challenges');
  await get(() => window.__smu.player.teleport(-16, 168, Math.PI));
  await tap(17); ok(await visible('bigmap'), 'touchpad click opens the map');
  await tap(17); ok(!(await visible('bigmap')), 'touchpad click closes the map');
  await tap(UP); ok(await visible('bigmap'), 'D-pad up opens the map');
  const V = () => get(() => ({ ...window.__smu.bigmap.view, sel: window.__smu.bigmap.sel?.name })); let v = await V();
  await axes(1, 0, 0, 0); await frames(6); await axes(0, 0, 0, 0); ok((await V()).x > v.x, 'left stick pans');
  v = await V(); await btn(R2, 1); await frames(5); await btn(R2, 0); ok((await V()).s > v.s, 'R2 zooms in');
  await tap(RIGHT); await tap(RIGHT); ok(!!(await V()).sel, 'D-pad steps through landmarks', await V()); await T.shot('desktop-map');
  s = await P(); await tap(X); e = await P(); ok(!(await visible('bigmap')) && Math.hypot(e.x - s.x, e.z - s.z) > 5, '× travels there', { s, e });
  await tap(DOWN); ok(await visible('passport'), 'D-pad down opens the passport'); await tap(RIGHT); await tap(O); ok(!(await visible('passport')), '○ closes it');
  await tap(RIGHT); ok(await visible('padMenu'), 'D-pad right opens the campus menu'); await T.shot('desktop-campus-menu');
  await tap(X); ok(await get(() => window.__smu.games.current?.kind) === 'tour', '× starts the Hilltop Tour');
  await get(() => { window.__smu.games.current.t = 99; });
  await tap(RIGHT); await tap(X); ok(await get(() => window.__smu.games.current?.t < 50), 'the tour can be restarted');
  await tap(RIGHT); await tap(DOWN); await tap(X); ok(await get(() => !window.__smu.games.current), 'and given up');
  // Walk the interior with the same left-stick input used outside.
  await get(()=>window.__smu.player.teleport(79,351,Math.PI/2));
  await tap(17);
  for(let i=0;i<8 && !(await V()).sel?.includes('Family Commons');i++) await tap(RIGHT);
  ok((await V()).sel?.includes('Family Commons'),'D-pad finds Cox Family Commons');
  await tap(X);
  ok(await get(()=>Math.abs(window.__smu.player.pos.x-89.8)<.35),'× travels inside Fincher');
  await axes(0,-1,0,0);
  const climbed=await until(()=>window.__smu.player.pos.x>105.62,null,60000);
  await axes(0,0,0,0);
  ok(climbed && await get(()=>Math.abs(window.__smu.player.pos.y+3.83)<.15),'left stick climbs to the overlook');
  await get(()=>window.__smu.player.teleport(94.55,336.8,Math.PI));
  await axes(0,-1,0,0);
  const down=await until(()=>window.__smu.player.pos.z<315.9,null,60000);
  await axes(0,0,0,0);
  ok(down && await get(()=>Math.abs(window.__smu.player.pos.y+15.216)<.12),'left stick descends into B level');
  await tap(17);
  for(let i=0;i<9 && !(await V()).sel?.includes('B02');i++)await tap(RIGHT);
  ok((await V()).sel?.includes('B02'),'D-pad selects Leadership Hall');
  await tap(X);
  ok(await get(()=>window.__smu.world.lower.area(window.__smu.player.pos)?.name.startsWith('B02')),'× arrives on the classroom floor');
  await axes(0,-1,0,0);
  const front=await until(()=>window.__smu.player.pos.z<297.4,null,60000);
  await axes(0,0,0,0);
  ok(front && await get(()=>window.__smu.player.pos.y< -16),'left stick reaches the front of the tiered classroom');
  // The map may have selected a market stall. Exercise both meanings of
  // square at explicit locations so the prompt cannot silently change.
  await get(() => {
    const { games, player } = window.__smu, cart = games.ctx.market[0];
    player.teleport(cart.x, cart.z, 0);
  });
  await frames(3);
  ok(await get(() => document.getElementById('promptText').textContent === 'Start Coffee Run'), 'cart offers Coffee Run');
  await tap(SQ);
  ok(await get(() => window.__smu.games.current?.kind) === 'coffee', '□ collects coffee at the cart');
  await get(() => window.__smu.games.giveUp());
  await get(() => window.__smu.player.teleport(-16, 168, Math.PI));
  await get(() => { const { npcs, player } = window.__smu, n = npcs.list[0]; n.pos.set(player.pos.x + 1, player.pos.y, player.pos.z + 1); });
  if (await until(() => !document.getElementById('prompt').classList.contains('hidden'), null, 8000)) { await tap(SQ); ok(await get(() => window.__smu.games.current?.kind) === 'tag', '□ challenges someone to tag'); await get(() => window.__smu.games.giveUp()); }
  else ok(false, 'a tag prompt appears next to someone');

  console.log('\nSharing with keyboard and mouse');
  await T.page.keyboard.press('ShiftRight'); ok(!(await get(() => document.body.classList.contains('pad'))), 'a key hides the hints');
  s = await P(); await T.page.keyboard.down('KeyW'); await frames(14); await T.page.keyboard.up('KeyW'); e = await P(); ok(Math.hypot(e.x - s.x, e.z - s.z) > 0.3, 'WASD still walks, with the pad resting');
  s = await P(); await T.page.mouse.move(480, 250); await T.page.mouse.down(); await T.page.mouse.move(560, 250, { steps: 4 }); await T.page.mouse.up(); await frames(2);
  ok(Math.abs((await P()).cam - s.cam) > 0.1, 'mouse drag still looks');
  await tap(L2); ok(await get(() => document.body.classList.contains('pad')), 'touching the pad brings them back');
  await get(() => { window.__ds4.on = false; }); await frames(3); ok(await visible('settings') && !(await get(() => document.body.classList.contains('pad'))), 'losing the controller pauses the game');
  await get(() => { window.__ds4.on = true; }); await frames(3); await tap(DOWN);
  for (let i = 0; i < 24 && await hi() !== 'btnTitle'; i++) await tap(await hi() === 'btnResume' ? RIGHT : DOWN);
  await tap(X); ok(await visible('titleMenu') && await hi() === 'btnPlay', 'TITLE SCREEN works, ready to play again', await hi());

  console.log('\nPads without the standard mapping');
  const raw = await get(async () => {
    const { readPad } = await import('/src/gamepad.js'), on = { value: 1, pressed: true }, off = { value: 0, pressed: false };
    const mk = (id, n, press, axes) => readPad({ id, index: 0, connected: true, mapping: '', buttons: Array.from({ length: n }, (_, i) => (press.includes(i) ? on : off)), axes });
    const mac = mk('54c-9cc-Wireless Controller', 14, [1, 7], [0.5, 0, -0.4, -1, 0, 0.7, 0, 0, 0, -1]), lin = mk('054c-09cc-Wireless Controller', 13, [0, 3], [0, 0.5, -1, 0.3, 0.6, -1, 1, 0]);
    return { mac: [mac.b[0], mac.b[7], mac.b[12], mac.a], lin: [lin.b[0], lin.b[2], lin.b[15], lin.a], other: mk('Some Mouse', 3, [], [0, 0]), motion: mk('Wireless Controller Motion Sensors', 0, [], [0, 0, 0, 0, 0, 0]) };
  });
  ok(raw.mac[0] === 1 && raw.mac[1] === 0.5 && raw.mac[2] === 1 && String(raw.mac[3]) === '0.5,0,-0.4,0.7', 'raw DualShock 4 on Mac / Windows', raw.mac);
  ok(raw.lin[0] === 1 && raw.lin[1] === 1 && raw.lin[2] === 1 && String(raw.lin[3]) === '0,0.5,0.3,0.6', 'raw DualShock 4 on Linux', raw.lin);
  ok(raw.other === null && raw.motion === null, 'other devices are ignored');
  ok(T.errors.length === 0, 'no console or page errors', T.errors);
  await T.close();
}

async function looks() {
  console.log('\nLayouts (screenshots)');
  for (const [name, o] of [['1440', { viewport: { width: 1440, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
    if (process.argv[3] && process.argv[3] !== name) continue;
    const T = await open(o), { tap } = T;
    // nothing the controller adds may leave the screen
    const inside = async (id, what) => ok(await T.get((k) => { const r = document.getElementById(k).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }, id), `${name}: ${what}`);
    const clear = async (id, what) => ok(await T.get((k) => { const a = document.getElementById(k).getBoundingClientRect(), b = document.getElementById('padBar').getBoundingClientRect(); return a.width > 0 && (a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right); }, id), `${name}: ${what}`);
    await tap(DOWN); await T.shot(`${name}-pad-title`); await inside('padBar', 'title hints fit');
    await tap(X); await tap(UP); await T.shot(`${name}-pad-character`); await inside('padBar', 'character hints fit'); await clear('btnCustomDone', 'hints clear of NEXT');
    await tap(OPT); await tap(UP); await T.shot(`${name}-pad-world`);
    await tap(OPT); await T.page.waitForTimeout(6000); await T.shot(`${name}-pad-play`); await inside('rideHint', 'HUD hints fit');
    await tap(OPT); await T.shot(`${name}-pad-pause`); await clear('btnResume', 'hints clear of RESUME'); await tap(OPT);
    await tap(UP); await tap(RIGHT); await T.frames(12); await T.shot(`${name}-pad-map`); await inside('padBar', 'map hints fit'); await clear('bmTravel', 'hints clear of TRAVEL HERE'); await tap(O); await tap(O);
    await tap(RIGHT); await T.shot(`${name}-pad-menu`); await tap(O);
    await tap(DOWN); await T.shot(`${name}-pad-passport`); await clear('btnPassClose', 'hints clear of CLOSE'); await tap(O);
    if (name === 'phone') {
      await T.page.touchscreen.tap(195, 500); await T.frames(2);
      ok(await T.get(() => !document.body.classList.contains('pad') && getComputedStyle(document.getElementById('tJump')).opacity === '1'), 'phone: a tap brings the thumb controls back');
      await T.shot('phone-after-tap');
    }
    ok(T.errors.length === 0, `${name}: no console or page errors`, T.errors);
    await T.close();
  }
}

try {
  const only = process.argv[2];
  if (only !== 'looks') await desktop();
  if (only !== 'play') await looks();
} catch (e) { failed++; console.error(e); } finally { await browser.close(); await server.close(); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
