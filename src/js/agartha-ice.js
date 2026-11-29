// The ice kit for Agartha (agartha.js and its rooms agartha-deep.js, agartha-city.js): seeded RNG, vertex-painted
// geometry helpers, the stone ring gate, and the shaders that make the land frozen (cracked glittering ice and snow for
// the ground, flat-faceted glowing crystal, the inner-earth / cavern sky, drifting diamond dust, halo points).
// Everything is procedural. Nothing here runs until a room of Agartha is built (first visit).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lambert, basic } from './gfx.js';

let sd = 7;
export const seed = (n) => { sd = n; };
export const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
export const rnd = (a, b) => a + rr() * (b - a);
export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

// ------------------------------------------------------------------ geometry helpers ------------------------------------------------------------------
/** Vertex-paint a geometry one colour (per-face brightness jitter), or bottom-to-top from hex to hexTop. */
export function paint(g, hex, jit = 0, hexTop) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const c = new THREE.Color(hex), c2 = hexTop !== undefined ? new THREE.Color(hexTop) : null, p = g.attributes.position, n = p.count, a = new Float32Array(n * 3);
  let y0 = 0, y1 = 1; if (c2) { g.computeBoundingBox(); y0 = g.boundingBox.min.y; y1 = Math.max(y0 + 1e-3, g.boundingBox.max.y); }
  for (let i = 0; i < n; i += 3) {
    const k = 1 + (jit ? rnd(-jit, jit) : 0);
    for (let j = 0; j < 3 && i + j < n; j++) {
      const t = c2 ? (p.getY(i + j) - y0) / (y1 - y0) : 0;
      a[(i + j) * 3] = (c.r + (c2 ? (c2.r - c.r) * t : 0)) * k; a[(i + j) * 3 + 1] = (c.g + (c2 ? (c2.g - c.g) * t : 0)) * k; a[(i + j) * 3 + 2] = (c.b + (c2 ? (c2.b - c.b) * t : 0)) * k;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export const at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { if (rz) g.rotateZ(rz); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (a, b, h, s = 8) => new THREE.CylinderGeometry(a, b, h, s);
export function mesh(geos, mat, name) { const m = new THREE.Mesh(mergeGeometries(geos, false), mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix(); return m; }
export const stoneMat = () => lambert({ vertexColors: true, flatShading: true });
export const glowMat = () => basic({ vertexColors: true });

/** A six-sided ice crystal standing at x, y, z (deep blue at the root, pale at the tip), leaning a little. */
export function spire(out, x, y, z, h, r, lean = 0.3, c0 = 0x2f78c0, c1 = 0xc8f6ff) {
  const g = mergeGeometries([at(cyl(r * 0.6, r, h * 0.78, 6), 0, h * 0.39, 0), at(new THREE.ConeGeometry(r * 0.6, h * 0.22, 6), 0, h * 0.89, 0)].map((q) => q.toNonIndexed()), false);
  g.rotateZ(rnd(-lean, lean)); g.rotateX(rnd(-lean, lean)); g.rotateY(rnd(0, 3));
  out.push(paint(at(g, x, y - 0.15, z), c0, 0.1, c1));
}
/** A cluster of spires round cx, cz. */
export function cluster(out, cx, y, cz, n, hBig, spread = 1.1, c0, c1) {
  for (let k = 0; k < n; k++) { const h = k ? rnd(0.3, 0.6) * hBig : hBig; spire(out, cx + (k ? rnd(-spread, spread) : 0), y, cz + (k ? rnd(-spread, spread) : 0), h, h * 0.13 + 0.08, k ? 0.4 : 0.12, c0, c1); }
}
/** An icicle hanging down from x, y, z. */
export function icicle(out, x, y, z, len, r = 0.07) {
  const g = new THREE.ConeGeometry(r, len, 5); g.rotateX(Math.PI); out.push(paint(at(g, x, y - len / 2, z), 0xd8f8ff, 0.06, 0x7fc4ee));
}
/** A row of icicles along a segment. */
export function icicles(out, x0, z0, x1, z1, y, n, lmin = 0.25, lmax = 0.9) {
  for (let k = 0; k < n; k++) { const t = (k + rnd(0.2, 0.8)) / n, l = rnd(lmin, lmax); icicle(out, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, l, 0.04 + l * 0.06); }
}
/** A frost-covered pine: white tiers on a dark trunk. */
export function pine(out, x, y, z, h) {
  out.push(paint(at(cyl(0.12, 0.2, h * 0.35, 5), x, y + h * 0.17, z), 0x3a3540));
  for (let k = 0; k < 4; k++) { const r = h * (0.34 - k * 0.07), g = new THREE.ConeGeometry(r, h * 0.36, 6); out.push(paint(at(g, x, y + h * (0.36 + k * 0.19), z, rnd(0, 1)), k % 2 ? 0xe4f2ff : 0xbcd8f0, 0.07)); }
}
/** A polar-grid ground mesh for a height function (finer toward the middle). */
export function polarGround(hFn, RS, AS, RMAX, pw, mat) {
  const pos = [], idx = [];
  for (let i = 0; i <= RS; i++) for (let j = 0; j < AS; j++) {
    const a = (j / AS) * TAU + (i % 2) * (Math.PI / AS), r = RMAX * Math.pow(i / RS, pw), x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, hFn(x, z), z);
  }
  for (let i = 0; i < RS; i++) for (let j = 0; j < AS; j++) { const a = i * AS + j, b = i * AS + ((j + 1) % AS), c = (i + 1) * AS + j, d = (i + 1) * AS + ((j + 1) % AS); idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.updateMatrix(); return m;
}

// ------------------------------------------------------------------ shaders ------------------------------------------------------------------
const fogU = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
const FOG_F = 'uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;';
const NOISE2 = `float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
const OUT = 'gl_FragColor = vec4(pow(max(c, 0.0), vec3(2.2)), al);\n#include <colorspace_fragment>';

// the swirl inside each gate: gold (home), ice blue (north), violet (the deep / the city)
export function membraneMat(U, ice) {
  return new THREE.ShaderMaterial({
    uniforms: U, defines: ice ? { ICE: ice === true ? 1 : ice } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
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
        #if ICE == 2
        c = mix(vec3(0.16, 0.05, 0.42), vec3(0.62, 0.5, 1.0), s1 * s2) + vec3(0.1, 0.45, 0.6) * s3 * (1.0 - r);
        c = mix(c, vec3(0.02, 0.0, 0.1), smoothstep(0.5, 0.0, r) * 0.8);
        #endif
        #endif
        float al = smoothstep(1.0, 0.86, r) * (0.62 + 0.3 * s1);
        gl_FragColor = vec4(c, al);
      }`,
  });
}

/** The sky. kind 'hub': the frozen far side of the inner earth overhead, the inner sun (uWarm 0 frosted over, 1 burning),
 *  an ice halo and aurora. kind 'cave': a dark ice vault with glowing veins (uTint). */
export function skyMat(U, kind = 'hub', tint = 0x58c8ff) {
  return new THREE.ShaderMaterial({
    uniforms: { uT: U.uT, uWarm: U.uWarm, uTint: { value: new THREE.Color(tint) } }, defines: kind === 'cave' ? { CAVE: 1 } : {}, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT; uniform float uWarm; uniform vec3 uTint; varying vec3 vD;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n3(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD); float up = d.y, al = 1.0; float a = acos(clamp(up, -1.0, 1.0));
        #ifdef CAVE
        float n = fbm(d * 4.0);
        vec3 c = mix(vec3(0.03, 0.07, 0.17), vec3(0.1, 0.24, 0.42), n);
        float v = abs(fbm(d * 5.0 + 3.0) - 0.47);
        c += uTint * smoothstep(0.035, 0.0, v) * (0.55 + 0.3 * sin(uT * 0.8 + d.x * 9.0));
        c += uTint * exp(-a * 2.2) * 0.45;
        vec3 g = floor(d * 70.0); float st = h3(g);
        c += vec3(0.8, 0.95, 1.0) * step(0.992, st) * (0.4 + 0.6 * sin(uT * 2.0 + st * 90.0)) * smoothstep(-0.1, 0.3, up);
        c = mix(c, vec3(0.02, 0.05, 0.12), smoothstep(0.05, -0.3, up));
        #else
        // the far side of the inner earth, frozen: dark sea ice, pale ice sheets, white ridges, long cracks
        float n = fbm(d * 3.2 + vec3(4.1, 0.0, 2.7));
        vec3 c = mix(vec3(0.1, 0.27, 0.45), vec3(0.5, 0.72, 0.88), smoothstep(0.44, 0.52, n));
        c = mix(c, vec3(0.93, 0.97, 1.0), smoothstep(0.6, 0.7, n));
        float cr = abs(fbm(d * 8.0 + 9.0) - 0.5); c = mix(c, vec3(0.82, 0.95, 1.0), smoothstep(0.02, 0.0, cr) * 0.22);
        float cl = fbm(vec3(d.x * 5.0 + uT * 0.004, d.y * 9.0, d.z * 5.0 - uT * 0.003));
        c = mix(c, vec3(0.96, 0.98, 1.0), smoothstep(0.55, 0.75, cl) * 0.6);
        // haze: thousands of miles of cold air between here and the far side
        float hz = smoothstep(-0.05, 0.85, up);
        c = mix(c, mix(vec3(0.56, 0.7, 0.9), vec3(0.74, 0.85, 0.98), uWarm), 0.3 + 0.5 * hz);
        // aurora ribbons round the middle of the sky
        float au = sin(atan(d.z, d.x) * 3.0 + fbm(d * 2.0 + vec3(0.0, uT * 0.03, 0.0)) * 7.0);
        float band = smoothstep(0.2, 0.45, up) * smoothstep(0.9, 0.6, up);
        c += (0.3 + 0.7 * uWarm) * band * pow(max(au, 0.0), 5.0) * mix(vec3(0.15, 0.95, 0.6), vec3(0.65, 0.4, 1.0), smoothstep(0.3, 0.8, up)) * 0.55;
        // the inner sun: frosted over and pale, or burning gold; a 22 degree ice halo round it
        vec3 sunC = mix(vec3(0.72, 0.86, 1.0), vec3(1.0, 0.84, 0.56), uWarm);
        c += sunC * exp(-a * 3.2) * (0.25 + 0.4 * uWarm) + sunC * exp(-a * a * 260.0) * (0.5 + 1.3 * uWarm);
        c = mix(c, mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.98, 0.9), uWarm), smoothstep(0.075, 0.065, a));
        c += vec3(0.9, 0.96, 1.0) * exp(-pow((a - 0.42) * 20.0, 2.0)) * (0.2 + 0.15 * uWarm);
        c = mix(c, vec3(0.74, 0.84, 0.96), smoothstep(0.02, -0.25, up));
        #endif
        ${OUT}
      }`,
  });
}

/** The ground: cracked ice with a deeper crack layer under it, snow with blue shade, frosted paving, all glittering.
 *  kind HUB: paving round the temple, the frozen sea, snow up the rim, a frozen stream. DEEP: all ice, darker walls.
 *  CITY: frosted paving with ice channels. */
export function groundMat(U, kind, extra = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fogU(), uT: U.uT, uWarm: U.uWarm, ...extra }, defines: { [kind]: 1 }, fog: true,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vZ;
      void main(){ vP = position; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uWarm; ${FOG_F}
      #ifdef HUB
      uniform vec2 uStream;
      #endif
      varying vec3 vP; varying vec3 vN; varying vec3 vW; varying float vZ;
      ${NOISE2}
      float cracks(vec2 p){
        vec2 q = p + 1.6 * vec2(n2(p * 0.33), n2(p * 0.33 + 7.3));
        return smoothstep(0.03, 0.0, abs(n2(q * 0.5) - 0.5)) * 0.9 + smoothstep(0.03, 0.0, abs(n2(q * 1.25 + 3.1) - 0.5)) * 0.5;
      }
      void main(){
        vec2 p = vP.xz; vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
        float ice = 1.0, stone = 0.0, al = 1.0, wall = 0.0;
        #ifdef HUB
        float r = length(p), a = atan(p.y, p.x);
        float shore = 30.0 + sin(a * 5.0) + 0.6 * sin(a * 11.0 + 1.3);
        ice = smoothstep(shore + 0.3, shore - 0.3, r) * smoothstep(10.6, 11.0, r);
        float along = dot(p, uStream), lat = abs(p.x * uStream.y - p.y * uStream.x);
        ice = max(ice, smoothstep(2.3, 1.7, lat + 0.5 * sin(along * 0.6)) * step(20.0, along));
        stone = smoothstep(11.0, 10.6, r);
        float path = smoothstep(1.9, 1.5, abs(p.x)) * step(0.0, p.y) * smoothstep(32.5, 31.5, r) * step(10.6, r);
        #endif
        #ifdef DEEP
        wall = smoothstep(0.8, 0.45, N.y);
        #endif
        #ifdef CITY
        vec2 cq = abs(fract(p / 16.0 + 0.5) - 0.5) * 16.0;
        ice = smoothstep(1.5, 1.2, min(cq.x, cq.y)); stone = 1.0 - ice;
        #endif
        // ice: deep colour, a crack layer below the surface (parallax), white cracks on top, snow dust, a pale sheen at grazing angles
        vec3 ci = mix(vec3(0.07, 0.36, 0.6), vec3(0.42, 0.74, 0.9), n2(p * 0.12 + 3.0));
        #ifdef DEEP
        ci = mix(vec3(0.03, 0.2, 0.42), vec3(0.2, 0.62, 0.8), n2(p * 0.1 + 3.0));
        float sw = sin(atan(p.y, p.x) * 3.0 + length(p) * 0.9); ci += vec3(0.1, 0.2, 0.22) * smoothstep(0.6, 1.0, sw);
        #endif
        vec2 off = V.xz / max(V.y, 0.3);
        ci += vec3(0.3, 0.5, 0.55) * cracks(p - off * 0.45 + 5.0) * 0.5;
        ci = mix(ci, vec3(0.9, 0.98, 1.0), cracks(p) * 0.85);
        ci = mix(ci, vec3(0.92, 0.96, 1.0), smoothstep(0.5, 0.8, n2(p * 0.45 + 11.0)) * 0.6);
        float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        ci = mix(ci, mix(vec3(0.7, 0.84, 0.98), vec3(0.98, 0.95, 0.88), uWarm * 0.6), fr * 0.7);
        #ifdef HUB
        vec2 tl = fract(p * vec2(0.82, 0.6)); float slab = step(0.08, tl.x) * step(0.1, tl.y);
        ci = mix(ci, mix(vec3(0.42, 0.6, 0.78), vec3(0.7, 0.83, 0.94), slab), path * 0.45);
        #endif
        // snow: soft white, blue in the shade of a slope
        vec3 cs = mix(vec3(0.68, 0.79, 0.95), vec3(0.98, 0.99, 1.0), smoothstep(0.2, 0.8, n2(p * 0.22 + vec2(0.0, vP.y * 0.8))));
        cs *= mix(vec3(0.52, 0.66, 0.93), vec3(1.0), smoothstep(0.7, 0.99, N.y));
        cs -= 0.07 * smoothstep(0.7, 1.0, sin(vP.y * 5.0 + n2(p * 0.4) * 6.0)) * step(0.05, vP.y);
        // frosted paving
        vec2 t = fract(p * 0.5 + 0.5); float joint = 1.0 - step(0.06, t.x) * step(0.06, t.y);
        vec3 ct = mix(vec3(0.55, 0.65, 0.78), vec3(0.72, 0.8, 0.9), h2(floor(p * 0.5 + 0.5)));
        ct = mix(ct, vec3(0.34, 0.44, 0.6), joint); ct = mix(ct, vec3(0.94, 0.97, 1.0), smoothstep(0.5, 0.8, n2(p * 0.7)) * 0.6);
        vec3 c = mix(cs, ci, ice); c = mix(c, ct, stone);
        c = mix(c, vec3(0.1, 0.3, 0.52) + vec3(0.3, 0.5, 0.55) * cracks(vP.xy * 0.7 + vP.z) * 0.6, wall);
        float fogK = 1.0;
        #ifdef HUB
        // the rim: a wall of banded glacier ice all round the land
        float rw = smoothstep(43.5, 47.0, r);
        float strata = 0.5 + 0.5 * sin(vP.y * 0.7 + n2(vec2(a * 5.0, vP.y * 0.15)) * 3.0);
        vec3 cw = mix(vec3(0.4, 0.62, 0.9), vec3(0.78, 0.9, 1.0), strata);
        cw = mix(cw, vec3(0.26, 0.5, 0.84), smoothstep(0.62, 0.75, n2(vec2(a * 26.0, vP.y * 0.12))) * 0.3);
        cw = mix(cw, vec3(0.95, 0.98, 1.0), smoothstep(0.7, 0.9, n2(vec2(a * 14.0, vP.y * 0.4) + 5.0)) * 0.4);
        c = mix(c, cw, rw); fogK = 0.8 - 0.4 * rw;
        c = mix(c, vec3(0.93, 0.97, 1.0), smoothstep(shore - 3.5, shore, r) * ice * 0.55);
        #endif
        // glitter: tiny facets that flash as the view moves
        vec2 gc = floor(vP.xz * 7.0); float g = h2(gc), g2 = h2(gc + 31.7);
        vec2 gq = fract(vP.xz * 7.0) - vec2(0.3 + 0.4 * g2, 0.3 + 0.4 * g);
        float sp = step(0.93, g) * step(abs(gq.x) + abs(gq.y), 0.22) * pow(max(0.0, sin(g * 120.0 + dot(V.xz, vec2(13.0, 17.0)) * 5.0 + uT * 1.6)), 6.0) * smoothstep(45.0, 12.0, vZ);
        c *= mix(vec3(0.8, 0.89, 1.0), vec3(1.05, 1.0, 0.94), uWarm);
        c += sp * mix(vec3(0.9, 0.97, 1.0), vec3(1.0, 0.95, 0.8), uWarm) * (0.7 + 0.5 * uWarm) * (1.0 - wall);
        c = mix(c, pow(fogColor, vec3(0.4545)), smoothstep(fogNear, fogFar, vZ) * fogK);
        ${OUT}
      }`,
  });
}

/** Faceted crystal / ice: flat facets from screen derivatives, lit from above, a glow from inside, bright rims, sun glints.
 *  uLit scales the inner glow (the city wakes up). Works for instanced meshes. */
export function crystalMat(U, lit) {
  return new THREE.ShaderMaterial({
    uniforms: { ...fogU(), uT: U.uT, uWarm: U.uWarm, uLit: lit || { value: 1 } }, vertexColors: true, fog: true,
    vertexShader: `varying vec3 vC; varying vec3 vV; varying vec3 vW; varying vec3 vUp;
      void main(){ vC = color; vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        vec4 w = modelMatrix * p; vW = w.xyz; vec4 mv = viewMatrix * w; vV = mv.xyz; vUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uWarm; uniform float uLit; ${FOG_F}
      varying vec3 vC; varying vec3 vV; varying vec3 vW; varying vec3 vUp;
      void main(){
        vec3 n = normalize(cross(dFdx(vV), dFdy(vV))), v = normalize(-vV), up = normalize(vUp);
        float top = dot(n, up) * 0.5 + 0.5, f = pow(1.0 - abs(dot(n, v)), 2.5);
        vec3 c = (vC * (0.35 + 0.75 * top) + vC * (0.15 + 0.5 * uLit)) * (0.4 + 0.6 * min(uLit, 1.0));
        c = mix(c, vec3(0.8, 0.93, 1.0), f * (0.2 + 0.5 * min(uLit, 1.0)));
        float s = pow(max(dot(n, normalize(v + up)), 0.0), 40.0);
        c += mix(vec3(0.8, 0.92, 1.0), vec3(1.0, 0.86, 0.6), uWarm) * s * (0.5 + 0.6 * uWarm);
        float tw = fract(sin(dot(floor(vW * 1.3), vec3(12.9, 78.2, 37.7))) * 43758.5);
        c += step(0.9, tw) * pow(max(0.0, sin(uT * 2.0 + tw * 40.0)), 8.0) * 0.45;
        c = mix(c, fogColor, smoothstep(fogNear, fogFar, -vV.z));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Diamond dust: n glittering motes that drift down and wrap round the camera. One draw call, animated in the shader. */
export function dust(U, n = 420, size = [44, 20, 44]) {
  const pos = new Float32Array(n * 3), rs = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = rr(); pos[i * 3 + 1] = rr(); pos[i * 3 + 2] = rr(); rs[i] = rr(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.BufferAttribute(rs, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: U.uT, uPx: U.uPx, uWarm: U.uWarm, uBox: { value: new THREE.Vector3(...size) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `uniform float uT; uniform float uPx; uniform vec3 uBox; attribute float aR; varying float vA;
      void main(){
        vec3 p = position * uBox; p.y -= uT * (0.25 + aR * 0.5); p.x += sin(uT * 0.4 + aR * 30.0) * 0.7 + uT * 0.25; p.z += cos(uT * 0.3 + aR * 17.0) * 0.7;
        p = mod(p - cameraPosition, uBox) - uBox * 0.5 + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
        vA = (0.25 + 0.75 * pow(abs(sin(uT * (1.5 + aR * 3.0) + aR * 50.0)), 6.0)) * smoothstep(22.0, 12.0, d) * smoothstep(0.4, 1.5, d);
        gl_PointSize = max(1.5, (0.035 + aR * 0.05) * uPx / max(d, 0.5)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uWarm; varying float vA;
      void main(){ vec2 q = gl_PointCoord - 0.5; float d = max(abs(q.x), abs(q.y)) + min(abs(q.x), abs(q.y)) * 1.6; float al = smoothstep(0.5, 0.1, d) * vA;
        gl_FragColor = vec4(mix(vec3(0.75, 0.9, 1.0), vec3(1.0, 0.95, 0.8), uWarm * 0.7) * al, al); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'agartha:dust'; pts.renderOrder = 5; return pts;
}

/** Soft additive halo points (shards, hearts, mirrors): set(i, x, y, z, size, hex) / hide(i), one draw call. */
export function halos(U, n) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aS', new THREE.BufferAttribute(sz, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uPx: U.uPx, uT: U.uT }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `uniform float uPx; uniform float uT; attribute float aS; varying vec3 vC;
      void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(220.0, aS * (1.0 + 0.12 * sin(uT * 4.0 + position.x)) * uPx / max(-mv.z, 0.5)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float al = pow(max(0.0, 1.0 - d), 2.0); gl_FragColor = vec4(vC * al, al); }',
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.name = 'agartha:halos'; pts.renderOrder = 6;
  const c = new THREE.Color();
  pts.set = (i, x, y, z, size, hex) => { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; sz[i] = size; if (hex !== undefined) { c.set(hex); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; g.attributes.color.needsUpdate = true; } g.attributes.position.needsUpdate = true; g.attributes.aS.needsUpdate = true; };
  pts.hide = (i) => { if (sz[i]) { sz[i] = 0; g.attributes.aS.needsUpdate = true; } };
  return pts;
}

// ------------------------------------------------------------------ the stone ring gate (outdoors and in Agartha) ------------------------------------------------------------------
export const GATE_R = 1.9, GATE_Y = 1.78, MEMB_R = 1.6;
/** ice: false gold (the way home), true blue (north), 2 violet (the city). frost: snow on the stones and icicles. */
export function makeGate(U, groundAt, ice = false, frost = false) {
  const g = new THREE.Group();
  const stones = [], runes = [], N = 15;
  seed(1871);
  for (let k = 0; k < N; k++) {
    const a = (k / N) * TAU, x = Math.cos(a) * GATE_R, y = GATE_Y + Math.sin(a) * GATE_R;
    const b = box(0.62, 0.78, 0.7); b.rotateZ(a); b.translate(x, y, 0); stones.push(paint(b, frost ? [0x8f9fb4, 0x7f8ea6, 0x9daec2][k % 3] : [0x8a8272, 0x7a7466, 0x948a78][k % 3], 0.08));
    const r = box(0.16, 0.26, 0.04); r.rotateZ(a); const rx = Math.cos(a) * (GATE_R + 0.02), ry = GATE_Y + Math.sin(a) * (GATE_R + 0.02);
    { const rc = ice === 2 ? 0xb89cff : ice ? 0x9fe8ff : 0xffc860; runes.push(paint(at(r.clone(), rx, ry, 0.37), rc), paint(at(r, rx, ry, -0.37), rc)); }
  }
  // a capstone and two footing stones half sunk in the ground
  stones.push(paint(at(box(1.0, 0.5, 0.9), 0, GATE_Y + GATE_R + 0.32, 0), frost ? 0x76859c : 0x6e685c, 0.05));
  for (const s of [-1, 1]) { const y0 = groundAt ? groundAt(s * 1.9) : 0; stones.push(paint(at(box(1.1, 0.7, 1.2), s * 1.9, y0 + 0.1, 0, 0, 0, s * 0.12), frost ? 0x72819a : 0x6a6458, 0.06)); }
  if (frost) {
    stones.push(paint(at(box(1.1, 0.16, 1.0), 0, GATE_Y + GATE_R + 0.64, 0), 0xf2f8ff));
    for (const s of [-1, 1]) stones.push(paint(at(box(1.2, 0.14, 1.3), s * 1.9, 0.5, 0, 0, 0, s * 0.12), 0xf2f8ff));
    icicles(stones, -0.45, 0.4, 0.45, 0.4, GATE_Y + GATE_R + 0.08, 4, 0.2, 0.55); icicles(stones, -0.45, -0.4, 0.45, -0.4, GATE_Y + GATE_R + 0.08, 4, 0.2, 0.55);
  }
  g.add(mesh(stones, stoneMat(), 'agartha:gate'));
  g.add(mesh(runes, glowMat(), 'agartha:runes'));
  const memb = new THREE.Mesh(new THREE.CircleGeometry(MEMB_R, 40), membraneMat(U, ice)); memb.position.y = GATE_Y; memb.name = 'agartha:membrane'; g.add(memb);
  g.userData.memb = memb;
  return g;
}
let glowTex = null;
export function glow(color, size, opacity = 0.6) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.set(size, size, 1); return s;
}
