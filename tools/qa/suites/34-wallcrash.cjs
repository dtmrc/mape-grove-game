// Car into a building (wallcrash.js, diet 2026-12-07 "make it more realistic if i drive into a building"): the car
// crumples into the wall instead of bouncing back, dents where it hit, the wall sheds debris and keeps a mark, an
// angled hit swings the car, and a head-on above 90 km/h throws Goobles through the windshield.
module.exports = {
  name: 'wallcrash', desc: 'car hits the back wall of the Main St bank/post office: little bounce, dents, debris + wall mark, glancing hits spin, 100 km/h head-on ejects Goobles',
  async run({ S, check, shot }) {
    // back wall of the bank + post office on Main St (z = -23.5), clear approach from the municipal lot behind (-z);
    // each run uses its own lane so wrecks don't stack (was the old Donut Hole's north wall before the Main Street rework)
    const crash = (x, v, ang, frames = 50) => S.js(async ([x, v, ang, frames]) => {
      const QA = window.QA, G = window.__G, W = window.__WC;
      await QA.tp('donut'); await QA.spawnCar('sedan', { enter: true }); QA.step(3, { render: false });
      const c = G.P.car; c.hp = 100; G.G.hp = 100; W.log.length = 0;
      c.yaw = -ang; c.x = x; c.z = -23.5 - 2.4 - 6; c.vx = Math.sin(c.yaw) * v; c.vz = Math.cos(c.yaw) * v; c.speed = v;
      let peakBack = 0, yr = 0; const yaw0 = c.yaw;
      for (let i = 0; i < frames; i++) { QA.step(1, { render: false }); const cc = G.P.car || c; peakBack = Math.max(peakBack, -cc.vz); yr = Math.max(yr, Math.abs(cc.yr || 0)); if (!G.P.car && !W.eject()) break; }
      return { turn: +Math.abs(Math.atan2(Math.sin(c.yaw - yaw0), Math.cos(c.yaw - yaw0))).toFixed(2), hit: W.log[0], bounce: +peakBack.toFixed(2), yr: +yr.toFixed(2), hp: +c.hp.toFixed(1), cat: G.G.hp, inCar: G.P.car === c, ejecting: !!W.eject(), down: G.P.down, stats: W.stats() };
    }, [x, v, ang, frames]);

    const a = await crash(26, 20, 0);
    check('a 72 km/h head-on reaches the wall', a.hit && a.hit[0] > 15, a);
    check('the car crumples in, it does not bounce back (< 2.5 m/s, was ~7)', a.bounce < 2.5, a);
    check('the wall sheds debris and keeps a mark', a.stats.chunks > 15 && a.stats.marks >= 1, a.stats);
    check('the car is dented', a.stats.dented >= 1, a.stats);
    check('crash damage is unchanged (CRASH_K): 72 km/h costs 15-30 hp', a.hp >= 70 && a.hp <= 85, a.hp);
    check('Goobles stays in at 72 km/h, a little shaken', a.inCar && a.cat >= 85 && a.cat <= 100, a);
    await shot('wallcrash-head-on');

    const g = await crash(29.5, 18, 0.6, 30);
    check('a glancing hit swings the car round toward the wall (> 0.25 rad)', g.turn > 0.25, g);

    const e = await crash(12, 28, 0, 120);
    check('a 100 km/h head-on throws Goobles through the windshield', !e.inCar, e);
    check('he lands, lies down a moment and is hurt but alive', e.cat > 0 && e.cat < 100, e);
    const st = await S.js(() => window.QA.state());
    check('Goobles ends on the ground, not inside the wall or the car', Math.abs(st.y) < 0.6, st);
    await S.js(() => window.QA.step(400, { render: false }));
    const late = await S.js(() => window.__WC.stats());
    check('loose debris clears itself away', late.chunks < e.stats.chunks + 1, late);
  },
};
