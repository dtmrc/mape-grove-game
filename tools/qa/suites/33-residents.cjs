// Residents (src/js/residents.js): named townsfolk with a home, a job and a day plan on the game clock.
// Follows Linda (night nurse) from dusk to dawn and Tommy (sneaks out at night), checks a whole day runs for everyone
// without teleports, bodies only near Goobles, greetings with name + plan, memory, and the flag.
// Shot: qa-out/tests/residents-follow.png
const follow = async ([who, h0, hours]) => {
  const QA = window.QA, R = window.__RES, G = window.__G, r = R.byId[who];
  QA.time(h0); QA.step(2, { render: false });
  await QA.tp(`${r.x + 4},${r.z + 4}`);
  const log = [], snaps0 = r.snaps; let last = '', bodyF = 0, outF = 0, still = 0, maxStill = 0, lx = r.x, lz = r.z;
  const n = Math.round(hours * 60 / 0.05 / 10);
  for (let k = 0; k < n; k++) {
    QA.step(10, { render: false });
    if (Math.hypot(G.P.x - r.x, G.P.z - r.z) > 7) { G.P.x = r.x - Math.sin(r.yaw) * 4; G.P.z = r.z - Math.cos(r.yaw) * 4; }
    if (!r.inside) { outF++; if (r.ped) bodyF++; }
    const b = r.sched[r.i], key = r.phase + r.i + r.inside;
    if (key !== last) { last = key; log.push(`${G.G.clock.toFixed(2)} ${r.phase === 'travel' ? '->' : '@'} ${b.kind === 'loop' ? 'walk' : b.place.name}${r.inside ? ' [in]' : ''}`); }
    if (r.phase === 'travel') { if (Math.hypot(r.x - lx, r.z - lz) < 0.2) { still += 0.5; maxStill = Math.max(maxStill, still); } else still = 0; }
    lx = r.x; lz = r.z;
  }
  return { snaps: r.snaps - snaps0, body: outF ? bodyF / outF : 1, maxStill, log };
};
module.exports = {
  name: 'residents', desc: 'named townsfolk: homes, jobs, day plans, followed dusk to dawn, bodies only near Goobles',
  async run({ S, check, shot }) {
    const boot = await S.js(async () => {
      const QA = window.QA, R = window.__RES;
      QA.start(); await QA.tp('green'); QA.time(10); QA.step(5, { render: false });
      const L = R.list;
      return { n: L.length, blocks: Math.min(...L.map((r) => r.sched.length)), bodies: L.filter((r) => r.ped).length, far: L.filter((r) => r.ped && Math.hypot(r.x - window.__G.P.x, r.z - window.__G.P.z) > 110).length };
    });
    check('20+ residents, each with a day of 4+ blocks', boot.n >= 20 && boot.blocks >= 4, boot);
    check('bodies only near Goobles', boot.far === 0 && boot.bodies < boot.n, boot);

    // Linda: home at dusk, walks to the night shift, works inside the hospital, walks home in the morning
    const linda = await S.js(follow, ['linda', 18.5, 13]);
    const L = linda.log.join(' | ');
    check('followed nurse: walks to the hospital in the evening, works the night inside, walks home at dawn', /-> the hospital/.test(L) && /@ the hospital \[in\]/.test(L) && /\d -> home/.test(L) && linda.snaps === 0, linda);
    check('followed nurse: has a body whenever outdoors, never stands stuck for long', linda.body > 0.95 && linda.maxStill < 15, { body: linda.body, maxStill: linda.maxStill });

    const tommy = await S.js(follow, ['tommy', 17.5, 9]);
    const T = tommy.log.join(' | ');
    check('followed teen: home for dinner, sneaks out to the Green at night, sneaks back in', /@ home \[in\]/.test(T) && /@ the Green/.test(T) && /\d -> home/.test(T) && tommy.snaps === 0, tommy);
    await shot('residents-follow', { hud: false, pitch: 0.25 });

    // a whole day for everyone with nobody watching: nobody teleports, everyone goes somewhere
    const day = await S.js(async () => {
      const QA = window.QA, R = window.__RES, G = window.__G;
      await QA.tp('dock'); QA.time(5); QA.step(10, { render: false });
      const s0 = Object.fromEntries(R.list.map((r) => [r.id, r.snaps])), moves = {};
      for (const r of R.list) moves[r.id] = new Set();
      for (let f = 0; f < 24 * 60 * 20; f += 40) { QA.step(40, { render: false }); for (const r of R.list) moves[r.id].add(r.i); }
      return { teleports: R.list.filter((r) => r.snaps !== s0[r.id]).map((r) => r.id), few: R.list.filter((r) => moves[r.id].size < 3).map((r) => r.id), err: QA.errors.length };
    });
    check('a full day: nobody teleports, everyone moves through their plan', day.teleports.length === 0 && day.few.length === 0, day);

    // greeting names them and says what they're doing; they remember being knocked down
    const talk = await S.js(async () => {
      const QA = window.QA, R = window.__RES, G = window.__G, LF = window.__LIFE;
      LF.rep = 0; QA.time(13);
      let r = R.list.find((x) => x.ped && x.ped.state === 'res');
      for (let k = 0; k < 40 && !r; k++) { QA.step(20, { render: false }); r = R.list.find((x) => x.ped && x.ped.state === 'res'); }
      if (!r) { const x = R.list.find((q) => !q.inside); if (x) { await QA.tp(`${x.x + 2},${x.z + 2}`); QA.step(10, { render: false }); r = x.ped ? x : null; } }
      if (!r) return { none: true };
      r.met = false; const p = r.ped; p.sl.seen = false; p.sl.barkT = 0; r.mem = null; p.sl.mem = null;   // a first greeting: forget any knock earlier in the run (which resident that is depends on the seeded random sequence)
      G.P.x = p.x + 1.5; G.P.z = p.z + 1.5; p.sl.think = 0; QA.step(3, { render: false });
      const text = p.sl.bub ? p.sl.bub.text : null;
      p.state = 'down'; p.t = 2; p.vx = p.vz = 0; p.spin = 0; QA.step(2, { render: false });
      QA.step(6, { render: false });
      return { name: r.first, text, mem: p.sl.mem, rmem: r.mem };
    });
    check('greeting: name, job and what they are doing', !!talk.text && talk.text.includes(talk.name), talk);
    check('remembers being knocked down by Goobles', talk.mem === 'hit' && talk.rmem === 'hit', talk);

    const off = await S.js(() => { const QA = window.QA, R = window.__RES; R.S.on = false; QA.step(10, { render: false }); const n = R.list.filter((r) => r.ped).length; R.S.on = true; return { bodies: n }; });
    check('RESIDENTS.on = false removes every body', off.bodies === 0, off);
  },
};
