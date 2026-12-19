// Replayable missions, side jobs and the post-game beat for Maple Grove: Off Leash (plan M6).
// - The four story missions can be run again for half pay once G.done[id] is set (talkTo goes through jobs.talk first);
//   the Slurpee Sprint keeps a best time in G.best.kids.
// - Side jobs are extra MISSIONS entries with their own giver markers: "Fish Order" (Rosie's door), "Repo Man" (Nana,
//   after the casserole run) and "Sign Language" (the Quik Stop kids, after the race). They never stay in G.done, so
//   they can be taken again; completions count in G.jobs.
// - Passing "Final Notice": banner THE RV STAYS, an HOA truce (G.hoaTruce = G.time stamp when it ends; game.js
//   updateHeat skips spawnPatrol until then), Gary's done line changes and a FOR SALE sign goes up on his lawn.
// Own save key (best times, job counts, truce, sign). Wired by game.js: makeJobs(...), jobs.update(dt), jobs.talk(id).
// Debug: window.__G.jobs.S, .start('fish'), .run('kids', true)
import * as THREE from 'three';
import { basic, lambert, mat } from './gfx.js';
import * as HOASIGNS from './hoasigns.js';   // Sign Language: sign models, dystopian text, reachable street spots

const KEY = 'maple-grove-offleash-jobs-v1';
const STORY = ['nana', 'kids', 'ricky', 'gary'];
const SIDE = ['fish', 'repo', 'signs'];
const TRUCE = 24 * 60;   // 24 game hours in real seconds
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor((t % 1) * 10))}`;

export function makeJobs(A) {
  const { MISSIONS, INTROS, DONE_LINES, spawnCar, setCheck, objective, toast, banner, addHeat, places, cars, P, G, fishing, NPC, giverMarks, makeMarker, say, startMission, endMission, scene, T, Sfx, ahead } = A;
  const mission = () => A.mission();
  const S = { best: {}, jobs: {}, truceLeft: 0, forsale: false, pendingBanner: 0, saveT: 0, props: [], cool: {}, lastClock: G.clock };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) { S.best = s.best || {}; S.jobs = s.jobs || {}; S.truceLeft = s.truceLeft || 0; S.forsale = !!s.forsale; S.cool = s.cool || {}; } } catch (e) { /* storage blocked */ }
  G.best = S.best; G.jobs = S.jobs; G.sideDone = S.cool;
  if (S.truceLeft > 0) G.hoaTruce = G.time + S.truceLeft;
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ best: S.best, jobs: S.jobs, truceLeft: Math.max(0, (G.hoaTruce || 0) - G.time), forsale: S.forsale, cool: S.cool })); } catch (e) { /* ignore */ } };
  const near = (x, z, r) => Math.hypot(P.x - x, P.z - z) < r;

  // ---------- props: HOA lawn signs and Gary's FOR SALE sign ----------
  const post = new THREE.BoxGeometry(0.05, 0.9, 0.05), board = new THREE.PlaneGeometry(0.9, 0.55);
  const postMat = mat(0x3a3a3a), signTex = {};
  function signProp(text, bg, fg, x, z, yaw, scale = 1) {
    const k = text + bg; signTex[k] = signTex[k] || T.sign(text, bg, fg, 256, 128);
    const g = new THREE.Group();
    const p = new THREE.Mesh(post, postMat); p.position.y = 0.45 * scale; p.scale.setScalar(scale); g.add(p);
    const b = new THREE.Mesh(board, lambert({ map: signTex[k], side: THREE.DoubleSide })); b.position.y = 0.95 * scale; b.scale.setScalar(scale); g.add(b);
    g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
    return g;
  }
  let forsale = null;
  function putForSale() {
    if (forsale || !places.gary) return;
    const at = ahead(places.gary, 3.4, 4.2);
    forsale = signProp('FOR SALE', '#ffffff', '#c03030', at.x, at.z, places.gary.yaw, 1.5);
    const sub = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), basic({ map: T.sign('BY OWNER. MOTIVATED.', '#1e2a44', '#ffffff', 256, 64), side: THREE.DoubleSide })); sub.position.y = 0.95; forsale.add(sub);
  }
  if (S.forsale || G.done.gary) { S.forsale = true; putForSale(); }

  // ---------- giver markers ----------
  const dinerDoor = (places.diner && places.diner.door) || { x: 29.5, z: 13.77, yaw: Math.PI };   // interiors.js builtinEntries: Rosie's front door
  giverMarks.fish = makeMarker('mission', dinerDoor.x, dinerDoor.z - 3.1);
  { const m = ahead(places.nana, 4.0, -4.8); giverMarks.repo = makeMarker('mission', m.x, m.z); }   // on the lawn, clear of the porch windows
  { const m = ahead(places.quik, 3.0, 5.6); giverMarks.signs = makeMarker('mission', m.x, m.z); }   // forecourt corner, clear of the door and the pumps
  const available = { fish: () => true, repo: () => !!G.done.nana && !S.cool.repo, signs: () => !!G.done.kids };
  // Done for the day (diet 2026-11-28: Repo Man "finished it, but it's offered again"): a job in COOL counts as done
  // when you finish it and is offered again from the next 6 AM. While Repo Man rests, Nana's gnome is back on her lawn.
  const COOL = ['repo'], MORNING = 6;
  let gnome = null;
  function showGnome(on) {
    if (on && !gnome) {
      const at = ahead(places.nana, 3.2, -3.6), g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.22, 7), lambert({ color: 0x2f5fb3 })); body.position.y = 0.11; g.add(body);
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 5), lambert({ color: 0xf0c8a0 })); face.position.y = 0.27; g.add(face);
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 7), lambert({ color: 0xf4f4f4 })); beard.position.set(0, 0.2, 0.045); beard.rotation.x = Math.PI; g.add(beard);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 7), lambert({ color: 0xc8302c })); hat.position.y = 0.42; hat.rotation.z = 0.15; g.add(hat);
      g.name = 'nanaGnome'; g.position.set(at.x, 0, at.z); g.rotation.y = places.nana.yaw; g.scale.setScalar(1.6); scene.add(g); gnome = g;
    }
    if (gnome) gnome.visible = !!on;
  }
  showGnome(!!S.cool.repo);
  const marks = { fish: giverMarks.fish, repo: giverMarks.repo, signs: giverMarks.signs }, markYaw = { fish: 0, repo: places.nana.yaw, signs: places.quik.yaw };   // tests: where to look at each marker from

  // ---------- side jobs ----------
  const hoaCart = () => cars.find((c) => c.type === 'golfcart' && !c.dead && !c.gone && !c.repo && !c.role && c.driver === null && Math.hypot(c.x - places.hoaLot.x, c.z - places.hoaLot.z) < 14);
  // Repo Man's cart (diet 2026-11-28: "the gnome towing quest keeps resetting itself"): a golf cart has little room for
  // crashes, and every wreck sent the job back to the lot. The job's cart is tougher, fuelled, and kept out of the car
  // cleanup (c.keep) while the job runs.
  const REPO_HP = 260;
  const repoCart = () => {
    const c = hoaCart() || spawnCar('golfcart', places.hoaLot.x - 3, places.hoaLot.z, 0, { color: 0xffffff, canopy: 0x1e2a44, lightbar: true });
    c.hp = Math.max(c.hp, REPO_HP); c.maxHp = REPO_HP; c.fuel = 100; c.keep = true;
    return c;
  };
  // a lawn spot beside each Estates driveway: 3.6 m to the side of the parked-car spot and 3 m back from the street
  const hoaSign = (i, x, z, yaw) => { const g = HOASIGNS.makeSign(i, x, z, yaw); scene.add(g); return g; };
  Object.assign(MISSIONS, {
    fish: () => ({
      id: 'fish', title: 'Fish Order', reward: 90,
      start() { this.stage = ''; this.check(); },
      have() { return fishing.countFish('catfish') >= 1 || fishing.countFish('bass') >= 3; },
      check() {
        const ok = this.have(), st = ok ? 'return' : 'fish'; if (st === this.stage) return; this.stage = st;
        if (ok) { setCheck(dinerDoor.x, dinerDoor.z - 2, 3, "Rosie's Diner"); objective("Bring the fish to Rosie's Diner."); }
        else { setCheck(places.dock.x, places.dock.z, 4, 'Lake Juniper dock'); objective(`Catch 3 bass or 1 catfish for Rosie. (bass ${fishing.countFish('bass')}/3 · catfish ${fishing.countFish('catfish')}/1)`); }
      },
      update() {
        this.check(); if (this.stage !== 'fish') return;
        const b = fishing.countFish('bass'), c = fishing.countFish('catfish'); const key = b + ':' + c;
        if (key !== this.key) { this.key = key; objective(`Catch 3 bass or 1 catfish for Rosie. (bass ${b}/3 · catfish ${c}/1)`); }
      },
      done() {   // called from jobs.update when the cat stands at the diner door with the order
        if (fishing.countFish('catfish') >= 1) fishing.removeFish('catfish', 1); else fishing.removeFish('bass', 3);
        endMission(true, 'Rosie: "Catch of the day, courtesy of a cat."');
      },
    }),
    repo: () => ({
      id: 'repo', title: 'Repo Man', reward: 120,
      start() {
        this.cart = repoCart();
        this.taken = false; this.drop = { x: places.rv.x + 4, z: places.rv.z + 3 };
        setCheck(places.hoaLot.x - 3, places.hoaLot.z, 4, 'HOA patrol lot');
        objective("Take the HOA golf cart from the patrol lot in the Estates.");
      },
      update() {
        if (this.cart.gone && !this.cart.dead) this.cart = repoCart();   // cleaned up by the car culler (should not happen: keep): a fresh one at the lot
        if (this.cart.dead) { // the HOA has spares: a fresh cart turns up at the lot and you go again
          this.cart.keep = false; this.cart = repoCart();
          this.taken = false; setCheck(places.hoaLot.x - 3, places.hoaLot.z, 4, 'HOA patrol lot');
          objective('That cart is scrap. The HOA has spares: take another one from the lot.'); toast('Cart wrecked. Go grab another from the HOA lot.', 4);
        }
        if (!this.taken) {
          if (P.car === this.cart) { this.taken = true; addHeat(1, 'repossessing HOA property'); setCheck(this.drop.x, this.drop.z, 4, "Nana's RV lot"); }
          else G.check = { x: this.cart.x, z: this.cart.z, r: 1, blipOnly: true, label: 'HOA cart', col: '#ffd23f' };
          return;
        }
        if (P.car !== this.cart) objective('Get back in the HOA cart!');
        else objective("Drive the cart to Nana's RV lot. Don't get cited.");
        if (P.car === this.cart && Math.hypot(this.cart.x - this.drop.x, this.cart.z - this.drop.z) < 5 && Math.abs(this.cart.speed) < 2) {
          this.cart.repo = true; G.heat = 0;
          endMission(true, 'Nana: "Park it by the camp chairs. Gary can come ask nicely."');
        }
      },
      cleanup() { G.check = null; if (this.cart) this.cart.keep = false; },
    }),
    signs: () => ({
      id: 'signs', title: 'Sign Language', reward: 150,
      start() {
        // 2026-12-01 (diet: the old lawn spots were inside the houses): street-side spots that are always reachable, 2 at entrances
        const spots = HOASIGNS.pickSigns(6), d0 = (Math.random() * HOASIGNS.DESIGNS.length) | 0;
        this.signs = spots.map((l, k) => { const i = d0 + k; const g = hoaSign(i, l.x, l.z, l.yaw); const mk = makeMarker('mission', l.x, l.z, 0.5); mk.children[1].visible = false; return { x: l.x, z: l.z, g, mk, alive: true, i, yaw: l.yaw }; });
        this.timer = 180; this.got = 0; this.wasHit = !!P.punchHit;
        objective('Run over 6 HOA signs in the Estates. Any car will do. (0/6)');
      },
      update(dt) {
        if ((this.timer -= dt) <= 0) return endMission(false, "Time's up. The HOA re-staked every sign before dawn.");
        const live = this.signs.filter((s) => s.alive);
        let best = null, bd = 1e9; for (const s of live) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; best = s; } }
        if (best && (!G.check || G.check.x !== best.x || G.check.z !== best.z)) setCheck(best.x, best.z, 1, 'HOA sign');
        // 2026-12-02 (diet: "run them over with a vehicle instead of pawing them"): only a moving car knocks a sign down.
        // A paw just bonks off it with a hint. Knocked signs cartwheel away and are removed after a second and a half.
        for (const s of this.signs) if (s.fly) {
          const f = s.fly; f.t += dt; f.vy -= 14 * dt; s.g.position.x += f.vx * dt; s.g.position.z += f.vz * dt; s.g.position.y = Math.max(0, s.g.position.y + f.vy * dt);
          s.g.rotation.x += f.spin * dt; s.g.rotation.z += f.spin * 0.6 * dt;
          if (f.t > 1.5) { scene.remove(s.g); s.fly = null; }
        }
        const c = P.car;
        if (c && Math.abs(c.speed || 0) > 2.5) {
          const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), hl = c.spec.len / 2 + 0.35, hw = c.spec.wid / 2 + 0.35, sp = Math.abs(c.speed);
          for (const s of live) {
            const dx = s.x - c.x, dz = s.z - c.z;
            if (Math.abs(dx * fx + dz * fz) > hl || Math.abs(dx * fz - dz * fx) > hw) continue;
            s.alive = false; scene.remove(s.mk); this.got++;
            const dir = Math.sign(c.speed) || 1; s.fly = { t: 0, vx: fx * dir * sp * 0.6, vz: fz * dir * sp * 0.6, vy: 3 + sp * 0.25, spin: 6 + sp * 0.4 };
            if (Sfx.crash) Sfx.crash(Math.min(6, sp * 0.4)); else Sfx.punch(); Sfx.blip(900);
            toast(['Thunk. One sign down.', 'The sign folds like a lawn chair.', 'That one said NO WHIMSY. Bold of it.', 'Sign: flattened. Lawn: improved.', 'Crunch. Very satisfying.', 'The last sign. Freedom has a sound.'][Math.min(5, this.got - 1)], 2.5);
            if (this.got === 4) addHeat(2, 'sign vandalism');
            if (this.got >= 6) return endMission(true, 'Six signs down. The Estates look... quieter.');
            objective(`Run over the HOA signs in the Estates. (${this.got}/6)`);
          }
        }
        const hitNow = !!P.punchHit && P.punch > 0;
        if (hitNow && !this.wasHit && !c && live.some((s) => Math.hypot(s.x - P.x, s.z - P.z) < 1.8)) { Sfx.punch(); toast('Bonk. HOA signs are rated for cats. Grab a car and run it over.', 2.5); }
        this.wasHit = hitNow;
      },
      cleanup() { for (const s of this.signs) { if (s.alive || s.fly) { scene.remove(s.g); scene.remove(s.mk); } s.alive = false; s.fly = null; } G.check = null; },
    }),
  });
  Object.assign(INTROS, {
    fish: [['Rosie', 'Hon, my fish guy quit. Said a cat looked at him funny.'], ['Rosie', "Three bass or one catfish, fresh from Earl's dock. And don't you bring me a boot."]],
    repo: [['Nana', 'Sweetie, Gary towed my garden gnome. In the HOA golf cart.'], ['Nana', "That cart's parked at their little lot in the Estates. Bring it here. We'll call it... borrowing."], ['Nana', "Don't let them catch you. I can't afford another fine on my hip."]],
    signs: [['Quik Stop Kid', "Yo. The HOA put up MORE signs. 'NO WHIMSY.' 'ALL HOMES WILL BE BEIGE.' One says the street is LISTENING."], ['Quik Stop Kid', "Six of 'em, at the gates and along the Estates streets. Paw 'em? Nah, those posts are sunk in concrete. Run 'em over with a car. You got three minutes before Gary's guys re-stake."]],
  });
  Object.assign(DONE_LINES, {
    fish: [['Rosie', "Best tuna melt in town. Don't ask what the tuna is."]],
    repo: [['Nana', 'That cart makes a lovely planter.']],
    signs: [['Quik Stop Kid', 'Legendary. The Estates are sign-free. For now.']],
  });
  const REPO_AGAIN = [['Nana', 'He did it AGAIN, sweetie. Gary towed my gnome right off the lawn this morning.'], ['Nana', "Same cart, same lot. Bring it home."]];
  const REPLAY = { nana: 'Nana', kids: 'Quik Stop Kid', ricky: 'Big Ricky', gary: 'Gary' };
  const GARY_DONE = [['Gary', '...The RV stays. I have listed the house. Pine Hollow has an HOA with STANDARDS.'], ['Gary', 'Do NOT touch the FOR SALE sign.']];
  if (G.done.gary) DONE_LINES.gary = GARY_DONE;

  // ---------- story missions: wrap every factory so passes are seen, whoever started them ----------
  function wrap(m) {
    const u = m.update.bind(m);
    m.update = (dt) => { const c0 = G.cash; u(dt); if (!mission()) onEnd(m, G.cash - c0 >= m.reward); };
    return m;
  }
  for (const id of [...STORY, ...SIDE]) { const f = MISSIONS[id]; MISSIONS[id] = () => wrap(f()); }
  function onEnd(m, pass) {
    if (!pass) return;
    if (m.id === 'kids') {
      const t = Math.max(0, m.t - 3.5), b = S.best.kids;
      S.best.kids = b ? Math.min(b, t) : t; persist();
      setTimeout(() => toast(`Race time ${fmt(t)}.${!b || t < b ? ' New best!' : ` Best ${fmt(b)}.`}`, 4), 1200);
    }
    if (m.id === 'gary') {
      G.hoaTruce = G.time + TRUCE; G.heat = 0; G.seenT = 0;
      S.forsale = true; putForSale(); DONE_LINES.gary = GARY_DONE; persist();
      S.pendingBanner = 4.3;
    }
    if (SIDE.includes(m.id)) { S.jobs[m.id] = (S.jobs[m.id] || 0) + 1; if (COOL.includes(m.id)) S.cool[m.id] = true; if (m.id === 'repo') showGnome(true); persist(); }
  }

  // ---------- starting and talking ----------
  function run(id, half) { const m = MISSIONS[id](); if (half) m.reward = Math.ceil(m.reward / 2); startMission(m); return m; }
  /** talkTo(id) hook. Returns true when handled (side jobs and replays), false to let game.js do the first run. */
  function talk(id) {
    if (SIDE.includes(id)) { if (mission() || !available[id]()) return true; delete G.done[id]; say(id === 'repo' && S.jobs.repo ? REPO_AGAIN : INTROS[id], () => run(id, false)); return true; }
    if (!STORY.includes(id) || !G.done[id] || mission()) return false;
    const who = REPLAY[id], base = MISSIONS[id]().reward;
    say([...DONE_LINES[id], [who, `Run it again? (half pay: $${Math.ceil(base / 2)}${id === 'kids' && S.best.kids ? `, best ${fmt(S.best.kids)}` : ''})`]], () => run(id, true));
    return true;
  }

  function update(dt) {
    if (G.paused) return;
    const m = mission();
    for (const id of SIDE) { if (G.done[id]) delete G.done[id]; giverMarks[id].visible = !m && available[id](); }
    // a new morning: rested jobs are offered again (and Gary has towed the gnome again)
    const step = (G.clock - S.lastClock + 24) % 24, toMorning = (MORNING - S.lastClock + 24) % 24; S.lastClock = G.clock;
    if (step > 0 && step < 23 && toMorning > 0 && toMorning <= step) newDay();
    if (m && m.id === 'fish' && m.stage === 'return' && !P.car && near(dinerDoor.x, dinerDoor.z - 1.5, 3.2) && m.have()) { m.done(); onEnd(m, true); }
    if (S.pendingBanner > 0 && (S.pendingBanner -= dt) <= 0) { banner('THE RV STAYS', 'Gary resigned. The HOA patrols stand down for a day.', 5, 'pass'); Sfx.jingle(); }
    if (G.hoaTruce > G.time && (S.saveT += dt) > 10) { S.saveT = 0; persist(); }
  }

  function newDay() {
    let any = false; for (const id of COOL) if (S.cool[id]) { delete S.cool[id]; any = true; }
    if (!any) return; showGnome(false); persist();
  }

  return { S, newDay, update, talk, run, start: (id) => run(id, false), persist, marks, markYaw, truce: () => Math.max(0, (G.hoaTruce || 0) - G.time), putForSale, signProp, hoaSign, hoaSigns: HOASIGNS };
}
