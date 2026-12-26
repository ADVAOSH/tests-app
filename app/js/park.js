// חניה: סימון המקום בכביש, שלבי הלימוד של המורה, ונהג אוטומטי שמדגים אותם (וגם משמש לבדיקות).
// שלושה סוגים: par = במקביל, front = בניצב עם הפנים, back = בניצב ברוורס.
import * as T from 'three';

const DEG = Math.PI / 180, B = 1.3; // B = המרחק ממרכז הרכב לסרן האחורי
export const PCAP = .56, STALL = 2.9;   // זווית ההגה המרבית בחניה, ורוחב מקום בחניון
const RAD = 2 * B / Math.tan(PCAP), LANE = 1.8, PD = { par: 4.65, perp: 8.6 };

// ds = הזזה לאורך הרחוב, dd = מרחק ממרכז המקום לרוחב, a = סטייה מהכיוון הישר. lvl: 0 טוב, 1 לא מדויק, -1 עוד לא במקום
export function measure(kind, p, PS) {
  const par = kind === 'par', a = par ? p.a : Math.abs(p.a) - Math.PI / 2, dd = p.d - (par ? PD.par : PD.perp), ds = p.s - PS;
  const q = par ? [[.6, 1.6, .17], [1.15, 2.3, .36]] : [[1.2, .8, .2], [1.8, 1.25, .36]];
  return { a, dd, ds, lvl: q.findIndex(([md, ms, ma]) => Math.abs(dd) < md && Math.abs(ds) < ms && Math.abs(a) < ma) };
}

// env: { S, W, g, PS, ego, inp, SAY, pose(), looked(name, sec), say(text), gear() }
export function createPark(kind, env) {
  const { S, W, g, PS, ego, inp, SAY } = env, par = kind === 'par', back = kind === 'back';
  // איפה עוצרים לפני שמתחילים לסובב (מרכז הרכב), וכמה מותר לטעות
  const S1 = par ? PS + 6.1 : back ? PS + RAD + B : PS - RAD + B - .25, WIN = par ? .8 : .45, TH = 42 * DEG;
  const rearD = p => p.d - B * Math.sin(p.a);
  const m = () => measure(kind, env.pose(), PS), atStop = p => Math.abs(p.s - S1) < WIN && Math.abs(p.d - LANE) < .6 && Math.abs(p.a) < .12 && Math.abs(ego.v) < .15;
  const fast = (p, to) => ego.gear > 0 && ego.v > Math.sqrt(Math.max(0, 2 * 2.6 * (to - p.s))) + .8; // מהר מדי בשביל להספיק לעצור
  const sig = { id: 'sig', say: SAY.sig, ok: () => inp.sig === 1 && env.looked('R', 6), hint: p => fast(p, S1 - 6) ? 'brake' : inp.sig === 1 ? 'mirR' : 'sigR' };
  const stop = { id: 'stop', say: par ? SAY.stopPar : back ? SAY.stopBack : SAY.stopFront, ok: atStop, hint: p => fast(p, S1) ? 'brake' : p.s > S1 + WIN ? (ego.gear > 0 ? 'gear' : 'gas') : p.s > S1 - WIN * .6 ? 'brake' : ego.gear < 0 ? 'gear' : 'gas' };
  const rev = { id: 'rev', say: SAY.rev, ok: () => ego.gear < 0 && ['C', 'L', 'R'].some(n => env.looked(n, 3)), hint: () => ego.gear > 0 ? 'gear' : 'mirC' };
  const turn = (dir, gear, say, ok) => ({ id: dir > 0 ? 'in' : dir < 0 ? 'out' : 'str', say, want: dir, gear, ok, hint: () => ego.gear !== gear ? 'gear' : dir && Math.abs(inp.steer - dir) > .15 ? (dir > 0 ? 'stR' : 'stL') : 'gas' });
  const end = { id: 'end', say: SAY.done, ok: () => false, hint: () => m().lvl === 0 && Math.abs(ego.v) < .15 ? 'pdone' : Math.abs(ego.v) > .15 && m().lvl === 0 ? 'brake' : '' };
  const steps = par ? [sig, stop, rev,
    turn(1, -1, SAY.inBack, p => p.a < -TH + .02),
    turn(0, -1, SAY.strPar, p => PD.par - .03 - rearD(p) <= RAD * (1 - Math.cos(p.a)) + .05),
    turn(-1, -1, SAY.out, p => p.a > -.035), end]
    : back ? [sig, stop, rev, turn(1, -1, SAY.inBack, p => p.a < -87 * DEG), turn(0, -1, SAY.strBack, p => p.d > PD.perp - .15), end]
      : [sig, stop, turn(1, 1, SAY.inFront, p => p.a > 87 * DEG), turn(0, 1, SAY.strFront, p => p.d > PD.perp - .15), end];

  // ---------- סימון המקום: מלבן צבוע בכביש, האות P, ושלט שמרחף מעליו ונראה מרחוק
  const tex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t };
  const flat = (map, s, d, w, l, y, op = 1) => { const q = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: op })), [x, z] = W(g, s, d); q.position.set(x, y, z); q.rotation.set(-Math.PI / 2, -g.hd, 0, 'YXZ'); S.add(q); return q };
  const spotTex = col => { const w = par ? 160 : 384, h = par ? 512 : 224; return tex(w, h, c => { c.fillStyle = col; c.globalAlpha = .62; c.fillRect(0, 0, w, h); c.globalAlpha = 1; c.strokeStyle = '#fff'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(w / 2, h / 2); if (par) c.scale(1, 1.7); c.font = '900 130px Rubik, Arial'; c.fillText('P', 0, 6); c.restore() }) };
  const blue = spotTex('#1d5bbf'), green = spotTex('#23a55a');
  const spot = par ? flat(blue, PS, 4.6, 2.05, 7.2, .03) : flat(blue, PS, 8.55, 4.9, STALL - .2, .2);
  const pinTex = col => tex(128, 176, c => { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, 120, 120, 26); c.fill(); c.beginPath(); c.moveTo(36, 118); c.lineTo(92, 118); c.lineTo(64, 172); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(12, 12, 104, 104, 20); c.fill(); c.fillStyle = '#fff'; c.font = '900 88px Rubik, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('P', 64, 69) });
  const pinB = pinTex('#1d5bbf'), pinG = pinTex('#23a55a'), pin = new T.Sprite(new T.SpriteMaterial({ map: pinB, transparent: true, depthWrite: false })); pin.scale.set(1.25, 1.72, 1); { const [x, z] = W(g, PS, par ? 4.65 : 8.2); pin.position.set(x, 3, z) } S.add(pin);
  // סימון עצירה צהוב בנתיב, עם קו שנמשך עד הרכבים החונים. מופיע רק בשיעור
  const here = flat(tex(160, 384, c => { c.strokeStyle = '#ffc917'; c.lineWidth = 14; c.setLineDash([34, 20]); c.strokeRect(8, 8, 144, 368); c.fillStyle = '#ffc917'; c.save(); c.translate(80, 192); c.scale(1, 1.9); c.font = '900 40px Rubik, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl'; c.fillText('עצור', 0, -24); c.fillText('כאן', 0, 24); c.restore() }), S1, LANE, 2, 4.5, .028); here.visible = false;
  // המסלול שהסרן האחורי אמור לעשות, בנקודות צהובות
  const dots = new T.InstancedMesh(new T.CircleGeometry(.11, 12), new T.MeshBasicMaterial({ color: 0xffc917, depthWrite: false, transparent: true }), 60); { const o = new T.Object3D(); let s = S1, d = LANE, a = 0, n = 0, trav = 0; const dl = .05; let i = 3, p; o.rotation.set(-Math.PI / 2, 0, 0); i = steps.findIndex(x => x.want != null); s -= B;
    while (steps[i].want != null && trav < 25 && n < 60) { const st = steps[i], v = st.gear * dl; a += v * st.want / RAD; s += v * Math.cos(a); d += v * Math.sin(a); trav += dl; p = { s: s + B * Math.cos(a), d: d + B * Math.sin(a), a }; if (Math.floor(trav / .4) !== Math.floor((trav - dl) / .4)) { const [x, z] = W(g, s, d); o.position.set(x, d > 5.7 ? .21 : .034, z); o.updateMatrix(); dots.setMatrixAt(n++, o.matrix) } if (st.ok(p)) i++ } dots.count = n } dots.visible = false; dots.frustumCulled = false; S.add(dots);

  const P = { kind, steps, i: 0, S1, seen: 0, t: 0, dist: null, note: '' };
  P.cur = () => steps[P.i];
  P.reset = () => { P.i = 0; P.t = 0; P.dist = null; P.note = '' };
  // מתקדם בין השלבים לפי מה שהרכב עושה בפועל. strict = השיעור המודרך, שבו לא מדלגים על שלב
  P.update = (dt, strict) => {
    const p = env.pose(), c = steps[P.i]; P.t += dt; P.dist = c.id === 'stop' ? S1 - p.s : null;
    let next = c.ok(p);
    if (!next && !strict) next = c.id === 'sig' ? p.s > S1 - 4 : c.id === 'stop' ? ego.gear < 0 && ego.v < -.2 && p.s < S1 + WIN : c.id === 'rev' ? ego.gear < 0 && ego.v < -.5 : false;
    if (next && P.i < steps.length - 1) { P.i++; P.t = 0 } };
  // מה המורה אומר עכשיו. בשלב האחרון הוא מכוון את התיקון לפי מצב הרכב
  P.text = () => { const p = env.pose(), c = steps[P.i];
    if (c.id === 'stop' && p.s > S1 + WIN && Math.abs(ego.v) < .5) return SAY.over;
    if (c.id !== 'end') return c.say;
    const q = m(); if (q.lvl === 0) return SAY.done; if (Math.abs(q.a) > (par ? .17 : .2) || Math.abs(par ? q.dd : q.ds) > (par ? .6 : .8)) return SAY.align;
    return (par ? q.ds < 0 : p.a > 0 ? q.dd < 0 : q.dd > 0) ? SAY.fwd : SAY.bwd };
  P.hint = () => steps[P.i].hint(env.pose());
  // בשיעור המודרך המורה מחזיק את הבלם עד שההגה וההילוך נכונים, כדי שיהיה זמן להבין כל שלב
  P.hold = cap => { const p = env.pose(), c = steps[P.i]; if (c.id === 'sig') return p.s > S1 - 9 || fast(p, S1 - 8); if (c.id === 'stop') return ego.gear > 0 && (p.s > S1 + .25 || fast(p, S1)); if (c.id === 'rev') return true;
    if (c.id === 'end') return P.t < .6; return ego.gear !== c.gear || Math.abs(inp.steer - c.want) > .15 || Math.abs(ego.steer - c.want * cap) > .05 };
  // נהג אוטומטי: מבצע את השלב הנוכחי. מחזיר גז, בלם והגה
  P.pilot = (cap, wait) => { const p = env.pose(), c = steps[P.i], o = { gas: 0, brk: 0, st: 0 }, go = v => { const e = Math.abs(ego.v); o.gas = e < v - .1 ? 1 : 0; o.brk = e > v + .25 ? 1 : 0 };
    if (wait) { o.brk = 1; o.st = c.want ? c.want : 0; return o }
    if (c.id === 'sig') { inp.sig = 1; o.look = 'mirR'; go(Math.max(1.5, Math.min(5, (S1 - 6 - p.s) * .4))) }
    else if (c.id === 'stop') { const r = S1 - p.s; if (r < .12) o.brk = 1; else go(Math.min(6, Math.max(.5, r * .45))) }
    else if (c.id === 'rev') { o.brk = 1; if (ego.gear > 0 && Math.abs(ego.v) < .1) env.gear(); o.look = 'mirC' }
    else if (c.want != null) { o.st = c.want; if (ego.gear !== c.gear) { o.brk = 1; if (Math.abs(ego.v) < .1) env.gear() } else if (P.hold(cap)) o.brk = 1; else go(.9) }
    else { const q = m(); if (q.lvl === 0 || P.t < .5) { o.brk = 1; o.done = q.lvl === 0 && Math.abs(ego.v) < .1 } else { const f = P.text() === SAY.fwd ? 1 : -1; if (ego.gear !== f) { o.brk = 1; if (Math.abs(ego.v) < .1) env.gear() } else go(.5) } }
    return o };
  P.draw = (t, coach, still) => { const ok = m().lvl === 0 && Math.abs(ego.v) < .3; spot.material.map = ok ? green : blue; pin.material.map = ok ? pinG : pinB; pin.position.y = 3 + (still ? 0 : Math.sin(t * 2.6) * .14); spot.material.opacity = ok || still ? 1 : .8 + .2 * Math.sin(t * 3.2);
    const p = env.pose(), on = coach && P.i < steps.length - 1; here.visible = on && P.i < 2; dots.visible = on; pin.visible = Math.hypot(p.s - PS, p.d - (par ? 4.65 : 8.2)) > 2.6 };
  P.dispose = () => { for (const t of [blue, green, pinB, pinG]) t.dispose() };
  return P;
}
