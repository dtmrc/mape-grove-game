// Painted clouds (diet 2026-12-17): watercolour-style cumulus banks along the horizon plus drifting puffs higher up,
// drawn in the daynight.js sky shader. Shading comes in soft painted steps between a lit colour and a shade colour,
// both following the time of day (cream / blue-grey by day, gold / purple at dusk and dawn, dim lavender at night,
// lit from the sun by day and the moon at night). The amount and shape of the clouds change every in-game day.
import * as THREE from 'three';

// Phones: the clouds are NOT painted per sky pixel. They are baked into a 1024x256 sky texture (azimuth x elevation),
// one strip of rows per frame (a full refresh every BAKE_STRIPS frames), and the sky shader only samples it.
// GLSL: needs h(), n(), fbm(); paintClouds(d, sd) returns premultiplied colour + coverage.
export const CLOUD_GLSL = /* glsl */`
  uniform vec3 uCLit, uCShade, uCLight;
  uniform float uCAmt, uCTall, uCPuff, uCSeed;
  // periodic value noise + round "lobe" noise (cellular), so cumulus wrap seamlessly round the horizon
  float hP(vec2 i, float N){ i.x = mod(i.x, N); return h(i); }
  float nP(vec2 p, float N){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hP(i,N),hP(i+vec2(1,0),N),f.x), mix(hP(i+vec2(0,1),N),hP(i+vec2(1,1),N),f.x), f.y); }
  float lobes(vec2 p, float N){   // 1 at the middle of a round billow, 0 where billows meet
    vec2 i = floor(p), f = fract(p); float m = 1.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = 0.2 + 0.6 * vec2(hP(i + g, N), hP(i + g + vec2(0.0, 57.0), N));
      m = min(m, length(g + o - f));
    }
    return 1.0 - m;
  }
  // horizon cumulus: u = azimuth (0..1 round the horizon), y = elevation in radians
  float cuH(float u){
    float bank = smoothstep(0.6 - uCAmt * 0.45, 0.86 - uCAmt * 0.35, nP(vec2(u * 7.0, uCSeed), 7.0));
    float tow = 0.3 + 0.7 * nP(vec2(u * 19.0, uCSeed + 9.0), 19.0);
    return bank * (0.08 + uCTall * 0.40 * tow);
  }
  float cuD(float u, float y){
    float H = cuH(u);
    float big = lobes(vec2(u * 44.0, y * 7.0 + uCSeed), 44.0), small = lobes(vec2(u * 110.0, y * 17.5 + uCSeed), 110.0);
    return (H * (0.62 + 0.5 * big) + 0.022 * small - y) * smoothstep(-0.03, 0.01, y);   // round billows, soft flat base
  }
  // drifting puffs: a flat sheet overhead seen in perspective
  float puD(vec2 p){
    float m = n(p * 0.35 + uCSeed * 3.1);                                      // which parts of the sky get clouds
    float b = fbm(p * 0.6 + uCSeed) + 0.22 * lobes(p * 1.3, 1e4) + 0.08 * lobes(p * 3.1, 1e4) - 0.15;
    return b * (0.55 + 0.6 * m) - (0.62 - uCPuff * 0.22 - uCover * 0.25);
  }
  // premultiplied "over": acc.rgb = colour * coverage, acc.a = coverage
  vec4 cPaint(vec4 acc, float D, float L, float sd, float k){
    L = clamp(L, 0.0, 1.0);
    L = mix(L, floor(L * 3.0 + 0.5) / 3.0, 0.6);                               // painted steps, not a smooth gradient
    vec3 lit = mix(uCLit, uCShade * 1.35 + vec3(0.04), uCover * 0.7);
    vec3 cc = mix(uCShade, lit, L) + uGlow * pow(sd, 2.0) * 0.55 * L;
    float a = smoothstep(0.0, 0.03, D);                                        // soft, feathered outline
    float rim = a - smoothstep(0.03, 0.09, D);                                 // watercolour pigment pooling at the edge
    cc *= 1.0 - rim * 0.10;
    a *= k;
    return vec4(acc.rgb * (1.0 - a) + cc * a, acc.a * (1.0 - a) + a);
  }
  vec4 paintClouds(vec3 d, float sd){
    vec4 col = vec4(0.0);
    float wind = uTime * 0.004;
    float grain = 0.95 + 0.10 * n(d.xz / (abs(d.y) + 0.3) * 55.0);             // paper grain
    // puffs higher up
    if (d.y > 0.1) {
      vec2 p = d.xz / (d.y + 0.12) * 1.1 + vec2(wind * 3.0, wind);
      float D = puD(p);
      if (D > -0.02) {
        vec2 o = normalize(uCLight.xz + vec2(1e-4)) * 0.22;
        float L = 0.55 + (D - puD(p + o)) * 4.0 + uCLight.y * 0.2;
        col = cPaint(col, D * 1.6, L * grain, sd, smoothstep(0.1, 0.3, d.y));
      }
    }
    // cumulus banks on the horizon
    if (d.y < 0.55 && d.y > -0.05) {
      float u = atan(d.z, d.x) / 6.2831853 + wind * 0.25, y = asin(clamp(d.y, -1.0, 1.0));
      float D = cuD(u, y);
      if (D > -0.02) {
        float la = atan(uCLight.z, uCLight.x) / 6.2831853;
        float du = sign(fract(la - u + 0.5) - 0.5) * 0.004;                     // a step round the horizon toward the light
        float up = 0.012 + max(uCLight.y, 0.0) * 0.015;
        float side = D - cuD(u + du * (1.0 - abs(uCLight.y)), y + up);
        float L = 0.12 + side * 9.0 + smoothstep(0.0, cuH(u) * 0.85 + 0.02, y) * 0.75;   // shaded flat base, lit tops, light-facing billows brighter
        col = cPaint(col, D, L * grain, sd, 1.0);
      }
    }
    return col;
  }`;

export const cloudUniforms = () => ({
  uCLit: { value: new THREE.Color(1, 0.94, 0.82) }, uCShade: { value: new THREE.Color(0.36, 0.45, 0.66) }, uCLight: { value: new THREE.Vector3(0, 1, 0) },
  uCAmt: { value: 0.6 }, uCTall: { value: 0.6 }, uCPuff: { value: 0.5 }, uCSeed: { value: 0 },
});

const C = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const PAL = {
  dayLit: C(1.0, 0.96, 0.88), dayShade: C(0.36, 0.46, 0.68),
  duskLit: C(1.0, 0.50, 0.16), duskShade: C(0.30, 0.14, 0.32),
  nightLit: C(0.16, 0.13, 0.32), nightShade: C(0.045, 0.035, 0.10),
};
const hash = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const _l = new THREE.Color(), _s = new THREE.Color();
let lastDay = -1;

/** o: { day, e (sun height), dusk 0..1, nightK, moonLit 0..1, sunDir, moonDir } */
export function updateClouds(u, o) {
  if (o.day !== lastDay) {
    lastDay = o.day; const d = o.day;
    u.uCSeed.value = hash(d) * 97.0;
    u.uCAmt.value = 0.2 + 0.75 * hash(d + 0.31);     // some days a few banks, some days a big wall of cumulus
    u.uCTall.value = 0.25 + 0.75 * hash(d + 0.57);
    u.uCPuff.value = 0.1 + 0.8 * hash(d + 0.83);
  }
  const night = 1 - THREE.MathUtils.smoothstep(o.e, -0.24, -0.04);
  _l.copy(PAL.dayLit).lerp(PAL.duskLit, o.dusk);
  _s.copy(PAL.dayShade).lerp(PAL.duskShade, o.dusk);
  _l.lerp(_s.copy(PAL.nightLit).multiplyScalar(0.7 + 0.6 * o.moonLit), night);
  u.uCLit.value.copy(_l);
  _s.copy(PAL.dayShade).lerp(PAL.duskShade, o.dusk).lerp(PAL.nightShade, night);
  u.uCShade.value.copy(_s);
  u.uCLight.value.copy(o.e > -0.08 ? o.sunDir : o.moonDir);
}

// ---------- bake: clouds -> equirect texture, a strip per frame ----------
const BAKE_W = 1024, BAKE_H = 256, BAKE_STRIPS = 16, Y0 = -0.06;
const NOISE = `
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=n(p)*a; p*=2.03; a*=0.5; } return s; }`;
const BAKE_FRAG = `
  uniform vec3 uSunDir, uGlow; uniform float uTime, uCover;
  ${NOISE}
  ${CLOUD_GLSL}
  void main(){
    vec2 uv = gl_FragCoord.xy / vec2(${BAKE_W}.0, ${BAKE_H}.0);
    float az = (uv.x - 0.5) * 6.2831853, el = ${Y0} + uv.y * (1.5707963 - ${Y0});
    vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
    gl_FragColor = paintClouds(d, max(dot(d, uSunDir), 0.0));
  }`;
// sky shader side: premultiplied cloud colour + coverage for direction d
export const CLOUD_SAMPLE_GLSL = `
  uniform sampler2D tClouds;
  vec4 skyClouds(vec3 d){
    float el = asin(clamp(d.y, -1.0, 1.0));
    if (el < ${Y0}) return vec4(0.0);
    vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, (el - ${Y0}) / (1.5707963 - ${Y0}));
    return texture2D(tClouds, uv);
  }`;

/** u: the sky uniforms (shared with the bake). Set .renderer, then call step(full) once per frame after updateClouds. */
export function makeCloudBake(u) {
  const rt = new THREE.WebGLRenderTarget(BAKE_W, BAKE_H, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.wrapS = THREE.RepeatWrapping; rt.scissorTest = true;
  u.tClouds = { value: rt.texture };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE_FRAG, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const rows = BAKE_H / BAKE_STRIPS;
  let next = 0;
  function draw(y0, h) {
    rt.viewport.set(0, 0, BAKE_W, BAKE_H); rt.scissor.set(0, y0, BAKE_W, h);
    renderer.render(scene, cam);
  }
  let renderer = null, fresh = true;
  return {
    rt,
    set renderer(r) { renderer = r; },
    get renderer() { return renderer; },
    step(full) {
      if (!renderer) return;
      if (fresh) { full = true; fresh = false; }
      const prev = renderer.getRenderTarget(), ac = renderer.autoClear;
      renderer.setRenderTarget(rt); renderer.autoClear = false;
      if (full) { draw(0, BAKE_H); next = 0; } else { draw(next * rows, rows); next = (next + 1) % BAKE_STRIPS; }
      renderer.autoClear = ac; renderer.setRenderTarget(prev);
    },
  };
}
