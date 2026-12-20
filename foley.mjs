// Run `node foley.mjs` from the project root. No audio assets or packages.
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const rate = 48000,
  frames = 30 * rate,
  tau = 2 * Math.PI;
const at = (t) => Math.round(t * rate);
const stereo = () => [new Float64Array(frames), new Float64Array(frames)];
const dry = stereo();
let seed = 0x83578a6d;
function random() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}
const between = (a, b) => a + random() * (b - a);
const noise = () => random() + random() + random() - 1.5;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const pan = (p) => [Math.sqrt((1 - p) * 0.5), Math.sqrt((1 + p) * 0.5)];

// Bandpass with unit RMS for unit white input. The source of the rush is
// an irregular succession of overlapping splashes, not a bed of white noise.
function band(hz, q) {
  const w = (tau * hz) / rate,
    a = Math.sin(w) / (2 * q);
  const b = Math.sqrt(a / (1 + a)),
    u = (2 * Math.cos(w)) / (1 + a),
    v = (1 - a) / (1 + a);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  return (x) => {
    const y = b * (x - x2) + u * y1 - v * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}
function scatter(t, p, g, hz, q, attack, decay) {
  const filter = band(hz, q),
    [l, r] = pan(p);
  const rise = Math.exp(-1 / (attack * rate)),
    fall = Math.exp(-1 / (decay * rate));
  const end = Math.min(frames, at(t + decay * 7));
  let a = 1,
    d = g;
  for (let i = at(t); i < end; i++) {
    const s = filter(noise()) * (1 - a) * d;
    dry[0][i] += s * l;
    dry[1][i] += s * r;
    a *= rise;
    d *= fall;
  }
}

// A trapped air pocket contracts as it rises. Approximate the Minnaert
// resonance of a bubble of radius r (mm), with a very short, lossy decay.
// Variable contact time and damping keep the individual pops unpitched.
function pocket(t, p, g, radius, life = 1) {
  const f = 3260 / radius,
    [l, r] = pan(p);
  const decay = (life * between(5, 10)) / (f + 380),
    rise = between(0.2, 0.6) / f;
  const bend = between(0.07, 0.29),
    end = Math.min(frames, at(t + decay * 7));
  const fade = Math.exp(-1 / (decay * rate)),
    onset = Math.exp(-1 / (rise * rate));
  let a = 1,
    d = 1,
    phase = between(0, Math.PI);
  for (let i = at(t); i < end; i++) {
    phase += ((tau * f) / rate) * (1 + bend * (1 - d));
    const s = g * Math.sin(phase) * d * (1 - a);
    dry[0][i] += s * l;
    dry[1][i] += s * r;
    d *= fade;
    a *= onset;
  }
}

// Rim impact, collapse of a little water cavity, then its smaller satellites.
function drop(t, p, g, size = 1) {
  scatter(t, p, g * 0.55, between(260, 440) / size, 1.5, 0.001, 0.013);
  scatter(t, p, g * 0.38, between(1650, 2850) / size, 1.1, 0.0006, 0.006);
  const close = t + between(0.007, 0.017) * size;
  pocket(close, p, g * 1.3, between(3.6, 5.6) * size, 1.5);
  scatter(close, p, g * 0.31, between(680, 1140) / size, 2, 0.001, 0.018);
  for (let n = 0; n < 7; n++) {
    const delay = between(0.002, 0.062) * size;
    pocket(
      close + delay,
      clamp(p + between(-0.11, 0.11), -0.96, 0.96),
      g * between(0.1, 0.56) * Math.exp(-delay * 27),
      between(1.3, 3.1) * size,
    );
  }
}

// Smooth six-second pressure curve. The pre-contact trickle has much less
// spray than the sheet that fans off the spoon. No metrical drop sequence.
const pulse = [
  [0.2, 0],
  [0.45, 0.12],
  [0.8, 0.19],
  [0.85, 0.35],
  [0.92, 0.6],
  [1.26, 0.48],
  [1.74, 0.64],
  [2.1, 0.71],
  [2.52, 0.94],
  [2.8, 1],
  [3.07, 0.89],
  [3.38, 0.99],
  [3.56, 0.89],
  [3.9, 0.55],
  [4.22, 0.21],
  [4.48, 0],
];
const quiet = [
  [0.08, 0],
  [0.62, 0.102],
  [1.53, 0.074],
  [2.54, 0.11],
  [3.66, 0.08],
  [4.55, 0.108],
  [5.06, 0.07],
  [5.55, 0],
];
function pressure(curve, t) {
  for (let k = 1; k < curve.length; k++) {
    const [a, x] = curve[k - 1],
      [b, y] = curve[k];
    if (t <= b) return x + (y - x) * ease((t - a) / (b - a));
  }
  return 0;
}
function scene(index) {
  const start = index * 6,
    plot = index === 3,
    left = index === 2;
  const center = (t) =>
    left ? -0.67 : plot ? 0.34 * Math.sin(t * 1.4 - 1.2) : -0.04 + 0.07 * Math.sin(2 * t);
  const pos = (t, w) => clamp(center(t) + between(-w, w) * (left ? 0.61 : 1), -0.97, 0.97);
  const flow = (t) => pressure(plot ? quiet : pulse, t);
  // Broad, slowly changing basin wash below the brighter liquid detail.
  for (let t = 0.1; t < 5.6; t += between(0.009, 0.032)) {
    const a = flow(t);
    if (!a) continue;
    const p = pos(t, 0.39),
      g = a * between(0.46, 1.16);
    scatter(
      start + t,
      p,
      g * 0.87,
      between(175, 400),
      between(0.9, 2),
      0.018,
      between(0.04, 0.094),
    );
    scatter(
      start + t,
      pos(t, 0.52),
      g * 0.53,
      between(470, 1080),
      between(1, 2.1),
      0.009,
      between(0.021, 0.065),
    );
  }
  // Small, correlated bursts of entrained air and broken sheets of water.
  for (let t = 0.2; t < 5.56; t += between(0.001, 0.005)) {
    const a = flow(t);
    if (!a || (plot && random() < 0.6)) continue;
    const p = pos(t, 0.59),
      g = a * between(0.15, 1.1) * (plot ? 0.56 : t < 0.85 ? 0.42 : 1);
    // The air gaps are larger in the folds of the sheet than at its edges.
    const fold = 1 + 0.15 * Math.sin(15 * t + Math.sin(21 * t)) + 0.09 * Math.sin(32 * t);
    const radius = between(1.18, 6.45) * fold;
    scatter(
      start + t,
      p,
      g * 0.75,
      3260 / radius,
      between(1.4, 3.6),
      0.0015,
      between(0.005, 0.014),
    );
    scatter(
      start + t,
      p,
      g * 0.48,
      between(1930, 4090),
      between(1, 2.6),
      0.001,
      between(0.004, 0.012),
    );
    for (let n = 0; n < 8; n++) {
      const r = radius * between(0.55, 1.38);
      pocket(start + t + between(0, 0.023), p, g * between(0.24, 0.82), r);
    }
  }
  if (plot) {
    for (const [t, g] of [
      [0.72, 0.3],
      [2.16, 0.37],
      [3.8, 0.28],
      [4.89, 0.31],
    ])
      drop(start + t, pos(t, 0.09), g, between(0.8, 1.26));
    return;
  }
  // Initial collision: broad, damped flex of wet metal, no ringing bell.
  const hit = start + 0.85,
    p = center(0.85);
  scatter(hit, p, 1.6, 345, 2.4, 0.0018, 0.049);
  scatter(hit, p, 1.15, 1450, 1.4, 0.001, 0.042);
  for (const [hz, q, g] of [
    [632, 19, 0.54],
    [1115, 24, 0.44],
    [2032, 28, 0.32],
    [3340, 31, 0.15],
  ])
    scatter(hit, p, g, hz, q, 0.0012, 0.032);
  drop(hit + 0.008, p, 2.65, 1.16);
  for (const [t, g, size] of [
    [0.36, 0.46, 0.79],
    [1.23, 1.72, 1.19],
    [1.94, 1.53, 0.87],
    [2.64, 1.78, 1.04],
    [3.34, 1.64, 1.18],
    [4.22, 1.08, 1.02],
    [4.62, 0.91, 1.13],
    [5.18, 0.6, 0.78],
  ])
    drop(start + t + between(-0.052, 0.052), pos(t, 0.36), g, size * between(0.94, 1.06));
}
for (let k = 0; k < 5; k++) scene(k);

// Subdued steel coloration in the early reflections only. The short,
// progressively darker diffuse tail dies out well before the next shot.
function lowpass(hz) {
  const k = 1 - Math.exp((-tau * hz) / rate);
  let y = 0;
  return (x) => (y += k * (x - y));
}
const mix = stereo();
for (let c = 0; c < 2; c++) {
  const rim = band(791, 9),
    wall = band(1706, 13),
    damp = lowpass(3200),
    dark = lowpass(1450);
  const early = new Float64Array(frames),
    late = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    const x = dry[c][i] * 0.72 + dry[1 - c][i] * 0.28;
    early[i] = damp(x + 0.045 * rim(x) + 0.023 * wall(x));
    late[i] = dark(early[i]);
  }
  const out = mix[c];
  out.set(dry[c]);
  for (let n = 0; n < 64; n++) {
    const delay =
      n < 5
        ? [0.0018, 0.0031, 0.0053, 0.0087, 0.0123][n] + between(-0.00039, 0.00039)
        : 0.013 + (n - 5 + random()) * 0.0044;
    const d = at(delay),
      src = n < 5 ? early : late;
    const gain = (random() < 0.5 ? -1 : 1) * (n < 5 ? 0.117 : 0.064) * Math.exp(-delay / 0.054);
    for (let i = d; i < frames; i++) out[i] += src[i - d] * gain;
  }
  // Roll off the very top and remove DC and subsonic movement.
  const dc = lowpass(75),
    air = lowpass(6700),
    silk = lowpass(8100);
  for (let i = 0; i < frames; i++) {
    const s = out[i];
    out[i] = silk(air(s - dc(s))) * ease((frames - i) / at(0.32));
  }
}
const db = (x) => 20 * Math.log10(x);
let energy = 0,
  peak = 0;
for (const channel of mix)
  for (const x of channel) {
    energy += x * x;
    peak = Math.max(peak, Math.abs(x));
  }
const level = 10 ** (-29 / 20) / Math.sqrt(energy / (frames * 2));
assert(peak * level < 0.96, 'Unexpected transient: inspect the mix before export');
const wav = Buffer.alloc(44 + 4 * frames);
wav.write('RIFF', 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(4 * frames, 40);
for (let i = 0; i < frames; i++)
  for (let c = 0; c < 2; c++) {
    const sample = mix[c][i] * level * 32767;
    // Taper dither to digital black during the deliberate gaps.
    const dither = (random() - random()) * clamp(Math.abs(sample) / 4);
    wav.writeInt16LE(Math.round(sample + dither), 44 + 4 * i + 2 * c);
  }
const folder = new URL('./cache/', import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL('foley.wav', folder), wav);
console.log(
  `foley.wav: ${frames} stereo frames, ${rate} Hz, 16-bit PCM, -29 dBFS RMS, ${db(peak * level).toFixed(2)} dBFS peak`,
);
