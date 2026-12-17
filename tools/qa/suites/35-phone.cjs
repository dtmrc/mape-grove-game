// Goobles' phone (phone.js, diet 2026-12-17): Tab pulls it up without pausing, WASD still walks while the arrows
// and Enter drive the phone, Enter follows a quest, BAG lists what he carries and uses a row, N opens the town map,
// and the objective line is gone from the bottom (it only flashes at the top on a new step).
module.exports = {
  name: 'phone', desc: 'Tab phone: no pause, walk while it is up, arrows + Enter pick and follow a quest, bag rows, map on N, objective off the bottom',
  async run({ S, check, shot }) {
    const r = await S.js(async () => {
      const QA = window.QA, { G, P, phone, quests, fishing, ui } = window.__G, o = {};
      await QA.tp('green', { settle: 2, render: false }); P.lock = 0;
      quests.track(null); QA.step(2);
      await QA.key('tab', 1); QA.step(1);
      o.open = phone.isOpen; o.paused = !!G.paused; o.menu = document.body.classList.contains('menu');
      // walk on WASD with the phone up
      o.walked = (await QA.walk(30, ['w'])).dist; o.stillOpen = phone.isOpen;
      // the arrows belong to the phone: holding Up must not walk
      const x0 = P.x, z0 = P.z; await QA.hold(['arrowup'], 20); o.arrowMoved = Math.hypot(P.x - x0, P.z - z0);
      // pick the first quest and follow it with Enter
      phone.S.sel = 0; QA.step(1); await QA.key('enter', 1); QA.step(2);
      QA.step(6); o.tracked = quests.S.track; o.trackedTitle = (quests.list().find((q) => q.tracked) || {}).title;
      o.nowCard = document.querySelector('#phone .now span') && document.querySelector('#phone .now span').textContent;
      // bag tab: fishing gear + a fish to eat
      fishing.S.gear.rod = true; fishing.give('bluegill', 'cooked');
      await QA.key('arrowright', 1); QA.step(2);
      o.tab = phone.S.tab; o.bagText = document.querySelector('#phone .body').textContent;
      const nFish = fishing.S.bag.length; phone.S.sel = 0; QA.step(1); await QA.key('enter', 1); QA.step(10);
      o.ate = fishing.S.bag.length === nFish - 1;
      // Tab puts it away
      await QA.key('tab', 1); QA.step(1); o.closed = !phone.isOpen;
      // N is the town map now
      await QA.key('n', 1); QA.step(1); o.map = ui.mapOpen; await QA.key('n', 1); QA.step(2); o.mapClosed = !ui.mapOpen;
      // objective: never at the bottom of the screen, flashes on a change, then hides
      const ob = document.getElementById('objective'), rect = ob.getBoundingClientRect();
      o.objTop = rect.top; o.vh = innerHeight;
      quests.track('kids'); QA.step(2); o.flash = ob.classList.contains('flash');
      QA.step(140); o.flashGone = !ob.classList.contains('flash');
      await QA.key('tab', 1); QA.step(2);
      return o;
    });
    check('Tab pulls the phone up and the game keeps running', r.open && !r.paused && !r.menu, r);
    check('Goobles walks on WASD with the phone up', r.walked > 2 && r.stillOpen, r);
    check('arrow keys drive the phone, not Goobles', r.arrowMoved < 0.2, r);
    check('Enter follows the selected quest and the phone shows its step', !!r.tracked && /Talk to|Drive|Race/i.test(r.nowCard || ''), r);
    check('Right switches to BAG with cash and gear', r.tab === 'bag' && /\$/.test(r.bagText) && /Fishing rod/.test(r.bagText), r);
    check('Enter uses a bag row (eats the fish)', r.ate, r);
    check('Tab puts the phone away', r.closed, r);
    check('N opens and closes the town map', r.map && r.mapClosed, r);
    check('objective line sits in the top half, never the bottom', r.objTop < r.vh / 2, r);
    check('objective flashes on a new step and then hides', r.flash && r.flashGone, r);
    await shot('phone-desktop');
  },
};
