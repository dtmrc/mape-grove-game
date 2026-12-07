// wallcrash.js: what happens when a car hits a building, a tree or any other solid thing (diet, 2026-12-07:
// "make it more realistic if i drive into a building").
//
// Before: a wall reflected the car's speed with a 0.35 bounce and kept 85 % of everything, so a 90 km/h hit sent the car
// back at ~25 km/h like a pinball, nothing turned it, and the wall didn't care. Now:
//   - the car crumples into the wall: little bounce at speed (6 %), the sliding part is scrubbed by friction
//     against the wall, an off-centre hit swings the car round the contact point (carphys spin)
//   - the body dents where it hit (per-car copy of the near-LOD vertices, made on the first hard hit, freed with the car)
//   - the building sheds chunks of plaster / brick / wood and dust, and keeps a scuff + crack mark on the wall;
//     trees drop bark and leaves; the car sheds glass and paint flecks
//   - layered crash sound (thud + metal crunch + glass), camera shake scales with the hit, a hard hit hurts the driver
// Cost: one InstancedMesh for every chunk (1 draw call) and one for every wall mark (1 draw call), a handful of puffs.
// Dents touch vertices once per hit, never per frame.
import * as THREE from 'three';
import * as TER from './terrain.js';

const BOUNCE_LO = 0.3, BOUNCE_HI = 0.06;   // restitution at a nudge / at a real crash
const WALL_MU = 0.45;                      // friction between the car's flank and the wall while it scrapes
const SPIN_K = 0.35;                       // share of the off-centre impulse that turns the car
const ALIGN_K = 5, ALIGN_MAX = 4;          // glancing hits: yaw kick toward running along the wall (rad/s per rad off)
const CHUNKS = 220, MARKS = 48, MARK_LIFE = 300;
const EJECT_V = 25;                       // m/s (90 km/h) head-on: Goobles goes through the windshield (diet picked this 2026-12-07)
const DENT_MAX = 0.5, DENT_CARS = 16;      // deepest dent (m) per spot, cars kept dented at once

let ctx = null, chunks = null, marks = null;
const live = [], markList = [], dented = [], hitLog = [];
const _o = new THREE.Object3D(), _c = new THREE.Color(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _v = new THREE.Vector3(), _d = new THREE.Vector3();
const PAL = {
  bld: [0xe6e1d6, 0xcfc8ba, 0xb3aca0, 0x9a948a, 0xc2a27a, 0x8a6e50, 0x77726b],   // drywall, mortar, concrete, block, studs: what any wall is made of behind its face
  tree: [0x5a4330, 0x6b5139, 0x4e6b34, 0x5f7d3c],
  other: [0x8f8b84, 0x77736c, 0xa29d93],
  glass: [0xcfe8f0, 0xe8f4f8, 0xb0d0dc],
};

export function init(o) {   // { scene, puff, Sfx, shake, CP, hurt, isPlayer(c), P, cat, exitCar, collide }
  ctx = o;
  if (typeof window !== 'undefined') window.__WC = { collide: o.collide, log: hitLog, eject: () => ej, stats: () => ({ chunks: live.length, marks: markList.length, dented: dented.length }), dent, TUNE: { BOUNCE_LO, BOUNCE_HI, WALL_MU, SPIN_K } };
}

// ---------------- the hit ----------------
/** A car circle touched a solid collider. n = push-out normal (out of the wall), (hx, hz) = contact point on the car,
 *  hc = the collider, imp = velocity along n (< 0 = into the wall). Changes c.vx / c.vz; returns the impact speed. */
export function carWall(c, nx, nz, hx, hz, hc, imp, damageCar) {
  const vn = -imp, v0x = c.vx, v0z = c.vz;
  if (vn > 2) { hitLog.push([+vn.toFixed(1), ctx && ctx.isPlayer(c) ? 1 : 0, +nx.toFixed(2), +nz.toFixed(2)]); if (hitLog.length > 12) hitLog.shift(); }
  const e = vn < 3 ? BOUNCE_LO : Math.max(BOUNCE_HI, BOUNCE_LO - (vn - 3) * 0.024);
  const jn = (1 + e) * vn;
  // sliding part, scrubbed by wall friction (Coulomb: at most mu * normal impulse)
  let tx = c.vx - nx * imp, tz = c.vz - nz * imp; const vt = Math.hypot(tx, tz);
  const dt = vt > 1e-4 ? Math.min(vt, WALL_MU * jn) / vt : 0;
  const dvx = nx * jn - tx * dt, dvz = nz * jn - tz * dt;
  c.vx += dvx; c.vz += dvz;
  if (c.yr) c.yr *= 0.6;
  if (vn > 2 && ctx && ctx.CP) ctx.CP.spin(c, hx, hz, dvx * SPIN_K, dvz * SPIN_K);   // corner hits swing the car round
  if (vn > 3) {   // a glancing hit folds the car round until it runs along the wall (the tyres would otherwise hold the heading)
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), fn = fx * nx + fz * nz;
    const tx = fx - nx * fn, tz = fz - nz * fn, tl = Math.hypot(tx, tz);
    if (tl > 0.3) {   // not dead head-on
      let d = Math.atan2(tx, tz) - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      c.yaw += d * 0.12 * Math.min(1, vn / 10);   // the crunch itself already shoves the nose round a little
      c.yr = Math.max(-4, Math.min(4, (c.yr || 0) + Math.max(-ALIGN_MAX, Math.min(ALIGN_MAX, d * ALIGN_K * Math.min(1, vn / 10)))));
    }
  }
  if (vn > 5) damageCar(c, (vn - 4) * 2.2, true);   // same numbers as before (CRASH_K applies inside damageCar)
  if (!ctx || vn < 4) return vn;
  const now = performance.now();
  if (c._wcT && now - c._wcT < 220) return vn;   // two circles / two frames of one hit: effects once
  c._wcT = now;
  const o = hc && (hc._m ? hc._m.orig : hc) || {};
  const kind = o.bld ? 'bld' : o.tree ? 'tree' : 'other';
  const player = ctx.isPlayer(c);
  effects(c, nx, nz, hx, hz, vn, kind, o, player);
  if (vn > 6) dent(c, hx, hz, nx, nz, Math.min(DENT_MAX, (vn - 5) * 0.028));
  if (player) {
    ctx.Sfx.crash(vn, vn > 11 ? 1 : 0);
    ctx.shake(Math.min(1.1, 0.08 + vn / 22));
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), u = v0x * fx + v0z * fz;
    if (vn > EJECT_V && u > 0 && -(fx * nx + fz * nz) > 0.75 && ctx.P.car === c) eject(c, v0x, v0z, nx, nz, vn);   // head-on, not reversing
    else if (vn > 17) ctx.hurt(Math.round((vn - 15) * 1.6));
  }
  return vn;
}

// ---------------- debris + dust + wall marks ----------------
function rnd(a, b) { return a + Math.random() * (b - a); }
function hash(x, z) { const s = Math.sin(Math.floor(x) * 12.9898 + Math.floor(z) * 78.233) * 43758.5453; return s - Math.floor(s); }
function effects(c, nx, nz, hx, hz, vn, kind, o, player) {
  const g = TER.heightAt(hx, hz), k = Math.min(1, (vn - 4) / 20);
  // wall chunks: fly back toward the car, scaled by the hit
  const pal = PAL[kind], n = Math.round((kind === 'other' ? 4 : 8) + k * (kind === 'bld' ? 30 : 14));
  for (let i = 0; i < n; i++) {
    const col = pal[(Math.random() * pal.length) | 0];
    const s = kind === 'tree' && Math.random() < 0.5 ? rnd(0.06, 0.12) : rnd(0.04, 0.13) * (0.8 + k * 0.5), flat = Math.random() < 0.5;   // flakes and lumps
    const sp = vn * rnd(0.08, 0.28), a = rnd(-1.1, 1.1), ca = Math.cos(a), sa = Math.sin(a);
    addChunk(hx - nx * 0.15 + rnd(-0.5, 0.5), g + rnd(0.3, 1.3), hz - nz * 0.15 + rnd(-0.5, 0.5),
      (nx * ca - nz * sa) * sp, rnd(1.5, 3.5 + k * 4), (nz * ca + nx * sa) * sp, s * rnd(0.8, 1.6), flat ? s * 0.25 : s * rnd(0.5, 1), s * rnd(0.6, 1.2), col);
  }
  // the car's own bits: glass + paint flecks
  const ng = Math.round(2 + k * 10), paint = c.mesh && c.mesh.userData.paint ? c.mesh.userData.paint.color.getHex() : 0x888888;
  for (let i = 0; i < ng; i++) {
    const glass = Math.random() < 0.65, s = rnd(0.04, 0.1);
    addChunk(hx + rnd(-0.4, 0.4), g + rnd(0.4, 1.0), hz + rnd(-0.4, 0.4), nx * vn * rnd(0.05, 0.2) + rnd(-1, 1), rnd(1, 3), nz * vn * rnd(0.05, 0.2) + rnd(-1, 1),
      s, 0.015, s * rnd(0.6, 1.4), glass ? PAL.glass[(Math.random() * 3) | 0] : paint);
  }
  // dust: plaster / bark powder billowing off the impact
  const nd = Math.round(2 + k * 6);
  for (let i = 0; i < nd; i++) ctx.puff('dust', hx + rnd(-0.6, 0.6), g + rnd(0.3, 1.4), hz + rnd(-0.6, 0.6), nx * rnd(0.5, 2) + rnd(-1, 1), rnd(0.3, 1.2), nz * rnd(0.5, 2) + rnd(-1, 1), 0.7 + k * 1.1, 1 + k * 1.2);
  if (kind === 'tree' && k > 0.2) for (let i = 0; i < 6; i++) addChunk(hx + rnd(-1.5, 1.5), g + rnd(3, 5), hz + rnd(-1.5, 1.5), rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5), 0.12, 0.01, 0.1, PAL.tree[2 + (i & 1)], true);   // leaves shaken loose
  if (kind === 'bld' && vn > 7) addMark(hx, g, hz, nx, nz, 0.9 + k * 1.6);   // hx, hz is on the wall face
}

function chunkMesh() {
  if (chunks) return chunks;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  chunks = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), CHUNKS);
  chunks.count = 0; chunks.visible = false; chunks.frustumCulled = false; chunks.userData.noLift = true;
  chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); chunks.setColorAt(0, _c.set(0xffffff));
  ctx.scene.add(chunks);
  return chunks;
}
function writeChunk(p) {
  _o.position.set(p.x, p.y, p.z); _o.rotation.set(p.rx, p.ry, p.rz); _o.scale.set(p.sx, p.sy, p.sz); _o.updateMatrix();
  chunks.setMatrixAt(p.i, _o.matrix);
}
function addChunk(x, y, z, vx, vy, vz, sx, sy, sz, col, leaf) {
  const M = chunkMesh();
  if (live.length >= CHUNKS) freeChunk(live[0]);   // oldest makes room
  const p = { i: live.length, x, y, z, vx, vy, vz, sx, sy, sz, rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), w: rnd(-14, 14), t: 0, life: rnd(14, 22), rest: false, leaf: !!leaf };
  live.push(p); M.count = live.length; M.visible = true;
  M.setColorAt(p.i, _c.set(col)); M.instanceColor.needsUpdate = true;
  writeChunk(p); M.instanceMatrix.needsUpdate = true;
}
function freeChunk(p) {
  const last = live.pop();
  if (last !== p) { live[p.i] = last; last.i = p.i; writeChunk(last); chunks.getColorAt(live.length, _c); chunks.setColorAt(last.i, _c); chunks.instanceColor.needsUpdate = true; }
  chunks.count = live.length; chunks.visible = live.length > 0; chunks.instanceMatrix.needsUpdate = true;
}

// wall marks: a dark scuff with cracks, flat against the wall face (one InstancedMesh, one draw call)
function markTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 70, 4, 64, 70, 60);
  gr.addColorStop(0, 'rgba(30,26,22,0.85)'); gr.addColorStop(0.45, 'rgba(45,40,34,0.55)'); gr.addColorStop(1, 'rgba(60,55,48,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { const a = Math.random() * 6.28, r = Math.random() * 46; g.fillStyle = `rgba(${200 + Math.random() * 40},${190 + Math.random() * 40},${170 + Math.random() * 40},${0.35 * (1 - r / 50)})`; g.fillRect(64 + Math.cos(a) * r, 70 + Math.sin(a) * r * 0.8, 2, 2); }   // chipped paint
  g.strokeStyle = 'rgba(18,14,10,0.9)'; g.lineCap = 'round';
  for (let k = 0; k < 9; k++) {   // cracks running out of the hit
    let x = 64 + (Math.random() - 0.5) * 10, y = 70 + (Math.random() - 0.5) * 10, a = Math.random() * 6.28; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 7; s++) { a += (Math.random() - 0.5) * 1.1; x += Math.cos(a) * 8; y += Math.sin(a) * 7; g.lineTo(x, y); g.lineWidth = Math.max(0.6, g.lineWidth - 0.25); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function markMesh() {
  if (marks) return marks;
  const mt = new THREE.MeshLambertMaterial({ map: markTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mt, MARKS);
  marks.count = 0; marks.visible = false; marks.frustumCulled = false; marks.userData.noLift = true; marks.renderOrder = 1;
  ctx.scene.add(marks);
  return marks;
}
function writeMark(q, i) {
  const s = q.s * Math.min(1, (MARK_LIFE - q.t) / 20);   // shrinks away at the end of its life
  _o.position.set(q.x, q.y, q.z); _o.rotation.set(0, Math.atan2(q.nx, q.nz), q.roll); _o.scale.set(s * 1.3, s, 1); _o.updateMatrix();
  marks.setMatrixAt(i, _o.matrix);
}
function addMark(x, g, z, nx, nz, s) {
  const M = markMesh();
  for (const q of markList) if (Math.hypot(q.x - x, q.z - z) < s * 0.4) { q.s = Math.min(3, Math.max(q.s, s) * 1.12); q.t = 0; writeAll(); return; }   // same spot again: the mark grows
  if (markList.length >= MARKS) markList.shift();
  markList.push({ x: x + nx * 0.04, y: g + 0.35 + s * 0.35, z: z + nz * 0.04, nx, nz, s, roll: rnd(-0.4, 0.4), t: 0 });
  writeAll(); M.visible = true;
}
function writeAll() { markList.forEach((q, i) => writeMark(q, i)); marks.count = markList.length; marks.instanceMatrix.needsUpdate = true; }

export function update(dt) {
  if (!ctx) return;
  dt = Math.min(dt, 0.05);
  if (live.length) {
    let moved = false;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i]; p.t += dt;
      if (p.t > p.life) { p.sy *= 1 - dt * 2; p.y -= dt * 0.05; if (p.t > p.life + 1.5) { freeChunk(p); moved = true; continue; } writeChunk(p); moved = true; continue; }   // settle into the ground, then gone
      if (p.rest) continue;
      if (p.leaf) { p.vy = -1.2; p.vx += Math.sin(p.t * 3 + p.i) * dt * 2; p.rx += dt * 3; } else p.vy -= 14 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (!p.leaf) { p.rx += p.w * dt; p.rz += p.w * 0.7 * dt; }
      const gy = TER.heightAt(p.x, p.z) + p.sy * 0.5;
      if (p.y <= gy) {
        p.y = gy;
        if (p.vy < -2 && !p.leaf) { p.vy = -p.vy * 0.3; p.vx *= 0.55; p.vz *= 0.55; p.w *= 0.5; }
        else { p.vx = p.vz = p.vy = 0; p.rx = Math.round(p.rx / (Math.PI / 2)) * (Math.PI / 2); p.rz = Math.round(p.rz / (Math.PI / 2)) * (Math.PI / 2); p.rest = true; }
      }
      writeChunk(p); moved = true;
    }
    if (moved) chunks.instanceMatrix.needsUpdate = true;
  }
  if (markList.length) {
    let ch = false;
    for (let i = markList.length - 1; i >= 0; i--) { const q = markList[i]; q.t += dt; if (q.t > MARK_LIFE) { markList.splice(i, 1); ch = true; } else if (q.t > MARK_LIFE - 20) ch = true; }
    if (ch) { writeAll(); marks.visible = markList.length > 0; }
  }
}

// ---------------- dents ----------------
// Every mesh of the car body's near level gets its own copy of its geometry on the first dent (shared before), then the
// vertices near the hit are pushed into the car along the wall normal with a little crumple noise. Body space is the
// car's own frame (forward +z), so the dent rides along with the car. Positions may be quantized (normalized int16):
// written back through setXYZ, clamped to the attribute's range.
function bodyMeshes(body, out) {
  if (body.isLOD) { if (body.levels.length) bodyMeshes(body.levels[0].object, out); return out; }
  if (body.isMesh && !body.isInstancedMesh && !body.isSkinnedMesh && body.geometry && body.geometry.attributes.position && body.geometry.attributes.position.array) out.push(body);
  for (const ch of body.children) bodyMeshes(ch, out);
  return out;
}
export function dent(c, hx, hz, nx, nz, depth) {
  const u = c.mesh && c.mesh.userData, body = u && u.body; if (!body || depth <= 0) return 0;
  c._dent = (c._dent || 0) + depth; if (c._dent > 2.2) return 0;   // a wreck can't crumple forever
  body.updateWorldMatrix(true, true);
  _mi.copy(body.matrixWorld).invert();
  // the hit in body space: the contact point, pushed direction = wall normal (into the car)
  const gy = c.mesh.position.y;
  const P = _v.set(hx, gy + 0.7, hz).applyMatrix4(_mi), px = P.x, pz = P.z;
  const D = _d.set(nx, 0, nz).transformDirection(_mi), dx = D.x, dz = D.z;
  // Crush plane: whatever sticks out past (contact + depth) along D is folded back onto that plane, so a flat wall
  // flattens the whole nose rather than poking one hole; the sheet metal just behind it buckles up (hood) and the
  // fold isn't perfectly flat (crumple). Fades out sideways (Rl) and up the body (roof pillars barely move).
  const Rl = 1.1 + depth * 1.5, buck = 0.5 + depth;
  let touched = 0;
  for (const m of bodyMeshes(body, [])) {
    if (!m.userData.wcOwn) { m.userData.wcSrc = m.geometry; m.geometry = m.geometry.clone(); m.userData.wcOwn = true; if (!dented.includes(c)) dented.push(c); }
    const a = m.geometry.attributes.position, lim = a.normalized ? 1 : Infinity;
    _m.copy(_mi).multiply(m.matrixWorld);                  // geometry -> body
    const inv = new THREE.Matrix4().copy(_m).invert();      // body -> geometry
    let any = false;
    for (let i = 0; i < a.count; i++) {
      const v = _o.position.set(a.getX(i), a.getY(i), a.getZ(i)).applyMatrix4(_m);
      const ex = v.x - px, ez = v.z - pz, along = ex * dx + ez * dz;   // along > 0: deeper inside the car
      if (along > depth + buck) continue;
      const perp = Math.abs(ex * dz - ez * dx);
      if (perp > Rl) continue;
      const wl = 1 - (perp / Rl) ** 3, wv = v.y < 1.05 ? 1 : Math.max(0, 1 - (v.y - 1.05) / 0.5), w = wl * wv;
      if (w <= 0) continue;
      const j = Math.sin(i * 12.9898 + c.x) * 0.5 + 0.5;   // crumple: neighbours don't fold alike
      const plane = depth * (1 - 0.35 * j);
      let push = 0, up = 0;
      if (along < plane) push = (plane - along) * w;
      else { const t = (along - plane) / buck; up = depth * 0.22 * w * Math.sin(Math.PI * Math.min(1, t)) * (v.y > 0.75 ? 1 : -0.3) * (0.6 + j * 0.8); }   // buckle
      if (!push && !up) continue;
      v.x += dx * push; v.z += dz * push; v.y += up - push * 0.08;
      v.applyMatrix4(inv);
      a.setXYZ(i, Math.max(-lim, Math.min(lim, v.x)), Math.max(-lim, Math.min(lim, v.y)), Math.max(-lim, Math.min(lim, v.z)));
      any = true; touched++;
    }
    if (any) a.needsUpdate = true;
  }
  while (dented.length > DENT_CARS) undent(dented[0]);   // keep the copies bounded: the oldest dented car is repaired
  return touched;
}
/** Give a car back its shared, undented geometry (a car is removed, or too many are dented). */
export function undent(c) {
  const i = dented.indexOf(c); if (i >= 0) dented.splice(i, 1);
  c._dent = 0;
  const body = c.mesh && c.mesh.userData.body; if (!body) return;
  body.traverse((m) => { if (m.userData && m.userData.wcOwn) { const g = m.geometry; if (m.userData.wcSrc) { m.geometry = m.userData.wcSrc; g.dispose(); } m.userData.wcOwn = false; m.userData.wcSrc = null; } });
}

// ---------------- through the windshield ----------------
// A head-on hit above EJECT_V throws Goobles out over the hood: he keeps most of the car's speed, slams into whatever
// the car hit, drops, bounces and slides, then lies there a moment (the usual knockdown). game.js calls ejectStep()
// at the top of updatePlayer; while it returns true the player has no control.
let ej = null;
function eject(c, vx, vz, nx, nz, vn) {
  const { P, cat } = ctx;
  ctx.exitCar();
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), off = c.spec.len * 0.5 - 0.4;
  P.x = c.x + fx * (off - 1.1); P.z = c.z + fz * (off - 1.1); P.y = 1.15; P.yaw = c.yaw; P.vy = 0; P.down = 0;
  ej = { vx: vx * 0.72, vz: vz * 0.72, vy: 3 + vn * 0.08, t: 0, spin: 9 + vn * 0.2, car: c, hits: 0 };
  cat.visible = true;
  for (let i = 0; i < 14; i++) addChunk(P.x + fx * 0.9 + rnd(-0.5, 0.5), TER.heightAt(P.x, P.z) + 1.3 + rnd(-0.2, 0.3), P.z + fz * 0.9 + rnd(-0.5, 0.5), vx * rnd(0.2, 0.5) + rnd(-1.5, 1.5), rnd(1.5, 4), vz * rnd(0.2, 0.5) + rnd(-1.5, 1.5), rnd(0.05, 0.12), 0.015, rnd(0.05, 0.12), PAL.glass[i % 3]);   // the windshield
  ctx.Sfx.crash(vn, 1); ctx.hurt(Math.min(55, Math.round(18 + (vn - EJECT_V) * 2.2)), true);
  if (ctx.toast) ctx.toast('Goobles was not wearing a seatbelt.');
}
export function ejectStep(dt) {
  if (!ej) return false;
  const { P, cat } = ctx, e = ej;
  dt = Math.min(dt, 0.05); e.t += dt;
  e.vy -= 14 * dt;
  let x = P.x + e.vx * dt, z = P.z + e.vz * dt; P.y += e.vy * dt;
  const q = ctx.collide(x, z, 0.25, P.y);
  if (q.hit) {   // smack into the wall: horizontal speed mostly gone, a dull thump
    const into = e.vx * q.nx + e.vz * q.nz;
    if (into < 0) { e.vx -= q.nx * into * 1.15; e.vz -= q.nz * into * 1.15; e.vx *= 0.5; e.vz *= 0.5; if (-into > 3) { ctx.Sfx.punch(); ctx.shake(0.35); for (let i = 0; i < 3; i++) ctx.puff('dust', q.x, TER.heightAt(q.x, q.z) + P.y + 0.3, q.z, q.nx, 0.5, q.nz, 0.6, 0.9); } }
    x = q.x; z = q.z;
  }
  P.x = x; P.z = z;
  const fl = P.fl = TER.floorAt ? TER.floorAt(P.x, P.z, P.y) || 0 : 0;
  if (P.y <= fl) {
    P.y = fl;
    if (e.vy < -3) { e.vy = -e.vy * 0.3; e.vx *= 0.6; e.vz *= 0.6; e.spin *= 0.5; e.hits++; ctx.Sfx.punch(); ctx.puff('dust', P.x, TER.heightAt(P.x, P.z) + 0.1, P.z, 0, 0.6, 0, 0.7, 0.8); }
    else { e.vy = 0; const f = Math.max(0, 1 - dt * 5); e.vx *= f; e.vz *= f; }   // tumbling slide
  }
  const body = cat.userData.body;
  body.rotation.x -= e.spin * dt; body.position.y = 0.2;
  if (Math.abs(P.y - fl) < 0.01 && e.hits > 0) e.spin *= Math.max(0, 1 - dt * 6);
  // done: on the ground and nearly still. Out of the car's footprint, then the usual knockdown pose
  if ((P.y <= fl + 0.01 && Math.hypot(e.vx, e.vz) < 0.6 && e.vy === 0) || e.t > 5) {
    const c = e.car, cfx = Math.sin(c.yaw), cfz = Math.cos(c.yaw), dx = P.x - c.x, dz = P.z - c.z;
    const lf = dx * cfx + dz * cfz, ll = dx * cfz - dz * cfx, hl = c.spec.len / 2 + 0.3, hw = c.spec.wid / 2 + 0.3;
    if (Math.abs(lf) < hl && Math.abs(ll) < hw) { const s = ll < 0 ? -1 : 1; P.x = c.x + cfx * lf + cfz * hw * s; P.z = c.z + cfz * lf - cfx * hw * s; }   // came down on the hood: rolls off to the side
    body.rotation.x = 0; P.vx = P.vz = 0; P.vy = 0; P.down = 2.2; ej = null;
    return false;
  }
  return true;
}
export function ejecting() { return !!ej; }
export function cancelEject() { if (ej) { ej = null; ctx.cat.userData.body.rotation.x = 0; } }
