// בונה את עולם הניסיון (js/world.js) מנתוני OpenStreetMap שהורדו ב-Overpass.
// שימוש: node krayot/tools/build-world.mjs <krayot|holon> <roads.json,...> <things.json,...> [poi.json] [hill.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { AREAS } from './areas.mjs';
const AID = process.argv[2], AR = AREAS[AID]; if (!AR) throw new Error('unknown area ' + AID);
const load = s => { const m = new Map(); for (const f of s.split(',')) if (f) for (const e of JSON.parse(readFileSync(f)).elements) m.set(e.type + e.id, e); return [...m.values()] };
const RE = load(process.argv[3]).filter(e => e.type !== 'way' || e.tags?.highway), TE = load(process.argv[4]), PE = load(process.argv[5] || ''), hill = process.argv[6] ? JSON.parse(readFileSync(process.argv[6])) : null;
const { lon: LON, lat: LAT, kx: KX } = AR, r1 = v => Math.round(v * 10) / 10;
const P = g => [(g.lon - LON) * KX, -(g.lat - LAT) * 110900];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), hdOf = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]);
const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d };

// ---------- גרף הכבישים
const N = new Map(), ways = [];
for (const e of RE) if (e.type === 'way' && e.tags.highway !== 'service') {
  const t = e.tags, one = t.oneway === 'yes' || t.junction === 'roundabout' || t.junction === 'circular' || t.highway === 'motorway', rev = t.oneway === '-1';
  const ids = rev ? [...e.nodes].reverse() : e.nodes, geo = rev ? [...e.geometry].reverse() : e.geometry; ids.forEach((id, i) => { if (!N.has(id)) N.set(id, { id, p: P(geo[i]), deg: 0, y: 0 }) });
  const link = /_link$/.test(t.highway), cls = t.highway.replace('_link', ''), ring = /roundabout|circular/.test(t.junction || ''), ln = parseInt(t.lanes) || 0;
  const perDir = one || rev ? ln || (link || ring ? 1 : /trunk|motorway/.test(cls) ? 2 : 1) : Math.max(1, Math.floor((ln || 2) / 2));
  ways.push({ id: e.id, ids, one: one || rev, link, cls, ring, n: perDir, kn: !!ln, name: (t['name:he'] || t.name || '').replace(/\u00a0/g, ' '), lim: parseInt(t.maxspeed) || 0, br: t.bridge && t.bridge !== 'no' ? +t.layer || 1 : 0, tun: !!t.tunnel });
}
for (const w of ways) w.ids.forEach((id, i) => N.get(id).deg += i && i < w.ids.length - 1 ? 2 : 1);
for (const e of RE) if (e.type === 'node' && e.tags) { const n = N.get(e.id); if (n) n.tag = e.tags }
// גובה: גשר עולה ל-6 מטר, והכבישים שמחוברים אליו יורדים בהדרגה
{ const adj = new Map(), put = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b) }; for (const w of ways) w.ids.forEach((id, i) => { if (i) { put(id, w.ids[i - 1]); put(w.ids[i - 1], id) } });
  const q = []; for (const w of ways) if (w.br > 0) for (const id of w.ids) { const n = N.get(id), h = 6.2 * w.br; if (n.y < h) { n.y = h; q.push(id) } }
  while (q.length) { const a = N.get(q.shift()); for (const id of adj.get(a.id)) { const b = N.get(id), h = a.y - dist(a.p, b.p) * .05; if (h > b.y + .05) { b.y = h; q.push(id) } } } }

// ---------- רמזורים: מקבצים צמתים קרובים לצומת אחד
const lights = [...N.values()].filter(n => n.tag && n.tag.highway === 'traffic_signals'); const CL = [];
for (const n of lights) { const hit = CL.filter(c => c.some(m => dist(m.p, n.p) < 34)); const c = [n]; for (const h of hit) { c.push(...h); CL.splice(CL.indexOf(h), 1) } CL.push(c) }
CL.forEach((c, i) => c.forEach(n => n.cl = i));

// ---------- קשתות מכוונות וחיפוש מסלול
const out = new Map(), edges = [];
for (const w of ways) for (let i = 1; i < w.ids.length; i++) for (const d of w.one ? [0] : [0, 1]) { const a = w.ids[d ? i : i - 1], b = w.ids[d ? i - 1 : i], e = { a, b, w, L: dist(N.get(a).p, N.get(b).p), hd: hdOf(N.get(a).p, N.get(b).p), k: edges.length }; edges.push(e); (out.get(a) || out.set(a, []).get(a)).push(e) }
const ban = new Set(), only = new Map();
for (const r of RE) if (r.type === 'relation' && r.tags.restriction) { const f = r.members.find(m => m.role === 'from'), v = r.members.find(m => m.role === 'via' && m.type === 'node'), t = r.members.find(m => m.role === 'to'); if (!f || !v || !t) continue; if (/^no_/.test(r.tags.restriction)) ban.add(f.ref + '|' + v.ref + '|' + t.ref); else only.set(f.ref + '|' + v.ref, t.ref) }
const allowed = (e, f) => { if (f.b === e.a) return false; if (ban.has(e.w.id + '|' + e.b + '|' + f.w.id)) return false; const o = only.get(e.w.id + '|' + e.b); return !(o && o !== f.w.id && e.w.id !== f.w.id) };
const nearEdge = (x, y, name, hd) => { let best = null, bd = 1e9; for (const e of edges) { if (name && e.w.name !== name) continue; if (hd != null && Math.abs(ad(e.hd, hd * Math.PI / 180)) > .9) continue; const a = N.get(e.a).p, b = N.get(e.b).p, u = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (e.L * e.L || 1))), d = Math.hypot(a[0] + (b[0] - a[0]) * u - x, a[1] + (b[1] - a[1]) * u - y); if (d < bd) { bd = d; best = e } } if (bd > 60) throw new Error('no edge near ' + [x, y, name, bd]); return best };
function path(from, to) { const D = new Map([[from.k, 0]]), prev = new Map(), open = [[0, from]], done = new Set();
  while (open.length) { let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i; const [d, e] = open.splice(bi, 1)[0]; if (done.has(e.k)) continue; done.add(e.k); if (e === to) { const r = [e]; let k = e.k; while (prev.has(k)) { k = prev.get(k); r.unshift(edges[k]) } return r }
    for (const f of out.get(e.b) || []) if (allowed(e, f)) { const nd = d + f.L * (/motorway/.test(f.w.cls) ? 8 : 1) + (Math.abs(ad(f.hd, e.hd)) > 2.7 ? 900 : 0); if (nd < (D.get(f.k) ?? 1e9)) { D.set(f.k, nd); prev.set(f.k, e.k); open.push([nd, f]) } } }
  throw new Error('no path') }

const ROUTES = AR.routes;
const RANK = { residential: 1, living_street: 0, unclassified: 1, tertiary: 2, secondary: 3, primary: 4, trunk: 5, motorway: 6 };
const LW = 3.3, routes = [];
for (const R of ROUTES) {
  const V = R.via.map(v => nearEdge(...v)); let es = [V[0]]; for (let i = 1; i < V.length; i++) { const p = path(V[i - 1], V[i]); es.push(...p.slice(1)) }
  // דגימה כל מטר, עם ההיסט לנתיב הימני
  const S = [], at = []; let s = 0; for (const e of es) { const a = N.get(e.a), b = N.get(e.b); at.push(s); for (let q = Math.ceil(s) - s; q < e.L; q++) { const u = q / e.L; S.push({ x: a.p[0] + (b.p[0] - a.p[0]) * u, z: a.p[1] + (b.p[1] - a.p[1]) * u, y: a.y + (b.y - a.y) * u, hd: e.hd, e }) } s += e.L }
  const total = s, wOf = e => e.w.one ? e.w.n * LW : Math.max(e.w.n * LW, 3.5) * 2;
  for (const q of S) { const n = q.e.w.ring ? 1 : q.e.w.n; q.n = n; q.off = q.e.w.ring ? 0 : q.e.w.one ? (n - 1) / 2 * LW : wOf(q.e) / 2 - 1.75 }
  for (let i = 1; i < S.length; i++) { const a = S[i - 1].e.w, b = S[i].e.w; if (a.one === b.one || a.ring || b.ring) continue; const o = a.one ? S[i].off : S[i - 1].off; for (let k = 1; k < 13; k++) { const q = S[a.one ? i - k : i + k - 1]; if (q && q.e.w.one && !q.e.w.ring && q.e.w.n === 1) q.off = Math.max(q.off, o * (k < 7 ? 1 : (13 - k) / 6)) } }
  const gauss = (get, sg) => { const r = Math.ceil(sg * 2.5), K = []; for (let k = -r; k <= r; k++) K.push(Math.exp(-k * k / 2 / sg / sg)); return S.map((_, i) => { let a = 0, w = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j < 0 || j >= S.length) continue; a += get(S[j]) * K[k + r]; w += K[k + r] } return a / w }) };
  const off = gauss(q => q.off, 7); S.forEach((q, i) => { q.off = off[i]; q.px = q.x + Math.cos(q.hd) * q.off; q.pz = q.z + Math.sin(q.hd) * q.off });
  // אזורי צומת: קודקודים סמוכים עם יותר משני כבישים
  const J = []; for (let i = 0; i < es.length - 1; i++) { const n = N.get(es[i].b), real = n.deg >= 3; if (!real) continue; const sn = at[i + 1], last = J[J.length - 1], ringNow = es[i + 1].w.ring || es[i].w.ring;
    if (last && (sn - last.s1 < 30 && !last.ring === !ringNow || last.ring && es[i].w.ring || es[i].w.link)) { last.s1 = sn; last.i1 = i } else J.push({ s0: sn, s1: sn, i0: i, i1: i, ring: ringNow }) }
  const man = [], ev = [];
  for (const j of J) { const inn = es[j.i0], ot = es[j.i1 + 1]; const A = S[Math.max(0, Math.floor(j.s0 - 12))], B = S[Math.min(S.length - 1, Math.ceil(j.s1 + (j.ring ? 14 : 16)))];
    if (j.ring) { // מספר היציאה: סופרים את היציאות מהטבעת
      let ex = 0; for (let i = j.i0 + 1; i <= j.i1 + 1; i++) { const nd = es[i].a; if (i > j.i0 + 1) for (const f of out.get(nd) || []) if (!f.w.ring) ex++ } man.push({ t: 'rb', s0: r1(j.s0), s1: r1(j.s1), ex, turn: r1(ad(B.hd, A.hd)), c: ringC(es.slice(j.i0 + 1, j.i1 + 1)) }); continue }
    const dh = ad(B.hd, A.hd), dir = Math.abs(dh) < .6 ? 'S' : dh > 0 ? 'R' : 'L'; const branch = es.slice(j.i0, j.i1 + 1).some(e => (out.get(e.b) || []).filter(f => allowed(e, f)).length > 1);
    if (branch || dir !== 'S') man.push({ t: dir, s0: r1(j.s0), s1: r1(j.s1), slip: es.slice(j.i0, j.i1 + 1).some(e => e.w.link), to: ot.w.name });
    // עקומת פנייה חלקה במקום פינה
    if (dir !== 'S' || j.s1 > j.s0) { const pad = dir === 'S' ? 14 : dir === 'R' ? 8 : 12, i0 = Math.max(1, Math.floor(j.s0 - pad)), i1 = Math.min(S.length - 2, Math.ceil(j.s1 + pad)), slip = es.slice(j.i0, j.i1 + 1).some(e => e.w.link); if (!slip && i1 - i0 < 90) { const a = S[i0], b = S[i1], L = Math.hypot(b.px - a.px, b.pz - a.pz) * (dir === 'S' ? .33 : .5), c = [a.px + Math.sin(a.hd) * L, a.pz - Math.cos(a.hd) * L], d = [b.px - Math.sin(b.hd) * L, b.pz + Math.cos(b.hd) * L];
        for (let i = i0; i <= i1; i++) { const u = (i - i0) / (i1 - i0), v = 1 - u; S[i].px = v * v * v * a.px + 3 * v * v * u * c[0] + 3 * v * u * u * d[0] + u * u * u * b.px; S[i].pz = v * v * v * a.pz + 3 * v * v * u * c[1] + 3 * v * u * u * d[1] + u * u * u * b.pz } } } }
  function ringC(re) { const w = re.map(e => e.w), pts = [...new Set(w.flatMap(x => ways.filter(y => y.ring && (y === x || y.ids.some(id => x.ids.includes(id)))).flatMap(y => y.ids)))].map(id => N.get(id).p); const x = pts.map(p => p[0]), y = pts.map(p => p[1]), c = [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; return [r1(c[0]), r1(c[1]), r1(pts.reduce((a, p) => a + dist(p, c), 0) / pts.length)] }
  // רמזורים ומעברי חצייה לאורך המסלול
  let lastCl = -1, lastS = -99; for (let i = 0; i < es.length - 1; i++) { const n = N.get(es[i].b), sn = at[i + 1]; if (!n.tag) continue; if (n.tag.highway === 'traffic_signals') { if (n.cl !== lastCl || sn - lastS > 90) { ev.push({ t: 'light', s: r1(sn - (n.deg >= 3 ? 10 : 1.5)), cl: n.cl, hd: +S[Math.max(0, Math.floor(sn - 14))].hd.toFixed(2) }); lastCl = n.cl } lastS = sn } }
  for (let i = 0; i < es.length - 1; i++) { const n = N.get(es[i].b), sn = at[i + 1]; if (n.tag && n.tag.highway === 'crossing') ev.push({ t: 'cw', s: r1(sn), sig: n.tag.crossing === 'traffic_signals' || ev.some(e => e.t === 'light' && Math.abs(e.s - sn) < 45) }) }
  ev.sort((a, b) => a.s - b.s);
  const px = gauss(q => q.px, 2.2), pz = gauss(q => q.pz, 2.2), py = gauss(q => q.y, 8);
  const segs = []; S.forEach((q, i) => { const w = q.e.w, l = segs[segs.length - 1], nm = w.ring ? 'כיכר' : w.name, lim = w.lim || 50; if (l && l.n === q.n && l.name === nm && l.lim === lim && l.one === w.one) return; segs.push({ s: i, n: q.n, name: nm, lim, kn: w.lim > 0, one: w.one, r: RANK[w.cls] }) });
  routes.push({ id: R.id, name: R.name, sub: R.sub, len: Math.round(total), p: S.flatMap((_, i) => [r1(px[i]), r1(pz[i]), r1(py[i])]), segs, man, ev });
}

// ---------- מה נכנס לעולם: רק מה שקרוב למסלולים
const cell = new Set(); for (const r of routes) for (let i = 0; i < r.p.length; i += 30) { const cx = Math.floor(r.p[i] / 40), cz = Math.floor(r.p[i + 1] / 40); for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) if (a * a + b * b < 66) cell.add((cx + a) + ',' + (cz + b)) }
const near = p => cell.has(Math.floor(p[0] / 40) + ',' + Math.floor(p[1] / 40));
const wq = ways.filter(w => w.ids.some(id => near(N.get(id).p))), idx = new Map(), nodes = []; const ni = id => { if (!idx.has(id)) { idx.set(id, nodes.length); const n = N.get(id); nodes.push([r1(n.p[0]), r1(n.p[1]), r1(n.y), n.cl ?? -1, n.deg]) } return idx.get(id) };
const W = wq.map(w => ({ i: w.ids.map(ni), o: w.one ? 1 : 0, n: w.n, r: RANK[w.cls] - (w.link ? .5 : 0), g: w.ring ? 1 : 0, b: w.br ? 1 : 0, m: w.name, l: w.lim }));
const sv = RE.filter(e => e.type === 'way' && e.tags.highway === 'service' && e.geometry.some(g => near(P(g)))).map(e => e.geometry.flatMap(g => P(g).map(r1)));
const cw = []; for (const w of wq) w.ids.forEach((id, i) => { const n = N.get(id); if (n.tag && n.tag.highway === 'crossing' && near(n.p)) { const a = N.get(w.ids[Math.max(0, i - 1)]).p, b = N.get(w.ids[Math.min(w.ids.length - 1, i + 1)]).p; cw.push([r1(n.p[0]), r1(n.p[1]), +hdOf(a, b).toFixed(2), r1(w.one ? Math.max(4.5, w.n * LW) : Math.max(w.n * LW, 3.5) * 2)]) } });
const inP = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < (q[j][0] - q[i][0]) * (p[1] - q[i][1]) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c };
const lu = TE.filter(e => e.type === 'way' && e.tags && (e.tags.landuse || e.tags.leisure) && e.geometry).map(e => ({ k: e.tags.landuse || e.tags.leisure, q: e.geometry.map(P) }));
const area = q => Math.abs(q.reduce((a, p, i) => { const b = q[(i + 1) % q.length]; return a + p[0] * b[1] - b[0] * p[1] }, 0) / 2);
const mall = AR.mall ? lu.find(l => l.k === 'retail' && l.q.length && inP(AR.mall, l.q)) : { q: [] }, trunk = edges.filter(e => /trunk|primary/.test(e.w.cls)).map(e => [(N.get(e.a).p[0] + N.get(e.b).p[0]) / 2, (N.get(e.a).p[1] + N.get(e.b).p[1]) / 2]);
if (!mall) throw new Error('no mall polygon');
const B = [], BE = []; for (const e of TE) if (e.type === 'way' && e.tags && e.tags.building && e.tags.amenity !== 'fuel' && e.geometry && e.geometry.length > 3) { let q = e.geometry.map(P); if (!near(q[0])) continue; q.pop(); if (q.reduce((a, p, i) => { const b = q[(i + 1) % q.length]; return a + p[0] * b[1] - b[0] * p[1] }, 0) < 0) q.reverse(); const A = area(q); if (A < 12) continue; const ind = AR.ind?.some(z => inP(q[0], z)) || lu.some(l => /retail|industrial|commercial/.test(l.k) && inP(q[0], l.q)) || /industrial|retail|warehouse|commercial/.test(e.tags.building), lv = parseFloat(e.tags['building:levels']);
  const m = inP(q[0], mall.q) && A > 250, ofc = ind && !m && A > 260 && A < 2200 && trunk.some(t => dist(t, q[0]) < 75) && e.id % 3 !== 0; // סוג: 0 מגורים, 1 האנגר, 2 חזית מתחם הקניות, 3 בניין עסקים
  const h = parseFloat(e.tags.height) || (lv ? lv * 3.1 + .6 : AR.height?.(A, e.id, e.tags, ind, ofc) || (m ? A > 1500 ? 11 : 7.5 : ofc ? 6.6 + e.id % 4 * 3.3 : ind ? A > 900 ? 8 : 5 : A < 60 ? 3 : A < 430 ? 6.6 : A < 700 ? 13 : 10)); const ov = AR.over?.[e.id] || [], ty = AR.glass?.test(e.tags.name || '') ? 4 : m ? 2 : ofc ? 3 : ind ? ((ov[0] || h) > 15 ? 5 : 1) : 0; B.push([ov[1] ?? ty, r1(ov[0] ?? h), ...q.flatMap(p => p.map(r1))]); BE.push({ e, q }) }
for (const [id, s0, s1, off, dep, h, ty] of AR.fill || []) { const r = routes.find(r => r.id === id), at = (s, o) => { const i = Math.round(s) * 3, a = [r.p[i], r.p[i + 1]], hd = hdOf([r.p[i - 9], r.p[i - 8]], [r.p[i + 9], r.p[i + 10]]); return [a[0] + Math.cos(hd) * o, a[1] + Math.sin(hd) * o] }, m = (s0 + s1) / 2, i = Math.round(m) * 3, hd = hdOf([r.p[i - 60], r.p[i - 59]], [r.p[i + 60], r.p[i + 61]]), c = at(m, off + dep / 2), L = (s1 - s0) / 2, q = [[-L, -dep / 2], [L, -dep / 2], [L, dep / 2], [-L, dep / 2]].map(([f, o]) => [c[0] + Math.sin(hd) * f + Math.cos(hd) * o, c[1] - Math.cos(hd) * f + Math.sin(hd) * o]); if (BE.some(b => b.q.some(p => inP(p, q)) || q.some(p => inP(p, b.q)))) { console.log('fill skipped', s0); continue } if (area(q) && q.reduce((a, p, i) => { const b = q[(i + 1) % 4]; return a + p[0] * b[1] - b[0] * p[1] }, 0) < 0) q.reverse(); B.push([ty, h, ...q.flatMap(p => p.map(r1))]); BE.push({ e: { id: 0, tags: {} }, q }) }
const G = lu.filter(l => /grass|park|garden|pitch|recreation|forest|meadow|village_green|playground/.test(l.k) && l.q.some(near)).map(l => l.q.flatMap(p => p.map(r1)));
const Tn = TE.filter(e => e.type === 'node' && e.tags && e.tags.natural === 'tree' && near(P(e))).flatMap(e => P(e).map(r1));
const rail = TE.filter(e => e.type === 'way' && e.tags && e.tags.railway && e.geometry.some(g => near(P(g)))).map(e => e.geometry.flatMap(g => P(g).map(r1)));
// ---------- המראה של האזור
const mid = e => { if (e.lat) return P(e); const g = (e.geometry || []).filter(Boolean).map(P); return g.length ? [g.reduce((a, p) => a + p[0], 0) / g.length, g.reduce((a, p) => a + p[1], 0) / g.length] : null };
const clean = n => n.replace(/[\u200e\u200f\u00a0]/g, ' ').trim();
const nm = {}; for (const e of [...PE, ...TE]) { const t = e.tags || {}; if (!t.name || t.highway || t.railway || t.landuse || t.leisure || t.barrier || t.amenity === 'fuel' || /[а-я]/i.test(t.name) || clean(t.name).length > 26 || !(t.shop || t.amenity || t.office || t.building || t.craft || t.brand)) continue; const p = mid(e); if (!p || !near(p)) continue; let bi = -1, bd = 40; BE.forEach((b, i) => { const d = b.e.id === e.id ? 0 : inP(p, b.q) ? .1 : Math.min(...b.q.map(q => dist(q, p))); if (d < bd) { bd = d; bi = i } }); if (bi >= 0) { const l = nm[bi] ||= [], n = clean(t.name); if (!l.includes(n)) l.push(n) } }
const wOf = w => w.one ? Math.max(4.4, w.n * LW + .6) : Math.max(w.n * LW, 3.5) * 2, dedge = edges.filter(e => e.w.one && !e.w.link && !e.w.ring && near(N.get(e.a).p));
const med = []; for (const e of dedge) { if (Math.sin(e.hd) < 0 || e.L < 6 || N.get(e.a).y > 4 || N.get(e.b).y > 4 || e.w.br) continue; const a = N.get(e.a).p, s = Math.sin(e.hd), c = Math.cos(e.hd); for (let q = 5; q < e.L; q += 10) { const x = a[0] + s * q, z = a[1] - c * q; let best = 99, bw = 0; for (const f of dedge) { if (Math.abs(ad(f.hd, e.hd)) < 2.7 || f.w.name !== e.w.name) continue; const fa = N.get(f.a).p, u = (x - fa[0]) * Math.sin(f.hd) - (z - fa[1]) * Math.cos(f.hd); if (u < -1 || u > f.L + 1) continue; const d = -((fa[0] + Math.sin(f.hd) * u - x) * c + (fa[1] - Math.cos(f.hd) * u - z) * s); if (d > 3 && d < best) { best = d; bw = wOf(f.w) } } if (best < 55) { const g0 = wOf(e.w) / 2, g1 = best - bw / 2, gap = g1 - g0; const mx = x - c * (g0 + g1) / 2, mz = z - s * (g0 + g1) / 2, hit = edges.some(f => f.w.name !== e.w.name && !(f.w.br && N.get(f.a).y > 4) && (() => { const fa = N.get(f.a).p, u = Math.max(0, Math.min(f.L, (mx - fa[0]) * Math.sin(f.hd) - (mz - fa[1]) * Math.cos(f.hd))); return dist([fa[0] + Math.sin(f.hd) * u, fa[1] - Math.cos(f.hd) * u], [mx, mz]) < wOf(f.w) / 2 + 6 })()) || e.w.ids.some(id => N.get(id).tag?.highway === 'crossing' && Math.abs((N.get(id).p[0] - mx) * s - (N.get(id).p[1] - mz) * c) < 7); if (gap > 1.4 && !hit) med.push([r1(x - c * (g0 + g1) / 2), r1(z - s * (g0 + g1) / 2), +e.hd.toFixed(2), r1(gap), /trunk/.test(e.w.cls) ? 1 : 0, r1(N.get(e.a).y + (N.get(e.b).y - N.get(e.a).y) * q / e.L), +((N.get(e.b).y - N.get(e.a).y) / e.L).toFixed(3)]) } } }
const flatP = e => e.geometry.filter(Boolean).map(P), park = PE.filter(e => e.type === 'way' && e.tags.amenity === 'parking' && e.tags.parking !== 'multi-storey' && flatP(e).some(near)).map(e => flatP(e).slice(0, -1).flatMap(p => p.map(r1)));
const nearest = (p, f) => { let b = null, bd = 1e9; for (const e of edges) { if (e.w.link || f && !f(e)) continue; const a = N.get(e.a).p, s = Math.sin(e.hd), c = Math.cos(e.hd), u = Math.max(0, Math.min(e.L, (p[0] - a[0]) * s - (p[1] - a[1]) * c)), q = [a[0] + s * u, a[1] - c * u], d = dist(q, p); if (d < bd) { bd = d; b = { e, q, d } } } return b };
const fuel = [], fs = new Set(); for (const e of [...TE, ...PE]) { if (!e.tags || e.tags.amenity !== 'fuel' || fs.has(e.id)) continue; const p = mid(e); if (!p || !near(p)) continue; fs.add(e.id); const n = nearest(p), nx = (p[0] - n.q[0]) / n.d, nz = (p[1] - n.q[1]) / n.d, o = wOf(n.e.w) / 2 + 3, raw = clean(e.tags.brand || e.tags.name || ''), name = /Yellow|Paz/i.test(raw) ? 'פז' : ['דלק', 'סונול', 'פז', 'יעד'].find(k => raw.includes(k)) || ({ Delek: 'דלק', Yaad: 'יעד' })[raw] || 'ten'; fuel.push([r1(p[0]), r1(p[1]), name, +n.e.hd.toFixed(2), r1(n.q[0] + nx * o), r1(n.q[1] + nz * o)]) }
const TK = PE.filter(e => e.type === 'way' && e.tags.man_made === 'storage_tank').map(e => { const q = flatP(e), c = mid(e); return [r1(c[0]), r1(c[1]), r1(dist(q[0], c))] }).filter(t => routes.some(r => { for (let i = 0; i < r.p.length; i += 60) if (Math.hypot(r.p[i] - t[0], r.p[i + 1] - t[1]) < 750) return true }));
const cool = PE.filter(e => e.tags.man_made === 'tower' && e.type === 'way').map(e => mid(e).map(r1)), chim = PE.filter(e => e.tags.man_made === 'chimney' && mid(e)[0] > -500).map(e => mid(e).map(r1));
const lus = [...new Map([...TE, ...PE].filter(e => e.type === 'way' && e.tags && /^(industrial|retail|commercial)$/.test(e.tags.landuse || '')).map(e => [e.id, e])).values()].filter(e => routes.some(r => { const q = flatP(e); for (let i = 0; i < r.p.length; i += 150) if (inP([r.p[i], r.p[i + 1]], q) || q.some(p => dist(p, [r.p[i], r.p[i + 1]]) < 320)) return true })).map(e => [e.tags.landuse === 'retail' ? 1 : 0, flatP(e).slice(0, -1).flatMap(p => p.map(r1))]);
// עמודי חשמל לאורך השדרה: נראים בתצלומים משמאל לנוסעים דרומה. המיקום המדויק משוער. שלטי פרסום גם הם משוערים
const his = routes[0], seg0 = AR.pylons ? his.segs.find(s => s.name === AR.pylons).s : 0, pyl = [], ads = []; if (AR.pylons) for (let i = seg0 + 60; i < seg0 + 660; i += 150) { const a = his.p.slice(i * 3), hd = Math.atan2(a[30] - a[0], a[1] - a[31]); pyl.push([r1(a[0] + Math.cos(hd) * 34), r1(a[1] + Math.sin(hd) * 34), +hd.toFixed(2)]) }
for (const r of routes) for (const s of r.segs) if (s.r >= 3) for (let i = s.s + 60; i < (r.segs[r.segs.indexOf(s) + 1]?.s ?? r.len) - 40; i += 260) { const a = r.p.slice(i * 3); if (a.length < 40) break; const hd = Math.atan2(a[30] - a[0], a[1] - a[31]), p = [r1(a[0] + Math.cos(hd) * 9), r1(a[1] + Math.sin(hd) * 9)]; if (!ads.some(q => dist(q, p) < 120)) ads.push([...p, +(hd + Math.PI * 0).toFixed(2)]) }
// תחנות אוטובוס (בצד של הכביש שבו הן עומדות באמת), גדרות, חומות וגדרות חיות מהמפה
const bus = PE.filter(e => e.type === 'node' && e.tags?.highway === 'bus_stop' && near(P(e))).flatMap(e => { const p = P(e), n = nearest(p, x => !x.w.ring && !x.w.br); if (!n || n.d > 24) return []; const hd = n.e.hd, s = (p[0] - n.q[0]) * Math.cos(hd) + (p[1] - n.q[1]) * Math.sin(hd) >= 0 ? 1 : -1; return [[r1(n.q[0]), r1(n.q[1]), +hd.toFixed(2), s, r1(wOf(n.e.w) / 2), RANK[n.e.w.cls]]] });
const bar = PE.filter(e => e.type === 'way' && /^(wall|fence|hedge|retaining_wall)$/.test(e.tags?.barrier || '') && flatP(e).some(near)).map(e => [e.tags.barrier === 'hedge' ? 2 : e.tags.barrier === 'fence' ? 1 : 0, ...flatP(e).flatMap(p => p.map(r1))]);
const rows = []; for (const [id, s0, s1, off] of AR.rows || []) { const p = routes.find(r => r.id === id).p; for (let s = s0; s < s1; s += 2.8) { const u = s - Math.floor(s), i = Math.floor(s) * 3, x = p[i] + (p[i + 3] - p[i]) * u, z = p[i + 1] + (p[i + 4] - p[i + 1]) * u, hd = hdOf([p[i - 9], p[i - 8]], [p[i + 9], p[i + 10]]); rows.push([r1(x + Math.cos(hd) * off), r1(z + Math.sin(hd) * off), +hd.toFixed(2)]) } }
const world = { id: AID, name: AR.name, city: AR.city, start: AR.start, look: AR.look || {}, nodes, ways: W, sv, cw, b: B, g: G, t: Tn, rail, routes, x: { med, park, fuel, tank: TK, cool, chim, lu: lus, pyl, ads, nm, bus, bar, rows, gate: AR.gate || null, hill } };
console.log('med', med.length, 'park', park.length, 'fuel', JSON.stringify(fuel), 'tank', TK.length, 'cool', cool, 'chim', chim.length, 'lu', lus.length, 'types', [0, 1, 2, 3].map(k => B.filter(b => b[0] === k).length)); console.log(JSON.stringify(nm));
const js = JSON.stringify(world);
writeFileSync(new URL('../js/world-' + AID + '.js', import.meta.url), '// נתוני הרחובות והבניינים: © OpenStreetMap contributors, רישיון ODbL 1.0 (openstreetmap.org/copyright).' + (hill ? ' גובהי הכרמל: Terrain Tiles (Mapzen, SRTM).' : '') + '\n// נוצר על ידי tools/build-world.mjs\nexport default ' + js + ';\n');
console.log('KB', js.length >> 10, 'nodes', nodes.length, 'ways', W.length, 'bld', B.length, 'cw', cw.length, 'clusters', CL.length);
if (process.env.IDS) console.log('IDS ' + process.env.IDS.split(',').map(i => i + '=' + BE[i].e.id).join(' '));
for (const r of routes) { console.log(r.id, r.len, 'm'); console.log(r.segs.map(s => s.s + ':' + s.name + ' n' + s.n + (s.one ? 'o' : '') + (s.kn ? ' ' + s.lim : '')).join(' | ')); console.log(r.man.map(m => m.s0 + '-' + m.s1 + m.t + (m.ex || '') + (m.slip ? 'slip' : '')).join('  ')); console.log(r.ev.map(e => e.t + '@' + e.s + (e.cl ?? (e.sig ? 's' : ''))).join(' ')) }
