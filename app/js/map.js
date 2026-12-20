// שכונת טסטי: גרף הרחובות המשותף למפה (SVG) ולעולם התלת־ממדי.
// יחידות: מטרים. x מזרחה, y דרומה (במפה למטה). בסימולציה y הופך ל-z.

export const XS = [0, 190, 400, 590, 800, 990];
export const YS = [0, 180, 380, 570, 770, 960];
const VN = ['רחוב הרימון', 'רחוב הגפן', 'שדרות הדקלים', 'רחוב התאנה', 'רחוב האלון', 'רחוב החרוב'];
const HN = ['רחוב הנרקיס', 'רחוב התמר', 'דרך הזית', 'רחוב השקד', 'דרך הים', 'רחוב הכלנית'];

// בקרת צומת: bend=פינה, rb=כיכר, light=רמזור, open=בלי תמרורים (ימין קודם),
// sh/sv=תמרור לדרך המשנית, כשהציר הראשי אופקי (h) או אנכי (v)
const CTL = {
  '00': 'bend', '10': 'sh:stop', '20': 'sh:stop', '30': 'sh:stop', '40': 'sh:yield', '50': 'bend',
  '01': 'open', '11': 'open', '21': 'rb', '31': 'sh:stop', '41': 'open', '51': 'bend',
  '02': 'sv:yield', '12': 'sh:stop', '22': 'light', '32': 'rb', '42': 'light', '52': 'bend',
  '03': 'open', '13': 'rb', '23': 'sv:stop', '33': 'sv:yield', '43': 'open', '53': 'open',
  '04': 'bend', '14': 'sh:stop', '24': 'light', '34': 'sh:stop', '44': 'rb', '54': 'sv:yield',
  '15': 'bend', '25': 'sh:yield', '35': 'open', '45': 'sh:stop', '55': 'bend'
};
const RBN = { '21': 'כיכר התמר', '32': 'כיכר הזית', '13': 'כיכר השקד', '44': 'כיכר הים' };
const REMOVED = new Set(['v51', 'h33', 'v04', 'h05']);
const ONEWAY = { v30: 'ba', v13: 'ba', v42: 'ab' };       // כיוון הנסיעה המותר
const LIMIT30 = new Set(['v12', 'h03']);
const FEATS = { // תשתית קבועה באמצע המקטע
  v00: 'bump', v01: 'cw', v11: 'cw', v12: 'cw', v14: 'bump', v21: 'bus', v22: 'cw', v24: 'cw', v32: 'bump', v33: 'cw',
  v40: 'cw', v41: 'bump', v44: 'cw', v53: 'bump', h10: 'cw', h30: 'bump', h11: 'cw', h31: 'bump', h12: 'cw', h22: 'bus',
  h32: 'cw', h03: 'bump', h23: 'cw', h14: 'cw', h24: 'bus', h44: 'cw', h25: 'bump', h35: 'cw'
};
// סוגי בלוקים (התא שבין העמודות c..c+1 והשורות r..r+1)
export const CELLS = { '1,1': 'park', '0,2': 'school', '2,2': 'shops', '3,3': 'park2' };
export const PLACES = [
  { cell: '1,1', name: 'גן הדקלים', kind: 'park' }, { cell: '0,2', name: 'בית ספר', kind: 'school' },
  { cell: '2,2', name: 'מרכז מסחרי', kind: 'shops' }, { cell: '3,3', name: 'גן השקד', kind: 'park' }
];

export const NODES = {};
export const EDGES = {};
for (let c = 0; c < 6; c++) for (let r = 0; r < 6; r++) {
  const id = '' + c + r; if (!CTL[id]) continue;
  const [t, minor] = CTL[id].split(':');
  NODES[id] = { id, c, r, x: XS[c], y: YS[r], t: t[0] === 's' ? 'sign' : t, major: t === 'sh' ? 'h' : t === 'sv' ? 'v' : null, minor: minor || null, name: RBN[id] || null, arms: {} };
}
function addEdge(id, a, b, vert, idx) {
  if (REMOVED.has(id) || !NODES[a] || !NODES[b]) return;
  const A = NODES[a], B = NODES[b], len = vert ? B.y - A.y : B.x - A.x;
  const wide = vert ? idx === 2 : (idx === 2 || idx === 4);
  const e = EDGES[id] = { id, a, b, vert, len, name: vert ? VN[idx] : HN[idx], wide, oneway: ONEWAY[id] || null, limit: LIMIT30.has(id) ? 30 : 50,
    feats: FEATS[id] ? [{ t: FEATS[id], pos: Math.round(len / 2) }] : [] };
  if (vert) { A.arms.S = e; B.arms.N = e } else { A.arms.E = e; B.arms.W = e }
}
for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) addEdge('v' + c + r, '' + c + r, '' + c + (r + 1), true, c);
for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) addEdge('h' + c + r, '' + c + r, '' + (c + 1) + r, false, r);

export const DIR = { N: { hd: 0, dx: 0, dy: -1 }, E: { hd: Math.PI / 2, dx: 1, dy: 0 }, S: { hd: Math.PI, dx: 0, dy: 1 }, W: { hd: -Math.PI / 2, dx: -1, dy: 0 } };
const ORDER = ['N', 'E', 'S', 'W'];
export const other = (e, n) => e.a === n ? e.b : e.a;
export function dirBetween(a, b) { const A = NODES[a], B = NODES[b]; return B.y < A.y ? 'N' : B.y > A.y ? 'S' : B.x > A.x ? 'E' : 'W' }
export function edgeBetween(a, b) { const A = NODES[a]; for (const k of ORDER) { const e = A.arms[k]; if (e && other(e, a) === b) return e } return null }
// האם מותר להיכנס למקטע e מהצומת n
export const canEnter = (e, n) => !e.oneway || (e.oneway === 'ab' ? e.a === n : e.b === n);
// זרועות הצומת ביחס לכיוון ההגעה: L/S/R -> {dir, edge, noentry}
export function relArms(nodeId, inDir) {
  const i = ORDER.indexOf(inDir), n = NODES[nodeId], out = {};
  for (const [k, off] of [['L', 3], ['S', 0], ['R', 1]]) { const d = ORDER[(i + off) % 4], e = n.arms[d]; out[k] = e ? { dir: d, edge: e, noentry: !canEnter(e, nodeId) } : null }
  return out;
}
export function turnOf(d1, d2) { const k = (ORDER.indexOf(d2) - ORDER.indexOf(d1) + 4) % 4; return k === 0 ? 'S' : k === 1 ? 'R' : k === 3 ? 'L' : 'U' }
export function jtOf(nodeId, inDir) {
  const n = NODES[nodeId]; if (n.t !== 'sign') return n.t;
  const axis = inDir === 'N' || inDir === 'S' ? 'v' : 'h'; return axis === n.major ? 'prio' : n.minor;
}
export function routeEdges(route) { const out = []; for (let i = 0; i < route.length - 1; i++) out.push(edgeBetween(route[i], route[i + 1])); return out }
export function routeLen(route) { return routeEdges(route).reduce((s, e) => s + e.len, 0) }
export function routeValid(route) {
  const seen = new Set();
  for (let i = 0; i < route.length; i++) {
    if (!NODES[route[i]] || seen.has(route[i])) return false; seen.add(route[i]);
    if (i) { const e = edgeBetween(route[i - 1], route[i]); if (!e || e.oneway) return false }
  }
  return route.length >= 2;
}
export function describeRoute(route) {
  const c = { rb: 0, light: 0, stop: 0, yield: 0, open: 0, bend: 0, prio: 0, trap: 0, cw: 0 }; const streets = [];
  for (let i = 0; i < route.length - 1; i++) {
    const e = edgeBetween(route[i], route[i + 1]); if (streets[streets.length - 1] !== e.name) streets.push(e.name);
    e.feats.forEach(f => { if (f.t === 'cw') c.cw++ });
    if (i < route.length - 2) {
      const d = dirBetween(route[i], route[i + 1]), d2 = dirBetween(route[i + 1], route[i + 2]); c[jtOf(route[i + 1], d)]++;
      const ra = relArms(route[i + 1], d), t = turnOf(d, d2);
      if (t === 'S' && i < route.length - 3) { const t2 = turnOf(d2, dirBetween(route[i + 2], route[i + 3])); if (ra[t2] && ra[t2].noentry) c.trap++ }
    }
  }
  return { ...c, streets, len: routeLen(route) };
}
// מסלול טסט אקראי: הליכה אקראית בלי לחזור לצומת, ובחירת המסלול המגוון ביותר
export function genRoute(n = 13, opt = {}) {
  let best = null, bestScore = -1;
  const ids = Object.keys(NODES);
  for (let k = 0; k < 400; k++) {
    const start = ids[Math.floor(Math.random() * ids.length)]; const r = [start]; const seen = new Set(r);
    while (r.length < n) {
      const cur = r[r.length - 1], prev = r[r.length - 2];
      const opts = ORDER.map(d => NODES[cur].arms[d]).filter(e => e && !e.oneway).map(e => other(e, cur)).filter(x => !seen.has(x) && x !== prev);
      if (!opts.length) break; const nx = opts[Math.floor(Math.random() * opts.length)]; r.push(nx); seen.add(nx);
    }
    if (r.length < n) continue;
    const first = edgeBetween(r[0], r[1]), last = edgeBetween(r[n - 2], r[n - 1]);
    if (first.wide || last.wide || last.feats.length || last.len < 185 || last.limit < 50) continue;
    const d = describeRoute(r); let turns = 0, straight = 0;
    for (let i = 1; i < n - 1; i++) turnOf(dirBetween(r[i - 1], r[i]), dirBetween(r[i], r[i + 1])) === 'S' ? straight++ : turns++;
    const score = Math.min(d.rb, 2) * 3 + Math.min(d.light, 2) * 3 + Math.min(d.stop, 2) * 2 + Math.min(d.yield, 1) * 2 + Math.min(d.open, 2) * 2 + Math.min(d.bend, 1) + Math.min(d.prio, 2)
      + d.trap * 3 + Math.min(d.cw, 3) + Math.min(straight, 4) * .6 + Math.random() * 2 + (routeEdges(r).some(e => e.limit < 50) ? 2 : 0) + (routeEdges(r).some(e => e.wide) ? 2 : 0);
    if (score > bestScore) { bestScore = score; best = r }
  }
  return best;
}

// ---------- ציור המפה ב-SVG
const C = { ink: '#1A2030', green: '#23A55A', greenD: '#17803F', yel: '#FFC917', blue: '#1D5BBF', red: '#E8452C', mute: '#4A5266', asph: '#3A4152', land: '#EFE6CF', bld: '#E2D6B8', edge: '#FBF8EF' };
const RW_MAP = e => e.wide ? 30 : e.oneway ? 15 : 20;
export const BOUNDS = { x0: -120, y0: -120, x1: XS[5] + 120, y1: YS[5] + 120 };
let baseCache = null;
function cellRect(c, r, inset) { return { x: XS[c] + inset, y: YS[r] + inset, w: XS[c + 1] - XS[c] - inset * 2, h: YS[r + 1] - YS[r] - inset * 2 } }
function baseMap() {
  if (baseCache) return baseCache;
  let s = `<rect x="-600" y="-600" width="${XS[5] + 1200}" height="${YS[5] + 1200}" fill="${C.land}"/>`;
  // בלוקים
  for (let c = -1; c < 6; c++) for (let r = -1; r < 6; r++) {
    const x0 = c < 0 ? -420 : XS[c], x1 = c >= 5 ? XS[5] + 420 : XS[c + 1], y0 = r < 0 ? -420 : YS[r], y1 = r >= 5 ? YS[5] + 420 : YS[r + 1], kind = CELLS[c + ',' + r];
    const R = { x: x0 + 22, y: y0 + 22, w: x1 - x0 - 44, h: y1 - y0 - 44 };
    if (kind === 'park' || kind === 'park2') {
      s += `<rect x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" rx="22" fill="#BCE2C6"/>`;
      for (let i = 0; i < 9; i++) { const tx = R.x + 22 + ((i * 53) % (R.w - 44)), ty = R.y + 22 + ((i * 71 + 17) % (R.h - 44)); s += `<circle cx="${tx}" cy="${ty}" r="${11 + (i % 3) * 3}" fill="${C.green}"/>` }
    } else if (kind === 'school') {
      s += `<rect x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" rx="12" fill="#F3D98A"/><rect x="${R.x + 16}" y="${R.y + 16}" width="${R.w - 32}" height="${R.h * .42}" rx="8" fill="${C.bld}"/>`;
    } else if (kind === 'shops') {
      s += `<rect x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" rx="12" fill="#D9DCE6"/><rect x="${R.x + 14}" y="${R.y + 14}" width="${R.w - 28}" height="${R.h * .4}" rx="8" fill="${C.bld}"/>`;
      for (let i = 0; i < 7; i++) s += `<rect x="${R.x + 22 + i * 20}" y="${R.y + R.h * .62}" width="3" height="${R.h * .26}" fill="#fff"/>`;
    } else {
      const seedv = (c + 2) * 7 + (r + 2) * 13; const split = seedv % 3;
      if (split === 0 || R.w > 300 || R.h > 300) s += `<rect x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" rx="12" fill="${C.bld}"/>`;
      else if (split === 1) { const w1 = R.w * .56; s += `<rect x="${R.x}" y="${R.y}" width="${w1}" height="${R.h}" rx="12" fill="${C.bld}"/><rect x="${R.x + w1 + 12}" y="${R.y}" width="${R.w - w1 - 12}" height="${R.h * .6}" rx="12" fill="${C.bld}"/>` }
      else { const h1 = R.h * .5; s += `<rect x="${R.x}" y="${R.y}" width="${R.w}" height="${h1}" rx="12" fill="${C.bld}"/><rect x="${R.x}" y="${R.y + h1 + 12}" width="${R.w * .64}" height="${R.h - h1 - 12}" rx="12" fill="${C.bld}"/>` }
    }
  }
  const line = (e, col, wd, cap = 'butt') => { const A = NODES[e.a], B = NODES[e.b]; return `<path d="M${A.x} ${A.y}L${B.x} ${B.y}" stroke="${col}" stroke-width="${wd}" stroke-linecap="${cap}" fill="none"/>` };
  const es = Object.values(EDGES), ns = Object.values(NODES);
  for (const e of es) s += line(e, C.edge, RW_MAP(e) + 10, 'round');
  for (const n of ns) if (n.t === 'rb') s += `<circle cx="${n.x}" cy="${n.y}" r="35" fill="${C.edge}"/>`;
  for (const e of es) s += line(e, C.asph, RW_MAP(e), 'round');
  for (const e of es) if (e.wide) { const A = NODES[e.a], B = NODES[e.b]; s += `<path d="M${A.x} ${A.y}L${B.x} ${B.y}" stroke="#5B6377" stroke-width="1.6" stroke-dasharray="10 9" fill="none"/>` }
  for (const n of ns) if (n.t === 'rb') s += `<circle cx="${n.x}" cy="${n.y}" r="30" fill="${C.asph}"/><circle cx="${n.x}" cy="${n.y}" r="14" fill="${C.green}"/>`;
  // מעברי חצייה ופסי האטה
  for (const e of es) for (const f of e.feats) {
    const A = NODES[e.a], x = e.vert ? A.x : A.x + f.pos, y = e.vert ? A.y + f.pos : A.y, w = RW_MAP(e);
    if (f.t === 'cw') for (let i = 0; i < 4; i++) s += e.vert ? `<rect x="${x - w / 2 + 2 + i * (w - 4) / 4}" y="${y - 6}" width="${(w - 4) / 4 - 2.4}" height="12" fill="#fff"/>` : `<rect x="${x - 6}" y="${y - w / 2 + 2 + i * (w - 4) / 4}" width="12" height="${(w - 4) / 4 - 2.4}" fill="#fff"/>`;
    if (f.t === 'bus') s += `<rect x="${x + (e.vert ? w / 2 + 2 : -9)}" y="${y + (e.vert ? -9 : w / 2 + 2)}" width="${e.vert ? 7 : 18}" height="${e.vert ? 18 : 7}" rx="2" fill="${C.yel}"/>`;
  }
  // אין כניסה
  for (const e of es) if (e.oneway) { const n = NODES[e.oneway === 'ab' ? e.b : e.a], m = NODES[e.oneway === 'ab' ? e.a : e.b], k = 30 / e.len, x = n.x + (m.x - n.x) * k, y = n.y + (m.y - n.y) * k;
    s += `<circle cx="${x}" cy="${y}" r="9" fill="${C.red}" stroke="#fff" stroke-width="2"/><rect x="${x - 5.5}" y="${y - 1.8}" width="11" height="3.6" fill="#fff"/>` }
  // רמזורים
  for (const n of ns) if (n.t === 'light') s += `<rect x="${n.x + 17}" y="${n.y - 33}" width="11" height="22" rx="5" fill="${C.ink}"/><circle cx="${n.x + 22.5}" cy="${n.y - 27}" r="2.6" fill="${C.red}"/><circle cx="${n.x + 22.5}" cy="${n.y - 22}" r="2.6" fill="${C.yel}"/><circle cx="${n.x + 22.5}" cy="${n.y - 17}" r="2.6" fill="${C.green}"/>`;
  // שמות רחובות: פעם אחת לכל רחוב, על המקטע הארוך הפנוי
  const labeled = {};
  for (const e of es) { (labeled[e.name] = labeled[e.name] || []).push(e) }
  for (const [name, list] of Object.entries(labeled)) {
    const pickE = list.filter(e => !e.oneway); const picks = pickE.length > 3 ? [pickE[1], pickE[pickE.length - 1]] : [pickE[0]];
    for (const e of picks) { if (!e) continue; const A = NODES[e.a], B = NODES[e.b], x = (A.x + B.x) / 2 + (e.vert ? 0 : e.feats.length ? -48 : 0), y = (A.y + B.y) / 2 + (e.vert ? (e.feats.length ? -48 : 0) : 0);
      s += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${e.wide ? 15 : 12.5}" font-weight="700" fill="#fff" ${e.vert ? `transform="rotate(-90 ${x} ${y})"` : ''}>${name}</text>` }
  }
  for (const p of PLACES) { const [c, r] = p.cell.split(',').map(Number), R = cellRect(c, r, 22);
    s += `<text x="${R.x + R.w / 2}" y="${R.y + R.h * (p.kind === 'park' ? .5 : .78)}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="800" fill="${p.kind === 'park' ? C.greenD : C.mute}">${p.name}</text>` }
  return baseCache = s;
}
export function pathD(route) { return route.map((id, i) => (i ? 'L' : 'M') + NODES[id].x + ' ' + NODES[id].y).join('') }
export function ptsD(pts) { return pts.map((p, i) => (i ? 'L' : 'M') + Math.round(p[0]) + ' ' + Math.round(p[1])).join('') }
export function stroke(d, col, wd = 13) { return `<path d="${d}" fill="none" stroke="#fff" stroke-width="${wd + 8}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${wd}" stroke-linecap="round" stroke-linejoin="round"/>` }
export function pin(kind, x, y, label = '', k = 1, attr = '') {
  const r = 22 * k, sw = 4 * k, fs = 24 * k;
  const t = (c, size = fs) => `<text x="${x}" y="${y + 1}" text-anchor="middle" dominant-baseline="central" font-size="${size}" font-weight="800" fill="${c}">${label}</text>`;
  let s = '';
  if (kind === 'done') s = `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.green}" stroke="${C.ink}" stroke-width="${sw}"/><path d="M${x - 9 * k} ${y + 1 * k}l${6.5 * k} ${6.5 * k} ${11.5 * k} ${-12.5 * k}" fill="none" stroke="${C.ink}" stroke-width="${4.6 * k}" stroke-linecap="round" stroke-linejoin="round"/>`;
  else if (kind === 'now') s = `<circle cx="${x}" cy="${y}" r="${r + 8 * k}" fill="${C.yel}" stroke="${C.ink}" stroke-width="${sw}"/><circle cx="${x}" cy="${y}" r="${r - 1}" fill="${C.blue}" stroke="${C.ink}" stroke-width="${sw}"/>` + t('#fff');
  else if (kind === 'open') s = `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.red}" stroke="${C.ink}" stroke-width="${sw}"/><circle cx="${x}" cy="${y}" r="${r - 8.5 * k}" fill="#fff"/>` + t(C.ink, 19 * k);
  else if (kind === 'park') s = `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="${8 * k}" fill="${C.blue}" stroke="${C.ink}" stroke-width="${sw}"/><text x="${x}" y="${y + 1}" text-anchor="middle" dominant-baseline="central" font-size="${fs + 2}" font-weight="800" fill="#fff">P</text>`;
  else if (kind === 'test') s = `<rect x="${x - 40 * k}" y="${y - 21 * k}" width="${80 * k}" height="${42 * k}" rx="${10 * k}" fill="${C.yel}" stroke="${C.ink}" stroke-width="${sw}"/>` + t(C.ink, 22 * k);
  else if (kind === 'err') s = `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.yel}" stroke="${C.ink}" stroke-width="${sw}"/>` + t(C.ink);
  else if (kind === 'errh') s = `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.red}" stroke="${C.ink}" stroke-width="${sw}"/>` + t('#fff');
  else if (kind === 'stop') s = `<circle cx="${x}" cy="${y}" r="${r + 16 * k}" fill="${C.red}" opacity=".25"/><circle cx="${x}" cy="${y}" r="${r - 4 * k}" fill="${C.red}" stroke="#fff" stroke-width="${5 * k}"/>`;
  else if (kind === 'weak') s = `<circle cx="${x}" cy="${y}" r="${r + 14 * k}" fill="${C.yel}" opacity=".45"/><circle cx="${x}" cy="${y}" r="${r - 7 * k}" fill="${C.yel}" stroke="${C.ink}" stroke-width="${sw}"/>`;
  else if (kind === 'halo') s = `<circle cx="${x}" cy="${y}" r="${60 * k}" fill="${C.blue}" opacity=".18"/>`;
  else if (kind === 'start') s = `<circle cx="${x}" cy="${y}" r="${13 * k}" fill="#fff" stroke="${C.ink}" stroke-width="${5 * k}"/>`;
  else if (kind === 'end') s = `<circle cx="${x}" cy="${y}" r="${13 * k}" fill="${C.ink}" stroke="#fff" stroke-width="${5 * k}"/>`;
  return attr ? `<g ${attr}><circle cx="${x}" cy="${y}" r="${30 * k}" fill="transparent"/>${s}</g>` : s;
}
export function mapSvg(overlay = '', vb = null) {
  const b = vb || [BOUNDS.x0, BOUNDS.y0, BOUNDS.x1 - BOUNDS.x0, BOUNDS.y1 - BOUNDS.y0];
  return `<svg class="map" viewBox="${b.join(' ')}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${baseMap()}<g class="ov">${overlay}</g></svg>`;
}
export function boundsOf(pts, pad = 90) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  return [x0, y0, x1 - x0, y1 - y0];
}
export const nodePt = id => [NODES[id].x, NODES[id].y];
export const MAPC = C;
