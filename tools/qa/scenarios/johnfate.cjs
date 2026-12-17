// The redone Ghost of John quest (2026-12-17): part 1 (hens.js) up to the choice, then all three routes of "Never Enough"
// (johnfate.js) to their bosses and endings, plus a lost fight. Shots of each stage.
// node tools/qa/qa.cjs run tools/qa/scenarios/johnfate.cjs --out qa-out/johnfate
// Suite 17-hens runs the same thing without the shots.
module.exports = async ({ S, check, shot }) => {
  const drain = `for (let i = 0; i < 40 && window.__G.G.dialog; i++) await window.QA.key('e'); await window.QA.frames(2);`;
  const reset = async () => S.js(async () => { const QA = window.QA; window.__HENS.reset(); window.__CAVE.reset(); if (window.__HOA) window.__HOA.hold = true; await QA.exit(); await QA.frames(2); QA.time(12, { freeze: true }); });
  // ------------------------------------------------ part 1: hens go missing, clues, the confrontation ------------------------------------------------
  await reset();
  const a = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, C = window.__CAVE, F = window.__FATE, G = window.__G, P = G.P, o = {};
    o.hidden = G.quests.list().find((q) => q.id === 'hens').status;
    H.tp(); await QA.frames(6); ${drain}
    H.night(); await QA.frames(4); ${drain}
    o.start = H.state();
    H.clue('nana'); H.clue('shadow'); H.clue('trail'); await QA.frames(3); ${drain}
    o.ready = H.state().stage;
    C.goLair(); await QA.until(() => window.__INT.current() === 'cavelair' && !window.__INT.state.fading, 200);
    const L = window.__INT.room; P.x = L.origin.x + 1.6; P.z = L.origin.z + 1.6; await QA.frames(60);
    o.confront = !!G.G.dialog; o.firstLine = G.G.dialog ? document.querySelector('#dialog, .dialog') && document.querySelector('#dialog, .dialog').textContent : '';
    return o; })()`));
  check('quest stays out of the log until a hen goes missing', a.hidden === 'hidden', a);
  check('first night: a hen is gone, the quest starts', a.start.stage === 'clues' && a.start.hens === 5, a.start);
  check('three clues send you to the cave', a.ready === 'cave', a);
  check('John explains himself when you find him (no fight)', a.confront, a);
  await shot('fate-confront', { hud: true });
  const b = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G; ${drain}
    return { choice: F.S.choice ? F.S.choice.opts.map((c) => c.name) : null, stage: H.state().stage, battle: !!F.S.battle }; })()`));
  check('after his story: the A / B / C choice, no battle', b.choice && b.choice.length === 3 && /GIVE/.test(b.choice[0]) && /DEMONS/.test(b.choice[1]) && /NOTHING/.test(b.choice[2]) && b.stage === 'choice' && !b.battle, b);
  await shot('fate-choice', { hud: true });

  // ------------------------------------------------ route A: give him the hens, the demands, Freeloader John ------------------------------------------------
  const A = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G, P = G.P, o = {};
    await QA.key('e'); ${drain}
    o.picked = F.state(); o.hens = H.state().hens; o.hensQuest = G.quests.list().find((q) => q.id === 'hens').status; o.fateQuest = G.quests.list().find((q) => q.id === 'neverenough');
    await QA.exit(); await QA.frames(3);
    H.night(); H.night(); await QA.frames(2); o.asked = F.state().asked;
    H.tp(); await QA.frames(8); ${drain}
    o.johnSeen = F.model('A').visible;
    for (let i = 0; i < 3; i++) G.fishing.give('bass');
    P.x = F.model('A').position.x; P.z = F.model('A').position.z + 1.8; P.yaw = Math.PI; await QA.frames(3);
    o.prompt = H.prompt();
    await QA.key('e'); ${drain}
    o.payChoice = F.S.choice && F.S.choice.opts.map((c) => c.id);
    await QA.key('e'); ${drain}
    o.paid = F.state();
    H.night(); H.night(); await QA.frames(2); H.tp(); await QA.frames(4); ${drain}
    o.asked2 = F.state().asked;
    P.x = F.model('A').position.x; P.z = F.model('A').position.z + 1.8; await QA.frames(3);
    await QA.key('e'); ${drain}
    await QA.key('s'); await QA.key('e'); ${drain}
    o.boss = F.state().battle;
    return o; })()`));
  check('A: all the hens go to John, the quest moves on', A.picked.route === 'A' && A.hens === 0 && A.hensQuest === 'done' && A.fateQuest && A.fateQuest.status === 'active', A);
  check('A: a ghost week later he wants three fish', A.asked === 0 && A.johnSeen && /ghost week/.test(A.prompt), A);
  check('A: pay, not now, or tell him no', A.payChoice && A.payChoice.join() === 'pay,no,later', A);
  check('A: paying the fish moves him on to the next demand', A.paid.paid === 1 && A.paid.dem === 1 && A.paid.asked === -1, A.paid);
  check('A: telling him no starts the Freeloader John fight', A.asked2 === 1 && A.boss && A.boss.form === 'A' && A.boss.max === 145, A);
  await S.js(async () => { const QA = window.QA; for (let i = 0; i < 10 && window.__FATE.S.battle && window.__FATE.S.battle.mode === 'msg'; i++) await QA.key('e'); const P = window.__G.P, m = window.__FATE.model('A'); QA.cam(Math.atan2(-(m.position.x - P.x), -(m.position.z - P.z)) + 0.5, 0.22); await QA.frames(3); });
  await shot('fate-boss-A', { hud: true });
  const A2 = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G, o = {};
    const j0 = F.S.battle.j; F.move('no'); o.hit = F.S.battle.j < j0;
    G.G.cash = Math.max(G.G.cash, 200); const cash = G.G.cash;
    F.win(); for (let i = 0; i < 20 && F.S.battle; i++) await QA.key('e'); await QA.frames(4); ${drain}
    o.st = F.state(); o.hens = H.state().hens; o.paidOut = G.G.cash - cash; o.absent = F.absent();
    o.q = G.quests.list().find((q) => q.id === 'neverenough').status;
    return o; })()`));
  check('A: SAY NO hurts him', A2.hit, A2);
  check('A: winning ends it: new hens, money back, John collected', A2.st.ending === 'A' && A2.hens === 6 && A2.paidOut >= 200 && A2.absent && A2.q === 'done', A2);

  // ------------------------------------------------ route B: the demons, Hell's intake office, Damned John ------------------------------------------------
  await reset();
  const B = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, C = window.__CAVE, F = window.__FATE, G = window.__G, P = G.P, o = {};
    H.stage('choice'); H.SV.seen = 1; C.SV.met = 1;
    C.goLair(); await QA.until(() => window.__INT.current() === 'cavelair' && !window.__INT.state.fading, 200);
    H.choose('B'); ${drain}
    o.picked = F.state();
    const L = window.__INT.room, c = C.lair_crack; P.x = L.origin.x + c.x + 0.6; P.z = L.origin.z + c.z + 0.6; await QA.frames(3);
    o.crackPrompt = window.__INT.state && document.body.innerText.includes('crack');
    F.crackUse(); await QA.until(() => window.__INT.current() === 'hellintake' && !window.__INT.state.fading, 200); await QA.frames(4);
    o.room = window.__INT.current();
    const steps = [];
    const use = async (id) => { F.hellAt(id); await QA.frames(2); const p = F.hellPrompt(); F.hellUse(); await QA.frames(2); ${drain} steps.push(p); };
    await use('belphy'); await use('machine'); await use('belphy'); await use('belphy'); await use('belphy');
    await use('mordo'); await use('gorrb'); await use('belphy');
    o.steps = steps; o.hell = F.state().hell;
    return o; })()`));
  check('B: the crack by the fire leads down to Hell\'s intake office', B.picked.route === 'B' && B.room === 'hellintake', B);
  check('B: take a number, ring Belphy awake, coffee, cards, hand it in', B.hell.ticket && B.hell.awake && B.hell.stamp && B.hell.signed && B.hell.done, B);
  await S.js(async () => { const QA = window.QA; window.__FATE.hellAt('belphy'); window.__G.P.z += 3.2; window.__G.P.x += 1.5; window.__G.P.yaw = Math.PI; await QA.frames(3); QA.cam(0.15, 0.32); await QA.frames(3); });
  await shot('fate-hell', { hud: true });
  const B2 = await S.js(new Function(`return (async () => {
    const QA = window.QA, F = window.__FATE, G = window.__G, o = {};
    F.hellAt('up'); await QA.frames(2); o.up = F.hellPrompt(); F.hellUse();
    await QA.until(() => window.__INT.current() === 'cavelair' && !window.__INT.state.fading, 200); await QA.frames(30);
    o.boss = F.state().battle; o.demons = !!(F.S.lairDemons && F.S.lairDemons[0].visible);
    for (let i = 0; i < 10 && F.S.battle && F.S.battle.mode === 'msg'; i++) await QA.key('e');
    return o; })()`));
  check('B: back up with the crew, the Damned John fight starts', /crew/.test(B2.up) && B2.boss && B2.boss.form === 'B' && B2.demons, B2);
  await S.js(async () => { const QA = window.QA, P = window.__G.P, m = window.__CAVE.S.damned; QA.cam(Math.atan2(-(m.position.x - (P.x - window.__INT.room.origin.x)), -(m.position.z - (P.z - window.__INT.room.origin.z))) + 0.4, 0.25); await QA.frames(3); });
  await shot('fate-boss-B', { hud: true });
  const B3 = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G, o = {};
    const j0 = F.S.battle.j; F.move('demons'); for (let i = 0; i < 8 && F.S.battle && F.S.battle.mode === 'msg'; i++) await QA.key('e');
    F.move('paw'); o.hurt = F.S.battle.j < j0;
    F.win(); for (let i = 0; i < 20 && F.S.battle; i++) await QA.key('e'); await QA.frames(60); ${drain}
    o.st = F.state(); o.hens = H.state().hens; o.ghost = window.__CAVE.S.gh.state; await QA.frames(80); o.ghostVis = window.__CAVE.ghost.visible;
    await QA.exit(); await QA.frames(2);
    return o; })()`));
  check('B: the demons and Goobles wear him down', B3.hurt, B3);
  check('B: he is dragged down, the hens come home, the dwelling is empty', B3.st.ending === 'B' && B3.hens === 6 && !B3.ghostVis, B3);

  // ------------------------------------------------ route C: do nothing, the town is terrorised, Poltergeist John ------------------------------------------------
  await reset();
  const Cc = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G, P = G.P, o = {};
    H.stage('choice'); H.SV.seen = 1; H.choose('C'); ${drain}
    o.picked = F.state(); o.hensNow = H.state().hens;
    H.night(); o.took = H.state().hens; H.tp(); await QA.frames(4); ${drain}
    H.night(); o.t1 = F.state();
    return o; })()`));
  check('C: doing nothing: he takes every hen that night', Cc.picked.route === 'C' && Cc.hensNow > 0 && Cc.took === 0, Cc);
  check('C: then terrorises the town, a night at a time', Cc.t1.stage === 'terror' && Cc.t1.terror === 1, Cc.t1);
  await S.js(async () => { const QA = window.QA, G = window.__G, P = G.P, sp = G.places.donut; QA.time(23, { freeze: true }); P.x = sp.x + 2; P.z = sp.z - 13; P.yaw = 0; await QA.frames(6); QA.cam(Math.PI, 0.02); await QA.frames(4); });
  await shot('fate-terror', { hud: true });
  const C2 = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G, P = G.P, o = {};
    H.night(); o.st = F.state();
    const ch = G.places.church; QA.time(22, { freeze: true }); P.x = ch.x + 1; P.z = ch.z + 5.5; P.yaw = Math.PI; await QA.frames(4); ${drain}
    o.prompt = H.prompt(); await QA.key('e'); await QA.frames(2);
    o.boss = F.state().battle;
    for (let i = 0; i < 10 && F.S.battle && F.S.battle.mode === 'msg'; i++) await QA.key('e');
    return o; })()`));
  check('C: after two nights he haunts the church at night', C2.st.stage === 'boss' && /church/.test(C2.prompt), C2);
  check('C: the Poltergeist John fight', C2.boss && C2.boss.form === 'C' && C2.boss.hens === 6, C2);
  await S.js(async () => { const QA = window.QA, G = window.__G, P = G.P, m = window.__FATE.model('C'); QA.cam(Math.atan2(-(m.position.x - P.x), -(m.position.z - P.z)), 0.2); await QA.frames(3); });
  await shot('fate-boss-C', { hud: true });
  const C3 = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G, o = {};
    F.move('free'); o.hens = F.S.battle.hens;
    F.win(); for (let i = 0; i < 20 && F.S.battle; i++) await QA.key('e'); await QA.frames(60); ${drain}
    o.st = F.state(); o.h = H.state();
    return o; })()`));
  check('C: FREE A HEN thins his swarm', C3.hens === 5, C3);
  check('C: beating him calms the town, the coop gets ghost hens', C3.st.ending === 'C' && C3.h.hens === 6 && C3.h.ghostHens, C3);
  await S.js(async () => { const QA = window.QA, H = window.__HENS, P = window.__G.P; QA.time(12, { freeze: true }); H.tp(); P.z += 1.5; await QA.frames(30); QA.cam(0, 0.35); await QA.frames(3); });
  await shot('fate-ghost-hens', { hud: false });

  // ------------------------------------------------ losing a fight ------------------------------------------------
  await reset();
  const Lz = await S.js(new Function(`return (async () => {
    const QA = window.QA, H = window.__HENS, F = window.__FATE, G = window.__G, o = {};
    H.stage('choice'); H.choose('A'); ${drain}
    H.tp(); await QA.frames(3); F.refuse(); ${drain}
    for (let i = 0; i < 10 && F.S.battle && F.S.battle.mode === 'msg'; i++) await QA.key('e');
    F.lose(); for (let i = 0; i < 10 && F.S.battle; i++) await QA.key('e'); await QA.frames(3);
    o.st = F.state(); o.hp = G.G.hp;
    return o; })()`));
  check('losing: Goobles wakes up, John is still there to fight again', !Lz.st.battle && Lz.st.stage === 'boss' && !Lz.st.ending && Lz.hp === 40, Lz);
  await reset();
  await S.js(() => { if (window.__HOA) window.__HOA.hold = false; });
};
