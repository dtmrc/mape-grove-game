// greta.js: the climate strike on the Town Green (2026-12-01).
// diet: "can we add greta thunberg to the game? she randomly assembles npc to protest in the town square".
// Affectionate parody in the game's tone: she plays on what Greta is publicly known for (the school strike sign,
// "how dare you", "blah blah blah", no planet B) and aims it at Maple Grove's local villains (Gary's gas leaf blower,
// the HOA's noon lawn watering, idling at the Quik Stop).
//
// How it runs (state machine on S.state):
//   idle    -> at a random time of day (9:00-18:00, every ~5-12 real minutes, only while Goobles is within ~220 m of
//              the green, never during the cat show) Greta walks in along the green's path and steps up on the gazebo.
//   gather  -> walkers within ~75 m drop what they're doing (streetlife.js recruit) and walk over to an arc of slots in
//              front of the gazebo; a few extra townsfolk come in from out of sight if the streets are thin.
//   rally   -> ~2 minutes of call-and-response chants and short speeches, signs pumping on the beat.
//   leave   -> the crowd goes back to walking (streetlife), Greta walks off and is hidden once out of sight.
// Goobles: E to talk to her, meow during a chant and the crowd cheers, stay ~20 s near the crowd and the town likes him
// more (streetlife reputation +1). Drive up and idle next to the rally and he gets told off. Knocking protesters over
// breaks it up the way streetlife witnesses already react.
// Cost: one makeHuman (5 draws) + braids + sign for Greta, one sign mesh per protester (1 draw), all made on first use
// and reused; ~14 protesters max; per-frame work is a loop over the crowd. Nothing runs while idle except a timer check.
// Flag: GRETA.on. Debug/QA: window.__GRETA (start(), end(), S, crowd, slots, stage).
import * as THREE from 'three';
import { makeHuman, animBiped } from './models.js';
import { mat } from './gfx.js';

export const GRETA = { on: true };

// ---------------------------------------------------------------- lines
const CHANTS = [
  ['What do we want?', 'CLIMATE ACTION!', 'When do we want it?', 'NOW!'],
  ['Whose planet?', 'OUR PLANET!'],
  ['Hey hey! Ho ho!', 'GAS LEAF BLOWERS HAVE GOT TO GO!'],
  ['Sea levels are rising!', 'AND SO ARE WE!'],
  ['No more blah blah blah!', 'ACTION! ACTION!'],
  ['Skip school!', 'SAVE THE WORLD!'],
  ['What do we want?', 'SHADE TREES!', 'When do we want them?', 'IN FORTY YEARS! THEY GROW SLOWLY!'],
];
const SPEECH = [
  'The HOA says it will form a subcommittee. Blah, blah, blah.',
  'Gary Kim\'s leaf blower runs on two-stroke gasoline. How dare you, Gary.',
  'Maple Grove waters its lawns at noon. The lake has noticed.',
  'I should be in school right now. Is there a school here? Good. I\'m still not going.',
  'Change is coming. Whether the HOA approves the paperwork or not.',
  'There is no Planet B. There is barely a Maple Grove B.',
  'I came here by sailboat. Across the lake. It took eleven minutes.',
  'You say you love your children. Then why are you idling at the Quik Stop?',
];
const GATHER = ['Gather round! It\'s a strike!', 'Everyone! To the gazebo!', 'You there. Yes, you. Grab a sign.', 'Climate strike! Right now! On the green!'];
const RECRUIT = ['Ooh, a protest!', 'Is there free coffee?', 'I LOVE a cause.', 'My lunch break just got political.', 'Fine. But I\'m holding the snack sign.', 'Is this about the leaf blowers? I\'m in.'];
const SKIP = ['Not today, I\'ve got a dentist.', 'Maybe next Friday.', 'I\'ll protest online.'];
const CHEER = ['The cat\'s chanting!', 'Even the cat gets it!', 'MEOW FOR THE PLANET!', 'Kitty solidarity!'];
const IDLE_CAR = ['IDLING! IDLING!', 'Turn it OFF!', 'Shame! Shame!', 'Is that a two-stroke?!'];
const BYE = ['Same time next week.', 'Go home and turn off a light.', 'This isn\'t over, Maple Grove.'];
// cardboard and posterboard signs: [lines, board colour, ink]
const SIGNS = [
  [['SKOLSTREJK', 'FÖR', 'KLIMATET'], '#efe7d6', '#141414'],
  [['THERE IS NO', 'PLANET B'], '#d8c08e', '#1d5a2a'],
  [['HOW DARE YOU,', 'GARY'], '#f4f1ea', '#b0221c'],
  [['BAN GAS', 'LEAF BLOWERS'], '#d8c08e', '#141414'],
  [['SAVE THE LAKE', '(AND THE OTTERS)'], '#e3f0f4', '#1f4f8a'],
  [['HOA: STOP', 'WATERING AT NOON'], '#f4f1ea', '#1d5a2a'],
  [['THE SEAS ARE', 'RISING. SO ARE WE'], '#d8c08e', '#1f4f8a'],
  [['I\'M JUST HERE', 'FOR THE SNACKS'], '#f6e27a', '#141414'],
];
const pick = (a) => a[(Math.random() * a.length) | 0];
const angDiff = (a, b) => { let d = a - b; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; return d; };

// ---------------------------------------------------------------- signs: one atlas, one material, one geometry per slogan
let SIGN_KIT = null;
function signKit() {
  if (SIGN_KIT) return SIGN_KIT;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  const CW = 256, CH = 128;
  SIGNS.forEach(([lines, bg, ink], i) => {
    const x0 = (i % 2) * CW, y0 = ((i / 2) | 0) * CH;
    g.fillStyle = '#6b4a2a'; g.fillRect(x0, y0, CW, CH);                       // border (also the stick colour)
    g.fillStyle = bg; g.fillRect(x0 + 5, y0 + 5, CW - 10, CH - 10);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = lines.length, fs = n > 2 ? 30 : 34;
    for (let k = 0; k < n; k++) {
      g.font = `bold ${fs}px Impact, "Arial Black", "Helvetica Neue", sans-serif`;
      let w = g.measureText(lines[k]).width, s = Math.min(1, (CW - 26) / w);
      g.save(); g.translate(x0 + CW / 2 + (k % 2 ? 2 : -2), y0 + CH / 2 + (k - (n - 1) / 2) * (fs + 4)); g.rotate((k % 2 ? 1 : -1) * 0.02); g.scale(s, 1);
      g.fillText(lines[k], 0, 0); g.restore();                                     // hand-lettered: a little crooked
    }
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const material = new THREE.MeshLambertMaterial({ map: tex });
  const cellUV = (geo, i) => {
    const u0 = (i % 2) * 0.5, v1 = 1 - ((i / 2) | 0) * 0.25, uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.5, v1 - 0.25 + uv.getY(k) * 0.25);
    return geo;
  };
  const stickUV = (geo) => { const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 2 / 512, 1 - 2 / 512); return geo; };
  // crowd sign on a stick, built for an arm pivot (hand at y -0.6). The arm is raised past horizontal, so the board is
  // built upside down and facing -z locally: it ends up upright and facing forward over the protester's head.
  const crowd = SIGNS.map((_, i) => {
    const front = cellUV(new THREE.PlaneGeometry(0.66, 0.33), i).rotateX(Math.PI).translate(0, -1.32, -0.012);
    const back = cellUV(new THREE.PlaneGeometry(0.66, 0.33), i).rotateZ(Math.PI).translate(0, -1.32, 0.012);
    const stick = stickUV(new THREE.BoxGeometry(0.035, 0.75, 0.035)).translate(0, -0.95, 0);
    return mergeGeos([front, back, stick]);
  });
  // Greta's own: the big school-strike board held against her chest (torso pivot), upright, facing forward
  const held = mergeGeos([cellUV(new THREE.PlaneGeometry(0.52, 0.27), 0).translate(0, 1.12, 0.2), cellUV(new THREE.PlaneGeometry(0.52, 0.27), 0).rotateY(Math.PI).translate(0, 1.12, 0.19)]);
  SIGN_KIT = { material, crowd, held, tex };
  return SIGN_KIT;
}
// tiny merge (position, normal, uv only) so this file needs no extra addon import
function mergeGeos(list) {
  let n = 0; for (const g of list) n += g.index ? g.index.count : g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let k = 0; k < P.count; k++, o++) { pos.set([P.getX(k), P.getY(k), P.getZ(k)], o * 3); nor.set([N.getX(k), N.getY(k), N.getZ(k)], o * 3); uv.set([U.getX(k), U.getY(k)], o * 2); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

// ---------------------------------------------------------------- Greta herself
function makeGretaMesh() {
  const hairC = 0x7a5232;
  const o = makeHuman({ skin: 0xf3d4bc, hair: hairC, shirt: 0xf2c21e, longSleeve: true, pants: 0x2b3346, shoe: 0x2a2a2a, smile: false, scale: 0.88 });
  const u = o.userData;
  // two braids over the shoulders (her trademark), one merged mesh on the head pivot
  const parts = [];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const seg = new THREE.CylinderGeometry(0.036 - k * 0.003, 0.03 - k * 0.003, 0.085, 6);
      seg.rotateZ(s * 0.12 * (k % 2 ? 1 : -1)).translate(s * (0.115 + k * 0.006), 0.03 - k * 0.075, 0.02 + k * 0.012);
      parts.push(seg);
    }
    parts.push(new THREE.CylinderGeometry(0.018, 0.022, 0.08, 5).translate(s * 0.145, -0.37, 0.08));   // the tuft past the tie
  }
  for (const p of parts) { const uv = p.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.5, 0.5); }
  const braids = new THREE.Mesh(mergeGeos(parts), mat(hairC)); braids.name = 'greta-braids';
  u.head.add(braids);
  const kit = signKit(), sign = new THREE.Mesh(kit.held, kit.material); sign.name = 'greta-sign';
  u.torso.add(sign);
  o.name = 'greta';
  return o;
}

// ---------------------------------------------------------------- the system
export function makeGreta(A) {
  const { scene, G, P, peds, places, life, spawnPed, hidden, say, toast, banner, Sfx, isTouch } = A;
  const key = isTouch ? 'USE' : 'E';
  const GR = places.green || { x: -20, z: 26 };
  const W = (lx, lz) => ({ x: GR.x + lx, z: GR.z + lz });
  // Greta on the south edge of the gazebo floor (top 0.6, radius 4), between two posts, addressing the open lawn;
  // the cat show (catshow.js) uses the north side, and the two never run together.
  const STAGE = W(0, -3.3), STAGE_Y = 0.6, FACE = Math.PI;    // facing -z
  const ENTRY = W(0, -16);                                      // where the green's path meets the street
  const slots = [];
  for (const [r, n, spread] of [[4.2, 5, 0.95], [6.0, 7, 1.0], [7.8, 7, 0.85]]) {
    for (let i = 0; i < n; i++) {
      const a = -spread + (2 * spread * i) / (n - 1) + (r > 5 ? 0.04 : 0);
      slots.push({ x: STAGE.x + Math.sin(a) * r, z: STAGE.z - Math.cos(a) * r, busy: null, row: r });
    }
  }
  const MAX_CROWD = 14;

  let SV = { strikes: 0, joined: 0, met: 0 };
  try { Object.assign(SV, JSON.parse(localStorage.getItem('mg-greta') || '{}') || {}); } catch (e) { /* storage blocked */ }
  const store = () => { try { localStorage.setItem('mg-greta', JSON.stringify(SV)); } catch (e) { /* storage blocked */ } };

  const S = { state: 'idle', next: (G.time || 0) + 90 + Math.random() * 120, t: 0, mesh: null, path: null, ph: 0,
    chant: null, ci: 0, lineT: 0, beat: 0, speechT: 0, present: 0, cheered: false, carT: 0, extras: 0, scanT: 0, meowN: -1, reason: '' };
  // the speaker object streetlife's bubbles ride on
  const me = { mesh: null, x: STAGE.x, z: STAGE.z, y: 0, state: 'greta', sl: { bub: null } };
  const crowd = [];

  const dGob = (x, z) => Math.hypot((P.car ? P.car.x : P.x) - x, (P.car ? P.car.z : P.z) - z);
  const say1 = (p, text, style) => { if (life) life.speak(p, text, style); };

  // ------------------------------------------------ protesters (a streetlife act)
  function freeSlot(p) {
    let best = null, bd = 1e9;
    for (const s of slots) { if (s.busy) continue; const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2 + s.row * 8; if (d < bd) { bd = d; best = s; } }
    return best;
  }
  function enlist(p) {
    const slot = freeSlot(p); if (!slot) return false;
    if (!life.recruit(p, slot.x, slot.z, 'protest', 999)) return false;
    slot.busy = p; p.gr = { slot, sign: crowd.length % (SIGNS.length - 1) + 1, seed: Math.random() * 6, mesh: null };
    crowd.push(p);
    return true;
  }
  function dropSign(p) { if (p.gr && p.gr.mesh) p.gr.mesh.visible = false; }
  function leave(p, release) {
    if (p.gr) { if (p.gr.slot.busy === p) p.gr.slot.busy = null; dropSign(p); }
    if (release && life && p.sl && p.state === 'life' && (p.sl.act === 'protest' || (p.sl.act === 'goto' && p.sl.then === 'protest'))) life.release(p);
    p.gr = null;
  }
  const marching = (p) => p.gr && peds.includes(p) && p.state === 'life' && p.sl && (p.sl.act === 'protest' || (p.sl.act === 'goto' && p.sl.then === 'protest'));

  if (life) life.addAct('protest', (p, dt, dPl, vis, t) => {
    const g = p.gr, u = p.mesh.userData;
    if (!g || S.state === 'idle') { life.release(p); return 0; }
    p.sl.t = 999;
    p.yaw += angDiff(Math.atan2(STAGE.x - p.x, STAGE.z - p.z), p.yaw) * Math.min(1, dt * 4);
    if (!vis) return 0;
    if (!g.mesh) { const kit = signKit(); g.mesh = new THREE.Mesh(kit.crowd[g.sign], kit.material); g.mesh.name = 'protest-sign'; u.arms[1].add(g.mesh); }
    g.mesh.visible = true;
    // sign up on the right arm, pumping on the crowd's beat; the left fist joins on the response
    const b = S.beat, ph = t * 7 + g.seed, sway = Math.sin(t * 1.3 + g.seed) * 0.08;
    const pump = b > 0 ? Math.max(0, Math.sin(ph)) * 0.35 * b : 0;
    u.arms[1].rotation.set(-2.75 + sway + pump, 0, -0.12);
    u.arms[0].rotation.set(b > 0.3 ? -2.6 - Math.max(0, Math.sin(ph + 1)) * 0.35 : -0.25, 0, b > 0.3 ? 0.1 : 0.2);
    u.body.position.y = b > 0 ? Math.abs(Math.sin(ph * 0.5)) * 0.05 * b : 0;
    u.head.rotation.x = b > 0.3 ? -0.15 : 0;
    return 0;
  });

  // ------------------------------------------------ Greta's moves
  function ensureMesh() {
    if (!S.mesh) { S.mesh = makeGretaMesh(); S.mesh.visible = false; scene.add(S.mesh); me.mesh = S.mesh; }
    return S.mesh;
  }
  function place(x, z, y, yaw) { const m = S.mesh; me.x = x; me.z = z; me.y = y; m.position.set(x, y, z); m.rotation.y = yaw; }
  function start(force) {
    if (S.state !== 'idle') return false;
    ensureMesh();
    S.mesh.visible = true;
    // walk in along the path when the green is in view; otherwise she's simply there already
    if (!force && !hidden(STAGE.x, STAGE.z, 40)) { S.path = [ENTRY, W(0, -5.2), STAGE]; S.leg = 0; place(ENTRY.x, ENTRY.z, 0, 0); S.state = 'arrive'; }
    else { place(STAGE.x, STAGE.z, STAGE_Y, FACE); S.state = 'gather'; S.t = 0; }
    S.t = 0; S.scanT = 0; S.extras = 0; S.present = 0; S.cheered = false; S.chant = null; S.speechT = 6; S.beat = 0; S.reason = '';
    if (dGob(GR.x, GR.z) < 170) toast('A climate strike is gathering on the Town Green.', 3.5);
    return true;
  }
  function end(why) {
    if (S.state === 'idle' || S.state === 'leave') return;
    S.reason = why || 'done';
    for (const p of crowd) leave(p, true);
    crowd.length = 0;
    for (const s of slots) s.busy = null;
    S.beat = 0;
    const near = dGob(STAGE.x, STAGE.z) < 30;
    if (why === 'scared') say1(me, 'This is going in my next speech.', 'angry');
    else if (near) say1(me, pick(BYE));
    // Goobles stuck around for it: the town remembers
    if (why === 'done') {
      SV.strikes++;
      if (S.present >= 20) {
        SV.joined++; if (life) life.rep = life.rep + 1;
        banner('CLIMATE STRIKE', 'Greta: "The cat showed up. That is more than the HOA did." The town likes you a little more.', 4.5);
        if (Sfx && Sfx.jingle) Sfx.jingle();
      }
      store();
    }
    S.path = [W(0, -5.2), ENTRY]; S.leg = 0; S.state = 'leave'; S.t = 0;
    S.next = G.time + 300 + Math.random() * 420;
  }
  function walkPath(dt, speed) {
    const tgt = S.path[S.leg], dx = tgt.x - me.x, dz = tgt.z - me.z, L = Math.hypot(dx, dz), step = speed * dt;
    const yaw = Math.atan2(dx, dz);
    if (L <= step) { me.x = tgt.x; me.z = tgt.z; S.leg++; } else { me.x += dx / L * step; me.z += dz / L * step; }
    const r = Math.hypot(me.x - GR.x, me.z - GR.z);
    const y = r < 4.05 ? STAGE_Y : r < 4.6 ? STAGE_Y * (4.6 - r) / 0.55 : 0;   // up the gazebo step
    S.ph += dt * speed * 4.2;
    place(me.x, me.z, y, yaw);
    animBiped(S.mesh, S.ph, Math.min(1, speed / 2), G.time);
    return S.leg >= S.path.length;
  }
  // stage pose: sign against her chest, the right hand free to point / raise a fist on the call
  function pose(dt, calling, talking) {
    const u = S.mesh.userData, t = G.time;
    animBiped(S.mesh, 0, 0, t);
    u.arms[0].rotation.set(-0.95, 0, 0.42);   // left hand on the sign's edge
    if (calling) u.arms[1].rotation.set(-2.8 + Math.sin(t * 9) * 0.12, 0, -0.1);   // fist up
    else if (talking) u.arms[1].rotation.set(-0.75 + Math.sin(t * 3.1) * 0.3, 0, -0.75);   // gesturing out to the side
    else u.arms[1].rotation.set(-0.95, 0, -0.42);   // both hands on the sign
    u.head.rotation.y = Math.sin(t * 0.45) * 0.35; u.head.rotation.x = calling ? -0.12 : 0;
    // keep facing the crowd, a little turn toward Goobles when he's close
    const gx = P.x - me.x, gz = P.z - me.z, gd = Math.hypot(gx, gz);
    let want = FACE; if (!P.car && gd < 6) want += Math.max(-0.7, Math.min(0.7, angDiff(Math.atan2(gx, gz), FACE)));
    S.mesh.rotation.y += angDiff(want, S.mesh.rotation.y) * Math.min(1, dt * 3);
  }

  // ------------------------------------------------ recruiting
  function scan() {
    if (!life) return;
    let n = 0; for (const p of crowd) if (marching(p)) n++;
    if (n >= MAX_CROWD) return;
    const cand = [];
    for (const p of peds) {
      if (p.gr || !life.eligible(p) || p._asleep) continue;
      if (p.state !== 'walk' && !(p.state === 'life' && p.sl && ['sit', 'window', 'call', 'text', 'look', 'tie', 'stretch'].includes(p.sl.act))) continue;
      if (p.sl && p.sl.mem === 'hit' && dGob(p.x, p.z) < 40) continue;   // still sore at the cat
      const d = Math.hypot(p.x - STAGE.x, p.z - STAGE.z);
      if (d < 75) cand.push([d, p]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, p] of cand) {
      if (n >= MAX_CROWD) break;
      if (p._gretaNo > G.time) continue;
      if (Math.random() < 0.15) { p._gretaNo = G.time + 120; if (dGob(p.x, p.z) < 25) say1(p, pick(SKIP), 'quiet'); continue; }
      if (enlist(p)) { n++; if (dGob(p.x, p.z) < 30 && Math.random() < 0.35) say1(p, pick(RECRUIT)); }
    }
    // thin streets: a few more townsfolk wander over from out of sight
    if (n < 8 && S.extras < 8 && spawnPed) {
      for (let k = 0; k < 6 && S.extras < 8 && n < 8; k++) {
        const a = Math.random() * Math.PI * 2, r = 35 + Math.random() * 25, x = GR.x + Math.cos(a) * r, z = GR.z + Math.sin(a) * r;
        if (!hidden(x, z, 30)) continue;
        const p = spawnPed({ at: { x, z } });
        if (p) { S.extras++; if (enlist(p)) n++; }
      }
    }
  }

  // ------------------------------------------------ chants
  function nextChant() { S.chant = pick(CHANTS); S.ci = 0; S.lineT = 0.2; }
  function chantStep(dt) {
    if ((S.lineT -= dt) > 0) return;
    const line = S.chant[S.ci], response = S.ci % 2 === 1;
    if (!line) { S.chant = null; S.speechT = 3 + Math.random() * 3; S.beat = 0; return; }
    S.ci++;
    const show = dGob(STAGE.x, STAGE.z) < 45;
    if (!response) { if (show) say1(me, line, 'shout'); S.calling = 1.2; S.beat = Math.max(S.beat, 0.25); S.lineT = 1.6; }
    else {
      S.beat = 1; S.lineT = 2.3;
      if (show) {   // two or three voices carry the response (the bubble pool is small)
        const voices = crowd.filter((p) => p.sl && p.sl.act === 'protest');
        for (let k = 0; k < 3 && voices.length; k++) { const i = (Math.random() * voices.length) | 0; say1(voices[i], line, 'shout'); voices.splice(i, 1); }
      }
    }
  }

  // ------------------------------------------------ Goobles
  const near = () => {
    if (S.state === 'idle' || S.state === 'leave' || !S.mesh || P.car || G.dialog || G.paused) return false;
    return Math.hypot(P.x - me.x, P.z - me.z) < 2.4;
  };
  const prompt = () => (near() ? `${key}: Talk to Greta` : '');
  function interact() {
    if (!near()) return false;
    const first = !SV.met; SV.met++; store();
    const lines = first
      ? [['Greta', 'You\'re a cat.'], ['Goobles', 'Mrrp.'], ['Greta', 'Cats have a very small carbon footprint. You can stay.'], ['Greta', 'Stand with the others. When I call, you answer.']]
      : pick([
        [['Greta', 'You came back. Good. The HOA did not.']],
        [['Greta', 'Do you know how much fuel that truck of yours burns?'], ['Goobles', '...'], ['Greta', 'I\'ll take that as a no.']],
        [['Greta', 'Gary Kim offered me a pamphlet about approved protest hours.'], ['Greta', 'It was printed on both sides. At least there\'s that.']],
        [['Greta', 'Meow when I call. It counts.']],
        [['Greta', 'People keep asking if I\'m lost. I am not lost. Maple Grove is.']],
      ]);
    say(lines);
    return true;
  }

  // ------------------------------------------------ per frame
  function update(dt) {
    if (!GRETA.on) { if (S.state !== 'idle') hardReset(); return; }
    if (S.state === 'idle') {
      if (G.time < S.next) return;
      const c = G.clock, ok = c >= 9 && c < 18 && dGob(GR.x, GR.z) < 220 && !(A.busy && A.busy());
      if (!ok || !start(false)) S.next = G.time + 20;
      return;
    }
    S.t += dt;
    if (S.beat > 0) S.beat = Math.max(0, S.beat - dt * 0.45);
    if (S.calling > 0) S.calling -= dt;
    // drop protesters who left (knocked down, fled, trimmed far away)
    for (let i = crowd.length - 1; i >= 0; i--) { const p = crowd[i]; if (!marching(p)) { leave(p, false); crowd.splice(i, 1); } }
    if (S.state === 'arrive') {
      if (walkPath(dt, 1.5)) { S.state = 'gather'; S.t = 0; }
      if (S.t > 4 && S.t - dt <= 4 && dGob(me.x, me.z) < 40) say1(me, pick(GATHER), 'shout');
      if ((S.scanT -= dt) <= 0) { S.scanT = 1; scan(); }
      return;
    }
    if (S.state === 'leave') {
      // walk off down the path; vanish once nobody can see her (or she's been gone a minute)
      const done = S.leg >= S.path.length || walkPath(dt, 1.5);
      if (done) animBiped(S.mesh, 0, 0, G.time);
      if ((done && hidden(me.x, me.z, 20)) || S.t > 60 || dGob(me.x, me.z) > 140) { S.mesh.visible = false; S.state = 'idle'; }
      return;
    }
    const calling = S.calling > 0, talking = !!(me.sl.bub && !calling);
    pose(dt, calling, talking);
    if ((S.scanT -= dt) <= 0) { S.scanT = S.state === 'gather' ? 1 : 4; if (S.state === 'gather' || S.t < 60) scan(); }
    const here = crowd.filter((p) => p.sl && p.sl.act === 'protest').length;
    if (S.state === 'gather') {
      if (S.t > 1 && S.t - dt <= 1 && dGob(me.x, me.z) < 40) say1(me, pick(GATHER), 'shout');
      if ((here >= 6 && here >= crowd.length * 0.7) || S.t > 55) { S.state = 'rally'; S.t = 0; S.speechT = 1; }
      return;
    }
    // rally
    const gx = P.car ? P.car.x : P.x, gz = P.car ? P.car.z : P.z, dG = Math.hypot(gx - me.x, gz - me.z);
    if (!P.car && dG < 11) S.present += dt;
    if (S.chant) chantStep(dt);
    else if ((S.speechT -= dt) <= 0) {
      if (Math.random() < 0.4 && dG < 45) { say1(me, pick(SPEECH)); S.speechT = 5.5; }
      else nextChant();
    }
    // meowing along: the crowd loves it (once a rally gets the cheer line, then just a smaller one)
    const M = typeof window !== 'undefined' && window.__MEOW;
    if (M) {
      if (S.meowN >= 0 && M.count !== S.meowN && !P.car && dG < 12) {
        const v = crowd.filter((p) => p.sl && p.sl.act === 'protest');
        if (v.length) { say1(v[(Math.random() * v.length) | 0], S.cheered ? 'Meow!' : pick(CHEER), 'shout'); S.beat = 1; if (!S.cheered) { S.cheered = true; S.present += 10; } }
      }
      S.meowN = M.count;
    }
    // his car idling next to the rally
    if (P.car && dG < 18 && (S.carT -= dt) <= 0) {
      S.carT = 12; say1(me, 'How dare you.', 'angry');
      const v = crowd.filter((p) => p.sl && p.sl.act === 'protest'); if (v.length) say1(v[(Math.random() * v.length) | 0], pick(IDLE_CAR), 'shout');
    }
    if (S.t > 20 && here < 3) end('scared');
    else if (S.t > 120 || G.clock >= 19 || G.clock < 8) end('done');
  }
  function hardReset() {
    for (const p of crowd) leave(p, true);
    crowd.length = 0; for (const s of slots) s.busy = null;
    if (S.mesh) S.mesh.visible = false;
    S.state = 'idle'; S.next = G.time + 300; S.beat = 0;
  }

  const api = { S, crowd, slots, stage: { ...STAGE, y: STAGE_Y }, me, SIGNS, CHANTS, update, prompt, interact,
    start: () => start(true), end: (why = 'done') => end(why), reset: hardReset, get SV() { return SV; } };
  if (typeof window !== 'undefined') window.__GRETA = Object.assign(api, { G: GRETA });
  return api;
}
