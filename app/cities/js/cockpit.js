// תא הנהג, כמו בסימולטור הראשי (app/js/sim.js): לוח המחוונים, ההגה, המראות, היד של הבוחן, המבט והכפתורים.
import * as T from 'three';
import { gaze, TURN } from '../../js/feel.js';
import { createWheel } from '../../js/wheel.js';
const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), $ = id => document.getElementById(id), M = c => new T.MeshLambertMaterial({ color: c });
const box = (w, h, d, c, x, y, z, p) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), M(c)); m.position.set(x, y, z); p.add(m); return m };
const SEE = { L: 30, C: 24, R: 34 };

export function createCockpit({ S, R, st, ego, on, act }) {
  const cab = new T.Group(); cab.rotation.order = 'YXZ'; S.add(cab); const sus = { p: 0, vp: 0 };
  box(1.9, .3, .7, 0x1a1b1e, 0, .74, -1.0, cab); box(1.9, .06, 1, 0x1a1b1e, 0, 1.9, -.5, cab);
  for (const px of [-.95, .95]) { const p = box(.08, .9, .08, 0x1a1b1e, px, 1.42, -1, cab); p.rotation.x = -.5 }
  box(.06, .45, 1.6, 0x26272b, -.98, .85, .1, cab); box(.06, .45, 1.6, 0x26272b, .98, .85, .1, cab); box(1.8, .1, 1.6, 0x23a55a, 0, .68, -2.1, cab);
  const wheel = new T.Mesh(new T.TorusGeometry(.17, .022, 8, 24), M(0x0d0e10)); wheel.position.set(-.4, .98, -.62); wheel.rotation.x = -.35; cab.add(wheel); box(.31, .035, .02, 0x23262d, 0, 0, 0, wheel); box(.035, .16, .02, 0x23262d, 0, -.08, 0, wheel); box(.09, .07, .03, 0x23262d, 0, 0, .005, wheel);
  { const m = new T.Mesh(new T.TorusGeometry(.17, .0235, 8, 6, .22), M(0xffc917)); m.rotation.z = Math.PI / 2 - .11; wheel.add(m) } // סימון צהוב למעלה, כדי שרואים לאן ההגה מסובב
  // היד של הבוחן מגיעה מהמושב הימני, נסגרת על ההגה ונשארת צמודה אליו כשהוא מסתובב
  const hand = new T.Group(), fist = new T.Group(), arm = new T.Group(), SKIN = 0xc98f68; hand.visible = false; cab.add(hand); hand.add(fist, arm);
  { const cap = (r, l, c, x, y, z, rz, rx, p) => { const m = new T.Mesh(new T.CapsuleGeometry(r, l, 4, 10), M(c)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); p.add(m) }, palm = new T.Mesh(new T.SphereGeometry(.05, 14, 10), M(SKIN)); palm.scale.set(1.05, 1.1, .62); palm.position.set(.05, 0, .022); fist.add(palm);
    for (let i = 0; i < 4; i++) cap(.0125, .046, SKIN, -.006, .036 - i * .025, .02, Math.PI / 2 + .1 * (1.5 - i), 0, fist); cap(.0135, .04, SKIN, .012, .05, .034, .75, 0, fist);
    cap(.034, .2, SKIN, 0, .12, 0, 0, 0, arm); cap(.056, .62, 0x5a6170, 0, .55, 0, 0, 0, arm); cap(.06, .012, 0x474d5a, 0, .235, 0, 0, 0, arm) }
  const UP = new T.Vector3(0, 1, 0), hA = new T.Vector3(), hB = new T.Vector3(.72, 1.2, .12), hR = new T.Vector3(.5, 1.02, -.3), hD = new T.Vector3(), hE = new T.Euler();
  function drawHand() { const k = st.hk || 0; hand.visible = k > .01; if (!hand.visible) return; const e = k * k * (3 - 2 * k), a = (st.hd > 0 ? 1.6 : 1) + wheel.rotation.z;
    hA.set(.17 * Math.cos(a), .17 * Math.sin(a), .012).applyEuler(hE.set(-.35, 0, 0)).add(wheel.position); hA.lerpVectors(hR, hA, e); hA.y += .07 * Math.sin(Math.PI * e); fist.position.copy(hA); fist.rotation.set(-.35, 0, (a - .35) * e);
    hD.copy(hB).sub(hA).normalize(); arm.position.copy(hA).addScaledVector(hD, .035); arm.quaternion.setFromUnitVectors(UP, hD) }
  // מראות
  const mirrors = []; function mirror(name, w, h, pos, cpos, yaw, fov, ry) { const rt = new T.WebGLRenderTarget(224, Math.round(224 * h / w)), cam = new T.PerspectiveCamera(fov, w / h, .3, 260);
    rt.texture.wrapS = T.RepeatWrapping; rt.texture.repeat.x = -1; const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: rt.texture, fog: false })); m.position.copy(pos); m.rotation.y = ry; cab.add(m);
    const fr = new T.Mesh(new T.PlaneGeometry(w + .05, h + .05), new T.MeshBasicMaterial({ color: 0x111111 })); fr.position.copy(pos); fr.rotation.y = ry; fr.translateZ(-.005); cab.add(fr); mirrors.push({ name, rt, cam, m, fr, pos, cpos, yaw, last: -99 }) }
  mirror('L', .28, .18, new T.Vector3(-1.12, 1.24, -.72), new T.Vector3(-1.15, 1.2, -.7), Math.PI - .14, 38, .5);
  mirror('R', .28, .18, new T.Vector3(1.12, 1.24, -.72), new T.Vector3(1.15, 1.2, -.7), Math.PI + .14, 38, -.5);
  mirror('C', .34, .1, new T.Vector3(0, 1.6, -.74), new T.Vector3(0, 1.45, -.3), Math.PI, 42, 0);
  const cam = new T.PerspectiveCamera(72, 1, .2, 16000), HEAD = new T.Vector3(-.4, 1.35, .05); S.add(cam);
  // מצלמת רוורס
  const rcamT = new T.WebGLRenderTarget(320, 180), rcamC = new T.PerspectiveCamera(110, 16 / 9, .3, 80), hud = new T.Scene(), oc = new T.OrthographicCamera(0, 1, 1, 0, -1, 1); rcamT.texture.wrapS = T.RepeatWrapping; rcamT.texture.repeat.x = -1; const rq = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: rcamT.texture })); hud.add(rq);

  // ---------- קלט
  const inp = { gas: 0, brake: 0, stL: 0, stR: 0, lookYaw: 0, lookPitch: 0, dragYaw: 0, dragPitch: 0, gyroYaw: 0, gyroPitch: 0, sig: 0 }, keys = {}, tap = { stL: 0, stR: 0 };
  const buzz = n => { try { navigator.vibrate && navigator.vibrate(n) } catch (_) { } };
  const hold = (el, k) => { const off = () => { inp[k] = 0; el.classList.remove('on') }; for (const t of ['pointerup', 'pointercancel']) on(el, t, off); on(el, 'pointerleave', e => { if (e.pointerType === 'mouse') off() }); on(el, 'contextmenu', e => e.preventDefault()); on(el, 'pointerdown', e => { try { el.setPointerCapture(e.pointerId) } catch (_) { } e.preventDefault(); inp[k] = 1; tap[k] = .1; el.classList.add('on'); buzz(8) }) };
  for (const k of ['gas', 'brake', 'stL', 'stR']) hold($(k), k);
  const WH = createWheel($('wh'), on); $('wh').hidden = !st.real; $('stL').hidden = $('stR').hidden = st.real;
  function gear() { if (Math.abs(st.v) > .4) { act.flash('עצור לגמרי לפני החלפת הילוך'); return } st.gear *= -1; $('gD').classList.toggle('on', st.gear > 0); $('gR').classList.toggle('on', st.gear < 0); $('gear').setAttribute('aria-label', 'הילוך: ' + (st.gear > 0 ? 'קדימה' : 'רוורס') + '. לחיצה מחליפה'); buzz(12) }
  function signal(d) { inp.sig = inp.sig === d ? 0 : d; st.sigS = st.s; $('sigL').setAttribute('aria-pressed', inp.sig < 0); $('sigR').setAttribute('aria-pressed', inp.sig > 0); buzz(12) }
  const beltOn = () => { st.belt = true; $('belt').hidden = true; buzz(12) }, YP = { mirL: [43, 0], mirC: [-27, 20], mirR: [-63, 0] }; let glance = null, clock = 0;
  function look(id) { const [y, p] = YP[id]; glance = { y, p, until: clock + 1.2, id }; buzz(8) }
  const press = (id, f) => { on($(id), 'pointerdown', e => { e.preventDefault(); f() }); on($(id), 'keydown', e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); f() } }) };
  press('gear', gear); press('sigL', () => signal(-1)); press('sigR', () => signal(1)); press('belt', beltOn); press('rc', () => { gy0 = null; inp.dragYaw = inp.dragPitch = 0 }); for (const id in YP) press(id, () => look(id));
  on(window, 'keydown', e => { keys[e.code] = 1; if (e.repeat) return; if (e.code === 'KeyQ') signal(-1); if (e.code === 'KeyE') signal(1); if (e.code === 'KeyR') gear(); if (e.code === 'KeyB') beltOn(); if (/^Arrow/.test(e.code)) e.preventDefault() }); on(window, 'keyup', e => { keys[e.code] = 0 });
  let lId = null, lx = 0, ly = 0; on(R.domElement, 'pointerdown', e => { lId = e.pointerId; lx = e.clientX; ly = e.clientY });
  on(window, 'pointermove', e => { if (e.pointerId !== lId) return; inp.dragYaw = clamp(inp.dragYaw + (e.clientX - lx) * .25, -100, 100); inp.dragPitch = clamp(inp.dragPitch + (e.clientY - ly) * .15, -25, 25); lx = e.clientX; ly = e.clientY }); for (const t of ['pointerup', 'pointercancel']) on(window, t, e => { if (e.pointerId === lId) lId = null });
  // מבט בהזזת הטלפון, ביחס לאחיזה שבה התחילה הנסיעה
  let gy0 = null, gyAng = null, gySettle = 0, gyLast = 0, gyRest = 0, gyRY = 0, gyRP = 0, gyMove = -1e9, gyVal = 0, gyAlive = null;
  const gq = new T.Quaternion(), gq1 = new T.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5)), gq0 = new T.Quaternion(), gqr = new T.Quaternion(), gE = new T.Euler(), gZ = new T.Vector3(0, 0, 1), gF = new T.Vector3();
  function onOri(e) { if (e.alpha == null || e.beta == null || e.gamma == null) return; const now = performance.now(), ang = screen.orientation?.angle ?? window.orientation ?? 0, dt = Math.min(.1, (now - gyLast) / 1000); gyLast = now;
    const val = e.alpha + e.beta * 3 + e.gamma * 7; if (Math.abs(val - gyVal) > .02) { gyVal = val; gyMove = now } gE.set(e.beta * DEG, e.alpha * DEG, -e.gamma * DEG, 'YXZ'); gq.setFromEuler(gE).multiply(gq1).multiply(gq0.setFromAxisAngle(gZ, -ang * DEG));
    if (!st.run || ang !== gyAng) { gyAng = ang; gySettle = now + 400 } if (!gy0 || now < gySettle) { gy0 = (gy0 || new T.Quaternion()).copy(gq); gyRest = inp.gyroYaw = inp.gyroPitch = 0; return }
    gF.set(0, 0, -1).applyQuaternion(gqr.copy(gy0).invert().multiply(gq)); const yaw = Math.atan2(-gF.x, -gF.z) / DEG, pit = Math.asin(clamp(gF.y, -1, 1)) / DEG; inp.gyroYaw = gaze(yaw); inp.gyroPitch = clamp(gaze(pit) * .8, -25, 25);
    if (Math.hypot(yaw - gyRY, pit - gyRP) > 4) { gyRY = yaw; gyRP = pit; gyRest = 0 } else if (st.gear > 0 && st.v > 1) gyRest += dt; if (Math.hypot(yaw, pit) < 4) gy0.slerp(gq, Math.min(1, dt / 6)); else if (gyRest > 5) { gy0.slerp(gq, Math.min(1, dt * 3)); gyRY = yaw; gyRP = pit } }
  on(window, 'deviceorientation', onOri);
  const gyroCheck = () => { const a = performance.now() - gyMove < 4000; if (a === gyAlive) return; gyAlive = a; $('mirs').hidden = a; if (!a) { gy0 = null; inp.gyroYaw = inp.gyroPitch = 0 } };

  // הפקודות של הנהג ברגע הזה: דוושות והגה
  function read(dt, real) { const kg = keys.ArrowUp || keys.KeyW, kb = keys.ArrowDown || keys.KeyS, kl = keys.ArrowLeft || keys.KeyA, kr = keys.ArrowRight || keys.KeyD, r = { gas: Math.max(inp.gas, kg ? 1 : 0), brk: Math.max(inp.brake, kb ? 1 : 0), sT: (inp.stR || tap.stR > 0 || kr ? 1 : 0) - (inp.stL || tap.stL > 0 || kl ? 1 : 0) }; tap.stL -= dt; tap.stR -= dt; r.a = real ? WH.read(dt, r.sT) : 0; return r }
  function lookStep(dt) { clock += dt; gyroCheck(); if (glance && clock > glance.until) glance = null; const ky = keys.KeyZ ? 43 : keys.KeyC ? -63 : keys.KeyX ? -27 : glance ? glance.y : 0, kp = keys.KeyX ? 20 : glance ? glance.p : 0;
    if (lId == null) { inp.dragYaw *= Math.pow(.15, dt); inp.dragPitch *= Math.pow(.15, dt); if (Math.abs(inp.dragYaw) < .5) inp.dragYaw = 0; if (Math.abs(inp.dragPitch) < .5) inp.dragPitch = 0 }
    const ty = ky || clamp(inp.gyroYaw - inp.dragYaw, -100, 100), tp = ky ? kp : clamp(inp.gyroPitch - inp.dragPitch, -25, 25); inp.lookYaw += (ty - inp.lookYaw) * Math.min(1, dt * 10); inp.lookPitch += (tp - inp.lookPitch) * Math.min(1, dt * 10);
    const fwd = new T.Vector3(0, 0, -1).applyEuler(new T.Euler((inp.lookPitch - 2) * DEG, inp.lookYaw * DEG, 0, 'YXZ'));
    for (const m of mirrors) { const d = m.pos.clone().sub(HEAD).normalize(); m.dwell = fwd.angleTo(d) < SEE[m.name] * DEG ? (m.dwell || 0) + dt : 0; const seen = m.dwell > .12; if (seen) m.last = st.t; if (seen !== !!m.seen) { m.seen = seen; if (seen && !glance && inp.gyroYaw) buzz(15) } $('mir' + m.name).classList.toggle('on', seen || !!glance && glance.id === 'mir' + m.name); m.fr.material.color.setHex(seen ? 0xFFC917 : 0x111111) }
    if (inp.lookYaw > 75) mirrors[0].last = st.t; if (inp.lookYaw < -85) mirrors[1].last = st.t }
  // הקפיצים: הרכב צולל מעט בבלימה ומתרומם בהאצה
  function susStep(dt, acc) { const t = clamp(acc * .0032, -.03, .012); sus.vp += ((t - sus.p) * 120 - sus.vp * 14) * dt; sus.p += sus.vp * dt }

  let fr = 0, rcBox = null;
  function render(dt) { cab.position.set(ego.x, ego.y, ego.z); cab.rotation.set(sus.p + (st.tilt || 0), -ego.hd, 0, 'YXZ'); cab.updateMatrixWorld(true); if (st.real) { const a = st.a || 0; wheel.rotation.z = -a * TURN; WH.draw(a, act.need ? act.need() : null) } else wheel.rotation.z = -clamp(st.steer * (4 + Math.abs(st.v) * .5) + .75 * (st.press || 0), -2.5, 2.5) - (st.wv || 0); drawHand();
    cam.position.copy(HEAD).applyMatrix4(cab.matrixWorld); if (act.eye) { const n = act.eye(cam.position) ? .01 : .2; if (n !== cam.near) { cam.near = n; cam.updateProjectionMatrix() } } cam.rotation.set((-2 + inp.lookPitch) * DEG + (sus.p + (st.tilt || 0)) * Math.cos(inp.lookYaw * DEG), -ego.hd + inp.lookYaw * DEG, 0, 'YXZ');
    // בפריים שבו הצללים מצוירים מחדש המראות מחכות לפריים הבא, כדי שלא תהיה קפיצה
    if (!R.shadowMap.needsUpdate) { const m = mirrors[fr++ % 3]; m.cam.position.copy(m.cpos).applyMatrix4(cab.matrixWorld); m.cam.rotation.set(-(st.tilt || 0), -ego.hd + m.yaw, 0, 'YXZ'); for (const o of mirrors) o.m.visible = o.fr.visible = false; R.setRenderTarget(m.rt); R.render(S, m.cam); for (const o of mirrors) o.m.visible = o.fr.visible = true; } R.setRenderTarget(null); R.render(S, cam);
    const rv = st.gear < 0; $('rcam').hidden = !rv; if (!rv) rcBox = null; else { rcamC.position.set(0, 1.05, 2.15).applyMatrix4(cab.matrixWorld); rcamC.rotation.set(-28 * DEG, -ego.hd + Math.PI, 0, 'YXZ'); R.setRenderTarget(rcamT); R.render(S, rcamC); R.setRenderTarget(null);
      const [b, c] = rcBox ||= [$('rcam').getBoundingClientRect(), R.domElement.getBoundingClientRect()]; oc.right = c.width; oc.top = c.height; oc.updateProjectionMatrix(); rq.scale.set(b.width, b.height, 1); rq.position.set(b.left - c.left + b.width / 2, c.height - (b.top - c.top + b.height / 2), 0); R.autoClear = false; R.clearDepth(); R.render(hud, oc); R.autoClear = true }
    const bl = st.t % .8 < .4; $('sigL').classList.toggle('on', inp.sig === -1 && bl); $('sigR').classList.toggle('on', inp.sig === 1 && bl); $('sigL').classList.toggle('act', inp.sig === -1); $('sigR').classList.toggle('act', inp.sig === 1) }
  function size(w, h) { cam.aspect = w / h; cam.updateProjectionMatrix(); rcBox = null }
  const release = () => { WH.center(); inp.gas = inp.brake = inp.stL = inp.stR = 0; for (const k in keys) keys[k] = 0; for (const id of ['gas', 'brake', 'stL', 'stR']) $(id).classList.remove('on') };
  $('gD').classList.add('on'); $('gR').classList.remove('on'); for (const id of ['brake', 'stL', 'stR']) $(id).classList.remove('iv'); $('sigL').setAttribute('aria-pressed', false); $('sigR').setAttribute('aria-pressed', false); release();
  return { cab, wheel, cam, mirrors, inp, tap, read, lookStep, susStep, render, size, release, center: WH.center, WH, signal, look, gear, beltOn, last: n => mirrors.find(m => m.name === n).last, dispose() { for (const m of mirrors) m.rt.dispose(); rcamT.dispose() } };
}
