// Agartha for Maple Grove: Off Leash (2026-11-29, diet: "a portal in the forest to travel to agartha").
// A ring of carved stone hides in a clearing in the Hollow Woods (world.js GATE_SPOT), filled with a slow swirl of
// golden light. Walk into it and Goobles drops into Agartha, the world inside the world: the ground curves up all round
// like the inside of a bowl, the far side of the inner earth hangs overhead in the haze, and the small inner sun burns at
// the top of the sky. A stepped temple with a Vril crystal, crystal spires, giant mushrooms, broken columns. Elder Ommu,
// Keeper of the Vril, wants his seven Vril stones back (quest log: "The Seven Vril Stones"). A matching gate leads home.
//
// The land is a code-only room in interiors.js (rendered on layer 1 far off the map, built on first visit), so it costs
// nothing while the player is in town. Everything is procedural: geometry and shaders in code, no models or textures.
// Outdoors the gate is 4 draw calls and is hidden when the camera is over 150 m away.
// Wired into game.js by tools/agartha-hooks.mjs. Own save key mg-agartha-v1. Debug: window.__AGARTHA
// (.tp() to the gate, .go() straight in, .back(), .stones() collects all, .reset(), .S, .SV, .state()).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lambert, basic } from './gfx.js';
import { colliders, lights, colTop, GATE_SPOT } from './world.js';
import { heightAt, setFloorProvider } from './terrain.js';
import * as INTM from './interiors.js';

const KEY = 'mg-agartha-v1';
const ROOM = 'agartha';
const ELDER = 'ELDER OMMU';
const COL = '#ffc861';
const R_WALK = 41.5;                       // the cat stays inside this radius (the bowl gets steep past it)
const GATE_Z = 31;                         // the gate home, on the +z axis; the cat arrives just in front of it
const NORTH_Z = -31;                       // the north gate (icy swirl) behind the temple: on to Hyperborea (hyperborea.js)
const SPAWN = { x: 0, z: 27.2, yaw: 0 };   // rooms: yaw 0 faces -z (toward the temple)
const OMMU_AT = { x: -2.6, z: 12.4 };
// the stepped temple in the middle: tiers (half width, top), a stair up the +z face from z 9.5 (ground) to z 0 (top)
const TIERS = [[7, 1], [5, 2], [2.5, 3]];
const STAIR = { hw: 1.25, z0: 9.5, z1: 0, top: 3 };
// the seven Vril stones (room-local x, z; y is found from the ground / temple)
const STONES = [[10.5, -14], [-16, 6.5], [22, 12.5], [-6.5, -25], [28.5, -13], [-26.5, -20.5], [0, -3.9]];

let sd = 7;
const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
const rnd = (a, b) => a + rr() * (b - a);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const nh = (x, z) => { let h = (Math.floor(x) * 374761393 + Math.floor(z) * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 0xffff) / 65535; };
function vn(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = nh(i, j), b = nh(i + 1, j), c = nh(i, j + 1), d = nh(i + 1, j + 1);
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}

/** Ground height in the bowl (room-local): flat round the temple, curving up toward the rim. */
export function bowlH(x, z) { const r = Math.hypot(x, z), t = Math.max(0, (r - 18) / 28); return 9 * t * t; }
/** Height of the walkable surface (ground, temple tiers, stair) at room-local x, z for a cat at height y. */
function templeTop(x, z, y) {
  let best = 0;
  const ax = Math.abs(x), az = Math.abs(z);
  for (const [w, top] of TIERS) if (ax < w && az < w && top <= y + 0.5 && top > best) best = top;
  if (ax < STAIR.hw && z < STAIR.z0 && z > STAIR.z1) { const t = STAIR.top * (STAIR.z0 - z) / (STAIR.z0 - STAIR.z1); if (t <= y + 0.5 && t > best) best = t; }
  return best;
}
function floorLocal(x, z, y) { return Math.max(bowlH(x, z), templeTop(x, z, y)); }

// ------------------------------------------------------------------ geometry helpers ------------------------------------------------------------------
function paint(g, hex, jit = 0) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { const k = 1 + (jit ? rnd(-jit, jit) : 0); for (let j = 0; j < 3 && i + j < n; j++) { a[(i + j) * 3] = c.r * k; a[(i + j) * 3 + 1] = c.g * k; a[(i + j) * 3 + 2] = c.b * k; } }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
function mesh(geos, mat, name) { const m = new THREE.Mesh(mergeGeometries(geos, false), mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix(); return m; }

// ------------------------------------------------------------------ shaders ------------------------------------------------------------------
// the golden swirl inside each gate
function membraneMat(U, ice) {
  return new THREE.ShaderMaterial({
    uniforms: U, defines: ice ? { ICE: 1 } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; uniform float uR; varying vec2 vP;
      void main(){
        vec2 p = vP / uR; float r = length(p), a = atan(p.y, p.x);
        float s1 = sin(a * 5.0 + r * 13.0 - uT * 2.2) * 0.5 + 0.5;
        float s2 = sin(a * 3.0 - r * 8.0 + uT * 1.4) * 0.5 + 0.5;
        float s3 = sin(r * 22.0 - uT * 3.0) * 0.5 + 0.5;
        vec3 c = mix(vec3(0.95, 0.42, 0.08), vec3(1.0, 0.93, 0.62), s1 * s2);
        c += vec3(0.35, 0.25, 0.08) * s3 * (1.0 - r);
        c = mix(c, vec3(1.0, 0.98, 0.88), smoothstep(0.35, 0.0, r) * 0.7);
        #ifdef ICE
        c = mix(vec3(0.2, 0.62, 0.95), vec3(0.85, 1.0, 0.95), s1 * s2) + vec3(0.35, 0.15, 0.55) * s3 * (1.0 - r);
        c = mix(c, vec3(0.95, 1.0, 1.0), smoothstep(0.35, 0.0, r) * 0.6);
        #endif
        float al = smoothstep(1.0, 0.86, r) * (0.62 + 0.3 * s1);
        gl_FragColor = vec4(c, al);
      }`,
  });
}
// the inner earth seen from the inside: the far side overhead in the haze, the inner sun at the top, cloud wisps
function skyMat(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; varying vec3 vD;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n3(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD); float up = d.y;
        // the far side of the inner earth: seas, green land, dry uplands, white peaks
        float n = fbm(d * 3.2 + vec3(4.1, 0.0, 2.7));
        float land = smoothstep(0.47, 0.52, n), dry = smoothstep(0.58, 0.68, n), peak = smoothstep(0.7, 0.76, n);
        vec3 c = mix(vec3(0.12, 0.34, 0.42), vec3(0.28, 0.46, 0.2), land);
        c = mix(c, vec3(0.55, 0.5, 0.32), dry); c = mix(c, vec3(0.92, 0.9, 0.86), peak);
        // cloud bands drift round the inner sun
        float cl = fbm(vec3(d.x * 5.0 + uT * 0.004, d.y * 9.0, d.z * 5.0 - uT * 0.003));
        c = mix(c, vec3(1.0, 0.97, 0.9), smoothstep(0.55, 0.75, cl) * 0.75);
        // haze: the near ground (low in the sky) is clear, the far side (overhead) is thousands of miles of gold air
        float hz = smoothstep(-0.05, 0.85, up);
        c = mix(c, vec3(1.0, 0.8, 0.5), 0.25 + 0.6 * hz);
        // the inner sun at the top of the sky, small and fierce, with a wide glow
        float a = acos(clamp(up, -1.0, 1.0));
        c += vec3(1.0, 0.62, 0.25) * exp(-a * 3.2) * 0.55 + vec3(1.0, 0.9, 0.7) * exp(-a * a * 260.0) * 1.6;
        float disc = smoothstep(0.075, 0.065, a); c = mix(c, vec3(1.0, 0.98, 0.9), disc);
        // below the rim: the bowl keeps curving up out of sight
        c = mix(c, vec3(0.3, 0.42, 0.22), smoothstep(0.02, -0.25, up));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

// ------------------------------------------------------------------ the stone ring gate (outdoors and in Agartha) ------------------------------------------------------------------
const GATE_R = 1.9, GATE_Y = 1.78, MEMB_R = 1.6;
function makeGate(U, groundAt, ice = false) {
  const g = new THREE.Group();
  const stones = [], runes = [], N = 15;
  sd = 1871;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, x = Math.cos(a) * GATE_R, y = GATE_Y + Math.sin(a) * GATE_R;
    const b = box(0.62, 0.78, 0.7); b.rotateZ(a); b.translate(x, y, 0); stones.push(paint(b, [0x8a8272, 0x7a7466, 0x948a78][k % 3], 0.08));
    const r = box(0.16, 0.26, 0.04); r.rotateZ(a); const rx = Math.cos(a) * (GATE_R + 0.02), ry = GATE_Y + Math.sin(a) * (GATE_R + 0.02);
    { const rc = ice ? 0x9fe8ff : 0xffc860; runes.push(paint(at(r.clone(), rx, ry, 0.37), rc), paint(at(r, rx, ry, -0.37), rc)); }
  }
  // a capstone and two footing stones half sunk in the ground
  stones.push(paint(at(box(1.0, 0.5, 0.9), 0, GATE_Y + GATE_R + 0.32, 0), 0x6e685c, 0.05));
  for (const s of [-1, 1]) { const y0 = groundAt ? groundAt(s * 1.9) : 0; stones.push(paint(at(box(1.1, 0.7, 1.2), s * 1.9, y0 + 0.1, 0, 0, 0, s * 0.12), 0x6a6458, 0.06)); }
  g.add(mesh(stones, lambert({ vertexColors: true, flatShading: true }), 'agartha:gate'));
  g.add(mesh(runes, basic({ vertexColors: true }), 'agartha:runes'));
  const memb = new THREE.Mesh(new THREE.CircleGeometry(MEMB_R, 40), membraneMat(U, ice)); memb.position.y = GATE_Y; memb.name = 'agartha:membrane'; g.add(memb);
  return g;
}
let glowTex = null;
function glow(color, size, opacity = 0.6) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.set(size, size, 1); return s;
}

// ------------------------------------------------------------------ Elder Ommu ------------------------------------------------------------------
function makeOmmu() {
  const g = new THREE.Group();
  const robe = new THREE.LatheGeometry([[0.001, 0], [0.55, 0], [0.5, 0.25], [0.4, 0.9], [0.34, 1.4], [0.4, 1.85], [0.44, 2.0], [0.2, 2.12], [0.001, 2.14]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  const parts = [paint(robe, 0x2a3a8a, 0)];
  parts.push(paint(at(new THREE.TorusGeometry(0.52, 0.05, 4, 14), 0, 0.12, 0, 0, Math.PI / 2), 0xd8a840));
  parts.push(paint(at(new THREE.TorusGeometry(0.42, 0.04, 4, 14), 0, 1.98, 0, 0, Math.PI / 2), 0xd8a840));
  // long sleeves hanging forward, hands folded on a staff
  for (const s of [-1, 1]) parts.push(paint(at(cyl(0.1, 0.17, 0.95, 6), s * 0.38, 1.45, 0.12, 0, 0.35, s * 0.18), 0x24327a));
  const skin = 0x6f9ee0;
  for (const s of [-1, 1]) parts.push(paint(at(new THREE.SphereGeometry(0.08, 6, 4), s * 0.27, 1.02, 0.36), skin));
  // the head: tall and narrow, a long skull, a little gold band
  const head = new THREE.SphereGeometry(0.2, 10, 8); head.scale(1, 1.55, 1.05); parts.push(paint(at(head, 0, 2.42, 0.02), skin));
  parts.push(paint(at(new THREE.TorusGeometry(0.19, 0.025, 4, 14), 0, 2.56, 0.02, 0, Math.PI / 2 - 0.12), 0xe8b848));
  parts.push(paint(at(box(0.04, 0.12, 0.04), 0, 2.3, 0.21), 0x4a78c0));   // the nose
  const body = mesh(parts, lambert({ vertexColors: true, flatShading: true }), 'agartha:ommu'); g.add(body);
  // glowing gold eyes (unlit), the staff and its crystal
  const glowy = [];
  for (const s of [-1, 1]) glowy.push(paint(at(new THREE.SphereGeometry(0.04, 6, 4).scale(1.4, 0.6, 0.6), s * 0.085, 2.47, 0.2), 0xffe070));
  glowy.push(paint(at(new THREE.OctahedronGeometry(0.16).scale(0.8, 1.6, 0.8), 0.55, 2.95, 0.3), 0x7ff8ff));
  g.add(mesh(glowy, basic({ vertexColors: true }), 'agartha:ommu-glow'));
  g.add(mesh([paint(at(cyl(0.035, 0.045, 2.7, 6), 0.55, 1.35, 0.3), 0x6a4a2a)], lambert({ vertexColors: true }), 'agartha:staff'));
  const halo = glow(0x8ff0ff, 1.1, 0.55); halo.position.set(0.55, 2.95, 0.3); g.add(halo);
  return g;
}

// ------------------------------------------------------------------ the land ------------------------------------------------------------------
function buildLand(api) {
  return () => {
    const root = new THREE.Group();
    const U = api.U;
    sd = 12000;
    // ---- the bowl: polar grid, vertex coloured (grass, a stone plaza, the processional path, glowing moss) ----
    {
      const RS = 44, AS = 72, RMAX = 60, pos = [], col = [], idx = [];
      const radii = []; for (let i = 0; i <= RS; i++) radii.push(RMAX * Math.pow(i / RS, 1.25));
      const c = new THREE.Color();
      for (let i = 0; i <= RS; i++) for (let j = 0; j < AS; j++) {
        const a = (j / AS) * Math.PI * 2 + (i % 2) * (Math.PI / AS), r = radii[i];
        const x = Math.cos(a) * r, z = Math.sin(a) * r, y = bowlH(x, z);
        pos.push(x, y, z);
        const n = vn(x * 0.18, z * 0.18), n2 = vn(x * 0.6 + 40, z * 0.6);
        c.setRGB(0.28 + 0.1 * n, 0.5 + 0.14 * n2, 0.2 + 0.06 * n);                       // grass
        if (n > 0.72) c.setRGB(0.22, 0.52, 0.48);                                           // glowing blue-green moss
        const plaza = sstep(10.5, 9.5, r), path = sstep(2.0, 1.4, Math.abs(x)) * (z > 0 ? 1 : 0) * sstep(33, 31, r);
        const stone = Math.max(plaza, path);
        if (stone > 0) c.lerp(new THREE.Color(0.78 + 0.08 * n2, 0.72 + 0.06 * n2, 0.58), stone);
        if (r > 44) c.lerp(new THREE.Color(0.42, 0.5, 0.3), sstep(44, 58, r) * 0.6);    // the far rim fades toward the haze
        col.push(c.r, c.g, c.b);
      }
      for (let i = 0; i < RS; i++) for (let j = 0; j < AS; j++) {
        const a = i * AS + j, b = i * AS + ((j + 1) % AS), cc = (i + 1) * AS + j, d = (i + 1) * AS + ((j + 1) % AS);
        idx.push(a, b, cc, b, d, cc);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, lambert({ vertexColors: true })); m.name = 'agartha:ground'; root.add(m);
    }
    const stoneG = [], glowG = [], plantG = [];
    // ---- the temple: tiers split round the stair strip, steps, the Vril crystal on top ----
    const cols = [];
    TIERS.forEach(([w, top], i) => {
      const bottom = i ? TIERS[i - 1][1] : 0, h = top - bottom, cy = bottom + h / 2, shade = [0xb0a488, 0xa69a7e, 0x9c9076][i];
      const zc = STAIR.z0 - (top / STAIR.top) * (STAIR.z0 - STAIR.z1);   // the stair is below this tier's top in front of zc
      const sw = STAIR.hw;
      const parts = [[-w, -sw, -w, w], [sw, w, -w, w], [-sw, sw, -w, Math.min(w, zc)]];
      for (const [x0, x1, z0, z1] of parts) {
        if (x1 - x0 < 0.01 || z1 - z0 < 0.01) continue;
        stoneG.push(paint(at(box(x1 - x0, h, z1 - z0), (x0 + x1) / 2, cy, (z0 + z1) / 2), shade, 0.04));
        cols.push({ cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: top });
      }
      // a gold lip round each tier
      for (const s of [-1, 1]) { stoneG.push(paint(at(box(2 * w + 0.1, 0.12, 0.12), 0, top - 0.06, s * w), 0xc89a40)); stoneG.push(paint(at(box(0.12, 0.12, 2 * w + 0.1), s * w, top - 0.06, 0), 0xc89a40)); }
    });
    { const n = 12; for (let k = 0; k < n; k++) { const z1 = STAIR.z0 - (k / n) * (STAIR.z0 - STAIR.z1), z0 = STAIR.z0 - ((k + 1) / n) * (STAIR.z0 - STAIR.z1), top = ((k + 1) / n) * STAIR.top;
      stoneG.push(paint(at(box(STAIR.hw * 2, top, z1 - z0), 0, top / 2, (z0 + z1) / 2), k % 2 ? 0xc2b698 : 0xbaae90)); } }
    // the Vril crystal on the top tier, in a gold cradle
    stoneG.push(paint(at(cyl(0.9, 1.1, 0.4, 8), 0, 3.2, -1.2), 0xc89a40));
    glowG.push(paint(at(new THREE.OctahedronGeometry(0.75).scale(0.7, 1.9, 0.7), 0, 4.75, -1.2), 0x8ff8ff));
    for (const s of [-1, 1]) for (const t of [-1, 1]) { glowG.push(paint(at(cyl(0.12, 0.12, 0.5, 6), s * 6.6, 1.25, t * 6.6), 0xffc860)); stoneG.push(paint(at(cyl(0.22, 0.26, 0.25, 6), s * 6.6, 1.1, t * 6.6), 0x8a7a5a)); }
    // ---- broken columns round the plaza (a gap for the path) ----
    const circ = [];
    for (let k = 0; k < 10; k++) {
      if (k === 2 || k === 3) continue;
      const a = (k / 10) * Math.PI * 2 + 0.31, x = Math.cos(a) * 15, z = Math.sin(a) * 15, h = rnd(1.4, 4.2), y0 = bowlH(x, z);
      stoneG.push(paint(at(cyl(0.48, 0.52, h, 10), x, y0 + h / 2, z), 0xc8bca0, 0.05), paint(at(box(1.3, 0.3, 1.3), x, y0 + 0.15, z), 0xa89c80));
      if (h > 3.2) stoneG.push(paint(at(box(1.2, 0.32, 1.2), x, y0 + h + 0.16, z, rnd(0, 1)), 0xb0a488));
      else { const f = cyl(0.46, 0.48, rnd(1.2, 2), 10); f.rotateZ(Math.PI / 2); stoneG.push(paint(at(f, x + Math.cos(a) * 1.4, y0 + 0.45, z + Math.sin(a) * 1.4, a + 1.2), 0xc0b498, 0.05)); }
      circ.push({ x, z, r: 0.75, h: y0 + h });
    }
    // ---- crystal spires in clusters ----
    const CRYS = [[19, -6], [-20, -6], [12, 22], [-14, 24], [33, 2], [-34, 4], [6, -33], [-17, -33], [24, -27], [-29, 18], [30, 24]];
    for (const [cx, cz] of CRYS) {
      const y0 = bowlH(cx, cz), n = 3 + ((rr() * 3) | 0);
      for (let k = 0; k < n; k++) {
        const x = cx + rnd(-1.1, 1.1), z = cz + rnd(-1.1, 1.1), h = k ? rnd(1.2, 3.2) : rnd(3.5, 6), r = h * 0.13;
        const g = cyl(r * 0.25, r, h, 6); g.translate(0, h / 2, 0); g.rotateZ(rnd(-0.35, 0.35)); g.rotateX(rnd(-0.35, 0.35));
        const tip = new THREE.ConeGeometry(r * 0.25, r * 1.4, 6); tip.translate(0, h + r * 0.7, 0); tip.rotateZ(0);
        const hue = rr() < 0.5 ? 0x7fe8ff : 0xc49cff;
        glowG.push(paint(at(g, x, y0 - 0.2, z), hue, 0.12));
      }
      circ.push({ x: cx, z: cz, r: 1.6, h: y0 + 4 });
    }
    // ---- giant mushrooms (cap tops lit, glowing gills underneath) ----
    const MUSH = [[24, -2], [-25, 8], [17, 30], [-6, 36], [-31, -8], [13, -31], [36, -16], [-21, 31]];
    for (const [x, z] of MUSH) {
      const y0 = bowlH(x, z), h = rnd(3.2, 5.5), cr = rnd(1.8, 2.8), lean = rnd(-0.12, 0.12);
      plantG.push(paint(at(cyl(0.22, 0.38, h, 8), x, y0 + h / 2, z, 0, 0, lean), 0xe8dcc0, 0.05));
      const cap = new THREE.SphereGeometry(cr, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.45); cap.scale(1, 0.55, 1);
      plantG.push(paint(at(cap, x - lean * h * 0.5, y0 + h - 0.1, z), rr() < 0.5 ? 0xc85a30 : 0x3a8a9a, 0.06));
      const gill = new THREE.CircleGeometry(cr * 0.96, 12); gill.rotateX(Math.PI / 2);
      glowG.push(paint(at(gill, x - lean * h * 0.5, y0 + h - 0.08, z), 0x9fffd0));
      circ.push({ x, z, r: 0.5, h: y0 + h });
    }
    // ---- ferns and boulders scattered over the grass ----
    for (let k = 0; k < 70; k++) {
      const a = rnd(0, Math.PI * 2), r = rnd(12, 42), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x) < 2.6 && z > 8) continue;
      const y0 = bowlH(x, z);
      if (k % 4 === 0) { const b = new THREE.DodecahedronGeometry(rnd(0.3, 0.8)); b.scale(1, 0.7, 1); stoneG.push(paint(at(b, x, y0 + 0.15, z, rnd(0, 3)), 0x8a8676, 0.1)); continue; }
      for (let f = 0; f < 5; f++) { const l = rnd(0.6, 1.1), g = new THREE.ConeGeometry(0.16, l, 3); g.translate(0, l / 2, 0); g.rotateX(0.9); g.rotateY((f / 5) * Math.PI * 2 + rnd(0, 0.5)); plantG.push(paint(at(g, x, y0, z), 0x3a7a2a, 0.15)); }
    }
    root.add(mesh(stoneG, lambert({ vertexColors: true, flatShading: true }), 'agartha:stone'));
    root.add(mesh(plantG, lambert({ vertexColors: true, flatShading: true }), 'agartha:plants'));
    root.add(mesh(glowG, basic({ vertexColors: true }), 'agartha:glow'));
    { const s = glow(0x8ff8ff, 5, 0.6); s.position.set(0, 4.75, -1.2); root.add(s); }
    // ---- the sky, the gate home, Elder Ommu, the Vril stones ----
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), skyMat(U)); sky.name = 'agartha:sky'; sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
    const gate = makeGate(U, (x) => bowlH(x, GATE_Z) - bowlH(0, GATE_Z)); gate.position.set(0, bowlH(0, GATE_Z), GATE_Z); root.add(gate);
    { const s = glow(0xffc060, 4.5, 0.5); s.position.set(0, bowlH(0, GATE_Z) + GATE_Y, GATE_Z); root.add(s); }
    circ.push({ x: -GATE_R, z: GATE_Z, r: 0.45, h: 9 }, { x: GATE_R, z: GATE_Z, r: 0.45, h: 9 });
    const north = makeGate(U, (x) => bowlH(x, NORTH_Z) - bowlH(0, NORTH_Z), true); north.position.set(0, bowlH(0, NORTH_Z), NORTH_Z); root.add(north);
    { const s = glow(0x9fe8ff, 4.5, 0.5); s.position.set(0, bowlH(0, NORTH_Z) + GATE_Y, NORTH_Z); root.add(s); }
    circ.push({ x: -GATE_R, z: NORTH_Z, r: 0.45, h: 9 }, { x: GATE_R, z: NORTH_Z, r: 0.45, h: 9 });
    const ommu = makeOmmu(); ommu.position.set(OMMU_AT.x, 0, OMMU_AT.z); root.add(ommu);
    circ.push({ x: OMMU_AT.x, z: OMMU_AT.z, r: 0.55, h: 9, ommu: true });
    const stones = new THREE.Group(); root.add(stones);
    const stoneMat = basic({ color: 0x7dffb0 });
    STONES.forEach(([x, z], i) => {
      const y = floorLocal(x, z, 9) + 0.9;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.2).scale(0.8, 1.5, 0.8), stoneMat); m.position.set(x, y, z); m.name = 'agartha:vril';
      const s = glow(0x7dffb0, 1.4, 0.7); m.add(s);
      m.userData = { i, x, z, y };
      stones.add(m);
    });
    api.land = { root, sky, gate, ommu, stones, circ };
    api.syncStones();
    const solid = (x, y, z) => y < floorLocal(x, z, y + 9) + 0.15 && Math.hypot(x, z) < 58;
    const collide = (x, z, r, y) => {
      let hit = false, nx = 0, nz = 0;
      for (const c of circ) {
        if (y >= c.h) continue;
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-6) { x = c.x + dx / d * m; z = c.z + dz / d * m; nx = dx / d; nz = dz / d; hit = true; }
      }
      const d = Math.hypot(x, z);
      if (d > R_WALK) { x *= R_WALK / d; z *= R_WALK / d; nx = -x / R_WALK; nz = -z / R_WALK; hit = true; }
      return hit ? { x, z, nx, nz } : null;
    };
    return {
      group: root, size: [100, 100], cols, name: 'Agartha', bake: false, halos: false,
      spawn: SPAWN, exit: { x: 0, z: -49.5, r: 0.05 },   // the way home is the gate (agartha.js), not an exit ring
      cam: { maxDist: 3.2, height: 40 },
      lights: [{ x: 0, y: 5.5, z: -1.2, c: 0x8ff8ff, i: 0.8 }, { x: 0, y: GATE_Y + 2, z: GATE_Z, c: 0xffc060, i: 0.7 }, { x: OMMU_AT.x + 0.6, y: 3, z: OMMU_AT.z + 0.4, c: 0x8ff0ff, i: 0.5 }, { x: 0, y: GATE_Y + 2 + bowlH(0, NORTH_Z), z: NORTH_Z, c: 0x9fe8ff, i: 0.6 }],
      interact: [api.ommuSpot],
      collide, solid,
      update: (t) => api.landUpdate(t),
    };
  };
}

// ------------------------------------------------------------------ the module ------------------------------------------------------------------
export function makeAgartha(ctx) {
  const { scene, G, P, camera, quests, say, toast, Sfx } = ctx;
  let SV = {}; try { SV = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { SV = {}; }
  SV.got ||= {};
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* private mode */ } };
  const S = { inside: false, armed: true, armedIn: false, armedN: false, t: 0, flash: 0, near: false, talkN: 0, entries: 0 };
  const U = { uT: { value: 0 }, uR: { value: MEMB_R } };
  const api = { S, SV, U, spot: GATE_SPOT };
  const count = () => STONES.reduce((n, _, i) => n + (SV.got[i] ? 1 : 0), 0);

  // ---------- outdoors: the gate in its clearing ----------
  const A = GATE_SPOT, nx = Math.sin(A.yaw), nz = Math.cos(A.yaw);   // the way the gate faces (its plane is across this)
  const h0 = heightAt(A.x, A.z);
  const gate = makeGate(U, (lx) => heightAt(A.x + Math.cos(A.yaw) * lx, A.z - Math.sin(A.yaw) * lx) - h0);
  const wrap = new THREE.Group(); wrap.position.set(A.x, 0, A.z); wrap.rotation.y = A.yaw + Math.PI / 2;   // ring plane faces along (nx, nz)
  gate.rotation.y = -Math.PI / 2; wrap.add(gate);
  const gGlow = glow(0xffb850, 5, 0.45); gGlow.position.set(0, GATE_Y, 0); wrap.add(gGlow);
  wrap.traverse((o) => { if (o !== wrap) o.userData.noLift = true; });
  scene.add(wrap);
  const side = [Math.cos(A.yaw), -Math.sin(A.yaw)];   // along the ring's plane
  for (const s of [-1, 1]) colliders.push({ cx: A.x + side[0] * s * GATE_R, cz: A.z + side[1] * s * GATE_R, r: 0.5, h: 4, ng: true, nf: true, agartha: true });
  lights.push({ x: A.x, y: GATE_Y + 0.6, z: A.z, c: 0xffb048, i: 0.8, always: true });

  // golden flash over the fade
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;background:radial-gradient(circle,#fff6d8 0%,#ffc860 45%,#c06a10 100%);opacity:0;pointer-events:none;z-index:46;display:flex;align-items:center;justify-content:center;font:bold 40px monospace;letter-spacing:10px;color:#5a3000;text-shadow:0 0 12px #fff2c0';
  document.body.appendChild(veil);
  function chime(upward) {
    try {
      const au = Sfx.audio && Sfx.audio(); if (!au) return;
      const { ctx: ac, master } = au, t = ac.currentTime;
      for (const [f, d] of [[220, 0], [277, 0.08], [330, 0.16], [440, 0.24]]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(upward ? f : f * 2, t + d); o.frequency.exponentialRampToValueAtTime(upward ? f * 2 : f, t + d + 1.4);
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.06, t + d + 0.2); g.gain.exponentialRampToValueAtTime(0.0005, t + d + 1.8);
        o.connect(g); g.connect(master); o.start(t + d); o.stop(t + d + 1.9);
      }
    } catch (e) { /* no audio */ }
  }
  function travel(inward) {
    S.flash = 1.6; veil.textContent = inward && !SV.seen ? 'AGARTHA' : ''; chime(inward);
  }
  api.go = () => {
    if (INTM.current() === ROOM) return true;
    S.armed = false;
    travel(true);
    return INTM.enter(ROOM, { returnTo: { x: A.x + nx * 2.8, z: A.z + nz * 2.8, yaw: Math.atan2(nx, nz) } });
  };
  api.back = () => { if (INTM.current() !== ROOM) return false; travel(false); return INTM.exit(); };
  // back from Hyperborea: arrive in front of the north gate, facing the temple; leaving by the forest gate still goes home
  api.homeTo = () => ({ x: A.x + nx * 2.8, z: A.z + nz * 2.8, yaw: Math.atan2(nx, nz) });
  api.fromNorth = () => { travel(false); return INTM.enter(ROOM, { spawn: { x: 0, z: NORTH_Z + 3.5, yaw: Math.PI }, returnTo: api.homeTo() }); };
  api.NORTH_Z = NORTH_Z;

  // ---------- the land ----------
  INTM.registerRoom(ROOM, { name: 'Agartha', build: buildLand(api) });
  api.syncStones = () => { if (!api.land) return; for (const m of api.land.stones.children) m.visible = !SV.got[m.userData.i]; };
  const LINES = {
    intro: [
      [ELDER, 'A visitor. From the crust! Wipe your paws, please. We just had the inner sun cleaned.'],
      [ELDER, 'Welcome to Agartha, the world inside the world. Yes, the ground curves up. No, you will not fall. Probably.'],
      [ELDER, 'I am Ommu, Keeper of the Vril. I have waited twelve thousand years for someone to come through that gate. And it is a cat. Fine. Fine!'],
      [ELDER, 'The last time surface people visited, our seven Vril stones went missing and turned up all over the place. Bring them back to the temple.'],
      [ELDER, 'Do that and I will pay you in your strange surface money. We find it in holes.'],
      [ELDER, 'Oh, and the blue gate behind the temple leads north, out of the top of the world. Hyperborea. Go if you like sunshine and being smiled at.'],
    ],
    idle: [
      [[ELDER, 'The sun up there never sets. We tried a bedtime once. Nobody liked it.']],
      [[ELDER, 'Your surface people dig deep holes looking for us. We just use the gate. It is behind the old cabin, more or less.']],
      [[ELDER, 'Shamballa? The next cavern over. Overpriced. The parking is a nightmare.']],
      [[ELDER, 'The faceless man in your woods? Not one of ours. We assumed he was one of yours.']],
      [[ELDER, 'The cold gate behind the temple goes up and out the top of the world, to Hyperborea. Lovely people. Far too cheerful. Tell them Ommu says hello. Coldly.']],
      [[ELDER, 'Those mushrooms are older than your country. Please do not scratch them.']],
    ],
    done: [
      [ELDER, 'All seven Vril stones! The temple hums again. You have done more for Agartha than anyone since that hollow earth society in 1871, and they mostly brought hats.'],
      [ELDER, 'Here. Surface money, as promised. Spend it on something warm. Your sun goes out every night, I hear.'],
    ],
    after: [[ELDER, 'Come back any time, small one. Bring snacks. All we have down here is mushrooms.']],
  };
  function talk() {
    if (G.dialog) return;
    const n = count();
    if (!SV.met) { SV.met = 1; store(); say(LINES.intro, () => { quests && quests.track && quests.track('agartha'); toast('New quest: The Seven Vril Stones', 3); Sfx.jingle && Sfx.jingle(); }); return; }
    if (n >= STONES.length && !SV.done) { say(LINES.done, () => { SV.done = 1; store(); ctx.addCash && ctx.addCash(150); Sfx.jingle && Sfx.jingle(); toast('+$150 from Elder Ommu', 3); }); return; }
    if (SV.done) { say(LINES.after); return; }
    const line = LINES.idle[S.talkN++ % LINES.idle.length];
    say([...line, [ELDER, `Vril stones returned: ${n} of ${STONES.length}. The others are out there. They glow. They are not subtle.`]]);
  }
  api.ommuSpot = { id: 'ommu', x: OMMU_AT.x, z: OMMU_AT.z + 1.2, r: 2.2, label: 'Talk to Elder Ommu', onUse: talk };
  INTM.on('interact', (id, spot) => { if (id === ROOM && spot === 'ommu') { talk(); return true; } return false; });

  function grab(i) {
    if (SV.got[i]) return;
    SV.got[i] = 1; store(); api.syncStones(); Sfx.pickup();
    const n = count();
    toast(n >= STONES.length ? `Vril stone ${n}/${STONES.length}. That's all of them. Back to Elder Ommu.` : `Vril stone ${n}/${STONES.length}`, 2.5);
  }
  api.landUpdate = (t) => {
    const L = api.land; if (!L) return;
    const R = window.__INT && window.__INT.room; if (!R) return;
    const lx = P.x - R.origin.x, lz = P.z - R.origin.z;
    L.sky.position.set(camera.position.x - R.origin.x, camera.position.y, camera.position.z - R.origin.z);
    // Elder Ommu sways a little and turns to watch the cat when he is close
    const o = L.ommu, dx = lx - OMMU_AT.x, dz = lz - OMMU_AT.z, d = Math.hypot(dx, dz);
    const want = d < 9 ? Math.atan2(dx, dz) : 0.25;
    let dy = want - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * 0.06;
    o.position.y = Math.sin(t * 0.8) * 0.03;
    // Vril stones bob and spin; walking into one picks it up
    for (const m of L.stones.children) {
      if (!m.visible) continue;
      const u = m.userData; m.position.y = u.y + Math.sin(t * 2 + u.i) * 0.12; m.rotation.y = t * 1.5 + u.i;
      if (Math.hypot(lx - u.x, lz - u.z) < 0.95 && Math.abs(P.y + 0.4 - u.y) < 1.4) grab(u.i);
    }
    // the gate home: walk into the swirl
    const gd = Math.hypot(lx, lz - SPAWN.z);
    if (!S.armedIn && gd > 1.0) S.armedIn = true;
    if (S.armedIn && !G.dialog && Math.abs(lz - GATE_Z) < 0.45 && Math.abs(lx) < 1.35) { S.armedIn = false; api.back(); }
    // the north gate: on to Hyperborea (hyperborea.js sets api.toNorth)
    if (!S.armedN && Math.hypot(lx, lz - NORTH_Z) > 3) S.armedN = true;
    if (S.armedN && !G.dialog && api.toNorth && Math.abs(lz - NORTH_Z) < 0.45 && Math.abs(lx) < 1.35) { S.armedN = false; api.toNorth(); }
  };
  INTM.on('enter', (id) => {
    if (id !== ROOM) return;
    S.inside = true; S.armedIn = false; S.armedN = false; S.entries++;
    setFloorProvider((x, z, y) => { const R = window.__INT && window.__INT.room; return R ? floorLocal(x - R.origin.x, z - R.origin.z, y) : 0; });
    const R = window.__INT && window.__INT.room; if (R && R.exitM) R.exitM.visible = false;
    if (!SV.seen) { SV.seen = 1; store(); setTimeout(() => toast('Agartha. The world inside the world.', 4), 900); }
  });
  INTM.on('exit', (id) => { if (id !== ROOM) return; S.inside = false; S.armed = false; setFloorProvider(colTop); });
  INTM.on('env', (id) => {
    if (id !== ROOM) return;
    if (ctx.hemi) { ctx.hemi.intensity = 1.15; ctx.hemi.color.set(0xffe4b8); ctx.hemi.groundColor.set(0x40602e); }
    if (scene.fog) { scene.fog.color.setRGB(0.9, 0.74, 0.5); scene.fog.near = 30; scene.fog.far = 150; }
    if (ctx.post && ctx.post.comp) ctx.post.comp.uniforms.night.value = 0;
  });

  // ---------- quest log ----------
  const DEF = {
    id: 'agartha', kind: 'side', title: 'The Seven Vril Stones', giver: 'Elder Ommu', where: 'Agartha', reward: 150,
    blurb: 'Elder Ommu, Keeper of the Vril, lost the seven Vril stones of his temple. Find them all over Agartha and bring them back.',
    status: () => (!SV.met ? 'hidden' : SV.done ? 'done' : 'active'),
    guide() {
      const n = count(), R = window.__INT && window.__INT.room;
      if (INTM.current() === ROOM && R) {
        if (n >= STONES.length) return { obj: 'Bring the Vril stones back to Elder Ommu at the temple.', check: { x: R.origin.x + OMMU_AT.x, z: R.origin.z + OMMU_AT.z + 1, r: 2, label: 'Elder Ommu', col: COL } };
        let best = null, bd = 1e9;
        STONES.forEach(([x, z], i) => { if (SV.got[i]) return; const d = Math.hypot(P.x - R.origin.x - x, P.z - R.origin.z - z); if (d < bd) { bd = d; best = [x, z]; } });
        return { obj: `Find the Vril stones (${n}/${STONES.length}). They glow green.`, check: best && bd > 1.5 ? { x: R.origin.x + best[0], z: R.origin.z + best[1], r: 1.2, label: 'Vril stone', col: COL } : null };
      }
      const far = Math.hypot(P.x - A.x, P.z - A.z) > 3;
      return { obj: n >= STONES.length ? 'Go back to Agartha and give Elder Ommu his Vril stones.' : `Go back to Agartha through the stone gate in the Hollow Woods (${n}/${STONES.length} Vril stones).`, check: far ? { x: A.x, z: A.z, r: 2.5, label: 'Stone gate', col: COL } : null };
    },
  };
  if (quests && quests.register) quests.register(DEF);

  // ---------- per frame ----------
  let hideT = 0;
  api.update = (dt) => {
    S.t += dt;
    if (S.flash > 0) { S.flash = Math.max(0, S.flash - dt); veil.style.opacity = String(Math.min(1, S.flash / 0.8)); }
    const inside = INTM.current() === ROOM;
    // the outdoor gate: hidden far away, animated only when seen
    if ((hideT -= dt) <= 0) { hideT = 0.25; wrap.visible = !inside && Math.hypot(camera.position.x - A.x, camera.position.z - A.z) < 150; }
    if (wrap.visible || inside) U.uT.value = S.t;
    if (inside || window.__INT?.state?.fading) return;
    // walk into the swirl (on foot, on the ground)
    const dx = P.x - A.x, dz = P.z - A.z, along = dx * nx + dz * nz, across = dx * side[0] + dz * side[1];
    const d = Math.hypot(dx, dz);
    if (!S.armed && d > 2.4) S.armed = true;
    if (d < 14 && !S.near) { S.near = true; chime(true); } else if (d > 20) S.near = false;
    if (S.armed && !P.car && !G.dialog && !G.paused && P.y < 1.2 && Math.abs(along) < 0.4 && Math.abs(across) < 1.35) api.go();
  };

  // ---------- debug ----------
  api.tp = () => { const x = A.x + nx * 4, z = A.z + nz * 4; P.x = x; P.z = z; P.y = 0; P.yaw = Math.atan2(-nx, -nz); return { x, z }; };
  api.stones = () => { STONES.forEach((_, i) => { SV.got[i] = 1; }); store(); api.syncStones(); return count(); };
  api.reset = () => { SV = api.SV = { got: {} }; store(); S.talkN = 0; api.syncStones(); };
  api.count = count;
  api.STONES = STONES; api.OMMU_AT = OMMU_AT; api.GATE_Z = GATE_Z; api.floorLocal = floorLocal;
  api.state = () => ({ inside: INTM.current() === ROOM, armed: S.armed, met: !!SV.met, got: count(), done: !!SV.done, entries: S.entries, gateVisible: wrap.visible });
  window.__AGARTHA = api;
  return api;
}
