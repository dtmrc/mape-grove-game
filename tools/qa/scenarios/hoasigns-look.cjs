// Lookbook for the Sign Language HOA signs (hoasigns.js): every design in a row on an Estates lawn, then the six signs of
// one run of the job where they stand. node tools/qa/qa.cjs run tools/qa/scenarios/hoasigns-look.cjs
module.exports = async ({ S, shot }) => {
  const n = await S.js(async () => {
    const QA = window.QA, W = window.__G, H = W.jobs.hoaSigns, s = H.signSpots().find((p) => Math.abs(p.z + 54) < 1 && p.x < -70);
    await QA.time(15, { freeze: true });
    const nx = Math.sin(s.yaw), nz = Math.cos(s.yaw), tx = -nz, tz = nx;   // tx,tz along the street
    window.__line = [];
    for (let i = 0; i < H.DESIGNS.length; i++) { const k = i - (H.DESIGNS.length - 1) / 2, g = W.jobs.hoaSign(i, s.x + tx * k * 1.25, s.z + tz * k * 1.25, s.yaw); window.__line.push(g); }
    window.__look = { s, nx, nz, tx, tz };
    return H.DESIGNS.length;
  });
  const look = (d, side, pitch) => S.js(async ([d, side, pitch]) => {
    const QA = window.QA, P = window.__G.P, { s, nx, nz, tx, tz } = window.__look;
    P.x = s.x + nx * d + tx * side; P.z = s.z + nz * d + tz * side; P.vx = P.vz = 0; P.yaw = Math.atan2(-nx, -nz) + Math.PI;
    QA.cam(Math.atan2(nx, nz), pitch); await QA.frames(10);
  }, [d, side, pitch]);
  await look(4.5, -3.2, 0.05); await shot('hoasigns-row-left', { hud: false });
  await look(4.5, 3.2, 0.05); await shot('hoasigns-row-right', { hud: false });
  await look(9, 0, 0.12); await shot('hoasigns-row-wide', { hud: false });
  await S.js(() => { for (const g of window.__line) window.__G.scene.remove(g); });
  // one run of the job
  const spots = await S.js(async () => { const W = window.__G, QA = window.QA; W.G.done.kids = true; W.jobs.start('signs'); QA.step(2, { render: false }); return W.mission.signs.map((s) => [s.x, s.z, s.yaw]); });
  for (let i = 0; i < spots.length; i++) {
    await S.js(async ([x, z, yaw]) => { const QA = window.QA, P = window.__G.P, nx = Math.sin(yaw), nz = Math.cos(yaw); P.x = x + nx * 5 + nz * 1.5; P.z = z + nz * 5 - nx * 1.5; P.vx = P.vz = 0; P.yaw = Math.atan2(-nx, -nz); QA.cam(Math.atan2(nx, nz) + 0.3, 0.18); await QA.frames(10); }, spots[i]);
    await shot('hoasigns-job-' + (i + 1));
  }
};
