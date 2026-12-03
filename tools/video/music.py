"""Synthesize an original 120 bpm music bed for the promo video.

usage: python tools/video/music.py <out.wav> <seconds> [hit_times_comma_separated]

Four-on-the-floor kick, claps, hats, a pulsing synth-bass line and a pad, built bar by bar with a
riser before each hit time (shot changes worth accenting) and a soft fade at the end. No samples:
every sound is generated here, so the track is free to post.
"""
import sys
import wave

import numpy as np

SR = 44100
BPM = 120
BEAT = 60 / BPM


def env(n, a=0.005, d=0.2, sus=0.0, rel=None):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * (sus + (1 - sus) * np.exp(-t / d))
    if rel:
        e *= np.clip((n / SR - t) / rel, 0, 1)
    return e


def kick(n=int(0.45 * SR)):
    t = np.arange(n) / SR
    f = 48 + 110 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 7.5) * 0.95


def clap(rng, n=int(0.25 * SR)):
    t = np.arange(n) / SR
    x = rng.standard_normal(n)
    # band-limit with a crude two-pole resonator around 1.4 kHz
    y = np.zeros(n)
    w = 2 * np.pi * 1400 / SR
    r = 0.93
    for i in range(2, n):
        y[i] = x[i] + 2 * r * np.cos(w) * y[i - 1] - r * r * y[i - 2]
    e = np.exp(-t * 22) + 0.6 * np.exp(-np.maximum(t - 0.012, 0) * 30) * (t > 0.012)
    return y / np.max(np.abs(y)) * e * 0.5


def hat(rng, n=int(0.06 * SR), open_=False):
    if open_:
        n = int(0.22 * SR)
    x = rng.standard_normal(n)
    x = np.diff(np.concatenate([[0], x]))  # high-pass
    t = np.arange(n) / SR
    return x * np.exp(-t * (14 if open_ else 60)) * 0.16


def saw(freq, n, detune=0.0):
    t = np.arange(n) / SR
    out = np.zeros(n)
    for d in (-detune, 0, detune):
        ph = (t * freq * (1 + d)) % 1
        out += 2 * ph - 1
    return out / 3


def lowpass(x, cutoff):
    # one-pole low-pass, cutoff may be an array
    a = np.exp(-2 * np.pi * np.asarray(cutoff) / SR) * np.ones_like(x)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a[i]) * x[i] + a[i] * acc
        y[i] = acc
    return y


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def main():
    out = sys.argv[1]
    secs = float(sys.argv[2])
    hits = [float(h) for h in sys.argv[3].split(',')] if len(sys.argv) > 3 and sys.argv[3] else []
    rng = np.random.default_rng(7)
    N = int(secs * SR) + SR
    L = np.zeros(N)
    R = np.zeros(N)

    def put(sig, t, pan=0.0, gain=1.0):
        i = int(t * SR)
        if i >= N:
            return
        s = sig[: N - i] * gain
        L[i : i + len(s)] += s * (1 - max(0, pan))
        R[i : i + len(s)] += s * (1 + min(0, pan))

    K, C = kick(), clap(rng)
    HC, HO = hat(rng), hat(rng, open_=True)
    # chord progression (one chord per bar): Am - F - C - G, roots for the bass
    prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [52, 55, 60]), (55, [55, 59, 62])]
    bar = 4 * BEAT
    nbars = int(np.ceil(secs / bar)) + 1
    intro = 2 * bar  # drums enter after two bars of pad + bass
    for b in range(nbars):
        t0 = b * bar
        root, chord = prog[b % 4]
        # pad: detuned saws, low-passed, long attack
        n = int(bar * SR)
        pad = sum(saw(midi(m), n, 0.004) for m in chord) / 3
        pad = lowpass(pad, 900 + 500 * (b % 2)) * env(n, a=0.25, d=9, sus=0.8, rel=0.2) * 0.22
        put(pad, t0, -0.3)
        put(pad, t0 + 0.011, 0.3)
        # bass: eighth notes, octave bounce
        for k in range(8):
            m = root - 12 + (12 if k % 2 else 0)
            nn = int(BEAT / 2 * SR)
            sb = saw(midi(m), nn, 0.002)
            sb = lowpass(sb, 380 + 900 * np.exp(-np.arange(nn) / SR * 14)) * env(nn, a=0.003, d=0.12, sus=0.35, rel=0.03)
            put(sb, t0 + k * BEAT / 2, 0, 0.55 if t0 >= intro else 0.35)
        if t0 < intro:
            continue
        for k in range(4):
            put(K, t0 + k * BEAT, 0, 0.9)
            if k in (1, 3):
                put(C, t0 + k * BEAT, 0.05, 0.75)
        for k in range(8):
            put(HO if k % 2 else HC, t0 + k * BEAT / 2, 0.25 if k % 2 else -0.2, 0.8)
        # arp sparkle on the off-bars
        if b % 2:
            for k in range(8):
                m = chord[k % 3] + 12
                nn = int(BEAT / 2 * SR)
                tone = np.sin(2 * np.pi * midi(m) * np.arange(nn) / SR) * env(nn, a=0.002, d=0.09) * 0.07
                put(tone, t0 + k * BEAT / 2, 0.4 if k % 2 else -0.4)
    # risers into each hit, and a low boom on it
    for h in hits:
        n = int(1.2 * SR)
        t = np.arange(n) / SR
        rs = rng.standard_normal(n)
        rs = lowpass(rs, 400 + 6000 * (t / 1.2) ** 2) * (t / 1.2) ** 2 * 0.25
        put(rs, max(0, h - 1.2), 0)
        boom = np.sin(2 * np.pi * np.cumsum(40 + 60 * np.exp(-t * 9)) / SR) * np.exp(-t * 2.8) * 0.7
        put(boom, h, 0)
    mix = np.stack([L, R], 1)[: int(secs * SR)]
    # fade in / out, soft clip, normalise
    n = len(mix)
    fade = np.ones(n)
    fi, fo = int(0.3 * SR), int(2.5 * SR)
    fade[:fi] = np.linspace(0, 1, fi)
    fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
    mix *= fade[:, None]
    mix = np.tanh(mix * 1.3)
    mix /= np.max(np.abs(mix)) / 0.89
    pcm = (mix * 32767).astype('<i2')
    with wave.open(out, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print('wrote', out, f'{secs:.1f}s')


if __name__ == '__main__':
    main()
