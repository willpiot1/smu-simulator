// PS4 DualShock 4 (and any standard gamepad): plays the whole game from the couch, menus included.
// It never touches the keyboard, mouse or touch state. Each frame it fills input.pad, which Input merges in, and
// presses the same on-screen buttons a mouse would. Any key, click, tap or mouse move hands control straight back.
import { hands } from './lite.js';

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; return e; };
const shown = (id) => { const e = $(id); return !!e && !e.classList.contains('hidden'); };

// W3C standard mapping
const X = 0, O = 1, SQ = 2, TRI = 3, L1 = 4, R1 = 5, L2 = 6, R2 = 7, SHARE = 8, OPT = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15, TOUCHPAD = 17;
const ON = 0.35;
const YAW = 2.9, PITCH = 1.7; // look speed in radians per second at full tilt
const SONY = /054c|05c4|09cc|dualshock|dualsense|wireless controller|playstation|ps4/i;

// Raw DualShock 4 layouts, for browsers that hand the pad over without the standard mapping: raw button number -> ours
const RAW_HID = [SQ, X, O, TRI, L1, R1, L2, R2, SHARE, OPT, L3, R3, 16, TOUCHPAD]; // Mac and Windows
const RAW_LINUX = [X, O, TRI, SQ, L1, R1, L2, R2, SHARE, OPT, 16, L3, R3];

/** One pad as 18 button values and 4 stick axes in the standard order, or null if it isn't something we can use. */
export function readPad(gp) {
  if (!gp || !gp.connected || /motion sensor|touchpad/i.test(gp.id)) return null;
  const val = (b) => (b ? Math.max(b.value || 0, b.pressed ? 0.5 : 0) : 0), ax = (i) => gp.axes[i] || 0;
  const out = { id: gp.id, index: gp.index, sony: SONY.test(gp.id), b: new Array(18).fill(0), a: [ax(0), ax(1), ax(2), ax(3)] };
  if (gp.mapping === 'standard' || !out.sony) {
    if (gp.buttons.length < 10 || gp.axes.length < 4) return null;
    for (let i = 0; i < 18; i++) out.b[i] = val(gp.buttons[i]);
    return out;
  }
  const linux = gp.axes.length === 8, map = linux ? RAW_LINUX : RAW_HID;
  map.forEach((to, i) => { out.b[to] = val(gp.buttons[i]); });
  const pull = (b, i) => { if (out.b[b] && gp.axes.length > 5) out.b[b] = Math.max(0.05, (ax(i) + 1) / 2); }; // analog travel sits on an axis
  if (linux) {
    out.a = [ax(0), ax(1), ax(3), ax(4)]; pull(L2, 2); pull(R2, 5);
    out.b[LEFT] = +(ax(6) < -0.5); out.b[RIGHT] = +(ax(6) > 0.5); out.b[UP] = +(ax(7) < -0.5); out.b[DOWN] = +(ax(7) > 0.5);
  } else {
    if (gp.axes.length > 5) { out.a = [ax(0), ax(1), ax(2), ax(5)]; pull(L2, 3); pull(R2, 4); }
    [UP, DOWN, LEFT, RIGHT].forEach((to, i) => { out.b[to] = gp.buttons.length >= 18 ? val(gp.buttons[14 + i]) : 0; });
    const hat = gp.axes.length > 9 ? ax(9) : 0; // the D-pad as one dial: -1 up, clockwise to 1 up-left, beyond that let go
    if (hat && hat >= -1.01 && hat <= 1.01) {
      const d = Math.round((hat + 1) * 3.5);
      if (d === 7 || d < 2) out.b[UP] = 1; if (d > 0 && d < 4) out.b[RIGHT] = 1; if (d > 2 && d < 6) out.b[DOWN] = 1; if (d > 4) out.b[LEFT] = 1;
    }
  }
  return out;
}

/** Radial dead zone, rescaled so movement starts from nothing. */
function stick(x, y, dead) {
  const m = Math.hypot(x, y);
  if (m < dead) return { x: 0, y: 0, m: 0 };
  const n = Math.min(1, (m - dead) / (0.96 - dead));
  return { x: (x / m) * n, y: (y / m) * n, m: n };
}

const K = { x: '<kbd class="ps x">×</kbd>', o: '<kbd class="ps o">○</kbd>', s: '<kbd class="ps s">□</kbd>', t: '<kbd class="ps t">△</kbd>', move: '<kbd class="ps">✥</kbd>' };
const key = (t) => `<kbd class="ps">${t}</kbd>`;
const line = (...parts) => parts.map((p) => `<span>${p}</span>`).join('');
const BAR = {
  controller: line(`${K.move} Choose`, `${key('◂ ▸')} Adjust`, `${K.o} Done`),
  title: line(`${K.move} Choose`, `${K.x} Select`),
  customize: line(`${K.move} Choose`, `${K.x} Pick`, `${K.t} Shuffle`, `${K.o} Back`, `${key('OPTIONS')} Next`),
  world: line(`${K.move} Choose`, `${K.x} Pick`, `${K.o} Back`, `${key('OPTIONS')} Enter campus`),
  settings: line(`${K.move} Choose`, `${key('◂ ▸')} Change`, `${K.x} Select`, `${K.o} Resume`),
  passport: line(`${K.move} Choose`, `${K.x} Read or set waypoint`, `${K.o} Close`),
  about: line(`${K.move} Scroll`, `${K.o} Close`),
  menu: line(`${K.move} Choose`, `${K.x} Select`, `${K.o} Close`),
  sheet: line(`${K.move} Choose`, `${K.x} Select`, `${K.o} Close`),
  chat: line(`${K.o} Close chat`),
  map: line(`${key('L')} Pan`, `${key('L2')}${key('R2')} Zoom`, `${key('◂ ▸')} Landmarks`, `${K.x} Pick`, `${K.t} Find me`, `${K.o} Close`),
  mapPicked: line(`${K.x} Travel here`, `${K.s} Set waypoint`, `${key('◂ ▸')} Next landmark`, `${K.o} Back`),
};
const HELP = `<b>PS4 controller</b><br />Left stick: move · L3: sprint / turbo / afterburner · Right stick: look · R3: zoom<br />
  × jump, launch, climb · ○ web-zip, or descend when flying · □ bike, scooter, tag, land · △ change suit, or view when flying<br />
  R2: web-swing (hold), or throttle on wheels and in the air · L2: sprint, or brake<br />
  L1 / R1: walk, bike, e-scooter, helicopter<br />
  D-pad: ▴ map · ▾ passport · ◂ Iron Man suit · ▸ challenges and chat · OPTIONS: pause`;

// screens in the order they stack, with where the highlight starts, and what ○ and OPTIONS press
const MENUS = {
  controller: { root: 'padSetup', first: 'padDead', back: 'padDone', opt: 'padDone' },
  about: { root: 'about', first: 'btnAboutClose', back: 'btnAboutClose', opt: 'btnAboutClose' },
  passport: { root: 'passport', back: 'btnPassClose', opt: 'btnPassClose' },
  menu: { root: 'padMenu' },
  settings: { root: 'settings', first: 'btnResume', back: 'btnResume', opt: 'btnResume' },
  sheet: { root: 'sheet' },
  customize: { root: 'customize', first: 'btnCustomDone', back: 'btnCustomBack', opt: 'btnCustomDone', tri: 'btnShuffle' },
  world: { root: 'worldSetup', first: 'btnEnter', back: 'btnWorldBack', opt: 'btnEnter' },
  title: { root: 'titleMenu', first: 'btnPlay', opt: 'btnPlay' },
};
const NAMES = ['Mustang', 'Peruna', 'Pony', 'Hilltopper', 'Dallas', 'Boulevard'];

export class GamepadControl {
  /** game: { input, ui, player, games, bigmap, places, passport, mode(), pause(on), speak(text) } */
  constructor(game) {
    Object.assign(this, game);
    this.active = false; // the pad is what the player is holding right now
    this.index = null; // which pad
    this.prev = new Array(18).fill(0);
    this.blocked = new Set(); // still held from the last screen: ignored until let go
    this.ctx = null; this.sel = null; this.selI = 0;
    this.repeat = 0; this.dir = ''; this.neutral = true;
    this.sprint = false; this.trigger = ''; this.fast = 0;
    this.build();

    const give = (e) => this.setActive(false, e.type === 'keydown');
    addEventListener('keydown', give, true); addEventListener('pointerdown', give, true); addEventListener('wheel', give, { capture: true, passive: true });
    let far = 0, at = 0;
    addEventListener('pointermove', (e) => { // a nudge of the desk is not someone picking up the mouse
      if (!this.active || e.pointerType !== 'mouse') return;
      if (e.timeStamp - at > 400) far = 0;
      at = e.timeStamp; far += Math.abs(e.movementX) + Math.abs(e.movementY);
      if (far > 24) { far = 0; give(e); }
    }, true);
    // Some browsers fire this only after a button press, others never: update() also polls every frame.
    addEventListener('gamepadconnected', () => this.scan());
    addEventListener('gamepaddisconnected', () => this.scan());
  }

  build() {
    this.bar = el('div', { id: 'padBar', 'aria-hidden': 'true' });
    this.toastEl = el('div', { id: 'padToast', role: 'status' });
    this.menu = el('div', { id: 'padMenu', class: 'hidden', role: 'dialog', 'aria-label': 'Campus menu' });
    document.body.append(this.menu, this.bar, this.toastEl);
    $('bigmap').append(el('div', { id: 'bmCross', 'aria-hidden': 'true' }));
    $('settings').querySelector('.controls').after(el('div', { class: 'controls padControls' }, HELP));
    const dialog = $('padSetup');
    $('btnPadSetup').onclick = () => dialog.showModal();
    $('padDone').onclick = () => dialog.close();
    for (const id of ['padDead','padPitch','padSprint']) {
      const control = $(id);
      control.value = this.settings[id];
      control.oninput = control.onchange = () => {
        this.settings[id] = id === 'padDead' ? Number(control.value) : control.value;
        $('padDeadValue').textContent = this.settings.padDead + '%';
        this.savePad();
      };
    }
    $('padDeadValue').textContent = this.settings.padDead + '%';
    this.sens = $('setSens').closest('label').firstChild; this.sensText = this.sens.textContent;
  }

  // ---------- connection and hand-over ----------
  list() { try { return [...(navigator.getGamepads?.() || [])].map(readPad).filter(Boolean); } catch { return []; } }
  /** The pad in use: whichever is being touched, else the last one, else a Sony one, else any. */
  scan() {
    const pads = this.list();
    const busy = (p) => p.b.some((v) => v > ON) || Math.hypot(p.a[0], p.a[1]) > 0.35 || Math.hypot(p.a[2], p.a[3]) > 0.35;
    const last = pads.find((p) => p.index === this.index);
    const p = (last && busy(last) && last) || pads.find(busy) || last || pads.find((q) => q.sony) || pads[0] || null;
    if (p) p.busy = busy(p);
    if (p && this.index === null) {
      this.toast(`${p.sony ? 'PS4 Controller' : 'Controller'} Connected`);
      this.prev = p.b.slice(); this.hold(p.b); // the press that wakes the pad shouldn't also press PLAY
    } else if (!p && this.index !== null) {
      this.toast('Controller disconnected');
      const playing = this.active && this.context() === 'play';
      this.setActive(false);
      this.prev.fill(0); this.blocked.clear();
      if (playing) this.pause(true);
    }
    if (this.connected !== !!p) {
      this.connected = !!p;
      $('padLive').textContent = $('padStatus').textContent = p ? 'Connected' : 'Not connected';
      $('padPair').hidden = !!p;
    }
    this.index = p ? p.index : null;
    return p;
  }
  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => this.toastEl.classList.remove('on'), 3200);
  }
  setActive(on, typing = false) {
    if (!on && typing && shown('padMenu')) this.showMenu(false);
    if (on === this.active) return;
    this.active = hands.pad = on;
    document.body.classList.toggle('pad', on);
    this.sens.textContent = on ? 'Look sensitivity ' : this.sensText;
    if (!on) { this.release(); this.focus(null); this.sprint = false; this.trigger = ''; }
    if (this.mode() === 'play') this.ui.setRideHint(this.player);
  }
  release() { const p = this.input.pad; p.keys.clear(); p.web = false; p.stick.x = p.stick.y = 0; }
  hold(b) { b.forEach((v, i) => { if (v > ON) this.blocked.add(i); }); }

  context() {
    if ($('padSetup').open) return 'controller';
    if (this.ui.chatOpen) return 'chat';
    for (const k of ['about', 'passport', 'menu', 'settings', 'sheet']) if (shown(MENUS[k].root)) return k;
    if (this.bigmap.open) return 'map';
    for (const k of ['customize', 'world', 'title']) if (shown(MENUS[k].root)) return k;
    return this.mode() === 'play' ? 'play' : null;
  }

  // ---------- every frame, before the game reads its input ----------
  update(dt) {
    this.release();
    const p = this.scan();
    if (!p) return;
    const ctx = this.context();
    if (ctx !== this.ctx) this.enter(ctx);
    for (const i of this.blocked) if (p.b[i] < 0.2) this.blocked.delete(i);
    const was = this.prev, held = (i) => p.b[i] > ON && !this.blocked.has(i), hit = (i) => held(i) && was[i] <= ON;
    this.prev = p.b;
    if (p.busy && !this.active) {
      this.setActive(true);
      if (ctx !== 'play') { this.hold(p.b); this.neutral = false; } // first press only shows the highlight
    }
    if (p.b.some((v, i) => v > ON && was[i] <= ON)) dispatchEvent(new Event('padpress')); // lets sound start
    if (!this.active) return;
    const dead = this.settings.padDead / 100;
    const L = stick(p.a[0], p.a[1], dead), R = stick(p.a[2], p.a[3], dead);
    if (ctx === 'play') this.play(dt, p, L, R, held, hit);
    else if (ctx) this.screen(ctx, dt, p, L, R, held, hit);
  }
  enter(ctx) {
    this.zoomTime = 0;
    const from = this.ctx;
    this.ctx = ctx;
    this.hold(this.prev); this.neutral = false; this.dir = ''; this.sprint = false; this.trigger = '';
    if (ctx === 'map') this.startMap();
    if (from === 'controller' && ctx === 'settings') this.focus($('btnPadSetup'));
    else if (from === 'about' && this.under?.isConnected) this.focus(this.under); // back where you were
    else { this.under = ctx === 'about' ? this.sel : null; this.focus(null); }
    this.selI = 0;
    this.bar.innerHTML = BAR[ctx] || '';
  }

  // ---------- on campus ----------
  play(dt, p, L, R, held, hit) {
    const { input, player, ui, games } = this, pad = input.pad;
    const heli = player.heli.flying, iron = player.iron.active, air = heli || player.iron.flying, wheels = !air && !iron && player.riding;
    const tap = (c) => input.pressed.add(c);
    document.body.classList.toggle('padair', air); // up here □ lands, so don't offer it for tag

    // look: gentle near the centre for fine aim, fast at the edge, faster still once held there
    if (R.m) {
      this.fast = R.m > 0.92 ? Math.min(1, this.fast + dt * 2.2) : 0;
      const k = (0.22 + 0.78 * R.m * R.m) * (1 + this.fast * 0.5) * dt;
      input.dx += (R.x * YAW * k) / 0.0042; input.dy += (R.y * PITCH * k) / 0.003 * (this.settings.padPitch === 'invert' ? -1 : 1);
      input.lastLook = performance.now() / 1000;
    } else this.fast = 0;
    // Decide on release so recentering never also changes the zoom.
    if (held(R3)) {
      this.zoomTime += dt;
      if (this.zoomTime >= .32 && !air && !iron) {
        const d = player.yaw - player.camYaw, a = 1-Math.exp(-13*dt);
        player.camYaw += a*Math.atan2(Math.sin(d),Math.cos(d));
        player.camPitch += a*(.125-player.camPitch);
      }
    } else if (this.zoomTime) {
      if (this.zoomTime < .32 || air || iron) this.zoom(heli ? [player.heli, 24] : iron ? [player.iron, player.iron.flying ? 9 : 6.5] : [player, 4.65]);
      this.zoomTime = 0;
    }

    // triggers keep the job they had when pulled, so hopping off a bike mid-pull doesn't fire a web
    const r2 = held(R2) || (this.trigger && p.b[R2] > 0.06) ? p.b[R2] : 0, l2 = p.b[L2] > 0.06 && !this.blocked.has(L2) ? p.b[L2] : 0;
    if (!r2) this.trigger = '';
    else if (!this.trigger) {
      this.trigger = air || iron ? 'thrust' : wheels ? 'throttle' : player.noBike ? 'run' : 'web';
      if (iron && !player.iron.flying) tap('Space'); // on the ground in the armor: blast off
    }
    let sx = L.x, sy = L.y;
    if (this.trigger === 'web') pad.web = true;
    else if (this.trigger === 'run') pad.keys.add('ShiftLeft');
    else if (r2 && (air || wheels)) {
      sy = -Math.max(r2, -sy);
      if (heli && player.heli.altitude() < 4) pad.keys.add('Space'); // lift off without hunting for a button
    }
    if (l2) {
      if (wheels) sx = sy = 0; // brake
      else if (air) sy = r2 ? 0 : l2;
      else pad.keys.add('ShiftLeft');
    }
    pad.stick.x = sx; pad.stick.y = sy;
    if (this.settings.padSprint === 'hold') this.sprint = held(L3);
    else if (hit(L3)) this.sprint = !this.sprint;
    this.rest = L.m || r2 ? 0 : (this.rest || 0) + dt;
    if (this.rest > 0.08 && !held(L3)) this.sprint = false; // stopping ends the sprint
    if (this.sprint) pad.keys.add('ShiftLeft');

    if(player.world?.rotunda?.lift.controls){
      [LEFT,UP,DOWN,RIGHT].forEach((button,i)=>{if(hit(button))tap('Digit'+i);});
      if(hit(OPT))this.pause(true);
      return;
    }
    if (hit(X)) tap('Space');
    if (held(X)) pad.keys.add('Space');
    if (hit(O)) { if (shown('offer')) { $('offerNo').click(); this.blocked.add(O); } else if (!air && !iron) tap('KeyG'); }
    if (held(O) && air) pad.keys.add('KeyQ');
    if (hit(TRI)) tap(heli || iron ? 'KeyV' : 'KeyX');
    if (hit(SQ)) {
      if (heli) tap('KeyC');
      else if (iron) tap('KeyI');
      else if (shown('offer')) $('offerYes').click();
      else if (shown('prompt')) tap($('promptKey').textContent === 'E' ? 'KeyE' : 'KeyT');
      else tap('KeyE');
    }
    const step = hit(R1) - hit(L1);
    if (step) {
      const at = ['walk', 'bike', 'scooter', 'heli'].indexOf(player.travelMode);
      tap(`Digit${((Math.max(0, at) + step + 4) % 4) + 1}`);
    }
    if (hit(LEFT)) { if (heli) ui.banner('Land first', 'Press □ to set down, then suit up'); else tap('KeyI'); }
    if (hit(UP) || hit(TOUCHPAD)) this.bigmap.show(true, player);
    else if (hit(DOWN) || hit(SHARE)) this.passport.show(true);
    else if (hit(RIGHT)) this.showMenu(true);
    else if (hit(OPT)) this.pause(true);
    void games;
  }
  /** Step the camera out: close, normal, far, and round again. */
  zoom([who, base]) {
    const to = [0.6, 1, 2].map((f) => f * base).find((d) => d > who.camDist * 1.08) || base * 0.6;
    this.input.wheel += (to / who.camDist - 1) / 0.0012;
  }
  /** What the hint line above the travel bar says while the pad is in use. */
  rideHint(player) {
    const { heli, iron, web } = player, tag = shown('prompt'), j = (...a) => a.filter(Boolean).join(' · '), trav = `${key('L1')}${key('R1')} TRAVEL`;
    if (iron.active) {
      if (iron.state === 'suiting') return 'SUITING UP…';
      if (iron.state === 'unsuiting') return 'ARMOR DISENGAGING…';
      if (iron.flying) return iron.autoLand ? `LANDING… ${K.x} KEEP FLYING` : j(`${key('R2')} FLY`, `${key('L2')} BRAKE`, `${K.x}/${K.o} UP/DOWN`, `${key('L3')} AFTERBURNER`, `${K.t} HELMET VIEW`, `${K.s} LAND`);
      return j(`${key('R2')} TAKE OFF`, `${K.t} HELMET VIEW`, `${K.s} SUIT DOWN`);
    }
    if (heli.flying) return heli.landing ? `LANDING… ${K.x} KEEP FLYING` : j(`${key('R2')} FLY`, `${key('L2')} REVERSE`, `${K.x}/${K.o} UP/DOWN`, `${key('L3')} BOOST`, `${K.t} VIEW`, `${K.s} LAND`);
    if (player.noBike) return j('TAG', `${key('R2')} RUN`, `${K.x} JUMP`);
    if (web.active || web.zipping) return j(`${K.x} WEB-LAUNCH`, `${key('L2')} REEL BOOST`, `LET GO OF ${key('R2')} TO SOAR`);
    if (player.riding) return j(`${key('R2')} GO`, `${key('L2')} BRAKE`, `${key('L3')} TURBO`, `${K.x} HOP`, !tag && `${K.s} GET OFF`, trav);
    const near = !tag && player.scooters?.nearest(player.pos, 3.2);
    return j(near ? `${K.s} RIDE ${near.brand.name.toUpperCase()} SCOOTER` : `${key('R2')} WEB-SWING`, `${K.o} ZIP`, `${K.t} SUIT`, trav, `${key('D-PAD ▴')} MAP`, `${key('◂')} IRON MAN`, `${key('▸')} CHALLENGES`);
  }

  // ---------- campus menu (D-pad right): the things that otherwise need a mouse ----------
  showMenu(on) {
    const m = this.menu, { games, input } = this;
    m.classList.toggle('hidden', !on);
    input.enabled = !on && this.mode() === 'play';
    if (!on) return;
    m.innerHTML = '<h2>CAMPUS MENU</h2>';
    const add = (box, label, go) => { const b = el('button', { class: 'pill' }); b.textContent = label; b.onclick = () => { this.showMenu(false); go(); }; box.append(b); };
    const now = games.current, title = { coffee: 'Coffee Run', tour: 'Hilltop Tour', peruna: 'Find Peruna', tag: 'Tag' };
    if (now) {
      if (now.kind !== 'tag') add(m, `Restart ${title[now.kind]}`, () => games.start(now.kind));
      add(m, `Give up ${title[now.kind]}`, () => games.giveUp());
    } else for (const k of ['tour', 'peruna', 'coffee']) add(m, title[k], () => games.start(k));
    add(m, 'Campus Map', () => this.bigmap.show(true, this.player));
    add(m, 'Campus Passport', () => this.passport.show(true));
    m.append(el('div', { class: 'lbl' }, 'SAY SOMETHING'));
    const row = el('div', { class: 'row' }); m.append(row);
    for (const t of ['Pony up!', 'Seen Peruna?', 'Tag?']) add(row, t, () => this.speak(t));
    m.append(el('div', { class: 'lbl' }, 'GAME'));
    add(m, 'Pause & Settings', () => this.pause(true));
    m.onclick = null;
  }

  // ---------- menus ----------
  /** D-pad or left stick as single steps, repeating while held. */
  nav(dt, L, held) {
    let d = held(UP) ? 'up' : held(DOWN) ? 'down' : held(LEFT) ? 'left' : held(RIGHT) ? 'right' : '';
    if (!d && L.m > 0.5) d = Math.abs(L.y) >= Math.abs(L.x) ? (L.y < 0 ? 'up' : 'down') : L.x < 0 ? 'left' : 'right';
    if (!d) { this.neutral = true; this.dir = ''; return ''; }
    if (!this.neutral) return '';
    if (d !== this.dir) { this.dir = d; this.repeat = 0.38; return d; }
    if ((this.repeat -= dt) > 0) return '';
    this.repeat = 0.11;
    return d;
  }
  screen(ctx, dt, p, L, R, held, hit) {
    if (ctx === 'chat') { if (hit(O) || hit(OPT)) this.ui.closeChat(); return; }
    if (ctx === 'map') return this.map(dt, p, L, R, held, hit);
    const M = MENUS[ctx], root = $(M.root);
    const items = [...root.querySelectorAll('button, select, input')].filter((e) => !e.disabled && e.getClientRects().length);
    if (!items.includes(this.sel)) { // first look at this screen, or it was rebuilt by the last press
      const first = this.sel ? items[Math.min(this.selI, items.length - 1)] : M.first && $(M.first);
      this.focus(items.includes(first) ? first : items[0], ctx !== 'about');
    }
    if (!this.sel) return;
    this.mark();
    const d = this.nav(dt, L, held), body = root.querySelector('.setupBody') || root;
    if (R.m) body.scrollTop += R.y * 900 * dt;
    if (d) {
      if (ctx === 'about') root.scrollTop += d === 'down' ? 90 : d === 'up' ? -90 : 0;
      else if ((d === 'left' || d === 'right') && this.adjust(d === 'right' ? 1 : -1)) { /* changed a setting */ }
      else this.focus(this.neighbour(items, d));
    }
    this.selI = items.indexOf(this.sel);
    if (hit(X)) { if (!(this.sel.type !== 'range' && this.adjust(1))) this.sel.click(); }
    else if (hit(O)) { if (M.back) $(M.back).click(); else if (ctx === 'menu') this.showMenu(false); else if (ctx === 'sheet') root.click(); }
    else if (hit(OPT)) { if (M.opt) $(M.opt).click(); else if (ctx === 'menu') this.showMenu(false); else if (ctx === 'sheet') root.click(); }
    else if (hit(TRI) && M.tri) $(M.tri).click();
  }
  /** Lists, sliders and the name box change with left / right (or ×). Returns false for plain buttons. */
  adjust(by) {
    const e = this.sel;
    if (e.tagName === 'SELECT') {
      e.selectedIndex = (e.selectedIndex + by + e.length) % e.length;
      e.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (e.type === 'range') {
      if (by > 0) e.stepUp(); else e.stepDown();
      e.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (e.id === 'custName') { // no keyboard on the couch: pick a nickname, or go back to your own
      this.own ??= e.value;
      const all = [...new Set([this.own, ...NAMES])];
      e.value = all[(Math.max(0, all.indexOf(e.value)) + by + all.length) % all.length];
    } else return false;
    return true;
  }
  /** Menus read as lines of buttons: left / right along a line, up / down to the closest one on the next. */
  neighbour(items, d) {
    const lines = [], box = new Map(items.map((e) => [e, e.getBoundingClientRect()]));
    items.forEach((e) => {
      const r = box.get(e), l = lines[lines.length - 1], last = l && l[l.length - 1], q = last && box.get(last);
      if (q && last.parentElement === e.parentElement && Math.abs(r.top + r.height / 2 - q.top - q.height / 2) < Math.min(r.height, q.height) / 2) l.push(e); else lines.push([e]);
    });
    const li = lines.findIndex((l) => l.includes(this.sel)), l = lines[li], i = l.indexOf(this.sel);
    if (d === 'left' || d === 'right') return l[i + (d === 'right' ? 1 : -1)] || this.sel;
    const next = lines[(li + (d === 'down' ? 1 : -1) + lines.length) % lines.length], mid = (e) => box.get(e).left + box.get(e).width / 2, x = mid(this.sel);
    return next.reduce((a, b) => (Math.abs(mid(b) - x) < Math.abs(mid(a) - x) - 1 ? b : a));
  }
  focus(e, scroll = true) {
    this.marked?.classList.remove('padFocus');
    this.sel = e || null; this.marked = null;
    if (!e) return;
    this.mark();
    if (scroll) this.marked.scrollIntoView({ block: 'nearest' });
  }
  mark() {
    const e = this.sel, m = e.tagName === 'BUTTON' ? e : e.closest('label') || e;
    if (m === this.marked && m.classList.contains('padFocus')) return;
    this.marked = m; m.classList.add('padFocus');
  }

  // ---------- campus map: a crosshair in the middle, the map moves under it ----------
  startMap() {
    const { x, z } = this.player.pos;
    this.spots = this.places.list.filter((q) => q.kind === 'landmark' && q.campus && !/^Sculpture/.test(q.sub || ''))
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    this.spot = -1; this.picked = false;
  }
  map(dt, p, L, R, held, hit) {
    const m = this.bigmap, pick = (on) => { if (on !== this.picked) { this.picked = on; this.bar.innerHTML = on ? BAR.mapPicked : BAR.map; } };
    if (L.m) {
      const k = (620 * (0.35 + 0.65 * L.m) * dt) / m.view.s;
      m.view.x += L.x * k; m.view.z += L.y * k; m.fly = null; m.clampView(); pick(false);
    }
    const z = p.b[R2] * !this.blocked.has(R2) - p.b[L2] * !this.blocked.has(L2) - R.y;
    if (Math.abs(z) > 0.06) m.zoomAt(Math.exp(z * 1.7 * dt));
    const d = held(UP) || held(DOWN) || held(LEFT) || held(RIGHT) ? this.nav(dt, { m: 0 }, held) : this.nav(dt, { m: 0 }, () => false);
    if (d && this.spots.length) {
      const by = d === 'right' || d === 'down' ? 1 : -1;
      this.spot = this.spot < 0 ? (by > 0 ? 0 : this.spots.length - 1) : (this.spot + by + this.spots.length) % this.spots.length;
      m.select(this.spots[this.spot], true); pick(true);
    }
    if (hit(X)) { if (this.picked && m.sel) $('bmTravel').click(); else { m.clickAt(m.W / 2, m.H / 2); pick(true); } }
    else if (hit(SQ)) { if (!this.picked) m.clickAt(m.W / 2, m.H / 2); $('bmWaypoint').click(); }
    else if (hit(TRI)) { $('bmLocate').click(); pick(false); }
    else if (hit(O) && this.picked) { m.sel = null; $('bmCard').classList.add('hidden'); pick(false); }
    else if (hit(O) || hit(OPT) || hit(TOUCHPAD)) m.show(false);
  }
}
