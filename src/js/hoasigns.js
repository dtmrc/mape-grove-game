// HOA lawn signs for the "Sign Language" side job (jobs.js), diet 2026-12-01: "hoa sign paw mission signs are inaccessible
// due to being in the homes. Make those signs look like this [4 photos], placed around the entrances, in the streets of the
// neighborhoods, and write dystopian things on them."
// - Three sign styles after diet's photos, kept low-poly: 'plaque' (dark green arched-top board, cream border + serif
//   lettering, scroll flourish, black post), 'metal' (red/white/black PRIVATE PROPERTY sign on a square post) and 'watch'
//   (black arched board on an ornate post with a finial and a small plate hung below).
// - Spots (signSpots): every Estates street (edges flagged sw) sampled both sides, just behind the sidewalk on the lawn
//   edge, facing the street. A spot is dropped when anything solid is within reach of it (houses, fences, trees, mailboxes,
//   lamps), when it sits on a driveway or another road, or when the sidewalk in front of it is blocked, so every sign can be
//   reached (2026-12-02: by car, diet: "run them over with a vehicle"; a car-wide lane from the street is checked). Spots near a node where an Estates street meets an outside road are flagged entrance.
// - pickSigns(n): 2 entrance spots + the rest along the streets, spread out. Debug: window.__G.jobs.hoaSigns.
import * as THREE from 'three';
import { lambert } from './gfx.js';
import { NODES, EDGES, places, collide } from './world.js';

// [style, ...lines]. plaque: title, then lines ('• ' starts a bullet, '—' a rule); metal: top, NO-list, bottom;
// watch: head, title, body, plate. The board, Tyrone and Sharique, run the HOA; Gary Kim does the paperwork.
export const DESIGNS = [
  { style: 'plaque', title: ['PRIVATE', 'PROPERTY'], lines: ['—', 'HOA MEMBER', 'JOY ONLY', '—', 'Smiling By Permit Only'] },
  { style: 'plaque', title: ['HOMEOWNER RULES', 'AND REGULATIONS'], lines: ['• NO playing, ball playing, laughing, or cats.', '• Garage doors may be opened to admire the garage. Briefly.', '• Lawns: 2.5 in. Measured nightly.', '• Fun after 7:00 pm requires Form 22-B.', '• Report your neighbors. Then report yourself.'] },
  { style: 'metal', top: ['PRIVATE', 'PROPERTY'], no: ['SOLICITING', 'LOITERING', 'WHIMSY'], bottom: ['VIOLATORS WILL', 'BE REASSESSED'] },
  { style: 'watch', head: 'WARNING', title: ['NEIGHBORHOOD', 'WATCH'], body: ['YOUR NEIGHBORS', 'HAVE ALREADY', 'REPORTED YOU'], plate: 'NO UNAPPROVED BIRDS' },
  { style: 'plaque', title: ['COMMUNITY', 'STANDARDS'], lines: ['—', 'ALL HOMES', 'WILL BE BEIGE', '—', 'Approved beiges: 1 of 1'] },
  { style: 'metal', top: ['HOA', 'ENFORCEMENT'], no: ['NAPPING', 'OPINIONS', 'PETS OVER 4 LB'], bottom: ['VIOLATORS WILL', 'BE FINED FOREVER'] },
  { style: 'watch', head: 'NOTICE', title: ['THIS STREET', 'IS LISTENING'], body: ['BY ORDER OF', 'TYRONE & SHARIQUE', 'BOARD OF DIRECTORS'], plate: 'SMILE. IT IS MANDATORY.' },
  { style: 'plaque', title: ['A MESSAGE FROM', 'COMPLIANCE'], lines: ['• Questions? Use Form 1 to request Form 2.', '• Form 2 is not available.', '• Hope is a structure. Structures need approval.', '• Thank you for your continued compliance.', '— G. KIM, COMPLIANCE OFFICER'] },
  { style: 'metal', top: ['PRIVATE', 'SIDEWALK'], no: ['WALKING', 'STROLLING', 'STANDING STILL'], bottom: ['PLEASE HOVER', 'RESPECTFULLY'] },
  { style: 'watch', head: 'WARNING', title: ['NEIGHBORHOOD', 'WATCH'], body: ['WE SEE YOUR', 'RECYCLING.', 'WE ARE DISAPPOINTED.'], plate: 'NO SOLICITING. NO CATS.' },
];

const SERIF = "Georgia, 'Times New Roman', serif", SANS = "'Arial Narrow', Arial, Helvetica, sans-serif";
const GREEN = '#174c36', CREAM = '#efe4c2', RED = '#c3242b';

// ---------- textures ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
/** Draw text centred at x, shrinking the font until it fits maxW. */
function fit(x, text, cx, y, maxW, size, font, weight = 'bold') {
  let s = size; do { x.font = `${weight} ${s}px ${font}`; s -= 1; } while (x.measureText(text).width > maxW && s > 8);
  x.fillText(text, cx, y);
}
/** Word-wrap text into lines no wider than maxW at the current font. */
function wrap(x, text, maxW) {
  const out = []; let line = '';
  for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
// the arched-top outline shared by the canvas and the mesh: u,v in 0..1 (v up), the shoulders at sh, the arch over the
// middle third rising to the top edge, corners rounded
function archPath(ctx, W, H, inset, sh = 0.86) {
  const L = inset, R = W - inset, B = H - inset, T = inset, S = H * (1 - sh) + inset * 0.6, r = W * 0.06, a0 = W * 0.2, a1 = W * 0.8;
  ctx.beginPath(); ctx.moveTo(L + r, B); ctx.lineTo(R - r, B); ctx.quadraticCurveTo(R, B, R, B - r); ctx.lineTo(R, S + r);
  ctx.quadraticCurveTo(R, S, R - r, S); ctx.lineTo(a1, S); ctx.bezierCurveTo(a1 - W * 0.04, T, a0 + W * 0.04, T, a0, S);
  ctx.lineTo(L + r, S); ctx.quadraticCurveTo(L, S, L, S + r); ctx.lineTo(L, B - r); ctx.quadraticCurveTo(L, B, L + r, B); ctx.closePath();
}
function scroll(x, cx, y, s, col) {   // the curly flourish at the top of the plaque
  x.strokeStyle = col; x.lineWidth = s * 0.16; x.lineCap = 'round';
  for (const k of [-1, 1]) {
    x.beginPath(); x.moveTo(cx, y + s * 0.3);
    x.bezierCurveTo(cx + k * s * 0.5, y + s * 0.45, cx + k * s * 1.1, y + s * 0.3, cx + k * s * 1.0, y - s * 0.05);
    x.bezierCurveTo(cx + k * s * 0.95, y - s * 0.35, cx + k * s * 0.6, y - s * 0.3, cx + k * s * 0.62, y - s * 0.05); x.stroke();
    x.beginPath(); x.arc(cx + k * s * 1.45, y + s * 0.15, s * 0.22, 0, Math.PI * 2); x.stroke();
  }
  x.fillStyle = col; x.beginPath(); x.arc(cx, y + s * 0.3, s * 0.1, 0, Math.PI * 2); x.fill();
}

function plaqueTex(d, W, H) {
  const c = canvas(W, H), x = c.getContext('2d');
  archPath(x, W, H, 0); x.fillStyle = CREAM; x.fill();
  archPath(x, W, H, W * 0.035); x.fillStyle = GREEN; x.fill();
  scroll(x, W / 2, H * 0.085, W * 0.06, CREAM);
  x.fillStyle = CREAM; x.textAlign = 'center'; x.textBaseline = 'middle';
  const bullets = d.lines.some((l) => l.startsWith('•')), m = W * 0.1, tw = W - 2 * m;
  let y = H * (bullets ? 0.22 : 0.245);
  const ts = bullets ? W * 0.085 : W * 0.15;
  for (const t of d.title) { fit(x, t, W / 2, y, tw, ts, SERIF); y += ts * 1.05; }
  y += ts * 0.15;
  if (bullets) {
    x.textAlign = 'left'; const fs = W * 0.052; x.font = `bold ${fs}px ${SERIF}`;
    for (const l of d.lines) {
      if (l.startsWith('—')) { x.textAlign = 'center'; fit(x, l.slice(1).trim(), W / 2, y + fs * 0.3, tw, fs * 0.95, SERIF); x.textAlign = 'left'; y += fs * 1.3; continue; }
      const lines = wrap(x, l.slice(1).trim(), tw - fs * 0.9);
      x.fillText('•', m, y); lines.forEach((t, i) => x.fillText(t, m + fs * 0.8, y + i * fs * 1.12)); y += lines.length * fs * 1.12 + fs * 0.32;
    }
  } else {
    for (const l of d.lines) {
      if (l === '—') { x.fillRect(m, y - 2, tw, 5); y += W * 0.05; continue; }
      const small = /[a-z]/.test(l), s = small ? W * 0.072 : W * 0.1;
      fit(x, l, W / 2, y + s * 0.4, tw, s, SERIF, small ? '600' : 'bold'); y += s * 1.15;
    }
  }
  return tex(c);
}
function metalTex(d, W, H) {
  const c = canvas(W, H), x = c.getContext('2d'), r = W * 0.05;
  x.fillStyle = '#f4f4f0'; x.beginPath(); x.roundRect(0, 0, W, H, r); x.fill();
  x.fillStyle = RED; x.beginPath(); x.roundRect(W * 0.03, W * 0.03, W * 0.94, H * 0.3, [r * 0.7, r * 0.7, 0, 0]); x.fill();
  x.beginPath(); x.roundRect(W * 0.03, H * 0.68, W * 0.94, H * 0.32 - W * 0.03, [0, 0, r * 0.7, r * 0.7]); x.fill();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  fit(x, d.top[0], W / 2, H * 0.1, W * 0.86, W * 0.17, SANS); fit(x, d.top[1], W / 2, H * 0.24, W * 0.86, W * 0.17, SANS);
  x.fillStyle = '#111'; fit(x, 'NO', W * 0.18, H * 0.495, W * 0.3, W * 0.22, SANS, '900');
  x.textAlign = 'left'; d.no.forEach((t, i) => fit(x, t, W * 0.36, H * (0.4 + i * 0.093), W * 0.6, W * 0.1, SANS));
  x.textAlign = 'center'; x.fillStyle = '#fff';
  fit(x, d.bottom[0], W / 2, H * 0.77, W * 0.86, W * 0.12, SANS); fit(x, d.bottom[1], W / 2, H * 0.88, W * 0.86, W * 0.12, SANS);
  return tex(c);
}
function watchTex(d, W, H) {
  const c = canvas(W, H), x = c.getContext('2d');
  archPath(x, W, H, 0, 0.9); x.fillStyle = '#121212'; x.fill();
  archPath(x, W, H, W * 0.04, 0.9); x.strokeStyle = '#f2f2f2'; x.lineWidth = W * 0.014; x.stroke();
  // a little leaf crest under the arch
  x.fillStyle = '#f2f2f2'; for (let k = -2; k <= 2; k++) { x.save(); x.translate(W / 2, H * 0.12); x.rotate(k * 0.42); x.beginPath(); x.ellipse(0, -W * 0.045, W * 0.014, W * 0.045, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  fit(x, d.head, W / 2, H * 0.25, W * 0.8, W * 0.13, SERIF);
  x.fillRect(W * 0.12, H * 0.32, W * 0.76, 4);
  fit(x, d.title[0], W / 2, H * 0.39, W * 0.8, W * 0.1, SERIF, '600'); fit(x, d.title[1], W / 2, H * 0.48, W * 0.8, W * 0.1, SERIF, '600');
  x.fillRect(W * 0.12, H * 0.545, W * 0.76, 4);
  d.body.forEach((t, i) => fit(x, t, W / 2, H * (0.63 + i * 0.1), W * 0.84, W * 0.092, SERIF, 'bold'));
  return tex(c);
}
function plateTex(text, W, H) {
  const c = canvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#121212'; x.fillRect(0, 0, W, H); x.strokeStyle = '#f2f2f2'; x.lineWidth = H * 0.05; x.strokeRect(H * 0.1, H * 0.1, W - H * 0.2, H - H * 0.2);
  x.fillStyle = '#f2f2f2'; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, text, W / 2, H * 0.53, W * 0.86, H * 0.5, SERIF, '600');
  return tex(c);
}

// ---------- meshes ----------
/** The arched outline as a mesh, w x h metres, bottom edge at y 0, with uvs matching archPath on a canvas of the same aspect. */
function archGeo(w, h, sh = 0.86) {
  const s = new THREE.Shape(), r = w * 0.06, S = h * sh, a0 = -w * 0.3, a1 = w * 0.3, L = -w / 2, R = w / 2;
  s.moveTo(L + r, 0); s.lineTo(R - r, 0); s.quadraticCurveTo(R, 0, R, r); s.lineTo(R, S - r); s.quadraticCurveTo(R, S, R - r, S);
  s.lineTo(a1, S); s.bezierCurveTo(a1 - w * 0.04, h, a0 + w * 0.04, h, a0, S); s.lineTo(L + r, S); s.quadraticCurveTo(L, S, L, S - r); s.lineTo(L, r); s.quadraticCurveTo(L, 0, L + r, 0);
  const g = new THREE.ShapeGeometry(s, 5), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, p.getY(i) / h);
  return g;
}
const geoCache = {}, matCache = {};
const G = (k, f) => geoCache[k] || (geoCache[k] = f());
const M = (k, f) => matCache[k] || (matCache[k] = f());
const solid = (c) => M('c' + c, () => lambert({ color: c }));
function board(g, geo, front, backCol, y, z = 0) {
  const f = new THREE.Mesh(geo, front); f.position.set(0, y, z + 0.012); g.add(f);
  const b = new THREE.Mesh(geo, solid(backCol)); b.position.set(0, y, z - 0.012); b.rotation.y = Math.PI; g.add(b);
}

/** Build design i (index into DESIGNS, wraps) at x,z facing yaw (+z of the sign = the readable face). */
export function makeSign(i, x, z, yaw) {
  const k = ((i % DESIGNS.length) + DESIGNS.length) % DESIGNS.length, d = DESIGNS[k], g = new THREE.Group();
  const face = M('f' + k, () => lambert({ map: d.style === 'plaque' ? plaqueTex(d, 512, 576) : d.style === 'metal' ? metalTex(d, 400, 496) : watchTex(d, 448, 560) }));
  if (d.style === 'plaque') {
    const w = 1.0, h = 1.125, y0 = 0.75;
    const post = new THREE.Mesh(G('pp', () => new THREE.BoxGeometry(0.08, y0 + 0.5, 0.08)), solid(0x161616)); post.position.set(0, (y0 + 0.5) / 2, -0.06); g.add(post);
    board(g, G('pa', () => archGeo(w, h)), face, 0x174c36, y0);
  } else if (d.style === 'metal') {
    const w = 0.8, h = 0.99, y0 = 0.6;
    const post = new THREE.Mesh(G('mp', () => new THREE.BoxGeometry(0.11, y0 + h + 0.1, 0.11)), solid(0xc98b74)); post.position.set(0, (y0 + h + 0.1) / 2, -0.07); g.add(post);
    const cap = new THREE.Mesh(G('mc', () => new THREE.BoxGeometry(0.26, 0.05, 0.16)), solid(0xc98b74)); cap.position.set(0, y0 + h + 0.12, -0.07); g.add(cap);
    board(g, G('mb', () => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)), face, 0x9aa0a4, y0);
  } else {
    const w = 0.8, h = 1.0, y0 = 1.05, top = y0 + h + 0.02;
    const post = new THREE.Mesh(G('wp', () => new THREE.BoxGeometry(0.08, top, 0.08)), solid(0x141414)); post.position.set(0, top / 2, -0.06); g.add(post);
    const knob = new THREE.Mesh(G('wk', () => new THREE.OctahedronGeometry(0.06, 0)), solid(0x141414)); knob.position.set(0, top + 0.05, -0.06); g.add(knob);
    const fin = new THREE.Mesh(G('wf', () => new THREE.ConeGeometry(0.05, 0.2, 4)), solid(0x141414)); fin.position.set(0, top + 0.19, -0.06); g.add(fin);
    const collar = new THREE.Mesh(G('wc', () => new THREE.BoxGeometry(0.14, 0.06, 0.14)), solid(0x141414)); collar.position.set(0, 0.1, -0.06); g.add(collar);
    board(g, G('wa', () => archGeo(w, h, 0.9)), face, 0x141414, y0);
    const pf = M('p' + k, () => lambert({ map: plateTex(d.plate, 512, 128) }));
    board(g, G('wpl', () => new THREE.PlaneGeometry(0.76, 0.19).translate(0, 0.095, 0)), pf, 0x141414, y0 - 0.3);
    for (const sx of [-0.25, 0.25]) { const hk = new THREE.Mesh(G('wh', () => new THREE.BoxGeometry(0.015, 0.12, 0.015)), solid(0x141414)); hk.position.set(sx, y0 - 0.05, 0); g.add(hk); }
  }
  g.position.set(x, 0, z); g.rotation.y = yaw;
  return g;
}

// ---------- spots ----------
let spots = null;
/** Every reachable sign spot on the Estates streets: {x, z, yaw, entrance}. Cached. */
export function signSpots() {
  if (spots) return spots;
  spots = [];
  const inc = NODES.map(() => []);
  EDGES.forEach((e) => { if (!e.dead && NODES[e.a] && NODES[e.b]) { inc[e.a].push(e); inc[e.b].push(e); } });
  const roadish = (e) => e.t !== 'path' && e.t !== 'walk';
  const gates = NODES.map((n, i) => (inc[i].some((e) => e.sw) && inc[i].some((e) => !e.sw && roadish(e)) ? n : null)).filter(Boolean);
  const bulbs = NODES.filter((n) => n.bulb);
  // distance to the nearest road edge (any) and its half width
  const roadGap = (x, z) => {
    let best = 1e9;
    for (const e of EDGES) {
      const A = NODES[e.a], B = NODES[e.b]; if (!A || !B || e.dead) continue;
      const ex = B.x - A.x, ez = B.z - A.z, L2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - A.x) * ex + (z - A.z) * ez) / L2));
      best = Math.min(best, Math.hypot(x - A.x - ex * t, z - A.z - ez * t) - e.w / 2);
    }
    for (const n of bulbs) best = Math.min(best, Math.hypot(x - n.x, z - n.z) - n.bulb);
    return best;
  };
  // driveways: from each drive point straight to the street
  const drives = (places.drives || []).map((d) => {
    let best = null;
    for (const e of EDGES) {
      if (!e.sw) continue; const A = NODES[e.a], B = NODES[e.b], ex = B.x - A.x, ez = B.z - A.z, L2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((d.x - A.x) * ex + (d.z - A.z) * ez) / L2)), px = A.x + ex * t, pz = A.z + ez * t, dd = Math.hypot(d.x - px, d.z - pz);
      if (!best || dd < best.d) best = { d: dd, px, pz };
    }
    return best && best.d < 40 ? [d.x, d.z, best.px, best.pz] : null;
  }).filter(Boolean);
  const segD = (x, z, s) => { const ex = s[2] - s[0], ez = s[3] - s[1], L2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / L2)); return Math.hypot(x - s[0] - ex * t, z - s[1] - ez * t); };
  const clear = (x, z, r) => !collide(x, z, r).hit;
  for (const e of EDGES) {
    if (!e.sw || e.dead) continue;
    const A = NODES[e.a], B = NODES[e.b], L = Math.hypot(B.x - A.x, B.z - A.z); if (L < 3) continue;
    const dx = (B.x - A.x) / L, dz = (B.z - A.z) / L, h = e.w / 2, off = h + 2.75;
    for (let t = 2; t <= L - 2; t += 4) {
      for (const sd of [-1, 1]) {
        const nx = -dz * sd, nz = dx * sd, x = A.x + dx * t + nx * off, z = A.z + dz * t + nz * off;
        if (roadGap(x, z) < 2.4) continue;                                  // in a junction, a bulb or near another street
        if (!clear(x, z, 1.1)) continue;                                    // nothing solid round the sign
        const sx = x - nx * 1.3, sz = z - nz * 1.3;                         // the sidewalk in front of it (walkable)
        if (!clear(sx, sz, 0.5)) continue;
        // 2026-12-02 signs are run over now: a car-wide lane from the street, through the sign and 2 m past it, must be clear
        // (k > 0 toward the street, k < 0 past the sign onto the lawn)
        let lane = true; for (let k = -2; k <= 4.5 && lane; k += 0.5) lane = clear(x - nx * k, z - nz * k, 1.1);
        if (!lane) continue;
        if (drives.some((s) => segD(x, z, s) < 3.2)) continue;              // not on a driveway
        if (spots.some((p) => Math.hypot(p.x - x, p.z - z) < 7)) continue;  // one per stretch
        const gd = Math.min(...gates.map((n) => Math.hypot(n.x - x, n.z - z)));
        spots.push({ x: +x.toFixed(2), z: +z.toFixed(2), yaw: Math.atan2(-nx, -nz), entrance: gd < 28, stand: [+sx.toFixed(2), +sz.toFixed(2)] });
      }
    }
  }
  return spots;
}

/** n spots for one run of the job: two at entrances, the rest along the streets, at least `gap` m apart. Uses Math.random. */
export function pickSigns(n = 6, gap = 16) {
  const all = signSpots().slice().sort(() => Math.random() - 0.5), out = [];
  const take = (p) => { if (out.length < n && !out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < gap)) out.push(p); };
  for (const p of all) if (p.entrance && out.length < 2) take(p);
  for (const p of all) if (!p.entrance) take(p);
  for (const p of all) take(p);
  return out;
}

/** QA: the world collider check, for walking a line to a sign. */
export const collideAt = (x, z, r) => collide(x, z, r);
