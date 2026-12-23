import { LOOKS, randomLook } from './characters.js';

// Saved settings predate named times and the planner. Accept only values the
// current controls can represent, even if local storage was edited or truncated.
export function preferences(saved, coarse) {
  const s = {
    volume: 0.7, gameDay: 'auto', lights: 'auto', time: 'real', wx: 'real', season: 'live',
    shadows: !coarse, names: true, sens: 1, quality: coarse ? 'low' : 'high', traffic: 'real',
  };
  if (!saved || typeof saved !== 'object') return s;
  for (const k of ['shadows', 'names', 'reduceMotion']) if (typeof saved[k] === 'boolean') s[k] = saved[k];
  for (const k of ['sens', 'volume']) {
    const input = document.getElementById('set' + k[0].toUpperCase() + k.slice(1));
    if (Number.isFinite(saved[k]) && saved[k] >= +input.getAttribute('min') && saved[k] <= +input.getAttribute('max')) s[k] = saved[k];
  }
  const hours = { 8: 'morning', 13: 'noon', 18.6: 'golden', 21.5: 'night' };
  for (const k of ['gameDay', 'lights', 'time', 'wx', 'season', 'quality', 'traffic']) {
    const input = document.getElementById('set' + k[0].toUpperCase() + k.slice(1));
    let value = saved[k];
    if (k === 'time' && ['string', 'number'].includes(typeof value)) value = hours[value] || value;
    if (Array.from(input.options).some((o) => o.value === value)) s[k] = value;
  }
  return s;
}

export function savedLook(raw) {
  if (!raw || !LOOKS.shirt.includes(raw.shirt)) return null;
  const look = randomLook();
  for (const [key, options] of Object.entries(LOOKS)) if (options.includes(raw[key])) look[key] = raw[key];
  if (typeof raw.backpack === 'boolean') look.backpack = raw.backpack;
  return look;
}
