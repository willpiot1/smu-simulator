import test from 'node:test';
import assert from 'node:assert/strict';
import { CALLBACKS, DECKS, SPECIALS, SPOTS, STORIES, TRACKS } from '../src/activities.js';
import { atSpot, ending, finished, GOAL, level, MAX_ENERGY, newWeek, restoreWeek,
  schedule, scheduleLabel, score, transition, TURNS, unavailable } from '../src/week.js';

const spots = Object.fromEntries(Object.entries(SPOTS).map(([k, [, x, z]]) => [k, { x, y: 0, z }]));
const at = (e) => ({ spots, player: { grounded: true, pos: spots[e.place] } });
const action = (s, e, index) => ({ type: 'choose', key: e.key, turn: s.turn, number: s.number, index });
const rest = (s) => transition(s, { type: 'rest', turn: s.turn, number: s.number });
const bonus = (s, kind) => transition(s, { type: 'bonus', kind });
const advance = (s) => transition(s, { type: 'next', number: s.number });

test('every event has a venue, a unique ID, written outcomes and valid costs', () => {
  const events = [...Object.values(DECKS).flat(), ...Object.values(STORIES).flat(), ...Object.values(SPECIALS)];
  assert.equal(events.length, 27);
  assert.equal(new Set(events.map((e) => e.id)).size, events.length);
  for (const event of events) {
    assert.ok(spots[event.place] && event.title && event.prompt);
    assert.ok(event.choices.length >= 2);
    for (const c of event.choices) {
      assert.ok(c.label && c.memory);
      for (const [k, n] of Object.entries(c.effect)) {
        assert.ok([...TRACKS, 'cash', 'energy'].includes(k) && Number.isInteger(n));
      }
    }
  }
});

test('repeatable draws, a guaranteed Quad start and a full rotation in two days', () => {
  const openings = new Set();
  for (let seed = 0; seed < 64; seed++) {
    let s = newWeek(seed);
    assert.equal(schedule(s)[1].place, 'quad');
    const days = [];
    for (let i = 0; i < 6; i++) {
      const offers = schedule(s);
      assert.deepEqual(offers, schedule(restoreWeek({ ...s, version: 1 })));
      days.push(offers);
      s = rest(s);
    }
    for (let k = 0; k < 3; k++) assert.equal(new Set(days.map((a) => a[k].id)).size, 6);
    openings.add(days[0].map((e) => e.id).join());
  }
  assert.ok(openings.size > 10);
});

test('weather, Saturday, Game Day and Lights respect time slots and invitations', () => {
  const s = newWeek(7);
  const event = (turn, env, k) => schedule({ ...s, turn }, env)[k].id;
  assert.equal(event(3, { rain: true }, 0), SPECIALS.rain.id);
  assert.equal(event(2, { lights: true }, 1), SPECIALS.lights.id);
  assert.equal(event(1, { game: true }, 2), SPECIALS.game.id);
  assert.equal(event(16, {}, 2), SPECIALS.game.id);
  const morning = { ...s, turn: 3 };
  const old = schedule(morning)[0];
  assert.equal(transition(morning, action(morning, old, 0), { ...at(old), rain: true }), morning);
  s.bonds.study = 2;
  assert.equal(event(3, { rain: true }, 0), STORIES.study[0].id);
});

test('location requires a grounded, unarmored player within both horizontal and vertical limits', () => {
  const spot = { x: 0, y: 0, z: 0 };
  const player = { grounded: true, pos: { x: 13, y: 4, z: 0 } };
  assert.ok(atSpot(player, spot));
  for (const patch of [{ grounded: false }, { flying: true }, { iron: { active: true } },
    { pos: { x: 13, y: 0, z: 1 } }, { pos: { x: 0, y: -4.1, z: 0 } }]) {
    assert.equal(atSpot({ ...player, ...patch }, spot), false);
  }
});

test('invalid, distant, unaffordable and duplicate choices cannot spend a block', () => {
  const s = newWeek(19), e = schedule(s)[1], a = action(s, e, 0);
  for (const patch of [{ index: -1 }, { index: 0.5 }, { index: '0' }, { index: 10 }, { number: 2 }, { key: 'missing' }]) {
    assert.equal(transition(s, { ...a, ...patch }, at(e)), s);
  }
  assert.equal(transition(s, a), s);
  const tired = { ...s, energy: 0 };
  assert.equal(transition(tired, a, at(e)), tired);
  const broke = { ...s, turn: 1, cash: 0 };
  const taco = schedule(broke, { game: true })[2];
  assert.equal(transition(broke, action(broke, taco, 0), { ...at(taco), game: true }), broke);
  const next = transition(s, a, at(e));
  assert.equal(next.turn, 1);
  assert.equal(transition(next, a, at(e)), next);
  assert.deepEqual(s, newWeek(19));
});

test('daily bonuses pay once per kind, reset overnight and never advance the planner', () => {
  let s = newWeek(1);
  for (const kind of ['tag', 'peruna', 'tour', 'passport']) {
    s = bonus(s, kind);
    assert.equal(bonus(s, kind), s);
  }
  assert.equal(bonus(s, 'constructor'), s);
  assert.deepEqual([s.turn, s.xp, s.cash], [0, 40, 28]);
  s = rest(rest(rest(s)));
  assert.deepEqual([s.bonuses, s.energy, bonus(s, 'tag').xp], [[], MAX_ENERGY, 50]);
});

test('each project changes its finale, pays once and unlocks the next week’s perk', () => {
  for (const k of TRACKS) for (const branch of [0, 1]) {
    let s = newWeek(99);
    while (s.bonds[k] < 6 && !finished(s)) {
      const e = schedule(s).find((offer) => offer.track === k);
      assert.equal(e.invite, [2, 5].includes(s.bonds[k]));
      const index = s.bonds[k] === 2 ? branch : s.bonds[k] === 5 ? 2 : 0;
      if (index === 2) assert.equal(e.choices[index].label, CALLBACKS[k][branch]);
      if (unavailable(s, e.choices[index])) s = rest(s);
      else s = transition(s, action(s, e, index), at(e));
    }
    assert.deepEqual(s.finals, [k]);
    assert.equal(s.paths[k], branch);
    assert.equal(schedule(s).find((e) => e.track === k).invite, false);
    assert.ok(level(s) >= 2);
    while (!finished(s)) s = rest(s);
    const n = advance(s);
    assert.equal(n.best, score(s));
    assert.equal(n.xp, s.xp);
    assert.notEqual(n.seed, s.seed);
    assert.deepEqual(n.badges, [k]);
    assert.equal(n.study, k === 'study' ? 1 : 0);
    assert.equal(n.cash, k === 'social' ? 24 : 16);
    assert.equal(advance(n), n);
  }
});

test('goal XP only on crossing, recovery and morning study only on real day changes', () => {
  const s = { ...newWeek(42), social: GOAL - 1 };
  const e = schedule(s)[1];
  assert.equal(transition(s, action(s, e, 0), at(e)).xp, 40);
  s.social = GOAL;
  assert.equal(transition(s, action(s, e, 0), at(e)).xp, 10);
  const n = { ...s, energy: 1, turn: 2, badges: ['spirit', 'study'] };
  const evening = schedule(n, { lights: true })[1];
  n.energy = 2;
  const next = transition(n, action(n, evening, 0), { ...at(evening), lights: true });
  assert.deepEqual([next.study, next.energy], [1, 5]);
  const last = rest({ ...n, turn: TURNS - 1 });
  assert.deepEqual([last.study, last.energy], [0, 5]);
});

test('incomplete and damaged saves recover and unknown progress keys are removed', () => {
  const good = { ...newWeek(312), version: 1, number: 5 };
  for (const patch of [{ version: 2 }, { turn: 1 }, { xp: NaN }, { bonds: null }, { seed: -1 },
    { number: 0 }, { energy: 7 }, { cash: Infinity }, { turn: 1, journal: [null] }]) {
    assert.equal(restoreWeek({ ...good, ...patch }).number, 1);
  }
  const s = restoreWeek({ ...good, target: 'none', badges: ['study', 'study', 'alien'], paths: { social: 9 } });
  assert.deepEqual([s.target, s.badges, s.paths], [null, ['study'], {}]);
});

test('100 complete weeks survive JSON saves, mixed choices, recap and replay', () => {
  let s = newWeek(2026);
  for (let number = 1; number <= 100; number++) {
    for (let turn = 0; turn < TURNS; turn++) {
      const e = schedule(s)[(number + turn) % 3], index = (number + turn) % e.choices.length;
      s = number === 1 || unavailable(s, e.choices[index]) ? rest(s) : transition(s, action(s, e, index), at(e));
      s = restoreWeek(JSON.parse(JSON.stringify({ ...s, version: 1 })));
      assert.equal(s.number, number);
      assert.equal(s.turn, turn + 1);
      assert.equal(s.journal.length, s.turn);
    }
    if (number === 1) assert.equal(ending(s), 'Master of the long weekend');
    assert.equal(scheduleLabel(s), 'Week complete');
    assert.deepEqual(schedule(s), []);
    assert.equal(rest(s), s);
    assert.equal(bonus(s, 'tag'), s);
    s = advance(s);
  }
});
