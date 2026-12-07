// Tiny synthesized sound effects (WebAudio). Everything is generated, no audio files.
// One AudioContext for the whole game (fx.js ambience, police.js and radio.js play through it too: iOS glitches
// with several). One-shot voices always stop themselves, are capped at MAX_VOICES, and reuse one noise buffer.
let ctx = null, master = null, on = true;
let eng = null, sir = null; let sk = null; // driving
let white = null; const WHITE_S = 2;   // shared white noise; sounds play a random slice of it
let voices = 0; const MAX_VOICES = 24;  // live one-shot voices (tone/noise/meow); new ones are dropped above this
function busy() { return voices >= MAX_VOICES; }
function track(src) { voices++; src.onended = () => { voices--; }; }
/** Glide an AudioParam toward v without stacking an automation event on it every frame: skips an unchanged target
 *  and sends at most ~30 changes a second (per-frame setTargetAtTime piles up timeline events, worst on iOS). */
export function glide(p, v, t, tc) {
  const l = p.__gv;
  if (l !== undefined && (Math.abs(v - l) <= Math.max(1e-4, Math.abs(l) * 0.005) || t - p.__gt < 0.033)) return;
  p.__gv = v; p.__gt = t; p.setTargetAtTime(v, t, tc);
}
function noiseSlice(s, t, dur) { s.buffer = white; s.start(t, Math.random() * Math.max(0, WHITE_S - dur - 0.05), dur + 0.05); }

function tone(freq, dur, type = 'square', vol = 0.12, slide = 0, delay = 0) {
  if (!ctx || !on || busy()) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); track(o); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.2, lp = 1200) {
  if (!ctx || !on || busy()) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0, t + dur);   // same linear fade the old per-sound buffer had baked in
  s.connect(f); f.connect(g); g.connect(master); track(s); noiseSlice(s, t, dur);
}
/** a short band-passed noise burst (crunching metal), delayed by `delay` s */
function band(dur, vol, freq, delay = 0) {
  if (!ctx || !on || busy()) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2.5;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); track(s); noiseSlice(s, t, dur);
}
function wake() { if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* not allowed yet */ } } }
// iOS suspends or 'interrupts' the context when the app goes to the background, a call comes in, etc.
addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

export const Sfx = {
  unlock() {
    if (ctx) { wake(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
      white = ctx.createBuffer(1, Math.floor(ctx.sampleRate * WHITE_S), ctx.sampleRate);
      { const d = white.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      // engine: two detuned saws through a lowpass
      eng = { o1: ctx.createOscillator(), o2: ctx.createOscillator(), f: ctx.createBiquadFilter(), g: ctx.createGain() };
      eng.o1.type = 'sawtooth'; eng.o2.type = 'square'; eng.f.type = 'lowpass'; eng.f.frequency.value = 500; eng.g.gain.value = 0;
      eng.o1.connect(eng.f); eng.o2.connect(eng.f); eng.f.connect(eng.g); eng.g.connect(master);
      eng.o1.start(); eng.o2.start();
      sir = { o: ctx.createOscillator(), g: ctx.createGain() };
      sir.o.type = 'triangle'; sir.g.gain.value = 0; sir.o.connect(sir.g); sir.g.connect(master); sir.o.start();
    } catch (e) { ctx = null; }
  },
  toggle() { on = !on; if (master) master.gain.value = on ? 0.6 : 0; return on; },
  isOn() { return on; },
  // driving: looping tyre screech, level 0..1 (carphys.js)
  skid(level) {
    if (!ctx) return;
    if (!sk) {
      if (level < 0.05) return;
      const n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      sk = { s: ctx.createBufferSource(), f: ctx.createBiquadFilter(), g: ctx.createGain() };
      sk.s.buffer = b; sk.s.loop = true; sk.f.type = 'bandpass'; sk.f.frequency.value = 1700; sk.f.Q.value = 4; sk.g.gain.value = 0;
      sk.s.connect(sk.f); sk.f.connect(sk.g); sk.g.connect(master); sk.s.start();
    }
    const t = ctx.currentTime;
    sk.g.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * 0.11, t, 0.05);
    sk.f.frequency.setTargetAtTime(1400 + level * 700 + Math.sin(t * 23) * 120, t, 0.05);
  },
  audio() { return ctx ? { ctx, master } : null; },   // radio.js plays through the same context and mute; fx.js and police.js share the context
  voices() { return voices; },
  // driving: looping tyre screech, level 0..1 (carphys.js)
  skid(level) {
    if (!ctx) return;
    if (!sk) {
      if (level < 0.05) return;
      sk = { s: ctx.createBufferSource(), f: ctx.createBiquadFilter(), g: ctx.createGain() };
      sk.s.buffer = white; sk.s.loop = true; sk.f.type = 'bandpass'; sk.f.frequency.value = 1700; sk.f.Q.value = 4; sk.g.gain.value = 0;
      sk.s.connect(sk.f); sk.f.connect(sk.g); sk.g.connect(master); sk.s.start();
    }
    const t = ctx.currentTime;
    glide(sk.g.gain, Math.max(0, Math.min(1, level)) * 0.11, t, 0.05);
    if (level > 0.01) glide(sk.f.frequency, 1400 + level * 700 + Math.sin(t * 23) * 120, t, 0.05);
  },
  engine(level, siren) {
    if (!ctx) return;
    const t = ctx.currentTime;
    if (level < 0) glide(eng.g.gain, 0, t, 0.1);
    else {
      const f = 38 + level * 120 + Math.sin(t * 30) * 2;
      glide(eng.o1.frequency, f, t, 0.05); glide(eng.o2.frequency, f * 0.5, t, 0.05);
      glide(eng.f.frequency, 300 + level * 900, t, 0.05);
      glide(eng.g.gain, 0.05 + level * 0.05, t, 0.1);
    }
    const sf = Math.floor(t * 2.5) % 2 ? 720 : 560;
    if (sir.f !== sf) { sir.f = sf; sir.o.frequency.setValueAtTime(sf, t); }
    glide(sir.g.gain, siren * 0.035, t, 0.2);
  },
  blip(f = 660) { tone(f, 0.08, 'square', 0.08); },
  pickup() { tone(880, 0.06, 'square', 0.08); tone(1320, 0.1, 'square', 0.08, 0, 0.06); },
  jingle() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'square', 0.08, 0, i * 0.11)); },
  swing() { noise(0.08, 0.06, 3000); },
  punch() { noise(0.12, 0.3, 700); tone(120, 0.12, 'sine', 0.2, -60); },
  hurt() { tone(300, 0.2, 'sawtooth', 0.1, -200); },
  // crash (wallcrash.js 2026-12-07): low body thud + crunching sheet metal (a few short bright bursts) + glass on hard hits
  crash(v, glass) {
    noise(0.25 + Math.min(0.3, v / 60), Math.min(0.5, 0.1 + v / 40), 900);
    tone(95, 0.22 + Math.min(0.2, v / 80), 'sine', Math.min(0.35, 0.08 + v / 70), -55);
    if (v > 6 && ctx && on) { const n = v > 14 ? 3 : 2; for (let i = 0; i < n; i++) band(0.06 + Math.random() * 0.07, Math.min(0.22, 0.05 + v / 120), 1400 + Math.random() * 1600, 0.04 + i * (0.05 + Math.random() * 0.05)); }
    if (glass && ctx && on) for (let i = 0; i < 6; i++) tone(2600 + Math.random() * 3200, 0.05 + Math.random() * 0.12, 'triangle', 0.025, -400, 0.03 + Math.random() * 0.35);
  },
  boom() { noise(1.2, 0.6, 400); tone(80, 0.8, 'sine', 0.4, -50); },
  door() { tone(180, 0.05, 'square', 0.08); tone(120, 0.06, 'square', 0.08, 0, 0.06); },
  horn() { tone(392, 0.35, 'square', 0.06); tone(466, 0.35, 'square', 0.05); },
  /** Goobles' voice: a synthesized meow. kind: 'hup' (jump effort), 'mew' (double jump), 'yowl' (triple jump),
   *  'mrrp' (hops up onto something), 'hiss' (falls into water), 'grumble' (still swimming), 'pff' (climbs out),
   *  'meow' / 'mrow' / 'chirp' (random idle chatter). */
  meow(kind = 'mew', pitch = 1, delay = 0) {
    if (!ctx || !on || busy()) return;
    const K = {   // f0 start / peak / end (Hz), duration, formant open (Hz), loudness, breathiness
      hup:     [520, 640, 470, 0.13, 1500, 0.10, 0.25],
      mew:     [620, 860, 560, 0.22, 1900, 0.11, 0.15],
      yowl:    [480, 900, 380, 0.48, 1700, 0.12, 0.2],
      mrrp:    [380, 560, 600, 0.16, 1100, 0.10, 0.3, true],
      hiss:    [430, 700, 300, 0.62, 1300, 0.12, 0.35, true],
      grumble: [300, 380, 260, 0.45, 900, 0.07, 0.3, true],
      pff:     [500, 420, 330, 0.14, 1000, 0.07, 0.6],
      meow:    [540, 780, 430, 0.58, 1800, 0.11, 0.15],   // random idle voice: the full "meeoow"
      mrow:    [430, 560, 720, 0.42, 1500, 0.10, 0.2],    // rising, like a question
      chirp:   [700, 980, 820, 0.11, 2100, 0.09, 0.2, true],
    }[kind] || [620, 860, 560, 0.22, 1900, 0.11, 0.15];
    const [a, b, c, dur, open, vol, br, trill] = K;
    const t = ctx.currentTime + delay, j = pitch * (0.94 + Math.random() * 0.12), d = dur * (0.9 + Math.random() * 0.2);
    const out = ctx.createGain(); out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol * 1.5, t + Math.min(0.04, d * 0.2));
    out.gain.setValueAtTime(vol * 1.5, t + d * 0.7); out.gain.exponentialRampToValueAtTime(0.0001, t + d);
    out.connect(master);
    // two formants: closed "m" -> open "eow" -> closing "w"
    const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
    f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 7;
    f1.frequency.setValueAtTime(350, t); f1.frequency.linearRampToValueAtTime(open * 0.55, t + d * 0.35); f1.frequency.linearRampToValueAtTime(420, t + d);
    f2.frequency.setValueAtTime(900, t); f2.frequency.linearRampToValueAtTime(open * 1.6, t + d * 0.35); f2.frequency.linearRampToValueAtTime(1000, t + d);
    f1.connect(out); f2.connect(out);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(a * j, t); o.frequency.exponentialRampToValueAtTime(b * j, t + d * 0.4); o.frequency.exponentialRampToValueAtTime(c * j, t + d);
    const vib = ctx.createOscillator(), vg = ctx.createGain();   // vibrato, or a rolled "rrr" trill
    vib.frequency.value = trill ? 28 : 6; vg.gain.value = trill ? a * j * 0.12 : a * j * 0.02;
    vib.connect(vg); vg.connect(o.frequency);
    const og = ctx.createGain(); og.gain.value = 1; o.connect(og); og.connect(f1); og.connect(f2);
    // breath
    const ns = ctx.createBufferSource(); const ng = ctx.createGain(); ng.gain.value = br * 0.6; ns.connect(ng); ng.connect(f2);
    const end = t + d + 0.05;   // every node stops itself; a stopped graph is released (these used to run forever)
    track(o); o.start(t); vib.start(t); noiseSlice(ns, t, d); o.stop(end); vib.stop(end);
  },
  splash() { noise(0.35, 0.25, 1800); },
  siren() { tone(560, 0.25, 'triangle', 0.08, 200); tone(760, 0.25, 'triangle', 0.08, -200, 0.25); },
};
