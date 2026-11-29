// Hyperborea for Maple Grove: Off Leash (2026-11-29, diet: "a portal in the forest to teleport to a new land", "a way
// to travel to agartha", "the land should be hyperborea").
// A ring of carved stone hides in a clearing in the Hollow Woods (world.js GATE_SPOT), filled with a slow swirl of golden
// light. Walk into it and Goobles goes down through Agartha and out the far north, beyond the north wind, to Hyperborea:
// a mild green meadow under a sun that never sets, an aurora over snowy peaks, a calm sea with swans, birches, a standing
// stone ring and a round white temple on a hill. Elder Aster, a tall ageless Hyperborean, is bored of perfect weather and
// wants the seven sunstones of the temple back (quest log: "The Seven Sunstones"). A matching gate leads home.
//
// The land is a code-only room in interiors.js (rendered on layer 1 far off the map, built on first visit), so it costs
// nothing while the player is in town. Everything is procedural: geometry and shaders in code, no models or textures.
// Outdoors the gate is 4 draw calls and is hidden when the camera is over 150 m away.
// Wired into game.js by tools/hyperborea-hooks.mjs. Own save key mg-hyperborea-v1. Debug: window.__HYPERBOREA
// (.tp() to the gate, .go() straight in, .back(), .stones() collects all, .reset(), .S, .SV, .state()).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lambert, basic } from './gfx.js';
import { colTop, GATE_SPOT } from './world.js';
import { setFloorProvider } from './terrain.js';
import * as INTM from './interiors.js';

const KEY = 'mg-hyperborea-v1';
const ROOM = 'hyperborea';
const ELDER = 'ELDER ASTER';
const COL = '#ffd860';
const GATE_Z = 31;                         // the gate home, on the +z (south) side; the cat arrives just in front of it
const SPAWN = { x: 0, z: 27.2, yaw: 0 };   // rooms: yaw 0 faces -z (toward the temple and the sea)
const ELDER_AT = { x: -2.8, z: 15.5 };
const SEA_Y = -0.55;
// the round temple on the hill: hill top 3.2, two steps, a ring of columns, a dome
const HILL = 3.2, STEP1 = { r: 6.4, top: 3.5 }, STEP2 = { r: 5.8, top: 3.8 }, COL_R = 4.8, COL_H = 4.2, DOME_R = 5.5;
// the seven sunstones (room-local x, z; y comes from the ground)
const STONES = [[10.5, -14], [-22, 14], [22, 12.5], [-6.5, -25], [28.5, -13], [8, -31.5], [0, -2.4]];
const RING = { x: -22, z: 14, r: 4.2 };    // the standing stones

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

/** 0 on the land side, 1 toward the sea (north, -z). */
const seaW = (x, z) => { const r = Math.hypot(x, z); return r < 1 ? 0 : sstep(0.45, 0.85, -z / r); };
/** Ground height (room-local): the temple hill, a meadow, rising to snowy slopes, or down to the shore in the north. */
export function groundH(x, z) {
  const r = Math.hypot(x, z), w = seaW(x, z);
  const hill = HILL * sstep(15, 5, r);
  const t = Math.max(0, (r - 30) / 20), up = 10 * t * t + 0.2 * (vn(x * 0.3, z * 0.3) - 0.5) * sstep(20, 30, r);
  const down = -2.2 * sstep(29, 40, r);
  return hill + up * (1 - w) + down * w;
}
const walkR = (x, z) => 41.5 - 7.5 * seaW(x, z);
function floorLocal(x, z, y) {
  const r = Math.hypot(x, z);
  let h = groundH(x, z);
  if (r < STEP1.r && STEP1.top <= y + 0.5) h = Math.max(h, STEP1.top);
  if (r < STEP2.r && STEP2.top <= y + 0.5) h = Math.max(h, STEP2.top);
  return h;
}

// ------------------------------------------------------------------ geometry helpers ------------------------------------------------------------------
function paint(g, hex, jit = 0) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { const k = 1 + (jit ? rnd(-jit, jit) : 0); for (let j = 0; j < 3 && i + j < n; j++) { a[(i + j) * 3] = c.r * k; a[(i + j) * 3 + 1] = c.g * k; a[(i + j) * 3 + 2] = c.b * k; } }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// a two-tone paint by height (snow caps, birch crowns): hexA below y0, hexB above y1
function paintY(g, hexA, hexB, y0, y1, jit = 0) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const A = new THREE.Color(hexA), B = new THREE.Color(hexB), p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, k = 1 + (jit ? rnd(-jit, jit) : 0);
    c.copy(A).lerp(B, sstep(y0, y1, y + rnd(-0.4, 0.4) * (y1 - y0)));
    for (let j = 0; j < 3; j++) { a[(i + j) * 3] = c.r * k; a[(i + j) * 3 + 1] = c.g * k; a[(i + j) * 3 + 2] = c.b * k; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
function mesh(geos, mat, name) { const m = new THREE.Mesh(mergeGeometries(geos, false), mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix(); return m; }

// ------------------------------------------------------------------ shaders ------------------------------------------------------------------
// the golden swirl inside each gate
function membraneMat(U) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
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
        float al = smoothstep(1.0, 0.86, r) * (0.62 + 0.3 * s1);
        gl_FragColor = vec4(c, al);
      }`,
  });
}
// the far-north sky: pale and clear, a low gold sun that never sets, aurora curtains drifting over the peaks
const SUN_DIR = new THREE.Vector3(0.45, 0.16, -0.88).normalize();
function skyMat(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uSun: { value: SUN_DIR } }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; uniform vec3 uSun; varying vec3 vD;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n2(p); p *= 2.07; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD); float up = d.y, az = atan(d.x, d.z);
        vec3 c = mix(vec3(0.95, 0.88, 0.78), vec3(0.36, 0.56, 0.84), smoothstep(-0.02, 0.3, up));
        c = mix(c, vec3(0.12, 0.22, 0.5), smoothstep(0.3, 1.0, up));
        // aurora: vertical curtains along the azimuth, rippling slowly
        float band = fbm(vec2(az * 3.0 + uT * 0.03, uT * 0.02)) ;
        float curtain = pow(fbm(vec2(az * 11.0 + band * 4.0 - uT * 0.06, up * 1.5)), 2.0);
        float lo = 0.16 + 0.12 * band, hi = lo + 0.32;
        float aur = smoothstep(lo, lo + 0.05, up) * smoothstep(hi + 0.2, hi - 0.05, up) * curtain * 1.6;
        vec3 ac = mix(vec3(0.2, 1.0, 0.6), vec3(0.65, 0.35, 1.0), smoothstep(lo + 0.05, hi + 0.1, up));
        c += ac * aur * 1.1;
        // thin cloud streaks low down
        float cl = fbm(vec2(az * 4.0 - uT * 0.004, up * 22.0));
        c = mix(c, vec3(1.0, 0.95, 0.9), smoothstep(0.62, 0.8, cl) * smoothstep(0.35, 0.05, up) * 0.6);
        // the midnight sun: low over the sea, a gold glow round it
        float s = max(0.0, dot(d, uSun));
        c += vec3(1.0, 0.7, 0.35) * pow(s, 8.0) * 0.45 + vec3(1.0, 0.85, 0.6) * pow(s, 90.0) * 0.8;
        c += vec3(1.5, 1.4, 1.2) * smoothstep(0.9985, 0.9992, s);
        // below the horizon: the haze over the sea and the snow
        c = mix(c, vec3(0.62, 0.72, 0.8), smoothstep(0.0, -0.2, up));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}
// the cold calm sea: slow ripples, a glitter path toward the sun, fading into the haze
function seaMat(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uSun: { value: SUN_DIR } }, transparent: false, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; uniform vec3 uSun; varying vec3 vW;
      void main(){
        vec3 v = normalize(vW - cameraPosition);
        float rip = sin(vW.x * 0.9 + uT * 0.8) * sin(vW.z * 0.7 - uT * 0.6) + 0.5 * sin((vW.x + vW.z) * 2.1 + uT * 1.7);
        vec3 c = mix(vec3(0.12, 0.3, 0.4), vec3(0.3, 0.52, 0.62), 0.5 + 0.12 * rip);
        float fres = pow(1.0 - abs(v.y), 3.0);
        c = mix(c, vec3(0.7, 0.8, 0.88), fres * 0.6);
        vec3 r = reflect(v, vec3(0.0, 1.0, 0.0)) + vec3(rip * 0.03, 0.0, rip * 0.03);
        float g = pow(max(0.0, dot(normalize(r), uSun)), 60.0);
        c += vec3(1.0, 0.85, 0.55) * g * 1.2;
        float dist = length(vW.xz - cameraPosition.xz);
        c = mix(c, vec3(0.78, 0.8, 0.8), smoothstep(40.0, 170.0, dist));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

// ------------------------------------------------------------------ the stone ring gate (outdoors and in Hyperborea) ------------------------------------------------------------------
const GATE_R = 1.9, GATE_Y = 1.78, MEMB_R = 1.6;
function makeGate(U, groundAt) {
  const g = new THREE.Group();
  const stones = [], runes = [], N = 15;
  sd = 1871;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2, x = Math.cos(a) * GATE_R, y = GATE_Y + Math.sin(a) * GATE_R;
    const b = box(0.62, 0.78, 0.7); b.rotateZ(a); b.translate(x, y, 0); stones.push(paint(b, [0x8a8272, 0x7a7466, 0x948a78][k % 3], 0.08));
    const r = box(0.16, 0.26, 0.04); r.rotateZ(a); const rx = Math.cos(a) * (GATE_R + 0.02), ry = GATE_Y + Math.sin(a) * (GATE_R + 0.02);
    runes.push(paint(at(r.clone(), rx, ry, 0.37), 0xffc860), paint(at(r, rx, ry, -0.37), 0xffc860));
  }
  // a capstone and two footing stones half sunk in the ground
  stones.push(paint(at(box(1.0, 0.5, 0.9), 0, GATE_Y + GATE_R + 0.32, 0), 0x6e685c, 0.05));
  for (const s of [-1, 1]) { const y0 = groundAt ? groundAt(s * 1.9) : 0; stones.push(paint(at(box(1.1, 0.7, 1.2), s * 1.9, y0 + 0.1, 0, 0, 0, s * 0.12), 0x6a6458, 0.06)); }
  g.add(mesh(stones, lambert({ vertexColors: true, flatShading: true }), 'hyperborea:gate'));
  g.add(mesh(runes, basic({ vertexColors: true }), 'hyperborea:runes'));
  const memb = new THREE.Mesh(new THREE.CircleGeometry(MEMB_R, 40), membraneMat(U)); memb.position.y = GATE_Y; memb.name = 'hyperborea:membrane'; g.add(memb);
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

// ------------------------------------------------------------------ Elder Aster ------------------------------------------------------------------
function makeElder() {
  const g = new THREE.Group();
  const robe = new THREE.LatheGeometry([[0.001, 0], [0.55, 0], [0.5, 0.25], [0.4, 0.9], [0.34, 1.4], [0.4, 1.85], [0.44, 2.0], [0.2, 2.12], [0.001, 2.14]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  const parts = [paint(robe, 0xf2ede0, 0)];
  parts.push(paint(at(new THREE.TorusGeometry(0.52, 0.05, 4, 14), 0, 0.12, 0, 0, Math.PI / 2), 0xd8a840));
  parts.push(paint(at(box(0.12, 1.9, 0.04), 0.12, 1.05, 0.38, 0, -0.08, 0.2), 0xd8a840));   // a gold sash
  for (const s of [-1, 1]) parts.push(paint(at(cyl(0.1, 0.17, 0.95, 6), s * 0.38, 1.45, 0.12, 0, 0.35, s * 0.18), 0xe8e2d2));
  const skin = 0xe8c8a0;
  for (const s of [-1, 1]) parts.push(paint(at(new THREE.SphereGeometry(0.08, 6, 4), s * 0.27, 1.02, 0.36), skin));
  const head = new THREE.SphereGeometry(0.19, 10, 8); head.scale(1, 1.3, 1.05); parts.push(paint(at(head, 0, 2.38, 0.02), skin));
  // long white hair and a long white beard, a laurel wreath
  const hair = new THREE.SphereGeometry(0.21, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62); hair.scale(1.05, 1.4, 1.1); parts.push(paint(at(hair, 0, 2.4, -0.02), 0xf8f6f0));
  parts.push(paint(at(box(0.36, 0.7, 0.12), 0, 2.0, -0.16), 0xf4f2ea));
  const beard = new THREE.ConeGeometry(0.15, 0.62, 6); beard.rotateX(Math.PI); parts.push(paint(at(beard, 0, 2.0, 0.16, 0, 0.18), 0xf8f6f0));
  parts.push(paint(at(new THREE.TorusGeometry(0.2, 0.035, 4, 12), 0, 2.55, 0.02, 0, Math.PI / 2 - 0.1), 0x5a9a3a));
  parts.push(paint(at(box(0.04, 0.1, 0.04), 0, 2.33, 0.2), 0xd8b088));   // the nose
  g.add(mesh(parts, lambert({ vertexColors: true, flatShading: true }), 'hyperborea:elder'));
  // pale blue eyes (unlit), a staff topped with a small gold sun
  const glowy = [];
  for (const s of [-1, 1]) glowy.push(paint(at(new THREE.SphereGeometry(0.03, 6, 4).scale(1.3, 0.7, 0.6), s * 0.075, 2.42, 0.19), 0x9fe0ff));
  glowy.push(paint(at(new THREE.CircleGeometry(0.2, 12), 0.55, 2.95, 0.3), 0xffd860), paint(at(new THREE.CircleGeometry(0.2, 12), 0.55, 2.95, 0.29, Math.PI), 0xffd860));
  g.add(mesh(glowy, basic({ vertexColors: true }), 'hyperborea:elder-glow'));
  g.add(mesh([paint(at(cyl(0.035, 0.045, 2.7, 6), 0.55, 1.35, 0.3), 0xc8a060)], lambert({ vertexColors: true }), 'hyperborea:staff'));
  const halo = glow(0xffd070, 1.2, 0.55); halo.position.set(0.55, 2.95, 0.3); g.add(halo);
  return g;
}
// a mute swan, about life size (the sea is far off, so they read)
function swanGeo() {
  const parts = [];
  const body = new THREE.SphereGeometry(0.5, 8, 6); body.scale(0.75, 0.55, 1.3); parts.push(paint(at(body, 0, 0.18, 0), 0xfbfbf6));
  const tail = new THREE.ConeGeometry(0.25, 0.5, 5); tail.rotateX(-Math.PI / 2 - 0.5); parts.push(paint(at(tail, 0, 0.35, -0.75), 0xf4f4ee));
  const n1 = cyl(0.08, 0.11, 0.7, 6); n1.rotateX(0.35); parts.push(paint(at(n1, 0, 0.65, 0.55), 0xfbfbf6));
  const n2 = cyl(0.07, 0.08, 0.45, 6); n2.rotateX(-0.3); parts.push(paint(at(n2, 0, 1.12, 0.62), 0xfbfbf6));
  parts.push(paint(at(new THREE.SphereGeometry(0.1, 6, 5).scale(1, 0.9, 1.3), 0, 1.33, 0.7), 0xfbfbf6));
  const beak = new THREE.ConeGeometry(0.05, 0.2, 5); beak.rotateX(Math.PI / 2 + 0.3); parts.push(paint(at(beak, 0, 1.3, 0.86), 0xe87a20));
  return mergeGeometries(parts, false);
}

// ------------------------------------------------------------------ the land ------------------------------------------------------------------
function buildLand(api) {
  return () => {
    const root = new THREE.Group();
    const U = api.U;
    sd = 12000;
    // ---- the ground: polar grid, vertex coloured (meadow and flowers, a marble path, snow up the slopes, a pebble shore) ----
    {
      const RS = 44, AS = 72, RMAX = 60, pos = [], col = [], idx = [];
      const radii = []; for (let i = 0; i <= RS; i++) radii.push(RMAX * Math.pow(i / RS, 1.25));
      const c = new THREE.Color(), path = new THREE.Color(0.9, 0.88, 0.82), snow = new THREE.Color(0.94, 0.96, 1.0), shore = new THREE.Color(0.62, 0.6, 0.55);
      for (let i = 0; i <= RS; i++) for (let j = 0; j < AS; j++) {
        const a = (j / AS) * Math.PI * 2 + (i % 2) * (Math.PI / AS), r = radii[i];
        const x = Math.cos(a) * r, z = Math.sin(a) * r, y = groundH(x, z);
        pos.push(x, y, z);
        const n = vn(x * 0.16, z * 0.16), n2 = vn(x * 0.7 + 40, z * 0.7), w = seaW(x, z);
        c.setRGB(0.36 + 0.12 * n, 0.6 + 0.12 * n2, 0.24 + 0.05 * n);                       // spring meadow
        const fl = vn(x * 1.3 + 9, z * 1.3 - 4);                                             // flower drifts
        if (fl > 0.8) c.setRGB(0.98, 0.9, 0.4); else if (fl < 0.12) c.setRGB(0.82, 0.86, 0.98); else if (n2 > 0.86) c.setRGB(0.95, 0.95, 0.92);
        const p = Math.max(sstep(1.9, 1.3, Math.abs(x)) * (z > 6 ? 1 : 0) * sstep(33, 31, r), sstep(7, 6.2, r));
        if (p > 0) c.lerp(path, p);
        c.lerp(snow, sstep(34, 44, r) * (1 - w));
        if (r > 42 && vn(x * 0.25 + 7, z * 0.25) > 0.62) c.lerp(new THREE.Color(0.42, 0.46, 0.54), 0.75 * (1 - w));   // bare rock showing through the snow
        c.lerp(shore, sstep(28, 33, r) * w);
        col.push(c.r, c.g, c.b);
      }
      for (let i = 0; i < RS; i++) for (let j = 0; j < AS; j++) {
        const a = i * AS + j, b = i * AS + ((j + 1) % AS), cc = (i + 1) * AS + j, d = (i + 1) * AS + ((j + 1) % AS);
        idx.push(a, b, cc, b, d, cc);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, lambert({ vertexColors: true })); m.name = 'hyperborea:ground'; root.add(m);
    }
    const marble = [], gold = [], nature = [], far = [];
    const circ = [];
    // ---- the round temple on the hill: two steps, twelve columns, a ring beam, a dome; a gold sun on the altar ----
    marble.push(paint(at(cyl(STEP1.r, STEP1.r + 0.15, 1.0, 32), 0, STEP1.top - 0.5, 0), 0xe8e4da, 0.02));
    marble.push(paint(at(cyl(STEP2.r, STEP2.r + 0.1, 0.3, 32), 0, STEP2.top - 0.15, 0), 0xf2eee6, 0.02));
    const base = STEP2.top;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + Math.PI / 12, x = Math.cos(a) * COL_R, z = Math.sin(a) * COL_R;
      marble.push(paint(at(cyl(0.3, 0.34, COL_H, 10), x, base + COL_H / 2, z), 0xf6f3ec, 0.03));
      marble.push(paint(at(box(0.8, 0.22, 0.8), x, base + 0.11, z, a), 0xe2ddd2), paint(at(box(0.84, 0.24, 0.84), x, base + COL_H - 0.12, z, a), 0xe2ddd2));
      circ.push({ x, z, r: 0.38, h: base + COL_H });
    }
    { const ring = new THREE.CylinderGeometry(COL_R + 0.55, COL_R + 0.55, 0.6, 32, 1, true); marble.push(paint(at(ring, 0, base + COL_H + 0.3, 0), 0xece8de)); }
    { const ring = new THREE.CylinderGeometry(COL_R + 0.55, COL_R + 0.55, 0.6, 32, 1, true); ring.scale(-1, 1, 1); marble.push(paint(at(ring, 0, base + COL_H + 0.3, 0), 0xd8d2c4)); }
    { const dome = new THREE.SphereGeometry(DOME_R, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.62, 1); marble.push(paint(at(dome, 0, base + COL_H + 0.6, 0), 0xf0ead8, 0.02));
      const dIn = new THREE.SphereGeometry(DOME_R - 0.15, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2); dIn.scale(-1, 0.6, 1); gold.push(paint(at(dIn, 0, base + COL_H + 0.6, 0), 0xc8a050)); }
    marble.push(paint(at(cyl(0.7, 0.85, 1.1, 12), 0, base + 0.55, 0), 0xe8e2d6));
    gold.push(paint(at(new THREE.CircleGeometry(0.85, 16), 0, base + 2.0, 0.02), 0xffd860), paint(at(new THREE.CircleGeometry(0.85, 16), 0, base + 2.0, -0.02, Math.PI), 0xffd860));
    for (let k = 0; k < 12; k++) { const r = new THREE.ConeGeometry(0.12, 0.5, 3); r.rotateZ(-Math.PI / 2); r.translate(1.1, 0, 0); r.rotateZ((k / 12) * Math.PI * 2); gold.push(paint(at(r, 0, base + 2.0, 0), 0xffc040)); }
    circ.push({ x: 0, z: 0, r: 0.9, h: base + 1.1 });
    // ---- the standing stone ring ----
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.2, x = RING.x + Math.cos(a) * RING.r, z = RING.z + Math.sin(a) * RING.r, h = rnd(2.0, 3.2), y0 = groundH(x, z);
      nature.push(paint(at(box(0.9, h, 0.5), x, y0 + h / 2 - 0.2, z, -a + Math.PI / 2, rnd(-0.08, 0.08)), 0x9a9890, 0.08));
      circ.push({ x, z, r: 0.55, h: y0 + h });
    }
    nature.push(paint(at(box(1.6, 0.35, 1.0), RING.x, groundH(RING.x, RING.z) + 0.15, RING.z, 0.4), 0x8a8880, 0.05));
    // ---- birches, boulders, ferns ----
    const clear = (x, z, m) => (Math.abs(x) < 3 && z > 5) || Math.hypot(x, z) < 15 || Math.hypot(x - RING.x, z - RING.z) < RING.r + 2 || STONES.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < m) || Math.hypot(x - ELDER_AT.x, z - ELDER_AT.z) < 3;
    let trees = 0;
    for (let k = 0; k < 260 && trees < 34; k++) {
      const a = rnd(0, Math.PI * 2), r = rnd(16, 40), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (clear(x, z, 3) || seaW(x, z) > 0.3 || r > walkR(x, z) + 2) continue;
      const y0 = groundH(x, z), h = rnd(5, 8.5), lean = rnd(-0.06, 0.06);
      nature.push(paintY(at(cyl(0.11, 0.17, h, 6), x, y0 + h / 2, z, 0, lean), 0xf4f2ec, 0xeceae2, 0, 1, 0.05));
      for (let b = 0; b < 4; b++) nature.push(paint(at(box(0.36, 0.08, 0.36), x + lean * (b * 1.2 + 1), y0 + 1 + b * 1.15 + rnd(0, 0.5), z, rnd(0, 3)), 0x2a2826));
      for (let q = 0; q < 3; q++) { const cr = new THREE.IcosahedronGeometry(rnd(1.0, 1.6), 0); cr.scale(1, 1.25, 1); nature.push(paint(at(cr, x + rnd(-0.7, 0.7), y0 + h - 0.6 + rnd(-0.8, 0.6), z + rnd(-0.7, 0.7)), [0x8ac850, 0xa8d860, 0x78b848][q], 0.08)); }
      circ.push({ x, z, r: 0.35, h: y0 + h }); trees++;
    }
    for (let k = 0; k < 60; k++) {
      const a = rnd(0, Math.PI * 2), r = rnd(14, 42), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (clear(x, z, 1.6)) continue;
      const y0 = groundH(x, z);
      if (k % 3 === 0) { const b = new THREE.DodecahedronGeometry(rnd(0.3, 0.9)); b.scale(1, 0.65, 1); nature.push(paint(at(b, x, y0 + 0.12, z, rnd(0, 3)), 0x9a9a94, 0.1)); continue; }
      for (let f = 0; f < 5; f++) { const l = rnd(0.5, 0.9), g = new THREE.ConeGeometry(0.14, l, 3); g.translate(0, l / 2, 0); g.rotateX(0.9); g.rotateY((f / 5) * Math.PI * 2 + rnd(0, 0.5)); nature.push(paint(at(g, x, y0, z), 0x4a8a34, 0.15)); }
    }
    // ---- the far north: a ring of snowy peaks on the land side, icebergs out at sea ----
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2 + rnd(-0.08, 0.08), r = rnd(78, 118), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (seaW(x, z) > 0.4) { if (k % 2) continue; const ib = new THREE.DodecahedronGeometry(rnd(2.5, 6)); ib.scale(1.4, rnd(0.5, 0.9), 1); far.push(paintY(at(ib, x * 0.8, SEA_Y + 0.5, z * 0.8, rnd(0, 3)), 0xb8dcef, 0xffffff, -2, 3, 0.05)); continue; }
      const h = rnd(28, 62), m = new THREE.ConeGeometry(rnd(22, 34), h, 7, 3); m.translate(0, h / 2 - 4, 0);
      far.push(paintY(at(m, x, 0, z, rnd(0, 3)), 0x5a6a80, 0xf6f8ff, h * 0.32, h * 0.5, 0.06));
    }
    // ---- the sea ----
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(380, 190, 1, 1), seaMat(U)); sea.rotation.x = -Math.PI / 2; sea.position.set(0, SEA_Y, -125); sea.name = 'hyperborea:sea'; root.add(sea);
    root.add(mesh(marble, lambert({ vertexColors: true }), 'hyperborea:temple'));
    root.add(mesh(gold, basic({ vertexColors: true, side: THREE.DoubleSide }), 'hyperborea:gold'));
    root.add(mesh(nature, lambert({ vertexColors: true, flatShading: true }), 'hyperborea:nature'));
    root.add(mesh(far, lambert({ vertexColors: true, flatShading: true }), 'hyperborea:far'));
    { const s = glow(0xffd070, 4.5, 0.5); s.position.set(0, base + 2.0, 0); root.add(s); }
    // ---- swans gliding on the sea ----
    const sg = swanGeo(), swanMat = lambert({ vertexColors: true, flatShading: true }), swans = [];
    for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(sg, swanMat); s.name = 'hyperborea:swan'; s.userData = { cx: rnd(-14, 14), cz: rnd(-44, -38), r: rnd(2.5, 6), w: rnd(0.08, 0.16) * (k % 2 ? 1 : -1), p: rnd(0, 6) }; root.add(s); swans.push(s); }
    // ---- the sky, the gate home, Elder Aster, the sunstones ----
    const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), skyMat(U)); sky.name = 'hyperborea:sky'; sky.renderOrder = -10; sky.frustumCulled = false; root.add(sky);
    const gate = makeGate(U, (x) => groundH(x, GATE_Z) - groundH(0, GATE_Z)); gate.position.set(0, groundH(0, GATE_Z), GATE_Z); root.add(gate);
    { const s = glow(0xffc060, 4.5, 0.45); s.position.set(0, groundH(0, GATE_Z) + GATE_Y, GATE_Z); root.add(s); }
    circ.push({ x: -GATE_R, z: GATE_Z, r: 0.45, h: 9 }, { x: GATE_R, z: GATE_Z, r: 0.45, h: 9 });
    const elder = makeElder(); elder.position.set(ELDER_AT.x, groundH(ELDER_AT.x, ELDER_AT.z), ELDER_AT.z); elder.userData.y0 = elder.position.y; root.add(elder);
    circ.push({ x: ELDER_AT.x, z: ELDER_AT.z, r: 0.55, h: 9 });
    const stones = new THREE.Group(); root.add(stones);
    const stoneMat = basic({ color: 0xffd040 });
    STONES.forEach(([x, z], i) => {
      const y = floorLocal(x, z, 9) + 0.9;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.2).scale(0.8, 1.5, 0.8), stoneMat); m.position.set(x, y, z); m.name = 'hyperborea:sunstone';
      m.add(glow(0xffc040, 1.5, 0.75));
      m.userData = { i, x, z, y };
      stones.add(m);
    });
    api.land = { root, sky, gate, elder, stones, swans, circ };
    api.syncStones();
    const domeY = base + COL_H;
    const solid = (x, y, z) => { const r = Math.hypot(x, z); return (y < floorLocal(x, z, y + 9) + 0.15 && r < 58) || (r < DOME_R + 0.6 && y > domeY && y < domeY + 0.6 + DOME_R * 0.62); };
    const collide = (x, z, r, y) => {
      let hit = false, nx = 0, nz = 0;
      for (const c of circ) {
        if (y >= c.h) continue;
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-6) { x = c.x + dx / d * m; z = c.z + dz / d * m; nx = dx / d; nz = dz / d; hit = true; }
      }
      const d = Math.hypot(x, z), lim = walkR(x, z);
      if (d > lim) { x *= lim / d; z *= lim / d; nx = -x / lim; nz = -z / lim; hit = true; }
      return hit ? { x, z, nx, nz } : null;
    };
    return {
      group: root, size: [100, 100], cols: [], name: 'Hyperborea', bake: false, halos: false,
      spawn: SPAWN, exit: { x: 0, z: -49.5, r: 0.05 },   // the way home is the gate (hyperborea.js), not an exit ring
      cam: { maxDist: 3.2, height: 40 },
      lights: [{ x: 0, y: base + 2.4, z: 0, c: 0xfff0d0, i: 0.35 }, { x: 0, y: GATE_Y + 2, z: GATE_Z, c: 0xffc060, i: 0.3 }],
      interact: [api.elderSpot],
      collide, solid,
      update: (t) => api.landUpdate(t),
    };
  };
}

// ------------------------------------------------------------------ the module ------------------------------------------------------------------
export function makeHyperborea(ctx) {
  const { scene, G, P, camera, quests, say, toast, Sfx } = ctx;
  let SV = {}; try { SV = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { SV = {}; }
  SV.got ||= {};
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(SV)); } catch (e) { /* private mode */ } };
  const S = { inside: false, armed: true, armedIn: false, t: 0, flash: 0, flashT: 0, words: null, near: false, talkN: 0, entries: 0 };
  const U = { uT: { value: 0 }, uR: { value: MEMB_R } };
  const api = { S, SV, U, spot: GATE_SPOT };
  const count = () => STONES.reduce((n, _, i) => n + (SV.got[i] ? 1 : 0), 0);

  const A = GATE_SPOT;   // the forest gate into Agartha; Hyperborea is through Agartha's north gate
  const AG = ctx.agartha;

  // the journey: a golden veil over the fade, with words the first time (down through Agartha, out beyond the north wind)
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;background:radial-gradient(circle,#fff6d8 0%,#ffc860 45%,#c06a10 100%);opacity:0;pointer-events:none;z-index:46;display:flex;align-items:center;justify-content:center;text-align:center;font:bold 30px monospace;letter-spacing:6px;color:#5a3000;text-shadow:0 0 12px #fff2c0;padding:0 16px';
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
    chime(inward);
    if (inward && !SV.seen) { S.words = ['UP, OUT OF THE TOP OF THE WORLD', 'BEYOND THE NORTH WIND', 'HYPERBOREA']; S.flash = 4.2; }
    else { S.words = null; S.flash = 1.6; veil.textContent = ''; }
    S.flashT = 0;
  }
  api.go = () => {
    if (INTM.current() === ROOM) return true;
    S.armed = false;
    travel(true);
    return INTM.enter(ROOM, { returnTo: AG ? AG.homeTo() : { x: A.x + 2.8, z: A.z, yaw: Math.PI / 2 } });
  };
  // the gate in Hyperborea leads back down into Agartha, in front of its north gate
  api.back = () => { if (INTM.current() !== ROOM) return false; travel(false); return AG && AG.fromNorth ? AG.fromNorth() : INTM.exit(); };
  if (AG) AG.toNorth = () => api.go();

  // ---------- the land ----------
  INTM.registerRoom(ROOM, { name: 'Hyperborea', build: buildLand(api) });
  api.syncStones = () => { if (!api.land) return; for (const m of api.land.stones.children) m.visible = !SV.got[m.userData.i]; };
  const LINES = {
    intro: [
      [ELDER, 'Oh! Oh, a visitor! Something new! Nothing new has happened here in four hundred years.'],
      [ELDER, 'Welcome to Hyperborea, beyond the north wind. The sun never sets. Nobody is ever sick. The weather is perfect. Every. Single. Day.'],
      [ELDER, 'I am Aster. I am nine hundred and twelve. You look tired, small one. Overworked? How exotic. Tell me everything. Actually, first, a favour.'],
      [ELDER, 'The seven sunstones of our temple blew away in the one gust of wind we ever had. It was very exciting. Bring them back and I will pay you.'],
      [ELDER, 'The money is from the last traveller. He said it would be useful "down south". Please take it. We have nothing to spend it on.'],
    ],
    idle: [
      [[ELDER, 'Is it true that down south the sun goes away every night? And you just let it?']],
      [[ELDER, 'The swans come every spring to sing for us. Between you and me, they are not great singers. Do not tell them.']],
      [[ELDER, 'You came through the gate under the earth? Then you passed through Agartha. Lovely people. They never come up for air.']],
      [[ELDER, 'We live to a thousand here. I have tried every hobby. Twice. I am currently learning to be bored. I am very good at it.']],
      [[ELDER, 'Do you have bosses down there? What is a boss like? Do they glow?']],
    ],
    done: [
      [ELDER, 'All seven sunstones! The temple shines again. That is the most exciting thing to happen since the gust.'],
      [ELDER, 'Here is the traveller\'s money, as promised. And come back. Please. Tell me about traffic. I have heard of traffic.'],
    ],
    after: [[ELDER, 'Back again! Wonderful. Sit. Tell me about something terrible. A Monday, perhaps.']],
  };
  function talk() {
    if (G.dialog) return;
    const n = count();
    if (!SV.met) { SV.met = 1; store(); say(LINES.intro, () => { quests && quests.track && quests.track(ROOM); toast('New quest: The Seven Sunstones', 3); Sfx.jingle && Sfx.jingle(); }); return; }
    if (n >= STONES.length && !SV.done) { say(LINES.done, () => { SV.done = 1; store(); ctx.addCash && ctx.addCash(150); Sfx.jingle && Sfx.jingle(); toast('+$150 from Elder Aster', 3); }); return; }
    if (SV.done) { say(LINES.after); return; }
    const line = LINES.idle[S.talkN++ % LINES.idle.length];
    say([...line, [ELDER, `Sunstones back: ${n} of ${STONES.length}. The others are out there somewhere. They glow gold. Not subtle.`]]);
  }
  api.elderSpot = { id: 'elder', x: ELDER_AT.x, z: ELDER_AT.z + 1.2, r: 2.2, label: 'Talk to Elder Aster', onUse: talk };
  INTM.on('interact', (id, spot) => { if (id === ROOM && spot === 'elder') { talk(); return true; } return false; });

  function grab(i) {
    if (SV.got[i]) return;
    SV.got[i] = 1; store(); api.syncStones(); Sfx.pickup();
    const n = count();
    toast(n >= STONES.length ? `Sunstone ${n}/${STONES.length}. That's all of them. Back to Elder Aster.` : `Sunstone ${n}/${STONES.length}`, 2.5);
  }
  api.landUpdate = (t) => {
    const L = api.land; if (!L) return;
    const R = window.__INT && window.__INT.room; if (!R) return;
    const lx = P.x - R.origin.x, lz = P.z - R.origin.z;
    L.sky.position.set(camera.position.x - R.origin.x, camera.position.y, camera.position.z - R.origin.z);
    // Elder Aster turns to watch the cat when he is close
    const o = L.elder, dx = lx - ELDER_AT.x, dz = lz - ELDER_AT.z, d = Math.hypot(dx, dz);
    const want = d < 9 ? Math.atan2(dx, dz) : 0.25;
    let dy = want - o.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); o.rotation.y += dy * 0.06;
    o.position.y = o.userData.y0 + Math.sin(t * 0.8) * 0.02;
    // swans glide slow circles on the sea
    for (const s of L.swans) { const u = s.userData, a = u.p + t * u.w; s.position.set(u.cx + Math.cos(a) * u.r, SEA_Y - 0.05 + Math.sin(t * 1.3 + u.p) * 0.03, u.cz + Math.sin(a) * u.r); const k = Math.sign(u.w); s.rotation.y = Math.atan2(-Math.sin(a) * k, Math.cos(a) * k); }
    // sunstones bob and spin; walking into one picks it up
    for (const m of L.stones.children) {
      if (!m.visible) continue;
      const u = m.userData; m.position.y = u.y + Math.sin(t * 2 + u.i) * 0.12; m.rotation.y = t * 1.5 + u.i;
      if (Math.hypot(lx - u.x, lz - u.z) < 0.95 && Math.abs(P.y + 0.4 - u.y) < 1.4) grab(u.i);
    }
    // the gate home: walk into the swirl
    const gd = Math.hypot(lx, lz - SPAWN.z);
    if (!S.armedIn && gd > 1.0) S.armedIn = true;
    if (S.armedIn && !G.dialog && Math.abs(lz - GATE_Z) < 0.45 && Math.abs(lx) < 1.35) { S.armedIn = false; api.back(); }
  };
  INTM.on('enter', (id) => {
    if (id !== ROOM) return;
    S.inside = true; S.armedIn = false; S.entries++;
    setFloorProvider((x, z, y) => { const R = window.__INT && window.__INT.room; return R ? floorLocal(x - R.origin.x, z - R.origin.z, y) : 0; });
    const R = window.__INT && window.__INT.room; if (R && R.exitM) R.exitM.visible = false;
    if (!SV.seen) { SV.seen = 1; store(); setTimeout(() => toast('Hyperborea, beyond the north wind. The sun never sets here.', 4), 3600); }
  });
  INTM.on('exit', (id) => { if (id !== ROOM) return; S.inside = false; S.armed = false; setFloorProvider(colTop); });
  INTM.on('env', (id) => {
    if (id !== ROOM) return;
    if (ctx.hemi) { ctx.hemi.intensity = 1.9; ctx.hemi.color.set(0xf4f8ff); ctx.hemi.groundColor.set(0xb8c0b0); }
    if (scene.fog) { scene.fog.color.setRGB(0.74, 0.82, 0.9); scene.fog.near = 50; scene.fog.far = 185; }
    if (ctx.post && ctx.post.comp) ctx.post.comp.uniforms.night.value = 0;
  });

  // ---------- quest log ----------
  const DEF = {
    id: ROOM, kind: 'side', title: 'The Seven Sunstones', giver: 'Elder Aster', where: 'Hyperborea', reward: 150,
    blurb: 'Elder Aster of Hyperborea lost the seven sunstones of his temple in the only gust of wind in four hundred years. Find them and bring them back.',
    status: () => (!SV.met ? 'hidden' : SV.done ? 'done' : 'active'),
    guide() {
      const n = count(), R = window.__INT && window.__INT.room;
      if (INTM.current() === ROOM && R) {
        if (n >= STONES.length) return { obj: 'Bring the sunstones back to Elder Aster by the temple.', check: { x: R.origin.x + ELDER_AT.x, z: R.origin.z + ELDER_AT.z + 1, r: 2, label: 'Elder Aster', col: COL } };
        let best = null, bd = 1e9;
        STONES.forEach(([x, z], i) => { if (SV.got[i]) return; const d = Math.hypot(P.x - R.origin.x - x, P.z - R.origin.z - z); if (d < bd) { bd = d; best = [x, z]; } });
        return { obj: `Find the sunstones (${n}/${STONES.length}). They glow gold.`, check: best && bd > 1.5 ? { x: R.origin.x + best[0], z: R.origin.z + best[1], r: 1.2, label: 'Sunstone', col: COL } : null };
      }
      const obj = n >= STONES.length ? 'Go back to Hyperborea and give Elder Aster his sunstones.' : `Go back to Hyperborea (${n}/${STONES.length} sunstones): through the stone gate in the Hollow Woods, then Agartha's blue north gate.`;
      if (INTM.current() === 'agartha' && R && AG) return { obj, check: { x: R.origin.x, z: R.origin.z + AG.NORTH_Z, r: 2.5, label: 'North gate', col: COL } };
      const far = Math.hypot(P.x - A.x, P.z - A.z) > 3;
      return { obj, check: far ? { x: A.x, z: A.z, r: 2.5, label: 'Stone gate', col: COL } : null };
    },
  };
  if (quests && quests.register) quests.register(DEF);

  // ---------- per frame ----------
  api.update = (dt) => {
    S.t += dt;
    if (S.flash > 0) {
      S.flash = Math.max(0, S.flash - dt); S.flashT += dt;
      if (S.words) { const k = Math.min(S.words.length - 1, Math.floor(S.flashT / 1.15)); if (veil.textContent !== S.words[k]) veil.textContent = S.words[k]; }
      veil.style.opacity = String(Math.min(1, S.flash / 0.8));
    }
    if (INTM.current() === ROOM) U.uT.value = S.t;
  };

  // ---------- debug ----------
  api.stones = () => { STONES.forEach((_, i) => { SV.got[i] = 1; }); store(); api.syncStones(); return count(); };
  api.reset = () => { SV = api.SV = { got: {} }; store(); S.talkN = 0; api.syncStones(); };
  api.count = count;
  api.STONES = STONES; api.ELDER_AT = ELDER_AT; api.GATE_Z = GATE_Z; api.floorLocal = floorLocal;
  api.state = () => ({ inside: INTM.current() === ROOM, armed: S.armed, met: !!SV.met, got: count(), done: !!SV.done, entries: S.entries });
  window.__HYPERBOREA = api;
  return api;
}
