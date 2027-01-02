// נגיעות אצבע אמיתיות על כפתורי ההגה, בזמן אמת: בודק שבכל לחיצה ההגה המצויר מסתובב מיד ושהרכב מגיב.
// קודם מפעילים שרת מקומי משורש הריפו: python3 -m http.server 8765
// שימוש: node tools/touch-check.cjs [lesson|test]
const { chromium } = require('playwright'), modes = process.argv[2] ? [process.argv[2]] : ['lesson', 'test'];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
  const c = await b.newContext({ viewport: { width: 640, height: 300 }, hasTouch: true, isMobile: true }), p = await c.newPage(), cdp = await c.newCDPSession(p); p.on('pageerror', e => { bad++; console.log('PAGEERR', e.message) });
  await p.addInitScript(() => { localStorage.setItem('testi-gfx3', '0'); localStorage.setItem('testi2', JSON.stringify({ onboarded: 1, seenHow: 2, voice: false, gyro: false, easy: true })) });
  await p.goto('http://localhost:8765/app/index.html?bot=1'); await p.waitForFunction(() => window.__app);
  for (const mode of modes) for (const [name, kmh, ms, id, key] of [['עומד', 0, 200, 'stR'], ['נגיעה מהירה', 40, 0, 'stL'], ['נגיעה קצרה', 40, 120, 'stR'], ['נגיעה קצרה', 70, 120, 'stL'], ['ארוכה', 40, 1100, 'stL'], ['ארוכה', 15, 1100, 'stL'], ['לפני צומת', 20, 150, 'turn']]) {
    const btn = await p.evaluate(async ([mode, kmh, id]) => { window.__manual = 2; const A = __app; let d, g;
      for (const l of A.LESSONS) { await A.startDrive({ mode, route: l.route, ...A.simOpts(l) }, { lesson: l, title: l.title }); d = __drive.debug; g = d.segs.find(g => id === 'turn' ? g.i > 0 && g.turn && g.turn !== 'S' && g.jt && g.jt !== 'rb' && g.jt !== 'bend' : g.i > 0 && g.wide && !g.bl && !g.mg && g.jt && g.len > 180); if (g) break }
      const e = d.ego, s = id === 'turn' ? g.len - 28 : g.j0 + 25, lane = id === 'stR' && kmh ? 1.45 : d.lanesAt(g, s).slice(-1)[0]; for (const o of d.obs) { o.on = false; o.s = -999 } for (const q of [d.peds, d.jays, d.scoots, d.balls, d.leads, d.dads, d.cycs, d.onc, d.crosses, d.opps]) q.length = 0; if (g.jt === 'light') g.ph = 0;
      Object.assign(d.st, { mo: 2, belt: true }); e.ci = g.i; e.s = s; e.d = lane; e.x = g.ox + g.dx * s + g.rx * lane; e.z = g.oz + g.dz * s + g.rz * lane; e.hd = g.hd; e.v = kmh / 3.6; __drive.start(); d.inp.gas = kmh ? .3 : 0;
      const L = window.__log = []; const t0 = performance.now(); (function f() { if (__drive !== null && __drive.debug === d) { L.push([performance.now() - t0, d.wheel.rotation.z, e.d, d.st.iv ? 1 : 0, e.hd - g.hd]); requestAnimationFrame(f) } })(); return id === 'turn' ? (g.turn === 'L' ? 'stL' : 'stR') : id }, [mode, kmh, id]);
    await p.waitForTimeout(250); const r = await p.locator('#' + btn).boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, t0 = await p.evaluate(() => __log.at(-1)[0]);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); if (ms) await p.waitForTimeout(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(kmh === 15 ? 4500 : 3000);
    const o = await p.evaluate(([t0, btn]) => { const dir = btn === 'stR' ? -1 : 1, L = __log.filter(q => q[0] >= t0), a = L[0], z = L.at(-1), deg = L.map(q => dir * (q[1] - a[1]) * 57.3), i = deg.findIndex(q => q > 8), first = L.find(q => -dir * (q[2] - a[2]) > .08); return { wheel: Math.round(Math.max(...deg.slice(0, L.findIndex(q => q[0] > t0 + 700)))), wheelMs: i < 0 ? null : Math.round(L[i][0] - t0), carMs: first ? Math.round(first[0] - t0) : null, moved: +(-dir * (z[2] - a[2])).toFixed(2), max: +Math.max(...L.map(q => -dir * (q[2] - a[2]))).toFixed(2), turned: Math.round((z[4]) * 57.3), fps: Math.round(L.length / (z[0] - a[0]) * 1000), iv: L.some(q => q[3]) } }, [t0, btn]);
    const ok = o.wheel >= 20 && o.wheelMs < 400 && (!kmh || o.max > .25 || Math.abs(o.turned) > 30); if (!ok) bad++; console.log(ok ? 'ok ' : 'BAD', mode, name, kmh, btn, JSON.stringify(o)) }
  await b.close(); console.log('problems', bad); process.exit(bad ? 1 : 0);
})();
