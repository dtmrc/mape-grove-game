// The Crystal City (room 'agartha-city'): the third leg of the journey through frozen Agartha (agartha.js).
// A dark, frozen city of crystal towers under an ice vault, its people standing as statues of ice along the avenue.
// In the Court of Mirrors a Vril beam must be turned from mirror to mirror (E) until it reaches the Heart Spire; then the
// whole city lights up, the Heart of the City comes free and the gate back to the temple opens.
import * as THREE from 'three';
import { seed, rnd, TAU, paint, at, box, cyl, mesh, stoneMat, glowMat, cluster, icicles, groundMat, crystalMat, skyMat, dust, halos, makeGate } from './agartha-ice.js';
import { basic } from './gfx.js';

export const CITY = 'agartha-city';
const CELL = 4, BEAM_Y = 1.55;
export const CITY_IN = { x: 0, z: 40 }, CITY_OUT = { x: 0, z: -36 }, CITY_HEART = { x: 0, z: -9.2 };
const cellPos = (i, j) => [(i - 2) * CELL, (j - 2) * CELL];
// mirrors: [column, row, state at the start]; state 0 turns (dx, dz) into (-dz, -dx), state 1 into (dz, dx)
export const MIRRORS = [[1, 4, 1], [1, 2, 1], [3, 2, 1], [3, 0, 0], [2, 0, 0], [3, 4, 0], [0, 2, 0]];
/** Trace the beam through the court for mirror states st: { pts: [[x, z]...], hit: mirrors touched, solved }. */
export function trace(st) {
  let i = -1, j = 4, dx = 1, dz = 0; const pts = [cellPos(i, j)], hit = [];
  for (let n = 0; n < 40; n++) {
    i += dx; j += dz;
    if (i === 2 && j === -1 && dz === -1) { pts.push([0, -11]); return { pts, hit, solved: true }; }
    if (i < 0 || i > 4 || j < 0 || j > 4) { pts.push([(i - 2) * CELL + dx * 5, (j - 2) * CELL + dz * 5]); break; }
    const m = MIRRORS.findIndex((q) => q[0] === i && q[1] === j);
    if (m >= 0) { pts.push(cellPos(i, j)); hit.push(m); const t = dx; if (st[m]) { dx = dz; dz = t; } else { dx = -dz; dz = -t; } }
  }
  return { pts, hit, solved: false };
}

export function buildCity(api) {
  return () => {
    const root = new THREE.Group(), U = api.U;
    seed(9090);
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(100, 100).rotateX(-Math.PI / 2), groundMat(U, 'CITY')); gm.name = 'agartha:city-ground'; root.add(gm);
    const cry = [], rock = [], lit = [], circ = [];
    // towers: six-sided crystal shafts with a point, bands of windows, in rows either side of the avenue and round the court
    const tower = (x, z, r, h) => {
      const hue = [[0x1f4fa8, 0x9fe8ff], [0x3a2f9c, 0xc8b8ff], [0x14688c, 0xb8fff0]][(rnd(0, 3)) | 0], ry = rnd(0, 1);
      cry.push(paint(at(cyl(r * 0.82, r, h, 6), x, h / 2, z, ry), hue[0], 0.07, hue[1]), paint(at(new THREE.ConeGeometry(r * 0.82, r * 2.2, 6), x, h + r * 1.1, z, ry), hue[1], 0.07));
      for (let y = 3; y < h - 1; y += 3.2) lit.push(paint(at(cyl(r * (1.0 - 0.18 * y / h) + 0.03, r * (1.0 - 0.18 * (y - 0.5) / h) + 0.03, 0.5, 6), x, y, z, ry), 0xfff0c0));
      rock.push(paint(at(cyl(r + 0.5, r + 0.8, 0.5, 6), x, 0.25, z, ry), 0x6f809a, 0.05), paint(at(cyl(r + 0.55, r + 0.55, 0.1, 6), x, 0.55, z, ry), 0xf2f8ff));
      circ.push({ x, z, r: r + 0.7, h: 99 });
    };
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) tower(s * rnd(16.5, 18.5), 42 - k * 13.5 + rnd(-1.5, 1.5), rnd(2.4, 3.6), rnd(13, 26));
      for (let k = 0; k < 5; k++) tower(s * rnd(27, 31), 30 - k * 15 + rnd(-2, 2), rnd(3.2, 4.6), rnd(20, 36));
      tower(s * 8, -30, 2.6, 24);
    }
    // (the window bands are their own mesh, shown when the beam reaches the spire: the city is dark until it wakes)
    // the people of the city, frozen where they stood along the avenue
    const robe = [[0.001, 0], [0.5, 0], [0.42, 0.5], [0.32, 1.4], [0.38, 1.9], [0.18, 2.05], [0.001, 2.08]].map(([x, y]) => new THREE.Vector2(x, y));
    for (let k = 0; k < 8; k++) {
      const x = (k % 2 ? 1 : -1) * rnd(4.2, 5.4), z = 33 - (k >> 1) * 5.2 + rnd(-0.8, 0.8), ry = rnd(0, TAU);
      const hd = new THREE.SphereGeometry(0.19, 8, 6); hd.scale(1, 1.5, 1);
      cry.push(paint(at(new THREE.LatheGeometry(robe, 8), x, 0, z, ry), 0x3f86c8, 0.05, 0xd4f4ff), paint(at(hd, x, 2.36, z), 0xd4f4ff, 0.05));
      rock.push(paint(at(box(1.3, 0.12, 1.3), x, 0.06, z, ry), 0xf2f8ff));
      circ.push({ x, z, r: 0.6, h: 9 });
    }
    // the Court of Mirrors: a raised rim, the emitter (west), the Heart Spire (north)
    for (const s of [-1, 1]) { rock.push(paint(at(box(24.6, 0.1, 0.6), 0, 0.05, s * 12.2), 0x9fb0ca, 0.05), paint(at(box(0.6, 0.1, 24.6), s * 12.2, 0.05, 0), 0x9fb0ca, 0.05)); }
    const [ex, ez] = cellPos(-1, 4);
    rock.push(paint(at(cyl(0.7, 0.9, 1.2, 6), ex - 0.4, 0.6, ez), 0x6f809a, 0.05)); lit.push(paint(at(new THREE.OctahedronGeometry(0.5), ex - 0.4, BEAM_Y, ez), 0xa8fff0));
    circ.push({ x: ex - 0.4, z: ez, r: 1.0, h: 9 });
    cry.push(paint(at(cyl(1.5, 2.3, 16, 6), 0, 8, -13.5), 0x2a58b8, 0.07, 0xd8f6ff), paint(at(new THREE.ConeGeometry(1.5, 5, 6), 0, 18.5, -13.5), 0xe8fbff, 0.06));
    rock.push(paint(at(cyl(2.9, 3.3, 0.6, 6), 0, 0.3, -13.5), 0x6f809a, 0.05)); circ.push({ x: 0, z: -13.5, r: 3.1, h: 99 });
    icicles(cry, -1.4, -11.6, 1.4, -11.6, 5, 5, 0.5, 1.4);
    for (const [x, z] of [[-13, 13], [13, 13], [-13, -13], [13, -13], [24, 2], [-23, -8], [-9, 44], [9, 44], [20, -40], [-20, -42]]) { cluster(cry, x, 0, z, 4, rnd(2.5, 5), 0.9); circ.push({ x, z, r: 1.3, h: 9 }); }
    // mirror pedestals
    for (const [i, j] of MIRRORS) { const [x, z] = cellPos(i, j); rock.push(paint(at(cyl(0.5, 0.65, 0.5, 6), x, 0.25, z), 0x6f809a, 0.05)); circ.push({ x, z, r: 0.75, h: 9 }); }
    const lit1 = { value: 0 };
    root.add(mesh(cry, crystalMat(U, lit1), 'agartha:city-crystal'), mesh(rock, stoneMat(), 'agartha:city-rock'));
    const windows = mesh(lit, glowMat(), 'agartha:city-lit'); root.add(windows);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 12), skyMat(U, 'cave', 0x8a6cff)); sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
    root.add(dust(U, 260));
    // gates: where the cat arrives (dark), and the way back to the temple (lights when the city wakes)
    const gin = makeGate(U, null, 2, true); gin.position.set(CITY_IN.x, 0, CITY_IN.z + 2.2); root.add(gin); gin.userData.memb.visible = false;
    const gout = makeGate(U, null, false, true); gout.position.set(CITY_OUT.x, 0, CITY_OUT.z); root.add(gout);
    for (const g of [gin, gout]) for (const s of [-1, 1]) circ.push({ x: s * 1.9, z: g.position.z, r: 0.45, h: 9 });
    // mirrors (instanced slabs), the beam (instanced bars), halos, the Heart
    const slab = paint(box(2.3, 2.0, 0.14), 0x6fb8e8, 0.05, 0xe8fbff);
    const mirM = new THREE.InstancedMesh(slab, crystalMat(U), MIRRORS.length); mirM.name = 'agartha:city-mirrors'; mirM.frustumCulled = false; root.add(mirM);
    const beamM = new THREE.InstancedMesh(box(1, 0.16, 0.16), basic({ color: 0xa8fff0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 12); beamM.name = 'agartha:city-beam'; beamM.frustumCulled = false; root.add(beamM);
    const hal = halos(U, 12); root.add(hal);
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.42).scale(0.85, 1.25, 0.85), basic({ color: 0xc8a8ff })); heart.position.set(CITY_HEART.x, 1.3, CITY_HEART.z); root.add(heart);
    const C = api.city = { root, sky, heart, gout, windows, lit1, hal, st: MIRRORS.map((m) => m[2]), solved: false };
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), YA = new THREE.Vector3(0, 1, 0);
    C.sync = () => {
      MIRRORS.forEach(([i, j], m) => { const [x, z] = cellPos(i, j); M4.compose(V.set(x, BEAM_Y, z), Q.setFromAxisAngle(YA, C.st[m] ? -Math.PI / 4 : Math.PI / 4), S1); mirM.setMatrixAt(m, M4); });
      mirM.instanceMatrix.needsUpdate = true;
      const t = trace(C.st); let n = 0;
      for (let k = 0; k + 1 < t.pts.length && n < 12; k++, n++) {
        const [x0, z0] = t.pts[k], [x1, z1] = t.pts[k + 1], len = Math.hypot(x1 - x0, z1 - z0);
        M4.compose(V.set((x0 + x1) / 2, BEAM_Y, (z0 + z1) / 2), Q.setFromAxisAngle(YA, -Math.atan2(z1 - z0, x1 - x0)), S1.set(len, 1, 1)); beamM.setMatrixAt(n, M4); S1.set(1, 1, 1);
        hal.set(k, x1, BEAM_Y, z1, 1.3, 0xa8fff0);
      }
      for (let k = n; k < 12; k++) hal.hide(k);
      beamM.count = n; beamM.instanceMatrix.needsUpdate = true;
      C.solved = t.solved; C.hit = t.hit;
      return t;
    };
    C.sync();
    const collide = (x, z, r, y) => {
      let hit = false, nx = 0, nz = 0;
      for (const c of circ) {
        if (y >= c.h) continue;
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-6) { x = c.x + dx / d * m; z = c.z + dz / d * m; nx = dx / d; nz = dz / d; hit = true; }
      }
      if (Math.abs(x) > 36) { x = Math.sign(x) * 36; nx = -Math.sign(x); nz = 0; hit = true; }
      if (Math.abs(z) > 46) { z = Math.sign(z) * 46; nz = -Math.sign(z); nx = 0; hit = true; }
      return hit ? { x, z, nx, nz } : null;
    };
    return {
      group: root, size: [100, 100], cols: [], name: 'The Crystal City', bake: false, halos: false,
      spawn: { x: CITY_IN.x, z: CITY_IN.z - 1, yaw: 0 }, exit: { x: 49.5, z: -49.5, r: 0.05 },
      cam: { maxDist: 4.2, height: 40 },
      lights: [{ x: 0, y: 4, z: -9, c: 0xc8a8ff, i: 0.9 }, { x: 0, y: 3.5, z: 0, c: 0xa8fff0, i: 0.8 }, { x: 0, y: 4, z: CITY_OUT.z, c: 0xffc060, i: 0.6 }, { x: 0, y: 4, z: 34, c: 0x9fb8ff, i: 0.6 }],
      interact: MIRRORS.map(([i, j], m) => { const [x, z] = cellPos(i, j); return { id: 'mirror' + m, x, z, r: 1.9, label: 'Turn the mirror', onUse: () => api.turnMirror(m) }; }),
      collide, solid: (x, y, z) => y < 0.1,
    };
  };
}
