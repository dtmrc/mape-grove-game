// houseparts.js: a Tracebench house model is one mesh with its whole yard in it (pool deck, loungers, umbrellas, planters,
// garden walls, front path). Here it is taken apart into the house itself and the things around it, so each is an object of
// its own in the editor (diet, 2026-12-22: "this is also happening with homes in the subdivision").
import * as THREE from 'three';
import { HOUSES, houseGeo } from './houses.js';
import { fitBox, boxDist, near, triNear } from './apart.js';

const cache = {};
const find = (r, i) => { while (r[i] !== i) i = r[i] = r[r[i]]; return i; };
function sub(g, tris) {   // a copy of some triangles
  const o = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], n = a.itemSize * 3, out = new a.array.constructor(tris.length * n); tris.forEach((t, i) => out.set(a.array.subarray(t * n, t * n + n), i * n)); o.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize, a.normalized)); }
  return o;
}
/** { of: part number of every triangle (0 = the house), parts: [{ label, f: [fitBox, house-local] }] } */
export function houseParts(id) {
  if (cache[id]) return cache[id];
  const g = houseGeo(id), p = g.attributes.position, nt = p.count / 3, H = HOUSES[id];
  // 1. islands: triangles that share corners
  const key = new Map(), root = Array.from({ length: nt }, (_, i) => i);
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500), t = (i / 3) | 0, o = key.get(k); if (o === undefined) key.set(k, t); else root[find(root, t)] = find(root, o); }
  const isl = new Map(); for (let t = 0; t < nt; t++) { const k = find(root, t); (isl.get(k) || isl.set(k, []).get(k)).push(t); }
  const L = [...isl.values()].map((tris) => { const s = sub(g, tris), f = fitBox(s); return { tris, g: s, f, big: tris.length > 12 && f.area > 4, slab: f.y1 < 0.6 && f.y0 < 0.12 && f.y1 - f.y0 < 0.62 && f.area > 0.25 && f.y1 < 0.35 * Math.sqrt(f.area) }; });
  const body = H.cols.filter(([x0, z0, x1, z1, h]) => (x1 - x0) * (z1 - z0) >= 4 && h >= 2.4);
  const inBody = (x, z, m = 0) => body.some(([x0, z0, x1, z1]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m);
  // 2. what touches belongs together; paving is only the ground other things stand on
  const r2 = L.map((_, i) => i), cell = new Map();
  const touch = (a, b) => near(a.f, b.f) && (!a.big || triNear(a.g, b.f)) && (!b.big || triNear(b.g, a.f));
  const house = L.map((a) => inBody(a.f.cx, a.f.cz, 0.15) && (a.f.y1 > 0.6 || a.f.area < 60)); let h0 = -1;
  L.forEach((a, i) => { if (house[i]) { if (h0 < 0) h0 = i; else r2[find(r2, i)] = find(r2, h0); } });
  L.forEach((a, i) => {
    const e = Math.hypot(a.f.hw, a.f.hd) + 0.15;
    for (let c = Math.floor((a.f.cx - e) / 2); c <= Math.floor((a.f.cx + e) / 2); c++) for (let d = Math.floor((a.f.cz - e) / 2); d <= Math.floor((a.f.cz + e) / 2); d++) {
      const k = c * 1009 + d, l = cell.get(k) || cell.set(k, []).get(k);
      for (const j of l) { const b = L[j]; if (a.slab !== b.slab || (a.slab && (house[i] || house[j])) || find(r2, i) === find(r2, j)) continue; if (touch(a, b)) r2[find(r2, i)] = find(r2, j); }
      l.push(i);
    }
  });
  const sets = new Map(); L.forEach((a, i) => { const k = find(r2, i); (sets.get(k) || sets.set(k, []).get(k)).push(a); });
  let S = [...sets].map(([k, l]) => ({ l, house: k === find(r2, h0), slab: l[0].slab, y0: Math.min(...l.map((a) => a.f.y0)), y1: Math.max(...l.map((a) => a.f.y1)), area: Math.max(...l.map((a) => a.f.area)) }));
  const gap = (s, t) => { let d = 1e9; for (const a of s.l) for (const b of t.l) d = Math.min(d, Math.max(0, boxDist(b.f, a.f.cx, a.f.cz) - Math.min(a.f.hw, a.f.hd)) + Math.max(0, a.f.y0 - b.f.y1, b.f.y0 - a.f.y1)); return d; };
  const main = S.find((s) => s.house), decks = S.filter((s) => s.slab && s.area > 8);
  // 3. loose ends: water and tiles go with their deck, stepping stones make one path, what hangs in the air goes with the nearest thing
  for (const s of S) {
    if (s === main || s.into || decks.includes(s)) continue;
    const c = s.l[0].f, on = decks.find((d) => gap(s, d) < 0.05), stands = s.y0 < 0.25 || (on && s.y0 < Math.max(...on.l.map((a) => a.f.y1)) + 0.15);
    if (s.slab || (s.y1 < 0.6 && s.y1 - s.y0 < 0.06)) { if (on) s.into = on; else { const t = S.find((t) => t !== s && t !== main && t.slab && !t.into && !decks.includes(t) && gap(s, t) < 0.9); if (t) s.into = t; } } else if (!stands) {
      let b = null, bd = 1e9; for (const t of S) { if (t === s || t.into || t.slab) continue; const d = gap(s, t); if (d < bd) { bd = d; b = t; } }
      s.into = b && bd < 1.5 ? b : main;
    } else if (inBody(c.cx, c.cz, 0.3)) s.into = main;
  }
  const top = (s) => { let n = 0; while (s.into && n++ < 50) s = s.into; return s; };
  for (const s of S) { const t = top(s); if (t !== s) { t.l.push(...s.l); s.gone = true; } }
  S = [main, ...S.filter((s) => s !== main && !s.gone)];
  const of = new Uint8Array(nt), parts = S.map((s, k) => { for (const a of s.l) for (const t of a.tris) of[t] = k; const water = s.area > 8; return { label: !k ? 'house' : s.slab ? (water ? 'patio' : 'path') : s.y1 > 1.8 ? 'yard structure' : 'yard item', f: s.l.map((a) => a.f) }; });
  for (const a of L) a.g.dispose();
  return (cache[id] = { of, parts });
}
/** Splits a placed copy (addS geometry, triangles in the same order) into one piece per part. */
export function splitHouse(id, g) {
  const { of, parts } = houseParts(id), T = parts.map(() => []); for (let t = 0; t < of.length; t++) T[of[t]].push(t);
  return T.map((l) => { const s = sub(g, l); s.userData = { ...g.userData, rigid: true }; return s; });
}
/** The part a small collider (house-local x, z, not mirrored) stands for. */
export function partAt(id, x, z, h) {
  const { parts } = houseParts(id); let b = 0, bd = 1e9;
  parts.forEach((p, k) => { for (const f of p.f) { const d = boxDist(f, x, z) + Math.abs(Math.min(h, 3) - Math.min(f.y1, 3)) * 0.15 + f.area * 1e-4; if (d < bd) { bd = d; b = k; } } });
  return b;
}
