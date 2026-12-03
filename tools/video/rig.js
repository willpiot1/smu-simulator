// Promo-video capture rig. Load it into the dev page (npm run dev, then in the console):
//   const rig = await import('/tools/video/rig.js'); rig.install(); await rig.record(shots)
// It drives the real game loop on a fixed virtual clock (so a throttled or slow tab still gives smooth 30 fps),
// simulates key presses, can take over the camera for fly-overs, draws captions, and POSTs every frame as a JPEG
// to tools/video/sink.mjs. Dev builds only: it needs the window.__smu handle.

export const W = 1080, H = 1920, FPS = 30;

const st = {
  S: null, vt: 0, pending: null, cam: null, held: new Set(), comp: null, g: null,
  captions: [], sink: 'http://127.0.0.1:5191', progress: { frame: 0, total: 0, shot: '' }, abort: false,
};
export const state = st;

export function install({ sink } = {}) {
  const S = (st.S = window.__smu);
  if (!S) throw new Error('window.__smu missing: run the dev server');
  if (sink) st.sink = sink;
  // virtual clock: the game's THREE.Clock and look timers read performance.now()
  st.vt = performance.now();
  performance.now = () => st.vt;
  window.requestAnimationFrame = (cb) => { st.pending = cb; return 1; };
  // render size: 1080x1920 portrait, one device pixel per pixel
  S.renderer.setPixelRatio(1);
  S.renderer.setSize(W, H, false);
  S.post.setSize(W, H);
  S.camera.aspect = W / H;
  S.camera.updateProjectionMatrix();
  // camera override for fly-overs: applied right before the frame is drawn
  if (!S.post._origRender) {
    S.post._origRender = S.post.render.bind(S.post);
    S.post.render = (night) => { if (st.cam) st.cam(S.camera); S.post._origRender(night); };
  }
  // quiet: the game's own sounds would play at odd speeds while recording
  try { const c = S.player.iron.audio.ctx(); c?.suspend(); if (c) c.resume = async () => {}; } catch { /* no audio */ }
  // keep the pane tidy (DOM overlays never reach the video anyway)
  document.querySelectorAll('body > *:not(canvas)').forEach((e) => { if (!e.contains(S.renderer.domElement)) e.style.visibility = 'hidden'; });
  st.comp = document.createElement('canvas');
  st.comp.width = W; st.comp.height = H;
  st.g = st.comp.getContext('2d');
  return S;
}

/** Advance the game by dt seconds of game time (one real loop iteration). */
export function step(dt) {
  st.vt += dt * 1000;
  const cb = st.pending; st.pending = null;
  if (cb) cb();
}

/** Hold exactly this set of keys this frame (dispatches keydown / keyup on changes). */
export function hold(codes = []) {
  const want = new Set(codes);
  for (const c of st.held) if (!want.has(c)) dispatchEvent(new KeyboardEvent('keyup', { code: c }));
  for (const c of want) if (!st.held.has(c)) dispatchEvent(new KeyboardEvent('keydown', { code: c }));
  st.held = want;
}
/** Press and release a key (the press registers on the next game frame). */
export function tap(code) {
  dispatchEvent(new KeyboardEvent('keydown', { code }));
  dispatchEvent(new KeyboardEvent('keyup', { code }));
}

// ---------------------------------------------------------------- camera helpers
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Catmull-Rom through points [[x,y,z],...] at u in 0..1. */
export function spline(pts, u) {
  const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(f), t = f - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
}

// ---------------------------------------------------------------- captions
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

/**
 * A caption: { t0, t1, kicker, title, sub, y, align, big }
 * Times are in seconds within the shot.
 */
function drawCaption(g, c, t) {
  const a = Math.min(1, (t - c.t0) / 0.35, (c.t1 - t) / 0.3);
  if (a <= 0) return;
  const e = ease(a);
  g.save();
  g.globalAlpha = e;
  const slide = (1 - e) * 36;
  const cx = W / 2, align = c.align || 'center';
  let y = (c.y ?? 330) + slide;
  g.textAlign = align;
  const x = align === 'center' ? cx : 80;
  if (c.kicker) {
    g.font = '800 34px Inter, system-ui, sans-serif';
    const k = c.kicker.toUpperCase().split('').join(' ');
    const w = g.measureText(k).width + 48;
    g.fillStyle = '#c8102e';
    rr(g, align === 'center' ? cx - w / 2 : x - 4, y - 44, w, 62, 31); g.fill();
    g.fillStyle = '#fff';
    g.fillText(k, align === 'center' ? cx : x + 20, y);
    y += 98;
  }
  if (c.title) {
    const size = c.big ? 118 : 84;
    g.font = `800 ${size}px Inter, system-ui, sans-serif`;
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 28; g.shadowOffsetY = 4;
    g.fillStyle = '#fff';
    for (const line of c.title.split('\n')) { g.fillText(line, x, y + size * 0.3); y += size * 1.08; }
  }
  if (c.sub) {
    g.font = '600 44px Inter, system-ui, sans-serif';
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 18;
    g.fillStyle = 'rgba(255,255,255,0.92)';
    for (const line of c.sub.split('\n')) { g.fillText(line, x, y + 30); y += 56; }
  }
  g.restore();
}

function compose(shot, t) {
  const { g, S } = st;
  g.drawImage(S.renderer.domElement, 0, 0, W, H);
  const caps = (shot.captions || []).filter((c) => t >= c.t0 && t <= c.t1);
  if (caps.length) {
    // soft shade behind the top captions for legibility
    const top = g.createLinearGradient(0, 0, 0, 900);
    top.addColorStop(0, 'rgba(0,0,0,0.42)'); top.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = top; g.fillRect(0, 0, W, 900);
  }
  for (const c of caps) drawCaption(g, c, t);
  if (shot.overlay) shot.overlay(g, t);
  // fade from / to black
  const fin = shot.fadeIn ? 1 - Math.min(1, t / shot.fadeIn) : 0;
  const fout = shot.fadeOut ? 1 - Math.min(1, (shot.dur - t) / shot.fadeOut) : 0;
  const f = Math.max(fin, fout);
  if (f > 0) { g.fillStyle = `rgba(0,0,0,${f})`; g.fillRect(0, 0, W, H); }
}

async function send(n) {
  const blob = await new Promise((r) => st.comp.toBlob(r, 'image/jpeg', 0.93));
  for (let tries = 0; tries < 5; tries++) {
    try { const res = await fetch(`${st.sink}/frame?n=${n}`, { method: 'POST', body: blob }); if (res.ok) return; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('frame sink unreachable');
}

/** Run one shot without recording, saving only the frames at the given times (as f5xxxx.jpg) to check framing. */
export async function preview(shot, times = [0], { warm = 1.5, base = 50000 } = {}) {
  const S = st.S, ctx = { S, rig: { hold, tap, step, spline, lerp, ease, easeInOut } };
  st.cam = null; hold([]);
  await shot.setup?.(ctx);
  for (let k = 0; k < (shot.warm ?? warm) * FPS; k++) { shot.prewarm?.(ctx, k / FPS); step(1 / FPS); }
  const frames = Math.round(shot.dur * FPS), want = times.map((t) => Math.round(t * FPS));
  const log = [];
  for (let i = 0; i < frames; i++) {
    const t = i / FPS, dt = (1 / FPS) * (shot.speed ? shot.speed(t) : 1);
    shot.frame?.(ctx, t, dt);
    st.cam = shot.cam ? (camera) => shot.cam(camera, t, ctx) : null;
    step(dt);
    const k = want.indexOf(i);
    if (k >= 0) { compose(shot, t); await send(base + k); }
    if (shot.log && i % 15 === 0) log.push(shot.log(ctx, t));
  }
  hold([]); st.cam = null;
  return log;
}

/**
 * Record shots in order. Each shot: { name, dur, setup(ctx), frame(ctx, t, dt), speed(t), cam(camera, t), captions, fadeIn, fadeOut }
 * - speed(t): game-time multiplier (slow motion < 1)
 * - cam: when set, overrides the game camera for the whole shot
 * Returns when every frame is written. `from`/`only` let you re-record part of the list.
 */
export async function record(shots, { from = 0, frameOffset = null, only = null, warm = 1.5 } = {}) {
  const S = st.S;
  const ctx = { S, rig: { hold, tap, step, spline, lerp, ease, easeInOut } };
  let n = 0;
  for (let si = 0; si < shots.length; si++) {
    const shot = shots[si], frames = Math.round(shot.dur * FPS);
    if (si < from || (only && !only.includes(shot.name))) { n += frames; continue; }
    if (frameOffset !== null && si === from) n = frameOffset;
    st.progress.shot = shot.name;
    st.cam = null;
    hold([]);
    await shot.setup?.(ctx);
    // settle the world around the new spot (NPCs, traffic, shadows) before the first recorded frame
    for (let k = 0; k < (shot.warm ?? warm) * FPS; k++) { shot.prewarm?.(ctx, k / FPS); step(1 / FPS); }
    for (let i = 0; i < frames; i++) {
      if (st.abort) throw new Error('aborted');
      const t = i / FPS, dt = (1 / FPS) * (shot.speed ? shot.speed(t) : 1);
      shot.frame?.(ctx, t, dt);
      st.cam = shot.cam ? (camera) => shot.cam(camera, t, ctx) : null;
      step(dt);
      compose(shot, t);
      await send(n);
      n++;
      st.progress.frame = n;
    }
  }
  hold([]);
  st.cam = null;
  return n;
}
