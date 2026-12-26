// מצלם את ההתערבות של המורה לתיקיית תמונות: node tools/stepin-clip.cjs <תיקייה> [wheel|brake]. שרת מקומי משורש הריפו בפורט 8765.
const { chromium } = require('playwright'), fs = require('fs'), [out, kind = 'wheel'] = process.argv.slice(2), FPS = 20;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1.5 });
  p.on('pageerror', e => console.log('PAGEERR', e.message)); fs.mkdirSync(out, { recursive: true });
  await p.addInitScript(() => { localStorage.setItem('testi2', JSON.stringify({ onboarded: 1, seenHow: 1, voice: false, gyro: false, assist: true })); let s = 11; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => window.__hold ? 0 : raf(f) });
  await p.goto('http://localhost:8765/app/index.html?bot=1'); await p.waitForFunction(() => window.__app);
  await p.evaluate(async kind => { window.__manual = 2; const A = __app, l = A.LESSONS.find(x => x.id === (kind === 'wheel' ? 'solid' : 'ped')); await A.startDrive({ mode: 'lesson', route: l.route, ...A.simOpts(l) }, { lesson: l, title: l.title });
    const d = __drive.debug, e = d.ego, g = kind === 'wheel' ? d.segs.find(g => g.i > 0 && !g.wide && g.len > 120) : d.peds.find(q => q.g.i > 0).g, s = kind === 'wheel' ? g.j0 + 20 : d.peds.find(q => q.g === g).s - 34; for (const o of [...d.onc, ...d.leads, ...d.dads]) { o.on = false; o.s = -999; if (o.m) o.m.visible = false } if (kind === 'wheel') g.noov = true; g.feats = g.feats.filter(f => f.stat && f.t !== 'bump');
    d.st.run = false; d.st.t = 6; d.st.mo = 2; d.st.belt = true; document.getElementById('belt').hidden = true; e.ci = g.i; e.s = s; e.d = d.lanesAt(g, s).slice(-1)[0]; e.x = g.ox + g.dx * s + g.rx * e.d; e.z = g.oz + g.dz * s + g.rz * e.d; e.hd = g.hd; e.v = 10; window.__hold = true }, kind);
  let n = 0; for (let f = 0; f < FPS * 6; f++) {
    const done = await p.evaluate(([f, FPS, kind]) => { const d = __drive.debug, t = f / FPS; for (let i = 0; i < 3; i++) { d.inp.gas = d.ego.v < 10 && !(d.st.lock && t > 4) ? 1 : 0; const L = kind === 'wheel' && t > .3 && t < 1.4 ? 1 : 0; d.inp.stL = L; document.getElementById('stL').classList.toggle('on', !!L); const dt = 1 / FPS / 3; d.st.t += dt; d.step(dt) } d.render();
      for (const a of document.getAnimations()) { a.pause(); a.__t = (a.__t ?? -1000 / FPS) + 1000 / FPS; a.currentTime = a.__t } return d.st.done }, [f, FPS, kind]);
    await p.screenshot({ path: `${out}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); if (done) break }
  console.log('frames', n); await b.close();
})();
