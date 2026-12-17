// Goobles' phone (diet, 2026-12-17: "the objective HUD can no longer take up the bottom of the screen; goobs gets
// his own phone he can pull up to check objectives and inventory in real time while he moves through the world").
// - Tab (or the PHONE touch button) pulls the phone up, Tab again puts it away (diet). Left / Right switch tabs
//   (TASKS, BAG, MAP), Up / Down choose a row, Enter uses it. The game keeps running: WASD still walks and drives,
//   only the arrow keys and Enter belong to the phone while it is up. Tap / click works too.
// - TASKS: the quest you follow (title, current step, "X still running") live, then every quest you can do now;
//   tap one to follow it (same tracking as the L quest log, which FULL LOG opens). BAG: cash and everything he carries,
//   read live from each system; rows you can use (eat, toss, wear, stitch: the fishing BAG menu's own rows) run on Enter.
//   MAP: opens the town map (also N).
// - The old always-on objective line is gone: #objective (still written by questlog.js) only flashes at the top for
//   a few seconds when the step really changes (digits ignored, so countdowns don't keep it up), with a buzz on the
//   phone button. Hidden while the phone is up, because the phone shows it.
// Other modules can add bag rows: phone.addItems(() => [{ sec: 'Quest items', label, sub }]).
// Debug: window.__G.phone (.open(tab), .close(), .S).
import { setText, setHTML, setClass } from './dom.js';

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const FLASH = 5;          // seconds the objective shows at the top after it changes
const GEAR_NAMES = { rod: 'Fishing rod', lure: 'Spinner lure', lighter: 'Lighter', pan: 'Cast-iron pan', knife: 'Pocket knife' };
const KIT = { news: 'Newspaper', kindling: 'Kindling', rags: 'Oily rags', fluid: 'Lighter fluid', gas: 'Gas can' };
const GHOST = { glasses: 'Reading glasses', harmonica: 'Harmonica', bronze: 'Plaque bronze', photo: 'Old photo', clay: 'Lump of clay' };
const ST_LABEL = { active: 'NOW', open: 'NEW', locked: 'LOCKED', done: 'DONE' };

export function makePhone(A) {
  // A: { G, P, quests, ui, keys, hit, pressed, isTouch, Sfx, toast, hud, fishing, wardrobe, fires: () => fires, police: () => police, haunted: () => haunted }
  const S = { open: false, tab: 'tasks', sel: 0, nsel: 0, flashT: 0, lastKey: null, ping: false, t: 0, extra: [] };
  const css = document.createElement('style');
  css.textContent = `
#phone { position: fixed; right: 16px; top: 150px; width: 250px; height: min(430px, calc(100vh - 290px)); min-height: 200px; z-index: 6;
  display: none; flex-direction: column; box-sizing: border-box; padding: 16px 9px 14px; border-radius: 22px; text-shadow: none;
  background: #16181f; border: 3px solid #000; box-shadow: inset 0 0 0 2px #3a3f4c, 5px 5px 0 rgba(0,0,0,0.6); pointer-events: auto; touch-action: manipulation;
  transform-origin: 80% 100%; animation: phoneup 0.16s steps(4); }
#phone.open { display: flex; }
@keyframes phoneup { from { transform: translateY(40px) scale(0.92); opacity: 0.4; } }
#phone::before { content: ''; position: absolute; top: 6px; left: 50%; width: 38px; height: 4px; margin-left: -19px; border-radius: 2px; background: #3a3f4c; }
#phone .scr { flex: 1; min-height: 0; display: flex; flex-direction: column; background: linear-gradient(#1d2a3e, #12161f 60%); border: 2px solid #000; border-radius: 6px; overflow: hidden; }
#phone .bar { display: flex; justify-content: space-between; padding: 2px 7px 0; font-size: 15px; color: #cfe6ff; opacity: 0.85; }
#phone .tabs { display: flex; gap: 4px; padding: 3px 5px 4px; }
#phone .tabs div { flex: 1; text-align: center; font-size: 18px; padding: 1px 0; border: 2px solid #44506a; color: #9fb0d0; cursor: pointer; }
#phone .tabs div.on { border-color: var(--gold); color: #1a1408; background: var(--gold); }
#phone .body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 6px 6px; font-size: 18px; line-height: 1.05; color: var(--ink); overscroll-behavior: contain; }
#phone .now { border: 2px solid var(--gold); background: rgba(255, 210, 63, 0.1); padding: 4px 6px; margin-bottom: 6px; }
#phone .now b { display: block; font-weight: normal; color: var(--gold); letter-spacing: 2px; font-size: 15px; }
#phone .now span { display: block; font-size: 19px; }
#phone .now i { display: block; font-style: normal; font-size: 15px; color: #ff8ab0; margin-top: 2px; }
#phone h4 { margin: 7px 0 2px; font-weight: normal; font-size: 14px; letter-spacing: 2px; color: #ff8ab0; }
#phone .q { display: flex; gap: 5px; align-items: baseline; padding: 3px 4px; margin: 2px 0; border: 1px solid #2c3446; cursor: pointer; }
#phone .q b { font-weight: normal; flex: 1; }
#phone .q small { font-size: 13px; color: #9fb0d0; }
#phone .q.trk { border-color: var(--gold); }
#phone .q.trk b { color: var(--gold); }
#phone .q.locked, #phone .q.done { opacity: 0.5; }
#phone .it { display: flex; justify-content: space-between; gap: 6px; padding: 1px 2px; border-bottom: 1px dotted #2c3446; }
#phone .it small { color: #9fb0d0; font-size: 15px; white-space: nowrap; }
#phone .cash { font-size: 26px; color: var(--cash); text-align: center; margin: 2px 0 4px; }
#phone .none { opacity: 0.6; font-size: 16px; margin-top: 6px; }
#phone .log { margin: 8px auto 0; width: fit-content; font-size: 16px; padding: 1px 12px; border: 2px solid #44506a; color: #9fb0d0; cursor: pointer; }
#phone .sel { outline: 2px solid #fff; outline-offset: -2px; background: rgba(255, 255, 255, 0.12); }
#phone .use { display: flex; justify-content: space-between; gap: 6px; padding: 3px 4px; margin: 2px 0; border: 1px solid #2c3446; cursor: pointer; color: #cfe6ff; }
#phone .use small { color: var(--cash); font-size: 14px; white-space: nowrap; }
#phone .bigbtn { margin: 14px 6px 6px; padding: 10px 6px; text-align: center; font-size: 22px; background: var(--gold); color: #1a1408; border: 3px solid #000; cursor: pointer; }
#phone .hint { text-align: center; font-size: 13px; color: #6f7c96; padding-top: 3px; }
/* the old objective line: now a short flash at the top when the step changes, never on the bottom of the screen */
#objective { transition: opacity 0.35s; }
#objective:not(.flash), body.phoneup #objective { opacity: 0; }
#phonebtn.ping { animation: phoneping 0.5s steps(2) 6; background: rgba(255, 210, 63, 0.6); }
@keyframes phoneping { 50% { transform: rotate(-12deg); } }
body.menu #phone, body.talking #phone, body.titled #phone { display: none !important; }
body.touch #questbtn, body.touch #phone .hint { display: none !important; }
`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.id = 'phone';
  root.innerHTML = '<div class="scr"><div class="bar"><span class="clk"></span><span class="sig">▂▄▆ 5G</span></div><div class="tabs"><div data-t="tasks">TASKS</div><div data-t="bag">BAG</div><div data-t="map">MAP</div></div><div class="body"></div><div class="hint"></div></div>';
  document.body.appendChild(root);
  const body = root.querySelector('.body'), clk = root.querySelector('.clk'), hint = root.querySelector('.hint'), tabs = root.querySelectorAll('.tabs div');
  // taps on the phone stay on the phone (no camera drag, no paw swipe)
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  root.addEventListener('click', (e) => {
    e.stopPropagation();
    const t = e.target.closest('[data-t]'); if (t) { setTab(t.dataset.t); return; }
    const r = e.target.closest('[data-i]'); if (r) { S.sel = +r.dataset.i; act(r); }
  });
  // run one selectable row (click, tap or Enter)
  function act(el) {
    if (!el) return;
    if (el.classList.contains('log')) { close(); A.quests.open(); return; }
    if (el.classList.contains('bigbtn')) { close(); if (A.ui) A.ui.toggleMap(); return; }
    if (el.dataset.use) {
      const ok = A.fishing && A.fishing.useBagRow && A.fishing.useBagRow(el.dataset.use);
      if (!ok) { A.toast('Not now. Hands are busy.', 2); if (A.Sfx) A.Sfx.blip(200); }
      render(true); return;
    }
    const row = el.dataset.id && A.quests.list().find((q) => q.id === el.dataset.id); if (!row) return;
    if (row.status === 'locked') { A.toast(row.step, 3); if (A.Sfx) A.Sfx.blip(200); return; }
    A.quests.track(row.tracked ? null : row.id); A.toast(row.tracked ? 'Not following a quest.' : `Following: ${row.title}`, 2); if (A.Sfx) A.Sfx.blip(row.tracked ? 330 : 760);
    render(true);
  }
  // touch: PHONE in the PAUSE / MAP row (takes the QUEST button's place; FULL LOG on the phone opens the quest log)
  let btn = null;
  const mb = document.getElementById('menubtns');
  if (mb) { btn = document.createElement('button'); btn.id = 'phonebtn'; btn.textContent = 'PHONE'; mb.appendChild(btn); btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(); }); }

  const busy = () => document.body.classList.contains('titled') || A.G.dialog || A.G.paused || document.body.classList.contains('menu');
  function open(tab) {
    if (busy()) return;
    if (tab && tab !== S.tab) { S.tab = tab; S.sel = 0; }
    S.open = true; S.ping = false; root.classList.add('open'); document.body.classList.add('phoneup');
    render(true); A.Sfx && A.Sfx.blip(880);
  }
  function close() { if (!S.open) return; S.open = false; scrolled = null; root.classList.remove('open'); document.body.classList.remove('phoneup'); A.Sfx && A.Sfx.blip(520); }
  const TABS = ['tasks', 'bag', 'map'];
  function setTab(t) { if (S.tab !== t) S.sel = 0; S.tab = t; render(true); if (A.Sfx) A.Sfx.blip(660); }
  function toggle() { if (S.open) close(); else open(); }

  // ---------- content ----------
  function tasksHTML() {
    const h = A.quests.hud ? A.quests.hud() : null;
    let s = '';
    if (h && h.text) s += `<div class="now"><b>${esc((h.title || 'Objective').toUpperCase())}</b><span>${esc(h.text)}</span>${h.sub ? `<i>${esc(h.sub)}</i>` : ''}</div>`;
    else s += '<div class="now"><b>FREE ROAM</b><span>Nothing tracked. Pick something below.</span></div>';
    const rows = A.quests.list().filter((r) => r.status !== 'hidden');
    for (const st of ['active', 'open', 'locked', 'done']) {
      const rs = rows.filter((r) => r.status === st); if (!rs.length) continue;
      s += `<h4>${{ active: 'IN PROGRESS', open: 'AVAILABLE', locked: 'LOCKED', done: 'DONE' }[st]}</h4>`;
      for (const r of rs) s += `<div class="q ${st}${r.tracked ? ' trk' : ''}${S.nsel === S.sel ? ' sel' : ''}" data-i="${S.nsel++}" data-id="${esc(r.id)}"><b>${r.tracked ? '◆ ' : ''}${esc(r.title)}</b><small>${ST_LABEL[st]}</small></div>`;
    }
    return s + `<div class="log${S.nsel === S.sel ? ' sel' : ''}" data-i="${S.nsel++}">FULL LOG</div>`;
  }
  function items() {
    const out = [], add = (sec, label, sub = '') => out.push({ sec, label, sub });
    const safe = (f) => { try { f(); } catch (e) { /* a system not loaded: skip its rows */ } };
    const G = A.G, f = A.fishing;
    safe(() => { const g = A.police && A.police() && A.police().gun; if (g && g.has) add('Gear', 'Pistol', `${g.ammo | 0} rds${g.equipped ? ' · out' : ''}`); });
    safe(() => {
      const gear = f.S.gear;
      for (const id of Object.keys(GEAR_NAMES)) if (gear[id]) add('Gear', GEAR_NAMES[id]);
      if (gear.worms) add('Gear', 'Worms', 'x' + gear.worms);
    });
    safe(() => { const inv = A.fires().state.inv; if (inv.matches > 0) add('Gear', 'Matches', 'x' + inv.matches); for (const k in KIT) if (inv[k]) add('Gear', KIT[k]); });
    if (false) safe(() => {   // fish, pelts and clothes show as BAG rows you can use (fishing.bagRows), not twice
      const groups = {};
      for (const x of f.S.bag) { if (x.hat) continue; const sp = f.FISH[x.id]; const key = x.id + ':' + x.st; (groups[key] ||= { name: sp ? sp.name : x.id, st: sp && sp.junk ? '' : x.st, n: 0, w: 0 }); groups[key].n++; groups[key].w += +x.w || 0; }
      for (const k in groups) { const g = groups[k]; add('Catch', g.name + (g.n > 1 ? ` x${g.n}` : ''), [g.st, g.w ? g.w.toFixed(1) + ' lb' : ''].filter(Boolean).join(' · ')); }
      if (f.S.pelts) add('Catch', 'Raccoon pelt', 'x' + f.S.pelts);
    });
    safe(() => { if (f.S.hat && f.S.wearHat) add('Wearing', 'Coonskin cap'); });
    safe(() => { const W = A.wardrobe; for (const id in W.GARMENTS) if (W.wearing(id)) add('Wearing', W.GARMENTS[id].name); });
    safe(() => { const it = A.haunted().SV.items; for (const k in it) if (it[k]) add('Quest items', GHOST[k] || k); });
    safe(() => { if (G.yarn && G.yarn.length) add('Collectibles', 'Yarn balls', String(G.yarn.length)); });
    for (const fn of S.extra) safe(() => { for (const r of fn() || []) add(r.sec || 'Other', r.label, r.sub || ''); });
    return out;
  }
  function bagHTML() {
    let s = `<div class="cash">$${A.G.cash | 0}</div>`;
    let use = []; try { use = A.fishing.bagRows(); } catch (e) { /* no fishing */ }
    if (use.length) { s += '<h4>USE</h4>'; for (const u of use) s += `<div class="use${S.nsel === S.sel ? ' sel' : ''}" data-i="${S.nsel++}" data-use="${esc(u.label)}"><span>${esc(u.label)}</span><small>${esc(u.price || '')}</small></div>`; }
    const list = items();
    if (!list.length && !use.length) return s + '<div class="none">Pockets empty. Earl at the Bait &amp; Tackle sells rods and worms.</div>';
    const secs = [];
    for (const r of list) if (!secs.includes(r.sec)) secs.push(r.sec);
    for (const sec of secs) { s += `<h4>${esc(sec.toUpperCase())}</h4>`; for (const r of list) if (r.sec === sec) s += `<div class="it"><span>${esc(r.label)}</span><small>${esc(r.sub)}</small></div>`; }
    return s;
  }
  function mapHTML() {
    const G = A.G, c = A.quests.check ? A.quests.check() : null;
    let s = `<div class="bigbtn${S.sel === 0 ? ' sel' : ''}" data-i="${S.nsel++}">OPEN TOWN MAP</div>`;
    if (c && c.label) s += `<div class="none">Waypoint: ${esc(c.label)}</div>`;
    if (G.mark) s += '<div class="none">Your marker is set (purple star).</div>';
    return s + `<div class="none">${A.isTouch ? 'The MAP button works too.' : 'N opens it straight away.'}</div>`;
  }
  let scrolled = null;
  function render(now) {
    if (!S.open) return;
    if (!now && S.t > 0) return;
    S.t = 0.25;   // live, 4 times a second
    for (const t of tabs) setClass(t, 'on', t.dataset.t === S.tab);
    const c = A.G.clock || 0, hh = Math.floor(c) % 24, mm = Math.floor((c % 1) * 60);
    setText(clk, `${(hh % 12) || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`);
    S.nsel = 0;
    const html = S.tab === 'tasks' ? tasksHTML() : S.tab === 'bag' ? bagHTML() : mapHTML();
    if (S.nsel && S.sel >= S.nsel) { S.sel = S.nsel - 1; return render(true); }
    setHTML(body, html);
    setText(hint, A.isTouch ? 'Tap to use · PHONE puts it away' : '←→ tab · ↑↓ pick · Enter use · Tab close');
    const sel = body.querySelector('.sel'); if (sel && scrolled !== S.tab + S.sel) { scrolled = S.tab + S.sel; if (S.sel === 0) body.scrollTop = 0; else if (sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' }); }
  }

  return {
    S,
    open, close, toggle,
    get isOpen() { return S.open; },
    /** Extra bag rows from another module: fn() -> [{ sec, label, sub }]. */
    addItems(fn) { S.extra.push(fn); },
    /** Keys, early in the frame (before the pause menu, map and the player read them). */
    input() {
      const { hit, pressed, keys } = A;
      const canOpen = !busy() && !(A.fishing && A.fishing.menuOpen && A.fishing.menuOpen()) && !(A.quests && A.quests.isOpen);
      if (hit('tab') && (S.open || canOpen)) { toggle(); pressed.delete('tab'); }
      if (!S.open) return;
      if (hit('arrowleft', 'arrowright')) { const i = TABS.indexOf(S.tab); setTab(TABS[(i + (hit('arrowright') ? 1 : TABS.length - 1)) % TABS.length]); }
      else if (hit('arrowup')) { S.sel = Math.max(0, S.sel - 1); render(true); if (A.Sfx) A.Sfx.blip(440); }
      else if (hit('arrowdown')) { S.sel++; render(true); if (A.Sfx) A.Sfx.blip(440); }
      else if (hit('enter')) act(body.querySelector(`[data-i="${S.sel}"]`));
      // the arrows and Enter belong to the phone while it is up: Goobles walks and drives on WASD
      for (const k of ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'enter']) { pressed.delete(k); keys.delete(k); }
    },
    /** Every frame, after quests.swapIn() wrote #objective. */
    update(dt) {
      if (S.open && busy()) close();
      S.t -= dt; render(false);
      // objective flash: only when the step text really changes (digits ignored: timers and distances tick)
      const o = A.hud.obj, txt = (o.textContent || '').trim(), key = txt.replace(/\d+/g, '#');
      if (key !== S.lastKey) {
        if (txt && S.lastKey !== null) { S.flashT = FLASH; if (!S.open) S.ping = true; }
        else if (txt && S.lastKey === null) S.flashT = FLASH;   // first objective of the session
        S.lastKey = key;
      }
      if (S.flashT > 0) S.flashT -= dt;
      setClass(o, 'flash', S.flashT > 0 && !!txt);
      if (btn) { setClass(btn, 'ping', S.ping && !S.open); setClass(btn, 'on', S.open); }
    },
  };
}
