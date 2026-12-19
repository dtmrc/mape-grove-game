// Fixed-camera render comparison shots (same eye + target every run, so before/after line up).
// node tools/qa/qa.cjs run tools/qa/scenarios/views.cjs --tag before [--only name,name] [--time 12]
// Spot = [name, eyeX, eyeY(above ground), eyeZ, lookX, lookY(above ground), lookZ]
const SPOTS = [
  ['n1', 4, 1.7, 3, 30, 3, -10],        // looking east along the north row
  ['s2', 58, 1.7, -3, 36, 3, 10],       // Rosie's + lot from across the street
  ['s3', 62, 1.7, 3, 95, 3, 11],        // Bev's .. Hank's
  ['street', -2, 2.2, 0, 60, 2.5, 0],   // down Main St
  ['nalley', 4, 1.7, -25, 50, 2, -24],  // north rear alley
  ['salley', 57, 1.7, 22.5, 28, 2, 22.5],
  ['s3alley', 64, 1.7, 23.5, 100, 2, 23.5],
  ['plaza', 14, 1.7, 7, 25, 1.5, 15],
  ['passage', 32, 1.7, -6, 32, 2, -30],
  ['lot', 12, 4, -46, 40, 1, -30],
  ['quik', -10, 2.5, 6, -37, 2, -14],
  ['aerial', -5, 40, 50, 40, 0, -5],
  ['diner', 30, 1.6, 4, 37, 3.2, 17],   // the reference angle: front three-quarter from the street
  ['dinerdoor', 44.5, 1.6, 8.5, 40.5, 2, 15.5],
  ['dinerlot', 55, 3.5, 8, 40, 2, 20],
  ['dinerair', 22, 22, -2, 41, 0, 17],
  ['dinerback', 26, 1.8, 25.5, 40, 2.5, 22],
  ['oldmill', 40, 1.7, 44, 30, 2.5, 12],   // diet's view up the removed Old Mill Rd leg
  ['dinerfront', 36, 1.6, 6.5, 36, 1.8, 16],   // diet's angle: from the sidewalk at the seating area
];
module.exports = async ({ S, shot, args }) => {
  const only = args.only ? String(args.only).split(',') : null;
  const hour = args.time !== undefined ? Number(args.time) : 12;
  await S.js((h) => window.QA.time(h, { freeze: true }), hour);
  await S.js(() => window.QA.hud(false));
  // --res 0..3 = render height 360/480/720/1080 (builds before 2026-11-27 only have 360/480/720 on the P key), --aa 1, --crt 1
  if (args.res !== undefined) await S.js(async (r) => {
    const G = window.__G;
    if (G.setRes) G.setRes(r); else for (let i = 0; i < (r - 1 + 3) % 3; i++) await window.QA.key('p', 1);
  }, Number(args.res));
  if (args.aa !== undefined) await S.js((b) => window.__G.gfx?.aa(!!b), Number(args.aa));
  if (args.crt !== undefined) await S.js((b) => window.__G.gfx?.crt(!!b), Number(args.crt));
  const shotO = { hud: false };
  const out = [];
  for (const sp of SPOTS) {
    const [name, ex, ey, ez, lx, ly, lz] = sp;
    if (only && !only.includes(name)) continue;
    await S.tp(`${ex},${ez}`);
    await S.js((sp) => {
      const [, ex, ey, ez, lx, ly, lz] = sp;
      const G = window.__G, cam = G.camera, proto = Object.getPrototypeOf(cam);
      const hA = (x, z) => (window.__TER?.heightAt ? window.__TER.heightAt(x, z) : 0);
      const e = [ex, ey + hA(ex, ez), ez], l = [lx, ly + hA(lx, lz), lz];
      cam.updateMatrixWorld = function () { this.position.set(...e); this.up.set(0, 1, 0); this.lookAt(...l); proto.updateMatrixWorld.call(this, true); };
      G.cat.visible = false;
    }, sp);
    await S.js(() => window.QA.frames(6));
    out.push(await shot(`${args.tag || 'ms'}-${name}`, shotO));
  }
  return out;
};
