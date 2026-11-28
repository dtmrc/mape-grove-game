// Touch driving layout (diet 2026-11-28: "need better mobile driving controls").
// On a touch screen, getting into a car swaps the on-foot stick + JUMP/PAW/USE for a driving layout:
//   left:  steering. DRAG (default): put a thumb down anywhere in the steer zone and slide sideways; the touch-down
//          point is the centre, so there's no aiming for a knob, and the centre follows the thumb past full lock so
//          steering back is always the same distance. BUTTONS: big < > buttons. TILT: tilt the phone like a wheel
//          (tap the zone to re-centre). Pick in pause > SETTINGS > Touch steering.
//   right: GAS and BRAKE (brake holds, then reverses) pedals you can slide a thumb between, DRIFT (handbrake),
//          HORN and EXIT. Speedometer + radio stay in #dash. Placement lives in the touch layout block in
//          src/style.css (body.driving rules); QA suite 21-touchui checks it at phone sizes.
// Input goes through the same paths as the keyboard: game.js updatePlayer reads steer / thr when held(), the
// handbrake is the 'b' key, horn 'h', exit 'e'. Per frame: one class check and a knob transform only on change.
import { loadSettings } from './ui.js';

export const TOUCHDRIVE_ENABLED = true;
const MODES = ['drag', 'buttons', 'tilt'];

export function makeTouchDrive({ P, keys, pressed, touch, isTouch }) {
  const el = document.createElement('div'); el.id = 'drivui';
  el.innerHTML = '<div id="dsteer"><i id="dknob"></i><span>STEER</span></div>'
    + '<button id="dleft">&#9664;</button><button id="dright">&#9654;</button>'
    + '<div id="dbrake" class="pedal">BRAKE<small>REV</small></div><div id="dgas" class="pedal">GAS</div>'
    + '<button id="dhand">DRIFT</button><button id="dhorn">HORN</button><button id="dexit">EXIT</button>';
  document.body.append(el);
  const $ = (id) => el.querySelector('#' + id);
  const zone = $('dsteer'), knob = $('dknob'), zlabel = zone.querySelector('span'), gas = $('dgas'), brake = $('dbrake'), hand = $('dhand');
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'click', 'contextmenu']) el.addEventListener(ev, (e) => e.stopPropagation());

  let mode = MODES.includes(loadSettings().steer) ? loadSettings().steer : 'drag';
  const S = { steer: 0, gas: false, brake: false, hand: false, lr: 0, held: false };
  let shown = false, knobX = NaN, qaTouch = false;

  // ---- drag steering: centre = touch-down point, full lock at R px, centre follows the thumb past full lock
  const R = 58, DEAD = 4;
  let sp = null; // { id, x0 }
  const curve = (s) => 0.45 * s + 0.55 * s * Math.abs(s); // fine near centre, full lock at the edge
  zone.addEventListener('pointerdown', (e) => {
    stop(e);
    if (mode === 'tilt') { tilt.zero = null; return; } // tap = re-centre
    if (mode !== 'drag' || sp) return;
    sp = { id: e.pointerId, x0: e.clientX }; try { zone.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
    zone.classList.add('on'); steerAt(e.clientX);
  });
  zone.addEventListener('pointermove', (e) => { if (sp && e.pointerId === sp.id) steerAt(e.clientX); });
  const endSteer = (e) => { if (sp && (!e || e.pointerId === sp.id)) { sp = null; S.steer = 0; zone.classList.remove('on'); } };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, endSteer);
  function steerAt(x) {
    let d = x - sp.x0;
    if (d > R) { sp.x0 = x - R; d = R; } else if (d < -R) { sp.x0 = x + R; d = -R; }
    const a = Math.abs(d) < DEAD ? 0 : (d - Math.sign(d) * DEAD) / (R - DEAD);
    S.steer = -curve(a); // + = left
  }

  // ---- < > buttons
  const lrHeld = { dleft: null, dright: null };
  for (const id of ['dleft', 'dright']) {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { stop(e); lrHeld[id] = e.pointerId; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } });
    const up = (e) => { if (lrHeld[id] === e.pointerId) { lrHeld[id] = null; b.classList.remove('on'); } };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
  }

  // ---- tilt: angle of gravity in the screen plane, relative to where the phone was when driving started
  // (relative angles don't care about the screen orientation or iOS's flipped accelerometer signs)
  const tilt = { on: false, a: 0, zero: null, gx: 0, gy: 0, ok: false };
  const onMotion = (e) => {
    const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
    tilt.gx += (g.x - tilt.gx) * 0.35; tilt.gy += (g.y - tilt.gy) * 0.35;
    if (Math.hypot(tilt.gx, tilt.gy) < 3) return; // phone lying flat: keep the last angle
    tilt.a = Math.atan2(tilt.gx, tilt.gy); tilt.ok = true;
    if (tilt.zero == null) tilt.zero = tilt.a;
  };
  function setTilt(on) {
    if (on === tilt.on) return;
    tilt.on = on; tilt.zero = null;
    if (on) addEventListener('devicemotion', onMotion); else removeEventListener('devicemotion', onMotion);
  }
  addEventListener('orientationchange', () => { tilt.zero = null; });
  const tiltSteer = () => {
    if (!tilt.ok || tilt.zero == null) return 0;
    let d = tilt.a - tilt.zero; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    const deg = d * 57.3, a = Math.abs(deg) < 2 ? 0 : Math.max(-1, Math.min(1, (deg - Math.sign(deg) * 2) / 24));
    return curve(a); // clockwise (right side down) = right = negative steer
  };

  // ---- pedals: one handler for both, a thumb can slide from GAS to BRAKE and back
  const pedalPtr = new Map(); // pointerId -> 'gas' | 'brake' | null
  let rects = null;
  const inside = (q, x, y, m) => x >= q.left - m && x <= q.right + m && y >= q.top - m && y <= q.bottom + m;
  const which = (x, y) => { if (!rects) rects = { gas: gas.getBoundingClientRect(), brake: brake.getBoundingClientRect() }; return inside(rects.gas, x, y, 6) ? 'gas' : inside(rects.brake, x, y, 6) ? 'brake' : null; };
  const pedals = () => { let g = false, b = false; for (const v of pedalPtr.values()) { if (v === 'gas') g = true; else if (v === 'brake') b = true; } S.gas = g; S.brake = b; gas.classList.toggle('on', g); brake.classList.toggle('on', b); };
  for (const p of [gas, brake]) {
    p.addEventListener('pointerdown', (e) => { stop(e); rects = null; pedalPtr.set(e.pointerId, p === gas ? 'gas' : 'brake'); try { p.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } pedals(); });
    p.addEventListener('pointermove', (e) => { if (pedalPtr.has(e.pointerId)) { pedalPtr.set(e.pointerId, which(e.clientX, e.clientY)); pedals(); } });
    const up = (e) => { if (pedalPtr.delete(e.pointerId)) pedals(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(ev, up);
  }
  addEventListener('resize', () => { rects = null; });

  // ---- DRIFT (hold = handbrake key 'b'), HORN, EXIT (taps = 'h' / 'e', same as the keyboard)
  let handId = null;
  hand.addEventListener('pointerdown', (e) => { stop(e); handId = e.pointerId; S.hand = true; keys.add('b'); hand.classList.add('on'); try { hand.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } });
  const handUp = (e) => { if (e && e.pointerId !== handId) return; handId = null; if (S.hand) keys.delete('b'); S.hand = false; hand.classList.remove('on'); };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) hand.addEventListener(ev, handUp);
  for (const [id, k] of [['dhorn', 'h'], ['dexit', 'e']]) {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { stop(e); pressed.add(k); b.classList.add('on'); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => b.classList.remove('on'));
  }

  function releaseAll() {
    sp = null; S.steer = 0; lrHeld.dleft = lrHeld.dright = null; pedalPtr.clear(); pedals(); handUp();
    for (const b of el.querySelectorAll('.on')) b.classList.remove('on');
  }
  function applyMode() {
    document.body.classList.toggle('steer-buttons', mode === 'buttons');
    zlabel.textContent = mode === 'tilt' ? 'TILT · TAP TO CENTRE' : 'STEER';
    zone.classList.toggle('tilt', mode === 'tilt');
    setTilt(shown && mode === 'tilt');
  }
  applyMode();

  const api = {
    el,
    get mode() { return mode; },
    /** pause > SETTINGS > Touch steering (ui.js). Called from the tap, so iOS will show its motion permission prompt. */
    setMode(m) {
      if (!MODES.includes(m)) return;
      mode = m; releaseAll(); applyMode();
      if (m === 'tilt' && typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().catch(() => {});
    },
    /** true while the driving layout has any input to give (then game.js takes steer / thr from here) */
    held() { return S.held; },
    qaTouch(b) { qaTouch = !!b; }, // QA suite 30-touchdrive: headless Chromium is not a touch screen
    get steer() { return S.steer; },
    get thr() { return S.brake ? -1 : S.gas ? 1 : 0; },
    update() {
      const on = TOUCHDRIVE_ENABLED && (isTouch || qaTouch) && !!P.car && !P.car.dead;
      if (on !== shown) {
        shown = on; document.body.classList.toggle('driving', on); releaseAll(); touch.active = false; touch.x = touch.y = 0; // the hidden stick can't see its finger lift rects = null; tilt.zero = null; setTilt(on && mode === 'tilt');
      }
      if (!shown) { S.held = false; return; }
      if (mode === 'buttons') S.steer = (lrHeld.dleft != null ? 1 : 0) - (lrHeld.dright != null ? 1 : 0);
      else if (mode === 'tilt') S.steer = tiltSteer();
      S.held = !!(sp || S.gas || S.brake || S.steer || mode === 'tilt' || lrHeld.dleft != null || lrHeld.dright != null);
      const kx = Math.round(-S.steer * 40);
      if (kx !== knobX) { knobX = kx; knob.style.transform = `translate(calc(-50% + ${kx}px), -50%)`; }
    },
  };
  window.__TD = api;
  return api;
}
