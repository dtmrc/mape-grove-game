// Lookbook for frozen Agartha: screenshots of the hub (before / after the thaw), a Vril Rush, the Rime Wyrm, the
// Maelstrom and the Crystal City. node tools/qa/qa.cjs run tools/qa/scenarios/agartha-look.cjs [--only hub|deep|city]
module.exports = async ({ S, shot, args }) => {
  const only = args.only || '';
  const at = (x, z, yaw, y, pitch) => S.js(async ([x, z, yaw, y, pitch]) => {
    const R = window.__INT.room, P = window.__G.P, a = window.__AGARTHA; a.K.vx = a.K.vz = 0;
    P.x = R.origin.x + x; P.z = R.origin.z + z; P.y = y === null ? a.ROOMS[window.__INT.current()].floor(x, z, 99) : y; P.vx = P.vz = 0; P.yaw = yaw + Math.PI;
    window.QA.cam(yaw, pitch); await window.QA.frames(12);
  }, [x, z, yaw, y === undefined ? null : y, pitch === undefined ? 0.22 : pitch]);
  const enter = (id, st) => S.js(async ([id, st]) => { const QA = window.QA, a = window.__AGARTHA; a.reset(); a.stage(st); await QA.exit(); await QA.enter(id); await QA.frames(30); }, [id, st]);
  if (!only || only === 'hub') {
    await enter('agartha', 1);
    await at(0, 27, 0); await shot('ag2-arrive', { hud: false });
    await at(-8, 24, -0.5, undefined, 0.1); await shot('ag2-sea-waterfall', { hud: false });
    await at(34, 22, 1.0, undefined, 0.3); await shot('ag2-from-rim', { hud: false });
    await at(-20, 6, 1.4); await shot('ag2-eye', { hud: false });
    await at(0, 13, 0, undefined, 0.05); await shot('ag2-temple', { hud: false });
    await at(-22, -24, 0.7, undefined, 0.05); await shot('ag2-waterfall', { hud: false });
    await S.js(async () => { const a = window.__AGARTHA; a.rushStart(); await window.QA.frames(70); });
    await at(20, 14, -2.2, undefined, 0.3); await shot('ag2-rush');
    await S.js(async () => { const a = window.__AGARTHA, QA = window.QA; a.reset(); a.stage(4); a.bossStart(); await QA.frames(150); });
    await S.js(async () => { const a = window.__AGARTHA, R = window.__INT.room, P = window.__G.P; const p = a.wpos(a.B.s - 14, {}); P.x = R.origin.x + p.x * 0.72; P.z = R.origin.z + p.z * 0.72; P.y = 0; a.K.vx = a.K.vz = 0; a.B.inv = 99; window.QA.cam(Math.atan2(-p.x, -p.z), 0.25); await window.QA.frames(6); });
    await shot('ag2-wyrm');
    await S.js(async () => { const a = window.__AGARTHA; a.reset(); a.stage(6); await window.QA.frames(140); });
    await at(0, 27, 0); await shot('ag2-thawed', { hud: false });
    await at(30, -18, 2.2, undefined, 0.02); await shot('ag2-thawed-sky', { hud: false });
  }
  if (!only || only === 'deep') {
    await enter('agartha-deep', 2);
    await shot('ag2-deep-start', { hud: false });
    await S.js(async () => { const QA = window.QA; QA.down('w'); await QA.frames(140); QA.up('w'); });
    await shot('ag2-deep-slide');
    await S.js(async () => { await window.QA.frames(260); });
    await shot('ag2-deep-slide2');
    await at(9, 3, 1.3, 0, 0.0); await shot('ag2-deep-heart', { hud: false });
  }
  if (!only || only === 'city') {
    await enter('agartha-city', 3);
    await at(0, 38, 0, 0, 0.05); await shot('ag2-city-arrive', { hud: false });
    await at(0, 14, 0, 0, 0.3); await shot('ag2-city-court', { hud: false });
    await S.js(async () => { const a = window.__AGARTHA; for (const m of [0, 1, 2, 3, 4]) a.turnMirror(m); await window.QA.frames(80); });
    await at(0, 14, 0, 0, 0.3); await shot('ag2-city-awake', { hud: false });
    await at(-6, 30, -0.2, 0, 0.0); await shot('ag2-city-avenue', { hud: false });
  }
  if (only === 'phone') {   // phone-sized views with the touch layout (Pixel 9: 915 x 412 landscape, 412 x 915 portrait)
    const vp0 = S.page.viewportSize();
    for (const [w, h, tag] of [[915, 412, 'land'], [412, 915, 'port']]) {
      await S.page.setViewportSize({ width: w, height: h });
      await S.js(() => { document.body.classList.add('touch'); document.body.classList.remove('titled', 'menu'); window.dispatchEvent(new Event('resize')); });
      await enter('agartha', 1);
      await at(0, 27, 0); await shot('ag2-phone-' + tag + '-arrive');
      await S.js(async () => { const a = window.__AGARTHA; a.rushStart(); await window.QA.frames(70); const p = a.RU.trails[0].pts[0]; const R = window.__INT.room, P = window.__G.P; P.x = R.origin.x + p.x * 0.8; P.z = R.origin.z + p.z * 0.8; window.QA.cam(Math.atan2(-p.x, -p.z), 0.3); await window.QA.frames(8); });
      await shot('ag2-phone-' + tag + '-rush');
      await S.js(async () => { const a = window.__AGARTHA, QA = window.QA; a.reset(); a.stage(4); a.bossStart(); await QA.frames(120); });
      await shot('ag2-phone-' + tag + '-wyrm');
    }
    await S.js(() => { document.body.classList.remove('touch'); window.__AGARTHA.reset(); });
    await S.page.setViewportSize(vp0 || { width: 1280, height: 720 });
  }
  return S.state();
};
