// World editor > Generate tab (diet, 2026-12-19: "a feature that implements claude into the editor in order to generate
// textures, sprites, new objects"). Dev build only: it asks Claude through the artifact's `sample` capability.
//   Object   Claude designs a build out of editor parts (box, cylinder, cone, sphere, roof, slab); it lands in Your builds,
//            ready to place and to tweak in the Build tab.
//   Texture  a 32x32 pixel-art tile (palette + rows), 32 px per metre like the church; shows up as material gt:<id> on
//            build parts.
//   Sprite   a pixel-art cut-out (crossed planes, lit like the world), placed from Objects > Place > Your sprites.
// Everything Claude makes is saved with the world edits (edits.gen) and baked into builds like the rest of the world.
import * as THREE from 'three';

const KINDS = [['object', 'Object'], ['texture', 'Texture'], ['sprite', 'Sprite']];
const HEX = /^#?[0-9a-f]{6}$/i;
const CH = '0123456789abcdef';

const STYLE_NOTE = 'Art style: a PS1/PS2-era small-town Texas game ("Maple Grove: Off Leash"), hard pixels, no anti-aliasing, '
  + 'a limited palette with slightly muted, warm daylight colours (never brown or yellow washed), clear silhouettes.';

function objectPrompt(text, mats) {
  return `${STYLE_NOTE}
Design a 3D object for the world editor from simple parts: "${text}".
Return JSON only: {"name": short name, "solid": true if people and cars should bump into it, "parts": [part, ...]}.
Each part: {"sh": one of "box","cyl","cone","sphere","roof","slab", "key": material, "col": "#rrggbb" tint (white keeps the material's own colour),
"x","y","z": position in metres of the part's bottom centre, "w","d","h": width (x), depth (z), height (y) in metres, "ry": turn in radians}.
The object stands on the ground at the origin, y up, its front faces +z. "roof" is a gable whose ridge runs along x; "slab" is a thin floor.
Materials: ${mats.join(', ')}.
Scale: a door is 2.1 m tall, a one-storey shop 4.5 m, a car 4.5 m long, the player (a cat) 0.9 m tall.
Use 3 to 40 parts. Make it read clearly at a distance, with a few small details.`;
}
function texturePrompt(text) {
  return `${STYLE_NOTE}
Paint a seamless tiling pixel-art texture, 32 x 32 pixels, covering 1 m x 1 m of a surface: "${text}".
Return JSON only: {"name": short name, "pal": ["#rrggbb", ...] 2 to 16 colours, "rows": [32 strings]}.
Each row is exactly 32 characters; character 0-9 or a-f picks that palette index (0 = first colour). Row 0 is the top.
The left edge must continue into the right edge and the top into the bottom so it tiles without seams. Use dithering, not gradients.`;
}
function spritePrompt(text) {
  return `${STYLE_NOTE}
Draw a pixel-art sprite to stand in the 3D world as a flat cut-out: "${text}".
Return JSON only: {"name": short name, "h": its real height in metres, "pal": ["#rrggbb", ...] 2 to 16 colours, "rows": [strings]}.
Between 8 and 48 rows, all the same length (8 to 48 characters). Character 0-9 or a-f picks that palette index, "." is transparent.
Row 0 is the top; the bottom row touches the ground. Use a dark outline, front view.`;
}

const clamp = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const pal = (p) => (Array.isArray(p) ? p : []).map(String).filter((c) => HEX.test(c)).slice(0, 16).map((c) => (c[0] === '#' ? c : '#' + c).toLowerCase());
const rows = (r, w, h, fill) => {
  const out = (Array.isArray(r) ? r : []).slice(0, h).map((s) => String(s).toLowerCase().slice(0, w).padEnd(w, fill));
  while (out.length < h) out.push(fill.repeat(w));
  return out;
};

/**
 * api: { bps, nid, mats (material keys), onObject(id), changed(), setStatus?(s), toast, esc }
 */
export function makeGen(api) {
  const tex = {}, spr = {};          // id -> { name, pal, rows } / { name, h, pal, rows }
  const matCache = new Map(), sprGeo = new Map(), sprMat = new Map();
  const G = { kind: 'object', prompt: '', busy: false, msg: '', img: null, imgName: '', canImg: false, ac: null };
  let sample = null, tried = false;

  async function getSample() {
    if (!tried) {
      tried = true;
      try { sample = window.claude && window.claude.use ? await window.claude.use('sample') : null; } catch (e) { sample = null; }
      if (sample && sample.limits) { try { G.canImg = !!(await sample.limits()).images; } catch (e) { G.canImg = false; } }
      api.changed();
    }
    return sample;
  }
  if (!api.noSample) getSample();

  // ---------- pixels -> canvas ----------
  function canvasOf(d, transparent) {
    const h = d.rows.length, w = d.rows[0] ? d.rows[0].length : 1, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), img = g.createImageData(w, h), P = d.pal.map((x) => new THREE.Color(x));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = d.rows[y][x], k = CH.indexOf(ch), i = (y * w + x) * 4;
      if (k < 0 || k >= P.length) { if (transparent) { img.data[i + 3] = 0; continue; } }
      const C = P[Math.max(0, Math.min(P.length - 1, k))] || new THREE.Color(1, 0, 1);
      img.data[i] = C.r * 255; img.data[i + 1] = C.g * 255; img.data[i + 2] = C.b * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); return c;
  }
  function texOf(c, repeat) {
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); }   // editor part UVs run 0.5 per metre: 2 = one tile per metre
    return t;
  }
  function mat(key) {
    const id = key.slice(3), d = tex[id]; if (!d) return null;
    if (!matCache.has(id)) matCache.set(id, new THREE.MeshLambertMaterial({ map: texOf(canvasOf(d, false), true), vertexColors: true }));
    return matCache.get(id);
  }
  function sprite(id, g) {
    const d = spr[id]; if (!d) return false;
    if (!sprMat.has(id)) sprMat.set(id, new THREE.MeshLambertMaterial({ map: texOf(canvasOf(d, true), false), alphaTest: 0.5, side: THREE.DoubleSide }));
    const h = d.h, w = h * d.rows[0].length / d.rows.length;
    for (const ry of [0, Math.PI / 2]) {   // two crossed planes, like old-school trees: reads from every side, lit like the world
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), sprMat.get(id)); m.rotation.y = ry; g.add(m);
    }
    return true;
  }
  const preview = (d, transparent) => { try { return canvasOf(d, transparent).toDataURL(); } catch (e) { return ''; } };

  // ---------- asking Claude ----------
  function cleanObject(v) {
    const mats = new Set([...api.mats(), ...Object.keys(tex).map((k) => 'gt:' + k)]);
    const SH = ['box', 'cyl', 'cone', 'sphere', 'roof', 'slab'];
    const parts = (Array.isArray(v && v.parts) ? v.parts : []).slice(0, 60).map((p) => ({
      sh: SH.includes(p.sh) ? p.sh : 'box', key: mats.has(p.key) ? p.key : 'plain',
      col: HEX.test(String(p.col || '')) ? parseInt(String(p.col).replace('#', ''), 16) : 0xffffff,
      x: clamp(p.x, -40, 40, 0), y: clamp(p.y, -2, 40, 0), z: clamp(p.z, -40, 40, 0),
      w: clamp(p.w, 0.02, 60, 1), h: clamp(p.h, 0.02, 40, 1), d: clamp(p.d, 0.02, 60, 1), ry: clamp(p.ry, -7, 7, 0),
    }));
    if (!parts.length) throw new Error('Claude sent no parts');
    return { name: String(v.name || 'Claude build').slice(0, 40), solid: v.solid !== false, parts };
  }
  function cleanTex(v) {
    const P = pal(v && v.pal); if (P.length < 2) throw new Error('Claude sent no palette');
    return { name: String(v.name || 'Texture').slice(0, 40), pal: P, rows: rows(v.rows, 32, 32, '0') };
  }
  function cleanSpr(v) {
    const P = pal(v && v.pal); if (P.length < 1) throw new Error('Claude sent no palette');
    const R = Array.isArray(v.rows) ? v.rows : [], h = Math.max(8, Math.min(48, R.length)), w = Math.max(8, Math.min(48, Math.max(...R.map((r) => String(r).length), 8)));
    return { name: String(v.name || 'Sprite').slice(0, 40), h: clamp(v.h, 0.2, 12, 1.5), pal: P, rows: rows(R, w, h, '.') };
  }
  async function go(text) {
    text = String(text || '').trim();
    if (!text) { G.msg = 'Say what to make first.'; api.changed(); return; }
    const s = await getSample();
    if (!s) { G.msg = 'Claude is not available on this page (open the dev build on claude.ai).'; api.changed(); return; }
    G.busy = true; G.msg = 'Asking Claude...'; G.ac = new AbortController(); api.changed();
    const kind = G.kind;
    try {
      const prompt = kind === 'object' ? objectPrompt(text, [...api.mats(), ...Object.keys(tex).map((k) => 'gt:' + k)]) : kind === 'texture' ? texturePrompt(text) : spritePrompt(text);
      const opts = { modelTier: kind === 'object' ? 'complex' : 'default', signal: G.ac.signal, ...(G.img && G.canImg ? { images: [G.img] } : {}) };
      const v = await s.json(prompt + (G.img && G.canImg ? '\nMatch the attached reference image.' : ''), opts);
      const id = api.nid();
      if (kind === 'object') { const b = cleanObject(v); api.bps[id] = b; G.msg = `Made "${b.name}" (${b.parts.length} parts). Tap the ground to place it.`; api.onObject(id); }
      else if (kind === 'texture') { tex[id] = cleanTex(v); G.msg = `Made texture "${tex[id].name}". Pick gt:${id} as a part's material in the Build tab.`; }
      else { spr[id] = cleanSpr(v); G.msg = `Made sprite "${spr[id].name}". Place it from Objects > Place > Your sprites.`; }
      api.dirty();
    } catch (err) {
      const c = err && err.code;
      G.msg = c === 'not_granted' ? 'Claude access was declined for this page.' : c === 'rate_limited' ? 'Claude is busy. Try again in a minute.'
        : err && err.name === 'AbortError' ? 'Cancelled.' : 'Could not make it: ' + ((err && (err.message || c)) || err);
    }
    G.busy = false; G.ac = null; api.changed();
  }

  // ---------- panel ----------
  function html() {
    const e = api.esc;
    const T = Object.entries(tex), Sp = Object.entries(spr);
    return `<div class="row">${KINDS.map(([k, l]) => `<button data-gk="${k}" class="${G.kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="muted">${G.kind === 'object' ? 'Describe an object. Claude builds it from parts; edit it in the Build tab after.' : G.kind === 'texture' ? 'Describe a surface: a 32 x 32 pixel tile, one per metre, for build parts.' : 'Describe a flat pixel-art cut-out: a sign, a plant, a mural, a critter...'}</div>
      <textarea data-gp rows="3" style="width:100%;box-sizing:border-box;font:inherit" placeholder="${G.kind === 'object' ? 'a rusty newspaper vending machine' : G.kind === 'texture' ? 'weathered red brick with grey mortar' : 'a potted sunflower'}">${e(G.prompt)}</textarea>
      ${G.canImg ? `<label>Reference picture <input type="file" accept="image/*" data-gimg></label>${G.img ? `<div class="row"><span class="muted">${e(G.imgName)}</span><button data-ga="noimg">Remove</button></div>` : ''}` : ''}
      <div class="row">${G.busy ? '<button data-ga="cancel" class="warn">Cancel</button>' : '<button data-ga="go" class="on">Generate</button>'}</div>
      ${G.msg ? `<div class="stat">${e(G.msg)}</div>` : ''}
      ${T.length ? `<h4>Textures</h4>${T.map(([id, d]) => `<div class="row"><img src="${preview(d, false)}" width="32" height="32" style="image-rendering:pixelated;border:1px solid #000"><span style="flex:1">${e(d.name)} <span class="muted">gt:${id}</span></span><button class="warn" data-gdel="tex:${id}">✕</button></div>`).join('')}` : ''}
      ${Sp.length ? `<h4>Sprites</h4>${Sp.map(([id, d]) => `<div class="row"><img src="${preview(d, true)}" height="32" style="image-rendering:pixelated"><span style="flex:1">${e(d.name)} <span class="muted">${d.h} m</span></span><button data-gplace="${id}">Place</button><button class="warn" data-gdel="spr:${id}">✕</button></div>`).join('')}` : ''}`;
  }
  function click(t, d) {
    const ta = t.closest('#dev') && t.closest('#dev').querySelector('[data-gp]'); if (ta) G.prompt = ta.value;
    if (d.gk) { G.kind = d.gk; G.msg = ''; api.changed(); return true; }
    if (d.ga === 'go' && !G.busy) { go(G.prompt); return true; }
    if (d.ga === 'cancel' && G.ac) { G.ac.abort(); return true; }
    if (d.ga === 'noimg') { G.img = null; G.imgName = ''; api.changed(); return true; }
    if (d.gplace) { api.placeSprite(d.gplace); return true; }
    if (d.gdel) {
      const [kind, id] = d.gdel.split(':'); if (kind === 'tex') { delete tex[id]; matCache.delete(id); } else { delete spr[id]; sprMat.delete(id); }
      api.dirty(); api.changed(); return true;
    }
    return false;
  }
  function change(t, d) {
    if (d.gp !== undefined) { G.prompt = t.value; return true; }
    if (d.gimg !== undefined) { const f = t.files && t.files[0]; G.img = f || null; G.imgName = f ? f.name : ''; api.changed(); return true; }
    return false;
  }

  return {
    html, click, change, mat, sprite,
    spriteMat(id) { const d = spr[id]; if (!d) return null; if (!sprMat.has(id)) sprMat.set(id, new THREE.MeshLambertMaterial({ map: texOf(canvasOf(d, true), false), alphaTest: 0.5, side: THREE.DoubleSide })); return sprMat.get(id); },
    spriteName: (id) => (spr[id] ? spr[id].name : null),
    sprites: () => Object.entries(spr).map(([id, d]) => [id, d.name]),
    texKeys: () => Object.keys(tex).map((k) => 'gt:' + k),
    doc() {
      if (!Object.keys(tex).length && !Object.keys(spr).length) return null;
      return { tex: { ...tex }, spr: { ...spr } };
    },
    apply(d) {
      for (const k of Object.keys(tex)) delete tex[k]; for (const k of Object.keys(spr)) delete spr[k];
      matCache.clear(); sprMat.clear(); sprGeo.clear();
      for (const [id, v] of Object.entries((d && d.tex) || {})) { try { tex[id] = cleanTex(v); } catch (e) { /* skip a broken one */ } }
      for (const [id, v] of Object.entries((d && d.spr) || {})) { try { spr[id] = cleanSpr(v); } catch (e) { /* skip */ } }
    },
    G, go,
  };
}
