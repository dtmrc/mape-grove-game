// Sign Language (jobs.js + hoasigns.js), diet 2026-12-01: the HOA signs used to land inside the Estates houses. Every sign
// spot must be walkable from its street, the mission puts two at entrances, and (2026-12-02) running all six over with a
// car finishes it; a paw does nothing.
module.exports = {
  name: 'hoasigns', desc: 'Sign Language: every HOA sign spot is reachable from the street, 2 at entrances, a paw only bonks, running over 6 with a car completes the job',
  async run({ S, check, shot }) {
    const a = await S.js(async () => {
      const QA = window.QA, W = window.__G, { P, G, jobs } = W, H = jobs.hoaSigns;
      const spots = H.signSpots(), bad = [];
      // walk a straight line from the street (2 m past the kerb toward the road centre) to the stand point and on to
      // pawing range: nothing solid may push Goobles off it
      await QA.tp('rv', { settle: 1, render: false });
      for (const s of spots) {
        const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw), x0 = s.x + nx * 6, z0 = s.z + nz * 6;
        let ok = true;
        for (let k = 0; k <= 20; k++) {
          const t = k / 20, x = x0 + (s.x + nx * 0.9 - x0) * t, z = z0 + (s.z + nz * 0.9 - z0) * t;
          const q = H.collideAt(x, z, 0.35); if (q.hit && Math.hypot(q.x - x, q.z - z) > 0.05) { ok = false; break; }
        }
        if (!ok) bad.push([s.x, s.z]);
      }
      // the job itself
      G.done.kids = true; await QA.tp('rv', { settle: 1, render: false }); P.lock = 0;
      jobs.start('signs'); QA.step(2, { render: false });
      const m = W.mission, picked = m.signs.map((s) => ({ x: s.x, z: s.z, yaw: s.yaw, entrance: spots.find((p) => p.x === s.x && p.z === s.z)?.entrance }));
      const minGap = Math.min(...picked.flatMap((p, i) => picked.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.z - q.z))));
      // a paw only bonks; a car driven into a sign knocks it down
      { const s = m.signs[0], nx = Math.sin(s.yaw), nz = Math.cos(s.yaw); P.x = s.x + nx * 1.2; P.z = s.z + nz * 1.2; P.yaw = Math.atan2(-nx, -nz); QA.step(3, { render: false }); QA.key('j', 2); QA.step(10, { render: false }); }
      const pawGot = m.got;
      await QA.spawnCar('sedan', { enter: true }); const car = P.car;
      const runs = [];
      for (const s of m.signs.slice()) {
        if (W.mission !== m) break;
        const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw);   // from the sign toward the street
        const before = m.got;
        for (let tries = 0; tries < 3 && m.got === before && W.mission === m; tries++) {   // traffic can cut in front: try again
          car.x = s.x + nx * 9; car.z = s.z + nz * 9; car.yaw = Math.atan2(-nx, -nz); car.vx = car.vz = car.speed = 0; car.hp = 100;
          QA.step(2, { render: false }); await QA.hold(['w'], 50, { render: false });
        }
        runs.push({ got: m.got > before || W.mission !== m, speed: +Math.abs(car.speed).toFixed(1), at: [+car.x.toFixed(1), +car.z.toFixed(1)], sign: [s.x, s.z], other: W.cars.filter((o) => o !== car).map((o) => [o.type, +Math.hypot(o.x - car.x, o.z - car.z).toFixed(1)]).filter((o) => o[1] < 8), peds: W.peds.filter((o) => Math.hypot(o.x - car.x, o.z - car.z) < 5).length, hc: (() => { const q = H.collideAt(car.x, car.z, 2.5); return q.hit ? JSON.stringify(q.hc).slice(0, 120) : null; })() });
      }
      return { n: spots.length, nEnt: spots.filter((s) => s.entrance).length, bad, picked, minGap, pawGot, runs, done: W.mission !== m, jobs: (jobs.S.jobs || {}).signs };
    });
    check('enough street spots (>= 30)', a.n >= 30 && a.nEnt >= 4, { n: a.n, entrance: a.nEnt });
    check('every spot walkable from the street', a.bad.length === 0, a.bad);
    check('2 signs at entrances, 6 spread out', a.picked.length === 6 && a.picked.filter((p) => p.entrance).length === 2 && a.minGap >= 16, a.picked);
    check('a paw does not knock a sign down', a.pawGot === 0, a.pawGot);
    check('driving from the street into each sign knocks it down', a.runs.length === 6 && a.runs.every((p) => p.got), a.runs.filter((p) => !p.got).concat([a.runs.length]));
    check('running over all six completes Sign Language', a.done && a.jobs >= 1, { done: a.done, jobs: a.jobs });
  },
};
