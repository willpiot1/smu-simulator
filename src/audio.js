// Safari limits audio contexts and requires a gesture to unlock playback. Route every
// sound (including long-running motors) through one gain so pause and mute are instant.
let context, master, volume = 0.7, paused = true;
export const audio = () => context;
export const output = () => master;

function gain() {
  if (!master) return;
  const now = context.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setTargetAtTime(paused || document.hidden ? 0 : volume, now, 0.025);
}

export function setVolume(value) {
  volume = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.7;
  gain();
}
export function pauseAudio(on) {
  if (on === paused) return;
  paused = on;
  gain();
}
export function initAudio() {
  const unlock = () => {
    try {
      if (!context) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = 0;
        master.connect(ctx.destination);
        context = ctx;
        gain();
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch { /* Sound is optional on devices without Web Audio. */ }
  };
  for (const event of ['pointerdown', 'touchend', 'keydown']) addEventListener(event, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', gain);
}

export function beep(freq = 660, dur = 0.12, type = 'sine', vol = 0.08, delay = 0) {
  if (!context || !volume || paused || context.state !== 'running') return;
  const o = context.createOscillator(), g = context.createGain(), t = context.currentTime + delay;
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur);
}

export function chime(notes, duration = 0.25) {
  notes.forEach((f, i) => beep(f, duration, 'triangle', 0.075, i * 0.11));
}

// Generate one short, band-limited shoe scuff. Reuse its samples on each footfall.
let scuff;
export function footfall(soft, strength) {
  if (!context || !volume || paused || context.state !== 'running') return;
  if (!scuff) {
    const len = Math.round(0.13 * context.sampleRate);
    scuff = context.createBuffer(1, len, context.sampleRate);
    const samples = scuff.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.82 + (Math.random() - 0.5) * 0.38;
      samples[i] = last * Math.min(1, i / 140) * (1 - i / len) ** 3;
    }
  }
  const src = context.createBufferSource(), g = context.createGain();
  src.buffer = scuff;
  src.playbackRate.value = (soft ? 0.68 : 1.04) + Math.random() * 0.12;
  g.gain.value = (soft ? 0.10 : 0.16) * strength;
  src.connect(g).connect(master);
  src.start();
  if (!soft) beep(104, 0.085, 'sine', 0.025 * strength);
}
