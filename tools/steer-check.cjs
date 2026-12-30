// מודד כמה ההגה חד: מעבר נתיב, פנייה ונגיעה קצרה, בכמה מהירויות. מדפיס תאוצה הצידה (מ/ש²), קצב סיבוב (מעלות/ש), וזמן.
// קודם מפעילים שרת מקומי משורש הריפו: python3 -m http.server 8765
// שימוש: node tools/steer-check.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.addInitScript(() => localStorage.setItem('testi2', JSON.stringify({ onboarded: 1, seenHow: 1, voice: false, gyro: false, assist: true })));
  await p.goto('http://localhost:8765/app/index.html?bot=1'); await p.waitForFunction(() => window.__app);
  const rows = await p.evaluate(async () => {
    const A = __app, out = []; window.__manual = 2;
    const go = async (id, assist) => { const l = A.LESSONS.find(x => x.id === id); await A.startDrive({ mode: 'lesson', route: l.route, ...A.simOpts(l), pool: [], quiet: true }, { lesson: l, title: l.title }); __drive.setAssist(assist); const d = __drive.debug; d.st.run = false; for (const o of d.obs) o.on = false; d.st.belt = true; return d };
    const run = (d, kmh, press, hold, T, noFail) => { const e = d.ego, dt = 1 / 60, r = { ay: 0, yaw: 0, jerk: 0, d0: e.d, dMin: e.d, dMax: e.d }; let ph = e.hd, pr = 0, pa = 0, n = 0;
      for (let t = 0; t < T; t += dt, n++) { d.inp.stL = press < 0 && t < hold ? 1 : 0; d.inp.stR = press > 0 && t < hold ? 1 : 0; e.v = kmh / 3.6; d.inp.gas = 0; d.st.iv = d.st.lock = null; d.st.overSp = 0; for (const o of d.obs) o.on = false; d.st.t += dt; d.step(dt); e.v = kmh / 3.6;
        const w = (e.hd - ph) / dt, ay = Math.abs(w * e.v), j = Math.abs((w - pr) * e.v / dt); ph = e.hd; pr = w; if (n > 1) { r.ay = Math.max(r.ay, ay); r.yaw = Math.max(r.yaw, Math.abs(w) * 57.3); r.jerk = Math.max(r.jerk, j) }
        r.dMin = Math.min(r.dMin, e.d); r.dMax = Math.max(r.dMax, e.d); if (r.T90 == null && Math.abs(e.d - r.d0) > .9 * 2.85) r.T90 = +t.toFixed(2); if (d.st.done) { r.done = d.st.errs.map(x => x.txt).join(); break } }
      r.d1 = e.d; for (const k in r) if (k !== "done") r[k] = +(+r[k]).toFixed(2); return r };
    const put = (d, i, s, dd, kmh) => { const e = d.ego, g = d.segs[i]; d.st.mo = 2; e.ci = i; e.s = s; e.d = dd; e.x = g.ox + g.dx * s + g.rx * dd; e.z = g.oz + g.dz * s + g.rz * dd; e.hd = g.hd; e.v = kmh / 3.6; e.steer = 0; d.inp.steer = 0; d.st.tgt = d.st.ref = d.st.prs = null; d.st.off = d.st.offW = 0; d.st.opp = d.st.done = false; d.st.errs.length = 0; for (const G of d.segs) { G.path = null; G.intent = null; G.passed = false } run(d, kmh, 0, 0, .3) };
    const pick = (d, f) => d.segs.findIndex(f);
    for (const id of ['lightL', 'road80', ...A.LESSONS.map(l => l.id)]) { if (!A.LESSONS.some(l => l.id === id)) continue; const wide = out.filter(r => r[0] === 'change').length; if (wide >= 5) break; const d = await go(id, true), i = pick(d, g => g.wide && !g.bl && g.len > 230 && g.jt && g.i > 0); if (i < 0) continue;
      for (const k of [15, 30, 50, 80]) { put(d, i, d.segs[i].j0 + 25, 4.3, k); out.push(['change', id, k, 'hold 1.1s', run(d, k, -1, 1.1, 5)]); put(d, i, d.segs[i].j0 + 25, 4.3, k); out.push(['change', id, k, 'tap 0.12s', run(d, k, -1, .12, 4)]) } __drive.setAssist(false);
      for (const k of [15, 30, 50, 80]) { put(d, i, d.segs[i].j0 + 25, 4.3, k); out.push(['manual', id, k, 'tap 0.2s', run(d, k, -1, .2, 1.5)]); put(d, i, d.segs[i].j0 + 25, 4.3, k); out.push(['manual', id, k, 'hold 0.6s', run(d, k, -1, .6, 1.5)]) } break }
    for (const dir of ['R', 'L']) for (const l of A.LESSONS) { const d = await go(l.id, true), i = pick(d, g => g.turn === dir && g.jt && g.jt !== 'rb' && g.jt !== 'bend' && !g.wide && g.i > 0 && d.segs[g.i + 1]); if (i < 0) continue;
      for (const k of [12, 20, 28]) { put(d, i, d.segs[i].len - 30, 1.8, k); out.push(['turn' + dir, l.id, k, 'press', run(d, k, dir === 'R' ? 1 : -1, .3, 34 / (k / 3.6) + 1)]) } break }
    return out });
  for (const r of rows) console.log(r.slice(0, 4).join(' ').padEnd(36), JSON.stringify(r[4]));
  await b.close();
})();
