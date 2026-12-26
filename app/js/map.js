// העיר של טסטי: גרף הרחובות המשותף למפה (SVG) ולעולם התלת־ממדי.
// יחידות: מטרים. x מזרחה, y דרומה (במפה למטה). בסימולציה y הופך ל-z.
// העיר נבנית מזרע קבוע, כך שהיא זהה בכל מכשיר ובכל הפעלה (ההתקדמות נשמרת לפי מזהה מקטע).

export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const R0 = rng(20261220);
const rshuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R0() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };
// העיר המקורית היא רשת של 19 על 19. אסור לשנות אותה: ההתקדמות נשמרת לפי המקטעים שלה.
// סביבה, ממזרח ומדרום, יש שכונות ויישובים שנבנים אחר כך מזרע נפרד
const C0 = 19, N0 = 19; export const NC = 27, NR = 27;
const b36 = i => i.toString(36);
export const nid = (c, r) => b36(c) + b36(r);
export const XS = [0], YS = [0];
for (let i = 1; i < C0; i++) XS.push(XS[i - 1] + 170 + Math.floor(R0() * 8) * 10);
for (let i = 1; i < N0; i++) YS.push(YS[i - 1] + 170 + Math.floor(R0() * 8) * 10);
const VN = ['רחוב הרימון', 'רחוב הגפן', 'שדרות הדקלים', 'רחוב התאנה', 'רחוב האלון', 'רחוב החרוב', 'רחוב הברוש', 'שדרות ירושלים', 'רחוב האורן', 'רחוב הצבר', 'רחוב הלילך', 'רחוב היסמין', 'שדרות הנשיא', 'רחוב הורד', 'רחוב הסביון', 'רחוב הרקפת', 'שדרות העצמאות', 'רחוב החצב', 'רחוב הדולב'];
const HN = ['רחוב הנרקיס', 'רחוב התמר', 'דרך הזית', 'רחוב השקד', 'רחוב האגוז', 'רחוב הכלנית', 'דרך הים', 'רחוב הצאלון', 'רחוב השיטה', 'רחוב האשל', 'דרך השלום', 'רחוב התות', 'רחוב הערבה', 'רחוב ההדס', 'רחוב האירוס', 'דרך הגליל', 'רחוב הנורית', 'רחוב הדפנה', 'רחוב הצבעוני'];
const WV = new Set([2, 7, 12, 16]), WH = new Set([2, 6, 10, 15]);       // שדרות ודרכים ראשיות: שני נתיבים לכל כיוון
const RBNAMES = ['התמר', 'הזית', 'השקד', 'הים', 'הפרחים', 'השלום', 'הניצחון', 'החירות', 'הבנים', 'המייסדים', 'הגבורה', 'התקווה', 'האחדות', 'המעיין', 'הבאר', 'הטחנה', 'השוק', 'הרכבת', 'הנמל', 'המגדלור',
  'הדייגים', 'האומנים', 'הספורט', 'המוזיקה', 'הספרים', 'המדע', 'הכוכבים', 'השמש', 'הירח', 'הרוח', 'הגשם', 'הסלע', 'הנחל', 'ההר', 'העמק', 'המדבר', 'היער', 'הכרם', 'הפרדס', 'השדה', 'הגורן', 'הבוסתן', 'הסנונית', 'הדוכיפת',
  'הצבי', 'האיילה', 'הנשר', 'היונה', 'החסידה', 'השחף', 'הדרור', 'הפעמון', 'השעון', 'המזרקה', 'הגשר', 'השער', 'המצודה', 'החומה', 'הארמון', 'הגן', 'הילדים', 'הנוער', 'הוותיקים', 'העולים', 'החלוצים', 'הבונים', 'הנוטעים',
  'הרועים', 'הקוצרים', 'הזורעים', 'הבוצרים', 'המסיק', 'הקציר', 'האסיף', 'הביכורים', 'האביב', 'הסתיו', 'הקיץ', 'החורף', 'הזריחה', 'השקיעה'];

// ---------- בניית הגרף: רשת, בלוקים גדולים, מקטעים שהוסרו (צומתי T ופינות), ואז בקרת צמתים
const has = new Set(), E0 = new Map();
for (let c = 0; c < C0; c++) for (let r = 0; r < N0; r++) has.add(nid(c, r));
for (let c = 0; c < C0; c++) for (let r = 0; r < N0; r++) {
  if (r < N0 - 1) E0.set('v' + nid(c, r), { id: 'v' + nid(c, r), a: nid(c, r), b: nid(c, r + 1), vert: true, idx: c, c, r });
  if (c < C0 - 1) E0.set('h' + nid(c, r), { id: 'h' + nid(c, r), a: nid(c, r), b: nid(c + 1, r), vert: false, idx: r, c, r });
}
const isWide = e => e.vert ? WV.has(e.idx) : WH.has(e.idx);
const cr = id => [parseInt(id[0], 36), parseInt(id[1], 36)];
function armsOf(id) { const [c, r] = cr(id), o = {}; let e;
  if (r > 0 && (e = E0.get('v' + nid(c, r - 1)))) o.N = e; if ((e = E0.get('v' + id))) o.S = e; if (c > 0 && (e = E0.get('h' + nid(c - 1, r)))) o.W = e; if ((e = E0.get('h' + id))) o.E = e; return o }
function okNode(id, bendOk) { const k = Object.keys(armsOf(id)); if (k.length >= 3) return true; if (k.length !== 2) return false; const ns = k.filter(x => x === 'N' || x === 'S').length; return ns === 1 && bendOk }
function connected() { const ids = [...has], seen = new Set([ids[0]]), q = [ids[0]]; while (q.length) { const id = q.pop(); for (const e of Object.values(armsOf(id))) { const o = e.a === id ? e.b : e.a; if (!seen.has(o)) { seen.add(o); q.push(o) } } } return seen.size === ids.length }
// בלוקים גדולים (פארק, אגם, קניון): צומת פנימי שנמחק ומאחד ארבעה תאים
const BIG = [];
{ const cand = []; for (let c = 2; c < C0 - 2; c++) for (let r = 2; r < N0 - 2; r++) if (!WV.has(c) && !WH.has(r)) cand.push([c, r]); rshuffle(cand);
  const kinds = ['park', 'lake', 'shops', 'park', 'lake', 'shops', 'park', 'park', 'lake', 'shops'], names = { park: ['פארק העיר', 'פארק הנחל', 'יער הילדים', 'פארק הגבעה'], lake: ['האגם', 'בריכת החורף', 'אגם הברבורים'], shops: ['קניון טסטי', 'השוק הגדול', 'מתחם התחנה'] }, cnt = {};
  for (const [c, r] of cand) { if (BIG.length >= kinds.length) break; if (BIG.some(b => Math.max(Math.abs(b.c - c), Math.abs(b.r - r)) < 4)) continue;
    const kind = kinds[BIG.length]; cnt[kind] = (cnt[kind] || 0) + 1; const id = nid(c, r); for (const e of Object.values(armsOf(id))) E0.delete(e.id); has.delete(id); BIG.push({ c, r, kind, name: names[kind][cnt[kind] - 1] }) } }
// מקטעים שהוסרו: יוצרים צומתי T, פינות וכבישים מפותלים
{ const list = rshuffle([...E0.values()].filter(e => !isWide(e))); let left = Math.round(E0.size * .17);
  for (const e of list) { if (!left) break; E0.delete(e.id); const bend = R0() < .5; if (okNode(e.a, bend) && okNode(e.b, bend) && connected()) left--; else E0.set(e.id, e) } }

export const NODES = {};
export const EDGES = {};
const SCHOOLS = new Set(); export const CELLS = {}; export const PLACES = [];
for (const b of BIG) { for (const [dc, dr] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) CELLS[(b.c + dc) + ',' + (b.r + dr)] = b.kind; PLACES.push({ x: XS[b.c], y: YS[b.r], name: b.name, kind: b.kind, big: true }) }
{ let np = 0, ns = 0, nsh = 0; const cells = []; for (let c = 0; c < C0 - 1; c++) for (let r = 0; r < N0 - 1; r++) if (!CELLS[c + ',' + r]) cells.push([c, r]); rshuffle(cells);
  const far = (c, r, kind, d) => !Object.entries(CELLS).some(([k, v]) => { if (v !== kind) return false; const [a, b] = k.split(',').map(Number); return Math.max(Math.abs(a - c), Math.abs(b - r)) < d });
  const PN = ['גן הדקלים', 'גן השקד', 'גן הוורדים', 'גן הפסלים', 'גן המשחקים', 'גן הבנים', 'גן הזיתים', 'חורשת האורנים', 'גן הציפורים', 'גן הפרפרים', 'גן הסלעים', 'גן המעיין', 'גן התבלינים', 'חורשת האקליפטוס', 'גן האביב', 'גן הנדיב', 'גן השעשועים', 'גן הכלניות', 'גן התמרים', 'גן הרימונים', 'גן האגוזים', 'גן השלום'];
  const SN = ['בית ספר הדקל', 'בית ספר אלונים', 'בית ספר רימון', 'בית ספר הגפן', 'בית ספר ניצנים', 'בית ספר שקד', 'בית ספר יובלים', 'בית ספר אופק', 'בית ספר נופים', 'בית ספר מעיינות'];
  for (const [c, r] of cells) { const key = c + ',' + r, mid = { x: (XS[c] + XS[c + 1]) / 2, y: (YS[r] + YS[r + 1]) / 2 }, nearWide = WV.has(c) || WV.has(c + 1) || WH.has(r) || WH.has(r + 1);
    if (np < PN.length && far(c, r, 'park', 3)) { CELLS[key] = 'park'; PLACES.push({ ...mid, name: PN[np++], kind: 'park' }) }
    else if (ns < SN.length && !nearWide && far(c, r, 'school', 4) && far(c, r, 'park', 2)) { CELLS[key] = 'school'; SCHOOLS.add(key); PLACES.push({ ...mid, name: SN[ns++], kind: 'school' }) }
    else if (nsh < 16 && nearWide && far(c, r, 'shops', 3)) { CELLS[key] = 'shops'; nsh++; if (nsh % 2) PLACES.push({ ...mid, name: nsh % 4 === 1 ? 'מרכז מסחרי' : 'שוק', kind: 'shops' }) } } }

{ let rbn = 0;
  for (const id of has) { const [c, r] = cr(id), arms = armsOf(id), ks = Object.keys(arms), wv = (arms.N && isWide(arms.N)) || (arms.S && isWide(arms.S)), wh = (arms.E && isWide(arms.E)) || (arms.W && isWide(arms.W)); const u = R0();
    let t, major = null, minor = null, rb2 = false;
    if (ks.length === 2) t = 'bend';
    else if (wv && wh) { if (u < .55) t = 'light'; else { t = 'rb'; rb2 = true } }
    else if (wv || wh) { if (u < .28) t = 'light'; else if (u < .54) { t = 'rb'; rb2 = true } else { t = 'sign'; major = wv ? 'v' : 'h'; minor = R0() < .65 ? 'stop' : 'yield' } }
    else { const through = ks.length === 3 ? (arms.N && arms.S ? 'v' : 'h') : (R0() < .5 ? 'v' : 'h');
      if (u < .15) t = 'rb'; else if (u < .2) { t = 'rb'; rb2 = true } else if (u < .44) t = 'open'; else if (u < .5) t = 'light'; else { t = 'sign'; major = through; minor = R0() < .6 ? 'stop' : 'yield' } }
    NODES[id] = { id, c, r, x: XS[c], y: YS[r], t, major, minor, rb2, name: t === 'rb' && rbn < RBNAMES.length ? 'כיכר ' + RBNAMES[rbn++] : null, arms: {} } } }
// אין כניסה: רחובות חד־סטריים קצרים. מסלולי הנהיגה לא עוברים בהם, הם שם כדי שלא תיכנס
const ONEWAY = {};
{ const busy = new Set(); let n = 0;
  for (const e of rshuffle([...E0.values()])) { if (n >= 26) break; const A = NODES[e.a], B = NODES[e.b]; if (isWide(e) || A.t === 'rb' || B.t === 'rb' || A.t === 'bend' || B.t === 'bend' || busy.has(e.a) || busy.has(e.b)) continue;
    if (Object.keys(armsOf(e.a)).length + Object.keys(armsOf(e.b)).length < 7) continue; ONEWAY[e.id] = R0() < .5 ? 'ab' : 'ba'; n++;
    for (const id of [e.a, e.b]) { busy.add(id); for (const x of Object.values(armsOf(id))) { busy.add(x.a); busy.add(x.b) } } } }
for (const e0 of E0.values()) {
  const A = NODES[e0.a], B = NODES[e0.b], vert = e0.vert, len = vert ? B.y - A.y : B.x - A.x, wide = isWide(e0);
  // תא משמאל/מעל ותא מימין/מתחת למקטע: ליד בית ספר המהירות 30
  const cells = vert ? [(e0.c - 1) + ',' + e0.r, e0.c + ',' + e0.r] : [e0.c + ',' + (e0.r - 1), e0.c + ',' + e0.r], school = !wide && cells.some(k => SCHOOLS.has(k));
  const u = R0(), ft = ONEWAY[e0.id] ? (u < .3 ? 'cw' : null) : school ? (u < .45 ? 'bump' : u < .9 ? 'cw' : null) : wide ? (u < .26 ? 'cw' : u < .48 ? 'bus' : null) : (u < .27 ? 'cw' : u < .5 ? 'bump' : u < .58 ? 'bus' : null);
  const e = EDGES[e0.id] = { id: e0.id, a: e0.a, b: e0.b, vert, len, name: vert ? VN[e0.idx] : HN[e0.idx], wide, oneway: ONEWAY[e0.id] || null, limit: school ? 30 : 50, feats: ft ? [{ t: ft, pos: Math.round(len / 2) }] : [] };
  if (vert) { A.arms.S = e; B.arms.N = e } else { A.arms.E = e; B.arms.W = e }
}


// ---------- הרחבת העיר: שכונות חדשות ממזרח ומדרום, וביניהן כבישים בין־עירוניים
// GAP = עמודות ושורות של שדות. רק הדרכים הראשיות חוצות אותן, והמהירות שם 80
const GAP = new Set([18, 22]), R2 = rng(20261227), shuffle2 = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R2() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };
for (const A of [XS, YS]) for (let i = 19; i < 27; i++) A.push(A[i - 1] + (GAP.has(i - 1) ? 380 + Math.floor(R2() * 7) * 10 : 160 + Math.floor(R2() * 9) * 10));
VN.push('רחוב הסיגלית', 'שדרות המייסדים', 'רחוב הנרקיסים', 'רחוב הזמיר', 'רחוב השקמה', 'רחוב הלבנה', 'שדרות הדרום', 'רחוב הקשת');
HN.push('רחוב המרווה', 'שדרות המדע', 'רחוב הרותם', 'רחוב הלוטוס', 'רחוב האלה', 'רחוב הגומא', 'דרך הנגב', 'רחוב הערמון');
for (const k of [20, 25]) { WV.add(k); WH.add(k) }
export const HOODS = { old: 'העיר העתיקה', sea: 'שכונת הטיילת', new: 'השכונה החדשה', ind: 'אזור התעשייה', mid: 'מרכז העיר', garden: 'שכונת הגנים', port: 'הנמל', campus: 'קריית המדע', tower: 'רובע המגדלים', village: 'הכפר', south: 'עיר הדרום', road: 'בין־עירוני' };
const inGap = (A, v) => (v > A[18] && v < A[19]) || (v > A[22] && v < A[23]);
// לאיזו שכונה שייכת נקודה על המפה
export function hoodAt(x, y) {
  const tol = 1; if (x <= XS[18] + tol && y <= YS[18] + tol) { const u = x / XS[18] - .5, v = y / YS[18] - .5; return Math.hypot(u, v) < .2 ? 'mid' : v < 0 ? (u > 0 ? 'old' : 'sea') : (u > 0 ? 'new' : 'ind') }
  if (inGap(XS, x) || inGap(YS, y)) return 'road';
  const E = x > XS[18] + tol, F = y > YS[18] + tol, far = x >= XS[23] || y >= YS[23];
  if (E && F) return far ? 'south' : 'tower'; if (far) return 'village';
  return E ? (y < YS[9] + tol ? 'garden' : 'port') : (x < XS[9] + tol ? 'campus' : 'tower');
}
{ const isNew = (c, r) => c > 18 || r > 18, added = [], touched = new Set();
  for (let c = 0; c < NC; c++) for (let r = 0; r < NR; r++) if (isNew(c, r)) has.add(nid(c, r));
  for (let c = 0; c < NC; c++) for (let r = 0; r < NR; r++) {
    if (r < NR - 1 && isNew(c, r + 1) && (!GAP.has(r) || WV.has(c))) added.push({ id: 'v' + nid(c, r), a: nid(c, r), b: nid(c, r + 1), vert: true, idx: c, c, r });
    if (c < NC - 1 && isNew(c + 1, r) && (!GAP.has(c) || WH.has(r))) added.push({ id: 'h' + nid(c, r), a: nid(c, r), b: nid(c + 1, r), vert: false, idx: r, c, r }) }
  for (const e of added) { E0.set(e.id, e); if (!isNew(...cr(e.a))) touched.add(e.a) }
  const hwy = e => GAP.has(e.vert ? e.r : e.c);
  { const list = shuffle2(added.filter(e => !isWide(e))); let left = Math.round(added.length * .17);
    for (const e of list) { if (!left) break; E0.delete(e.id); const bend = R2() < .25; if (okNode(e.a, bend) && okNode(e.b, bend) && connected()) left--; else E0.set(e.id, e) } }
  const PK2 = ['גן הזמיר', 'גן האורנים', 'גן הסיגליות', 'פארק המדע', 'גן הנמל', 'גן השקמים', 'פארק הדרום', 'גן הלבנה', 'גן הקשת', 'גן הערמונים', 'גן הרוח', 'גן הצדפים', 'גן התלמידים', 'גן הכוכבים', 'גן הדרור', 'גן האלה'], SC2 = ['בית ספר הזמיר', 'בית ספר שקמים', 'בית ספר המדע', 'בית ספר הדרום', 'בית ספר קשת', 'בית ספר ערמונים'];
  const cells = []; for (let c = 0; c < NC - 1; c++) for (let r = 0; r < NR - 1; r++) if (isNew(c + 1, r + 1)) { if (GAP.has(c) || GAP.has(r)) CELLS[c + ',' + r] = 'field'; else cells.push([c, r]) }
  let np = 0, ns = 0; const near = (c, r, kind, d) => { for (let i = -d; i <= d; i++) for (let j = -d; j <= d; j++) if (CELLS[(c + i) + ',' + (r + j)] === kind) return true; return false };
  for (const [c, r] of shuffle2(cells)) { const x = (XS[c] + XS[c + 1]) / 2, y = (YS[r] + YS[r + 1]) / 2, w = WV.has(c) || WV.has(c + 1) || WH.has(r) || WH.has(r + 1), hd = hoodAt(x, y), key = c + ',' + r;
    if (np < PK2.length && !near(c, r, 'park', 2)) { CELLS[key] = 'park'; PLACES.push({ x, y, name: PK2[np++], kind: 'park' }) }
    else if (ns < SC2.length && !w && !near(c, r, 'school', 4)) { CELLS[key] = 'school'; SCHOOLS.add(key); PLACES.push({ x, y, name: SC2[ns++], kind: 'school' }) }
    else if (hd === 'village' && R2() < .4) CELLS[key] = 'field';
    else if (w && hd !== 'village' && !near(c, r, 'shops', 2)) CELLS[key] = 'shops' }
  // צמתים: החדשים, וגם הצמתים בקצה העיר הישנה שקיבלו זרוע נוספת
  let rn = 0; const RN2 = ['הזמיר', 'המדע', 'הנמל הישן', 'השקמה', 'הדרום', 'הלבנה', 'הקשת', 'האלה', 'המפרש', 'העוגן', 'הלוטוס', 'הגומא', 'המעבדה', 'הטלסקופ', 'הערבה', 'הנגב', 'התלם', 'האסם', 'הכוורת', 'הפעמונים', 'הדגן', 'המשעול', 'השביל', 'המגדל', 'האופק', 'הכוכב'];
  for (const id of [...has].filter(id => isNew(...cr(id)) || touched.has(id))) { const [c, r] = cr(id), arms = armsOf(id), ks = Object.keys(arms), A = Object.values(arms), wv = (arms.N && isWide(arms.N)) || (arms.S && isWide(arms.S)), wh = (arms.E && isWide(arms.E)) || (arms.W && isWide(arms.W)), u = R2(), hd = hoodAt(XS[c], YS[r]);
    let t, major = null, minor = null, rb2 = false;
    if (ks.length === 2) t = 'bend';
    else if (A.some(hwy)) { if (u < .55) t = 'light'; else { t = 'rb'; rb2 = true } }
    else if (wv && wh) { if (u < .5) t = 'light'; else { t = 'rb'; rb2 = true } }
    else if (wv || wh) { if (u < .32) t = 'light'; else if (u < .52) { t = 'rb'; rb2 = true } else { t = 'sign'; major = wv ? 'v' : 'h'; minor = R2() < .6 ? 'stop' : 'yield' } }
    else { const through = ks.length === 3 ? (arms.N && arms.S ? 'v' : 'h') : (R2() < .5 ? 'v' : 'h'), rb = { garden: .38, village: .2, campus: .26 }[hd] || .16, op = rb + ({ garden: .22, village: .3, port: .08 }[hd] || .18), li = op + ({ tower: .2, campus: .12 }[hd] || .05);
      if (u < rb) t = 'rb'; else if (u < op) t = 'open'; else if (u < li) t = 'light'; else { t = 'sign'; major = through; minor = R2() < .55 ? 'stop' : 'yield' } }
    const old = NODES[id]; NODES[id] = { id, c, r, x: XS[c], y: YS[r], t, major, minor, rb2, name: t === 'rb' ? (old && old.name) || (rn < RN2.length ? 'כיכר ' + RN2[rn++] : null) : null, arms: old ? old.arms : {} } }
  // חד־סטריים, כמו בעיר הישנה
  const one = {}, busy = new Set(); let n1 = 0;
  for (const e of shuffle2(added.filter(e => E0.has(e.id)))) { if (n1 >= 24) break; const A = NODES[e.a], B = NODES[e.b]; if (isWide(e) || touched.has(e.a) || 'rb bend'.includes(A.t) || 'rb bend'.includes(B.t) || busy.has(e.a) || busy.has(e.b) || Object.keys(armsOf(e.a)).length + Object.keys(armsOf(e.b)).length < 7) continue;
    one[e.id] = R2() < .5 ? 'ab' : 'ba'; n1++; for (const id of [e.a, e.b]) { busy.add(id); for (const x of Object.values(armsOf(id))) { busy.add(x.a); busy.add(x.b) } } }
  for (const e0 of added) { if (!E0.has(e0.id)) continue; const A = NODES[e0.a], B = NODES[e0.b], vert = e0.vert, len = vert ? B.y - A.y : B.x - A.x, wide = isWide(e0), hw = hwy(e0), hd = hoodAt((A.x + B.x) / 2, (A.y + B.y) / 2);
    const around = vert ? [(e0.c - 1) + ',' + e0.r, e0.c + ',' + e0.r] : [e0.c + ',' + (e0.r - 1), e0.c + ',' + e0.r], school = !wide && around.some(k => SCHOOLS.has(k)), zone = !wide && !school && hd === 'garden', ow = one[e0.id] || null, u = R2();
    const ft = hw ? null : ow ? (u < .3 ? 'cw' : null) : school ? (u < .45 ? 'bump' : u < .9 ? 'cw' : null) : zone ? (u < .45 ? 'bump' : u < .7 ? 'cw' : null) : hd === 'village' && !wide ? (u < .3 ? 'bump' : u < .42 ? 'cw' : u < .5 ? 'bus' : null) : wide ? (u < .28 ? 'cw' : u < .5 ? 'bus' : null) : (u < .3 ? 'cw' : u < .48 ? 'bump' : u < .58 ? 'bus' : null);
    const e = EDGES[e0.id] = { id: e0.id, a: e0.a, b: e0.b, vert, len, name: vert ? VN[e0.idx] : HN[e0.idx], wide, oneway: ow, limit: hw ? 80 : school || zone ? 30 : 50, zone, feats: ft ? [{ t: ft, pos: Math.round(len / 2) }] : [] };
    if (vert) { A.arms.S = e; B.arms.N = e } else { A.arms.E = e; B.arms.W = e } }
}
// נתיבי תחבורה ציבורית מוגרלים מזרע נפרד, כדי שהרחובות הקיימים לא ישתנו
{ const R1 = rng(20261226); for (const e of Object.values(EDGES)) { const u = R1(); e.busl = e.wide && e.limit === 50 && e.len >= 200 && u < .45 } }
// צמתים שמהם יוצאים כדי להתאמן בשכונה מסוימת. 'road' = ליד כביש בין־עירוני
export function zoneNodes(z) { const hw = z === 'road' && new Set(Object.values(EDGES).filter(e => e.limit > 50).flatMap(e => [e.a, e.b]).flatMap(id => nearNodes(id, 3))); return Object.values(NODES).filter(n => hw ? hw.has(n.id) : hoodAt(n.x, n.y) === z).map(n => n.id) }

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
// ספירת מה שיש לאורך מסלול: סוגי צמתים, פניות, תשתית. משמש לבחירת מסלול לשיעור ולטסט
export function describeRoute(route) {
  const c = { rb: 0, rb2: 0, rb2L: 0, rb2R: 0, rb2S: 0, light: 0, lightL: 0, stop: 0, yield: 0, open: 0, bend: 0, prio: 0, trap: 0, cw: 0, bump: 0, bus: 0, wide: 0, busl: 0, van: 0, lightS: 0, lim30: 0, zone: 0, inter: 0, lightR: 0, L: 0, R: 0, S: 0, tj: 0 }; const streets = [];
  for (let i = 0; i < route.length - 1; i++) {
    const e = edgeBetween(route[i], route[i + 1]); if (streets[streets.length - 1] !== e.name) streets.push(e.name);
    e.feats.forEach(f => { if (c[f.t] != null) c[f.t]++ }); if (e.wide) c.wide++; if (i > 0 && i < route.length - 2) { if (e.busl) c.busl++; else if (e.wide && e.feats.some(f => f.t === 'cw')) c.van++ } if (e.zone) c.zone++; else if (e.limit < 50) c.lim30++; if (e.limit > 50) c.inter++;
    if (i < route.length - 2) {
      const n = NODES[route[i + 1]], d = dirBetween(route[i], route[i + 1]), d2 = dirBetween(route[i + 1], route[i + 2]), t = turnOf(d, d2), jt = jtOf(route[i + 1], d);
      if (jt === 'rb' && n.rb2) { c.rb2++; c['rb2' + t]++ } else c[jt]++;
      if (jt === 'light' && t === 'L') c.lightL++; if (jt === 'light' && t === 'R') c.lightR++; if (jt === 'light' && t === 'S' && i < route.length - 3 && !edgeBetween(route[i + 1], route[i + 2]).busl) c.lightS++; if (jt !== 'bend') c[t]++; if (Object.keys(n.arms).length === 3 && jt !== 'bend') c.tj++;
      const ra = relArms(route[i + 1], d);
      if (t === 'S' && i < route.length - 3 && jt !== 'rb') { const t2 = turnOf(d2, dirBetween(route[i + 2], route[i + 3])); if (ra[t2] && ra[t2].noentry) c.trap++ }
    }
  }
  return { ...c, streets, len: routeLen(route) };
}
const IDS = Object.keys(NODES);
const W0 = { rb: 3, rb2: 3, light: 3, stop: 2, yield: [2, 1], open: 2, bend: [1, 1], prio: 1, trap: [3, 3], cw: [1, 3], S: [.6, 4], lim30: [2, 1], wide: [2, 1], bump: [1, 1] };
// מסלול אקראי: הליכה אקראית בלי לחזור לצומת, ובחירת המסלול שמתאים הכי טוב למשקלים (w) ולדרישות המינימום (need)
export function genRoute(n = 13, opt = {}) {
  const R = opt.rand || Math.random, w = opt.w || W0, need = opt.need || {}, max = opt.max || {}, starts = opt.starts && opt.starts.length ? opt.starts : IDS, tries = opt.tries || 400;
  let best = null, bestScore = -1e9;
  for (let k = 0; k < tries; k++) {
    const start = starts[Math.floor(R() * starts.length)]; const r = [start]; const seen = new Set(r);
    while (r.length < n) {
      const cur = r[r.length - 1];
      const opts = ORDER.map(d => NODES[cur].arms[d]).filter(e => e && !e.oneway).map(e => other(e, cur)).filter(x => !seen.has(x));
      if (!opts.length) break; const nx = opts[Math.floor(R() * opts.length)]; r.push(nx); seen.add(nx);
    }
    if (r.length < n) continue;
    const first = edgeBetween(r[0], r[1]), last = edgeBetween(r[n - 2], r[n - 1]);
    if (first.wide || last.wide || last.feats.length || last.len < 170 || (last.limit < 50 && !last.zone)) continue;
    if (NODES[r[1]].t === 'bend' || NODES[r[n - 2]].t === 'bend') continue;
    const d = describeRoute(r); let miss = 0, score = R() * 2;
    for (const key in need) miss += Math.max(0, need[key] - d[key]); for (const key in max) miss += Math.max(0, d[key] - max[key]);
    for (const key in w) { const [wt, cap] = Array.isArray(w[key]) ? w[key] : [w[key], 2]; score += wt * Math.min(d[key], cap) }
    score -= miss * 100;
    if (score > bestScore) { bestScore = score; best = r; best.miss = miss }
  }
  return best;
}
// צמתים במרחק עד hops מקטעים מצומת נתון
export function nearNodes(id, hops) { const seen = new Set([id]); let fr = [id]; for (let h = 0; h < hops; h++) { const nx = []; for (const x of fr) for (const e of Object.values(NODES[x].arms)) { const o = other(e, x); if (!seen.has(o)) { seen.add(o); nx.push(o) } } fr = nx } return [...seen] }

// ---------- ציור המפה ב-SVG. כל שכבה היא path אחד, כדי שגרירה וזום יישארו חלקים גם בטלפון
const C = { ink: '#1A2030', green: '#23A55A', greenD: '#17803F', yel: '#FFC917', blue: '#1D5BBF', red: '#E8452C', mute: '#4A5266', asph: '#3A4152', land: '#EFE6CF', bld: '#E2D6B8', edge: '#FBF8EF' };
const RW_MAP = e => e.wide ? 30 : e.oneway ? 15 : 20;
const XL = XS[NC - 1], YL = YS[NR - 1];
export const BOUNDS = { x0: -120, y0: -120, x1: XL + 120, y1: YL + 120 };
let baseCache = null;
const rect = (x, y, w, h, r = 0) => r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${w}v${h}h${-w}z`;
function baseMap() {
  if (baseCache) return baseCache;
  const P = { bld: '', park: '', tree: '', lake: '', school: '', schoolB: '', shops: '', shopsL: '', field: '', furrow: '', casing: '', asph: '', asphW: '', asphO: '', dash: '', busl: '', cw: '', bus: '', rbO: '', rbA: '', rbG: '' };
  // בלוקים: כל תא נסוג מהכביש רק בצד שיש בו כביש, כך שתאים בלי כביש ביניהם מתאחדים לבלוק אחד
  for (let c = -1; c < NC; c++) for (let r = -1; r < NR; r++) {
    const out = c < 0 || r < 0 || c >= NC - 1 || r >= NR - 1, kind = CELLS[c + ',' + r];
    const eT = !out || (r === NR - 1 && c >= 0 && c < NC - 1) ? EDGES['h' + nid(Math.max(c, 0), Math.max(r, 0))] : null, eB = r + 1 < NR && c >= 0 && c < NC - 1 ? EDGES['h' + nid(c, r + 1)] : null, eL = c >= 0 && r >= 0 && r < NR - 1 ? EDGES['v' + nid(c, r)] : null, eR = c + 1 < NC && r >= 0 && r < NR - 1 ? EDGES['v' + nid(c + 1, r)] : null;
    const x0 = (c < 0 ? -420 : XS[c]) + (eL ? 22 : c < 0 ? 0 : -1), x1 = (c >= NC - 1 ? XL + 420 : XS[c + 1]) - (eR ? 22 : c >= NC - 1 ? 0 : -1), y0 = (r < 0 ? -420 : YS[r]) + (r >= 0 && eT ? 22 : r < 0 ? 0 : -1), y1 = (r >= NR - 1 ? YL + 420 : YS[r + 1]) - (eB ? 22 : r >= NR - 1 ? 0 : -1);
    const R = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, closed = eL && eR && eT && eB, rx = closed ? 12 : 0;
    if (kind === 'field') { P.field += rect(R.x, R.y, R.w, R.h, rx); for (let q = 26; q < R.h - 14; q += 26) P.furrow += `M${R.x + 14} ${R.y + q}h${Math.max(0, R.w - 28)}` }
    else if (kind === 'park') { P.park += rect(R.x, R.y, R.w, R.h, closed ? 22 : 0); for (let i = 0; i < 7; i++) { const tx = R.x + 24 + ((i * 53 + c * 17) % Math.max(1, R.w - 48)), ty = R.y + 24 + ((i * 71 + r * 29 + 17) % Math.max(1, R.h - 48)), rr = 10 + (i % 3) * 3; P.tree += `M${tx - rr} ${ty}a${rr} ${rr} 0 1 0 ${2 * rr} 0a${rr} ${rr} 0 1 0 ${-2 * rr} 0z` } }
    else if (kind === 'lake') P.lake += rect(R.x, R.y, R.w, R.h, closed ? 40 : 0);
    else if (kind === 'school') { P.school += rect(R.x, R.y, R.w, R.h, rx); P.schoolB += rect(R.x + 16, R.y + 16, R.w - 32, R.h * .42, 8) }
    else if (kind === 'shops') { P.shops += rect(R.x, R.y, R.w, R.h, rx); if (closed) { P.bld += rect(R.x + 14, R.y + 14, R.w - 28, R.h * .4, 8); for (let i = 0; i < 7; i++) P.shopsL += rect(R.x + 22 + i * 20, R.y + R.h * .62, 3, R.h * .26) } }
    else if (!closed || out) P.bld += rect(R.x, R.y, R.w, R.h, 0);
    else { const split = ((c + 2) * 7 + (r + 2) * 13) % 3;
      if (split === 0) P.bld += rect(R.x, R.y, R.w, R.h, 12);
      else if (split === 1) { const w1 = Math.round(R.w * .56); P.bld += rect(R.x, R.y, w1, R.h, 12) + rect(R.x + w1 + 12, R.y, R.w - w1 - 12, Math.round(R.h * .6), 12) }
      else { const h1 = Math.round(R.h * .5); P.bld += rect(R.x, R.y, R.w, h1, 12) + rect(R.x, R.y + h1 + 12, Math.round(R.w * .64), R.h - h1 - 12, 12) } }
  }
  const es = Object.values(EDGES), ns = Object.values(NODES), circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  for (const e of es) { const A = NODES[e.a], B = NODES[e.b], d = `M${A.x} ${A.y}L${B.x} ${B.y}`; P[e.wide ? 'asphW' : e.oneway ? 'asphO' : 'asph'] += d; if (e.wide) P.dash += d; if (e.busl) for (const q of [-9, 9]) P.busl += e.vert ? `M${A.x + q} ${A.y + 40}V${B.y - 40}` : `M${A.x + 40} ${A.y + q}H${B.x - 40}` }
  for (const n of ns) if (n.t === 'rb') { const k = n.rb2 ? 1.3 : 1; P.rbO += circ(n.x, n.y, 35 * k); P.rbA += circ(n.x, n.y, 30 * k); P.rbG += circ(n.x, n.y, 14 * k) }
  let sgn = '';
  for (const e of es) for (const f of e.feats) {
    const A = NODES[e.a], x = e.vert ? A.x : A.x + f.pos, y = e.vert ? A.y + f.pos : A.y, w = RW_MAP(e);
    if (f.t === 'cw') for (let i = 0; i < 4; i++) P.cw += e.vert ? rect(x - w / 2 + 2 + i * (w - 4) / 4, y - 6, (w - 4) / 4 - 2.4, 12) : rect(x - 6, y - w / 2 + 2 + i * (w - 4) / 4, 12, (w - 4) / 4 - 2.4);
    if (f.t === 'bus') P.bus += rect(x + (e.vert ? w / 2 + 2 : -9), y + (e.vert ? -9 : w / 2 + 2), e.vert ? 7 : 18, e.vert ? 18 : 7, 2);
  }
  // אין כניסה ורמזורים
  for (const e of es) if (e.oneway) { const n = NODES[e.oneway === 'ab' ? e.b : e.a], m = NODES[e.oneway === 'ab' ? e.a : e.b], k = 30 / e.len, x = n.x + (m.x - n.x) * k, y = n.y + (m.y - n.y) * k;
    sgn += `<circle cx="${x}" cy="${y}" r="9" fill="${C.red}" stroke="#fff" stroke-width="2"/><rect x="${x - 5.5}" y="${y - 1.8}" width="11" height="3.6" fill="#fff"/>` }
  let lt = ['', '', '', ''];
  for (const n of ns) if (n.t === 'light') { lt[0] += rect(n.x + 17, n.y - 33, 11, 22, 5); [27, 22, 17].forEach((dy, i) => { lt[i + 1] += circ(n.x + 22.5, n.y - dy, 2.6) }) }
  const p = (d, a) => d ? `<path d="${d}" ${a}/>` : '';
  let s = `<rect x="-600" y="-600" width="${XL + 1200}" height="${YL + 1200}" fill="${C.land}"/>` + p(P.bld, `fill="${C.bld}"`) + p(P.field, 'fill="#DDDDA6"') + p(P.furrow, 'stroke="#C6CB86" stroke-width="5" fill="none"') + p(P.shops, 'fill="#D9DCE6"') + p(P.shopsL, 'fill="#fff"') + p(P.school, 'fill="#F3D98A"') + p(P.schoolB, `fill="${C.bld}"`) + p(P.park, 'fill="#BCE2C6"') + p(P.tree, `fill="${C.green}"`) + p(P.lake, 'fill="#9CCFEA"')
    + p(P.asph + P.asphW + P.asphO, `stroke="${C.edge}" stroke-width="30" stroke-linecap="round" fill="none"`) + p(P.asphW, `stroke="${C.edge}" stroke-width="40" stroke-linecap="round" fill="none"`) + p(P.rbO, `fill="${C.edge}"`)
    + p(P.asph, `stroke="${C.asph}" stroke-width="20" stroke-linecap="round" fill="none"`) + p(P.asphO, `stroke="${C.asph}" stroke-width="15" stroke-linecap="round" fill="none"`) + p(P.asphW, `stroke="${C.asph}" stroke-width="30" stroke-linecap="round" fill="none"`)
    + p(P.busl, 'stroke="#FFC917" stroke-width="3" opacity=".75" fill="none"') + p(P.dash, 'stroke="#5B6377" stroke-width="1.6" stroke-dasharray="10 9" fill="none"') + p(P.rbA, `fill="${C.asph}"`) + p(P.rbG, `fill="${C.green}"`) + p(P.cw, 'fill="#fff"') + p(P.bus, `fill="${C.yel}"`) + sgn
    + p(lt[0], `fill="${C.ink}"`) + p(lt[1], `fill="${C.red}"`) + p(lt[2], `fill="${C.yel}"`) + p(lt[3], `fill="${C.green}"`);
  // שמות רחובות: כל כמה מקטעים לאורך הרחוב
  const byName = {};
  for (const e of es) { (byName[e.name] = byName[e.name] || []).push(e) }
  for (const [name, list] of Object.entries(byName)) {
    const ok = list.filter(e => !e.oneway);
    for (let i = 1; i < ok.length; i += 4) { const e = ok[i], A = NODES[e.a], B = NODES[e.b], x = (A.x + B.x) / 2 + (e.vert ? 0 : e.feats.length ? -48 : 0), y = (A.y + B.y) / 2 + (e.vert ? (e.feats.length ? -48 : 0) : 0);
      s += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="${e.wide ? 15 : 12.5}" font-weight="700" fill="#fff" ${e.vert ? `transform="rotate(-90 ${x} ${y})"` : ''}>${name}</text>` }
  }
  for (const pl of PLACES) s += `<text x="${pl.x}" y="${pl.y + (pl.kind === 'park' || pl.kind === 'lake' ? 0 : 34)}" text-anchor="middle" dominant-baseline="central" font-size="${pl.big ? 19 : 14}" font-weight="800" fill="${pl.kind === 'park' ? C.greenD : pl.kind === 'lake' ? '#1D5BBF' : C.mute}">${pl.name}</text>`;
  const mx = (a, b) => (XS[a] + XS[b]) / 2, my = (a, b) => (YS[a] + YS[b]) / 2;
  for (const [k, x, y] of [['old', XS[18] * .82, YS[18] * .16], ['sea', XS[18] * .18, YS[18] * .16], ['new', XS[18] * .82, YS[18] * .84], ['ind', XS[18] * .18, YS[18] * .84], ['mid', XS[18] * .5, YS[18] * .44],
    ['garden', mx(19, 22), my(3, 6)], ['port', mx(19, 22), my(12, 15)], ['village', mx(23, 26), my(8, 10)], ['campus', mx(3, 6), my(19, 22)], ['tower', mx(12, 15), my(19, 22)], ['village', mx(8, 10), my(23, 26)], ['south', mx(23, 26), my(23, 26)]]) s += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="86" font-weight="800" fill="${C.ink}" opacity=".13" pointer-events="none">${HOODS[k]}</text>`;
  for (const n of ns) if (n.name) s += `<text x="${n.x}" y="${n.y + (n.rb2 ? 54 : 46)}" text-anchor="middle" dominant-baseline="central" font-size="10.5" font-weight="700" fill="${C.mute}">${n.name}</text>`;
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
