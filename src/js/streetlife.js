// streetlife.js: townsfolk on the streets have a life (2026-12-01).
// diet: "it would be cool if we had npcs that had more going on rather than just walking in a straight line".
// Generic walkers (game.js peds with kind 'human' and no npc id) now, on top of walking the road shoulders:
//   - stop for things: sit on park/street benches, window-shop at the named stores, take a phone call, text,
//     tie a shoe, stretch, look around lost; two walkers who meet stop for a chat with speech bubbles
//   - follow the clock: joggers in the morning and early evening, benches and shops by day, the street empties
//     out and the stragglers hurry home at night (walkerTarget())
//   - notice Goobles: heads turn to follow him, a bark when he walks up (cooldowns), waves, "aww" when he meows,
//     jump back and shout when he drives past too fast, hands up and run when the gun is out
//   - remember: a walker he knocked down glares and says so if he comes back; anyone who saw it flees, films it or
//     yells; the town keeps a reputation (localStorage 'mg-streetlife') that sets the tone of every greeting and
//     slowly heals with time
// Cost: decisions run ~2x a second per walker (staggered), only walkers within ~70 m pick activities, peds past the
// far plane skip posing, no per-frame allocations. Speech bubbles come from a pool of 6 canvas sprites (1 draw each).
// Flag: STREETLIFE.on (window.__LIFE.on = false restores plain walking). Debug/QA: window.__LIFE.
import * as THREE from 'three';
import { animBiped } from './models.js';

export const STREETLIFE = { on: true };

// ---------------------------------------------------------------- lines
const L = {
  hiFan: ['Goobles! My guy!', 'Hey, it\'s the cat!', 'Morning, Goobles.', 'There he is!', 'Love the sleeves, buddy.', 'You\'re the one who fixed Nana\'s gutter!', 'Hi kitty! Hi!'],
  hi: ['Huh. A cat in a work shirt.', 'Evening, kitty.', 'Is that... a cat?', 'Hey there, little guy.', 'Don\'t you have a job to get to?', 'Nice ears.', 'Psst. Pspspsps.', 'Oh! You startled me.'],
  hiWary: ['Keep walking, cat.', 'I\'m watching you.', 'Don\'t try anything.', 'Uh. Hi. Bye.', 'Not today, cat.'],
  hiScared: ['Oh no. It\'s HIM.', 'Please don\'t hurt me!', 'I have nothing! I have nothing!', 'Nope. Nope nope nope.'],
  grudge: ['YOU again!', 'You owe me a hip.', 'I remember you, cat!', 'Stay back! I know karate!', 'My lawyer will hear about this.'],
  meow: ['Aww!', 'Did he just meow at me?', 'Pspspsps!', 'Who\'s a good boy?', 'Mrow to you too.', 'Oh my gosh, he talks!'],
  nearMiss: ['WATCH IT!', 'SIDEWALK! SIDEWALK!', 'Learn to drive!', 'I have KIDS!', 'Slow DOWN!', 'Was that a cat driving?!'],
  gun: ['He\'s got a GUN!', 'The cat\'s ARMED!', 'Everybody RUN!', 'Not like this!'],
  saw: ['Did you SEE that?!', 'Somebody call Pruitt!', 'Oh, that cat is in TROUBLE.', 'Unbelievable.', 'Hey! HEY!'],
  oops: ['Oh! Are you okay?', 'Somebody call an ambulance!', 'These drivers, I swear.', 'That looked like it hurt.'],
  film: ['This is going on the Maple Grove page.', 'Hold on, I\'m recording.', 'Nobody\'s gonna believe this.', 'Live from Elm Street, folks.'],
  phone: ['...no, the OTHER Applebee\'s.', '...Mom, I\'m on the street. Can I call you back?', '...yeah. Yeah. No, YOU hang up.', '...he said WHAT about my hedges?', '...I told Gary, I filed the form twice.', '...is the Quik Stop still out of slushies?'],
  lost: ['Where is Elm Street?', 'I swear the diner was right here.', 'Did I leave the stove on?', 'Why did I come out here?'],
  bench: ['Nice day for it.', 'Ahh. My feet.', 'Look at those raccoons go.', 'Peace and quiet. Finally.'],
  window: ['Ooh. That\'s nice.', 'Who pays that much for a lamp?', 'I could get that cheaper online.', 'Maybe just one look.'],
  jog: ['Hff. Hff.', 'On your left!', 'Mile three. Hff.'],
  night: ['Late. Gotta get home.', 'Is someone following me?', 'Spooky out tonight.'],
};
// two-person chats: [speaker index, line]
const CHATS = [
  [[0, 'Did you hear Gary Kim wrote up the Hendersons?'], [1, 'For what this time?'], [0, 'Their grass was "aggressively green".'], [1, 'That man needs a hobby.']],
  [[0, 'Tyrone and Sharique want matching mailboxes now.'], [1, 'Matching to WHAT?'], [0, 'To THEIR mailbox.'], [1, 'Of course.']],
  [[0, 'Something keeps stealing from my trash.'], [1, 'Raccoons. They have a whole operation.'], [0, 'One of them had a little hat.'], [1, 'That\'s Ricky. Don\'t make eye contact.']],
  [[0, 'You going to the diner later?'], [1, 'Darlene still mad at me about the tip.'], [0, 'You tipped her in fish.'], [1, 'It was a GOOD fish.']],
  [[0, 'My kid says the woods are haunted.'], [1, 'My kid says that about the Quik Stop.'], [0, 'Fair. The slushie machine screams.']],
  [[0, 'Is that big inflatable guy still at the car wash?'], [1, 'Tube? He\'s my best friend now.'], [0, 'He waves at everybody.'], [1, 'Not like he waves at ME.']],
  [[0, 'Nana gave me a casserole again.'], [1, 'Lucky.'], [0, 'It had raisins in it.'], [1, '...less lucky.']],
  [[0, 'The HOA wants us to paint the curbs beige.'], [1, 'Which beige?'], [0, 'There are FOUR beiges, apparently.']],
  [[0, 'Catch anything at the lake?'], [1, 'A boot. And a bigger boot.'], [0, 'Earl says that\'s a record.']],
  [[0, 'Saw a cat drive a truck yesterday.'], [1, 'White one? Glowing eyes?'], [0, 'You too?!'], [1, 'He parallel parks better than you.']],
  [[0, 'Did you sign Gary\'s petition?'], [1, 'Which one?'], [0, 'The one about other petitions.'], [1, 'I signed it twice by accident.']],
  [[0, 'Officer Pruitt was asleep in his cruiser again.'], [1, 'Good. Last week he ticketed my dog.'], [0, 'For what?'], [1, 'Loitering.']],
  [[0, 'Nice weather.'], [1, 'Sure is.'], [0, '...'], [1, '...okay, bye.']],
  [[0, 'Hey! Long time!'], [1, 'Saw you Tuesday.'], [0, 'Long time!']],
];
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const angDiff = (a, b) => { let d = a - b; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; return d; };

// ---------------------------------------------------------------- speech bubbles (pooled canvas sprites)
function wrap(g, text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
function makeBubble(scene) {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 128;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false, sizeAttenuation: false }));
  sp.renderOrder = 998; sp.visible = false; sp.center.set(0.5, 0); sp.scale.set(0.3, 0.12, 1); sp.frustumCulled = false;
  scene.add(sp);
  const B = { sprite: sp, t: 0, owner: null, text: '' };
  B.show = (owner, text, style) => {
    const g = cv.getContext('2d'); g.clearRect(0, 0, 320, 128);
    const fs = 24; g.font = `${fs}px VT323, "Courier New", monospace`;
    const lines = wrap(g, text, 280).slice(0, 3), lh = fs + 1, h = lines.length * lh + 14;
    let w = 0; for (const l of lines) w = Math.max(w, g.measureText(l).width); w = Math.min(304, w + 24);
    const x0 = (320 - w) / 2, y0 = 128 - 18 - h;
    const fill = style === 'shout' ? '#ffe680' : style === 'angry' ? '#ffb0a0' : style === 'quiet' ? 'rgba(236,232,220,0.88)' : '#f6f1e2';
    g.fillStyle = fill; g.strokeStyle = '#1a1620'; g.lineWidth = 3;
    g.beginPath(); if (g.roundRect) g.roundRect(x0, y0, w, h, 10); else g.rect(x0, y0, w, h); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(150, y0 + h - 2); g.lineTo(160, 126); g.lineTo(168, y0 + h - 2); g.closePath(); g.fill(); g.stroke();
    g.fillRect(152, y0 + h - 5, 14, 5);
    g.fillStyle = '#1a1620'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < lines.length; i++) g.fillText(lines[i], 160, y0 + 7 + lh * (i + 0.5));
    tex.needsUpdate = true; sp.visible = true; B.owner = owner; B.text = text;
    B.t = clamp(1.8 + text.length * 0.05, 2.2, 4.5);
  };
  B.hide = () => { B.t = 0; sp.visible = false; if (B.owner && B.owner.sl && B.owner.sl.bub === B) B.owner.sl.bub = null; B.owner = null; B.text = ''; };
  return B;
}

// ---------------------------------------------------------------- bent legs (sitting, crouching), made on first use
const thighG = new THREE.CylinderGeometry(0.085, 0.072, 0.45, 6).translate(0, -0.225, 0);
const shinG = new THREE.CylinderGeometry(0.07, 0.058, 0.42, 6).translate(0, -0.21, 0);
const shoeG = new THREE.BoxGeometry(0.12, 0.08, 0.24).translate(0, -0.44, 0.05);
const phoneG = new THREE.BoxGeometry(0.07, 0.13, 0.015);
const legMats = new Map(), shoeM = new THREE.MeshLambertMaterial({ color: 0x2a2a2a }), phoneM = new THREE.MeshLambertMaterial({ color: 0x15171c, emissive: 0x223344 });
function legMat(c) { let m = legMats.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); legMats.set(c, m); } return m; }
function ensureBent(u) {
  if (u.slBent) return u.slBent;
  const pm = legMat(u.pantsC ?? 0x34495e), out = [];
  for (const s of [-1, 1]) {
    const thigh = new THREE.Group(); thigh.position.set(s * 0.1, 0.9, 0); u.body.add(thigh);
    thigh.add(new THREE.Mesh(thighG, pm));
    const knee = new THREE.Group(); knee.position.y = -0.45; thigh.add(knee);
    knee.add(new THREE.Mesh(shinG, pm), new THREE.Mesh(shoeG, shoeM));
    thigh.visible = false; out.push({ thigh, knee });
  }
  return (u.slBent = out);
}
function setBent(u, on) {
  if (!on && !u.slBent) return;
  const b = ensureBent(u);
  u.legs[0].visible = u.legs[1].visible = !on; b[0].thigh.visible = b[1].thigh.visible = on;
}
function ensurePhone(u) {
  if (u.slPhone) return u.slPhone;
  const m = new THREE.Mesh(phoneG, phoneM); m.position.set(0, -0.64, 0.06); m.visible = false; u.arms[1].add(m);
  return (u.slPhone = m);
}

// ---------------------------------------------------------------- the system
export function makeStreetLife(A) {
  const { scene, G, P, peds, places, collide, PEDG } = A;
  const S = STREETLIFE;
  // remembered reputation: -10 (town is scared of him) .. +5 (local hero); heals toward 0 over game time
  let rep = 0;
  try { const s = JSON.parse(localStorage.getItem('mg-streetlife') || 'null'); if (s && Number.isFinite(+s.rep)) rep = clamp(+s.rep, -10, 5); } catch (e) { /* storage blocked */ }
  let repDirty = false, repSaveT = 0;
  const addRep = (n) => { rep = clamp(rep + n, -10, 5); repDirty = true; };
  const tier = () => (rep >= 2 ? 'fan' : rep > -2 ? 'ok' : rep > -6 ? 'wary' : 'scared');

  // spots: benches (two seats each) and store fronts
  const seats = [];
  for (const b of places.benches || []) {
    const fx = Math.sin(b.ry), fz = Math.cos(b.ry), sx = Math.cos(b.ry), sz = -Math.sin(b.ry);
    for (const o of [-0.45, 0.45]) seats.push({ x: b.x + sx * o + fx * 0.08, z: b.z + sz * o + fz * 0.08, yaw: b.ry, fx, fz, busy: null });
  }
  const shops = [];
  for (const [k, v] of Object.entries(places)) {
    if (!v || typeof v !== 'object' || Array.isArray(v) || !Number.isFinite(v.x) || !Number.isFinite(v.z)) continue;
    if (!(typeof v.name === 'string' || ['quik', 'donut', 'pizza'].includes(k))) continue;
    // face the building: away from the nearest road node (stores sit back from the street, door toward it)
    let bx = 0, bz = 0, bd = 1e9;
    for (const n of A.NODES) { const d = (n.x - v.x) ** 2 + (n.z - v.z) ** 2; if (d < bd) { bd = d; bx = n.x; bz = n.z; } }
    const yaw = Math.atan2(v.x - bx, v.z - bz);
    for (const o of [-0.8, 0.8]) shops.push({ x: v.x + Math.cos(yaw) * o, z: v.z - Math.sin(yaw) * o, yaw, busy: null, id: k });
  }

  // bubbles
  const pool = []; for (let i = 0; i < 6; i++) pool.push(makeBubble(scene));
  let barkGap = 0;   // global: at most one stranger bark every ~2 s
  function speak(p, text, style) {
    if (!p.mesh.parent) return;
    let b = p.sl.bub;
    if (!b) { b = pool.find((q) => !q.owner) || pool.reduce((a, q) => (q.t < a.t ? q : a)); if (b.owner) b.hide(); p.sl.bub = b; }
    b.show(p, text, style);
  }
  function bark(p, lines, style, force) {
    if (!force && (barkGap > 0 || p.sl.barkT > 0)) return false;
    barkGap = 2 + Math.random(); p.sl.barkT = 20 + Math.random() * 15;
    speak(p, pick(lines), style); return true;
  }

  const eligible = (p) => p.kind === 'human' && !p.npc && p.mesh.userData.legs && p.mesh.userData.arms;
  function init(p) {
    const h = G.clock;
    p.sl = { act: null, t: 0, next: 2 + Math.random() * 10, think: Math.random() * 0.5, barkT: 0, seen: false, mem: p.slMem || null, spot: null, mate: null, chat: null, ci: 0,
      ox: 0, oz: 0, stuck: 0, look: 0, bub: null, wasDown: false, jog: false, seed: Math.random() * 10, base: p.speed };
    if (p.res) return;   // residents.js: named townsfolk keep their own pace and plans
    if (((h > 6 && h < 9.5) || (h > 17 && h < 19)) && Math.random() < 0.3) { p.sl.jog = true; p.speed = 3 + Math.random() * 0.6; }
    else if (h >= 21 || h < 5.5) p.speed = p.sl.base * 1.25;   // hurrying home
  }
  // the pose every life state starts from
  function rest(u) {
    u.body.position.y = 0; u.body.rotation.x = 0;
    if (u.torso !== u.body) u.torso.rotation.set(0, 0, 0);
    u.arms[0].rotation.set(0, 0, -0.08); u.arms[1].rotation.set(0, 0, 0.08);
    u.legs[0].rotation.x = u.legs[1].rotation.x = 0;
    u.head.rotation.x = u.head.rotation.y = u.head.rotation.z = 0;
  }
  function endLife(p, flee) {
    const s = p.sl, u = p.mesh.userData;
    if (s.spot) { s.spot.busy = null; s.spot = null; }
    if (s.mate) { const m = s.mate; s.mate = null; if (m.sl && m.sl.mate === p) { m.sl.mate = null; if (m.state === 'life') { m.sl.t = Math.min(m.sl.t, 1.2); m.sl.chat = null; } } }
    setBent(u, false); if (u.slPhone) u.slPhone.visible = false; rest(u);
    s.act = null; s.next = 6 + Math.random() * 14;
    if (!flee && p.state === 'life') { p.state = p.res ? 'res' : 'walk'; p.lane = null; }   // residents go back to their day plan
  }
  function start(p, act, t, spot) {
    const s = p.sl;
    p.state = 'life'; s.act = act; s.t = t; s.spot = spot || null; s.stuck = 0; s.ox = p.x; s.oz = p.z;
    if (spot) spot.busy = p;
  }
  // walk somewhere first, then do `then` there
  function goTo(p, x, z, then, t, spot) { start(p, 'goto', 12, spot); const s = p.sl; s.gx = x; s.gz = z; s.then = then; s.thenT = t; }

  const nearBuf = [];
  // would walking straight from (x0,z0) to (x1,z1) cross the asphalt? Walkers keep to their side of the street
  // (traffic only brakes for peds in its lane, and a cut across the road gets people run over).
  const EB = (A.EDGES || []).map((e) => { const a = A.NODES[e.a], b = A.NODES[e.b]; return a && b ? { ax: a.x, az: a.z, bx: b.x, bz: b.z, h: (e.w || 10) / 2 + 0.3,
    x0: Math.min(a.x, b.x) - 8, x1: Math.max(a.x, b.x) + 8, z0: Math.min(a.z, b.z) - 8, z1: Math.max(a.z, b.z) + 8 } : null; }).filter(Boolean);
  function crossesRoad(x0, z0, x1, z1) {
    const mx0 = Math.min(x0, x1), mx1 = Math.max(x0, x1), mz0 = Math.min(z0, z1), mz1 = Math.max(z0, z1);
    for (const e of EB) {
      if (e.x1 < mx0 || e.x0 > mx1 || e.z1 < mz0 || e.z0 > mz1) continue;
      const ex = e.bx - e.ax, ez = e.bz - e.az, L2 = ex * ex + ez * ez || 1;
      for (let i = 1; i < 8; i++) {
        const x = x0 + (x1 - x0) * i / 8, z = z0 + (z1 - z0) * i / 8, t = clamp(((x - e.ax) * ex + (z - e.az) * ez) / L2, 0, 1);
        if ((x - e.ax - ex * t) ** 2 + (z - e.az - ez * t) ** 2 < e.h * e.h) return true;
      }
    }
    return false;
  }
  function freeSpot(list, x, z, r) {
    let best = null, bd = r * r;
    for (const q of list) { if (q.busy) continue; const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd && !crossesRoad(x, z, q.x, q.z)) { bd = d; best = q; } }
    return best;
  }
  function startChat(p) {
    const near = PEDG.near(p.x, p.z, 9, nearBuf);
    for (const q of near) {
      if (q === p || q.state !== 'walk' || !eligible(q) || !q.sl || q.sl.jog || q.sl.next > 4 || crossesRoad(p.x, p.z, q.x, q.z)) continue;
      const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
      goTo(p, mx - dx / l * 0.55, mz - dz / l * 0.55, 'chat', 0); goTo(q, mx + dx / l * 0.55, mz + dz / l * 0.55, 'chat', 0);
      p.sl.mate = q; q.sl.mate = p; p.sl.lead = true; q.sl.lead = false;
      p.sl.chat = q.sl.chat = pick(CHATS); p.sl.ci = q.sl.ci = 0;
      return true;
    }
    return false;
  }
  // pick something to do (walkers only, near Goobles)
  function choose(p, dPl) {
    const s = p.sl, h = G.clock, night = h >= 21 || h < 5.5, r = Math.random();
    if (s.jog) { if (r < 0.15) start(p, 'stretch', 4 + Math.random() * 3); return; }
    if (!night && h > 7 && h < 20.5 && r < 0.3) {
      const seat = freeSpot(seats, p.x, p.z, 22);
      if (seat) { goTo(p, seat.x + seat.fx * 0.75, seat.z + seat.fz * 0.75, 'sit', 15 + Math.random() * 25, seat); return; }
    }
    if (!night && h > 8 && h < 20 && r < 0.5) {
      const sh = freeSpot(shops, p.x, p.z, 20);
      if (sh) { goTo(p, sh.x, sh.z, 'window', 7 + Math.random() * 9, sh); return; }
    }
    if (r < 0.62 && dPl < 45 && startChat(p)) return;   // a chat with someone walking nearby
    if (r < 0.75) { start(p, Math.random() < 0.5 ? 'call' : 'text', 8 + Math.random() * 10); return; }
    start(p, pick(['tie', 'look', 'stretch', 'look']), 3 + Math.random() * 3);
  }

  // ------------------------------------------------ reactions to Goobles
  const carSpeed = () => (P.car ? Math.hypot(P.car.vx || 0, P.car.vz || 0) : 0);
  function react(p, dPl, dt) {
    const s = p.sl;
    const gx = P.car ? P.car.x : P.x, gz = P.car ? P.car.z : P.z;
    // the gun is out: hands up / run (only on foot, close)
    const gun = A.gun && A.gun();
    if (!P.car && gun && gun.equipped && dPl < 12 && p.state !== 'flee') {
      bark(p, L.gun, 'shout', Math.random() < 0.4); if (p.state === 'life') endLife(p, true);
      p.state = 'flee'; p.t = 4 + Math.random() * 2; p.from = { x: gx, z: gz }; return true;
    }
    // near miss by Goobles' car
    if (P.car && dPl < 4.5 && carSpeed() > 8 && s.act !== 'startle') {
      const c = P.car, rx = p.x - c.x, rz = p.z - c.z, l = Math.hypot(rx, rz) || 1;
      if (p.state === 'life') endLife(p, true);
      start(p, 'startle', 2.2); s.vx = rx / l * 5; s.vz = rz / l * 5; s.fx = c.x; s.fz = c.z;
      bark(p, L.nearMiss, 'shout', true); return true;
    }
    if (P.car) return false;
    // scared town: back off when he walks up
    if (tier() === 'scared' && dPl < 4.5 && p.state !== 'flee' && !(s.act === 'sit' && Math.random() < 0.5)) {
      bark(p, L.hiScared, 'shout'); if (p.state === 'life') endLife(p, true);
      p.state = 'flee'; p.t = 2.5; p.from = { x: gx, z: gz }; return true;
    }
    // first close look: a greeting (or a grudge)
    if (dPl < 5.5 && !s.seen) {
      s.seen = true;
      if (s.mem === 'hit') { bark(p, L.grudge, 'angry', true); if (p.state === 'walk' || p.state === 'res') { start(p, 'shake', 2); } return false; }
      const tr = tier(), own = p.res && S.greetFor && (tr === 'fan' || tr === 'ok') ? S.greetFor(p) : null;   // residents: name + what they're up to
      const lines = own ? [own] : tr === 'fan' ? L.hiFan : tr === 'ok' ? L.hi : tr === 'wary' ? L.hiWary : L.hiScared;
      if ((own || Math.random() < 0.55) && bark(p, lines, tr === 'wary' ? 'angry' : null, !!own) && (p.state === 'walk' || p.state === 'res') && tr !== 'wary' && Math.random() < (own ? 0.3 : 0.6)) start(p, 'wave', 1.8);
    }
    if (dPl > 14) s.seen = false;
    return false;
  }

  // ------------------------------------------------ per ped, from game.js updatePed (before the state machine)
  let T = 0;
  function pedHook(p, dt) {
    if (!S.on) { if (p.state === 'life') endLife(p); return false; }
    if (!eligible(p)) return false;
    if (!p.sl) init(p);
    const s = p.sl, u = p.mesh.userData;
    // left the life state from outside (knocked down, a fight, police): drop the pose
    if (p.state !== 'life' && s.act) endLife(p, true);
    if (p.state === 'down') { if (!s.wasDown) { s.wasDown = true; downs.push(p); } return false; }
    s.wasDown = false;
    if (p.angered && !s.mem) s.mem = 'hit';   // pawed or shot at: he remembers
    if (s.barkT > 0) s.barkT -= dt;
    const gx = P.car ? P.car.x : P.x, gz = P.car ? P.car.z : P.z, dPl = Math.hypot(gx - p.x, gz - p.z);
    // head follows Goobles when he's close (walkers + standing states)
    const want = dPl < 9 && !P.car && s.act !== 'tie' ? clamp(angDiff(Math.atan2(gx - p.x, gz - p.z), p.yaw), -1.1, 1.1) : 0;
    s.look += (want - s.look) * Math.min(1, dt * 4);
    if (Math.abs(s.look) < 1e-3) s.look = 0;
    if ((s.think -= dt) <= 0) {
      s.think = dPl < 80 ? 0.4 + Math.random() * 0.2 : 2;
      if (dPl < 30 && (p.state === 'walk' || p.state === 'life' || p.state === 'res') && react(p, dPl, dt)) return false;
      if (p.state === 'walk' && !p.res && dPl < 70 && (s.next -= s.think) <= 0 && Math.random() < 0.7) choose(p, dPl);
      else if (p.state === 'walk' && s.next <= 0) s.next = 4;
    }
    if (p.state === 'walk' || p.state === 'res') {
      if (p.res) return false;   // residents.js poses its own walkers (and applies s.look)
      if (s.look && !p._asleep) u.head.rotation.y = s.look;
      if (s.jog && dPl < 25 && Math.random() < dt * 0.05) bark(p, L.jog, 'quiet');
      if ((G.clock >= 21.5 || G.clock < 5) && dPl < 20 && Math.random() < dt * 0.02) bark(p, L.night, 'quiet');
      return false;
    }
    if (p.state !== 'life') return false;
    if ((s.next -= dt) < -1e3) s.next = 0;
    life(p, dt, dPl);
    return true;
  }

  // ------------------------------------------------ the life states
  function life(p, dt, dPl) {
    const s = p.sl, u = p.mesh.userData, vis = !p._asleep, t = T + s.seed;
    s.t -= dt;
    let moving = 0;
    if (vis) rest(u);
    switch (s.act) {
      case 'goto': {
        const dx = s.gx - p.x, dz = s.gz - p.z, d = Math.hypot(dx, dz);
        if (d < 0.35 || s.t <= 0) {
          if (s.t <= 0 && d > 1.5) { endLife(p); break; }   // never got there: give up
          const then = s.then; s.act = then; s.t = s.thenT; p.x = d < 0.6 ? s.gx : p.x; p.z = d < 0.6 ? s.gz : p.z;
          if (then === 'sit') { const q = s.spot; p.x = q.x; p.z = q.z; p.yaw = q.yaw; if (vis && Math.random() < 0.5) bark(p, L.bench, 'quiet'); s.sub = pick(['rest', 'rest', 'text', 'paper', 'feed']); }
          else if (then === 'window') { p.yaw = s.spot.yaw; if (Math.random() < 0.4) bark(p, L.window, 'quiet'); }
          else if (then === 'chat') { s.t = 30; s.lineT = 0.8; }
          break;
        }
        p.yaw = Math.atan2(dx, dz); moving = p.speed;
        // stuck on a fence or a car: give up after ~3 s of no progress
        if ((s.stuck += dt) > 1) { if (Math.hypot(p.x - s.ox, p.z - s.oz) < 0.4) { endLife(p); break; } s.stuck = 0; s.ox = p.x; s.oz = p.z; }
        break;
      }
      case 'sit': {
        const q = s.spot; p.x = q.x; p.z = q.z; p.yaw = q.yaw;
        if (vis) {
          const sc = u.scale || 1; setBent(u, true);
          u.body.position.y = 0.52 / sc - 0.9 + 0.04;
          for (const b of u.slBent) { b.thigh.rotation.x = -Math.PI / 2; b.knee.rotation.x = Math.PI / 2 - 0.1; }
          u.torso.rotation.x = -0.04;
          if (s.sub === 'text') { ensurePhone(u).visible = true; u.arms[1].rotation.set(-1.45, 0, -0.35); u.arms[0].rotation.set(-0.75, 0, 0.3); u.head.rotation.x = 0.45; }
          else if (s.sub === 'paper') { u.arms[0].rotation.set(-1.25, 0, 0.35); u.arms[1].rotation.set(-1.25, 0, -0.35); u.head.rotation.x = 0.3; }
          else if (s.sub === 'feed') { const c = Math.max(0, Math.sin(t * 1.3)) ** 4; u.arms[1].rotation.set(-0.6 - c * 0.7, 0, -0.1 + c * 0.2); u.head.rotation.x = 0.35; u.arms[0].rotation.set(-0.5, 0, 0.1); }
          else { u.arms[0].rotation.set(-0.35, 0, 0.25); u.arms[1].rotation.set(-0.35, 0, -0.25); u.head.rotation.x = Math.sin(t * 0.3) * 0.08; }
        }
        if (s.t <= 0) { const q2 = s.spot; endLife(p); p.x = q2.x + q2.fx * 0.75; p.z = q2.z + q2.fz * 0.75; }
        break;
      }
      case 'window': {
        if (vis) {
          u.head.rotation.x = -0.05 + Math.sin(t * 0.5) * 0.08; u.head.rotation.y = Math.sin(t * 0.37) * 0.45;
          const pt = Math.max(0, Math.sin(t * 0.6)) ** 8;   // now and then: point at something
          u.arms[1].rotation.set(-1.3 * pt, 0, -0.1 * pt + 0.08); u.arms[0].rotation.set(-0.3, 0, 0.4);
          u.torso.rotation.x = 0.06;
        }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'call': case 'text': {
        // pace a little on the spot while talking; head down while texting
        const ph = Math.sin(t * 0.4);
        if (s.act === 'call' && Math.abs(ph) < 0.6) { p.yaw += dt * 0.5; moving = 0.45; }
        if (vis) {
          ensurePhone(u).visible = true;
          if (s.act === 'call') { u.arms[1].rotation.set(-0.35, 0, -2.25); u.arms[0].rotation.set(-0.15 + Math.sin(t * 1.7) * 0.25, 0, 0.15); u.head.rotation.z = 0; }
          else { u.arms[1].rotation.set(-1.45, 0, -0.35); u.arms[0].rotation.set(-1.2, 0, 0.3); u.head.rotation.x = 0.5; }
        }
        if (s.act === 'call' && dPl < 25 && Math.random() < dt * 0.25) bark(p, L.phone, 'quiet');
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'chat': {
        const m = s.mate;
        if (!m || m.state !== 'life' || !m.sl || m.sl.mate !== p) { if (!m && s.t > 1.2) s.t = 1.2; if (s.t <= 0) endLife(p); break; }
        if (m.sl.act === 'chat') {
          p.yaw += angDiff(Math.atan2(m.x - p.x, m.z - p.z), p.yaw) * Math.min(1, dt * 5);
          if (s.lead) {   // the leader runs the script
            if ((s.lineT -= dt) <= 0) {
              const line = s.chat && s.chat[s.ci++];
              if (!line) { s.t = 0; m.sl.t = 0; } else { const who = line[0] ? m : p; if (dPl < 32) speak(who, line[1]); who.sl.talk = 2.4; s.lineT = clamp(1.6 + line[1].length * 0.045, 2, 3.6); }
            }
          }
          if (vis) {
            const talking = (s.talk -= dt) > 0, g = talking ? Math.sin(t * 6) * 0.35 : 0;
            u.arms[0].rotation.set(-0.5 - g, 0, 0.35 + g * 0.4); u.arms[1].rotation.set(talking ? -0.9 + g : -0.2, 0, talking ? -0.3 : 0.25);
            u.head.rotation.x = talking ? Math.sin(t * 4) * 0.08 : 0.04; u.head.rotation.y = 0;
          }
        } else s.t = 30;   // still waiting for the other one to walk over
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'tie': {
        if (vis) {
          setBent(u, true); u.body.position.y = -0.36;
          const [a, b] = u.slBent; a.thigh.rotation.x = -1.4; a.knee.rotation.x = 1.6; b.thigh.rotation.x = 0.35; b.knee.rotation.x = 1.9;
          u.torso.rotation.x = 0.55; u.head.rotation.x = 0.3;
          const c = Math.sin(t * 9) * 0.15; u.arms[0].rotation.set(-1.0 + c, 0, 0.2); u.arms[1].rotation.set(-1.0 - c, 0, -0.2);
        }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'stretch': {
        if (vis) { const c = Math.sin(t * 1.4); u.arms[0].rotation.set(-2.9, 0, -0.2); u.arms[1].rotation.set(-2.9, 0, 0.2); if (u.torso !== u.body) u.torso.rotation.z = c * 0.18; u.head.rotation.x = -0.25; }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'stand': {   // waiting, porch, smoke break: weight shifts, looks around now and then
        if (vis) { u.head.rotation.y = Math.sin(t * 0.45) * 0.6 * Math.max(0, Math.sin(t * 0.21)); u.arms[0].rotation.set(0.05, 0, -0.12); u.arms[1].rotation.set(0.05, 0, 0.12); u.body.position.y = Math.sin(t * 0.8) * 0.006; }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'sweep': {   // broom / hoe / hose: bent forward, arms swinging low together
        if (vis) { const c = Math.sin(t * 3.2); if (u.torso !== u.body) u.torso.rotation.set(0.35, c * 0.15, 0); u.arms[0].rotation.set(-0.9 + c * 0.25, 0, 0.25); u.arms[1].rotation.set(-0.75 + c * 0.25, 0, -0.25); u.head.rotation.x = 0.3; }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'fix': {   // under the hood: crouched, both hands busy
        if (vis) {
          setBent(u, true); u.body.position.y = -0.3;
          const [a, b] = u.slBent; a.thigh.rotation.x = -1.2; a.knee.rotation.x = 1.5; b.thigh.rotation.x = 0.3; b.knee.rotation.x = 1.7;
          if (u.torso !== u.body) u.torso.rotation.x = 0.6; u.head.rotation.x = 0.4;
          const c = Math.sin(t * 5) * 0.2; u.arms[0].rotation.set(-1.3 + c, 0, 0.1); u.arms[1].rotation.set(-1.4 - c, 0, -0.1);
        }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'mail': {   // a letter held out at the mailbox
        if (vis) { u.arms[1].rotation.set(-1.35, 0, -0.1); u.arms[0].rotation.set(-0.5, 0, 0.3); u.head.rotation.x = 0.2; }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'look': {
        if (vis) { u.head.rotation.y = Math.sin(t * 1.1) * 0.9; u.arms[0].rotation.set(0, 0, 0.35); u.arms[1].rotation.set(0, 0, -0.35); }   // hands on hips
        if (dPl < 25 && Math.random() < dt * 0.3) bark(p, L.lost, 'quiet');
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'wave': {
        p.yaw += angDiff(Math.atan2(P.x - p.x, P.z - p.z), p.yaw) * Math.min(1, dt * 6);
        if (vis) u.arms[1].rotation.set(-2.7, 0, Math.sin(t * 10) * 0.45);
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'shake': {   // grudge: shake a fist at him
        p.yaw += angDiff(Math.atan2(P.x - p.x, P.z - p.z), p.yaw) * Math.min(1, dt * 6);
        if (vis) { u.arms[1].rotation.set(-2.2 + Math.sin(t * 14) * 0.25, 0, -0.2); u.torso.rotation.x = 0.1; }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'film': {
        const fx = s.fx, fz = s.fz;
        p.yaw += angDiff(Math.atan2(fx - p.x, fz - p.z), p.yaw) * Math.min(1, dt * 4);
        if (vis) { ensurePhone(u).visible = true; u.arms[1].rotation.set(-1.75, 0, -0.45); u.arms[0].rotation.set(-1.7, 0, 0.45); }
        if (s.t <= 0) endLife(p);
        break;
      }
      case 'startle': {
        const k = Math.max(0, s.t - 1.6);
        if (k > 0) { p.x += s.vx * dt; p.z += s.vz * dt; const q = collide(p.x, p.z, p.r); p.x = q.x; p.z = q.z; }
        p.yaw += angDiff(Math.atan2(s.fx - p.x, s.fz - p.z), p.yaw) * Math.min(1, dt * 8);
        if (vis) { if (k > 0) { u.arms[0].rotation.set(-2.2, 0, 0.5); u.arms[1].rotation.set(-2.2, 0, -0.5); u.body.position.y = Math.sin((2.2 - s.t) / 0.6 * Math.PI) * 0.25; } else u.arms[1].rotation.set(-2.3 + Math.sin(t * 14) * 0.3, 0, -0.2); }
        if (s.t <= 0) endLife(p);
        break;
      }
      default: endLife(p);
    }
    if (p.state !== 'life') return;   // ended above: the walk resumes next frame
    if (moving) {
      p.x += Math.sin(p.yaw) * moving * dt; p.z += Math.cos(p.yaw) * moving * dt;
      const q = collide(p.x, p.z, p.r); p.x = q.x; p.z = q.z;
      p.ph += dt * moving * 4.2;
    }
    if (vis) {
      if (moving || s.act === 'goto') animBiped(p.mesh, p.ph, Math.min(1, moving / 2), G.time);
      if (s.look && s.act !== 'window' && s.act !== 'look' && s.act !== 'chat') u.head.rotation.y = s.look;
    }
    p.mesh.position.set(p.x, 0, p.z); p.mesh.rotation.y = p.yaw;
  }

  // ------------------------------------------------ once a frame, from game.js after the ped loop
  const downs = [];
  let meowN = -1;
  function update(dt) {
    T += dt;
    if (barkGap > 0) barkGap -= dt;
    // bubbles ride on heads; drop them when the owner left the scene
    for (const b of pool) {
      if (!b.owner) continue;
      const p = b.owner;
      if ((b.t -= dt) <= 0 || !p.mesh.parent || p.state === 'down') { b.hide(); continue; }
      const sit = p.sl && (p.sl.act === 'sit' || p.sl.act === 'tie');
      b.sprite.position.set(p.x, (sit ? 1.6 : 2.05) * (p.mesh.userData.scale || 1), p.z);
    }
    if (!S.on) { downs.length = 0; return; }
    // someone got knocked down near Goobles: he did it. The victim remembers, the town talks, witnesses react.
    while (downs.length) {
      const v = downs.pop(), gx = P.car ? P.car.x : P.x, gz = P.car ? P.car.z : P.z;
      const dG = Math.hypot(v.x - gx, v.z - gz);
      if (dG > 25) continue;
      const byHim = v.angered || dG < (P.car ? 7 : 3);   // his paw, his gun or his bumper; otherwise just a traffic accident
      if (byHim) { v.sl.mem = 'hit'; v.sl.seen = false; addRep(-1); }
      let n = 0;
      for (const q of PEDG.near(v.x, v.z, 16, nearBuf)) {
        if (q === v || !eligible(q) || !q.sl || (q.state !== 'walk' && q.state !== 'life' && q.state !== 'res') || n > 4) continue;
        n++;
        const r = Math.random();
        if (q.state === 'life') endLife(q, true);
        if (!byHim) { if (n < 2) { start(q, 'look', 3); bark(q, L.oops, 'shout', true); } continue; }
        if (r < 0.45) { q.state = 'flee'; q.t = 3 + Math.random() * 2; q.from = { x: v.x, z: v.z }; if (n < 3) bark(q, L.saw, 'shout', true); }
        else if (r < 0.8) { start(q, 'film', 6 + Math.random() * 5); q.sl.fx = v.x; q.sl.fz = v.z; if (n < 3) bark(q, L.film, null, true); }
        else { start(q, 'shake', 2.5); bark(q, L.saw, 'angry', true); }
      }
    }
    // meowing near people: they love it
    const M = typeof window !== 'undefined' && window.__MEOW;
    if (M && M.count !== meowN) {
      if (meowN >= 0 && !P.car) {
        let best = null, bd = 6;
        for (const q of PEDG.near(P.x, P.z, 6, nearBuf)) { if (!eligible(q) || !q.sl || q.state === 'down' || q.state === 'flee') continue; const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd) { bd = d; best = q; } }
        if (best && best.sl.mem !== 'hit') { if (bark(best, L.meow, null, Math.random() < 0.5)) addRep(0.15); }
      }
      meowN = M.count;
    }
    // reputation heals ~1 point per 2 game hours (2 real minutes) toward 0
    if (rep < 0) rep = Math.min(0, rep + dt / 120);
    if ((repSaveT += dt) > 10 && repDirty) { repSaveT = 0; repDirty = false; try { localStorage.setItem('mg-streetlife', JSON.stringify({ rep })); } catch (e) { /* storage blocked */ } }
  }
  // how many walkers the street wants right now (game.js tops up / trims to this)
  function walkerTarget() {
    if (!S.on) return 20;
    const h = G.clock;
    return h >= 22.5 || h < 5 ? 7 : h >= 20.5 || h < 6.5 ? 13 : 20;
  }
  const api = { update, pedHook, walkerTarget, get rep() { return rep; }, set rep(v) { rep = clamp(+v || 0, -10, 5); repDirty = true; }, tier, seats, shops, pool, L, CHATS,
    stats: () => { const c = {}; for (const p of peds) if (p.sl) { const k = p.state === 'life' ? p.sl.act : p.state; c[k] = (c[k] || 0) + 1; } return c; },
    force: (p, act, t = 8) => { if (!p.sl) init(p); if (p.state === 'life') endLife(p); if (act === 'sit') { const q = freeSpot(seats, p.x, p.z, 40); if (q) goTo(p, q.x + q.fx * 0.75, q.z + q.fz * 0.75, 'sit', t, q); return p.sl.act; }
      if (act === 'window') { const q = freeSpot(shops, p.x, p.z, 40); if (q) goTo(p, q.x, q.z, 'window', t, q); return p.sl.act; }
      if (act === 'chat') { startChat(p); return p.sl.act; } start(p, act, t); return act; },
    // residents.js API: do `act` for t seconds (sit: walks to `spot` or the nearest free seat first)
    act: (p, act, t, spot) => {
      if (!p.sl) init(p);
      if (p.state === 'life') endLife(p, true);
      if (act === 'sit' || act === 'window') { const q = spot || freeSpot(act === 'sit' ? seats : shops, p.x, p.z, 25); if (!q) return null; goTo(p, act === 'sit' ? q.x + q.fx * 0.75 : q.x, act === 'sit' ? q.z + q.fz * 0.75 : q.z, act, t, q); return act; }
      start(p, act, t); return act;
    },
    pairChat: (p, q) => {
      if (!p.sl) init(p); if (!q.sl) init(q);
      if (p.state === 'life') endLife(p, true); if (q.state === 'life') endLife(q, true);
      const mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
      goTo(p, mx - dx / l * 0.55, mz - dz / l * 0.55, 'chat', 0); goTo(q, mx + dx / l * 0.55, mz + dz / l * 0.55, 'chat', 0);
      p.sl.mate = q; q.sl.mate = p; p.sl.lead = true; q.sl.lead = false; p.sl.chat = q.sl.chat = pick(CHATS); p.sl.ci = q.sl.ci = 0;
    },
    release: (p) => { if (p.sl) { if (p.state === 'life') endLife(p, true); if (p.sl.bub) p.sl.bub.hide(); if (p.res && p.state === 'life') p.state = 'res'; } },
    speak: (p, text, style) => { if (!p.sl) init(p); if (p.sl.barkT > 0 && style !== 'force') return false; p.sl.barkT = 6; speak(p, text, style === 'force' ? null : style); return true; },
    seatNear: (x, z, r) => freeSpot(seats, x, z, r) };
  if (typeof window !== 'undefined') window.__LIFE = Object.assign(api, { S });
  return api;
}
