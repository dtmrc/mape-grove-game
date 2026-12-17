// Town ambient music (src/js/music.js): day piece by day, night piece by night, silent indoors / away from town,
// out of the way of the car radio, Music setting off.
module.exports = {
  name: 'music', desc: 'town day/night music: piece by clock, fades away from town and indoors, ducks under radio',
  async run({ S, check }) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const st = () => S.js(() => { const M = window.__MUSIC; return { piece: M.piece, why: M.why, level: M.level, w: M.weights, played: M.engine && M.engine.played, ctx: M.engine && M.engine.vol.context.state, eng: M.engine && M.engine.state() }; });
    await S.js(async () => {
      const QA = window.QA; window.__RADIO.unlock();
      if (window.__G.P.car) await QA.leaveCar();
      await QA.tp('green', { settle: 2, render: false });
      QA.time(12, { freeze: true }); QA.step(4, { render: false });
      const c = window.__MUSIC.engine && window.__MUSIC.engine.vol.context; if (c && c.state !== 'running') { try { await c.resume(); } catch (e) { /* autoplay */ } }
    });
    const d0 = await st();
    check('the day piece plays in town at noon', d0.piece === 'day' && d0.why === 'town' && d0.level > 0.3, d0);
    for (let i = 0; i < 6; i++) { await wait(150); await S.js(() => window.QA.step(1, { render: false })); }
    const d1 = await st();
    check('day notes get scheduled', d1.ctx !== 'running' || (d1.played > (d0.played || 0) && d1.eng.day.on), { d0: d0.played, d1 });
    const n = await S.js(async () => { window.QA.time(23, { freeze: true }); window.QA.step(4, { render: false }); const M = window.__MUSIC; return { piece: M.piece, w: M.weights }; });
    check('the night piece takes over at 11 PM', n.piece === 'night' && n.w.day === 0 && n.w.night === 1, n);
    const far = await S.js(async () => { const QA = window.QA, P = window.__G.P; QA.time(12, { freeze: true }); P.x = 290; P.z = 290; QA.step(2, { render: false }); return { why: window.__MUSIC.why, level: window.__MUSIC.level }; });
    check('silent out in the countryside', far.level === 0 && far.why === 'edge', far);
    const rooms = await S.js(async () => { await window.__INT.ready; return window.QA.rooms(); });
    const inside = await S.js(async ([id]) => { const QA = window.QA; await QA.tp('green', { settle: 2, render: false }); await QA.enter(id); QA.step(2, { render: false }); const r = { why: window.__MUSIC.why, level: window.__MUSIC.level, room: id }; await QA.exit(); return r; }, [rooms[0]]);
    check('silent indoors', inside.level === 0 && inside.why === 'inside', inside);
    const car = await S.js(async () => {
      const QA = window.QA, R = window.__RADIO; await QA.tp('green', { settle: 2, render: false });
      await QA.spawnCar('sedan', { enter: true, yaw: Math.PI / 2 }); QA.step(2, { render: false });
      const on = { why: window.__MUSIC.why, level: window.__MUSIC.level, station: R.station };
      R.power(false); QA.step(2, { render: false });
      const off = { why: window.__MUSIC.why, level: window.__MUSIC.level };
      R.power(true); await QA.leaveCar(); QA.step(2, { render: false });
      return { on, off };
    });
    const radioPlays = car.on.station && car.on.station !== 'off';
    check('music steps aside while the car radio plays', !radioPlays || (car.on.level === 0 && car.on.why === 'radio'), car);
    check('music comes back (a bit lower) in a car with the radio off', car.off.level > 0 && car.off.level < 0.75, car);
    const set = await S.js(async () => {
      const k = 'maple-grove-offleash-settings', s0 = localStorage.getItem(k), s = JSON.parse(s0 || '{}'); s.music = false; localStorage.setItem(k, JSON.stringify(s));
      window.QA.step(70, { render: false }); const r = { why: window.__MUSIC.why, level: window.__MUSIC.level };
      if (s0) localStorage.setItem(k, s0); else localStorage.removeItem(k); window.QA.step(70, { render: false }); return r;
    });
    check('the Music setting turns it off', set.level === 0 && set.why === 'off', set);
  },
};
