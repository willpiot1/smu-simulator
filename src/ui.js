import * as THREE from 'three';
import { toPts } from './world.js';
import { LOOKS } from './characters.js';
import { REPLIES } from './npcs.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('smusim.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('smusim.' + k, JSON.stringify(v)); return true; } catch { return false; } },
};
export { store };

export class UI {
  constructor() {
    this.bubbleEls = new Map();
    this.tagEls = new Map();
    this.bannerT = null;
    this.showNames = true;
    this.chatOpen = false;
  }

  // ---------- boot ----------
  bootProgress(f, msg) { $('bootFill').style.width = `${Math.round(f * 100)}%`; if (msg) $('bootMsg').textContent = msg; }
  bootDone() { $('boot').classList.add('fade'); setTimeout(() => $('boot').remove(), 1400); }

  // ---------- title & customize ----------
  setCaption(t) { if (this.caption !== t) this.caption = $('titleCaption').textContent = t; }
  buildCustomizer(look, name, onChange) {
    const rows = $('customRows');
    rows.innerHTML = '';
    const defs = [
      ['SUIT', 'suit', 'opt'],
      ['SHIRT', 'shirt', 'color'], ['PANTS', 'pants', 'color'], ['SKIN', 'skin', 'color'], ['HAIR', 'hair', 'color'],
      ['HAIRSTYLE', 'hairStyle', 'opt'], ['HAT', 'hat', 'opt'], ['BACKPACK', 'backpack', 'bool'],
    ];
    for (const [label, key, kind] of defs) {
      const row = document.createElement('div');
      row.className = 'cRow';
      row.innerHTML = `<div class="lbl">${label}</div><div class="swatches"></div>`;
      const sw = row.querySelector('.swatches');
      const opts = kind === 'bool' ? [true, false] : LOOKS[key];
      for (const v of opts) {
        const b = document.createElement('button');
        if (kind === 'color') { b.className = 'sw'; b.style.background = v; }
        else { b.className = 'opt'; b.textContent = kind === 'bool' ? (v ? 'yes' : 'no') : v; }
        b.setAttribute('aria-label', label + ' ' + (b.textContent || v));
        b.setAttribute('aria-pressed', String(look[key] === v));
        if (look[key] === v) b.classList.add('sel');
        b.onclick = () => {
          look[key] = v;
          sw.querySelectorAll('.sel').forEach((e) => { e.classList.remove('sel'); e.setAttribute('aria-pressed', 'false'); });
          b.setAttribute('aria-pressed', 'true');
          b.classList.add('sel');
          onChange(look);
        };
        sw.appendChild(b);
      }
      rows.appendChild(row);
    }
    $('custName').value = name || '';
  }

  // ---------- HUD ----------
  setClock(time, wx) { $('clockTime').textContent = time; $('clockWx').textContent = wx; }
  setArea(a, now = performance.now() / 1000, inCampus = true) {
    if (a.name !== this._area || a.sub !== this._sub) { $('areaName').textContent = a.name; $('areaSub').textContent = a.sub; this._area = a.name; this._sub = a.sub; }
    // big fade-in title when you arrive somewhere that matters (after you've lingered a moment, and not again for a minute)
    const t = this._titleT ??= { cand: null, since: 0, seen: new Map(), campus: inCampus, campusSince: now };
    if (inCampus !== t.campus) { t.campus = inCampus; t.campusSince = now; t.campusPending = true; }
    let show = null;
    if (a.kind === 'place' && a.major) {
      if (a.name !== t.cand) { t.cand = a.name; t.since = now; } else if (now - t.since > 0.8) show = a;
    } else t.cand = null;
    if (!show && t.campusPending && now - t.campusSince > 1.5) {
      t.campusPending = false;
      show = inCampus ? { name: 'SMU Campus', sub: 'Southern Methodist University' } : { name: 'University Park', sub: 'Leaving the Hilltop' };
    }
    if (!show || !$('banner').classList.contains('hidden')) return;
    const last = t.seen.get(show.name);
    if (last !== undefined && now - last < 60) return;
    t.seen.set(show.name, now);
    if (show.name === t.cand) t.cand = '\u0000'; // don't re-check until we move on
    this.areaTitle(show.name, show.sub);
  }
  areaTitle(name, sub = '') {
    const el = $('areaTitle');
    el.querySelector('.atName').textContent = name;
    el.querySelector('.atSub').textContent = sub;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.titleTimeout);
    this.titleTimeout = setTimeout(() => el.classList.remove('show'), 4600);
  }
  /** Highlight the current mode on the 1–4 travel bar and show speed. */
  updateTravel(player) {
    const mode = player.travelMode;
    if (mode !== this._travel) {
      this._travel = mode;
      for (const b of document.querySelectorAll('#travelBar button')) b.classList.toggle('on', b.dataset.mode === mode);
      $('travelBar').classList.toggle('iron', mode === 'iron');
    }
    if (this.touch) {
      const r = player.heli.flying ? 'heli' : player.iron.flying ? 'fly' : mode;
      if (r !== this._ride) { this._ride = r; this.touch.ride(r); }
    }
    const mph = String(Math.round(player.speed * 2.237));
    const sp = $('travelSpeed').firstChild;
    if (sp.textContent !== mph) sp.textContent = mph;
  }
  setRideHint(player) {
    const el = $('rideHint');
    const iron = player.iron;
    if (iron?.active) {
      if (iron.state === 'suiting') el.innerHTML = 'SUITING UP…';
      else if (iron.state === 'unsuiting') el.innerHTML = 'ARMOR DISENGAGING…';
      else if (iron.state === 'flying') el.innerHTML = iron.autoLand ? 'LANDING… <kbd>I</kbd>/<kbd>SPACE</kbd> KEEP FLYING'
        : '<kbd>W</kbd> FLY · <kbd>A</kbd><kbd>D</kbd> TURN · <kbd>SPACE</kbd>/<kbd>Q</kbd> UP/DOWN · <kbd>SHIFT</kbd> AFTERBURNER · <kbd>V</kbd> HELMET VIEW · <kbd>I</kbd> LAND';
      else el.innerHTML = '<kbd>SPACE</kbd> TAKE OFF · <kbd>WASD</kbd> WALK · <kbd>V</kbd> HELMET VIEW · <kbd>I</kbd> SUIT DOWN';
      return;
    }
    if (player.flying) { el.innerHTML = '<kbd>W</kbd><kbd>S</kbd> FLY · <kbd>A</kbd><kbd>D</kbd> TURN · <kbd>SPACE</kbd>/<kbd>Q</kbd> UP/DOWN · <kbd>SHIFT</kbd> BOOST · <kbd>V</kbd> VIEW · <kbd>C</kbd> LAND'; return; }
    if (player.noBike) { el.innerHTML = 'NO VEHICLES OR WEBS DURING TAG'; return; }
    if (player.web.active || player.web.zipping) {
      el.innerHTML = '<kbd>SPACE</kbd> WEB-LAUNCH · <kbd>SHIFT</kbd> REEL BOOST · RELEASE TO SOAR';
      return;
    }
    if (player.vehicle === 'scooter') {
      el.innerHTML = `${(player.activeScooter ? player.activeScooter.brand.name : 'SMU').toUpperCase()} E-SCOOTER · <kbd>1</kbd> PARK · <kbd>SHIFT</kbd> TURBO · <kbd>F</kbd>/<kbd>R-CLICK</kbd> WEB-SWING`;
      return;
    }
    if (player.vehicle === 'bike') {
      el.innerHTML = '<kbd>1</kbd> HOP OFF BIKE · <kbd>SHIFT</kbd> PEDAL HARDER · <kbd>F</kbd>/<kbd>R-CLICK</kbd> WEB-SWING';
      return;
    }
    const nearSc = player.scooters?.nearest(player.pos, 3.2);
    if (nearSc) {
      el.innerHTML = `<kbd>E</kbd> RIDE ${nearSc.brand.name.toUpperCase()} SCOOTER · <kbd>F</kbd>/<kbd>R-CLICK</kbd> WEB-SWING · <kbd>G</kbd> ZIP`;
      return;
    }
    el.innerHTML = '<kbd>M</kbd> MAP · <kbd>F</kbd>/<kbd>R-CLICK</kbd> WEB-SWING · <kbd>G</kbd> ZIP · <kbd>X</kbd> SUIT · <kbd>I</kbd> IRON MAN';
  }
  updateAbilities(player, camera) {
    this.abilityText(player, camera);
    const pill = $('speedPill');
    if (this.touch && pill.textContent !== this._pill) this._pill = pill.textContent = pill.textContent.replace(/^(IRON MAN|SMU AIR ONE|WEB-SWING|WEB-ZIP|AIRBORNE) · /, '').replace(/ · AFTERBURNER$/, '').replace('MPH', 'mph').replace('FT', 'ft').replace(/[A-Z]{4,}.*/, (w) => w[0] + w.slice(1).toLowerCase()); // no room for the long form
  }
  abilityText(player, camera) {
    const ret = $('webReticle');
    const pill = $('speedPill');
    if (player.noBike) {
      ret.classList.add('hidden');
      pill.classList.add('hidden');
      return;
    }
    const r = player.web.reticleScreen(camera);
    if (r && r.x > 16 && r.x < innerWidth - 16 && r.y > 16 && r.y < innerHeight - 16 && (r.attached || r.real)) {
      ret.classList.remove('hidden');
      ret.style.left = r.x + 'px';
      ret.style.top = r.y + 'px';
      ret.classList.toggle('attached', r.attached);
      ret.classList.toggle('sky', !r.real);
    } else {
      ret.classList.add('hidden');
    }

    const mph = Math.round(player.speed * 2.237);
    const iron = player.iron;
    if (iron?.active) {
      ret.classList.add('hidden');
      pill.classList.remove('hidden', 'web', 'scooter');
      pill.classList.add('iron');
      const ft = Math.max(0, Math.round(iron.altitude() * 3.281));
      pill.textContent = iron.state === 'flying'
        ? `IRON MAN · ${mph} MPH · ${ft.toLocaleString('en-US')} FT${iron.boosting ? ' · AFTERBURNER' : iron.autoLand ? ' · LANDING' : ''}`
        : iron.state === 'suiting' ? 'IRON MAN · SUITING UP' : iron.state === 'unsuiting' ? 'IRON MAN · SUIT DOWN' : `IRON MAN · ARMOR ONLINE${mph > 1 ? ` · ${mph} MPH` : ''}`;
      return;
    }
    pill.classList.remove('iron');
    if (player.flying) {
      ret.classList.add('hidden');
      pill.classList.remove('hidden', 'web', 'scooter');
      pill.textContent = `SMU AIR ONE · ${mph} MPH · ${Math.max(0, Math.round(player.heli.altitude() * 3.281))} FT${player.heli.landing ? ' · LANDING' : ''}`;
      return;
    }
    if (player.web.active || player.web.zipping || player.web.airAcro) {
      pill.classList.remove('hidden', 'scooter');
      pill.classList.add('web');
      pill.textContent = `${player.web.zipping ? 'WEB-ZIP' : player.web.active ? 'WEB-SWING' : 'AIRBORNE'} · ${mph} MPH`;
    } else {
      pill.classList.add('hidden');
    }
  }
  prompt(key, text) {
    const el = $('prompt');
    if (!key) { el.classList.add('hidden'); return; }
    if ($('promptText').textContent !== text) { $('promptKey').textContent = key; $('promptText').textContent = text; }
    el.classList.remove('hidden');
  }
  banner(text, small = '') {
    const el = $('banner');
    el.textContent = text;
    if (small) { const detail = document.createElement('small'); detail.textContent = small; el.append(detail); }
    el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => el.classList.add('hidden'), 3200);
  }
  reward(text) {
    const el = $('reward');
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(this.rewardT);
    this.rewardT = setTimeout(() => el.classList.add('hidden'), 2600);
  }
  showOffer(text, yes, no) {
    $('offerText').textContent = text;
    $('offer').classList.remove('hidden');
    $('offerYes').onclick = () => { this.hideOffer(); yes(); };
    $('offerNo').onclick = () => { this.hideOffer(); no(); };
  }
  hideOffer() { $('offer').classList.add('hidden'); }
  gameStart(title, list, hint) {
    $('gamesPanel').classList.add('hidden');
    $('gameHud').classList.remove('hidden');
    $('gameTitle').textContent = title;
    $('gameHint').textContent = hint;
    this.gameList(list.map((t) => ({ text: t })));
  }
  gameEnd() { $('gamesPanel').classList.remove('hidden'); $('gameHud').classList.add('hidden'); }
  gameTimer(t) { if ($('gameTimer').textContent !== t) $('gameTimer').textContent = t; }
  gameHint(t) { if ($('gameHint').textContent !== t) $('gameHint').textContent = t; }
  gameList(items) {
    if (this.touch && items.length) { // the full list does not fit: say what is left
      const left = items.filter((i) => !i.done), n = left.find((i) => i.next) || left[0];
      if (n) this.gameHint(`${items.length - left.length}/${items.length} · ${n.text}`);
      return;
    }
    const ol = $('gameList');
    const html = items.map((i) => `<li class="${i.done ? 'done' : ''} ${i.next ? 'next' : ''}">${i.text}</li>`).join('');
    if (ol._html !== html) { ol.innerHTML = html; ol._html = html; }
  }

  // ---------- chat ----------
  log(who, text) {
    const div = document.createElement('div');
    div.className = 'msg';
    const b = document.createElement('b'); b.textContent = who + ': ';
    div.append(b, document.createTextNode(text));
    $('chatLog').appendChild(div);
    setTimeout(() => div.classList.add('expired'), 12000);
    while ($('chatLog').children.length > 30) $('chatLog').firstChild.remove();
  }
  openChat(onSend) {
    const inp = $('chatInput');
    this.chatOpen = true;
    inp.classList.remove('hidden');
    $('chatLog').classList.add('open');
    inp.value = '';
    inp.focus();
    inp.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const v = inp.value.trim(); this.closeChat(); if (v) onSend(v); }
      if (e.key === 'Escape') this.closeChat();
    };
    inp.onblur = () => { if (this.chatOpen) this.closeChat(); }; // the keyboard was put away
  }
  closeChat() {
    this.chatOpen = false;
    $('chatInput').classList.add('hidden');
    $('chatInput').blur();
    $('chatLog').classList.remove('open');
    this.onChatClose?.();
  }
  randomReply() { return REPLIES[Math.floor(Math.random() * REPLIES.length)]; }

  // ---------- bubbles & name tags ----------
  updateLabels(camera, people, games, me) {
    const W = innerWidth, H = innerHeight;
    const seenB = new Set(), seenT = new Set();
    const v = new THREE.Vector3();
    for (let i = 0; i <= people.length; i++) {
      const p = i < people.length ? people[i] : me;
      if (!p.isPlayer && !p.model.visible) continue;
      const key = p.id ?? p.key;
      const d = camera.position.distanceTo(p.pos);
      if (d > 60) continue;
      v.set(p.pos.x, p.pos.y + 2.05, p.pos.z).project(camera);
      if (v.z > 1) continue;
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      if (x < -100 || x > W + 100 || y < -100 || y > H + 100) continue;
      if (p.bubbleT > 0 && d < 45) {
        let el = this.bubbleEls.get(key);
        if (!el) { el = document.createElement('div'); el.className = 'bubble'; $('bubbles').appendChild(el); this.bubbleEls.set(key, el); }
        if (el._t !== p.bubble) { el.innerHTML = ''; const s = document.createElement('span'); s.className = 'who'; s.textContent = p.name; el.append(s, document.createTextNode(p.bubble)); el._t = p.bubble; }
        el.style.left = x + 'px'; el.style.top = (y - 14) + 'px';
        seenB.add(key);
      } else if (this.showNames && d < 28 && !p.isPlayer) {
        let el = this.tagEls.get(key);
        if (!el) { el = document.createElement('div'); el.className = 'tag'; $('bubbles').appendChild(el); this.tagEls.set(key, el); }
        if (el.textContent !== p.name) el.textContent = p.name;
        el.classList.toggle('it', !!games?.isIt?.(p));
        el.style.left = x + 'px'; el.style.top = y + 'px';
        el.style.opacity = String(Math.min(1, (28 - d) / 8));
        seenT.add(key);
      }
    }
    for (const [k, el] of this.bubbleEls) if (!seenB.has(k)) { el.remove(); this.bubbleEls.delete(k); }
    for (const [k, el] of this.tagEls) if (!seenT.has(k)) { el.remove(); this.tagEls.delete(k); }
  }

  // ---------- minimap ----------
  buildMinimap(world) {
    const b = world.data.bounds;
    const S = 1; // px per meter
    const ox = b[0] - 50, oz = b[1] - 50;
    const W = Math.ceil((b[2] - b[0] + 100) * S), H = Math.ceil((b[3] - b[1] + 100) * S);
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#a3b67b'; g.fillRect(0, 0, W, H);
    const poly = (pts) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, (x - ox) * S, (z - oz) * S)); g.closePath(); };
    if (world.campus) { g.fillStyle = '#8fbd63'; poly(world.campus); g.fill(); }
    const fills = { grass: '#86b75a', pitch: '#6fae4a', parking: '#a7a7a3', plaza: '#e6dcc8', water: '#59a7d8', stadium: '#9d8f7a' };
    for (const a of world.data.areas) { if (!fills[a.t]) continue; g.fillStyle = fills[a.t]; poly(toPts(a.p)); g.fill(); }
    g.lineCap = g.lineJoin = 'round';
    for (const pass of ['road', 'foot']) {
      for (const r of world.data.roads) {
        if (r.t !== pass) continue;
        g.strokeStyle = pass === 'road' ? '#f7f3ea' : '#e9e1cf';
        g.lineWidth = Math.max(pass === 'road' ? 3 : 1.4, r.w * S * (pass === 'road' ? 0.8 : 0.6));
        g.beginPath();
        const p = toPts(r.p);
        p.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, (x - ox) * S, (z - oz) * S));
        g.stroke();
      }
    }
    for (const bd of world.data.buildings) {
      const pts = toPts(bd.p);
      const campus = bd.k === 'campus' || (bd.n && world.inCampus(pts[0][0], pts[0][1]) && bd.k !== 'house');
      g.fillStyle = bd.k === 'stadium' ? 'rgba(0,0,0,0)' : campus ? '#c0674c' : '#d4cbbb';
      poly(pts); g.fill();
      g.strokeStyle = campus ? '#8f4433' : '#b3ab9c'; g.lineWidth = 0.6; g.stroke();
    }
    this.map = { canvas: c, ox, oz, S };
    this.mctx = $('minimap').getContext('2d');
  }
  drawMinimap(player, npcs, markers, t) {
    const m = this.map, g = this.mctx;
    if (!m) return;
    const W = 340, Z = 1.15; // canvas px per meter on screen
    g.save();
    g.clearRect(0, 0, W, W);
    g.beginPath(); g.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#a3b67b'; g.fillRect(0, 0, W, W);
    g.translate(W / 2, W / 2);
    g.rotate(player.camYaw - Math.PI);
    g.scale(Z, Z);
    g.translate(-player.pos.x, -player.pos.z);
    g.imageSmoothingEnabled = true;
    g.drawImage(m.canvas, m.ox, m.oz, m.canvas.width / m.S, m.canvas.height / m.S);
    // Parked E-Scooters
    if (player.scooters) {
      g.fillStyle = '#32e86c'; g.strokeStyle = '#0d2916'; g.lineWidth = 0.8 / Z;
      for (const sc of player.scooters.list) {
        if (sc.ridden) continue;
        if (Math.abs(sc.pos.x - player.pos.x) > 170 || Math.abs(sc.pos.z - player.pos.z) > 170) continue;
        g.beginPath(); g.arc(sc.pos.x, sc.pos.z, 2.2, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    }
    // Cars
    if (this.traffic) {
      g.fillStyle = 'rgba(250,250,252,0.9)'; g.strokeStyle = 'rgba(30,30,40,0.7)'; g.lineWidth = 0.6 / Z;
      for (const c of this.traffic.cars) {
        if (Math.abs(c.x - player.pos.x) > 170 || Math.abs(c.z - player.pos.z) > 170) continue;
        g.beginPath(); g.arc(c.x, c.z, 1.9, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    }
    // NPC dots
    g.fillStyle = 'rgba(40,40,60,0.55)';
    for (const n of npcs.list) {
      if (n.mode === 'hidden') continue;
      if (Math.abs(n.pos.x - player.pos.x) > 170 || Math.abs(n.pos.z - player.pos.z) > 170) continue;
      g.beginPath(); g.arc(n.pos.x, n.pos.z, 1.6, 0, Math.PI * 2); g.fill();
    }
    for (const mk of markers) {
      g.fillStyle = mk.color; g.strokeStyle = '#fff'; g.lineWidth = 1.4 / Z;
      if (mk.area) {
        g.globalAlpha = 0.25 + Math.sin(t * 3) * 0.08;
        g.beginPath(); g.arc(mk.x, mk.z, mk.r, 0, Math.PI * 2); g.fill();
        g.globalAlpha = 1;
        continue;
      }
      // clamp to edge so off-map targets still show direction
      const dx = mk.x - player.pos.x, dz = mk.z - player.pos.z, d = Math.hypot(dx, dz), lim = (W / 2 - 10) / Z;
      const x = d > lim ? player.pos.x + (dx / d) * lim : mk.x, z = d > lim ? player.pos.z + (dz / d) * lim : mk.z;
      const radius = this.touch ? Math.max(9, mk.r) : mk.r;
      g.beginPath(); g.arc(x, z, radius, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    // player arrow
    g.translate(player.pos.x, player.pos.z);
    g.rotate(-player.yaw);
    if (this.touch) g.scale(2, 2);
    g.fillStyle = '#c8102e'; g.strokeStyle = '#fff'; g.lineWidth = 1.5 / Z;
    g.beginPath(); g.moveTo(0, 7); g.lineTo(4.5, -4.5); g.lineTo(0, -2); g.lineTo(-4.5, -4.5); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // north marker
    const a = player.camYaw - Math.PI; // rotation applied to the map
    g.fillStyle = '#fff'; g.font = '600 20px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', W / 2 + Math.sin(a) * (W / 2 - 16), W / 2 - Math.cos(a) * (W / 2 - 16));
  }
}
