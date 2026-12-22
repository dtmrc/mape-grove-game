// loose.js: every piece of scenery that no movable group claimed yet gets one, so the editor can pick, move and remove
// everything that stands on the map (diet, 2026-12-22: "hay bales can't be deleted. make sure every object can be deleted,
// moved, etc."). Hay bales, countryside trees, bushes, rocks, stepping stones, trail posts, decoration without a collider.
// Runs inside prepareWorld (terrain.js) while the map is still separate pieces.
//   G.loose  its pieces keep the ground height they had (nothing shifts until it is moved)
//   G.box    the shape it is picked and outlined by when its colliders don't say enough
import { groups, colModel, canon, footprintDist, groupAt } from './terrain.js';

const SKIP = new Set(['shadow', 'shadowR', 'puddle', 'creek', 'graffiti', 'posterCat', 'posterHoa']);
const LEAFY = new Set(['bark', 'leaves']);
const NAMES = { h_sign: 'stone sign', bark: 'tree', leaves: 'bush', lamp: 'light', wood: 'wooden object', metal: 'metal object', ms_trim: 'kerb' };

function extent(g) {
  const p = g.attributes.position; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return { x0, x1, y0, y1, z0, z1 };
}
const grow = (a, b) => { a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.z0 = Math.min(a.z0, b.z0); a.z1 = Math.max(a.z1, b.z1); };
const touch = (a, b) => a.x0 < b.x1 + 0.05 && b.x0 < a.x1 + 0.05 && a.z0 < b.z1 + 0.05 && b.z0 < a.z1 + 0.05 && a.y0 < b.y1 + 0.1 && b.y0 < a.y1 + 0.1;

/** `oneG`: name -> group of the things built with asOne() in world.js; `ownerOf(collider)`: the building it hugs, or 0. */
export function findLoose(buckets, oneG, ownerOf) {
  const used = new Set(groups.map((G) => G && G.id));
  const add = (o) => { groups.push({ cols: [], dx: 0, dz: 0, r: 0, s: 1, hide: false, loose: true, ...o }); return groups.length - 1; };

  // 1. countryside colliders by position: a tree, a rock or a hay bale is built on the very spot its collider stands on
  const free = [], at = new Map(), k1 = (i, j) => i * 100003 + j;
  colModel.forEach((m, i) => {
    if (m.grp || !m.orig.ng || m.orig.water) return;
    const q = canon(m.orig), e = { i, m, q, geos: 0 }; free.push(e);
    const k = k1(Math.round(q.cx), Math.round(q.cz)); (at.get(k) || at.set(k, []).get(k)).push(e);
  });
  const exact = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const e of at.get(k1(Math.round(x) + i, Math.round(z) + j)) || []) if (Math.abs(e.q.cx - x) < 0.03 && Math.abs(e.q.cz - z) < 0.03) return e; return null; };
  const claim = (e, g) => {
    if (!e.m.grp) e.m.grp = add({ id: e.m.id, anchor: { x: e.q.cx, z: e.q.cz }, cols: [e.i], label: e.m.orig.nm || (e.m.orig.tree ? 'tree' : 'object') });
    g.userData.kidG = e.m.grp; g.userData.ownA = true;
  };
  const rest = [], whole = new Map();
  for (const [key, list] of Object.entries(buckets)) {
    if (SKIP.has(key)) continue;
    for (const g of list) {
      if (g.userData.kidG || g.userData.padG) continue;
      const b = extent(g), one = g.userData.one && oneG.get(g.userData.one);
      if (one) { g.userData.kidG = one; g.userData.ownA = true; if (!colModel[groups[one].cols[0]].orig.bld) { const w = whole.get(one); if (w) grow(w, b); else whole.set(one, b); } continue; }
      if (b.y1 - b.y0 < 0.05 && b.y1 < 0.3) continue;   // ground pieces are pads and markings
      const o = g.userData.o || [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], e = exact(o[0], o[1]);
      if (e) { claim(e, g); continue; }
      if (!groupAt(o[0], o[1])) rest.push({ g, key, o, b });
    }
  }
  for (const [g, b] of whole) groups[g].box = { kind: 'box', cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0, rot: 0, h: b.y1 };
  // 2. what is left: pieces built on the same spot belong together (a bush, a far pine), and so do built pieces that touch
  const root = rest.map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const spot = new Map(), cell = new Map();
  rest.forEach((r, i) => {
    const k = Math.round(r.o[0] * 20) + ',' + Math.round(r.o[1] * 20); if (spot.has(k)) root[find(i)] = find(spot.get(k)); else spot.set(k, i);
    if (LEAFY.has(r.key)) return;   // crowns overlap in a wood: touching says nothing
    for (let a = Math.floor(r.b.x0 / 8); a <= Math.floor(r.b.x1 / 8); a++) for (let c = Math.floor(r.b.z0 / 8); c <= Math.floor(r.b.z1 / 8); c++) {
      const kk = k1(a, c), l = cell.get(kk) || cell.set(kk, []).get(kk);
      for (const j of l) if (touch(r.b, rest[j].b)) root[find(i)] = find(j);
      l.push(i);
    }
  });
  const sets = new Map();
  rest.forEach((r, i) => { const f = find(i), s = sets.get(f) || sets.set(f, { b: { ...r.b }, keys: {}, l: [] }).get(f); grow(s.b, r.b); s.keys[r.key] = (s.keys[r.key] || 0) + 1; s.l.push(r); });
  for (const s of sets.values()) {
    const { b } = s, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, key = s.keys.bark ? 'bark' : Object.entries(s.keys).sort((p, q) => q[1] - p[1])[0][0];
    let id = `obj:${Math.round(cx * 10)},${Math.round(cz * 10)}`; while (used.has(id)) id += '+'; used.add(id);
    const leafy = LEAFY.has(key), k = leafy ? 0.7 : 1, x = leafy ? s.l[0].o[0] : cx, z = leafy ? s.l[0].o[1] : cz;
    const long = Math.max(b.x1 - b.x0, b.z1 - b.z0) > 8;
    const gi = add({ id, anchor: { x, z }, label: key === 'leaves' && long ? 'crop row' : NAMES[key] || 'object', box: { kind: 'box', cx: x, cz: z, w: Math.max(0.3, (b.x1 - b.x0) * k), d: Math.max(0.3, (b.z1 - b.z0) * k), rot: 0, h: Math.max(0.3, b.y1) } });
    for (const r of s.l) { r.g.userData.kidG = gi; r.g.userData.ownA = true; }
    s.gi = gi;
  }
  // 3. countryside colliders with no geometry of their own: part of the object they stand in, or of the building they hug
  const built = [...sets.values()].filter((s) => !LEAFY.has(s.l[0].key));
  for (const e of free) {
    if (e.m.grp) continue;
    const { cx, cz } = e.q, s = built.find(({ b }) => cx > b.x0 - 0.3 && cx < b.x1 + 0.3 && cz > b.z0 - 0.3 && cz < b.z1 + 0.3), g = s ? s.gi : ownerOf(e.m);
    if (g) { e.m.grp = g; groups[g].cols.push(e.i); }
  }
}

/** The thing a soft ground shadow belongs to (shadows are drawn a little to the side of what throws them), or 0. */
export function shadowOwner() {
  const cell = new Map(), k1 = (i, j) => i * 100003 + j;
  for (let g = 1; g < groups.length; g++) {
    const G = groups[g]; if (G.pad || (G.cols.length && colModel[G.cols[0]].orig.bld)) continue;
    const k = k1(Math.floor(G.anchor.x / 2), Math.floor(G.anchor.z / 2)); (cell.get(k) || cell.set(k, []).get(k)).push(g);
  }
  return (x, z) => {
    let best = 0, bd = 1.3; const a = Math.floor(x / 2), c = Math.floor(z / 2);
    for (let i = a - 1; i <= a + 1; i++) for (let j = c - 1; j <= c + 1; j++) for (const g of cell.get(k1(i, j)) || []) { const d = Math.hypot(groups[g].anchor.x - x, groups[g].anchor.z - z); if (d < bd) { bd = d; best = g; } }
    return best;
  };
}

/** Walkable decks (dock, porches, the water tower's catwalk) go where their object goes. */
export function floorLinks(floors, oneG, bldAt) {
  const boxes = []; groups.forEach((G, g) => { if (G && G.box) boxes.push([g, G.box]); });
  const out = [];
  for (const f of floors) {
    const x = f.cx ?? (f.x0 + f.x1) / 2, z = f.cz ?? (f.z0 + f.z1) / 2;
    let g = (f.one && oneG.get(f.one)) || bldAt(x, z);
    if (!g) for (const [gi, b] of boxes) if (Math.abs(x - b.cx) < b.w / 2 && Math.abs(z - b.cz) < b.d / 2 && f.top !== undefined && f.top < b.h + 0.1) { g = gi; break; }
    if (!g && !f.high) { const n = groupAt(x, z); if (n && groups[n].cols.some((i) => footprintDist(colModel[i].orig, x, z) === 0)) g = n; }
    if (g) out.push({ f, g, f0: { ...f }, x, z });
  }
  return out;
}
