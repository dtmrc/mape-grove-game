// "Never Enough": what happens to the Ghost of John after the Missing Hens (hens.js). Redone 2026-12-17 from diet's brief.
//
// John is not interested in Goobles. He steals hens because a sacrifice keeps his soul at rest on earth: Hell sent him
// back (noise complaint: his music), Heaven was never an option, and without an offering he frays. One hen buys a night
// or two. It is never enough. In the dwelling Goobles picks one of three answers, and each ends in a different boss:
//   A  GIVE HIM YOUR HENS  The coop is emptied. Then he comes back every "ghost week" (2 game days) wanting more: three fish,
//                          a $150 welfare cheque, $400 for "the hot tub fund". Pay and he gets fatter; refuse or miss one and
//                          he gets angrier. After the third, or the first refusal, he moves into your lawn chair: boss
//                          FREELOADER JOHN at the coop (bathrobe, recliner, gold chain; GIMME steals cash, GUILT TRIP, BELLY
//                          BUMP, SNACK BREAK). Goobles' extra move: SAY NO (big hit, and you get the last GIMME back).
//   B  MAKE THE DEMONS     Down the glowing crack by his fire to Hell's Intake Office, Sub-Basement 9. The demons are on
//      DO THEIR JOB        break, forever. Take a number, ring Belphy awake, knock Mordo's coffee off his desk (so he stamps
//                          the form), sit on Supervisor Gorrb's solitaire (so he signs it), hand it in. Belphy and Mordo come
//                          up to collect: boss DAMNED JOHN in the dwelling (hellfire, chains; CHAIN LASH, PEACE AND LOVE shield,
//                          an endless SONG, STRUGGLE). Goobles' extra move: WAKE THE DEMONS (they hit hard, then nod off again).
//                          The hens he hadn't got round to come home.
//   C  DO NOTHING          He takes every hen that night, then terrorises the town one spot a night (Nana's porch, the Donut
//                          Hole, the green). After two nights he haunts the church at night: boss POLTERGEIST JOHN (stretched,
//                          red-eyed, a swarm of spirit hens and flying junk; FOWL SWARM, POLTERGEIST, WAIL stuns, DRAIN eats a
//                          spirit hen). Goobles' extra move: FREE A HEN (thins the swarm; with none left he takes more damage).
// Every ending: the demons finally collect him, the dwelling is empty after, the coop gets hens again (ghost hens after C).
// Own save key mg-johnfate-v1. Made by hens.js (no hook of its own). Debug: window.__FATE.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lambert, basic } from './gfx.js';
import { heightAt } from './terrain.js';
import * as INTM from './interiors.js';
import { makeGhost, animGhost, ghostAlpha } from './johnghost.js';

const KEY = 'mg-johnfate-v1';
const JOHN = 'GHOST OF JOHN';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
let sd = 6661;
const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);   // seeded: the outdoor fights never touch Math.random
const R = (a, b) => Math.round(a + rr() * (b - a));
const GHOST_WEEK = 2;   // game days between John's demands on route A

// ------------------------------------------------------------------ geometry helpers ------------------------------------------------------------------
function tint(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function at(g, x, y, z, ry = 0, rx = 0, rz = 0) { if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }
function merge(list) { return mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); return n; }), false); }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 7) => new THREE.CylinderGeometry(a, b, h, n);
const vmat = (o = {}) => lambert({ vertexColors: true, flatShading: true, ...o });
function signTex(lines, bg, fg, w = 256, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lh = h / (lines.length + 0.4);
  lines.forEach((t, i) => { let s = Math.floor(lh * 0.78); do { g.font = `bold ${s}px monospace`; s -= 1; } while (g.measureText(t).width > w * 0.92 && s > 6); g.fillText(t, w / 2, lh * (i + 0.7)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let GLOW = null;
function glowTex() { if (GLOW) return GLOW; const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); GLOW = new THREE.CanvasTexture(cv); return GLOW; }
const glowSprite = (col, o = 0.7) => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
/** A material that fades with ghostAlpha (it joins the ghost's own material list). */
function keep(g, m, op = 1) { m.transparent = true; m.userData.op = op; m.opacity = op; g.userData.mats.push(m); return m; }

/** A lazy office demon, ~1.25 m: red, pot-bellied, stubby horns, a tie, a tail, little wings. One mesh, facing +z. */
export function makeDemon(skin = 0xc0382a, tie = 0x2a3a6a) {
  const p = [], dark = 0x6a1a14, horn = 0xe8dcc0;
  p.push(tint(at(cyl(0.16, 0.2, 0.42, 7), 0, 0.62, 0), skin));                                      // body
  p.push(tint(at(new THREE.IcosahedronGeometry(0.2, 0).scale(1, 0.85, 0.9), 0, 0.56, 0.05), skin));   // the belly
  p.push(tint(at(box(0.36, 0.1, 0.26), 0, 0.42, 0), 0x2a2420));                                   // belt + trousers
  p.push(tint(at(box(0.06, 0.24, 0.02), 0, 0.72, 0.19, 0, -0.15), tie));                           // tie
  p.push(tint(at(new THREE.IcosahedronGeometry(0.17, 0).scale(1, 0.95, 0.95), 0, 1.0, 0.02), skin));  // head
  for (const s of [-1, 1]) {
    p.push(tint(at(new THREE.ConeGeometry(0.04, 0.16, 5), s * 0.1, 1.17, 0, 0, 0, -s * 0.45), horn));
    p.push(tint(at(box(0.05, 0.02, 0.02), s * 0.06, 1.04, 0.16), 0xffe040));                        // eyes, half shut
    p.push(tint(at(box(0.07, 0.3, 0.07), s * 0.21, 0.66, 0.02, 0, 0, s * 0.2), skin));              // arms
    p.push(tint(at(box(0.09, 0.34, 0.1), s * 0.09, 0.2, 0), 0x2a2420));                             // legs
    p.push(tint(at(box(0.1, 0.05, 0.16), s * 0.09, 0.025, 0.03), dark));                            // hooves
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, s * 0.32, 0.2, -0.05, s * 0.22, -0.12, -0.04], 3)); w.computeVertexNormals();
    p.push(tint(at(w, s * 0.1, 0.78, -0.16), dark));                                                  // wings (tiny, useless)
  }
  p.push(tint(at(box(0.03, 0.03, 0.4), 0, 0.42, -0.3, 0, 0.5), skin), tint(at(new THREE.ConeGeometry(0.05, 0.1, 3), 0, 0.28, -0.5, 0, -1.2), skin));   // tail
  p.push(tint(at(box(0.08, 0.02, 0.05), 0, 0.95, 0.17), dark));                                   // a bored mouth
  const m = new THREE.Mesh(merge(p), vmat()); const g = new THREE.Group(); g.add(m); g.userData.mesh = m;
  return g;
}

// ------------------------------------------------------------------ the three boss forms ------------------------------------------------------------------
function makeFreeloader() {   // A: bloated, bathrobe, gold chain, a recliner under him, a drumstick
  const g = makeGhost(), u = g.userData;
  for (const m of u.mats) if (m.emissive) m.emissive.set(0xf0d8a8);
  u.glow.material.color.set(0xffd27a);
  const robeM = keep(g, lambert({ color: 0x8a2a3a, emissive: 0x3a0a14, flatShading: true }), 0.92);
  const goldM = keep(g, lambert({ color: 0xffd040, emissive: 0x806010 }), 1);
  const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1).scale(1, 0.9, 1.05), robeM); belly.position.set(0, 1.12, 0.08); u.body.add(belly);
  const robe = new THREE.Mesh(cyl(0.25, 0.42, 0.62, 9), robeM); robe.position.set(0, 0.92, 0); u.body.add(robe);
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 4, 14), goldM); chain.rotation.x = 1.25; chain.position.set(0, 1.42, 0.06); u.body.add(chain);
  const stick = new THREE.Mesh(merge([tint(at(new THREE.IcosahedronGeometry(0.07, 0).scale(1, 1.4, 1), 0, 0.08, 0), 0x9a5a20), tint(at(cyl(0.015, 0.015, 0.1, 4), 0, -0.05, 0), 0xf0e8d0)]), keep(g, vmat(), 1));
  stick.position.set(0, -0.52, 0.05); u.arms[1].add(stick);
  const chair = new THREE.Mesh(merge([tint(at(box(1.0, 0.42, 0.9), 0, 0.21, -0.05), 0x5a4030), tint(at(box(1.0, 0.95, 0.22), 0, 0.72, -0.48, 0, -0.25), 0x6a4a38), tint(at(box(0.2, 0.3, 0.9), -0.55, 0.52, -0.05), 0x5a4030), tint(at(box(0.2, 0.3, 0.9), 0.55, 0.52, -0.05), 0x5a4030), tint(at(box(0.9, 0.12, 0.5), 0, 0.3, 0.55, 0, 0.3), 0x5a4030)]), vmat());
  chair.position.y = 0.05; chair.visible = false; g.add(chair);
  g.userData.extra = { belly, robe, chair };
  g.userData.setFat = (k) => { belly.scale.setScalar(0.55 + k * 0.45); robe.scale.set(0.8 + k * 0.35, 1, 0.8 + k * 0.35); };
  g.userData.setFat(0.2);
  g.userData.tick = () => {};
  return g;
}
function makeDamned() {   // B: hellfire tint, iron chains on the wrists and round the chest, flames at the feet
  const g = makeGhost(), u = g.userData;
  for (const m of u.mats) if (m.emissive) m.emissive.set(0xff9a6a);
  u.glow.material.color.set(0xff5a24);
  const iron = keep(g, lambert({ color: 0x3a3436, emissive: 0x2a0a04 }), 1);
  const links = [];
  for (let k = 0; k < 9; k++) { const l = new THREE.TorusGeometry(0.045, 0.012, 4, 8); l.rotateY(k % 2 ? Math.PI / 2 : 0); l.translate(Math.cos(k / 9 * Math.PI * 2) * 0.22, 1.18 + Math.sin(k * 1.3) * 0.02, Math.sin(k / 9 * Math.PI * 2) * 0.16); links.push(l); }
  u.body.add(new THREE.Mesh(merge(links), iron));
  for (const a of u.arms) { const cuff = new THREE.Mesh(cyl(0.06, 0.06, 0.06, 8), iron); cuff.position.y = -0.42; a.add(cuff); const dangle = []; for (let k = 0; k < 5; k++) { const l = new THREE.TorusGeometry(0.04, 0.011, 4, 8); l.rotateY(k % 2 ? Math.PI / 2 : 0); l.translate(0, -0.5 - k * 0.07, 0); dangle.push(l); } a.add(new THREE.Mesh(merge(dangle), iron)); }
  const fl = []; for (let k = 0; k < 5; k++) { const s = glowSprite(k % 2 ? 0xff7a20 : 0xffb040, 0.8); s.position.set(Math.cos(k * 1.26) * 0.3, 0.25, Math.sin(k * 1.26) * 0.3); s.scale.set(0.3, 0.6, 1); g.add(s); fl.push(s); }
  g.userData.tick = (t) => { fl.forEach((s, k) => { s.scale.y = 0.5 + 0.25 * Math.sin(t * 9 + k * 2); s.material.opacity = 0.65 * u.alpha; }); };
  return g;
}
function makePoltergeist(henGeo) {   // C: stretched, red eyes, wild hair, a swarm of spirit hens and flying junk
  const g = makeGhost(), u = g.userData;
  for (const m of u.mats) if (m.emissive) m.emissive.set(0xd8f0e0);
  u.glow.material.color.set(0xff3a4a);
  u.body.scale.set(1, 1.18, 1);
  const hairM = keep(g, lambert({ color: 0x3a2a1a, emissive: 0x1a0a08, flatShading: true }), 0.95);
  const spikes = []; for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; const c = new THREE.ConeGeometry(0.04, 0.22, 4); c.rotateZ(-Math.cos(a) * 1.1); c.rotateX(Math.sin(a) * 1.1); c.translate(Math.cos(a) * 0.1, 0.3, Math.sin(a) * 0.08); spikes.push(c); }
  u.head.add(new THREE.Mesh(merge(spikes), hairM));
  for (const s of [-1, 1]) { const e = glowSprite(0xff2020, 1); e.position.set(s * 0.036, 0.124, 0.13); e.scale.setScalar(0.09); u.head.add(e); keep(g, e.material, 1); }
  const henM = keep(g, basic({ color: 0xbfe6ff, blending: THREE.AdditiveBlending, depthWrite: false }), 0.55);
  const swarm = new THREE.InstancedMesh(henGeo(0xffffff), henM, 6); swarm.frustumCulled = false; g.add(swarm);
  const junk = new THREE.Mesh(merge([
    tint(at(box(0.22, 0.2, 0.4), 0, 0, 0), 0x3a4a6a), tint(at(box(0.05, 0.5, 0.05), 0, -0.3, 0), 0x6a6a6a),                         // mailbox
    tint(at(cyl(0.12, 0.14, 0.2, 6), 1.1, 0, 0.3), 0x3a6a3a), tint(at(new THREE.ConeGeometry(0.12, 0.25, 6), 1.1, 0.22, 0.3), 0xc02020), tint(at(box(0.12, 0.1, 0.1), 1.1, 0.06, 0.4), 0xf0d0b0),   // gnome
    tint(at(cyl(0.18, 0.15, 0.48, 8), -0.9, 0.1, -0.4), 0x5a6a5a),                                                              // trash can
  ]), keep(g, vmat(), 1));
  g.add(junk);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1.1, 1.1, 1.1), _p = new THREE.Vector3();
  g.userData.hens = 6;
  g.userData.tick = (t) => {
    const n = clamp(g.userData.hens | 0, 0, 6); swarm.count = n;
    for (let i = 0; i < n; i++) { const a = t * 1.6 + (i / 6) * Math.PI * 2; _p.set(Math.cos(a) * 1.25, 1.2 + Math.sin(t * 2.3 + i) * 0.35, Math.sin(a) * 1.25); _e.set(0, -a, 0); _q.setFromEuler(_e); _m.compose(_p, _q, _s); swarm.setMatrixAt(i, _m); }
    swarm.instanceMatrix.needsUpdate = true;
    junk.rotation.y = -t * 0.7; junk.position.y = 1.6 + Math.sin(t * 1.3) * 0.2;
  };
  return g;
}

// ------------------------------------------------------------------ words ------------------------------------------------------------------
const CHOICES = [
  { id: 'A', name: 'GIVE HIM YOUR HENS', blurb: 'All of them. He gets to rest easy. For a while.' },
  { id: 'B', name: 'MAKE THE DEMONS DO THEIR JOB', blurb: 'Somebody down there is supposed to collect him. Go down the crack and make them.' },
  { id: 'C', name: 'DO NOTHING', blurb: 'Shrug. Go home. Not your problem. Probably.' },
];
const PICKED = {
  A: [[JOHN, 'All of them? ALL of them? Cat, you\'re a saint. An actual saint. I\'d know, I\'ve been turned away by several.'], [JOHN, 'I\'ll never ask for anything ever again. This is it. This is all I need.'], ['', 'He will ask for more. You can tell by the way he says "ever".'], ['', 'That night the coop goes quiet. Six hens, one very happy ghost.']],
  B: [[JOHN, 'The demons? Ha! Good luck. Intake has been on lunch since about 1980.'], [JOHN, 'Down the crack, first door on the left, take a number. Tell them John says hello. Actually, don\'t. They hate me down there.'], ['', 'The crack by the fire glows a little brighter, like it heard.']],
  C: [[JOHN, '...Right. Okay. That\'s fine. Totally fine.'], [JOHN, 'I\'ll just help myself, then.'], ['', 'Goobles turns round and walks off. Behind him, the fire burns red for a second. Just a second.']],
};
const DEMANDS = [
  { kind: 'fish', n: 3, note: '"GHOST WEEK 1. THREE FISH, PLEASE. I\'M ON A FIXED INCOME. - J"', ask: [[JOHN, 'Morning! So, small thing. The hens were lovely. Gone now, but lovely.'], [JOHN, 'Three fish should tide me over. Just three. Raw is fine.']] },
  { kind: 'cash', n: 150, note: '"GHOST WEEK 2. $150. CALL IT A WELFARE CHEQUE. YOU WON\'T EVEN NOTICE. - J"', ask: [[JOHN, 'Turns out fish are a snack. Not a sacrifice. Technically.'], [JOHN, 'A hundred and fifty dollars. I\'ll buy my own hens. Responsibly. Probably.']] },
  { kind: 'cash', n: 400, note: '"GHOST WEEK 3. $400. HOT TUB FUND. A SOUL NEEDS TO UNWIND. - J"', ask: [[JOHN, 'I\'ve been thinking about my wellbeing. I deserve nice things. You agree.'], [JOHN, 'Four hundred. For a hot tub. A haunted hot tub. Don\'t look at me like that.']] },
];
const PESTER = ['Is that a fish in your bag or are you just pleased to see me?', 'You know what goes great with eternity? Snacks.', 'I\'m not a burden. I\'m a lifestyle.', 'Just checking in! About the thing! The payment thing!', 'Lovely day for giving, isn\'t it?'];
const C_SPOTS = [
  { id: 'nana', label: 'Nana\'s porch', news: 'Nana\'s porch swing was rocking on its own all night. Her garden gnomes are on the roof. All of them.' },
  { id: 'donut', label: 'the Donut Hole', news: 'Someone glazed the Donut Hole. The building. With actual glaze. There are feathers stuck in it.' },
  { id: 'green', label: 'the town green', news: 'The town green has a circle of feathers burned into it. Everyone is very calm about it. Nobody slept.' },
];
const C_PLEA = [['', 'A flyer is taped to the RV door, written in a shaky hand: "TOWN MEETING CANCELLED. GHOST. PLEASE, SOMEONE."'], ['', 'Underneath, in Nana\'s writing: "He\'s at the church every night now, sweetie. Bring a sweater."']];

// ------------------------------------------------------------------ the module ------------------------------------------------------------------
export function makeJohnFate(ctx) {
  const { scene, G, P, cat, places, fishing, quests, cave, say, toast, Sfx, addCash, isTouch, hens, henGeo } = ctx;
  let SV = {}; try { SV = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { SV = {}; }
  const fresh = () => ({ route: null, stage: null, paid: 0, missed: 0, dem: 0, due: 0, asked: -1, taken: 0, terror: 0, plea: 0, hell: {}, tries: 0, ending: null });
  SV = Object.assign(fresh(), SV); SV.hell ||= {};
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* private mode */ } };
  const S = { battle: null, choice: null, t: 0, boss: null, pesterT: 0, pesterSaid: false, absent: false, enterT: -1 };
  const api = { S, get SV() { return SV; } };
  const dist = (x, z) => Math.hypot(P.x - x, P.z - z);
  const inRoom = () => INTM.current();
  const inLayer1 = (o) => { o.traverse((x) => { x.layers.set(1); x.userData.noLift = true; }); return o; };   // things added to a room after it was built
  const COOP = hens.COOP;
  const churchSpot = () => (places.church ? { x: places.church.x, z: places.church.z + 1 } : null);   // over the front steps

  // ---------- models ----------
  const MODELS = {};
  const model = (f) => MODELS[f] || (MODELS[f] = f === 'A' ? makeFreeloader() : f === 'B' ? makeDamned() : makePoltergeist(henGeo));
  function placeOutdoor(m, x, z, yaw) { if (m.parent !== scene) scene.add(m); m.position.set(x, heightAt(x, z), z); m.rotation.y = yaw; }

  // ---------- overlay: choice + battle (same look as the hen battle had) ----------
  const css = document.createElement('style');
  css.textContent = `
#johnbt { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); width: min(800px, calc(100vw - 24px)); z-index: 58; display: none; font-size: 21px; line-height: 1.1; text-shadow: none; color: #e8eeff; }
#johnbt.on { display: block; }
#johnbt .bars { display: flex; gap: 12px; margin-bottom: 8px; }
#johnbt .bar { flex: 1; background: rgba(10, 14, 30, 0.88); border: 3px solid #c8c0a0; box-shadow: 4px 4px 0 #000; padding: 4px 10px; }
#johnbt .bar b { font-weight: normal; letter-spacing: 2px; font-size: 17px; color: var(--gold, #ffd23f); }
#johnbt .bar .hp { height: 10px; background: #2a2f44; border: 2px solid #000; margin-top: 3px; }
#johnbt .bar .hp i { display: block; height: 100%; background: #6fe07a; transition: width 0.25s; }
#johnbt .bar small { float: right; font-size: 17px; }
#johnbt .box { display: flex; gap: 12px; background: rgba(10, 14, 30, 0.92); border: 3px solid #c8c0a0; box-shadow: 6px 6px 0 #000; padding: 8px 12px; min-height: 150px; }
#johnbt .cmds { flex: 0 0 210px; border-right: 2px solid #44506a; padding-right: 10px; }
#johnbt .cmd { padding: 2px 8px; margin: 2px 0; cursor: pointer; border: 2px solid transparent; font-size: 21px; }
#johnbt .cmd.sel { border-color: var(--gold, #ffd23f); background: #2a2f44; color: var(--gold, #ffd23f); }
#johnbt .cmd.off { opacity: 0.4; }
#johnbt .msg { flex: 1; cursor: pointer; }
#johnbt .msg .who { font-size: 16px; letter-spacing: 3px; color: #ff8ab0; }
#johnbt .msg .st { font-size: 16px; color: #9ad0ff; margin-top: 6px; }
#johnbt .msg .more { float: right; color: var(--gold, #ffd23f); animation: johnblink 0.8s steps(2) infinite; }
@keyframes johnblink { 50% { opacity: 0; } }
@media (max-width: 600px) { #johnbt { font-size: 17px; } #johnbt .cmds { flex-basis: 150px; } #johnbt .cmd { font-size: 16px; } }
`;
  document.head.appendChild(css);
  const ov = document.createElement('div'); ov.id = 'johnbt';
  ov.innerHTML = '<div class="bars"><div class="bar g"><b>GOOBLES</b><small class="gv"></small><div class="hp"><i></i></div></div><div class="bar j"><b class="jn"></b><small class="jv"></small><div class="hp"><i></i></div></div></div><div class="box"><div class="cmds"></div><div class="msg"></div></div>';
  document.body.appendChild(ov);
  const $ = (s) => ov.querySelector(s);
  const open = () => { ov.classList.add('on'); document.body.classList.add('menu'); };
  const close = () => { ov.classList.remove('on'); document.body.classList.remove('menu'); };
  ov.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); e.preventDefault();
    const c = e.target.closest('.cmd');
    if (c && S.battle && S.battle.mode === 'menu') { S.battle.sel = +c.dataset.i; renderBattle(); return confirm(); }
    if (c && S.choice) { S.choice.sel = +c.dataset.i; return confirm(); }
    confirm();
  });
  addEventListener('keydown', (e) => {
    if (!S.battle && !S.choice) return;
    const k = e.key.toLowerCase();
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.repeat) return;
    if (['w', 'arrowup'].includes(k)) move(-1);
    else if (['s', 'arrowdown'].includes(k)) move(1);
    else if (['e', 'f', 'enter', ' '].includes(k)) confirm();
  }, true);
  function move(d) {
    const B = S.battle;
    if (B && B.mode === 'menu') { const n = moves().length; B.sel = (B.sel + d + n) % n; Sfx.blip(440); renderBattle(); }
    else if (S.choice) { const n = S.choice.opts.length; S.choice.sel = (S.choice.sel + d + n) % n; Sfx.blip(440); renderChoice(); }
  }
  function confirm() {
    if (S.choice) return pickChoice();
    const B = S.battle; if (!B) return;
    if (B.mode === 'msg') { Sfx.blip(660); return nextMsg(); }
    const m = moves()[B.sel];
    if (m.id === 'fish' && !anyFish()) { Sfx.blip(180); B.msgs = [['', 'No fish in your bag. (Catch one at the lake first.)']]; B.after = 'menu'; B.mode = 'msg'; return renderBattle(); }
    playerMove(m.id);
  }

  // ---------- the choice in the dwelling ----------
  function ask(title, opts, cb, letters = false, lair = false) { S.choice = { sel: 0, title, opts, cb, letters, lair }; open(); renderChoice(); }
  api.openChoice = () => ask('WHAT DOES GOOBLES DO?', CHOICES, (id) => choose(id), true, true);
  function renderChoice() {
    const C = S.choice;
    $('.bars').style.display = 'none';
    $('.cmds').innerHTML = C.opts.map((c, i) => `<div class="cmd${i === C.sel ? ' sel' : ''}" data-i="${i}">${C.letters ? String.fromCharCode(65 + i) + '. ' : ''}${c.name}</div>`).join('');
    $('.msg').innerHTML = `<div class="who">${C.title}</div><div>${C.opts[C.sel].blurb}</div>`;
  }
  function pickChoice() {
    const C = S.choice, c = C.opts[C.sel]; S.choice = null; close(); Sfx.blip(700);
    C.cb(c.id);
  }
  function choose(r) {
    SV = fresh(); SV.route = r; SV.startDay = hens.SV.day | 0; store();
    const g = cave && cave.S && cave.S.gh; if (g) g.talking = true;
    say(PICKED[r], () => {
      if (g) g.talking = false;
      if (r === 'A') { hens.SV.hens = 0; hens.store(); SV.stage = 'pester'; SV.dem = 0; SV.due = (hens.SV.day | 0) + GHOST_WEEK; SV.asked = -1; }
      else if (r === 'B') { SV.stage = 'hell'; }
      else { SV.stage = 'gone'; }
      store(); hens.chosen(r);
      if (quests && quests.track) quests.track('neverenough');
      toast('New quest: Never Enough', 3); Sfx.jingle && Sfx.jingle();
    });
  }

  // ---------- nights (hens.js calls this at 3:00) ----------
  api.onNight = (day) => {
    if (!SV.route || SV.ending) return;
    if (SV.route === 'A' && SV.stage === 'pester') {
      if (day >= SV.due) {
        if (SV.asked >= 0) { SV.missed = 1; SV.stage = 'boss'; SV.news = 'missed'; }   // never paid: he moves in
        else { SV.asked = SV.dem; SV.due = day + GHOST_WEEK; SV.news = 'demand'; }
      }
    } else if (SV.route === 'C') {
      if (SV.stage === 'gone') { hens.SV.hens = 0; hens.store(); SV.stage = 'terror'; SV.news = 'took'; }
      else if (SV.stage === 'terror') { SV.terror = Math.min(C_SPOTS.length, (SV.terror | 0) + 1); SV.news = 'terror'; if (SV.terror >= 2) SV.stage = 'boss'; }
    }
    store();
  };

  // ---------- route A: demands ----------
  const demand = () => DEMANDS[SV.asked] || null;
  function anyFish() { const b = fishing && fishing.S && fishing.S.bag; if (!b) return null; return b.find((f) => !(fishing.FISH[f.id] && fishing.FISH[f.id].junk) && !f.hat) || null; }
  function takeFish(f) { const b = fishing.S.bag, i = b.indexOf(f); if (i < 0) return false; if (fishing.removeFish) return fishing.removeFish(f.id, 1) > 0; b.splice(i, 1); return true; }
  const fishCount = () => (fishing && fishing.S ? fishing.S.bag.filter((f) => !(fishing.FISH[f.id] && fishing.FISH[f.id].junk) && !f.hat).length : 0);
  function payDemand() {
    const d = demand(); if (!d) return;
    if (d.kind === 'fish') { if (fishCount() < d.n) return say([[JOHN, `Three fish. You have ${fishCount()}. I can count. I have a lot of time to practise.`]]); for (let i = 0; i < d.n; i++) takeFish(anyFish()); }
    else { if ((G.cash | 0) < d.n) return say([[JOHN, `$${d.n}. You have $${G.cash | 0}. I'll wait. I'm very good at waiting. It's most of what I do.`]]); addCash(-d.n); SV.taken = (SV.taken | 0) + d.n; }
    Sfx.pickup(); SV.paid = (SV.paid | 0) + 1; SV.dem = SV.asked + 1; SV.asked = -1;
    if (SV.dem >= DEMANDS.length) { SV.stage = 'boss'; store(); return say([[JOHN, 'Lovely. LOVELY. And you know what I\'ve realised, sitting here, getting bigger?'], [JOHN, 'I don\'t need hens. I don\'t need fish. I need EVERYTHING. Your chair. Your RV. Your lawn. I\'m moving in.'], ['', 'He settles into your lawn chair. The lawn chair turns into a recliner. That\'s not how chairs work.']], () => startBoss('A')); }
    SV.due = (hens.SV.day | 0) + GHOST_WEEK; store();
    say([[JOHN, 'Bless you. You\'re a pillar of the community. I\'ll see you next ghost week. Ghost weeks are two days long. Look it up.'], ['', 'He looks a little rounder than last time.']]);
  }
  function refuse() {
    SV.stage = 'boss'; store();
    say([[JOHN, 'No? NO? After everything I\'ve... after everything YOU\'VE done for me?'], [JOHN, 'Fine. Then I\'m not leaving. I live here now. In your chair. Forever.']], () => startBoss('A'));
  }

  // ---------- route B: Hell's Intake Office (code-only room under the dwelling's crack) ----------
  const HELL = { W: 14, D: 12, H: 3.4 };
  const HSPOT = { machine: { x: -4.6, z: 3.3 }, belphy: { x: -3.2, z: 0.65 }, mordo: { x: 0.6, z: 0.65 }, gorrb: { x: 5.3, z: -1.7 }, up: { x: 0, z: 4.9 } };   // where the cat stands
  const hall = { demons: {} };
  function buildHell() {
    const root = new THREE.Group(), cols = [], { W, D, H } = HELL, p = [];
    const solid = (cx, cz, w, d, h = 1.2) => cols.push({ kind: 'box', cx, cz, w, d, rot: 0, h });
    // floor tiles, walls, ceiling: inward boxes, vertex coloured
    for (let x = -W / 2; x < W / 2; x += 1) for (let z = -D / 2; z < D / 2; z += 1) p.push(tint(at(box(0.98, 0.04, 0.98), x + 0.5, -0.02, z + 0.5), ((x + z + 100) % 2) ? 0x5a1a16 : 0x3a1210));
    p.push(tint(at(box(W, H, 0.2), 0, H / 2, -D / 2 - 0.1), 0x7a4a3a), tint(at(box(W, H, 0.2), 0, H / 2, D / 2 + 0.1), 0x7a4a3a), tint(at(box(0.2, H, D), -W / 2 - 0.1, H / 2, 0), 0x6a3a2e), tint(at(box(0.2, H, D), W / 2 + 0.1, H / 2, 0), 0x6a3a2e));
    p.push(tint(at(box(W, 0.1, D), 0, H + 0.05, 0), 0x2a1a16));
    for (const [z, w] of [[-D / 2 + 0.02, W], [D / 2 - 0.02, W]]) p.push(tint(at(box(w, 0.9, 0.04), 0, 0.45, z), 0x4a1e18));   // wainscot
    for (const x of [-W / 2 + 0.02, W / 2 - 0.02]) p.push(tint(at(box(0.04, 0.9, D), x, 0.45, 0), 0x4a1e18));
    // the counter with three windows, desks behind it
    p.push(tint(at(box(W - 4, 1.05, 0.5), -1, 0.52, -0.2), 0x6a4a30), tint(at(box(W - 4, 0.06, 0.62), -1, 1.07, -0.2), 0x8a6a48));
    solid(-1, -0.2, W - 4, 0.5, 1.1);
    for (const x of [-3.2, 0.6]) { p.push(tint(at(box(1.4, 0.75, 0.8), x, 0.38, -1.6), 0x5a3a24)); p.push(tint(at(box(0.5, 0.45, 0.5), x, 0.22, -2.4), 0x2a2a2a)); }
    p.push(tint(at(box(0.18, 0.12, 0.18), -3.2, 1.16, -0.25), 0xd8b040));   // the bell on Belphy's window
    p.push(tint(at(cyl(0.05, 0.045, 0.12, 6), 0.95, 1.16, -0.2), 0xe8e0d0), tint(at(box(0.12, 0.06, 0.08), 0.35, 1.13, -0.2), 0x2a2a2a));   // Mordo's coffee + stamp
    // Gorrb's corner: a card table and a recliner
    p.push(tint(at(box(1.2, 0.05, 0.9), 4.6, 0.72, -3.0), 0x2a5a2a), tint(at(box(0.08, 0.7, 0.08), 4.1, 0.35, -3.35), 0x3a3a3a), tint(at(box(0.08, 0.7, 0.08), 5.1, 0.35, -2.65), 0x3a3a3a));
    for (let k = 0; k < 7; k++) p.push(tint(at(box(0.12, 0.01, 0.17), 4.2 + (k % 4) * 0.22, 0.755, -3.2 + ((k / 4) | 0) * 0.3, k * 0.1), k % 2 ? 0xf8f8f0 : 0xf0e8e8));
    solid(4.6, -3.0, 1.2, 0.9, 0.8);
    // take-a-number machine, a water cooler full of lava, filing cabinets, a dead office plant, queue posts
    p.push(tint(at(box(0.08, 1.1, 0.08), HSPOT.machine.x, 0.55, HSPOT.machine.z - 0.6), 0x8a8a90), tint(at(box(0.36, 0.42, 0.26), HSPOT.machine.x, 1.2, HSPOT.machine.z - 0.6), 0xc02020));
    p.push(tint(at(box(0.4, 0.95, 0.4), -6.2, 0.48, -4.8), 0xe0e0e0), tint(at(cyl(0.17, 0.17, 0.45, 8), -6.2, 1.18, -4.8), 0xff5a10));
    for (let k = 0; k < 4; k++) p.push(tint(at(box(0.6, 1.4, 0.55), -5.6 + k * 0.65, 0.7, -5.65), 0x6a6a70), tint(at(box(0.2, 0.03, 0.02), -5.6 + k * 0.65, 1.1, -5.36), 0xd0d0d0));
    solid(-4.6, -5.6, 2.7, 0.6, 1.4); solid(-6.2, -4.8, 0.5, 0.5, 1.4);
    p.push(tint(at(cyl(0.2, 0.16, 0.36, 7), 6.3, 0.18, 4.8), 0x8a4a2a), tint(at(cyl(0.015, 0.015, 0.7, 4), 6.3, 0.7, 4.8, 0, 0, 0.3), 0x3a2a1a));
    for (let k = 0; k < 6; k++) { const x = -5.8 + k * 1.6; p.push(tint(at(cyl(0.04, 0.05, 0.9, 6), x, 0.45, 1.5), 0xb8b8c0)); if (k) p.push(tint(at(box(1.55, 0.05, 0.02), x - 0.8, 0.82, 1.5), 0xa02020)); }
    // the crack you came down: a glowing gash in the front wall with a rope ladder
    p.push(tint(at(box(1.0, 2.6, 0.06), 0, 1.3, D / 2 - 0.05), 0xff6a20));
    for (let k = 0; k < 8; k++) p.push(tint(at(box(0.6, 0.03, 0.05), 0, 0.3 + k * 0.32, D / 2 - 0.15), 0xb89a60));
    root.add(new THREE.Mesh(merge(p), vmat()));
    const sign = (lines, bg, fg, w, h, x, y, z, ry = 0, pw = 512, ph = 128) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic({ map: signTex(lines, bg, fg, pw, ph) })); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m; };
    sign(['HELL - INTAKE - SUB-BASEMENT 9'], '#1a0a08', '#ff7a40', 6, 0.5, -1, 2.85, -D / 2 + 0.02);
    hall.serving = sign(['NOW SERVING', '12'], '#100404', '#ff3020', 1.4, 0.7, -1, 2.1, -D / 2 + 0.02, 0, 256, 128);
    sign(['WINDOW 1', 'OVERDUE SOULS'], '#2a1a10', '#f0d8a0', 1.0, 0.36, -3.2, 1.55, -0.2, 0, 256, 96);
    sign(['WINDOW 2', 'STAMPS'], '#2a1a10', '#f0d8a0', 1.0, 0.36, 0.6, 1.55, -0.2, 0, 256, 96);
    sign(['TAKE A NUMBER'], '#c02020', '#ffffff', 0.5, 0.16, HSPOT.machine.x, 1.52, HSPOT.machine.z - 0.46, 0, 256, 80);
    sign(['THE LINE STARTS HERE', '(ETERNALLY)'], '#f0e8d8', '#3a1a10', 1.4, 0.5, -5.8, 1.6, 1.5, Math.PI, 384, 128);
    sign(['HANG IN THERE'], '#3a6a8a', '#ffffff', 0.9, 0.3, 6.95, 1.7, 0, -Math.PI / 2, 256, 80);
    sign(['SUPERVISOR', 'GORRB', '(ON BREAK)'], '#3a2a1a', '#e8c070', 1.0, 0.5, 6.95, 1.9, -3.0, -Math.PI / 2, 256, 128);
    sign(['NOISE COMPLAINTS: SEE J.L. FILE', '(DO NOT PLAY THE TAPE)'], '#f0e8d8', '#3a1a10', 1.8, 0.36, -6.95, 1.7, -1.5, Math.PI / 2, 512, 100);
    // the three demons
    hall.demons.belphy = makeDemon(0xc0382a, 0x2a3a6a); hall.demons.belphy.position.set(-3.2, 0.45, -2.2); hall.demons.belphy.rotation.x = 0.5; root.add(hall.demons.belphy);   // asleep, face down on the desk
    hall.demons.mordo = makeDemon(0xa8402a, 0x6a2a2a); hall.demons.mordo.position.set(0.6, 0.42, -2.3); root.add(hall.demons.mordo);
    hall.demons.gorrb = makeDemon(0x8a2a3a, 0xd0b030); hall.demons.gorrb.scale.setScalar(1.25); hall.demons.gorrb.position.set(4.6, 0, -3.9); root.add(hall.demons.gorrb);
    const lava = glowSprite(0xff6010, 0.7); lava.position.set(-6.2, 1.2, -4.8); lava.scale.setScalar(1.2); root.add(lava);
    const crackGlow = glowSprite(0xff5010, 0.6); crackGlow.position.set(0, 1.3, D / 2 - 0.3); crackGlow.scale.set(2.2, 3.2, 1); root.add(crackGlow);
    const L = [{ x: -3, y: 3.0, z: -2, c: 0xff8a5a, i: 0.9 }, { x: 3, y: 3.0, z: -2, c: 0xff8a5a, i: 0.9 }, { x: 0, y: 3.0, z: 3, c: 0xffa070, i: 0.8 }, { x: 0, y: 1.3, z: D / 2 - 0.6, c: 0xff5a10, i: 0.8, flicker: true }, { x: -6.2, y: 1.3, z: -4.5, c: 0xff6010, i: 0.5, flicker: true }];
    return {
      group: root, size: [W, D], cols, spawn: { x: HSPOT.up.x, z: HSPOT.up.z - 0.4, yaw: Math.PI }, exit: { x: 0, z: D / 2 - 0.4, r: 0.5 }, lights: L, name: 'Hell: Intake', cam: { maxDist: 4.6, height: 3.0 },
      interact: [],
      update: (t) => {
        const H2 = hall.demons; if (!H2.belphy) return;
        if (!SV.hell.awake) H2.belphy.position.y = 0.45 + Math.sin(t * 1.2) * 0.015;
        H2.gorrb.rotation.y = Math.sin(t * 0.4) * 0.2;
        lava.material.opacity = 0.6 + Math.sin(t * 3) * 0.1; crackGlow.material.opacity = 0.5 + Math.sin(t * 2.2) * 0.12;
      },
    };
  }
  INTM.registerRoom('hellintake', { name: 'Hell: Intake', build: buildHell });
  INTM.lock('hellintake');   // its exit is the ladder spot ("Climb back up"), back into the dwelling
  const lairOut = () => (cave && cave.spot ? { x: cave.spot.x + Math.sin(cave.spot.yaw) * 4, z: cave.spot.z + Math.cos(cave.spot.yaw) * 4, yaw: cave.spot.yaw } : undefined);
  function transit(fn) { if (cave && cave.S) cave.S.transit = true; try { fn(); } finally { if (cave && cave.S) cave.S.transit = false; } }
  api.goHell = () => transit(() => INTM.enter('hellintake', { instant: true, returnTo: lairOut() }));
  api.goLairFromHell = () => transit(() => INTM.enter('cavelair', { instant: true, spawn: { x: 0.8, z: -2.2, yaw: Math.PI }, returnTo: lairOut() }));
  const H = () => SV.hell;
  function hellNear() {
    const Rm = window.__INT && window.__INT.room; if (!Rm || inRoom() !== 'hellintake') return null;
    const lx = P.x - Rm.origin.x, lz = P.z - Rm.origin.z, n = (s, r = 1.3) => Math.hypot(lx - s.x, lz - s.z) < r;
    const h = H();
    if (n(HSPOT.up, 1.1)) return { text: h.done ? 'Climb back up, with the collection crew' : 'Climb back up the crack', fn: () => { if (h.done) { SV.stage = 'boss'; store(); } api.goLairFromHell(); } };
    if (n(HSPOT.machine)) return { text: h.ticket ? 'Look at your ticket' : 'Take a number', fn: () => { if (h.ticket) return toast('Your ticket: 6,666,667. Now serving: 12.', 3); h.ticket = 1; store(); Sfx.blip(900); say([['', 'Ding. A ticket rolls out: 6,666,667.'], ['', 'The sign says NOW SERVING: 12. It has said that for a while. There is dust on the 12.']]); } };
    if (n(HSPOT.belphy)) {
      if (h.done) return { text: 'Talk to Belphy', fn: () => say([['Belphy', 'Crew\'s ready. Me and Mordo. Don\'t rush us.']]) };
      if (h.signed) return { text: 'Hand in the form', fn: () => { h.done = 1; store(); Sfx.jingle && Sfx.jingle(); say([['Belphy', 'Stamped AND signed. Huh. Nobody\'s ever done both.'], ['Belphy', 'Overdue collection, one soul, musician, annoying. Fine. FINE. Mordo! We\'re going up.'], ['Mordo', 'Ugh.'], ['', 'The two demons shuffle toward the ladder like it\'s Monday. It is always Monday down here.']]); } };
      if (h.form) return { text: 'Talk to Belphy', fn: () => say([['Belphy', 'Stamp from Mordo, signature from Gorrb. Then come back. Then I\'ll think about it.']]) };
      if (!h.ticket) return { text: 'Wake the demon at Window 1', fn: () => say([['', 'A demon is asleep face down on the desk. The nameplate says BELPHY. A sign beside it: "TAKE A NUMBER".'], ['', 'Rules are rules. Even down here. Especially down here.']]) };
      return { text: `Ring the bell (${h.bell | 0}/3)`, fn: ringBell };
    }
    if (n(HSPOT.mordo)) {
      if (!h.form) return { text: 'Talk to the demon at Window 2', fn: () => say([['Mordo', 'Stamps. On break. Come back never.']]) };
      if (!h.stamp) return { text: 'Knock his coffee off the desk', fn: () => { h.stamp = 1; store(); Sfx.punch && Sfx.punch(); say([['', 'Goobles holds eye contact with Mordo. One paw on the mug. Slowly, slowly...'], ['', 'Crash.'], ['Mordo', '...Well, I\'m up now, aren\'t I.'], ['', 'He stamps the form, mostly to make you leave. APPROVED (UGH).']]); } };
      return { text: 'Talk to Mordo', fn: () => say([['Mordo', 'You owe me a coffee. You won\'t pay. Cats never pay.']]) };
    }
    if (n(HSPOT.gorrb, 1.5)) {
      if (!h.stamp) return { text: 'Talk to the supervisor', fn: () => say([['Gorrb', h.form ? 'No stamp, no signature. That\'s policy. I wrote it. On my break.' : 'I\'m on break. I\'ve been on break since the Bronze Age. Ask at the window.']]) };
      if (!h.signed) return { text: 'Sit on his cards', fn: () => { h.signed = 1; store(); Sfx.blip(300); say([['', 'Goobles hops onto the card table and sits squarely on the solitaire.'], ['Gorrb', 'I was winning.'], ['', 'Goobles does not move. Goobles will never move.'], ['Gorrb', 'FINE. Give me the form. There. Signed. Now get off my game.']]); } };
      return { text: 'Talk to Gorrb', fn: () => say([['Gorrb', 'The singer, eh? We sent him up for a reason. Every song. On repeat. Even the tormented asked for earplugs.']]) };
    }
    return null;
  }
  function ringBell() {
    const h = H(); h.bell = (h.bell | 0) + 1; store(); Sfx.blip(1200);
    if (h.bell === 1) return toast('Ding. Belphy snores.', 2.5);
    if (h.bell === 2) return toast('Ding! Belphy snores louder, out of spite.', 2.5);
    h.awake = 1; h.form = 1; store();
    const b = hall.demons.belphy; if (b) { b.rotation.x = 0; b.position.y = 0.45; }
    if (hall.serving) hall.serving.material.map = signTex(['NOW SERVING', '6,666,667'], '#100404', '#ff3020', 256, 128);
    say([['Belphy', 'DING DING DING. Yes. What. I\'m awake. I was meditating.'], ['Belphy', 'Number... six million six hundred and sixty-six thousand six hundred and sixty-seven. Ugh. Fine. What do you want.'], ['', 'Goobles stares at the ceiling. Up, toward the dwelling, toward the off-key humming you can somehow still hear.'], ['Belphy', 'Oh, HIM. Overdue collection. We sent him up on purpose. The music.'], ['Belphy', 'Form 66-6J. Needs a stamp from Mordo and a signature from the supervisor. Both on break. Good luck.']]);
  }
  INTM.addPrompt((id) => { if (id !== 'hellintake') return null; const n = hellNear(); return n ? { text: n.text, btn: 'USE' } : null; });
  INTM.addUse((id) => { if (id !== 'hellintake') return false; const n = hellNear(); if (!n) return false; n.fn(); return true; });

  // ---------- bosses ----------
  const FORMS = {
    A: { name: 'FREELOADER JOHN', unit: 'ENTITLEMENT', special: { id: 'no', name: 'SAY NO', blurb: 'A firm, clear no. Big damage, and if he just took your money, you take it back.' } },
    B: { name: 'DAMNED JOHN', unit: 'ECTO', special: { id: 'demons', name: 'WAKE THE DEMONS', blurb: 'Clap. Hiss. Make the collection crew actually collect. They hit hard for two turns, then drift off.' } },
    C: { name: 'POLTERGEIST JOHN', unit: 'WRATH', special: { id: 'free', name: 'FREE A HEN', blurb: 'Swat a spirit hen loose from his swarm. Fewer hens, weaker swarm. With none left, he comes apart faster.' } },
  };
  const BASE = [
    { id: 'paw', name: 'PAW', blurb: 'A solid swat. Ghosts hate being touched.' },
    { id: 'hiss', name: 'HISS', blurb: 'A little damage, and his next move hits half as hard.' },
    { id: 'ignore', name: 'IGNORE', blurb: 'Turn your back on him. Devastating, if it lands.' },
    { id: 'nap', name: 'NAP', blurb: 'Heal 25. He gets a free turn.' },
    { id: 'fish', name: 'FISH', blurb: 'Throw a fish. He drops everything to eat it.' },
  ];
  const moves = () => { const B = S.battle; return B ? [BASE[0], FORMS[B.form].special, ...BASE.slice(1)] : BASE; };
  function bossModel(form) {
    if (form === 'B') return cave && cave.ghost;
    return model(form);
  }
  function startBoss(form) {
    if (S.battle) return;
    SV.stage = 'boss'; store();
    const F = FORMS[form];
    const max = form === 'A' ? 120 + 25 * (SV.paid | 0) : form === 'B' ? 170 : 150;
    S.battle = { form, j: max, max, sel: 0, mode: 'msg', msgs: [], after: 'menu', hiss: 0, weak: 0, guard: 0, song: 0, stun: 0, mot: 0, gimme: 0, hens: 6, snack: 0, drain: 0, struggle: 0, k: form === 'A' && SV.missed ? 1.25 : 1, flash: 0 };
    G.hp = Math.max(G.hp, 70);
    // stage the fight: the boss faces the cat
    const B = S.battle;
    if (form === 'B') {
      const g = cave && cave.S && cave.S.gh, Rm = window.__INT && window.__INT.room;
      if (cave && cave.ghost && !cave.S.damned) { const d = inLayer1(makeDamned()); cave.S.damned = d; d.visible = false; cave.ghost.parent && cave.ghost.parent.add(d); }
      if (g && Rm) { g.state = 'haunt'; g.a = 1; g.talking = true; const lx = P.x - Rm.origin.x, lz = P.z - Rm.origin.z; g.x = clamp(lx + Math.sin(P.yaw) * 3.6, -12, 12); g.z = clamp(lz + Math.cos(P.yaw) * 3.6, -10, 10); }
      if (cave && cave.S.damned && cave.ghost) { cave.ghost.visible = false; }
      placeDemons(true);
      B.msgs = [['', 'Belphy and Mordo climb out of the crack, yawning. They are carrying a clipboard and a very long chain.'], [JOHN, 'Oh, NOW you show up? Forty years! I sent letters!'], ['Belphy', 'Overdue collection. Sign here. Or don\'t. We\'re taking you either way. Eventually.'], [JOHN, 'I am NOT going back down there! You don\'t even like my music!'], ['', 'Hellfire curls up out of the crack and wraps round him. The chains snap shut. He does not care. He is going to fight.'], ['', `${F.name} wants a fight!`]];
    } else if (form === 'A') {
      const m = model('A'), x = COOP.x + 1.2, z = COOP.z + 4.8; placeOutdoor(m, x, z, Math.atan2(P.x - x, P.z - z)); m.userData.extra.chair.visible = true; m.userData.setFat(clamp(0.5 + (SV.paid | 0) * 0.25, 0, 1.3)); ghostAlpha(m, 1);
      P.yaw = Math.atan2(x - P.x, z - P.z);
      B.msgs = [['', 'John is sprawled in a recliner in the middle of your lawn, in a bathrobe, eating a drumstick. A gold chain glints on his chest.'], [JOHN, SV.missed ? 'You MISSED a payment. Do you know how that made me feel? HUNGRY.' : 'You\'ve been so generous. That\'s the problem. Now I need MORE.'], ['', `${F.name} wants a fight!`]];
    } else {
      const m = model('C'), ch = churchSpot() || { x: P.x + 4, z: P.z }, x = ch.x, z = ch.z; placeOutdoor(m, x, z, Math.atan2(P.x - x, P.z - z)); m.scale.setScalar(1.25); ghostAlpha(m, 1); m.userData.hens = 6;
      P.yaw = Math.atan2(x - P.x, z - P.z);
      B.msgs = [['', 'The church bell rings by itself. Thirteen times. A swarm of see-through hens circles the steeple, and in the middle of it...'], [JOHN, 'I TOOK THEM ALL AND IT\'S STILL NOT ENOUGH! IT\'S NEVER ENOUGH!'], ['', 'A mailbox, a garden gnome and a trash can float up around him. His eyes are red now.'], ['', `${F.name} wants a fight!`]];
    }
    S.boss = { form, t: 0 };
    open(); Sfx.blip(300); renderBattle();
  }
  function placeDemons(on) {
    const g = cave && cave.ghost && cave.ghost.parent; if (!g) return;
    if (!S.lairDemons) { S.lairDemons = [makeDemon(0xc0382a, 0x2a3a6a), makeDemon(0xa8402a, 0x6a2a2a)]; for (const d of S.lairDemons) g.add(inLayer1(d)); }
    const Rm = window.__INT && window.__INT.room;
    S.lairDemons.forEach((d, i) => {
      d.visible = on; if (!on || !Rm) return;
      const lx = P.x - Rm.origin.x, lz = P.z - Rm.origin.z, side = i ? 1 : -1;
      d.position.set(lx + Math.cos(P.yaw) * side * 1.3 - Math.sin(P.yaw) * 0.4, 0, lz - Math.sin(P.yaw) * side * 1.3 - Math.cos(P.yaw) * 0.4); d.rotation.set(0, P.yaw, 0);
    });
  }
  const hurt = (n) => { const B = S.battle; B.j = Math.max(0, B.j - n); B.flash = 0.45; };
  const pmul = () => { const B = S.battle; let k = B.weak ? 0.5 : 1; B.weak = 0; if (B.form === 'C' && B.hens <= 0) k *= 1.3; return k; };
  function playerMove(id) {
    const B = S.battle, out = [];
    if (B.stun) { B.stun = 0; out.push(['', 'Goobles\' ears are still ringing from the wail. He loses the turn.']); return after(out); }
    const guarded = () => { if (B.guard > 0) { B.guard--; out.push(['', 'The hit bounces off a shimmering wall of good vibes. Ugh.']); return true; } return false; };
    if (id === 'paw') {
      if (!guarded()) { const crit = rr() < 0.12, n = Math.round(R(13, 19) * (crit ? 1.6 : 1) * pmul()); hurt(n); out.push(['', crit ? `PAW! Right in the ectoplasm. ${n} damage!` : `Goobles paws John for ${n}.`]); }
    } else if (id === 'hiss') {
      if (!guarded()) { const n = Math.round(R(5, 8) * pmul()); hurt(n); out.push(['', `Goobles hisses. ${n} damage, and John's next move will be half as strong.`]); }
      B.hiss = 1;
    } else if (id === 'ignore') {
      if (rr() < 0.68) { const n = Math.round(R(22, 30) * pmul()); hurt(n); B.guard = 0; out.push(['', 'Goobles turns around and licks his paw. Total indifference.'], [JOHN, B.form === 'A' ? 'Don\'t you walk away from me! I have NEEDS!' : 'Don\'t... don\'t ignore me... I\'m being EVIL here...'], ['', `It's super effective! ${n} damage.`]); }
      else out.push(['', 'Goobles tries to ignore him, but John is doing a little dance. Goobles looks. He hates that he looked.']);
    } else if (id === 'nap') {
      const h = Math.min(100 - G.hp, 25); G.hp += h; out.push(['', `Goobles curls up for a power nap. +${h} health.`]);
    } else if (id === 'fish') {
      const f = anyFish(); takeFish(f); const nm = fishing.FISH[f.id] ? fishing.FISH[f.id].name.toLowerCase() : 'fish';
      if (B.form === 'A') { B.j = Math.min(B.max, B.j + 10); B.skip = 1; out.push(['', `Goobles throws a ${nm}. John catches it in his mouth and eats it whole. He skips his turn, and gets a little bigger. +10 to HIM.`]); }
      else { const n = R(8, 12); hurt(n); B.skip = 1; out.push(['', `Goobles throws a ${nm}. ${n} damage, and John drops EVERYTHING to eat it.${B.form === 'B' ? ' So do the demons.' : ''}`]); }
    } else if (id === 'no') {
      if (!guarded()) { const n = Math.round(R(18, 26) * pmul()); hurt(n); out.push(['', 'Goobles looks him dead in the eye and says nothing at all. It is the loudest NO in Maple Grove history.'], ['', `${n} damage.`]); }
      if (B.gimme > 0) { addCash(B.gimme); SV.taken = Math.max(0, (SV.taken | 0) - B.gimme); out.push(['', `Goobles takes his $${B.gimme} back out of the bathrobe pocket.`]); B.gimme = 0; }
    } else if (id === 'demons') {
      B.mot = 2; out.push(['', 'Goobles hisses at the demons. Belphy jumps. Mordo spills nothing, because he has no coffee, because of you.'], ['Belphy', 'Alright, ALRIGHT. We\'re working.']);
    } else if (id === 'free') {
      if (B.hens > 0) { B.hens--; const n = Math.round(R(6, 10) * pmul()); hurt(n); out.push(['', `Goobles bats a spirit hen out of the swarm. She flaps up, up, and out through the clouds. ${n} damage. ${B.hens} hens left in the swarm.`]); if (!B.hens) out.push([JOHN, 'No... NO... I\'m coming apart... I can feel my edges...']); }
      else out.push(['', 'There are no spirit hens left to free. He\'s fraying at the edges. Hit him!']);
    }
    Sfx.punch && Sfx.punch();
    // the demons act after Goobles
    if (B.form === 'B' && B.j > 0) {
      if (B.mot > 0) { B.mot--; const n = R(10, 15) + R(8, 13); hurt(n); out.push(['', `Belphy and Mordo actually do their job. Chains, pitchfork, paperwork. ${n} damage.${B.mot ? '' : ' They look exhausted. They did two things.'}`]); }
      else if (rr() < 0.65) out.push(['', ['Belphy is taking five.', 'Mordo is on his phone.', 'The demons are discussing lunch.'][R(0, 2)]]);
      else { const n = R(7, 11); hurt(n); out.push(['', `Mordo pokes John with a pitchfork, mostly by accident. ${n} damage.`]); }
    }
    if (B.j <= 0) { out.push(...winLines(B.form)); B.msgs = out; B.after = 'win'; B.mode = 'msg'; return renderBattle(); }
    B.msgs = out; B.after = 'john'; B.mode = 'msg'; renderBattle();
  }
  function after(out) { const B = S.battle; B.msgs = out; B.after = 'john'; B.mode = 'msg'; renderBattle(); }
  function johnMove() {
    const B = S.battle, out = [];
    if (B.skip) { B.skip = 0; out.push(['', 'John is busy eating. He makes happy ghost noises.']); return finishJohn(out); }
    const k = (B.hiss ? 0.5 : 1) * B.k; B.hiss = 0;
    const r = rr();
    if (B.form === 'B' && B.song > 0) { B.song--; const n = Math.round(5 * k); G.hp -= n; out.push(['', `The song continues. Verse eleven. Goobles' ears fold flat. ${n} damage.`]); }
    if (B.form === 'A') {
      if (B.j < B.max * 0.4 && B.snack < 2 && r < 0.5) { B.snack++; const h = 18; B.j = Math.min(B.max, B.j + h); out.push(['', `John takes a SNACK BREAK. A whole rotisserie chicken from the bathrobe pocket. +${h}.`]); }
      else if (r < 0.32 && (G.cash | 0) > 0) { const n = Math.min(G.cash | 0, R(25, 45)); addCash(-n); B.gimme = n; SV.taken = (SV.taken | 0) + n; B.j = Math.min(B.max, B.j + 8); out.push([JOHN, 'GIMME.'], ['', `John reaches into your wallet. You don't have a wallet. He finds it anyway. -$${n}, and he heals 8.`]); }
      else if (r < 0.52) { B.weak = 1; out.push([JOHN, 'After everything I\'ve done for you. Which is nothing. But think how it FEELS.'], ['', 'GUILT TRIP! Goobles\' next attack will only do half.']); }
      else { const n = Math.round(R(12, 18) * k); G.hp -= n; out.push(['', `BELLY BUMP. All of him, at once. ${n} damage.`]); }
    } else if (B.form === 'B') {
      if (B.j < B.max * 0.5 && !B.struggle) { B.struggle = 1; B.j = Math.min(B.max, B.j + 15); out.push(['', 'John STRUGGLES and snaps one of the chains. +15. Belphy writes something down.']); }
      else if (B.guard <= 0 && r < 0.25) { B.guard = 2; out.push([JOHN, 'Peace and love, cat. Peace and LOVE.'], ['', 'A shimmering wall of good vibes. It will block your next two hits. Things like that hate being ignored.']); }
      else if (!B.song && r < 0.45) { B.song = 3; out.push([JOHN, 'This one\'s new. It\'s about the demons. It\'s forty minutes long.'], ['', 'He starts to SING. It will hurt for three turns.']); }
      else { const n = Math.round(R(12, 17) * k); G.hp -= n; out.push(['', `CHAIN LASH. The hellchains whip round. ${n} damage.`]); }
    } else {
      if (B.j < B.max * 0.35 && !B.drain && B.hens > 0) { B.drain = 1; B.hens--; B.j = Math.min(B.max, B.j + 20); out.push(['', `John DRAINS a spirit hen. She fades to nothing. +20. ${B.hens} left.`]); }
      else if (B.hens > 0 && r < 0.35) { let tot = 0; for (let i = 0; i < 3; i++) tot += Math.round((R(3, 5) + B.hens * 0.5) * k); G.hp -= tot; out.push(['', `FOWL SWARM! See-through hens peck from every side. Three hits, ${tot} damage.`]); }
      else if (r < 0.75) { const what = ['a garden gnome', 'a mailbox', 'a trash can', 'an HOA sign that says NO CATS', 'Nana\'s porch swing'][R(0, 4)]; const n = Math.round(R(13, 19) * k); G.hp -= n; out.push(['', `POLTERGEIST! He throws ${what}. ${n} damage.`]); }
      else { B.stun = 1; out.push([JOHN, 'AAAAAAAAAAAH-ah-AAAAH (it\'s a key change)'], ['', 'WAIL! It is so off-key that Goobles will lose his next turn.']); }
    }
    finishJohn(out);
  }
  function finishJohn(out) {
    const B = S.battle;
    if (G.hp <= 0) { G.hp = 0; out.push(['', 'Goobles is out cold.']); B.msgs = out; B.after = 'lose'; B.mode = 'msg'; return renderBattle(); }
    B.msgs = out; B.after = 'menu'; B.mode = 'msg'; renderBattle();
  }
  function winLines(f) {
    if (f === 'A') return [[JOHN, 'Ooof. I think... I think I overdid it.'], ['', 'He swells, wobbles, and pops like a balloon at a party. Out of the recliner tumbles everything he ever took.'], ['', 'A crack opens in the lawn. Two demons in ties climb out, look at the mess, and sigh.'], ['Belphy', 'Overdue collection. He was getting too big to ignore. Literally.']];
    if (f === 'B') return [[JOHN, 'Fine! FINE! But I want a soundproof room! For THEM, not me!'], ['', 'The demons wrap him in chains, roll him into the crack like a carpet, and follow him down, very slowly.'], ['Belphy', 'Collection complete. Don\'t call us. Seriously.']];
    return [[JOHN, 'I... I don\'t feel the hunger any more. I just feel... tired.'], ['', 'The last spirit hens rise up into the night. Up, not down. Heaven takes hens, apparently.'], ['', 'The ground under the church cracks open, very politely. John sinks into it without a fight.'], [JOHN, '(from very far down) Tell the town I\'m sorry about the glaze.']];
  }
  function nextMsg() {
    const B = S.battle; B.msgs.shift();
    if (B.msgs.length) return renderBattle();
    const a = B.after;
    if (a === 'menu') { B.mode = 'menu'; return renderBattle(); }
    if (a === 'john') return johnMove();
    if (a === 'win') return endBoss(true);
    if (a === 'lose') return endBoss(false);
  }
  function endBoss(won) {
    const B = S.battle; S.battle = null; close();
    const form = B.form;
    if (!won) {
      SV.tries = (SV.tries | 0) + 1; store(); G.hp = 40;
      if (form === 'B') { placeDemons(false); const g = cave && cave.S && cave.S.gh; if (g) g.talking = false; transit(() => INTM.exit({ instant: true })); toast('Goobles wakes up at the cave mouth. The demons left a sticky note: "BACK IN 5 (HOURS)". Go back down to try again.', 5); }
      else { const m = model(form); ghostAlpha(m, 0); P.x = COOP.x + 0.8; P.z = COOP.z + 6.5; toast(form === 'A' ? 'Goobles wakes up on the RV steps. John is still in the recliner, still eating. Go back and try again.' : 'Goobles wakes up on the RV steps. The church bell is still ringing. Go back at night and try again.', 5); }
      return;
    }
    S.boss = { form, t: 0, fading: true };
    finishRoute(form);
  }
  function finishRoute(form) {
    let pay = 0;
    if (form === 'A') { pay = (SV.taken | 0) + 200; hens.SV.hens = 6; hens.SV.ghostHens = 0; }
    else if (form === 'B') { pay = 250; hens.SV.hens = 6; hens.SV.ghostHens = 0; placeDemons(false); }
    else { pay = 300; hens.SV.hens = 6; hens.SV.ghostHens = 1; }
    hens.store(); addCash(pay); SV.taken = 0; SV.ending = form; SV.stage = 'done'; store();
    Sfx.jingle && Sfx.jingle();
    const end = form === 'A' ? [['', `Got $${pay}: everything he took, plus what was in the bathrobe.`], ['', 'Next morning Nana drops off six new hens. "No more ghosts, sweetie. These ones are for keeping."']]
      : form === 'B' ? [['', 'Back at the RV, the coop is full again. Six hens. Turns out John never got round to most of them: he kept them in a pen behind the dwelling, and the demons dropped them off. The Ledger was mostly paperwork.'], ['', `Got $${pay}. On the coop is a business card: "HELL - INTAKE. WE'LL GET BACK TO YOU."`]]
      : [['', 'By morning the town is calm again. People are taking the gnomes off the roofs.'], ['', `Got $${pay} from a very relieved town. And the coop... the coop has six see-through hens in it. They lay see-through eggs. Nobody is sure what to do with those.`]];
    say(end, () => { toast('Never Enough: done.', 3); if (quests && quests.track) quests.track(null); });
  }
  function renderBattle() {
    const B = S.battle; if (!B) return;
    const F = FORMS[B.form];
    $('.bars').style.display = 'flex';
    $('.gv').textContent = `${Math.max(0, Math.round(G.hp))}/100`; $('.bar.g .hp i').style.width = `${clamp(G.hp, 0, 100)}%`;
    $('.jn').textContent = F.name; $('.jv').textContent = `${B.j}/${B.max} ${F.unit}`; $('.bar.j .hp i').style.width = `${(B.j / B.max) * 100}%`;
    $('.bar.j .hp i').style.background = B.form === 'A' ? '#ffd040' : B.form === 'B' ? '#ff7a3a' : '#ff5a6a';
    const nf = fishCount(), mv = moves();
    $('.cmds').innerHTML = mv.map((m, i) => `<div class="cmd${i === B.sel && B.mode === 'menu' ? ' sel' : ''}${m.id === 'fish' && !nf ? ' off' : ''}" data-i="${i}">${m.name}${m.id === 'fish' ? ` ×${nf}` : ''}</div>`).join('');
    const st = [B.guard > 0 ? `GOOD VIBES ×${B.guard}` : '', B.song > 0 ? `SONG ×${B.song}` : '', B.mot > 0 ? 'DEMONS AWAKE' : '', B.form === 'C' ? `SPIRIT HENS ×${B.hens}` : '', B.weak ? 'GUILT (half damage)' : '', B.stun ? 'EARS RINGING' : ''].filter(Boolean).join(' · ');
    if (B.mode === 'msg') { const [who, t] = B.msgs[0]; $('.msg').innerHTML = `${who ? `<div class="who">${who}</div>` : ''}<div>${t}</div><span class="more">▼</span>`; }
    else $('.msg').innerHTML = `<div class="who">WHAT WILL GOOBLES DO?</div><div>${mv[B.sel].blurb}</div>${st ? `<div class="st">${st}</div>` : ''}`;
  }

  // ---------- quest log ----------
  const COL = '#ff8a5a';
  const DEF = {
    id: 'neverenough', kind: 'side', title: 'Never Enough', giver: 'the Ghost of John', where: 'the Hollow Deep', reward: 250,
    blurb: 'John steals hens because a sacrifice keeps his soul at rest on earth. It is never enough. What you chose decides how this ends.',
    status: () => (!SV.route ? 'hidden' : SV.ending ? 'done' : 'active'),
    guide() {
      const r = SV.route, st = SV.stage;
      if (r === 'A') {
        if (st === 'boss') return { obj: 'John has moved into your lawn chair. Get him out.', check: dist(COOP.x, COOP.z + 4) > 4 ? { x: COOP.x, z: COOP.z + 4, r: 2.5, label: 'John', col: COL } : null };
        const d = demand();
        if (d) return { obj: `John wants ${d.kind === 'fish' ? `${d.n} fish` : `$${d.n}`} by the end of this ghost week. Pay him at the coop, or tell him no.`, check: dist(COOP.x, COOP.z + 2.5) > 4 ? { x: COOP.x, z: COOP.z + 2.5, r: 2.5, label: 'John', col: COL } : null };
        return { obj: 'John has your hens. He says that\'s all he needs. He is lying.', check: null };
      }
      if (r === 'B') {
        const h = SV.hell;
        if (st === 'boss') return { obj: inRoom() === 'cavelair' ? 'The collection crew is here. Help them take John.' : 'Go back down to the dwelling. The demons are waiting.', check: null };
        if (inRoom() === 'hellintake') return { obj: h.done ? 'Climb back up the crack with the demons.' : !h.ticket ? 'Take a number.' : !h.form ? 'Wake Belphy at Window 1 (ring the bell).' : !h.stamp ? 'Get Mordo to stamp the form at Window 2.' : !h.signed ? 'Get Supervisor Gorrb to sign it.' : 'Hand the form in to Belphy.', check: null };
        return { obj: inRoom() === 'cavelair' ? 'Climb down the glowing crack by John\'s fire.' : 'Go back down to John\'s dwelling and climb into the crack by the fire.', check: null };
      }
      if (r === 'C') {
        if (st === 'boss') { const c = churchSpot(); const night = (G.clock >= 21 || G.clock < 5); return { obj: night ? 'John is haunting the church. Stop him.' : 'John haunts the church at night (9 p.m. to 5 a.m.).', check: c && dist(c.x, c.z) > 5 ? { x: c.x, z: c.z, r: 3, label: 'Church', col: COL } : null }; }
        return { obj: st === 'gone' ? 'You did nothing. Something tells you that won\'t last.' : `John is terrorising the town (${SV.terror | 0}/2 nights). Every night, somewhere new.`, check: null };
      }
      return { obj: '', check: null };
    },
  };
  if (quests && quests.register) quests.register(DEF);

  // ---------- outdoors: John pestering at the coop (A), haunting a spot (C), the church fight (C) ----------
  function near() {
    if (P.car || G.dialog || G.paused || S.battle || S.choice || inRoom()) return null;
    if (SV.route === 'A' && !SV.ending) {
      const m = model('A');
      if (m.visible && dist(m.position.x, m.position.z) < 2.6) {
        if (SV.stage === 'boss') return { verb: 'Fight John for your lawn', fn: () => startBoss('A') };
        const d = demand();
        if (d) return { verb: 'Talk to John about his "ghost week"', fn: () => say(d.ask, () => ask(`JOHN WANTS ${d.kind === 'fish' ? `${d.n} FISH` : `$${d.n}`}`, [
          { id: 'pay', name: 'PAY HIM', blurb: d.kind === 'fish' ? `Hand over ${d.n} fish (you have ${fishCount()}). He'll be back next ghost week.` : `Hand over $${d.n} (you have $${G.cash | 0}). He'll be back next ghost week.` },
          { id: 'no', name: 'TELL HIM NO', blurb: 'No more. He will not take it well. He will take your lawn chair.' },
          { id: 'later', name: 'NOT NOW', blurb: 'Walk away. He wants it by the end of the ghost week.' }],
        (id) => (id === 'pay' ? payDemand() : id === 'no' ? refuse() : toast('John: "End of the ghost week! I\'ll be right here!"', 2.5)))) };
        return { verb: 'Talk to John', fn: () => say([[JOHN, PESTER[(S.pesterN = ((S.pesterN | 0) + 1)) % PESTER.length]]]) };
      }
    }
    if (SV.route === 'C' && SV.stage === 'boss' && !SV.ending) {
      const c = churchSpot(), night = G.clock >= 21 || G.clock < 5;
      if (c && night && dist(c.x, c.z) < 6) return { verb: 'Face the ghost at the church', fn: () => startBoss('C') };
    }
    return null;
  }
  api.prompt = (key) => { const n = near(); return n ? `${key}: ${n.verb}` : ''; };
  api.interact = () => { const n = near(); if (!n) return false; n.fn(); return true; };
  api.refuse = refuse; api.pay = payDemand;
  // ---------- cave hooks ----------
  api.lairPrompt = () => {
    if (SV.route === 'B' && SV.stage === 'hell') return 'Climb down the glowing crack';
    if (SV.route === 'B' && SV.stage === 'boss' && !SV.ending) return 'Hand John over to the collection crew';
    return null;
  };
  api.crackUse = () => {
    if (SV.route === 'B' && (SV.stage === 'hell' || SV.stage === 'boss') && !SV.ending) { if (SV.stage === 'boss') { startBoss('B'); return true; } api.goHell(); return true; }
    return false;
  };
  api.absent = () => !!SV.ending;   // the dwelling is empty after any ending
  api.lairTalk = () => {
    if (!SV.route || SV.ending) return null;
    if (SV.route === 'B') return SV.stage === 'boss' ? [[JOHN, 'Did you... did you actually get them to do their job? Nobody gets them to do their job.']] : [[JOHN, 'The crack\'s right there. Knock yourself out. Nobody answers.']];
    if (SV.route === 'A') return [[JOHN, 'What are you doing down here? I\'m up at yours most days now. Nicer chair.']];
    return [[JOHN, 'Oh, it\'s you. The cat who did nothing. Very zen. Very helpful.']];
  };

  // ---------- per frame ----------
  function update(dt) {
    S.t += dt; const t = G.time || 0, inside = !!inRoom();
    // morning news at the coop
    if (!inside && !P.car && !G.dialog && SV.news && dist(COOP.x, COOP.z) < 14) {
      const n = SV.news; SV.news = null; store();
      if (n === 'demand') { const d = demand(); say([['', `A note on the empty coop: ${d.note}`]]); }
      else if (n === 'missed') say([['', 'A note on the coop: "MISSED PAYMENT. I\'M COMING TO STAY. - J"'], ['', 'Someone has dragged your lawn chair to the middle of the lot.']]);
      else if (n === 'took') say([['', 'The coop door hangs off one hinge. Every hen is gone. The feathers on the ground are scorched.'], ['', 'From the town, faintly: screaming. And off-key humming.']]);
      else if (n === 'terror') { const sp = C_SPOTS[(SV.terror | 0) - 1]; say([['', sp.news], ...(SV.terror >= 2 && !SV.plea ? (SV.plea = 1, store(), C_PLEA) : [])]); }
    }
    // route A: John floats by the coop (all day), fatter with every payment; on boss day he's in a recliner
    if (SV.route === 'A' && !SV.ending) {
      const m = model('A'), want = !inside && dist(COOP.x, COOP.z) < 60;
      if (want && !S.battle) {
        const boss = SV.stage === 'boss', x = COOP.x + 1.2, z = COOP.z + (boss ? 4.8 : 2.8);
        if (m.parent !== scene || Math.hypot(m.position.x - x, m.position.z - z) > 0.01) placeOutdoor(m, x, z, 0);
        m.rotation.y = Math.atan2(P.x - x, P.z - z); m.userData.extra.chair.visible = boss; m.userData.setFat(clamp((boss ? 0.5 : 0.15) + (SV.paid | 0) * 0.25, 0, 1.3));
        ghostAlpha(m, 0.95); animGhost(m, t, demand() ? 'wave' : 'float');
        if (dist(x, z) < 6 && !S.pesterSaid && !G.dialog) { S.pesterSaid = true; toast(`John: "${PESTER[R(0, PESTER.length - 1)]}"`, 3); }
      } else if (!S.battle && !(S.boss && S.boss.form === 'A')) { ghostAlpha(m, 0); S.pesterSaid = false; }
    }
    // route C: a haunting in town at night (a preview of the boss), and the church once he's ready
    if (SV.route === 'C' && !SV.ending && !S.battle && !(S.boss && S.boss.form === 'C')) {
      const m = model('C'), night = G.clock >= 21 || G.clock < 5;
      let spot = null;
      if (night && SV.stage === 'terror' && (SV.terror | 0) < C_SPOTS.length) { const id = C_SPOTS[SV.terror | 0].id; spot = id === 'nana' ? places.nana : id === 'donut' ? places.donut : places.green; }
      if (night && SV.stage === 'boss') spot = churchSpot();
      if (!inside && spot && dist(spot.x, spot.z) < 90) {
        placeOutdoor(m, spot.x, spot.z, Math.atan2(P.x - spot.x, P.z - spot.z)); m.scale.setScalar(SV.stage === 'boss' ? 1.25 : 1.7); m.userData.hens = 6;
        if (SV.stage !== 'boss') m.position.y += 2.4;   // big, and up over the roofline
        ghostAlpha(m, 0.9); animGhost(m, t, 'boo'); m.userData.tick(t);
        if (SV.stage === 'terror' && dist(spot.x, spot.z) < 8 && !S.terrorSaid) { S.terrorSaid = true; toast('John is tearing this place up. He doesn\'t even notice you. He isn\'t done yet.', 3.5); }
      } else { ghostAlpha(m, 0); S.terrorSaid = false; }
    }
    // the fight: freeze the cat, flash the boss when hit, animate it; fade it out after a win
    const bs = S.boss;
    if (bs) {
      bs.t += dt;
      const m = bs.form === 'B' ? (cave && cave.S && cave.S.damned) : model(bs.form);
      if (m) {
        if (bs.form === 'B' && cave && cave.ghost) { const g = cave.ghost; m.position.copy(g.position); m.rotation.y = g.rotation.y; m.visible = true; g.visible = false; }
        if (S.battle && S.battle.flash > 0) { S.battle.flash -= dt; ghostAlpha(m, Math.sin(S.battle.flash * 60) > 0 ? 0.25 : 1); }
        else if (bs.fading) { ghostAlpha(m, clamp(1 - bs.t / 2.2, 0, 1)); m.position.y -= dt * 0.6; }
        else ghostAlpha(m, 1);
        animGhost(m, t, S.battle ? 'boo' : 'sad'); if (m.userData.tick) m.userData.tick(t);
        if (bs.fading && bs.t > 2.3) { ghostAlpha(m, 0); if (bs.form === 'B' && cave && cave.ghost) ghostAlpha(cave.ghost, 0); S.boss = null; }
      }
      if (!S.battle && !bs.fading) S.boss = null;
    }
    if (S.battle || S.choice) {
      P.vx = P.vz = 0; P.lock = Math.max(P.lock || 0, 0.25);
      const B = S.battle;
      if (B && B.form === 'B' && inRoom() !== 'cavelair') { S.battle = null; close(); placeDemons(false); }
      if (B && B.form !== 'B' && inRoom()) { S.battle = null; close(); }
      if (S.choice && S.choice.lair && inRoom() !== 'cavelair') { S.choice = null; close(); }
    }
    if (inRoom() === 'cavelair' && SV.route === 'B' && SV.stage === 'boss' && !SV.ending && !S.battle && !G.dialog) {
      // just back from Hell with the crew: start once the fade is done
      if (S.enterT < 0) S.enterT = 0; S.enterT += dt;
      if (S.enterT > 0.8 && !(window.__INT && window.__INT.state && window.__INT.state.fading) && !SV.bossOnce) { SV.bossOnce = 1; store(); startBoss('B'); }
    } else S.enterT = -1;
  }

  // ---------- debug ----------
  Object.assign(api, {
    update, model, FORMS,
    reset() { SV = fresh(); store(); S.battle = S.choice = S.boss = null; close(); for (const f of ['A', 'C']) if (MODELS[f]) ghostAlpha(MODELS[f], 0); placeDemons(false); },
    choose, startBoss, hell: () => SV.hell,
    hellTask(id) { const h = SV.hell; if (id === 'ticket') h.ticket = 1; if (id === 'bell') { h.bell = 2; ringBell(); } if (id === 'stamp') h.stamp = 1; if (id === 'sign') h.signed = 1; if (id === 'done') h.done = 1; store(); return { ...h }; },
    hellAt(id) { const Rm = window.__INT && window.__INT.room, s = HSPOT[id]; if (!Rm || !s) return false; P.x = Rm.origin.x + s.x; P.z = Rm.origin.z + s.z; P.yaw = Math.PI; return true; },
    hellPrompt: () => { const n = hellNear(); return n ? n.text : null; },
    hellUse: () => { const n = hellNear(); if (!n) return false; n.fn(); return true; },
    move: (id) => { const mv = moves(), i = mv.findIndex((m) => m.id === id); if (S.battle && i >= 0) { S.battle.sel = i; S.battle.mode = 'menu'; confirm(); } },
    win() { if (S.battle) { S.battle.j = 0; S.battle.msgs = [['', 'Debug win.']]; S.battle.after = 'win'; S.battle.mode = 'msg'; renderBattle(); } },
    lose() { if (S.battle) { G.hp = 0; S.battle.msgs = [['', 'Debug loss.']]; S.battle.after = 'lose'; S.battle.mode = 'msg'; renderBattle(); } },
    msgs: () => (S.battle ? S.battle.msgs.length : 0),
    state: () => ({ route: SV.route, stage: SV.stage, paid: SV.paid | 0, missed: SV.missed | 0, asked: SV.asked, dem: SV.dem, due: SV.due, terror: SV.terror | 0, ending: SV.ending, hell: { ...SV.hell }, battle: S.battle ? { form: S.battle.form, j: S.battle.j, max: S.battle.max, mode: S.battle.mode, hens: S.battle.hens } : null, choice: !!S.choice }),
  });
  window.__FATE = api;
  return api;
}
