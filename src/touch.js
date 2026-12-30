// The touch layout: map and place top left, one menu top right, a thumbstick wherever the left thumb lands,
// action buttons under the right thumb that change with how you are travelling, and one pill to switch travel mode.
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; return e; };
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  up: '<path d="M6 14l6-6 6 6"/>', down: '<path d="M6 10l6 6 6-6"/>', boost: '<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>',
  web: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.800z"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  map: '<path d="M9 4L3.500 6.500v13L9 17l6 2.500 5.500-2.500v-13L15 6.500zM9 4v13M15 6.500v13"/>', tour: '<path d="M6 21V4M6 5h11l-2.500 3.500L17 12H6"/>',
  horse: '<path d="M6 4v8a6 6 0 0012 0V4M6 4h3v8a3 3 0 006 0V4h3"/>', pass: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3.200"/><path d="M9 17h6"/>',
  chat: '<path d="M4 5h16v11H11l-4.500 4v-4H4z"/>', gear: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  iron: '<path d="M6 4h12l1.500 7-2 6-3.500 4h-4l-3.500-4-2-6zM8 11l3 1M16 11l-3 1M10 17h4"/>',
};

export function touchUI({ ui, input, playing, pause, openMap, openChat }) {
  document.body.classList.add('touch');
  const hud = $('hud'), touch = $('touch');
  hud.prepend(touch); // under everything else, so the stick area never swallows a tap meant for a button
  touch.classList.remove('hidden');
  touch.prepend(el('div', { id: 'stickZone' }));
  for (const id of ['tMap', 'tIron', 'tAct']) $(id).classList.add('hidden');
  $('settings').querySelector('.controls').innerHTML = `<b>Controls</b><br />Left thumb: move. Push all the way to run.<br />Right side: drag to look, pinch to zoom.<br />
    Bottom button: walk, bike, scooter, helicopter or Iron Man.<br />Hold Swing to web-swing. Tap the small map for the full campus map.`;
  $('setSens').closest('label').firstChild.textContent = 'Look sensitivity ';

  // ----- action buttons -----
  const face = (id, icon, label) => { $(id).innerHTML = svg(ICON[icon]) + `<span>${label}</span>`; };
  touch.append(el('button', { id: 'tDown', class: 'tbtn' }), el('button', { id: 'tBoost', class: 'tbtn' }));
  face('tWeb', 'web', 'Swing'); face('tDown', 'down', 'Down'); face('tBoost', 'boost', 'Boost'); face('tJump', 'up', 'Jump');
  const hold = (id, code) => {
    const b = $(id), off = () => input.keys.delete(code);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); input.pressed.add(code); input.keys.add(code); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
  };
  hold('tJump', 'Space'); hold('tDown', 'KeyQ'); hold('tBoost', 'ShiftLeft');
  const ride = (r) => { document.body.dataset.ride = r; $('tJump').lastChild.textContent = r === 'heli' || r === 'fly' ? 'Up' : r === 'iron' ? 'Fly' : 'Jump'; for (const c of ['KeyQ', 'ShiftLeft', 'Space']) input.keys.delete(c); };

  // ----- travel picker -----
  const bar = $('travelBar'), names = { walk: 'Walk', bike: 'Bike', scooter: 'Scooter', heli: 'Helicopter', iron: 'Iron Man' };
  bar.insertBefore(el('button', { 'data-code': 'KeyI', 'data-mode': 'iron', 'aria-label': 'Iron Man' }, svg(ICON.iron)), $('travelSpeed'));
  for (const b of bar.querySelectorAll('button')) b.append(el('span', {}, names[b.dataset.mode]));
  bar.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button');
    if (!bar.classList.contains('open')) { e.stopPropagation(); e.preventDefault(); bar.classList.add('open'); return; }
    bar.classList.remove('open');
    if (!b || b.classList.contains('on')) { e.stopPropagation(); return; }
    // stepping out of the armor is the same key that puts it on
    if (bar.classList.contains('iron') || b.dataset.mode === 'iron') {
      e.stopPropagation(); e.preventDefault();
      if (!playing()) return;
      if (document.body.dataset.ride === 'heli') ui.banner('Land first', 'Switch to Walk, then suit up');
      else if (b.dataset.mode === 'walk' || b.dataset.mode === 'iron') input.pressed.add('KeyI');
    }
  }, true);
  document.addEventListener('pointerdown', (e) => { if (!bar.contains(e.target)) bar.classList.remove('open'); }, true);

  // ----- menu sheet -----
  const menu = el('button', { id: 'tMenu', 'aria-label': 'Menu' }, svg(ICON.menu));
  hud.append(menu);
  const sheet = el('div', { id: 'sheet', class: 'hidden' }), box = el('div', { class: 'sheetBox', role: 'dialog', 'aria-label': 'Menu' });
  sheet.append(box); document.body.append(sheet);
  const show = (on) => { sheet.classList.toggle('hidden', !on); input.enabled = !on && playing(); };
  const row = (icon, title, sub, go) => {
    const b = el('button', { class: 'sheetRow' }, `${svg(ICON[icon])}<span><b>${title}</b><small>${sub}</small></span>`);
    b.onclick = () => { show(false); go(); }; box.append(b); return b;
  };
  row('map', 'Campus map', 'Search, set a waypoint, fast travel', openMap);
  const games = [row('tour', 'Hilltop Tour', 'Race to every landmark', () => $('btnTour').click()), row('tour', 'Coffee Run', 'Pick up and deliver three orders', () => $('btnCoffee').click()), row('horse', 'Find Peruna', 'The mascot is loose on campus', () => $('btnPeruna').click())];
  const pass = row('pass', 'Campus Passport', '', () => $('btnPassport').click());
  row('chat', 'Say something', 'Nearby students answer', openChat);
  row('gear', 'Settings', 'Time, weather, season, character', pause);
  menu.onclick = () => {
    if (!playing()) return;
    const busy = !$('gameHud').classList.contains('hidden');
    for (const g of games) g.disabled = busy;
    pass.querySelector('small').textContent = `${$('passCount').textContent} landmarks stamped`;
    show(true);
  };
  sheet.addEventListener('click', (e) => { if (e.target === sheet) show(false); });

  $('minimapWrap').addEventListener('click', openMap);
  $('prompt').addEventListener('pointerdown', (e) => { e.preventDefault(); input.pressed.add($('promptKey').textContent === 'E' ? 'KeyE' : 'KeyT'); });
  $('btnGiveUp').textContent = '×'; $('btnGiveUp').setAttribute('aria-label', 'Give up');
  const swing=$('tWeb');
  function indoors(active) {
    if (swing.classList.contains('hidden')===active) return;
    swing.classList.toggle('hidden',active);
    bar.classList.toggle('hidden',active);
    bar.classList.remove('open');
  }
  return { ride, indoors };
}
