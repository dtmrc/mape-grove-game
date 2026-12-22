// Engine core: heightfield terrain, movable world groups, editable colliders.
//
// How it works
// - The world is still built flat by world.js. Before its geometry is merged, prepareWorld() tags every vertex with
//   an anchor (vec3 attribute `tanc` = anchor x, anchor z, group):
//     group -1: flat ground pieces (roads, lots, decals). They drape: each vertex rides the terrain at its own x,z.
//     group  0: rigid static props. The whole piece rises by the terrain height at its anchor (no bending).
//     group >0: a movable group (a building, tree, lamp...) keyed by its main collider. Rigid, plus the group's
//               move / rotate / hide from the editor.
//   A patched vertex shader reads two data textures (heights + group transforms), so terrain sculpting and moving
//   buildings are live with no rebuild.
// - Gameplay stays in ground-relative space (P.y, car y, ped y are heights above the ground). beforeRender() lifts
//   every dynamic scene object onto the terrain for the frame (and tilts cars), afterRender() puts them back.
// - Final height = base (procedural rolling hills, flattened under roads/buildings/lots/the lake) + delta (sculpted
//   by hand in the editor and saved to the artifact database).
import * as THREE from 'three';
import { findLoose, shadowOwner, floorLinks, splitAt } from './loose.js';

// ---------- heightfield ----------
export const TN = 341, TCELL = 2, TX0 = -340, TZ0 = -340;          // 341x341 samples, 2 m apart, covering ±340 m (play area ±300)
/** Grid of saved terrain docs from before the map expansion (2026-11-13): 201 samples from -200. */
export const LEGACY_GRID = { n: 201, cell: 2, x0: -200, z0: -200 };
export const base = new Float32Array(TN * TN);                       // procedural hills (masked)
export const delta = new Float32Array(TN * TN);                      // hand-sculpted offsets
export const H = new Float32Array(TN * TN);                          // base + delta (what everything uses)
export const flatMask = new Float32Array(TN * TN);                   // 0 = must stay flat .. 1 = full hills
export const settings = { amp: 1 };

const clampi = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Terrain height at world x,z (bilinear; matches the GPU exactly). */
export function heightAt(x, z) {
  let gx = (x - TX0) / TCELL, gz = (z - TZ0) / TCELL;
  gx = gx < 0 ? 0 : gx > TN - 1.001 ? TN - 1.001 : gx;
  gz = gz < 0 ? 0 : gz > TN - 1.001 ? TN - 1.001 : gz;
  const i = gx | 0, j = gz | 0, fx = gx - i, fz = gz - j, k = j * TN + i;
  const a = H[k], b = H[k + 1], c = H[k + TN], d = H[k + TN + 1];
  return (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
}
/** Walkable decks above the ground (dock, gazebo, porches): { top, x0..z1 } boxes, { top, cx, cz, hw, hd, c, s } turned
 *  boxes, { t0, t1, cx, cz, hw, hd, c, s } ramps or { top, cx, cz, r } discs, all ground-relative. floorAt gives the deck height under x,z that the player can
 *  stand on from height y (steps up to 0.5 m), else 0. */
export const floors = [];
/** The deck floorAt last picked (null = ground or a collider top). A deck with `bounce` is a trampoline. */
export let floorHit = null;
let floorProvider = null;
/** world.js registers a function giving the highest standable collider top at x,z reachable from y. */
export function setFloorProvider(fn) { floorProvider = fn; }
export function floorAt(x, z, y = 0) {
  let best = floorProvider ? floorProvider(x, z, y) : 0; floorHit = null;
  for (const f of floors) {
    if (f.t0 === undefined && (f.top <= best || f.top > y + 0.5)) continue;
    let inside;
    if (f.r !== undefined) inside = Math.hypot(x - f.cx, z - f.cz) < f.r;
    else if (f.hw !== undefined) {
      const dx = x - f.cx, dz = z - f.cz, lz = dx * f.s + dz * f.c;
      inside = Math.abs(dx * f.c - dz * f.s) < f.hw && Math.abs(lz) < f.hd;
      if (inside && f.t0 !== undefined) { // ramp (slides): height runs from t0 at local -z to t1 at local +z
        const t = f.t0 + (lz / f.hd + 1) / 2 * (f.t1 - f.t0);
        if (t > best && t <= y + 0.5) { best = t; floorHit = f; }
        continue;
      }
    } else inside = x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1;
    if (inside) { best = f.top; floorHit = f; }
  }
  return best;
}
/** Ground normal-ish slope at x,z: returns [dh/dx, dh/dz]. */
export function slopeAt(x, z, e = 0.8) {
  return [(heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)];
}

// value noise for the base hills (seeded, not tileable)
function hash(i, j) { let h = (i * 374761393 + j * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vn(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fb(x, z, o = 3) { let s = 0, a = 1, n = 0; for (let k = 0; k < o; k++) { s += (vn(x, z) * 2 - 1) * a; n += a; a *= 0.5; x *= 2.03; z *= 2.03; } return s / n; }
const EDGE = 300;                                            // play area half-size (world.js LIMIT)
const smooth = (a, b, x) => { const t = clampi((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

let RELIEF = null;   // world.js relief (Hollow Woods hills, ravine, creek): (x, z, fb, h) -> new height; masked flat like the hills
/** The land rolling up toward the map edge (m). */
export function edgeRise(x, z) { return smooth(EDGE + 4, EDGE + 40, Math.max(Math.abs(x), Math.abs(z))) * 9; }
/** The procedural rolling hills at x,z before world relief and the flat mask (world.js uses it to place things on slopes). */
export function hillsAt(x, z) {
  let h = 4.6 * fb(x / 95 + 3.1, z / 95 - 7.7, 3) + 0.9 * fb(x / 30 - 11.3, z / 30 + 5.9, 2);
  if (h < 0) h *= 0.45;                                     // shallow dips, rounder rises
  return h + edgeRise(x, z);
}
export { fb as noise2 };
export function computeBase() {
  const amp = settings.amp;
  for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
    const x = TX0 + i * TCELL, z = TZ0 + j * TCELL, k = j * TN + i;
    let h = hillsAt(x, z);
    if (RELIEF) h = RELIEF(x, z, fb, h);
    base[k] = h * amp * flatMask[k];
  }
}
export function recompute() { for (let k = 0; k < H.length; k++) H[k] = base[k] + delta[k]; heightTex.needsUpdate = true; for (const f of onChange) f(); }
export const onChange = [];

// ---------- GPU side ----------
export const heightTex = new THREE.DataTexture(H, TN, TN, THREE.RedFormat, THREE.FloatType);
heightTex.minFilter = heightTex.magFilter = THREE.NearestFilter; heightTex.needsUpdate = true;
const GW = 256, GH = 32;                                     // up to 8192 groups
const grpData = new Float32Array(GW * GH * 4);
export const groupTex = new THREE.DataTexture(grpData, GW, GH, THREE.RGBAFormat, THREE.FloatType);
for (let i = 0; i < GW * GH; i++) grpData[i * 4 + 3] = 1;
groupTex.minFilter = groupTex.magFilter = THREE.NearestFilter; groupTex.needsUpdate = true;
// per-group stretch along one pair of axes (editor side handles, diet 2026-12-21): sx, sz, cos sa, sin sa
const grpData2 = new Float32Array(GW * GH * 4); for (let i = 0; i < GW * GH; i++) { grpData2[i * 4] = 1; grpData2[i * 4 + 1] = 1; grpData2[i * 4 + 2] = 1; }
export const groupTex2 = new THREE.DataTexture(grpData2, GW, GH, THREE.RGBAFormat, THREE.FloatType);
groupTex2.minFilter = groupTex2.magFilter = THREE.NearestFilter; groupTex2.needsUpdate = true;
// per-group pivot (what it turns, sizes and stretches about): pieces may stand on their own bit of ground (tanc.xy)
const grpData3 = new Float32Array(GW * GH * 4);
export const groupTex3 = new THREE.DataTexture(grpData3, GW, GH, THREE.RGBAFormat, THREE.FloatType);
groupTex3.minFilter = groupTex3.magFilter = THREE.NearestFilter; groupTex3.needsUpdate = true;
const U = { uTerG3: { value: groupTex3 }, uTerH: { value: heightTex }, uTerG: { value: groupTex }, uTerG2: { value: groupTex2 }, uTerP: { value: new THREE.Vector4(TX0, TZ0, 1 / TCELL, TN) } };

const GLSL_HEAD = /* glsl */`
attribute vec3 tanc;
uniform sampler2D uTerH; uniform sampler2D uTerG; uniform sampler2D uTerG2; uniform sampler2D uTerG3; uniform vec4 uTerP;
float terH(vec2 p) {
  vec2 g = clamp((p - uTerP.xy) * uTerP.z, vec2(0.0), vec2(uTerP.w - 1.001));
  ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
  float a = texelFetch(uTerH, i, 0).r, b = texelFetch(uTerH, i + ivec2(1, 0), 0).r;
  float c = texelFetch(uTerH, i + ivec2(0, 1), 0).r, d = texelFetch(uTerH, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec4 terG() { int gi = tanc.z < -1.5 ? int(-tanc.z - 0.5) : int(tanc.z + 0.5); return gi > 0 ? texelFetch(uTerG, ivec2(gi % ${GW}, gi / ${GW}), 0) : vec4(0.0); }
vec2 terS(vec2 rel) {   // the group's stretch (1, 1 = none)
  int gi = tanc.z < -1.5 ? int(-tanc.z - 0.5) : int(tanc.z + 0.5); vec4 t = texelFetch(uTerG2, ivec2(gi % ${GW}, gi / ${GW}), 0);
  if (gi <= 0 || (t.x == 1.0 && t.y == 1.0)) return rel;
  vec2 u = vec2(t.z, -t.w), v = vec2(t.w, t.z);
  return u * dot(rel, u) * t.x + v * dot(rel, v) * t.y;
}
`;
const GLSL_NORMAL = /* glsl */`
#include <beginnormal_vertex>
if (tanc.z > 0.5) { vec4 tg = terG(); float tc = cos(tg.z), ts = sin(tg.z); objectNormal.xz = vec2(objectNormal.x * tc + objectNormal.z * ts, -objectNormal.x * ts + objectNormal.z * tc); }
else if (tanc.z < -0.5 && tanc.z > -1.5 && objectNormal.y > 0.9) {
  float hx = terH(position.xz + vec2(1.0, 0.0)) - terH(position.xz - vec2(1.0, 0.0));
  float hz = terH(position.xz + vec2(0.0, 1.0)) - terH(position.xz - vec2(0.0, 1.0));
  objectNormal = normalize(vec3(-hx * 0.5, 1.0, -hz * 0.5));
}
`;
const GLSL_POS = /* glsl */`
#include <begin_vertex>
if (tanc.z < -1.5 || tanc.z > 0.5) {   // a piece of a movable group: flat ones drape on the ground, the rest stand at their anchor's height
  vec4 tg = terG(); bool flatP = tanc.z < 0.0; vec2 anc = tanc.xy;
  if (tg.w < 0.0) transformed = vec3(tanc.x, -500.0, tanc.y);
  else {
    if (tg != vec4(0.0, 0.0, 0.0, 1.0) || terS(vec2(1.0)) != vec2(1.0)) {
      int gi = flatP ? int(-tanc.z - 0.5) : int(tanc.z + 0.5);
      vec2 pv = texelFetch(uTerG3, ivec2(gi % ${GW}, gi / ${GW}), 0).xy; float tc = cos(tg.z), ts = sin(tg.z), tsc = tg.w > 0.0 ? tg.w : 1.0;
      vec2 rel = terS(transformed.xz - pv) * tsc, ra = terS(anc - pv) * tsc;
      transformed.xz = pv + vec2(rel.x * tc + rel.y * ts, -rel.x * ts + rel.y * tc) + tg.xy;
      anc = pv + vec2(ra.x * tc + ra.y * ts, -ra.x * ts + ra.y * tc) + tg.xy;
      transformed.y *= tsc;
    }
    transformed.y += terH(flatP ? transformed.xz : anc);
  }
} else transformed.y += terH(tanc.z < -0.5 ? transformed.xz : tanc.xy);
`;
/** Make a material terrain-aware (its geometry must carry the `tanc` attribute). Keeps an unpatched clone. */
export function patchMaterial(m) {
  if (!m || m.userData.terrain) return m;
  m.userData.clean = m.clone();
  m.userData.terrain = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = GLSL_HEAD + sh.vertexShader.replace('#include <begin_vertex>', GLSL_POS);
    if (sh.vertexShader.includes('#include <beginnormal_vertex>')) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', GLSL_NORMAL);
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => key() + '|terrain3';
  m.needsUpdate = true;
  return m;
}
/** Give a world-space mesh (at the origin) per-vertex draping and patch its material. */
export function drapeMesh(mesh) {
  const g = mesh.geometry, p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i); a[i * 3 + 1] = p.getZ(i); a[i * 3 + 2] = -1; }
  g.setAttribute('tanc', new THREE.BufferAttribute(a, 3));
  patchMaterial(mesh.material);
  mesh.userData.noLift = true; mesh.frustumCulled = false;
  return mesh;
}

// ---------- groups + colliders ----------
// groups[g] = { id, anchor:{x,z}, cols:[collider model indexes], dx, dz, r, hide, label }
export const groups = [null];
export const colModel = [];   // { id, orig (engine collider copy), grp, del, ov (canonical override, pre-group), added, prop }
let COLS = null;              // the live colliders array from world.js
let rebuildGrid = () => {};
let gridPatch = null;        // world.js: add / drop one collider in its grid (P18 cheap breakable toggle)
let colsLive = false;        // true once applyColliders has rebuilt COLS from colModel (entries carry _m)

/** Polygon collider (engine form) from a canonical poly {cx, cz, rot, pts: local [[x,z]], h}: world points + bounds. */
export function polyEngine(q) {
  const c = Math.cos(q.rot || 0), s = Math.sin(q.rot || 0);
  const poly = q.pts.map(([lx, lz]) => [q.cx + lx * c + lz * s, q.cz - lx * s + lz * c]);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return { poly, cx: q.cx, cz: q.cz, rot: q.rot || 0, lp: q.pts.map((p) => [p[0], p[1]]), x0, x1, z0, z1, h: q.h };
}
/** Canonical poly from world points (centred on their bounding box). */
export function polyFromWorld(pts, h = 3) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const [x, z] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return { kind: 'poly', cx, cz, rot: 0, pts: pts.map(([x, z]) => [x - cx, z - cz]), h };
}
/** Distance from (x,z) to a world polygon (0 inside). */
export function polyDist(P, x, z) {
  let inside = false, best = 1e9;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, az] = P[j], [bx, bz] = P[i];
    if ((bz > z) !== (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz) + bx) inside = !inside;
    const ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L));
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return inside ? 0 : best;
}
export const canon = (c) => c.poly ? { kind: 'poly', cx: c.cx, cz: c.cz, rot: c.rot || 0, pts: c.lp.map((p) => [p[0], p[1]]), h: c.h ?? 5 }
  : c.r !== undefined ? { kind: 'circle', cx: c.cx, cz: c.cz, r: c.r, h: c.h ?? 5 }
  : c.ob ? { kind: 'box', cx: c.cx, cz: c.cz, w: c.hw * 2, d: c.hd * 2, rot: Math.atan2(c.s, c.c), h: c.h ?? 5 }
    : { kind: 'box', cx: (c.x0 + c.x1) / 2, cz: (c.z0 + c.z1) / 2, w: c.x1 - c.x0, d: c.z1 - c.z0, rot: 0, h: c.h ?? 5 };
const SHAPE_KEYS = ['poly', 'lp', 'rot', 'cx', 'cz', 'r', 'x0', 'x1', 'z0', 'z1', 'hw', 'hd', 'c', 's', 'ob', 'h'];
export function toEngine(q, flags = {}) {
  const f = {}; for (const k in flags) if (!SHAPE_KEYS.includes(k) && k[0] !== '_') f[k] = flags[k];
  if (q.kind === 'circle') return { cx: q.cx, cz: q.cz, r: q.r, h: q.h, ...f };
  if (q.kind === 'poly') return { ...polyEngine(q), ...f };
  const s = Math.sin(q.rot || 0), c = Math.cos(q.rot || 0);
  if (Math.abs(s) < 0.01 || Math.abs(c) < 0.01) {
    const sw = Math.abs(s) > 0.5 ? q.d : q.w, sd = Math.abs(s) > 0.5 ? q.w : q.d;
    return { x0: q.cx - sw / 2, x1: q.cx + sw / 2, z0: q.cz - sd / 2, z1: q.cz + sd / 2, h: q.h, ...f };
  }
  return { ob: true, cx: q.cx, cz: q.cz, hw: q.w / 2, hd: q.d / 2, c, s, h: q.h, ...f };
}
/** Apply a group transform to a canonical shape (rotate about the anchor, then move). */
const sc = (G) => (G && G.s ? G.s : 1);
const scaleQ = (q, k) => { const o = { ...q }; for (const f of ['w', 'd', 'r', 'h']) if (o[f] !== undefined) o[f] *= k; if (o.pts) o.pts = o.pts.map(([x, z]) => [x * k, z * k]); return o; };
const stretched = (G) => !!G && ((G.sx || 1) !== 1 || (G.sz || 1) !== 1);
function stretchRel(G, rx, rz, inv) {   // rel to the anchor, before the group's turn; stretch along (sa) axes
  if (!stretched(G)) return [rx, rz];
  const a = G.sa || 0, ux = Math.cos(a), uz = -Math.sin(a), vx = Math.sin(a), vz = Math.cos(a);
  const sx = inv ? 1 / (G.sx || 1) : G.sx || 1, sz = inv ? 1 / (G.sz || 1) : G.sz || 1;
  const p = (rx * ux + rz * uz) * sx, w = (rx * vx + rz * vz) * sz;
  return [ux * p + vx * w, uz * p + vz * w];
}
/** Where a world point of a movable group is now (stretch, size, turn, move), and the way back. */
export function groupPt(G, x, z) {
  if (!G) return [x, z];
  const k = sc(G), c = Math.cos(G.r), s = Math.sin(G.r); let [rx, rz] = stretchRel(G, x - G.anchor.x, z - G.anchor.z); rx *= k; rz *= k;
  return [G.anchor.x + rx * c + rz * s + G.dx, G.anchor.z - rx * s + rz * c + G.dz];
}
export function groupPtInv(G, x, z) {
  if (!G) return [x, z];
  const k = sc(G), c = Math.cos(-G.r), s = Math.sin(-G.r), ax = x - G.dx - G.anchor.x, az = z - G.dz - G.anchor.z;
  const [rx, rz] = stretchRel(G, (ax * c + az * s) / k, (-ax * s + az * c) / k, true);
  return [G.anchor.x + rx, G.anchor.z + rz];
}
function xformStretched(q, G, inv) {
  const f = inv ? groupPtInv : groupPt, k = inv ? 1 / sc(G) : sc(G), dr = inv ? -G.r : G.r, [cx, cz] = f(G, q.cx, q.cz);
  const sx = G.sx || 1, sz = G.sz || 1, e = inv ? -1 : 1;
  if (q.kind === 'circle') return { ...q, cx, cz, r: q.r * k * Math.sqrt(sx * sz) ** e, h: q.h !== undefined ? q.h * k : q.h };
  if (q.kind === 'box') {
    const rel = (q.rot || 0) - (inv ? G.r : 0) - (G.sa || 0), cs = Math.abs(Math.cos(rel)), sn = Math.abs(Math.sin(rel));
    if (cs > 0.999 || sn > 0.999) {
      const fw = (cs > 0.999 ? sx : sz) ** e, fd = (cs > 0.999 ? sz : sx) ** e;
      return { ...q, cx, cz, w: q.w * fw * k, d: q.d * fd * k, h: q.h !== undefined ? q.h * k : q.h, rot: (q.rot || 0) + dr };
    }
  }
  const P = polyEngine(q.kind === 'box' ? boxToPoly(q) : q).poly.map(([x, z]) => f(G, x, z)), o = { ...q, ...polyFromWorld(P, q.h !== undefined ? q.h * k : 3) };
  delete o.w; delete o.d; if (q.area) o.area = q.area * k * k * (sx * sz) ** e;
  return o;
}
const boxToPoly = (q) => { const hw = q.w / 2, hd = q.d / 2; return { kind: 'poly', cx: q.cx, cz: q.cz, rot: q.rot || 0, pts: [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]], h: q.h }; };
export function xformCanon(q, G) {
  if (stretched(G)) return xformStretched(q, G, false);
  if (!G || (!G.dx && !G.dz && !G.r && sc(G) === 1)) return { ...q };
  const k = sc(G), c = Math.cos(G.r), s = Math.sin(G.r), rx = (q.cx - G.anchor.x) * k, rz = (q.cz - G.anchor.z) * k;
  return { ...scaleQ(q, k), cx: G.anchor.x + rx * c + rz * s + G.dx, cz: G.anchor.z - rx * s + rz * c + G.dz, rot: (q.rot || 0) + (q.kind !== 'circle' ? G.r : 0) };
}
export function unxformCanon(q, G) {
  if (stretched(G)) return xformStretched(q, G, true);
  if (!G || (!G.dx && !G.dz && !G.r && sc(G) === 1)) return { ...q };
  const k = sc(G), c = Math.cos(-G.r), s = Math.sin(-G.r), rx = q.cx - G.dx - G.anchor.x, rz = q.cz - G.dz - G.anchor.z;
  return { ...scaleQ(q, 1 / k), cx: G.anchor.x + (rx * c + rz * s) / k, cz: G.anchor.z + (-rx * s + rz * c) / k, rot: (q.rot || 0) - (q.kind !== 'circle' ? G.r : 0) };
}
/** World-space canonical shape of a collider model entry as it is now. */
export function liveCanon(m) { return xformCanon(m.ov || canon(m.orig), groups[m.grp]); }

function cid(c, used) {
  const k = (c.poly ? 'p' : c.r !== undefined ? 'c' : 'b') + Math.round((c.r !== undefined || c.ob || c.poly ? c.cx : (c.x0 + c.x1) / 2) * 10) + '_' + Math.round((c.r !== undefined || c.ob || c.poly ? c.cz : (c.z0 + c.z1) / 2) * 10);
  let id = k, n = 1; while (used.has(id)) id = k + '~' + (++n); used.add(id); return id;
}
export function footprintDist(c, x, z) {
  // distance from (x,z) to collider footprint (0 inside)
  if (c.r !== undefined) return Math.max(0, Math.hypot(x - c.cx, z - c.cz) - c.r);
  if (c.poly) return polyDist(c.poly, x, z);
  if (c.ob) { const dx = x - c.cx, dz = z - c.cz, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; return Math.hypot(Math.max(0, Math.abs(lx) - c.hw), Math.max(0, Math.abs(lz) - c.hd)); }
  return Math.hypot(Math.max(0, c.x0 - x, x - c.x1), Math.max(0, c.z0 - z, z - c.z1));
}
const area = (c) => (c.r !== undefined ? Math.PI * c.r * c.r : c.ob ? 4 * c.hw * c.hd : (c.x1 - c.x0) * (c.z1 - c.z0));
const thin = (c) => c.r === undefined && Math.min(c.ob ? c.hw * 2 : c.x1 - c.x0, c.ob ? c.hd * 2 : c.z1 - c.z0) < 0.7;

// spatial hash over group-defining colliders (a group's first collider, plus every building part) for fast lookups
const GCELL = 10; let gHash = new Map();
const gk = (i, j) => i * 100003 + j;
function hashGroups() {
  gHash = new Map();
  for (let g = 1; g < groups.length; g++) for (const ci of groups[g].cols) {
    const c = colModel[ci].orig; if (ci !== groups[g].cols[0] && !c.bld) continue;
    const [a, b, d, e] = bounds(c, 3.5);
    for (let i = Math.floor(a / GCELL); i <= Math.floor(b / GCELL); i++) for (let j = Math.floor(d / GCELL); j <= Math.floor(e / GCELL); j++) {
      const k = gk(i, j); (gHash.get(k) || gHash.set(k, []).get(k)).push(ci);
    }
  }
}
function bounds(c, m = 0) {
  if (c.r !== undefined) return [c.cx - c.r - m, c.cx + c.r + m, c.cz - c.r - m, c.cz + c.r + m];
  if (c.ob) { const ex = c.hw * Math.abs(c.c) + c.hd * Math.abs(c.s), ez = c.hw * Math.abs(c.s) + c.hd * Math.abs(c.c); return [c.cx - ex - m, c.cx + ex + m, c.cz - ez - m, c.cz + ez + m]; }
  return [c.x0 - m, c.x1 + m, c.z0 - m, c.z1 + m];
}
/** Which movable group owns something at x,z (original placement), or 0. */
export function groupAt(x, z, margins = true) {
  const l = gHash.get(gk(Math.floor(x / GCELL), Math.floor(z / GCELL))); if (!l) return 0;
  let best = 0, bd = 1e9, ba = 1e9;
  for (const ci of l) {
    const c = colModel[ci].orig, bld = !!c.bld;
    const margin = !margins ? 0.3 : bld ? 3 : c.r !== undefined ? Math.max(c.r * 0.6, 1.2) : c.brk ? 0.15 : 0.7;   // breakable fences: only their own panels + posts
    const d = footprintDist(c, x, z); if (d > margin) continue;
    const pri = d - (bld ? 0.5 : 0), a = area(c);
    if (pri < bd - 1e-6 || (Math.abs(pri - bd) < 1e-6 && a < ba)) { best = colModel[ci].grp; bd = pri; ba = a; }
  }
  return best;
}
/** Is (x,z) on a building's footprint (for flat pieces like floors and lots that should move with it)? */
function bldAt(x, z) {
  const l = gHash.get(gk(Math.floor(x / GCELL), Math.floor(z / GCELL))); if (!l) return 0;
  for (const ci of l) { const c = colModel[ci].orig; if (c.bld && footprintDist(c, x, z) <= 0.3) return colModel[ci].grp; }
  return 0;
}

// ---------- ground pads (diet, 2026-12-20: "move around, insert or delete concrete/asphalt/etc. pads located underneath
// buildings like those in Rosie's Diner") ----------
// Every flat rectangle of a paving material (lots, slabs, walks, alleys) that is bigger than the building it may sit under
// becomes its own movable group: the editor picks it like a building (move, turn, size, remove). Paint and small flat bits
// lying on a pad (parking stripes, markings) join the smallest pad under them so they travel with it.
const PAD_KEYS = new Set(['asphalt', 'sidewalk', 'ms_walk', 'rd_lot', 'dirt', 'plain', 'gravel', 'concrete', 'brick', 'ms_trim', 'wood', 'grass', 'leaves']);   // leaves: the lake's lily pads
export const pads = [];   // group indices of pads
export const lines = [];  // group indices of painted marks (parking lines, lead-in lines) that ride on a pad
function markRectOf(g) {   // the smallest rectangle around a small flat piece (a painted line: a thin box)
  const p = g.attributes.position, n = p.count; let best = null;
  for (let i = 0; i + 1 < n; i++) {
    let ux = p.getX(i + 1) - p.getX(i), uz = p.getZ(i + 1) - p.getZ(i); const L = Math.hypot(ux, uz); if (L < 0.05) continue; ux /= L; uz /= L;
    const vx = -uz, vz = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let j = 0; j < n; j++) { const x = p.getX(j), z = p.getZ(j), u = x * ux + z * uz, v = x * vx + z * vz; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const w = u1 - u0, d = v1 - v0; if (best && w * d >= best.area - 1e-6) continue;
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    best = { kind: 'box', cx: cu * ux + cv * vx, cz: cu * uz + cv * vz, w, d, rot: Math.atan2(-uz, ux), h: 0.05, area: w * d };
  }
  return best;
}
function rectOf(g) {   // an oriented rectangle that the triangles fill exactly, or null
  const p = g.attributes.position, n = p.count; if (n < 6) return null;
  let area = 0;
  for (let i = 0; i + 2 < n; i += 3) area += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i))) / 2;
  for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) {   // one of the first triangle's edges runs along a side
    let ux = p.getX(b) - p.getX(a), uz = p.getZ(b) - p.getZ(a); const L = Math.hypot(ux, uz); if (L < 1e-4) continue; ux /= L; uz /= L;
    const vx = -uz, vz = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let i = 0; i < n; i++) { const x = p.getX(i), z = p.getZ(i), u = x * ux + z * uz, v = x * vx + z * vz; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
    const w = u1 - u0, d = v1 - v0; if (w * d < 1e-3 || Math.abs(area - w * d) > 0.04 * w * d) continue;
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    return { kind: 'box', cx: cu * ux + cv * vx, cz: cu * uz + cv * vz, w, d, rot: Math.atan2(-uz, ux), h: 0.1, area };
  }
  return null;
}
/** Any other flat shape (a triangular plaza, an L-shaped walk): its outline as a convex polygon. */
function hullOf(g) {
  const p = g.attributes.position, n = p.count; if (n < 3 || n > 600) return null;
  let area = 0;
  for (let i = 0; i + 2 < n; i += 3) area += Math.abs((p.getX(i + 1) - p.getX(i)) * (p.getZ(i + 2) - p.getZ(i)) - (p.getX(i + 2) - p.getX(i)) * (p.getZ(i + 1) - p.getZ(i))) / 2;
  const P = []; for (let i = 0; i < n; i++) P.push([Math.round(p.getX(i) * 100) / 100, Math.round(p.getZ(i) * 100) / 100]);
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const H = lo.slice(0, -1).concat(up.slice(0, -1)); if (H.length < 3) return null;
  let ha = 0; for (let i = 0, j = H.length - 1; i < H.length; j = i++) ha += (H[j][0] * H[i][1] - H[i][0] * H[j][1]) / 2;
  if (Math.abs(Math.abs(ha) - area) > 0.08 * area) return null;   // not convex (an L or a ring): leave it alone
  const q = polyFromWorld(H, 0.1); q.area = area; return q;
}
const inPad = (q, x, z) => (q.kind === 'poly' ? polyDist(polyEngine(q).poly, x, z) === 0 : inRect(q, x, z));
const inRect = (q, x, z, m = 0) => { const c = Math.cos(q.rot), s = Math.sin(q.rot), dx = x - q.cx, dz = z - q.cz; return Math.abs(dx * c - dz * s) <= q.w / 2 + m && Math.abs(dx * s + dz * c) <= q.d / 2 + m; };
function findPads(buckets) {
  pads.length = 0; const used = new Set(groups.map((G) => G && G.id));
  for (const [key, list] of Object.entries(buckets)) {
    if (!PAD_KEYS.has(key)) continue;
    for (const g of list) {
      const p = g.attributes.position; if (p.count > 600) continue;
      let y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (y1 - y0 >= 0.05 || y1 >= 0.3) continue;
      const q = rectOf(g) || hullOf(g); const lily = key === 'leaves'; if (!q || q.area < (lily ? 0.5 : 3) || q.area >= (key === 'grass' || key === 'dirt' ? 2500 : 1500)) continue;   // under 1500 m2 the land under it is levelled (flat mask), so one anchor height fits
      const b = bldAt(q.cx, q.cz);
      if (b) {   // a floor slab inside its building stays with the building
        const B = colModel[groups[b].cols[0]].orig, [a0, a1, b0, b1] = bounds(B, 1);
        if ((a1 - a0) * (b1 - b0) >= q.area * 0.9) continue;
      }
      let id = `pad:${key}:${Math.round(q.cx)},${Math.round(q.cz)}`; while (used.has(id)) id += '+'; used.add(id);
      groups.push({ id, anchor: { x: q.cx, z: q.cz }, cols: [], dx: 0, dz: 0, r: 0, s: 1, hide: false, label: lily ? 'lily pad' : key === 'grass' ? 'lawn' : key + ' pad', pad: q, tint: tintOf(g) });
      g.userData.padG = groups.length - 1; pads.push(groups.length - 1);
    }
  }
  // painted marks on a pad (diet, 2026-12-21: "paint and remove parking lines"): each its own small group that rides on
  // the pad (applyGroups copies the pad's transform), so it can be picked, nudged or removed on its own
  lines.length = 0;
  for (const [g, most] of [...(buckets.plain || []).map((g) => [g, 3]), ...(buckets.lamp || []).map((g) => [g, 6])]) {   // lamp: the ball field's white lines
    const p = g.attributes.position; if (p.count > 48 || g.userData.padG) continue;
    let y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (y1 - y0 >= 0.05 || y1 >= 0.15) continue;
    const q = markRectOf(g); if (!q || q.area >= most || Math.min(q.w, q.d) > 1.5) continue;
    const par = padAt(q.cx, q.cz, q.area); if (!par && (Math.min(q.w, q.d) > 0.5 || bldAt(q.cx, q.cz))) continue;   // off any pad: only thin lines, and not inside a building
    let id = `line:${Math.round(q.cx * 10)},${Math.round(q.cz * 10)}`; while (used.has(id)) id += '+'; used.add(id);
    groups.push({ id, anchor: { x: q.cx, z: q.cz }, cols: [], dx: 0, dz: 0, r: 0, s: 1, hide: false, label: Math.min(q.w, q.d) < 0.5 ? 'painted line' : 'painted mark', pad: q, line: true, was: par ? { id: groups[par].id, anchor: groups[par].anchor } : null });
    g.userData.padG = groups.length - 1; lines.push(groups.length - 1);
  }
}
// Things standing against a building (diet, 2026-12-22: "trying to select these dumpsters and boxes behind the buildings on
// main street selects everything else but them"): dumpsters, crates, bins, planters, benches... Their colliders joined the
// building's group; each that owns whole pieces of geometry gets a group of its own. It rides on the building (G.parent, see
// applyGroups) until it is edited itself, then ownGroup() lets go of it. Kept out of the groupAt() hash, so doors, lights
// and wall pieces still find their building.
function findKids(buckets, late) {
  const kids = [];
  for (const [i] of late) {
    const m = colModel[i], c = m.orig; if (c.bld || !m.grp) continue;
    const q = canon(c); if (q.kind === 'poly' || Math.max(q.w || 2 * q.r, q.d || 0) > 4 || (q.h > 2.6 && !c.nm) || c.one) continue;   // porches and posts stay with the building
    kids.push({ i, c, q, b: bounds(c, 0.35), a: area(c), geos: [] });
  }
  for (const list of Object.values(buckets)) for (const g of list) {
    const o = g.userData.o; if (!o) continue;
    const near = kids.filter((k) => o[0] >= k.b[0] && o[0] <= k.b[1] && o[1] >= k.b[2] && o[1] <= k.b[3]); if (!near.length) continue;
    const p = g.attributes.position; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (y1 < 0.05 || (y1 - y0 < 0.05 && y1 < 0.3)) continue;   // ground pieces are pads and markings
    const k = near.filter((k) => x0 >= k.b[0] && x1 <= k.b[1] && z0 >= k.b[2] && z1 <= k.b[3] && y1 <= k.q.h + 0.8).sort((a, b) => a.a - b.a)[0];
    if (k) k.geos.push(g);
  }
  for (const k of kids) {
    if (!k.geos.length) continue;
    const m = colModel[k.i], P = groups[m.grp];
    P.cols.splice(P.cols.indexOf(k.i), 1);
    groups.push({ id: m.id, anchor: { x: k.q.cx, z: k.q.cz }, cols: [k.i], dx: 0, dz: 0, r: 0, s: 1, hide: false, label: k.c.nm || 'object', kid: true, was: P.was || { id: P.id, anchor: P.anchor } });
    m.grp = groups.length - 1;
    for (const g of k.geos) g.userData.kidG = m.grp;
  }
}
/** An edit of a thing that rides on its building: from now on it stands on its own, where it is now. */
export function ownGroup(G) { if (G && G.par0 && G.parent) { G.parent = 0; G.odx = G.odz = 0; } return G; }
/** Hidden (or knocked over), itself or with the building / lot it rides on. */
export const groupOff = (G) => !!G && !!(G.hide || G.broken || (G.parent && (groups[G.parent].hide || groups[G.parent].broken)));
/** The paving's own tint (its vertex colour) as '#rrggbb': a copied pad keeps it. */
function tintOf(g) { const c = g.attributes.color; return c ? '#' + new THREE.Color(c.getX(0), c.getY(0), c.getZ(0)).getHexString() : '#ffffff'; }
/** The smallest pad under a small flat piece (stripes, markings): it moves with that pad. */
function padAt(x, z, area) {
  let best = 0, ba = 1e9;
  for (const gi of pads) { const q = groups[gi].pad; if (q.area <= area || q.area >= ba) continue; if (inPad(q, x, z)) { best = gi; ba = q.area; } }
  return best;
}
/** The live rectangle of a pad group (after editor moves). */
export function boxRect(gi) { const G = groups[gi]; return G && G.box ? xformCanon(G.box, G) : null; }
/** The live shapes a group is picked and outlined by: its pad, its box, or its colliders (the first one still counts when the
 *  editor removed them all, so a thing without colliders can still be picked). */
export function groupShapes(gi) {
  const G = groups[gi]; if (!G) return [];
  if (G.pad) return [padRect(gi)];
  if (G.box) return [boxRect(gi)];
  const l = G.cols.map((i) => colModel[i]).filter((m) => !m.del); return (l.length ? l : G.cols.slice(0, 1).map((i) => colModel[i])).map(liveCanon);
}
export function padRect(gi) { const G = groups[gi]; return G && G.pad ? xformCanon(G.pad, G) : null; }

// ---------- world preparation (called by world.js before merging) ----------
const DECALS = new Set(['shadow', 'shadowR', 'puddle', 'creek', 'graffiti', 'posterCat', 'posterHoa']);
export const worldInfo = { flatRects: 0, groups: 0, flatGeos: 0, hilly: 0, maxH: 0 };

export function prepareWorld(buckets, ctx) {
  RELIEF = ctx.relief || null;
  COLS = ctx.colliders; rebuildGrid = ctx.rebuildGrid || rebuildGrid; gridPatch = ctx.gridPatch || null;
  // 1. collider models + groups
  const used = new Set();
  COLS.forEach((c) => colModel.push({ id: cid(c, used), orig: { ...c }, grp: 0 }));
  const bldIdx = [];
  colModel.forEach((m, i) => { if (m.orig.bld) bldIdx.push(i); });
  const parent = (m) => {   // small colliders hugging a building join it
    if (m.orig.bld || m.orig.water || m.orig.brk) return -1;   // breakables always own their group (breaking one never hides a building)
    let best = -1, bd = 1.01;
    for (const i of bldIdx) {
      const b = colModel[i].orig, [cx, cz] = m.orig.r !== undefined || m.orig.ob ? [m.orig.cx, m.orig.cz] : [(m.orig.x0 + m.orig.x1) / 2, (m.orig.z0 + m.orig.z1) / 2];
      const d = footprintDist(b, cx, cz); if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  const late = [];
  // building parts that touch (a church and its steeple, a store and its wing) form one group
  // unless they were built as separate ones (asBuilding() in world.js): shops in a row share walls, not a group
  const root = colModel.map((_, i) => i), find = (i) => (root[i] === i ? i : (root[i] = find(root[i])));
  const root0 = root.slice(), find0 = (i) => (root0[i] === i ? i : (root0[i] = find0(root0[i])));   // as edits before v 3 knew them
  for (let a = 0; a < bldIdx.length; a++) for (let b = a + 1; b < bldIdx.length; b++) {
    const A = colModel[bldIdx[a]].orig, B = colModel[bldIdx[b]].orig, ca = canon(A), cb = canon(B);
    if (Math.hypot(ca.cx - cb.cx, ca.cz - cb.cz) > 40) continue;
    const [bx0, bx1, bz0, bz1] = bounds(B);
    const pts = [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1], [cb.cx, cb.cz], [(bx0 + bx1) / 2, bz0], [(bx0 + bx1) / 2, bz1], [bx0, (bz0 + bz1) / 2], [bx1, (bz0 + bz1) / 2]];
    if (pts.some(([x, z]) => footprintDist(A, x, z) < 0.6) || footprintDist(B, ca.cx, ca.cz) < 0.6) { root0[find0(bldIdx[b])] = find0(bldIdx[a]); if (A.sc === B.sc) root[find(bldIdx[b])] = find(bldIdx[a]); }
  }
  // things built with asOne() (world.js): every collider of it goes to one group, led by its first building part or solid one
  const lead = new Map();
  for (const w of [(c) => c.bld, (c) => !c.ng, () => true]) colModel.forEach((m, i) => { const c = m.orig; if (c.one && !c.water && w(c) && !lead.has(c.one)) lead.set(c.one, i); });
  for (const i of bldIdx) { const o = colModel[i].orig.one; if (o && lead.get(o) !== i) { const a = find(lead.get(o)), b = find(i); if (a !== b) root[Math.max(a, b)] = Math.min(a, b); const a0 = find0(lead.get(o)), b0 = find0(i); if (a0 !== b0) root0[Math.max(a0, b0)] = Math.min(a0, b0); } }
  for (const [o, i] of lead) lead.set(o, find(i));
  colModel.forEach((m, i) => {
    if (m.orig.water) return;
    const L = m.orig.one ? lead.get(m.orig.one) : -1;
    if (L >= 0 && L !== i && !m.orig.bld) { late.push([i, find(L)]); return; }
    if (m.orig.ng && L < 0) return;   // ng: countryside scenery; loose.js groups it (kept out of the groupAt() lookups)
    if (m.orig.bld && find(i) !== i) { late.push([i, find(i)]); return; }
    const p = L === i ? -1 : parent(m);
    if (p >= 0) { late.push([i, find(p)]); return; }
    const c = canon(m.orig);
    groups.push({ id: m.id, anchor: { x: c.cx, z: c.cz }, cols: [i], dx: 0, dz: 0, r: 0, s: 1, hide: false, label: m.orig.bld ? 'building' : m.orig.tree ? 'tree' : m.orig.brk === 'fence' || m.orig.brk === 'gate' || m.orig.brk === 'sign' ? m.orig.brk : m.orig.nm ? m.orig.nm : c.kind === 'circle' ? 'post / round prop' : 'prop' });
    m.grp = groups.length - 1;
  });
  for (const [i, p] of late) { const g = colModel[p].grp; if (!g) continue; colModel[i].grp = g; groups[g].cols.push(i); }
  for (const i of bldIdx) { const G = groups[colModel[i].grp], i0 = find0(i); if (!G || G.cols[0] !== i || i0 === i) continue; const q = canon(colModel[i0].orig); G.was = { id: colModel[i0].id, anchor: { x: q.cx, z: q.cz } }; }
  hashGroups();
  findKids(buckets, late);
  findPads(buckets);
  const oneG = new Map(); for (const [o, i] of lead) if (colModel[find(i)].grp) { const g = colModel[find(i)].grp; oneG.set(o, g); if (!colModel[i].orig.bld) groups[g].label = o.replace(/ -?\d+,-?\d+( #\d+)?$/, ''); }
  oneGroups = oneG;
  const scopeG = new Map(); for (const i of bldIdx) { const c = colModel[i].orig; if (c.sc && !scopeG.has(c.sc)) scopeG.set(c.sc, colModel[i].grp); }
  findLoose(buckets, oneG, (m) => { const p = parent(m); return p >= 0 ? colModel[find(p)].grp : 0; }, scopeG, ctx.boards || []);
  decks = floorLinks(floors, oneG, bldAt);
  const shOwner = shadowOwner();
  worldInfo.groups = groups.length - 1;

  // 2. tag geometry, find flat features
  const rects = [];
  for (const [key, list] of Object.entries(buckets)) {
    for (let li = 0; li < list.length; li++) {
      let g = list[li];
      const p = g.attributes.position, n = p.count;
      let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const flat = y1 - y0 < 0.05 && y1 < 0.3 && !g.userData.rigid;
      if (flat && x1 - x0 > 300 && z1 - z0 > 300 && !ctx.ground) { list.splice(li--, 1); ctx.ground = { key, g }; continue; }   // the base ground plane: replaced by the terrain mesh
      if (flat) {
        g = subdivide(g, 2.9); list[li] = g;
        const [ox, oz] = g.userData.o || [(x0 + x1) / 2, (z0 + z1) / 2];
        const sh = key === 'shadow' || key === 'shadowR', fg = g.userData.padG || (g.userData.one && oneG.get(g.userData.one)) || (sh && shOwner(ox, oz)) || (DECALS.has(key) && key !== 'shadow' && key !== 'shadowR' ? 0 : bldAt(ox, oz) || padAt(ox, oz, (x1 - x0) * (z1 - z0)));
        const q = g.attributes.position, a = new Float32Array(q.count * 3);
        for (let i = 0; i < q.count; i++) { a[i * 3] = fg ? groups[fg].anchor.x : q.getX(i); a[i * 3 + 1] = fg ? groups[fg].anchor.z : q.getZ(i); a[i * 3 + 2] = fg ? -(fg + 1) : -1; }
        g.setAttribute('tanc', new THREE.BufferAttribute(a, 3));
        if (!DECALS.has(key) && (x1 - x0) * (z1 - z0) < 1500) rects.push(g);   // big ground covers (forest floor, park lawn) may roll
        worldInfo.flatGeos++;
      } else {
        const [ox, oz] = g.userData.o || [(x0 + x1) / 2, (z0 + z1) / 2];
        const gi = g.userData.kidG || groupAt(ox, oz), own = gi && (g.userData.ownA || (groups[gi].cols.length && colModel[groups[gi].cols[0]].orig.own));   // own: pieces keep their own ground anchor (field fences on hills)
        const ax = gi && !own ? groups[gi].anchor.x : ox, az = gi && !own ? groups[gi].anchor.z : oz;
        const a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { a[i * 3] = ax; a[i * 3 + 1] = az; a[i * 3 + 2] = gi; }
        g.setAttribute('tanc', new THREE.BufferAttribute(a, 3));
      }
    }
  }
  // 3. flat mask -> base hills
  const flat = new Uint8Array(TN * TN);
  const mark = (x, z) => { const i = Math.round((x - TX0) / TCELL), j = Math.round((z - TZ0) / TCELL); if (i >= 0 && j >= 0 && i < TN && j < TN) flat[j * TN + i] = 1; };
  const fillTri = (ax, az, bx, bz, cx, cz) => {
    const i0 = Math.floor((Math.min(ax, bx, cx) - TX0) / TCELL), i1 = Math.ceil((Math.max(ax, bx, cx) - TX0) / TCELL);
    const j0 = Math.floor((Math.min(az, bz, cz) - TZ0) / TCELL), j1 = Math.ceil((Math.max(az, bz, cz) - TZ0) / TCELL);
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) return;
    for (let j = Math.max(0, j0); j <= Math.min(TN - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(TN - 1, i1); i++) {
      const x = TX0 + i * TCELL, z = TZ0 + j * TCELL;
      const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      if (l1 >= -0.15 && l2 >= -0.15 && 1 - l1 - l2 >= -0.15) flat[j * TN + i] = 1;
    }
    mark(ax, az); mark(bx, bz); mark(cx, cz);
  };
  for (const g of rects) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) fillTri(p.getX(i), p.getZ(i), p.getX(i + 1), p.getZ(i + 1), p.getX(i + 2), p.getZ(i + 2)); }
  worldInfo.flatRects = rects.length;
  for (const m of colModel) {
    const c = m.orig; if (thin(c) || c.nf || (c.r !== undefined && c.r < 1.2 && !c.water)) continue;   // nf: outcrops and the edge walls sit on the land, never level it
    const [a, b, d, e] = bounds(c, 0.8);
    for (let j = Math.max(0, Math.floor((d - TZ0) / TCELL)); j <= Math.min(TN - 1, Math.ceil((e - TZ0) / TCELL)); j++) for (let i = Math.max(0, Math.floor((a - TX0) / TCELL)); i <= Math.min(TN - 1, Math.ceil((b - TX0) / TCELL)); i++) {
      if (footprintDist(c, TX0 + i * TCELL, TZ0 + j * TCELL) <= 0.8) flat[j * TN + i] = 1;
    }
  }
  if (ctx.EDGES) for (const e of ctx.EDGES) {
    const A = ctx.NODES[e.a], B = ctx.NODES[e.b], hw = e.w / 2 + 1.5;
    const i0 = Math.floor((Math.min(A.x, B.x) - hw - TX0) / TCELL), i1 = Math.ceil((Math.max(A.x, B.x) + hw - TX0) / TCELL);
    const j0 = Math.floor((Math.min(A.z, B.z) - hw - TZ0) / TCELL), j1 = Math.ceil((Math.max(A.z, B.z) + hw - TZ0) / TCELL);
    const L2 = (B.x - A.x) ** 2 + (B.z - A.z) ** 2 || 1;
    for (let j = Math.max(0, j0); j <= Math.min(TN - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(TN - 1, i1); i++) {
      const x = TX0 + i * TCELL, z = TZ0 + j * TCELL, t = clampi(((x - A.x) * (B.x - A.x) + (z - A.z) * (B.z - A.z)) / L2, 0, 1);
      if (Math.hypot(x - A.x - t * (B.x - A.x), z - A.z - t * (B.z - A.z)) <= hw) flat[j * TN + i] = 1;
    }
  }
  // the jailbreak cell block is built at world (-330, -330) (jailbreak.js JX/JZ, ~15 x 13 m, floor at y 0): keep the ground
  // flat under it, or the countryside hills poke grass up through the cell floor and hide the fly (diet 2026-11-27)
  for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const x = TX0 + i * TCELL, z = TZ0 + j * TCELL; if (x < -316 && z < -316) flat[j * TN + i] = 1; }
  if (ctx.inLake) for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) if (ctx.inLake(TX0 + i * TCELL, TZ0 + j * TCELL, 1.15)) flat[j * TN + i] = 1;
  // chamfer distance transform (cells) from flat features
  const D = new Float32Array(TN * TN);
  for (let k = 0; k < D.length; k++) D[k] = flat[k] ? 0 : 1e6;
  const R2 = Math.SQRT2;
  for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
    const k = j * TN + i; let v = D[k];
    if (i > 0) v = Math.min(v, D[k - 1] + 1);
    if (j > 0) { v = Math.min(v, D[k - TN] + 1); if (i > 0) v = Math.min(v, D[k - TN - 1] + R2); if (i < TN - 1) v = Math.min(v, D[k - TN + 1] + R2); }
    D[k] = v;
  }
  for (let j = TN - 1; j >= 0; j--) for (let i = TN - 1; i >= 0; i--) {
    const k = j * TN + i; let v = D[k];
    if (i < TN - 1) v = Math.min(v, D[k + 1] + 1);
    if (j < TN - 1) { v = Math.min(v, D[k + TN] + 1); if (i < TN - 1) v = Math.min(v, D[k + TN + 1] + R2); if (i > 0) v = Math.min(v, D[k + TN - 1] + R2); }
    D[k] = v;
  }
  for (let k = 0; k < D.length; k++) flatMask[k] = smooth(1.5, 20, D[k] * TCELL);
  computeBase(); recompute();
  let hilly = 0, mx = 0; for (let k = 0; k < H.length; k++) { if (flatMask[k] > 0.5) hilly++; mx = Math.max(mx, Math.abs(H[k])); }
  worldInfo.hilly = hilly / H.length; worldInfo.maxH = mx;
}

/** The terrain ground mesh: indexed grids on the height samples in 8x8 tiles (~85 m) so the camera culls what it can't see,
 *  each with three levels of detail (every sample, every 2nd, every 4th) picked by distance in beforeRender. Every level hangs
 *  a short skirt from its border, so neighbouring tiles at different levels never show a crack. */
const groundTiles = [];
export function makeGroundMesh(material, uvTile = 6) {
  const root = new THREE.Group(); root.userData.noLift = true; root.userData.ground = true;
  const T = 8, step = (TN - 1) / T;
  groundTiles.length = 0;
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
    const i0 = Math.round(ti * step), i1 = Math.round((ti + 1) * step), j0 = Math.round(tj * step), j1 = Math.round((tj + 1) * step);
    const nx = i1 - i0, nz = j1 - j0, W = nx + 1, nv = W * (nz + 1);
    // grid vertices, then a copy of every border vertex 2.5 m lower (the skirt)
    const border = []; for (let i = 0; i <= nx; i++) border.push([i, 0]); for (let j = 1; j <= nz; j++) border.push([nx, j]);
    for (let i = nx - 1; i >= 0; i--) border.push([i, nz]); for (let j = nz - 1; j >= 1; j--) border.push([0, j]);
    const tot = nv + border.length, pos = new Float32Array(tot * 3), nor = new Float32Array(tot * 3), uv = new Float32Array(tot * 2), col = new Float32Array(tot * 3).fill(1), a = new Float32Array(tot * 3);
    const put = (v, i, j, y) => { const x = TX0 + (i0 + i) * TCELL, z = TZ0 + (j0 + j) * TCELL; pos.set([x, y, z], v * 3); nor[v * 3 + 1] = 1; uv.set([x / uvTile, -z / uvTile], v * 2); a.set([x, z, -1], v * 3); };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) put(j * W + i, i, j, 0);
    const skirtOf = new Map(); border.forEach(([i, j], k) => { put(nv + k, i, j, -2.5); skirtOf.set(j * W + i, nv + k); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('tanc', new THREE.BufferAttribute(a, 3));
    const lods = [1, 2, 4].map((sp) => {
      const cols = [], rows = []; for (let i = 0; i < nx; i += sp) cols.push(i); cols.push(nx); for (let j = 0; j < nz; j += sp) rows.push(j); rows.push(nz);
      const idx = [];
      for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < cols.length - 1; c++) {
        const A = rows[r] * W + cols[c], B = rows[r] * W + cols[c + 1], C = rows[r + 1] * W + cols[c], D = rows[r + 1] * W + cols[c + 1];
        idx.push(A, C, B, B, C, D);
      }
      const ring = [];
      for (const i of cols) ring.push(i);                                   // north edge, west -> east
      for (const j of rows.slice(1)) ring.push(j * W + nx);                 // east edge, north -> south
      for (const i of cols.slice(0, -1).reverse()) ring.push(nz * W + i);   // south edge, east -> west
      for (const j of rows.slice(1, -1).reverse()) ring.push(j * W);        // west edge, south -> north
      for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length], ps = skirtOf.get(p), qs = skirtOf.get(q); idx.push(p, q, ps, q, qs, ps); }
      return new THREE.BufferAttribute(nv + border.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1);
    });
    g.setIndex(lods[0]);
    const m = new THREE.Mesh(g, material);
    m.userData.noLift = true; m.userData.ground = true; m.matrixAutoUpdate = false;
    cullBounds(m, 0);
    groundTiles.push({ m, g, lods, lod: 0, cx: TX0 + (i0 + nx / 2) * TCELL, cz: TZ0 + (j0 + nz / 2) * TCELL });
    root.add(m);
  }
  return root;
}
/** Pick each ground tile's level of detail from the camera's distance (called every frame from beforeRender). */
function groundLod(camera) {
  const x = camera.position.x, z = camera.position.z;
  for (const t of groundTiles) {
    const d = Math.max(0, Math.hypot(t.cx - x, t.cz - z) - 60);   // ~ distance to the tile's near side
    const l = d < 45 ? 0 : d < 110 ? 1 : 2;
    if (l !== t.lod) { t.lod = l; t.g.setIndex(t.lods[l]); }
  }
}

// ---------- chunks: the town plus eight countryside sectors, each merged and culled on its own ----------
/** The original town (chunk 0). Everything outside it is countryside, split into eight 45 degree sectors (chunks 1..8). */
export const TOWN = { x0: -152, x1: 152, z0: -132, z1: 152 };
export const inTown = (x, z) => x >= TOWN.x0 && x <= TOWN.x1 && z >= TOWN.z0 && z <= TOWN.z1;
export function chunkOf(x, z) { return inTown(x, z) ? 0 : 1 + ((Math.round(Math.atan2(z, x) / (Math.PI / 4)) + 8) % 8); }
/** Frustum-cull a terrain-draped world mesh: bounds from its flat vertices, padded for terrain height and editor moves. */
export function cullBounds(mesh, pad = 14) {
  const g = mesh.geometry; g.computeBoundingBox();
  let lo = 0, hi = 0; for (let k = 0; k < H.length; k++) { const h = H[k]; if (h < lo) lo = h; else if (h > hi) hi = h; }
  const b = g.boundingBox; b.min.x -= pad; b.min.z -= pad; b.max.x += pad; b.max.z += pad; b.min.y += lo - 12; b.max.y += hi + 12;   // room for sculpting
  g.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
  mesh.frustumCulled = true;
  return mesh;
}

/** Split triangles until no edge (in x,z) is longer than maxE. Works on non-indexed geometry. */
export function subdivide(g, maxE) {
  const names = Object.keys(g.attributes), A = names.map((k) => g.attributes[k]), sizes = A.map((a) => a.itemSize);
  const stride = sizes.reduce((s, v) => s + v, 0), pOff = names.indexOf('position') === 0 ? 0 : sizes.slice(0, names.indexOf('position')).reduce((s, v) => s + v, 0);
  const n = g.attributes.position.count; const out = [];
  const vert = (i) => { const v = new Float32Array(stride); let o = 0; A.forEach((a, k) => { for (let c = 0; c < sizes[k]; c++) v[o++] = a.array[i * sizes[k] + c]; }); return v; };
  const mid = (a, b) => { const v = new Float32Array(stride); for (let c = 0; c < stride; c++) v[c] = (a[c] + b[c]) / 2; return v; };
  const e2 = (a, b) => (a[pOff] - b[pOff]) ** 2 + (a[pOff + 2] - b[pOff + 2]) ** 2;
  const m2 = maxE * maxE; let any = false;
  const stack = [];
  for (let i = 0; i < n; i += 3) stack.push([vert(i), vert(i + 1), vert(i + 2)]);
  let guard = 0;
  while (stack.length) {
    const [a, b, c] = stack.pop();
    const ab = e2(a, b), bc = e2(b, c), ca = e2(c, a), mx = Math.max(ab, bc, ca);
    if (mx <= m2 || ++guard > 400000) { out.push(a, b, c); continue; }
    any = true;
    if (mx === ab) { const m = mid(a, b); stack.push([a, m, c], [m, b, c]); }
    else if (mx === bc) { const m = mid(b, c); stack.push([a, b, m], [a, m, c]); }
    else { const m = mid(c, a); stack.push([a, b, m], [m, b, c]); }
  }
  if (!any) return g;
  const ng = new THREE.BufferGeometry();
  let o = 0;
  names.forEach((k, ai) => {
    const sz = sizes[ai], arr = new Float32Array(out.length * sz);
    for (let v = 0; v < out.length; v++) for (let c = 0; c < sz; c++) arr[v * sz + c] = out[v][o + c];
    ng.setAttribute(k, new THREE.BufferAttribute(arr, sz)); o += sz;
  });
  ng.userData = g.userData;
  return ng;
}

// ---------- after the world is built ----------
const loose = [];       // world objects that are not merged geometry: { o, x, z, ry, g }
let oneGroups = new Map(), kidSpots = null;
/** The group a light, sprite or board at x,z goes with: the thing it was built with, a street lamp on that very spot, else groupAt. */
function linkAt(x, z, one) {
  if (one && oneGroups.has(one)) return oneGroups.get(one);
  kidSpots ||= groups.map((G, g) => [G, g]).filter(([G]) => G && G.kid);
  for (const [G, g] of kidSpots) if (Math.abs(G.anchor.x - x) < 0.05 && Math.abs(G.anchor.z - z) < 0.05) return g;
  const g = groupAt(x, z); return g ? splitAt(g, x, z) : 0;
}
const looseLights = []; // light / halo / flame entries: { L, x, z, g }
/** Called by game.js once the world and its sprites exist. */
export function initWorld(scene, o = {}) {
  for (const c of scene.children) {
    if (c.userData.noLift || c.isLight || c.isCamera) continue;
    const p = c.position; if (p.x === 0 && p.z === 0 && p.y === 0) continue;
    const g = linkAt(p.x, p.z, c.userData.one);
    if (g) c.userData.tg = { g, x: p.x, z: p.z, ry: c.rotation.y };
  }
  for (const list of [o.lights || [], o.halos || [], o.flames || []]) for (const L of list) { const g = linkAt(L.x, L.z, L.one); if (g) looseLights.push({ L, x: L.x, z: L.z, g }); }
}
const extra = [];
/** Objects that are not direct scene children but sit in world space (e.g. halo sprites in a group at the origin): lift them too. */
export function track(...objs) { for (const o of objs.flat()) extra.push(o); link(...objs); }
/** Static world objects that should follow the movable group they stand in. */
export function link(...objs) { for (const o of objs.flat()) { const g = linkAt(o.position.x, o.position.z, o.userData.one); if (g) o.userData.tg = { g, x: o.position.x, z: o.position.z, ry: o.rotation.y }; } }

// group transforms -> texture, colliders, lights
let held = 0, heldG = false, heldC = false;
/** Run many edits as one: the groups and colliders are rebuilt once, at the end (moving a whole wood at a time). */
export function batch(fn) {
  held++;
  try { return fn(); } finally { if (!--held) { const g = heldG, c = heldC; heldG = heldC = false; if (g) applyGroups(); else if (c) applyColliders(); } }
}
let decks = [];   // loose.js floorLinks: walkable decks that go with their object
function moveFloors() {
  for (const d of decks) {
    const G = groups[d.g], { f, f0 } = d, off = groupOff(G), [x, z] = off ? [1e6, 1e6] : groupPt(G, d.x, d.z), k = sc(G);
    if (f0.hw !== undefined || f0.r !== undefined) {
      f.cx = x; f.cz = z; if (f0.r !== undefined) f.r = f0.r * k; else { f.hw = f0.hw * k; f.hd = f0.hd * k; const a = Math.atan2(f0.s, f0.c) + G.r; f.c = Math.cos(a); f.s = Math.sin(a); }
    } else if (f0.x0 !== undefined) { const q = Math.abs(Math.sin(G.r)) > 0.7, w = (q ? f0.z1 - f0.z0 : f0.x1 - f0.x0) / 2 * k, h = (q ? f0.x1 - f0.x0 : f0.z1 - f0.z0) / 2 * k; f.x0 = x - w; f.x1 = x + w; f.z0 = z - h; f.z1 = z + h; }
    for (const t of ['top', 't0', 't1']) if (f0[t] !== undefined) f[t] = f0[t] * k;
  }
}
export function applyGroups() {
  if (held) { heldG = true; return; }
  for (let g = 1; g < groups.length && g < GW * GH; g++) {
    const G = groups[g];
    if (G.parent) {   // a painted mark rides on its pad: same transform (about its own anchor), plus its own nudge
      const P = groups[G.parent], [x, z] = groupPt(P, G.anchor.x, G.anchor.z);
      Object.assign(G, { dx: x - G.anchor.x + (G.odx || 0), dz: z - G.anchor.z + (G.odz || 0), r: P.r, s: P.s, sx: P.sx, sz: P.sz, sa: P.sa });
    }
    const off = groupOff(G);
    grpData[g * 4] = G.dx; grpData[g * 4 + 1] = G.dz; grpData[g * 4 + 2] = G.r; grpData[g * 4 + 3] = off ? -1 : sc(G);
    grpData2[g * 4] = G.sx || 1; grpData2[g * 4 + 1] = G.sz || 1; grpData2[g * 4 + 2] = Math.cos(G.sa || 0); grpData2[g * 4 + 3] = Math.sin(G.sa || 0);
    grpData3[g * 4] = G.anchor.x; grpData3[g * 4 + 1] = G.anchor.z;
  }
  groupTex.needsUpdate = groupTex2.needsUpdate = groupTex3.needsUpdate = true;
  moveFloors();
  for (const e of looseLights) {
    if (e.off) continue;   // detached by the editor (moved by hand)
    const G = groups[e.g], k = sc(G); [e.L.x, e.L.z] = groupPt(G, e.x, e.z);
    if (e.y === undefined) e.y = e.L.y; e.L.y = e.y * k;
    if (e.L.i !== undefined) { if (G.hide || G.broken) { e.L._i ??= e.L.i; e.L.i = 0; } else if (e.L._i !== undefined) e.L.i = e.L._i; }
  }
  applyColliders();
  let reach = 0; for (let g = 1; g < groups.length; g++) { const G = groups[g], d = Math.hypot(G.dx, G.dz); if (d > reach && !groupOff(G)) reach = d; }
  for (const f of onGroups) f(reach);
}
export const onGroups = [];   // called (with the farthest any thing was moved, m) after the editor moved, removed or restored something
/** The movable-group link of a light / halo / flame entry (null if it is not in a group). */
export function lightLink(L) { return looseLights.find((e) => e.L === L) || null; }
export const extraCols = [];   // added colliders: { id, q (canonical), prop }
export function applyColliders() {
  if (held) { heldC = true; return; }
  if (!COLS) return;
  COLS.length = 0;
  for (const m of colModel) {
    if (m.del) continue;
    const G = groups[m.grp];
    if (groupOff(G)) continue;
    const q = liveCanon(m), e = toEngine(q, m.orig); e._m = m; COLS.push(e);
  }
  for (const a of extraCols) { const e = toEngine(a.q, { ...(a.flags || {}), ...(a.q.water ? { water: true } : {}) }); e._x = a; COLS.push(e); }
  rebuildGrid(); colsLive = true;
  for (const f of onColliders) f();
}
export const onColliders = [];   // called after every collider change (water surfaces follow)
/** P18: break or restore one movable group (breakables) without rebuilding everything: its group-texture entry, its lights and
 *  only its own colliders change (one grid patch per collider instead of a full applyGroups + applyColliders). */
export function setBroken(g, on) {
  const G = groups[g]; on = !!on; if (!G || !!G.broken === on) return; G.broken = on;
  if (g < GW * GH) { grpData[g * 4 + 3] = G.hide || G.broken ? -1 : sc(G); groupTex.needsUpdate = true; }
  for (const e of looseLights) { if (e.off || e.g !== g || e.L.i === undefined) continue; if (G.hide || G.broken) { e.L._i ??= e.L.i; e.L.i = 0; } else if (e.L._i !== undefined) e.L.i = e.L._i; }
  if (!COLS) return;
  if (!colsLive) return applyColliders(); // first toggle: COLS still holds world.js's raw colliders (no _m links), one full pass normalises them
  if (on) { for (let i = COLS.length - 1; i >= 0; i--) { const e = COLS[i]; if (e._m && e._m.grp === g) { COLS.splice(i, 1); if (gridPatch) gridPatch(e, false); else rebuildGrid(); } } }
  else if (!G.hide) for (const m of colModel) { if (m.del || m.grp !== g) continue; const q = liveCanon(m), e = toEngine(q, m.orig); e._m = m; COLS.push(e); if (gridPatch) gridPatch(e, true); else rebuildGrid(); }
  for (const f of onColliders) f();
}

// ---------- per-frame lift ----------
const saved = [];
const _tmp = [];
function liftObj(o) {
  const u = o.userData;
  if (u.noLift || !o.visible || (o.parent && !o.parent.visible) || o.isDirectionalLight || o.isHemisphereLight || o.isAmbientLight) return; // P14: hidden things are not lifted
  const p = o.position;
  if (!u.lift && p.x === 0 && p.y === 0 && p.z === 0) return;
  saved.push(o, p.x, p.y, p.z, o.rotation.x, o.rotation.y, o.rotation.z, o.visible, o.rotation.order, o.scale.x, o.scale.y, o.scale.z);
  let x = p.x, z = p.z;
  if (u.tg) {
    const G = groups[u.tg.g];
    if (G && (G.dx || G.dz || G.r || G.hide || G.broken || sc(G) !== 1 || stretched(G))) {
      const k = sc(G); [x, z] = groupPt(G, u.tg.x, u.tg.z);
      o.rotation.y = u.tg.ry + G.r; if (G.hide || G.broken) o.visible = false;
      if (k !== 1) { o.scale.multiplyScalar(k); p.y *= k; }
    }
  }
  const h = heightAt(x, z);
  p.set(x, p.y + h, z);
  if (u.wheels && o.visible) {   // cars: pitch + roll with the ground
    const yaw = o.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const L = 1.4, W = 0.8;
    const pitch = Math.atan2(heightAt(x + fx * L, z + fz * L) - heightAt(x - fx * L, z - fz * L), 2 * L);
    const roll = Math.atan2(heightAt(x + rx * W, z + rz * W) - heightAt(x - rx * W, z - rz * W), 2 * W);
    o.rotation.order = 'YXZ'; o.rotation.x = -pitch; o.rotation.z = roll + o.rotation.z;
  }
}
let indoorsNow = false;
/** Indoors (interiors.js draws only camera layer 1) nothing outside is on screen: beforeRender has nothing to lift. */
export function indoors(b) { indoorsNow = !!b; }
export function beforeRender(scene, camera, tx, tz) {
  saved.length = 0;
  if (indoorsNow) return;
  if (groundTiles.length) groundLod(camera);
  _tmp.length = 0; for (const c of scene.children) _tmp.push(c);
  for (const c of _tmp) liftObj(c);
  for (const c of extra) liftObj(c);
  if (!camera.userData.noLift) {
    const h = tx !== undefined ? heightAt(tx, tz) : heightAt(camera.position.x, camera.position.z);
    camera.position.y += h;
    camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.35);
  }
}
export function afterRender() {
  for (let i = 0; i < saved.length; i += 12) {
    const o = saved[i]; o.position.set(saved[i + 1], saved[i + 2], saved[i + 3]); o.scale.set(saved[i + 9], saved[i + 10], saved[i + 11]);
    o.rotation.order = saved[i + 8]; o.rotation.set(saved[i + 4], saved[i + 5], saved[i + 6]); o.visible = saved[i + 7];
  }
  saved.length = 0;
}

// ---------- persistence encoding ----------
export function encodeDelta() {
  const q = new Int16Array(TN * TN);
  let any = false;
  for (let k = 0; k < q.length; k++) { q[k] = clampi(Math.round(delta[k] * 100), -32000, 32000); if (q[k]) any = true; }
  if (!any) return '';
  const b = new Uint8Array(q.buffer); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
/** src = the saved doc's grid { n, cell, x0, z0 }; a different grid (an older, smaller map) is copied in place by world position. */
export function decodeDelta(str, src) {
  delta.fill(0);
  if (!str) return;
  const s = atob(str), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const sn = (src && src.n) || TN, q = new Int16Array(b.buffer, 0, Math.min(sn * sn, b.length >> 1));
  if (sn === TN && (!src || ((src.x0 ?? TX0) === TX0 && (src.z0 ?? TZ0) === TZ0))) { for (let k = 0; k < q.length; k++) delta[k] = q[k] / 100; return; }
  const sc = src.cell || TCELL, sx0 = src.x0 ?? -(sn - 1) * sc / 2, sz0 = src.z0 ?? sx0;
  for (let k = 0; k < q.length; k++) {
    if (!q[k]) continue;
    const i = Math.round((sx0 + (k % sn) * sc - TX0) / TCELL), j = Math.round((sz0 + Math.floor(k / sn) * sc - TZ0) / TCELL);
    if (i >= 0 && j >= 0 && i < TN && j < TN) delta[j * TN + i] = q[k] / 100;
  }
}

export const TERRAIN = { heightAt, slopeAt, TN, TCELL, TX0, TZ0, inTown, chunkOf };
