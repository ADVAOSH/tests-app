// תמרורים וסימונים שנגזרים מהמפה ומהכללים הרשמיים: "תקנות והנחיות להצבת תמרורים" 2024 ולוח התמרורים (משרד התחבורה).
// זו הנחה לפי מבנה הכביש, לא רישום של מה שעומד בשטח. העמוד אומר את זה לנהג.
export const meanOf = k => +k ? [`מהירות מותרת ${k}`, 'זו המהירות הכי גבוהה, לא חובה להגיע אליה'] : MEAN[k];
const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d };
const LW = 3.3, wayW = w => w.o ? Math.max(4.4, w.n * LW + (w.g ? 1.6 : .6)) : Math.max(w.n * LW, 3.5) * 2;

// מה כל תמרור אומר, ומה עושים. מוצג לנהג כשהתמרור מתקרב
export const MEAN = {
  yield: ['תן זכות קדימה', 'מאטים, ונותנים לרכב בדרך החוצה לעבור'], stop: ['עצור', 'עוצרים לגמרי לפני הקו, גם אם אין אף אחד'],
  rb: ['מעגל תנועה', 'זכות קדימה למי שכבר בתוך הכיכר'], rbW: ['כיכר לפניך', 'מאטים ומסתכלים שמאלה'], cw: ['מעבר חצייה', 'מאטים, ועוצרים אם מישהו חוצה'],
  pedW: ['מעבר חצייה לפניך', 'מאטים ומסתכלים על המדרכות'], lightW: ['רמזור לפניך', 'מורידים רגל מהגז ומתכוננים לעצור'], kids: ['ילדים בקרבת מקום', 'נוסעים לאט ומוכנים לבלום'],
  noentry: ['אין כניסה', 'הרחוב הזה חד־סטרי בכיוון ההפוך'], noL: ['אסור לפנות שמאלה', ''], noR: ['אסור לפנות ימינה', ''], keepR: ['עוברים מימין', 'נוסעים מימין לאי התנועה'] };

// עיגול כחול עם חץ אלכסוני ימינה ולמטה (תמרור 214)
export const keepR = g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#1f5ccc'; g.beginPath(); g.arc(64, 64, 57, 0, 7); g.fill(); g.save(); g.translate(64, 64); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.fillRect(-40, -8, 50, 16); g.beginPath(); g.moveTo(42, 0); g.lineTo(6, -27); g.lineTo(6, 27); g.fill(); g.restore() };

// האם נקודה נמצאת בתוך כביש. עמודים, קירות ומדרכות לא נבנים שם. me הוא כביש שמתעלמים ממנו
const gridMemo = new WeakMap();
export function roadAt(WD) {
  if (gridMemo.has(WD)) return gridMemo.get(WD);
  const N = WD.nodes, C = 24, G = new Map(); for (const w of WD.ways) for (let i = 1; i < w.i.length; i++) { const a = N[w.i[i - 1]], b = N[w.i[i]], e = [a, b, w]; for (let x = Math.floor((Math.min(a[0], b[0]) - 11) / C); x <= Math.floor((Math.max(a[0], b[0]) + 11) / C); x++) for (let z = Math.floor((Math.min(a[1], b[1]) - 11) / C); z <= Math.floor((Math.max(a[1], b[1]) + 11) / C); z++) { const k = x + ',' + z; (G.get(k) || G.set(k, []).get(k)).push(e) } }
  const over = ([a, b, w], x, z, pad) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * u - x, a[1] + dz * u - z) < wayW(w) / 2 + pad ? a[2] + (b[2] - a[2]) * u + 1e-9 : 0 };
  // גם הקו שהנהג נוסע בו הוא כביש: בפנייה חדה הוא חותך את הפינה
  const PG = new Map(); for (const r of WD.routes) for (let i = 0; i + 2 < r.p.length; i += 3) { const k = Math.floor(r.p[i] / 4) + ',' + Math.floor(r.p[i + 1] / 4); (PG.get(k) || PG.set(k, []).get(k)).push([r.p[i], r.p[i + 1], r.p[i + 2]]) }
  const path = (x, z, y, d) => { const a = Math.floor(x / 4), b = Math.floor(z / 4); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of PG.get((a + i) + ',' + (b + j)) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < d * d && Math.abs(p[2] - y) < 2.4) return true; return false };
  const f = (x, z, y, me, pad = .35) => path(x, z, y, 1.75 + Math.max(0, pad)) || (G.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some(e => { if (e[2] === me) return false; const h = over(e, x, z, pad + (e[2].u === 1 ? .6 : 0)); return h !== 0 && (e[2].u === 1 || Math.abs(h - y) < 2.4) });
  // מתחת לגשר: צמרת של עץ הייתה בוקעת דרך הכביש שלמעלה
  f.beneath = (x, z, y, pad) => (G.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some(e => { const h = Math.max(e[0][2], e[1][2]) < 1 ? 0 : over(e, x, z, pad); return h > y + .8 && h < y + 10 });
  // מעל תעלה פתוחה של מעבר תחתון
  f.pit = (x, z, me) => (G.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some(e => e[2] !== me && e[2].u === 1 && Math.min(e[0][2], e[1][2]) < -.12 && over(e, x, z, .5));
  // כמה הכביש שבתעלה נמוך מהקרקע בנקודה הזאת
  f.dip = (x, z) => { let y = 0; for (const e of G.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) if (e[2].u === 1) y = Math.min(y, over(e, x, z, .5)); return y };
  // משהו בגובה y שיכסה את הנהג או את הכביש שלפניו
  f.cover = (x, z, y, me) => f.pit(x, z, me) || f.low(x, z, y);
  f.low = (x, z, y) => { const a = Math.floor(x / 4), b = Math.floor(z / 4); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of PG.get((a + i) + ',' + (b + j)) || []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 3.8 && y - p[2] > .35 && y - p[2] < 2.4) return true; return false };
  f.way = (x, z, y) => (G.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []).some(e => { const h = over(e, x, z, -.05); return h !== 0 && Math.abs(h - y) < 2.4 }); f.path = path; // אי תנועה שנופל על כביש או על הקו של הנהג לא נבנה
  if (WD.x.med) WD.x.med = WD.x.med.filter(([x, z, h, gap, trunk, my]) => { const c = Math.cos(h), s = Math.sin(h), w = Math.max(.2, gap / 2 - (trunk && gap > 12 ? 3.7 : .5)); for (const a of [-4.6, -2.3, 0, 2.3, 4.6]) for (const r of [-w, 0, w]) { const X = x + s * a + c * r, Z = z - c * a + s * r; if (path(X, Z, my || 0, 1.7) || f.way(X, Z, my || 0)) return false } return true });
  gridMemo.set(WD, f); return f;
}
// המקום הקרוב לעמוד מחוץ לכביש: קודם ימינה מכיוון הנסיעה, אחר כך שמאלה. מחזיר כמה לזוז, או null
export const aside = (WD, x, z, y, hd, far = 6) => { const at = roadAt(WD), c = Math.cos(hd), s = Math.sin(hd); for (let o = 0; o <= far; o += .4) if (!at(x + c * o, z + s * o, y)) return o; for (let o = .4; o <= 3; o += .4) if (!at(x - c * o, z - s * o, y)) return -o; return null };

const memo = new WeakMap();
export function roadRules(WD) {
  if (memo.has(WD)) return memo.get(WD);
  const N = WD.nodes, sg = [], lines = [], give = new Set(), IN = new Map(), bay = WD.look?.bay || 0, has = (ks, x, z, hd, d) => sg.some(q => ks.includes(q[0]) && Math.hypot(q[1] - x, q[2] - z) < d && Math.abs(ad(q[4], hd)) < .8);
  // רק מה שקרוב למסלולים
  const cell = new Set(); for (const r of WD.routes) for (let i = 0; i < r.p.length; i += 24) { const a = Math.floor(r.p[i] / 30), b = Math.floor(r.p[i + 1] / 30); for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) cell.add((a + j) + ',' + (b + k)) } const near = (x, z) => cell.has(Math.floor(x / 30) + ',' + Math.floor(z / 30));
  for (const w of WD.ways) { if (w.b) continue; for (let k = 1; k < w.i.length; k++) for (const d of w.o ? [0] : [0, 1]) { const a = w.i[d ? k : k - 1], b = w.i[d ? k - 1 : k], A = N[a], B = N[b], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < .05) continue; const e = { a, b, w, L, hd: Math.atan2(B[0] - A[0], A[1] - B[1]) }; (IN.get(b) || IN.set(b, []).get(b)).push(e) } }
  const outs = i => (outs.m ||= (() => { const m = new Map(); for (const l of IN.values()) for (const e of l) (m.get(e.a) || m.set(e.a, []).get(e.a)).push(e); return m })()).get(i) || [];
  // ---------- כיכר: 303 מימין לפני הקו, ועוד אחד באי מול הנהג. בלי משולש מתחת: המדריך אוסר לצרף אותו
  const ringW = WD.ways.filter(w => w.g), cen = []; { const seen = new Set(); for (const w of ringW) if (!seen.has(w)) { const g = [w]; seen.add(w); for (let k = 0; k < g.length; k++) for (const v of ringW) if (!seen.has(v) && v.i.some(i => g[k].i.includes(i))) { seen.add(v); g.push(v) } const id = [...new Set(g.flatMap(v => v.i))], xs = id.map(i => N[i][0]), zs = id.map(i => N[i][1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2; cen.push([x, z, id.reduce((a, i) => a + Math.hypot(N[i][0] - x, N[i][1] - z), 0) / id.length - wayW(w) / 2]) } }
  for (const q of WD.x.sg || []) { if (q[0] !== 'rbY') { sg.push(q); continue } const [, x, z, y, hd] = q; sg.push(['rb', x, z, y, hd]); if (!near(x, z)) continue; let c = null, bd = 60; for (const o of cen) { const d = Math.hypot(o[0] - x, o[1] - z), f = (o[0] - x) * Math.sin(hd) - (o[1] - z) * Math.cos(hd); if (f > 0 && d < bd) { bd = d; c = o } } if (c && c[2] > 1.6) { const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz), r = c[2] - .7; sg.push(['rb', c[0] + dx / l * r, c[1] + dz / l * r, y, hd]) } }
  // ---------- דרך קטנה שפוגשת דרך ראשית בלי רמזור: 301 וקו עצירה
  for (const [i, l] of IN) { const n = N[i]; if (n[4] < 3 || n[3] >= 0 || !near(n[0], n[1])) continue; const all = [...l, ...outs(i)]; if (all.some(e => e.w.g)) { for (const e of l) if (!e.w.g && e.L > 5) { const g = all.find(q => q.w.g).w; lines.push([e, wayW(g) / 2 + 1.4, 1]) } continue }
    if (n[2] > .5 || n[2] < -.5) continue; const top = Math.max(...all.map(e => e.w.r)); if (top < 2) continue; const major = l.filter(e => e.w.r === top);
    // הדרך הראשית צריכה להמשיך ישר דרך הצומת, אחרת זו סתם התחלה של רחוב
    const thru = major.some(e => outs(i).some(o => o.w.r >= top - .5 && o.b !== e.a && Math.abs(ad(o.hd, e.hd)) < .5)); if (!thru) continue; const mw = Math.max(...major.map(e => wayW(e.w)));
    for (const e of l) { if (top - e.w.r < 1 || e.w.r % 1 || e.L < 6 || major.some(m => Math.abs(Math.sin(ad(m.hd, e.hd))) < .5)) continue; const back = Math.min(mw / 2 + 1.6, e.L - 1), s = Math.sin(e.hd), c = Math.cos(e.hd), o = wayW(e.w) / 2 + (bay && e.w.r <= 2 ? bay : 0) + .7, x = n[0] - s * back + c * o, z = n[1] + c * back + s * o; const real = has(['stop', 'yield'], n[0], n[1], e.hd, 16); lines.push([e, back, 0]); give.add(i); if (!real) sg.push(['yield', x, z, n[2], e.hd]) } }
  for (const q of sg) if (q[0] === 'stop' || q[0] === 'yield') { let b = null, bd = 13; for (const l of IN.values()) for (const e of l) if (Math.abs(ad(e.hd, q[4])) < .15 && !e.w.g) { const d = Math.hypot(N[e.b][0] - q[1], N[e.b][1] - q[2]); if (d < bd) { bd = d; b = e } } if (b && N[b.b][4] >= 3 && !lines.some(l => l[0].b === b.b && Math.abs(ad(l[0].hd, b.hd)) < .3)) { const e = b, f = (N[e.b][0] - q[1]) * Math.sin(e.hd) - (N[e.b][1] - q[2]) * Math.cos(e.hd); lines.push([e, Math.max(3, Math.min(f, e.L - .5)), 0]) } }
  // ---------- אי תנועה: 214 בקצה שפוגשים ראשון
  roadAt(WD); const med = WD.x.med || []; for (const m of med) { if (!near(m[0], m[1]) || m[3] < 1.2) continue; for (const f of [0, Math.PI]) { const hd = m[2] + f, s = Math.sin(hd), c = Math.cos(hd); if (med.some(o => { if (o === m) return false; const dx = o[0] - m[0], dz = o[1] - m[1], a = dx * s - dz * c; return a < -2 && a > -16 && Math.abs(dx * c + dz * s) < 4 })) continue; const x = m[0] - s * 3.6, z = m[1] + c * 3.6; if (!has(['keepR'], x, z, hd, 26)) sg.push(['keepR', x, z, 0, hd]) } }
  // ---------- אזהרות לאורך המסלולים: 60 מטר לפני, כמו שהמדריך קובע לדרך עירונית
  const sch = []; for (const [i, l] of Object.entries(WD.x.nm || {})) if (l.some(t => /בית ספר|בית הספר|תיכון|יסודי|גן ילדים|חטיבת/.test(t)) && WD.b[i]) sch.push([WD.b[i][2], WD.b[i][3]]);
  for (const r of WD.routes) { const P = r.p, len = P.length / 3 - 2, at = s => { const i = Math.max(0, Math.min(len, Math.round(s))); return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]] }, hd = s => { const a = at(s - 3), b = at(s + 3); return Math.atan2(b[0] - a[0], a[1] - b[1]) }, seg = s => { let q = r.segs[0]; for (const g of r.segs) { if (g.s > s) break; q = g } return q };
    const busy = (s, d) => r.man.some(m => s > m.s0 - d && s < m.s1 + d && (m.t !== 'S' || m.s1 > m.s0)) || r.ev.some(e => e.t === 'light' && Math.abs(e.s - s) < d);
    const put = (k, s) => { if (s < 25 || busy(s, 14)) return; const p = at(s), h = hd(s); if (Math.abs(p[2]) > .5 || Math.abs(ad(hd(s + 25), h)) > .5) return; const o = 1.65 + .5 + (bay && seg(s).r <= 2 ? bay : 0) + .7, x = p[0] + Math.cos(h) * o, z = p[1] + Math.sin(h) * o; if (sg.some(q => Math.hypot(q[1] - x, q[2] - z) < 13 && Math.abs(ad(q[4], h)) < .8)) return; sg.push([k, x, z, p[2], h]) };
    for (const m of r.man) if (m.t === 'rb') put('rbW', m.s0 - 60); let last = -400; for (const e of r.ev) { if (e.t === 'light') { if (e.s - last > 260) put('lightW', e.s - 60); last = e.s } else if (e.t === 'cw' && !e.sig && !r.man.some(m => m.t === 'rb' && Math.abs(m.s0 - e.s) < 25)) put('pedW', e.s - 60) }
    // מהירות: כשהיא משתנה, ובדרך ארוכה שוב כל 700 מטר בערך
    let pl = 50, ls = 0; for (const g of r.segs) { const e = r.segs.find(q => q.s > g.s)?.s ?? len; if (g.lim && g.lim !== pl && e - g.s > 60) { put(String(g.lim), g.s + 30); pl = g.lim; ls = g.s } for (let s = ls + 700; s < e - 40; s += 700) if (g.lim && g.r >= 3 && s > g.s) { put(String(g.lim), s); ls = s } }
    for (const q of sch) { let b = 0, bd = 60; for (let s = 0; s < len; s += 5) { const p = at(s), d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; b = s } } if (b) put('kids', b - 60) } }
  // תמרור לא עומד בתוך כביש: זז לשפה, ואם אין לו מקום הוא לא מוצב
  for (let i = sg.length - 1; i >= 0; i--) { const [k, x, z, y, hd] = sg[i]; if (!near(x, z)) continue; const o = aside(WD, x, z, y, hd, k === 'keepR' ? 0 : 6); if (o === null || k === 'keepR' && o) sg.splice(i, 1); else if (o) sg[i] = [k, x + Math.cos(hd) * o, z + Math.sin(hd) * o, y, hd] }
  // ---------- קווי עצירה כמלבנים: [x, z, y, hd, רוחב]
  const stopL = lines.filter(([e]) => near(N[e.b][0], N[e.b][1])).map(([e, back, ring]) => { const n = N[e.b], s = Math.sin(e.hd), c = Math.cos(e.hd), W = e.w.o ? e.w.n * LW : e.w.n * LW, o = e.w.o ? 0 : wayW(e.w) / 4, u = Math.min(back, e.L); return [n[0] - s * u + c * o, n[1] + c * u + s * o, n[2] + (N[e.a][2] - n[2]) * u / e.L, e.hd, Math.min(W, wayW(e.w)), ring, e.b] });
  const out = { sg, stopL, give, IN }; memo.set(WD, out); return out;
}

// מה מחכה לנהג לאורך המסלול: התמרורים שפונים אליו, לפי הסדר, ומי מהם דורש ממנו לתת זכות קדימה
export function along(WD, route) { const { sg, stopL, give, IN } = roadRules(WD), P = route.p, n = P.length / 3 - 2, L = [], Y = [];
  const hit = (x, z, hd, wide) => { let b = -1, bd = wide; for (let i = 2; i < n - 2; i += 2) { const dx = x - P[i * 3], dz = z - P[i * 3 + 1], d = dx * dx + dz * dz; if (d > 150) { i += 4; continue } const h = Math.atan2(P[i * 3 + 6] - P[i * 3 - 6], P[i * 3 - 5] - P[i * 3 + 7]); if (Math.abs(ad(h, hd)) > .5) continue; const f = Math.abs(dx * Math.sin(h) - dz * Math.cos(h)), r = Math.abs(dx * Math.cos(h) + dz * Math.sin(h)); if (f < 1.6 && r < bd) { bd = r; b = i } } return b };
  for (const q of sg) if (MEAN[q[0]] || +q[0]) { const s = hit(q[1], q[2], q[4], 11); if (s > 0) L.push({ s, k: q[0] }) } for (const q of stopL) if (!q[5]) { const s = hit(q[0], q[1], q[3], 4); if (s > 0) Y.push({ s, x: WD.nodes[q[6]][0], z: WD.nodes[q[6]][1], i: q[6] }) }
  // צומת בלי תמרור ובלי רמזור: זכות הקדימה למי שבא מימין (תקנה 64(א)(1))
  const no = new Set([...give, ...Y.map(q => q.i), ...stopL.map(q => q[6])]); for (const [i, l] of IN) { const q = WD.nodes[i]; if (q[4] < 3 || q[3] >= 0 || no.has(i) || Math.abs(q[2]) > .5) continue; let b = -1, bd = 30; for (let k = 12; k < n - 12; k += 3) { const d = (P[k * 3] - q[0]) ** 2 + (P[k * 3 + 1] - q[1]) ** 2; if (d > 900) { k += 12; continue } if (d < bd) { bd = d; b = k } } if (b < 0) continue;
    const k = b - 9, h = Math.atan2(P[k * 3 + 6] - P[k * 3 - 6], P[k * 3 - 5] - P[k * 3 + 7]), me = l.find(e => !e.w.g && Math.abs(ad(e.hd, h)) < .4), rt = l.find(e => !e.w.g && e.L > 10 && ad(e.hd, h) < -.8 && ad(e.hd, h) > -2.3 && me && e.w.r >= me.w.r && e.w.r < 5); if (!me || !rt || l.some(e => e.w.g)) continue; const w = wayW(rt.w) / 2 + 2; if (!Y.some(q => Math.abs(q.s - b) < 14) && !route.ev.some(e => e.t === 'light' && Math.abs(e.s - b) < 25) && !route.man.some(m => m.t === 'rb' && b > m.s0 - 12 && b < m.s1 + 12)) Y.push({ s: b - w, x: q[0], z: q[1], i, right: 1 }) }
  L.sort((a, b) => a.s - b.s); return { signs: L.filter((q, i) => !L.slice(0, i).some(o => o.k === q.k && q.s - o.s < 22)), yields: Y.sort((a, b) => a.s - b.s), give } }
