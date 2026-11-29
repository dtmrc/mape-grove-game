// Agartha for Maple Grove: Off Leash (2026-11-29, diet: "a portal in the forest to travel to agartha"; then "agartha is
// kind of boring ... less icy than in the photos ... agartha should be an epic adventure").
// A ring of carved stone hides in a clearing in the Hollow Woods (world.js GATE_SPOT). Walk into the swirl and Goobles
// drops into Agartha, the world inside the world, and it is freezing over: the Rime Wyrm has frosted the inner sun.
// THE LONG FROST (quest log), a journey in four legs:
//   1. The Frozen Sea (this room): Elder Ommu at the temple; ring the frost bell and skate the sea for Vril shards
//      (trails, combos, jump for the crown shards) until the Heart of the Sea wakes.
//   2. The Maelstrom (agartha-deep.js): slide down a frozen whirlpool to the Heart of the Deep.
//   3. The Crystal City (agartha-city.js): turn the mirrors to light the city and free its Heart.
//   4. Back at the temple: set the Hearts, and the Rime Wyrm comes up through the ice. Skate after it, jump its frost
//      rings, crack the core in its tail three times. The inner sun burns again.
// Afterwards the Vril Rush (score, medals, cash) and the Maelstrom (best time) stay as replayable runs.
// Also: the seven Vril stones (side quest), the gate home (+z) and the blue north gate to Hyperborea (hyperborea.js).
//
// The lands are code-only rooms in interiors.js (rendered on layer 1 far off the map, built on first visit), so they cost
// nothing while the player is in town. Everything is procedural: geometry and shaders in code (agartha-ice.js).
// Outdoors the gate is 4 draw calls and is hidden when the camera is over 150 m away.
// Wired into game.js by tools/agartha-hooks.mjs. Own save key mg-agartha-v1. Debug: window.__AGARTHA
// (.tp() to the gate, .go() straight in, .back(), .stones() collects all, .reset(), .S, .SV, .state(), .stage(n)).
import * as THREE from 'three';
import { basic } from './gfx.js';
import { colliders, lights, colTop, GATE_SPOT } from './world.js';
import { heightAt, setFloorProvider } from './terrain.js';
import * as INTM from './interiors.js';
import { seed, rr, rnd, TAU, paint, at, box, cyl, mesh, stoneMat, glowMat, spire, cluster, icicle, icicles, pine, polarGround, groundMat, crystalMat, skyMat, membraneMat, dust, halos, makeGate, glow, GATE_R, GATE_Y, MEMB_R } from './agartha-ice.js';
import { DEEP, buildDeep, deepFloor, lane, DEEP_GATE, DEEP_HEART, START_PHI } from './agartha-deep.js';
import { CITY, buildCity, MIRRORS, CITY_OUT, CITY_HEART } from './agartha-city.js';

const KEY = 'mg-agartha-v1';
const ROOM = 'agartha';
const ELDER = 'ELDER OMMU';
const COL = '#9fe8ff';
const R_WALK = 41.5;                       // the cat stays inside this radius (the bowl gets steep past it)
const GATE_Z = 31;                         // the gate home, on the +z axis; the cat arrives just in front of it
const NORTH_Z = -31;                       // the north gate (icy swirl) behind the temple: on to Hyperborea (hyperborea.js)
const SPAWN = { x: 0, z: 27.2, yaw: 0 };   // rooms: yaw 0 faces -z (toward the temple)
const OMMU_AT = { x: -2.6, z: 12.4 };
const BELL_AT = { x: 3.6, z: 12.3 };
const EYE_AT = { x: -28, z: 3 };           // the eye of the Maelstrom, in the ice of the west shore
const STREAM = [-0.62, -0.785];            // the frozen stream runs down from the waterfall along this direction
// the stepped temple in the middle: tiers (half width, top), a stair up the +z face from z 9.5 (ground) to z 0 (top)
const TIERS = [[7, 1], [5, 2], [2.5, 3]];
const STAIR = { hw: 1.25, z0: 9.5, z1: 0, top: 3 };
// the seven Vril stones (room-local x, z; y is found from the ground / temple)
const STONES = [[10.5, -14], [-16, 6.5], [22, 12.5], [-6.5, -25], [28.5, -13], [-26.5, -20.5], [0, -3.9]];
const RUSH_GOAL = 300, MEDALS = [[400, 'BRONZE', 25], [1200, 'SILVER', 50], [2500, 'GOLD', 100]];

/** Ground height in the bowl (room-local): the frozen sea is flat, the snow curves up toward the rim. */
export function bowlH(x, z) { const r = Math.hypot(x, z), t = (r - 30) / 16; return t <= 0 ? 0 : t <= 1 ? 9 * t * t : 9 + (r - 46) * 2; }
/** Height of the walkable surface (ground, temple tiers, stair) at room-local x, z for a cat at height y. */
function templeTop(x, z, y) {
  let best = 0;
  const ax = Math.abs(x), az = Math.abs(z);
  for (const [w, top] of TIERS) if (ax < w && az < w && top <= y + 0.5 && top > best) best = top;
  if (ax < STAIR.hw && z < STAIR.z0 && z > STAIR.z1) { const t = STAIR.top * (STAIR.z0 - z) / (STAIR.z0 - STAIR.z1); if (t <= y + 0.5 && t > best) best = t; }
  return best;
}
function floorLocal(x, z, y) { return Math.max(bowlH(x, z), templeTop(x, z, y)); }
// what is underfoot in the hub (the same shapes as the ground shader): paving grips, the sea and the stream are ice
const ICE = { k: 1.5, drag: 0.22, top: 1.7 }, CHUTE = { k: 0.9, drag: 0.05, top: 1.7, g: 8 }, AIR = { k: 0.5, drag: 0.02, top: 1.7 };
function hubSurf(x, z, y) {
  const r = Math.hypot(x, z);
  if (r < 10.9 || y > 0.6 && r < 11) return null;
  const a = Math.atan2(z, x);
  if (r < 30 + Math.sin(a * 5) + 0.6 * Math.sin(a * 11 + 1.3)) return ICE;
  const along = x * STREAM[0] + z * STREAM[1];
  if (along > 20 && Math.abs(x * STREAM[1] - z * STREAM[0]) + 0.5 * Math.sin(along * 0.6) < 2) return CHUTE;
  return null;
}

// ------------------------------------------------------------------ Elder Ommu ------------------------------------------------------------------
function makeOmmu() {
  const g = new THREE.Group();
  const robe = new THREE.LatheGeometry([[0.001, 0], [0.55, 0], [0.5, 0.25], [0.4, 0.9], [0.34, 1.4], [0.4, 1.85], [0.44, 2.0], [0.2, 2.12], [0.001, 2.14]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  const parts = [paint(robe, 0x2a3a8a, 0)];
  parts.push(paint(at(new THREE.TorusGeometry(0.52, 0.05, 4, 14), 0, 0.12, 0, 0, Math.PI / 2), 0xd8a840));
  parts.push(paint(at(new THREE.TorusGeometry(0.42, 0.04, 4, 14), 0, 1.98, 0, 0, Math.PI / 2), 0xd8a840));
  // a white fur collar against the cold
  parts.push(paint(at(new THREE.TorusGeometry(0.34, 0.13, 5, 12), 0, 2.08, 0, 0, Math.PI / 2), 0xf4f8ff, 0.05));
  // long sleeves hanging forward, hands folded on a staff
  for (const s of [-1, 1]) parts.push(paint(at(cyl(0.1, 0.17, 0.95, 6), s * 0.38, 1.45, 0.12, 0, 0.35, s * 0.18), 0x24327a));
  const skin = 0x6f9ee0;
  for (const s of [-1, 1]) parts.push(paint(at(new THREE.SphereGeometry(0.08, 6, 4), s * 0.27, 1.02, 0.36), skin));
  // the head: tall and narrow, a long skull, a little gold band
  const head = new THREE.SphereGeometry(0.2, 10, 8); head.scale(1, 1.55, 1.05); parts.push(paint(at(head, 0, 2.42, 0.02), skin));
  parts.push(paint(at(new THREE.TorusGeometry(0.19, 0.025, 4, 14), 0, 2.56, 0.02, 0, Math.PI / 2 - 0.12), 0xe8b848));
  parts.push(paint(at(box(0.04, 0.12, 0.04), 0, 2.3, 0.21), 0x4a78c0));   // the nose
  parts.push(paint(at(cyl(0.035, 0.045, 2.7, 6), 0.55, 1.35, 0.3), 0x6a4a2a));   // the staff
  const body = mesh(parts, stoneMat(), 'agartha:ommu'); g.add(body);
  // glowing gold eyes (unlit) and the crystal on the staff
  const glowy = [];
  for (const s of [-1, 1]) glowy.push(paint(at(new THREE.SphereGeometry(0.04, 6, 4).scale(1.4, 0.6, 0.6), s * 0.085, 2.47, 0.2), 0xffe070));
  glowy.push(paint(at(new THREE.OctahedronGeometry(0.16).scale(0.8, 1.6, 0.8), 0.55, 2.95, 0.3), 0x7ff8ff));
  g.add(mesh(glowy, glowMat(), 'agartha:ommu-glow'));
  const halo = glow(0x8ff0ff, 1.1, 0.55); halo.position.set(0.55, 2.95, 0.3); g.add(halo);
  return g;
}

// ------------------------------------------------------------------ the frozen sea and the temple ------------------------------------------------------------------
const WYRM_N = 18, SHARD_N = 18;
function buildLand(api) {
  return () => {
    const root = new THREE.Group();
    const U = api.U;
    seed(12000);
    const ground = polarGround(bowlH, 46, 80, 60, 1.15, groundMat(U, 'HUB', { uStream: { value: new THREE.Vector2(STREAM[0], STREAM[1]) } })); ground.name = 'agartha:ground'; root.add(ground);
    const stoneG = [], glowG = [], cryG = [];
    const SNOW = 0xf2f8ff;
    // ---- the temple: tiers split round the stair strip, steps, snow on every ledge, icicles under them ----
    const cols = [];
    TIERS.forEach(([w, top], i) => {
      const bottom = i ? TIERS[i - 1][1] : 0, h = top - bottom, cy = bottom + h / 2, shade = [0xc4d2e4, 0xb8c8dc, 0xaebfd6][i];
      const zc = STAIR.z0 - (top / STAIR.top) * (STAIR.z0 - STAIR.z1);   // the stair is below this tier's top in front of zc
      const sw = STAIR.hw;
      const parts = [[-w, -sw, -w, w], [sw, w, -w, w], [-sw, sw, -w, Math.min(w, zc)]];
      for (const [x0, x1, z0, z1] of parts) {
        if (x1 - x0 < 0.01 || z1 - z0 < 0.01) continue;
        stoneG.push(paint(at(box(x1 - x0, h, z1 - z0), (x0 + x1) / 2, cy, (z0 + z1) / 2), shade, 0.04));
        cols.push({ cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: top });
      }
      // a lip of snow round each tier, icicles hanging from it
      for (const s of [-1, 1]) {
        stoneG.push(paint(at(box(2 * w + 0.24, 0.16, 0.3), 0, top - 0.04, s * w), SNOW)); stoneG.push(paint(at(box(0.3, 0.16, 2 * w + 0.24), s * w, top - 0.04, 0), SNOW));
        icicles(cryG, s * (w + 0.1), -w, s * (w + 0.1), w, top - 0.1, (w * 1.6) | 0, 0.2, 0.75);
        if (s < 0) icicles(cryG, -w, s * (w + 0.1), w, s * (w + 0.1), top - 0.1, (w * 1.6) | 0, 0.2, 0.75);
        else { icicles(cryG, -w, w + 0.1, -sw - 0.2, w + 0.1, top - 0.1, (w * 0.7) | 0, 0.2, 0.7); icicles(cryG, sw + 0.2, w + 0.1, w, w + 0.1, top - 0.1, (w * 0.7) | 0, 0.2, 0.7); }   // the front: either side of the stair
      }
    });
    { const n = 12; for (let k = 0; k < n; k++) { const z1 = STAIR.z0 - (k / n) * (STAIR.z0 - STAIR.z1), z0 = STAIR.z0 - ((k + 1) / n) * (STAIR.z0 - STAIR.z1), top = ((k + 1) / n) * STAIR.top;
      stoneG.push(paint(at(box(STAIR.hw * 2, top, z1 - z0), 0, top / 2, (z0 + z1) / 2), k % 2 ? 0xd4e0ee : 0xc8d6e6)); } }
    // the cradle of the Vril crystal on the top tier, and four cold lamps on the corners
    stoneG.push(paint(at(cyl(0.9, 1.1, 0.4, 8), 0, 3.2, -1.2), 0xc89a40));
    for (const s of [-1, 1]) for (const t of [-1, 1]) { glowG.push(paint(at(cyl(0.12, 0.12, 0.5, 6), s * 6.6, 1.25, t * 6.6), 0x9fe8ff)); stoneG.push(paint(at(cyl(0.22, 0.26, 0.25, 6), s * 6.6, 1.1, t * 6.6), 0x6f809a)); }
    const circ = [];
    // ---- broken columns standing in the ice round the plaza (a gap for the path): frost, snow caps, icicles ----
    for (let k = 0; k < 10; k++) {
      if (k === 2 || k === 3) continue;
      const a = (k / 10) * TAU + 0.31, x = Math.cos(a) * 15, z = Math.sin(a) * 15, h = rnd(1.8, 4.6);
      stoneG.push(paint(at(cyl(0.48, 0.52, h, 10), x, h / 2, z), 0xd0dcec, 0.05), paint(at(box(1.3, 0.3, 1.3), x, 0.15, z), 0xb0c0d6), paint(at(cyl(0.9, 1.1, 0.14, 8), x, 0.34, z), SNOW));
      if (h > 3.2) { stoneG.push(paint(at(box(1.25, 0.32, 1.25), x, h + 0.16, z, rnd(0, 1)), 0xb8c8dc), paint(at(box(1.35, 0.14, 1.35), x, h + 0.38, z), SNOW)); for (let q = 0; q < 5; q++) { const b = rnd(0, TAU); icicle(cryG, x + Math.cos(b) * 0.6, h + 0.02, z + Math.sin(b) * 0.6, rnd(0.3, 0.9)); } }
      else stoneG.push(paint(at(new THREE.ConeGeometry(0.5, 0.35, 8), x, h + 0.17, z), SNOW));
      circ.push({ x, z, r: 0.75, h });
    }
    // ---- the frost bell (rings in the Vril Rush) ----
    { const { x, z } = BELL_AT;
      for (const s of [-1, 1]) stoneG.push(paint(at(box(0.22, 2.3, 0.22), x + s * 0.7, 1.15, z), 0x6f809a, 0.05));
      stoneG.push(paint(at(box(1.9, 0.22, 0.3), x, 2.36, z), 0x6f809a), paint(at(box(2.0, 0.12, 0.4), x, 2.52, z), SNOW));
      cryG.push(paint(at(cyl(0.16, 0.42, 0.7, 8), x, 1.75, z), 0x5fb0e8, 0.05, 0xe8fbff)); glowG.push(paint(at(new THREE.SphereGeometry(0.1, 6, 4), x, 1.36, z), 0xfff0b0));
      circ.push({ x: x - 0.7, z, r: 0.3, h: 3 }, { x: x + 0.7, z, r: 0.3, h: 3 }); }
    // ---- the eye of the Maelstrom: a ring of ice teeth in the west shore, a swirl inside, a lid of ice until it opens ----
    for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU; spire(cryG, EYE_AT.x + Math.cos(a) * 3.1, 0, EYE_AT.z + Math.sin(a) * 3.1, rnd(1.2, 2.8), 0.4, 0.5, 0x4a34b8, 0xd8ccff); }
    const eye = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28).rotateX(-Math.PI / 2), membraneMat({ uT: U.uT, uR: { value: 2.6 } }, 2)); eye.position.set(EYE_AT.x, 0.06, EYE_AT.z); eye.name = 'agartha:eye'; root.add(eye);
    const lid = new THREE.Mesh(paint(new THREE.CylinderGeometry(2.7, 2.9, 0.3, 9), 0x9fd0f0, 0.08), crystalMat(U)); lid.position.set(EYE_AT.x, 0.12, EYE_AT.z); lid.name = 'agartha:eye-lid'; root.add(lid);
    // ---- the frozen waterfall on the rim, and its cliff ----
    { const [ux, uz] = STREAM, px = -uz, pz = ux, bx = ux * 46.5, bz = uz * 46.5, y0 = bowlH(bx, bz) - 1, ry = Math.atan2(ux, uz);
      for (let k = 0; k < 7; k++) { const o = (k - 3) * 2.6 + rnd(-0.5, 0.5), d = 3.5 + rnd(0, 2), w = rnd(3.5, 5.5), h = 15 + rnd(0, 8) - Math.abs(k - 3) * 1.5; cryG.push(paint(at(box(w, h, rnd(4, 6)), bx + px * o + ux * d, y0 + h / 2 - 1, bz + pz * o + uz * d, ry + rnd(-0.2, 0.2)), [0x3566b0, 0x2c5aa4, 0x4273bc][k % 3], 0.06, 0xa8d4f8)); stoneG.push(paint(at(box(w + 0.3, 0.4, 5), bx + px * o + ux * d, y0 + h - 0.9, bz + pz * o + uz * d, ry), SNOW)); }
      for (let k = 0; k < 9; k++) { const o = (k - 4) * 0.95 + rnd(-0.2, 0.2), h = 15.5 + rnd(-1, 1), r = rnd(0.6, 1.0); cryG.push(paint(at(cyl(r * 0.8, r * 1.25, h, 6), bx + px * o + ux * 0.6, y0 + h / 2, bz + pz * o + uz * 0.6, rnd(0, 1)), 0x3f8ad0, 0.06, 0xe4fbff)); }
      for (let k = 0; k < 16; k++) { const o = rnd(-5, 5); icicle(cryG, bx + px * o + ux * 0.2, y0 + 15.5 - rnd(0, 6), bz + pz * o + uz * 0.2, rnd(1.5, 4), 0.3); }
      for (let k = 0; k < 6; k++) { const o = (k - 2.5) * 1.8; cluster(cryG, bx + px * o - ux * 1.2, y0 + 0.6, bz + pz * o - uz * 1.2, 3, rnd(1.5, 3), 0.7); }
      circ.push({ x: bx, z: bz, r: 6, h: 99 }); }
    // ---- round the shore and up the snow: crystal spires, frozen giant mushrooms, frosted pines, boulders, drifts ----
    const keep = [[EYE_AT.x, EYE_AT.z, 6.5], ...STONES.map(([x, z]) => [x, z, 3.2])], placed = [];
    const free = (x, z, m) => {
      if (Math.abs(x) < 4.5 && Math.abs(z) > 26) return false;                                    // the gates and the path
      const along = x * STREAM[0] + z * STREAM[1]; if (along > 18 && Math.abs(x * STREAM[1] - z * STREAM[0]) < 5.5) return false;   // the stream and the waterfall
      for (const [kx, kz, kr] of keep) if (Math.hypot(x - kx, z - kz) < kr + m) return false;
      for (const [qx, qz, qr] of placed) if (Math.hypot(x - qx, z - qz) < qr + m + 1.2) return false;
      return true;
    };
    for (let k = 0, n = 0; k < 400 && n < 52; k++) {
      const a = rnd(0, TAU), r = rnd(31.8, 41), x = Math.cos(a) * r, z = Math.sin(a) * r, kind = n % 4, m = [1.6, 0.6, 0.9, 0.7][kind];
      if (!free(x, z, m)) continue;
      const y0 = bowlH(x, z); placed.push([x, z, m]); n++;
      if (kind === 0) { cluster(cryG, x, y0, z, 3 + ((rr() * 3) | 0), rnd(3.5, 7), 1.1, rr() < 0.3 ? 0x5a3ac8 : 0x2f78c0, rr() < 0.3 ? 0xe0d4ff : 0xc8f6ff); circ.push({ x, z, r: 1.5, h: y0 + 4 }); }
      else if (kind === 1) {   // a giant mushroom, frozen: frosted cap, icicles round the rim, the gills still glow
        const h = rnd(3.2, 5.5), cr = rnd(1.8, 2.8), lean = rnd(-0.12, 0.12), cx = x - lean * h * 0.5;
        stoneG.push(paint(at(cyl(0.22, 0.38, h, 8), x, y0 + h / 2, z, 0, 0, lean), 0xc8d8ec, 0.05));
        const cap = new THREE.SphereGeometry(cr, 12, 6, 0, TAU, 0, Math.PI * 0.45); cap.scale(1, 0.55, 1);
        stoneG.push(paint(at(cap, cx, y0 + h - 0.1, z), rr() < 0.5 ? 0x6f8fd0 : 0x4aa0b8, 0.06, SNOW));
        const gill = new THREE.CircleGeometry(cr * 0.96, 12); gill.rotateX(Math.PI / 2); glowG.push(paint(at(gill, cx, y0 + h - 0.08, z), 0x9ffff0));
        for (let q = 0; q < 9; q++) { const b = (q / 9) * TAU + rnd(0, 0.5); icicle(cryG, cx + Math.cos(b) * cr * 0.93, y0 + h + 0.05, z + Math.sin(b) * cr * 0.93, rnd(0.4, 1.3), 0.09); }
        circ.push({ x, z, r: 0.5, h: y0 + h });
      } else if (kind === 2) { const h = rnd(3.5, 6.5); pine(stoneG, x, y0, z, h); circ.push({ x, z, r: 0.45, h: y0 + h }); }
      else { const b = new THREE.DodecahedronGeometry(rnd(0.5, 1.1)); b.scale(1, 0.7, 1); stoneG.push(paint(at(b, x, y0 + 0.2, z, rnd(0, 3)), 0x5a6884, 0.1), paint(at(new THREE.SphereGeometry(rnd(0.5, 0.9), 7, 4, 0, TAU, 0, Math.PI / 2).scale(1, 0.45, 1), x, y0 + 0.55, z), SNOW, 0.03)); circ.push({ x, z, r: 0.8, h: y0 + 1 }); }
    }
    // the crown of the rim: giant spires against the sky
    for (let k = 0; k < 38; k++) { const a = (k / 38) * TAU + rnd(-0.05, 0.05), r = rnd(47, 57), x = Math.cos(a) * r, z = Math.sin(a) * r; if (x * STREAM[0] + z * STREAM[1] > 40) continue; const h = rnd(9, 24); spire(cryG, x, bowlH(x, z) - 1, z, h, h * 0.11, 0.18, rr() < 0.25 ? 0x4a34b8 : 0x2a66b8, 0xd8f8ff); }
    root.add(mesh(stoneG, stoneMat(), 'agartha:stone'));
    root.add(mesh(cryG, crystalMat(U), 'agartha:crystal'));
    root.add(mesh(glowG, glowMat(), 'agartha:glow'));
    // the Vril crystal: dark while the frost lasts, burning when the Hearts are set
    const vril = new THREE.Mesh(new THREE.OctahedronGeometry(0.75).scale(0.7, 1.9, 0.7), basic({ color: 0x2a4868 })); vril.position.set(0, 4.75, -1.2); vril.name = 'agartha:vril-crystal'; root.add(vril);
    const vglow = glow(0x8ff8ff, 6, 0.65); vglow.position.copy(vril.position); root.add(vglow);
    // ---- the sky, diamond dust, the gates, Elder Ommu, the Vril stones ----
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), skyMat(U)); sky.name = 'agartha:sky'; sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
    root.add(dust(U));
    const gate = makeGate(U, (x) => bowlH(x, GATE_Z) - bowlH(0, GATE_Z), false, true); gate.position.set(0, bowlH(0, GATE_Z), GATE_Z); root.add(gate);
    { const s = glow(0xffc060, 4.5, 0.5); s.position.set(0, bowlH(0, GATE_Z) + GATE_Y, GATE_Z); root.add(s); }
    circ.push({ x: -GATE_R, z: GATE_Z, r: 0.45, h: 9 }, { x: GATE_R, z: GATE_Z, r: 0.45, h: 9 });
    const north = makeGate(U, (x) => bowlH(x, NORTH_Z) - bowlH(0, NORTH_Z), true, true); north.position.set(0, bowlH(0, NORTH_Z), NORTH_Z); root.add(north);
    { const s = glow(0x9fe8ff, 4.5, 0.5); s.position.set(0, bowlH(0, NORTH_Z) + GATE_Y, NORTH_Z); root.add(s); }
    circ.push({ x: -GATE_R, z: NORTH_Z, r: 0.45, h: 9 }, { x: GATE_R, z: NORTH_Z, r: 0.45, h: 9 });
    const ommu = makeOmmu(); ommu.position.set(OMMU_AT.x, 0, OMMU_AT.z); root.add(ommu);
    circ.push({ x: OMMU_AT.x, z: OMMU_AT.z, r: 0.55, h: 9, ommu: true });
    const stones = new THREE.Group(); root.add(stones);
    const stoneMt = basic({ color: 0x7dffb0 });
    STONES.forEach(([x, z], i) => {
      const y = floorLocal(x, z, 9) + 0.9;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.2).scale(0.8, 1.5, 0.8), stoneMt); m.position.set(x, y, z); m.name = 'agartha:vril';
      const s = glow(0x7dffb0, 1.4, 0.7); m.add(s);
      m.userData = { i, x, z, y };
      stones.add(m);
    });
    // ---- things that only show during a run: Vril shards, the Rime Wyrm, its frost rings ----
    const shardM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.3).scale(0.75, 1.5, 0.75), basic({ color: 0xffffff }), SHARD_N); shardM.name = 'agartha:shards'; shardM.frustumCulled = false; shardM.visible = false; root.add(shardM);
    const hal = halos(U, SHARD_N + 8); root.add(hal);
    const wy = new THREE.Group(); wy.visible = false; root.add(wy);
    { const sg = [paint(new THREE.OctahedronGeometry(1.05).scale(1.0, 0.85, 1.3), 0x1a3f98, 0.08, 0xa8dcff), paint(at(new THREE.ConeGeometry(0.22, 1.1, 4), 0, 0.95, 0, 0, -0.5), 0xd8f8ff)];
      const body = new THREE.InstancedMesh(mesh(sg, null, '').geometry, crystalMat(U), WYRM_N); body.frustumCulled = false; body.name = 'agartha:wyrm'; wy.add(body); wy.userData.body = body;
      const hg = [paint(at(new THREE.ConeGeometry(1.0, 2.8, 5).rotateX(Math.PI / 2), 0, 0, 0.5), 0x244fa8, 0.08, 0xe8fbff), paint(at(box(1.2, 0.3, 1.6), 0, -0.55, 0.6, 0, 0.25), 0x9fd0f0, 0.05)];
      for (const s of [-1, 1]) hg.push(paint(at(new THREE.ConeGeometry(0.2, 1.6, 4), s * 0.55, 0.75, -0.7, 0, -0.9, s * -0.3), 0xf2fbff));
      const head = mesh(hg, crystalMat(U), 'agartha:wyrm-head'); head.matrixAutoUpdate = true; wy.add(head); wy.userData.head = head;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85), basic({ color: 0xff8ad0 })); core.name = 'agartha:wyrm-core'; wy.add(core); wy.userData.core = core; }
    const rings = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 48).rotateX(-Math.PI / 2), basic({ color: 0xcff6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.visible = false; m.name = 'agartha:frost-ring'; root.add(m); return m; });
    const burst = glow(0xfff4d0, 1, 0); burst.visible = false; root.add(burst);
    api.land = { root, sky, gate, ommu, stones, circ, eye, lid, vril, vglow, shardM, hal, wy, rings, burst };
    api.syncStones(); api.syncHub();
    const solid = (x, y, z) => y < floorLocal(x, z, y + 9) + 0.15 && Math.hypot(x, z) < 58;
    const collide = (x, z, r, y) => {
      let hit = false, nx = 0, nz = 0;
      for (const c of circ) {
        if (y >= c.h) continue;
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-6) { x = c.x + dx / d * m; z = c.z + dz / d * m; nx = dx / d; nz = dz / d; hit = true; }
      }
      const d = Math.hypot(x, z);
      if (d > R_WALK) { x *= R_WALK / d; z *= R_WALK / d; nx = -x / R_WALK; nz = -z / R_WALK; hit = true; }
      return hit ? { x, z, nx, nz } : null;
    };
    return {
      group: root, size: [100, 100], cols, name: 'Agartha', bake: false, halos: false,
      spawn: SPAWN, exit: { x: 0, z: -49.5, r: 0.05 },   // the way home is the gate (agartha.js), not an exit ring
      cam: { maxDist: 4.2, height: 40 },
      lights: [{ x: 0, y: 5.5, z: -1.2, c: 0x8ff8ff, i: 0.8 }, { x: 0, y: GATE_Y + 2, z: GATE_Z, c: 0xffc060, i: 0.7 }, { x: OMMU_AT.x + 0.6, y: 3, z: OMMU_AT.z + 0.4, c: 0x8ff0ff, i: 0.5 }, { x: 0, y: GATE_Y + 2 + bowlH(0, NORTH_Z), z: NORTH_Z, c: 0x9fe8ff, i: 0.6 }],
      interact: [api.ommuSpot, api.bellSpot, api.altarSpot],
      collide, solid,
    };
  };
}

// ------------------------------------------------------------------ the module ------------------------------------------------------------------
export function makeAgartha(ctx) {
  const { scene, G, P, camera, quests, say, toast, Sfx } = ctx;
  let SV = {}; try { SV = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { SV = {}; }
  const fresh = (v) => { v.got ||= {}; v.h ||= {}; v.st ||= 0; return v; };
  fresh(SV);
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* private mode */ } };
  const S = { inside: false, armed: true, armedIn: false, armedN: false, armedX: false, t: 0, flash: 0, near: false, talkN: 0, entries: 0, warm: 0 };
  const U = { uT: { value: 0 }, uR: { value: MEMB_R }, uWarm: { value: 0 }, uPx: { value: 480 } };
  const api = { S, SV, U, spot: GATE_SPOT };
  const count = () => STONES.reduce((n, _, i) => n + (SV.got[i] ? 1 : 0), 0);
  const sfx = (name, a) => { try { Sfx[name] && Sfx[name](a); } catch (e) { /* no audio */ } };
  const cur = () => INTM.current();
  const room = () => window.__INT && window.__INT.room;
  const mine = (id) => id === ROOM || id === DEEP || id === CITY;

  // ---------- outdoors: the gate in its clearing ----------
  const A = GATE_SPOT, nx = Math.sin(A.yaw), nz = Math.cos(A.yaw);   // the way the gate faces (its plane is across this)
  const h0 = heightAt(A.x, A.z);
  const gate = makeGate(U, (lx) => heightAt(A.x + Math.cos(A.yaw) * lx, A.z - Math.sin(A.yaw) * lx) - h0);
  const wrap = new THREE.Group(); wrap.position.set(A.x, 0, A.z); wrap.rotation.y = A.yaw + Math.PI / 2;   // ring plane faces along (nx, nz)
  gate.rotation.y = -Math.PI / 2; wrap.add(gate);
  const gGlow = glow(0xffb850, 5, 0.45); gGlow.position.set(0, GATE_Y, 0); wrap.add(gGlow);
  wrap.traverse((o) => { if (o !== wrap) o.userData.noLift = true; });
  scene.add(wrap);
  const side = [Math.cos(A.yaw), -Math.sin(A.yaw)];   // along the ring's plane
  for (const s of [-1, 1]) colliders.push({ cx: A.x + side[0] * s * GATE_R, cz: A.z + side[1] * s * GATE_R, r: 0.5, h: 4, ng: true, nf: true, agartha: true });
  lights.push({ x: A.x, y: GATE_Y + 0.6, z: A.z, c: 0xffb048, i: 0.8, always: true });

  // a flash over the fade (gold for the gates, white for frost), the run HUD and the big centre line (made on first use)
  const veil = document.createElement('div');
  const VEIL = 'position:fixed;inset:0;opacity:0;pointer-events:none;z-index:46;display:flex;align-items:center;justify-content:center;font:bold 40px monospace;letter-spacing:10px;';
  const GOLD = 'background:radial-gradient(circle,#fff6d8 0%,#ffc860 45%,#c06a10 100%);color:#5a3000;text-shadow:0 0 12px #fff2c0', WHITE = 'background:radial-gradient(circle,#ffffff 0%,#dff4ff 50%,#8fc8f0 100%);color:#1a4a7a;text-shadow:0 0 12px #fff';
  veil.style.cssText = VEIL + GOLD;
  document.body.appendChild(veil);
  let hudEl = null, bigEl = null, hudTxt = '', bigT = 0;
  function hudInit() {
    if (hudEl) return;
    const host = document.getElementById('hud') || document.body;
    hudEl = document.createElement('div'); hudEl.id = 'aghud';
    hudEl.style.cssText = 'position:absolute;top:8px;left:50%;transform:translateX(-50%);padding:4px 14px;font-size:26px;line-height:1.05;text-align:center;white-space:nowrap;color:#e8faff;background:rgba(10,30,60,0.62);border:2px solid #7fd0ff;display:none;pointer-events:none;z-index:5';
    bigEl = document.createElement('div'); bigEl.id = 'agbig';
    bigEl.style.cssText = 'position:absolute;top:24%;left:0;right:0;text-align:center;font-size:clamp(34px,8vw,64px);color:#e8faff;text-shadow:3px 3px 0 #0a2a50,0 0 18px #7fd0ff;letter-spacing:2px;opacity:0;transition:opacity 0.25s;pointer-events:none;z-index:5';
    const st = document.createElement('style');   // phones: smaller, and under the top row when the screen is upright
    st.textContent = 'body.touch #aghud{font-size:20px!important;top:calc(var(--sa-t,0px) + 6px)!important}@media (orientation:portrait){body.touch #aghud{top:calc(var(--sa-t,0px) + 150px)!important}}';
    document.head.appendChild(st);
    host.appendChild(hudEl); host.appendChild(bigEl);
  }
  const hud = (html) => { if (html === hudTxt) return; hudTxt = html; if (!html && !hudEl) return; hudInit(); hudEl.innerHTML = html; hudEl.style.display = html ? 'block' : 'none'; };
  const big = (text, secs = 2) => { hudInit(); bigEl.textContent = text; bigEl.style.opacity = '1'; bigT = secs; };
  api.hudText = () => hudTxt;
  function chime(upward, base = 220) {
    try {
      const au = Sfx.audio && Sfx.audio(); if (!au) return;
      const { ctx: ac, master } = au, t = ac.currentTime;
      for (const [f0, d] of [[1, 0], [1.26, 0.08], [1.5, 0.16], [2, 0.24]]) {
        const f = f0 * base, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(upward ? f : f * 2, t + d); o.frequency.exponentialRampToValueAtTime(upward ? f * 2 : f, t + d + 1.4);
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.06, t + d + 0.2); g.gain.exponentialRampToValueAtTime(0.0005, t + d + 1.8);
        o.connect(g); g.connect(master); o.start(t + d); o.stop(t + d + 1.9);
      }
    } catch (e) { /* no audio */ }
  }
  function travel(inward, word, white) {
    veil.style.cssText = VEIL + (white ? WHITE : GOLD);
    S.flash = 1.6; veil.textContent = word || (inward && !SV.seen ? 'AGARTHA' : ''); chime(inward);
  }
  api.homeTo = () => ({ x: A.x + nx * 2.8, z: A.z + nz * 2.8, yaw: Math.atan2(nx, nz) });
  api.go = () => {
    if (cur() === ROOM) return true;
    S.armed = false;
    travel(true);
    return INTM.enter(ROOM, { returnTo: api.homeTo() });
  };
  api.back = () => { if (!mine(cur())) return false; travel(false); return INTM.exit(); };
  // back from Hyperborea: arrive in front of the north gate, facing the temple; leaving by the forest gate still goes home
  api.fromNorth = () => { travel(false); return INTM.enter(ROOM, { spawn: { x: 0, z: NORTH_Z + 3.5, yaw: Math.PI }, returnTo: api.homeTo() }); };
  api.NORTH_Z = NORTH_Z;
  api.toDeep = () => { travel(true, SV.deepSeen ? '' : 'THE MAELSTROM', true); return INTM.enter(DEEP, { returnTo: api.homeTo() }); };
  api.toCity = () => { travel(true, SV.citySeen ? '' : 'THE CRYSTAL CITY', true); return INTM.enter(CITY, { returnTo: api.homeTo() }); };
  api.toTemple = () => { travel(false, '', false); return INTM.enter(ROOM, { spawn: { x: 5.2, z: 13.6, yaw: 0 }, returnTo: api.homeTo() }); };

  // ---------- the rooms ----------
  INTM.registerRoom(ROOM, { name: 'Agartha', build: buildLand(api) });
  INTM.registerRoom(DEEP, { name: 'The Maelstrom', build: buildDeep(api) });
  INTM.registerRoom(CITY, { name: 'The Crystal City', build: buildCity(api) });
  const ROOMS = {
    [ROOM]: { floor: floorLocal, surf: hubSurf },
    [DEEP]: { floor: deepFloor, surf: deepSurf },
    [CITY]: { floor: () => 0, surf: () => null },
  };
  api.syncStones = () => { if (!api.land) return; for (const m of api.land.stones.children) m.visible = !SV.got[m.userData.i]; };
  /** Show the hub as the story stands: the eye open or under its lid, the Vril crystal dark or burning, the sun. */
  api.syncHub = () => {
    const L = api.land; if (!L) return;
    const open = SV.st >= 2 && !RU.on && !B.on;
    L.lid.visible = !open; L.eye.visible = open;
    const lit = SV.st >= 5 || B.on;
    L.vril.material.color.set(lit ? 0x9ffcff : 0x2a4868); L.vglow.visible = lit;
    S.warm = SV.st >= 5 ? 1 : 0;
    const hs = [[SV.h.sea, 0x7dffd0], [SV.h.deep, 0x8fd0ff], [SV.h.city, 0xc8a8ff]];
    hs.forEach(([on, c], i) => { if (lit && on) L.hal.set(SHARD_N + i, Math.cos(i * 2.1) * 1.3, 4.3, -1.2 + Math.sin(i * 2.1) * 1.3, 1.6, c); else L.hal.hide(SHARD_N + i); });
  };

  // ---------- Elder Ommu ----------
  const LINES = {
    intro: [
      [ELDER, 'A visitor. From the crust! Wipe your paws. Not that it matters. Look at the place.'],
      [ELDER, 'Welcome to Agartha, the world inside the world. Last week this was a meadow. Then the Rime Wyrm coiled round the inner sun and frosted it over like a window.'],
      [ELDER, 'I am Ommu, Keeper of the Vril. The temple crystal has gone dark. Only the three Hearts of Agartha can light it again, and the Wyrm scattered them.'],
      [ELDER, 'The Heart of the Sea sleeps under this ice. Ring the frost bell beside me and skate. Gather Vril shards, quickly, one after another. Enough of them and the Heart will wake.'],
      [ELDER, 'The other two lie deeper: down the Maelstrom, and in the Crystal City below it. One thing at a time. You are a cat. I am told you land on your feet.'],
      [ELDER, 'Oh, and my seven Vril stones are still missing. They glow green. And the blue gate behind the temple leads north to Hyperborea, if you would rather be smiled at.'],
    ],
    st: {
      1: [[ELDER, `Ring the frost bell and skate for shards. ${RUSH_GOAL} points wakes the Heart of the Sea. Chain them quickly: the Vril likes momentum.`]],
      2: [[ELDER, 'The Heart of the Sea! And look, the eye of the Maelstrom has opened in the west ice. It is a whirlpool that froze in mid-spin. Jump in. Steer. Try not to scream, it echoes.']],
      3: [[ELDER, 'The Heart of the Deep, and you kept all your legs. The Crystal City is past the violet gate at the bottom of the Maelstrom. My people are down there. Standing very still.']],
      4: [[ELDER, 'All three Hearts! Up the stair with you. Set them round the crystal. The Wyrm will not like it. I will be right here. Behind this staff.']],
    },
    done: [
      [ELDER, 'All seven Vril stones! You have done more for Agartha than anyone since that hollow earth society in 1871, and they mostly brought hats.'],
      [ELDER, 'Here. Surface money, as promised. We find it in holes.'],
    ],
    won: [
      [ELDER, 'You cracked the Rime Wyrm. A cat! Twelve thousand years of prophecy and nobody guessed cat.'],
      [ELDER, 'The inner sun burns again. The ice can stay. Between us, it is prettier. And the skating is good for my knees.'],
      [ELDER, 'Take this. Surface money, all we have dug up. And ring the bell whenever you like: the Vril Rush is yours to beat, and the Maelstrom is still down there.'],
    ],
    after: [
      [[ELDER, 'Come back any time, small one. Bring snacks. All we have down here is frozen mushrooms.']],
      [[ELDER, 'The city folk have thawed. They want to know who turned their mirrors. I said a cat. They are still laughing.']],
      [[ELDER, 'Shamballa? The next cavern over. Overpriced. The parking is a nightmare.']],
      [[ELDER, 'The faceless man in your woods? Not one of ours. We assumed he was one of yours.']],
    ],
    thaw: [[ELDER, 'There. Thawed. You were a very dignified ice sculpture. The Wyrm has gone back under. Set the Hearts again when your whiskers work.']],
  };
  function talk() {
    if (G.dialog || RU.on || B.on) return;
    const n = count();
    if (!SV.met) { SV.met = 1; SV.st = 1; store(); say(LINES.intro, () => { quests && quests.track && quests.track('frost'); toast('New quest: The Long Frost', 3); sfx('jingle'); }); return; }
    if (n >= STONES.length && !SV.done) { say(LINES.done, () => { SV.done = 1; store(); ctx.addCash && ctx.addCash(150); sfx('jingle'); toast('+$150 from Elder Ommu', 3); }); return; }
    if (SV.st === 5) { say(LINES.won, () => { SV.st = 6; store(); ctx.addCash && ctx.addCash(500); sfx('jingle'); toast('+$500 from Elder Ommu. The Long Frost is over.', 4); }); return; }
    const lines = SV.st >= 6 ? LINES.after[S.talkN++ % LINES.after.length] : LINES.st[SV.st] || LINES.st[1];
    say(SV.done ? lines : [...lines, [ELDER, `Vril stones returned: ${n} of ${STONES.length}. They glow green. They are not subtle.`]]);
  }
  api.ommuSpot = { id: 'ommu', x: OMMU_AT.x, z: OMMU_AT.z + 1.2, r: 2.2, label: 'Talk to Elder Ommu', onUse: talk };
  api.bellSpot = { id: 'bell', x: BELL_AT.x, z: BELL_AT.z + 0.9, r: 1.6, label: 'Ring the frost bell (Vril Rush)', onUse: () => rushStart() };
  api.altarSpot = { id: 'altar', x: 0, z: 0.6, r: 1.7, label: 'The Vril crystal', onUse: () => altar() };
  INTM.on('interact', (id, spot) => { if (id === ROOM && spot === 'ommu') { talk(); return true; } return false; });

  function grab(i) {
    if (SV.got[i]) return;
    SV.got[i] = 1; store(); api.syncStones(); sfx('pickup');
    const n = count();
    toast(n >= STONES.length ? `Vril stone ${n}/${STONES.length}. That's all of them. Back to Elder Ommu.` : `Vril stone ${n}/${STONES.length}`, 2.5);
  }

  // ---------- skating: momentum on ice (applied on top of the game's own walking, which sets P.vx / P.vz from the stick) ----------
  const K = { vx: 0, vz: 0, on: false, chill: 0, top: 1.7 };
  api.K = K;
  function skate(dt, R, def) {
    const o = R.origin, grounded = P.y <= (P.fl || 0) + 0.06;
    let s = grounded ? def.surf(P.x - o.x, P.z - o.z, P.y) : (K.on ? AIR : null);
    if (grounded) { K.on = !!s; if (s) K.top = s.top; }
    if (K.chill > 0) K.chill -= dt;
    if (!s) { K.vx = P.vx; K.vz = P.vz; return; }
    const top = (s === AIR ? K.top : s.top) * (K.chill > 0 ? 0.45 : 1), has = Math.hypot(P.vx, P.vz) > 0.6, f = Math.min(1, (has ? s.k : s.drag) * dt);
    if (s.ux !== undefined) {   // a lane that pulls downhill: the stick steers across it, forward pushes, back brakes
      const al = K.vx * s.ux + K.vz * s.uz, ia = P.vx * s.ux + P.vz * s.uz, want = (ia < -1 ? 5 : ia > 1 ? 15.5 : 12.5) * (K.chill > 0 ? 0.6 : 1);
      const al2 = al + Math.sign(want - al) * Math.min(Math.abs(want - al), (want < al ? 9 : 6.5) * dt), f2 = Math.min(1, 4 * dt);
      const kx = K.vx - al * s.ux, kz = K.vz - al * s.uz;
      K.vx = al2 * s.ux + kx + ((P.vx - ia * s.ux) * 1.5 - kx) * f2; K.vz = al2 * s.uz + kz + ((P.vz - ia * s.uz) * 1.5 - kz) * f2;
    } else { K.vx += (P.vx * top - K.vx) * f; K.vz += (P.vz * top - K.vz) * f; }
    if (s.g) { const x = P.x - o.x, z = P.z - o.z; K.vx -= (def.floor(x + 0.4, z, P.y) - def.floor(x - 0.4, z, P.y)) / 0.8 * s.g * dt; K.vz -= (def.floor(x, z + 0.4, P.y) - def.floor(x, z - 0.4, P.y)) / 0.8 * s.g * dt; }
    const sp = Math.hypot(K.vx, K.vz); if (sp > 17) { K.vx *= 17 / sp; K.vz *= 17 / sp; }
    P.x += (K.vx - P.vx) * dt; P.z += (K.vz - P.vz) * dt;
    const q = window.__INT.collide(P.x, P.z, 0.22, P.y);
    if (q.hit) { P.x = q.x; P.z = q.z; const vn = K.vx * q.nx + K.vz * q.nz; if (vn < 0) { K.vx -= 1.35 * vn * q.nx; K.vz -= 1.35 * vn * q.nz; if (vn < -6) sfx('blip', 140); } if (s.ux !== undefined) { const d = 1 - 0.8 * dt; K.vx *= d; K.vz *= d; } }
    const fl = def.floor(P.x - o.x, P.z - o.z, P.y); P.fl = fl;
    if (P.y < fl || (grounded && P.y - fl < 0.6 && P.vy <= 0)) { P.y = fl; if (ctx.cat) ctx.cat.userData.air = false; }
    // gliding with the stick let go: the cat turns to face the way he slides
    if (!has && sp > 3) { let d = Math.atan2(K.vx, K.vz) - P.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); P.yaw += d * Math.min(1, dt * 5); }
  }
  // the Maelstrom's lane: ice that pulls downhill, past the start line; the Deep at the bottom is plain ice
  const LANE = { k: 1.3, drag: 0.08, top: 1.6, ux: 0, uz: 1 };
  function deepSurf(x, z) {
    const q = lane(x, z);
    if (q.n < 0 || q.phi < START_PHI) return null;
    if (q.phi >= TAU * 3) return ICE;
    const r = Math.max(1, q.r), tx = -z / r * r - x / r * 1.75, tz = x / r * r - z / r * 1.75, tl = Math.hypot(tx, tz), ux = tx / tl, uz = tz / tl;
    LANE.ux = ux; LANE.uz = uz;
    return LANE;
  }

  // ---------- the Vril Rush: skate the frozen sea for shards ----------
  const RU = { on: false, cd: 0, t: 0, score: 0, chain: 0, chainT: 0, trails: [], seed: 1, got: 0, best: 0 };
  api.RU = RU;
  const rrand = () => ((RU.seed = (RU.seed * 16807) % 2147483647) / 2147483647);
  const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), YA = new THREE.Vector3(0, 1, 0), C3 = new THREE.Color();
  const mult = () => Math.min(8, 1 + Math.floor(RU.chain / 4));
  function newTrail(slot) {
    for (let tries = 0; tries < 30; tries++) {
      const a0 = rrand() * TAU, r0 = 18.5 + rrand() * 8, dir = rrand() < 0.5 ? -1 : 1, pts = [];
      let ok = true;
      for (let i = 0; i < 6; i++) { const a = a0 + dir * i * 3.3 / r0, r = r0 + 1.4 * Math.sin(i * 1.1), x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.hypot(x - EYE_AT.x, z - EYE_AT.z) < 5) ok = false; pts.push({ x, z, y: i === 5 ? 1.9 : 0.8, crown: i === 5, on: true }); }
      if (!ok || RU.trails.some((t, j) => j !== slot && t && Math.hypot(t.pts[0].x - pts[0].x, t.pts[0].z - pts[0].z) < 9)) continue;
      RU.trails[slot] = { pts, left: 6 }; return;
    }
  }
  function rushStart() {
    if (RU.on || B.on || G.dialog) return false;
    if (!SV.met) { toast('A bell of ice. Elder Ommu is watching you. Talk to him first.', 3); return false; }
    RU.on = true; RU.cd = 3; RU.t = 60; RU.score = 0; RU.chain = 0; RU.chainT = 0; RU.got = 0; RU.trails = [];
    RU.seed = 1000 + 37 * (SV.runs || 0);
    for (let i = 0; i < 3; i++) newTrail(i);
    api.land.shardM.visible = true; api.syncHub();
    sfx('jingle'); chime(true, 440); big('3', 0.9);
    return true;
  }
  api.rushStart = rushStart;
  function rushEnd(cancel) {
    if (!RU.on) return;
    RU.on = false; const L = api.land;
    if (L) { L.shardM.visible = false; for (let i = 0; i < SHARD_N; i++) L.hal.hide(i); }
    hud(''); api.syncHub();
    if (cancel) return;
    const sc = RU.score; SV.runs = (SV.runs || 0) + 1;
    let cash = Math.min(120, Math.round(sc / 25)), note = '';
    for (let i = 0; i < MEDALS.length; i++) if (sc >= MEDALS[i][0] && (SV.medal || 0) < i + 1) { SV.medal = i + 1; cash += MEDALS[i][2]; note = ` ${MEDALS[i][1]} MEDAL!`; }
    const rec = sc > (SV.best || 0); if (rec) SV.best = sc;
    if (SV.st === 1 && sc >= RUSH_GOAL) { SV.st = 2; SV.h.sea = 1; note += ' The Heart of the Sea wakes!'; big('HEART OF THE SEA', 3.5); chime(true, 330); setTimeout(() => toast('The eye of the Maelstrom opens in the west ice. Talk to Elder Ommu.', 5), 3600); }
    else big(rec ? 'NEW BEST ' + sc : 'TIME! ' + sc, 3);
    store(); api.syncHub();
    if (cash) ctx.addCash && ctx.addCash(cash);
    toast(`Vril Rush: ${sc} points${rec ? ' (new best)' : `, best ${SV.best}`}.${note}${cash ? ` +$${cash}` : ''}${SV.st === 1 ? ` Need ${RUSH_GOAL} to wake the Heart.` : ''}`, 5);
    sfx('jingle');
  }
  function rushTick(dt, lx, lz) {
    const L = api.land;
    if (RU.cd > 0) { const b = Math.ceil(RU.cd); RU.cd -= dt; const a = Math.ceil(RU.cd); if (a !== b) { big(a > 0 ? String(a) : 'SKATE!', 0.9); sfx('blip', a > 0 ? 440 : 880); } }
    else {
      RU.t -= dt; if (RU.chainT > 0 && (RU.chainT -= dt) <= 0) RU.chain = 0;
      for (let s = 0; s < 3; s++) {
        const tr = RU.trails[s]; if (!tr) continue;
        for (const p of tr.pts) {
          if (!p.on || Math.hypot(lx - p.x, lz - p.z) > 1.4 || Math.abs(P.y + 0.4 - p.y) > 1.05) continue;
          p.on = false; tr.left--; RU.chain++; RU.chainT = 4.5; RU.got++;
          RU.score += (p.crown ? 30 : 10) * mult(); sfx('blip', 520 + Math.min(12, RU.chain) * 45);
          if (!tr.left) { RU.score += 50 * mult(); RU.t += 3; big('TRAIL! +3s', 0.8); sfx('pickup'); newTrail(s); }
        }
      }
      if (RU.t <= 0) { rushEnd(false); return; }
    }
    // draw: shards spin and bob, crowns are gold and float higher
    let i = 0;
    for (let s = 0; s < 3; s++) for (const p of (RU.trails[s] ? RU.trails[s].pts : [])) {
      const k = p.on ? 1 : 0, y = p.y + Math.sin(S.t * 3 + i) * 0.1;
      M4.compose(V3.set(p.x, y, p.z), Q4.setFromAxisAngle(YA, S.t * 2 + i), S3.setScalar(k * (p.crown ? 1.35 : 1))); L.shardM.setMatrixAt(i, M4);
      L.shardM.setColorAt(i, C3.set(p.crown ? 0xffd870 : 0x8fffe0));
      if (k) L.hal.set(i, p.x, y, p.z, p.crown ? 2.6 : 1.9, p.crown ? 0xffc850 : 0x58ffd0); else L.hal.hide(i);
      i++;
    }
    L.shardM.count = i; L.shardM.instanceMatrix.needsUpdate = true; if (L.shardM.instanceColor) L.shardM.instanceColor.needsUpdate = true;
    const tt = Math.max(0, Math.ceil(RU.t)), bar = RU.chainT > 0 ? '&#9646;'.repeat(Math.ceil(RU.chainT / 1.5)) : '';
    hud(`VRIL RUSH &nbsp;${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')} &nbsp;<b style="color:#8fffe0">${RU.score}</b> &nbsp;<span style="color:#ffd870">x${mult()} ${bar}</span>${SV.st === 1 ? `<br><small>goal ${RUSH_GOAL}</small>` : SV.best ? `<br><small>best ${SV.best}</small>` : ''}`);
  }

  // ---------- the Rime Wyrm ----------
  const B = { on: false, s: 0, hits: 0, warm: 5, inv: 0, dive: 0, depth: -5, ringT: 3, rings: [{ on: false, x: 0, z: 0, r: 0 }, { on: false, x: 0, z: 0, r: 0 }], t: 0, dying: 0, seg: [] };
  api.B = B;
  const wpos = (s, out) => { const a = s / 22, r = 22 + 3.2 * Math.sin(s * 0.19); out.x = Math.cos(a) * r; out.z = Math.sin(a) * r; out.y = 0.85 + 0.6 * Math.sin(s * 0.45); return out; };
  for (let i = 0; i < WYRM_N + 2; i++) B.seg.push({ x: 0, y: 0, z: 0 });
  const segS = (i) => B.s - 1.5 - i * 0.95;   // i = WYRM_N is the core
  function altar() {
    if (G.dialog || B.on || RU.on) return;
    if (SV.st >= 5) { toast('The Vril crystal burns. The temple hums. Somewhere far above, an inner sun is very pleased.', 4); return; }
    if (SV.st < 4) { const n = (SV.h.sea ? 1 : 0) + (SV.h.deep ? 1 : 0) + (SV.h.city ? 1 : 0); toast(`The Vril crystal is dark and cold. Three empty hollows round it: the Hearts go here (${n}/3).`, 4); return; }
    say([['GOOBLES', '(You set the three Hearts round the crystal. It starts to glow. The ice of the sea starts to groan.)'], [ELDER, 'IT IS COMING UP! Skate after it! Crack the pink core in its tail! And JUMP the frost rings!']], bossStart);
  }
  function bossStart() {
    B.on = true; B.hits = 0; B.warm = 5; B.inv = 2; B.dive = 2.2; B.depth = -5; B.ringT = 5; B.t = 0; B.dying = 0; for (const r of B.rings) r.on = false;
    B.s = (Math.atan2(P.z - room().origin.z, P.x - room().origin.x) + Math.PI) * 22;   // it comes up on the far side of the sea
    api.land.wy.visible = true; api.land.wy.userData.body.scale.setScalar(1); api.syncHub();
    big('THE RIME WYRM', 3); chime(false, 110); sfx('hurt');
  }
  api.bossStart = () => { if (cur() === ROOM && !B.on) bossStart(); };
  function bossEnd(how) {   // 'win' | 'fail' | 'cancel'
    B.on = false; const L = api.land;
    if (L) { L.wy.visible = false; for (const m of L.rings) m.visible = false; for (let i = 3; i < 8; i++) L.hal.hide(SHARD_N + i); L.burst.visible = false; }
    hud('');
    if (how === 'win') {
      SV.st = 5; SV.wyrm = (SV.wyrm || 0) + 1; store();
      travel(true, 'THE INNER SUN BURNS AGAIN', true); chime(true, 330); sfx('jingle');
      setTimeout(() => toast('The Rime Wyrm is broken. Talk to Elder Ommu.', 5), 2500);
    } else if (how === 'fail') {
      travel(false, 'FROZEN SOLID', true);
      const o = room().origin; P.x = o.x + OMMU_AT.x + 1.6; P.z = o.z + OMMU_AT.z + 2.2; P.y = 0; P.vy = 0; K.vx = K.vz = 0; K.chill = 0;
      setTimeout(() => { if (cur() === ROOM && !G.dialog) say(LINES.thaw); }, 900);
    }
    api.syncHub();
  }
  function hurt(lx, lz, fx, fz) {
    if (B.inv > 0) return;
    B.warm--; B.inv = 1.6; K.chill = 1.6; sfx('hurt');
    const dx = lx - fx, dz = lz - fz, d = Math.hypot(dx, dz) || 1; K.vx = dx / d * 7; K.vz = dz / d * 7; K.on = true; P.vy = 3.6; P.y += 0.05;
    veil.style.cssText = VEIL + WHITE; veil.textContent = ''; S.flash = 0.35;
    if (B.warm <= 0) bossEnd('fail');
  }
  function bossTick(dt, lx, lz) {
    const L = api.land, W = L.wy.userData;
    B.t += dt; if (B.inv > 0) B.inv -= dt;
    if (B.dying > 0) {   // cracked three times: it rears up over the temple and bursts
      B.dying -= dt; const k = 1 - B.dying / 3.2;
      B.s += dt * 16; B.depth = k * 9;
      L.burst.visible = true; L.burst.position.set(0, 9, 0); L.burst.scale.setScalar(4 + k * 60); L.burst.material.opacity = 0.25 + 0.6 * k;
      if (B.dying <= 0) { bossEnd('win'); return; }
    } else {
      const v = [7, 8.2, 9.4][Math.min(2, B.hits)];
      B.s += v * dt;
      if (B.dive > 0) { B.dive -= dt; B.depth += ((B.dive > 1 ? -5 : 0) - B.depth) * Math.min(1, dt * 3); if (B.dive > 1) B.s += 22 * dt; } else B.depth += (0 - B.depth) * Math.min(1, dt * 3);
      // frost rings roll out from its head across the ice: jump them
      if ((B.ringT -= dt) <= 0 && B.depth > -1) { B.ringT = [5, 4, 3.2][Math.min(2, B.hits)]; const r = B.rings.find((q) => !q.on); if (r) { wpos(B.s, V3); r.on = true; r.x = V3.x; r.z = V3.z; r.r = 1.5; sfx('swing'); } }
    }
    const grounded = P.y - (P.fl || 0) < 0.5, up = B.depth > -1.6 && !(B.dying > 0);
    for (let i = 0; i <= WYRM_N; i++) {
      const p = wpos(segS(i), B.seg[i]); p.y += B.depth * (B.dying > 0 ? 1 + i * 0.12 : 1);
      if (i < WYRM_N) {
        const q = wpos(segS(i) + 0.4, V3), sc = (1 - i * 0.028) * (B.dying > 0 ? Math.max(0.05, B.dying / 3.2) : 1);
        M4.compose(S3.set(p.x, p.y, p.z), Q4.setFromAxisAngle(YA, Math.atan2(q.x - p.x, q.z - p.z)), V3.setScalar(sc)); W.body.setMatrixAt(i, M4);
        if (up && i < WYRM_N - 2 && P.y < 2.4 && Math.hypot(lx - p.x, lz - p.z) < 1.3) hurt(lx, lz, p.x, p.z);
      }
    }
    W.body.instanceMatrix.needsUpdate = true;
    const hp = wpos(B.s, B.seg[WYRM_N + 1]), hq = wpos(B.s + 0.5, V3); hp.y += B.depth + 0.25;
    W.head.position.set(hp.x, hp.y, hp.z); W.head.rotation.y = Math.atan2(hq.x - hp.x, hq.z - hp.z); W.head.visible = !(B.dying > 0);
    if (up && P.y < 2.6 && Math.hypot(lx - hp.x, lz - hp.z) < 1.7) hurt(lx, lz, hp.x, hp.z);
    const c = B.seg[WYRM_N]; W.core.position.set(c.x, c.y + 0.5, c.z); W.core.rotation.y = B.t * 3; W.core.scale.setScalar(1 + 0.15 * Math.sin(B.t * 8)); W.core.visible = !(B.dying > 0);
    L.hal.set(SHARD_N + 3, c.x, c.y + 0.5, c.z, W.core.visible ? 5 : 0, 0xff6ac0);
    L.hal.set(SHARD_N + 4, hp.x, hp.y + 0.4, hp.z, W.head.visible ? 2.2 : 0, 0xff4a90);
    if (up && B.dive <= 0 && Math.hypot(lx - c.x, lz - c.z) < 1.9 && P.y < 3) {   // the cat hits the core
      B.hits++; B.inv = 1.2; sfx('pickup'); chime(true, 220 * B.hits); big(B.hits >= 3 ? 'SHATTERED!' : `CRACK! ${B.hits}/3`, 1.6);
      if (B.hits >= 3) { B.dying = 3.2; for (const r of B.rings) r.on = false; } else { B.dive = 3.4; B.ringT = 4; }
    }
    B.rings.forEach((r, i) => {
      const m = L.rings[i];
      if (r.on) { r.r += 9 * dt; if (r.r > 26) r.on = false; else if (grounded && Math.abs(Math.hypot(lx - r.x, lz - r.z) - r.r) < 0.5 && Math.hypot(lx, lz) > 10.5) hurt(lx, lz, r.x, r.z); }
      m.visible = r.on; if (r.on) { m.position.set(r.x, 0.25, r.z); m.scale.set(r.r, 1, r.r); m.material.opacity = 0.9 * Math.min(1, (26 - r.r) / 6); }
    });
    if (B.on) hud(`RIME WYRM <span style="color:#ff8ad0">${'&#9670;'.repeat(3 - B.hits)}${'&#9671;'.repeat(B.hits)}</span> &nbsp; WARMTH <span style="color:#ffd870">${'&#9829;'.repeat(Math.max(0, B.warm))}</span><span style="opacity:.35">${'&#9829;'.repeat(5 - Math.max(0, B.warm))}</span>`);
  }

  // ---------- per room, per frame ----------
  function hubTick(dt, R, lx, lz) {
    const L = api.land; if (!L) return;
    // Elder Ommu sways a little and turns to watch the cat when he is close
    const o = L.ommu, dx = lx - OMMU_AT.x, dz = lz - OMMU_AT.z, d = Math.hypot(dx, dz);
    const want = d < 9 ? Math.atan2(dx, dz) : 0.25;
    let dy = want - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * 0.06;
    o.position.y = Math.sin(S.t * 0.8) * 0.03;
    L.vril.rotation.y = S.t * 0.6;
    // Vril stones bob and spin; walking into one picks it up
    for (const m of L.stones.children) {
      if (!m.visible) continue;
      const u = m.userData; m.position.y = u.y + Math.sin(S.t * 2 + u.i) * 0.12; m.rotation.y = S.t * 1.5 + u.i;
      if (Math.hypot(lx - u.x, lz - u.z) < 0.95 && Math.abs(P.y + 0.4 - u.y) < 1.4) grab(u.i);
    }
    if (RU.on) rushTick(dt, lx, lz);
    if (B.on) bossTick(dt, lx, lz);
    if (INTM.current() !== ROOM || window.__INT.state.fading) return;
    // the gate home: walk into the swirl
    const gd = Math.hypot(lx, lz - SPAWN.z);
    if (!S.armedIn && gd > 1.0) S.armedIn = true;
    if (S.armedIn && !G.dialog && Math.abs(lz - GATE_Z) < 0.45 && Math.abs(lx) < 1.35) { S.armedIn = false; api.back(); }
    // the north gate: on to Hyperborea (hyperborea.js sets api.toNorth)
    if (!S.armedN && Math.hypot(lx, lz - NORTH_Z) > 3) S.armedN = true;
    if (S.armedN && !G.dialog && api.toNorth && Math.abs(lz - NORTH_Z) < 0.45 && Math.abs(lx) < 1.35) { S.armedN = false; api.toNorth(); }
    // the eye of the Maelstrom: step in and drop
    const ed = Math.hypot(lx - EYE_AT.x, lz - EYE_AT.z);
    if (ed < 2.2 && P.y < 0.5 && SV.st >= 2 && !RU.on && !B.on && !G.dialog) api.toDeep();
    else if (ed < 3 && SV.st < 2 && !S.eyeTold) { S.eyeTold = true; toast('A whirl of dark light under a lid of ice. It will not open yet.', 3); }
  }
  const DS = { run: false, t: 0, got: [], n: 0, done: false };
  api.DS = DS;
  function deepTick(dt, R, lx, lz) {
    const D = api.deep; if (!D) return;
    const q = lane(lx, lz), prog = q.n < 0 ? 0 : q.phi;
    if (!DS.run && !DS.done && prog > START_PHI && prog < 2) { DS.run = true; DS.t = 0; big('SLIDE!', 1); sfx('blip', 880); }
    if (DS.run) {
      DS.t += dt;
      // the camera swings round behind the cat as the lane curves
      const sp = Math.hypot(K.vx, K.vz);
      if (sp > 4 && ctx.camTurn) { let d = Math.atan2(K.vx, K.vz) + Math.PI - ctx.camTurn(0); d = Math.atan2(Math.sin(d), Math.cos(d)); ctx.camTurn(d * Math.min(1, dt * 3.5)); }
      D.SHARDS.forEach((p, i) => { if (!DS.got[i] && Math.hypot(lx - p.x, lz - p.z) < 1.5 && Math.abs(P.y + 0.4 - p.y) < 1.6) { DS.got[i] = 1; DS.n++; DS.dirty = true; sfx('blip', 600 + (DS.n % 8) * 50); } });
      hud(`THE MAELSTROM &nbsp;${DS.t.toFixed(1)}s &nbsp;<span style="color:#8fffe0">&#9670; ${DS.n}/${D.SHARDS.length}</span>${SV.deepBest ? `<br><small>best ${SV.deepBest.toFixed(1)}s</small>` : ''}`);
      if (prog >= TAU * 3 - 0.05) {
        DS.run = false; DS.done = true; hud('');
        const rec = !SV.deepBest || DS.t < SV.deepBest; if (rec) SV.deepBest = +DS.t.toFixed(2);
        const cash = Math.min(100, DS.n * 2 + (rec && SV.deepRuns ? 20 : 0)); SV.deepRuns = (SV.deepRuns || 0) + 1; store();
        if (cash) ctx.addCash && ctx.addCash(cash);
        big(rec ? `NEW BEST ${DS.t.toFixed(1)}s` : `${DS.t.toFixed(1)}s`, 3); sfx('jingle');
        toast(`The Maelstrom: ${DS.t.toFixed(1)} s${rec ? ' (new best)' : `, best ${SV.deepBest.toFixed(1)} s`}, ${DS.n} shards. +$${cash}`, 5);
      }
    }
    if (DS.dirty !== false) {
      DS.dirty = false;
      D.SHARDS.forEach((p, i) => { M4.compose(V3.set(p.x, p.y, p.z), Q4.identity(), S3.setScalar(DS.got[i] ? 0 : 1)); D.shardM.setMatrixAt(i, M4); if (DS.got[i]) D.hal.hide(i); else D.hal.set(i, p.x, p.y, p.z, 1.9, 0x58ffd0); });
      D.shardM.instanceMatrix.needsUpdate = true;
      D.heart.visible = !SV.h.deep; if (SV.h.deep) D.hal.hide(D.SHARDS.length); else D.hal.set(D.SHARDS.length, DEEP_HEART.x, 1.9, DEEP_HEART.z, 4.5, 0x8fd0ff);
    }
    D.heart.rotation.y = S.t * 1.4; D.heart.position.y = 1.9 + Math.sin(S.t * 2) * 0.12;
    if (!SV.h.deep && Math.hypot(lx - DEEP_HEART.x, lz - DEEP_HEART.z) < 2 && P.y < 2) {
      SV.h.deep = 1; SV.st = Math.max(SV.st, 3); store(); DS.dirty = true; big('HEART OF THE DEEP', 3.5); chime(true, 330); sfx('pickup');
      toast('The Heart of the Deep. The violet gate leads on to the Crystal City.', 5);
    }
    if (window.__INT.state.fading) return;
    const gd = Math.hypot(lx - DEEP_GATE.x, lz - DEEP_GATE.z);
    if (!S.armedX && gd > 2.5) S.armedX = true;
    if (S.armedX && gd < 1.3 && P.y < 1) { if (SV.h.deep) { S.armedX = false; api.toCity(); } else if (!S.gateTold) { S.gateTold = true; toast('The gate will not wake without the Heart of the Deep. It is right behind you.', 3); } }
  }
  api.turnMirror = (m) => {
    const C = api.city; if (!C || G.dialog) return;
    if (SV.city) { toast('The beam holds. The city is awake.', 2.5); return; }
    C.st[m] = C.st[m] ? 0 : 1; const t = C.sync(); sfx('blip', 500 + t.hit.length * 90);
    if (t.solved) {
      SV.city = 1; store(); S.cityT = 0.001; big('THE CITY WAKES', 3.5); chime(true, 262); sfx('jingle');
      toast('The beam reaches the Heart Spire. The Crystal City lights up. Take its Heart.', 5);
    }
  };
  function cityTick(dt, R, lx, lz) {
    const C = api.city; if (!C) return;
    if (S.citySync !== (SV.city ? 1 : 0) + (SV.h.city ? 2 : 0)) {
      S.citySync = (SV.city ? 1 : 0) + (SV.h.city ? 2 : 0);
      if (SV.city && !C.solved) { C.st = [0, 0, 0, 1, 1, C.st[5], C.st[6]]; C.sync(); }
      C.windows.visible = !!SV.city; C.gout.userData.memb.visible = !!SV.city; C.heart.visible = !!SV.city && !SV.h.city;
      if (C.heart.visible) C.hal.set(11, CITY_HEART.x, 1.3, CITY_HEART.z, 4.5, 0xc8a8ff); else if (SV.h.city || !SV.city) C.hal.hide(11);
      if (SV.city && !S.cityT) C.lit1.value = 1;
    }
    if (S.cityT) { S.cityT += dt; C.lit1.value = Math.min(1, S.cityT / 2.5); if (S.cityT > 2.5) S.cityT = 0; }
    C.heart.rotation.y = S.t * 1.4; C.heart.position.y = 1.3 + Math.sin(S.t * 2) * 0.12;
    if (C.heart.visible && Math.hypot(lx - CITY_HEART.x, lz - CITY_HEART.z) < 1.5) {
      SV.h.city = 1; SV.st = Math.max(SV.st, 4); store(); big('HEART OF THE CITY', 3.5); chime(true, 392); sfx('pickup');
      toast('The Heart of the City. All three! The golden gate leads back to the temple.', 5);
    }
    if (window.__INT.state.fading) return;
    const gd = Math.hypot(lx - CITY_OUT.x, lz - CITY_OUT.z);
    if (gd < 1.2) { if (SV.h.city) api.toTemple(); else if (!S.outTold) { S.outTold = true; toast('The gate is dark. The city has to wake first: turn the mirrors in the court.', 4); } }
  }
  const TICK = { [ROOM]: hubTick, [DEEP]: deepTick, [CITY]: cityTick };

  INTM.on('enter', (id) => {
    if (!mine(id)) return;
    const R = room(), def = ROOMS[id];
    S.inside = true; S.armedIn = false; S.armedN = false; S.armedX = false; S.entries++; S.citySync = -1;
    setFloorProvider((x, z, y) => { const r = room(); return r ? def.floor(x - r.origin.x, z - r.origin.z, y) : 0; });
    if (R) { if (R.exitM) R.exitM.visible = false; P.y = P.fl = def.floor(P.x - R.origin.x, P.z - R.origin.z, (R.spawn.y || 0) + 1); }
    K.vx = K.vz = 0; K.on = false; K.chill = 0;
    try { U.uPx.value = (document.getElementById('c') || {}).height || 480; } catch (e) { /* keep */ }
    if (id === ROOM) { api.syncHub(); if (!SV.seen) { SV.seen = 1; store(); setTimeout(() => toast('Agartha. The world inside the world. It is freezing.', 4), 900); } }
    if (id === DEEP) { DS.run = false; DS.done = false; DS.t = 0; DS.n = 0; DS.got = []; DS.dirty = true; if (!SV.deepSeen) { SV.deepSeen = 1; store(); } setTimeout(() => toast('The Maelstrom. Walk past the lights and the ice takes you. Steer!', 4), 900); }
    if (id === CITY && !SV.citySeen) { SV.citySeen = 1; store(); setTimeout(() => toast('The Crystal City. Dark and frozen. Find the Court of Mirrors.', 4), 900); }
  });
  INTM.on('exit', (id) => { if (!mine(id)) return; S.inside = false; S.armed = false; setFloorProvider(colTop); rushEnd(true); if (B.on) bossEnd('cancel'); DS.run = false; hud(''); });
  const FOG = { [ROOM]: [[0.42, 0.58, 0.82], [0.62, 0.76, 0.93], 35, 150], [DEEP]: [[0.012, 0.035, 0.1], [0.012, 0.035, 0.1], 30, 130], [CITY]: [[0.015, 0.02, 0.09], [0.04, 0.05, 0.16], 28, 120] };
  INTM.on('env', (id) => {
    if (!mine(id)) return;
    const w = id === ROOM ? U.uWarm.value : id === CITY && api.city ? api.city.lit1.value : 0, f = FOG[id];
    if (ctx.hemi) {
      if (id === ROOM) { ctx.hemi.intensity = 1.45 + 0.25 * w; ctx.hemi.color.setRGB(0.8 + 0.2 * w, 0.9 + 0.06 * w, 1.0 - 0.1 * w); ctx.hemi.groundColor.set(0x8aa8d8); }
      else if (id === DEEP) { ctx.hemi.intensity = 0.8; ctx.hemi.color.set(0x8fc0ff); ctx.hemi.groundColor.set(0x1a3a70); }
      else { ctx.hemi.intensity = 0.55 + 0.45 * w; ctx.hemi.color.set(0xa8b0ff); ctx.hemi.groundColor.set(0x2a2a70); }
    }
    if (scene.fog) { scene.fog.color.setRGB(f[0][0] + (f[1][0] - f[0][0]) * w, f[0][1] + (f[1][1] - f[0][1]) * w, f[0][2] + (f[1][2] - f[0][2]) * w); scene.fog.near = f[2]; scene.fog.far = f[3]; }
    if (ctx.post && ctx.post.comp) ctx.post.comp.uniforms.night.value = 0;
  });

  // ---------- quest log ----------
  const hearts = () => (SV.h.sea ? 1 : 0) + (SV.h.deep ? 1 : 0) + (SV.h.city ? 1 : 0);
  const DEF = {
    id: 'agartha', kind: 'side', title: 'The Seven Vril Stones', giver: 'Elder Ommu', where: 'Agartha', reward: 150,
    blurb: 'Elder Ommu, Keeper of the Vril, lost the seven Vril stones of his temple. Find them all over Agartha and bring them back.',
    status: () => (!SV.met ? 'hidden' : SV.done ? 'done' : 'active'),
    guide() {
      const n = count(), R = room();
      if (cur() === ROOM && R) {
        if (n >= STONES.length) return { obj: 'Bring the Vril stones back to Elder Ommu at the temple.', check: { x: R.origin.x + OMMU_AT.x, z: R.origin.z + OMMU_AT.z + 1, r: 2, label: 'Elder Ommu', col: COL } };
        let best = null, bd = 1e9;
        STONES.forEach(([x, z], i) => { if (SV.got[i]) return; const d = Math.hypot(P.x - R.origin.x - x, P.z - R.origin.z - z); if (d < bd) { bd = d; best = [x, z]; } });
        return { obj: `Find the Vril stones (${n}/${STONES.length}). They glow green.`, check: best && bd > 1.5 ? { x: R.origin.x + best[0], z: R.origin.z + best[1], r: 1.2, label: 'Vril stone', col: COL } : null };
      }
      const far = Math.hypot(P.x - A.x, P.z - A.z) > 3;
      return { obj: n >= STONES.length ? 'Go back to Agartha and give Elder Ommu his Vril stones.' : `Go back to Agartha through the stone gate in the Hollow Woods (${n}/${STONES.length} Vril stones).`, check: far && !mine(cur()) ? { x: A.x, z: A.z, r: 2.5, label: 'Stone gate', col: COL } : null };
    },
  };
  const MAIN = {
    id: 'frost', kind: 'side', title: 'The Long Frost', giver: 'Elder Ommu', where: 'Agartha', reward: 500,
    blurb: 'The Rime Wyrm has frosted over the inner sun and Agartha is freezing. Wake the Heart of the Sea, ride the Maelstrom down to the Heart of the Deep, light the Crystal City for its Heart, then set all three at the temple and face the Wyrm.',
    status: () => (!SV.met ? 'hidden' : SV.st >= 6 ? 'done' : 'active'),
    guide() {
      const R = room(), id = cur(), st = SV.st, at2 = (x, z, label, r = 2) => (R ? { x: R.origin.x + x, z: R.origin.z + z, r, label, col: COL } : null);
      const far = (c) => (c && Math.hypot(P.x - c.x, P.z - c.z) > c.r + 1 ? c : null);
      if (!mine(id)) return { obj: `Go back to Agartha through the stone gate in the Hollow Woods (Hearts ${hearts()}/3).`, check: Math.hypot(P.x - A.x, P.z - A.z) > 3 ? { x: A.x, z: A.z, r: 2.5, label: 'Stone gate', col: COL } : null };
      if (id === DEEP) return SV.h.deep ? { obj: 'Go through the violet gate to the Crystal City.', check: far(at2(DEEP_GATE.x, DEEP_GATE.z, 'Violet gate', 1.5)) } : { obj: 'Slide down the Maelstrom to the Heart of the Deep.', check: null };
      if (id === CITY) return SV.h.city ? { obj: 'Take the golden gate back to the temple.', check: far(at2(CITY_OUT.x, CITY_OUT.z, 'Golden gate', 1.5)) } : SV.city ? { obj: 'Take the Heart of the City from the Heart Spire.', check: far(at2(CITY_HEART.x, CITY_HEART.z, 'Heart', 1.2)) } : { obj: 'Court of Mirrors: turn the mirrors (E) until the beam reaches the Heart Spire.', check: far(at2(0, 4, 'Court of Mirrors', 9)) };
      const tch = document.body.classList.contains('touch');   // phones: the run HUD sits where the objective goes
      if (B.on) return { obj: tch ? '' : 'Crack the pink core in the Rime Wyrm\'s tail (3 times). Jump the frost rings.', check: null };
      if (RU.on) return { obj: tch ? '' : st === 1 ? `Skate for Vril shards: ${RUSH_GOAL} points wakes the Heart of the Sea.` : 'Vril Rush: chain shards for a multiplier.', check: null };
      if (st <= 1) return { obj: `Ring the frost bell by Elder Ommu and score ${RUSH_GOAL} in the Vril Rush.`, check: far(at2(BELL_AT.x, BELL_AT.z + 0.9, 'Frost bell', 1.5)) };
      if (st <= 3) return { obj: st === 2 ? 'Drop into the eye of the Maelstrom in the west ice.' : 'The Crystal City is below the Maelstrom: drop into the eye again.', check: far(at2(EYE_AT.x, EYE_AT.z, 'The Maelstrom')) };
      if (st === 4) return { obj: 'Climb the temple stair and set the three Hearts at the Vril crystal.', check: far(at2(0, 0.6, 'Vril crystal', 1.5)) };
      return { obj: 'Talk to Elder Ommu.', check: far(at2(OMMU_AT.x, OMMU_AT.z + 1, 'Elder Ommu')) };
    },
  };
  if (quests && quests.register) { quests.register(MAIN); quests.register(DEF); }

  // ---------- per frame ----------
  let hideT = 0;
  api.update = (dt) => {
    S.t += dt;
    if (S.flash > 0) { S.flash = Math.max(0, S.flash - dt); veil.style.opacity = String(Math.min(1, S.flash / 0.8)); }
    if (bigT > 0 && (bigT -= dt) <= 0 && bigEl) bigEl.style.opacity = '0';
    const id = cur(), inside = mine(id);
    // the outdoor gate: hidden far away, animated only when seen
    if ((hideT -= dt) <= 0) { hideT = 0.25; wrap.visible = !inside && Math.hypot(camera.position.x - A.x, camera.position.z - A.z) < 150; }
    if (wrap.visible || inside) U.uT.value = S.t;
    if (inside) {
      const R = room(); if (!R) return;
      U.uWarm.value += ((id === ROOM ? S.warm : 0) - U.uWarm.value) * (id === ROOM ? Math.min(1, dt * 0.8) : 1);
      const sk = id === ROOM ? api.land : id === DEEP ? api.deep : api.city;
      if (sk) sk.sky.position.set(camera.position.x - R.origin.x, camera.position.y, camera.position.z - R.origin.z);
      if (!window.__INT.state.fading) skate(dt, R, ROOMS[id]);
      TICK[id](dt, R, P.x - R.origin.x, P.z - R.origin.z);
      return;
    }
    if (window.__INT?.state?.fading) return;
    // walk into the swirl (on foot, on the ground)
    const dx = P.x - A.x, dz = P.z - A.z, along = dx * nx + dz * nz, across = dx * side[0] + dz * side[1];
    const d = Math.hypot(dx, dz);
    if (!S.armed && d > 2.4) S.armed = true;
    if (d < 14 && !S.near) { S.near = true; chime(true); } else if (d > 20) S.near = false;
    if (S.armed && !P.car && !G.dialog && !G.paused && P.y < 1.2 && Math.abs(along) < 0.4 && Math.abs(across) < 1.35) api.go();
  };

  // ---------- debug ----------
  api.tp = () => { const x = A.x + nx * 4, z = A.z + nz * 4; P.x = x; P.z = z; P.y = 0; P.yaw = Math.atan2(-nx, -nz); return { x, z }; };
  api.stones = () => { STONES.forEach((_, i) => { SV.got[i] = 1; }); store(); api.syncStones(); return count(); };
  api.reset = () => { rushEnd(true); if (B.on) bossEnd('cancel'); for (const k of Object.keys(SV)) delete SV[k]; fresh(SV); store(); S.talkN = 0; S.citySync = -1; if (api.city) { api.city.st = MIRRORS.map((m) => m[2]); api.city.sync(); api.city.lit1.value = 0; } api.syncStones(); api.syncHub(); };
  /** Jump the story to stage n (0 new, 1 met Ommu, 2 sea heart, 3 deep heart, 4 all hearts, 5 wyrm beaten, 6 paid). */
  api.stage = (n) => { SV.met = n >= 1 ? 1 : 0; SV.st = n; SV.h = { sea: n >= 2 ? 1 : 0, deep: n >= 3 ? 1 : 0, city: n >= 4 ? 1 : 0 }; SV.city = n >= 4 ? 1 : 0; store(); S.citySync = -1; DS.dirty = true; api.syncHub(); return n; };
  api.count = count; api.store = store;
  Object.assign(api, { STONES, OMMU_AT, BELL_AT, EYE_AT, GATE_Z, floorLocal, hubSurf, ROOMS, RUSH_GOAL, wpos, segS, WYRM_N });
  api.state = () => ({ inside: cur() === ROOM, room: mine(cur()) ? cur() : null, armed: S.armed, met: !!SV.met, got: count(), done: !!SV.done, stage: SV.st, hearts: hearts(), entries: S.entries, gateVisible: wrap.visible, rush: RU.on, score: RU.score, boss: B.on, hits: B.hits, warmth: B.warm, best: SV.best || 0, deepBest: SV.deepBest || 0 });
  window.__AGARTHA = api;
  return api;
}
