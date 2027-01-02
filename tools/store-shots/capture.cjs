// צילומי מסך אמיתיים מהאפליקציה, לחנויות. שרת מקומי משורש הריפו: python3 -m http.server 8765
// שימוש: node tools/store-shots/capture.cjs <תיקיית פלט> screens | drive <שיעור> <זרע> <שניות,שניות,...> | city <מסלול> <זרע> <מטרים,...>
// הזרע קובע את המסלול ואת התנועה, כך שאפשר לצלם שוב את אותה סצנה אחרי שינוי באפליקציה.
const { chromium } = require('playwright');
const [out, mode, id, seed, times] = process.argv.slice(2), URL0 = 'http://localhost:8765/app/index.html?bot=1';
const saved = { onboarded: 1, seenHow: 2, voice: false, gyro: false };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const land = mode !== 'screens', p = await b.newPage({ viewport: land ? { width: 874, height: 402 } : { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.addInitScript(([s, n]) => { localStorage.getItem('testi2') || localStorage.setItem('testi2', JSON.stringify(s)); let a = n >>> 0; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }, [saved, +(seed || 7)]);
  if (mode === 'city') {
    await p.goto(`http://localhost:8765/app/cities/index.html?bot&manual&go&r=${id}`); await p.waitForFunction(() => window.__d && __d.st.run, null, { timeout: 90000 });
    for (const m of times.split(',')) { await p.evaluate(m => { const D = __d; let n = 0; while (!D.st.done && D.st.s < m && n++ < 40000) { D.drv(); D.step(1 / 30) } document.getElementById('mirs').hidden = true; for (let i = 0; i < 8; i++) D.draw(.05) }, +m); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/city-${id}-${m}.png` }) }
    return b.close();
  }
  await p.goto(URL0); await p.waitForFunction(() => window.__app); await p.waitForTimeout(800);
  const start = id => p.evaluate(async id => { const A = __app, l = A.LESSONS.find(x => x.id === id); await A.startDrive({ mode: 'lesson', route: A.freshRoute(l), ...A.simOpts(l) }, { lesson: l, title: l.title }); __drive.debug.st.run = false }, id);
  const run = t => p.evaluate(t => { const d = __drive.debug; let n = 0; while (!d.st.done && d.st.t < t && n++ < 24000) { d.st.t += .05; d.step(.05) } return d.st.done }, t);
  if (land) { await start(id); for (const t of times.split(',')) { if (await run(+t)) break; /* בטלפון עם חיישן תנועה כפתורי המראות מוסתרים */ await p.evaluate(() => { document.getElementById('mirs').hidden = true }); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/drive-${id}-${seed}-${t}.png` }) } }
  else {
    // התקדמות אמיתית: כמה שיעורים שהושלמו, ואז דוח של נסיעה אחת
    for (const l of ['start', 'bump', 'pace', 'turnR', 'ped']) { await start(l); await run(9999); await p.waitForTimeout(2200); if (l === 'ped') await p.screenshot({ path: `${out}/report.png` }); await p.evaluate(() => __app.show('home')) }
    await p.waitForTimeout(600); await p.screenshot({ path: `${out}/home.png` });
    for (const f of ['lessons', 'rules', 'progress', 'account', 'signs']) {
      await p.goto(URL0); await p.waitForFunction(() => window.__app); await p.waitForTimeout(500);
      await p.evaluate(f => { const B = { lessons: 'btnLessons', rules: 'btnRules0', progress: 'btnProgress', account: 'btnAccount' }[f]; if (B) document.getElementById(B).click(); else { __app.drawSigns(); __app.show(f) } }, f);
      await p.waitForTimeout(600); await p.screenshot({ path: `${out}/${f}.png` });
    }
  }
  await b.close();
})();
