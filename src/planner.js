import * as THREE from 'three';
import { FRIENDS, SPOTS, TRACKS } from './activities.js';
import { atSpot, day, DAYS, ending, finished, GOAL, level, LEVEL_SIZE, MAX_ENERGY, PERIODS, PERKS,
  restoreWeek, schedule, scheduleLabel, score, transition, unavailable } from './week.js';
import { store } from './ui.js';
import { chime } from './audio.js';

const $ = (id) => document.getElementById(id);
const node = (tag, cls, text) => {
  const el = document.createElement(tag);
  el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
function button(label, go, cls = '') {
  const b = node('button', cls, label);
  b.onclick = go;
  return b;
}
const effects = (values) => Object.entries(values).filter(([, n]) => n).map(([k, n]) =>
  (n > 0 ? '+' : '−') + (k === 'cash' ? '$' : '') + Math.abs(n) + (k === 'cash' ? '' : ' ' + (FRIENDS[k]?.focus || 'energy'))).join('  ·  ');

// Just three persistent cast members. Reposition them between schedule blocks, never per frame.
export class Planner {
  constructor({ scene, world, places, player, npcs, games, sky, lights, gameDay, ui }) {
    Object.assign(this, { player, npcs, games, sky, lights, gameDay, ui });
    this.state = restoreWeek(store.get('week', null));
    this.spots = {};
    for (const [id, [name, px, pz]] of Object.entries(SPOTS)) {
      const [x, z] = places.freeSpot(px, pz);
      this.spots[id] = { name, x, z, y: world.groundHeight(x, z) };
    }
    this.hosts = {};
    for (const track of TRACKS) {
      const { name, shirt, skin, hair, hairStyle, color } = FRIENDS[track];
      const host = npcs.add({ name, x: 0, z: 0, look: { shirt, skin, hair, hairStyle, pants: '#2b3a5c', backpack: true } });
      host.host = track;
      host.pose = 'talk';
      const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.23), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      scene.add(pin);
      this.hosts[track] = { host, pin };
    }
    this.dialog = $('planner');
    this.dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.close(); });
    this.dialog.onclick = (e) => { if (e.target === this.dialog) this.close(); };
    $('weekButton').onclick = () => this.show();
    $('weekClose').onclick = () => this.close();
    $('weekToday').onclick = () => this.render();
    $('weekRecord').onclick = () => this.render('record');
    this.sync();
  }

  get open() { return this.dialog.open; }
  context() {
    return { spots: this.spots, player: this.player, game: this.gameDay.active, lights: this.lights.active, rain: this.sky.weather().kind === 'rain' };
  }
  save(next) {
    this.state = next;
    this.unsaved = !store.set('week', { ...next, version: 1 });
    this.onChange?.(next);
  }
  sync() {
    const context = this.context();
    this.conditions = [context.game, context.lights, context.rain].join();
    this.events = schedule(this.state, context);
    for (const track of TRACKS) {
      const { host, pin } = this.hosts[track], event = this.events.find((e) => e.track === track);
      pin.visible = false;
      host.mode = event ? 'idle' : 'hidden';
      host.bubbleT = 0;
      if (!event) continue;
      const spot = this.spots[event.place];
      host.pos.set(spot.x, spot.y, spot.z);
      host.yaw = Math.atan2(this.player.pos.x - spot.x, this.player.pos.z - spot.z);
      host.lines = [event.title + ' — want to join?', event.prompt];
      host.cool = 3;
      pin.position.copy(host.pos);
    }
    this.welcomed = null;
    this.refresh();
  }
  near(event) { return atSpot(this.player, this.spots[event.place]); }
  distance(event) {
    const p = this.player.pos, spot = this.spots[event.place];
    return Math.round(Math.hypot(p.x - spot.x, p.z - spot.z));
  }
  refresh() {
    const ctx = this.context();
    if (!this.open && this.conditions !== [ctx.game, ctx.lights, ctx.rain].join()) { this.sync(); return; }
    const s = this.state;
    this.nearby = this.events.find((e) => this.near(e));
    this.tracked = this.events.find((e) => e.track === s.target);
    const active = this.nearby || this.tracked;
    const label = this.nearby ? 'Join ' + FRIENDS[active.track].name : active ?
      this.spots[active.place].name + ' · ' + this.distance(active) + ' m' :
      finished(s) ? 'Week recap' : DAYS[day(s)].slice(0, 3) + ' · Planner';
    if ($('weekLabel').textContent !== label) $('weekLabel').textContent = label;
    $('weekButton').classList.toggle('ready', !!this.nearby);
    $('weekButton').title = scheduleLabel(s) + ' · Open planner (J)';
    if (this.nearby && this.welcomed !== active.key && !this.games.current && !this.open) {
      this.welcomed = active.key;
      const { host } = this.hosts[active.track];
      host.cheer = 1.3;
      host.yaw = Math.atan2(this.player.pos.x - host.pos.x, this.player.pos.z - host.pos.z);
    }
  }
  markers() {
    if (!this.tracked || this.games.current) return [];
    return [{ ...this.spots[this.tracked.place], color: '#009d96', r: 8, ring: true }];
  }
  animate(t, playing, reduced) {
    for (const { host, pin } of Object.values(this.hosts)) {
      pin.visible = playing && !this.games.current && host.mode !== 'hidden' && host.model.visible;
      if (!pin.visible) continue;
      const active = this.tracked?.track === host.host;
      pin.position.y = host.pos.y + 2.7 + (reduced ? 0 : Math.sin(t * 2.8) * 0.09);
      pin.scale.setScalar(active ? 1.45 : 0.85);
      pin.rotation.y = reduced ? 0 : t * 1.6;
    }
  }

  bonus(kind) {
    const next = transition(this.state, { type: 'bonus', kind });
    if (next === this.state) return;
    this.save(next);
    this.ui.reward('+10 XP  ·  +$3');
  }
  show() {
    if (this.open || this.games.current || !this.canOpen()) return;
    this.refresh();
    this.dialog.showModal();
    this.onToggle(true);
    this.render();
  }
  close() {
    if (!this.open) return;
    this.dialog.close();
    this.onToggle(false);
  }
  commit(action) {
    const old = this.state;
    const next = transition(old, action, this.context());
    if (next === old) {
      this.sync();
      this.render('today', 'Plans changed. Check your location and resources.');
      return;
    }
    this.save(next);
    this.sync();
    if (action.type === 'track') {
      this.close();
      if (this.tracked) this.ui.banner(this.tracked.title, this.spots[this.tracked.place].name + ' · Follow the teal map marker');
      return;
    }
    const entry = next.journal.at(-1);
    const up = level(next) > level(old);
    this.render('today', entry ? entry.memory : 'A new week starts on the Quad. Your badges and XP carry over.');
    const reward = [entry && effects(entry.effect), next.xp > old.xp && '+' + (next.xp - old.xp) + ' XP', up && 'Level ' + level(next),
      next.finals.length > old.finals.length && 'Badge earned'].filter(Boolean).join(' · ');
    if (reward) $('weekMessage').append(node('b', '', reward));
    chime(up ? [523, 659, 784, 1046] : action.type === 'rest' ? [494, 392] : [659, 880]);
  }
  render(page = 'today', message = '') {
    const s = this.state, book = page === 'record';
    $('weekTitle').textContent = book ? 'Weekbook' : scheduleLabel(s);
    $('weekNumber').textContent = 'HILLTOP WEEK ' + s.number;
    $('weekLevel').textContent = 'Level ' + level(s) + '  ·  ' + (s.xp % LEVEL_SIZE) + '/' + LEVEL_SIZE + ' XP';
    $('weekToday').setAttribute('aria-pressed', String(!book));
    $('weekRecord').setAttribute('aria-pressed', String(book));
    $('weekEnergy').textContent = s.energy + '/' + MAX_ENERGY + ' energy';
    $('weekCash').textContent = '$' + s.cash;
    $('weekMessage').textContent = message;
    $('weekWarning').hidden = !this.unsaved;
    const list = $('weekBody');
    list.replaceChildren();
    const goals = node('div', 'weekGoals');
    for (const k of TRACKS) {
      const block = node('div', '');
      const bar = node('i', '');
      bar.style.setProperty('--amount', Math.min(100, s[k] / GOAL * 100) + '%');
      bar.style.setProperty('--accent', FRIENDS[k].color);
      block.append(node('span', '', FRIENDS[k].focus), node('strong', '', s[k] >= GOAL ? s[k] + ' ✓' : s[k] + '/' + GOAL), bar);
      goals.append(block);
    }
    $('weekStats').replaceChildren(goals);
    if (book) this.record(list);
    else if (finished(s)) this.recap(list);
    else {
      const overnight = s.badges.includes('spirit') ? 5 : 4;
      list.append(node('p', 'weekIntro', `Choose one meetup this block. Walk to the host or travel by map. Recover up to ${overnight} energy overnight.`));
      const first = this.nearby || this.tracked;
      const events = [...this.events].sort((a, b) => Number(b === first) - Number(a === first));
      for (const event of events) list.append(this.card(event));
      const rest = button('Take a break  ·  Skip this block' + (s.energy < MAX_ENERGY ? ' (+' + Math.min(3, MAX_ENERGY - s.energy) + ' energy)' : ''), () => {
        rest.replaceWith(button('Confirm  ·  Skip this ' + PERIODS[s.turn % 3].toLowerCase(), () =>
          this.commit({ type: 'rest', turn: s.turn, number: s.number }), 'weekRest confirm'));
      }, 'weekRest');
      list.append(rest);
    }
    $('weekScroll').scrollTop = 0;
  }
  card(event) {
    const s = this.state, { track, place } = event, friend = FRIENDS[track];
    const spot = this.spots[place], here = this.near(event);
    const card = node('article', 'weekCard' + (here ? ' here' : ''));
    card.style.setProperty('--accent', friend.color);
    const meta = node('div', 'weekMeta');
    meta.append(node('span', '', friend.name + ' · ' + friend.focus), node('span', '', here ? 'Here now' : this.distance(event) + ' m'));
    card.append(meta, node('h3', '', event.title), node('div', 'weekPlace', spot.name + (event.invite ? '  ·  Personal invite' : '')));
    if (here) {
      card.append(node('p', '', event.prompt));
      event.choices.forEach((choice, index) => {
        const reason = unavailable(s, choice);
        const b = button(choice.label, () => this.commit({ type: 'choose', number: s.number, turn: s.turn, key: event.key, index }), 'weekChoice');
        b.append(node('small', '', effects(choice.effect) + (reason ? ' · ' + reason : '')));
        b.disabled = !!reason;
        card.append(b);
      });
    } else {
      const preview = node('details', 'weekPreview');
      preview.append(node('summary', '', 'Preview choices'));
      for (const c of event.choices) preview.append(node('p', '', c.label), node('small', '', effects(c.effect)));
      card.append(preview);
      const buttons = node('div', 'weekActions');
      const following = s.target === track;
      buttons.append(button(following ? 'Untrack' : 'Track', () => this.commit({ type: 'track', track: following ? null : track })),
        button('View on map', () => {
          this.save(transition(s, { type: 'track', track }));
          this.refresh();
          this.close();
          this.onMap({ ...spot, name: event.title, sub: spot.name + ' · ' + friend.name, pin: true, meetup: true });
        }));
      card.append(buttons);
      if (this.distance(event) <= 13) card.append(node('small', '', 'Meet on the ground, outside the armor.'));
    }
    return card;
  }
  record(list) {
    const s = this.state;
    list.append(node('p', 'weekIntro', 'Reach 16 in a subject for 30 XP. Meet a friend twice for a project, then five times for a finale. Finish it to unlock a perk for future weeks.'));
    for (const track of TRACKS) {
      const f = FRIENDS[track], done = s.finals.includes(track), has = s.badges.includes(track);
      const card = node('div', 'weekFriend');
      const text = done ? 'Finale complete' : s.paths[track] == null ? 'Project at 2' : 'Finale at 5';
      card.append(node('b', '', f.name + '  ·  ' + s.bonds[track] + ' meetups'), node('small', '', text),
        node('p', '', (has ? 'Active' : done ? 'Unlocked' : 'Perk') + ' · ' + PERKS[track]));
      list.append(card);
    }
    list.append(node('p', 'weekIntro', 'Each planner day, earn +10 XP and $3 for your first new stamp, tag win, tour and Peruna rescue. Bonuses today ' + s.bonuses.length + '/4.'),
      node('h3', '', 'This week  ·  ' + score(s) + ' pts'));
    if (!s.journal.length) list.append(node('p', 'weekIntro', 'Your first memory is waiting on the Quad.'));
    s.journal.forEach((entry, i) => {
      const line = node('article', 'weekEntry');
      line.append(node('small', '', DAYS[Math.floor(i / 3)] + ' · ' + PERIODS[i % 3]), node('b', '', entry.title), node('p', '', entry.memory));
      if (entry.label) line.append(node('small', '', entry.label));
      list.append(line);
    });
  }
  recap(list) {
    const s = this.state;
    list.append(node('h3', 'weekEnding', ending(s)), node('p', 'weekIntro', score(s) + ' points · Best ' + Math.max(s.best, score(s)) +
      ' · ' + s.finals.length + ' finales. Each finale adds 10 points to your three subject scores.'));
    for (const k of s.finals) list.append(node('div', 'weekFriend', FRIENDS[k].name + ' · ' + PERKS[k]));
    list.append(node('p', 'weekIntro', 'A fresh schedule resets your journal, scores and friendships. Keep your level, perks, passport and records.'),
      button('Start week ' + (s.number + 1), () => this.commit({ type: 'next', number: s.number }), 'weekChoice'));
  }
}
