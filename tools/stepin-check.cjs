// בודק את ההתערבות של המורה והבוחן: נהג שלא עוצר, ומולו נהג הוגן שבולם בעצמו. בכל מצב מדפיס אם הייתה התערבות ואם היה מגע.
// קודם מפעילים שרת מקומי משורש הריפו: python3 -m http.server 8765
// שימוש: node tools/stepin-check.cjs [--shots=תיקייה]
const { chromium } = require('playwright'), out = (process.argv.find(a => a.startsWith('--shots=')) || '').slice(8);
const ONLY = process.argv.slice(2).filter(a => !a.startsWith('--')); // אפשר להריץ רק חלק מהמצבים, למשל: ped dad
// [שיעור, סוג המצב, מהירות]
const CASES = [['stop', 'stop', 40], ['stop', 'stop', 15], ['light', 'light', 45], ['ped', 'ped', 45], ['ped', 'ped', 20], ['pass', 'dad', 45], ['pass', 'dad', 20], ['jay', 'jay', 40], ['zone30', 'ball', 40], ['scoot', 'scoot', 40], ['*', 'solid', 35], ['*', 'curb', 30]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  const p = await b.newPage({ viewport: { width: 844, height: 390 } }); p.on('pageerror', e => { bad++; console.log('PAGEERR', e.message) });
  await p.addInitScript(() => localStorage.setItem('testi2', JSON.stringify({ onboarded: 1, seenHow: 1, voice: false, gyro: false, assist: true })));
  await p.goto('http://localhost:8765/app/index.html?bot=1'); await p.waitForFunction(() => window.__app);
  for (const mode of ['lesson', 'test']) for (const [id, kind, kmh] of ONLY.length ? CASES.filter(c => ONLY.includes(c[1])) : CASES) for (const fair of [false, true]) {
    if (fair && (kind === 'solid' || kind === 'curb')) continue;
    const r = await p.evaluate(async ([mode, id, kind, kmh, fair, shots]) => {
      const A = __app; window.__manual = 2; const has = { dad: 'dad', jay: 'jay', ball: 'ball', scoot: 'scoot', ped: 'cw' }[kind];
      const find = d => d.segs.find(g => kind === 'stop' || kind === 'light' ? g.jt === kind : kind === 'solid' || kind === 'curb' ? !g.wide && g.i > 0 && g.jt && g.len > 90 : kind === 'ped' ? d.peds.some(q => q.g === g) : kind === 'jay' ? d.jays.some(q => q.g === g) : kind === 'ball' ? d.balls.some(q => q.g === g) : kind === 'scoot' ? d.scoots.some(q => q.g === g) : d.dads.some(q => q.g === g && q.kind === 'dad'));
      let d, g; for (const l of [...A.LESSONS.filter(l => l.id === id), ...A.LESSONS]) { await A.startDrive({ mode, route: l.route, ...A.simOpts(l) }, { lesson: l, title: l.title }); d = __drive.debug; d.st.run = false; g = find(d); if (g) break } if (!g) return { none: 1 };
      const e = d.ego, st = d.st, S0 = kind === 'stop' || kind === 'light' ? g.line : (kind === 'ped' ? d.peds : kind === 'jay' ? d.jays : kind === 'ball' ? d.balls : kind === 'scoot' ? d.scoots : d.dads).find(q => q.g === g)?.s ?? g.len - 20;
      const s = Math.max(g.j0 + 4, S0 - 58); st.mo = 2; st.belt = true; e.ci = g.i; e.s = s; e.d = d.lanesAt(g, s).slice(-1)[0]; e.x = g.ox + g.dx * s + g.rx * e.d; e.z = g.oz + g.dz * s + g.rz * e.d; e.hd = g.hd; e.v = kmh / 3.6; e.steer = 0;
      if (kind === 'light') g.ph = 13 - st.t % 22; if (kind === 'curb') __drive.setAssist(false); if (kind === 'dad') for (const o of [...d.onc, ...d.leads, ...d.cycs]) { o.on = false; o.s = -999 }
      const log = { iv: [], errs: [], min: 99 }; let was = null, brake = false, frames = 0, stopT = 0; const V = 6.5;
      for (let t = 0; t < 16 && !st.done; t += 1 / 30) { const v = e.v, f = e.s + 2.1; d.inp.brake = 0; d.inp.gas = v * 3.6 < kmh ? 1 : 0; d.inp.stL = kind === 'solid' && t > .3 && t < 1.2 ? 1 : 0; d.inp.stR = kind === 'curb' && t > .3 && t < 3 ? 1 : 0; if (kind === 'solid') g.noov = true;
        // נהג הוגן: בולם במלוא הכוח שלו, מאוחר אבל בזמן
        if (fair) { const q = { stop: g.line - f, light: g.line - f, ped: S0 - 4.4 - e.s, jay: S0 - 4.6 - e.s, ball: S0 - 4.2 - e.s, scoot: S0 - 4 - e.s, dad: S0 - 2.1 - f - 1 }[kind]; if (v * v / (2 * V * .85) + v * .12 >= q) brake = true; if (brake) { d.inp.brake = v > .02 ? 1 : 0; d.inp.gas = 0; if (v < .05 && (stopT += 1 / 30) > 2) break } }
        st.t += 1 / 30; d.step(1 / 30); if (st.iv && st.iv !== was) log.iv.push([st.iv.m, +(v * 3.6).toFixed(0)].join('@')); if (!st.iv && was && !fair) { log.after = [+(S0 - e.s).toFixed(1), +e.d.toFixed(1), +(e.v * 3.6).toFixed(0)]; break } was = st.iv; if (shots && st.iv && st.iv.t > .4) break }
      log.errs = st.errs.map(x => x.k + x.sev + (x.iv || '')); log.txt = document.getElementById('err').textContent; log.hit = st.hit; log.near = st.near; log.done = st.done; if (shots) { d.render(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))) } return log
    }, [mode, id, kind, kmh, fair, !!out]);
    const contact = !!r.hit, ok = !r.none && !contact && (fair ? !r.iv.length : r.iv.length > 0 || !r.errs.length); if (!ok) bad++;
    console.log(ok ? 'ok ' : 'BAD', mode.padEnd(6), kind.padEnd(5), kmh, fair ? 'fair ' : 'blind', JSON.stringify(r)); if (out && !fair) await p.screenshot({ path: `${out}/${mode}-${kind}-${kmh}.png` });
  }
  await b.close(); console.log('problems', bad); process.exit(bad ? 1 : 0);
})();
