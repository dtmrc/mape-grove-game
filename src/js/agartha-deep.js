// The Maelstrom (room 'agartha-deep'): the second leg of the journey through frozen Agartha (agartha.js).
// A whirlpool that froze solid in mid-spin: one long ice lane winds three times round and down (38 m) to the Deep, where
// the Heart of the Deep lies under a giant glowing stalactite. The lane pulls the cat downhill; steer between the
// stalagmites, grab the shards, beat your best time. A violet gate at the bottom leads on to the Crystal City.
import * as THREE from 'three';
import { seed, rnd, sstep, TAU, paint, at, box, cyl, mesh, stoneMat, glowMat, cluster, polarGround, groundMat, crystalMat, skyMat, dust, halos, makeGate } from './agartha-ice.js';
import { basic } from './gfx.js';

export const DEEP = 'agartha-deep';
const ROUT = 43, PITCH = 11, TURNS = 3, HTOP = 38, HALF = 4.6, PMAX = TAU * TURNS;
export const DEEP_GATE = { x: -7, z: 0 }, DEEP_HEART = { x: 0, z: 0 }, START_PHI = 0.32;
/** Where a point is on the spiral: lane number n, offset across the lane l (+ is toward the middle), angle travelled phi. */
export function lane(x, z) {
  const r = Math.hypot(x, z); let th = Math.atan2(z, x); if (th < 0) th += TAU;
  const u = (ROUT - r) / PITCH - th / TAU, n = Math.round(u);
  return { r, th, u, n, l: (u - n) * PITCH, phi: TAU * n + th };
}
const baseH = (phi) => HTOP * Math.max(0, 1 - phi / PMAX);
export function deepH(x, z) {
  const q = lane(x, z);
  if (q.n < 0) return HTOP + 4;
  if (q.phi >= PMAX) return 0;
  return baseH(q.phi) + 1.1 * sstep(HALF - 0.6, HALF + 0.3, Math.abs(q.l));
}
/** The floor under a cat at height y: never the lane above (that is a cliff, the collision keeps him off it). */
export function deepFloor(x, z, y) {
  const q = lane(x, z);
  let h = q.n < 0 ? 1e9 : deepH(x, z);
  if (h > y + 1.7) h = baseH(TAU * (Math.max(q.n, -1) + 1) + q.th);
  return h;
}
/** Lane position -> room x, z. */
export function lanePos(phi, l = 0) { const r = ROUT - PITCH * phi / TAU - l, th = phi % TAU; return [Math.cos(th) * r, Math.sin(th) * r]; }

export function buildDeep(api) {
  return () => {
    const root = new THREE.Group(), U = api.U;
    seed(4242);
    const ground = polarGround(deepH, 100, 132, 50, 1, groundMat(U, 'DEEP')); ground.name = 'agartha:deep-ground'; root.add(ground);
    const cry = [], rock = [], lit = [], circ = [];
    // stalagmites to steer round (never two side by side: there is always a way through)
    const SHARDS = [];
    for (let k = 0; k < 26; k++) {
      const phi = 0.9 + k * (PMAX - 1.6) / 26 + rnd(-0.05, 0.05), l = (k % 3 - 1) * 2.6 + rnd(-0.4, 0.4), [x, z] = lanePos(phi, l), y = baseH(phi), h = rnd(2.2, 4.5);
      cluster(cry, x, y, z, 3, h, 0.6);
      circ.push({ x, z, r: 0.95, h: y + h * 0.8 });
    }
    for (let k = 0; k < 48; k++) { const phi = 0.55 + k * (PMAX - 0.9) / 48, l = 2.8 * Math.sin(phi * 2.1 + 1); const [x, z] = lanePos(phi, l); if (circ.some((c) => Math.hypot(c.x - x, c.z - z) < 2.2)) continue; SHARDS.push({ x, z, y: baseH(phi) + 0.8 }); }
    // the start: two rune posts and a line of light across the lane
    for (const l of [-HALF + 0.2, HALF - 0.2]) { const [x, z] = lanePos(START_PHI, l); rock.push(paint(at(box(0.5, 2.4, 0.5), x, HTOP + 0.6, z), 0x6f809a, 0.06), paint(at(box(0.7, 0.2, 0.7), x, HTOP + 2.3, z), 0xf2f8ff)); lit.push(paint(at(box(0.2, 0.5, 0.56), x, HTOP + 1.4, z), 0x9fe8ff)); }
    { const [x0, z0] = lanePos(START_PHI, -HALF + 0.5), [x1, z1] = lanePos(START_PHI, HALF - 0.5); const g = box(Math.hypot(x1 - x0, z1 - z0), 0.04, 0.3); lit.push(paint(at(g, (x0 + x1) / 2, baseH(START_PHI) + 0.06, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0)), 0x9fe8ff)); }
    // the Deep: the giant stalactite over the middle, a ring of smaller ones, the pedestal of the Heart
    { const g = new THREE.ConeGeometry(7, 40, 7); g.rotateX(Math.PI); cry.push(paint(at(g, 0, 28, 0), 0xd8fbff, 0.08, 0x2a66c8)); }
    for (let k = 0; k < 16; k++) { const a = rnd(0, TAU), r = rnd(9, 46), len = rnd(8, 22), g = new THREE.ConeGeometry(len * 0.11, len, 6); g.rotateX(Math.PI); cry.push(paint(at(g, Math.cos(a) * r, 50 - len / 2, Math.sin(a) * r), 0xbfeeff, 0.08, 0x2a5ab0)); }
    rock.push(paint(at(cyl(0.9, 1.3, 0.9, 8), DEEP_HEART.x, 0.45, DEEP_HEART.z), 0x6f809a, 0.05), paint(at(cyl(1.0, 1.0, 0.12, 8), DEEP_HEART.x, 0.92, DEEP_HEART.z), 0xf2f8ff));
    circ.push({ x: DEEP_HEART.x, z: DEEP_HEART.z, r: 1.25, h: 1 });
    for (let k = 0; k < 7; k++) { const a = 1.2 + k * 0.62, r = 3.6 + (k % 2); if (Math.hypot(Math.cos(a) * r - DEEP_GATE.x, Math.sin(a) * r) < 3.5) continue; cluster(cry, Math.cos(a) * r, 0, Math.sin(a) * r, 2, rnd(1.2, 2.6), 0.4, 0x5a3ac8, 0xd8c8ff); }
    root.add(mesh(cry, crystalMat(U), 'agartha:deep-crystal'), mesh(rock, stoneMat(), 'agartha:deep-rock'), mesh(lit, glowMat(), 'agartha:deep-lit'));
    const gate = makeGate(U, null, 2, true); gate.position.set(DEEP_GATE.x, 0, DEEP_GATE.z); gate.rotation.y = Math.PI / 2; root.add(gate);
    circ.push({ x: DEEP_GATE.x, z: -1.9, r: 0.45, h: 9 }, { x: DEEP_GATE.x, z: 1.9, r: 0.45, h: 9 });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 12), skyMat(U, 'cave', 0x58c8ff)); sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
    root.add(dust(U, 260));
    // shards (instanced) and their halos, the Heart
    const shardM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.28).scale(0.75, 1.5, 0.75), basic({ color: 0x9fffe0 }), SHARDS.length); shardM.name = 'agartha:deep-shards'; shardM.frustumCulled = false; root.add(shardM);
    const hal = halos(U, SHARDS.length + 2); root.add(hal);
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.42).scale(0.85, 1.25, 0.85), basic({ color: 0x8fd0ff })); heart.position.set(DEEP_HEART.x, 1.9, DEEP_HEART.z); root.add(heart);
    api.deep = { root, sky, SHARDS, shardM, hal, heart, gate, circ };
    const collide = (x, z, r, y) => {
      let hit = false, nx = 0, nz = 0;
      for (const c of circ) {
        if (y >= c.h) continue;
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-6) { x = c.x + dx / d * m; z = c.z + dz / d * m; nx = dx / d; nz = dz / d; hit = true; }
      }
      const q = lane(x, z);
      let push = 0;                                        // + pushes outward (away from the middle)
      if (q.n < 0) {
        if (q.n === -1 && q.phi > -0.6 && Math.abs(q.l) < HALF + 1) { const rr2 = Math.max(ROUT - HALF, Math.min(ROUT + HALF, q.r)); return { x: Math.cos(0.03) * rr2, z: Math.sin(0.03) * rr2, nx: 0, nz: 1 }; }   // behind the start
        push = q.u * PITCH + HALF;                         // the outer wall of the top lane
      } else if (q.phi >= PMAX) { const o = (q.u - TURNS) * PITCH; if (o < -HALF) push = o + HALF; }
      else if (q.l > HALF) push = q.l - HALF; else if (q.l < -HALF) push = q.l + HALF;
      if (q.phi < 0.02 && q.n === 0) { x = Math.cos(0.03) * q.r; z = Math.sin(0.03) * q.r; hit = true; nz = 1; }
      if (push && q.r > 1e-3) { const k = (q.r + push) / q.r; nx = Math.sign(push) * x / q.r; nz = Math.sign(push) * z / q.r; x *= k; z *= k; hit = true; }
      return hit ? { x, z, nx, nz } : null;
    };
    const solid = (x, y, z) => y < deepFloor(x, z, y + 3) + 0.15;
    const [sx, sz] = lanePos(0.14, 0);
    return {
      group: root, size: [100, 100], cols: [], name: 'The Maelstrom', bake: false, halos: false,
      spawn: { x: sx, z: sz, y: HTOP, yaw: Math.PI + 0.14 }, exit: { x: 49.5, z: -49.5, r: 0.05 },
      cam: { maxDist: 4.2, height: 52 },
      lights: [{ x: 0, y: 4, z: 0, c: 0x8fd0ff, i: 1 }, { x: DEEP_GATE.x, y: 3, z: 0, c: 0xb89cff, i: 0.7 }, { x: sx, y: HTOP + 3, z: sz, c: 0x9fe8ff, i: 0.7 }],
      interact: [], collide, solid,
    };
  };
}
