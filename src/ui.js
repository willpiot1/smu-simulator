import * as THREE from 'three';
import { toPts } from './world.js';
import { LOOKS } from './characters.js';
import { REPLIES } from './npcs.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('smusim.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('smusim.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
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
  showTitle(on) {
    $('titleMenu').classList.toggle('hidden', !on);
    $('titleCaption').classList.toggle('hidden', !on);
    $('hud').classList.toggle('hidden', on);
  }
  setCaption(t) { $('titleCaption').textContent = t; }
  buildCustomizer(look, name, onChange) {
    const rows = $('customRows');
    rows.innerHTML = '';
    const defs = [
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
        if (look[key] === v) b.classList.add('sel');
        b.onclick = () => {
          look[key] = v;
          sw.querySelectorAll('.sel').forEach((e) => e.classList.remove('sel'));
          b.classList.add('sel');
          onChange(look);
        };
        sw.appendChild(b);
      }
      rows.appendChild(row);
    }
    $('custName').value = name || '';
  }
  showCustomize(on) { $('customize').classList.toggle('hidden', !on); $('titleMenu').classList.toggle('hidden', on); }

  // ---------- HUD ----------
  setClock(time, wx) { $('clockTime').textContent = time; $('clockWx').textContent = wx; }
  setArea(a) {
    if (a.name !== this._area || a.sub !== this._sub) { $('areaName').textContent = a.name; $('areaSub').textContent = a.sub; this._area = a.name; this._sub = a.sub; }
  }
  setRideHint(riding, allowed) { $('rideHint').innerHTML = allowed ? `<kbd>E</kbd> ${riding ? 'HOP OFF' : 'RIDE'}` : 'NO BIKES DURING TAG'; }
  prompt(key, text) {
    const el = $('prompt');
    if (!key) { el.classList.add('hidden'); $('tAct').classList.add('hidden'); return; }
    $('promptKey').textContent = key; $('promptText').textContent = text;
    el.classList.remove('hidden');
    $('tAct').classList.remove('hidden');
  }
  banner(text, small = '') {
    const el = $('banner');
    el.innerHTML = `${text}${small ? `<small>${small}</small>` : ''}`;
    el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => el.classList.add('hidden'), 3200);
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
    this.gameList(list.map((t) => ({ text: t })));
    $('gameHint').textContent = hint;
  }
  gameEnd() { $('gamesPanel').classList.remove('hidden'); $('gameHud').classList.add('hidden'); }
  gameTimer(t) { $('gameTimer').textContent = t; }
  gameHint(t) { $('gameHint').textContent = t; }
  gameList(items) {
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
  }
  closeChat() {
    this.chatOpen = false;
    $('chatInput').classList.add('hidden');
    $('chatInput').blur();
    $('chatLog').classList.remove('open');
  }
  randomReply() { return REPLIES[Math.floor(Math.random() * REPLIES.length)]; }

  // ---------- bubbles & name tags ----------
  updateLabels(camera, people, games) {
    const W = innerWidth, H = innerHeight;
    const seenB = new Set(), seenT = new Set();
    const v = new THREE.Vector3();
    for (const p of people) {
      const d = camera.position.distanceTo(p.pos);
      if (d > 60) continue;
      v.set(p.pos.x, p.pos.y + 2.05, p.pos.z).project(camera);
      if (v.z > 1) continue;
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      if (x < -100 || x > W + 100 || y < -100 || y > H + 100) continue;
      if (p.bubbleT > 0 && d < 45) {
        let el = this.bubbleEls.get(p.key);
        if (!el) { el = document.createElement('div'); el.className = 'bubble'; $('bubbles').appendChild(el); this.bubbleEls.set(p.key, el); }
        if (el._t !== p.bubble) { el.innerHTML = ''; const s = document.createElement('span'); s.className = 'who'; s.textContent = p.name; el.append(s, document.createTextNode(p.bubble)); el._t = p.bubble; }
        el.style.left = x + 'px'; el.style.top = (y - 14) + 'px';
        seenB.add(p.key);
      } else if (this.showNames && d < 28 && !p.isPlayer) {
        let el = this.tagEls.get(p.key);
        if (!el) { el = document.createElement('div'); el.className = 'tag'; $('bubbles').appendChild(el); this.tagEls.set(p.key, el); }
        if (el.textContent !== p.name) el.textContent = p.name;
        el.classList.toggle('it', !!games?.isIt?.(p.ref));
        el.style.left = x + 'px'; el.style.top = y + 'px';
        el.style.opacity = String(Math.min(1, (28 - d) / 8));
        seenT.add(p.key);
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
    // NPC dots
    g.fillStyle = 'rgba(40,40,60,0.55)';
    for (const n of npcs.list) {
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
      g.beginPath(); g.arc(x, z, mk.r, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    // player arrow
    g.translate(player.pos.x, player.pos.z);
    g.rotate(-player.yaw);
    g.fillStyle = '#c8102e'; g.strokeStyle = '#fff'; g.lineWidth = 1.5 / Z;
    g.beginPath(); g.moveTo(0, 7); g.lineTo(4.5, -4.5); g.lineTo(0, -2); g.lineTo(-4.5, -4.5); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // north marker
    const a = player.camYaw - Math.PI; // rotation applied to the map
    g.fillStyle = '#fff'; g.font = '600 20px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', W / 2 + Math.sin(a) * (W / 2 - 16), W / 2 - Math.cos(a) * (W / 2 - 16));
  }
}
