// loose.js: every piece of scenery that no movable group claimed yet gets one, so the editor can pick, move and remove
// everything that stands on the map (diet, 2026-12-22: "hay bales can't be deleted. make sure every object can be deleted,
// moved, etc."). Hay bales, countryside trees, bushes, rocks, stepping stones, trail posts, decoration without a collider.
// Runs inside prepareWorld (terrain.js) while the map is still separate pieces.
//   G.loose  its pieces keep the ground height they had (nothing shifts until it is moved)
//   G.box    the shape it is picked and outlined by when its colliders don't say enough
import { groups, colModel, canon, footprintDist, groupAt, groupPt } from './terrain.js';
import { LEAFY, fitBox, boxDist, components } from './apart.js';

const SKIP = new Set(['shadow', 'shadowR', 'puddle', 'creek', 'graffiti', 'posterCat', 'posterHoa']);
const NAMES = { h_sign: 'stone sign', bark: 'tree', leaves: 'bush', lamp: 'light', wood: 'wooden object', metal: 'metal object', ms_trim: 'kerb' };

function extent(g) {
  const p = g.attributes.position; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  return { x0, x1, y0, y1, z0, z1 };
}
const grow = (a, b) => { a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.z0 = Math.min(a.z0, b.z0); a.z1 = Math.max(a.z1, b.z1); };

/** `oneG`: name -> group of the things built with asOne() in world.js; `ownerOf(collider)`: the building it hugs, or 0. */
export const splits = [];   // groups that used to move with another one (G.was)
export function findLoose(buckets, oneG, ownerOf, scopeG, scene) {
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
  const rest = [], named = new Map(), whole = new Map(), byG = new Map();
  const boards = scene.filter((m) => m.isMesh && m.geometry.attributes.position.count < 200 && (m.position.x || m.position.z)).map((m) => { m.updateMatrixWorld(); return { g: null, key: 'board', f: fitBox(m.geometry.clone().applyMatrix4(m.matrixWorld)) }; });
  for (const [key, list] of Object.entries(buckets)) {
    if (SKIP.has(key)) continue;
    for (const g of list) {
      if (g.userData.kidG || g.userData.padG) continue;
      const b = extent(g), one = g.userData.one && oneG.get(g.userData.one);
      if (one) { g.userData.kidG = one; g.userData.ownA = true; if (!colModel[groups[one].cols[0]].orig.bld) { const w = whole.get(one); if (w) grow(w, b); else whole.set(one, b); } continue; }
      if (g.userData.one) { const k = g.userData.one; (named.get(k) || named.set(k, []).get(k)).push({ g, key, o: g.userData.o, b, f: fitBox(g) }); if (g.userData.rigid) continue; }
      if (b.y1 - b.y0 < 0.05 && b.y1 < 0.3) continue;   // ground pieces are pads and markings
      const o = g.userData.o || [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], e = exact(o[0], o[1]);
      if (e) { claim(e, g); continue; }
      const r = { g, key, o, b, f: fitBox(g) }, gi = g.userData.sc && scopeG.has(g.userData.sc) ? scopeG.get(g.userData.sc) : groupAt(o[0], o[1]);
      if (!gi) rest.push(r); else { (byG.get(gi) || byG.set(gi, []).get(gi)).push(r); if (g.userData.sc) g.userData.kidG = gi; }
    }
  }
  for (const [g, b] of whole) groups[g].box = { kind: 'box', cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0, rot: 0, h: b.y1 };
  // 2. things that were only standing close to something: a group's pieces that don't touch it become objects of their own
  const make = (l, extra = {}) => {
    const b = { ...l[0].b }, keys = {}; for (const r of l) { grow(b, r.b); keys[r.key] = (keys[r.key] || 0) + 1; }
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, key = keys.bark ? 'bark' : Object.entries(keys).sort((p, q) => q[1] - p[1])[0][0];
    let id = `obj:${Math.round(cx * 10)},${Math.round(cz * 10)}`; while (used.has(id)) id += '+'; used.add(id);
    const leafy = LEAFY.has(key), k = leafy ? 0.7 : 1, x = leafy && l[0].o ? l[0].o[0] : cx, z = leafy && l[0].o ? l[0].o[1] : cz, long = Math.max(b.x1 - b.x0, b.z1 - b.z0) > 8;
    const f = l.length === 1 && !leafy && l[0].f;   // a single piece keeps its own angle
    const box = f ? { kind: 'box', cx: f.cx, cz: f.cz, w: Math.max(0.3, f.hw * 2), d: Math.max(0.3, f.hd * 2), rot: Math.atan2(-f.uz, f.ux), h: Math.max(0.3, b.y1) }
      : { kind: 'box', cx: x, cz: z, w: Math.max(0.3, (b.x1 - b.x0) * k), d: Math.max(0.3, (b.z1 - b.z0) * k), rot: 0, h: Math.max(0.3, b.y1) };
    const gi = add({ id, anchor: { x, z }, label: key === 'leaves' && long ? 'crop row' : NAMES[key] || 'object', box, ...extra });
    for (const r of l) { r.g.userData.kidG = gi; r.g.userData.ownA = !extra.was; }
    return { gi, b, l };
  };
  for (const [g, l] of byG) {
    const G = groups[g], c0 = colModel[G.cols[0]].orig; if (l.length < 2 || c0.own) continue;
    const [gx0, gx1, gz0, gz1] = [Math.min(...l.map((r) => r.b.x0)), Math.max(...l.map((r) => r.b.x1)), Math.min(...l.map((r) => r.b.z0)), Math.max(...l.map((r) => r.b.z1))];
    const parts = components(l, boards.filter((r) => r.f.cx > gx0 - 1 && r.f.cx < gx1 + 1 && r.f.cz > gz0 - 1 && r.f.cz < gz1 + 1)); if (parts.length < 2) continue;
    // the group's own body: around its first collider; the biggest piece there for a building, the smallest for a post
    const q = canon(c0), body = (s) => { let d = 1e9, a = 0; for (const r of s) { const e = boxDist(r.f, q.cx, q.cz); if (e < d - 0.05 || (Math.abs(e - d) <= 0.05 && (c0.bld ? r.f.area > a : r.f.area < a))) { d = Math.min(d, e); a = r.f.area; } } return [d, a]; };
    let main = null, md = 1e9, ma = 0;
    for (const s of parts) { const [d, a] = body(s); if (d < md - 0.05 || (Math.abs(d - md) <= 0.05 && (c0.bld ? a > ma : a < ma))) { main = s; md = d; ma = a; } }
    const made = [];
    for (const s of parts) if (s !== main) {
      const m = make(s, { from: g, was: G.was || { id: G.id, anchor: G.anchor } }), B = groups[m.gi].box; m.f = s.map((r) => r.f); made.push(m); splits.push(m.gi);
      groups[m.gi].bigger = !c0.bld && B.w * B.d > 4 * Math.max(0.2, ...main.map((r) => r.f.area));
    }
    const dist = (fs, x, z) => Math.min(...fs.map((f) => boxDist(f, x, z))), mf = main.map((r) => r.f);
    for (const i of G.cols.slice(1)) {   // a small collider goes with the piece it was made for
      const c = colModel[i].orig, k = canon(c), dm = dist(mf, k.cx, k.cz); if (c.bld && dm < 0.3) continue;
      let bm = null, bd = dm - 0.02;
      for (const m of made) { const d = dist(m.f, k.cx, k.cz); if (d < bd) { bd = d; bm = m; } }
      if (bm) { G.cols.splice(G.cols.indexOf(i), 1); groups[bm.gi].cols.push(i); colModel[i].grp = bm.gi; if (c.nm) groups[bm.gi].label = c.nm; }
    }
  }
  // things that came in one model with a house (its yard): each on its own; older edits moved them with the house
  for (const [k, l] of named) if (l[0].g.userData.rigid) { const m = make(l, { label: k.replace(/ -?\d+,-?\d+ #\d+$/, '') }); oneG.set(k, m.gi); }
  for (const [k, g] of oneG) if (/ #\d+$/.test(k)) { const [, at] = k.match(/ (-?\d+,-?\d+) #\d+$/), P = groups[oneG.get('house ' + at)]; if (P) groups[g].was = { id: P.id, anchor: P.anchor }; }
  // 3. pieces nobody claimed
  const sets = components(rest).map((l) => make(l));
  // 4. countryside colliders with no geometry of their own: part of the object they stand in, or of the building they hug
  const built = sets.filter((s) => !LEAFY.has(s.l[0].key));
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

/** A light or board at x,z beside something that used to be part of group g: the thing it hangs on, else g. */
export function splitAt(g, x, z) {
  let best = g, ba = 1e9;
  for (const i of splits) { const G = groups[i], b = G.box; if (G.from !== g || b.w * b.d >= ba) continue; const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.cx, dz = z - b.cz; if (Math.abs(dx * c - dz * s) < b.w / 2 + 0.3 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.3) { best = i; ba = b.w * b.d; } }
  return best;
}

/** Edits saved before things were taken apart (v 2): what went along with something else keeps the place it had, on its own. */
export function upgradeGroups(e) {
  const old = e.groups || {}; if ((e.v || 1) >= 3) return old;
  const out = { ...old };
  for (const G of groups) {
    if (!G || !G.was) continue;
    const src = old[G.was.id], own = old[G.id], rider = own && own.o; if (own && !rider) continue;   // it already had a place of its own
    const o = rider ? own.o : [0, 0]; delete out[G.id];
    if (!src) { if (rider) out[G.id] = { dx: +o[0] || 0, dz: +o[1] || 0, r: 0, s: 1, hide: own.hide }; continue; }
    if (G.bigger && !src.hide) continue;   // a kerb dragged along by a parking stop goes back to its place
    const P = { anchor: G.was.anchor, dx: +src.dx || 0, dz: +src.dz || 0, r: +src.r || 0, s: +src.s || 1, sx: +src.sx || 1, sz: +src.sz || 1, sa: +src.sa || 0 }, [x, z] = groupPt(P, G.anchor.x, G.anchor.z);
    out[G.id] = { dx: x - G.anchor.x + (+o[0] || 0), dz: z - G.anchor.z + (+o[1] || 0), r: P.r, s: P.s, sx: P.sx, sz: P.sz, sa: P.sa, hide: src.hide || (rider && own.hide) ? 1 : 0 };
  }
  return out;
}
