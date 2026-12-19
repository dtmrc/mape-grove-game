// Lookbook for the playable Goobles model: front, back, side, walking, on all fours and in Bev's clothes, at noon.
// node tools/qa/qa.cjs run tools/qa/scenarios/goobles-look.cjs
module.exports = async ({ S, shot }) => {
  await S.js(() => window.QA.time(12, { freeze: true }));
  await S.tp('spawn', { yaw: 0 });
  const view = (yaw, pitch = 0.12) => S.js(async ([y, p]) => { const P = window.__G.P; window.QA.cam(P.yaw + y, p); await window.QA.frames(20); }, [yaw, pitch]);
  await view(0); await shot('goobles-front', { hud: false });
  await view(0.6); await shot('goobles-34', { hud: false });
  await view(Math.PI / 2); await shot('goobles-side', { hud: false });
  await view(Math.PI); await shot('goobles-back', { hud: false });
  await S.js(async () => { const u = window.__G.cat.userData; u.quad = true; await window.QA.frames(30); });
  await view(Math.PI / 2, 0.3); await shot('goobles-quad', { hud: false });
  await S.js(async () => { const u = window.__G.cat.userData; u.quad = false; const WD = window.__G.wardrobe; WD.give('cap'); WD.give('sweater'); WD.give('socks'); await window.QA.frames(20); });
  await view(0.5); await shot('goobles-clothes', { hud: false });
};
