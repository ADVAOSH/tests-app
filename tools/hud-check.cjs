// בודק שמסך הנהיגה לא מסתיר את הדרך: נוסע בשיעורים, עוצר במצבים חשובים, ומודד כמה מהכביש, מהתמרורים,
// מהרמזורים, מהולכי הרגל ומהמראות נמצא מתחת לכפתור או להודעה. מודד רק מה שנראה דרך השמשה (לא מאחורי לוח המחוונים).
// קודם מפעילים שרת מקומי משורש הריפו: python3 -m http.server 8765
// שימוש: node tools/hud-check.cjs [רוחבxגובה ...] [--big] [--easy = כפתורי הגה במקום הגה עגול] [--safe] [--out=תיקייה לצילומים] [--url=כתובת]
const { chromium } = require('playwright'), fs = require('fs');
const args = process.argv.slice(2), opt = k => { const a = args.find(x => x.startsWith('--' + k)); return a ? a.split('=')[1] || '1' : '' };
const sizes = args.filter(a => /^\d+x\d+$/.test(a)).map(a => a.split('x').map(Number)), OUT = opt('out'), URL_ = opt('url') || 'http://localhost:8765/app/index.html';
if (!sizes.length) sizes.push([640, 360], [844, 390]);
// [שם, שיעור, מתי לעצור]. {near: מרחק מקו העצירה} {feat: סוג אירוע, m: מרחק}
const CASES = [['start', 'start', { belt: 1 }], ['ped', 'ped', { feat: 'cw', m: 16 }], ['right', 'right', { near: 14 }], ['turnL', 'turnL', { near: 14 }], ['light', 'light', { jt: 'light', near: 16 }], ['lanes', 'lightL', { lanes: 1 }], ['stop', 'stop', { jt: 'stop', near: 12 }],
  ['rb', 'rb', { near: 20 }], ['inring', 'rb', { ring: 1 }], ['works', 'works', { feat: 'works', m: 25 }], ['van', 'van', { feat: 'cw', m: 20 }], ['park', 'ppar', { rev: 1, fwd: 1 }], ['reverse', 'ppar', { rev: 1 }], ['mistake', 'start', { err: 1 }]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let fail = 0;
  for (const [w, h] of sizes) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => { fail++; console.log('PAGEERR', e.message) });
    await p.addInitScript(({ big, easy }) => { localStorage.setItem('testi2', JSON.stringify({ onboarded: 1, seenHow: 2, voice: false, gyro: false, easy, big })) }, { big: !!opt('big'), easy: !!opt('easy') });
    await p.goto(URL_ + '?bot=1'); await p.waitForFunction(() => window.__app);
    // שוליים בטוחים של טלפון עם מגרעת, לרוחב
    if (opt('safe')) await p.addStyleTag({ content: ':root{--sl:47px!important;--sr:47px!important;--sb:21px!important}' });
    const sum = {};
    for (const [name, id, c] of CASES) {
      const r = await p.evaluate(async ([id, c]) => {
        const T = await import('three'), A = __app, l = A.LESSONS.find(x => x.id === id), $ = i => document.getElementById(i); let seed = 7; const mr = Math.random; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        await A.startDrive({ mode: 'lesson', route: l.route, ...A.simOpts(l) }, { lesson: l, title: l.title }); const d = __drive.debug, st = d.st, e = d.ego; st.run = false;
        const hit = () => { const g = d.segs[e.ci], to = g.line - e.s; return c.belt || (c.err && e.s > 40) || (c.near && g.jt && g.jt !== 'bend' && (!c.jt || g.jt === c.jt) && to < c.near && to > 3) || (c.ring && g.inRing) || (c.lanes && !$('lanes').hidden && to < 45) || (c.feat && g.feats.some(f => f.t === c.feat && f.s - e.s < c.m && f.s - e.s > 5)) || (c.rev && d.park.zone) };
        let n = 0; while (!st.done && n++ < 6000 && !hit()) { st.t += .05; d.step(.05) } Math.random = mr; if (st.done || n >= 6000) { await new Promise(r => setTimeout(r, 1600)); A.show('home'); return null }
        if (c.belt) $('belt').hidden = false; if (c.rev && !c.fwd) { e.gear = -1; e.v = 0 } if (c.err) { $('err').textContent = 'לא אותתת ימינה לפני היציאה מהכיכר'; $('err').classList.add('on') }
        d.inp.lookYaw = d.inp.lookPitch = 0; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const W = innerWidth, H = innerHeight, V = new T.Vector3(), ray = new T.Raycaster(), vis = [...document.querySelectorAll('#ex,#err.on,#pdone,#pDemo,#pAgain,#belt,#street,#lanes,#clu,#hud .hb,#hud .ped,#gear,#hud .st,#hud .wh,#hud .sig,#hud .mir,#rcam')].filter(x => x.offsetParent && !x.hidden).map(x => [x.id, x.getBoundingClientRect()]);
        const out = {}, by = {}; const pt = (kind, x, y, z, own) => { V.set(x, y, z).project(d.cam); if (V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1) return; const sx = (V.x + 1) / 2 * W, sy = (1 - V.y) / 2 * H;
          if (!own) { ray.setFromCamera(new T.Vector2(V.x, V.y), d.cam); if (ray.intersectObjects(d.cab.children, true).length) return }
          const o = out[kind] ||= [0, 0]; o[1]++; const k = vis.find(([, r]) => sx > r.left && sx < r.right && sy > r.top && sy < r.bottom); if (k) { o[0]++; by[kind + '<' + k[0]] = (by[kind + '<' + k[0]] || 0) + 1 } };
        const fx = Math.sin(e.hd), fz = -Math.cos(e.hd); for (let s = 4; s < 60; s += s < 20 ? 1 : 3) for (let q = -9; q <= 9; q += 1) pt(Math.abs(q) <= 5 ? 'road' : 'walk', e.x + fx * s - fz * (q - (e.d > 0 ? e.d : 0)), .02, e.z + fz * s + fx * (q - (e.d > 0 ? e.d : 0)));
        const near = m => { const q = m.getWorldPosition(new T.Vector3()), dx = q.x - e.x, dz = q.z - e.z, a = dx * fx + dz * fz; return a > 4 && a < 45 && Math.abs(-dx * fz + dz * fx) < 14 ? q : null };
        d.S.traverse(m => { if (m.isMesh && m.geometry.type === 'PlaneGeometry' && m.material.side === T.DoubleSide && m.material.map) { const q = near(m); if (q && Math.cos(m.rotation.y + e.hd) > .7) for (const a of [-.3, 0, .3]) for (const u of [-.3, 0, .3]) pt('sign', q.x - fz * a, q.y + u, q.z + fx * a) } });
        d.lamps().forEach(m => { const q = near(m); if (q) pt('light', q.x, q.y, q.z) }); [...d.peds, ...d.jays].forEach(o => { const q = near(o.m); if (q) for (const y of [.3, .9, 1.5]) pt('person', q.x, y, q.z) });
        for (const m of d.mirrors) if (m.name !== 'R') { const { width: a, height: u } = m.m.geometry.parameters; for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) { const q = m.m.localToWorld(new T.Vector3(i / 9 * a, j / 5 * u, 0)); pt('mirror' + m.name, q.x, q.y, q.z, true) } }
        // כפתורים שעולים זה על זה או יוצאים מהמסך
        const lap = []; vis.forEach(([a, r], i) => { if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) lap.push(a + ' off'); vis.slice(i + 1).forEach(([b2, q]) => { if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1) lap.push(a + '/' + b2) }) });
        const small = vis.filter(([k, r]) => !['ex', 'err', 'street', 'lanes', 'clu', 'rcam'].includes(k) && (r.width < 43.5 || r.height < 43.5)).map(([k, r]) => `${k} ${r.width | 0}x${r.height | 0}`); return { out, by, lap, small } }, [id, c]);
      if (!r) { console.log(`${w}x${h} ${name}: לא הגענו למצב`); continue }
      for (const [k, [a, n]] of Object.entries(r.out)) { const s = sum[k] ||= [0, 0]; s[0] += a; s[1] += n } if (r.lap.length || r.small.length) fail++;
      console.log(`${w}x${h} ${name.padEnd(8)}`, Object.entries(r.out).map(([k, [a, n]]) => `${k} ${Math.round(100 * a / n)}%`).join('  '), '|', Object.entries(r.by).map(([k, v]) => k + ':' + v).join(' '), r.lap.length ? 'OVERLAP ' + r.lap.join(' ') : '', r.small.length ? 'SMALL ' + r.small.join(' ') : '');
      if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: `${OUT}/${w}-${name}.jpg`, type: 'jpeg', quality: 85 }) }
    }
    console.log(`== ${w}x${h} סך הכול מוסתר:`, Object.entries(sum).map(([k, [a, n]]) => `${k} ${(100 * a / n).toFixed(1)}%`).join('  ')); await p.close();
  }
  await b.close(); process.exit(fail ? 1 : 0);
})();
