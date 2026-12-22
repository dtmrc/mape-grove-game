// The world editor's prop shelf, part 2 (2026-12-19, diet: "a better editor tool to move things, add objects and then save
// it to the world"; asked for "a bigger prop shelf: trash cans, dumpsters, planters, post lamps, picnic tables, hydrants,
// crates, signs, fences"). devtools.js merges MORE_PROPS into its PROPS table and asks buildMore() for the meshes.
// Each prop: label, cat (shelf group), col (collider in prop space, +z = its front), optional light { y, off, c, i, g }
// and text (a default caption the inspector can change: signs).
import * as THREE from 'three';

export const MORE_PROPS = {
  trashcan: { label: 'Trash can', cat: 'Street', col: { kind: 'circle', r: 0.3, h: 1 } },
  dumpster: { label: 'Dumpster', cat: 'Street', col: { kind: 'box', w: 2, d: 1.3, h: 1.3 } },
  planter: { label: 'Planter', cat: 'Street', col: { kind: 'box', w: 0.9, d: 0.9, h: 0.6, top: 0.5 } },
  postlamp: { label: 'Post lamp', cat: 'Street', col: { kind: 'circle', r: 0.14, h: 4 }, light: { y: 3.9, off: 0, c: 0xffd8a8, i: 0.7, g: 1.4 } },
  picnic: { label: 'Picnic table', cat: 'Street', col: { kind: 'box', w: 2, d: 1.8, h: 0.8, top: 0.78 } },
  hydrant: { label: 'Hydrant', cat: 'Street', col: { kind: 'circle', r: 0.22, h: 0.8 } },
  mailbox: { label: 'Mail drop box', cat: 'Street', col: { kind: 'box', w: 0.65, d: 0.6, h: 1.3 } },
  newsbox: { label: 'Newspaper box', cat: 'Street', col: { kind: 'box', w: 0.5, d: 0.45, h: 1 } },
  bikerack: { label: 'Bike rack', cat: 'Street', col: { kind: 'box', w: 1.8, d: 0.2, h: 0.8 } },
  bollard: { label: 'Bollard', cat: 'Street', col: { kind: 'circle', r: 0.13, h: 1 } },
  flowerbed: { label: 'Flower bed', cat: 'Street', col: null },
  streetsign: { label: 'Street name sign', cat: 'Signs', col: { kind: 'circle', r: 0.06, h: 3 }, text: 'MAIN ST' },
  stopsign: { label: 'Stop sign', cat: 'Signs', col: { kind: 'circle', r: 0.06, h: 3 } },
  shopsign: { label: 'Pole sign', cat: 'Signs', col: { kind: 'box', w: 3.2, d: 0.3, h: 4.5 }, text: 'OPEN' },
  boardsign: { label: 'Board sign', cat: 'Signs', col: { kind: 'box', w: 2.4, d: 0.2, h: 1.6 }, text: 'SALE' },
  pallets: { label: 'Pallets + crates', cat: 'Back lot', col: { kind: 'box', w: 2.2, d: 1.1, h: 0.8 } },
  acunit: { label: 'AC unit', cat: 'Back lot', col: { kind: 'box', w: 1.6, d: 1.1, h: 0.9 } },
  tires: { label: 'Tire stack', cat: 'Back lot', col: { kind: 'circle', r: 0.42, h: 0.8 } },
  cone: { label: 'Traffic cone', cat: 'Back lot', col: null },
  barricade: { label: 'Barricade', cat: 'Back lot', col: { kind: 'box', w: 2.4, d: 0.5, h: 1 } },
  picket: { label: 'Picket fence (4 m)', cat: 'Fences', col: { kind: 'box', w: 4, d: 0.2, h: 1.1 } },
  privacy: { label: 'Privacy fence (4 m)', cat: 'Fences', col: { kind: 'box', w: 4, d: 0.2, h: 1.9 } },
  chainlink: { label: 'Chain-link (4 m)', cat: 'Fences', col: { kind: 'box', w: 4, d: 0.15, h: 1.8 } },
  hedge: { label: 'Hedge (3 m)', cat: 'Fences', col: { kind: 'box', w: 3, d: 0.9, h: 1.2 } },
  smalltree: { label: 'Small tree', cat: 'Nature', col: { kind: 'circle', r: 0.25, h: 4 } },
  // surfaces (diet, 2026-12-19: "select, edit, and make ground textures, signs, decals"): sized in the inspector
  patch: { label: 'Pad / ground texture', cat: 'Surfaces', col: null, surf: { k: 'sidewalk', w: 4, d: 4, y: 0.07 } },
  sidewalk: { label: 'Sidewalk (snaps to roads)', cat: 'Surfaces', col: null, surf: { k: 'ms_walk', w: 6, d: 2.4, y: 0.1 } },
  decal: { label: 'Decal', cat: 'Surfaces', col: null, surf: { k: 'dc:oil', w: 1.6, d: 1.6, y: 0.08 } },
  // painted lines (diet, 2026-12-21: "paint and remove parking lines ... change the colors"): a row of stalls (stretch it
  // to add stalls, about 2.75 m each) and a single line; colour in the inspector
  stalls: { label: 'Parking stalls (row)', cat: 'Surfaces', col: null, surf: { w: 11, d: 5, y: 0.075, fg: '#f0f0f0' } },
  pline: { label: 'Painted line', cat: 'Surfaces', col: null, surf: { w: 5, d: 0.14, y: 0.075, fg: '#f0f0f0' } },
  wallsign: { label: 'Sign board', cat: 'Signs', col: null, text: 'OPEN', surf: { w: 2.4, d: 0.6, y: 2.6, bg: '#1f3a6a', fg: '#ffffff' } },
};
// ready-made pads on the shelf, matching the map's own paving (diet, 2026-12-22: "option to spawn asphalt pads ... check the
// pad in rosie's and the main street buildings"): texture + the tint the map gives it
export const PAD_PRESETS = {
  'patch:asphalt': { label: 'Asphalt pad (Main Street alleys)', k: 'asphalt', c: '#c8c8c8', w: 12, d: 8 },
  'patch:rd_lot': { label: "Asphalt pad (Rosie's lot)", k: 'rd_lot', c: '#ffffff', w: 12, d: 8 },
  'patch:ms_walk': { label: 'Paving pad (Main Street walks)', k: 'ms_walk', c: '#e8e0d4', w: 6, d: 4 },
};
// painted decals (hard pixels, transparent around); the Decal prop can also show any graffiti/poster, Claude texture or sprite
export const DECALS = { 'dc:oil': 'Oil stain', 'dc:manhole': 'Manhole', 'dc:drain': 'Storm drain', 'dc:crack': 'Cracks', 'dc:arrow': 'Road arrow', 'dc:stop': 'STOP (road paint)', 'dc:park': 'Parking P', 'dc:hop': 'Hopscotch', 'dc:leaves': 'Leaf litter', 'dc:puddle': 'Puddle' };

// caption textures, cached by text + colours
const TXT = new Map();
function textTex(text, bg, fg, w = 256, h = 64) {
  const k = `${text}|${bg}|${fg}|${w}x${h}`; if (TXT.has(k)) return TXT.get(k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = Math.max(2, h / 24); g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2);
  let px = Math.floor(h * 0.62); g.font = `bold ${px}px Arial, sans-serif`; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const tw = g.measureText(text).width, max = w * 0.88; g.save(); g.translate(w / 2, h / 2 + 1); if (tw > max) g.scale(max / tw, 1); g.fillText(text, 0, 0); g.restore();
  // hard pixels like the rest of the game: snap the anti-aliased text to the two colours
  const img = g.getImageData(0, 0, w, h), d = img.data, B = new THREE.Color(bg), Fc = new THREE.Color(fg);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const near = (r - Fc.r) ** 2 + (gg - Fc.g) ** 2 + (b - Fc.b) ** 2 < (r - B.r) ** 2 + (gg - B.g) ** 2 + (b - B.b) ** 2;
    const C = near ? Fc : B; d[i] = C.r * 255; d[i + 1] = C.g * 255; d[i + 2] = C.b * 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  TXT.set(k, t); return t;
}
function plate(g, text, bg, fg, w, h, x, y, z, ry = 0, both = true) {
  const m = new THREE.MeshLambertMaterial({ map: textTex(text, bg, fg) });
  for (const s of both ? [0, Math.PI] : [0]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x + Math.sin(ry + s) * 0.03, y, z + Math.cos(ry + s) * 0.03); p.rotation.y = ry + s; g.add(p); }
}
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });

// ---------- decals painted in code: 64x64, a few colours, Bayer-dithered edges ----------
const DC = new Map();
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hsh = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function decalTex(id) {
  if (DC.has(id)) return DC.get(id);
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), D = img.data;
  const put = (x, y, col, a = 255) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const i = (y * N + x) * 4, C = new THREE.Color(col); D[i] = C.r * 255; D[i + 1] = C.g * 255; D[i + 2] = C.b * 255; D[i + 3] = a; };
  const dith = (x, y, v) => v * 16 > BAYER[(y & 3) * 4 + (x & 3)];
  const P = { white: '#e8e4d8', yellow: '#e0c040', dark: '#1c1c20', iron: '#3a3a3e', rust: '#5a4030' };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N - 0.5, v = (y + 0.5) / N - 0.5, r = Math.hypot(u, v);
    if (id === 'dc:oil') { const n = r + (hsh(x >> 2, y >> 2) - 0.5) * 0.12; if (n < 0.42 && dith(x, y, (0.42 - n) * 5)) put(x, y, n < 0.2 ? '#141416' : '#22222a'); }
    else if (id === 'dc:puddle') { const n = r + (hsh(x >> 3, y >> 3, 3) - 0.5) * 0.18; if (n < 0.44) put(x, y, n > 0.38 ? '#2a3038' : (x + y) % 9 === 0 ? '#8a98b0' : '#3a4656'); }
    else if (id === 'dc:manhole') { if (r < 0.47) put(x, y, r > 0.43 ? P.dark : ((x >> 2) + (y >> 2)) % 2 ? P.iron : '#4a4a50'); }
    else if (id === 'dc:drain') { if (Math.abs(u) < 0.48 && Math.abs(v) < 0.3) put(x, y, Math.abs(u) > 0.44 || Math.abs(v) > 0.26 ? P.iron : (x >> 2) % 2 ? P.dark : '#4a4a50'); }
    else if (id === 'dc:crack') { const k = Math.abs(Math.sin(u * 9 + hsh(0, y >> 3) * 2) * 0.3 - v + (hsh(x >> 3, 7) - 0.5) * 0.08); if (k < 0.025 || (Math.abs(u + v * 0.6 - 0.1) < 0.02 && v > 0)) put(x, y, '#18181c'); }
    else if (id === 'dc:arrow') { const inShaft = Math.abs(u) < 0.07 && v > -0.05 && v < 0.46, inHead = v <= -0.05 && v > -0.45 && Math.abs(u) < (v + 0.45) * 0.75; if (inShaft || inHead) put(x, y, (hsh(x, y, 9) < 0.08) ? '#a8a49a' : P.white); }
    else if (id === 'dc:park') { const box = Math.abs(u) < 0.42 && Math.abs(v) < 0.42 && (Math.abs(u) > 0.36 || Math.abs(v) > 0.36); const Pp = (u > -0.15 && u < -0.07 && Math.abs(v) < 0.25) || (u > -0.15 && u < 0.15 && ((v > -0.25 && v < -0.18) || (v > -0.04 && v < 0.03))) || (u > 0.08 && u < 0.15 && v > -0.25 && v < 0.03); if (box || Pp) put(x, y, P.white); }
    else if (id === 'dc:hop') { const cx = Math.floor((u + 0.5) * 2), cy = Math.floor((v + 0.5) * 4), fu = ((u + 0.5) * 2) % 1, fv = ((v + 0.5) * 4) % 1; if (fu < 0.06 || fu > 0.94 || fv < 0.08 || fv > 0.92) put(x, y, (cx + cy) % 2 ? '#e8a0c0' : '#f0e8a0'); }
    else if (id === 'dc:leaves') { const h = hsh(x >> 1, y >> 1, 5); if (h < 0.18 * (1 - r * 1.6)) put(x, y, ['#a85a2a', '#c8862a', '#7a5a2a', '#d8b040'][Math.floor(hsh(x >> 1, y >> 1, 6) * 4)]); }
  }
  if (id === 'dc:stop') { g.putImageData(img, 0, 0); g.fillStyle = P.white; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(32, 32); const sw = g.measureText('STOP').width; g.scale(Math.min(1, 58 / sw), 1.8); g.fillText('STOP', 0, 0); g.restore(); }
  else g.putImageData(img, 0, 0);
  if (id === 'dc:stop') { const d = g.getImageData(0, 0, N, N); for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 110 ? 255 : 0; g.putImageData(d, 0, 0); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  DC.set(id, t); return t;
}
const DMAT = new Map();
function decalMat(key, map) {
  if (!DMAT.has(key)) DMAT.set(key, new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide }));
  return DMAT.get(key);
}
const PMAT = new Map();   // road paint, one material per colour; drawn over the paving it sits on
function paintMat(c) {
  if (!PMAT.has(c)) PMAT.set(c, new THREE.MeshLambertMaterial({ color: new THREE.Color(c), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  return PMAT.get(c);
}
/** Surfaces: ground textures, decals, sign boards. ctx: { clean(key) -> material, gen } */
export function buildSurface(type, g, p, ctx) {
  const d0 = MORE_PROPS[type].surf, k = p.k || d0.k, w = +p.w || d0.w, d = +p.d || d0.d, y = p.y !== undefined ? +p.y : d0.y;
  if (type === 'patch') {
    const gt = k.startsWith('gt:'), ts = gt || k === 'rd_lot' || k === 'ms_walk' || k === 'ms_trim' ? 0.5 : k === 'grass' ? 1 / 6 : 0.2;
    const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * ts, uv.getY(i) * d * ts);
    const tc = new THREE.Color(p.c || '#ffffff'), c = new Float32Array(geo.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = tc.r; c[i + 1] = tc.g; c[i + 2] = tc.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(geo, ctx.clean(k)); m.position.y = y; g.add(m); return true;
  }
  if (type === 'sidewalk') {   // paving with a kerb on its front (+z, the road side); the editor snaps it to road edges and to other pieces
    const colr = (geo, c) => { const C = new THREE.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = C.r; a[i * 3 + 1] = C.g; a[i * 3 + 2] = C.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
    const wd = d - 0.22, geo = new THREE.PlaneGeometry(w, wd).rotateX(-Math.PI / 2), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * wd / 2);
    const m = new THREE.Mesh(colr(geo, 0xffffff), ctx.clean(k)); m.position.set(0, y, -0.11); g.add(m);
    const kb = colr(new THREE.BoxGeometry(w, 0.12, 0.22), 0xb0aca4), km = new THREE.Mesh(kb, ctx.clean('ms_trim')); km.position.set(0, 0.06, d / 2 - 0.11); g.add(km);
    return true;
  }
  if (type === 'decal') {
    let mat = null;
    if (k.startsWith('dc:')) mat = decalMat(k, decalTex(k));
    else if (k.startsWith('sp:')) mat = ctx.gen && ctx.gen.spriteMat(k.slice(3));
    else mat = ctx.clean(k);
    const geo = p.wall ? new THREE.PlaneGeometry(w, d) : new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    const c = new Float32Array(geo.attributes.position.count * 3).fill(1); geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(geo, mat || decalMat('dc:oil', decalTex('dc:oil'))); m.position.set(0, p.wall ? (p.y !== undefined ? +p.y : 1.5) : y, p.wall ? 0.03 : 0); g.add(m); return true;
  }
  if (type === 'stalls' || type === 'pline') {
    const mat = paintMat(p.fg || d0.fg), LW = 0.14;
    const strip = (len, wid, x, z, rot = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, wid).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.rotation.y = rot; g.add(m); };
    if (type === 'pline') strip(w, d, 0, 0);
    else { const n = Math.max(1, Math.round(w / 2.75)), sp = w / n; for (let i = 0; i <= n; i++) strip(LW, d, -w / 2 + i * sp, 0); }
    return true;
  }
  if (type === 'wallsign') {
    const bg = p.bg || d0.bg, fg = p.fg || d0.fg, T = p.t || MORE_PROPS.wallsign.text;
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, d + 0.08, 0.06), new THREE.MeshLambertMaterial({ color: new THREE.Color(bg).multiplyScalar(0.7) }));
    back.position.set(0, y, 0.03); g.add(back);
    plate(g, T, bg, fg, w, d, 0, y, 0.035, 0, false); return true;
  }
  return false;
}

/** Adds the meshes of prop `type` to group g. part(g, geo, key, color, x, y, z, ry) makes one tinted mesh. p = the prop (p.t = caption). */
export function buildMore(type, g, part, p = {}) {
  const T = p.t || (MORE_PROPS[type] && MORE_PROPS[type].text) || '';
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n);
  switch (type) {
    case 'trashcan': part(g, cyl(0.3, 0.26, 0.9), 'plain', 0x1e3a2a, 0, 0.45, 0); part(g, cyl(0.33, 0.33, 0.08), 'plain', 0x1e3a2a, 0, 0.93, 0); break;
    case 'dumpster':
      part(g, box(1.9, 1.1, 1.15), 'metal', 0x2a5a3a, 0, 0.65, 0); part(g, box(1.92, 0.06, 1.25).rotateX(0.12), 'plain', 0x1e1e1e, 0, 1.25, 0.02);
      part(g, box(1.7, 0.16, 1.0), 'metal', 0x3a3a3a, 0, 0.08, 0); break;
    case 'planter': part(g, box(0.9, 0.5, 0.9), 'brick', 0xc8a080, 0, 0.25, 0); part(g, new THREE.IcosahedronGeometry(0.45, 0).scale(1, 0.8, 1), 'leaves', 0x6a9a4a, 0, 0.85, 0); break;
    case 'postlamp': {
      part(g, cyl(0.07, 0.11, 3.6, 8), 'metal', 0x1e1e22, 0, 1.8, 0); part(g, cyl(0.16, 0.2, 0.35, 8), 'metal', 0x1e1e22, 0, 0.18, 0);
      part(g, cyl(0.13, 0.08, 0.18, 8), 'metal', 0x1e1e22, 0, 3.68, 0); part(g, new THREE.ConeGeometry(0.12, 0.16, 8), 'metal', 0x1e1e22, 0, 4.3, 0);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), glow(0xfff0d8)); b.position.set(0, 3.98, 0); g.add(b); break;
    }
    case 'picnic':
      part(g, box(2, 0.08, 0.9), 'wood', 0xd8b890, 0, 0.75, 0);
      for (const s of [-1, 1]) { part(g, box(2, 0.06, 0.3), 'wood', 0xc8a880, 0, 0.45, s * 0.8); part(g, box(0.08, 0.75, 1.7), 'wood', 0xb89870, s * 0.8, 0.37, 0); }
      break;
    case 'hydrant': part(g, cyl(0.15, 0.18, 0.6, 10), 'plain', 0xc02a20, 0, 0.3, 0); part(g, new THREE.SphereGeometry(0.16, 10, 6, 0, 6.283, 0, 1.6), 'plain', 0xc02a20, 0, 0.6, 0); part(g, cyl(0.06, 0.06, 0.42, 6).rotateZ(Math.PI / 2), 'plain', 0xd8c040, 0, 0.42, 0); break;
    case 'mailbox':
      part(g, box(0.6, 0.85, 0.55), 'metal', 0x2a4a9a, 0, 0.62, 0); part(g, cyl(0.3, 0.3, 0.6, 10, 1).rotateZ(Math.PI / 2), 'metal', 0x2a4a9a, 0, 1.05, 0);
      for (const sx of [-0.25, 0.25]) for (const sz of [-0.22, 0.22]) part(g, box(0.06, 0.2, 0.06), 'metal', 0x1e2a50, sx, 0.1, sz);
      break;
    case 'newsbox': part(g, box(0.5, 0.7, 0.42), 'metal', 0xd8c040, 0, 0.6, 0); part(g, box(0.4, 0.3, 0.02), 'plain', 0xa8c8d8, 0, 0.75, 0.22); part(g, box(0.08, 0.25, 0.08), 'metal', 0x3a3a3a, 0, 0.12, 0); break;
    case 'bikerack': for (const x of [-0.6, 0, 0.6]) { part(g, new THREE.TorusGeometry(0.3, 0.025, 4, 12, Math.PI), 'metal', 0x3a3a40, x, 0.45, 0); for (const s of [-1, 1]) part(g, cyl(0.025, 0.025, 0.45, 6), 'metal', 0x3a3a40, x + s * 0.3, 0.22, 0); } break;
    case 'bollard': part(g, cyl(0.11, 0.12, 0.95, 10), 'metal', 0xd8c040, 0, 0.47, 0); part(g, cyl(0.12, 0.12, 0.08, 10), 'metal', 0x2a2a2e, 0, 0.75, 0); break;
    case 'flowerbed': {
      part(g, box(2.4, 0.2, 1.0), 'brick', 0xb8907a, 0, 0.1, 0); part(g, box(2.2, 0.06, 0.8), 'dirt', 0x6a4a34, 0, 0.2, 0);
      const C = [0xe04a6a, 0xf0d040, 0xf4f0e8, 0xa060d0, 0xff8040];
      for (let k = 0; k < 14; k++) { const x = -1 + (k % 7) * 0.33, z = k < 7 ? -0.2 : 0.2; part(g, new THREE.IcosahedronGeometry(0.11, 0), 'plain', C[(k * 3) % C.length], x, 0.32, z); part(g, cyl(0.02, 0.02, 0.15, 4), 'leaves', 0x4a8a3a, x, 0.25, z); }
      break;
    }
    case 'streetsign':
      part(g, cyl(0.04, 0.04, 3, 6), 'metal', 0x9a9ea6, 0, 1.5, 0);
      plate(g, T, '#1f6a3a', '#ffffff', 1.2, 0.25, 0, 2.85, 0, Math.PI / 2); plate(g, T, '#1f6a3a', '#ffffff', 1.2, 0.25, 0, 2.58, 0, 0); break;
    case 'stopsign': {
      part(g, cyl(0.04, 0.04, 2.6, 6), 'metal', 0x9a9ea6, 0, 1.3, 0);
      const o = new THREE.Mesh(new THREE.CircleGeometry(0.38, 8).rotateZ(Math.PI / 8), new THREE.MeshLambertMaterial({ map: textTex('STOP', '#c02020', '#ffffff', 128, 128) }));
      o.position.set(0, 2.4, 0.05); g.add(o); part(g, box(0.62, 0.62, 0.02), 'metal', 0x9a9ea6, 0, 2.4, 0.02); break;
    }
    case 'shopsign':
      for (const s of [-1, 1]) part(g, cyl(0.07, 0.07, 3.6, 8), 'metal', 0xc8ccd2, s * 1.3, 1.8, 0);
      part(g, box(3.1, 0.95, 0.24), 'plain', 0xf0ece0, 0, 3.9, 0); plate(g, T, '#b02a2a', '#fff4d0', 2.9, 0.8, 0, 3.9, 0.1); break;
    case 'boardsign':
      for (const s of [-1, 1]) part(g, box(0.1, 1.5, 0.1), 'wood', 0x8a6a4a, s * 1.0, 0.75, 0);
      part(g, box(2.3, 0.8, 0.06), 'wood', 0xe8e0d0, 0, 1.1, 0); plate(g, T, '#f4f0e4', '#2a2a2a', 2.2, 0.7, 0, 1.1, 0.02); break;
    case 'pallets':
      for (let k = 0; k < 4; k++) part(g, box(1.2, 0.12, 1.0), 'wood', 0xb89a70, 0, 0.07 + k * 0.15, 0);
      part(g, box(0.7, 0.7, 0.7), 'wood', 0xc8a878, 1.2, 0.35, 0.1); break;
    case 'acunit': part(g, box(1.5, 0.85, 1.0), 'metal', 0xc8c8c0, 0, 0.45, 0); part(g, cyl(0.38, 0.38, 0.04, 14), 'metal', 0x3a3a3a, 0, 0.9, 0); part(g, box(1.6, 0.06, 1.1), 'metal', 0x8a8a84, 0, 0.03, 0); break;
    case 'tires': for (let k = 0; k < 4; k++) part(g, new THREE.TorusGeometry(0.3, 0.12, 6, 12).rotateX(Math.PI / 2), 'plain', 0x1e1e1e, 0, 0.12 + k * 0.22, 0); break;
    case 'cone': part(g, new THREE.ConeGeometry(0.17, 0.7, 10), 'plain', 0xf06a20, 0, 0.37, 0); part(g, cyl(0.12, 0.13, 0.08, 10), 'plain', 0xf4f4f4, 0, 0.45, 0); part(g, box(0.4, 0.04, 0.4), 'plain', 0x2a2a2a, 0, 0.02, 0); break;
    case 'barricade':
      for (const y of [0.55, 0.9]) part(g, box(2.4, 0.22, 0.05), 'plain', 0xf06a20, 0, y, 0);
      for (const s of [-1, 1]) part(g, box(0.06, 1, 0.45), 'plain', 0xf4f4f4, s * 1.05, 0.5, 0);
      break;
    case 'picket':
      for (const y of [0.35, 0.8]) part(g, box(4, 0.08, 0.05), 'wood', 0xf4f4f0, 0, y, 0);
      for (let k = 0; k < 20; k++) part(g, box(0.09, 1.05, 0.03), 'wood', 0xf8f8f4, -1.9 + k * 0.2, 0.52, 0.04);
      break;
    case 'privacy': part(g, box(4, 1.85, 0.06), 'fence', 0xc8a070, 0, 0.93, 0); for (const x of [-2, 0, 2]) part(g, box(0.1, 1.95, 0.1), 'wood', 0x8a6a4a, x, 0.97, -0.08); break;
    case 'chainlink': {
      for (const x of [-2, 0, 2]) part(g, cyl(0.035, 0.035, 1.8, 6), 'metal', 0x9a9ea6, x, 0.9, 0);
      part(g, cyl(0.025, 0.025, 4, 6).rotateZ(Math.PI / 2), 'metal', 0x9a9ea6, 0, 1.78, 0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.75), new THREE.MeshLambertMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      m.position.set(0, 0.88, 0); g.add(m); break;
    }
    case 'hedge': part(g, box(3, 1.2, 0.9), 'leaves', 0x4a7a3a, 0, 0.6, 0); break;
    case 'smalltree':
      part(g, cyl(0.08, 0.12, 1.8, 6), 'bark', 0xffffff, 0, 0.9, 0);
      part(g, new THREE.IcosahedronGeometry(1.0, 1), 'leaves', 0xffffff, 0, 2.3, 0); part(g, new THREE.IcosahedronGeometry(0.7, 1), 'leaves', 0xdfffd0, 0.3, 2.9, -0.1); break;
    default: return false;
  }
  return true;
}
