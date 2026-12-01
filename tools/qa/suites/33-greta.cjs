// Greta's climate strike (src/js/greta.js): she shows up on the gazebo, walkers drop what they're doing and gather in
// front of it with signs, chants go call-and-response in bubbles, Goobles can talk to her and meow along, staying for it
// raises the town's opinion of him, the crowd goes back to walking at the end, and it never starts at night.
// Shots: qa-out/tests/greta-rally.png, greta-talk.png.
module.exports = {
  name: 'greta', desc: 'climate strike on the green: gather, signs, chants, talk, meow, reward, disperse, night, flag',
  async run({ S, check, shot }) {
    const start = await S.js(async () => {
      const QA = window.QA, R = window.__GRETA, G = window.__G;
      QA.start(); await QA.tp('-21,12.5,3.14'); QA.time(11, { freeze: true }); QA.step(60, { render: false });
      window.__LIFE.rep = 0;
      const ok = R.start(); QA.step(2, { render: false });
      const m = R.S.mesh;
      return { ok, state: R.S.state, vis: !!(m && m.visible), y: m && m.position.y, d: m && Math.hypot(m.position.x - R.stage.x, m.position.z - R.stage.z), walkers: G.peds.filter((p) => p.sl).length };
    });
    check('Greta appears on the gazebo', start.ok && start.vis && (start.state === 'gather' || start.state === 'arrive'), start);

    const gather = await S.js(async () => {
      const QA = window.QA, R = window.__GRETA;
      const f = await QA.until(() => R.S.state === 'rally', 1400, { render: false });
      const here = R.crowd.filter((p) => p.sl && p.sl.act === 'protest');
      let atSlot = 0, facing = 0, signs = 0;
      for (const p of here) {
        if (Math.hypot(p.x - p.gr.slot.x, p.z - p.gr.slot.z) < 0.7) atSlot++;
        const want = Math.atan2(R.stage.x - p.x, R.stage.z - p.z); let d = p.yaw - want; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; if (Math.abs(d) < 0.4) facing++;
        if (p.gr.mesh && p.gr.mesh.visible && p.gr.mesh.parent) signs++;
      }
      return { f, crowd: R.crowd.length, here: here.length, atSlot, facing, signs, gy: R.S.mesh.position.y };
    });
    check('walkers gather in front of the gazebo (6+)', gather.f >= 0 && gather.here >= 6, gather);
    check('protesters stand at their slots, face Greta, hold signs', gather.atSlot >= gather.here - 1 && gather.facing >= gather.here - 1 && gather.signs >= gather.here - 1, gather);
    check('Greta stands on the gazebo floor', Math.abs(gather.gy - 0.6) < 0.01, gather);

    const chant = await S.js(() => {
      const QA = window.QA, R = window.__GRETA, L = window.__LIFE;
      const greta = new Set(), crowd = new Set();
      for (let i = 0; i < 400; i++) { QA.step(1, { render: false }); for (const b of L.pool) if (b.owner) { if (b.owner === R.me) greta.add(b.text); else if (b.owner.gr) crowd.add(b.text); } }
      return { greta: [...greta], crowd: [...crowd], beat: R.S.beat };
    });
    check('chants: Greta calls, the crowd answers in bubbles', chant.greta.length >= 2 && chant.crowd.length >= 1, chant);
    await S.js(async () => { const QA = window.QA, R = window.__GRETA; await QA.tp('-26.5,13.5,2.75'); await QA.until(() => R.S.beat > 0.9 && R.S.ci % 2 === 0, 400, { render: false }); });
    await shot('greta-rally', { hud: false, pitch: 0.18 });

    const talk = await S.js(async () => {
      const QA = window.QA, R = window.__GRETA, G = window.__G;
      await QA.tp(`${R.stage.x},${R.stage.z - 1.4},3.14`); QA.step(4, { render: false });
      const prompt = R.prompt();
      await QA.key('e');
      const d = G.G.dialog; const who = d && d.lines[0] && d.lines[0][0];
      return { prompt, who };
    });
    check('E near Greta: "Talk to Greta" and a dialog', /Talk to Greta/.test(talk.prompt) && talk.who === 'Greta', talk);
    await shot('greta-talk', { hud: true, pitch: 0.2 });

    const meow = await S.js(async () => {
      const QA = window.QA, R = window.__GRETA, G = window.__G, L = window.__LIFE;
      G.G.dialog = null; document.getElementById('dialog').style.display = 'none';
      await QA.tp(`${R.stage.x},${R.stage.z - 9.5},3.14`); QA.step(4, { render: false });
      const M = window.__MEOW; if (!M) return { noMeow: true };
      const n = M.count; M.count++;   // what a meow does as far as listeners are concerned
      QA.step(2, { render: false });
      const said = L.pool.filter((b) => b.owner && b.owner.gr).map((b) => b.text);
      return { said, cheered: R.S.cheered, n };
    });
    check('meowing along gets a cheer from the crowd', meow.cheered && meow.said.length >= 1, meow);

    const fin = await S.js(async () => {
      const QA = window.QA, R = window.__GRETA, G = window.__G, L = window.__LIFE;
      const members = R.crowd.slice();
      QA.step(400, { render: false });   // 20 s more beside the crowd
      const rep0 = L.rep;   // read here: a stray knockdown nearby during those 20 s also moves the town's opinion
      R.S.t = 999; QA.step(2, { render: false });   // the rally runs out
      const state = R.S.state, signs = members.filter((p) => p.gr || (p.sl && p.sl.act === 'protest')).length;
      const walking = members.filter((p) => G.peds.includes(p) && (p.state === 'walk' || p.state === 'life')).length;
      const f = await QA.until(() => R.S.state === 'idle', 1600, { render: false });
      return { state, signs, walking, members: members.length, rep0, rep: L.rep, present: R.S.present, gone: f >= 0 && !R.S.mesh.visible, joined: R.SV.joined };
    });
    check('Goobles stayed for it: town rep goes up', fin.rep > fin.rep0, fin);
    check('the crowd is released back to walking', fin.state === 'leave' && fin.signs === 0 && fin.walking >= fin.members - 2, fin);
    check('Greta walks off and is gone', fin.gone, fin);

    const night = await S.js(() => {
      const QA = window.QA, R = window.__GRETA;
      QA.time(23, { freeze: true }); R.S.next = 0; QA.step(20, { render: false });
      const s = R.S.state; QA.time(11, { freeze: true });
      return { s };
    });
    check('no strike at night', night.s === 'idle', night);

    const off = await S.js(() => {
      const QA = window.QA, R = window.__GRETA;
      R.start(); QA.step(200, { render: false });
      const n = R.crowd.length;
      R.G.on = false; QA.step(4, { render: false });
      const protest = window.__G.peds.filter((p) => p.sl && p.sl.act === 'protest').length;
      R.G.on = true;
      return { n, state: R.S.state, protest, vis: R.S.mesh.visible };
    });
    check('GRETA.on = false ends it at once', off.n > 0 && off.state === 'idle' && off.protest === 0 && !off.vis, off);
  },
};
