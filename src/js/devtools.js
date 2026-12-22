// Dev tools: debug overlays and the in-game world editor, in tabs:
//   View      overlays (colliders, entities, road graph, lights, terrain grid, labels) + stats
//   Terrain   raise / lower / smooth / flatten brushes, push-pull (drag up = hill, sideways = wider), hills slider
//   Ground    paint grass, dirt, sand, gravel, mud, asphalt, concrete, forest floor, dry grass; draw / reshape water
//   Roads     drag road points, draw new roads, connect, split, delete, change width / type (paved, dirt, highway)
//   Lights    move any light (street lamps, porch lights, signs...), place new ones: color, brightness, height, glow
//   Objects   select world objects and props, drag to move, handles to scale / turn, place props and your own builds
//   Colliders select single colliders, handles to resize / turn / change height, add new ones
//   Build     make your own objects from parts (box, cylinder, cone, sphere, roof, slab), place them anywhere
//   Save      save status, undo, play from here
// Edits are saved to the artifact's database ("saved to Claude"): docs world/terrain, world/edits (incl. roads) and world/ground.
// F2 opens the panel, F3 toggles edit mode. On touch: the DEV button, or WORLD EDITOR on the title screen.
import * as THREE from 'three';
import * as TER from './terrain.js';
import { NODES, EDGES, districtAt, signs as SIGNS, restyleSign } from './world.js';
import * as RD from './roads.js';
import * as GR from './ground.js';
import { MORE_PROPS, buildMore, buildSurface, DECALS, PAD_PRESETS } from './editprops.js';
import { upgradeGroups } from './loose.js';
import { makeGen } from './editorgen.js';

const STYLE = `
#devbtn{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:40;font:16px VT323,monospace;padding:2px 10px;background:rgba(10,12,20,.7);color:#9fe0ff;border:1px solid #3a5a7a;border-radius:4px;cursor:pointer}
body.titled #devbtn{display:none}
#dev{position:fixed;top:8px;left:8px;bottom:8px;width:min(320px,calc(100vw - 16px));z-index:45;display:none;flex-direction:column;background:rgba(10,12,20,.92);border:1px solid #44506a;border-radius:6px;color:#e8e4d8;font:13px/1.3 ui-monospace,Menlo,Consolas,monospace;user-select:none;-webkit-user-select:none;touch-action:pan-y}
#dev.open{display:flex} #dev.min{bottom:auto} #dev.min .dv-body,#dev.min .dv-tabs,#dev.min .save{display:none}
#dev .dv-head{display:flex;gap:6px;align-items:center;padding:6px 8px;border-bottom:1px solid #33405a;cursor:pointer}
#dev .dv-head b{flex:1;color:#9fe0ff;font-weight:600}
#dev .dv-tabs{display:flex;flex-wrap:wrap;gap:2px;padding:4px 6px 0;border-bottom:1px solid #33405a}
#dev .dv-tabs button{border-radius:4px 4px 0 0;border-bottom:none;background:#141a28;min-height:28px;padding:3px 7px;font-size:12px}
#dev .dv-tabs button.on{background:#2d5a8a;color:#fff}
#dev .dv-body{overflow-y:auto;padding:6px 8px 10px;flex:1}
#dev h4{margin:10px 0 4px;font-size:11px;letter-spacing:.08em;color:#8a96b0;text-transform:uppercase;font-weight:600}
#dev label{display:flex;align-items:center;gap:6px;padding:2px 0;cursor:pointer}
#dev input[type=checkbox]{width:16px;height:16px;margin:0}
#dev input[type=range]{flex:1;min-width:60px}
#dev input[type=number],#dev input[type=text],#dev select{width:64px;background:#141a28;color:#fff;border:1px solid #3a4660;border-radius:3px;padding:2px 4px;font:inherit}
#dev input[type=text]{width:100%} #dev select{width:auto}
#dev input[type=color]{width:40px;height:26px;padding:0;border:1px solid #3a4660;background:none}
#dev button{font:inherit;background:#1c2436;color:#e8e4d8;border:1px solid #3a4660;border-radius:4px;padding:5px 8px;cursor:pointer;min-height:30px}
#dev button.on{background:#2d5a8a;border-color:#6ab0ff;color:#fff}
#dev button.warn{border-color:#8a4040;color:#ffb0a0}
#dev .row{display:flex;flex-wrap:wrap;gap:4px;margin:2px 0}
#dev .grid2{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:4px 6px;align-items:center}
#dev .muted{color:#8a96b0;font-size:12px}
#dev .stat{font-size:12px;color:#b8c4dc;white-space:pre-wrap}
#dev .list button{text-align:left}
#dev .save{padding:6px 8px;border-top:1px solid #33405a;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
#dev .save span{flex:1;font-size:12px}
#devlabels{position:fixed;inset:0;pointer-events:none;z-index:30;overflow:hidden}
#devlabels div{position:absolute;transform:translate(-50%,-100%);font:11px ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.55);padding:0 3px;border-radius:2px;white-space:nowrap}
#devhint{position:fixed;right:8px;bottom:8px;z-index:40;font:12px ui-monospace,monospace;color:#cfd8ea;background:rgba(10,12,20,.75);padding:6px 8px;border-radius:4px;display:none;max-width:360px}
body.deved #hud,body.deved #touchui{display:none!important}
body.deved #devhint{display:block}
@media (pointer:coarse){#devhint{display:none!important}
#dev{top:auto;left:6px;right:6px;bottom:6px;width:auto;max-height:48vh;font-size:12px}
#dev.min{bottom:6px;top:auto}
#dev h4{margin:6px 0 2px}
#dev button{min-height:34px;padding:4px 8px}}
`;

const PROPS = {
  pine: { label: 'Pine tree', col: { kind: 'circle', r: 0.4, h: 6 } },
  oak: { label: 'Round tree', col: { kind: 'circle', r: 0.4, h: 6 } },
  dead: { label: 'Dead tree', col: { kind: 'circle', r: 0.35, h: 6 } },
  bush: { label: 'Bush', col: null },
  rock: { label: 'Rock', col: { kind: 'circle', r: 0.55, h: 0.7 } },
  boulder: { label: 'Boulder', col: { kind: 'circle', r: 1.4, h: 1.8 } },
  lamp: { label: 'Street lamp', col: { kind: 'circle', r: 0.2, h: 6 } },
  barrel: { label: 'Barrel', col: { kind: 'circle', r: 0.33, h: 1 } },
  hay: { label: 'Hay bale', col: { kind: 'box', w: 1.3, d: 1.5, h: 1.4 } },
  crate: { label: 'Crate', col: { kind: 'box', w: 1, d: 1, h: 1 } },
  fence: { label: 'Fence (4 m)', col: { kind: 'box', w: 4, d: 0.3, h: 1.2 } },
  wall: { label: 'Wall (4 m)', col: { kind: 'box', w: 4, d: 0.4, h: 2.2 } },
  bench: { label: 'Bench', col: { kind: 'box', w: 1.8, d: 0.6, h: 1 } },
};
// shelf groups for the classic props, then the bigger shelf from editprops.js (2026-12-19)
for (const [k, c] of Object.entries({ pine: 'Nature', oak: 'Nature', dead: 'Nature', bush: 'Nature', rock: 'Nature', boulder: 'Nature', lamp: 'Street', bench: 'Street', barrel: 'Back lot', hay: 'Back lot', crate: 'Back lot', fence: 'Fences', wall: 'Fences' })) PROPS[k].cat = c;
PROPS.lamp.light = { y: 5.4, off: 1, c: 0xffd8a8, i: 1, g: 3.2, hc: 0xffc890 };
Object.assign(PROPS, MORE_PROPS);
const CATS = ['Street', 'Signs', 'Surfaces', 'Back lot', 'Fences', 'Nature'];
const SHAPES = { box: 'Box', cyl: 'Cylinder', cone: 'Cone', sphere: 'Sphere', roof: 'Roof', slab: 'Slab' };
const MATS = ['plain', 'brick', 'siding', 'wood', 'metal', 'shingle', 'fence', 'window', 'door', 'garage', 'leaves', 'bark', 'dirt', 'sidewalk', 'asphalt', 'grass', 'lamp'];
const TABS = [['view', 'View'], ['terrain', 'Terrain'], ['ground', 'Ground'], ['roads', 'Roads'], ['objects', 'Objects'], ['lights', 'Lights'], ['colliders', 'Colliders'], ['build', 'Build'], ['gen', 'Generate'], ['save', 'Save']];
const TAB_TOOL = { view: 'none', terrain: 'raise', ground: 'paint', roads: 'select', objects: 'select', lights: 'select', colliders: 'select', build: 'build', gen: 'none', save: 'none' };
const TAB_KEYS = { 1: 'view', 2: 'terrain', 3: 'ground', 4: 'roads', 5: 'objects', 6: 'lights', 7: 'colliders', 8: 'build', 9: 'save' };
const LPRESETS = {
  bulb: { label: 'Warm bulb', c: 0xffd8a8, i: 1, y: 3, g: 2.5 },
  porch: { label: 'Porch light', c: 0xffd090, i: 0.7, y: 2.7, g: 1.6 },
  street: { label: 'Street light', c: 0xffd8a8, i: 1, y: 5.4, g: 3.2 },
  cool: { label: 'Cool white', c: 0xd8e4ff, i: 1, y: 4, g: 2.5 },
  neon: { label: 'Neon blue', c: 0x60b0ff, i: 1.4, y: 3.5, g: 4, a: 1 },
  fire: { label: 'Fire / torch', c: 0xff9a40, i: 0.6, y: 1.5, g: 2, a: 1, f: 1 },
};
const RTYPES = [['paved', 'Paved'], ['dirt', 'Dirt'], ['hwy', 'Highway'], ['path', 'Trail'], ['walk', 'Walkway']];
const BRUSH = ['raise', 'lower', 'smooth', 'flatten', 'pull'];

export function makeDev(o) {
  const { scene, camera, canvas, G, P, cars, peds, pickups, marks, WM, lights, setClock, toast } = o;
  // Share build (tools/share-build.mjs): the saved world is baked in as window.__MG_SHARE and every dev tool is hidden.
  const SHARE = window.__MG_SHARE || null;
  // 2026-12-19 (diet): the editor is its own thing, only in the dev build (dist/dev.html, window.__MG_DEV). Every other build
  // just plays the world that is baked in from the repo's world/*.json (window.__MG_WORLD, see build.mjs).
  const EDITOR = !!window.__MG_DEV && !SHARE;
  const BAKED = SHARE || window.__MG_WORLD || null;
  const haloS = o.haloSprites || [], poolMesh = o.pools || null;
  const $ = (s, r = document) => r.querySelector(s);
  const st = document.createElement('style'); st.textContent = STYLE; document.head.appendChild(st);
  const coarse = matchMedia('(pointer: coarse)').matches;

  // ---------------- state ----------------
  const view = { cols: true, ents: true, roads: false, lights: false, grid: false, labels: true };
  try { Object.assign(view, JSON.parse(localStorage.getItem('mg-dev-view') || '{}')); } catch (e) { /* storage blocked */ }
  const S = {
    open: false, editing: false, tab: 'view', tool: 'none', sel: null, hoverPt: null,
    brush: { r: 8, s: 0.5 }, prop: 'pine', boxMode: false, snap: 0, snapRoad: false, roadGap: 0.8, colShape: 'box', fromTitle: false, min: false,
    bp: null, part: -1, lpre: 'bulb', layer: 'dirt', roadType: 'paved', roadW: 10, roadLast: -1, roadMode: 'straight', roadSnap: true, roadSw: false, roadTan: null, curveCtl: null, roadQ: null, vtx: -1, drawPts: null,
  };
  const cam = { x: P.x, z: P.z, yaw: Math.PI * 0.75, pitch: 0.75, dist: 45 };
  const props = [];   // placed props: { id, type, x, z, r, s, mesh, col }
  const bps = {};     // your own builds: id -> { name, solid, parts: [{ sh, key, col, x, y, z, w, h, d, ry }] }
  let uid = Date.now() % 100000;
  const nid = () => (uid++).toString(36) + Math.floor(Math.random() * 36).toString(36);

  // ---------------- materials + geometry for props / builds ----------------
  let gen = null;   // the Generate tab (editorgen.js): Claude-made textures, sprites, objects
  const clean = (k) => (k && k.startsWith && k.startsWith('gt:') && gen && gen.mat(k)) || (WM[k] && (WM[k].userData.clean || WM[k])) || (WM.plain && (WM.plain.userData.clean || WM.plain)) || new THREE.MeshLambertMaterial({ vertexColors: true });
  const tint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), cc = new THREE.Color(c); for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  function part(grp, geo, key, color, x, y, z, ry = 0) { const m = new THREE.Mesh(tint(geo, color), clean(key)); m.position.set(x, y, z); m.rotation.y = ry; grp.add(m); return m; }
  function worldUV(g, scale = 0.5) {
    const uv = g.attributes.uv, pos = g.attributes.position, nor = g.attributes.normal; if (!uv || !nor) return g;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      if (ny > 0.7) uv.setXY(i, px * scale, pz * scale); else if (nx > 0.7) uv.setXY(i, pz * scale, py * scale); else uv.setXY(i, px * scale, py * scale);
    }
    return g;
  }
  function gable(w, h, d) {
    const x = w / 2, z = d / 2;
    const Pp = [[-x, 0, z], [x, 0, z], [x, h, 0], [-x, 0, z], [x, h, 0], [-x, h, 0], [x, 0, -z], [-x, 0, -z], [-x, h, 0], [x, 0, -z], [-x, h, 0], [x, h, 0], [-x, 0, -z], [-x, 0, z], [-x, h, 0], [x, 0, z], [x, 0, -z], [x, h, 0], [-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, -z], [x, 0, z], [-x, 0, z]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Pp.flat(), 3));
    const sl = Math.hypot(z, h);
    g.setAttribute('uv', new THREE.Float32BufferAttribute([[0, 0], [w, 0], [w, sl], [0, 0], [w, sl], [0, sl], [0, 0], [w, 0], [w, sl], [0, 0], [w, sl], [0, sl], [0, 0], [d, 0], [d / 2, h], [0, 0], [d, 0], [d / 2, h], [0, 0], [w, 0], [w, d], [0, 0], [w, d], [0, d]].flat().map((v) => v * 0.5), 2));
    g.computeVertexNormals(); return g;
  }
  function partGeo(pt) {
    const w = Math.max(0.02, pt.w), h = Math.max(0.02, pt.h), d = Math.max(0.02, pt.d);
    let g;
    if (pt.sh === 'cyl') { g = new THREE.CylinderGeometry(0.5, 0.5, 1, 14); g.scale(w, h, d); g.translate(0, h / 2, 0); }
    else if (pt.sh === 'cone') { g = new THREE.ConeGeometry(0.5, 1, 14); g.scale(w, h, d); g.translate(0, h / 2, 0); }
    else if (pt.sh === 'sphere') { g = new THREE.SphereGeometry(0.5, 14, 10); g.scale(w, h, d); g.translate(0, h / 2, 0); }
    else if (pt.sh === 'roof') g = gable(w, h, d);
    else if (pt.sh === 'slab') { g = new THREE.BoxGeometry(w, Math.min(h, 0.12), d); g.translate(0, Math.min(h, 0.12) / 2, 0); worldUV(g); }
    else { g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); worldUV(g); }
    return g;
  }
  function buildProp(type, pp = {}) {
    const g = new THREE.Group();
    if (type.startsWith('sp:')) { if (!gen || !gen.sprite(type.slice(3), g)) part(g, new THREE.BoxGeometry(0.5, 0.5, 0.5).translate(0, 0.25, 0), 'plain', 0xff00ff, 0, 0, 0); g.userData.lift = true; return g; }
    if (MORE_PROPS[type] && MORE_PROPS[type].surf) { buildSurface(type, g, pp, { clean, gen }); g.userData.lift = true; return g; }
    if (MORE_PROPS[type]) { buildMore(type, g, part, pp); g.userData.lift = true; return g; }
    if (type.startsWith('bp:')) {
      const bp = bps[type.slice(3)];
      if (bp) bp.parts.forEach((pt, i) => { const m = part(g, partGeo(pt), pt.key, pt.col, pt.x, pt.y, pt.z, pt.ry || 0); m.userData.part = i; });
      if (!g.children.length) part(g, new THREE.BoxGeometry(0.5, 0.5, 0.5).translate(0, 0.25, 0), 'plain', 0xff00ff, 0, 0, 0);
    } else if (type === 'pine' || type === 'oak') {
      part(g, new THREE.CylinderGeometry(0.16, 0.26, 2.2, 7), 'bark', 0xffffff, 0, 1.1, 0);
      if (type === 'oak') { part(g, new THREE.IcosahedronGeometry(1.7, 1), 'leaves', 0xffffff, 0, 3.2, 0); part(g, new THREE.IcosahedronGeometry(1.2, 1), 'leaves', 0xdfffd0, 0.4, 4.3, -0.2); }
      else { part(g, new THREE.ConeGeometry(1.8, 2.6, 9), 'leaves', 0xc8e8c0, 0, 3.0, 0); part(g, new THREE.ConeGeometry(1.3, 2.2, 9), 'leaves', 0xe0ffd8, 0, 4.3, 0); }
    } else if (type === 'dead') {
      part(g, new THREE.CylinderGeometry(0.12, 0.3, 4.2, 6), 'bark', 0x9a9690, 0, 2.1, 0);
      for (let k = 0; k < 4; k++) { const len = 1.6 + k * 0.3, b = new THREE.CylinderGeometry(0.04, 0.09, len, 5); b.translate(0, len / 2, 0); b.rotateZ(0.7 + k * 0.1); b.rotateY(k * 1.7); part(g, b, 'bark', 0x8a8680, 0, 2.2 + k * 0.5, 0); }
    } else if (type === 'bush') part(g, new THREE.IcosahedronGeometry(0.7, 1), 'leaves', 0xb0e0a0, 0, 0.45, 0);
    else if (type === 'rock') part(g, new THREE.DodecahedronGeometry(0.6, 0).scale(1, 0.6, 1), 'plain', 0x8a8a84, 0, 0.2, 0);
    else if (type === 'boulder') part(g, new THREE.DodecahedronGeometry(1.5, 0).scale(1, 0.7, 1), 'plain', 0x7a7a74, 0, 0.6, 0);
    else if (type === 'lamp') {
      part(g, new THREE.CylinderGeometry(0.32, 0.38, 0.5, 8), 'plain', 0x8a8a86, 0, 0.25, 0);
      part(g, new THREE.CylinderGeometry(0.07, 0.11, 6, 8), 'metal', 0xb8bcc4, 0, 3, 0);
      part(g, new THREE.BoxGeometry(0.09, 0.09, 2.0), 'metal', 0xb8bcc4, 0, 6, 0.5);
      part(g, new THREE.BoxGeometry(0.42, 0.14, 0.7), 'metal', 0xc8ccd4, 0, 5.95, 1.0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.6), new THREE.MeshBasicMaterial({ color: 0xfff0d0 })); bulb.position.set(0, 5.87, 1.0); g.add(bulb);
    } else if (type === 'barrel') part(g, new THREE.CylinderGeometry(0.32, 0.32, 1, 10), 'plain', 0xff7a1a, 0, 0.5, 0);
    else if (type === 'hay') part(g, new THREE.CylinderGeometry(0.75, 0.75, 1.3, 12).rotateZ(Math.PI / 2), 'plain', 0xd8b860, 0, 0.75, 0);
    else if (type === 'crate') part(g, new THREE.BoxGeometry(1, 1, 1), 'wood', 0xd0b080, 0, 0.5, 0);
    else if (type === 'fence') part(g, new THREE.BoxGeometry(4, 1.2, 0.1), 'fence', 0xffffff, 0, 0.6, 0);
    else if (type === 'wall') part(g, new THREE.BoxGeometry(4, 2.2, 0.4), 'plain', 0xb0aca4, 0, 1.1, 0);
    else if (type === 'bench') { part(g, new THREE.BoxGeometry(1.8, 0.08, 0.5), 'wood', 0xffffff, 0, 0.5, 0); part(g, new THREE.BoxGeometry(1.8, 0.5, 0.08), 'wood', 0xffffff, 0, 0.8, -0.25); }
    g.userData.lift = true;
    return g;
  }
  const propLabel = (type) => (type.startsWith('sp:') ? (gen && gen.spriteName(type.slice(3))) || 'sprite' : type.startsWith('bp:') ? (bps[type.slice(3)] ? bps[type.slice(3)].name : 'missing build') : PROPS[type] ? PROPS[type].label : type);
  /** Collider of a build in its own space: the footprint box of its parts. */
  function bpCol(bp) {
    if (!bp || bp.solid === false || !bp.parts.length) return null;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, h = 0;
    for (const p of bp.parts) {
      const c = Math.abs(Math.cos(p.ry || 0)), s = Math.abs(Math.sin(p.ry || 0)), ex = (p.w * c + p.d * s) / 2, ez = (p.w * s + p.d * c) / 2;
      x0 = Math.min(x0, p.x - ex); x1 = Math.max(x1, p.x + ex); z0 = Math.min(z0, p.z - ez); z1 = Math.max(z1, p.z + ez); h = Math.max(h, p.y + p.h);
    }
    return { kind: 'box', lx: (x0 + x1) / 2, lz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h };
  }
  function colDef(type) { return type.startsWith('bp:') ? bpCol(bps[type.slice(3)]) : PROPS[type] ? PROPS[type].col : null; }
  function placeProp(p) {
    p.mesh = buildProp(p.type, p); scene.add(p.mesh);
    p.col = { id: 'prop:' + p.id, q: {}, prop: p, flags: { prop: true } };
    const ld = PROPS[p.type] && PROPS[p.type].light;
    if (ld) { p.ldef = ld; p.light = { x: 0, y: ld.y, z: 0, c: ld.c, i: ld.i }; lights.push(p.light); p.halo = makeHalo(ld.hc || ld.c, ld.g); }
    props.push(p); syncProp(p); return p;
  }
  function syncProp(p) {
    const sx = +p.sx || 1, sz = +p.sz || 1;   // stretch along the prop's own sides (side handles)
    p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = p.r; p.mesh.scale.set((p.s || 1) * sx, p.s || 1, (p.s || 1) * sz);
    const d = colDef(p.type), s = p.s || 1, i = TER.extraCols.indexOf(p.col);
    if (d) {
      const lx = (d.lx || 0) * s * sx, lz = (d.lz || 0) * s * sz, c = Math.cos(p.r), sn = Math.sin(p.r), cx = p.x + lx * c + lz * sn, cz = p.z - lx * sn + lz * c;
      p.col.q = d.kind === 'circle' ? { kind: 'circle', cx, cz, r: d.r * s * Math.sqrt(sx * sz), h: d.h * s } : { kind: 'box', cx, cz, w: d.w * s * sx, d: d.d * s * sz, rot: p.r, h: d.h * s };
      if (i < 0) TER.extraCols.push(p.col);
    } else if (i >= 0) TER.extraCols.splice(i, 1);
    if (p.light) { const L = p.ldef; p.light.x = p.x + Math.sin(p.r) * L.off * s; p.light.z = p.z + Math.cos(p.r) * L.off * s; p.light.y = L.y * s; }
    if (p.halo) { p.halo.position.set(p.light.x, p.light.y + 0.4, p.light.z); p.halo.scale.setScalar(p.ldef.g * s); }
    lightsChanged();
  }
  function rebuildPropMesh(p) { scene.remove(p.mesh); p.mesh = buildProp(p.type, p); scene.add(p.mesh); syncProp(p); }
  function removeProp(p) {
    scene.remove(p.mesh); props.splice(props.indexOf(p), 1);
    const i = TER.extraCols.indexOf(p.col); if (i >= 0) TER.extraCols.splice(i, 1);
    if (p.light) lights.splice(lights.indexOf(p.light), 1);
    if (p.halo) dropHalo(p.halo);
    lightsChanged();
  }
  function refreshBp(id) { for (const p of props) if (p.type === 'bp:' + id) rebuildPropMesh(p); TER.applyColliders(); dirtyOverlay(); }

  // ---------------- lights ----------------
  // Original lights are the ones the map built (identified by their index then). Each gets its nearby glow sprite.
  // Moving one by hand detaches it from the building it belonged to. Added lights live in `addedLights`.
  const ORIG = lights.slice(), ORIGV = ORIG.map((L) => ({ x: L.x, y: L.y, z: L.z, c: L.c, i: L.i, always: !!L.always, flicker: !!L.flicker }));
  const lightHalo = new Map(), usedS = new Set();
  for (const L of ORIG) {
    let best = null, bd = 1.6;
    for (const sp of haloS) { if (usedS.has(sp)) continue; const d = Math.hypot(sp.position.x - L.x, sp.position.z - L.z); if (d < bd && Math.abs(sp.position.y - L.y) < 2.5) { bd = d; best = sp; } }
    if (best) { usedS.add(best); lightHalo.set(L, { sp: best, dx: best.position.x - L.x, dy: best.position.y - L.y, dz: best.position.z - L.z, tg: best.userData.tg, s0: best.scale.x, s: best.scale.x, mat0: best.material, x0: best.position.x, y0: best.position.y, z0: best.position.z }); }
  }
  const lightOv = new Map();       // original index -> true once edited
  const addedLights = [];          // { id, L }
  function makeHalo(c, size) {
    if (!haloS.length && !haloS.parent) return null;
    const src = haloS[0]; if (!src) return null;
    const sp = new THREE.Sprite(src.material.clone()); sp.material.color.set(c).multiplyScalar(0.8); sp.scale.setScalar(size);
    src.parent.add(sp); TER.track(sp); delete sp.userData.tg; return sp;
  }
  function dropHalo(sp) { if (sp && sp.parent) sp.parent.remove(sp); }
  function syncLight(L) {
    const h = lightHalo.get(L); if (!h) return;
    h.sp.position.set(L.x + h.dx, L.y + h.dy, L.z + h.dz); h.sp.scale.setScalar(h.s);
    h.sp.visible = !L.del && h.s > 0.05;
  }
  function detachLight(L) {
    const e = TER.lightLink(L); if (e) e.off = true;
    const h = lightHalo.get(L); if (h) delete h.sp.userData.tg;
    const i = ORIG.indexOf(L); if (i >= 0) lightOv.set(i, true);
  }
  function setLightColor(L, c) {
    L.c = c; const h = lightHalo.get(L); if (!h) return;
    if (h.sp.material === h.mat0) h.sp.material = h.mat0.clone();
    h.sp.material.color.set(c).multiplyScalar(0.8);
  }
  function addLight(x, z, pre) {
    const L = { x, y: pre.y, z, c: pre.c, i: pre.i, always: !!pre.a, flicker: !!pre.f };
    lights.push(L);
    const sp = makeHalo(pre.c, pre.g);
    if (sp) lightHalo.set(L, { sp, dx: 0, dy: 0.4, dz: 0, s: pre.g, s0: pre.g, mat0: null });
    syncLight(L);
    const a = { id: nid(), L }; addedLights.push(a); lightsChanged(); return a;
  }
  function removeLight(L) {
    const a = addedLights.find((q) => q.L === L);
    if (a) { addedLights.splice(addedLights.indexOf(a), 1); lights.splice(lights.indexOf(L), 1); const h = lightHalo.get(L); if (h) dropHalo(h.sp); lightHalo.delete(L); }
    else if (ORIG.includes(L)) { detachLight(L); L.del = true; L._i = undefined; L.i = 0; syncLight(L); }
    lightsChanged();
  }
  function resetLight(L) {
    const i = ORIG.indexOf(L); if (i < 0) return;
    Object.assign(L, ORIGV[i]); delete L.del; lightOv.delete(i);
    const e = TER.lightLink(L); if (e) e.off = false;
    const h = lightHalo.get(L);
    if (h) { h.sp.material = h.mat0; h.s = h.s0; h.sp.position.set(h.x0, h.y0, h.z0); h.sp.scale.setScalar(h.s0); h.sp.visible = true; if (h.tg) h.sp.userData.tg = h.tg; }
    TER.applyGroups(); lightsChanged();
  }
  let poolT = 0;
  function lightsChanged() {
    // the soft glow pools under tall lamps follow the lights (rebuilt a moment after the last change)
    if (!poolMesh) return;
    clearTimeout(poolT);
    poolT = setTimeout(() => {
      const pos = [], uv = [];
      for (const L of lights) if (L.y > 4.5 && L.i > 0 && !L.del) { const q = new THREE.PlaneGeometry(11, 11); q.rotateX(-Math.PI / 2); q.translate(L.x, 0.1, L.z); const nq = q.toNonIndexed(); pos.push(...nq.attributes.position.array); uv.push(...nq.attributes.uv.array); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      poolMesh.geometry.dispose(); poolMesh.geometry = g; TER.drapeMesh(poolMesh);
    }, 120);
  }
  const lightOf = (L) => ({ x: r2(L.x), y: r2(L.y), z: r2(L.z), c: L.c, i: r2(L.i), a: L.always ? 1 : 0, f: L.flicker ? 1 : 0, g: r2(lightHalo.get(L) ? lightHalo.get(L).s : 0) });
  function lightsDoc() {
    const ov = {}; for (const i of lightOv.keys()) { const L = ORIG[i]; ov[i] = L.del ? { del: 1 } : lightOf(L); }
    if (!Object.keys(ov).length && !addedLights.length) return null;
    return { o: ov, add: addedLights.map((a) => ({ id: a.id, ...lightOf(a.L) })) };
  }
  function applyLights(d) {
    for (const i of [...lightOv.keys()]) resetLight(ORIG[i]);
    for (const a of addedLights.slice()) removeLight(a.L);
    if (d) {
      for (const [k, v] of Object.entries(d.o || {})) {
        const L = ORIG[+k]; if (!L) continue;
        detachLight(L);
        if (v.del) { L.del = true; L.i = 0; syncLight(L); continue; }
        Object.assign(L, { x: +v.x, y: +v.y, z: +v.z, i: +v.i, always: !!v.a, flicker: !!v.f }); setLightColor(L, +v.c);
        const h = lightHalo.get(L); if (h && v.g !== undefined) h.s = +v.g;
        syncLight(L);
      }
      for (const v of d.add || []) { const a = addLight(+v.x, +v.z, { y: +v.y, c: +v.c, i: +v.i, a: v.a, f: v.f, g: +v.g || 0 }); a.id = v.id || a.id; }
    }
    lightsChanged();
  }

  // ---------------- edits <-> JSON ----------------
  const r2 = (v) => Math.round(v * 100) / 100, r4 = (v) => Math.round(v * 10000) / 10000;
  const roundQ = (q) => { const o2 = {}; for (const k in q) { if (k === 'pts') { o2.pf = q.pts.flatMap((p) => [r2(p[0]), r2(p[1])]); continue; } o2[k] = typeof q[k] === 'number' ? (k === 'rot' || k === 'ry' ? r4(q[k]) : r2(q[k])) : q[k]; } return o2; };
  const unpackQ = (v) => { const q = { ...v }; if (Array.isArray(q.pf)) { q.pts = []; for (let i = 0; i + 1 < q.pf.length; i += 2) q.pts.push([+q.pf[i], +q.pf[i + 1]]); delete q.pf; } return q; };
  // ---------- the map's own signs (world.js F.sign boards): pick, retext, recolour, move, turn, resize, remove ----------
  let signInit = false;
  function initSigns() {
    if (signInit) return; signInit = true;
    for (const sg of SIGNS) { const m = sg.mesh; sg.base = { x: m.position.x, y: m.position.y, z: m.position.z, r: m.rotation.y }; sg.key = `${Math.round(m.position.x)},${Math.round(m.position.z)}:${sg.text}`; sg.ov = null; sg.style = sg.text + sg.bg + sg.fg; }
  }
  function syncSign(sg) {
    initSigns();
    const b = sg.base, o = sg.ov || {}, m = sg.mesh;
    m.position.set(b.x + (o.dx || 0), b.y + (o.dy || 0), b.z + (o.dz || 0)); m.rotation.y = b.r + (o.r || 0); m.scale.setScalar(o.s || 1); m.visible = !o.hide;
    const t = o.t ?? sg.text, bg = o.bg || sg.bg, fg = o.fg || sg.fg;
    if (t + bg + fg !== sg.style) { sg.style = t + bg + fg; restyleSign(sg, t, bg, fg); }
  }
  const signOv = (sg) => { initSigns(); return (sg.ov ||= {}); };
  function signsDoc() {
    initSigns(); const d = {};
    for (const sg of SIGNS) if (sg.ov && Object.keys(sg.ov).length) { const o = {}; for (const [k, v] of Object.entries(sg.ov)) o[k] = typeof v === 'number' ? (k === 'r' ? r4(v) : r2(v)) : v; d[sg.key] = o; }
    return Object.keys(d).length ? d : null;
  }
  function applySigns(d) { initSigns(); for (const sg of SIGNS) { sg.ov = d && d[sg.key] ? { ...d[sg.key] } : null; syncSign(sg); } }
  function signPick(sx, sy) {
    initSigns(); const r = canvas.getBoundingClientRect(); let best = null, bd = 1e9;
    for (const sg of SIGNS) {
      const m = sg.mesh; if (Math.hypot(m.position.x - cam.x, m.position.z - cam.z) > 140) continue;
      _v.copy(m.position).project(camera); if (_v.z > 1) continue;
      const px = r.left + (_v.x * 0.5 + 0.5) * r.width, py = r.top + (-_v.y * 0.5 + 0.5) * r.height;
      _v2.set(m.position.x + Math.cos(m.rotation.y) * sg.w / 2 * m.scale.x, m.position.y, m.position.z - Math.sin(m.rotation.y) * sg.w / 2 * m.scale.x).project(camera);
      const half = Math.max(16, Math.hypot(r.left + (_v2.x * 0.5 + 0.5) * r.width - px, r.top + (-_v2.y * 0.5 + 0.5) * r.height - py));
      _v2.set(m.position.x, m.position.y + sg.h / 2 * m.scale.y, m.position.z).project(camera);
      const hv = Math.max(12, Math.abs(r.top + (-_v2.y * 0.5 + 0.5) * r.height - py) + 4);   // the board's own box on screen, not a circle as wide as it
      const dd = Math.hypot(px - sx, py - sy); if (Math.abs(px - sx) < half && Math.abs(py - sy) < hv && dd < bd) { bd = dd; best = sg; }
    }
    return best ? { kind: 'sign', sg: best } : null;
  }
  const SURF_F = ['k', 'c', 'w', 'd', 'y', 'bg', 'fg', 'wall'];
  const surfOf = (p) => { const o = {}; for (const f of SURF_F) if (p[f] !== undefined && p[f] !== null && p[f] !== '') o[f] = typeof p[f] === 'number' ? r2(p[f]) : p[f]; return o; };
  const stretchedG = (Q) => (Q.sx || 1) !== 1 || (Q.sz || 1) !== 1;
  function serializeEdits() {
    const groups = {}, cols = {};
    for (let g = 1; g < TER.groups.length; g++) { const Q = TER.groups[g], det = Q.par0 && !Q.parent; if (Q.parent) { if (Q.odx || Q.odz || Q.hide) groups[Q.id] = { o: [r2(Q.odx || 0), r2(Q.odz || 0)], hide: Q.hide ? 1 : 0 }; continue; } if (det || Q.dx || Q.dz || Q.r || Q.hide || (Q.s || 1) !== 1 || stretchedG(Q)) groups[Q.id] = { dx: r2(Q.dx), dz: r2(Q.dz), r: r4(Q.r), s: r4(Q.s || 1), hide: Q.hide ? 1 : 0, ...(det ? { det: 1 } : {}), ...(stretchedG(Q) ? { sx: r4(Q.sx), sz: r4(Q.sz), sa: r4(Q.sa || 0) } : {}) }; }
    for (const m of TER.colModel) if (m.del) cols[m.id] = { del: 1 }; else if (m.ov) cols[m.id] = roundQ(m.ov);
    const B = {}; for (const [id, b] of Object.entries(bps)) B[id] = { name: b.name, solid: b.solid !== false, parts: b.parts.map(roundQ) };
    const roads = roadsDoc(), lts = lightsDoc();
    return {
      v: 3, groups, cols, bps: B, ...(roads ? { roads } : {}), ...(lts ? { lights: lts } : {}),
      added: TER.extraCols.filter((a) => !a.prop).map((a) => ({ id: a.id, ...roundQ(a.q) })),
      props: props.map((p) => ({ id: p.id, type: p.type, x: r2(p.x), z: r2(p.z), r: r4(p.r), s: r2(p.s || 1), ...((p.sx || 1) !== 1 || (p.sz || 1) !== 1 ? { sx: r2(p.sx || 1), sz: r2(p.sz || 1) } : {}), ...(p.t ? { t: p.t } : {}), ...surfOf(p) })),
      ...(signsDoc() ? { signs: signsDoc() } : {}),
      ...(gen && gen.doc() ? { gen: gen.doc() } : {}),
    };
  }
  // roads: the whole graph is saved when it differs from the one the map code builds
  const snapRoads = () => ({ n: NODES.map((n) => ({ x: r2(n.x), z: r2(n.z), b: n.bulb || 0, c: n.cw ? 1 : 0, d: n.dead ? 1 : 0 })), e: EDGES.map((e) => ({ a: e.a, b: e.b, w: r2(e.w), t: RD.etype(e), nt: e.nt ? 1 : 0, ...(e.sw ? { sw: 1 } : {}), ...(e.county ? { county: 1 } : {}) })) });   // roads 2026-11-24: keep sidewalk / county flags
  const ROAD0 = snapRoads(), ROAD0S = JSON.stringify(ROAD0);
  function roadsDoc() {
    const r = snapRoads(); if (JSON.stringify(r) === ROAD0S) return null;
    return { base: ROAD0.n.length, nx: r.n.map((n) => n.x), nz: r.n.map((n) => n.z), nb: r.n.map((n) => n.b), nc: r.n.map((n) => n.c), nd: r.n.map((n) => n.d), e: r.e };
  }
  // A saved graph covers the map code's nodes as they were when it was saved (`base`; docs from before the 2026-11-13 map
  // expansion have no base and 29). Nodes the map code added since are spliced in after them (the editor's own nodes
  // shift up) and the new roads are added, so saved road edits and new map roads both survive.
  const LEGACY_BASE = 29;
  function migrateRoads(n, e, base) {
    const B0 = ROAD0.n.length; if (!(base < B0)) return [n, e];
    const sh = B0 - base, re = (i) => (i < base ? i : i + sh);
    const n2 = [...n.slice(0, base), ...ROAD0.n.slice(base), ...n.slice(base)];
    const e2 = e.map((q) => ({ ...q, a: re(+q.a), b: re(+q.b) }));
    if (base === LEGACY_BASE) {   // Hwy 9 used to stop at the town's closed exits; it runs on into the countryside now
      const ix = (nm) => NODES.findIndex((q) => q.name === nm);
      const open = [['HN', 'RAMP'], ['RAMP', 'A'], ['HE', 'HX']].map(([a, b]) => [ix(a), ix(b)]);
      for (const q of e2) if (open.some(([a, b]) => (q.a === a && q.b === b) || (q.a === b && q.b === a))) q.nt = 0;
    }
    // Lake Rd's X-L1 leg was taken out (2026-11-13, "get rid of road triangle"); drop it from older saves too
    const x = NODES.findIndex((q) => q.name === 'X'), l1 = NODES.findIndex((q) => q.name === 'L1');
    const kept = e2.filter((q) => !((q.a === x && q.b === l1) || (q.a === l1 && q.b === x)));
    for (const q of ROAD0.e) if (q.a >= base || q.b >= base) kept.push({ ...q });
    return [n2, kept];
  }
  function applyRoads(d) {
    let n, e;
    // A road graph saved before the 2026-11-13 map expansion (no `base`) no longer lines up with the town: the map's own roads
    // were rebuilt since (Estates, Hollow Woods, cul-de-sacs). Use the map's roads instead; the saved doc is left as it is.
    if (d && Array.isArray(d.nx) && d.base !== undefined) { n = d.nx.map((x, i) => ({ x: +x, z: +d.nz[i], b: +(d.nb || [])[i] || 0, c: +(d.nc || [])[i] || 0, d: +(d.nd || [])[i] || 0 })); e = d.e || []; [n, e] = migrateRoads(n, e, d.base ?? LEGACY_BASE); }
    else { n = ROAD0.n; e = ROAD0.e; }
    for (let i = 0; i < Math.max(n.length, NODES.length); i++) {
      const v = n[i] || { x: 0, z: 0, b: 0, c: 0, d: 1 };
      if (!NODES[i]) NODES.push({ name: 'n' + i });
      const N0 = NODES[i]; N0.x = v.d ? 1e5 + i * 10 : v.x; N0.z = v.d ? 1e5 : v.z; N0.bulb = v.b || 0; N0.cw = !!v.c; N0.dead = !!v.d;
    }
    EDGES.length = 0;
    for (const q of e) if (NODES[q.a] && NODES[q.b] && q.a !== q.b) { const t = q.t || 'paved'; EDGES.push({ a: q.a, b: q.b, w: +q.w || RD.DEFAULT_W[t], t, dirt: t === 'dirt', nt: !!q.nt, ...(q.sw ? { sw: true } : {}), ...(q.county ? { county: true } : {}) }); }
    RD.changed();
  }
  function applyEdits(e) {
    e = e || {};
    applyRoads(e.roads);
    for (let g = 1; g < TER.groups.length; g++) Object.assign(TER.groups[g], TER.groups[g].par0 ? { parent: TER.groups[g].par0 } : {}, { dx: 0, dz: 0, r: 0, s: 1, sx: 1, sz: 1, sa: 0, hide: false, odx: 0, odz: 0 });
    const byId = new Map(TER.groups.slice(1).map((Q) => [Q.id, Q]));
    for (const [id, v] of Object.entries(upgradeGroups(e))) { const Q = byId.get(id); if (Q && Q.par0 && v.det) Q.parent = 0; if (Q && Q.parent) { Q.odx = +(v.o && v.o[0]) || 0; Q.odz = +(v.o && v.o[1]) || 0; Q.hide = !!v.hide; } else if (Q) Object.assign(Q, { dx: +v.dx || 0, dz: +v.dz || 0, r: +v.r || 0, s: +v.s || 1, sx: +v.sx || 1, sz: +v.sz || 1, sa: +v.sa || 0, hide: !!v.hide }); }
    const cm = new Map(TER.colModel.map((m) => [m.id, m]));
    for (const m of TER.colModel) { m.del = false; m.ov = null; }
    for (const [id, v] of Object.entries(e.cols || {})) { const m = cm.get(id); if (!m) continue; if (v.del) m.del = true; else m.ov = unpackQ(v); }
    if (gen) gen.apply(e.gen);
    for (const k of Object.keys(bps)) delete bps[k];
    for (const [id, b] of Object.entries(e.bps || {})) bps[id] = { name: b.name || 'My build', solid: b.solid !== false, parts: (b.parts || []).map((p) => ({ ...p })) };
    for (const p of props.slice()) removeProp(p);
    for (const a of TER.extraCols.slice()) if (!a.prop) TER.extraCols.splice(TER.extraCols.indexOf(a), 1);
    for (const a of e.added || []) { const { id, ...q } = a; TER.extraCols.push({ id, q: unpackQ(q) }); }
    for (const p of e.props || []) if (PROPS[p.type] || (p.type.startsWith('bp:') && bps[p.type.slice(3)]) || (p.type.startsWith('sp:') && gen && gen.spriteName(p.type.slice(3)))) placeProp({ ...p });
    TER.applyGroups();
    applyLights(e.lights);
    applySigns(e.signs);
    S.sel = null; if (S.bp && !bps[S.bp]) { S.bp = null; S.part = -1; }
    reattachBpInst();
    dirtyOverlay(); renderPanel();
  }

  // ---------------- persistence ----------------
  const LOCAL = 'maple-grove-world-v1';
  let db = null, dirtyT = false, dirtyE = false, dirtyG = false, saveTimer = 0, saving = false, lastAt = 0, status = 'Loading saved world...';
  function terrainDoc() { return { v: 1, n: TER.TN, cell: TER.TCELL, x0: TER.TX0, z0: TER.TZ0, amp: r2(TER.settings.amp), delta: TER.encodeDelta(), at: lastAt }; }
  function applyTerrainDoc(t) {
    t = t || {};
    // a doc from before the map expansion has a smaller grid: decodeDelta copies it in place by world position
    const src = t.n && (t.n !== TER.TN || (t.x0 ?? TER.TX0) !== TER.TX0) ? { n: t.n, cell: t.cell || TER.TCELL, x0: t.x0 ?? TER.LEGACY_GRID.x0, z0: t.z0 ?? TER.LEGACY_GRID.z0 } : null;
    TER.settings.amp = t.amp ?? 1; TER.computeBase(); TER.decodeDelta(t.delta || '', src); TER.recompute(); dirtyOverlay();
  }
  function setStatus(s) { status = s; for (const el of panel.querySelectorAll('.dv-status')) el.textContent = s; }
  function markDirty(kind) { if (kind === 't') dirtyT = true; else if (kind === 'g') dirtyG = true; else dirtyE = true; setStatus('Unsaved changes...'); saveTimer = 2.5; }
  const groundDoc = () => ({ v: 1, n: GR.SPN, paint: GR.isDefaultPaint() ? '' : GR.encodePaint(), at: lastAt });
  async function saveNow() {
    if (saving || (!dirtyT && !dirtyE && !dirtyG)) return;
    saving = true; lastAt = Date.now();
    const wT = dirtyT, wE = dirtyE, wG = dirtyG; dirtyT = dirtyE = dirtyG = false;
    const e = { ...serializeEdits(), at: lastAt }, t = wT ? terrainDoc() : null, gd = wG ? groundDoc() : null;
    try {
      try { const loc = JSON.parse(localStorage.getItem(LOCAL) || '{}'); if (t) loc.terrain = t; if (gd) loc.ground = gd; loc.edits = e; localStorage.setItem(LOCAL, JSON.stringify(loc)); } catch (err) { /* storage blocked */ }
      if (db) {
        if (t) await db.doc('world/terrain').set(t);
        if (gd) await db.doc('world/ground').set(gd);
        await db.doc('world/edits').set(e);
        setStatus('Saved to Claude ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
      } else setStatus('Saved in this browser only (no Claude storage here)');
    } catch (err) {
      dirtyT ||= wT; dirtyE ||= wE; dirtyG ||= wG;
      setStatus('Save failed: ' + ((err && (err.code || err.message)) || err) + ' (will retry)'); saveTimer = 8;
    }
    saving = false;
  }
  // "Save to world" (diet, 2026-12-19): save everything to Claude now, and hand over the whole world as one file that
  // tools/world-import.mjs splits into the repo's world/*.json, which build.mjs bakes into every build.
  async function saveWorld() {
    dirtyT = dirtyE = dirtyG = true; saveTimer = 0; await saveNow();
    const data = JSON.stringify({ v: 1, terrain: terrainDoc(), ground: groundDoc(), edits: { ...serializeEdits(), at: lastAt } });
    const filename = 'maple-grove-world.json';
    let dl = null; try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { dl = null; }
    try {
      if (dl) await dl.save({ filename, data });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
      toast && toast('World saved. File: ' + filename, 3);
    } catch (err) { setStatus('Saved to Claude. File not downloaded: ' + ((err && (err.code || err.message)) || err)); }
    window.__lastWorldFile = data;   // QA reads this
  }
  // Which saved doc wins in the dev build: the dev database's copy only when it is newer than the world baked into the build,
  // and never one saved before EPOCH (the dev page's old docs from 2026-11-08 edit the old 290 m map).
  const EPOCH = Date.parse('2026-12-19T00:00:00Z');
  const bakedAt = (k) => (BAKED && BAKED[k] && BAKED[k].at) || 0;
  const pickDoc = (k, d) => (d && (+d.at || 0) >= Math.max(EPOCH, bakedAt(k)) ? d : (BAKED && BAKED[k]) || null);
  function applyBaked() {
    if (!BAKED) return;
    if (BAKED.terrain) applyTerrainDoc(BAKED.terrain);
    if (BAKED.ground) GR.decodePaint(BAKED.ground.paint, BAKED.ground.n);
    if (BAKED.edits) applyEdits(BAKED.edits);
  }
  function loadLocal() {
    try {
      const loc = JSON.parse(localStorage.getItem(LOCAL) || 'null') || {};
      const t = pickDoc('terrain', loc.terrain), g = pickDoc('ground', loc.ground), ed = pickDoc('edits', loc.edits);
      if (t) applyTerrainDoc(t); if (g) GR.decodePaint(g.paint, g.n); if (ed) applyEdits(ed);
      setStatus(ed && ed === loc.edits ? 'Loaded from this browser' : BAKED ? 'Loaded the world from the build' : 'No saved world yet'); return;
    } catch (e) { /* ignore */ }
    setStatus('No saved world yet');
  }
  const startLoad = async () => {
    if (!EDITOR) {
      applyBaked();
      if (!SHARE) return;
      // hide the time-of-day debug menu too (its key, its clock click and its help row)
      addEventListener('keydown', (e) => { if (e.key === '`' || e.key === '~' || e.code === 'Backquote') e.stopImmediatePropagation(); }, true);
      addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#skyclock')) e.stopPropagation(); }, true);
      const dropRow = () => document.querySelectorAll('#title table tr').forEach((r) => { if (r.cells[0] && r.cells[0].textContent === '`') r.remove(); });
      dropRow(); setTimeout(dropRow, 0);
      return;
    }
    try { db = window.claude && window.claude.use ? await window.claude.use('db') : null; } catch (e) { db = null; }
    if (!db) { loadLocal(); return; }
    let gotT = false, gotE = false;
    const timer = setTimeout(() => { if (!gotT || !gotE) setStatus("Can't reach saved world yet (still trying)"); }, 10000);
    const done = () => { if (gotT && gotE) { clearTimeout(timer); if (!dirtyT && !dirtyE) setStatus('Loaded from Claude'); } };
    db.doc('world/terrain').onSnapshot((s) => {
      if (s.metadata && s.metadata.hasPendingWrites) return;
      if (!s.metadata || !s.metadata.fromCache) gotT = true;
      const d = pickDoc('terrain', s.exists ? s.data() : null);
      if (!dirtyT && !saving && !(d && d.at && d.at === lastAt)) applyTerrainDoc(d);
      done();
    }, (err) => { gotT = true; setStatus('Saved terrain unavailable: ' + err.code); });
    db.doc('world/ground').onSnapshot((s) => {
      if (s.metadata && s.metadata.hasPendingWrites) return;
      const d = pickDoc('ground', s.exists ? s.data() : null);
      if (!dirtyG && !saving && !(d && d.at && d.at === lastAt)) GR.decodePaint(d && d.paint, d && d.n);
    }, () => {});
    db.doc('world/edits').onSnapshot((s) => {
      if (s.metadata && s.metadata.hasPendingWrites) return;
      if (!s.metadata || !s.metadata.fromCache) gotE = true;
      const d = pickDoc('edits', s.exists ? s.data() : null);
      if (!dirtyE && !saving && !(d && d.at && d.at === lastAt)) applyEdits(d);
      done();
    }, (err) => { gotE = true; setStatus('Saved edits unavailable: ' + err.code); });
  };

  // ---------------- undo ----------------
  const undo = [];
  function pushUndo() { undo.push({ e: serializeEdits(), d: TER.delta.slice(), amp: TER.settings.amp, bp: S.bp, part: S.part, g: S.tab === 'ground' && S.tool === 'paint' ? GR.encodePaint() : null }); if (undo.length > 40) undo.shift(); }
  function doUndo() {
    const u = undo.pop(); if (!u) { toast && toast('Nothing to undo'); return; }
    TER.delta.set(u.d); if (u.amp !== TER.settings.amp) { TER.settings.amp = u.amp; TER.computeBase(); }
    if (u.g !== null && u.g !== undefined) { GR.decodePaint(u.g); markDirty('g'); }
    TER.recompute(); applyEdits(u.e); S.bp = bps[u.bp] ? u.bp : null; S.part = S.bp ? u.part : -1; reattachBpInst();
    markDirty('t'); markDirty('e'); renderPanel();
  }

  // ---------------- overlays ----------------
  const ovl = new THREE.Group(); ovl.userData.noLift = true; scene.add(ovl);
  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: true, transparent: true, opacity: 0.95, fog: false });
  const lineMatX = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9, fog: false });
  function lines(mat = lineMat) { const l = new THREE.LineSegments(new THREE.BufferGeometry(), mat); l.frustumCulled = false; l.renderOrder = 10; ovl.add(l); return l; }
  const colL = lines(), selL = lines(lineMatX), entL = lines(lineMatX), roadL = lines(), lightL = lines(), ringL = lines(lineMatX);
  const gridM = (() => {
    const sz = (TER.TN - 1) * TER.TCELL, g = new THREE.PlaneGeometry(sz, sz, sz / 4, sz / 4); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x7fff9f, wireframe: true, transparent: true, opacity: 0.22, depthWrite: false, fog: false }));
    g.translate(0, 0.05, 0); TER.drapeMesh(m); m.renderOrder = 9; ovl.add(m); return m;
  })();
  function setLines(l, pos, col) {
    const g = l.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
  }
  const C = new THREE.Color();
  function pushSeg(P2, C2, a, b, c) { P2.push(a[0], a[1], a[2], b[0], b[1], b[2]); C.set(c); C2.push(C.r, C.g, C.b, C.r, C.g, C.b); }
  const polyW = (q) => TER.polyEngine(q).poly;
  const boxPts = (q) => { const c = Math.cos(q.rot || 0), s = Math.sin(q.rot || 0), hw = q.w / 2, hd = q.d / 2; return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => [q.cx + lx * c + lz * s, q.cz - lx * s + lz * c]); };
  function shapeLines(q, P2, C2, color, hcap = 6, y0 = null) {
    const h = Math.min(q.h ?? 5, hcap); y0 = y0 ?? TER.heightAt(q.cx, q.cz) + 0.03;
    let pts = [];
    if (q.kind === 'circle') { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; pts.push([q.cx + Math.cos(a) * q.r, q.cz + Math.sin(a) * q.r]); } }
    else if (q.kind === 'poly') pts = polyW(q);
    else pts = boxPts(q);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      pushSeg(P2, C2, [a[0], y0, a[1]], [b[0], y0, b[1]], color);
      pushSeg(P2, C2, [a[0], y0 + h, a[1]], [b[0], y0 + h, b[1]], color);
      if (q.kind === 'box' || (q.kind === 'circle' && i % 4 === 0) || (q.kind === 'poly' && (pts.length <= 24 || i % Math.ceil(pts.length / 24) === 0))) pushSeg(P2, C2, [a[0], y0, a[1]], [a[0], y0 + h, a[1]], color);
    }
  }
  let overlayDirty = true, overlayT = 0;
  function dirtyOverlay() { overlayDirty = true; }
  let shadowT = 0; TER.onGroups.push(() => { clearTimeout(shadowT); shadowT = setTimeout(() => o.redrawShadows && o.redrawShadows(), 150); });   // the cached sun shadows follow an edit
  TER.onChange.push(() => { overlayT = Math.max(overlayT, 0.25); });
  function colColor(m, hidden) { const c = m.orig || {}; return hidden ? 0xff4040 : c.water ? 0x3a8aff : c.bld ? 0xffa030 : c.tree ? 0x40e080 : c.r !== undefined ? 0x40e0ff : 0xffe060; }
  function rebuildColliders() {
    const P2 = [], C2 = [];
    for (const m of TER.colModel) { if (m.del) continue; const Gp = TER.groups[m.grp]; shapeLines(TER.liveCanon(m), P2, C2, colColor(m, Gp && Gp.hide), m.orig.water ? 1.2 : 6); }
    for (const a of TER.extraCols) shapeLines(a.q, P2, C2, a.prop ? 0xd080ff : 0x60ff60);
    setLines(colL, P2, C2);
  }
  function rebuildRoads() {
    const P2 = [], C2 = [];
    for (const e of EDGES) {
      const A = NODES[e.a], B = NODES[e.b], n = Math.max(2, Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / 4));
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, x0 = A.x + (B.x - A.x) * t0, z0 = A.z + (B.z - A.z) * t0, x1 = A.x + (B.x - A.x) * t1, z1 = A.z + (B.z - A.z) * t1;
        pushSeg(P2, C2, [x0, TER.heightAt(x0, z0) + 0.4, z0], [x1, TER.heightAt(x1, z1) + 0.4, z1], e.nt ? 0x808080 : e.dirt ? 0xd0a060 : 0xff60c0);
      }
    }
    for (const N of NODES) { const y = TER.heightAt(N.x, N.z); pushSeg(P2, C2, [N.x, y, N.z], [N.x, y + 2.5, N.z], 0xff60c0); }
    setLines(roadL, P2, C2);
  }
  function rebuildLights() {
    const P2 = [], C2 = [];
    for (const L of lights) { const y = TER.heightAt(L.x, L.z), yy = y + L.y; pushSeg(P2, C2, [L.x - 0.4, yy, L.z], [L.x + 0.4, yy, L.z], L.c); pushSeg(P2, C2, [L.x, yy, L.z - 0.4], [L.x, yy, L.z + 0.4], L.c); pushSeg(P2, C2, [L.x, y, L.z], [L.x, yy, L.z], 0x666666); }
    setLines(lightL, P2, C2);
  }
  function selShape(s, P2, C2) {
    if (s.kind === 'group') for (const q of TER.groupShapes(s.g)) shapeLines(q, P2, C2, 0x9fe0ff, 8);
    else if (s.kind === 'col') shapeLines(TER.liveCanon(s.m), P2, C2, 0x9fe0ff, 8);
    else if (s.kind === 'added') shapeLines(s.a.q, P2, C2, 0x9fe0ff, 8);
    else if (s.kind === 'prop') shapeLines(propShape(s.p), P2, C2, 0x9fe0ff, 8);
    else if (s.kind === 'sign') { const m = s.sg.mesh, w = s.sg.w / 2, h = s.sg.h / 2; m.updateMatrixWorld(); const C = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => m.localToWorld(new THREE.Vector3(x, y, 0.02)).toArray()); for (let i = 0; i < 4; i++) pushSeg(P2, C2, C[i], C[(i + 1) % 4], 0x9fe0ff); }
    else if (s.kind === 'light') { const y = TER.heightAt(s.L.x, s.L.z); pushSeg(P2, C2, [s.L.x, y, s.L.z], [s.L.x, y + s.L.y, s.L.z], 0x9fe0ff); }
  }
  function rebuildSel() {
    const P2 = [], C2 = [], s = S.sel;
    if (S.tab === 'build' && S.bp && bpInst && S.part >= 0) {
      const pt = bps[S.bp] && bps[S.bp].parts[S.part];
      if (pt) { const q = partWorld(pt); shapeLines(q, P2, C2, 0xffffff, 99, q.y0); }
    } else if (s) {
      if (s.kind === 'multi' || s.kind === 'sign') for (const it of s.kind === 'multi' ? s.items : [s]) selShape(it, P2, C2);
      else if (s.kind === 'group') for (const q of TER.groupShapes(s.g)) shapeLines(q, P2, C2, 0xffffff, 8);
      else if (s.kind === 'col') shapeLines(TER.liveCanon(s.m), P2, C2, 0xffffff, 8);
      else if (s.kind === 'added') shapeLines(s.a.q, P2, C2, 0xffffff, 8);
      else if (s.kind === 'prop') shapeLines(propShape(s.p), P2, C2, 0xffffff, 8);
      else if (s.kind === 'edge' && EDGES[s.k]) {
        const e = EDGES[s.k], A = NODES[e.a], B = NODES[e.b], L = Math.hypot(B.x - A.x, B.z - A.z) || 1, nx = -(B.z - A.z) / L * e.w / 2, nz = (B.x - A.x) / L * e.w / 2;
        const seg = (x0, z0, x1, z1) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3)); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, xa = x0 + (x1 - x0) * a, za = z0 + (z1 - z0) * a, xb = x0 + (x1 - x0) * b, zb = z0 + (z1 - z0) * b; pushSeg(P2, C2, [xa, TER.heightAt(xa, za) + 0.3, za], [xb, TER.heightAt(xb, zb) + 0.3, zb], 0xffffff); } };
        seg(A.x + nx, A.z + nz, B.x + nx, B.z + nz); seg(A.x - nx, A.z - nz, B.x - nx, B.z - nz); seg(A.x + nx, A.z + nz, A.x - nx, A.z - nz); seg(B.x + nx, B.z + nz, B.x - nx, B.z - nz);
      }
    }
    if (S.tab === 'roads' && S.tool === 'draw' && S.roadQ) {
      const q = S.roadQ, line = (pts, c, off) => {   // a polyline drawn along the ground, shifted sideways by off
        for (let i = 0; i + 1 < pts.length; i++) {
          const A = pts[i], B = pts[i + 1], L = Math.hypot(B.x - A.x, B.z - A.z) || 1, nx = -(B.z - A.z) / L * off, nz = (B.x - A.x) / L * off, n = Math.max(1, Math.ceil(L / 3));
          for (let j = 0; j < n; j++) { const a = j / n, b = (j + 1) / n, xa = A.x + nx + (B.x - A.x) * a, za = A.z + nz + (B.z - A.z) * a, xb = A.x + nx + (B.x - A.x) * b, zb = A.z + nz + (B.z - A.z) * b; pushSeg(P2, C2, [xa, TER.heightAt(xa, za) + 0.4, za], [xb, TER.heightAt(xb, zb) + 0.4, zb], c); }
        }
      };
      const c = q.node !== undefined || q.road !== undefined ? 0x60ff90 : 0xff60c0, y = TER.heightAt(q.x, q.z);
      pushSeg(P2, C2, [q.x, y, q.z], [q.x, y + 3, q.z], c);
      if (S.roadLast >= 0) {
        const plan = roadPlan(q);
        if (plan) { line(plan, 0xffffff, 0); line(plan, c, S.roadW / 2); line(plan, c, -S.roadW / 2); }
        if (S.curveCtl) { const A = NODES[S.roadLast]; line([{ x: A.x, z: A.z }, S.curveCtl], 0x9fe0ff, 0); }
      }
    }
    setLines(selL, P2, C2);
  }
  function updateEntities() {
    const P2 = [], C2 = [];
    const add = (x, z, h, c) => { const y = TER.heightAt(x, z); pushSeg(P2, C2, [x, y, z], [x, y + h, z], c); pushSeg(P2, C2, [x - 0.5, y + 0.05, z], [x + 0.5, y + 0.05, z], c); pushSeg(P2, C2, [x, y + 0.05, z - 0.5], [x, y + 0.05, z + 0.5], c); };
    for (const c of cars) add(c.x, c.z, 2.6, c.driver === 'player' ? 0x60ff60 : c.role === 'patrol' ? 0x5080ff : c.dead ? 0x806060 : 0xffd040);
    for (const p of peds) add(p.x, p.z, 2.2, p.npc ? 0xff60ff : p.kind === 'raccoon' ? 0xc0a080 : 0xffffff);
    for (const p of pickups) if (p.alive !== false && p.mesh.visible) add(p.x, p.z, 1.4, p.kind === 'yarn' ? 0xffc830 : 0x60ffa0);
    for (const m of marks()) if (m.visible) add(m.position.x, m.position.z, 3.2, 0xff8040);
    add(P.car ? P.car.x : P.x, P.car ? P.car.z : P.z, 2.4, 0x00ffff);
    setLines(entL, P2, C2);
  }

  // labels (HTML), placed after render
  const labelBox = document.createElement('div'); labelBox.id = 'devlabels'; document.body.appendChild(labelBox);
  const labelPool = [];
  const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
  function placeLabels() {
    const want = [];
    if (S.open && view.labels) {
      const tx = S.editing ? cam.x : (P.car ? P.car.x : P.x), tz = S.editing ? cam.z : (P.car ? P.car.z : P.z), R = S.editing ? Math.max(40, cam.dist * 1.4) : 45;
      const near = (x, z) => Math.abs(x - tx) < R && Math.abs(z - tz) < R;
      if (view.ents) {
        for (const c of cars) if (near(c.x, c.z)) want.push([c.x, 2.8, c.z, `car ${c.type}${c.driver ? ' · ' + c.driver : ''}${c.role ? ' · ' + c.role : ''}`]);
        for (const p of peds) if (near(p.x, p.z)) want.push([p.x, 2.4, p.z, p.npc ? `npc ${p.npc}` : `${p.kind}${p.state ? ' · ' + p.state : ''}`]);
        for (const p of pickups) if (p.alive !== false && p.mesh.visible && near(p.x, p.z)) want.push([p.x, 1.6, p.z, p.kind]);
      }
      if (view.roads) for (const N of NODES) if (near(N.x, N.z)) want.push([N.x, 2.8, N.z, N.name]);
      if (S.editing && S.sel && S.tab !== 'build') { const a = selAnchor(); if (a) want.push([a.x, 9.4, a.z, selName()]); }
    }
    const W = innerWidth, Hh = innerHeight;
    let n = 0;
    for (const [x, y, z, t] of want) {
      if (n >= 60) break;
      _v.set(x, TER.heightAt(x, z) + y, z).project(camera);
      if (_v.z > 1 || _v.x < -1.1 || _v.x > 1.1 || _v.y < -1.1 || _v.y > 1.1) continue;
      let el = labelPool[n]; if (!el) { el = document.createElement('div'); labelBox.appendChild(el); labelPool.push(el); }
      if (el.textContent !== t) el.textContent = t;
      el.style.left = ((_v.x * 0.5 + 0.5) * W).toFixed(0) + 'px'; el.style.top = ((-_v.y * 0.5 + 0.5) * Hh).toFixed(0) + 'px'; el.style.display = 'block';
      n++;
    }
    for (let i = n; i < labelPool.length; i++) labelPool[i].style.display = 'none';
  }

  // ---------------- picking ----------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function setRay(cx, cy) { const r = canvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
  function groundPoint(cx, cy) {
    setRay(cx, cy);
    const o2 = ray.ray.origin, d = ray.ray.direction;
    const f = (t) => o2.y + d.y * t - TER.heightAt(o2.x + d.x * t, o2.z + d.z * t);
    let prev = 0, fp = f(0);
    for (let t = 0.5; t < 700; t += t < 60 ? 0.5 : 2) {
      const ft = f(t);
      if (fp > 0 && ft <= 0) { let a = prev, b = t; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; } const tt = (a + b) / 2; return { x: o2.x + d.x * tt, z: o2.z + d.z * tt }; }
      prev = t; fp = ft;
    }
    return null;
  }
  function distTo(q, x, z) {
    if (q.kind === 'circle') return Math.max(0, Math.hypot(x - q.cx, z - q.cz) - q.r);
    if (q.kind === 'poly') return TER.polyDist(polyW(q), x, z);
    const c = Math.cos(q.rot || 0), s = Math.sin(q.rot || 0), dx = x - q.cx, dz = z - q.cz, lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.hypot(Math.max(0, Math.abs(lx) - q.w / 2), Math.max(0, Math.abs(lz) - q.d / 2));
  }
  const qArea = (q) => { if (q.kind === 'circle') return 3.14 * q.r * q.r; if (q.kind === 'poly') { const e = TER.polyEngine(q); return (e.x1 - e.x0) * (e.z1 - e.z0); } return q.w * q.d; };
  const propShape = (p) => (p.col && TER.extraCols.includes(p.col) && p.col.q.kind === 'box' ? p.col.q : PROPS[p.type] && PROPS[p.type].surf && p.type !== 'wallsign' ? { kind: 'box', cx: p.x, cz: p.z, w: (+p.w || PROPS[p.type].surf.w) * (p.s || 1), d: (+p.d || PROPS[p.type].surf.d) * (p.s || 1), rot: p.r, h: 0.2 } : { kind: 'box', cx: p.x, cz: p.z, w: 1.6 * (p.s || 1) * (+p.sx || 1), d: 1.6 * (p.s || 1) * (+p.sz || 1), rot: p.r, h: 1.5 * (p.s || 1) });
  const isSurf = (p) => !!(PROPS[p.type] && PROPS[p.type].surf && p.type !== 'wallsign');
  // Every thing under (or within 0.9 m of) the point, best first: things the point is inside, smallest first, then the
  // ground pads under it (smallest first), then near misses by distance. A repeat click on the same spot steps down
  // this list, so a pad under a building or a bench can be reached (diet, 2026-12-21: "issues selecting items like pads").
  // Things standing up are picked by where the cursor's ray enters their volume (diet, 2026-12-22: clicking a dumpster picked
  // the wall behind it, because only the ground point under the cursor counted). Removed things come last (click = restore).
  const crown = (m, q) => { const s = q.r / 0.4; return { kind: 'circle', cx: q.cx, cz: q.cz, r: 1.3 * s, h: (m.orig.top || 5 * s) - 0.4 * s, y0: 1.7 * s }; };   // a tree is picked by its crown too
  function rayEnter(q) {   // distance along the current ray to the upright shape q, or -1
    if (!(q.h > 0.25) || q.h > 30 || q.water) return -1;
    const o = ray.ray.origin, d = ray.ray.direction, y0 = TER.heightAt(q.cx, q.cz); let a = 0, b = 1e9;
    const slab = (p, v, lo, hi) => { if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) b = -1; return; } const t0 = (lo - p) / v, t1 = (hi - p) / v; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); };
    slab(o.y, d.y, y0 + (q.y0 || 0), y0 + q.h);
    if (q.kind === 'circle') {
      const x = o.x - q.cx, z = o.z - q.cz, A = d.x * d.x + d.z * d.z || 1e-9, B = x * d.x + z * d.z, D = B * B - A * (x * x + z * z - q.r * q.r); if (D < 0) return -1;
      a = Math.max(a, (-B - Math.sqrt(D)) / A); b = Math.min(b, (-B + Math.sqrt(D)) / A);
    } else if (q.kind === 'box') {
      const c = Math.cos(q.rot || 0), s = Math.sin(q.rot || 0), x = o.x - q.cx, z = o.z - q.cz;
      slab(x * c - z * s, d.x * c - d.z * s, -q.w / 2, q.w / 2); slab(x * s + z * c, d.x * s + d.z * c, -q.d / 2, q.d / 2);
    } else return -1;
    return b >= a && a > 0.01 ? a : -1;
  }
  function pickAll(pt, mode, sx, sy) {
    const hits = [], seen = new Set(), vol = new Map(); if (sx !== undefined) setRay(sx, sy);
    const consider = (q, sel, pad, rayOnly) => {
      const key = sel.kind + ':' + (sel.g ?? sel.m?.id ?? sel.a?.id ?? (sel.p ? props.indexOf(sel.p) : ''));
      if (sx !== undefined && !pad) { const t = rayEnter(q); if (t > 0 && t < (vol.get(key) ?? 1e9)) { vol.set(key, t); if (!seen.has(key)) { seen.add(key); hits.push({ sel, d: 1, a: qArea(q), pad, key }); } } }
      if (rayOnly) return;
      const d = distTo(q, pt.x, pt.z); if (d >= 0.9) return; if (seen.has(key)) { const o = hits.find((h) => h.key === key); if (o && d < o.d) { o.d = d; o.a = Math.min(o.a, qArea(q)); } return; } seen.add(key); hits.push({ sel, d, a: qArea(q), pad, key }); };
    if (mode === 'water') for (const { q, src } of GR.waterPolys()) consider(q, src.q ? { kind: 'added', a: src } : { kind: 'col', m: src });
    else {
      const objs = mode === 'obj' || mode === 'obj+', withProps = objs || mode === 'col+', withAdded = mode !== 'obj';
      if (withProps) for (const p of props) consider(propShape(p), { kind: 'prop', p });
      if (withAdded) for (const a of TER.extraCols) if (!a.prop) consider(a.q, { kind: 'added', a });
      const R = Math.max(160, cam.dist * 1.5), far = (x, z) => Math.abs(x - cam.x) > R || Math.abs(z - cam.z) > R;
      for (const m of TER.colModel) {
        const Q = objs && m.grp && TER.groups[m.grp]; if (m.del || (Q && Q.box)) continue;
        const q = TER.liveCanon(m), sel = Q ? { kind: 'group', g: m.grp } : { kind: 'col', m }; if (far(q.cx, q.cz)) continue;
        consider(q, sel); if (Q && m.orig.tree && q.kind === 'circle') consider(crown(m, q), sel, false, true);
      }
      if (objs) for (let g = 1; g < TER.groups.length; g++) {   // things without a collider, or whose colliders were all removed
        const Q = TER.groups[g]; if (Q.pad || (!Q.box && Q.cols.some((i) => !TER.colModel[i].del))) continue;
        for (const q of TER.groupShapes(g)) if (!far(q.cx, q.cz)) consider(q, { kind: 'group', g });
      }
      if (objs) for (const gi of TER.pads) { const q = TER.padRect(gi); if (q && distTo(q, pt.x, pt.z) === 0) consider(q, { kind: 'group', g: gi }, true); }
      if (objs) for (const gi of TER.lines) { const Q = TER.groups[gi], q = TER.padRect(gi); if (q && !(Q.parent && TER.groups[Q.parent].hide) && distTo(q, pt.x, pt.z) < 0.3) { consider({ ...q, kind: 'box', w: Math.max(q.w, 0.6), d: Math.max(q.d, 0.6) }, { kind: 'group', g: gi }, true); } }
    }
    const gone = (h) => h.sel.kind === 'group' && TER.groupOff(TER.groups[h.sel.g]);
    const rank = (h) => (gone(h) ? 4 : vol.has(h.key) ? 0 : h.d > 0 ? 3 : h.pad ? 2 : 1);
    hits.sort((x, y) => rank(x) - rank(y) || (rank(x) === 0 ? vol.get(x.key) - vol.get(y.key) : rank(x) === 3 ? x.d - y.d : x.a - y.a));
    const out = hits.map((h) => h.sel); out.hitT = hits.length ? vol.get(hits[0].key) ?? 1e9 : 1e9; return out;
  }
  // What a click picks, best first: signs and things. A sign hidden behind a nearer thing comes after it.
  function clickList(pt, sx, sy) {
    const list = pickAll(pt, pickMode(), sx, sy), sg = signsOn() && signPick(sx, sy); if (!sg) return list;
    const P = sg.sg.mesh.position, t = camera.position.distanceTo(_v.set(P.x, P.y, P.z)), at = list.hitT < t - Math.max(2, sg.sg.w / 2 + 0.5) ? 1 : 0;
    list.splice(at, 0, sg); return list;
  }
  function pick(pt, mode) {
    let best = null, bd = 0.9, ba = 1e9;
    const consider = (q, sel) => { const d = distTo(q, pt.x, pt.z), a = qArea(q); if (d < bd - 1e-4 || (d <= bd + 1e-4 && d === 0 && a < ba)) { best = sel; bd = d; ba = a; } };
    if (mode === 'water') { for (const { q, src } of GR.waterPolys()) consider(q, src.q ? { kind: 'added', a: src } : { kind: 'col', m: src }); return best; }
    // 'obj+' / 'col+' = the Objects / Colliders tab with "Objects + colliders" on (diet, 2026-12-21): both kinds pickable
    const objs = mode === 'obj' || mode === 'obj+', withProps = objs || mode === 'col+', withAdded = mode !== 'obj';
    if (withProps) for (const p of props) consider(propShape(p), { kind: 'prop', p });
    if (withAdded) for (const a of TER.extraCols) if (!a.prop) consider(a.q, { kind: 'added', a });
    for (const m of TER.colModel) { if (m.del) continue; consider(TER.liveCanon(m), objs && m.grp ? { kind: 'group', g: m.grp } : { kind: 'col', m }); }
    // pads (lots, slabs, walks) only when nothing else is under the cursor, the smallest one first
    if (objs && !best) { let ba2 = 1e9; for (const gi of TER.pads) { const q = TER.padRect(gi); if (q && distTo(q, pt.x, pt.z) === 0 && TER.groups[gi].pad.area < ba2) { ba2 = TER.groups[gi].pad.area; best = { kind: 'group', g: gi }; } } }
    return best;
  }
  const pickMode = () => S.tab === 'objects' ? (S.both ? 'obj+' : 'obj') : S.tab === 'ground' ? 'water' : S.both ? 'col+' : 'col';
  const signsOn = () => S.tab === 'objects' || (S.tab === 'colliders' && S.both);
  function selAnchor() {
    const s = S.sel; if (!s) return null;
    if (s.kind === 'sign') return { x: s.sg.mesh.position.x, z: s.sg.mesh.position.z };
    if (s.kind === 'multi') { let x = 0, z = 0; for (const it of s.items) { S.sel = it; const a = selAnchor(); x += a.x; z += a.z; } S.sel = s; return { x: x / s.items.length, z: z / s.items.length }; }
    if (s.kind === 'node') return { x: NODES[s.i].x, z: NODES[s.i].z };
    if (s.kind === 'light') return { x: s.L.x, z: s.L.z };
    if (s.kind === 'edge') { const e = EDGES[s.k]; if (!e) return null; return { x: (NODES[e.a].x + NODES[e.b].x) / 2, z: (NODES[e.a].z + NODES[e.b].z) / 2 }; }
    if (s.kind === 'group') { const Q = TER.groups[s.g]; return { x: Q.anchor.x + Q.dx, z: Q.anchor.z + Q.dz }; }
    if (s.kind === 'col') { const q = TER.liveCanon(s.m); return { x: q.cx, z: q.cz }; }
    if (s.kind === 'added') return { x: s.a.q.cx, z: s.a.q.cz };
    if (s.kind === 'prop') return { x: s.p.x, z: s.p.z };
    return null;
  }
  function selName() {
    const s = S.sel; if (!s) return '';
    if (s.kind === 'multi') return `${s.items.length} things selected`;
    if (s.kind === 'sign') return `sign "${(s.sg.ov && s.sg.ov.t) ?? s.sg.text}"${s.sg.ov && s.sg.ov.hide ? ' (removed)' : ''}`;
    if (s.kind === 'node') return 'road point';
    if (s.kind === 'light') return addedLights.some((a) => a.L === s.L) ? 'your light' : 'light';
    if (s.kind === 'edge') { const e = EDGES[s.k]; return e ? (RD.etype(e) === 'hwy' ? 'highway' : RD.etype(e) + ' road') : ''; }
    if (s.kind === 'group') { const Q = TER.groups[s.g]; return `${Q.label}${Q.hide ? ' (removed)' : ''} · ${districtAt(Q.anchor.x, Q.anchor.z) || 'outskirts'}`; }
    if (s.kind === 'col') return `collider ${s.m.id}${s.m.ov ? ' (edited)' : ''}`;
    if (s.kind === 'added') return `added collider ${s.a.id}`;
    return `${propLabel(s.p.type)}`;
  }

  // ---------------- selection edits ----------------
  // picked together with the building or lot it rides on: moving that one already moves it
  const rides = (it, items) => it.kind === 'group' && !!TER.groups[it.g].parent && items.some((o) => o.kind === 'group' && o.g === TER.groups[it.g].parent);
  const riders = (items) => { const sel = new Set(items.filter((o) => o.kind === 'group').map((o) => o.g)); return (it) => it.kind === 'group' && !!TER.groups[it.g].parent && sel.has(TER.groups[it.g].parent); };
  function moveSel(dx, dz) {
    const s = S.sel; if (!s) return;
    if (s.kind === 'multi') { const rd = riders(s.items); TER.batch(() => { for (const it of s.items) { if (rd(it)) continue; S.sel = it; if (it.kind === 'light') { detachLight(it.L); it.L.x += dx; it.L.z += dz; syncLight(it.L); lightsChanged(); } else moveSel(dx, dz); } }); S.sel = s; dirtyOverlay(); return; }
    if (s.kind === 'sign') { const o = signOv(s.sg); o.dx = (o.dx || 0) + dx; o.dz = (o.dz || 0) + dz; syncSign(s.sg); }
    else if (s.kind === 'group') { const Q = TER.ownGroup(TER.groups[s.g]); if (Q.parent) { Q.odx = (Q.odx || 0) + dx; Q.odz = (Q.odz || 0) + dz; } else { Q.dx += dx; Q.dz += dz; } TER.applyGroups(); }
    else if (s.kind === 'col') { const q = TER.liveCanon(s.m); q.cx += dx; q.cz += dz; s.m.ov = TER.unxformCanon(q, TER.groups[s.m.grp]); TER.applyColliders(); }
    else if (s.kind === 'added') { s.a.q.cx += dx; s.a.q.cz += dz; TER.applyColliders(); }
    else if (s.kind === 'prop') { s.p.x += dx; s.p.z += dz; syncProp(s.p); TER.applyColliders(); }
    dirtyOverlay();
  }
  function rotSel(da) {
    const s = S.sel; if (!s) return;
    if (s.kind === 'multi') {   // the whole group turns around its middle, each thing turns with it
      const c = selAnchor(), co = Math.cos(da), si = Math.sin(da);
      const rd = riders(s.items);
      TER.batch(() => { for (const it of s.items) {
        if (rd(it)) continue;
        S.sel = it; const a = selAnchor(), ox = a.x - c.x, oz = a.z - c.z, nx = ox * co + oz * si, nz = -ox * si + oz * co;
        if (it.kind === 'light') { detachLight(it.L); it.L.x = c.x + nx; it.L.z = c.z + nz; syncLight(it.L); lightsChanged(); }
        else { moveSel(c.x + nx - a.x, c.z + nz - a.z); rotSel(da); }
      } });
      S.sel = s; dirtyOverlay(); return;
    }
    if (s.kind === 'sign') { const o = signOv(s.sg); o.r = (o.r || 0) + da; syncSign(s.sg); }
    else if (s.kind === 'group') { if (!TER.ownGroup(TER.groups[s.g]).parent) TER.groups[s.g].r += da; TER.applyGroups(); }   // painted marks turn with their pad
    else if (s.kind === 'col') { const q = TER.liveCanon(s.m); if (q.kind !== 'circle') q.rot = (q.rot || 0) + da; s.m.ov = TER.unxformCanon(q, TER.groups[s.m.grp]); TER.applyColliders(); }
    else if (s.kind === 'added') { if (s.a.q.kind !== 'circle') s.a.q.rot = (s.a.q.rot || 0) + da; TER.applyColliders(); }
    else if (s.kind === 'prop') { s.p.r += da; syncProp(s.p); TER.applyColliders(); }
    dirtyOverlay();
  }
  function deleteSel() {
    if (S.tab === 'build' && S.bp && S.part >= 0) { delPart(); return; }
    const s = S.sel; if (!s) return;
    pushUndo();
    if (s.kind === 'multi') {
      for (const it of s.items) {
        if (it.kind === 'light') removeLight(it.L);
        else if (it.kind === 'group') TER.groups[it.g].hide = true;
        else if (it.kind === 'sign') { signOv(it.sg).hide = 1; syncSign(it.sg); }
        else if (it.kind === 'col') it.m.del = true;
        else if (it.kind === 'added') { const i = TER.extraCols.indexOf(it.a); if (i >= 0) TER.extraCols.splice(i, 1); }
        else if (it.kind === 'prop' && props.includes(it.p)) removeProp(it.p);
      }
      TER.applyGroups(); TER.applyColliders(); S.sel = null; markDirty('e'); dirtyOverlay(); renderPanel(); return;
    }
    if (s.kind === 'light') { removeLight(s.L); S.sel = null; markDirty('e'); dirtyOverlay(); renderPanel(); return; }
    if (s.kind === 'sign') { const o = signOv(s.sg); if (o.hide) delete o.hide; else o.hide = 1; syncSign(s.sg); markDirty('e'); dirtyOverlay(); renderPanel(); return; }
    if (s.kind === 'group') { TER.groups[s.g].hide = !TER.groups[s.g].hide; TER.applyGroups(); }
    else if (s.kind === 'col') { s.m.del = true; TER.applyColliders(); S.sel = null; }
    else if (s.kind === 'added') { TER.extraCols.splice(TER.extraCols.indexOf(s.a), 1); TER.applyColliders(); S.sel = null; }
    else if (s.kind === 'prop') { removeProp(s.p); TER.applyColliders(); S.sel = null; }
    markDirty('e'); dirtyOverlay(); renderPanel();
  }
  // ---------------- copy / paste / duplicate, snapping, nudging (2026-12-19) ----------------
  let clip = null;   // { type, r, s, t }
  const selProps = () => { const s = S.sel; return !s ? [] : s.kind === 'prop' ? [s.p] : s.kind === 'multi' ? s.items.filter((i) => i.kind === 'prop').map((i) => i.p) : []; };
  // Recolour painted lines: line props change colour; a line painted on the map (part of the lot's mesh) is hidden and
  // painted again as an editable line of the same size in the new colour.
  function recolourLines(c) {
    pushUndo(); const out = [];
    for (const it of selItems()) {
      if (it.kind === 'prop' && (it.p.type === 'stalls' || it.p.type === 'pline')) { it.p.fg = c; rebuildPropMesh(it.p); out.push(it); }
      else if (it.kind === 'group' && TER.groups[it.g].line) {
        const Q = TER.groups[it.g], q = groupBox(it.g).q, long = q.w >= q.d;
        Q.hide = true;
        const p = placeProp({ id: nid(), type: 'pline', x: q.cx, z: q.cz, r: long ? q.rot : q.rot + Math.PI / 2, s: 1, w: +(long ? q.w : q.d).toFixed(3), d: +(long ? q.d : q.w).toFixed(3), fg: c });
        out.push({ kind: 'prop', p });
      } else out.push(it);
    }
    TER.applyGroups(); setItems(out); markDirty('e'); dirtyOverlay(); renderPanel();
  }
  // Copy / Cut / Paste (diet, 2026-12-21: "I need a copy, cut, paste function"): works on anything selectable.
  // Props and colliders are copied as they are; a map pad is copied as a ground patch of the same paving and size, a map
  // sign as a sign board with the same text. Buildings (and, on Cut, pads and signs) can't be duplicated: Cut hides them
  // and Paste puts that same building down at the new spot.
  const propItem = (p) => ({ kind: 'prop', type: p.type, r: p.r, s: p.s || 1, ...(p.t ? { t: p.t } : {}), extra: { ...surfOf(p), ...(p.sx ? { sx: p.sx } : {}), ...(p.sz ? { sz: p.sz } : {}) } });
  function clipItem(it, cut) {
    if (it.kind === 'prop') return propItem(it.p);
    if (it.kind === 'added') return { kind: 'col', q: JSON.parse(JSON.stringify(it.a.q)) };
    if (it.kind === 'col') return { kind: 'col', q: JSON.parse(JSON.stringify(TER.liveCanon(it.m))) };
    if (cut && (it.kind === 'group' || it.kind === 'sign')) return { kind: 'move', sel: it };
    if (it.kind === 'group' && TER.groups[it.g].pad) {
      const Q = TER.groups[it.g], q = groupBox(it.g).q;
      return { kind: 'prop', type: 'patch', r: q.rot || 0, s: 1, extra: { k: Q.id.split(':')[1], c: Q.tint, w: +q.w.toFixed(2), d: +q.d.toFixed(2) } };
    }
    if (it.kind === 'sign') { const sg = it.sg, o = sg.ov || {}; return { kind: 'prop', type: 'wallsign', t: o.t ?? sg.text, r: sg.mesh.rotation.y + (o.r || 0), s: o.s || 1, extra: { w: +(sg.w || 2.4).toFixed(2), d: +(sg.h || 0.6).toFixed(2), y: +sg.mesh.position.y.toFixed(2), bg: o.bg || sg.bg, fg: o.fg || sg.fg } }; }
    return null;   // a building on Copy, a light
  }
  function copySel(cut = false) {
    const sels = selItems(); if (!sels.length) return false;
    const out = [], skipped = [];
    for (const it of sels) { S.sel = it; const a = selAnchor(), c = clipItem(it, cut); if (c && a) out.push({ ...c, x: a.x, z: a.z }); else skipped.push(it); }
    S.sel = sels.length === 1 ? sels[0] : { kind: 'multi', items: sels };
    if (!out.length) { toast && toast(sels.some((i) => i.kind === 'group') ? "Things built into the map can't be copied, only cut and pasted (moved)" : 'Nothing here can be copied'); return false; }
    const cx = out.reduce((a, c) => a + c.x, 0) / out.length, cz = out.reduce((a, c) => a + c.z, 0) / out.length;
    for (const c of out) { c.ox = c.x - cx; c.oz = c.z - cz; delete c.x; delete c.z; }
    clip = { type: out[0].type || (out[0].kind === 'col' ? 'collider' : 'building'), items: out };
    if (cut) {   // take the cut things away: deleted, or hidden until pasted
      pushUndo();
      for (const it of sels) {
        if (skipped.includes(it)) continue;
        if (it.kind === 'prop' && props.includes(it.p)) removeProp(it.p);
        else if (it.kind === 'added') { const i = TER.extraCols.indexOf(it.a); if (i >= 0) TER.extraCols.splice(i, 1); }
        else if (it.kind === 'col') it.m.del = true;
        else if (it.kind === 'group') TER.groups[it.g].hide = true;
        else if (it.kind === 'sign') { signOv(it.sg).hide = 1; syncSign(it.sg); }
      }
      TER.applyGroups(); S.sel = null; markDirty('e'); dirtyOverlay();
    }
    const what = out.length > 1 ? `${out.length} things` : clipLabel();
    toast && toast((cut ? 'Cut ' : 'Copied ') + what + (skipped.length ? ` (${skipped.length} can't be copied, only cut and pasted)` : '') + '. Ctrl+V pastes at the cursor');
    renderPanel(); return true;
  }
  const clipLabel = () => !clip ? '' : clip.items.length > 1 ? `${clip.items.length} things` : clip.items[0].kind === 'col' ? 'collider' : clip.items[0].kind === 'move' ? (clip.items[0].sel.kind === 'sign' ? 'sign' : TER.groups[clip.items[0].sel.g].label) : propLabel(clip.items[0].type);
  function addGroupAt(items, x, z) {
    pushUndo(); const made = [], sel = [];
    for (const it of items) {
      const tx = x + it.ox, tz = z + it.oz;
      if (it.kind === 'col') { const a = { id: 'add' + nid(), q: { ...JSON.parse(JSON.stringify(it.q)), cx: tx, cz: tz } }; TER.extraCols.push(a); sel.push({ kind: 'added', a }); continue; }
      if (it.kind === 'move') {
        const m = it.sel;
        if (m.kind === 'group') {
          const Q = TER.groups[m.g]; Q.hide = false;
          if (!rides(m, items.filter((i) => i.kind === 'move').map((i) => i.sel))) {
            TER.ownGroup(Q); const mx = tx - (Q.anchor.x + Q.dx), mz = tz - (Q.anchor.z + Q.dz);
            if (Q.parent) { Q.odx = (Q.odx || 0) + mx; Q.odz = (Q.odz || 0) + mz; } else { Q.dx += mx; Q.dz += mz; }
          }
        }
        else { const o = signOv(m.sg); delete o.hide; syncSign(m.sg); const P = m.sg.mesh.position; o.dx = (o.dx || 0) + tx - P.x; o.dz = (o.dz || 0) + tz - P.z; syncSign(m.sg); }
        it.used = true; sel.push(m); continue;
      }
      const p = placeProp({ id: nid(), type: it.type, x: tx, z: tz, r: it.r, s: it.s || 1, ...(it.t ? { t: it.t } : {}), ...(it.extra || {}) }); made.push(p); sel.push({ kind: 'prop', p });
    }
    if (clip && clip.items === items && items.some((i) => i.used)) { clip.items = items.filter((i) => !i.used); if (!clip.items.length) clip = null; }   // a cut building goes down once
    if (made.length === 1 && sel.length === 1) snapProp(made[0], made[0].x, made[0].z);
    else if (S.snap) { const dx = Math.round(x / S.snap) * S.snap - x, dz = Math.round(z / S.snap) * S.snap - z; for (const p of made) { p.x += dx; p.z += dz; syncProp(p); } }
    TER.applyGroups(); TER.applyColliders(); S.sel = sel.length === 1 ? sel[0] : sel.length ? { kind: 'multi', items: sel } : null;
    markDirty('e'); dirtyOverlay(); renderPanel();
  }
  function addPropAt(src, x, z) {
    pushUndo();
    const p = placeProp({ id: nid(), type: src.type, x, z, r: src.r, s: src.s || 1, ...(src.t ? { t: src.t } : {}), ...propItem(src).extra });
    snapProp(p, x, z); TER.applyColliders(); S.sel = { kind: 'prop', p }; markDirty('e'); dirtyOverlay(); renderPanel(); return p;
  }
  function pasteAt(pt) { if (!clip) { toast && toast('Nothing copied yet'); return; } if (S.tab !== 'objects') setTab('objects'); S.tool = 'select'; addGroupAt(clip.items, pt.x, pt.z); }
  function duplicateSel() {
    const ps = selProps(); if (!ps.length) { toast && toast('Pick a prop or build to duplicate'); return; }
    if (ps.length > 1) {   // a group: the copy goes beside it, to the camera's right
      const xs = ps.map((p) => p.x), zs = ps.map((p) => p.z), cx = xs.reduce((a, b) => a + b) / ps.length, cz = zs.reduce((a, b) => a + b) / ps.length;
      const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = fz, rz = -fx, span = Math.max(...ps.map((p) => (p.x - cx) * rx + (p.z - cz) * rz)) - Math.min(...ps.map((p) => (p.x - cx) * rx + (p.z - cz) * rz)) + 2;
      addGroupAt(ps.map((p) => ({ ...propItem(p), ox: p.x - cx, oz: p.z - cz })), cx + rx * span, cz + rz * span); return;
    }
    const p = ps[0], step = p.type === 'sidewalk' ? (+p.w || PROPS.sidewalk.surf.w) * (p.s || 1) : Math.max(S.snap || 0, 1.5 * (p.s || 1));   // one step to the prop's right, so a row grows by repeating Ctrl+D
    let sg = 1;
    if (p.type === 'sidewalk' && props.some((o) => o !== p && o.type === 'sidewalk' && Math.hypot(o.x - (p.x + Math.cos(p.r) * step), o.z - (p.z - Math.sin(p.r) * step)) < 0.5)) sg = -1;   // that end is taken: grow the other way
    addPropAt(p, p.x + Math.cos(p.r) * step * sg, p.z - Math.sin(p.r) * step * sg);
  }
  const SNAPS = [0, 0.5, 1, 2];
  function cycleSnap() { S.snap = SNAPS[(SNAPS.indexOf(S.snap) + 1) % SNAPS.length]; toast && toast(S.snap ? `Snap to a ${S.snap} m grid` : 'Grid snap off'); renderPanel(); }
  // Put a prop where it was dragged / placed: on the grid, or lined up along the nearest road's edge facing the road.
  function snapProp(p, x, z) {
    let nx = x, nz = z;
    const walk = p.type === 'sidewalk';   // sidewalk pieces always snap: onto the road edge, then end to end with other pieces
    if ((S.snapRoad || walk) && EDGES.length) {
      const nr = RD.nearestRoad(x, z), e = nr && EDGES[nr.k];
      if (e && nr.d < e.w / 2 + (walk ? 8 : 10)) {
        const d = colDef(p.type), s = p.s || 1, half = walk ? (+p.d || PROPS.sidewalk.surf.d) / 2 * s : d ? (d.kind === 'circle' ? d.r : d.d / 2) * s : 0.4;
        let ux = x - nr.x, uz = z - nr.z, L = Math.hypot(ux, uz);
        if (L < 1e-3) { const A = NODES[e.a], B = NODES[e.b]; ux = -(B.z - A.z); uz = B.x - A.x; L = Math.hypot(ux, uz) || 1; }
        ux /= L; uz /= L;
        const off = e.w / 2 + (walk ? 0 : S.roadGap) + half;
        nx = nr.x + ux * off; nz = nr.z + uz * off; p.r = Math.atan2(-ux, -uz);
      }
    } else if (S.snap) { nx = Math.round(x / S.snap) * S.snap; nz = Math.round(z / S.snap) * S.snap; }
    if (walk) {   // end to end: line up with a neighbouring piece facing the same way and close the gap
      const ax = Math.cos(p.r), az = -Math.sin(p.r), wp = (+p.w || PROPS.sidewalk.surf.w) * (p.s || 1);
      let best = null, bg = 1.6;
      for (const q of props) {
        if (q === p || q.type !== 'sidewalk' || Math.abs(Math.atan2(Math.sin(q.r - p.r), Math.cos(q.r - p.r))) > 0.15) continue;
        const dx = nx - q.x, dz = nz - q.z, t = dx * ax + dz * az, n = -dx * az + dz * ax, wq = (+q.w || PROPS.sidewalk.surf.w) * (q.s || 1);
        if (Math.abs(n) >= 1) continue;
        for (const sg of [-1, 1]) {   // either end of q, unless another piece already sits there
          const tt = sg * (wp + wq) / 2, gap = Math.abs(t - tt), cx = q.x + ax * tt, cz = q.z + az * tt;
          if (gap < bg && !props.some((o) => o !== p && o !== q && o.type === 'sidewalk' && Math.hypot(o.x - cx, o.z - cz) < 0.5)) { bg = gap; best = { q, t: tt }; }
        }
      }
      if (best) { p.r = best.q.r; nx = best.q.x + Math.cos(p.r) * best.t; nz = best.q.z - Math.sin(p.r) * best.t; }
    }
    p.x = nx; p.z = nz; syncProp(p);
  }
  const nudgeable = () => !!S.sel && ['prop', 'group', 'col', 'added', 'light', 'multi', 'sign'].includes(S.sel.kind) && ['objects', 'colliders', 'lights'].includes(S.tab);
  let nudgeT = 0;
  function nudge(k, big) {
    const st = big ? 1 : S.snap || 0.1, fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);   // relative to the camera: up = away
    const [ax, az] = { arrowup: [-fx, -fz], arrowdown: [fx, fz], arrowleft: [-fz, fx], arrowright: [fz, -fx] }[k];
    // snap the move to the closest world axis so a grid stays a grid
    const [dx, dz] = Math.abs(ax) > Math.abs(az) ? [Math.sign(ax) * st, 0] : [0, Math.sign(az) * st];
    const now = performance.now(); if (now - nudgeT > 700) pushUndo(); nudgeT = now;
    if (S.sel.kind === 'light') { const L = S.sel.L; detachLight(L); L.x += dx; L.z += dz; syncLight(L); lightsChanged(); }
    else moveSel(dx, dz);
    markDirty('e'); dirtyOverlay(); renderPanel();
  }
  // ---------------- road editing ----------------
  let roadT = 0;
  const live = (i) => NODES[i] && !NODES[i].dead;
  const deg = (i) => EDGES.filter((e) => e.a === i || e.b === i).length;
  function roadsLive() { const now = performance.now(); if (now - roadT > 70) { roadT = now; RD.relink(); RD.rebuildRoads(); dirtyOverlay(); } }
  function roadsDone() { RD.changed(); markDirty('e'); dirtyOverlay(); }
  function addNode(x, z) { NODES.push({ x, z, name: 'n' + nid() }); return NODES.length - 1; }
  function splitEdge(k, x, z) {
    const e = EDGES[k], i = addNode(x, z);
    EDGES.push({ ...e, a: i, b: e.b }); e.b = i; return i;
  }
  function connect(a, b) {
    if (a === b || EDGES.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))) return;
    const t = S.roadType; EDGES.push({ a, b, w: S.roadW, t, dirt: t === 'dirt', nt: RD.isPath(t), ...(S.roadSw && !RD.isPath(t) ? { sw: true } : {}) });
  }
  function nodeNear(pt, sx, sy) {
    // a road point under the finger (screen space), else within a few metres
    let best = -1, bd = coarse ? 30 : 18;
    const r = canvas.getBoundingClientRect();
    NODES.forEach((n, i) => {
      if (!live(i)) return;
      _v.set(n.x, TER.heightAt(n.x, n.z) + 0.4, n.z).project(camera); if (_v.z > 1) return;
      const d = Math.hypot(r.left + (_v.x * 0.5 + 0.5) * r.width - sx, r.top + (-_v.y * 0.5 + 0.5) * r.height - sy);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function deleteEdge(k) { pushUndo(); EDGES.splice(k, 1); S.sel = null; roadsDone(); renderPanel(); }
  function deleteNode(i) {
    pushUndo();
    const inc = EDGES.filter((e) => e.a === i || e.b === i);
    if (inc.length === 2 && !NODES[i].bulb) {   // a bend: keep the road, drop the point
      const o = inc.map((e) => (e.a === i ? e.b : e.a));
      const keep = inc[0]; keep.a = o[0]; keep.b = o[1]; EDGES.splice(EDGES.indexOf(inc[1]), 1);
    } else for (const e of inc) EDGES.splice(EDGES.indexOf(e), 1);
    NODES[i].dead = true; NODES[i].x = 1e5 + i * 10; NODES[i].z = 1e5;
    S.sel = null; roadsDone(); renderPanel();
  }
  // ---------- road drawing like a city builder (diet, 2026-12-19: "remove, add, and edit roads with some kind of snap/draw
  // ability similar to that of cities skylines") ----------
  // Straight: click to start, each click lays a straight piece. Curve: start, a bend point, then the end. Freeform: start,
  // then the end; the road leaves the start along the road it grows from. Snapping (toggle): onto road points and roads
  // (the road gets split into a junction), angles in 15° steps from the road you grow from, lengths in 2 m steps, a 2 m grid
  // for the first point. New roads that cross old ones make junctions there. Upgrade: click a road to give it the chosen
  // type and width. Bulldoze: click a road or a road point to remove it.
  const D15 = Math.PI / 12;
  function anchorTan(i) {
    if (S.roadTan) return S.roadTan;
    const inc = EDGES.filter((e) => e.a === i || e.b === i); if (inc.length !== 1) return null;
    const o = NODES[inc[0].a === i ? inc[0].b : inc[0].a], n = NODES[i], L = Math.hypot(n.x - o.x, n.z - o.z) || 1;
    return { x: (n.x - o.x) / L, z: (n.z - o.z) / L };
  }
  /** The cursor after snapping: { x, z, node?, road?, info } */
  function snapRoadPt(pt, sx, sy) {
    const i = nodeNear(pt, sx, sy);
    if (i >= 0 && i !== S.roadLast) return { x: NODES[i].x, z: NODES[i].z, node: i, info: 'join' };
    const nr = RD.nearestRoad(pt.x, pt.z);
    if (nr && nr.d < EDGES[nr.k].w / 2 + 0.5 && nr.t > 0.03 && nr.t < 0.97 && !(S.roadLast >= 0 && (EDGES[nr.k].a === S.roadLast || EDGES[nr.k].b === S.roadLast))) return { x: nr.x, z: nr.z, road: nr.k, info: 'junction' };
    const A = S.roadLast >= 0 ? NODES[S.roadLast] : null;
    if (!S.roadSnap) return { x: pt.x, z: pt.z };
    if (!A) return { x: Math.round(pt.x / 2) * 2, z: Math.round(pt.z / 2) * 2 };
    if (S.roadMode === 'curve' && !S.curveCtl) {   // the bend point: hold the line of the road we grow from when close to it
      const t = anchorTan(S.roadLast), dx = pt.x - A.x, dz = pt.z - A.z, L = Math.hypot(dx, dz);
      if (t && L > 0.5 && (dx * t.x + dz * t.z) / L > Math.cos(D15 * 2)) { const l = Math.round(L / 2) * 2; return { x: A.x + t.x * l, z: A.z + t.z * l, info: 'straight on' }; }
    }
    const t = anchorTan(S.roadLast), base = t ? Math.atan2(t.z, t.x) : 0;
    const dx = pt.x - A.x, dz = pt.z - A.z, L = Math.max(2, Math.round(Math.hypot(dx, dz) / 2) * 2);
    let ang = Math.atan2(dz, dx);
    const k = Math.round((ang - base) / D15), sa = base + k * D15;
    let diff = Math.atan2(Math.sin(ang - sa), Math.cos(ang - sa));
    if (Math.abs(diff) < D15 / 3) ang = sa;
    return { x: A.x + Math.cos(ang) * L, z: A.z + Math.sin(ang) * L };
  }
  /** Centre line of the road that a click at q would lay (anchor first). */
  function roadPlan(q) {
    const A = NODES[S.roadLast]; if (!A || !q) return null;
    let C = null;
    if (S.roadMode === 'curve' && S.curveCtl) C = S.curveCtl;
    else if (S.roadMode === 'free') { const t = anchorTan(S.roadLast); if (t) { const L = Math.hypot(q.x - A.x, q.z - A.z) / 2; C = { x: A.x + t.x * L, z: A.z + t.z * L }; } }
    if (S.roadMode === 'curve' && !S.curveCtl) return [{ x: A.x, z: A.z }, q];   // still picking the bend point
    if (!C) return [{ x: A.x, z: A.z }, q];
    const len = Math.hypot(C.x - A.x, C.z - A.z) + Math.hypot(q.x - C.x, q.z - C.z), n = Math.max(2, Math.min(24, Math.ceil(len / 9))), out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; out.push({ x: a * A.x + b * C.x + c * q.x, z: a * A.z + b * C.z + c * q.z }); }
    return out;
  }
  const segX = (ax, az, bx, bz, cx, cz, dx, dz) => {
    const r1x = bx - ax, r1z = bz - az, r2x = dx - cx, r2z = dz - cz, den = r1x * r2z - r1z * r2x; if (Math.abs(den) < 1e-9) return null;
    const t = ((cx - ax) * r2z - (cz - az) * r2x) / den, u = ((cx - ax) * r1z - (cz - az) * r1x) / den;
    return t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99 ? { t, x: ax + r1x * t, z: az + r1z * t } : null;
  };
  /** Road from node a to node b; where it crosses an old road both are split into a junction. */
  function layEdge(a, b, guard = 0) {
    const A = NODES[a], B = NODES[b]; let best = null;
    EDGES.forEach((e, k) => {
      if (e.a === a || e.b === a || e.a === b || e.b === b) return;
      const P = NODES[e.a], Q = NODES[e.b], x = segX(A.x, A.z, B.x, B.z, P.x, P.z, Q.x, Q.z);
      if (x && (!best || x.t < best.t)) best = { ...x, k };
    });
    if (best && guard < 30) { const i = splitEdge(best.k, best.x, best.z); connect(a, i); layEdge(i, b, guard + 1); return; }
    connect(a, b);
  }
  function placeRoadPt(q) { return q.node !== undefined ? q.node : q.road !== undefined ? splitEdge(q.road, q.x, q.z) : addNode(q.x, q.z); }
  function roadClick(pt, sx, sy) {
    const q = snapRoadPt(pt, sx, sy);
    if (S.roadLast >= 0 && nodeNear(pt, sx, sy) === S.roadLast && !S.curveCtl) { finishRoad(); return; }   // click the white point again: stop
    pushUndo();
    if (S.roadLast < 0) { S.roadLast = placeRoadPt(q); S.roadTan = null; S.curveCtl = null; S.sel = { kind: 'node', i: S.roadLast }; roadsDone(); renderPanel(); return; }
    if (S.roadMode === 'curve' && !S.curveCtl) { undo.pop(); S.curveCtl = { x: q.x, z: q.z }; dirtyOverlay(); renderPanel(); return; }
    const plan = roadPlan(q); if (!plan) return;
    let prev = S.roadLast;
    for (let i = 1; i < plan.length - 1; i++) { const n = addNode(plan[i].x, plan[i].z); layEdge(prev, n); prev = n; }
    const end = placeRoadPt(q); layEdge(prev, end);
    const p0 = plan[plan.length - 2], p1 = plan[plan.length - 1], L = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
    S.roadTan = { x: (p1.x - p0.x) / L, z: (p1.z - p0.z) / L }; S.curveCtl = null;
    // joined an old road or point: the road is done, like a city builder; otherwise keep going from the end
    if (q.node !== undefined || q.road !== undefined) { S.roadLast = -1; S.roadTan = null; S.sel = null; } else { S.roadLast = end; S.sel = { kind: 'node', i: end }; }
    roadsDone(); renderPanel();
  }
  function bulldoze(pt, sx, sy) {
    const i = nodeNear(pt, sx, sy);
    const kill = (n) => { if (live(n) && !deg(n)) { NODES[n].dead = true; NODES[n].x = 1e5 + n * 10; NODES[n].z = 1e5; } };
    if (i >= 0 && deg(i)) {
      pushUndo(); const ends = []; for (let k = EDGES.length - 1; k >= 0; k--) { const e = EDGES[k]; if (e.a === i || e.b === i) { ends.push(e.a === i ? e.b : e.a); EDGES.splice(k, 1); } }
      kill(i); ends.forEach(kill); S.sel = null; roadsDone(); renderPanel(); return;
    }
    const nr = RD.nearestRoad(pt.x, pt.z);
    if (nr && nr.d < EDGES[nr.k].w / 2 + 1) { pushUndo(); const e = EDGES[nr.k]; EDGES.splice(nr.k, 1); kill(e.a); kill(e.b); S.sel = null; roadsDone(); renderPanel(); }
  }
  function upgradeRoad(pt) {
    const nr = RD.nearestRoad(pt.x, pt.z); if (!nr || nr.d > EDGES[nr.k].w / 2 + 1) return;
    pushUndo(); const e = EDGES[nr.k], t = S.roadType; RD.setType(e, t); e.w = S.roadW; if (S.roadSw && !RD.isPath(t)) e.sw = true; else delete e.sw; e.nt = RD.isPath(t) ? true : e.nt && !RD.isPath(RD.etype(e));
    roadsDone(); renderPanel();
  }
  function finishRoad() {
    S.curveCtl = null; S.roadTan = null;
    const i = S.roadLast; S.roadLast = -1;
    if (i >= 0 && live(i) && !deg(i)) { NODES[i].dead = true; NODES[i].x = 1e5 + i * 10; NODES[i].z = 1e5; S.sel = null; }
    roadsDone(); renderPanel();
  }
  function finishDraw() {
    const pts = S.drawPts; S.drawPts = null;
    if (!pts || pts.length < 3) { renderPanel(); return; }
    pushUndo();
    const water = S.tab === 'ground', a = { id: 'add' + nid(), q: TER.polyFromWorld(pts, water ? 99 : 3) };
    if (water) a.q.water = true;
    TER.extraCols.push(a); TER.applyColliders();
    S.sel = { kind: 'added', a }; S.tool = water ? 'water' : 'select'; S.vtx = -1;
    markDirty('e'); dirtyOverlay(); renderPanel();
  }
  function removeVertex() {
    const s = S.sel; if (!s || (s.kind !== 'col' && s.kind !== 'added')) return;
    const q = s.kind === 'col' ? TER.liveCanon(s.m) : s.a.q;
    if (q.kind !== 'poly' || q.pts.length <= 3 || !(S.vtx >= 0 && S.vtx < q.pts.length)) return;
    pushUndo();
    q.pts = q.pts.filter((_, i) => i !== S.vtx); S.vtx = Math.min(S.vtx, q.pts.length - 1);
    if (s.kind === 'col') s.m.ov = TER.unxformCanon(q, TER.groups[s.m.grp]);
    TER.applyColliders(); markDirty('e'); dirtyOverlay(); renderPanel();
  }
  function resetSel() {
    const s = S.sel; if (!s) return;
    pushUndo();
    if (s.kind === 'sign') { s.sg.ov = null; syncSign(s.sg); }
    else if (s.kind === 'group') { Object.assign(TER.groups[s.g], TER.groups[s.g].par0 ? { parent: TER.groups[s.g].par0 } : {}, { dx: 0, dz: 0, r: 0, s: 1, sx: 1, sz: 1, sa: 0, hide: false, odx: 0, odz: 0 }); for (const i of TER.groups[s.g].cols) { TER.colModel[i].ov = null; TER.colModel[i].del = false; } TER.applyGroups(); }
    else if (s.kind === 'col') { s.m.ov = null; TER.applyColliders(); }
    markDirty('e'); dirtyOverlay(); renderPanel();
  }
  function levelUnderSel() {
    const s = S.sel; if (!s) return;
    let shapes = [];
    if (s.kind === 'group') shapes = TER.groupShapes(s.g);
    else if (s.kind === 'col') shapes = [TER.liveCanon(s.m)];
    else if (s.kind === 'added') shapes = [s.a.q];
    else if (s.kind === 'prop') shapes = [propShape(s.p)];
    const a = selAnchor(), t = TER.heightAt(a.x, a.z), F = 5;
    pushUndo();
    const { TN, TCELL, TX0, TZ0 } = TER;
    for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
      const x = TX0 + i * TCELL, z = TZ0 + j * TCELL;
      if (Math.abs(x - a.x) > 60 || Math.abs(z - a.z) > 60) continue;
      let d = 1e9; for (const q of shapes) d = Math.min(d, distTo(q, x, z));
      if (d > F + 1) continue;
      const w = d <= 1 ? 1 : 1 - (d - 1) / F, k = j * TN + i, wk = w * w * (3 - 2 * w);
      TER.delta[k] += (t - TER.H[k]) * wk;
    }
    TER.recompute(); markDirty('t');
  }

  // ---------------- builder ----------------
  let bpInst = null;   // the placed copy you are editing in the world
  function reattachBpInst() { if (!S.bp) { bpInst = null; return; } if (!bpInst || !props.includes(bpInst) || bpInst.type !== 'bp:' + S.bp) bpInst = props.find((p) => p.type === 'bp:' + S.bp) || null; }
  function newBp() {
    pushUndo();
    const id = nid(), n = Object.keys(bps).length + 1;
    bps[id] = { name: `My build ${n}`, solid: true, parts: [{ sh: 'box', key: 'plain', col: 0xc8c0b0, x: 0, y: 0, z: 0, w: 3, h: 2.5, d: 3, ry: 0 }] };
    const pl = placeProp({ id: nid(), type: 'bp:' + id, x: cam.x, z: cam.z, r: 0, s: 1 }); TER.applyColliders();
    S.bp = id; S.part = 0; bpInst = pl; markDirty('e'); dirtyOverlay(); renderPanel();
  }
  function editBp(id, inst) {
    S.bp = id; S.part = bps[id].parts.length ? 0 : -1; bpInst = inst || props.find((p) => p.type === 'bp:' + id) || null;
    if (!bpInst) { bpInst = placeProp({ id: nid(), type: 'bp:' + id, x: cam.x, z: cam.z, r: 0, s: 1 }); TER.applyColliders(); markDirty('e'); }
    cam.x = bpInst.x; cam.z = bpInst.z; cam.dist = Math.min(cam.dist, 25);
    S.tab = 'build'; S.tool = 'build'; S.sel = null; if (!S.editing) setEditing(true);
    dirtyOverlay(); renderPanel();
  }
  function addPart(sh) {
    const bp = bps[S.bp]; if (!bp) return;
    pushUndo();
    const top = bp.parts.reduce((m, p) => Math.max(m, p.y + p.h), 0);
    const pt = sh === 'roof' ? { sh, key: 'shingle', col: 0x6a5048, x: 0, y: top, z: 0, w: 3.4, h: 1.2, d: 3.4, ry: 0 }
      : sh === 'slab' ? { sh, key: 'sidewalk', col: 0xd8d4cc, x: 0, y: 0, z: 0, w: 4, h: 0.1, d: 4, ry: 0 }
        : { sh, key: 'plain', col: 0xc8c0b0, x: 0, y: top, z: 0, w: 1.5, h: 1.5, d: 1.5, ry: 0 };
    bp.parts.push(pt); S.part = bp.parts.length - 1; refreshBp(S.bp); markDirty('e'); renderPanel();
  }
  function dupPart() { const bp = bps[S.bp]; if (!bp || S.part < 0) return; pushUndo(); const c = { ...bp.parts[S.part], x: bp.parts[S.part].x + 0.5, z: bp.parts[S.part].z + 0.5 }; bp.parts.push(c); S.part = bp.parts.length - 1; refreshBp(S.bp); markDirty('e'); renderPanel(); }
  function delPart() { const bp = bps[S.bp]; if (!bp || S.part < 0) return; pushUndo(); bp.parts.splice(S.part, 1); S.part = Math.min(S.part, bp.parts.length - 1); refreshBp(S.bp); markDirty('e'); renderPanel(); }
  function deleteBp(id) {
    const n = props.filter((p) => p.type === 'bp:' + id).length;
    if (!confirm(`Delete "${bps[id].name}"${n ? ` and its ${n} placed cop${n === 1 ? 'y' : 'ies'}` : ''}?`)) return;
    pushUndo();
    for (const p of props.slice()) if (p.type === 'bp:' + id) removeProp(p);
    delete bps[id]; if (S.bp === id) { S.bp = null; S.part = -1; bpInst = null; }
    TER.applyColliders(); markDirty('e'); dirtyOverlay(); renderPanel();
  }
  // part <-> world (through the copy's position / turn / size)
  function toWorld(lx, lz, I = bpInst) { const s = I.s || 1, c = Math.cos(I.r), sn = Math.sin(I.r); lx *= s; lz *= s; return [I.x + lx * c + lz * sn, I.z - lx * sn + lz * c]; }
  function toLocal(x, z, I = bpInst) { const s = I.s || 1, c = Math.cos(I.r), sn = Math.sin(I.r), dx = x - I.x, dz = z - I.z; return [(dx * c - dz * sn) / s, (dx * sn + dz * c) / s]; }
  function partWorld(pt) {
    const s = bpInst.s || 1, [cx, cz] = toWorld(pt.x, pt.z);
    return { kind: 'box', cx, cz, w: pt.w * s, d: pt.d * s, h: pt.h * s, rot: (pt.ry || 0) + bpInst.r, y0: TER.heightAt(bpInst.x, bpInst.z) + pt.y * s };
  }
  function pickPart(cx, cy) {
    if (!bpInst) return -1;
    const m = bpInst.mesh, y = m.position.y; m.position.y = TER.heightAt(bpInst.x, bpInst.z); m.updateMatrixWorld(true);
    setRay(cx, cy); const hit = ray.intersectObject(m, true)[0];
    m.position.y = y; m.updateMatrixWorld(true);
    return hit && hit.object.userData.part !== undefined ? hit.object.userData.part : -1;
  }

  // ---------------- drag handles ----------------
  // Each handle: { x, y, z (world), c (colour), drag(ev) } where ev = { pt (ground point), dy (screen px up since start), k (metres per px) }
  let handles = [];
  const hMeshes = [];
  const hGeo = new THREE.BoxGeometry(1, 1, 1), hRot = new THREE.SphereGeometry(0.62, 10, 6);
  function hMesh(i, rotH) {
    let m = hMeshes[i];
    if (!m) { m = new THREE.Mesh(hGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, fog: false })); m.renderOrder = 20; m.userData.noLift = true; m.frustumCulled = false; ovl.add(m); hMeshes.push(m); }
    m.geometry = rotH ? hRot : hGeo; return m;
  }
  const ux = (r) => [Math.cos(r), -Math.sin(r)], uz = (r) => [Math.sin(r), Math.cos(r)];
  /** Handles that reshape a canonical shape q. apply(newShape, info) commits it; opts: { uniform (scale only), noRot, noH, y0 } */
  // the box a building or pad is edited by: its pad, or its first collider; shaped ones get the box around them
  function boxAround(q, ang) {
    const P = q.kind === 'poly' ? polyW(q) : boxPts(q), ux = Math.cos(ang), uz2 = -Math.sin(ang), vx = Math.sin(ang), vz = Math.cos(ang);
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const [x, z] of P) { const a = x * ux + z * uz2, b = x * vx + z * vz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2;
    return { kind: 'box', cx: ux * ca + vx * cb, cz: uz2 * ca + vz * cb, w: a1 - a0, d: b1 - b0, rot: ang, h: q.h ?? 0.1 };
  }
  function groupBox(g) {
    const Q = TER.groups[g], own = Q.pad || Q.box, m = own ? null : TER.colModel[Q.cols[0]], b = own || m.ov || TER.canon(m.orig), base = b.kind === 'circle' ? 0 : b.rot || 0;
    let q = Q.pad ? TER.padRect(g) : Q.box ? TER.boxRect(g) : TER.liveCanon(m);
    if (q.kind === 'poly' || (q.kind === 'box' && Math.abs(Math.sin(q.rot - base - Q.r)) > 1e-3 && Math.abs(Math.cos(q.rot - base - Q.r)) > 1e-3)) q = boxAround(q, base + Q.r);
    return { q, base };
  }
  function shapeHandles(q, apply, opts = {}) {
    const H = [], y0 = opts.y0 ?? TER.heightAt(q.cx, q.cz), q0 = { ...q }, low = y0 + Math.min(0.4, (q.h || 1) * 0.5);
    if (q.kind === 'poly') {
      const P = polyW(q), c = Math.cos(q.rot || 0), s = Math.sin(q.rot || 0), n = P.length;
      const toL = (x, z) => { const dx = x - q0.cx, dz = z - q0.cz; return [dx * c - dz * s, dx * s + dz * c]; };
      const hy = (x, z) => TER.heightAt(x, z) + 0.4;
      P.forEach(([x, z], i) => H.push({ vtx: i, x, y: hy(x, z), z, c: i === S.vtx ? 0xffffff : 0x40ffd0, drag: (e) => { const pts = q0.pts.map((p) => [p[0], p[1]]); pts[i] = toL(e.pt.x, e.pt.z); S.vtx = i; apply({ ...q0, pts }, {}); } }));
      if (n <= 64) P.forEach(([x, z], i) => {
        const [x2, z2] = P[(i + 1) % n], mx = (x + x2) / 2, mz = (z + z2) / 2;
        H.push({ x: mx, y: hy(mx, mz), z: mz, c: 0x2a8a70, small: true, drag: (e) => { const pts = q0.pts.map((p) => [p[0], p[1]]); pts.splice(i + 1, 0, toL(e.pt.x, e.pt.z)); S.vtx = i + 1; apply({ ...q0, pts }, {}); } });
      });
      if (!opts.noRot) {
        let rad = 0; for (const [x, z] of P) rad = Math.max(rad, Math.hypot(x - q.cx, z - q.cz));
        const u = uz(q.rot || 0), dd = rad + 1.5, a0 = Math.atan2(u[0], u[1]);
        H.push({ rot: true, x: q.cx + u[0] * dd, y: low, z: q.cz + u[1] * dd, c: 0xffd040, drag: (e) => { const a = Math.atan2(e.pt.x - q0.cx, e.pt.z - q0.cz); apply({ ...q0, rot: (q0.rot || 0) + (a - a0) }, { da: a - a0 }); } });
      }
    } else if (q.kind === 'circle') {
      H.push({ x: q.cx + q.r, y: low, z: q.cz, c: 0x40d0ff, drag: (e) => { const r = Math.max(0.1, Math.hypot(e.pt.x - q0.cx, e.pt.z - q0.cz)); apply({ ...q0, r }, { f: r / q0.r }); } });
    } else {
      const R = q.rot || 0;
      for (const [axis, sg] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
        const u = axis === 'x' ? ux(R) : uz(R), half = (axis === 'x' ? q.w : q.d) / 2;
        H.push({
          x: q.cx + u[0] * half * sg, y: low, z: q.cz + u[1] * half * sg, c: axis === 'x' ? 0xff5050 : 0x50a0ff,
          drag: (e) => {
            const h0 = (axis === 'x' ? q0.w : q0.d) / 2, t = ((e.pt.x - q0.cx) * u[0] + (e.pt.z - q0.cz) * u[1]) * sg;
            if (opts.uniform) { apply(q0, { f: Math.max(0.1, t / h0) }); return; }
            const size = Math.max(0.2, t + h0), shift = sg * (size - 2 * h0) / 2;
            apply({ ...q0, [axis === 'x' ? 'w' : 'd']: size, cx: q0.cx + u[0] * shift, cz: q0.cz + u[1] * shift }, {});
          },
        });
      }
      if (!opts.noRot) {
        const u = uz(R), dd = q.d / 2 + Math.max(1.2, q.d * 0.25), a0 = Math.atan2(u[0], u[1]);
        H.push({ rot: true, x: q.cx + u[0] * dd, y: low, z: q.cz + u[1] * dd, c: 0xffd040, drag: (e) => { const a = Math.atan2(e.pt.x - q0.cx, e.pt.z - q0.cz); apply({ ...q0, rot: (q0.rot || 0) + (a - a0) }, { da: a - a0 }); } });
      }
    }
    if (!opts.noH && !opts.uniform) H.push({ lift: true, x: q.cx, y: y0 + q.h, z: q.cz, c: 0x60ff80, drag: (e) => apply({ ...q0, h: Math.max(0.1, q0.h + e.dy * e.k) }, {}) });
    return H;
  }
  function buildHandles() {
    handles = [];
    if (!S.editing) return;
    if (S.drawPts) {
      const n = S.drawPts.length;
      handles = S.drawPts.map(([x, z], i) => ({ x, y: TER.heightAt(x, z) + 0.4, z, c: i === 0 && n >= 3 ? 0xffffff : 0x40ffd0, close: i === 0 && n >= 3, drag: (e) => { S.drawPts[i] = [e.pt.x, e.pt.z]; } }));
      return;
    }
    if (S.tab === 'build') {
      if (!bpInst || !bps[S.bp] || S.part < 0) return;
      const pt = bps[S.bp].parts[S.part]; if (!pt) return;
      const s = bpInst.s || 1, q = partWorld(pt), p0 = { ...pt };
      const toPart = (nq) => { const [lx, lz] = toLocal(nq.cx, nq.cz); pt.x = lx; pt.z = lz; pt.w = nq.w / s; pt.d = nq.d / s; pt.h = nq.h / s; pt.ry = nq.rot - bpInst.r; refreshBp(S.bp); };
      handles = shapeHandles(q, toPart, { y0: q.y0 });
      handles.push({ x: q.cx, y: q.y0 + q.h + 1.2, z: q.cz, c: 0xff80ff, lift: true, drag: (e) => { pt.y = Math.max(-2, p0.y + e.dy * e.k / s); refreshBp(S.bp); } });
      return;
    }
    if (S.tab === 'lights') {
      const propL = new Set(props.map((p) => p.light).filter(Boolean));
      for (const L of lights) {
        if (L.del || propL.has(L) || Math.hypot(L.x - cam.x, L.z - cam.z) > Math.max(60, cam.dist * 1.6)) continue;
        const on = S.sel && S.sel.kind === 'light' && S.sel.L === L;
        handles.push({ light: L, x: L.x, y: TER.heightAt(L.x, L.z) + L.y, z: L.z, c: on ? 0xffffff : L.c, small: !on, drag: (e) => { detachLight(L); L.x = e.pt.x; L.z = e.pt.z; syncLight(L); lightsChanged(); dirtyOverlay(); } });
        if (on) handles.push({ lift: true, x: L.x, y: TER.heightAt(L.x, L.z) + L.y + 1.2, z: L.z, c: 0x60ff80, drag: (e) => { detachLight(L); if (e.y0 === undefined) e.y0 = L.y; L.y = Math.max(0.2, Math.min(30, (drag && drag.y0 !== undefined ? drag.y0 : L.y) + e.dy * e.k)); syncLight(L); lightsChanged(); } });
      }
      return;
    }
    if (S.tab === 'roads') {
      if (S.tool !== 'select') { NODES.forEach((n, i) => { if (live(i) && (deg(i) || i === S.roadLast)) handles.push({ x: n.x, y: TER.heightAt(n.x, n.z) + 0.4, z: n.z, c: i === S.roadLast ? 0xffffff : 0xff60c0, small: i !== S.roadLast, drag: () => {} }); }); return; }
      NODES.forEach((n, i) => {
        if (!live(i) || !deg(i)) return;
        const on = S.sel && S.sel.kind === 'node' && S.sel.i === i;
        handles.push({ node: i, x: n.x, y: TER.heightAt(n.x, n.z) + 0.4, z: n.z, c: on ? 0xffffff : 0xff60c0, small: !on, drag: (e) => { n.x = e.pt.x; n.z = e.pt.z; roadsLive(); } });
      });
      const s = S.sel;
      if (s && s.kind === 'edge' && EDGES[s.k]) {
        const e = EDGES[s.k], A = NODES[e.a], B = NODES[e.b], L = Math.hypot(B.x - A.x, B.z - A.z) || 1, nx = -(B.z - A.z) / L, nz = (B.x - A.x) / L, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        handles.push({ x: mx + nx * e.w / 2, y: TER.heightAt(mx, mz) + 0.4, z: mz + nz * e.w / 2, c: 0xff5050, drag: (ev) => { e.w = Math.max(1, Math.min(24, Math.round(2 * Math.abs((ev.pt.x - mx) * nx + (ev.pt.z - mz) * nz) * 2) / 2)); roadsLive(); } });
      }
      if (s && s.kind === 'node' && NODES[s.i] && NODES[s.i].bulb) {
        const n = NODES[s.i];
        handles.push({ x: n.x + n.bulb, y: TER.heightAt(n.x, n.z) + 0.4, z: n.z, c: 0x40d0ff, drag: (ev) => { n.bulb = Math.max(4, Math.min(20, Math.hypot(ev.pt.x - n.x, ev.pt.z - n.z))); roadsLive(); } });
      }
      return;
    }
    const sel = S.sel; if (!sel || !['objects', 'colliders', 'ground'].includes(S.tab)) return;
    if (sel.kind === 'col') handles = shapeHandles(TER.liveCanon(sel.m), (nq) => { sel.m.ov = TER.unxformCanon(nq, TER.groups[sel.m.grp]); TER.applyColliders(); dirtyOverlay(); });
    else if (sel.kind === 'added') handles = shapeHandles(sel.a.q, (nq) => { sel.a.q = nq; TER.applyColliders(); dirtyOverlay(); });
    else if (sel.kind === 'prop') {
      // side handles move one side only (diet, 2026-12-21: "crop and stretch objects and pads from either side"): surfaces get
      // a new width / depth (their texture repeats or is cut), other props stretch along that side
      const p = sel.p, r0 = p.r, q = propShape(p), sx0 = +p.sx || 1, sz0 = +p.sz || 1, sf = isSurf(p), sd = sf && PROPS[p.type].surf, w0 = +p.w || (sd && sd.w), d0 = +p.d || (sd && sd.d);
      handles = shapeHandles(q, (nq, i) => {
        if (i.da !== undefined) p.r = r0 + i.da;
        else {
          const fw = nq.w / q.w, fd = nq.d / q.d;
          if (sf) { p.w = Math.max(0.1, w0 * fw); p.d = Math.max(0.1, d0 * fd); } else { p.sx = Math.max(0.1, Math.min(20, sx0 * fw)); p.sz = Math.max(0.1, Math.min(20, sz0 * fd)); }
          if (sf) rebuildPropMesh(p); else syncProp(p);
          const q1 = propShape(p); p.x += nq.cx - q1.cx; p.z += nq.cz - q1.cz;
        }
        syncProp(p); TER.applyColliders(); dirtyOverlay();
      }, { noH: true });
    } else if (sel.kind === 'group') {
      const Q = TER.groups[sel.g], s0 = Q.s || 1, r0 = Q.r, { q: hq, base } = groupBox(sel.g);
      if (Q.parent && Q.line) handles = [];   // a painted mark on a lot: drag to nudge it, recolour or remove it (it turns and sizes with its lot)
      else if (hq.kind === 'circle') handles = shapeHandles(hq, (nq, i) => { TER.ownGroup(Q); if (i.f) Q.s = Math.max(0.2, Math.min(5, s0 * i.f)); TER.applyGroups(); dirtyOverlay(); }, { uniform: true });
      else {
        // side handles stretch the building / pad from that side only, the other side stays put
        if (!stretchedG(Q)) Q.sa = base;
        const sa0 = Q.sa || 0, sx0 = Q.sx || 1, sz0 = Q.sz || 1, al = Math.abs(Math.cos(hq.rot - Q.r - (Q.sa || 0))) > 0.7;
        handles = shapeHandles(hq, (nq, i) => {
          TER.ownGroup(Q); Q.sa = sa0;
          if (i.da !== undefined) Q.r = r0 + i.da;
          else {
            const fw = nq.w / hq.w, fd = nq.d / hq.d;
            Q.sx = Math.max(0.1, Math.min(20, sx0 * (al ? fw : fd))); Q.sz = Math.max(0.1, Math.min(20, sz0 * (al ? fd : fw)));
            TER.applyGroups(); const q1 = groupBox(sel.g).q; Q.dx += nq.cx - q1.cx; Q.dz += nq.cz - q1.cz;
          }
          TER.applyGroups(); dirtyOverlay();
        }, { noH: true });
      }
    }
  }
  function drawHandles() {
    let n = 0;
    for (const h of handles) {
      const m = hMesh(n++, h.rot); m.visible = true; m.position.set(h.x, h.y, h.z);
      m.scale.setScalar(Math.max(0.2, camera.position.distanceTo(m.position) * (coarse ? 0.028 : 0.018)) * (h.small ? 0.65 : 1));
      m.material.color.set(dragHandle && h.c === dragHandle.c && h.rot === dragHandle.rot ? 0xffffff : h.c);
    }
    for (let i = n; i < hMeshes.length; i++) hMeshes[i].visible = false;
  }
  function hitHandle(cx, cy) {
    const r = canvas.getBoundingClientRect(), R = coarse ? 28 : 16;
    let best = null, bd = R;
    for (const h of handles) {
      _v.set(h.x, h.y, h.z).project(camera); if (_v.z > 1) continue;
      const sx = r.left + (_v.x * 0.5 + 0.5) * r.width, sy = r.top + (-_v.y * 0.5 + 0.5) * r.height, d = Math.hypot(sx - cx, sy - cy);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }
  const pxToM = (x, y, z) => 2 * camera.position.distanceTo(_v.set(x, y, z)) * Math.tan((camera.fov * Math.PI) / 360) / innerHeight;
  let dragHandle = null;

  // ---------------- terrain brushes ----------------
  let stroke = null;
  function brush(pt, dt) {
    const { TN, TCELL, TX0, TZ0 } = TER, R = S.brush.r, k0 = S.brush.s;
    const i0 = Math.max(0, Math.floor((pt.x - R - TX0) / TCELL)), i1 = Math.min(TN - 1, Math.ceil((pt.x + R - TX0) / TCELL));
    const j0 = Math.max(0, Math.floor((pt.z - R - TZ0) / TCELL)), j1 = Math.min(TN - 1, Math.ceil((pt.z + R - TZ0) / TCELL));
    const H = TER.H, D = TER.delta;
    if (S.tool === 'smooth') {
      const src = H.slice();
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = TX0 + i * TCELL, z = TZ0 + j * TCELL, d = Math.hypot(x - pt.x, z - pt.z); if (d > R) continue;
        let s = 0, n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= TN || jj >= TN) continue; s += src[jj * TN + ii]; n++; }
        const w = 1 - d / R, k = j * TN + i; D[k] += (s / n - src[k]) * Math.min(1, w * k0 * dt * 8);
      }
    } else {
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = TX0 + i * TCELL, z = TZ0 + j * TCELL, d = Math.hypot(x - pt.x, z - pt.z); if (d > R) continue;
        const w0 = 1 - d / R, w = w0 * w0 * (3 - 2 * w0), k = j * TN + i;
        if (S.tool === 'raise') D[k] += w * k0 * dt * 3;
        else if (S.tool === 'lower') D[k] -= w * k0 * dt * 3;
        else if (S.tool === 'flatten') D[k] += (stroke.target - H[k]) * Math.min(1, w * k0 * dt * 6);
      }
    }
    TER.recompute(); markDirty('t');
  }
  /** Push / pull: drag up or down to lift or sink the ground under the ring, sideways to make it wider or narrower. */
  function pull(e) {
    const { TN, TCELL, TX0, TZ0 } = TER, st2 = stroke, amt = e.dy * st2.k, R = Math.max(2, Math.min(60, st2.r0 + e.dx * st2.k));
    S.brush.r = Math.round(R);
    const D = TER.delta, Rm = Math.max(R, st2.rMax || 0); st2.rMax = Rm;
    const i0 = Math.max(0, Math.floor((st2.pt.x - Rm - TX0) / TCELL)), i1 = Math.min(TN - 1, Math.ceil((st2.pt.x + Rm - TX0) / TCELL));
    const j0 = Math.max(0, Math.floor((st2.pt.z - Rm - TZ0) / TCELL)), j1 = Math.min(TN - 1, Math.ceil((st2.pt.z + Rm - TZ0) / TCELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * TN + i, d = Math.hypot(TX0 + i * TCELL - st2.pt.x, TZ0 + j * TCELL - st2.pt.z);
      const w0 = Math.max(0, 1 - d / R), w = w0 * w0 * (3 - 2 * w0);
      D[k] = st2.d0[k] + amt * w;
    }
    TER.recompute(); markDirty('t');
  }

  // ---------------- input (edit mode) ----------------
  const ptrs = new Map();
  let drag = null, gesture = null;
  canvas.addEventListener('contextmenu', (e) => { if (S.editing) e.preventDefault(); });
  canvas.addEventListener('pointerdown', (e) => {
    if (!S.editing) return;
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { if (drag && drag.undo && !drag.moved) undo.pop(); drag = null; stroke = null; dragHandle = null; gesture = twoFinger(); return; }
    if (ptrs.size > 2) return;
    const orbit = e.button === 2 || e.button === 1 || (e.button === 0 && e.altKey);
    if (orbit) { drag = { mode: 'orbit', x: e.clientX, y: e.clientY }; return; }
    const pt0 = groundPoint(e.clientX, e.clientY);
    if (S.tab === 'roads' && S.tool === 'draw') { if (pt0) roadClick(pt0, e.clientX, e.clientY); drag = { mode: 'none' }; return; }
    if (S.tab === 'roads' && S.tool === 'bulldoze') { if (pt0) bulldoze(pt0, e.clientX, e.clientY); drag = { mode: 'none' }; return; }
    if (S.tab === 'roads' && S.tool === 'upgrade') { if (pt0) upgradeRoad(pt0); drag = { mode: 'none' }; return; }
    if (['objects', 'colliders', 'lights'].includes(S.tab) && S.tool === 'select' && (e.shiftKey || S.boxMode)) {
      drag = { mode: 'box', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, add: e.shiftKey }; return;
    }
    // handles first
    const h = hitHandle(e.clientX, e.clientY);
    if (h && h.node !== undefined && !(S.sel && S.sel.kind === 'node' && S.sel.i === h.node)) { S.sel = { kind: 'node', i: h.node }; renderPanel(); dirtyOverlay(); }
    if (h && h.light && !(S.sel && S.sel.kind === 'light' && S.sel.L === h.light)) { S.sel = { kind: 'light', L: h.light }; renderPanel(); dirtyOverlay(); }
    if (h && h.close) { finishDraw(); drag = { mode: 'none' }; return; }
    if (h) { pushUndo(); dragHandle = h; drag = { mode: 'handle', h, x: e.clientX, y: e.clientY, k: pxToM(h.x, h.y, h.z), moved: false, undo: true, y0: h.lift && S.sel && S.sel.kind === 'light' ? S.sel.L.y : undefined }; return; }
    const pt = groundPoint(e.clientX, e.clientY);
    if (S.tab === 'build') {
      const i = pickPart(e.clientX, e.clientY);
      if (i >= 0) { S.part = i; renderPanel(); dirtyOverlay(); pushUndo(); drag = { mode: 'part', last: pt, moved: false, undo: true }; return; }
      drag = { mode: 'pan', x: e.clientX, y: e.clientY }; return;
    }
    if (S.tab === 'lights' && pt) {
      if (S.tool === 'place') { pushUndo(); const a = addLight(pt.x, pt.z, LPRESETS[S.lpre] || LPRESETS.bulb); S.sel = { kind: 'light', L: a.L }; markDirty('e'); dirtyOverlay(); renderPanel(); drag = { mode: 'none' }; return; }
      if (S.sel) { S.sel = null; renderPanel(); dirtyOverlay(); }
      drag = { mode: 'pan', x: e.clientX, y: e.clientY }; return;
    }
    if (S.tab === 'roads' && pt) {
      const nr = RD.nearestRoad(pt.x, pt.z), k = nr && nr.d < EDGES[nr.k].w / 2 + 1.5 ? nr.k : -1;
      if (k >= 0) {
        if (!(S.sel && S.sel.kind === 'edge' && S.sel.k === k)) { S.sel = { kind: 'edge', k }; renderPanel(); dirtyOverlay(); }
        pushUndo(); drag = { mode: 'edge', last: pt, moved: false, undo: true }; return;
      }
      if (S.sel) { S.sel = null; renderPanel(); dirtyOverlay(); }
      drag = { mode: 'pan', x: e.clientX, y: e.clientY }; return;
    }
    if (S.tab === 'ground' && S.tool === 'paint' && pt) { pushUndo(); stroke = { pt, paint: true }; return; }
    if (S.tab === 'ground' && S.tool === 'wdraw' && pt) { (S.drawPts ||= []).push([pt.x, pt.z]); renderPanel(); drag = { mode: 'none' }; return; }
    if (((S.tab === 'objects' || S.tab === 'colliders') && S.tool === 'select' || S.tab === 'ground' && S.tool === 'water') && pt) {
      // press on what is already picked = keep it (to drag it); a click on it without dragging steps to the next thing under it
      const list = clickList(pt, e.clientX, e.clientY);
      const cur = S.sel && S.sel.kind !== 'multi' ? list.findIndex((it) => sameSel(it, S.sel)) : -1, hit = cur >= 0 ? list[cur] : list[0] || null;
      if (!(hit && S.sel && sameSel(hit, S.sel))) { S.sel = hit; S.vtx = -1; renderPanel(); dirtyOverlay(); }
      if (hit) { pushUndo(); drag = { mode: 'move', last: pt, moved: false, undo: true, cycle: cur >= 0 && list.length > 1 ? list[(cur + 1) % list.length] : null }; return; }
      drag = { mode: 'pan', x: e.clientX, y: e.clientY }; return;
    }
    if (S.tab === 'terrain' && pt) {
      pushUndo();
      if (S.tool === 'pull') { const y = TER.heightAt(pt.x, pt.z) + 0.5; stroke = { pull: true, pt, x: e.clientX, y: e.clientY, k: pxToM(pt.x, y, pt.z), r0: S.brush.r, d0: TER.delta.slice() }; }
      else stroke = { pt, target: TER.heightAt(pt.x, pt.z) };
      return;
    }
    if (S.tab === 'colliders' && S.tool === 'add' && S.colShape === 'draw' && pt) {
      (S.drawPts ||= []).push([pt.x, pt.z]); renderPanel(); drag = { mode: 'none' }; return;
    }
    if (S.tab === 'colliders' && S.tool === 'add' && pt) {
      pushUndo();
      const a = { id: 'add' + nid(), q: S.colShape === 'circle' ? { kind: 'circle', cx: pt.x, cz: pt.z, r: 1, h: 3 } : { kind: 'box', cx: pt.x, cz: pt.z, w: 3, d: 3, rot: cam.yaw, h: 3 } };
      TER.extraCols.push(a); TER.applyColliders(); S.sel = { kind: 'added', a }; S.tool = 'select'; markDirty('e'); dirtyOverlay(); renderPanel();
      drag = { mode: 'move', last: pt, moved: false }; return;
    }
    if (S.tab === 'objects' && S.tool === 'place' && pt) {
      pushUndo();
      const pre = PAD_PRESETS[S.prop];   // a ready-made pad lies square to the map, like the lots do
      const p = placeProp({ id: nid(), type: pre ? 'patch' : S.prop, x: pt.x, z: pt.z, r: pre ? 0 : S.prop.startsWith('bp:') ? cam.yaw : cam.yaw + Math.PI, s: 1, ...(pre ? { k: pre.k, c: pre.c, w: pre.w, d: pre.d } : {}), ...(PROPS[S.prop] && PROPS[S.prop].text ? { t: PROPS[S.prop].text } : {}) });
      snapProp(p, pt.x, pt.z);
      TER.applyColliders(); S.sel = { kind: 'prop', p }; markDirty('e'); dirtyOverlay(); renderPanel();
      drag = { mode: 'move', last: pt, moved: false, raw: { x: pt.x, z: pt.z } }; return;
    }
    drag = { mode: 'pan', x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', (e) => {
    if (!S.editing) return;
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture && ptrs.size >= 2) { gesture(); return; }
    if (stroke && stroke.pull) { pull({ dy: stroke.y - e.clientY, dx: e.clientX - stroke.x }); return; }
    const pt = groundPoint(e.clientX, e.clientY);
    if (pt) S.hoverPt = pt;
    if (S.tab === 'roads' && S.tool === 'draw') {
      S.roadQ = pt ? snapRoadPt(pt, e.clientX, e.clientY) : null;
      if (S.roadQ && S.roadLast >= 0 && NODES[S.roadLast]) {
        const A = NODES[S.roadLast], q = S.roadQ, t = anchorTan(S.roadLast);
        let txt = `${Math.hypot(q.x - A.x, q.z - A.z).toFixed(0)} m`;
        if (t) txt += ` · ${Math.abs(Math.round(Math.atan2(t.x * (q.z - A.z) - t.z * (q.x - A.x), t.x * (q.x - A.x) + t.z * (q.z - A.z)) * 180 / Math.PI))}°`;
        if (q.info) txt += ` · ${q.info}`;
        hint.textContent = txt + '  ·  ' + (S.roadMode === 'curve' && !S.curveCtl ? 'click the bend point' : 'click to lay road, the white point or Enter stops');
      }
    }
    if (stroke && pt) stroke.pt = pt;
    if (!drag) return;
    if (drag.mode === 'orbit') { cam.yaw -= (e.clientX - drag.x) * 0.006; cam.pitch = Math.max(0.12, Math.min(1.5, cam.pitch + (e.clientY - drag.y) * 0.005)); drag.x = e.clientX; drag.y = e.clientY; }
    else if (drag.mode === 'box') { drag.x = e.clientX; drag.y = e.clientY; showMarquee(drag); }
    else if (drag.mode === 'pan') { panScreen(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; }
    else if (drag.mode === 'handle') { if (pt || drag.h.lift) { drag.h.drag({ pt: pt || S.hoverPt, dy: drag.y - e.clientY, k: drag.k }); drag.moved = true; } }
    else if (drag.mode === 'edge' && pt && S.sel && S.sel.kind === 'edge' && EDGES[S.sel.k]) {
      const e = EDGES[S.sel.k], dx = pt.x - drag.last.x, dz = pt.z - drag.last.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.001) { for (const i of [e.a, e.b]) { NODES[i].x += dx; NODES[i].z += dz; } drag.last = pt; drag.moved = true; roadsLive(); }
    }
    else if (drag.mode === 'move' && pt && S.sel && S.sel.kind === 'prop' && (S.snap || S.snapRoad || S.sel.p.type === 'sidewalk')) {
      const p = S.sel.p; drag.raw ||= { x: p.x, z: p.z };
      const dx = pt.x - drag.last.x, dz = pt.z - drag.last.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.001) { drag.raw.x += dx; drag.raw.z += dz; drag.last = pt; drag.moved = true; snapProp(p, drag.raw.x, drag.raw.z); TER.applyColliders(); dirtyOverlay(); }
    }
    else if (drag.mode === 'move' && pt) { const dx = pt.x - drag.last.x, dz = pt.z - drag.last.z; if (Math.abs(dx) + Math.abs(dz) > 0.001) { moveSel(dx, dz); drag.last = pt; drag.moved = true; } }
    else if (drag.mode === 'part' && pt && drag.last && bpInst) {
      const pp = bps[S.bp].parts[S.part], [ax, az] = toLocal(drag.last.x, drag.last.z), [bx, bz] = toLocal(pt.x, pt.z);
      if (Math.abs(bx - ax) + Math.abs(bz - az) > 0.001) { pp.x += bx - ax; pp.z += bz - az; drag.last = pt; drag.moved = true; refreshBp(S.bp); }
    }
  });
  const endPtr = (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) gesture = null;
    if (drag && drag.mode === 'box') { finishBox(drag); marq.style.display = 'none'; }
    if (drag && drag.mode === 'move' && !drag.moved && drag.cycle) { S.sel = drag.cycle; S.vtx = -1; dirtyOverlay(); }
    if (drag && ['move', 'handle', 'part', 'edge'].includes(drag.mode)) { if (drag.moved) { markDirty('e'); if (S.tab === 'roads') RD.changed(); } else if (drag.undo) undo.pop(); renderPanel(); }
    if (ptrs.size === 0) { drag = null; stroke = null; dragHandle = null; }
  };
  addEventListener('pointerup', endPtr); addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', (e) => { if (!S.editing) return; e.preventDefault(); cam.dist = Math.max(4, Math.min(260, cam.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
  function twoFinger() {
    const [a, b] = [...ptrs.values()];
    let last = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    return () => {
      const [p, q] = [...ptrs.values()];
      const now = { d: Math.hypot(p.x - q.x, p.y - q.y), ang: Math.atan2(q.y - p.y, q.x - p.x), mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2 };
      if (now.d > 10 && last.d > 10) cam.dist = Math.max(4, Math.min(260, cam.dist * last.d / now.d));
      let da = now.ang - last.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); cam.yaw += da;
      panScreen(now.mx - last.mx, 0); cam.pitch = Math.max(0.12, Math.min(1.5, cam.pitch + (now.my - last.my) * 0.005));
      last = now;
    };
  }
  function panScreen(dx, dy) {
    const k = cam.dist * 0.0022 * (900 / Math.max(400, innerHeight)), fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    cam.x += (-fz * dx - fx * dy) * k; cam.z += (fx * dx - fz * dy) * k;
    const lim = -TER.TX0; cam.x = Math.max(-lim, Math.min(lim, cam.x)); cam.z = Math.max(-lim, Math.min(lim, cam.z));
  }
  // ---------- box select (diet, 2026-12-19: "drag and select multiple things at once") ----------
  // Shift+drag (or the Box select button, for touch) draws a box; everything whose middle is inside it is picked: props,
  // buildings and trees (Objects), colliders (Colliders), lights (Lights). Shift adds to what is picked already;
  // Shift+click picks or drops one thing. Then drag any of them, arrows, Q/E, Copy, Duplicate or Delete act on all.
  const marq = document.createElement('div');
  marq.style.cssText = 'position:fixed;z-index:39;border:1px dashed #9fe0ff;background:rgba(120,200,255,.12);pointer-events:none;display:none';
  document.body.appendChild(marq);
  function showMarquee(d) { marq.style.display = 'block'; marq.style.left = Math.min(d.x0, d.x) + 'px'; marq.style.top = Math.min(d.y0, d.y) + 'px'; marq.style.width = Math.abs(d.x - d.x0) + 'px'; marq.style.height = Math.abs(d.y - d.y0) + 'px'; }
  function boxCandidates() {
    const out = [];
    const objs = S.tab === 'objects', cols = S.tab === 'colliders';
    if (objs || (cols && S.both)) {
      for (const p of props) out.push([{ kind: 'prop', p }, p.x, p.z]);
      initSigns(); for (const sg of SIGNS) out.push([{ kind: 'sign', sg }, sg.mesh.position.x, sg.mesh.position.z]);
    }
    if (objs) for (let g = 1; g < TER.groups.length; g++) { const Q = TER.groups[g]; if (!TER.groupOff(Q)) out.push([{ kind: 'group', g }, Q.anchor.x + Q.dx, Q.anchor.z + Q.dz]); }
    if (cols || (objs && S.both)) {   // with Objects + colliders on in Objects, a building's own colliders stay with the building
      for (const a of TER.extraCols) if (!a.prop) out.push([{ kind: 'added', a }, a.q.cx, a.q.cz]);
      for (const m of TER.colModel) if (!m.del && (cols || !m.grp)) { const q = TER.liveCanon(m); out.push([{ kind: 'col', m }, q.cx, q.cz]); }
    }
    if (S.tab === 'lights') {
      const propL = new Set(props.map((p) => p.light).filter(Boolean));
      for (const L of lights) if (!propL.has(L)) out.push([{ kind: 'light', L }, L.x, L.z]);
    }
    return out;
  }
  const selItems = () => (!S.sel ? [] : S.sel.kind === 'multi' ? S.sel.items.slice() : [S.sel]);
  const setItems = (items) => { S.sel = !items.length ? null : items.length === 1 ? items[0] : { kind: 'multi', items }; S.vtx = -1; };
  function finishBox(d) {
    let items = d.add ? selItems() : [];
    if (Math.abs(d.x - d.x0) + Math.abs(d.y - d.y0) < 6) {   // a click: pick or drop the thing under it
      const pt = groundPoint(d.x0, d.y0), hit = pt && (S.tab === 'lights' ? (() => { let b = null, bd = 3; for (const [it, x, z] of boxCandidates()) { const dd = Math.hypot(x - pt.x, z - pt.z); if (dd < bd) { bd = dd; b = it; } } return b; })() : clickList(pt, d.x0, d.y0)[0]);
      if (hit) { const i = items.findIndex((it) => sameSel(hit, it)); if (i >= 0) items.splice(i, 1); else items.push(hit); }
    } else {
      const r = canvas.getBoundingClientRect(), x0 = Math.min(d.x0, d.x), x1 = Math.max(d.x0, d.x), y0 = Math.min(d.y0, d.y), y1 = Math.max(d.y0, d.y);
      for (const [it, x, z] of boxCandidates()) {
        _v.set(x, TER.heightAt(x, z) + 0.5, z).project(camera); if (_v.z > 1) continue;
        const sx = r.left + (_v.x * 0.5 + 0.5) * r.width, sy = r.top + (-_v.y * 0.5 + 0.5) * r.height;
        if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && !items.some((o) => sameSel(it, o))) items.push(it);
      }
    }
    setItems(items); renderPanel(); dirtyOverlay();
  }
  const sameSel = (a, b) => b.kind === 'multi' ? b.items.some((i) => sameSel(a, i)) : a.kind === 'light' || b.kind === 'light' ? a.L === b.L : a.kind === b.kind && (a.g ?? a.m ?? a.a ?? a.p ?? a.sg) === (b.g ?? b.m ?? b.a ?? b.p ?? b.sg);

  // keys
  const held = new Set();
  addEventListener('keydown', (e) => {
    const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT');
    if (!EDITOR) return;
    if (e.key === 'F2') { e.preventDefault(); toggleOpen(); return; }
    if (e.key === 'F3') { e.preventDefault(); setEditing(!S.editing); return; }
    if (!S.editing || typing) return;
    const k = e.key.toLowerCase();
    held.add(k);
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); doUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'c') { if (copySel()) e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'x') { if (copySel(true)) e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'v') { e.preventDefault(); pasteAt(S.hoverPt || { x: cam.x, z: cam.z }); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (k === 'g' && !e.ctrlKey && !e.metaKey) { cycleSnap(); return; }
    if (k.startsWith('arrow') && nudgeable()) { e.preventDefault(); held.delete(k); nudge(k, e.shiftKey); return; }
    if (S.tab === 'roads' && S.roadLast >= 0 && (k === 'enter' || k === 'escape')) { finishRoad(); return; }
    if (S.tab === 'roads' && S.sel && (k === 'delete' || k === 'backspace')) { e.preventDefault(); if (S.sel.kind === 'edge') deleteEdge(S.sel.k); else if (S.sel.kind === 'node') deleteNode(S.sel.i); return; }
    if (S.drawPts) {
      if (k === 'enter') { finishDraw(); return; }
      if (k === 'escape') { S.drawPts = null; renderPanel(); return; }
      if (k === 'backspace' || k === 'delete') { e.preventDefault(); S.drawPts.pop(); if (!S.drawPts.length) S.drawPts = null; renderPanel(); return; }
    }
    if (k === 'escape') { S.sel = null; S.part = -1; renderPanel(); dirtyOverlay(); }
    if ((k === 'delete' || k === 'backspace') && S.vtx >= 0 && S.sel && (S.sel.kind === 'col' || S.sel.kind === 'added') && (S.sel.kind === 'col' ? TER.liveCanon(S.sel.m) : S.sel.a.q).kind === 'poly') { e.preventDefault(); removeVertex(); return; }
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); deleteSel(); }
    if (k === 'q' || k === 'e') {
      const da = (k === 'q' ? 1 : -1) * (e.shiftKey ? Math.PI / 180 : Math.PI / 12);
      if (S.tab === 'build' && S.bp && S.part >= 0) { pushUndo(); bps[S.bp].parts[S.part].ry = (bps[S.bp].parts[S.part].ry || 0) + da; refreshBp(S.bp); markDirty('e'); renderPanel(); }
      else if (S.sel) { pushUndo(); rotSel(da); markDirty('e'); renderPanel(); }
    }
    const tb = TAB_KEYS[k];
    if (tb) setTab(tb);
    if (k === '[') { S.brush.r = Math.max(2, S.brush.r - 1); renderPanel(); }
    if (k === ']') { S.brush.r = Math.min(60, S.brush.r + 1); renderPanel(); }
  });
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  addEventListener('blur', () => held.clear());

  // ---------------- UI ----------------
  const btn = document.createElement('button'); btn.id = 'devbtn'; btn.textContent = 'DEV'; document.body.appendChild(btn); if (!EDITOR) btn.style.display = 'none';
  btn.addEventListener('click', (e) => { e.stopPropagation(); toggleOpen(); });
  const hint = document.createElement('div'); hint.id = 'devhint'; document.body.appendChild(hint);
  const panel = document.createElement('div'); panel.id = 'dev'; document.body.appendChild(panel);
  ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown'].forEach((ev) => panel.addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));
  const title = document.querySelector('#title .card');
  if (title && EDITOR) {
    const b = document.createElement('button'); b.textContent = 'WORLD EDITOR'; b.style.marginLeft = '8px';
    b.addEventListener('click', () => { document.getElementById('title').style.display = 'none'; document.body.classList.remove('titled'); S.fromTitle = true; S.open = true; setEditing(true); });
    const start = title.querySelector('#start'); if (start) start.after(b); else title.appendChild(b);
  }
  function toggleOpen() {
    if (!EDITOR) return;
    S.open = !S.open;
    if (!S.open && S.editing) setEditing(false);
    if (S.open && document.pointerLockElement) document.exitPointerLock();
    renderPanel();
  }
  function setTab(t) {
    if (S.tab === 'build' && t !== 'build') S.part = -1;
    if (S.roadLast >= 0) finishRoad();
    const keep = S.both && ['objects', 'colliders'].includes(S.tab) && ['objects', 'colliders'].includes(t);   // mixed picks survive the hop
    S.tab = t; S.tool = TAB_TOOL[t]; if (!keep) S.sel = null; S.drawPts = null; S.vtx = -1;
    if (!['view', 'save'].includes(t) && !S.editing) setEditing(true);
    if (t === 'build') reattachBpInst();
    dirtyOverlay(); renderPanel();
  }
  let saved = null;
  function setEditing(on) {
    if (on === S.editing || (on && !EDITOR)) return;
    S.editing = on;
    if (on) {
      S.open = true;
      saved = { paused: G.paused, far: camera.far, fogNear: scene.fog && scene.fog.near, fogFar: scene.fog && scene.fog.far };
      G.paused = true;
      if (document.pointerLockElement) document.exitPointerLock();
      const tx = P.car ? P.car.x : P.x, tz = P.car ? P.car.z : P.z; cam.x = tx; cam.z = tz;
      camera.far = 900; camera.updateProjectionMatrix();
      document.body.classList.add('deved');
      if (S.tab === 'view' || S.tab === 'save') { S.tab = 'objects'; S.tool = 'select'; }
    } else {
      camera.far = saved ? saved.far : 190; camera.updateProjectionMatrix();
      if (scene.fog && saved) { scene.fog.near = saved.fogNear; scene.fog.far = saved.fogFar; }
      G.paused = S.fromTitle ? false : saved ? saved.paused : false; S.fromTitle = false;
      document.body.classList.remove('deved'); camera.userData.noLift = false; S.sel = null; S.part = -1;
      if (!['view', 'save'].includes(S.tab)) { S.tab = 'view'; S.tool = 'none'; }
      saveNow();
    }
    renderPanel(); dirtyOverlay();
  }
  function playHere() {
    if (P.car) { toast && toast('Get out of the car first'); return; }
    P.x = cam.x; P.z = cam.z; P.y = 0; P.vy = 0;
    setEditing(false);
  }
  const HINTS = {
    view: 'Toggle what to show. F2 hides the panel, F3 edits the world.',
    terrain: 'Drag on the ground to sculpt. Push/Pull: drag up or down for height, sideways for width. [ ] brush size.',
    ground: 'Paint: hold and drag on the ground. Water: tap a lake or pond to reshape it, or Draw water. [ ] brush size.',
    lights: 'Drag a light to move it, the green handle sets its height. Place: tap the ground to add a light. Del deletes.',
    roads: 'Drag the pink points to bend roads. Tap a road to pick it (drag moves it, red handle sets the width). Draw road: tap to lay road, tap the last point again to stop. Del deletes.',
    objects: 'Click to select, drag to move. Shift+drag a box to pick many. Handles: red/blue stretch or crop from that side (size× scales evenly), yellow ball turns. Q/E turn, Del removes.',
    colliders: 'Click a collider, drag to move. Handles: red/blue width/depth, green height, yellow ball turns, teal dots are corners of drawn shapes. Add > Draw shape to draw your own.',
    build: 'Click a part to pick it, drag it to move. Handles: red/blue/green size, yellow turn, pink up/down.',
    save: 'Edits save to Claude by themselves a moment after you stop.',
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex = (c) => '#' + ((c >>> 0) & 0xffffff).toString(16).padStart(6, '0');
  const num = (k, lab, v, step = 0.1) => `<span>${lab}</span><input type="number" step="${step}" data-f="${k}" value="${(+v).toFixed(2)}">`;

  const snapHTML = () => `<h4>Snap</h4><div class="row">${SNAPS.map((v) => `<button data-snap="${v}" class="${S.snap === v ? 'on' : ''}">${v ? v + ' m' : 'Off'}</button>`).join('')}<button data-a="snaproad" class="${S.snapRoad ? 'on' : ''}">Road edge</button></div>${S.snapRoad ? `<div class="grid2">${num('rgap', 'gap from road', S.roadGap, 0.1)}</div><div class="muted">Dragged or placed props line up along the nearest road and face it.</div>` : ''}`;
  function inspectorHTML() {
    const sel = S.sel; if (!sel) return '';
    const a = selAnchor();
    let h = `<h4>Selected</h4><div class="stat">${esc(selName())}\nat ${a.x.toFixed(1)}, ${a.z.toFixed(1)} · ground ${TER.heightAt(a.x, a.z).toFixed(2)} m</div>`;
    const lineSel = (it) => (it.kind === 'group' && TER.groups[it.g].line) || (it.kind === 'prop' && (it.p.type === 'stalls' || it.p.type === 'pline'));
    if (sel.kind === 'group' && TER.groups[sel.g].line) h += `<div class="grid2" style="margin-top:4px"><span>paint colour</span><input type="color" data-mlc value="#f0f0f0"></div><div class="muted">A line painted on the map${TER.groups[sel.g].parent ? " (it moves, turns and stretches with its lot)" : ""}. Drag to nudge it, Remove takes it away. Picking a colour repaints it as an editable line.</div>`;
    else if (sel.kind === 'multi' && sel.items.some(lineSel)) h += `<div class="grid2" style="margin-top:4px"><span>paint colour (${sel.items.filter(lineSel).length} lines)</span><input type="color" data-mlc value="#f0f0f0"></div>`;
    if (sel.kind === 'group' && !TER.groups[sel.g].line) { const Q = TER.groups[sel.g], gb = groupBox(sel.g).q; h += `<div class="grid2" style="margin-top:4px">${num('gs', 'size×', Q.s || 1, 0.05)}${num('gr', 'turn°', Q.r * 180 / Math.PI, 1)}${gb.kind === 'box' ? num('gw', 'width m', gb.w, 0.1) + num('gd', 'depth m', gb.d, 0.1) : ''}</div><div class="muted">Drag a red or blue side handle to stretch or crop from that side.</div><div class="stat muted">moved ${Q.dx.toFixed(1)}, ${Q.dz.toFixed(1)} · ${Q.pad ? `${Q.pad.kind === 'poly' ? Math.round(TER.padRect(sel.g).area || Q.pad.area * (Q.s || 1) ** 2) + ' m²' : gb.w.toFixed(1) + ' x ' + gb.d.toFixed(1) + ' m'} pad. Remove hides it, then place a Pad from Objects > Place > Surfaces to put a new one in` : Q.cols.length + " collider(s)"}</div>`; }
    const q = sel.kind === 'col' ? TER.liveCanon(sel.m) : sel.kind === 'added' ? sel.a.q : null;
    if (q) h += `<div class="grid2" style="margin-top:4px">${num('cx', 'x', q.cx)}${num('cz', 'z', q.cz)}${q.kind === 'circle' ? num('r', 'radius', q.r) : q.kind === 'poly' ? '' : num('w', 'width', q.w) + num('d', 'depth', q.d)}${num('h', 'height', q.h)}${q.kind !== 'circle' ? num('rot', 'turn°', (q.rot || 0) * 180 / Math.PI, 1) : ''}</div>`;
    if (q && q.kind === 'poly') h += `<div class="muted">${q.pts.length} corners. Drag a corner to move it, drag a small dot between corners to add one.</div><div class="row"><button data-a="delvtx" ${S.vtx >= 0 && S.vtx < q.pts.length && q.pts.length > 3 ? '' : 'disabled'}>Remove ${S.vtx >= 0 && S.vtx < q.pts.length ? 'corner ' + (S.vtx + 1) : 'corner (pick one)'}</button></div>`;
    if (sel.kind === 'prop') h += `<div class="grid2" style="margin-top:4px">${num('s', 'size×', sel.p.s || 1, 0.05)}${num('pr', 'turn°', sel.p.r * 180 / Math.PI, 1)}${isSurf(sel.p) ? '' : num('psx', 'stretch W×', +sel.p.sx || 1, 0.05) + num('psz', 'stretch D×', +sel.p.sz || 1, 0.05)}</div>${PROPS[sel.p.type] && PROPS[sel.p.type].text ? `<label>Sign text <input type="text" maxlength="24" data-ptext value="${esc(sel.p.t || '')}"></label>` : ''}<div class="row"><button data-a="copy">Copy</button><button data-a="cut">Cut</button><button data-a="dup">Duplicate</button>${sel.p.type.startsWith('bp:') ? '<button data-a="editbp">Edit this build</button>' : ''}</div>`;
    if (sel.kind === 'sign') {
      const sg = sel.sg, o = sg.ov || {};
      h += `<label>Text <input type="text" maxlength="40" data-sgt value="${esc(o.t ?? sg.text)}"></label>
        <div class="grid2"><span>background</span><input type="color" data-sgbg value="${esc(o.bg || sg.bg)}"><span>letters</span><input type="color" data-sgfg value="${esc(o.fg || sg.fg)}">${num('sgs', 'size×', o.s || 1, 0.05)}${num('sgy', 'up / down', o.dy || 0, 0.1)}${num('sgr', 'turn°', (o.r || 0) * 180 / Math.PI, 1)}</div>`;
    }
    const sd = sel.kind === 'prop' && PROPS[sel.p.type] && PROPS[sel.p.type].surf;
    if (sd) {
      const p = sel.p, ty = p.type, k = p.k || sd.k;
      if (ty === 'stalls' || ty === 'pline') h += `<div class="grid2"><span>line colour</span><input type="color" data-sfg value="${esc(p.fg || sd.fg)}"></div>${ty === 'stalls' ? `<div class="muted">${Math.max(1, Math.round((+p.w || sd.w) / 2.75))} stalls. Stretch it from a red side handle to add or take away stalls.</div>` : ''}`;
      else if (ty !== 'wallsign') {
        const opts = ty === 'patch' ? [...new Set([...MATS, 'ms_walk', 'rd_lot', 'ms_trim', 'crosswalk', 'puddle'])].filter((m) => WM[m]).map((m) => [m, { asphalt: 'asphalt (Main Street alleys, most lots)', rd_lot: "rd_lot (Rosie's lot asphalt)", ms_walk: 'ms_walk (Main Street paving)' }[m] || m]).concat(gen ? gen.texKeys().map((m) => [m, 'Claude: ' + m]) : [])
          : Object.entries(DECALS).concat(['graffiti', 'posterCat', 'posterHoa'].filter((m) => WM[m]).map((m) => [m, m])).concat(gen ? gen.sprites().map(([id, n]) => ['sp:' + id, 'Claude sprite: ' + n]).concat(gen.texKeys().map((m) => [m, 'Claude texture: ' + m])) : []);
        h += `<label>${ty === 'patch' ? 'Texture' : 'Picture'} <select data-sk>${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>${ty === 'patch' ? `<div class="grid2"><span>tint</span><input type="color" data-stc value="${esc(p.c || '#ffffff')}"></div>` : ''}`;
      } else h += `<div class="grid2"><span>background</span><input type="color" data-sbg value="${esc(p.bg || sd.bg)}"><span>letters</span><input type="color" data-sfg value="${esc(p.fg || sd.fg)}"></div>`;
      const flatT = ty === 'patch' || ty === 'sidewalk' || ty === 'stalls' || ty === 'pline' || (ty === 'decal' && !p.wall);
      const lineT = ty === 'stalls' || ty === 'pline';
      h += `<div class="grid2">${num('sw', ty === 'sidewalk' || ty === 'pline' ? 'length' : 'width', +p.w || sd.w, 0.1)}${num('sd', ty === 'sidewalk' || ty === 'pline' ? 'width' : ty === 'stalls' ? 'stall length' : flatT ? 'length' : 'height', +p.d || sd.d, lineT ? 0.02 : 0.1)}${num('sy', flatT ? 'lift' : 'up', p.y !== undefined ? +p.y : ty === 'decal' && p.wall ? 1.5 : sd.y, flatT ? 0.01 : 0.1)}</div>
        ${ty === 'sidewalk' ? '<div class="muted">Drag it near a road: the kerb snaps to the road edge, and pieces snap end to end. Ctrl+D lays the next piece.</div>' : ''}
        ${ty === 'decal' ? `<label><input type="checkbox" data-swall ${p.wall ? 'checked' : ''}>On a wall (stands up, faces its front)</label>` : ''}`;
    }
    if (sel.kind === 'multi') h += `<div class="muted">Drag any of them to move them all. Arrows nudge, Q/E turn the group. Shift+click adds or drops one.</div><div class="row"><button data-a="copy">Copy</button><button data-a="cut">Cut</button>${selProps().length ? '<button data-a="dup">Duplicate</button>' : ''}</div>`;
    h += `<div class="row" style="margin-top:6px"><button data-a="rotl">⟲ 15°</button><button data-a="rotr">⟳ 15°</button>${sel.kind === 'multi' || sel.kind === 'sign' ? '' : '<button data-a="level">Level ground</button>'}</div>
      ${['group', 'col', 'added', 'sign'].includes(sel.kind) ? `<div class="row">${sel.kind === 'group' && !TER.groups[sel.g].pad ? '' : '<button data-a="copy">Copy</button>'}<button data-a="cut">Cut</button>${clip ? `<button data-a="paste">Paste ${esc(clipLabel())}</button>` : ''}</div>` : ''}
      <div class="row"><button class="warn" data-a="del">${sel.kind === 'multi' ? 'Delete all' : sel.kind === 'sign' ? (sel.sg.ov && sel.sg.ov.hide ? 'Restore' : 'Remove') : sel.kind === 'group' ? (TER.groups[sel.g].hide ? 'Restore' : 'Remove') : 'Delete'}</button>${sel.kind === 'group' || (sel.kind === 'col' && sel.m.ov) || (sel.kind === 'sign' && sel.sg.ov) ? '<button data-a="reset">Reset to original</button>' : ''}<button data-a="desel">Deselect</button></div>`;
    return h;
  }
  function tabHTML() {
    const t = S.tab, brushT = BRUSH.includes(S.tool);
    if (t === 'view') return `<h4>Show</h4>${[['cols', 'Colliders'], ['ents', 'Entities (cars, people, pickups)'], ['roads', 'Road graph'], ['lights', 'Light sources'], ['grid', 'Terrain grid'], ['labels', 'Labels']].map(([k, l]) => `<label><input type="checkbox" data-v="${k}" ${view[k] ? 'checked' : ''}>${l}</label>`).join('')}
      <h4>Stats</h4><div class="stat" id="dv-stats"></div>`;
    if (t === 'terrain') return `<h4>Brush</h4><div class="row">${[['raise', 'Raise'], ['lower', 'Lower'], ['smooth', 'Smooth'], ['flatten', 'Flatten'], ['pull', 'Push / Pull']].map(([k, l]) => `<button data-t="${k}" class="${S.tool === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${brushT ? `<label>Size <input type="range" min="2" max="60" step="1" data-b="r" value="${S.brush.r}"><span>${S.brush.r} m</span></label>${S.tool !== 'pull' ? `<label>Strength <input type="range" min="0.05" max="1.5" step="0.05" data-b="s" value="${S.brush.s}"><span>${S.brush.s.toFixed(2)}</span></label>` : ''}` : ''}
      <div class="muted">${S.tool === 'pull' ? 'Press on the ground, then drag up to lift it or down to sink it. Drag sideways to widen or narrow the hill.' : 'Hold and drag on the ground. Two fingers move the camera.'}</div>
      <h4>Whole map</h4><label>Hills <input type="range" min="0" max="2.5" step="0.05" data-amp value="${TER.settings.amp}"><span>${TER.settings.amp.toFixed(2)}×</span></label>
      <div class="row"><button data-a="resetT" class="warn">Clear sculpting</button><button data-a="day">Daylight</button></div>`;
    if (t === 'ground') {
      const L = GR.LAYERS.find((l) => l.id === S.layer) || GR.LAYERS[1];
      let h = `<div class="row"><button data-t="paint" class="${S.tool === 'paint' ? 'on' : ''}">Paint</button><button data-t="water" class="${S.tool === 'water' ? 'on' : ''}">Water</button><button data-t="wdraw" class="${S.tool === 'wdraw' ? 'on' : ''}">Draw water</button></div>`;
      if (S.tool === 'paint') h += `<h4>Surface</h4><div class="row">${GR.LAYERS.map((l) => `<button data-layer="${l.id}" class="${S.layer === l.id ? 'on' : ''}"><span style="display:inline-block;width:10px;height:10px;background:${l.sw};border:1px solid #000;margin-right:4px;vertical-align:-1px"></span>${l.label}</button>`).join('')}</div>
        <label>Size <input type="range" min="1" max="40" step="1" data-b="r" value="${S.brush.r}"><span>${S.brush.r} m</span></label>
        <label>Strength <input type="range" min="0.05" max="1.5" step="0.05" data-b="s" value="${S.brush.s}"><span>${S.brush.s.toFixed(2)}</span></label>
        <div class="muted">Hold and drag to paint ${esc(L.label.toLowerCase())}${L.id === 'grass' ? ' (clears other paint)' : ''}. Roads, lots and floors sit on top of the paint.</div>
        <div class="row" style="margin-top:6px"><button data-a="resetG">Reset paint</button><button data-a="clearG" class="warn">Clear all paint</button></div>`;
      else if (S.tool === 'wdraw') h += `<div class="muted">${S.drawPts ? `${S.drawPts.length} point(s). Keep tapping to outline the water. Tap the white first point or Finish.` : 'Tap the ground to outline a pond or river, one corner at a time.'}</div>${S.drawPts ? `<div class="row"><button data-a="drawdone" class="on" ${S.drawPts.length < 3 ? 'disabled' : ''}>Finish water</button><button data-a="drawundo">Undo point</button><button data-a="drawcancel" class="warn">Cancel</button></div>` : ''}<div class="muted">Water sits at the height of its lowest shore point and blocks walking and driving.</div>`;
      else h += `<div class="muted">Tap the lake or a pond. Drag it to move it, drag the teal corners to reshape it, drag a small dot to add a corner.</div>${inspectorHTML()}`;
      return h;
    }
    if (t === 'lights') {
      let h = `<div class="row"><button data-t="select" class="${S.tool === 'select' ? 'on' : ''}">Select / move</button><button data-a="boxsel" class="${S.boxMode ? 'on' : ''}">Box select</button><button data-t="place" class="${S.tool === 'place' ? 'on' : ''}">Place light</button></div>`;
      if (S.tool === 'place') h += `<h4>Kind</h4><div class="row">${Object.entries(LPRESETS).map(([k, v]) => `<button data-lpre="${k}" class="${S.lpre === k ? 'on' : ''}"><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:${hex(v.c)};margin-right:4px"></span>${v.label}</button>`).join('')}</div>
        <div class="muted">Tap the ground to place it, then fine-tune it below. For a lamp post with a pole, use Objects > Place > Street lamp.</div>`;
      else h += `<div class="muted">Lights near the camera show as dots in their own colour. Drag one to move it. Switch to daylight off (night) to see them.</div>`;
      const s = S.sel;
      if (s && s.kind === 'multi') h += inspectorHTML();
      else if (s && s.kind === 'light') {
        const L = s.L, hl = lightHalo.get(L), orig = ORIG.includes(L);
        h += `<h4>${orig ? 'Light' : 'Your light'}</h4>
          <div class="grid2">${num('lx', 'x', L.x)}${num('lz', 'z', L.z)}${num('ly', 'height', L.y)}<span>colour</span><input type="color" data-lc value="${hex(L.c)}"></div>
          <label>Brightness <input type="range" min="0" max="3" step="0.05" data-li value="${L.i}"><span>${(+L.i).toFixed(2)}</span></label>
          ${hl ? `<label>Glow <input type="range" min="0" max="8" step="0.1" data-lg value="${hl.s}"><span>${hl.s.toFixed(1)}</span></label>` : ''}
          <label><input type="checkbox" data-la ${L.always ? 'checked' : ''}>On in the daytime too</label>
          <label><input type="checkbox" data-lf ${L.flicker ? 'checked' : ''}>Flicker</label>
          <div class="row"><button class="warn" data-a="del">Delete</button>${orig ? '<button data-a="lreset">Reset to original</button>' : ''}<button data-a="desel">Deselect</button></div>`;
      }
      return h;
    }
    if (t === 'roads') {
      let h = `<div class="row">${[['select', 'Select / move'], ['draw', 'Draw'], ['upgrade', 'Upgrade'], ['bulldoze', 'Bulldoze']].map(([k, l]) => `<button data-t="${k}" class="${S.tool === k ? 'on' : ''}${k === 'bulldoze' ? ' warn' : ''}">${l}</button>`).join('')}</div>`;
      const typeRow = `<div class="row">${RTYPES.map(([k, l]) => `<button data-rt="${k}" class="${S.roadType === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <label>Width <input type="range" min="1" max="24" step="0.5" data-rw value="${S.roadW}"><span>${S.roadW} m</span></label>
        ${RD.isPath(S.roadType) ? '' : `<label><input type="checkbox" data-rsw ${S.roadSw ? 'checked' : ''}>Sidewalks both sides</label>`}`;
      if (S.tool === 'draw') h += `<h4>Shape</h4><div class="row">${[['straight', 'Straight'], ['curve', 'Curve'], ['free', 'Freeform']].map(([k, l]) => `<button data-rm="${k}" class="${S.roadMode === k ? 'on' : ''}">${l}</button>`).join('')}<button data-a="rsnap" class="${S.roadSnap ? 'on' : ''}">Snap ${S.roadSnap ? 'on' : 'off'}</button></div>
        <h4>Road</h4>${typeRow}
        <div class="muted">${S.roadLast < 0 ? 'Click open ground, a road or a road point to start.' : S.roadMode === 'curve' && !S.curveCtl ? 'Click where the curve bends.' : 'Click to lay road. Ending on a road or point joins it and stops. Click the white point, Done or Enter to stop.'}
        Green = it will join there. Snap: angles in 15° steps from the road you grow from, 2 m lengths. Crossing a road makes a junction.</div>
        ${S.roadLast >= 0 ? '<div class="row"><button data-a="roaddone" class="on">Done</button></div>' : ''}`;
      else if (S.tool === 'upgrade') h += `<h4>Change roads to</h4>${typeRow}<div class="muted">Click a road to give it this type and width.</div>`;
      else if (S.tool === 'bulldoze') h += `<div class="muted">Click a road to remove it, or a pink point to remove it with every road that meets there. Ctrl+Z brings it back.</div>`;
      else h += `<div class="muted">Drag a pink point to bend a road. Tap a road to pick it.</div>`;
      const s = S.sel;
      if (s && s.kind === 'edge' && EDGES[s.k]) {
        const e = EDGES[s.k], T = RD.etype(e), L = Math.hypot(NODES[e.b].x - NODES[e.a].x, NODES[e.b].z - NODES[e.a].z);
        h += `<h4>Road</h4><div class="stat">${({ hwy: 'Highway', dirt: 'Dirt road', paved: 'Paved road', path: 'Trail', walk: 'Walkway' })[T]} · ${L.toFixed(0)} m long</div>
          <div class="row">${RTYPES.map(([k, l]) => `<button data-et="${k}" class="${T === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <div class="grid2">${num('rw', 'width', e.w, 0.5)}</div>
          ${RD.isPath(T) ? '' : `<label><input type="checkbox" data-ent ${e.nt ? '' : 'checked'}>Traffic drives here</label><label><input type="checkbox" data-esw ${e.sw ? 'checked' : ''}>Sidewalks both sides</label>`}
          <div class="row"><button data-a="splitroad">Add a bend point</button><button class="warn" data-a="delroad">Delete road</button><button data-a="desel">Deselect</button></div>`;
      } else if (s && s.kind === 'node' && NODES[s.i]) {
        const n = NODES[s.i], d = deg(s.i);
        h += `<h4>Road point</h4><div class="stat">${d} road(s) meet here</div><div class="grid2">${num('nx', 'x', n.x)}${num('nz', 'z', n.z)}</div>
          ${d === 1 ? `<label><input type="checkbox" data-nb ${n.bulb ? 'checked' : ''}>Cul-de-sac (round end)</label>` : ''}
          ${d >= 3 ? `<label><input type="checkbox" data-ncw ${n.cw ? 'checked' : ''}>Crosswalks</label>` : ''}
          <div class="row"><button data-a="drawfrom">Draw a road from here</button><button class="warn" data-a="delnode">${d === 2 && !n.bulb ? 'Remove point (keep road)' : 'Delete point and its roads'}</button></div>`;
      }
      h += `<div class="row" style="margin-top:8px"><button data-a="resetR" class="warn">Reset all roads</button></div>`;
      return h;
    }
    if (t === 'objects') {
      const builds = Object.entries(bps);
      return `<div class="row"><button data-t="select" class="${S.tool === 'select' ? 'on' : ''}">Select / move</button><button data-a="boxsel" class="${S.boxMode ? 'on' : ''}">Box select</button><button data-t="place" class="${S.tool === 'place' ? 'on' : ''}">Place</button><button data-a="both" class="${S.both ? 'on' : ''}" title="Pick objects and colliders together">Objects + colliders</button></div>
      ${snapHTML()}
      ${clip ? `<div class="row"><button data-a="paste">Paste ${esc(clipLabel())} here</button></div>` : ''}
      ${S.tool === 'place' ? `${CATS.map((c) => `<h4>${c}</h4><div class="row">${Object.entries(PROPS).filter(([, d]) => d.cat === c).map(([k, d]) => `<button data-pr="${k}" class="${S.prop === k ? 'on' : ''}">${d.label}</button>`).join('')}${c === 'Surfaces' ? Object.entries(PAD_PRESETS).map(([k, d]) => `<button data-pr="${k}" class="${S.prop === k ? 'on' : ''}">${d.label}</button>`).join('') : ''}</div>`).join('')}
        ${gen && gen.sprites().length ? `<h4>Your sprites</h4><div class="row">${gen.sprites().map(([id, n]) => `<button data-pr="sp:${id}" class="${S.prop === 'sp:' + id ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>` : ''}
        <h4>Your builds</h4>${builds.length ? `<div class="row">${builds.map(([id, b]) => `<button data-pr="bp:${id}" class="${S.prop === 'bp:' + id ? 'on' : ''}">${esc(b.name)}</button>`).join('')}</div>` : '<div class="muted">None yet. Make one in the Build tab.</div>'}
        <div class="muted">Tap the ground to place it.</div>` : '<div class="muted">Tap a building, tree, prop or sign. Drag it to move it, pull a side handle to stretch or crop it from that side, or turn it. Surfaces (Place) has ground textures, decals and sign boards.</div>'}
      ${inspectorHTML()}`;
    }
    if (t === 'colliders') return `<div class="row"><button data-t="select" class="${S.tool === 'select' ? 'on' : ''}">Select / edit</button><button data-a="boxsel" class="${S.boxMode ? 'on' : ''}">Box select</button><button data-t="add" class="${S.tool === 'add' ? 'on' : ''}">Add</button><button data-a="both" class="${S.both ? 'on' : ''}" title="Pick objects and colliders together">Objects + colliders</button></div>
      ${S.tool === 'add' ? `<div class="row"><button data-c="box" class="${S.colShape === 'box' ? 'on' : ''}">Box</button><button data-c="circle" class="${S.colShape === 'circle' ? 'on' : ''}">Round</button><button data-c="draw" class="${S.colShape === 'draw' ? 'on' : ''}">Draw shape</button></div>${S.colShape === 'draw' ? `<div class="muted">${S.drawPts ? `${S.drawPts.length} point(s). Keep tapping to add corners. Tap the white first point or Finish to close the shape.` : 'Tap the ground to drop corners, one at a time.'}</div>${S.drawPts ? `<div class="row"><button data-a="drawdone" class="on" ${S.drawPts.length < 3 ? 'disabled' : ''}>Finish shape</button><button data-a="drawundo">Undo point</button><button data-a="drawcancel" class="warn">Cancel</button></div>` : ''}` : '<div class="muted">Tap the ground to add one.</div>'}` : '<div class="muted">Tap a collider. Drag it to move it, pull the handles to resize, raise or turn it.</div>'}
      ${inspectorHTML()}`;
    if (t === 'build') {
      if (!S.bp || !bps[S.bp]) {
        const builds = Object.entries(bps);
        return `<div class="row"><button data-a="newbp" class="on">+ New build</button></div>
        <h4>Your builds</h4>${builds.length ? `<div class="list">${builds.map(([id, b]) => `<div class="row"><button data-bp="${id}" style="flex:1">${esc(b.name)} <span class="muted">(${b.parts.length} parts, ${props.filter((p) => p.type === 'bp:' + id).length} placed)</span></button><button data-placebp="${id}">Place</button><button class="warn" data-delbp="${id}">✕</button></div>`).join('')}</div>` : '<div class="muted">Make your own objects out of parts: a shed, a sign, a dock, a ramp... Place a build as many times as you like; editing it updates every copy.</div>'}`;
      }
      const bp = bps[S.bp], pt = bp.parts[S.part];
      return `<div class="row"><button data-a="donebp">← All builds</button><button data-placebp="${S.bp}">Place copies</button></div>
      <label>Name <input type="text" data-bpname value="${esc(bp.name)}"></label>
      <label><input type="checkbox" data-bpsolid ${bp.solid !== false ? 'checked' : ''}>Solid (gets a collider)</label>
      <h4>Add part</h4><div class="row">${Object.entries(SHAPES).map(([k, l]) => `<button data-addpart="${k}">${l}</button>`).join('')}</div>
      <h4>Parts</h4><div class="row">${bp.parts.map((p, i) => `<button data-part="${i}" class="${i === S.part ? 'on' : ''}">${i + 1}. ${SHAPES[p.sh] || p.sh}</button>`).join('')}</div>
      ${pt ? `<h4>Part ${S.part + 1}</h4>
        <div class="row"><select data-pf="sh">${Object.entries(SHAPES).map(([k, l]) => `<option value="${k}" ${pt.sh === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select data-pf="key">${[...MATS.filter((k) => WM[k]), ...(gen ? gen.texKeys() : [])].map((k) => `<option value="${k}" ${pt.key === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
        <input type="color" data-pf="col" value="${hex(pt.col)}"></div>
        <div class="grid2">${num('px', 'x', pt.x)}${num('pz', 'z', pt.z)}${num('py', 'up', pt.y)}${num('pry', 'turn°', (pt.ry || 0) * 180 / Math.PI, 1)}${num('pw', 'width', pt.w)}${num('pd', 'depth', pt.d)}${num('ph', 'height', pt.h)}</div>
        <div class="row" style="margin-top:4px"><button data-a="duppart">Duplicate</button><button class="warn" data-a="delpart">Delete part</button></div>` : '<div class="muted">Tap a part in the world or in the list.</div>'}`;
    }
    if (t === 'gen') return gen ? gen.html() : '';
    if (t === 'save') return `<div class="stat dv-status">${esc(status)}</div>
      <div class="row" style="margin-top:6px"><button data-a="saveworld" class="on">Save to world</button></div>
      <div class="muted">Saves to Claude now and downloads the world file (maple-grove-world.json). Send that file to Claude, or say "pull the dev world", and it goes into the game for everyone.${BAKED && bakedAt('edits') ? ` This build's world: ${new Date(bakedAt('edits')).toLocaleString()}.` : ''}</div>
      <div class="row" style="margin-top:6px"><button data-a="save">Save now</button><button data-a="undo">Undo</button>${S.editing ? '<button data-a="play">Play from here</button>' : ''}</div>
      <div class="muted" style="margin-top:6px">Your terrain, moved objects, colliders, props and builds are stored with the game, so Claude can read them too.</div>
      <h4>Stats</h4><div class="stat" id="dv-stats"></div>`;
    return '';
  }
  function renderPanel() {
    panel.classList.toggle('open', S.open);
    try { localStorage.setItem('mg-dev-view', JSON.stringify(view)); } catch (e) { /* storage blocked */ }
    hint.textContent = (HINTS[S.tab] || '') + '  ·  Right drag orbit · wheel zoom · WASD pan · arrows nudge · Ctrl+C/X/V/D copy, cut, paste, duplicate · G grid · Ctrl+Z undo · 1-9 tabs';
    if (!S.open) return;
    const body = panel.querySelector('.dv-body'), sc = body ? body.scrollTop : 0;
    panel.classList.toggle('min', !!S.min);
    panel.innerHTML = `
      <div class="dv-head" data-a="min"><b>DEV${S.editing ? ' · EDITING' : ''}</b><button data-a="edit" class="${S.editing ? 'on' : ''}">${S.editing ? 'Done' : 'Edit world'}</button><button data-a="close">×</button></div>
      <div class="dv-tabs">${TABS.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="dv-body">${tabHTML()}</div>
      <div class="save"><span class="dv-status">${esc(status)}</span>${S.editing ? '<button data-a="undo">Undo</button>' : ''}</div>`;
    const b = panel.querySelector('.dv-body'); if (b) b.scrollTop = sc;
  }
  panel.addEventListener('click', (e) => {
    const t = e.target.closest('button,[data-a]'); if (!t) return;
    const d = t.dataset, a = d.a;
    if (a === 'min') { if (e.target === t || e.target.tagName === 'B') { S.min = !S.min; renderPanel(); } return; }
    if (a === 'close') { e.stopPropagation(); toggleOpen(); return; }
    if (a === 'edit') { e.stopPropagation(); setEditing(!S.editing); return; }
    if (d.tab) { setTab(d.tab); return; }
    if (d.t) { S.boxMode = false; if (S.roadLast >= 0 && d.t !== 'draw') finishRoad(); S.tool = d.t; if (S.tool !== 'select' && S.tool !== 'water') S.sel = null; if (S.tool !== 'add' && S.tool !== 'wdraw') S.drawPts = null; dirtyOverlay(); }
    if (d.c) { S.colShape = d.c; if (d.c !== 'draw') S.drawPts = null; }
    if (d.layer) S.layer = d.layer;
    if (d.lpre) S.lpre = d.lpre;
    if (a === 'lreset' && S.sel && S.sel.kind === 'light') { pushUndo(); resetLight(S.sel.L); markDirty('e'); dirtyOverlay(); }
    if (d.rt) { S.roadType = d.rt; S.roadW = RD.DEFAULT_W[d.rt]; }
    if (d.rm) { S.roadMode = d.rm; S.curveCtl = null; }
    if (a === 'rsnap') S.roadSnap = !S.roadSnap;
    if (d.et && S.sel && S.sel.kind === 'edge' && EDGES[S.sel.k]) { pushUndo(); const e = EDGES[S.sel.k]; RD.setType(e, d.et); e.w = RD.DEFAULT_W[d.et]; e.nt = RD.isPath(d.et) ? true : e.nt && !RD.isPath(RD.etype(e)); roadsDone(); }
    if (a === 'roaddone') { finishRoad(); return; }
    if (a === 'delroad' && S.sel && S.sel.kind === 'edge') { deleteEdge(S.sel.k); return; }
    if (a === 'delnode' && S.sel && S.sel.kind === 'node') { deleteNode(S.sel.i); return; }
    if (a === 'splitroad' && S.sel && S.sel.kind === 'edge') { pushUndo(); const e = EDGES[S.sel.k]; const i = splitEdge(S.sel.k, (NODES[e.a].x + NODES[e.b].x) / 2, (NODES[e.a].z + NODES[e.b].z) / 2); S.sel = { kind: 'node', i }; roadsDone(); }
    if (a === 'drawfrom' && S.sel && S.sel.kind === 'node') { S.roadLast = S.sel.i; S.tool = 'draw'; }
    if (a === 'resetR' && confirm('Put every road back the way the map was built?')) { pushUndo(); applyRoads(null); S.sel = null; S.roadLast = -1; markDirty('e'); }
    if (a === 'resetG' && confirm('Put the ground paint back to how the map started (sandy lake shore)?')) { pushUndo(); GR.resetPaint(); markDirty('g'); }
    if (a === 'clearG' && confirm('Remove all ground paint?')) { pushUndo(); GR.clearPaint(); markDirty('g'); }
    if (d.pr) S.prop = d.pr;
    if (d.bp) { editBp(d.bp); return; }
    if (d.placebp) { S.prop = 'bp:' + d.placebp; S.bp = null; S.part = -1; bpInst = null; setTab('objects'); S.tool = 'place'; renderPanel(); return; }
    if (d.delbp) { deleteBp(d.delbp); return; }
    if (d.addpart) { addPart(d.addpart); return; }
    if (d.part !== undefined) { S.part = +d.part; dirtyOverlay(); }
    if (a === 'newbp') { newBp(); return; }
    if (a === 'donebp') { S.bp = null; S.part = -1; bpInst = null; dirtyOverlay(); }
    if (a === 'editbp' && S.sel && S.sel.kind === 'prop') { editBp(S.sel.p.type.slice(3), S.sel.p); return; }
    if (a === 'duppart') { dupPart(); return; }
    if (a === 'delpart') { delPart(); return; }
    if (a === 'rotl' || a === 'rotr') { pushUndo(); rotSel(a === 'rotl' ? Math.PI / 12 : -Math.PI / 12); markDirty('e'); }
    if (a === 'level') levelUnderSel();
    if (a === 'drawdone') { finishDraw(); return; }
    if (a === 'drawundo' && S.drawPts) { S.drawPts.pop(); if (!S.drawPts.length) S.drawPts = null; }
    if (a === 'drawcancel') S.drawPts = null;
    if (a === 'delvtx') { removeVertex(); return; }
    if (a === 'del') deleteSel();
    if (a === 'reset') resetSel();
    if (a === 'desel') { S.sel = null; dirtyOverlay(); }
    if (a === 'resetT') { if (confirm('Clear all hand-sculpted terrain?')) { pushUndo(); TER.delta.fill(0); TER.recompute(); markDirty('t'); } }
    if (a === 'day') setClock && setClock(12);
    if (a === 'undo') { doUndo(); return; }
    if (a === 'play') { playHere(); return; }
    if (a === 'save') { saveTimer = 0; saveNow(); }
    if (a === 'saveworld') { saveWorld(); return; }
    if (a === 'copy') copySel();
    if (a === 'cut') copySel(true);
    if (a === 'dup') { duplicateSel(); return; }
    if (a === 'paste') { pasteAt(S.hoverPt || { x: cam.x, z: cam.z }); return; }
    if (d.snap !== undefined) S.snap = +d.snap;
    if (a === 'snaproad') S.snapRoad = !S.snapRoad;
    if (a === 'both') { S.both = !S.both; S.tool = 'select'; }
    if (a === 'boxsel') { S.boxMode = !S.boxMode; S.tool = 'select'; }
    if (gen && S.tab === 'gen' && gen.click(t, d)) return;
    renderPanel();
  });
  panel.addEventListener('change', (e) => {
    const t = e.target, d = t.dataset;
    if (d.v) { view[d.v] = t.checked; dirtyOverlay(); renderPanel(); return; }
    if (S.sel && S.sel.kind === 'light' && (d.lc !== undefined || d.li !== undefined || d.lg !== undefined || d.la !== undefined || d.lf !== undefined || ['lx', 'lz', 'ly'].includes(d.f))) {
      const L = S.sel.L; pushUndo(); detachLight(L);
      if (d.lc !== undefined) setLightColor(L, parseInt(t.value.slice(1), 16));
      if (d.li !== undefined) L.i = parseFloat(t.value);
      if (d.lg !== undefined) { const hl = lightHalo.get(L); if (hl) hl.s = parseFloat(t.value); }
      if (d.la !== undefined) L.always = t.checked;
      if (d.lf !== undefined) L.flicker = t.checked;
      if (d.f) { const v = parseFloat(t.value); if (isFinite(v)) L[d.f === 'lx' ? 'x' : d.f === 'lz' ? 'z' : 'y'] = d.f === 'ly' ? Math.max(0.2, v) : v; }
      syncLight(L); lightsChanged(); markDirty('e'); dirtyOverlay(); renderPanel(); return;
    }
    if (d.esw !== undefined && S.sel && S.sel.kind === 'edge') { pushUndo(); if (t.checked) EDGES[S.sel.k].sw = true; else delete EDGES[S.sel.k].sw; roadsDone(); renderPanel(); return; }
    if (d.rsw !== undefined) { S.roadSw = t.checked; renderPanel(); return; }
    if (d.ent !== undefined && S.sel && S.sel.kind === 'edge') { pushUndo(); EDGES[S.sel.k].nt = !t.checked; roadsDone(); renderPanel(); return; }
    if (d.nb !== undefined && S.sel && S.sel.kind === 'node') { pushUndo(); NODES[S.sel.i].bulb = t.checked ? 9 : 0; roadsDone(); renderPanel(); return; }
    if (d.ncw !== undefined && S.sel && S.sel.kind === 'node') { pushUndo(); NODES[S.sel.i].cw = t.checked; roadsDone(); renderPanel(); return; }
    if (d.rw !== undefined && !d.f) { S.roadW = parseFloat(t.value); renderPanel(); return; }
    if (d.f && ['rw', 'nx', 'nz'].includes(d.f) && S.sel) {
      const v = parseFloat(t.value); if (!isFinite(v)) return;
      pushUndo();
      if (d.f === 'rw' && S.sel.kind === 'edge') EDGES[S.sel.k].w = Math.max(1, Math.min(24, v));
      if (S.sel.kind === 'node') NODES[S.sel.i][d.f === 'nx' ? 'x' : 'z'] = v;
      roadsDone(); renderPanel(); return;
    }
    if (d.amp !== undefined) { pushUndo(); TER.settings.amp = parseFloat(t.value); TER.computeBase(); TER.recompute(); markDirty('t'); renderPanel(); return; }
    if (d.ptext !== undefined && S.sel && S.sel.kind === 'prop') { pushUndo(); S.sel.p.t = t.value.slice(0, 24).toUpperCase(); rebuildPropMesh(S.sel.p); markDirty('e'); renderPanel(); return; }
    if (S.sel && S.sel.kind === 'sign' && (d.sgt !== undefined || d.sgbg !== undefined || d.sgfg !== undefined || ['sgs', 'sgy', 'sgr'].includes(d.f))) {
      pushUndo(); const sg = S.sel.sg, o = signOv(sg), v = parseFloat(t.value);
      if (d.sgt !== undefined) o.t = t.value.slice(0, 40);
      if (d.sgbg !== undefined) o.bg = t.value; if (d.sgfg !== undefined) o.fg = t.value;
      if (d.f === 'sgs' && isFinite(v)) o.s = Math.max(0.2, Math.min(6, v));
      if (d.f === 'sgy' && isFinite(v)) o.dy = v;
      if (d.f === 'sgr' && isFinite(v)) o.r = v * Math.PI / 180;
      syncSign(sg); markDirty('e'); dirtyOverlay(); renderPanel(); return;
    }
    if (d.mlc !== undefined && S.sel) { recolourLines(t.value); return; }
    if (S.sel && S.sel.kind === 'prop' && (d.sk !== undefined || d.sbg !== undefined || d.sfg !== undefined || d.stc !== undefined || d.swall !== undefined || ['sw', 'sd', 'sy'].includes(d.f))) {
      pushUndo(); const p = S.sel.p, v = parseFloat(t.value);
      if (d.sk !== undefined) p.k = t.value;
      if (d.stc !== undefined) p.c = t.value;
      if (d.sbg !== undefined) p.bg = t.value; if (d.sfg !== undefined) p.fg = t.value;
      if (d.swall !== undefined) { p.wall = t.checked ? 1 : 0; if (!p.wall) delete p.y; }
      if (d.f === 'sw' && isFinite(v)) p.w = Math.max(0.1, Math.min(80, v));
      if (d.f === 'sd' && isFinite(v)) p.d = Math.max(0.1, Math.min(80, v));
      if (d.f === 'sy' && isFinite(v)) p.y = Math.max(-1, Math.min(30, v));
      rebuildPropMesh(p); if (p.type === 'sidewalk') snapProp(p, p.x, p.z); markDirty('e'); dirtyOverlay(); renderPanel(); return;
    }
    if (d.f === 'rgap') { S.roadGap = Math.max(0, Math.min(6, parseFloat(t.value) || 0)); renderPanel(); return; }
    if (gen && S.tab === 'gen' && gen.change(t, d)) return;
    if (d.bpname !== undefined && S.bp) { pushUndo(); bps[S.bp].name = t.value.slice(0, 40) || 'My build'; markDirty('e'); renderPanel(); return; }
    if (d.bpsolid !== undefined && S.bp) { pushUndo(); bps[S.bp].solid = t.checked; refreshBp(S.bp); markDirty('e'); return; }
    if (d.pf && S.bp && S.part >= 0) {
      pushUndo(); const pt = bps[S.bp].parts[S.part];
      if (d.pf === 'col') pt.col = parseInt(t.value.slice(1), 16); else pt[d.pf] = t.value;
      refreshBp(S.bp); markDirty('e'); renderPanel(); return;
    }
    if (d.f) {
      const v = parseFloat(t.value); if (!isFinite(v)) return;
      const k = d.f;
      const PF = { px: 'x', pz: 'z', py: 'y', pw: 'w', pd: 'd', ph: 'h', pry: 'ry' };
      if (PF[k] && S.bp && S.part >= 0) {
        pushUndo(); const pt = bps[S.bp].parts[S.part], f = PF[k];
        pt[f] = f === 'ry' ? v * Math.PI / 180 : ['w', 'd', 'h'].includes(f) ? Math.max(0.02, v) : v;
        refreshBp(S.bp); markDirty('e'); renderPanel(); return;
      }
      const s = S.sel; if (!s) return;
      pushUndo();
      if (s.kind === 'group') {
        const Q = TER.ownGroup(TER.groups[s.g]); if (k === 'gs') Q.s = Math.max(0.2, Math.min(5, v)); if (k === 'gr') Q.r = v * Math.PI / 180;
        if ((k === 'gw' || k === 'gd') && v > 0.1) {   // new width / depth in metres, kept on its middle
          const { q, base } = groupBox(s.g); if (q.kind === 'box') {
            if (!stretchedG(Q)) Q.sa = base;
            const al = Math.abs(Math.cos(q.rot - Q.r - Q.sa)) > 0.7, f = v / (k === 'gw' ? q.w : q.d), ax = (k === 'gw') === al ? 'sx' : 'sz';
            Q[ax] = Math.max(0.1, Math.min(20, (Q[ax] || 1) * f)); TER.applyGroups(); const q1 = groupBox(s.g).q; Q.dx += q.cx - q1.cx; Q.dz += q.cz - q1.cz;
          }
        }
        TER.applyGroups();
      }
      else if (s.kind === 'prop') { if (k === 's') s.p.s = Math.max(0.15, Math.min(8, v)); if (k === 'pr') s.p.r = v * Math.PI / 180; if (k === 'psx') s.p.sx = Math.max(0.1, Math.min(20, v)); if (k === 'psz') s.p.sz = Math.max(0.1, Math.min(20, v)); syncProp(s.p); TER.applyColliders(); }
      else {
        const q = s.kind === 'col' ? TER.liveCanon(s.m) : s.a.q;
        q[k] = k === 'rot' ? v * Math.PI / 180 : ['w', 'd', 'r', 'h'].includes(k) ? Math.max(0.05, v) : v;
        if (s.kind === 'col') s.m.ov = TER.unxformCanon(q, TER.groups[s.m.grp]);
        TER.applyColliders();
      }
      markDirty('e'); dirtyOverlay(); renderPanel();
    }
  });
  panel.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.b) { S.brush[t.dataset.b] = parseFloat(t.value); const sp = t.nextElementSibling; if (sp) sp.textContent = t.dataset.b === 'r' ? `${S.brush.r} m` : S.brush.s.toFixed(2); }
    if ((t.dataset.li !== undefined || t.dataset.lg !== undefined) && S.sel && S.sel.kind === 'light') {
      const v = parseFloat(t.value), sp = t.nextElementSibling;
      if (t.dataset.li !== undefined) { S.sel.L.i = v; if (sp) sp.textContent = v.toFixed(2); }
      else { const hl = lightHalo.get(S.sel.L); if (hl) { hl.s = v; syncLight(S.sel.L); } if (sp) sp.textContent = v.toFixed(1); }
    }
    if (t.dataset.rw !== undefined && !t.dataset.f) { const sp = t.nextElementSibling; if (sp) sp.textContent = t.value + ' m'; }
    if (t.dataset.amp !== undefined) { const sp = t.nextElementSibling; if (sp) sp.textContent = parseFloat(t.value).toFixed(2) + '×'; }
  });

  // ---------------- per frame ----------------
  let statT = 0, fpsN = 0, fpsT = 0, fps = 0;
  function editorCamera(dt) {
    if (!S.editing) return false;
    const sp = cam.dist * 0.9 * dt, fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    if (held.has('w') || held.has('arrowup')) { cam.x -= fx * sp; cam.z -= fz * sp; }
    if (held.has('s') || held.has('arrowdown')) { cam.x += fx * sp; cam.z += fz * sp; }
    if (held.has('a') || held.has('arrowleft')) { cam.x -= fz * sp; cam.z += fx * sp; }
    if (held.has('d') || held.has('arrowright')) { cam.x += fz * sp; cam.z -= fx * sp; }
    const ty = TER.heightAt(cam.x, cam.z) + 0.5;
    camera.position.set(cam.x + fx * Math.cos(cam.pitch) * cam.dist, ty + Math.sin(cam.pitch) * cam.dist, cam.z + fz * Math.cos(cam.pitch) * cam.dist);
    camera.position.y = Math.max(camera.position.y, TER.heightAt(camera.position.x, camera.position.z) + 1);
    camera.lookAt(cam.x, ty, cam.z);
    camera.userData.noLift = true;
    if (scene.fog) { scene.fog.near = 120 + cam.dist; scene.fog.far = 500 + cam.dist * 2; }
    if (stroke && stroke.paint) { GR.paint(S.layer, stroke.pt.x, stroke.pt.z, S.brush.r, Math.min(1, S.brush.s * dt * 14)); markDirty('g'); }
    else if (stroke && !stroke.pull) brush(stroke.pt, dt);
    return true;
  }
  if (o.renderer) o.renderer.info.autoReset = false;
  const lastInfo = { calls: 0, tris: 0 };
  function frame(dt) {
    if (o.renderer) { lastInfo.calls = o.renderer.info.render.calls; lastInfo.tris = o.renderer.info.render.triangles; o.renderer.info.reset(); }
    fpsN++; fpsT += dt; if (fpsT >= 0.5) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
    if (saveTimer > 0 && (saveTimer -= dt) <= 0) saveNow();
    const vis = S.open;
    colL.visible = vis && view.cols; entL.visible = vis && view.ents; roadL.visible = vis && view.roads; lightL.visible = vis && view.lights; gridM.visible = vis && (view.grid || (S.editing && S.tab === 'terrain'));
    selL.visible = S.editing;
    if (overlayT > 0 && (overlayT -= dt) <= 0) overlayDirty = true;
    if (overlayDirty && vis) { overlayDirty = false; rebuildColliders(); rebuildRoads(); rebuildLights(); rebuildSel(); }
    else if (S.editing && drag && ['move', 'handle', 'part'].includes(drag.mode)) rebuildSel();
    if (vis && view.ents) updateEntities();
    // handles: while one is dragged keep using the handle object grabbed at the start (its drag closure holds the start shape)
    if (!dragHandle) buildHandles();
    else { buildHandles(); }
    drawHandles();
    // brush ring
    const ringAt = S.editing && (S.tab === 'terrain' || (S.tab === 'ground' && S.tool === 'paint')) ? (stroke && stroke.pull ? stroke.pt : S.hoverPt) : null;
    if (S.editing && S.tab === 'roads' && S.tool === 'draw') rebuildSel();
    if (!(S.editing && S.tab === 'roads' && S.tool === 'draw')) S.roadQ = null;
    ringL.visible = !!ringAt;
    if (ringAt) {
      const P2 = [], C2 = [], c = ringAt, R = S.brush.r;
      for (let i = 0; i < 40; i++) { const a0 = i / 40 * 6.283, a1 = (i + 1) / 40 * 6.283, x0 = c.x + Math.cos(a0) * R, z0 = c.z + Math.sin(a0) * R, x1 = c.x + Math.cos(a1) * R, z1 = c.z + Math.sin(a1) * R; pushSeg(P2, C2, [x0, TER.heightAt(x0, z0) + 0.15, z0], [x1, TER.heightAt(x1, z1) + 0.15, z1], 0xffffff); }
      const y = TER.heightAt(c.x, c.z); pushSeg(P2, C2, [c.x, y, c.z], [c.x, y + 3, c.z], 0xffffff);
      setLines(ringL, P2, C2);
    }
    if (vis && (statT -= dt) <= 0) {
      statT = 0.5;
      const el = document.getElementById('dv-stats');
      if (el) {
        const tx = S.editing ? cam.x : P.x, tz = S.editing ? cam.z : P.z;
        el.textContent = `${fps.toFixed(0)} fps · ${lastInfo.calls} draws · ${(lastInfo.tris / 1000).toFixed(0)}k tris\n${S.editing ? 'camera' : 'cat'} ${tx.toFixed(1)}, ${tz.toFixed(1)} · ground ${TER.heightAt(tx, tz).toFixed(2)} m\n${TER.colModel.filter((m) => !m.del).length + TER.extraCols.length} colliders · ${TER.groups.length - 1} movable objects · ${props.length} props · ${Object.keys(bps).length} builds`;
      }
    }
  }
  if (EDITOR) gen = makeGen({
    bps, nid, toast, esc, mats: () => MATS.filter((k) => WM[k]),
    changed: () => { if (S.tab === 'gen') renderPanel(); },
    dirty: () => { markDirty('e'); for (const p of props) if (p.type.startsWith('sp:') || p.type.startsWith('bp:')) rebuildPropMesh(p); TER.applyColliders(); },
    onObject: (id) => { S.prop = 'bp:' + id; setTab('objects'); S.tool = 'place'; renderPanel(); },
    placeSprite: (id) => { S.prop = 'sp:' + id; setTab('objects'); S.tool = 'place'; renderPanel(); },
  });
  else if (BAKED && BAKED.edits && BAKED.edits.gen) gen = makeGen({ bps, nid, toast, esc, mats: () => [], changed() {}, dirty() {}, onObject() {}, placeSprite() {}, noSample: true });
  renderPanel();
  startLoad().catch((err) => setStatus('Could not load saved world: ' + (err && err.message)));
  window.__devcam = cam; window.__dev = { clickList,
    pickAll, groupBox, propShape, recolourLines, renderPanel, signs: SIGNS, signPick, syncSign, finishBox, selItems, rotSel, moveSel, deleteSel, S, view, props, bps, pick, groundPoint, TER, GR, RD, NODES, EDGES, setTab, newBp, addPart, camera, lights, addLight, lightsDoc, setClock, placeProp, copySel, pasteAt, duplicateSel, snapProp, nudge, roadClick, snapRoadPt, bulldoze, upgradeRoad, finishRoad, saveWorld, serializeEdits, applyEdits, get gen() { return gen; }, get handles() { return handles; } };
  return {
    camera: editorCamera,
    frame,
    after: placeLabels,
    get editing() { return S.editing; },
    get open() { return S.open; },
    save: saveNow,
    serializeEdits,
  };
}
