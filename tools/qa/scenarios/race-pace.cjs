// Slurpee Sprint pace check: how long the Quik Stop kids take, and how long a simple autopilot in the player's
// hatch (real player physics, keyboard input) takes on the same checkpoints. node tools/qa/qa.cjs run tools/qa/scenarios/race-pace.cjs
module.exports = async ({ S, log, args }) => {
  const runs = +(args.runs || 3);
  for (let i = 0; i < runs; i++) {
    const r = await S.js(async (seed) => {
      const QA = window.QA, W = window.__G, { G, P, jobs } = W;
      await QA.tp('quik', { settle: 1, render: false }); P.lock = 0;
      G.done.kids = false; jobs.start('kids'); QA.step(1, { render: false });
      const m = W.mission; const t0 = { t: 0 }; const fin = {}; let me = null, maxSp = 0, dSum = 0; const [VC, VK, DEC, TR] = seed; const trace = [];
      const keys = new Set(); const set = (k, on) => { if (on && !keys.has(k)) { QA.down(k); keys.add(k); } else if (!on && keys.has(k)) { QA.up(k); keys.delete(k); } };
      for (let f = 0; f < 20 * 240; f++) {
        if (!W.mission) break;
        m.car.hp = Math.max(m.car.hp, 50); // pace only: car damage is a separate issue
        if (m.count <= 0) {
          t0.t += 0.05;
          const c = P.car, cp = m.cps[m.cp];
          if (c && cp) {
            let d = Math.atan2(cp.x - c.x, cp.z - c.z) - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
            set('a', d > 0.05); set('d', d < -0.05);
            const sp = Math.abs(c.speed), nx = m.cps[m.cp + 1], dist = Math.hypot(cp.x - c.x, cp.z - c.z);
            let turn = 0; if (nx) { turn = Math.atan2(nx.x - cp.x, nx.z - cp.z) - Math.atan2(cp.x - c.x, cp.z - c.z); turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))); }
            const vc = VC + VK * (1 - turn / Math.PI) ** 2, allow = Math.sqrt(vc * vc + 2 * DEC * Math.max(0, dist - 6));
            const brake = sp > allow + 1 || (Math.abs(d) > 0.9 && sp > 9);
            set('w', !brake && sp < allow); set('s', brake);
            maxSp = Math.max(maxSp, sp); dSum += sp * 0.05;
            if (TR && f % 20 === 0) trace.push([+t0.t.toFixed(0), +sp.toFixed(0), ...m.rivals.map((r) => [+r.speed.toFixed(0), Math.round((r.prog || 0) - (m.myProg || 0)), r.cp])]);
          }
          m.rivals.forEach((rv, k) => { if (rv.done && fin[k] === undefined) fin[k] = +t0.t.toFixed(1); });
        }
        QA.step(1, { render: false });
        if (!W.mission) { me = +t0.t.toFixed(1); break; }
      }
      for (const k of [...keys]) QA.up(k);
      const res = { trace: TR ? trace : undefined, me, maxSp: +maxSp.toFixed(1), avg: me ? +(dSum / me).toFixed(1) : 0, fin, ended: G.objRaw, rivals: m.rivals.map((r) => ({ type: r.type, skill: +r.skill.toFixed(2), cp: r.cp, hp: Math.round(r.hp) })), carHp: Math.round(m.car.hp), cps: m.cps.length };
      if (W.mission) W.busted();
      return res;
    }, (args.bot || '8,18,7').split(',').map(Number));
    log(JSON.stringify(r));
  }
};
