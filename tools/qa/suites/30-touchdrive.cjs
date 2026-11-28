// Touch driving layout (src/js/touchdrive.js): in a car on a touch screen the stick and JUMP/PAW/USE give way to
// STEER + GAS / BRAKE pedals + DRIFT / HORN / EXIT. Drives it with synthetic pointer events: gas moves the car,
// a sideways slide on STEER turns it, a thumb slid from GAS onto BRAKE brakes, DRIFT holds the handbrake key,
// BUTTONS mode steers with < >, EXIT gets out and the on-foot controls come back. Layout: suite 21-touchui.
module.exports = {
  name: 'touchdrive', desc: 'phone driving layout: pedals, slide steering, < > buttons, drift, exit',
  async run({ S, check, shot }) {
    const r = await S.js(async () => {
      const QA = window.QA, G = window.__G, TD = window.__TD, out = {};
      document.body.classList.add('touch'); TD.qaTouch(true); TD.setMode('drag');
      await QA.tp('endzone', { settle: 2, render: false }); G.P.yaw = 0;
      await QA.spawnCar('sedan', { enter: true, yaw: Math.PI / 2 });
      const c = G.P.car; if (!c) return { err: 'not in car' };
      QA.step(2, { render: false });
      const vis = (id) => getComputedStyle(document.getElementById(id)).display !== 'none';
      out.layout = { driving: document.body.classList.contains('driving'), drivui: vis('drivui'), pad: vis('pad'), tbtns: vis('tbtns') };
      const el = (id) => document.getElementById(id), mid = (e) => { const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; };
      const ev = (e, type, id, x, y) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: id === 1 }));
      // gas
      const [gx, gy] = mid(el('dgas')); ev(el('dgas'), 'pointerdown', 1, gx, gy);
      const x0 = c.x, z0 = c.z; QA.step(30, { render: false }); // ~10 m: the endzone runway is short
      out.gas = { held: TD.held(), thr: TD.thr, speed: +Math.hypot(c.vx, c.vz).toFixed(1), moved: +Math.hypot(c.x - x0, c.z - z0).toFixed(1) };
      // DRIFT holds the handbrake key: the rear axle locks while rolling
      const [hx, hy] = mid(el('dhand')); ev(el('dhand'), 'pointerdown', 3, hx, hy); QA.step(1, { render: false });
      out.drift = !!(c.ph && c.ph.lock); ev(el('dhand'), 'pointerup', 3, hx, hy); QA.step(1, { render: false }); out.driftUp = !!(c.ph && c.ph.lock);
      // slide the gas thumb onto the brake
      const [bx, by] = mid(el('dbrake')), v0 = Math.hypot(c.vx, c.vz);
      ev(el('dgas'), 'pointermove', 1, bx, by); QA.step(30, { render: false });
      out.brake = { thr: TD.thr, on: el('dbrake').classList.contains('on'), v0: +v0.toFixed(1), v1: +Math.hypot(c.vx, c.vz).toFixed(1) };
      ev(el('dgas'), 'pointerup', 1, bx, by);
      QA.step(30, { render: false }); // stop, then the gas again for the steering test
      ev(el('dgas'), 'pointerdown', 1, gx, gy); QA.step(20, { render: false });
      // slide steering to the right while on the gas
      const [sx, sy] = mid(el('dsteer')), yaw0 = c.yaw;
      ev(el('dsteer'), 'pointerdown', 2, sx, sy); ev(el('dsteer'), 'pointermove', 2, sx + 80, sy);
      QA.step(20, { render: false });
      out.steer = { steer: +TD.steer.toFixed(2), turned: +(c.yaw - yaw0).toFixed(2), knob: el('dknob').style.transform };
      ev(el('dsteer'), 'pointerup', 2, sx + 80, sy);
      out.steerUp = TD.steer; ev(el('dgas'), 'pointerup', 1, gx, gy);
      // < > buttons mode
      TD.setMode('buttons'); QA.step(1, { render: false });
      const [lx, ly] = mid(el('dleft')); ev(el('dleft'), 'pointerdown', 4, lx, ly); QA.step(1, { render: false });
      out.buttons = { shown: vis('dleft') && !vis('dsteer'), steer: TD.steer };
      ev(el('dleft'), 'pointerup', 4, lx, ly); TD.setMode('drag');
      // exit
      QA.step(40, { render: false });
      const [ex, ey] = mid(el('dexit')); ev(el('dexit'), 'pointerdown', 5, ex, ey); ev(el('dexit'), 'pointerup', 5, ex, ey);
      QA.step(10, { render: false });
      out.exit = { inCar: !!G.P.car, driving: document.body.classList.contains('driving'), pad: vis('pad'), drivui: vis('drivui') };
      return out;
    });
    await shot('touchdrive');
    await S.js(() => { window.__TD.qaTouch(false); document.body.classList.remove('touch'); });
    check('getting in on a touch screen swaps the stick and buttons for the driving layout', r.layout && r.layout.driving && r.layout.drivui && !r.layout.pad && !r.layout.tbtns, r.layout || r);
    check('GAS drives the car', r.gas && r.gas.thr === 1 && r.gas.moved > 3 && r.gas.speed > 4, r.gas);
    check('sliding on STEER turns right, the knob follows, letting go centres it', r.steer && r.steer.steer < -0.9 && r.steer.turned < -0.1 && /px/.test(r.steer.knob) && r.steerUp === 0, r.steer);
    check('a thumb slid from GAS onto BRAKE brakes', r.brake && r.brake.thr === -1 && r.brake.on && r.brake.v1 < r.brake.v0 * 0.6, { ...r.brake, gas: r.gas });
    check('DRIFT holds the handbrake (rear axle locks), letting go frees it', r.drift === true && r.driftUp === false, { drift: r.drift, up: r.driftUp });
    check('BUTTONS mode: < steers left', r.buttons && r.buttons.shown && r.buttons.steer === 1, r.buttons);
    check('EXIT gets out and the on-foot controls come back', r.exit && !r.exit.inCar && !r.exit.driving && r.exit.pad && !r.exit.drivui, r.exit);
  },
};
