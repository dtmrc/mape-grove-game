// Town ambient music, tracker style (2026-12-17). A handful of tiny instrument samples is synthesized into AudioBuffers
// at load (no audio files, ~0 bytes in the bundle) and note patterns play them back at different rates, like a PS1/PS2
// sequenced soundtrack. Two original pieces for the town: a playful acoustic day piece (mood reference diet gave:
// Upright T-Rex Music "Buzzing Bramble") and an airy ambient night piece (mood reference: Halftribe "Anagram").
// Sections add and drop layers; the piece crossfades by the game clock and fades with distance from town.
// Everything plays through the game's one AudioContext (Sfx.audio()) and its master gain, so mute (M) applies.
// Ducks under the car radio, dialogs, pause and police chases; silent indoors and away from town.
import { Sfx, glide } from './sfx.js';

export const MUSIC_ENABLED = true;
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#5' -> 78 */
export function N(s) { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const ftom = (f) => 69 + 12 * Math.log2(f / 440);
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// ---------------------------------------------------------------- sample bank (synthesized once, low rate) ----
const SR = 22050;   // sample rate of the instrument samples: small, and a touch of that console grit
function ks(f, dur, damp, bright, seed) {   // Karplus-Strong plucked string
  const n = Math.floor(SR * dur), d = new Float32Array(n), p = Math.max(2, Math.round(SR / f)), buf = new Float32Array(p), r = rng(seed);
  for (let i = 0; i < p; i++) buf[i] = r() * 2 - 1;
  let lp = 0; for (let i = 0; i < p; i++) { lp += (buf[i] - lp) * bright; buf[i] = lp; }   // softer pick
  for (let i = 0, j = 0; i < n; i++) { const a = buf[j], b = buf[(j + 1) % p]; d[i] = a; buf[j] = (a + b) * 0.5 * damp; j = (j + 1) % p; }
  return { d, root: ftom(SR / p) };
}
function partials(f, dur, list, click = 0) {   // decaying sine partials [ratio, amp, decay s]; optional mallet click
  const n = Math.floor(SR * dur), d = new Float32Array(n);
  for (const [k, a, dec] of list) { const w = 2 * Math.PI * f * k / SR; for (let i = 0; i < n; i++) d[i] += a * Math.sin(w * i) * Math.exp(-i / SR / dec); }
  if (click) { const r = rng(7); for (let i = 0; i < SR * 0.006; i++) d[i] += (r() * 2 - 1) * click * (1 - i / (SR * 0.006)); }
  for (let i = 0; i < 40; i++) d[i] *= i / 40;
  return { d, root: ftom(f) };
}
// seamless 1 s loops: every frequency is a whole number of cycles per second, so the loop point never clicks
function loopTone(cyc, harm, opts = {}) {
  const n = SR, d = new Float32Array(n), det = opts.detune || [0], vib = opts.vib || 0, r = rng(11);
  for (const dc of det) for (let k = 1; k <= harm.length; k++) {
    const a = harm[k - 1]; if (!a) continue; const ph = r() * 6.283;
    for (let i = 0; i < n; i++) { const t = i / SR; d[i] += a * Math.sin(2 * Math.PI * (cyc + dc) * k * t + ph + vib * k * Math.sin(2 * Math.PI * 5 * t)); }
  }
  if (opts.breath) { const r2 = rng(3); let lp = 0, hp = 0; for (let i = 0; i < n; i++) { const w = r2() * 2 - 1; lp += (w - lp) * 0.35; hp = lp - hp * 0.2; d[i] += hp * opts.breath * (0.7 + 0.3 * Math.sin(2 * Math.PI * 5 * i / SR)); } }
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] /= pk || 1;
  return { d, root: ftom(cyc), loop: true };
}
function drum(kind) {
  const r = rng(kind.length * 977), n = Math.floor(SR * ({ kick: 0.45, tick: 0.03, shaker: 0.09, snap: 0.25, block: 0.12, air: 2 })[kind]), d = new Float32Array(n);
  let lp = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = r() * 2 - 1;
    if (kind === 'kick') { const ph = 2 * Math.PI * (48 * t + (110 / 22) * (1 - Math.exp(-t * 22))); d[i] = Math.sin(ph) * Math.exp(-t * 7) + w * 0.05 * Math.exp(-t * 120); }
    else if (kind === 'tick') { d[i] = (w - prev) * Math.exp(-t * 260); prev = w; }
    else if (kind === 'shaker') { const hp = w - prev; prev = w; d[i] = hp * 0.6 * Math.min(1, t / 0.02) * Math.exp(-Math.max(0, t - 0.02) * 60); }
    else if (kind === 'snap') { lp += (w - lp) * 0.5; const hp = lp - prev; prev = lp; d[i] = hp * 1.4 * Math.exp(-t * 28) + Math.sin(2 * Math.PI * 1150 * t) * 0.25 * Math.exp(-t * 60); }
    else if (kind === 'block') d[i] = (Math.sin(2 * Math.PI * 820 * t) + 0.5 * Math.sin(2 * Math.PI * 2240 * t) * Math.exp(-t * 40)) * Math.exp(-t * 32);
    else if (kind === 'air') { lp += (w - lp) * 0.08; d[i] = lp * 2.5; }
  }
  if (kind === 'air') { const x = Math.floor(SR * 0.2); for (let i = 0; i < x; i++) { const k = i / x; d[i] = d[i] * k + d[n - x + i] * (1 - k); } return { d: d.subarray(0, n - x), root: 60, loop: true }; }
  return { d, root: 60 };
}
export function makeBank() {
  return {
    uke: ks(mtof(60), 1.4, 0.996, 0.55, 1),
    pizz: ks(mtof(43), 0.9, 0.985, 0.3, 2),
    guitar: ks(mtof(48), 2.2, 0.997, 0.45, 5),
    marimba: partials(mtof(60), 0.9, [[1, 1, 0.35], [3.9, 0.35, 0.06], [9.2, 0.08, 0.02]], 0.15),
    glock: partials(mtof(84), 1.6, [[1, 1, 0.7], [2.76, 0.35, 0.18], [5.4, 0.15, 0.07]], 0.1),
    glass: partials(mtof(72), 2.0, [[1, 1, 0.9], [2, 0.25, 0.25], [3.01, 0.18, 0.12], [4.2, 0.06, 0.05]]),
    flute: loopTone(523, [1, 0.22, 0.09, 0.03], { vib: 0.006, breath: 0.09 }),
    pad: loopTone(131, [1, 0.5, 0.3, 0.2, 0.12, 0.08, 0.05, 0.03], { detune: [0, 0.5, -0.5] }),
    swell: loopTone(262, [1, 0, 0.11, 0, 0.04, 0, 0.015], { detune: [0, 1] }),
    sub: loopTone(55, [1, 0.25, 0.06]),
    kick: drum('kick'), tick: drum('tick'), shaker: drum('shaker'), snap: drum('snap'), block: drum('block'), air: drum('air'),
  };
}

// ---------------------------------------------------------------- the two pieces ----
// A piece is a tracker song: bpm, 16 steps a bar, channels (sample + mix), an arrangement of 8-bar sections that turn
// layers on and off, and per-layer pattern functions that return a bar's notes: [step, midi, lenSteps, vel].
const C = (bass, chord, pool) => ({ bass, chord, pool });
const M = (rows) => rows.map((bar) => bar.map(([s, n, l]) => [s, N(n), l]));

// NIGHT "Porch Light Static": D major/lydian, 78 bpm, chords every 2 bars, airy pads, delayed glass plucks,
// a soft half-time beat with ticks, a slow swell lead and a sub. (Mood after Halftribe; original notes.)
const NC = {
  D: C(38, [57, 61, 64, 66], [66, 69, 73, 76, 81]), Bm: C(35, [57, 62, 64, 66], [71, 74, 76, 78, 81]),
  G: C(43, [59, 62, 66, 69], [69, 71, 74, 78, 81]), Asus: C(45, [57, 59, 64, 66], [76, 78, 81, 83, 86]),
  Fsm: C(42, [57, 61, 64, 69], [73, 76, 78, 81, 85]), Em: C(40, [55, 59, 62, 66], [69, 71, 74, 76, 79]),
  A: C(45, [57, 61, 64, 67], [73, 76, 79, 81, 85]),
};
const NIGHT = {
  id: 'night', bpm: 78, swing: 0, mix: 0.9, rev: 0.55, dly: 0.42, dlySteps: 3,
  ch: {
    pad: { s: 'pad', g: 0.1, rev: 1, pan: 0, a: 2.6, r: 3.5 }, air: { s: 'air', g: 0.05, rev: 0.4, a: 3, r: 4 },
    sub: { s: 'sub', g: 0.15, rev: 0, a: 0.05, r: 0.6 }, arp: { s: 'glass', g: 0.14, rev: 0.8, dly: 1, pan: 0.25, r: 0.8 },
    lead: { s: 'swell', g: 0.124, rev: 0.9, dly: 0.6, pan: -0.15, a: 0.5, r: 1.6 },
    kick: { s: 'kick', g: 0.26, rev: 0.1 }, tick: { s: 'tick', g: 0.6, rev: 0.3, pan: 0.3 },
    shaker: { s: 'shaker', g: 0.17, rev: 0.4, pan: -0.3 }, snap: { s: 'snap', g: 0.25, rev: 1, dly: 0.4 },
  },
  prog: { A: ['D', 'D', 'Bm', 'Bm', 'G', 'G', 'Asus', 'Asus'], B: ['G', 'G', 'Fsm', 'Fsm', 'Em', 'Em', 'Asus', 'A'] },
  chords: NC,
  mel: {
    A: M([[[0, 'A5', 10], [10, 'F#5', 6]], [[0, 'E5', 16]], [[0, 'D5', 8], [8, 'F#5', 8]], [[0, 'B5', 12], [12, 'A5', 4]],
      [[0, 'A5', 6], [6, 'B5', 4], [10, 'D6', 6]], [[0, 'C#6', 16]], [[0, 'B5', 8], [8, 'A5', 8]], [[0, 'E5', 16]]]),
    B: M([[[0, 'D6', 8], [8, 'B5', 8]], [[0, 'A5', 16]], [[0, 'C#6', 6], [6, 'A5', 4], [10, 'E5', 6]], [[0, 'F#5', 16]],
      [[0, 'G5', 8], [8, 'B5', 8]], [[0, 'D6', 12], [12, 'B5', 4]], [[0, 'A5', 16]], [[0, 'C#6', 8], [8, 'E6', 8]]]),
  },
  // sections: [progression, layers]; the song loops back to `loop`
  form: [['A', 'pad air'], ['A', 'pad air arp'], ['A', 'pad arp sub ticks'], ['B', 'pad arp sub beat lead'],
    ['A', 'pad arp sub beat lead'], ['B', 'pad sub lead air'], ['A', 'pad arp air']],
  loop: 1,
  arps: [[0, 2, 4, 3, 1, 3, 2, 4], [0, -1, 2, 4, -1, 3, 1, -1], [4, 3, 1, 2, 0, 2, 3, -1], [1, 2, 4, -1, 3, 0, 2, -1]],
  bar(ctx) {
    const { sec, bi, chord, r, ev, has } = ctx;
    if (has('pad') && bi % 2 === 0) for (const m of chord.chord) ev('pad', 0, m, 32.5, 0.9 + r() * 0.1);
    if (has('air') && bi === 0) ev('air', 0, 60, 16 * 8, 1);
    if (has('sub')) { ev('sub', 0, chord.bass, bi % 2 ? 10 : 14, 1); if (bi % 2) ev('sub', 12, chord.bass + 7, 4, 0.6); }
    if (has('arp')) {
      const pat = NIGHT.arps[(sec.pass * 3 + sec.i) % NIGHT.arps.length];
      for (let k = 0; k < 8; k++) { const ix = pat[k]; if (ix < 0 || r() < 0.12) continue; ev('arp', k * 2, chord.pool[ix], 3, 0.55 + r() * 0.45); }
    }
    if (has('ticks') || has('beat')) {
      for (let s = 0; s < 16; s++) if (r() < (s % 4 === 2 ? 0.9 : 0.45)) ev('tick', s, 60, 1, (s % 2 ? 0.4 : 0.75) * (0.6 + r() * 0.4));
      for (const s of [2, 6, 10, 14]) ev('shaker', s, 60, 1, 0.6 + r() * 0.3);
    }
    if (has('beat')) {
      ev('kick', 0, 60, 1, 1); if (r() < 0.6) ev('kick', 10, 60, 1, 0.75); if (bi % 4 === 3 && r() < 0.5) ev('kick', 7, 60, 1, 0.5);
      ev('snap', 8, 60, 1, 0.9);
    }
    if (has('lead')) for (const [s, m, l] of NIGHT.mel[sec.prog][bi]) ev('lead', s, m, l, 0.85 + r() * 0.15);
  },
};

// DAY "Bramble Lane": F major, 116 bpm, bouncy ukulele strums, pizzicato bass, marimba, glockenspiel, a soft flute
// lead, finger snaps, shaker and woodblock. (Mood after Upright T-Rex Music's playful acoustic style; original notes.)
const DC = {
  F: C(41, [60, 65, 69, 72], [65, 69, 72, 77, 81]), CE: C(40, [60, 64, 67, 72], [64, 67, 72, 76, 79]),
  C: C(36, [60, 64, 67, 72], [64, 67, 72, 76, 79]), Dm: C(38, [62, 65, 69, 74], [62, 65, 69, 74, 77]),
  Bb: C(34, [62, 65, 70, 74], [62, 65, 70, 74, 77]), Am: C(33, [60, 64, 69, 72], [64, 69, 72, 76, 81]),
  Gm: C(43, [62, 67, 70, 74], [62, 67, 70, 74, 79]), FA: C(45, [60, 65, 69, 72], [65, 69, 72, 77, 81]),
};
const DAY = {
  id: 'day', bpm: 116, swing: 0.12, mix: 0.8, rev: 0.22, dly: 0.18, dlySteps: 3,
  ch: {
    uke: { s: 'uke', g: 0.19, rev: 0.4, pan: -0.25, r: 0.15 }, pizz: { s: 'pizz', g: 0.54, rev: 0.2, r: 0.1 },
    marimba: { s: 'marimba', g: 0.25, rev: 0.5, pan: 0.3, r: 0.2 }, glock: { s: 'glock', g: 0.11, rev: 0.8, dly: 0.8, pan: 0.35, r: 0.5 },
    lead: { s: 'flute', g: 0.14, rev: 0.7, dly: 0.35, pan: -0.05, a: 0.04, r: 0.12 },
    kick: { s: 'kick', g: 0.2, rev: 0.1 }, snap: { s: 'snap', g: 0.44, rev: 0.5, pan: 0.15 },
    shaker: { s: 'shaker', g: 0.3, rev: 0.3, pan: 0.35 }, block: { s: 'block', g: 0.135, rev: 0.5, pan: -0.4 },
  },
  prog: { A: ['F', 'CE', 'Dm', 'Bb', 'F', 'C', ['Bb', 'C'], 'F'], B: ['Bb', 'C', 'Am', 'Dm', 'Gm', 'C', ['FA', 'Bb'], 'C'] },
  chords: DC,
  mel: {
    A: M([[[0, 'C5', 2], [2, 'F5', 2], [4, 'A5', 4], [8, 'G5', 2], [10, 'A5', 2], [12, 'C6', 4]],
      [[0, 'Bb5', 4], [4, 'A5', 2], [6, 'G5', 6], [12, 'E5', 4]],
      [[0, 'F5', 2], [2, 'E5', 2], [4, 'D5', 4], [8, 'A5', 4], [12, 'F5', 4]],
      [[0, 'D5', 6], [6, 'F5', 2], [8, 'Bb5', 8]],
      [[0, 'A5', 2], [2, 'Bb5', 2], [4, 'C6', 4], [8, 'A5', 2], [10, 'F5', 2], [12, 'C6', 4]],
      [[0, 'E6', 4], [4, 'D6', 2], [6, 'C6', 6], [12, 'G5', 4]],
      [[0, 'Bb5', 4], [4, 'D6', 4], [8, 'C6', 4], [12, 'E5', 4]],
      [[0, 'F5', 10]]]),
    B: M([[[0, 'D6', 4], [4, 'C6', 2], [6, 'Bb5', 2], [8, 'F5', 8]],
      [[0, 'E5', 2], [2, 'G5', 2], [4, 'C6', 4], [8, 'Bb5', 2], [10, 'A5', 2], [12, 'G5', 4]],
      [[0, 'A5', 6], [6, 'C6', 2], [8, 'E6', 8]],
      [[0, 'D6', 4], [4, 'A5', 4], [8, 'F5', 4], [12, 'D5', 4]],
      [[0, 'Bb5', 2], [2, 'A5', 2], [4, 'G5', 4], [8, 'D5', 4], [12, 'G5', 4]],
      [[0, 'E5', 4], [4, 'G5', 4], [8, 'Bb5', 4], [12, 'C6', 4]],
      [[0, 'A5', 4], [4, 'C6', 4], [8, 'D6', 4], [12, 'D6', 2], [14, 'C6', 2]],
      [[0, 'C6', 8], [8, 'G5', 4], [12, 'E5', 4]]]),
  },
  form: [['A', 'uke pizz'], ['A', 'uke pizz marimba lite'], ['A', 'uke pizz perc lead'], ['B', 'uke pizz perc lead glock'],
    ['A', 'uke pizz lite marmel'], ['B', 'uke pizz perc glock marimba']],
  loop: 1,
  bar(ctx) {
    const { sec, bi, chord, chords, r, ev, has } = ctx;
    if (has('uke')) {   // strum: [step, down?, notes]; a down-strum plays low to high 14 ms apart, an up-strum the top three high to low
      const pat = sec.pass % 2 ? [[0, 1], [3, 0], [6, 1], [8, 1], [10, 0], [11, 0], [14, 0]] : [[0, 1], [3, 0], [6, 1], [8, 1], [11, 0], [14, 0]];
      for (const [s, dn] of pat) {
        const c = chords[s < 8 ? 0 : chords.length - 1], ns = dn ? c.chord : c.chord.slice(1).reverse();
        ns.forEach((m, j) => ev('uke', s + j * 0.11, m, dn ? 3 : 2, (dn ? 0.9 : 0.6) * (0.85 + r() * 0.15)));
      }
    }
    if (has('pizz')) {
      const a = chords[0], b = chords[chords.length - 1];
      ev('pizz', 0, a.bass, 3, 1); ev('pizz', 6, a.bass + 7, 2, 0.75);
      ev('pizz', 8, b.bass + (b === a ? 12 : 0), 3, 0.9); if (r() < 0.7) ev('pizz', 14, b.bass + 7, 2, 0.6);
    }
    if (has('marimba')) for (let k = 0; k < 8; k++) { if (r() < 0.2) continue; const c = chords[k < 4 ? 0 : chords.length - 1]; ev('marimba', k * 2, c.pool[[0, 2, 1, 3, 2, 4, 3, 1][k]], 2, 0.6 + r() * 0.3); }
    if (has('lite') || has('perc')) {
      for (let s = 0; s < 16; s++) ev('shaker', s, 60, 1, (s % 4 === 2 ? 1 : s % 2 ? 0.45 : 0.7) * (0.7 + r() * 0.3));
      ev('snap', 4, 60, 1, 0.9); ev('snap', 12, 60, 1, 0.9);
    }
    if (has('perc')) {
      ev('kick', 0, 60, 1, 1); ev('kick', 8, 60, 1, 0.8); if (r() < 0.35) ev('kick', 10, 60, 1, 0.5);
      if (bi % 2 === 1) ev('block', 14, 60, 1, 0.8); if (bi === 7) { ev('block', 13, 67, 1, 0.6); ev('block', 15, 72, 1, 0.7); }
    }
    if (has('lead')) for (const [s, m, l] of DAY.mel[sec.prog][bi]) ev('lead', s, m, l, 0.8 + r() * 0.2);
    if (has('marmel')) for (const [s, m, l] of DAY.mel.A[bi]) { ev('marimba', s, m, l, 0.95); if (l >= 4) ev('marimba', s + 1, m, 1, 0.45); }   // tremolo-ish repeat on long notes
    if (has('glock')) {   // little bee-buzz grace notes and answers in the gaps of the melody
      const top = chords[chords.length - 1].pool;
      if (bi % 2 === 1) { ev('glock', 12, top[4], 1, 0.6); ev('glock', 12.5, top[3], 1, 0.5); ev('glock', 13, top[4], 1, 0.6); ev('glock', 14, top[2], 2, 0.8); }
      else if (r() < 0.5) ev('glock', 10, top[3], 2, 0.6);
    }
  },
};
export const PIECES = { day: DAY, night: NIGHT };

// ---------------------------------------------------------------- engine (also runs in an OfflineAudioContext) ----
export function makeMusicEngine(ctx, out, opts = {}) {
  const bank = opts.bank || makeBank(), bufs = {};
  for (const k in bank) { const b = ctx.createBuffer(1, bank[k].d.length, SR); b.getChannelData(0).set(bank[k].d); bufs[k] = b; }
  const vol = ctx.createGain(); vol.gain.value = opts.vol ?? 0; vol.connect(out);
  // shared space: a synthesized reverb tail and a filtered feedback delay
  const rev = ctx.createConvolver(); {
    const len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate), r = rng(99);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((r() * 2 - 1) - lp) * (0.6 - 0.45 * t); d[i] = lp * Math.pow(1 - t, 2.4) * (i < 200 ? i / 200 : 1); } }
    rev.buffer = ir;
  }
  const revOut = ctx.createGain(); revOut.gain.value = 0.5; rev.connect(revOut); revOut.connect(vol);
  const dly = ctx.createDelay(2), fb = ctx.createGain(), dlp = ctx.createBiquadFilter(), dOut = ctx.createGain();
  dlp.type = 'lowpass'; dlp.frequency.value = 2600; fb.gain.value = 0.45; dOut.gain.value = 0.5;
  dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(dOut); dOut.connect(vol); dOut.connect(rev);
  const MAXV = 40; let live = 0;
  const E = { vol, played: 0, dropped: 0, pieces: {}, get live() { return live; } };

  function makeState(P) {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(vol);
    const rs = ctx.createGain(); rs.gain.value = P.rev; rs.connect(rev);
    const ds = ctx.createGain(); ds.gain.value = P.dly; ds.connect(dly);
    const ch = {};
    for (const k in P.ch) {
      const c = P.ch[k], g = ctx.createGain(); g.gain.value = c.g * P.mix;
      let last = g; if (c.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = c.pan; g.connect(p); last = p; }
      last.connect(out);
      if (c.rev) { const s = ctx.createGain(); s.gain.value = c.rev; last.connect(s); s.connect(rs); }
      if (c.dly) { const s = ctx.createGain(); s.gain.value = c.dly; last.connect(s); s.connect(ds); }
      ch[k] = { ...c, node: g };
    }
    return { P, out, ch, q: [], on: false, w: 0, bar: 0, t0: 0, next: 0, r: rng((opts.seed || 1) * 7 + (P.id === 'day' ? 1 : 2)) };
  }
  const st = { day: makeState(DAY), night: makeState(NIGHT) }; E.pieces = st;

  function play(S, k, t, m, dur, vel) {
    const c = S.ch[k]; if (!c) return;
    if (live >= MAXV) { E.dropped++; return; }
    const smp = bank[c.s], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = bufs[c.s]; src.playbackRate.value = Math.pow(2, (m - smp.root) / 12);
    if (smp.loop) src.loop = true;
    const a = c.a || 0.003, rel = c.r || 0.1, end = t + Math.max(dur, a + 0.02);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + a);
    g.gain.setValueAtTime(vel, end); g.gain.setTargetAtTime(0, end, rel / 3);
    const stop = smp.loop ? end + rel * 1.6 : Math.min(end + rel * 1.6, t + smp.d.length / SR / src.playbackRate.value + 0.01);
    src.connect(g); g.connect(c.node); src.start(t); src.stop(Math.max(t + 0.01, stop));
    live++; E.played++; src.onended = () => { live--; g.disconnect(); };
  }
  const chordOf = (P, name) => P.chords[name];
  function scheduleBar(S, tBar) {
    const P = S.P, spb = 60 / P.bpm / 4, n = S.bar, F = P.form, cyc = F.length - P.loop;
    const si = n < F.length * 8 ? Math.floor(n / 8) : P.loop + Math.floor((n - F.length * 8) / 8) % cyc;
    const pass = n < F.length * 8 ? 0 : 1 + Math.floor((n - F.length * 8) / 8 / cyc);
    const [prog, layers] = F[si], bi = n % 8, L = layers.split(' ');
    const cn = P.prog[prog][bi], names = Array.isArray(cn) ? cn : [cn], chords = names.map((x) => chordOf(P, x));
    const sec = { i: si, pass, prog }; S.sec = sec;
    const ev = (k, step, m, len, vel) => {
      const sw = Math.floor(step) % 2 === 1 ? P.swing * spb : 0, hum = (S.r() - 0.5) * 0.008;
      S.q.push([tBar + step * spb + sw + hum, k, m, len * spb, vel]);
    };
    P.bar({ sec, bi, chord: chords[0], chords, r: S.r, ev, has: (x) => L.includes(x) });
  }
  /** call often (every frame): w = { day: 0..1, night: 0..1 } target weights; schedules bars ~0.4 s ahead */
  E.pump = (now, w) => {
    for (const id in st) {
      const S = st[id], tw = Math.max(0, Math.min(1, w[id] || 0));
      if (tw !== S.w) { S.w = tw; S.out.gain.cancelScheduledValues(now); S.out.gain.setTargetAtTime(tw, now, tw > 0 ? 1.5 : 1.0); }
      if (tw > 0 && !S.on) { S.on = true; S.bar = 0; S.next = now + 0.1; S.q.length = 0; }
      if (tw <= 0 && S.on && S.out.gain.value < 0.002) S.on = false;   // fully faded: stop scheduling, restart from the intro next time
      if (!S.on) continue;
      const barLen = 60 / S.P.bpm * 4;
      if (S.next < now - barLen) { S.next = now + 0.05; S.q.length = 0; }   // fell far behind (tab was hidden): rejoin at the next bar, no burst
      // bars are written into a queue a little early; notes leave it ~0.3 s before they sound, so the voice cap counts
      // only notes that are really playing
      while (S.next < now + 0.6) { scheduleBar(S, S.next); S.bar++; S.next += barLen; S.q.sort((a, b) => a[0] - b[0]); }
      while (S.q.length && S.q[0][0] < now + 0.3) { const [t, k, m, d, v] = S.q.shift(); play(S, k, Math.max(now, t), m, d, v); }
    }
  };
  E.state = () => Object.fromEntries(Object.entries(st).map(([k, S]) => [k, { on: S.on, w: S.w, bar: S.bar, section: S.sec ? S.sec.i : -1 }]));
  return E;
}

// ---------------------------------------------------------------- in-game controller ----
const ramp = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
/** day / night weights for an hour 0..24: day 6-19, night 20-5, a short quiet crossover at dawn and dusk */
export function pieceWeights(h) {
  const day = ramp(h, 5.6, 6.6) * (1 - ramp(h, 18.8, 19.6));
  const night = Math.max(ramp(h, 19.6, 20.4), 1 - ramp(h, 4.8, 5.6));
  return { day, night };
}
/** town = { x0, x1, z0, z1 } (terrain.js TOWN); musicOn() = the pause menu's Music setting */
export function makeMusic({ P, G, inside, town, musicOn }) {
  const TOWN = town;
  let eng = null, want = true, cfgT = 0, level = 0;
  const base = 0.75;   // music under everything else: about 8 dB below the car radio
  const api = {
    engine: null, level: 0, weights: { day: 0, night: 0 }, why: '',
    get piece() { const w = api.weights; return w.day > w.night ? (w.day > 0 ? 'day' : null) : (w.night > 0 ? 'night' : null); },
    update(dt) {
      if (!MUSIC_ENABLED) return;
      if ((cfgT -= dt || 0.016) <= 0) { cfgT = 1; want = !musicOn || musicOn() !== false; }
      if (!eng) { const a = Sfx.audio && Sfx.audio(); if (!a) return; eng = makeMusicEngine(a.ctx, a.master, { seed: (Date.now() / 1000) | 0 }); api.engine = eng; }
      const ctx = eng.vol.context, now = ctx.currentTime;
      // how loud: 0 indoors / away from town / muted; ducked under the radio, dialogs, the pause menu and police heat
      let f = 1, why = 'town';
      const out = Math.max(TOWN.x0 - P.x, P.x - TOWN.x1, TOWN.z0 - P.z, P.z - TOWN.z1, 0);
      f *= 1 - ramp(out, 0, 60); if (out > 0) why = 'edge';
      const R = window.__RADIO;
      if (!want || !Sfx.isOn()) { f = 0; why = 'off'; }
      else if (inside && inside()) { f = 0; why = 'inside'; }
      else if (P.car && R && R.inCar && R.on && R.station && R.station !== 'off') { f = 0; why = 'radio'; }
      else {
        if (P.car) f *= 0.75;
        if (G.paused) { f *= 0.4; why = 'paused'; } else if (G.dialog) { f *= 0.6; why = 'dialog'; }
        if ((G.heat || 0) > 0) { f *= 0.35; why = 'heat'; }
      }
      level = base * f;
      if (ctx.state === 'running') glide(eng.vol.gain, level, now, 0.6);
      const w = pieceWeights(G.clock ?? 12), on = f > 0.001 || eng.vol.gain.value > 0.002;
      api.weights = w; api.level = level; api.why = why;
      eng.pump(now, on && ctx.state === 'running' ? w : { day: 0, night: 0 });
    },
  };
  window.__MUSIC = api;
  return api;
}
