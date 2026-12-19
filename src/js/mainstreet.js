// Main Street district (2026-12-19, diet: "reworking the center of town. I want all businesses to be bunched up in their
// own district ... the same look as small town USA main streets ... alleys in some places. trash cans, benches, dumpsters
// in the back of buildings, fences where it makes sense ... sidewalks"). Look: the church experiment's pixel-art kit
// (church.js): textures painted here at 32 px a metre, fixed palettes, ordered dithering, nearest-neighbour magnification.
//
// This file holds the storefront kit (materials + shop()) and the district layout (buildMainStreetDistrict). world.js
// merges the ms_* materials into its M table and calls the builder with a helper kit K; every piece goes through addS, so
// it merges into the per-material, per-chunk meshes (7 new materials = 7 draw calls when downtown is in view).
// Flicker rule (diet watches for it): no two faces of the same facing share a plane. Neighbouring shops never overlap in x
// (everything of a shop stays inside its own [-w/2, w/2]), and windows / signs are drawn with a depth offset.
import * as THREE from 'three';
import { lambert, phong } from './gfx.js';

export const MAIN_ST = true;   // flag: false keeps the old scattered downtown

// ---------- pixel painting (same method as church.js) ----------
let seed = 4242;
const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dith = (x, y, t) => t * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5;
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const add = (c, k) => [c[0] + k, c[1] + k, c[2] + k];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

function paint(w, h, fn, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = fn(x, y), i = (y * w + x) * 4;
    if (!p) { d[i + 3] = 0; continue; }
    d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p[3] ?? 255;
  }
  g.putImageData(img, 0, 0);
  if (o.post) o.post(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  if (o.atlas) { t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  else { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.NearestMipmapLinearFilter; }
  return t;
}

// Brick, running bond: 8 x 3 px bricks (0.25 x 0.094 m) with 1 px mortar. Two palettes: red (tint for shade) and pale
// (tint for any colour: tan, cream, painted blue...). 64 px = 2 m.
function brickTex(pal, mortar) {
  return paint(64, 64, (x, y) => {
    const row = Math.floor(y / 3), ly = y % 3, off = (row & 1) * 4, bx = Math.floor((x + off) / 8), lx = (x + off) & 7;
    if (ly === 2 || lx === 7) return dith(x, y, 0.15) ? add(mortar, -14) : mortar;
    const h = hash(bx, row);
    let c = pal[Math.floor(h * pal.length)];
    if (ly === 0 && lx < 6) c = add(c, 10);   // lit top edge
    if (h > 0.93) c = mul(c, 0.82);            // the odd burnt brick
    if (R() < 0.06) c = add(c, -12);
    return c;
  });
}
// Painted trim (cornices, pilasters, sign boards): near white, tint gives the colour. 32 px = 1 m.
function trimTex() {
  return paint(32, 32, (x, y) => {
    let c = [236, 234, 228];
    if (y === 31) c = [196, 192, 184]; else if (y === 0) c = [250, 249, 246];
    else { const s = R(); if (s < 0.05) c = add(c, -10); else if (s < 0.07) c = add(c, 6); }
    return c;
  });
}
// Cornice band (v spans the band height, 64 px along = 2 m): cap moulding, scroll brackets every 16 px with panels, bed
// moulding and dentils. Near white; tint gives the colour.
function corniceTex() {
  return paint(64, 32, (x, y) => {
    const k = x & 15;
    if (y <= 2) return y === 0 ? [252, 250, 246] : [238, 236, 230];
    if (y === 3) return [150, 146, 140];
    if (y <= 20) {
      if (k <= 3) {   // bracket: lit left face, shaded right, scroll at the bottom
        const s = y > 16 ? (k === 0 || k === 3 ? [120, 116, 110] : [226, 222, 214]) : k === 0 ? [250, 248, 244] : k === 3 ? [170, 166, 158] : [236, 232, 226];
        return s;
      }
      if (y === 4) return [130, 126, 120];   // shadow under the cap
      if (k === 4 || y === 20) return [176, 172, 164];
      if (k >= 6 && k <= 13 && y >= 7 && y <= 17) return (k === 6 || y === 7) ? [190, 186, 178] : (k === 13 || y === 17) ? [248, 246, 240] : [230, 228, 220];   // panel
      return [222, 220, 212];
    }
    if (y === 21) return [246, 244, 238];
    if (y <= 25) return (x % 4) < 2 ? [240, 238, 232] : [140, 136, 130];   // dentils
    if (y === 26) return [180, 176, 168];
    if (y <= 30) return [234, 232, 224];
    return [170, 166, 158];
  });
}
// Tar and gravel flat roof. 64 px = 2 m.
function roofTex() {
  return paint(64, 64, (x, y) => {
    const s = R(); let c = [92, 92, 96];
    if (s < 0.2) c = [70, 70, 74]; else if (s < 0.32) c = [112, 110, 108]; else if (s < 0.35) c = [136, 132, 126];
    if (hash(x >> 3, y >> 3) < 0.08) c = add(c, -14);   // patched spots
    return c;
  });
}
// Sidewalk: 1 m concrete slabs with expansion joints, a little grime. 64 px = 2 m.
function walkTex() {
  return paint(64, 64, (x, y) => {
    let c = add([198, 194, 186], Math.round((hash(x >> 5, y >> 5) - 0.5) * 10));
    if ((x & 31) === 31 || (y & 31) === 31) c = [150, 146, 140];
    else if ((x & 31) === 0 || (y & 31) === 0) c = add(c, 8);
    else { const s = R(); if (s < 0.07) c = add(c, -14); else if (s < 0.1) c = add(c, 8); }
    if (hash(x >> 2, y >> 2) < 0.015) c = [120, 116, 110];   // gum spots
    return c;
  });
}
// Awning canvas, stripes across u (8 px each): white and light grey, tint gives the colour (white stripes stay pale).
function awningTex() {
  return paint(32, 32, (x, y) => {
    const st = (x >> 3) & 1;
    let c = st ? [250, 248, 244] : [170, 168, 164];
    if (y === 0) c = add(c, -40);
    if (dith(x, y, 0.08)) c = add(c, -12);
    return c;
  });
}

// Atlas 256 x 256 (cells in px, origin top left) + a lit copy for the night.
const ATL = {
  W: 256, H: 256,
  upSeg: [0, 0, 32, 64], upRect: [32, 0, 32, 64], upArch: [64, 0, 32, 64],   // upper windows (1 x 2 m)
  glass: [96, 0, 64, 64],          // shop display window (2 x 2 m)
  door: [160, 0, 32, 80],          // shop door with transom (1 x 2.5 m)
  backDoor: [192, 0, 32, 72],      // steel back door (1 x 2.25 m)
  transom: [0, 80, 64, 16],        // prism-glass transom strip (2 x 0.5 m)
  kick: [64, 80, 64, 16],          // panelled kick plate (2 x 0.5 m)
  glass2: [128, 80, 64, 64],       // display window, other goods
  vent: [224, 0, 32, 32],          // louvred vent
};
function upperWin(x, y, w, h, kind, lit) {
  // stone lintel + sill, wood sash, two panes (upper and lower), dark glass with a sky glint
  if (kind === 'arch') { const r = w / 2; if (y < r && Math.hypot(x + 0.5 - r, y + 0.5 - r) > r) return null; }
  if (kind === 'seg' && y < 6) { const dy = 6 - Math.round(2 * Math.sin(Math.PI * (x + 0.5) / w)); if (y < dy - 4) return null; }
  const edge = Math.min(x, w - 1 - x);
  const top = kind === 'rect' ? 6 : kind === 'seg' ? 6 : 4;
  if (y >= h - 4) return lit ? [0, 0, 0] : y === h - 4 ? [244, 240, 230] : [200, 196, 186];            // sill
  if (y < top) return lit ? [0, 0, 0] : (y === top - 1 ? [150, 146, 138] : edge < 1 ? [200, 196, 186] : [232, 228, 218]);   // lintel
  if (edge < 3) return lit ? [0, 0, 0] : edge < 1 ? [90, 72, 60] : [236, 232, 222];                       // casing
  const mid = Math.floor((top + h - 4) / 2);
  if (y === mid || y === mid + 1 || edge === 3 || y === top) return lit ? [40, 26, 12] : [228, 224, 214];   // sash
  if (lit) { const k = 0.8 + 0.2 * hash(x >> 3, y > mid ? 1 : 0); return [255 * k, 206 * k, 130 * k]; }
  let c = y < mid ? [52, 62, 80] : [40, 46, 60];
  if (((x + y) % 17) < 2 && y < mid) c = [112, 128, 150];
  else if (y > mid + 2 && dith(x, y, 0.25)) c = [96, 70, 52];   // a curtain
  return c;
}
function shopGlass(x, y, w, h, lit, alt) {
  // aluminium frame, big pane, goods on shelves behind (two variants), a reflection streak
  const edge = Math.min(x, w - 1 - x, y, h - 1 - y);
  if (edge < 2) return lit ? [0, 0, 0] : [58, 56, 54];
  if (x === (w >> 1) || x === (w >> 1) - 1) return lit ? [0, 0, 0] : [70, 68, 66];   // centre mullion
  const sh = alt ? [20, 36, 52] : [16, 30, 44];   // shelf rows
  const onShelf = sh.includes(y);
  let c;
  if (onShelf) c = [120, 100, 80];
  else {
    const row = y < 20 ? 0 : y < 36 ? 1 : y < 52 ? 2 : 3, k = Math.floor(x / 5);
    const item = hash(k + (alt ? 50 : 0), row);
    const PAL = alt ? [[180, 60, 60], [60, 120, 170], [220, 190, 80], [90, 150, 90], [200, 200, 200]] : [[200, 120, 60], [120, 70, 140], [70, 150, 160], [230, 220, 190], [180, 60, 90]];
    const yIn = (y - [6, 21, 37, 53][row]);
    c = item > 0.35 && yIn > (item * 6) | 0 && yIn < 14 ? PAL[Math.floor(item * 13) % PAL.length] : [34, 38, 44];
  }
  if (lit) return mul(c[0] < 40 ? [255, 214, 150] : c, c[0] < 40 ? 0.8 : 1.15);
  c = mul(c, 0.55);
  if (((x - y + 64) % 29) < 3) c = add(c, 50);   // reflection
  return c;
}
function doorPx(x, y, w, h, lit) {
  const edge = Math.min(x, w - 1 - x);
  if (edge < 2 || y < 2) return lit ? [0, 0, 0] : [44, 40, 38];
  if (y < 16) { if (y === 15 || y === 2) return lit ? [0, 0, 0] : [44, 40, 38]; return lit ? [255, 210, 140] : ((x + y) % 9 < 1 ? [120, 130, 140] : [50, 58, 70]); }   // transom
  if (y > h - 12) return lit ? [0, 0, 0] : y === h - 12 ? [190, 160, 90] : [60, 54, 50];                     // kick panel
  if (edge < 4 || y < 19) return lit ? [0, 0, 0] : [70, 64, 60];
  if (y > 44 && y < 47) return lit ? [0, 0, 0] : [200, 170, 90];   // push bar
  if (lit) return [255, 214, 150];
  return ((x + y) % 13) < 2 ? [110, 122, 136] : [36, 42, 50];
}
function backDoorPx(x, y, w, h) {
  const edge = Math.min(x, w - 1 - x);
  if (edge < 2 || y < 2) return [70, 70, 72];
  if (y >= 8 && y < 22 && edge >= 8) return edge === 8 || y === 8 ? [40, 40, 44] : [60, 66, 72];   // wired glass
  let c = [128, 132, 136];
  if (x === w - 7 && y > 36 && y < 40) c = [200, 200, 200];
  if (dith(x, y, 0.1 + 0.3 * (y / h))) c = add(c, -16);   // scuffs low down
  return c;
}
function atlasTex(lit) {
  return paint(ATL.W, ATL.H, (x, y) => {
    const inC = (c) => x >= c[0] && x < c[0] + c[2] && y >= c[1] && y < c[1] + c[3];
    const L = (c) => [x - c[0], y - c[1], c[2], c[3]];
    if (inC(ATL.upSeg)) return upperWin(...L(ATL.upSeg), 'seg', lit);
    if (inC(ATL.upRect)) return upperWin(...L(ATL.upRect), 'rect', lit);
    if (inC(ATL.upArch)) return upperWin(...L(ATL.upArch), 'arch', lit);
    if (inC(ATL.glass)) return shopGlass(...L(ATL.glass), lit, false);
    if (inC(ATL.glass2)) return shopGlass(...L(ATL.glass2), lit, true);
    if (inC(ATL.door)) return doorPx(...L(ATL.door), lit);
    if (inC(ATL.backDoor)) { const p = backDoorPx(...L(ATL.backDoor)); return lit ? [0, 0, 0] : p; }
    if (inC(ATL.transom)) { const [lx, ly] = L(ATL.transom); if (ly < 2 || ly > 13 || lx % 8 === 0) return lit ? [0, 0, 0] : [58, 56, 54]; return lit ? [255, 220, 160] : ((lx + ly) & 3) ? [150, 168, 176] : [190, 206, 210]; }
    if (inC(ATL.kick)) { const [lx, ly] = L(ATL.kick); if (lit) return [0, 0, 0]; const k = lx & 15; if (ly < 2 || ly > 13 || k < 2) return [64, 58, 54]; return k === 2 || ly === 2 ? [40, 36, 34] : k === 15 || ly === 13 ? [110, 100, 92] : [86, 78, 72]; }
    if (inC(ATL.vent)) { const [lx, ly] = L(ATL.vent); if (lit) return [0, 0, 0]; if (Math.min(lx, 31 - lx, ly, 31 - ly) < 2) return [150, 150, 150]; return (ly & 3) === 0 ? [180, 180, 180] : (ly & 3) === 1 ? [90, 90, 92] : [60, 60, 64]; }
    return null;
  }, { atlas: true });
}

/** The district's materials, merged into world.js's M table (keys ms_*). */
export function mainStreetMats() {
  seed = 4242;
  const atlas = atlasTex(false), lit = atlasTex(true);
  return {
    ms_brick: lambert({ map: brickTex([[150, 66, 50], [140, 58, 46], [162, 76, 56], [128, 54, 44], [156, 70, 60]], [178, 168, 156]), vertexColors: true }),
    ms_pbrick: lambert({ map: brickTex([[232, 226, 214], [222, 216, 204], [240, 236, 226], [214, 206, 194]], [170, 164, 154]), vertexColors: true }),
    ms_trim: lambert({ map: trimTex(), vertexColors: true }),
    ms_cornice: lambert({ map: corniceTex(), vertexColors: true }),
    ms_roof: lambert({ map: roofTex(), vertexColors: true }),
    ms_walk: lambert({ map: walkTex(), vertexColors: true }),
    ms_awning: lambert({ map: awningTex(), vertexColors: true, side: THREE.DoubleSide }),
    ms_atlas: lambert({ map: atlas, emissiveMap: lit, emissive: 0x000000, vertexColors: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
  };
}

// ---------- geometry helpers (UVs in metres) ----------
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
/** bx without its top face (the flat roof plane sits there instead). */
function bxOpen(w, h, d, su, sv) {
  const g = bx(w, h, d, su, sv), idx = g.index.array, keep = [];
  for (const gr of g.groups) if (gr.materialIndex !== 2) for (let i = gr.start; i < gr.start + gr.count; i++) keep.push(idx[i]);
  g.setIndex(keep); g.clearGroups();
  return g;
}
function bandBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    if (ny > 0.5) uv.setXY(i, 0.9, 0.95); else uv.setXY(i, (nx > 0.5 ? p.getZ(i) : p.getX(i)) * 0.5, p.getY(i) / h + 0.5);
  }
  return g;
}
function cell(c, w, h) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  const u0 = c[0] / ATL.W, u1 = (c[0] + c[2]) / ATL.W, v1 = 1 - c[1] / ATL.H, v0 = 1 - (c[1] + c[3]) / ATL.H;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
  return g;
}

/**
 * One storefront building. F = a world.js frame whose origin is the middle of the shop's front wall at ground level, local
 * +z = out toward the street (the body runs back to z = -d). o:
 *   w, d, floors (1-3), brick: 'red'|'pale', wall (tint), trim (tint), cornice: 'band'|'corbel'|'stepped'|'gable',
 *   up: 'seg'|'rect'|'arch', upN (windows per upper floor), doorX, doorW, wins: [[x, w]...] (display glass, ground floor),
 *   awning (tint) or null, name, signBg, signFg, glow, signW, lightCol, back: { door: x, dumpster: x|null, ac: true }
 * Returns { F, h } (h = roof height).
 */
export function shop(K, F, o) {
  const W = 0xffffff, w = o.w, d = o.d, fl = o.floors || 2, gh = 4.4, uh = 3.5, h = gh + uh * (fl - 1);
  const wallKey = o.brick === 'pale' ? 'ms_pbrick' : 'ms_brick', wall = o.wall ?? 0xffffff, trim = o.trim ?? 0xf0ece0;
  const geo = (g, key, col, x, y, z) => F.geo(g, key, col, x, y, z);
  const box = (x, y, z, ww, hh, dd, key, col, su, sv) => geo(bx(ww, hh, dd, su, sv), key, col, x, y, z);
  const pane = (c, x, y, z, ww, hh, dir = 0) => { const g = cell(c, ww, hh); if (dir) g.rotateY([0, Math.PI, Math.PI / 2, -Math.PI / 2][dir]); geo(g, 'ms_atlas', W, x, y, z); };
  const hw = w / 2 - 0.01;   // nothing of this shop reaches its neighbour's plane
  // body + flat roof (the front wall rises into a parapet)
  geo(bxOpen(w - 0.02, h, d), wallKey, wall, 0, h / 2, -d / 2);
  { const g = new THREE.PlaneGeometry(w - 0.02, d), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * d / 2); geo(g.rotateX(-Math.PI / 2), 'ms_roof', W, 0, h, -d / 2); }
  F.bld(0, -d / 2, w, d, h + 0.6);
  // parapet + cornice
  const style = o.cornice || 'band';
  const pz = 0.0;
  if (style === 'stepped') {
    box(0, h + 0.5, pz - 0.15, w - 0.02, 1.0, 0.3, wallKey, wall);
    box(0, h + 1.25, pz - 0.15, Math.min(w * 0.4, 4), 0.5, 0.3, wallKey, wall);
    box(0, h + 1.56, pz - 0.15, Math.min(w * 0.4, 4) + 0.2, 0.12, 0.42, 'ms_trim', trim, 1, 1);
  } else if (style === 'gable') {
    box(0, h + 0.5, pz - 0.15, w - 0.02, 1.0, 0.3, wallKey, wall);
    const t = new THREE.BufferGeometry(), gw = Math.min(w * 0.36, 3.2), gh2 = 0.9;
    t.setAttribute('position', new THREE.Float32BufferAttribute([-gw, 0, 0, gw, 0, 0, 0, gh2, 0], 3));
    t.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, gw, 0, gw / 2, gh2], 2)); t.computeVertexNormals();
    geo(t, 'ms_trim', trim, 0, h + 1.0, pz + 0.01);
  } else box(0, h + 0.4, pz - 0.15, w - 0.02, 0.8, 0.3, wallKey, wall);
  geo(bandBox(w - 0.2, 0.75, 0.5), 'ms_cornice', trim, 0, h - 0.15, pz + 0.1);   // bracketed cornice under the roof line
  box(0, h + 0.28, pz + 0.12, w - 0.12, 0.16, 0.56, 'ms_trim', trim, 1, 1);       // its cap
  if (style !== 'stepped' && style !== 'gable') box(0, h + 0.86, pz - 0.15, w - 0.12, 0.12, 0.42, 'ms_trim', trim, 1, 1);   // parapet coping
  // upper floors: stone belt course + windows
  const upN = o.upN ?? Math.max(1, Math.round((w - 1.2) / 2.4));
  for (let f = 1; f < fl; f++) {
    const y0 = gh + uh * (f - 1);
    box(0, y0 + 0.06, pz + 0.06, w - 0.12, 0.14, 0.12, 'ms_trim', trim, 1, 1);
    for (let k = 0; k < upN; k++) {
      const x = -w / 2 + (k + 0.5) * w / upN;
      pane(ATL[o.up === 'rect' ? 'upRect' : o.up === 'arch' ? 'upArch' : 'upSeg'], x, y0 + 1.75, pz + 0.02, 1.05, 2.1);
    }
  }
  // ground floor: pilasters, sign board, display glass on kick plates, transom strip, door
  const fz = pz;
  for (const s of [-1, 1]) box(s * (hw - 0.2), gh / 2 - 0.1, fz + 0.08, 0.38, gh - 0.2, 0.16, 'ms_trim', trim, 1, 1);
  box(0, gh - 0.55, fz + 0.07, w - 0.84, 0.86, 0.14, 'ms_trim', trim, 1, 1);   // sign board
  const doorX = o.doorX ?? 0, doorW = o.doorW ?? 1.3;
  pane(ATL.door, doorX, 1.25, fz + 0.03, doorW, 2.5);
  for (const [x, ww] of o.wins || []) {
    pane(o.alt ? ATL.glass2 : ATL.glass, x, 1.65, fz + 0.03, ww, 2.1);
    pane(ATL.kick, x, 0.3, fz + 0.03, ww, 0.6);
    pane(ATL.transom, x, 2.95, fz + 0.03, ww, 0.42);
  }
  if (o.awning !== undefined && o.awning !== null) {
    const aw = w - 1.0, ad = 1.6, a = 0.42;
    const g = new THREE.PlaneGeometry(aw, ad), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * aw, uv.getY(i) * ad);
    g.rotateX(-Math.PI / 2 + a);
    geo(g, 'ms_awning', o.awning, 0, 3.2 - Math.sin(a) * ad / 2, fz + Math.cos(a) * ad / 2 + 0.05);
    const v = new THREE.PlaneGeometry(aw, 0.28), vu = v.attributes.uv; for (let i = 0; i < vu.count; i++) vu.setX(i, vu.getX(i) * aw);
    geo(v, 'ms_awning', o.awning, 0, 3.2 - Math.sin(a) * ad - 0.14, fz + Math.cos(a) * ad + 0.05);   // valance
  }
  if (o.name) F.sign(o.name, o.signBg ?? '#1e2a24', o.signFg ?? '#f0e0b0', o.signW ?? Math.min(w - 1.4, 9), 0.7, gh - 0.55, fz + 0.2, { tw: 512, th: 64, glow: o.glow });
  F.light(doorX, 3.0, fz + 1.4, o.lightCol ?? 0xffe0b0, 0.6);
  // back: steel door, a light over it, AC unit, vents
  const b = o.back || {};
  const bdx = b.door ?? (w > 6 ? -w / 2 + 1.6 : 0);
  pane(ATL.backDoor, bdx, 1.125, -d - 0.03, 1.0, 2.25, 1);
  geo(new THREE.BoxGeometry(0.3, 0.2, 0.25), 'metal', 0x3a3a3e, bdx, 2.5, -d - 0.13);
  F.light(bdx, 2.4, -d - 0.6, 0xffe8c0, 0.35);
  if (w > 5) pane(ATL.vent, bdx + 2, 3.2, -d - 0.03, 0.6, 0.6, 1);
  if (b.ac !== false && w > 6) K.roofUnit(F, w / 4, h, -d / 2 - 1);
  return { F, h };
}

// ---------------------------------------------------------------------------------------------------------------------
// The district. Main St (Hwy 9) runs along z = 0, 12 m wide (kerbs at z = +-6); sidewalks z +-6..+-9.5, shop fronts at
// z = +-9.5. North side frames face +z (frame yaw 0), south side frames face -z (yaw PI: local +x is world -x).
//   N1  north, x 6.5..53.5:  First Farmers Bank, Post Office, (passage), Donut Hole, Pizza City; rear alley + parking lot
//   S2  south, x 27..54:     Rosie's Diner, Dollar Barn; pocket plaza in the corner by Old Mill Rd; rear alley
//   S3  south, x 66.5..124:  Bev's Threads, Sal's Barber, Lucky Pawn, Hank's Hardware (same doors as before, so the
//                            interiors line up), lumber yard; rear alley with privacy fences against the back yards
// Quik Stop (gas) moves to the old car wash lot at the district's west edge, the car wash out to Hwy 9 East.
const FRONT = 9.5;
const north = (K, x) => K.frame(x, -FRONT, 0);
const south = (K, x) => K.frame(x, FRONT, Math.PI);
const awayFrom = (F, lx, out) => { const [x, z] = F.at(lx, out); return { x, z }; };

/** A sidewalk strip with a kerb: x0..x1 along Main St on side s (-1 north, +1 south). */
function sidewalk(K, x0, x1, s, z0 = 6, z1 = FRONT) {
  const w = x1 - x0, d = z1 - z0 - 0.22, cx = (x0 + x1) / 2, cz = s * (z0 + 0.22 + z1) / 2;   // the walk starts behind the kerb (no shared top face)
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 2, uv.getY(i) * d / 2);
  K.addS(g, 'ms_walk', 0xffffff, cx, 0.1, cz);
  K.addS(bx(w, 0.12, 0.22, 0.5, 0.5), 'ms_trim', 0xb0aca4, cx, 0.04, s * (z0 + 0.11));   // kerb
}
/** Black cast-iron pedestrian lamp with a frosted globe. */
function postLamp(K, x, z) {
  K.addS(new THREE.CylinderGeometry(0.07, 0.11, 3.6, 8), 'metal', 0x1e1e22, x, 1.8, z);
  K.addS(new THREE.CylinderGeometry(0.16, 0.2, 0.35, 8), 'metal', 0x1e1e22, x, 0.18, z);
  K.addS(new THREE.CylinderGeometry(0.13, 0.08, 0.18, 8), 'metal', 0x1e1e22, x, 3.68, z);
  K.addS(new THREE.SphereGeometry(0.25, 10, 8), 'lamp', 0xffffff, x, 3.98, z);
  K.addS(new THREE.ConeGeometry(0.12, 0.16, 8), 'metal', 0x1e1e22, x, 4.3, z);
  K.colliders.push({ cx: x, cz: z, r: 0.14, h: 4 });
  K.lights.push({ x, y: 3.9, z, c: 0xffd8a8, i: 0.7 });
  K.halos.push({ x, y: 3.98, z, s: 1.4, c: 0xffd090 });
}
/** Planter box with a shrub. */
function planter(K, x, z) {
  K.addS(bx(0.9, 0.5, 0.9, 1, 1), 'ms_pbrick', 0xc8a080, x, 0.25, z);
  K.addS(new THREE.IcosahedronGeometry(0.45, 0).scale(1, 0.8, 1), 'leaves', 0x6a9a4a, x, 0.85, z);
  K.colliders.push({ cx: x, cz: z, r: 0.5, h: 0.6, top: 0.5 });
}
/** Commercial dumpster (steel bin, sloped lids) at world x, z facing ry. */
function dumpster(K, x, z, ry, col = 0x2a5a3a) {
  const F = K.frame(x, z, ry);
  F.box(0, 0.65, 0, 1.9, 1.1, 1.15, 'metal', col);
  F.geo(new THREE.BoxGeometry(1.92, 0.06, 1.25).rotateX(0.12), 'plain', 0x1e1e1e, 0, 1.25, 0.02);
  F.box(0, 0.08, 0, 1.7, 0.16, 1.0, 'metal', 0x3a3a3a);
  for (const s of [-1, 1]) F.box(s * 1.0, 0.75, 0, 0.08, 0.12, 0.9, 'metal', 0x3a3a3a);
  F.col(0, 0, 2.0, 1.3, 1.3);
}
/** Stack of wooden pallets / crates against a back wall. */
function crates(K, x, z, ry) {
  const F = K.frame(x, z, ry);
  for (let k = 0; k < 4; k++) F.box(0, 0.07 + k * 0.15, 0, 1.2, 0.12, 1.0, 'wood', 0xb89a70);
  F.box(1.2, 0.35, 0.1, 0.7, 0.7, 0.7, 'wood', 0xc8a878);
  F.col(0.4, 0, 2.2, 1.1, 0.8);
}
/** Asphalt service alley between world x0..x1 at z0..z1. */
function alley(K, x0, x1, z0, z1) {
  K.frame((x0 + x1) / 2, (z0 + z1) / 2, 0).flat(0, 0, x1 - x0, z1 - z0, 'asphalt', 0xc8c8c8, 0.045, '#5a5a60');
}

export function buildMainStreetDistrict(K) {
  const P = K.places;
  { const m = K.M.ms_atlas, wm = K.M.window;   // shop glass + upstairs windows glow when the town's windows do
    K.animated.push({ obj: null, fn: () => { if (!m.emissive.equals(wm.emissive)) m.emissive.copy(wm.emissive); } }); }
  // ---------------- N1: north side, x 6.5..53.5 ----------------
  {
    const F = north(K, 12.5);
    shop(K, F, { w: 12, d: 14, floors: 2, brick: 'pale', wall: 0xe6dcc6, trim: 0xf4f0e4, cornice: 'band', up: 'arch', upN: 4, doorX: 0, doorW: 1.5,
      wins: [[-3.6, 2.6], [3.6, 2.6]], name: 'FIRST FARMERS BANK', signBg: '#20303a', signFg: '#e8d8a0', lightCol: 0xfff0c8 });
    P.bank = { ...awayFrom(F, 0, 2), name: 'First Farmers Bank' };
    F.sign('EST. 1908', '#e6dcc6', '#20303a', 1.6, 0.35, 8.1, 0.2, { tw: 256, th: 48 });
  }
  {
    const F = north(K, 24.5);
    shop(K, F, { w: 12, d: 14, floors: 2, brick: 'red', wall: 0xf0e4e0, trim: 0x2a3a5a, cornice: 'stepped', up: 'seg', upN: 4, doorX: 0, doorW: 1.5,
      wins: [[-3.4, 3.0], [3.4, 3.0]], name: 'U.S. POST OFFICE', signBg: '#2a3a5a', signFg: '#f4f0e0', lightCol: 0xf0f4ff });
    P.postOffice = { ...awayFrom(F, -2.2, 2), name: 'Post Office' };
    // flagpole + blue collection box at the kerb
    { const [x, z] = F.at(4.6, 6.4); K.addS(new THREE.CylinderGeometry(0.05, 0.07, 7, 6), 'metal', 0xdcdcdc, x, 3.5, z); K.colliders.push({ cx: x, cz: z, r: 0.12, h: 7 });
      K.addS(new THREE.BoxGeometry(1.4, 0.8, 0.03), 'plain', 0x2a3a7a, x + 0.75, 6.5, z); }
    F.box(-4.8, 0.6, 6.6, 0.6, 1.0, 0.55, 'metal', 0x2a4a9a); F.geo(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), 'metal', 0x2a4a9a, -4.8, 1.1, 6.6); F.col(-4.8, 6.6, 0.6, 0.6, 1.3);
  }
  // passage x 30.5..33.5 to the parking lot behind
  {
    const cx = 38.5, F = north(K, cx);
    const r = shop(K, F, { w: 10, d: 13, floors: 2, brick: 'pale', wall: 0xf8d8e0, trim: 0xb05070, cornice: 'gable', up: 'rect', upN: 3, doorX: 0, doorW: 1.2,
      wins: [[-3, 2.0], [3, 2.0]], awning: 0xe06090, name: 'DONUT HOLE', signBg: '#b05070', signFg: '#fff0f6', glow: true, lightCol: 0xff90c8 });
    const dn = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.4, 5, 8), lambert({ color: 0xf080b0 }));
    const [dx, dz] = F.at(0, -1.2); dn.position.set(dx, r.h + 2.3, dz); K.scene.add(dn);
    K.addS(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 6), 'metal', 0x888888, dx, r.h + 0.8, dz);
    K.animated.push({ obj: dn, fn: (t) => { dn.rotation.y = t; } });
    K.halos.push({ x: dx, y: r.h + 2.3, z: dz, s: 4, c: 0xff60b0 });
    const door = awayFrom(F, 0, 0.03);
    P.donut = { ...awayFrom(F, 0, 2.5), door: { ...door, yaw: 0 }, wins: [[3, 3, 2.4], [-3, -3, 2.4]].map(([lx, ix, iz]) => ({ ...awayFrom(F, lx, 0.03), ix, iz })) };
  }
  {
    const cx = 48.5, F = north(K, cx);
    shop(K, F, { w: 10, d: 13, floors: 2, brick: 'red', wall: 0xffffff, trim: 0x2a7a3a, cornice: 'band', up: 'seg', upN: 3, doorX: 1, doorW: 1.1,
      wins: [[-3.3, 1.9], [-1.1, 1.9], [3, 1.9]], alt: true, awning: 0xd02a2a, name: 'PIZZA CITY', signBg: '#d02a2a', signFg: '#fff4d0', glow: true, lightCol: 0xffd0a0 });
    P.pizza = { ...awayFrom(F, 1, 1.97), yaw: 0 };
  }
  sidewalk(K, 3, 54.5, -1);
  alley(K, -10, 55, -27.5, -23);
  K.frame(32, -37, 0).flat(0, 0, 44, 18, 'asphalt', 0xd8d8d8, 0.04, '#6a6a70');   // municipal lot behind the shops
  for (let k = 0; k < 9; k++) K.addS(new THREE.BoxGeometry(0.12, 0.02, 4.5), 'plain', 0xf0f0f0, 14 + k * 4.5, 0.1, -40.5);   // 6 cm over the lot, no flicker
  alley(K, 30.6, 33.4, -23, -9.6);
  // ---------------- S2: south side, x 27..54 ----------------
  {
    const cx = 35, F = south(K, cx);
    shop(K, F, { w: 16, d: 11, floors: 1, brick: 'pale', wall: 0xf4f0e8, trim: 0xd02a2a, cornice: 'band', doorX: 6.5, doorW: 1.2,
      wins: [[-6.2, 2.0], [-3.8, 2.0], [0.6, 2.0], [3.4, 2.0]], awning: 0xd02a2a, name: "ROSIE'S DINER", signBg: '#111111', signFg: '#ff4a6a', glow: true, signW: 9, lightCol: 0xff6a8a });
    F.sign('OPEN 24 HRS', null, '#40ff80', 1.6, 0.4, 2.85, 0.22, { glow: true, lx: -1.6 });
    const door = awayFrom(F, 6.5, 0.03);
    P.diner = { ...awayFrom(F, 0, 1.4), name: "Rosie's Diner", door: { ...door, yaw: Math.PI }, wins: [[-3.8, -3.0, 3.2], [0.6, 0.5, 3.2]].map(([lx, ix, iz]) => ({ ...awayFrom(F, lx, 0.03), ix, iz })) };
  }
  {
    const F = south(K, 48.5);
    shop(K, F, { w: 11, d: 11, floors: 2, brick: 'red', wall: 0xe8d0c0, trim: 0x9a2a22, cornice: 'stepped', up: 'rect', upN: 3, doorX: -2.5, doorW: 1.3,
      wins: [[0.6, 2.4], [3.4, 2.4]], alt: true, awning: 0x9a2a22, name: 'DOLLAR BARN', signBg: '#9a2a22', signFg: '#fff0c0', lightCol: 0xfff0c8 });
    P.dollar = { ...awayFrom(F, -2.5, 2), name: 'Dollar Barn' };
  }
  sidewalk(K, 13, 54.5, 1);
  alley(K, 27, 55, 20.5, 24.5);
  // pocket plaza in the corner between Main St and Old Mill Rd
  {
    const pts = [[13.5, 9.6], [26.8, 9.6], [26.8, 19.8]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([pts[0][0], 0, pts[0][1], pts[2][0], 0, pts[2][1], pts[1][0], 0, pts[1][1]], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([pts[0][0] / 2, pts[0][1] / 2, pts[2][0] / 2, pts[2][1] / 2, pts[1][0] / 2, pts[1][1] / 2], 2)); g.computeVertexNormals();
    K.addS(g, 'ms_walk', 0xe8e0d4, 0, 0.1, 0);
    const F = K.frame(22, 12, Math.PI);
    K.bench(F, 0, 0.3, 0); K.bench(F, -3.4, -2.6, Math.PI / 2);
    planter(K, 25.6, 11); planter(K, 17, 11);
    K.trashCan(19.6, 10.8, 0x1e3a2a);
    K.tree(24.2, 15.5, 1.1, { kind: 'round' });
  }
  // ---------------- S3 sidewalk + alley (the shops themselves are rebuilt in world.js buildMainStreet) ----------------
  sidewalk(K, 65.5, 124, 1);
  sidewalk(K, 65.5, 124, -1);   // the school side
  sidewalk(K, -56, -10, -1);
  sidewalk(K, -56, 0.5, 1);
  alley(K, 66, 106.5, 21.6, 25.6);
  // ---------------- street furniture ----------------
  for (const x of [10, 26, 42, 70, 86, 102, 118]) { postLamp(K, x, 8.9); postLamp(K, x + 8, -8.9); }
  for (const [x, s] of [[17, -1], [29.8, -1], [44, -1], [30, 1], [45, 1], [80, 1], [104, 1]]) K.trashCan(x, s * 8.8, 0x1e3a2a);
  for (const [x, s, r] of [[22, -1, 0], [41, 1, Math.PI], [92.5, 1, Math.PI], [113, 1, Math.PI], [76, -1, 0]]) K.bench(K.frame(x, s * 8.6, s > 0 ? Math.PI : 0), 0, 0, r * 0);
  for (const [x, s] of [[8.5, -1], [53, -1], [28.5, 1], [53, 1], [67, 1], [123, 1]]) planter(K, x, s * 8.7);
  K.hydrant(31.5, -7.2); K.hydrant(56.2, 7.2);
  // ---------------- back of the blocks: dumpsters, crates, fences ----------------
  for (const [x, z, ry, c] of [[9, -23.8, 0, 0x2a5a3a], [21, -23.8, 0, 0x2a4a7a], [36, -23.4, 0, 0x2a5a3a], [46, -23.4, 0, 0x6a2a2a],
    [30, 21.3, Math.PI, 0x2a5a3a], [45, 21.3, Math.PI, 0x2a4a7a], [70, 22.4, Math.PI, 0x2a5a3a], [84, 22.4, Math.PI, 0x6a2a2a], [96, 23, Math.PI, 0x2a4a7a]]) dumpster(K, x, z, ry, c);
  for (const [x, z, ry] of [[15, -23.6, 0], [41, -23.3, 0], [38, 21.2, Math.PI], [77, 22.3, Math.PI]]) crates(K, x, z, ry);
  // privacy fences between the S3 alley and the Hollow Ln back yards; chain link round the municipal lot
  K.fenceRun(66, 25.9, 106.5, 25.9, 'privacy');
  K.fenceRun(10, -46.2, 54, -46.2, 'chain'); K.fenceRun(54, -46.2, 54, -28, 'chain');
}
