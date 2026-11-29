// Agartha walkthrough with screenshots: the stone gate in the Hollow Woods, walk in, the land, Elder Ommu, stones, back.
// node tools/qa/qa.cjs run tools/qa/scenarios/agartha.cjs [--time 15]
module.exports = async ({ S, check, shot, args }) => {
  await S.js(([h]) => window.QA.time(h, { freeze: true }), [args.time !== undefined ? +args.time : 15]);
  const A = () => window.__AGARTHA;
  await S.js(async () => { const a = window.__AGARTHA; a.reset(); await window.QA.exit(); a.tp(); await window.QA.frames(20); });
  await shot('agartha-gate-woods');
  await S.js(async () => { const a = window.__AGARTHA, P = window.__G.P, s = a.spot; P.x = s.x + 16; P.z = s.z + 3; P.yaw = -Math.PI / 2; window.__G.setCam && 0; await window.QA.frames(30); });
  await shot('agartha-gate-approach');
  const r = await S.js(async () => {
    const QA = window.QA, a = window.__AGARTHA, P = window.__G.P, s = a.spot, o = {};
    P.x = s.x + 2.2; P.z = s.z; P.yaw = -Math.PI / 2; await QA.frames(5);
    for (let i = 0; i < 40 && !window.__INT.inside; i++) { P.x -= 0.12; await QA.frames(1); }
    await QA.until(() => window.__INT.inside && !window.__INT.state.fading, 300); await QA.frames(30);
    o.room = window.__INT.current();
    return o;
  });
  check('walking into the gate goes to Agartha', r.room === 'agartha', r);
  await shot('agartha-arrive');
  await S.js(async () => { const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x; P.z = R.origin.z + 20; P.yaw = Math.PI; await window.QA.frames(30); });
  await shot('agartha-temple');
  await S.js(async () => { const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x + 2; P.z = R.origin.z - 1; P.y = 3; await window.QA.frames(30); });
  await shot('agartha-top');
  await S.js(async () => { const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x + 30; P.z = R.origin.z - 10; P.y = 6; P.yaw = -Math.PI / 2; await window.QA.frames(30); });
  await shot('agartha-rim');
  const t = await S.js(async () => {
    const QA = window.QA, a = window.__AGARTHA, G = window.__G, P = G.P, R = window.__INT.room, o = {};
    P.x = R.origin.x + a.OMMU_AT.x; P.z = R.origin.z + a.OMMU_AT.z + 1.8; P.y = 0; P.yaw = Math.PI; await QA.frames(10);
    await QA.key('e'); await QA.frames(3); o.dialog = !!G.G.dialog; for (let i = 0; i < 10 && G.G.dialog; i++) await QA.key('e');
    o.met = a.SV.met; o.quest = (G.quests ? G.quests.list() : []).find((q) => q.id === 'agartha');
    for (const [x, z] of a.STONES) { P.x = R.origin.x + x; P.z = R.origin.z + z + 1.5; P.y = 9; await QA.frames(25); P.z -= 1.5; await QA.frames(6); }
    o.got = a.count();
    o.fps = G.renderer ? G.renderer.info.render.calls : null;
    return o;
  });
  check('Elder Ommu talks and gives the quest', t.dialog && t.met, t);
  check('all seven Vril stones can be walked into', t.got === 7, t);
  await S.js(async () => { const a = window.__AGARTHA, R = window.__INT.room, P = window.__G.P; P.x = R.origin.x + a.OMMU_AT.x + 1.2; P.z = R.origin.z + a.OMMU_AT.z + 2.4; P.yaw = Math.PI + 0.5; await window.QA.frames(30); });
  await shot('agartha-ommu');
  const b = await S.js(async () => {
    const QA = window.QA, a = window.__AGARTHA, P = window.__G.P, R = window.__INT.room, o = {};
    P.x = R.origin.x; P.z = R.origin.z + 28.5; await QA.frames(5);
    for (let i = 0; i < 40 && window.__INT.inside; i++) { P.z += 0.12; await QA.frames(1); }
    await QA.until(() => !window.__INT.inside && !window.__INT.state.fading, 300); await QA.frames(10);
    o.out = !window.__INT.inside; o.near = Math.hypot(P.x - a.spot.x, P.z - a.spot.z); o.fl = window.__G.P.fl;
    return o;
  });
  check('the gate in Agartha leads back to the woods', b.out && b.near < 4, b);
  return S.state();
};
