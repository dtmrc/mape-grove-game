// Hyperborea walkthrough with screenshots: the stone gate in the Hollow Woods, walk in, the land, Elder Aster, stones, back.
// node tools/qa/qa.cjs run tools/qa/scenarios/hyperborea.cjs [--time 15]
module.exports = async ({ S, check, shot, args }) => {
  await S.js(([h]) => window.QA.time(h, { freeze: true }), [args.time !== undefined ? +args.time : 15]);
  const r = await S.js(async () => {
    const QA = window.QA, a = window.__HYPERBOREA, ag = window.__AGARTHA, P = window.__G.P, o = {};
    a.reset(); await QA.exit(); ag.tp(); await QA.frames(5); ag.go();
    await QA.until(() => window.__INT.current() === 'agartha' && !window.__INT.state.fading, 300); await QA.frames(10);
    const R = window.__INT.room; P.x = R.origin.x; P.z = R.origin.z + ag.NORTH_Z + 3; P.yaw = Math.PI; await QA.frames(10);
    for (let i = 0; i < 40 && window.__INT.current() === 'agartha'; i++) { P.z -= 0.12; await QA.frames(1); }
    await QA.until(() => window.__INT.current() === 'hyperborea' && !window.__INT.state.fading, 300); await QA.frames(30);
    o.room = window.__INT.current();
    return o;
  });
  check('walking into the gate goes to Hyperborea', r.room === 'hyperborea', r);
  await S.js(async () => { await window.QA.frames(280); });
  await shot('hyperborea-arrive');
  await S.js(async () => { const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x; P.z = R.origin.z + 20; P.yaw = Math.PI; await window.QA.frames(30); });
  await shot('hyperborea-temple');
  await S.js(async () => { const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x + 2; P.z = R.origin.z + 3; P.y = 4; await window.QA.frames(30); });
  await shot('hyperborea-top');
  await S.js(async () => { const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x + 6; P.z = R.origin.z - 26; P.y = 0; P.yaw = Math.PI; await window.QA.frames(30); });
  await shot('hyperborea-sea');
  await S.js(async () => { const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x - 14; P.z = R.origin.z + 22; P.y = 0; window.__G.setCam(Math.PI * 0.8, 0.05); await window.QA.frames(30); window.__camO = [[R.origin.x - 18, 4, R.origin.z + 26], [R.origin.x + 4, 9, R.origin.z - 10]]; await window.QA.frames(5); });
  await shot('hyperborea-wide');
  await S.js(async () => { const R = window.__INT.room; window.__camO = [[R.origin.x + 20, 3, R.origin.z + 10], [R.origin.x - 30, 30, R.origin.z - 20]]; await window.QA.frames(5); });
  await shot('hyperborea-aurora');
  await S.js(async () => { window.__camO = null; await window.QA.frames(2); });
  const t = await S.js(async () => {
    const QA = window.QA, a = window.__HYPERBOREA, G = window.__G, P = G.P, R = window.__INT.room, o = {};
    P.x = R.origin.x + a.ELDER_AT.x; P.z = R.origin.z + a.ELDER_AT.z + 1.8; P.y = 0; P.yaw = Math.PI; await QA.frames(10);
    await QA.key('e'); await QA.frames(3); o.dialog = !!G.G.dialog; for (let i = 0; i < 10 && G.G.dialog; i++) await QA.key('e');
    o.met = a.SV.met; o.quest = (G.quests ? G.quests.list() : []).find((q) => q.id === 'hyperborea');
    for (const [x, z] of a.STONES) { P.x = R.origin.x + x; P.z = R.origin.z + z + 1.5; P.y = 9; await QA.frames(25); P.z -= 1.5; await QA.frames(6); }
    o.got = a.count();
    o.fps = G.renderer ? G.renderer.info.render.calls : null;
    return o;
  });
  check('Elder Aster talks and gives the quest', t.dialog && t.met, t);
  check('all seven sunstones can be walked into', t.got === 7, t);
  await S.js(async () => { const a = window.__HYPERBOREA, R = window.__INT.room, P = window.__G.P; P.x = R.origin.x + a.ELDER_AT.x + 1.2; P.z = R.origin.z + a.ELDER_AT.z + 2.4; P.yaw = Math.PI + 0.5; await window.QA.frames(30); });
  await shot('hyperborea-ommu');
  const b = await S.js(async () => {
    const QA = window.QA, a = window.__HYPERBOREA, P = window.__G.P, R = window.__INT.room, o = {};
    P.x = R.origin.x; P.z = R.origin.z + 28.5; await QA.frames(5);
    for (let i = 0; i < 40 && window.__INT.inside; i++) { P.z += 0.12; await QA.frames(1); }
    await QA.until(() => window.__INT.current() === 'agartha' && !window.__INT.state.fading, 300); await QA.frames(10);
    const R2 = window.__INT.room; o.room = window.__INT.current(); o.nearNorth = Math.hypot(P.x - R2.origin.x, P.z - R2.origin.z - window.__AGARTHA.NORTH_Z);
    return o;
  });
  check('the gate in Hyperborea leads back to Agartha by its north gate', b.room === 'agartha' && b.nearNorth < 5, b);
  const c = await S.js(async () => { await window.QA.exit(); await window.QA.frames(10); const a = window.__AGARTHA, P = window.__G.P; return { out: !window.__INT.inside, near: Math.hypot(P.x - a.spot.x, P.z - a.spot.z) }; });
  check('leaving Agartha after Hyperborea still lands by the forest gate', c.out && c.near < 4, c);
  return S.state();
};
