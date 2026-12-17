// Pause menu (Esc / Start / the ⏸ touch button), settings, controls help and the full-town map (N / Back / MAP).
// game.js creates it once (makeUI) and ticks ui.update(dt) every frame BEFORE the simulation step, so a pause
// takes effect the same frame. All input arrives through the shared keys/pressed sets (keyboard, touch buttons
// and gamepad.js all feed those) and the menu deletes the keys it consumes, so nothing leaks into the game.
// Settings persist in one localStorage key; fx.js reads the weather flag from it at startup on its own.
import { Sfx } from './sfx.js';
import { listRows, openHotkeys } from './hotkeys.js';

export const SETTINGS_KEY = 'maple-grove-offleash-settings';
export function loadSettings() { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null') || {}; } catch (e) { return {}; } }

const TOUCH_HELP = [['Stick', 'move (push to the edge: sprint)'], ['In a car', 'slide on STEER, GAS / BRAKE pedals, DRIFT handbrake'], ['Drag the screen', 'look around'], ['JUMP', 'jump (tap again in the air)'], ['PAW', 'paw swipe'], ['USE', 'talk, get in or out'], ['BAG', 'fishing bag'], ['PAUSE / MAP', 'pause menu, town map']];
const PAD_HELP = [['Left stick', 'move, or drive'], ['Right stick', 'look'], ['A / Cross', 'jump, handbrake'], ['X / Square', 'paw swipe'], ['Y / Triangle', 'talk, get in or out'], ['B / Circle', 'sprint, or handbrake in a car'], ['RB / LB', 'horn, holster'], ['Start / Back', 'pause, town map'], ['D-pad', 'menus']];
// district label spots (world metres); each is checked against districtAt at startup so a moved border just drops the label
const DISTRICT_LABELS = [['Hollow Woods', -130, 40], ["Nana's Place", -98, 28], ['Chapel Hill', -85, -24], ['Maple Grove Estates', -80, -85], ['Lake Juniper', -18, 95], ['Maple Grove High', 100, -60], ['Old Mill Farm', 16, -90], ['Pine Hollow', 95, 70], ['Downtown Maple Grove', 0, 0]];
const LEGEND = [['#fff', 'You'], ['#5fd0ff', 'RV (save)'], ['#ffd23f', 'Job'], ['#ff3b6b', 'Waypoint'], ['#c77dff', 'Your marker'], ['#7fe07f', 'Quik Stop gas'], ['#3a78c8', 'Suds N Paws'], ['#3ab0a0', "Earl's Bait & Tackle"], ['#1e2a44', 'Maple Grove PD']];

export function makeUI(o) {
  const { G, P, keys, pressed, touch, hit, fx, mapImg, MAP_HALF, places, giverMarks, districtAt, isTouch, RES, getRes, setRes, gfx = {}, setInvert, toast, px, pz, yaw, mission, dev, setMark } = o;
  const S = { sound: true, music: true, res: getRes(), weather: !!fx.weatherOn, invert: false, dev: false, aa: !window.QA, shadows: true, crt: false, fps: false, steer: 'drag', ...loadSettings() };
  // graphics defaults changed on 2026-11-27 (sharper picture): take the new default height once, then keep the player's choice
  if (S.gfxv !== 2) { S.gfxv = 2; S.res = getRes(); S.resManual = false; }
  if (!RES[S.res]) S.res = getRes();
  const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(S)); } catch (e) { /* storage blocked */ } };
  const titled = () => document.body.classList.contains('titled');
  const bagOpen = () => !!(window.__G && window.__G.fishing && window.__G.fishing.menuOpen());

  // ---------- apply persisted settings ----------
  if (Sfx.isOn() !== !!S.sound) Sfx.toggle();
  fx.mute(!S.sound); window.__pdMute = !S.sound;
  if (S.res !== getRes() || S.resManual) setRes(S.res, !!S.resManual);
  gfx.aa?.(!!S.aa); gfx.crt?.(!!S.crt); if (S.fps) gfx.fps?.(true); if (!S.shadows) gfx.shadows?.(false);
  fx.setWeather(!!S.weather);
  setInvert(!!S.invert);
  function markDev() {
    for (const b of document.querySelectorAll('#title .card button')) if (b.textContent === 'WORLD EDITOR') b.classList.add('devonly');
    for (const r of document.querySelectorAll('#title table tr')) if (r.cells[0] && r.cells[0].textContent === '`') r.classList.add('devonly');
    document.body.classList.toggle('nodev', !S.dev);
  }
  markDev();

  // ---------- DOM ----------
  const pause = document.createElement('div'); pause.id = 'pause'; document.body.appendChild(pause);
  const bigmap = document.createElement('div'); bigmap.id = 'bigmap';
  bigmap.innerHTML = `<div class="card"><h1>MAPLE GROVE</h1><canvas></canvas><div class="legend">${LEGEND.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}</div><div class="mkhint"></div><div class="item" data-a="close">CLOSE</div><div class="hint">${isTouch ? '' : 'N or Esc closes'}</div></div>`;
  document.body.appendChild(bigmap);
  const mcv = bigmap.querySelector('canvas'), mctx = mcv.getContext('2d');
  for (const el of [pause, bigmap]) el.addEventListener('pointerdown', (e) => e.stopPropagation());
  bigmap.querySelector('.item').addEventListener('click', () => setMap(false));
  // your own marker: click / tap the town map to drop it, tap it again (or press C) to remove it
  const mkhint = bigmap.querySelector('.mkhint');
  const markHint = () => { mkhint.textContent = G.mark ? (isTouch ? 'Tap your marker to remove it, or tap elsewhere to move it' : 'Click your marker (or press C) to remove it · click elsewhere to move it') : (isTouch ? 'Tap the map to set a marker' : 'Click the map to set a marker'); };
  mcv.addEventListener('click', (e) => {
    if (!setMark) return;
    const r = mcv.getBoundingClientRect(), W = mcv.width, k = W / (2 * MAP_HALF);
    const cx = (e.clientX - r.left) * W / r.width, cy = (e.clientY - r.top) * W / r.height;
    const x = cx / k - MAP_HALF, z = cy / k - MAP_HALF;
    if (G.mark && Math.hypot((G.mark.x + MAP_HALF) * k - cx, (G.mark.z + MAP_HALF) * k - cy) < Math.max(12, W / 40)) { setMark(null); Sfx.blip(330); }
    else { setMark(x, z); Sfx.blip(760); }
    markHint(); drawBig();
  });
  document.getElementById('minimap')?.addEventListener('click', () => { if (!titled() && !M.open) setMap(!M.map); });
  // desktop controls list: the rows of src/js/hotkeys.js that have a short text (? draws all of them)
  const keyRows = () => listRows();
  const table = (rows) => `<table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
  const SETTINGS = [
    { k: 'sound', label: 'Sound', vals: [true, false], text: (v) => (v ? 'ON' : 'OFF') },
    { k: 'music', label: 'Music', vals: [true, false], text: (v) => (v ? 'ON' : 'OFF') }, // music.js
    { k: 'res', label: 'Render height', vals: RES.map((_, i) => i), text: (v) => `${RES[v]}p` },
    { k: 'aa', label: 'Smooth edges', vals: [true, false], text: (v) => (v ? 'ON' : 'OFF') },
    { k: 'shadows', label: 'Shadows', vals: [true, false], text: (v) => (v ? 'ON' : 'OFF') },
    { k: 'crt', label: 'CRT filter', vals: [false, true], text: (v) => (v ? 'ON' : 'OFF') },
    { k: 'fps', label: 'Show FPS', vals: [false, true], text: (v) => (v ? 'ON' : 'OFF') },
    { k: 'weather', label: 'Weather', vals: [false, true], text: (v) => (v ? 'ON' : 'OFF') },
    { k: 'invert', label: 'Invert look', vals: [false, true], text: (v) => (v ? 'ON' : 'OFF') },
    ...(isTouch ? [{ k: 'steer', label: 'Touch steering', vals: ['drag', 'buttons', 'tilt'], text: (v) => ({ drag: 'SLIDE', buttons: 'BUTTONS', tilt: 'TILT' })[v] || 'SLIDE' }] : []), // touchdrive.js
    { k: 'dev', label: 'Dev tools', vals: [false, true], text: (v) => (v ? 'SHOWN' : 'HIDDEN') },
  ];
  const M = { open: false, view: 'main', sel: 0, map: false, mapT: 0, tabHold: false, items: [] };
  function render() {
    let h = '<div class="card"><h1>PAUSED<span>OFF LEASH</span></h1>';
    if (M.view === 'main') h += ['RESUME', 'QUESTS', 'CONTROLS', 'SETTINGS', 'RETURN TO TITLE'].map((t) => `<div class="item" data-a="${t}">${t}</div>`).join('');
    else if (M.view === 'controls') h += `<div class="cols"><div><h2>KEYBOARD</h2>${table(keyRows())}</div><div><h2>TOUCH</h2>${table(TOUCH_HELP)}</div><div><h2>GAMEPAD</h2>${table(PAD_HELP)}</div></div>${isTouch ? '' : '<div class="item" data-a="KEYS">ALL KEYS (?)</div>'}<div class="item" data-a="BACK">BACK</div>`;
    else h += SETTINGS.map((s) => `<div class="item set" data-k="${s.k}"><span>${s.label}</span><b>&lt; ${s.text(S[s.k])} &gt;</b></div>`).join('') + '<div class="item" data-a="BACK">BACK</div>';
    h += `<div class="hint">${isTouch ? 'Tap an item' : 'W/S or arrows choose · Enter or E confirm · Esc back'}</div></div>`;
    pause.innerHTML = h; pause.classList.toggle('wide', M.view === 'controls');
    M.items = [...pause.querySelectorAll('.item')];
    M.sel = Math.max(0, Math.min(M.items.length - 1, M.sel));
    M.items.forEach((el, i) => el.classList.toggle('sel', i === M.sel));
  }
  pause.addEventListener('click', (e) => { const it = e.target.closest('.item'); if (!it) return; M.sel = M.items.indexOf(it); activate(it, 1); });
  function setView(v) { M.view = v; M.sel = 0; render(); Sfx.blip(520); }
  function change(k, dir) {
    const s = SETTINGS.find((x) => x.k === k), i = s.vals.indexOf(S[k]), v = s.vals[(i + dir + s.vals.length) % s.vals.length];
    S[k] = v; save(); Sfx.blip(660);
    if (k === 'sound') { if (Sfx.isOn() !== v) Sfx.toggle(); fx.mute(!v); window.__pdMute = !v; }
    if (k === 'res') { S.resManual = true; save(); setRes(v, true); }
    if (k === 'aa' || k === 'crt' || k === 'shadows' || k === 'fps') gfx[k]?.(v);
    if (k === 'weather') fx.setWeather(v);
    if (k === 'invert') setInvert(v);
    if (k === 'steer') window.__TD?.setMode(v); // touchdrive.js
    if (k === 'dev') { markDev(); toast(v ? 'Dev tools shown: F2 panel, F3 editor, ` time menu' : 'Dev tools hidden (shortcuts still work)', 3); }
    render();
  }
  function activate(it, dir = 1) {
    if (!it) return;
    if (it.dataset.k) return change(it.dataset.k, dir);
    const a = it.dataset.a;
    if (a === 'RESUME') setPaused(false);
    else if (a === 'QUESTS') { setPaused(false); window.__G?.quests?.open(); } // quests
    else if (a === 'CONTROLS') setView('controls');
    else if (a === 'KEYS') { setPaused(false); openHotkeys(); } // hotkeys: drawn keyboard map
    else if (a === 'SETTINGS') setView('settings');
    else if (a === 'BACK') setView('main');
    else if (a === 'RETURN TO TITLE') location.reload();
  }
  function setPaused(on) {
    if (on === M.open) return;
    if (on && M.map) setMap(false);
    M.open = on; pause.classList.toggle('open', on); document.body.classList.toggle('menu', on || M.map);
    if (on) { G.paused = true; try { document.exitPointerLock?.(); } catch (e) { /* ignore */ } M.view = 'main'; M.sel = 0; render(); Sfx.blip(520); }
    else { G.paused = false; P.lock = Math.max(P.lock || 0, 0.3); Sfx.blip(440); }
  }
  function setMap(on) {
    if (on === M.map) return;
    if (on && M.open) return;
    M.map = on; bigmap.classList.toggle('open', on); G.paused = on; document.body.classList.toggle('menu', on || M.open);
    if (on) { try { document.exitPointerLock?.(); } catch (e) { /* ignore */ } fitMap(); markHint(); drawBig(); Sfx.blip(520); } else { P.lock = Math.max(P.lock || 0, 0.3); Sfx.blip(440); }
  }
  function fitMap() { const s = Math.max(180, Math.min(innerWidth - 40, innerHeight - 190)); if (mcv.width !== s) mcv.width = mcv.height = s; }
  const labels = DISTRICT_LABELS.filter(([n, x, z]) => !districtAt || districtAt(x, z) === n);
  function drawBig() {
    const W = mcv.width, k = W / (2 * MAP_HALF), X = (x) => (x + MAP_HALF) * k, g = mctx, t = performance.now() / 1000;
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, W); g.drawImage(mapImg, 0, 0, W, W);
    const fs = Math.max(11, Math.round(W / 42));
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = `${fs}px VT323, monospace`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.fillStyle = '#f4efe0';
    for (const [n, x, z] of labels) { g.strokeText(n.toUpperCase(), X(x), X(z)); g.fillText(n.toUpperCase(), X(x), X(z)); }
    const dot = (x, z, col, r, txt, tcol = '#000') => {
      g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(X(x), X(z), r, 0, 7); g.fill(); g.stroke();
      if (txt) { g.fillStyle = tcol; g.font = `bold ${Math.round(r * 1.3)}px monospace`; g.fillText(txt, X(x), X(z) + 1); }
    };
    const r = Math.max(5, W / 90);
    if (places.quik) dot(places.quik.x + 3, places.quik.z + 7.5, '#7fe07f', r, 'G');
    if (places.wash) dot(places.wash.x, places.wash.z, '#3a78c8', r, 'W', '#fff');
    dot(-73.8, 55.2, '#3ab0a0', r, 'B'); // Earl's bait shop (fishing.js SHOP.mark)
    if (places.station) dot(places.station.x, places.station.z, '#1e2a44', r, 'PD', '#fff');
    if (!mission()) for (const [id, m] of Object.entries(giverMarks)) if (m.visible) dot(m.position.x, m.position.z, '#ffd23f', r * 1.1, id[0].toUpperCase());
    dot(places.rv.x, places.rv.z, '#5fd0ff', r, 'H');
    const qc = window.__G && window.__G.quests ? window.__G.quests.check() : G.check; if (qc) dot(qc.x, qc.z, qc.col || '#ff3b6b', r * (1 + 0.3 * Math.sin(t * 6)), '!', '#fff');
    if (G.mark) { // dashed line from you to your marker, then the pin
      g.save(); g.setLineDash([6, 5]); g.lineDashOffset = -t * 20; g.strokeStyle = '#c77dff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(px()), X(pz())); g.lineTo(X(G.mark.x), X(G.mark.z)); g.stroke(); g.restore();
      dot(G.mark.x, G.mark.z, '#c77dff', r * (1.15 + 0.2 * Math.sin(t * 5)), 'M', '#fff');
    }
    g.save(); g.translate(X(px()), X(pz())); g.rotate(-yaw() + Math.PI); g.scale(r / 5, r / 5);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 2.5); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  // touch buttons (index.html #menubtns): on click, not pointerdown, so the tap's click can't land on the overlay that opens under the finger
  document.getElementById('pausebtn')?.addEventListener('click', () => { if (!titled()) setPaused(!M.open); });
  document.getElementById('mapbtn')?.addEventListener('click', () => { if (!titled()) setMap(!M.map); });
  // key defaults the browser would otherwise act on (Tab focus walk, Space/Enter clicking a focused button)
  addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key === 'Escape' || (M.open && (e.key === ' ' || e.key === 'Enter'))) e.preventDefault(); });
  addEventListener('resize', () => { if (M.map) { fitMap(); drawBig(); } });

  const eat = (...k) => { for (const x of k) pressed.delete(x); };
  return {
    get open() { return M.open || M.map; },
    get paused() { return M.open; },
    get mapOpen() { return M.map; },
    settings: S,
    togglePause() { if (!titled()) setPaused(!M.open); },
    toggleMap() { if (!titled()) setMap(!M.map); },
    update(dt) {
      // keep the file in step with the P (resolution) and M (sound) hotkeys
      if (getRes() !== S.res) { S.res = getRes(); save(); }
      if (Sfx.isOn() !== !!S.sound) { S.sound = Sfx.isOn(); window.__pdMute = !S.sound; save(); }
      if (titled()) return;
      if (M.open) {
        if (hit('escape', 'q')) { if (M.view === 'main') setPaused(false); else setView('main'); }
        else if (hit('w', 'arrowup')) { M.sel = (M.sel - 1 + M.items.length) % M.items.length; render(); Sfx.blip(440); }
        else if (hit('s', 'arrowdown')) { M.sel = (M.sel + 1) % M.items.length; render(); Sfx.blip(440); }
        else if (hit('a', 'arrowleft')) { if (M.items[M.sel] && M.items[M.sel].dataset.k) activate(M.items[M.sel], -1); }
        else if (hit('d', 'arrowright')) { if (M.items[M.sel] && M.items[M.sel].dataset.k) activate(M.items[M.sel], 1); }
        else if (hit('e', 'f', 'enter', ' ', 'punch')) activate(M.items[M.sel], 1);
        eat('escape', 'q', 'e', 'f', 'enter', ' ', 'punch', 'w', 's', 'a', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab');
        return;
      }
      if (M.map) {
        drawBig();
        // an N tap toggles the map, an N hold (wall clock, not the capped frame dt) closes it on release
        if (hit('n', 'tab', 'escape', 'q') || (M.tabHold && !keys.has('n') && performance.now() - M.mapT > 450)) setMap(false);
        if (!keys.has('n')) M.tabHold = false;
        if (hit('c', 'delete', 'backspace') && G.mark && setMark) { setMark(null); Sfx.blip(330); markHint(); }
        eat('n', 'tab', 'escape', 'q', 'c', 'delete', 'backspace');
        return;
      }
      if (hit('escape') && !bagOpen() && !(dev && dev().editing)) { setPaused(true); eat('escape'); }
      else if (hit('n') && !bagOpen() && !(dev && dev().editing)) { setMap(true); M.mapT = performance.now(); M.tabHold = true; eat('n'); } // Tab is the phone (phone.js) since 2026-12-17
    },
  };
}
