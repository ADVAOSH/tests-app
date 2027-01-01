// נהג אוטומטי לבדיקות: מריץ את כל השיעורים או את כל סוגי הטסטים בדפדפן בלי מסך ומדפיס טעויות ותקלות.
// קודם מפעילים שרת מקומי משורש הריפו: python3 -m http.server 8765
// שימוש: N=2 node tools/bot-run.cjs lessons [ids...]   או   node tools/bot-run.cjs tests [ids...]
// NOVICE=1 מפעיל נהג מתחיל, שלוחץ על ההגה פעם אחת מיד כששומעים את ההוראה.
const { chromium } = require('playwright');
const mode = process.argv[2] || 'lessons', ids = process.argv.slice(3), N = +(process.env.N || 1);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n'))); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()) });
  await p.addInitScript(easy => { try { localStorage.setItem("testi2", JSON.stringify({ onboarded: 1, seenHow: 2, voice: false, gyro: false, easy })) } catch (e) { } }, !!process.env.EASY);
  await p.goto('http://localhost:8765/app/index.html?bot=1'); await p.waitForFunction(() => window.__app); if (process.env.NOVICE) await p.evaluate(() => { window.__novice = 1 });
  const list = await p.evaluate(m => m === 'lessons' ? __app.LESSONS.map(l => l.id) : __app.TESTS.map(t => t.id), mode);
  const todo = ids.length ? ids : list; let bad = 0;
  for (const id of todo) for (let k = 0; k < N; k++) {
    const r = await p.evaluate(async ([mode, id]) => {
      const A = window.__app; let cfg, ctx;
      if (mode === 'lessons') { const l = A.LESSONS.find(x => x.id === id); const route = A.freshRoute(l); cfg = { mode: 'lesson', route, ...A.simOpts(l) }; ctx = { lesson: l, title: l.title } }
      else { A.store.d.ttype = id; const t = A.testCfg(); cfg = t.cfg; ctx = { title: t.title } }
      const t0 = performance.now(); await A.startDrive(cfg, ctx); const build = performance.now() - t0;
      const D = window.__drive, d = D.debug, st = d.st; let n = 0; st.run = false; const info = d.info();
      const tr = [], snaps = []; const samp = () => { const G = d.segs[d.ego.ci]; tr.push([+st.t.toFixed(1), d.ego.ci, +d.ego.s.toFixed(1), +d.ego.d.toFixed(1), +(d.ego.v * 3.6).toFixed(0), G.jt === 'light' ? d.lightState(G) : G.jt || '-', d.inp.sig, document.getElementById('instr').textContent.slice(0, 28)].join(',')); if (tr.length > 44) tr.shift() };
      const segInfo = G => ({ i: G.i, e: G.edge.id, len: G.len, jt: G.jt, turn: G.turn, wide: G.wide, mg: G.mg && Math.round(G.mg), pk: G.pk, mv: G.mv && G.mv.map(x => x.join('')).join('|'), rb2: G.rb2, line: G.line, feats: G.feats.map(f => f.t + '@' + Math.round(f.s)).join(' '), j0: G.j0 });
      try { while (!st.done && n < 24000) { st.t += .05; d.step(.05); n++; if (n % 5 === 0) samp(); if (st.errs.length > snaps.length) snaps.push({ k: st.errs[st.errs.length - 1].k, seg: segInfo(d.segs[d.ego.ci]), tr: tr.slice(-14), leads: d.leads.filter(o => o.on).map(o => o.kind + ':' + o.state + ':' + (o.path ? 'path' : o.g.i) + ':' + Math.round(o.s) + ',' + o.d.toFixed(1) + ',v' + o.v.toFixed(1)) }) } } catch (e) { return { id, crash: e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | '), route: cfg.route.join(' '), t: st.t } }
      const out = { id, route: cfg.route.join(' '), t: Math.round(st.t), done: st.done, ci: d.ego.ci + '/' + d.segs.length, errs: st.errs.map(e => e.k + ':' + e.sev + ':' + e.txt + (e.k === 'cr' ? ' [' + (e.iv ? st.near : st.hit) + ']' : '') + (e.iv ? ' התערבות' : '')), build: Math.round(build), calls: info.calls, tris: info.triangles, park: cfg.park };
      if (!st.done || st.errs.length) { out.snaps = snaps; out.seg = segInfo(d.segs[d.ego.ci]); out.prev = d.ego.ci ? segInfo(d.segs[d.ego.ci - 1]) : null; out.tr = tr; out.leads = d.leads.filter(o => o.on).map(o => o.kind + ':' + o.state + ':' + (o.path ? 'path' : o.g.i) + ':' + Math.round(o.s) + ',' + o.d.toFixed(1) + ',v' + o.v.toFixed(1)); out.ego = [d.ego.x, d.ego.z].map(Math.round) }
      await new Promise(r => setTimeout(r, 1500)); A.show('home'); return out;
    }, [mode, id]);
    const flag = r.crash || !r.done || r.errs.length; if (flag) bad++;
    console.log(JSON.stringify(r));
  }
  if (errs.length) console.log('PAGE ERRORS:\n' + [...new Set(errs)].join('\n'));
  console.log('runs', todo.length * N, 'with issues', bad);
  await b.close();
})();
