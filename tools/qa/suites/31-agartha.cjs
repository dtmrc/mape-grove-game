// Frozen Agartha (agartha.js + agartha-ice/-deep/-city.js): The Long Frost from start to finish.
// Skating on the frozen sea, the Vril Rush wakes the Heart of the Sea, the eye drops into the Maelstrom, the slide ends
// at the Heart of the Deep, the Crystal City's mirrors, back to the temple, the Rime Wyrm (lose once, then win), the reward.
// Walkthrough with screenshots: tools/qa/scenarios/agartha.cjs and agartha-look.cjs
module.exports = {
  name: 'agartha', desc: 'ice skating, Vril Rush, Maelstrom slide, mirror puzzle, Rime Wyrm, rewards, nothing built outdoors',
  async run({ S, check, shot }) {
    const r = await S.js(async () => {
      const QA = window.QA, a = window.__AGARTHA, G = window.__G, P = G.P, o = {};
      const I = () => window.__INT, R = () => I().room, cash = () => G.G.cash;
      const put = (x, z, y) => { const r = R(); P.x = r.origin.x + x; P.z = r.origin.z + z; P.y = y === undefined ? a.ROOMS[I().current()].floor(x, z, 99) : y; P.vy = 0; P.vx = P.vz = 0; a.K.vx = a.K.vz = 0; };
      const loc = () => { const r = R(); return [P.x - r.origin.x, P.z - r.origin.z]; };
      const settle = async () => { await QA.until(() => !I().state.fading, 400); await QA.frames(8); };
      const talk = async () => { for (let i = 0; i < 16 && G.G.dialog; i++) await QA.key('e'); await QA.frames(2); };
      a.reset(); await QA.exit(); await QA.frames(3);
      o.lazy = !a.land && !a.deep && !a.city;                                   // nothing is built until the first visit
      o.callsOut = QA.stats().drawCalls;
      a.go(); await QA.until(() => I().current() === 'agartha', 300); await settle();
      o.hub = I().current();
      // --- skating: momentum on the sea, none on the paving ---
      put(18, 14); QA.cam(0, 0.3); await QA.frames(4);
      QA.down('w'); await QA.frames(50); QA.up('w'); const p0 = loc(); await QA.frames(12); const p1 = loc();
      o.glide = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); o.iceSpeed = Math.hypot(a.K.vx, a.K.vz);
      put(9, -3); await QA.frames(4); QA.down('w'); await QA.frames(12); QA.up('w'); const q0 = loc(); await QA.frames(12); const q1 = loc();
      o.pavingSlide = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
      // --- Elder Ommu gives The Long Frost ---
      put(a.OMMU_AT.x, a.OMMU_AT.z + 1.8, 0); await QA.frames(6); await QA.key('e'); await QA.frames(3); o.dialog = !!G.G.dialog; await talk();
      o.stage1 = a.SV.st; o.quest = ((G.quests ? G.quests.list() : []).find((q) => q.id === 'frost') || {}).id || (a.SV.met ? 'frost?' : null);
      // --- the Vril Rush: ring the bell, take shards one after another, wait out the clock ---
      put(a.BELL_AT.x, a.BELL_AT.z + 0.9, 0); await QA.frames(4); await QA.key('e'); await QA.frames(2); o.rushOn = a.RU.on;
      await QA.step(70); o.hud = a.hudText();
      for (let n = 0; n < 40 && a.RU.on && a.RU.score < 420; n++) {
        const tr = a.RU.trails.find((t) => t && t.pts.some((p) => p.on)); if (!tr) break;
        const p = tr.pts.find((q) => q.on); put(p.x, p.z, p.crown ? 1.2 : 0); await QA.frames(2);
      }
      o.score = a.RU.score; o.chainMult = a.RU.chain >= 4;
      const c0 = cash(); a.RU.t = 0.2; await QA.frames(12);
      o.rushOver = !a.RU.on; o.stage2 = a.SV.st; o.best = a.SV.best; o.rushCash = cash() - c0; o.medal = a.SV.medal;
      o.calls = QA.stats().drawCalls;
      // --- the eye of the Maelstrom, the slide ---
      put(a.EYE_AT.x + 5, a.EYE_AT.z); await QA.frames(4); put(a.EYE_AT.x, a.EYE_AT.z, 0);
      await QA.until(() => I().current() === 'agartha-deep', 300); await settle();
      o.deep = I().current(); o.deepY = Math.round(P.y);
      QA.down('w'); await QA.frames(70); QA.up('w');
      o.slideStarted = a.DS.run;
      const used = await QA.until(() => a.DS.done, 2400, { render: false });
      o.slideFrames = used; o.slideT = +a.DS.t.toFixed(1); o.deepBest = a.SV.deepBest; o.bottomY = +P.y.toFixed(2); o.shards = a.DS.n;
      o.callsDeep = QA.stats().drawCalls;
      put(1.6, 0.4, 0); await QA.frames(6); o.heartDeep = !!a.SV.h.deep;
      put(-3, 0, 0); await QA.frames(4); put(-7, 0, 0);
      await QA.until(() => I().current() === 'agartha-city', 300); await settle();
      // --- the Crystal City: the mirrors ---
      o.city = I().current(); const C = a.city;
      o.unsolvedAtStart = !C.solved;
      const spot = (m) => R().spots.find((q) => q.id === 'mirror' + m);
      for (const m of [0, 1, 2, 3, 4]) { const h = spot(m); put(h.x + 1.3, h.z + 0.4, 0); await QA.frames(3); await QA.key('e'); await QA.frames(2); }
      o.solved = C.solved && !!a.SV.city; await QA.frames(60); o.lit = C.lit1.value;
      o.callsCity = QA.stats().drawCalls;
      put(0, -7.2, 0); await QA.frames(3); put(0, -8.6, 0); await QA.frames(6); o.heartCity = !!a.SV.h.city; o.stage4 = a.SV.st;
      put(0, -33, 0); await QA.frames(3); put(0, -35.6, 0);
      await QA.until(() => I().current() === 'agartha' && !I().state.fading, 400); await settle();
      o.backAtTemple = Math.hypot(...loc()) < 16;
      // --- the Rime Wyrm: freeze once, then crack the core three times ---
      put(0, 1.2, 3); await QA.frames(6); await QA.key('e'); await QA.frames(3); o.altarDialog = !!G.G.dialog; await talk(); await QA.frames(4);
      o.boss = a.B.on;
      await QA.until(() => a.B.depth > -1 && a.B.dive <= 0, 300, { render: false });
      a.B.warm = 1; a.B.inv = 0; { const h = a.wpos(a.B.s, {}); put(h.x, h.z, 0); } await QA.frames(4);
      o.frozen = !a.B.on && a.SV.st === 4; await QA.frames(40); await talk();
      a.bossStart(); o.boss2 = a.B.on;
      for (let k = 0; k < 3; k++) {
        await QA.until(() => a.B.depth > -1 && a.B.dive <= 0, 400, { render: false }); a.B.inv = 0;
        const c = a.wpos(a.segS(a.WYRM_N), {}); put(c.x * 0.93, c.z * 0.93, 0); await QA.frames(3);
        if (a.B.hits < k + 1) { const c2 = a.wpos(a.segS(a.WYRM_N), {}); put(c2.x, c2.z, 0); await QA.frames(2); }
      }
      o.hits = a.B.hits; put(0, 10, 0);
      await QA.until(() => !a.B.on, 300, { render: false }); o.stage5 = a.SV.st; await QA.step(120); o.warm = +a.U.uWarm.value.toFixed(2);
      const c1 = cash(); put(a.OMMU_AT.x, a.OMMU_AT.z + 1.8, 0); await QA.frames(6); await QA.key('e'); await QA.frames(3); await talk();
      o.reward = cash() - c1; o.stage6 = a.SV.st;
      // --- afterwards the bell still runs the Rush, and the gate home works ---
      o.replay = a.rushStart(); a.RU.t = 0.1; a.RU.cd = 0; await QA.frames(6);
      put(0, 28.5, 0); await QA.frames(4); for (let i = 0; i < 40 && I().inside; i++) { P.z += 0.12; await QA.frames(1); }
      await QA.until(() => !I().inside && !I().state.fading, 300); await QA.frames(10);
      o.home = !I().inside && Math.hypot(P.x - a.spot.x, P.z - a.spot.z) < 4; o.hudOff = a.hudText() === '';
      a.reset();
      return o;
    });
    check('nothing of Agartha is built before the first visit', r.lazy, r);
    check('the cat glides on the ice after the stick is let go, and not on the paving', r.glide > 1.5 && r.iceSpeed > 2 && r.pavingSlide < 0.5, { glide: r.glide, iceSpeed: r.iceSpeed, paving: r.pavingSlide });
    check('Elder Ommu starts The Long Frost', r.dialog && r.stage1 === 1 && r.quest === 'frost', r);
    check('the frost bell starts a Vril Rush with a HUD', r.rushOn && /VRIL RUSH/.test(r.hud), r);
    check('shards score, chains multiply, the run pays out and saves a best', r.score >= 300 && r.chainMult && r.rushOver && r.best === r.score && r.rushCash > 0, r);
    check('300 points wakes the Heart of the Sea', r.stage2 === 2, r);
    check('the eye drops into the Maelstrom at the top of the slide', r.deep === 'agartha-deep' && r.deepY >= 36, r);
    check('the slide carries the cat to the bottom and records a time', r.slideStarted && r.slideFrames > 0 && r.deepBest > 5 && Math.abs(r.bottomY) < 1.5, { started: r.slideStarted, frames: r.slideFrames, t: r.slideT, best: r.deepBest, y: r.bottomY, shards: r.shards });
    check('the Heart of the Deep, then the violet gate to the Crystal City', r.heartDeep && r.city === 'agartha-city', r);
    check('turning the right mirrors lights the city', r.unsolvedAtStart && r.solved && r.lit > 0.9, r);
    check('the Heart of the City, then the golden gate back to the temple', r.heartCity && r.stage4 === 4 && r.backAtTemple, r);
    check('setting the Hearts wakes the Rime Wyrm; running out of warmth freezes the cat and resets it', r.altarDialog && r.boss && r.frozen, r);
    check('three hits on the core break the Wyrm and relight the sun', r.boss2 && r.hits === 3 && r.stage5 === 5 && r.warm > 0.9, r);
    check('Elder Ommu pays $500 and the quest is done', r.reward === 500 && r.stage6 === 6, r);
    check('the Rush replays afterwards, the gate home works, the HUD is gone outdoors', r.replay && r.home && r.hudOff, r);
    check('draw calls stay modest in all three lands', r.calls < 90 && r.callsDeep < 60 && r.callsCity < 60, { hub: r.calls, deep: r.callsDeep, city: r.callsCity, outdoors: r.callsOut });
  },
};
