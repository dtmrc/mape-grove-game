// Sign Language (jobs.js + hoasigns.js), diet 2026-12-01: the HOA signs used to land inside the Estates houses. Every sign
// spot must be walkable from its street, the mission puts two at entrances, and pawing all six finishes it.
module.exports = {
  name: 'hoasigns', desc: 'Sign Language: every HOA sign spot is reachable from the street, 2 at entrances, pawing 6 completes the job',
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
      const paws = [];
      for (const s of m.signs.slice()) {
        const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw);
        P.x = s.x + nx * 1.2; P.z = s.z + nz * 1.2; P.yaw = Math.atan2(-nx, -nz); QA.step(3, { render: false });
        const before = m.got; P.yaw = Math.atan2(s.x - P.x, s.z - P.z); QA.key('j', 2); QA.step(10, { render: false });
        paws.push({ got: m.got > before || W.mission !== m, at: [+P.x.toFixed(1), +P.z.toFixed(1)], d: +Math.hypot(P.x - s.x, P.z - s.z).toFixed(2) });
        if (W.mission !== m) break;
      }
      return { n: spots.length, nEnt: spots.filter((s) => s.entrance).length, bad, picked, minGap, paws, done: W.mission !== m, jobs: (jobs.S.jobs || {}).signs };
    });
    check('enough street spots (>= 30)', a.n >= 30 && a.nEnt >= 4, { n: a.n, entrance: a.nEnt });
    check('every spot walkable from the street', a.bad.length === 0, a.bad);
    check('2 signs at entrances, 6 spread out', a.picked.length === 6 && a.picked.filter((p) => p.entrance).length === 2 && a.minGap >= 16, a.picked);
    check('each sign paws down from the sidewalk', a.paws.length === 6 && a.paws.every((p) => p.got), a.paws);
    check('pawing all six completes Sign Language', a.done && a.jobs >= 1, { done: a.done, jobs: a.jobs });
  },
};
