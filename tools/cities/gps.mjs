// מצמיד קריאות GPS שהופיעו על המסך בסרטון לכבישים שבמפה, ומחזיר את רצף הקשתות שהרכב נסע בהן.
// קובץ: שורות "LLLL PPPP" (קו אורך ואז רוחב, בלי ההתחלה הקבועה). R.gps = [שם קובץ, קו רוחב קבוע, קו אורך קבוע, מכפיל, סטיית קריאה במטרים]
import { readFileSync } from 'node:fs';
export function match({ N, edges, out, allowed, ad, P, dist }, [file, la0, lo0, k, sig = 9, cut = [0, 1e9], fix = []]) {
  let Q = readFileSync(new URL('./traces/' + file, import.meta.url), 'utf8').split('\n').filter(l => /^\d/.test(l)).map(l => l.trim().split(/\s+/)).map(([x, y]) => P({ lat: la0 + +y / k, lon: lo0 + +x / k })).slice(...cut);
  Q = Q.filter((q, i) => !i || dist(q, Q[i - 1]) > 1); const S = [Q[0]]; for (const q of Q) if (dist(q, S.at(-1)) > sig * 1.6) S.push(q);
  const cand = S.map((q, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], hd = Math.atan2(b[0] - a[0], b[1] - a[1]), c = [];
    for (const e of edges) { const A = N.get(e.a).p, B = N.get(e.b).p; if (Math.abs(A[0] - q[0]) > e.L + 50 || Math.abs(A[1] - q[1]) > e.L + 50) continue; const u = Math.max(0, Math.min(1, ((q[0] - A[0]) * (B[0] - A[0]) + (q[1] - A[1]) * (B[1] - A[1])) / (e.L * e.L || 1))), d = Math.hypot(A[0] + (B[0] - A[0]) * u - q[0], A[1] + (B[1] - A[1]) * u - q[1]); if (d > 45 || fix.includes(e.w.id)) continue; const h = Math.min(Math.abs(Math.atan2(Math.sin(hd - Math.atan2(B[0] - A[0], B[1] - A[1])), Math.cos(hd - Math.atan2(B[0] - A[0], B[1] - A[1])))), 2); c.push({ e, u, d, s: (d / sig) ** 2 / 2 + h * h * .8 }) }
    return c.sort((x, y) => x.s - y.s).slice(0, 24) });
  // מרחק נסיעה בין שתי קריאות, עם הדרך עצמה
  const from = (c, max) => { const D = new Map([[c.e.k, (1 - c.u) * c.e.L]]), pv = new Map(), op = [[(1 - c.u) * c.e.L, c.e]], done = new Set(); while (op.length) { let bi = 0; for (let i = 1; i < op.length; i++) if (op[i][0] < op[bi][0]) bi = i; const [d, e] = op.splice(bi, 1)[0]; if (done.has(e.k)) continue; done.add(e.k); if (d > max) break; for (const f of out.get(e.b) || []) if (allowed(e, f)) { const nd = d + f.L + (Math.abs(ad(f.hd, e.hd)) > 2.7 ? 60 : 0); if (nd < (D.get(f.k) ?? 1e9) && !done.has(f.k)) { D.set(f.k, nd); pv.set(f.k, e.k); op.push([nd, f]) } } } return { D, pv } };
  let V = cand[0].map(c => ({ c, s: c.s, p: null, es: [c.e] }));
  for (let i = 1; i < S.length; i++) { const g = dist(S[i], S[i - 1]), nx = cand[i].map(c => ({ c, s: 1e9 }));
    for (const v of V) { if (v.s > 1e8) continue; const { D, pv } = from(v.c, g * 3 + 260);
      for (const n of nx) { let d, es; if (n.c.e === v.c.e && n.c.u >= v.c.u - .02) { d = (n.c.u - v.c.u) * n.c.e.L; es = [] } else { let b = 1e9; if (n.c.e === v.c.e) continue; b = D.get(n.c.e.k) ?? 1e9; if (b > 1e8) continue; d = b - (1 - n.c.u) * n.c.e.L; es = null }
        const s = v.s + n.c.s + Math.abs(d - g) / 12; if (s < n.s) { n.s = s; n.p = v; n.es = es; n.pv = pv } } }
    for (const n of nx) if (n.s < 1e8 && !n.es) { n.es = [n.c.e]; let k = n.c.e.k; while (n.pv.has(k)) { k = n.pv.get(k); n.es.unshift(edges[k]) } n.es.shift(); delete n.pv }
    if (!nx.some(n => n.s < 1e8)) throw new Error('gps break at ' + i + ' ' + S[i].map(Math.round)); V = nx }
  let b = V.reduce((a, v) => v.s < a.s ? v : a); const all = [], off = []; while (b) { all.unshift(...b.es); off.push(b.c.d); b = b.p }
  const L = all.reduce((s, e) => s + e.L, 0); let rep = [], last = ''; for (const e of all) { const n = e.w.name || e.w.cls; if (n !== last) rep.push(n); last = n } off.sort((a, b) => a - b);
  console.log('gps', file, S.length, 'pts', Math.round(L), 'm, median off', off[off.length >> 1].toFixed(1), 'max', off.at(-1).toFixed(1), '\n ', rep.join(' > ')); return all;
}
