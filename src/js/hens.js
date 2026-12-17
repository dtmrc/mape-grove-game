// "The Missing Hens", part 1 of the Ghost of John storyline. Redone 2026-12-17 (diet): John is not interested in Goobles.
// He steals hens because a sacrifice keeps his soul at rest on earth (Hell sent him back over his music, Heaven was never
// an option), and it is never enough.
// The RV lot gets a hen coop with six hens. After the first night one is gone, then one more every night. Goobles
// gathers clues (three of four: Nana, the glowing feather trail, the boot prints where the shadow man stands, Big Ricky
// for a fish; or catch the thief on a 3 a.m. stakeout), follows the feathers to the Hollow Deep (cave.js) and finds the
// Ghost of John by a fire, a circle of feathers and a glowing crack in the floor. He explains. Then Goobles chooses:
// A give him the hens, B make the demons do their job, C do nothing. What follows is johnfate.js ("Never Enough").
// Own save key mg-hens-v1 (saves from the old fish-deal / free-Tuesday version start over). Wired by tools/hens-hooks.mjs.
// Quest log entry via quests.register(). Debug: window.__HENS (and window.__FATE for the routes and bosses).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lambert, basic } from './gfx.js';
import { colliders, CAVE_SPOT } from './world.js';
import { heightAt } from './terrain.js';
import * as INTM from './interiors.js';
import { makeGhost, animGhost, ghostAlpha } from './cave.js';
import { makeJohnFate } from './johnfate.js';


const KEY = 'mg-hens-v1';
const JOHN = 'GHOST OF JOHN';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
let sd = 4141;
const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);   // seeded: never touches Math.random outdoors
const rnd = (a, b) => a + rr() * (b - a);
const NEED = 3;   // clues needed

// ------------------------------------------------------------------ geometry helpers ------------------------------------------------------------------
function tint(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function at(g, x, y, z, ry = 0, rx = 0, rz = 0) { if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }
function merge(list) { const c = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); return n; }); return mergeGeometries(c, false); }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** One low-poly hen, ~0.45 m tall, facing +z. Vertex coloured; body parts take the instance colour. */
export function henGeo(body = 0xffffff) {
  const p = [];
  const b = new THREE.IcosahedronGeometry(0.16, 0); b.scale(0.85, 0.8, 1.15); p.push(tint(at(b, 0, 0.24, 0), body));
  p.push(tint(at(new THREE.ConeGeometry(0.09, 0.2, 4), 0, 0.33, -0.17, 0, -0.7), body));                 // tail
  p.push(tint(at(box(0.11, 0.13, 0.11), 0, 0.42, 0.13), body));                                           // head
  p.push(tint(at(box(0.03, 0.07, 0.09), 0, 0.51, 0.13), 0xd82a20));                                      // comb
  p.push(tint(at(box(0.03, 0.05, 0.03), 0, 0.35, 0.19), 0xd82a20));                                      // wattle
  p.push(tint(at(new THREE.ConeGeometry(0.025, 0.07, 4), 0, 0.42, 0.21, 0, Math.PI / 2), 0xe8b020));    // beak
  for (const s of [-1, 1]) {
    p.push(tint(at(box(0.02, 0.12, 0.02), s * 0.05, 0.06, 0.01), 0xe8b020));                             // legs
    p.push(tint(at(box(0.05, 0.015, 0.07), s * 0.05, 0.008, 0.03), 0xe8b020));
    p.push(tint(at(box(0.012, 0.03, 0.03), s * 0.06, 0.45, 0.17), 0x101010));                           // eyes
  }
  return merge(p);
}


// ------------------------------------------------------------------ dialog ------------------------------------------------------------------
const FIRST_COOP = 'Somebody dropped off a hen coop at the RV. Six hens. The note says "FREE TO A GOOD HOME. OR YOURS." Goobles is a farmer now.';
const START = [['', 'The coop latch is open. One hen short.'], ['', 'There is a feather stuck in the latch. It glows a soft blue, and it is cold to the touch.'], ['', 'Who steals a chicken and leaves a feather that GLOWS? Time to ask around.']];
const CLUES = {
  nana: { label: 'Ask Nana about the hens', lines: [['Nana', 'Your chickens? Oh, sweetie. I was up at three with my hip, and I heard humming out by your trailer. Off-key. Very off-key.'], ['Nana', 'Then a fellow floated over the fence. Round little glasses. Carrying a hen very carefully, like it was the most important hen in the world.'], ['Nana', 'He looked so tired. Then he went off west, into the Hollow Woods.']] },
  ricky: { label: 'Ask Big Ricky about the hens', fishLines: [['Big Ricky', 'The floaty guy? Yeah, we know the floaty guy. Smells like incense and campfire. And, lately, like burnt feathers.'], ['Big Ricky', 'He took Doris from us once. Doris was a pigeon. He brought her back the next day. Said pigeons "don\'t count". Count for what, man?'], ['Big Ricky', 'His place is way out west in the woods. A hole in the rocks. We don\'t go there. The rocks hum, and the ground is warm.']], noFish: [['Big Ricky', 'Information costs a fish, cat. One fish. Raw, cooked, I don\'t care. Not the boot.'], ['', '(Catch a fish off the dock or buy one... then come back to Big Ricky.)']] },
  shadow: { label: 'Look at the boot prints', lines: [['', 'Boot prints in the mud, deep and still. Somebody stands right here for hours, watching the RV.'], ['', 'No feathers. No hen. Whoever stands here only watches. That\'s a whole different problem.'], ['', 'The glowing feathers go further west than this. Much further.']] },
  trail: { toast: 'A glowing feather. And another one, further on. A trail, heading west into the woods.' },
  stakeout: {},
};
const CLUE_ORDER = ['nana', 'trail', 'ricky', 'shadow'];
const READY = [['', 'Off-key humming at 3 a.m. Glowing feathers. A floaty guy with round glasses who lives in a hole in the rocks out west.'], ['', 'Goobles has a pretty good idea where his hens went. Follow the feathers west into the Hollow Woods.']];
const CONFRONT = [
  [JOHN, 'Oh. A cat with a torch. Hello. You\'re here about the hens, aren\'t you.'],
  ['', 'Tuesday the hen is in a crate by the fire. Around the fire: a careful circle of feathers. In the middle of the circle, a crack in the floor that glows a dull, warm red.'],
  [JOHN, 'I can explain. It\'ll sound worse than it is. Then it\'ll sound exactly as bad as it is.'],
  [JOHN, 'I died. A long time ago. And I went down. Not up. Down.'],
  [JOHN, 'And Hell sent me BACK. A noise complaint. My music. Eternal torment, they\'re fine with. Me, humming? Over the line.'],
  [JOHN, 'Heaven was never an option. I wrote a whole song asking everyone to imagine there wasn\'t one. They took it personally.'],
  [JOHN, 'So I\'m stuck up here. A soul with no address. And a soul with no address starts to come apart. Fray at the edges. Drift off in bits.'],
  [JOHN, 'A sacrifice holds me together. One hen, one night of rest. Maybe two. Then the fraying starts again, and I need another one.'],
  [JOHN, 'It\'s never enough. It is never, ever enough. I\'ve done the maths. It\'s on the wall. In charcoal.'],
  [JOHN, 'Your coop is the closest one. Nothing personal. You just keep very round hens.'],
  [JOHN, 'So. What happens now?'],
];
const AGAIN_CHOICE = [[JOHN, 'Back again. Have you decided? I\'m fraying while you think. Just so you know. No pressure.']];

export function makeHens(ctx) {
  const { scene, G, P, cat, places, NPC, fishing, quests, cave, say, toast, Sfx, addCash, isTouch } = ctx;
  const key = isTouch ? 'USE' : 'E';
  let SV = {}; try { SV = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { SV = {}; }
  const fresh = () => ({ stage: 'none', hens: 6, clues: {}, day: 0, seen: 0, news: 0, nightDone: -1, tries: 0, ghostHens: 0 });
  // the old version ended in a fish deal or a freed Tuesday: those saves get the redone story from the top
  if (SV.stage === 'deal' || SV.stage === 'freed') SV = { seen: SV.seen, day: SV.day };
  SV = Object.assign(fresh(), SV); SV.clues ||= {};
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* private mode */ } };
  const S = { prevClock: G.clock || 0, stake: null, built: false, t: 0, ghostLook: 0 };
  const api = { S, get SV() { return SV; }, store, COOP: null };
  const clueCount = () => Object.keys(SV.clues).filter((k) => SV.clues[k]).length;

  // ---------- the coop, at the back of the RV lot by the tree line ----------
  const COOP = api.COOP = { x: places.rv.x - 8.6, z: places.rv.z + 3.9, yaw: 0 };   // front (the run) faces +z
  const coop = new THREE.Group(); coop.position.set(COOP.x, 0, COOP.z); scene.add(coop);
  const RUN = { x0: -1.4, x1: 1.4, z0: 0.15, z1: 2.1 };   // fenced run, coop-local
  const HEN_COLS = [0x9a5a28, 0xf4f0e8, 0xf4f0e8, 0x3a3a40, 0xc8843a, 0xe8d8b0];   // Tuesday first (brown)
  let henMesh = null; const hens = [];
  function buildCoop() {
    const p = [], wood = 0x9a6a40, dark = 0x5a3a22, roof = 0xa83a2a, white = 0xe8e0cc;
    for (const [x, z] of [[-0.7, -0.95], [0.7, -0.95], [-0.7, -0.05], [0.7, -0.05]]) p.push(tint(at(box(0.09, 0.55, 0.09), x, 0.27, z), dark));
    p.push(tint(at(box(1.6, 0.85, 1.0), 0, 0.97, -0.5), wood));                                     // the hutch
    for (let k = 0; k < 5; k++) p.push(tint(at(box(1.62, 0.03, 1.02), 0, 0.62 + k * 0.18, -0.5), dark));   // board lines
    p.push(tint(at(box(1.9, 0.06, 0.78), 0, 1.58, -0.83, 0, 0.42), roof));                         // roof, two pitches
    p.push(tint(at(box(1.9, 0.06, 0.78), 0, 1.58, -0.17, 0, -0.42), roof));
    p.push(tint(at(box(0.1, 0.1, 1.5), 0, 1.74, -0.5), dark));
    p.push(tint(at(box(0.36, 0.42, 0.04), 0.35, 0.92, 0.01), 0x2a1a10));                          // pop hole
    p.push(tint(at(box(0.36, 0.04, 0.9), 0.35, 0.34, 0.42, 0, 0.62), wood));                      // ramp
    for (let k = 0; k < 4; k++) p.push(tint(at(box(0.36, 0.02, 0.03), 0.35, 0.18 + k * 0.13, 0.12 + k * 0.2, 0, 0.62), dark));
    p.push(tint(at(box(0.6, 0.32, 0.04), -0.4, 1.12, 0.02), white));                              // name board
    p.push(tint(at(box(1.0, 0.36, 0.5), -1.35, 0.8, -0.5), wood));                                // nest box on the side
    p.push(tint(at(box(1.1, 0.05, 0.6), -1.35, 1.0, -0.5, 0, 0, 0.25), roof));
    // the run: posts and rails, chicken wire is the transparent mesh below
    const posts = [[RUN.x0, RUN.z0], [RUN.x1, RUN.z0], [RUN.x0, RUN.z1], [RUN.x1, RUN.z1], [0, RUN.z1]];
    for (const [x, z] of posts) p.push(tint(at(box(0.07, 0.9, 0.07), x, 0.45, z), dark));
    for (const y of [0.05, 0.88]) { p.push(tint(at(box(RUN.x1 - RUN.x0, 0.04, 0.04), 0, y, RUN.z1), dark)); for (const x of [RUN.x0, RUN.x1]) p.push(tint(at(box(0.04, 0.04, RUN.z1 - RUN.z0), x, y, (RUN.z0 + RUN.z1) / 2), dark)); }
    p.push(tint(at(box(0.5, 0.04, 0.25), 0.9, 0.06, 1.6), 0xb0b0b8)); p.push(tint(at(new THREE.CylinderGeometry(0.12, 0.1, 0.12, 8), -0.9, 0.06, 1.55), 0x7a8a9a));   // feed tray, water
    for (let k = 0; k < 40; k++) { const g = new THREE.PlaneGeometry(0.05, 0.05); g.rotateX(-Math.PI / 2); p.push(tint(at(g, rnd(RUN.x0 + 0.1, RUN.x1 - 0.1), 0.02, rnd(RUN.z0 + 0.1, RUN.z1 - 0.1)), [0xd8c070, 0xc8b060][k % 2])); }   // scattered feed
    const m = new THREE.Mesh(merge(p), lambert({ vertexColors: true, flatShading: true })); coop.add(m);
    // chicken wire on three sides of the run
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g2 = cv.getContext('2d'); g2.strokeStyle = 'rgba(200,205,210,0.85)'; g2.lineWidth = 1.2;
    g2.beginPath(); for (let k = -32; k < 64; k += 8) { g2.moveTo(k, 0); g2.lineTo(k + 32, 32); g2.moveTo(k + 32, 0); g2.lineTo(k, 32); } g2.stroke();
    const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.magFilter = THREE.NearestFilter;
    const wire = [], W = RUN.x1 - RUN.x0, D = RUN.z1 - RUN.z0;
    const plane = (w, x, z, ry) => { const g = new THREE.PlaneGeometry(w, 0.85); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 4, uv.getY(i) * 3.4); return at(g, x, 0.47, z, ry); };
    wire.push(plane(W, 0, RUN.z1, 0), plane(D, RUN.x0, (RUN.z0 + RUN.z1) / 2, Math.PI / 2), plane(D, RUN.x1, (RUN.z0 + RUN.z1) / 2, Math.PI / 2));
    coop.add(new THREE.Mesh(mergeGeometries(wire, false), basic({ map: tx, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
    // hens: one instanced mesh, one draw call
    henMesh = new THREE.InstancedMesh(henGeo(), lambert({ vertexColors: true, flatShading: true }), 6);
    for (let i = 0; i < 6; i++) { henMesh.setColorAt(i, new THREE.Color(HEN_COLS[i])); hens.push({ x: rnd(RUN.x0 + 0.3, RUN.x1 - 0.3), z: rnd(RUN.z0 + 0.4, RUN.z1 - 0.3), yaw: rnd(0, 6), tx: 0, tz: 0, t: rnd(0, 3), peck: 0 }); }
    henMesh.frustumCulled = false; coop.add(henMesh);
    // solid: the hutch and the run fence
    const wc = (lx, lz, r) => colliders.push({ cx: COOP.x + lx, cz: COOP.z + lz, r, h: 1.8, ng: true, nf: true, hens: true });
    wc(-0.4, -0.5, 0.75); wc(0.45, -0.5, 0.75); wc(-1.35, -0.5, 0.4);
    for (let k = 0; k <= 6; k++) wc(RUN.x0 + (k / 6) * W, RUN.z1, 0.22);
    for (let k = 1; k <= 4; k++) { wc(RUN.x0, RUN.z0 + (k / 4) * D, 0.22); wc(RUN.x1, RUN.z0 + (k / 4) * D, 0.22); }
    S.built = true;
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
  function updateHens(dt) {
    if (!henMesh) return;
    const n = clamp(SV.hens | 0, 0, 6);
    henMesh.count = n;
    for (let i = 0; i < n; i++) {
      const h = hens[i]; h.t -= dt;
      if (h.t <= 0) { h.t = rnd(1.2, 4); if (rr() < 0.45) { h.peck = rnd(0.8, 1.8); } else { h.tx = rnd(RUN.x0 + 0.25, RUN.x1 - 0.25); h.tz = rnd(RUN.z0 + 0.35, RUN.z1 - 0.25); h.peck = 0; } }
      let bob = 0;
      if (h.peck > 0) { h.peck -= dt; bob = Math.sin(h.peck * 18) > 0.3 ? 0.35 : 0; }
      else if (h.tx) { const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz); if (d > 0.05) { const st = Math.min(d, dt * 0.55); h.x += dx / d * st; h.z += dz / d * st; const want = Math.atan2(dx, dz); h.yaw += Math.atan2(Math.sin(want - h.yaw), Math.cos(want - h.yaw)) * Math.min(1, dt * 6); } }
      _e.set(bob, h.yaw, 0); _q.setFromEuler(_e); _p.set(h.x, 0, h.z); _m.compose(_p, _q, _s); henMesh.setMatrixAt(i, _m);
    }
    henMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- the glowing feather trail: coop -> cave mouth ----------
  const trail = []; const trailGroups = [];
  {
    const end = { x: CAVE_SPOT.x + 4, z: CAVE_SPOT.z };
    const L = Math.hypot(end.x - COOP.x, end.z - COOP.z), n = Math.floor(L / 5.5);
    for (let i = 2; i <= n; i++) { const k = i / n, w = Math.sin(k * 9.0) * 3.2 + Math.sin(k * 23) * 1.2; const nx = -(end.z - COOP.z) / L, nz = (end.x - COOP.x) / L; trail.push({ x: COOP.x + (end.x - COOP.x) * k + nx * w, z: COOP.z + (end.z - COOP.z) * k + nz * w }); }
  }
  function buildTrail() {
    // one atlas: the feather on the left quarter, a soft ground glow on the rest
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 48); gr.addColorStop(0, 'rgba(225,242,255,1)'); gr.addColorStop(1, 'rgba(150,200,255,0.8)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(8, 22, 6, 20, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ffffff'; g.fillRect(7, 2, 2, 44);
    const rg = g.createRadialGradient(40, 24, 0, 40, 24, 23); rg.addColorStop(0, 'rgba(150,200,255,0.55)'); rg.addColorStop(1, 'rgba(120,170,255,0)'); g.fillStyle = rg; g.fillRect(16, 0, 48, 48);
    const tex = new THREE.CanvasTexture(cv);
    const mat = basic({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: 0xc8e0ff });
    const uvs = (q, u0, u1) => { const uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0)); return q; };
    const CH = 5;
    for (let c = 0; c < trail.length; c += CH) {
      const list = []; let cx = 0, cz = 0; const part = trail.slice(c, c + CH);
      for (const f of part) {
        const h = heightAt(f.x, f.z); cx += f.x / part.length; cz += f.z / part.length;
        const gq = uvs(new THREE.PlaneGeometry(1.1, 1.1), 0.25, 1); gq.rotateX(-Math.PI / 2); gq.translate(f.x, h + 0.1, f.z); list.push(gq);
        for (let k = 0; k < 3; k++) { const q = uvs(new THREE.PlaneGeometry(0.13, 0.38), 0, 0.25); const ox = rnd(-0.45, 0.45), oz = rnd(-0.45, 0.45); q.rotateX(k ? -Math.PI / 2 + rnd(-0.3, 0.3) : -0.35); q.rotateY(rnd(0, 6.28)); q.translate(f.x + ox, h + (k ? 0.06 : 0.22), f.z + oz); list.push(q); }
      }
      const m = new THREE.Mesh(mergeGeometries(list.map((q) => q.toNonIndexed()), false), mat); m.userData.noLift = true; m.userData.c = { x: cx, z: cz }; m.visible = false;
      scene.add(m); trailGroups.push(m);
    }
  }


  const cy = CAVE_SPOT.yaw, L2W = (lx, lz) => [CAVE_SPOT.x + lx * Math.cos(cy) + lz * Math.sin(cy), CAVE_SPOT.z - lx * Math.sin(cy) + lz * Math.cos(cy)];

  // ---------- the outdoor ghost (the stakeout) ----------
  const og = makeGhost(); og.visible = false; og.userData.noLift = true; ghostAlpha(og, 0); scene.add(og);

  // ---------- quest log ----------
  const COL = '#ffd23f';
  function nextClue() {
    const pts = { nana: NPC.nana && { x: NPC.nana.x, z: NPC.nana.z, label: 'Nana' }, ricky: NPC.ricky && { x: NPC.ricky.x, z: NPC.ricky.z, label: 'Big Ricky' }, shadow: { x: -134.3, z: 86.4, label: 'Boot prints' }, trail: trail[6] && { x: trail[6].x, z: trail[6].z, label: 'Feathers' } };
    for (const id of CLUE_ORDER) if (!SV.clues[id] && pts[id]) return pts[id];
    return null;
  }
  const DEF = {
    id: 'hens', kind: 'side', title: 'The Missing Hens', giver: 'the hen coop', where: 'the RV lot', reward: 0,
    blurb: 'Somebody is taking one hen a night from the coop at the RV. They leave glowing feathers behind. Ask around, find three clues, and find out why.',
    status: () => (SV.stage === 'none' ? 'hidden' : SV.stage === 'clues' || SV.stage === 'cave' || SV.stage === 'choice' ? 'active' : 'done'),
    guide() {
      const st = SV.stage;
      if (st === 'clues') {
        const n = clueCount(), c = nextClue();
        const near = c && Math.hypot(P.x - c.x, P.z - c.z) < 3.5;
        return { obj: `Find out who's taking the hens (clues ${n}/${NEED}). Ask Nana, ask Big Ricky (bring a fish), check the woods. Or stake out the coop at 3 a.m.`, check: c && !near ? { x: c.x, z: c.z, r: 2.5, label: c.label, col: COL } : null };
      }
      if (st === 'cave') {
        if (INTM.current() === 'cavelair') return { obj: 'Find out why the ghost is taking the hens.', check: null };
        if (INTM.current() === 'cave') return { obj: 'Go down. All the way down.', check: null };
        const held = cave && cave.S.held;
        const [mx, mz] = L2W(held ? 0 : 1.9, held ? 0.4 : 1.2);
        return { obj: held ? 'Take the torch into the cave and find the thief.' : 'Follow the glowing feathers west into the Hollow Woods. Find a light.', check: Math.hypot(P.x - mx, P.z - mz) > 3 ? { x: mx, z: mz, r: 2.5, label: held ? 'Cave' : 'Torch', col: COL } : null };
      }
      return { obj: 'You know why the hens went missing. See "Never Enough".', check: null };
    },
  };
  if (quests && quests.register) quests.register(DEF);

  function setStage(st) { SV.stage = st; store(); }
  function giveClue(id) {
    if (SV.clues[id] || SV.stage !== 'clues') return;
    SV.clues[id] = 1; store(); Sfx.pickup();
    const n = clueCount();
    toast(`Clue found (${Math.min(n, NEED)}/${NEED}).`, 2.5);
    if (n >= NEED) { setStage('cave'); S.readyPending = true; }
  }
  function startQuest() {
    setStage('clues'); SV.news = 0; store();
    say(START, () => { quests && quests.track && quests.track('hens'); toast('New quest: The Missing Hens', 3); Sfx.jingle && Sfx.jingle(); });
  }

  // ---------- nights ----------
  // A night passes at 3:00. G.clock runs 0-24, one game hour per real minute; the time menu can jump it.
  function onNight() {
    SV.day = (SV.day | 0) + 1;
    const st = SV.stage;
    if (st === 'none') { if (SV.seen) { SV.hens = 5; SV.news = 1; } }
    else if (st === 'clues' || st === 'cave' || st === 'choice') { if (SV.nightDone !== SV.day && SV.hens > 2) { SV.hens--; SV.news = 1; } }
    store();
    fate.onNight(SV.day);
  }
  function trackClock() {
    const c = G.clock || 0, p = S.prevClock; S.prevClock = c;
    let crossed = false;
    if (c >= p) crossed = p < 3 && c >= 3;
    else if (p - c > 12) crossed = p < 3 || c >= 3;   // wrapped past midnight (a small backwards step is the time menu)
    if (crossed) onNight();
  }

  // ---------- nearby actions ----------
  const dist = (x, z) => Math.hypot(P.x - x, P.z - z);
  function near() {
    if (P.car || G.dialog || G.paused || fate.S.battle || fate.S.choice) return null;
    if (INTM.current()) return null;
    const st = SV.stage;
    if (st === 'clues') {
      if (!SV.clues.nana && NPC.nana && NPC.nana.mesh.visible && dist(NPC.nana.x, NPC.nana.z) < 2.6) return { verb: CLUES.nana.label, fn: () => say(CLUES.nana.lines, () => giveClue('nana')) };
      if (!SV.clues.ricky && NPC.ricky && NPC.ricky.mesh.visible && dist(NPC.ricky.x, NPC.ricky.z) < 2.6) return { verb: CLUES.ricky.label, fn: askRicky };
      if (!SV.clues.shadow && dist(-134.3, 86.4) < 2.2) return { verb: CLUES.shadow.label, fn: () => say(CLUES.shadow.lines, () => giveClue('shadow')) };
    }
    if (dist(COOP.x, COOP.z + 1.1) < 2.4) {
      return { verb: 'Count the hens', fn: () => toast(SV.hens <= 0 ? 'No hens. Just feathers.' : SV.ghostHens ? `${SV.hens} hens. You can see through all of them. They seem happy.` : SV.hens >= 6 ? 'Six hens. All present. They stare at you like you owe them money.' : `${SV.hens} hens. There should be six.`, 3) };
    }
    return null;
  }
  function anyFish() { const b = fishing && fishing.S && fishing.S.bag; if (!b) return null; return b.find((f) => !(fishing.FISH[f.id] && fishing.FISH[f.id].junk) && !f.hat) || null; }
  function takeFish(f) { const b = fishing.S.bag, i = b.indexOf(f); if (i < 0) return false; if (fishing.removeFish) return fishing.removeFish(f.id, 1) > 0; b.splice(i, 1); return true; }
  function askRicky() {
    const f = anyFish();
    if (!f) return say(CLUES.ricky.noFish);
    takeFish(f); Sfx.pickup();
    say([['', `You hand Big Ricky a ${fishing.FISH[f.id] ? fishing.FISH[f.id].name.toLowerCase() : 'fish'}. He sniffs it, approves, and tucks it under his arm.`], ...CLUES.ricky.fishLines], () => giveClue('ricky'));
  }
  const prompt = () => { const f = fate.prompt(key); if (f) return f; const n = near(); return n ? `${key}: ${n.verb}` : ''; };
  const interact = () => { if (fate.interact()) return true; const n = near(); if (!n) return false; n.fn(); return true; };

  // ---------- the routes and bosses (johnfate.js) ----------
  api.chosen = () => { setStage('done'); if (quests && quests.track) quests.track('neverenough'); };
  const fate = makeJohnFate({ ...ctx, hens: api, henGeo });

  // ---------- the cave side: the confrontation, then the choice ----------
  const gh = () => cave && cave.S && cave.S.gh;
  if (cave) {
    cave.quest = {
      reveal() {
        if (SV.stage === 'cave') return { lines: CONFRONT, then: () => { setStage('choice'); fate.openChoice(); } };
        if (SV.stage === 'choice') return { lines: AGAIN_CHOICE, then: () => fate.openChoice() };
        const l = fate.lairTalk(); if (l) return { lines: l };
        return null;
      },
      talkLabel: () => (SV.stage === 'cave' || SV.stage === 'choice' ? 'Ask the ghost about your hens' : ''),
      talk() {
        if (SV.stage === 'cave') { const g = gh(); if (g) g.talking = true; say(CONFRONT, () => { if (g) g.talking = false; setStage('choice'); fate.openChoice(); }); return true; }
        if (SV.stage === 'choice') { fate.openChoice(); return true; }
        const l = fate.lairTalk(); if (l) { const g = gh(); if (g) g.talking = true; say(l, () => { if (g) g.talking = false; }); return true; }
        return false;
      },
      hen() {
        if (SV.stage === 'cave' || SV.stage === 'clues' || SV.stage === 'choice') { say([['', 'A brown hen in a crate. Her name tag says "TUESDAY". She\'s yours. She was in your coop on Monday.'], ['', 'She is sitting very still, in the middle of a circle of feathers. Next in line, by the look of it.']]); return true; }
        if (fate.SV.ending) { say([['', 'The crate is empty. Someone scratched "SORRY" into the lid. It might be the only honest thing in here.']]); return true; }
        return false;
      },
      absent: () => fate.absent(),
      crackLabel: () => fate.lairPrompt(),
      crack: () => fate.crackUse(),
    };
  }

  // ---------- per frame ----------
  let firstT = 0;
  function update(dt) {
    S.t += dt; const t = G.time || 0;
    if (!S.built) { firstT += dt; if (firstT > 0.06) { try { buildCoop(); buildTrail(); } catch (e) { console.error('[hens] build failed', e); S.built = true; } } }
    trackClock();
    const inside = !!INTM.current();
    const dc = dist(COOP.x, COOP.z);
    coop.visible = !inside && dc < 90;
    if (coop.visible && dc < 60) updateHens(dt);
    // after the "do nothing" ending the coop holds six see-through hens
    if (henMesh && S.ghostLook !== (SV.ghostHens ? 1 : 0)) {
      S.ghostLook = SV.ghostHens ? 1 : 0; const m = henMesh.material;
      m.transparent = !!S.ghostLook; m.opacity = S.ghostLook ? 0.55 : 1; m.depthWrite = !S.ghostLook; m.emissive && m.emissive.set(S.ghostLook ? 0x6a8ab0 : 0x000000); m.needsUpdate = true;
    }
    // first look at the coop, and the morning news
    if (!inside && !P.car && dc < 12 && !G.dialog && !fate.S.battle) {
      if (!SV.seen) { if (dc < 7) { SV.seen = 1; store(); toast(FIRST_COOP, 5); } }
      else if (SV.news && SV.stage === 'none') startQuest();
      else if (SV.news === 1 && (SV.stage === 'clues' || SV.stage === 'cave' || SV.stage === 'choice')) { SV.news = 0; store(); toast(`Another hen gone. ${SV.hens} left. More glowing feathers by the latch.`, 3.5); }
    }
    if (S.readyPending && !G.dialog) { S.readyPending = false; say(READY); }
    if (cave && cave.lair && cave.lair.hen) cave.lair.hen.visible = !fate.SV.ending;
    // feather trail
    const showTrail = !inside && (SV.stage === 'clues' || SV.stage === 'cave' || SV.stage === 'choice');
    for (const m of trailGroups) m.visible = showTrail && Math.abs(P.x - m.userData.c.x) < 70 && Math.abs(P.z - m.userData.c.z) < 70;
    if (showTrail && SV.stage === 'clues' && !SV.clues.trail && !P.car) { for (let i = 5; i < trail.length; i++) if (dist(trail[i].x, trail[i].z) < 2.6) { toast(CLUES.trail.toast, 3.5); giveClue('trail'); break; } }
    updateStakeout(dt, t, inside);
    fate.update(dt);
  }
  function updateStakeout(dt, t, inside) {
    const c = G.clock || 0;
    // the stakeout: be near the coop between 1:30 and 3 a.m. while the thefts are going on
    if (!S.stake && !inside && (SV.stage === 'clues' || SV.stage === 'cave') && c >= 1.5 && c < 3 && SV.nightDone !== SV.day + 1 && SV.hens > 2 && !P.car && dist(COOP.x, COOP.z) < 18 && !G.dialog) {
      S.stake = { t: 0 }; SV.nightDone = SV.day + 1; store();   // tonight's theft happens in front of you instead of at 3:00
      og.position.set(COOP.x - 2.5, heightAt(COOP.x, COOP.z), COOP.z - 2.5); og.visible = true;
      toast('Humming. Off-key. Something is floating toward the coop...', 3.5); Sfx.blip(300);
    }
    if (S.stake) {
      const k = S.stake; k.t += dt;
      const tgt = k.t < 4 ? { x: COOP.x, z: COOP.z + 1.1 } : trail[Math.min(trail.length - 1, Math.floor((k.t - 4) * 0.8))];
      const dx = tgt.x - og.position.x, dz = tgt.z - og.position.z, d = Math.hypot(dx, dz);
      if (d > 0.1) { const st = Math.min(d, dt * (k.t < 4 ? 1.3 : 3.2)); og.position.x += dx / d * st; og.position.z += dz / d * st; og.rotation.y = Math.atan2(dx, dz); }
      og.position.y = heightAt(og.position.x, og.position.z);
      if (k.t >= 4 && !k.took) { k.took = 1; SV.hens--; store(); toast('He lifts a hen out, gently, like it matters a great deal, and drifts off west. Toward the Hollow Woods. He looks... thinner? Fainter?', 4.5); giveClue('stakeout'); }
      ghostAlpha(og, clamp(k.t / 1.2, 0, 1) * clamp((12 - k.t) / 1.5, 0, 1) * 0.95);
      animGhost(og, t, k.t < 4 ? 'float' : 'sad');
      if (k.t > 12) { S.stake = null; og.visible = false; }
    }
  }

  // ---------- debug ----------
  Object.assign(api, {
    update, prompt, interact, COOP, trail, coop, og, fate,
    reset() { SV = fresh(); store(); S.stake = null; fate.reset(); },
    stage(st) { SV.stage = st; store(); return SV.stage; },
    clue(id) { giveClue(id); return clueCount(); },
    night() { onNight(); return { day: SV.day, hens: SV.hens, stage: SV.stage }; },
    tp() { P.x = COOP.x + 0.8; P.z = COOP.z + 3.4; P.y = 0; P.yaw = Math.PI; return { x: P.x, z: P.z }; },
    choose(id) { if (SV.stage !== 'done') setStage('choice'); fate.choose(id); },
    state: () => ({ stage: SV.stage, hens: SV.hens, clues: Object.keys(SV.clues), day: SV.day, stake: !!S.stake, ghostHens: !!SV.ghostHens, fate: fate.state() }),
  });
  window.__HENS = api;
  return api;
}
