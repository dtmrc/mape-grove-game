// Distant silhouettes (diet 2026-12-19): instead of the world melting into empty fog past the draw distance, the land,
// woods and buildings beyond it stay on the horizon as flat dark shapes in the fog colour.
//
// One merged proxy mesh, one draw call, built from data the game already has: the terrain height grid, the tree and
// building colliders (roof heights from rooftops.js), plus a ring of far hills and tree lines past the map edge.
// Unlit, flat colour. Its vertex shader pins depth just in front of the sky, so the real world (anything inside the
// camera's far plane) always draws over it and the sky never does; near the camera it discards itself, so it only
// shows where the real world has already faded fully into the fog. The fog colour carries on seamlessly into it.
import * as THREE from 'three';
import { heightAt, onChange } from './terrain.js';
import { roofTop } from './rooftops.js';

const MAP = 340;          // terrain grid half-size (terrain.js TX0)
const CELL = 8;           // terrain proxy grid step (m)

export function makeSilhouettes({ scene, colliders }) {
  const u = {
    uCol: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
    uNear: { value: 150 }, uFade: { value: 1200 }, uDark: { value: 0.55 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, fog: false, depthWrite: true,
    vertexShader: `
      varying float vD;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec4 vp = viewMatrix * wp;
        vD = -vp.z;   // view depth, the same measure three's fog uses
        gl_Position = projectionMatrix * vp;
        // depth just in front of the sky (sky = 1.0) and behind anything inside the far plane;
        // a hair of real distance keeps nearer silhouettes in front of farther ones
        gl_Position.z = gl_Position.w * (0.999975 + 0.00002 * clamp(vD / 2000.0, 0.0, 1.0));
      }`,
    fragmentShader: `
      uniform vec3 uCol, uHor; uniform float uNear, uFade, uDark; varying float vD;
      void main() {
        if (vD < uNear) discard;
        // the fog colour where the real world ends, darkening into a silhouette over the next 45 m, then drifting a
        // little back toward the horizon colour far away so the hills behind read as paler layers
        vec3 c = uCol * mix(1.0, uDark, smoothstep(uNear, uNear + 45.0, vD));
        c = mix(c, uHor * 0.85, smoothstep(uNear + 150.0, uFade, vD) * 0.5);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.noLift = true;
  mesh.renderOrder = 999;   // after the world, before the sky (1000)
  scene.add(mesh);

  let built = false, dirtyT = -1;
  function build() {
    const P = [];
    const tri = (a, b, c) => P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    // --- land: the terrain grid, coarse
    const n = (2 * MAP) / CELL;
    const hy = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) hy.push(heightAt(-MAP + i * CELL, -MAP + j * CELL) - 0.6);
    const V = (i, j) => [-MAP + i * CELL, hy[j * (n + 1) + i], -MAP + j * CELL];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) quad(V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1));
    // --- far ring past the map edge: rolling land out to the horizon, with hills and tree lines on it
    const RA = 96, r0 = MAP * Math.SQRT2 - 30;
    const hs = (a, k) => { const v = Math.sin(a * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    const ring = (a, r) => {
      const t = (r - r0) / 1800;
      const hill = (Math.sin(a * 5 + 1.3) * 0.5 + 0.5) * (Math.sin(a * 11 + 0.4) * 0.5 + 0.5) * 38 + Math.sin(a * 23) * 6;
      return [Math.cos(a) * r, 6 + hill * Math.min(1, t * 3) * (1 - t * 0.4), Math.sin(a) * r];
    };
    const RR = [r0, r0 + 160, r0 + 500, r0 + 1100, r0 + 1800];
    for (let k = 0; k < RA; k++) {
      const a0 = (k / RA) * Math.PI * 2, a1 = ((k + 1) / RA) * Math.PI * 2;
      for (let m = 0; m < RR.length - 1; m++) quad(ring(a0, RR[m]), ring(a1, RR[m]), ring(a1, RR[m + 1]), ring(a0, RR[m + 1]));
    }
    // tree line: a jagged band of pine tips along the first far rings
    for (const [rr, cnt, hk] of [[r0 + 70, 420, 1], [r0 + 330, 300, 1.8]]) {
      for (let k = 0; k < cnt; k++) {
        const a = (k + hs(k, hk) * 0.8) / cnt * Math.PI * 2, base = ring(a, rr), w = (rr / cnt) * 3.4;
        const h = (9 + hs(k, hk + 5) * 9) * (hk > 1 ? 1.8 : 1), tx = -Math.sin(a), tz = Math.cos(a);
        tri([base[0] - tx * w, base[1] - 2, base[2] - tz * w], [base[0] + tx * w, base[1] - 2, base[2] + tz * w], [base[0], base[1] + h, base[2]]);
      }
    }
    // --- trees (from their colliders: pines are tall for their perch radius, round trees squat)
    const cone = (x, y0, z, y1, r, sides, rot) => {
      for (let k = 0; k < sides; k++) {
        const a = rot + (k / sides) * Math.PI * 2, b = rot + ((k + 1) / sides) * Math.PI * 2;
        tri([x + Math.cos(a) * r, y0, z + Math.sin(a) * r], [x + Math.cos(b) * r, y0, z + Math.sin(b) * r], [x, y1, z]);
      }
    };
    const blob = (x, y0, z, y1, r, sides, rot) => {
      const ym = (y0 + y1) / 2;
      for (let k = 0; k < sides; k++) {
        const a = rot + (k / sides) * Math.PI * 2, b = rot + ((k + 1) / sides) * Math.PI * 2;
        const A = [x + Math.cos(a) * r, ym, z + Math.sin(a) * r], B = [x + Math.cos(b) * r, ym, z + Math.sin(b) * r];
        tri(A, B, [x, y1, z]); tri(B, A, [x, y0, z]);
      }
    };
    const trunk = (x, z, y, h, w) => quad([x - w, y - 0.5, z], [x + w, y - 0.5, z], [x + w, y + h, z], [x - w, y + h, z]);
    for (const c of colliders) {
      if (!c.tree || c.pr === undefined) continue;
      const y = heightAt(c.cx, c.cz), rot = hs(c.cx, c.cz) * 6.28, k = c.pr / c.r;   // perch / trunk radius: pine 2, round 2.75, dead 1.7
      if (k > 1.85 && k < 2.3) {   // pine: s = pr / 0.8
        const s = c.pr / 0.8, top = c.top + 0.4 * s;
        trunk(c.cx, c.cz, y, 1.6 * s, 0.22 * s);
        cone(c.cx, y + 1.3 * s, c.cz, y + top * 0.72, 1.95 * s, 5, rot);
        cone(c.cx, y + top * 0.5, c.cz, y + top, 1.35 * s, 5, rot + 0.6);
      } else if (k >= 2.3) {   // round: s = pr / 1.1
        const s = c.pr / 1.1;
        trunk(c.cx, c.cz, y, 2 * s, 0.24 * s);
        blob(c.cx, y + 1.6 * s, c.cz, y + 5.1 * s, 2.2 * s, 5, rot);
      } else trunk(c.cx, c.cz, y, c.top, 0.25 * (c.top / 4.2));   // dead tree: a bare pole
    }
    // --- buildings and other tall solid things: boxes, roofs from the rooftop grid when there is one
    for (const c of colliders) {
      if (c.tree || c.brk || c.water || c.cave || c.agartha || c.hens || c.nf || c.poly) continue;
      const top = c.h ?? 5;
      if (top < 2.5 && !c.rg) continue;
      if (c.r !== undefined && c.hw === undefined) {   // round: silos, the water tower tank
        if (c.r < 0.9) continue;
        const y = heightAt(c.cx, c.cz), y0 = c.y0 ?? 0, sides = 8;
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * Math.PI * 2, b = ((k + 1) / sides) * Math.PI * 2;
          const ax = c.cx + Math.cos(a) * c.r, az = c.cz + Math.sin(a) * c.r, bx = c.cx + Math.cos(b) * c.r, bz = c.cz + Math.sin(b) * c.r;
          quad([ax, y + y0, az], [bx, y + y0, bz], [bx, y + top, bz], [ax, y + top, az]);
          tri([ax, y + top, az], [bx, y + top, bz], [c.cx, y + top + c.r * 0.3, c.cz]);
        }
        if (y0 > 2) { const w = c.r * 0.35; quad([c.cx - w, y - 0.5, c.cz], [c.cx + w, y - 0.5, c.cz], [c.cx + w, y + y0, c.cz], [c.cx - w, y + y0, c.cz]); quad([c.cx, y - 0.5, c.cz - w], [c.cx, y - 0.5, c.cz + w], [c.cx, y + y0, c.cz + w], [c.cx, y + y0, c.cz - w]); }
        continue;
      }
      // box frame: centre, half sizes, local axes
      let cx, cz, hw, hd, ux, uz, vx, vz;
      if (c.hw !== undefined) { cx = c.cx; cz = c.cz; hw = c.hw; hd = c.hd; ux = c.c; uz = -c.s; vx = c.s; vz = c.c; }
      else if (c.x0 !== undefined) { cx = (c.x0 + c.x1) / 2; cz = (c.z0 + c.z1) / 2; hw = (c.x1 - c.x0) / 2; hd = (c.z1 - c.z0) / 2; ux = 1; uz = 0; vx = 0; vz = 1; }
      else continue;
      if (hw > 120 || hd > 120) continue;   // map-edge walls
      if (Math.min(hw, hd) < 0.3 && top < 4) continue;
      const nu = Math.max(1, Math.round(hw / 1.5)), nv = Math.max(1, Math.round(hd / 1.5));
      const y = heightAt(cx, cz) - 0.5;
      const at = (i, j) => {
        const lx = -hw + (2 * hw * i) / nu, lz = -hd + (2 * hd * j) / nv;
        const x = cx + lx * ux + lz * vx, z = cz + lx * uz + lz * vz;
        return [x, y + 0.5 + (c.rg ? roofTop(c, x, z) : top), z];
      };
      const G = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(at(i, j));
      const g = (i, j) => G[j * (nu + 1) + i], foot = (p) => [p[0], y, p[2]];
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) quad(g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1));
      for (let i = 0; i < nu; i++) { quad(foot(g(i, 0)), foot(g(i + 1, 0)), g(i + 1, 0), g(i, 0)); quad(foot(g(i, nv)), foot(g(i + 1, nv)), g(i + 1, nv), g(i, nv)); }
      for (let j = 0; j < nv; j++) { quad(foot(g(0, j)), foot(g(0, j + 1)), g(0, j + 1), g(0, j)); quad(foot(g(nu, j)), foot(g(nu, j + 1)), g(nu, j + 1), g(nu, j)); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    mesh.geometry.dispose(); mesh.geometry = geo;
    built = true;
  }
  onChange.push(() => { if (built) dirtyT = 1.0; });   // terrain edited / a saved world loaded: rebuild a moment later

  return {
    mesh, build,
    get tris() { return mesh.geometry.attributes.position ? mesh.geometry.attributes.position.count / 3 : 0; },
    /** each frame: on = out in the world (not in an interior or the jail) */
    update(dt, fog, hor, on, day = 0) {
      mesh.visible = !!on && !!fog && fog.far > 90 && window.__SILH !== false;
      if (!mesh.visible) return;
      if (!built) build();
      if (dirtyT > 0 && (dirtyT -= dt) <= 0) build();
      u.uCol.value.copy(fog.color); u.uHor.value.copy(hor);
      u.uNear.value = fog.far - 4;
      u.uDark.value = 0.5 + 0.22 * day;   // darker shapes at night, softer by day
    },
  };
}
