// Maple Grove Chapel, look experiment (2026-12-19, diet: "experimenting the look on the church building ... I want there
// to be detail but with hard pixels still being used", reference: a white Greek Revival church (diet then: no columns),
// a stacked steeple and a blue slate roof).
//
// Everything is code-built: pixel-art textures painted here at 32 px a metre with a fixed palette, ordered dithering and
// nearest-neighbour magnification (hard pixels up close), on real geometry for the parts that cast shadows (cornices,
// corner boards, steps, steeple stages). The pieces go through world.js addS, so they merge into the same
// per-material, per-chunk meshes as the rest of the town (7 new materials = 7 draw calls when the church is in view).
//
// Footprint kept compatible with interiors.js: nave 9 m wide (side windows at x +-4.5, z -1.5 and 2), front door at
// local z 10.43 (= places.church.z - 1.07). world.js buildChapel calls buildChurchV2(K) when CHURCH_V2 is on;
// ?church=old in the URL builds the old chapel for comparison.
import * as THREE from 'three';
import { lambert, phong } from './gfx.js';

export const CHURCH_V2 = !(typeof location !== 'undefined' && /[?&]church=old\b/.test(location.search));

// ---------- pixel painting ----------
let seed = 90210;
const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dith = (x, y, t) => t * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5;   // ordered dither: true on a t share of pixels
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const add = (c, k) => [c[0] + k, c[1] + k, c[2] + k];

function paint(w, h, fn, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = fn(x, y); const i = (y * w + x) * 4;
    if (!p) { d[i + 3] = 0; continue; }
    d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p[3] ?? 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;   // hard pixels
  if (o.atlas) { t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }   // no mip bleeding between atlas cells
  else { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.NearestMipmapLinearFilter; }
  return t;
}

// Ashlar stucco: 1 m x 0.5 m blocks, staggered, faint joints, a little rain grime. 64 px = 2 m.
function wallTex() {
  const streak = Array.from({ length: 64 }, (_, x) => (hash(x >> 1, 7) < 0.22 ? 0.25 + 0.5 * hash(x >> 1, 9) : 0));
  return paint(64, 64, (x, y) => {
    const row = y >> 4, off = (row & 1) * 16, lx = (x + off) & 31, ly = y & 15, b = ((x + off) >> 5) & 1;
    let c = add([234, 230, 220], Math.round((hash(row, b) - 0.5) * 8));
    if (ly === 15 || lx === 31) c = [198, 192, 180];
    else if (ly === 0 || lx === 0) c = add(c, 7);
    else {
      const s = R();
      if (s < 0.05) c = add(c, -9); else if (s < 0.07) c = add(c, 6);
      if (streak[x] && dith(x, y, streak[x] * (y / 64))) c = add(c, -10);
    }
    return c;
  });
}
// Smooth painted trim (cornices, pilasters, spire): 32 px = 1 m, faint joint every metre.
function trimTex() {
  return paint(32, 32, (x, y) => {
    let c = [242, 240, 234];
    if (y === 31) c = [214, 210, 200];
    else if (y === 0) c = [250, 249, 245];
    else { const s = R(); if (s < 0.04) c = add(c, -8); else if (s < 0.06) c = add(c, 5); }
    return c;
  });
}
// Blue slate: courses of 8 px (0.25 m), staggered tiles 10-15 px wide, shadow under each course. 64 px = 2 m.
function slateTex() {
  const PAL = [[88, 98, 150], [78, 88, 140], [98, 108, 162], [70, 78, 126], [92, 96, 146]];
  const rows = [];
  for (let r = 0; r < 8; r++) {
    const edges = []; let x = Math.floor(R() * 12);
    while (x < 64 + 16) { edges.push(x); x += 10 + Math.floor(R() * 6); }
    rows.push(edges.map((e) => [e, PAL[Math.floor(R() * PAL.length)], R()]));
  }
  return paint(64, 64, (x, y) => {
    const r = y >> 3, ly = y & 7, E = rows[r];
    let t = E[0]; for (const e of E) if (((x - e[0]) % 64 + 64) % 64 < ((x - t[0]) % 64 + 64) % 64) t = e;
    const lx = ((x - t[0]) % 64 + 64) % 64;
    let c = t[1];
    if (ly === 7) c = [44, 48, 84];
    else if (ly === 6) c = add(c, -18);
    else if (lx === 0) c = add(c, -24);
    else if (ly === 0) c = add(c, 18);
    else if (dith(x, y, 0.12 * t[2])) c = add(c, 22);   // sky glints
    else if (R() < 0.05) c = add(c, -10);
    return c;
  });
}
// Granite steps and plinth: 1 m blocks, salt and pepper grain. 64 px = 2 m.
function stoneTex() {
  return paint(64, 64, (x, y) => {
    let c = [176, 174, 166];
    const s = R();
    if (s < 0.12) c = [150, 148, 142]; else if (s < 0.2) c = [196, 194, 186]; else if (s < 0.23) c = [120, 118, 114];
    if ((y & 31) === 31 || (x & 31) === 31) c = [128, 126, 120];
    else if ((y & 31) === 0) c = add(c, 12);
    return c;
  });
}
// Entablature band (v spans the whole band height, 64 px along = 2 m): bead, dentils, frieze, two fasciae.
function bandTex() {
  return paint(64, 32, (x, y) => {
    if (y <= 1) return [250, 248, 242];
    if (y === 2) return [168, 164, 156];
    if (y <= 8) { const k = x % 6; if (k >= 4) return [146, 142, 136]; return k === 3 ? [210, 206, 198] : [244, 242, 236]; }   // dentils
    if (y <= 10) return [196, 192, 184];
    if (y <= 20) { const s = R(); return s < 0.04 ? [228, 226, 218] : [238, 236, 228]; }   // frieze
    if (y === 21) return [204, 200, 190];
    if (y <= 25) return [244, 242, 236];
    if (y === 26) return [204, 200, 190];
    if (y <= 30) return [234, 232, 224];
    return [180, 176, 168];
  });
}
// Balustrade (cut-out): rails top and bottom, vase balusters every 8 px. 32 px = 1 m wide, 1 m tall.
function balTex() {
  const prof = (y) => (y < 9 ? 1.2 : y < 12 ? 1.8 : y < 16 ? 1.3 : y < 21 ? 2.6 : y < 24 ? 2.2 : 1.6);
  return paint(32, 32, (x, y) => {
    if (y <= 3) return y === 0 ? [252, 250, 246] : [240, 238, 232];
    if (y === 4) return [170, 166, 158];
    if (y >= 27) return y === 27 ? [250, 248, 242] : [226, 224, 216];
    const dx = (x & 7) - 3.5, w = prof(y);
    if (Math.abs(dx) > w) return null;
    return dx < -w + 1 ? [250, 248, 244] : dx > w - 1.2 ? [196, 192, 184] : [236, 234, 228];
  });
}

// Atlas (256 x 128): tall arched window, arched louver, door with transom, oculus. A matching "lit" atlas glows at night.
const ATL = { W: 256, H: 128, win: [0, 0, 32, 96], louver: [32, 0, 32, 64], door: [64, 0, 64, 96], ocu: [128, 0, 32, 32], winS: [160, 0, 32, 64] };
function arched(x, y, w, h) {   // inside test + distance to the outline for an arch-topped w x h cell
  const r = w / 2, cy = r;
  if (y >= cy) { const e = Math.min(x, w - 1 - x, h - 1 - y); return e; }
  const d = Math.hypot(x + 0.5 - r, y + 0.5 - cy);
  return d <= r ? Math.min(r - d, Math.min(x, w - 1 - x)) : -1;
}
function windowPx(x, y, w, h, lit) {
  const e = arched(x, y, w, h);
  if (e < 0) return null;
  const sill = y >= h - 3;
  if (sill) return lit ? [0, 0, 0] : y === h - 3 ? [252, 250, 246] : [206, 202, 194];
  if (e < 1) return lit ? [0, 0, 0] : [196, 192, 184];
  if (e < 3) return lit ? [0, 0, 0] : (x < w / 2 ? [250, 249, 245] : [232, 230, 224]);
  if (e < 4) return lit ? [0, 0, 0] : [120, 118, 112];   // shadow line where the glass is set back
  const r = w / 2, inArch = y < r;
  const mullion = x === Math.floor(w / 2) || (!inArch && (y - r) % 12 === 0) || (inArch && y === r - 1);
  if (mullion) return lit ? [40, 26, 10] : [228, 226, 218];
  const pane = (Math.floor((y - r) / 12) & 1) ^ (x < w / 2 ? 1 : 0);
  if (lit) { const k = 0.85 + 0.15 * hash(pane, Math.floor(y / 12)); return [255 * k, 196 * k, 112 * k]; }
  let c = inArch ? [70, 64, 60] : [46, 56, 74];
  if (pane) c = add(c, 6);
  if (((x + y) % 19) < 2 && y < h * 0.6) c = add(c, 34);   // sky reflection streaks
  else if (dith(x, y, 0.18)) c = [92, 72, 50];   // warm stained-glass glow through the dark
  return c;
}
function louverPx(x, y, w, h) {
  const e = arched(x, y, w, h);
  if (e < 0) return null;
  if (y <= 2 && Math.abs(x + 0.5 - w / 2) <= 2) return [252, 250, 246];   // keystone
  if (e < 1) return [196, 192, 184];
  if (e < 3) return x < w / 2 ? [250, 249, 245] : [232, 230, 224];
  const k = y & 3;
  return k === 0 ? [176, 174, 168] : k === 1 ? [120, 118, 114] : [38, 38, 44];
}
function doorPx(x, y, lit) {
  const W = 64, inner = x >= 6 && x <= 57;
  const off = lit ? [0, 0, 0] : null;
  if (y <= 3) return off || [250, 248, 242];
  if (y === 4) return off || [166, 162, 154];
  if (y <= 9) return off || [238, 236, 228];
  if (y <= 11) return off || [198, 194, 186];
  if (!inner) return off || (x === 0 || x === W - 1 ? [190, 186, 178] : x < 3 ? [250, 249, 245] : [228, 226, 220]);
  if (y <= 27) {   // transom
    if (y === 12 || y === 27 || x === 6 || x === 57 || (x - 6) % 13 === 0) return lit ? [30, 20, 8] : [230, 228, 220];
    if (lit) return [255, 200, 118];
    return ((x + y) % 17) < 2 ? [96, 110, 130] : [44, 52, 68];
  }
  if (y <= 31) return off || (y === 31 ? [170, 166, 158] : [242, 240, 234]);
  if (lit) return [0, 0, 0];
  // double door, oxblood, three raised panels per leaf
  const leafX = x <= 31 ? x - 6 : x - 32, lw = 26;
  if (x === 31 || x === 32) return [40, 12, 12];
  let c = [112, 30, 28];
  const py = y - 32, rows = [[3, 20], [24, 41], [45, 60]];
  for (const [a, b] of rows) {
    if (py >= a && py <= b && leafX >= 3 && leafX <= lw - 4) {
      if (py === a || leafX === 3) c = [70, 18, 16];
      else if (py === b || leafX === lw - 4) c = [150, 52, 46];
      else c = [122, 34, 32];
    }
  }
  if (py >= 28 && py <= 30 && (x === 28 || x === 35)) c = [222, 180, 86];   // brass knobs
  if (dith(x, y, 0.06)) c = add(c, -14);
  return c;
}
function oculusPx(x, y, lit) {
  const d = Math.hypot(x + 0.5 - 16, y + 0.5 - 16);
  if (d > 15.5) return null;
  if (d > 12) return lit ? [0, 0, 0] : (x + y < 30 ? [250, 249, 245] : [222, 220, 212]);
  if (d > 11) return lit ? [0, 0, 0] : [120, 118, 112];
  if (x === 15 || x === 16 || y === 15 || y === 16) return lit ? [30, 20, 8] : [230, 228, 220];
  if (lit) return [255, 200, 118];
  return ((x - y + 40) % 13) < 2 ? [100, 114, 136] : [46, 56, 74];
}
function atlasTex(lit) {
  return paint(ATL.W, ATL.H, (x, y) => {
    const inC = (c) => x >= c[0] && x < c[0] + c[2] && y >= c[1] && y < c[1] + c[3];
    if (inC(ATL.win)) return windowPx(x - ATL.win[0], y - ATL.win[1], 32, 96, lit);
    if (inC(ATL.winS)) return windowPx(x - ATL.winS[0], y - ATL.winS[1], 32, 64, lit);
    if (inC(ATL.louver)) { const p = louverPx(x - ATL.louver[0], y - ATL.louver[1], 32, 64); return p && lit ? [0, 0, 0] : p; }
    if (inC(ATL.door)) return doorPx(x - ATL.door[0], y - ATL.door[1], lit);
    if (inC(ATL.ocu)) return oculusPx(x - ATL.ocu[0], y - ATL.ocu[1], lit);
    return null;
  }, { atlas: true });
}

/** The church's materials, merged into world.js's M table (keys ch_*). */
export function churchMats() {
  seed = 90210;   // same pixels every load
  const atlas = atlasTex(false), lit = atlasTex(true);
  return {
    ch_wall: lambert({ map: wallTex(), vertexColors: true }),
    ch_trim: lambert({ map: trimTex(), vertexColors: true }),
    ch_roof: phong({ map: slateTex(), vertexColors: true, shininess: 28, specular: 0x2a2c40 }),
    ch_stone: lambert({ map: stoneTex(), vertexColors: true }),
    ch_band: lambert({ map: bandTex(), vertexColors: true }),
    ch_bal: lambert({ map: balTex(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
    ch_atlas: lambert({ map: atlas, emissiveMap: lit, emissive: 0x000000, vertexColors: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),   // windows sit 3 cm off the wall: pulled forward in depth so they never flicker at range
  };
}

// ---------- geometry with UVs in metres ----------
/** Box with world-scaled UVs (su, sv = texture repeats per metre). Tall boxes get a vertex row at 1.4 m for the AO band. */
function bx(w, h, d, su = 0.5, sv = su) {
  const g = new THREE.BoxGeometry(w, h, d, 1, h > 3 ? 2 : 1, 1);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  if (h > 3) for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 1e-4) p.setY(i, -h / 2 + 1.4);
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), x = p.getX(i), y = p.getY(i) + h / 2, z = p.getZ(i);
    if (ny > 0.5) uv.setXY(i, x * su, z * su); else if (nx > 0.5) uv.setXY(i, z * su, y * sv); else uv.setXY(i, x * su, y * sv);
  }
  return g;
}
/** Box for the entablature band: the band texture runs along every side, v spans the full height. */
function bandBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), v = p.getY(i) / h + 0.5;
    if (ny > 0.5) uv.setXY(i, 0.2, 0.4); else uv.setXY(i, (nx > 0.5 ? p.getZ(i) : p.getX(i)) * 0.5, v);
  }
  return g;
}
/** Quad facing +z showing one atlas cell. */
function cell(c, w, h) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  const u0 = c[0] / ATL.W, u1 = (c[0] + c[2]) / ATL.W, v1 = 1 - c[1] / ATL.H, v0 = 1 - (c[1] + c[3]) / ATL.H;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
  return g;
}
const FACE = [0, Math.PI, Math.PI / 2, -Math.PI / 2];   // dir 0 +z, 1 -z, 2 +x, 3 -x
/** Gable roof, ridge along z: half-span hw, rise, from z0 to z1. UV in metres / 2. */
function roofGeo(hw, rise, z0, z1) {
  const sl = Math.hypot(hw, rise), P = [], U = [];
  for (const s of [-1, 1]) {
    const a = [s * hw, 0], b = [0, rise];
    const q = [[a[0], a[1], z0, 0, 0], [a[0], a[1], z1, z1 - z0, 0], [b[0], b[1], z1, z1 - z0, sl], [b[0], b[1], z0, 0, sl]];
    const tri = s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of tri) { P.push(q[k][0], q[k][1], q[k][2]); U.push(q[k][3] * 0.5, q[k][4] * 0.5); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeVertexNormals();
  return g;
}
/** Triangle (gable end / tympanum) in the x-y plane facing +z. */
function triGeo(hw, rise, s = 0.5) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-hw, 0, 0, hw, 0, 0, 0, rise, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([-hw * s, 0, hw * s, 0, 0, rise * s], 2));
  g.computeVertexNormals();
  return g;
}
function cyl(rt, rb, h, seg, su, sv, open = true) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}

/**
 * Build the church at world.js's chapel frame. K = { F (frame(-74,-24,0)), places, animated, M }.
 * Local frame: front = +z. Nave z -7.5..10.4, landing to z 11.4, steps to 12.5.
 */
export function buildChurchV2(K) {
  const { F } = K, W = 0xffffff;
  const H = 6.6, X = 4.5, Z0 = -7.5, Z1 = 10.4;
  const box = (lx, y, lz, w, h, d, key, su, sv) => F.geo(bx(w, h, d, su, sv), key, W, lx, y, lz);
  const pane = (c, lx, y, lz, w, h, dir) => { const g = cell(c, w, h).rotateY(FACE[dir]); F.geo(g, 'ch_atlas', W, lx, y, lz); };
  const pilaster = (lx, lz, y0, y1, s = 0.45) => box(lx, (y0 + y1) / 2, lz, s, y1 - y0, s, 'ch_trim', 1, 1);
  const rakes = (hw, rise, y, lz, d) => {   // raking cornices along both slopes of a pediment
    const L = Math.hypot(hw, rise) + 0.12, a = Math.atan2(rise, hw);
    for (const s of [-1, 1]) F.geo(bx(L, 0.3, d, 1, 1).rotateZ(-s * a), 'ch_trim', W, s * hw / 2, y + rise / 2 + 0.06, lz);
  };

  // ---- nave
  box(0, H / 2, (Z0 + Z1) / 2, X * 2, H, Z1 - Z0, 'ch_wall');
  box(0, 0.35, (Z0 - 0.2 + Z1 + 0.06) / 2, X * 2 + 0.4, 0.7, Z1 - Z0 + 0.26, 'ch_stone');   // plinth (front lip 0.06: no face shared with the wings' plinths or the landing)
  for (const s of [-1, 1]) pilaster(s * (X + 0.04), Z0 + 0.1, 0.7, 5.9, 0.35);   // corner boards only (no columns)
  for (const s of [-1, 1]) pilaster(s * (X - 0.1), Z0 - 0.04, 0.7, 5.9, 0.35);
  for (const z of [-5, -1.5, 2]) for (const s of [-1, 1]) pane(ATL.win, s * (X + 0.03), 3.0, z, 1.15, 3.4, s > 0 ? 2 : 3);
  pane(ATL.ocu, 0, 7.6, Z0 - 0.06, 1.3, 1.3, 1);   // back gable oculus
  // entablature + cornice round the eaves
  const zE0 = Z0 - 0.1, zE1 = Z1 + 0.1;   // side bands end inside the front/back bands (no shared end faces)
  for (const s of [-1, 1]) {
    F.geo(bandBox(0.4, 0.55, zE1 - zE0).rotateY(0), 'ch_band', W, s * (X + 0.02), 6.15, (zE0 + zE1) / 2);
    box(s * (X + 0.12), 6.55, (zE0 + zE1) / 2, 0.75, 0.26, zE1 - zE0 + 0.4, 'ch_trim', 1, 1);
  }
  F.geo(bandBox(X * 2 + 0.4, 0.55, 0.4), 'ch_band', W, 0, 6.15, Z0 - 0.02);
  box(0, 6.55, Z0 - 0.12, X * 2 + 1.3, 0.26, 0.75, 'ch_trim', 1, 1);   // wider than the side cornices: clear corner returns
  // roof (slate), back gable end
  const RW = X + 0.75, RISE = 2.7;
  F.geo(roofGeo(RW, RISE, Z0 - 0.5, Z1 + 0.55), 'ch_roof', W, 0, H + 0.02, 0);
  { // soffit: the roof's underside (one-sided roof planes showed the sky from below the eaves): same planes, winding flipped
    const g = roofGeo(RW, RISE, Z0 - 0.5, Z1 + 0.55), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i += 3) {
      const x = P.getX(i + 1), y = P.getY(i + 1), z = P.getZ(i + 1), u = U.getX(i + 1), v = U.getY(i + 1);
      P.setXYZ(i + 1, P.getX(i + 2), P.getY(i + 2), P.getZ(i + 2)); U.setXY(i + 1, U.getX(i + 2), U.getY(i + 2));
      P.setXYZ(i + 2, x, y, z); U.setXY(i + 2, u, v);
    }
    g.computeVertexNormals();
    F.geo(g, 'ch_trim', W, 0, H - 0.04, 0);
  }
  F.geo(triGeo(RW - 0.05, RISE - 0.03).rotateY(Math.PI), 'ch_wall', W, 0, H + 0.02, Z0 - 0.02);
  rakes(RW - 0.2, RISE, H, Z0 - 0.3, 0.6);

  // ---- front (diet 2026-12-19: no columns): pediment straight on the front wall, landing + steps, door with a hood
  F.geo(bandBox(X * 2 + 0.4, 0.55, 0.4), 'ch_band', W, 0, 6.15, Z1 + 0.02);
  box(0, 6.55, Z1 + 0.12, X * 2 + 1.3, 0.26, 0.75, 'ch_trim', 1, 1);       // horizontal cornice
  F.geo(triGeo(RW - 0.05, RISE - 0.03), 'ch_wall', W, 0, H + 0.02, Z1 + 0.02); // tympanum, up into the roof line
  pane(ATL.ocu, 0, 7.55, Z1 + 0.06, 1.2, 1.2, 0);
  rakes(RW - 0.2, RISE, H, Z1 + 0.3, 0.6);
  const LT = 0.6, LZ = Z1 + 1.0;                                             // landing top, centre
  box(0, LT / 2, LZ, 7.2, LT, 2.0, 'ch_stone');
  F.floor(0, LZ, 7.2, 2.0, LT);
  F.col(0, LZ, 7.2, 2.0, LT);   // solid sides: walk up the steps or hop on (a bare floor deck was walked into from the side)
  for (let k = 0; k < 2; k++) { const sh = 0.4 - 0.2 * k; box(0, sh / 2, Z1 + 2.0 + 0.27 + 0.53 * k, 6.0, sh, 0.54, 'ch_stone'); }
  F.ramp(0, Z1 + 2.53, 6.0, 1.06, LT, 0.05);
  pane(ATL.door, 0, LT + 1.75, Z1 + 0.03, 2.4, 3.5, 0);
  box(0, LT + 3.62, Z1 + 0.22, 3.0, 0.22, 0.45, 'ch_trim', 1, 1);           // door hood
  F.geo(triGeo(1.5, 0.55, 1), 'ch_trim', W, 0, LT + 3.73, Z1 + 0.1);
  for (const s of [-1, 1]) pane(ATL.win, s * 2.9, 3.0, Z1 + 0.03, 1.0, 3.0, 0);
  for (const s of [-1, 1]) pilaster(s * (X - 0.12), Z1 + 0.09, 0.7, 5.9, 0.35);   // corner boards

  // ---- low wings either side of the front, balustrade on top
  const WX0 = X, WX1 = 6.4, WZ0 = 4.6, WZ1 = Z1, WH = 3.8;
  for (const s of [-1, 1]) {
    const cx = s * (WX0 + WX1) / 2, ww = WX1 - WX0, wd = WZ1 - WZ0, cz = (WZ0 + WZ1) / 2;
    box(cx, WH / 2, cz, ww, WH, wd, 'ch_wall');
    box(cx + s * 0.1, 0.33, cz + 0.07, ww + 0.2, 0.66, wd + 0.14, 'ch_stone');   // lower than the nave plinth, front 0.14 out: no coplanar faces
    box(cx + s * 0.06, WH + 0.12, cz + 0.06, ww + 0.3, 0.24, wd + 0.3, 'ch_trim', 1, 1);
    pilaster(s * (WX1 - 0.05), WZ1 + 0.02, 0.7, WH);
    pane(ATL.winS, cx, 2.1, WZ1 + 0.03, 1.0, 2.1, 0);
    pane(ATL.winS, s * (WX1 + 0.03), 2.1, cz, 1.0, 2.1, s > 0 ? 2 : 3);
    // balustrade: front, outer side, back (cut-out planes), with posts at the corners
    const by = WH + 0.24 + 0.4;
    const run = (lx, lz, len, rr) => { const g = new THREE.PlaneGeometry(len, 0.8); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len); F.geo(g.rotateY(rr), 'ch_bal', W, lx, by, lz); };
    run(cx, WZ1 + 0.1, ww, 0); run(s * (WX1 + 0.1), cz, wd, Math.PI / 2); run(cx, WZ0 - 0.1, ww, 0);
    for (const [px, pz] of [[WX1 + 0.1, WZ1 + 0.1], [WX1 + 0.1, WZ0 - 0.1], [WX0 + 0.15, WZ1 + 0.1]]) box(s * px, by, pz, 0.26, 0.9, 0.26, 'ch_trim', 1, 1);
    F.bld(cx, cz, ww, wd, WH + 0.3);
  }

  // ---- steeple: square tower, belfry, lantern, octagonal drum, spire
  const SZ = 7.4;
  const stage = (w, y0, y1, open) => {
    box(0, (y0 + y1) / 2, SZ, w, y1 - y0, w, 'ch_wall');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pilaster(sx * (w / 2 - 0.12), SZ + sz * (w / 2 - 0.12), y0, y1, 0.36 + w * 0.04);
    F.geo(bandBox(w + 0.12, 0.45, w + 0.12), 'ch_band', W, 0, y1 + 0.22, SZ);
    box(0, y1 + 0.56, SZ, w + 0.6, 0.22, w + 0.6, 'ch_trim', 1, 1);
    if (open) for (let dir = 0; dir < 4; dir++) {
      const o = w / 2 + 0.03, [lx, lz] = [[0, o], [0, -o], [o, 0], [-o, 0]][dir];
      pane(open.c, lx, (y0 + y1) / 2 + (open.dy || 0), SZ + lz, open.w, open.h, dir);
    }
    return y1 + 0.67;
  };
  let y = stage(3.8, H, 11.2, { c: ATL.ocu, w: 1.2, h: 1.2, dy: 1.2 });
  y = stage(3.2, y, y + 3.1, { c: ATL.louver, w: 1.3, h: 2.4 });
  y = stage(2.5, y, y + 1.8, { c: ATL.louver, w: 0.8, h: 1.45 });
  F.geo(cyl(1.0, 1.05, 1.1, 8, 4, 0.55), 'ch_wall', W, 0, y + 0.55, SZ, Math.PI / 8);
  F.geo(cyl(1.22, 1.22, 0.2, 8, 4, 0.1, false), 'ch_trim', W, 0, y + 1.2, SZ, Math.PI / 8);
  const sp = 7.2;
  F.geo(cyl(0.02, 1.02, sp, 8, 6, sp), 'ch_trim', W, 0, y + 1.3 + sp / 2, SZ, Math.PI / 8);
  const top = y + 1.3 + sp;
  F.geo(new THREE.SphereGeometry(0.2, 8, 6), 'plain', 0xd8c070, 0, top + 0.1, SZ);
  F.geo(new THREE.BoxGeometry(0.1, 1.3, 0.1), 'plain', 0xd8c070, 0, top + 0.9, SZ);
  F.geo(new THREE.BoxGeometry(0.62, 0.1, 0.18), 'plain', 0xd8c070, 0, top + 1.2, SZ);

  // ---- colliders, floor lips, light, night glow
  F.bld(0, (Z0 + Z1) / 2, X * 2 + 0.4, Z1 - Z0 + 0.2, H + RISE);
  F.floor(0, (Z0 + Z1) / 2, X * 2 + 0.4, Z1 - Z0 + 0.2, 0.7);
  // lantern over the door (diet: the porch light had no fixture), the light and glow come from it
  const LY = 5.3, LZ2 = Z1 + 0.42;
  F.geo(new THREE.BoxGeometry(0.08, 0.08, 0.4), 'metal', 0x2a2a2e, 0, LY + 0.32, Z1 + 0.2);   // wall bracket
  F.geo(new THREE.BoxGeometry(0.04, 0.16, 0.04), 'metal', 0x2a2a2e, 0, LY + 0.24, LZ2);          // drop rod
  F.geo(new THREE.CylinderGeometry(0.05, 0.2, 0.14, 4), 'metal', 0x2a2a2e, 0, LY + 0.12, LZ2, Math.PI / 4);   // cap
  F.geo(new THREE.BoxGeometry(0.24, 0.32, 0.24), 'lamp', 0xffffff, 0, LY - 0.11, LZ2);              // glass (glows at night)
  F.geo(new THREE.BoxGeometry(0.3, 0.05, 0.3), 'metal', 0x2a2a2e, 0, LY - 0.3, LZ2);              // base
  F.light(0, LY - 0.2, LZ2 + 0.15, 0xffd8a0, 0.8);
  F.halo(0, LY - 0.1, LZ2, 0.4, 0xffd090);
  const m = K.M.ch_atlas, wm = K.M.window;
  K.animated.push({ obj: null, fn: () => { if (!m.emissive.equals(wm.emissive)) m.emissive.copy(wm.emissive); } });
  K.places.church = { x: F.at(0, 0)[0], z: F.at(0, 0)[1] + 11.5 };
}
