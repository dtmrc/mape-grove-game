// Rosie's Diner, stand-alone (2026-12-19, diet: "redesigning rosie's diner first and finding the right place to put it",
// reference: a stainless-steel roadside diner with red and white stripes under a long run of windows, a glass entry
// vestibule with steps on the front corner, a striped canopy lip, sign panels on the parapet and big red letters on a
// frame on the roof; "I also want a parking lot for this", "make sure it says Rosie's Diner").
//
// Look: the church / Main Street pixel-art method (textures painted here at about 32 px a metre, fixed palettes, ordered
// dithering, nearest-neighbour magnification). Text is drawn with the canvas font and then snapped to hard pixels.
// Site: Main St south side, x 28.5..55 (the old Rosie's + Dollar Barn storefronts); the diner sits back from the street
// with a row of nose-in spaces in front and the main lot on its east side, entered from Main St.
// Flicker rule: no two faces of the same facing share a plane (pieces step out 4+ cm), atlas decals use a depth offset.
import * as THREE from 'three';
import { lambert } from './gfx.js';
import { paint, dith, hash, add, mul, bx, bxOpen } from './mainstreet.js';

let seed = 777;
const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- text snapped to hard pixels ----------
function textMask(w, h, lines, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lh = h / lines.length;
  lines.forEach((t, i) => {
    let px = Math.floor(lh * (o.size ?? 0.8));
    g.font = `${o.weight ?? 'bold'} ${px}px ${o.font ?? 'Arial Black, Impact, sans-serif'}`;
    const mw = g.measureText(t).width, max = w * (o.fill ?? 0.92);
    g.save(); g.translate(w / 2, lh * (i + 0.5) + (o.dy ?? 0));
    if (mw > max) g.scale(max / mw, 1);
    g.fillText(t, 0, 0); g.restore();
  });
  const d = g.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + 3] > 110 ? 1 : 0;
  return (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0);
}

// ---------- textures ----------
const STEEL = [[214, 218, 222], [198, 202, 208], [228, 232, 234], [182, 186, 194]];
const RED = [196, 34, 40], RED_D = [150, 22, 30], WHITE = [244, 240, 232];
function steelPx(x, y) {   // brushed stainless: vertical grain, seams every 1 m
  if (x % 32 === 0) return [150, 154, 162];
  if (x % 32 === 1) return [236, 238, 240];
  const g = hash(x, y >> 3);
  let c = STEEL[Math.floor(hash(x >> 1, 7) * 3)];
  if (g > 0.9) c = add(c, 10); else if (g < 0.08) c = add(c, -12);
  return dith(x, y, 0.12) ? add(c, -6) : c;
}
/** The lower body, 1 m x 1.6 m (32 x 52 px), top row = top of the panel. */
function stripeTex() {
  return paint(32, 52, (x, y) => {
    if (y < 3) return y === 0 ? [240, 242, 244] : [176, 180, 188];                       // steel cap
    if (y < 8) return y === 3 ? add(RED, 30) : RED;
    if (y < 12) return y === 11 ? [210, 206, 198] : WHITE;
    if (y < 15) return RED;
    if (y < 34) {                                                                          // fluted steel band
      const f = x % 4; let c = f === 0 ? [236, 240, 242] : f === 1 ? [206, 210, 216] : f === 2 ? [184, 188, 196] : [160, 164, 172];
      if (y === 15) c = [120, 124, 132]; if (y === 33) c = [244, 246, 248];
      return c;
    }
    if (y < 37) return RED;
    if (y < 40) return WHITE;
    const c = y === 40 ? [120, 18, 24] : RED_D;                                            // red skirt
    return dith(x, y, (y - 40) / 24) ? mul(c, 0.86) : c;
  });
}
/** Canopy fascia, 1 m x 0.45 m (32 x 15 px): stainless with three red pinstripes. */
function fasciaTex() {
  return paint(32, 15, (x, y) => {
    if (y === 2 || y === 3 || y === 7 || y === 11 || y === 12) return y === 7 ? RED_D : RED;
    if (y === 0) return [244, 246, 248];
    if (y === 14) return [130, 134, 142];
    return steelPx(x, y);
  });
}
function steelTex() { return paint(64, 64, (x, y) => steelPx(x, y)); }
function roofTex() {   // tar and gravel
  return paint(32, 32, (x, y) => { const h = hash(x, y); const c = h > 0.85 ? [128, 124, 118] : h < 0.2 ? [78, 76, 74] : [102, 100, 96]; return c; });
}
function lotTex() {    // patched asphalt
  return paint(64, 64, (x, y) => {
    const h = hash(x, y), p = hash(x >> 4, y >> 4);
    let c = p > 0.82 ? [70, 70, 74] : [86, 86, 90];
    if (h > 0.93) c = add(c, 14); else if (h < 0.05) c = add(c, -12);
    if (hash((x + y) >> 1, 3) > 0.995) c = [48, 48, 50];   // crack specks
    return c;
  });
}

// Atlas 256 x 256 (cells in px, origin top left) + a lit copy for the night.
const ATL = {
  W: 256, H: 256,
  win: [0, 0, 48, 48], winOpen: [48, 0, 48, 48],   // window bay 1.6 x 1.5 m: booths, globe lights
  door: [96, 0, 32, 80],                            // glass entry door 1 x 2.5 m
  side: [128, 0, 32, 48],                           // vestibule side glass 1 x 1.5 m
  backDoor: [160, 0, 32, 72],                       // kitchen door 1 x 2.25 m
  vent: [192, 0, 32, 32],                           // kitchen exhaust grille
  good: [0, 80, 128, 40],                           // GOOD FOOD / COLD DRINKS / ALL DAY  (4 x 1.25 m)
  meals: [128, 80, 96, 40],                         // BREAKFAST / LUNCH / DINNER (3 x 1.25 m)
  name: [0, 128, 256, 64],                          // ROSIE'S DINER, roof letters (cut out)
  rosies: [0, 192, 128, 32],                        // ROSIE'S DINER, on the vestibule (4 x 1 m)
  stop: [128, 192, 32, 16],                         // wheel-stop paint (unused face, keeps the cell list honest)
};
function atlasTex(lit) {
  const T = {};
  T.good = textMask(128, 40, ['GOOD FOOD', 'COLD DRINKS', 'ALL DAY'], { size: 0.86, font: 'Arial, sans-serif' });
  T.meals = textMask(96, 40, ['BREAKFAST', 'LUNCH', 'DINNER'], { size: 0.86, font: 'Arial, sans-serif' });
  T.name = textMask(256, 64, ["ROSIE'S DINER"], { size: 0.9, fill: 0.97 });
  T.rosies = textMask(128, 32, ["ROSIE'S DINER"], { size: 0.62, fill: 0.9 });
  T.open = textMask(24, 10, ['OPEN'], { size: 0.95, fill: 1, font: 'Arial, sans-serif' });
  const inCell = (c, x, y) => x >= c[0] && y >= c[1] && x < c[0] + c[2] && y < c[1] + c[3];
  return paint(ATL.W, ATL.H, (X, Y) => {
    for (const k of ['win', 'winOpen']) if (inCell(ATL[k], X, Y)) {
      const x = X - ATL[k][0], y = Y - ATL[k][1];
      if (x < 2 || x > 45 || y < 2 || y > 45) return lit ? [0, 0, 0] : (x < 1 || y < 1 ? [244, 246, 248] : [150, 154, 162]);   // steel frame
      if (k === 'winOpen' && T.open(x - 20, y - 30)) return lit ? [255, 40, 60] : [230, 40, 60];
      if (k === 'winOpen' && x >= 19 && x <= 44 && y >= 29 && y <= 40 && (x === 19 || x === 44 || y === 29 || y === 40)) return lit ? [80, 120, 255] : [70, 110, 220];
      const gl = Math.hypot(x - 24, y - 10);                                       // globe pendant
      if (gl < 3.5) return lit ? [255, 236, 190] : [252, 226, 170];
      if (gl < 5) return lit ? [140, 100, 50] : [196, 170, 130];
      if (x === 24 && y < 7) return lit ? [0, 0, 0] : [60, 60, 64];
      if (y > 26 && y < 40 && (x % 16 < 12)) return lit ? [150, 30, 30] : (y < 29 ? [200, 50, 50] : [150, 30, 34]);   // booth backs
      if (y >= 40) return lit ? [90, 60, 30] : [110, 90, 70];                       // table tops / counter
      const sky = y < 14 && x + y < 30;                                             // glint
      if (lit) return dith(x, y, 0.3) ? [210, 160, 90] : [240, 190, 110];
      return sky ? [180, 200, 214] : (dith(x, y, 0.4) ? [70, 60, 52] : [96, 80, 64]);
    }
    if (inCell(ATL.door, X, Y)) {
      const x = X - ATL.door[0], y = Y - ATL.door[1];
      if (x < 3 || x > 28 || y < 3 || y > 76 || (y > 44 && y < 48)) return lit ? [0, 0, 0] : (x < 1 ? [244, 246, 248] : [176, 180, 188]);
      if (y > 38 && y < 41 && x > 20) return lit ? [0, 0, 0] : [230, 232, 236];      // push bar
      if (lit) return [250, 200, 130];
      return y < 20 && x < 14 ? [180, 200, 214] : [90, 80, 70];
    }
    if (inCell(ATL.side, X, Y)) {
      const x = X - ATL.side[0], y = Y - ATL.side[1];
      if (x < 2 || x > 29 || y < 2 || y > 45) return lit ? [0, 0, 0] : [176, 180, 188];
      if (lit) return [240, 190, 120];
      return y < 16 ? [176, 196, 210] : [92, 82, 72];
    }
    if (inCell(ATL.backDoor, X, Y)) {
      const x = X - ATL.backDoor[0], y = Y - ATL.backDoor[1];
      if (x < 2 || x > 29 || y < 2) return [60, 62, 66];
      if (y > 36 && y < 39 && x > 22) return [200, 200, 204];
      return lit ? [0, 0, 0] : steelPx(x + 5, y);
    }
    if (inCell(ATL.vent, X, Y)) {
      const x = X - ATL.vent[0], y = Y - ATL.vent[1];
      if (x < 2 || x > 29 || y < 2 || y > 29) return [150, 154, 162];
      return lit ? [0, 0, 0] : (y % 4 < 2 ? [70, 72, 76] : [190, 194, 200]);
    }
    for (const k of ['good', 'meals']) if (inCell(ATL[k], X, Y)) {
      const x = X - ATL[k][0], y = Y - ATL[k][1], c = ATL[k];
      if (x < 2 || y < 2 || x >= c[2] - 2 || y >= c[3] - 2) return lit ? [0, 0, 0] : [150, 154, 162];
      if (T[k](x, y)) return lit ? [120, 12, 16] : RED;
      return lit ? [0, 0, 0] : (dith(x, y, 0.1) ? [226, 228, 230] : [238, 240, 240]);
    }
    if (inCell(ATL.name, X, Y)) {   // cut-out letters: red face, white rim (neon tube at night)
      const x = X - ATL.name[0], y = Y - ATL.name[1];
      if (T.name(x, y)) {
        const rim = !T.name(x - 2, y) || !T.name(x + 2, y) || !T.name(x, y - 2) || !T.name(x, y + 2);
        if (lit) return rim ? [255, 120, 120] : [200, 20, 30];
        return rim ? [250, 246, 240] : (y < 30 ? RED : RED_D);
      }
      const edge = T.name(x - 3, y) || T.name(x + 3, y) || T.name(x, y - 3) || T.name(x, y + 3);
      if (edge) return lit ? [0, 0, 0] : [176, 180, 188];   // steel return round each letter
      return null;
    }
    if (inCell(ATL.rosies, X, Y)) {
      const x = X - ATL.rosies[0], y = Y - ATL.rosies[1];
      if (x < 1 || y < 1 || x > 126 || y > 30) return lit ? [0, 0, 0] : [176, 180, 188];
      if (T.rosies(x, y)) return lit ? [255, 70, 90] : WHITE;
      return lit ? [0, 0, 0] : RED;
    }
    return lit ? [0, 0, 0] : [128, 128, 128];
  }, { atlas: true });
}

export function dinerMats() {
  seed = 777;
  const atlas = atlasTex(false), lit = atlasTex(true);
  return {
    rd_stripe: lambert({ map: stripeTex(), vertexColors: true }),
    rd_fascia: lambert({ map: fasciaTex(), vertexColors: true }),
    rd_steel: lambert({ map: steelTex(), vertexColors: true }),
    rd_roof: lambert({ map: roofTex(), vertexColors: true }),
    rd_lot: lambert({ map: lotTex(), vertexColors: true }),
    rd_atlas: lambert({ map: atlas, emissiveMap: lit, emissive: 0x000000, vertexColors: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
  };
}

function cell(c, w, h, flip = false) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  const u0 = c[0] / ATL.W, u1 = (c[0] + c[2]) / ATL.W, v1 = 1 - c[1] / ATL.H, v0 = 1 - (c[1] + c[3]) / ATL.H;
  for (let i = 0; i < uv.count; i++) { const u = flip ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, u0 + (u1 - u0) * u, v0 + (v1 - v0) * uv.getY(i)); }
  return g;
}
/** Box with UVs scaled so the texture's v spans exactly the box height (stripes, fascia). */
const bandUV = (w, h, d) => bx(w, h, d, 1, 1 / h);
function flatGeo(w, d, s = 0.5) {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * s, uv.getY(i) * d * s);
  return g;
}

/**
 * Builds Rosie's on the lot. K: frame, addS, trashCan, picnic, colliders, lights, halos, places, animated, M.
 * Local frame: origin = middle of the front wall at ground, +z = out toward Main St (world -z), +x = world -x.
 */
export function buildRosies(K) {
  const CX = 35.5, ZF = 16.5, F = K.frame(CX, ZF, Math.PI);
  const L = 14, D = 7, H = 3.35, W = 0xffffff;
  const geo = (g, key, col, x, y, z, rr = 0) => F.geo(g, key, col, x, y, z, rr);
  const pane = (c, x, y, z, w, h, rr = 0, flip = false) => geo(cell(c, w, h, flip), 'rd_atlas', W, x, y, z, rr);

  // ---- the lot: world x 28.6..55, z 9.5..24.5 (local x -19.5..6.9, z -8..7) ----
  {
    const x0 = 28.6, x1 = 55, z0 = 9.5, z1 = 24.5;
    K.addS(flatGeo(x1 - x0, z1 - z0), 'rd_lot', W, (x0 + x1) / 2, 0.045, (z0 + z1) / 2);
    const paintLine = (x, z, w, d, c = 0xf0f0f0) => K.addS(new THREE.BoxGeometry(w, 0.02, d), 'plain', c, x, 0.1, z);   // 6 cm over the lot
    // front: no parking, a paved seating area between the windows and the sidewalk (diet: "turn it into a bench area")
    K.addS(flatGeo(45.2 - x0, 16.4 - z0), 'ms_walk', 0xece4d8, (x0 + 45.2) / 2, 0.11, (z0 + 16.4) / 2);
    for (const x of [31.4, 35.8]) { K.bench(K.frame(x, 15.3, Math.PI), 0, 0, 0); K.bench(K.frame(x, 10.6, 0), 0, 0, 0); }   // facing pairs
    for (const x of [29.4, 33.6, 38.0]) {   // brick planters with shrubs down the middle; the two outer ones hold small trees
      K.addS(bx(1.2, 0.5, 1.2, 1, 1), 'ms_pbrick', 0xc8a080, x, 0.25, 12.95);
      K.addS(bx(1.0, 0.1, 1.0, 1, 1), 'dirt', 0x8a6a4a, x, 0.52, 12.95);   // soil top 7 cm over the rim
      K.colliders.push({ cx: x, cz: 12.95, r: 0.62, h: 0.6, top: 0.5 });
      if (x !== 33.6) K.tree(x, 12.95, 0.5, { kind: 'round' });
      else K.addS(new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.75, 1), 'leaves', 0x6a9a4a, x, 0.85, 12.95);
    }
    // east lot: a row of spaces against the School Rd kerb, a 6 m aisle, a concrete pad with picnic tables by the diner
    for (let k = 0; k < 6; k++) paintLine(52.4, 11.4 + k * 2.5, 5.0, 0.12);   // last line stops short of the back kerb
    K.addS(flatGeo(2.6, 7.15), 'ms_walk', 0xe8e0d4, 43.9, 0.11, 19.975);   // meets the seating area at z 16.4
    K.addS(bx(0.2, 0.14, 23.55 - z0, 0.5, 0.5), 'ms_trim', 0xb0aca4, 45.3, 0.07, (z0 + 23.55) / 2);   // kerb between the paving and the lot
    for (const z of [18.0, 21.6]) K.picnic(43.95, z, 0);
    for (let k = 0; k < 5; k++) { const z = 12.65 + k * 2.5; K.addS(new THREE.BoxGeometry(0.24, 0.14, 1.7), 'plain', 0xe8c020, 54.2, 0.11, z); K.colliders.push({ cx: 54.2, cz: z, r: 0.2, h: 0.15, top: 0.18 }); }
    // kerb on the School Rd and back edges
    K.addS(bx(0.22, 0.14, z1 - z0, 0.5, 0.5), 'ms_trim', 0xb0aca4, x1 - 0.11, 0.07, (z0 + z1) / 2);
    K.addS(bx(x1 - 44, 0.14, 0.22, 0.5, 0.5), 'ms_trim', 0xb0aca4, (44 + x1) / 2, 0.07, z1 - 0.11);
    // tall pole sign by the entrance
    { const px = 54.2, pz = 10.2;
      K.addS(new THREE.CylinderGeometry(0.12, 0.14, 6.2, 8), 'metal', 0xc8ccd2, px, 3.1, pz); K.colliders.push({ cx: px, cz: pz, r: 0.16, h: 6 });
      K.addS(new THREE.BoxGeometry(0.3, 1.3, 3.4), 'rd_steel', W, px, 6.6, pz);
      for (const s of [-1, 1]) K.addS(cell(ATL.rosies, 3.2, 1.05, false).rotateY(s * Math.PI / 2), 'rd_atlas', W, px + s * 0.17, 6.6, pz);
      K.lights.push({ x: px - 1, y: 6.2, z: pz, c: 0xff5070, i: 0.7 });
      K.halos.push({ x: px, y: 6.6, z: pz, s: 2.4, c: 0xff3050 });
    }
  }

  // ---- body: stainless box, striped lower panel, window band, canopy, parapet ----
  geo(bxOpen(L, H, D, 0.5, 0.5), 'rd_steel', W, 0, H / 2, -D / 2);
  geo(bandUV(L + 0.12, 1.6, D + 0.12), 'rd_stripe', W, 0, 0.8, -D / 2);          // 6 cm proud all round
  F.bld(0, -D / 2, L + 0.1, D + 0.1, 4.9);
  // window bays: 7 along the front, 3 on each end, mullions between
  const bays = 7, bw = 1.6, gap = (L - 1.6 - bays * bw) / (bays - 1);
  for (let k = 0; k < bays; k++) {
    const x = -L / 2 + 0.8 + bw / 2 + k * (bw + gap);
    if (x < -4.2 && x > -6.8) continue;   // the vestibule covers this bay
    pane(k === 1 ? ATL.winOpen : ATL.win, x, 2.35, 0.03, bw, 1.5);   // OPEN sign in the bay beside the door
  }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) pane(ATL.win, s * (L / 2 + 0.03), 2.35, -1.2 - k * 2.2, bw, 1.5, s * Math.PI / 2);
  for (let k = 0; k <= bays; k++) { const x = -L / 2 + 0.8 + k * (bw + gap) - gap / 2; geo(new THREE.BoxGeometry(0.1, 1.55, 0.08), 'rd_steel', W, x, 2.35, 0.06); }
  geo(new THREE.BoxGeometry(L + 0.12, 0.08, 0.12), 'rd_steel', W, 0, 3.12, 0.04);   // sill line over the windows
  // canopy: overhangs 0.7 m in front, 0.3 m at the back and ends; fascia sides, roof on top, soffit underneath
  { const cw = L + 0.6, cd = D + 1.0, cz = -D / 2 + 0.2, ch = 0.45;
    geo(bxOpen(cw, ch, cd, 1, 1 / ch), 'rd_fascia', W, 0, H + ch / 2, cz);
    geo(flatGeo(cw, cd), 'rd_roof', W, 0, H + ch, cz);
    for (const x of [-3.2, -0.6, 2, 4.6]) { geo(new THREE.BoxGeometry(0.34, 0.06, 0.34), 'lamp', W, x, H - 0.03, 0.4); F.halo(x, H - 0.1, 0.4, 0.5, 0xffe0b0); }
    for (const x of [-3, 3]) F.light(x, H - 0.3, 1.0, 0xffe0b8, 0.7);
  }
  // parapet over the front with the sign panels; the roof letters stand on a frame behind it
  { const py = H + 0.45, ph = 1.15, pz = -0.15;
    geo(bx(L - 0.2, ph, 0.3, 1, 1), 'rd_steel', W, 0, py + ph / 2, pz);
    geo(bx(L - 0.1, 0.08, 0.42, 1, 1), 'rd_steel', W, 0, py + ph + 0.04, pz);   // coping
    pane(ATL.good, 4.0, py + 0.6, pz + 0.17, 3.6, 1.0);
    pane(ATL.meals, -4.6, py + 0.6, pz + 0.17, 2.9, 1.0);
    // roof letters ROSIE'S DINER, both faces readable, on posts and a rail
    const ly = py + ph + 1.4, lz = -0.9, lw = 9.6, lh = 2.4;
    pane(ATL.name, 0, ly, lz + 0.1, lw, lh);
    pane(ATL.name, 0, ly, lz - 0.1, lw, lh, Math.PI);
    for (const x of [-4, -1.4, 1.4, 4]) geo(new THREE.BoxGeometry(0.06, ly + lh / 2 - H - 0.45, 0.06), 'metal', 0x9a9ea6, x, (ly + lh / 2 + H + 0.45) / 2, lz);
    geo(new THREE.BoxGeometry(lw + 0.2, 0.07, 0.07), 'metal', 0x9a9ea6, 0, ly + lh / 2 + 0.05, lz);
    geo(new THREE.BoxGeometry(lw + 0.2, 0.07, 0.07), 'metal', 0x9a9ea6, 0, ly - lh / 2 + 0.25, lz - 0.12);
    F.halo(0, ly, lz + 0.3, 4, 0xff3048);
    F.light(0, ly - 1, lz + 2.0, 0xff5068, 0.8);
    // rooftop extras: exhaust hood, AC, a floodlight on a bracket aimed at the letters
    geo(new THREE.BoxGeometry(1.2, 0.8, 1.2), 'rd_steel', W, -3.2, H + 0.85, -D + 1.4);
    geo(new THREE.CylinderGeometry(0.25, 0.25, 0.8, 8), 'metal', 0x8a8e96, -3.2, H + 1.65, -D + 1.4);
    geo(new THREE.BoxGeometry(1.6, 0.9, 1.1), 'plain', 0xc8c8c0, 3.6, H + 0.9, -D + 1.6);
  }
  // ---- vestibule: glass entry on the front east corner, steps, rails ----
  { const vx = -5.5, vw = 2.4, vd = 1.4, vh = H;
    geo(bx(vw, vh, vd, 1, 1), 'rd_steel', W, vx, vh / 2, vd / 2);
    geo(bandUV(vw + 0.12, 0.6, vd + 0.12), 'rd_stripe', W, vx, 0.3, vd / 2);
    F.bld(vx, vd / 2, vw + 0.1, vd + 0.1, H + 0.4);
    pane(ATL.door, vx, 0.6 + 1.1, vd + 0.03, 1.0, 2.2);
    pane(ATL.rosies, vx, 3.06, vd + 0.03, 2.2, 0.5);   // above the door, no overlap
    for (const s of [-1, 1]) pane(ATL.side, vx + s * (vw / 2 + 0.03), 2.0, vd / 2, 1.0, 1.5, s * Math.PI / 2);
    geo(bxOpen(vw + 0.5, 0.3, vd + 0.5, 1, 1 / 0.3), 'rd_fascia', W, vx, H + 0.05, vd / 2 + 0.3);   // its own canopy lip, 10 cm under the main one
    geo(flatGeo(vw + 0.5, vd + 0.5), 'rd_roof', W, vx, H + 0.2, vd / 2 + 0.3);
    // landing + 2 steps up to the door (0.6 m)
    const LZ = vd + 0.6, LT = 0.6;   // 6 cm clear of the vestibule's striped base (no shared top face)
    geo(bx(2.6, LT, 1.0, 0.5, 0.5), 'ms_trim', 0xc8c4bc, vx, LT / 2, LZ);
    F.floor(vx, LZ, 2.6, 1.0, LT); F.col(vx, LZ, 2.6, 1.0, LT);
    geo(bx(2.6, 0.4, 0.45, 0.5, 0.5), 'ms_trim', 0xbcb8b0, vx, 0.2, LZ + 0.72);
    geo(bx(2.6, 0.2, 0.45, 0.5, 0.5), 'ms_trim', 0xb0aca4, vx, 0.1, LZ + 1.17);
    F.ramp(vx, LZ + 0.95, 2.6, 0.92, LT, 0.05);
    // black rails either side
    for (const s of [-1, 1]) {
      const rx = vx + s * 1.22;
      for (const [z, h] of [[LZ - 0.3, 1.5], [LZ + 0.45, 1.3], [LZ + 1.3, 1.0]]) geo(new THREE.BoxGeometry(0.05, h, 0.05), 'metal', 0x1e1e22, rx, h / 2, z);
      const g = new THREE.BoxGeometry(0.06, 0.06, 1.8); g.rotateX(-Math.atan2(0.5, 1.6)); geo(g, 'metal', 0x1e1e22, rx, 1.22, LZ + 0.55);
    }
    F.light(vx, 3.0, vd + 0.9, 0xffe0b0, 0.8);
    K.places.diner = { ...(([x, z]) => ({ x, z }))(F.at(vx, LZ + 2.6)), name: "Rosie's Diner",
      door: { ...(([x, z]) => ({ x, z }))(F.at(vx, vd + 0.03)), yaw: Math.PI },
      wins: [[-2.4, -3.0, 3.2], [2.4, 0.5, 3.2]].map(([lx, ix, iz]) => ({ ...(([x, z]) => ({ x, z }))(F.at(lx, 0.03)), ix, iz })) };
  }
  // ---- back: kitchen door, exhaust grille, grease bin, dumpster, a light ----
  pane(ATL.backDoor, 3.5, 1.125, -D - 0.09, 1.0, 2.25, Math.PI);   // in front of the striped base
  pane(ATL.vent, 0.5, 2.6, -D - 0.03, 0.8, 0.8, Math.PI);
  geo(new THREE.BoxGeometry(0.3, 0.2, 0.25), 'metal', 0x3a3a3e, 3.5, 2.5, -D - 0.13);
  F.light(3.5, 2.4, -D - 0.6, 0xffe8c0, 0.35);
  F.box(5.6, 0.45, -D - 0.6, 1.0, 0.9, 0.7, 'metal', 0x4a4a40); F.col(5.6, -D - 0.6, 1.0, 0.7, 0.9);
  // ---- front: half-barrel planters, a bin by the steps, picnic table at the east end ----
  for (const lx of [-3.6, 6.2]) {
    const [x, z] = F.at(lx, 0.6);
    K.addS(new THREE.CylinderGeometry(0.42, 0.36, 0.5, 10), 'wood', 0x9a6a40, x, 0.25, z);
    K.addS(new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.8, 1), 'leaves', 0x7a8a4a, x, 0.85, z);
    K.colliders.push({ cx: x, cz: z, r: 0.45, h: 0.6, top: 0.5 });
  }
  { const [x, z] = F.at(-7.4, 1.9); K.trashCan(x, z, 0x1e1e22); }
  { const m = K.M.rd_atlas, wm = K.M.window;   // windows and neon glow when the town's windows do
    K.animated.push({ obj: null, fn: () => { if (!m.emissive.equals(wm.emissive)) m.emissive.copy(wm.emissive); } }); }
  return F;
}
