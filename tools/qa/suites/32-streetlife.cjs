// Street life (src/js/streetlife.js): walkers sit on benches, chat in pairs, take calls, notice Goobles, react to
// a knockdown he caused, jump back from his car, follow the clock (fewer walkers at night), and the flag turns it off.
// Shots: qa-out/tests/streetlife-bench.png, streetlife-chat.png.
module.exports = {
  name: 'streetlife', desc: 'walkers: benches, chats, reactions to Goobles, witnesses, night thinning, flag off',
  async run({ S, check, shot }) {
    const base = await S.js(async () => {
      const QA = window.QA, L = window.__LIFE;
      QA.start(); await QA.tp('20,8'); QA.time(11, { freeze: true }); QA.step(200, { render: false });   // Main St sidewalk, mid-downtown (was the old Donut Hole)
      return { seats: L.seats.length, shops: L.shops.length, stats: L.stats(), on: L.S.on };
    });
    check('benches and store fronts registered', base.seats >= 10 && base.shops >= 10, base);
    check('walkers have a life state', Object.values(base.stats).reduce((a, b) => a + b, 0) >= 10, base.stats);

    // natural play: some walkers near Goobles are doing something other than walking
    const nat = await S.js(() => {
      const QA = window.QA, G = window.__G;
      let near = 0, busy = 0;
      for (let i = 0; i < 120; i++) { QA.step(10, { render: false }); for (const p of G.peds) if (p.sl && Math.hypot(p.x - G.P.x, p.z - G.P.z) < 50) { near++; if (p.state === 'life') busy++; } }
      return { near: near / 120, busy: busy / Math.max(1, near) };
    });
    check('walkers near Goobles stop to do things (15-80% busy)', nat.busy > 0.15 && nat.busy < 0.8, nat);

    // a bench: walk over, sit, get up again
    const sit = await S.js(async () => {
      const QA = window.QA, G = window.__G, L = window.__LIFE, seat = L.seats[0];
      await QA.tp(`${seat.x + seat.fx * 3.2 + Math.cos(seat.yaw) * 1.2},${seat.z + seat.fz * 3.2 - Math.sin(seat.yaw) * 1.2},${seat.yaw + Math.PI}`);
      const ws = G.peds.filter((p) => p.sl && p.state === 'walk');
      const p = ws[0]; p.x = seat.x + seat.fx * 2; p.z = seat.z + seat.fz * 2;
      L.force(p, 'sit', 6); const f = await QA.until(() => p.sl.act === 'sit', 200);
      QA.step(3);
      const at = Math.hypot(p.x - seat.x, p.z - seat.z), bent = !!(p.mesh.userData.slBent && p.mesh.userData.slBent[0].thigh.visible);
      window.__slSit = p;
      return { f, at, bent, cam: seat.yaw };
    });
    check('a walker walks to a bench and sits on it', sit.f >= 0 && sit.at < 0.05 && sit.bent, sit);
    await shot('streetlife-bench', { hud: false, yaw: sit.cam, pitch: 0.15 });
    const up = await S.js(async () => { const QA = window.QA, p = window.__slSit; const f = await QA.until(() => p.state === 'walk', 400); return { f, legs: p.mesh.userData.legs[0].visible }; });
    check('gets up after a while and walks on with straight legs', up.f >= 0 && up.legs, up);

    // two walkers chat: both speak
    const chat = await S.js(() => {
      const QA = window.QA, G = window.__G, L = window.__LIFE;
      const ws = G.peds.filter((p) => p.sl && p.state === 'walk' && p !== window.__slSit);
      const a = ws[0], b = ws[1];
      a.x = G.P.x + 3; a.z = G.P.z + 2; b.x = G.P.x + 5; b.z = G.P.z + 2; b.sl.next = 0; QA.step(1);
      L.force(a, 'chat');
      const lines = new Set(), speakers = new Set();
      for (let i = 0; i < 160; i++) { QA.step(2, { render: false }); for (const q of L.pool) if (q.owner) { lines.add(q.text); if (q.owner === a || q.owner === b) speakers.add(q.owner === a ? 'a' : 'b'); } if (i === 60) QA.step(1); }
      return { lines: [...lines], speakers: [...speakers] };
    });
    check('a chat: both walkers speak in bubbles', chat.lines.length >= 3 && chat.speakers.length === 2, chat);

    // Goobles knocks someone down: the victim remembers, witnesses react, the town's opinion drops
    const wit = await S.js(() => {
      const QA = window.QA, G = window.__G, L = window.__LIFE;
      L.rep = 0;
      const ws = G.peds.filter((p) => p.sl && (p.state === 'walk' || p.state === 'life')).slice(0, 4);
      ws.forEach((p, i) => { if (p.state === 'life') L.force(p, 'look', 0.01); QA.step(1); p.x = G.P.x + 1 + i * 1.5; p.z = G.P.z + 1.5; });
      const v = ws[0]; v.state = 'down'; v.t = 3; v.vx = v.vz = 0; v.spin = 0;
      QA.step(3, { render: false });
      const reacted = ws.slice(1).filter((q) => q.state === 'flee' || (q.state === 'life' && (q.sl.act === 'film' || q.sl.act === 'shake'))).length;
      return { mem: v.sl.mem, reacted, rep: L.rep };
    });
    check('a knockdown by Goobles: victim remembers, witnesses react, reputation drops', wit.mem === 'hit' && wit.reacted >= 2 && wit.rep < 0, wit);

    // his car blasts past a walker: they jump back and shout
    const miss = await S.js(async () => {
      const QA = window.QA, G = window.__G;
      await QA.tp('donut'); QA.spawnCar('sedan', { enter: true }); QA.step(5);
      const c = G.P.car, p = G.peds.find((q) => q.sl && q.state === 'walk');
      p.x = c.x + Math.cos(c.yaw) * 2.5; p.z = c.z - Math.sin(c.yaw) * 2.5; QA.step(2, { render: false }); p.state = 'walk';
      c.vx = Math.sin(c.yaw) * 15; c.vz = Math.cos(c.yaw) * 15; p.sl.think = 0;
      QA.step(1, { render: false });
      const r = { state: p.state, act: p.sl.act, bubble: p.sl.bub ? p.sl.bub.text : null };
      c.vx = c.vz = 0; QA.leaveCar(); return r;
    });
    check('near miss: the walker jumps back and shouts', miss.act === 'startle' && !!miss.bubble, miss);

    // night: the street wants fewer walkers
    const night = await S.js(() => { const QA = window.QA, L = window.__LIFE; QA.time(23.5, { freeze: true }); const n = L.walkerTarget(); QA.time(12, { freeze: true }); return { night: n, day: L.walkerTarget() }; });
    check('fewer walkers at night', night.night < night.day, night);

    // flag off: everyone back to plain walking, no bent legs left
    const off = await S.js(() => {
      const QA = window.QA, G = window.__G, L = window.__LIFE;
      L.S.on = false; QA.step(4, { render: false });
      const life = G.peds.filter((p) => p.state === 'life').length, bent = G.peds.filter((p) => p.mesh.userData.slBent && p.mesh.userData.slBent[0].thigh.visible).length;
      L.S.on = true;
      return { life, bent };
    });
    check('STREETLIFE.on = false puts everyone back to walking', off.life === 0 && off.bent === 0, off);
  },
};
