// apart.js: which loose map pieces really are one thing (diet, 2026-12-22: "there is a parking pad that is anchored
// permanently to a road sidewalk divider. I need these objects separated ... make sure nothing is anchored to each other").
// Pieces belong together when they were built on the same spot or when they touch; standing close is not enough.
const TOL = 0.12;
export const LEAFY = new Set(['bark', 'leaves']);

/** Upright box around a piece, turned the way that fits it best: { cx, cz, ux, uz, hw, hd, y0, y1, area }. */
export function fitBox(g) {
  const p = g.attributes.position, n = p.count, ix = g.index && g.index.array; let y0 = 1e9, y1 = -1e9; const dirs = [[1, 0]];
  for (let i = 0; i < n; i++) { const y = p.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const at = (k) => (ix ? ix[k] : k), m = ix ? ix.length : n;
  for (let k = 0; k + 1 < m && dirs.length < 10; k++) {
    if (k % 3 === 2) continue;
    const a = at(k), b = at(k + 1), x = p.getX(b) - p.getX(a), z = p.getZ(b) - p.getZ(a), L = Math.hypot(x, z); if (L < 0.04) continue;
    const u = x / L, w = z / L; if (!dirs.some(([s, t]) => Math.abs(s * u + t * w) > 0.9995 || Math.abs(s * w - t * u) > 0.9995)) dirs.push([u, w]);
  }
  let best = null;
  for (const [ux, uz] of dirs) {
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let i = 0; i < n; i++) { const x = p.getX(i), z = p.getZ(i), a = x * ux + z * uz, b = -x * uz + z * ux; if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; }
    const area = (a1 - a0) * (b1 - b0); if (best && area >= best.area - 1e-6) continue;
    const a = (a0 + a1) / 2, b = (b0 + b1) / 2; best = { cx: a * ux - b * uz, cz: a * uz + b * ux, ux, uz, hw: (a1 - a0) / 2, hd: (b1 - b0) / 2, area };
  }
  best.y0 = y0; best.y1 = y1; return best;
}
/** Distance on the ground from a point to a fitted box (0 inside). */
export function boxDist(b, x, z) { const dx = x - b.cx, dz = z - b.cz; return Math.hypot(Math.max(0, Math.abs(dx * b.ux + dz * b.uz) - b.hw), Math.max(0, Math.abs(-dx * b.uz + dz * b.ux) - b.hd)); }

export function near(a, b) {   // two fitted boxes touch (separating axes)
  if (a.y0 > b.y1 + TOL || b.y0 > a.y1 + TOL) return false;
  const dx = b.cx - a.cx, dz = b.cz - a.cz, c = Math.abs(a.ux * b.ux + a.uz * b.uz), s = Math.abs(a.ux * b.uz - a.uz * b.ux);
  return Math.abs(dx * a.ux + dz * a.uz) <= a.hw + b.hw * c + b.hd * s + TOL && Math.abs(-dx * a.uz + dz * a.ux) <= a.hd + b.hw * s + b.hd * c + TOL
    && Math.abs(dx * b.ux + dz * b.uz) <= b.hw + a.hw * c + a.hd * s + TOL && Math.abs(-dx * b.uz + dz * b.ux) <= b.hd + a.hw * s + a.hd * c + TOL;
}
/** Some triangle of the big piece g comes within TOL of box b (a big piece's own box has empty corners: porches, roofs). */
export function triNear(g, b) {
  const p = g.attributes.position, ix = g.index && g.index.array, n = ix ? ix.length : p.count, X = [0, 0, 0], Z = [0, 0, 0], Y = [0, 0, 0], hw = b.hw + TOL, hd = b.hd + TOL;
  for (let k = 0; k + 2 < n; k += 3) {
    for (let j = 0; j < 3; j++) { const i = ix ? ix[k + j] : k + j, dx = p.getX(i) - b.cx, dz = p.getZ(i) - b.cz; X[j] = dx * b.ux + dz * b.uz; Z[j] = -dx * b.uz + dz * b.ux; Y[j] = p.getY(i); }
    if (Math.min(...Y) > b.y1 + TOL || Math.max(...Y) < b.y0 - TOL || Math.min(...X) > hw || Math.max(...X) < -hw || Math.min(...Z) > hd || Math.max(...Z) < -hd) continue;
    let apart = false;
    for (let j = 0; j < 3 && !apart; j++) {
      const q = (j + 1) % 3, nx = Z[q] - Z[j], nz = X[j] - X[q]; if (Math.abs(nx) + Math.abs(nz) < 1e-6) continue;
      const d0 = X[0] * nx + Z[0] * nz, d1 = X[1] * nx + Z[1] * nz, d2 = X[2] * nx + Z[2] * nz, r = hw * Math.abs(nx) + hd * Math.abs(nz);
      apart = Math.min(d0, d1, d2) > r || Math.max(d0, d1, d2) < -r;
    }
    if (!apart) return true;
  }
  return false;
}
const big = (r) => r.f.area > 6 && r.g && r.g.attributes.position.count > 36;
const kerb = (r) => r.key === 'ms_trim' && r.f.y1 < 0.25 && Math.max(r.f.hw, r.f.hd) > 1.5;   // a kerb never belongs to what stands beside it
const touch = (a, b) => near(a.f, b.f) && (!big(a) || triNear(a.g, b.f)) && (!big(b) || triNear(b.g, a.f));

/** Splits pieces [{ g, key, o, f: fitBox }] into sets that are one thing each. links: sign boards etc. that hold posts together. */
export function components(list, links = []) {
  const all = links.length ? [...list, ...links] : list, root = all.map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const spot = new Map(), cell = new Map();
  all.forEach((r, i) => {
    if (r.o) { const k = Math.round(r.o[0] * 20) + ',' + Math.round(r.o[1] * 20); if (spot.has(k) && !kerb(r) && !kerb(all[spot.get(k)])) root[find(i)] = find(spot.get(k)); else spot.set(k, i); }
    if (kerb(r) || LEAFY.has(r.key)) return;   // crowns overlap in a wood: touching says nothing
    const e = Math.hypot(r.f.hw, r.f.hd) + TOL;
    for (let a = Math.floor((r.f.cx - e) / 8); a <= Math.floor((r.f.cx + e) / 8); a++) for (let c = Math.floor((r.f.cz - e) / 8); c <= Math.floor((r.f.cz + e) / 8); c++) {
      const k = a * 100003 + c, l = cell.get(k) || cell.set(k, []).get(k);
      for (const j of l) if (find(i) !== find(j) && touch(r, all[j])) root[find(i)] = find(j);
      l.push(i);
    }
  });
  const sets = new Map();
  list.forEach((r, i) => { const k = find(i); (sets.get(k) || sets.set(k, []).get(k)).push(r); });
  const out = [...sets.values()];
  if (out.length < 2) return out;
  // what hangs in the air touches nothing by itself (a vent, a shrub in a planter): it goes with the nearest thing that stands
  const low = (s) => Math.min(...s.map((r) => r.f.y0)) < 0.35, stand = out.filter(low); if (!stand.length) return [out.flat()];
  for (const s of out) {
    if (low(s)) continue;
    let bs = null, bd = 1e9; const f = s[0].f;
    for (const t of stand) for (const r of t) { if (kerb(r)) continue; const d = Math.max(0, boxDist(r.f, f.cx, f.cz) - Math.max(f.hw, f.hd)) + Math.max(0, f.y0 - r.f.y1, r.f.y0 - f.y1); if (d < bd) { bd = d; bs = t; } }
    if (bs && bd < 3) bs.push(...s); else { stand.push(s); }
  }
  return stand;
}
