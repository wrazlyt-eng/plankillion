/** Tiny synthesized sound effects (no audio files). Muted until the player turns sound on. */
let ctx: AudioContext | null = null;
let enabled = false;

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (on && !ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (on) void ctx?.resume();
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.15, slideTo?: number) {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(start: number, dur: number, gain = 0.2, lowpass = 1200) {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  creak() {
    if (!enabled) return;
    tone(140, 0, 0.35, 'sawtooth', 0.05, 90);
    tone(180, 0.12, 0.3, 'sawtooth', 0.04, 120);
  },
  coin() {
    if (!enabled) return;
    tone(988, 0, 0.08, 'square', 0.06);
    tone(1319, 0.08, 0.22, 'square', 0.06);
  },
  chime() {
    if (!enabled) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.35, 'triangle', 0.12));
  },
  wrong() {
    if (!enabled) return;
    tone(220, 0, 0.25, 'triangle', 0.12, 160);
    tone(160, 0.2, 0.35, 'triangle', 0.12, 110);
  },
  splash() {
    if (!enabled) return;
    noise(0, 0.7, 0.35, 900);
    tone(400, 0, 0.3, 'sine', 0.08, 80);
  },
  ahoy() {
    if (!enabled) return;
    // jaunty little sea-shanty flourish
    [[392, 0], [523, 0.1], [659, 0.2], [587, 0.32], [784, 0.44]].forEach(([f, t]) => tone(f, t, 0.16, 'square', 0.05));
  },
  patter() {
    if (!enabled) return;
    // quick boot steps on the deck while he runs
    for (let i = 0; i < 16; i++) noise(0.35 + i * 0.17, 0.04, 0.12, 500 + (i % 2) * 250);
  },
  chest() {
    if (!enabled) return;
    tone(392, 0, 0.15, 'triangle', 0.1);
    tone(523, 0.12, 0.15, 'triangle', 0.1);
    tone(659, 0.24, 0.15, 'triangle', 0.1);
    tone(1047, 0.36, 0.5, 'triangle', 0.12);
  },
};
