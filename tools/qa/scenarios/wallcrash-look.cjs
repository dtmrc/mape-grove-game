// Lookbook for wallcrash.js: a sedan into the Donut Hole's north wall at 20 m/s (debris in the air, then the settled mess, the wall
// mark and the dented nose), then a 28 m/s head-on that throws Goobles through the windshield.
// node tools/qa/qa.cjs run tools/qa/scenarios/wallcrash-look.cjs
module.exports = async ({ S, shot }) => {
  const crash = (x, v, frames) => S.js(async ([x, v, frames]) => {
    const QA = window.QA, G = window.__G;
    await QA.time(15, { freeze: true });
    await QA.tp('donut'); QA.spawnCar('sedan', { enter: true }); QA.step(3, { render: false });
    const c = G.P.car; c.x = x; c.z = 21.5 + 2.4 + v * frames * 0.05 - 1.2; c.yaw = Math.PI; c.vx = 0; c.vz = -v; c.speed = v;
    QA.down('w'); QA.step(frames, { render: false }); QA.up('w');
    return window.__WC.stats();
  }, [x, v, frames]);
  const cam = (yaw, pitch, n = 1) => S.js(async ([yaw, pitch, n]) => { window.QA.cam(yaw, pitch); await window.QA.frames(n); }, [yaw, pitch, n]);
  console.log(await crash(-46, 20, 14)); await cam(-1.2, 0.12); await shot('wallcrash-impact', { hud: false });
  await S.js(() => window.QA.step(60, { render: false })); await cam(-1.0, 0.18); await shot('wallcrash-after', { hud: false });
  await S.js(() => { const QA = window.QA; QA.leaveCar(); QA.step(30, { render: false }); }); await cam(-0.7, 0.15); await shot('wallcrash-dent', { hud: false });
  console.log(await crash(-41, 28, 9)); await cam(-1.3, 0.15); await shot('wallcrash-eject', { hud: false });
  console.log(await S.js(() => ({ ej: !!window.__WC.eject(), inCar: !!window.__G.P.car, y: window.__G.P.y })));
  await S.js(() => window.QA.step(40, { render: false })); await cam(-1.0, 0.3); await shot('wallcrash-eject-after', { hud: false });
  console.log(await S.js(() => ({ ej: !!window.__WC.eject(), down: window.__G.P.down, x: window.__G.P.x, z: window.__G.P.z, car: window.__G.cars.filter((c) => Math.abs(c.x + 41) < 1).map((c) => [c.x, c.z]) })));
  // the crumpled nose up close: a 20 m/s-sized dent on a parked car in the open, from the side, before and after
  await S.js(async () => {
    const QA = window.QA, G = window.__G;
    await QA.tp('green'); await QA.spawnCar('sedan', { enter: true }); QA.step(10, { render: false });
    const c = window.__nose = G.P.car, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), L = c.spec.len / 2;
    c.mesh.userData.paint.color.set(0xd8d0c0);
    QA.leaveCar(); QA.step(30, { render: false });
    const P = G.P; P.x = c.x + fx * (L + 0.6) + fz * 2.4; P.z = c.z + fz * (L + 0.6) - fx * 2.4; P.vx = P.vz = 0;
    QA.cam(Math.atan2(fz, -fx) + 0.35, 0.22); await QA.frames(6);
  });
  await shot('wallcrash-nose-before', { hud: false });
  await S.js(async () => { const c = window.__nose, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), L = c.spec.len / 2; window.__WC.dent(c, c.x + fx * L, c.z + fz * L, -fx, -fz, 0.45); await window.QA.frames(2); });
  await shot('wallcrash-nose', { hud: false });
};
