import { CALLBACKS, DECKS, FRIENDS, SPECIALS, STORIES, TRACKS } from './activities.js';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const PERIODS = ['Morning', 'Afternoon', 'Evening'];
export const TURNS = DAYS.length * PERIODS.length;
export const MAX_ENERGY = 6;
export const GOAL = 16;
export const LEVEL_SIZE = 100;
const BONUSES = { tag: 'Tag win', tour: 'Hilltop Tour', peruna: 'Peruna rescue', passport: 'New stamp' };

export function newWeek(seed = Math.floor(Math.random() * 2 ** 32), career = {}) {
  const week = {
    seed: seed >>> 0, number: career.number ?? 1, xp: career.xp ?? 0, best: career.best ?? 0,
    badges: career.badges ?? [], turn: 0, energy: MAX_ENERGY, cash: 16,
    study: 0, social: 0, spirit: 0, bonds: { study: 0, social: 0, spirit: 0 },
    paths: {}, finals: [], bonuses: [], journal: [], target: null,
  };
  if (week.badges.includes('study')) week.study = 1;
  if (week.badges.includes('social')) week.cash += 8;
  return week;
}

export const day = (s) => Math.min(6, Math.floor(s.turn / 3));
export const period = (s) => Math.min(TURNS - 1, s.turn) % 3;
export const finished = (s) => s.turn === TURNS;
export const level = (s) => 1 + Math.floor(s.xp / LEVEL_SIZE);
export const score = (s) => s.study + s.social + s.spirit + s.finals.length * 10;
export const scheduleLabel = (s) => finished(s) ? 'Week complete' : DAYS[day(s)] + ' · ' + PERIODS[period(s)];
export const PERKS = { study: '+1 Study each morning', social: '+$8 starting cash', spirit: '+1 energy overnight' };

// One permutation of every deck per two days. Reloading or opening another menu never rerolls it.
function regular(s, track) {
  const deck = DECKS[track].slice();
  let r = (s.seed ^ Math.imul(1 + Math.floor(s.turn / deck.length), 0x85ebca6b) ^ Math.imul(TRACKS.indexOf(track) + 1, 0x9e3779b1)) >>> 0;
  for (let i = deck.length - 1; i > 0; i--) {
    r = (Math.imul(1664525, r) + 1013904223) >>> 0;
    const j = Math.floor((r / 2 ** 32) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  if (s.turn < deck.length && track === 'social') {
    const i = deck.indexOf(DECKS.social[0]);
    [deck[0], deck[i]] = [deck[i], deck[0]];
  }
  return deck[s.turn % deck.length];
}

function invitation(s, track) {
  if (s.bonds[track] < 2 || s.finals.includes(track)) return null;
  if (s.paths[track] == null) return STORIES[track][0];
  if (s.bonds[track] < 5) return null;
  const finale = STORIES[track][1];
  const callback = {
    label: CALLBACKS[track][s.paths[track]], effect: { [track]: 9, energy: -2 },
    memory: FRIENDS[track].name + ' kept your original plan. It stole the show.',
  };
  return { ...finale, choices: [...finale.choices, callback] };
}

export function schedule(s, world = {}) {
  if (finished(s)) return [];
  return TRACKS.map((track) => {
    const invite = invitation(s, track);
    let event = invite || regular(s, track);
    if (!invite && s.turn > 0) {
      if (track === 'study' && world.rain && period(s) === 0) event = SPECIALS.rain;
      if (track === 'social' && world.lights && period(s) === 2) event = SPECIALS.lights;
      if (track === 'spirit' && (day(s) === 5 || world.game) && period(s) === 1) event = SPECIALS.game;
    }
    return { ...event, track, invite: !!invite, key: [s.number, s.turn, event.id].join('/') };
  });
}

export function unavailable(s, choice) {
  if (s.energy + (choice.effect.energy || 0) < 0) return 'Need ' + (-choice.effect.energy) + ' energy';
  if (s.cash + (choice.effect.cash || 0) < 0) return 'Need $' + (-choice.effect.cash);
  return '';
}

export function atSpot(player, spot) {
  return !!player && !!spot && !player.flying && !player.iron?.active && player.grounded &&
    Math.abs(player.pos.y - spot.y) <= 4 && Math.hypot(player.pos.x - spot.x, player.pos.z - spot.z) <= 13;
}

// All actions return a new snapshot or the identical object on rejection. A choice is tied to
// a particular event and turn, including across a double tap or a change in the weather.
export function transition(s, action, world = {}) {
  if (finished(s)) {
    if (action.type !== 'next' || action.number !== s.number) return s;
    return newWeek((Math.imul(s.seed, 1664525) + 1013904223) >>> 0, {
      number: s.number + 1, xp: s.xp, best: Math.max(s.best, score(s)),
      badges: [...new Set([...s.badges, ...s.finals])],
    });
  }
  if (action.type === 'bonus') {
    if (!Object.hasOwn(BONUSES, action.kind) || s.bonuses.includes(action.kind)) return s;
    return { ...s, bonuses: [...s.bonuses, action.kind], xp: s.xp + 10, cash: s.cash + 3 };
  }
  if (action.type === 'track') {
    if (action.track !== null && !TRACKS.includes(action.track)) return s;
    return { ...s, target: action.track };
  }
  if (action.turn !== s.turn || action.number !== s.number) return s;
  const n = { ...s, turn: s.turn + 1, target: null };
  let entry;
  if (action.type === 'rest') {
    n.energy = Math.min(MAX_ENERGY, s.energy + 3);
    entry = { title: 'Took a break', memory: 'A quiet hour to recharge.', effect: { energy: n.energy - s.energy } };
  } else if (action.type === 'choose') {
    const event = schedule(s, world).find((e) => e.key === action.key);
    if (!event || !atSpot(world.player, world.spots?.[event.place]) || !Number.isInteger(action.index)) return s;
    const choice = event.choices[action.index];
    if (!choice || unavailable(s, choice)) return s;
    const track = event.track;
    for (const [key, amount] of Object.entries(choice.effect)) n[key] += amount;
    n.energy = Math.min(MAX_ENERGY, n.energy);
    n.bonds = { ...s.bonds, [track]: s.bonds[track] + 1 };
    if (event.id === STORIES[track][0].id) n.paths = { ...s.paths, [track]: action.index };
    if (event.id === STORIES[track][1].id) n.finals = [...s.finals, track];
    n.xp += event.invite ? 25 : 10;
    entry = { title: event.title, memory: choice.memory, label: choice.label, track, effect: { ...choice.effect } };
    if (choice.effect.energy) entry.effect.energy = n.energy - s.energy;
  } else return s;
  if (period(n) === 0 && !finished(n)) {
    n.energy = Math.min(MAX_ENERGY, n.energy + (s.badges.includes('spirit') ? 5 : 4));
    n.bonuses = [];
    if (s.badges.includes('study')) n.study++;
  }
  for (const k of TRACKS) if (s[k] < GOAL && n[k] >= GOAL) n.xp += 30;
  n.journal = [...s.journal, entry];
  return n;
}

export function ending(s) {
  const goals = TRACKS.filter((k) => s[k] >= GOAL);
  if (goals.length === 3) return 'All-round Mustang';
  if (s.finals.length >= 2) return 'Campus connector';
  if (score(s) === 0) return 'Master of the long weekend';
  const top = TRACKS.reduce((a, b) => s[a] >= s[b] ? a : b);
  return { study: 'Hilltop scholar', social: 'Heart of the Commons', spirit: 'Voice of the Mustangs' }[top];
}

// Decode only known fields. Old, corrupt or partially written saves should never strand the player.
export function restoreWeek(raw) {
  const int = (v, max = 1e9) => Number.isSafeInteger(v) && v >= 0 && v <= max;
  if (raw?.version !== 1 || !int(raw.seed, 0xffffffff) || !int(raw.number) || !raw.number ||
      !int(raw.xp) || !int(raw.best) || !int(raw.turn, TURNS) || !int(raw.energy, MAX_ENERGY) ||
      !int(raw.cash, 1000) || !Array.isArray(raw.journal) || raw.journal.length !== raw.turn ||
      !raw.journal.every((e) => typeof e?.title === 'string' && typeof e.memory === 'string') ||
      !TRACKS.every((k) => int(raw[k], 300) && int(raw.bonds?.[k], raw.turn))) return newWeek();
  const known = (arr, allow) => Array.isArray(arr) ? allow.filter((k) => arr.includes(k)) : [];
  const s = newWeek(raw.seed);
  for (const k of ['number', 'xp', 'best', 'turn', 'energy', 'cash', 'journal', ...TRACKS]) s[k] = raw[k];
  for (const k of TRACKS) {
    s.bonds[k] = raw.bonds[k];
    if (int(raw.paths?.[k], 1)) s.paths[k] = raw.paths[k];
  }
  s.target = TRACKS.includes(raw.target) && !finished(s) ? raw.target : null;
  s.finals = known(raw.finals, TRACKS);
  s.badges = known(raw.badges, TRACKS);
  s.bonuses = known(raw.bonuses, Object.keys(BONUSES));
  return s;
}
