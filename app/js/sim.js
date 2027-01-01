// סימולציית הנהיגה של טסטי. בונה את כל השכונה מהמפה, ונוסעים בה לאורך מסלול (רשימת צמתים).
import * as T from 'three';
import { NODES, EDGES, DIR, CELLS, XS, YS, NC, NR, dirBetween, edgeBetween, relArms, jtOf, hoodAt } from './map.js';
import * as V from './voice.js';
import { DRAW } from './signs.js';
import { AY, shiftLen, refAt as curveAt, lean, reach, OPP_HOLD, glide, settle, turned, gaze, TURN, steerReal, steerMax, wheelFor } from './feel.js';
import { createWheel } from './wheel.js';
import { createPark, measure, PCAP, STALL } from './park.js';

const DEG = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d };
const JW = 5.7, RW = 12, RR = 7.8, LC = 22; // חצי רוחב כביש, רדיוס כיכר, רדיוס נתיב הכיכר, מחזור רמזור
const RW2 = 14, RRO = 11.7, RRI = 8.7;       // כיכר דו־נתיבית: רדיוס חיצוני, נתיב חיצוני, נתיב פנימי
const COL = { asph: 0x3b404c, walk: 0xd9d0bc, ground: 0xcbbd9c, white: 0xf3f3f0, red: 0xd13b2a, blue: 0x1d5bbf, curb: 0xb5ae9e, trunk: 0x6b4a2b, palm: 0x8a6a45,
  leaf: 0x4c8538, leaf2: 0x3d7430, grass: 0x8dbb74, wall: 0xdccfae, hedge: 0x4f7f3c, pole: 0x777b84, yel: 0xffc917, green: 0x23a55a, ink: 0x1a2030, glass: 0x2a3644, tyre: 0x15171c };
const jwOf = n => n.t === 'rb' ? (n.rb2 ? RW2 : RW) : JW;
const IDF = { ox: 0, oz: 0, hd: 0, dx: 0, dz: -1, rx: 1, rz: 0, world: true };
const W = (g, s, d) => [g.ox + g.dx * s + g.rx * d, g.oz + g.dz * s + g.rz * d];
const loc = (g, x, z) => [(x - g.ox) * g.dx + (z - g.oz) * g.dz, (x - g.ox) * g.rx + (z - g.oz) * g.rz];
const nearest = (L, d) => L.reduce((a, b) => Math.abs(b - d) < Math.abs(a - d) ? b : a);
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h };
function frame(a, b) {
  const A = NODES[a], B = NODES[b], dir = dirBetween(a, b), hd = DIR[dir].hd, e = edgeBetween(a, b);
  const g = { a, b, dir, edge: e, ox: A.x, oz: A.y, hd, len: e.len, dx: Math.sin(hd), dz: -Math.cos(hd), rx: Math.cos(hd), rz: Math.sin(hd), j0: jwOf(A), jw: jwOf(B), rev: e.a !== a, i: -1, wide: e.wide, limit: e.limit };
  if (e.busl) g.bl = [g.j0 + 40, e.len - 100]; // נתיב תחבורה ציבורית: הימני, באמצע המקטע. לפני הצומת הוא נפתח לכולם
  g.feats = e.feats.map(f => ({ t: f.t, s: g.rev ? e.len - f.pos : f.pos, g, stat: true })); return g;
}
function armFrame(g, t) { const h = g.hd + t * Math.PI / 2; return { ox: g.c[0], oz: g.c[1], hd: h, dx: Math.sin(h), dz: -Math.cos(h), rx: Math.cos(h), rz: Math.sin(h) } }

// כל מה שהבוחן (SAYT) והמורה (SAYC) אומרים. כלי ההקלטה tools/tts.mjs קורא את הטבלאות האלה ואת הטקסטים של err()
/*SAY-T*/ const SAYT = { belt: 'חגור חגורת בטיחות', go: 'צא לדרך כשאפשר', straight: 'המשך ישר',
  turn: { L: 'בצומת הבא פנה שמאלה', R: 'בצומת הבא פנה ימינה', S: 'בצומת הבא סע ישר' }, first: { L: 'פנה שמאלה באפשרות הראשונה', R: 'פנה ימינה באפשרות הראשונה' },
  exit: ['בכיכר צא ביציאה הראשונה', 'בכיכר צא ביציאה השנייה', 'בכיכר צא ביציאה השלישית'],
  parkPar: 'חנה במקביל בין שני הרכבים מימין', parkPerp: 'חנה בניצב במקום הפנוי מימין', parkSoonPar: 'בהמשך תחנה במקביל בצד ימין', parkSoonPerp: 'בהמשך תחנה בניצב בחניון מימין',
  iv: { b: 'בלמתי במקומך', w: 'תפסתי את ההגה' } };
/*SAY-C*/ const SAYC = { moveOut: 'אותת שמאלה, הבט במראה השמאלית, וצא מהחניה', careful: 'צא לדרך בזהירות', backRight: 'חזור לנתיב הימני', exitNow: 'אותת ימינה וצא מהכיכר', rbYield: 'זכות קדימה למי שבכיכר',
  rb2: { L: 'כיכר דו־נתיבית: לפנייה שמאלה נכנסים מהנתיב השמאלי', R: 'כיכר דו־נתיבית: לפנייה ימינה נכנסים מהנתיב הימני', S: 'כיכר דו־נתיבית: ישר אפשר משני הנתיבים' },
  merge: 'הנתיב הימני מסתיים. עבור לנתיב השמאלי', fast: 'כביש בין־עירוני. מותר עד 80, בנתיב הימני', slow: 'המהירות יורדת ל־50. שחרר את הגז והאט', zone: 'אזור מיתון תנועה. סע לאט, עד 30', busl: 'הנתיב הימני שמור לתחבורה ציבורית. סע בנתיב השמאלי', jam: 'הצומת חסום. חכה לפני הקו עד שיתפנה מקום', amb: 'רכב חירום מאחור. היצמד לימין והאט', bend: { L: 'עקומה חדה שמאלה לפניך. האט', R: 'עקומה חדה ימינה לפניך. האט' },
  stop: 'תמרור עצור: עצירה מלאה', yield: 'תן זכות קדימה', open: 'אין תמרורים: ימין קודם', sigMir: 'אותת והבט במראה', arrows: 'בחר נתיב לפי החצים', now: { L: 'עכשיו סובב את ההגה שמאלה כדי לפנות', R: 'עכשיו סובב את ההגה ימינה כדי לפנות' },
  noov: 'תמרור אין עקיפה', parkFix: 'חנה בחניה. אפשר לתקן כמה שצריך', parkBtn: 'בסיום לחץ "סיימתי לחנות"',
  pk: { demo: 'קודם אני מראה לך איך חונים. אחר כך תורך', turn: 'עכשיו תורך', sig: 'אותת ימינה והבט במראה הימנית', stopPar: 'עצור על הסימון הצהוב, ליד הרכב הקדמי', stopFront: 'עצור על הסימון הצהוב, לפני מקום החניה', stopBack: 'עבור את המקום, ועצור על הסימון הצהוב',
    over: 'עברת את הסימון. חזור מעט אחורה', rev: 'העבר להילוך אחורי, והבט במראות ולאחור', inBack: 'הגה ימינה עד הסוף, וסע לאט אחורה', inFront: 'הגה ימינה עד הסוף, וסע לאט קדימה', strPar: 'עזוב את ההגה, והמשך לאט אחורה בקו ישר', out: 'הגה שמאלה עד הסוף, והמשך לאט אחורה',
    strFront: 'עזוב את ההגה, והיכנס ישר עד אמצע המקום', strBack: 'עזוב את ההגה, וסע אחורה עד אמצע המקום', fwd: 'עצור, העבר להילוך קדמי וסע מעט קדימה', bwd: 'עצור, העבר להילוך אחורי וסע מעט אחורה', align: 'הרכב עקום. תקן לאט, קדימה ואחורה', done: 'יופי, הרכב במקום. לחץ "סיימתי לחנות"' },
  feat: { cw: 'מעבר חצייה לפניך', dad: 'רכב עומד לפניך. עקוף בבטחה', truck: 'משאית איטית. אפשר להישאר מאחוריה או לעקוף כשבטוח', bump: 'פס האטה לפניך. האט', bus: 'תחנת אוטובוס. אם האוטובוס מאותת, תן לו לצאת', cyc: 'רוכב אופניים. עוקפים רק עם מטר וחצי מרווח', works: 'עבודות בכביש. תן לרכב שבא ממול לעבור, ואז עקוף', van: 'רכב עצר לפני מעבר חצייה. האט, כנראה מישהו חוצה' } };
/*SAY-END*/
const flat = o => typeof o === 'string' ? [o] : Object.values(o).flatMap(flat);

// טעויות מסוכנות שבהן מי שיושב ליד הנהג מתערב: b = לוחץ על הבלם שלו, w = תופס את ההגה ומחזיר לנתיב. בשיעור זה המורה, בטסט הבוחן.
// tools/tts.mjs קורא את הטבלה, כי בטסט הבוחן מסביר בקול רק את הטעויות האלה
const IV = { rl: 'b', st: 'b', pd: 'b', pj: 'b', pb: 'b', ph: 'b', sc: 'b', cr: 'b', yd: 'b', ry: 'b', lo: 'b', bs: 'b', nr: 'b', wp: 'b', bt: 'b', cy: 'b', sp: 'b', wr: 'b', ne: 'b', oc: 'w', so: 'w', oj: 'w', ox: 'w', us: 'w', bl: 'w', cb: 'w' };

export function createDrive(cfg, hooks = {}) {
  const ac = new AbortController(), on = (t, ev, fn, o = {}) => t.addEventListener(ev, fn, { ...o, signal: ac.signal });
  const $ = id => document.getElementById(id);
  const txt = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v }; // כתיבה ל-DOM רק כשהערך השתנה, כי זה רץ בכל פריים
  COL.asph = cfg.rain ? 0x2b2f38 : 0x3b404c;
  const TEST = cfg.mode === 'test', PT = cfg.park === 'back' ? 'perp' : cfg.park || 'none', PARK = PT !== 'none', COACH = !TEST, HINT = COACH && cfg.hints !== false; // HINT = המורה מסביר מראש. בלי רמזים הוא מסביר רק אחרי טעות
  const may = p => !!cfg.sure || Math.random() < p; // sure = תרגול חוזר: המצב שבו הייתה הטעות קורה בוודאות
  // assist = עזרה בהגה (הגדרה, כבויה כברירת מחדל). בלעדיה הנהג מסובב את ההגה ושומר על המהירות לבד
  let assist = !!cfg.assist, disposed = false, raf = 0;

  // ---------- המסלול: מקטעים (segs) שמחוברים בצמתים
  const route = cfg.route, segs = [];
  for (let i = 0; i < route.length - 1; i++) { const g = frame(route[i], route[i + 1]); g.i = i; segs.push(g) }
  const onRoute = new Map(segs.map(g => [g.edge.id, g]));
  segs.forEach((g, i) => {
    const n = segs[i + 1]; g.c = [NODES[g.b].x, NODES[g.b].y]; g.node = NODES[g.b];
    if (!n) { g.turn = null; g.jt = null; return }
    const dh = angDiff(n.hd, g.hd); g.turn = Math.abs(dh) < .1 ? 'S' : dh > 0 ? 'R' : 'L';
    g.jt = jtOf(g.b, g.dir); g.arms = relArms(g.b, g.dir);
    g.rb2 = g.jt === 'rb' && !!g.node.rb2; g.rr = g.rb2 ? RRO : RR; g.line = g.jt === 'rb' ? g.len - g.jw - .5 : g.len - 6.5; g.sol = g.line - 18.5;
  });
  segs.forEach((g, i) => { const n = segs[i + 1], n2 = segs[i + 2]; if (n && n2 && g.turn === 'S' && n.turn !== 'S' && g.arms[n.turn] && g.arms[n.turn].noentry && g.jt !== 'rb') g.trap = n.turn });
  const PG = segs[segs.length - 1], PS = PARK ? clamp(PG.len * .55, 80, PG.len - 60) : 1e9, END_S = PG.feats.length ? PG.len * .5 - 24 : PG.len * .5;
  const plain = g => g.jt && g.jt !== 'rb' && g.jt !== 'bend';
  // נתיבים: wide = שני נתיבים בכיוון הנסיעה, mg = הימני מסתיים, pk = נתיבי פנייה עם חצים לפני הצומת
  segs.forEach((g, i) => {
    if (g === PG && PARK) g.wide = false;
    if (g.wide && !g.bl && g.limit <= 50 && i > 0 && g !== PG && g.len > 175 && !g.feats.length && Math.random() < (cfg.merge ? 1 : .4)) g.mg = rnd(70, Math.min(100, g.len - 95));
    if (plain(g) && g !== PG && (g.wide || ((g.jt === 'light' || g.jt === 'stop') && Math.random() < (cfg.arrows ? .9 : .35)))) {
      const A = ['L', 'S', 'R'].filter(k => g.arms[k] && !g.arms[k].noentry);
      g.mv = A.length === 3 ? pick([[['L'], ['S', 'R']], [['L', 'S'], ['R']], [['L', 'S'], ['S', 'R']]])
        : A.length === 2 ? (A.includes('L') && A.includes('R') ? [['L'], ['R']] : A.includes('L') ? pick([[['L'], ['S']], [['L', 'S'], ['S']]]) : pick([[['S'], ['R']], [['S'], ['S', 'R']]])) : null;
      if (g.mv) g.pk = g.len - 85;
    }
    // כיכר דו־נתיבית: שמאלה רק מהנתיב השמאלי, ימינה רק מהימני, ישר משניהם
    if (g.rb2 && g !== PG) { const A = k => g.arms[k] && !g.arms[k].noentry, l = ['L', 'S'].filter(A), r = ['S', 'R'].filter(A); g.mv = [l.length ? l : r, r.length ? r : l]; g.pk = g.len - 85 }
  });
  segs.forEach((g, i) => { const n = segs[i + 1]; if (g.pk != null && g.jt !== 'rb' && g.turn === 'S' && g.mv[1].includes('S') && n && !n.wide && n !== PG) { n.wide = true; n.mg = n.j0 + 45 } });
  const two = (g, s) => (g.wide && (!g.mg || s < g.mg + 3)) || (g.pk != null && s > g.pk);
  const lanesAt = (g, s) => two(g, s) ? [1.45, 4.3] : [1.8];
  const lot = (g, s, sx) => PT === 'perp' && g === PG && sx > 0 && Math.abs(s - PS) < 16;
  const nearCw = (g, s, r) => g.feats.some(f => f.t === 'cw' && Math.abs(s - f.s) < r);
  const busBay = (g, s, sx) => sx > 0 && g.feats.some(f => f.t === 'bus' && Math.abs(s - f.s) < 12);
  const solid = (g, s) => s > g.len - 35 || (g.i !== 0 && s < g.j0 + 10) || g.noov || (g.wide && (!g.mg || s < g.mg)) || nearCw(g, s, 18);
  // בכביש בין־עירוני המהירות יורדת ל־50 לפני הצומת. התמרור עומד 45 מטר לפני שהיא נכנסת לתוקף
  const fast = g => g.limit > 50, DROP = 115, limitAt = (g, s = ego.s) => fast(g) && s > g.len - DROP ? 50 : g.limit;
  // הפתעות: מחלקים אירועים למקומות פנויים לאורך המסלול
  const pool = shuffle([...(cfg.events || [])]);
  const okEvent = (t, g, s) => g.limit > 50 ? t === 'truck' : g.bl ? t === 'jay' || t === 'scoot' : t === 'works' ? !g.wide && !two(g, s + 22) && s > g.j0 + 48 && s < g.len - 62 : t === 'amb' ? !g.wide && s > g.j0 + 48 && s < g.len - 100 : t === 'cyc' ? (!g.wide && g.pk == null && s < g.len - 90) : t === 'pull' ? (!g.wide && !two(g, s)) : t === 'dad' ? !(g.pk != null && s > g.len - 115) : true;
  // בתרגול חוזר המקטע של הטעות מקבל את ההפתעה ראשון
  [...segs].sort((a, b) => (b.edge.id === cfg.hot) - (a.edge.id === cfg.hot)).forEach(g => {
    const i = g.i, stat = g.feats[0]; let slots = [];
    if (g === PG || g.mg) slots = [];
    else if (g.limit > 50) slots = [g.len * .42];
    else if (i === 0) slots = stat ? [] : [g.len * .62];
    else if (stat) { const A = g.j0 + 56; if (stat.s - A >= 40) slots = [A] }
    else slots = g.len >= 185 ? [g.j0 + 62, g.len - 76] : [g.len * .5];
    for (const s of slots) { if (!pool.length) break; if (TEST && !cfg.dense && Math.random() < .3) continue; const k = pool.findIndex(t => okEvent(t, g, s)); if (k < 0) continue; g.feats.push({ t: pool.splice(k, 1)[0], s, g }) }
    g.feats.sort((a, b) => a.s - b.s);
  });
  if (TEST) { const c = segs.filter(g => g !== PG && g.i > 0 && !g.wide && !g.feats.some(f => 'dad truck cyc pull works amb'.includes(f.t))); if (c.length && Math.random() < .7) pick(c).noov = true }
  if (cfg.noov) segs.forEach(g => { if (g !== PG && !g.wide && g.feats.some(f => f.t === 'truck')) g.noov = true });
  const feats = segs.flatMap(g => g.feats);

  // ---------- רנדרר וסצנה
  const R = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); R.setPixelRatio(Math.min(devicePixelRatio, 1.5)); R.domElement.id = 'simCanvas';
  $('simRoot').prepend(R.domElement);
  const S = new T.Scene(); S.background = new T.Color(0xbfe3f2); S.fog = new T.Fog(0xd5e6ea, 70, 230);
  S.add(new T.HemisphereLight(0xffffff, 0x9a8a6c, 1.25)); const sun = new T.DirectionalLight(0xfff1d8, 1.9); sun.position.set(-30, 60, 10); S.add(sun);
  const BR = cfg.rain ? 4.7 : 6.5; let rain = null, wipers = []; // בגשם הבלימה ארוכה יותר ורואים פחות רחוק
  if (cfg.rain) { S.background.set(0x98a4ae); S.fog = new T.Fog(0xa2adb6, 35, 150); S.children[0].intensity = .95; sun.intensity = .55; sun.color.set(0xdfe8f0);
    const p = []; for (let i = 0; i < 420; i++) { const x = rnd(-14, 14), y = rnd(0, 10), z = rnd(-24, 6); if (Math.abs(x) < 1.3 && Math.abs(z) < 2.6) continue; for (const q of [0, 10]) p.push(x, y + q, z, x + .02, y + q + .55, z) }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); rain = new T.LineSegments(G, new T.LineBasicMaterial({ color: 0xdde6ee, transparent: true, opacity: .5 })); rain.frustumCulled = false; S.add(rain) }
  // שעה ביום: משנה רק אור וצבעים. "low" = שמש נמוכה מולך, רואים פחות טוב
  const SKY = { cloud: [0xc9d3d9, 0xccd5da, 60, 210, 1.35, .8, 0xf2f5f8], morn: [0xcfe6ee, 0xe6e4dc, 55, 210, 1.15, 1.7, 0xffe6c0], low: [0xf0c08c, 0xefc391, 40, 170, .95, 1.5, 0xffb870] }[cfg.rain ? '' : cfg.sky];
  let sunG = null; if (SKY) { S.background.set(SKY[0]); S.fog = new T.Fog(SKY[1], SKY[2], SKY[3]); S.children[0].intensity = SKY[4]; sun.intensity = SKY[5]; sun.color.set(SKY[6]) }
  const mats = {}; const M = c => mats[c] || (mats[c] = new T.MeshLambertMaterial({ color: c }));
  const box = (w, h, d, c, x, y, z, p = S, ry = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), typeof c === 'number' ? M(c) : c); m.position.set(x, y, z); m.rotation.y = ry; p.add(m); return m };
  const tex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t };
  if (cfg.sky === 'low' && !cfg.rain) { const h = segs[Math.floor(segs.length / 2)].hd; sun.position.set(Math.sin(h) * 60, 14, -Math.cos(h) * 60);
    sunG = new T.Mesh(new T.PlaneGeometry(110, 110), new T.MeshBasicMaterial({ map: tex(128, 128, g => { const q = g.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, 'rgba(255,250,225,1)'); q.addColorStop(.13, 'rgba(255,240,195,1)'); q.addColorStop(.2, 'rgba(255,214,150,.55)'); q.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128) }), transparent: true, fog: false, depthWrite: false })); sunG.userData.h = h; sunG.rotation.y = -h; S.add(sunG) }
  const UB = new T.BoxGeometry(1, 1, 1), dm = new T.Object3D(), tc = new T.Color(), instMat = new T.MeshLambertMaterial({ color: 0xffffff });
  // חזיתות: דירות עם מרפסות, אבן ירושלמית, ומבני תעשייה. BT = סוגי הבניינים: [גובה, חזית]
  const facade = tex(128, 96, g => { g.fillStyle = '#efe6d0'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#d8ccb0'; g.fillRect(0, 88, 128, 8);
    for (let x = 0; x < 2; x++) { g.fillStyle = '#5d7386'; g.fillRect(12 + x * 64, 22, 40, 42); g.fillStyle = '#e9e0c9'; g.fillRect(31 + x * 64, 22, 2, 42); g.fillStyle = '#c9bd9f'; g.fillRect(8 + x * 64, 64, 48, 5); g.fillStyle = '#b9ad90'; for (let k = 0; k < 6; k++) g.fillRect(10 + x * 64 + k * 8, 69, 2, 14); g.fillRect(8 + x * 64, 69, 48, 2) } });
  const stone = tex(128, 96, g => { g.fillStyle = '#f2e6c9'; g.fillRect(0, 0, 128, 96); g.strokeStyle = '#d5c49c'; g.lineWidth = 1.5; for (let y = 0; y < 8; y++) { g.strokeRect(-2, y * 12, 132, 12); for (let x = 0; x < 6; x++) { g.beginPath(); g.moveTo(x * 24 + (y % 2) * 12, y * 12); g.lineTo(x * 24 + (y % 2) * 12, y * 12 + 12); g.stroke() } }
    for (let x = 0; x < 2; x++) { g.fillStyle = '#c8b487'; g.beginPath(); g.arc(32 + x * 64, 40, 18, Math.PI, 0); g.lineTo(50 + x * 64, 76); g.lineTo(14 + x * 64, 76); g.fill(); g.fillStyle = '#4e6474'; g.beginPath(); g.arc(32 + x * 64, 40, 13, Math.PI, 0); g.lineTo(45 + x * 64, 72); g.lineTo(19 + x * 64, 72); g.fill() } });
  const hangar = tex(128, 96, g => { g.fillStyle = '#d9dcdf'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#bcc1c6'; for (let x = 0; x < 16; x++) g.fillRect(x * 8, 0, 3, 96); g.fillStyle = '#5c6b7a'; g.fillRect(0, 14, 128, 14) });
  const cottage = tex(128, 96, g => { g.fillStyle = '#f7f0df'; g.fillRect(0, 0, 128, 96); for (let x = 0; x < 2; x++) { g.fillStyle = '#7a5a3c'; g.fillRect(10 + x * 64, 24, 44, 40); g.fillStyle = '#6f8b9b'; g.fillRect(14 + x * 64, 28, 36, 32); g.fillStyle = '#f7f0df'; g.fillRect(31 + x * 64, 28, 3, 32) } });
  const glassF = tex(128, 96, g => { g.fillStyle = '#8fb0c2'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#6d92a8'; for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) if ((x + y) % 2) g.fillRect(x * 32, y * 48, 32, 48); g.fillStyle = '#e3ebef'; for (let x = 0; x < 4; x++) g.fillRect(x * 32, 0, 3, 96); for (let y = 0; y < 2; y++) g.fillRect(0, y * 48, 128, 5) });
  const BT = [[9, facade], [12, facade], [15, facade], [18, facade], [27, facade], [36, facade], [9, stone], [12, stone], [8, hangar], [11, hangar], [5, cottage], [30, glassF], [45, glassF]];
  const bldMat = BT.map(([h, f]) => { const t = f.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, h / 3); t.needsUpdate = true; return new T.MeshLambertMaterial({ map: t }) });
  // מראה השכונות: סוגי הבניינים לבתים ולרחובות מסחריים, וצבעים
  const HOOD = { old: { h: [6, 6, 7], s: [7, 7, 6], c: [0xffffff, 0xfff3dc, 0xf6e8c8] }, sea: { h: [0, 1, 1], s: [1, 2], c: [0xffffff, 0xffffff, 0xf4f8fb, 0xeaf3f7], palm: true }, new: { h: [3, 4, 4, 5], s: [4, 5, 3], c: [0xffffff, 0xe6eaee, 0xf3ead8] },
    ind: { h: [8, 8, 9], s: [9, 8, 1], c: [0xffffff, 0xcfd9e2, 0xe6dfd0, 0xd9e2d3] }, garden: { h: [10, 10, 0], s: [0, 1], c: [0xffffff, 0xfdf3e0, 0xf3ead8], green: 1 }, port: { h: [9, 8, 1], s: [8, 0, 1], c: [0xdfe8ee, 0xe9d8c4, 0xffffff, 0xc7dbe6], palm: true, crate: 1 }, campus: { h: [11, 3, 11], s: [11, 4], c: [0xffffff, 0xe9f1f5], green: 1 },
    tower: { h: [5, 12, 11, 4], s: [12, 5, 11], c: [0xffffff, 0xe8edf1, 0xf1ece2] }, village: { h: [10], s: [10, 0], c: [0xffffff, 0xfbeed6, 0xf0e4cc], green: 1 }, south: { h: [6, 0, 6], s: [7, 6], c: [0xf3dfb8, 0xecd3a4, 0xffffff], palm: true }, road: { h: [10], s: [10], c: [0xffffff] },
    mid: { h: [0, 1, 2], s: [1, 2, 3, 3], c: [0xfff6e2, 0xf3e6c8, 0xffffff, 0xeadfc6, 0xf7ead0] } };
  // Chunk: כל הקופסאות של מקטע או צומת מצוירות בקריאת ציור אחת, ונחתכות כשהן מחוץ למסך
  class Chunk {
    constructor() { this.b = []; this.bl = BT.map(() => []) }
    box(x, y, z, w, h, l, c, ry = 0) { this.b.push([x, y, z, w, h, l, c, ry]) }
    gb(g, s, d, y, w, h, l, c, ry = 0) { const [x, z] = W(g, s, d); this.b.push([x, y, z, w, h, l, c, -g.hd + ry]) }
    mk(list, mat) { if (!list.length) return; const m = new T.InstancedMesh(UB, mat, list.length);
      list.forEach((b, i) => { dm.position.set(b[0], b[1], b[2]); dm.scale.set(b[3], b[4], b[5]); dm.rotation.set(0, b[7] || 0, 0); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); m.setColorAt(i, tc.setHex(b[6])) });
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); S.add(m) }
    flush() { this.mk(this.b, instMat); this.bl.forEach((l, k) => this.mk(l, bldMat[k])) }
  }
  const bldGrid = new Map();
  function bldFree(x, z) { const kx = Math.round(x / 14), kz = Math.round(z / 14); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = bldGrid.get((kx + i) + ',' + (kz + j)); if (l) for (const p of l) if (Math.abs(p[0] - x) < 13 && Math.abs(p[1] - z) < 13) return false }
    const k = kx + ',' + kz; if (!bldGrid.has(k)) bldGrid.set(k, []); bldGrid.get(k).push([x, z]); return true }
  function sideType(g, sx) { const [x, z] = W(g, g.len / 2, sx * 40); let c = -1, r = -1; for (let i = 0; i < NC - 1; i++) if (x > XS[i] && x < XS[i + 1]) c = i; for (let i = 0; i < NR - 1; i++) if (z > YS[i] && z < YS[i + 1]) r = i;
    if (x > XS[NC - 1]) c = NC - 1; if (z > YS[NR - 1]) r = NR - 1; return CELLS[c + ',' + r] || (g.wide ? 'shops' : 'houses') }
  // בונים רק את מה שרואים מהמסלול: הרחובות של המסלול והרחובות שיוצאים מהצמתים שלו
  const builtE = Object.values(EDGES).filter(e => onRoute.has(e.id) || route.includes(e.a) || route.includes(e.b)), builtN = new Set(builtE.flatMap(e => [e.a, e.b]));
  { const xs = [...builtN].map(id => NODES[id].x), zs = [...builtN].map(id => NODES[id].y), x0 = Math.min(...xs) - 300, x1 = Math.max(...xs) + 300, z0 = Math.min(...zs) - 300, z1 = Math.max(...zs) + 300; 
    // הקרקע מצוירת ראשונה ובלי לכתוב לעומק. בלי זה משטח ענק שצמוד לכביש "ניצח" אותו בחלק מהפריימים, והכביש נצבע בצבע חול
    const gm = box(x1 - x0, .1, z1 - z0, new T.MeshLambertMaterial({ color: COL.ground, depthWrite: false }), (x0 + x1) / 2, -.06, (z0 + z1) / 2); gm.renderOrder = -1 }

  // ---------- תמרורים
  const signT = {}; for (const k in DRAW) signT[k] = tex(128, 128, DRAW[k]);
  function arrows(c, x, y, sz, set, col) { c.strokeStyle = c.fillStyle = col; c.lineWidth = sz * .3; c.lineCap = 'butt'; const head = (hx, hy, dx, dy) => { const px = -dy, py = dx, k = sz * .32; c.beginPath(); c.moveTo(hx + dx * k, hy + dy * k); c.lineTo(hx + px * k * .8, hy + py * k * .8); c.lineTo(hx - px * k * .8, hy - py * k * .8); c.fill() };
    const yb = y + sz, ym = y - sz * .05; c.beginPath(); c.moveTo(x, yb); c.lineTo(x, set.includes('S') ? y - sz * .75 : ym); c.stroke(); if (set.includes('S')) head(x, y - sz * .75, 0, -1);
    for (const [t, sg] of [['L', -1], ['R', 1]]) if (set.includes(t)) { c.beginPath(); c.moveTo(x, ym + sz * .1); c.lineTo(x + sg * sz * .62, ym + sz * .1); c.stroke(); head(x + sg * sz * .62, ym + sz * .1, sg, 0) } }
  const roadArrowT = {}; const roadArrow = set => roadArrowT[set] || (roadArrowT[set] = tex(64, 160, c => arrows(c, 32, 96, 40, set, '#f4f4f4')));
  const laneSign = mv => tex(192, 128, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 192, 128); c.fillStyle = '#1f5ccc'; c.fillRect(5, 5, 182, 118); c.fillStyle = '#fff'; c.fillRect(94, 14, 4, 100); mv.forEach((set, k) => arrows(c, 48 + k * 96, 58, 34, set.join(''), '#fff')) });
  const nameT = {}; const nameTex = name => nameT[name] || (nameT[name] = tex(320, 80, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 80); g.fillStyle = '#1d5bbf'; g.fillRect(4, 4, 312, 72); g.fillStyle = '#fff'; g.font = '700 40px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText(name, 160, 43) }));
  const natz = tex(96, 160, c => { c.save(); c.translate(48, 80); c.scale(1, 2.1); c.fillStyle = '#ffc917'; c.font = '800 40px Rubik, Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl'; c.fillText('נת"צ', 0, 2); c.restore() });
  function decal(map, g, s, d, w, l) { const m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })), [x, z] = W(g, s, d); m.position.set(x, .025, z); m.rotation.set(-Math.PI / 2, -g.hd, 0, 'YXZ'); S.add(m) }
  const poles = new Chunk();
  function sign(k, g, s, d, w = .8, h = .8, y0 = 2.6, yaw = 0) { const [x, z] = W(g, s, d); poles.box(x, y0 / 2, z, .08, y0, .08, COL.pole); const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: typeof k === 'object' ? k : signT[k], transparent: true, side: T.DoubleSide })); m.position.set(x, y0 + (h - .8) / 2, z); m.rotation.y = -g.hd + yaw; m.translateZ(.05); S.add(m); return m }

  // ---------- בניית העולם: כל המקטעים וכל הצמתים של השכונה
  const obs = []; const addV = (m, g, s, d, ho, v, kind, len = 4.2, w = .92) => { const o = { m, g, s, d, ho, v, kind, len, w, on: true }; obs.push(o); return o };
  const pal = [0x8a8f96, 0x2f5f9a, 0x555a60, 0xa33030, 0xe8e8e8, 0x30343a, 0x6b7f5a, 0xc9b27a, 0x7a2f3a];
  function carBoxes(C, x, z, hd, c, len = 4.2, h = .7) { const ry = -hd, fx = Math.sin(hd), fz = -Math.cos(hd); C.box(x, .3 + h / 2, z, 1.8, h, len, c, ry); C.box(x - fx * len * .05, .3 + h + .27, z - fz * len * .05, 1.6, .55, len * .52, COL.glass, ry); C.box(x, .3, z, 1.84, .45, len * .75, COL.tyre, ry) }
  const s0 = segs[0].j0 + 16, startParked = !cfg.roll && !two(segs[0], s0);
  function tree(C, g, s, d, palm) { const [x, z] = W(g, s, d); if (palm) { C.box(x, 3.2, z, .3, 6.4, .3, COL.palm); C.box(x, 6.5, z, 3.4, .35, 1, COL.leaf2, .3); C.box(x, 6.6, z, 1, .35, 3.4, COL.leaf, .3); C.box(x, 6.3, z, 2.6, .3, 2.6, COL.leaf2, 1.1) } else { const k = rnd(.85, 1.25); C.box(x, 1.2, z, .22, 2.4, .22, COL.trunk); C.box(x, 3.1 * k, z, 2.4 * k, 2 * k, 2.4 * k, COL.leaf, rnd(0, 1)); C.box(x, 4.2 * k, z, 1.5 * k, 1.2 * k, 1.5 * k, COL.leaf2, rnd(0, 1)) } }
  function runs(a, b, step, fn) { const out = []; let cur = null; for (let s = a; s < b - 1e-6; s += step) { const v = fn(s + step / 2); if (cur && cur[2] === v) cur[1] = Math.min(b, s + step); else out.push(cur = [s, Math.min(b, s + step), v]) } return out }
  function street(g, isRoute) {
    const a = g.j0, b = g.len - g.jw, L = b - a, mid = (a + b) / 2, C = new Chunk(), e = g.edge, hz = hoodAt(...W(g, g.len / 2, 0)), hood = HOOD[hz], hw = e.limit > 50, ind = hood === HOOD.ind, palm = hood.palm || e.name.includes('דקלים');
    C.gb(g, mid, 0, 0, JW * 2, .02, L, COL.asph);
    // כביש בין־עירוני: שוליים סלולים וקו צהוב במקום מדרכה ואבני שפה
    if (hw) for (const sx of [-1, 1]) { C.gb(g, mid, sx * 7.2, 0, 3, .02, L, 0x4a4f5a); C.gb(g, mid, sx * 5.75, .012, .16, .02, L, COL.yel); for (let s = a + 6; s < b; s += 24) C.gb(g, s, sx * 8.9, .45, .12, .9, .12, COL.white) }
    else for (const sx of [-1, 1]) {
      if (isRoute && g === PG && PT === 'perp' && sx > 0) { C.gb(g, (a + PS - 16) / 2, 7.8, .075, 4, .15, PS - 16 - a, COL.walk); C.gb(g, (PS + 16 + b) / 2, 7.8, .075, 4, .15, b - PS - 16, COL.walk) }
      else C.gb(g, mid, sx * 7.8, .075, 4, .15, L, COL.walk);
      // אבני שפה: אדום-לבן ליד צומת ומעבר חצייה, כחול-לבן בחניה מוסדרת, אפור בשאר
      const striped = e.limit < 50 || hash(e.id) % 3 === 0;
      for (const [r0, r1, v] of runs(a, b, 1, s => lot(g, s, sx) ? 0 : busBay(g, s, sx) ? 3 : (g.wide || s < a + 12 || s > b - 12 || nearCw(g, s, 10) || g.noov) ? 1 : striped ? 2 : 3)) {
        if (!v) continue; if (v === 3) { C.gb(g, (r0 + r1) / 2, sx * 5.75, .08, .25, .16, r1 - r0, COL.curb); continue }
        for (let s = r0; s < r1; s++) C.gb(g, s + .5, sx * 5.75, .08, .25, .16, 1, Math.floor(s) % 2 ? (v === 1 ? COL.red : COL.blue) : COL.white);
      }
      if (!g.wide) for (let s = a + 2; s < b; s += 3) if (!(sx > 0 && two(g, s)) && !lot(g, s, sx)) C.gb(g, s, sx * 3.6, .011, .1, .02, 1.4, COL.white);
    }
    for (const [r0, r1, v] of runs(a, b, 1.5, s => solid(g, s))) { if (v) C.gb(g, (r0 + r1) / 2, 0, .011, .14, .02, r1 - r0, COL.white); else for (let s = r0; s < r1 - 2; s += 6) C.gb(g, s + 1.5, 0, .011, .14, .02, 3, COL.white) }
    for (const [r0, r1, v] of runs(a, b, 1.5, s => !two(g, s) || (g.mg && s > g.mg - 1) ? 0 : g.bl && s > g.bl[0] && s < g.bl[1] ? 3 : g.pk != null && s > g.sol ? 2 : 1)) { if (v === 3) C.gb(g, (r0 + r1) / 2, 2.85, .011, .2, .02, r1 - r0, COL.yel); else if (v === 2) C.gb(g, (r0 + r1) / 2, 2.85, .011, .13, .02, r1 - r0, COL.white); else if (v === 1) for (let s = r0; s < r1 - 2; s += 4.5) C.gb(g, s + 1.5, 2.85, .011, .13, .02, 3, COL.white) }
    // תשתית קבועה: מעבר חצייה, פס האטה, תחנת אוטובוס
    for (const f of g.feats) {
      if (f.t === 'cw') for (let i = 0; i < 7; i++) C.gb(g, f.s, -4.8 + i * 1.6, .012, .9, .03, 3.6, COL.white);
      if (f.t === 'bump') for (let k = 0; k < 8; k++) C.gb(g, f.s, -JW + JW / 8 + k * JW / 4, .05, JW * 2 / 8, .1, 1.7, k % 2 ? 0x222222 : 0xf2c200);
      if (f.t === 'bus') { C.gb(g, f.s, 7.25, .09, 3.1, .18, 24, COL.asph); C.gb(g, f.s, 5.75, .185, .12, .02, 22, COL.yel);
        C.gb(g, f.s + 4, 9.5, 1.25, .1, 2.5, 4.4, 0x9fb7c4); C.gb(g, f.s + 4, 9.2, 2.55, 1.5, .1, 4.8, COL.ink); C.gb(g, f.s + 4, 9.2, .5, .5, .08, 3.4, COL.trunk); if (isRoute) sign('busS', g, f.s + 9, 9.3, .7, .7, 2.8) }
    }
    // צידי הרחוב: בתים, חנויות, גן או בית ספר
    for (const sx of [-1, 1]) {
      const type = sideType(g, sx);
      if (type === 'field' || hw) { // שדות: תלמים, ולפעמים מטע או חממות
        const k = (hash(e.id) + (sx > 0 ? 1 : 0)) % 3; C.gb(g, mid, sx * 31, .04, 42, .1, L, k === 1 ? 0xc9b678 : 0x9dbb6a);
        if (k === 0) for (let s = a + 10; s < b - 6; s += 9) for (const q of [15, 24, 33]) tree(C, g, s, sx * q, false);
        else if (k === 1) for (let q = 13; q < 50; q += 3) C.gb(g, mid, sx * q, .12, 1.1, .16, L - 6, 0xb39c5c);
        else { for (let q = 12; q < 30; q += 3) C.gb(g, mid, sx * q, .22, 1.2, .4, L - 6, 0x6f9a4a); for (let s = a + 30; s < b - 24; s += 46) { C.gb(g, s, sx * 40, 1.6, 12, 3.2, 30, 0xe9eef0) } } }
      else if (type === 'lake') { C.gb(g, mid, sx * 31, .05, 42, .1, L, 0x6fb7d9); C.gb(g, mid, sx * 10.2, .3, .4, .6, L, COL.wall); for (let k = 0; k < 4; k++) tree(C, g, rnd(a + 6, b - 6), sx * rnd(11.5, 13.5), k % 2 === 0) }
      else if (type === 'park') { C.gb(g, mid, sx * 28, .06, 36, .12, L, COL.grass); for (let k = 0; k < 9; k++) tree(C, g, rnd(a + 6, b - 6), sx * rnd(13, 44), false); for (let k = 0; k < 2; k++) { const s = rnd(a + 20, b - 20); C.gb(g, s, sx * 10.6, .45, .5, .1, 1.8, COL.trunk); C.gb(g, s, sx * 10.85, .75, .08, .5, 1.8, COL.trunk) } }
      else if (type === 'school') { C.gb(g, mid, sx * 26, .05, 32, .1, L - 10, 0xe6d9b0); for (let s = a + 4; s < b - 3; s += 3) C.gb(g, s, sx * 10.1, .8, .08, 1.6, .08, COL.blue); for (const y of [.5, 1.5]) C.gb(g, mid, sx * 10.1, y, .06, .06, L - 8, COL.blue);
        C.gb(g, mid, sx * 27, 4.2, 14, 8.4, Math.min(64, L - 40), 0xf3e2b3); C.gb(g, mid, sx * 19.9, 3.4, .2, 1.4, Math.min(60, L - 44), COL.blue); C.gb(g, mid, sx * 19.9, 6.4, .2, 1.4, Math.min(60, L - 44), COL.blue) }
      else {
        const shops = type === 'shops', lat = shops ? 16 : 18;
        if (!shops && !ind) for (const [r0, r1, v] of runs(a + 8, b - 6, 2, s => !lot(g, s, sx))) if (v) { C.gb(g, (r0 + r1) / 2, sx * 10.1, .45, .3, .9, r1 - r0, COL.wall); C.gb(g, (r0 + r1) / 2, sx * 10.9, .6, 1.1, 1.2, r1 - r0 - 1, COL.hedge) }
        for (let s = a + 10; s < b - 8; s += rnd(13.5, 17)) { if (lot(g, s - 7, sx) || lot(g, s + 7, sx)) continue; const [x, z] = W(g, s, sx * (lat + rnd(-.3, .8))); if (!bldFree(x, z)) continue; const k = pick(shops ? hood.s : hood.h), bh = BT[k][0];
          C.bl[k].push([x, bh / 2, z, 12, bh, 12, pick(hood.c), -g.hd]); if (k === 10) { C.gb(g, s, sx * lat, bh + .3, 13, .6, 13, 0xb4523a); C.gb(g, s, sx * lat, bh + 1.1, 8.6, 1.1, 13, 0xa54831); C.gb(g, s, sx * lat, bh + 1.9, 4, .7, 13, 0x9a4029) } else if (bh < 16 && !ind && k < 8) for (const q of [-3, 2]) { C.gb(g, s + q, sx * (lat - 3), bh + .55, .7, .7, 1.7, 0xf4f4f4); C.gb(g, s + q, sx * (lat - 4.2), bh + .35, 1.3, .5, 1.6, 0x26364a) } // דודי שמש
          if (shops && !ind) C.gb(g, s, sx * 10.7, 3.05, 1.5, .14, 10, pick([0xb5412f, 0x2b5fa5, 0x2f7d4f, 0xd9a520, 0x8a8f96])) }
      }
      if (hw) continue;
      if (hood.crate && type !== 'park') for (let s = a + 26; s < b - 20; s += rnd(34, 60)) for (let q = 0; q < 2; q++) C.gb(g, s, sx * 11.3, 1.3 + q * 2.5, 2.4, 2.4, 6, pick([0xb5412f, 0x2b5fa5, 0x2f7d4f, 0xd9822b])); // מכולות
      for (let s = a + 8; s < b - 6; s += rnd(9, 14)) { if (nearCw(g, s, 6) || lot(g, s, sx) || busBay(g, s, sx) || (isRoute && g.i === 0 && sx > 0 && Math.abs(s - s0) < 3)) continue; tree(C, g, s, sx * 6.9, palm) }
      for (let s = a + rnd(20, 40); s < b - 14; s += rnd(55, 90)) if (!nearCw(g, s, 6) && !lot(g, s, sx) && !busBay(g, s, sx)) [0x2f7d4f, 0xe07b28, 0x2b5fa5].forEach((c, k) => C.gb(g, s + k * 1.15, sx * 9.3, .65, .8, 1.3, .95, c)); // פחי מיחזור
      for (let s = a + (sx > 0 ? 18 : 36); s < b - 10; s += 36) { if (lot(g, s, sx)) continue; C.gb(g, s, sx * 6.35, 3.2, .14, 6.4, .14, COL.pole); C.gb(g, s, sx * 5.6, 6.35, 1.6, .1, .14, COL.pole); C.gb(g, s, sx * 4.9, 6.28, .5, .1, .3, 0xfff3c4) }
      // רכבים חונים (לא בדרך ראשית)
      if (!g.wide) for (let s = a + 14; s < b - 16; s += rnd(7, 22)) {
        if (g.feats.some(f => Math.abs(s - f.s) < (f.t === 'pull' ? 6 : f.t === 'works' ? 20 : 11)) || Math.random() < .4 || (sx > 0 && (two(g, s) || two(g, s + 12) || (g.mg && Math.abs(s - g.mg) < 16))) || (g.jt === 'rb' && s > g.len - g.jw - 14) || g.noov) continue;
        if (isRoute && sx > 0 && ((g.i === 0 && s > s0 - 9 && s < s0 + 24) || (g === PG && PARK && Math.abs(s - PS) < 22) || (g.i > 0 && s < a + 34 && segs[g.i - 1].pk != null))) continue;
        const hd = g.hd + (sx > 0 ? 0 : Math.PI), [x, z] = W(g, s, sx * 4.65); carBoxes(C, x, z, hd, pick(pal)); if (isRoute) addV(null, g, s, sx * 4.65, sx > 0 ? 0 : Math.PI, 0, 'parked') }
    }
    C.flush();
  }
  function junction(n) {
    const C = new Chunk(), jw = jwOf(n);
    if (n.t === 'rb') { const cyl = (r, h, c, y) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 40), M(c)); m.position.set(n.x, y, n.y); S.add(m) }; const k2 = n.rb2, tr = k2 ? 3.6 : 2.2; cyl(jw + .4, .02, COL.asph, .001); cyl(k2 ? 7.1 : 4.9, .18, COL.walk, .09); cyl(k2 ? 6.6 : 4.4, .3, COL.grass, .15);
      for (let k = 0; k < (k2 ? 5 : 3); k++) { const a = k * (k2 ? 1.26 : 2.1); tree(C, IDF, -(n.y + Math.cos(a) * tr), n.x + Math.sin(a) * tr, true) }
      if (k2) for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10; C.box(n.x + 10.2 * Math.sin(a), .012, n.y - 10.2 * Math.cos(a), .13, .02, 1.6, COL.white, Math.PI / 2 - a) } }
    else { C.box(n.x, .001, n.y, JW * 2, .022, JW * 2, COL.asph); for (const sx of [-1, 1]) for (const sz of [-1, 1]) C.box(n.x + sx * (JW + 2), .075, n.y + sz * (JW + 2), 4, .15, 4, COL.walk) }
    for (const k of ['N', 'E', 'S', 'W']) { const D = DIR[k], e = n.arms[k], ns = k === 'N' || k === 'S';
      if (!e) { const x = n.x + D.dx * (jw + 2), z = n.y + D.dy * (jw + 2); C.box(x, .075, z, ns ? 2 * jw + 8 : 4, .15, ns ? 4 : 2 * jw + 8, COL.walk); C.box(n.x + D.dx * (jw + .1), .08, n.y + D.dy * (jw + .1), ns ? 2 * jw : .25, .16, ns ? .25 : 2 * jw, COL.curb);
        C.box(n.x + D.dx * (jw + 4.3), .45, n.y + D.dy * (jw + 4.3), ns ? 2 * jw + 8 : .3, .9, ns ? .3 : 2 * jw + 8, COL.wall); const bx = n.x + D.dx * (jw + 12), bz = n.y + D.dy * (jw + 12); if (bldFree(bx, bz)) { const hd = HOOD[hoodAt(n.x, n.y)], k = pick(hd.h), h = BT[k][0]; C.bl[k].push([bx, h / 2, bz, 12, h, 12, pick(hd.c), 0]) } }
      else if (e.oneway && (e.oneway === 'ab' ? e.b : e.a) === n.id) { // אין כניסה: שני תמרורים בפתח הרחוב
        const f = { ox: n.x, oz: n.y, hd: D.hd, dx: Math.sin(D.hd), dz: -Math.cos(D.hd), rx: Math.cos(D.hd), rz: Math.sin(D.hd) }; for (const d of [-6.3, 6.3]) sign('noentry', f, jw + 1.2, d, .85, .85, 2.5, Math.PI) }
    }
    C.flush();
  }

  // ---------- שחקנים: רכבים, הולכי רגל, רוכבים
  const glass = M(COL.glass), tyre = M(COL.tyre);
  function carMesh(c, len = 4.2, h = .7) { const m = new T.Group(); box(1.8, h, len, c, 0, .3 + h / 2, 0, m); box(1.6, .55, len * .52, glass, 0, .3 + h + .27, len * .05, m); box(1.84, .45, len * .75, tyre, 0, .3, 0, m);
    for (const sx of [-.62, .62]) { box(.36, .16, .06, 0xfff6cf, sx, .78, -len / 2 - .01, m); box(.36, .16, .06, 0xb3261a, sx, .78, len / 2 + .01, m) } S.add(m); return m }
  function blinkers(o, side, zs) { o.hz = []; for (const sx of side) for (const sz of zs) o.hz.push(box(.24, .16, .08, 0xff9a1a, sx, .8, sz, o.m)); o.hz.forEach(h => h.visible = false) }
  function person(shirt, k = 1) { const m = new T.Group(); const b = new T.Mesh(new T.CapsuleGeometry(.24 * k, .9 * k, 4, 8), M(shirt)); b.position.y = .85 * k; const h = new T.Mesh(new T.SphereGeometry(.16 * k, 10, 8), M(0xc99570)); h.position.y = 1.6 * k; m.add(b, h); S.add(m); return m }
  for (const e of builtE) { const g = onRoute.get(e.id); if (g) street(g, true); else street(frame(e.a, e.b), false) }
  for (const id of builtN) junction(NODES[id]);
  const park = { zone: false, sig: false, gears: 0, revChk: false, man: false, demo: null };
  if (PT === 'par') { addV(carMesh(pick(pal)), PG, PS + 6.1, 4.65, 0, 0, 'parked'); addV(carMesh(pick(pal)), PG, PS - 6.1, 4.65, 0, 0, 'parked') }
  else if (PT === 'perp') { box(5.4, .17, 32, COL.asph, ...((p => [p[0], .085, p[1]])(W(PG, PS, 8.4))), S, -PG.hd); for (let k = -3.5; k <= 3.5; k++) { const [x, z] = W(PG, PS + k * STALL, 8.6); box(5, .02, .12, COL.white, x, .18, z, S, -PG.hd) }
    for (const k of [-3, -2, -1, 1, 2, 3]) if (Math.abs(k) === 1 || Math.random() < .6) addV(carMesh(pick(pal)), PG, PS + k * STALL, 8.6, Math.random() < .5 ? Math.PI / 2 : -Math.PI / 2, 0, 'parked') }
  const onc = [0, 1].map(i => { const o = addV(carMesh(pick(pal)), segs[0], 110 + i * rnd(120, 160), -1.8, Math.PI, rnd(9, 11), 'onc'); o.v0 = o.v; return o });
  const rings = [], peds = [], crosses = [], opps = [], dads = [], leads = [], cycs = [], scoots = [], jays = [], balls = [], ambs = [];
  segs.forEach((g, i) => {
    if (i > 0 && g.limit !== segs[i - 1].limit || (i === 0 && g.limit < 50)) sign(g.limit, g, g.j0 + 7, 6.2);
    if (g.edge.zone) { if (!i || !segs[i - 1].edge.zone) sign('zone', g, g.j0 + 16, 6.2, 1, 1) } else if (g.limit < 50) sign('kids', g, g.j0 + 16, 6.2);
    if (fast(g)) { sign('80', g, g.len * .45, 6.4); sign('50', g, g.len - DROP - 45, 6.4, 1, 1) }
    if (g.noov) sign('noov', g, g.j0 + 6, 6.2);
    if (g.mg) { sign('merge', g, Math.max(g.mg - 45, g.j0 + 4), 6.2); for (let k = 0; k < 6; k++) { const [x, z] = W(g, g.mg + 1 + k * 2.2, 3.2 + k * .45); box(.25, .03, 2.2, COL.white, x, .012, z, S, -g.hd) } }
    if (g.bl) { sign('busl', g, g.bl[0], 6.2); for (const ss of [g.bl[0] + 9, (g.bl[0] + g.bl[1]) / 2 + 6, g.bl[1] - 6]) decal(natz, g, ss, 4.3, 1.9, 3.4) }
    if ((g.wide || g.noov) && Math.random() < .5) sign('nostop', g, g.j0 + 26, 6.2);
    if (PARK && g === PG) sign('parkS', g, PS - 24, 6.2);
    if (!g.jt) return;
    if (g.jt === 'light') sign('lightW', g, g.len - (fast(g) ? 104 : 66), 6.2); if (g.jt === 'rb') sign('rbW', g, g.len - (fast(g) ? 104 : 72), 6.2);
    // תמרור עצור שמוסתר חלקית: תמיד עם תמרור אזהרה מוקדם וקו עצירה, כדי שזה יהיה קשה אבל הוגן
    if (g.jt === 'stop') { const hid = Math.random() < (cfg.hid ?? (TEST ? .25 : 0)); if (hid || Math.random() < .4) sign('stopW', g, g.len - 58, 6.2); if (hid) { const [x, z] = W(g, g.line - 3.6, 6.05); box(1.15, 1.5, 1.15, COL.leaf, x, 2.95, z); box(.9, .7, .9, COL.leaf2, x, 3.9, z); box(.16, 2.3, .16, COL.trunk, ...(([a, b]) => [a, 1.15, b])(W(g, g.line - 3.6, 6.4))) } }
    if (plain(g)) for (const k of ['R', 'L']) if (g.arms[k] && g.arms[k].noentry) sign('no' + k, g, g.len - (k === 'R' ? 19 : 22), 6.2);
    const n = segs[i + 1]; sign(nameTex(n.edge.name), g, g.len + g.jw + 1.4, (g.turn === 'L' ? -1 : 1) * (g.jw + 1.4), 1.5, .38, 2.9);
    if (g.pk != null) { sign(laneSign(g.mv), g, g.pk, 6.4, 1.3, .86); g.mv.forEach((set, k) => { for (const ss of [g.line - 9.5, g.line - 33.5, g.line - 59.5]) { const m = new T.Mesh(new T.PlaneGeometry(1.6, 4), new T.MeshBasicMaterial({ map: roadArrow(set.join('')), transparent: true, depthWrite: false })); const [x, z] = W(g, ss, k ? 4.3 : 1.45); m.position.set(x, .025, z); m.rotation.set(-Math.PI / 2, -g.hd, 0, 'YXZ'); S.add(m) } }) }
    const stopLine = () => { const [x, z] = W(g, g.line, g.pk != null ? 2.85 : 1.8); box(g.pk != null ? 5.6 : 3.4, .03, .45, COL.white, x, .012, z, S, -g.hd) };
    if (g.jt === 'rb') { sign('yield', g, g.line, 6.2); sign('rb', g, g.line - .01, 6.2, .8, .8, 1.75); for (let d = .5; d < JW; d += 1) { const [x, z] = W(g, g.line, d); box(.5, .03, .5, COL.white, x, .012, z, S, -g.hd) }
      const fr = { ox: g.c[0], oz: g.c[1], hd: 0, dx: 0, dz: -1, rx: 1, rz: 0 }, nc = 1 + may(.6);
      for (let k = 0; k < nc; k++) { const o = addV(carMesh(pick(pal)), fr, 0, 0, 0, 0, 'ring'); o.ph = rnd(0, 6.28) + k * Math.PI; o.rv = rnd(5.5, 6.5); o.rg = g; o.rr = g.rb2 ? RRI : RR; rings.push(o) } return }
    if (g.jt === 'bend') { const t = g.turn === 'R' ? 1 : -1; sign(g.turn === 'R' ? 'bendR' : 'bendL', g, g.len - 50, 6.2);
      for (let k = -2; k <= 2; k++) { let [x, z] = W(g, g.len + JW + .6, k * 2.1); box(1.6, .9, .25, k % 2 ? 0xf2f2f2 : COL.red, x, .6, z, S, -g.hd);[x, z] = W(g, g.len + k * 2.1, -t * (JW + .6)); box(.25, .9, 1.6, k % 2 ? 0xf2f2f2 : COL.red, x, .6, z, S, -g.hd) } return }
    if (g.jt === 'stop') { sign('stop', g, g.line, 6.2); stopLine() } else if (g.jt === 'yield') { sign('yield', g, g.line, 6.2); for (let d = .4; d < 3.4; d += .8) { const [x, z] = W(g, g.line, d); box(.5, .03, .5, COL.white, x, .012, z, S, -g.hd) } }
    else if (g.jt === 'open') sign('xing', g, g.len - 42, 6.2);
    else if (g.jt === 'light') { stopLine(); const [x, z] = W(g, g.line, 6.2); const m = new T.Group(); box(.14, 3.2, .14, 0x333333, 0, 1.6, 0, m); box(.42, 1.25, .32, 0x1b1b1b, 0, 3.6, 0, m);
      g.lamps = [0xff2a2a, 0xffb000, 0x2aff5a].map((c, k) => { const l = new T.Mesh(new T.CircleGeometry(.14, 16), new T.MeshBasicMaterial({ color: 0x222222 })); l.position.set(0, 4 - .4 * k, .17); l.userData.c = c; m.add(l); return l }); m.position.set(x, 0, z); m.rotation.y = -g.hd; S.add(m); g.ph = rnd(0, LC) }
    // תנועה חוצה: dir=+1 בא משמאל, dir=-1 בא מימין
    const lat = g.arms.L && g.arms.R && !g.arms.L.edge.oneway && !g.arms.R.edge.oneway;
    if (lat) { const dir = g.jt === 'open' ? (cfg.quiet ? 1 : cfg.sure ? -1 : pick([1, -1, -1])) : pick([1, -1]); const c = addV(carMesh(pick(pal)), g, g.len - dir * 1.8, -dir * rnd(25, 45), dir * Math.PI / 2, rnd(8, 10), 'cross'); c.dir = dir; crosses.push(c) }
    if (g.turn === 'L' && g.arms.S && !g.arms.S.edge.oneway && ['light', 'prio', 'open'].includes(g.jt) && !cfg.quiet && may(.7)) { const o = addV(carMesh(pick(pal)), g, g.len + rnd(58, 72), -1.8, Math.PI, 0, 'opp'); o.state = 'wait'; opps.push(o) }
    // צומת חסום: רכבים עומדים מיד אחרי הרמזור. נכנסים רק כשיש מקום לצאת
    if (g.jt === 'light' && g.turn === 'S' && n !== PG && !n.bl && !n.mg && !cfg.quiet && Math.random() < (cfg.jam ?? (TEST ? .2 : 0))) { g.jam = { on: true, rel: 0, cars: lanesAt(n, n.j0 + 5).flatMap((d, j) => [0, 1].map(k => { const o = addV(carMesh(pick(pal)), n, n.j0 + 4.5 + k * 6.2 + j * .8, d, 0, 0, 'jam'); o.state = 'jam'; o.d0 = d; o.back = !k; o.vmax = d > 3 ? 8 : 11; leads.push(o); return o })) } }
  });
  { const g = segs[0]; sign(g.limit, g, g.j0 + 7, 6.2) }
  for (const f of [...feats]) { const g = f.g, ln = two(g, f.s) ? 4.3 : 1.8;
    if (f.t === 'cw') { sign('cw', g, f.s - 10, 6.2); if (f.s > g.j0 + 62) sign('pedW', g, f.s - 42, 6.2);
      if (g.wide && !g.bl && !g.mg && Math.random() < (cfg.van ?? .25)) { const p = { m: person(pick([0x3a5fa0, 0x9a3a3a, 0xd9a520])), g, s: f.s, d: 6.3, dir: -1, state: 'wait', tr: 30 }; peds.push(p);
        const m = new T.Group(); box(1.95, 1.7, 5, 0xf2f2f2, 0, 1.3, 0, m); box(1.97, .6, 1.3, glass, 0, 1.7, -1.6, m); box(1.99, .45, 4, tyre, 0, .35, 0, m); for (const sx of [-.8, .8]) box(.22, .3, .06, 0xff2a1a, sx, 1.1, 2.52, m); S.add(m);
        const o = addV(m, g, f.s - 6.8, 4.3, 0, 0, 'van', 5.2, 1); o.state = 'hold'; o.vmax = 9; o.ped = p; leads.push(o); g.feats.push({ t: 'van', s: f.s - 4, g }); g.feats.sort((a, b) => a.s - b.s); continue }
      const np = g.limit < 50 && !g.edge.zone ? 2 : may(.8) ? 1 : 0; for (let k = 0; k < np; k++) { const dir = k ? 1 : pick([-1, -1, 1]); peds.push({ m: person(pick([0x3a5fa0, 0x9a3a3a, 0x3a7a4a, 0xd9a520]), g.limit < 50 && !g.edge.zone ? .82 : 1), g, s: f.s + (k ? .8 : -.4), d: -dir * 6.3, dir, state: 'wait' }) } }
    if (f.t === 'bump') sign('bump', g, f.s - 30, 6.2);
    if (f.t === 'bus' && Math.random() < (cfg.bus ? 1 : .7)) { const m = new T.Group(); box(2.44, 2.7, 10.5, 0x2f8a55, 0, 1.75, 0, m); box(2.46, .9, 9.6, glass, 0, 2.3, 0, m); box(2.46, .5, 9.6, tyre, 0, .35, 0, m); box(2.2, .5, .1, 0xfff6cf, 0, .9, -5.3, m); S.add(m);
      const o = addV(m, g, f.s, 7.1, 0, 0, 'bus', 10.5, 1.22); o.state = 'wait'; o.vmax = 7; o.tm = 0; blinkers(o, [-1.25], [-5, 5]); leads.push(o); f.bus = o }
    if (f.t === 'dad') { const o = addV(carMesh(0xf0f0f0), g, f.s, ln, 0, 0, 'dad'); blinkers(o, [-.85, .85], [-2.1, 2.1]); dads.push(o) }
    if (f.t === 'works') { const m = new T.Group(); box(2.2, .03, 8, 0x6b5a44, 0, .02, 0, m); box(1.4, .5, 2.4, 0x8a7355, .2, .25, .5, m); for (const z of [-4, 4]) { box(2.2, .3, .08, 0xf2f2f2, 0, .95, z, m); for (let k = 0; k < 4; k++) box(.28, .3, .1, COL.red, -.84 + k * .56, .95, z, m); for (const x of [-.95, .95]) box(.08, 1.1, .08, 0x333333, x, .55, z, m) }
      for (let k = 0; k < 4; k++) { box(.3, .6, .3, 0xff6a1a, -1.05, .3, -3 + k * 2, m); box(.32, .14, .32, 0xf2f2f2, -1.05, .38, -3 + k * 2, m) } S.add(m);
      const o = addV(m, g, f.s, ln, 0, 0, 'works', 8.2, 1.15); o.hz = [-1, 1].map(x => box(.2, .2, .2, 0xffa51a, x, 1.25, 4, m)); dads.push(o); sign('works', g, f.s - 40, 6.2); sign('narrow', g, f.s - 20, 6.2) }
    if (f.t === 'amb') { const m = new T.Group(); box(2, 1.9, 5.4, 0xf6f6f6, 0, 1.4, 0, m); box(2.02, .6, 1.4, glass, 0, 1.75, -1.7, m); box(2.03, .28, 5.42, COL.red, 0, 1.15, 0, m); box(2.04, .45, 4.4, tyre, 0, .35, 0, m); const bl = [-.55, .55].map(x => { const q = box(.6, .28, .4, new T.MeshBasicMaterial({ color: 0x2a6bff }), x, 2.5, -1.6, m); return q }); for (const x of [-.7, .7]) box(.36, .2, .06, 0xfff6cf, x, .85, -2.72, m); m.visible = false; S.add(m);
      const o = addV(m, g, -99, 1.8, 0, 0, 'amb', 5.6, 1.02); o.on = false; o.s0 = f.s; o.bl = bl; o.w0 = 0; o.state = 'wait'; ambs.push(o) }
    if (f.t === 'truck') { const m = new T.Group(); box(2.4, 2.8, 7.5, 0xdedede, 0, 1.9, .6, m); box(2.3, 1.9, 1.9, 0x2f5f9a, 0, 1.45, -3.9, m); box(2.44, .55, 9, tyre, 0, .4, 0, m); S.add(m); const o = addV(m, g, f.s, ln, 0, 0, 'truck', 9.4, 1.22); o.state = 'wait'; o.vmax = fast(g) ? 15 : 5.5; leads.push(o) }
    if (f.t === 'pull') { const o = addV(carMesh(pick(pal)), g, f.s, 4.65, 0, 0, 'pull'); o.state = 'wait'; o.vmax = 8.3; o.tm = 0; blinkers(o, [-.92], [-2.1, 2.1]); leads.push(o) }
    if (f.t === 'cyc') { const m = new T.Group(); box(.08, .5, 1.5, 0x222222, 0, .55, 0, m); for (const z of [-.6, .6]) { const w = new T.Mesh(new T.TorusGeometry(.32, .04, 6, 14), tyre); w.rotation.y = Math.PI / 2; w.position.set(0, .34, z); m.add(w) }
      const b = new T.Mesh(new T.CapsuleGeometry(.2, .5, 4, 8), M(0xe0622b)); b.position.set(0, 1.25, .05); b.rotation.x = -.35; const h = new T.Mesh(new T.SphereGeometry(.17, 10, 8), M(0xf2f2f2)); h.position.set(0, 1.78, -.18); m.add(b, h); S.add(m);
      const o = addV(m, g, f.s, 3.15, 0, 0, 'cyc', 1.8, .35); o.state = 'wait'; cycs.push(o) }
    if (f.t === 'scoot') { const m = new T.Group(); box(.25, .06, 1.1, 0x222222, 0, .15, 0, m); box(.05, 1, .05, 0x333333, 0, .65, -.5, m); box(.5, .04, .04, 0x333333, 0, 1.15, -.5, m);
      const add = (geo, c, y, z = 0) => { const q = new T.Mesh(geo, typeof c === 'number' ? M(c) : c); q.position.set(0, y, z); m.add(q); return q };
      add(new T.CapsuleGeometry(.14, .5, 4, 8), 0x2b2b2b, .6, .05); add(new T.CapsuleGeometry(.2, .4, 4, 8), 0xf4f4f4, 1.18); add(new T.SphereGeometry(.15, 10, 8), 0xc48a5e, 1.62); add(new T.CylinderGeometry(.16, .16, .1, 12), 0x0b0b0b, 1.72); box(.22, .02, .18, 0x0b0b0b, 0, 1.68, -.18, m);
      const ch = add(new T.TorusGeometry(.13, .025, 6, 16), new T.MeshLambertMaterial({ color: 0xffc400, emissive: 0x553300 }), 1.42, -.02); ch.rotation.x = Math.PI / 2.4; S.add(m); scoots.push({ m, g, s: f.s, d: 6.4, state: 'wait', pause: 0 }) }
    if (f.t === 'jay') jays.push({ m: person(pick([0x6a4a8a, 0x2f6f7a, 0x8a5a2a])), g, s: f.s, d: 6.2, state: 'wait' });
    if (f.t === 'ball') { const bm = new T.Mesh(new T.SphereGeometry(.22, 12, 10), M(0xe8452c)); S.add(bm); balls.push({ m: bm, kid: person(0xffc917, .7), g, s: f.s, d: 6.6, kd: 6.4, state: 'wait', t: 0 }) }
  }
  poles.flush();
  // בתרגול חוזר הרמזור מתחלף לאדום בדיוק כשמתקרבים אליו, עם ירוק מהבהב וצהוב לפני כן
  const lightState = g => { if (cfg.sure && !g.phSet && segs[ego.ci] === g && ego.s > g.len - 75) { g.phSet = 1; g.ph = LC + 7.2 - st.t % LC } const t = (st.t + g.ph) % LC; return t < 7 ? 'g' : t < 9.5 ? 'gf' : t < 12 ? 'y' : t < 20.5 ? 'r' : 'ry' };

  // ---------- הרכב שלך ותא הנהג
  const g0s = segs[0], d0 = startParked ? 4.65 : nearest(lanesAt(g0s, s0), 4.3);
  const ego = { x: W(g0s, s0, d0)[0], z: W(g0s, s0, d0)[1], hd: g0s.hd, v: 0, steer: 0, ci: 0, s: s0, d: d0, gear: 1 };
  const cab = new T.Group(); cab.rotation.order = 'YXZ'; S.add(cab); const sus = { y: 0, vy: 0, p: 0, vp: 0, hit: {} };
  box(1.9, .3, .7, 0x1a1b1e, 0, .74, -1.0, cab); box(1.9, .06, 1, 0x1a1b1e, 0, 1.9, -.5, cab);
  for (const px of [-.95, .95]) { const p = box(.08, .9, .08, 0x1a1b1e, px, 1.42, -1, cab); p.rotation.x = -.5 }
  box(.06, .45, 1.6, 0x26272b, -.98, .85, .1, cab); box(.06, .45, 1.6, 0x26272b, .98, .85, .1, cab); box(1.8, .1, 1.6, COL.green, 0, .68, -2.1, cab);
  const wheel = new T.Mesh(new T.TorusGeometry(.17, .022, 8, 24), M(0x0d0e10)); wheel.position.set(-.4, .98, -.62); wheel.rotation.x = -.35; cab.add(wheel); box(.31, .035, .02, 0x23262d, 0, 0, 0, wheel); box(.035, .16, .02, 0x23262d, 0, -.08, 0, wheel); box(.09, .07, .03, 0x23262d, 0, 0, .005, wheel); { const m = new T.Mesh(new T.TorusGeometry(.17, .0235, 8, 6, .22), M(COL.yel)); m.rotation.z = Math.PI / 2 - .11; wheel.add(m) } // סימון צהוב למעלה, כדי שרואים לאן ההגה מסובב
  // היד של המורה (או הבוחן) שמגיעה מהמושב הימני אל ההגה
  // היד מתחילה מחוץ לתמונה, נסגרת על צד ימין של ההגה ונשארת צמודה אליו כשהוא מסתובב. הזרוע נמתחת בין היד לכתף
  const hand = new T.Group(), fist = new T.Group(), arm = new T.Group(), SKIN = 0xc98f68; hand.visible = false; cab.add(hand); hand.add(fist, arm);
  { const cap = (r, l, c, x, y, z, rz, rx, p) => { const m = new T.Mesh(new T.CapsuleGeometry(r, l, 4, 10), M(c)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); p.add(m); return m };
    const palm = new T.Mesh(new T.SphereGeometry(.05, 14, 10), M(SKIN)); palm.scale.set(1.05, 1.1, .62); palm.position.set(.05, 0, .022); fist.add(palm);
    for (let i = 0; i < 4; i++) cap(.0125, .046, SKIN, -.006, .036 - i * .025, .02, Math.PI / 2 + .1 * (1.5 - i), 0, fist); cap(.0135, .04, SKIN, .012, .05, .034, .75, 0, fist);
    cap(.034, .2, SKIN, 0, .12, 0, 0, 0, arm); cap(.056, .62, COACH ? 0x2f5f9a : 0x5a6170, 0, .55, 0, 0, 0, arm); cap(.06, .012, COACH ? 0x254d7e : 0x474d5a, 0, .235, 0, 0, 0, arm) }
  const UP = new T.Vector3(0, 1, 0), hA = new T.Vector3(), hB = new T.Vector3(.72, 1.2, .12), hR = new T.Vector3(.5, 1.02, -.3), hD = new T.Vector3(), hE = new T.Euler();
  function drawHand() { const k = st.hk || 0; hand.visible = k > .01; if (!hand.visible) return; const e = k * k * (3 - 2 * k), a = (st.hd > 0 ? 1.6 : 1) + wheel.rotation.z; // תופסים ליד ראש ההגה, כדי שהמשיכה לצד תיראה ולא תרד מאחורי הכפתורים
    hA.set(.17 * Math.cos(a), .17 * Math.sin(a), .012).applyEuler(hE.set(-.35, 0, 0)).add(wheel.position); hA.lerpVectors(hR, hA, e); hA.y += .07 * Math.sin(Math.PI * e); fist.position.copy(hA); fist.rotation.set(-.35, 0, (a - .35) * e);
    hD.copy(hB).sub(hA).normalize(); arm.position.copy(hA).addScaledVector(hD, .035); arm.quaternion.setFromUnitVectors(UP, hD) }
  if (rain) for (const x of [-.62, .12]) { const w = new T.Group(); w.position.set(x, .93, -1.02); box(.02, .62, .02, 0x0d0e10, 0, .31, 0, w); cab.add(w); wipers.push(w) }
  const mirrors = [];
  function mirror(name, w, h, pos, cpos, yaw, fov, ry) { const rt = new T.WebGLRenderTarget(224, Math.round(224 * h / w)); const cam = new T.PerspectiveCamera(fov, w / h, .1, 200);
    rt.texture.wrapS = T.RepeatWrapping; rt.texture.repeat.x = -1; const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: rt.texture })); m.position.copy(pos); m.rotation.y = ry; cab.add(m);
    const fr = new T.Mesh(new T.PlaneGeometry(w + .05, h + .05), new T.MeshBasicMaterial({ color: 0x111111 })); fr.position.copy(pos); fr.rotation.y = ry; fr.translateZ(-.005); cab.add(fr); mirrors.push({ name, rt, cam, m, fr, pos, cpos, yaw, last: -99 }) }
  mirror('L', .28, .18, new T.Vector3(-1.12, 1.24, -.72), new T.Vector3(-1.15, 1.2, -.7), Math.PI - .14, 38, .5);
  mirror('R', .28, .18, new T.Vector3(1.12, 1.24, -.72), new T.Vector3(1.15, 1.2, -.7), Math.PI + .14, 38, -.5);
  mirror('C', .34, .1, new T.Vector3(0, 1.6, -.74), new T.Vector3(0, 1.45, -.3), Math.PI, 42, 0);
  const rcamT = new T.WebGLRenderTarget(320, 180), rcamC = new T.PerspectiveCamera(110, 16 / 9, .1, 80); rcamT.texture.wrapS = T.RepeatWrapping; rcamT.texture.repeat.x = -1;
  const hud = new T.Scene(), ocam = new T.OrthographicCamera(0, 1, 1, 0, -1, 1), rq = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: rcamT.texture })); hud.add(rq);
  const cam = new T.PerspectiveCamera(72, innerWidth / innerHeight, .05, 260); const HEAD = new T.Vector3(-.4, 1.35, .05);

  // ---------- קלט
  const egoM = PARK ? carMesh(COL.green) : null; if (egoM) egoM.visible = false;
  const pose = () => ({ s: ego.s, d: ego.d, a: angDiff(ego.hd, PG.hd) });
  const inp = { gas: 0, brake: 0, steer: 0, lookYaw: 0, lookPitch: 0, dragYaw: 0, dragPitch: 0, gyroYaw: 0, gyroPitch: 0, sig: 0 }; const keys = {};
  on(window, 'keydown', e => { keys[e.code] = 1; if (e.repeat) return; if (e.code === 'KeyQ') toggleSig(-1); if (e.code === 'KeyE') toggleSig(1); if (e.code === 'KeyR') gear(); if (e.code === 'Enter' && park.zone) parkDone() }); on(window, 'keyup', e => { keys[e.code] = 0 });
  const buzz = n => { try { navigator.vibrate && navigator.vibrate(n) } catch (_) { } };
  const tap = {}; // נגיעה מהירה שמתחילה ונגמרת בין שני פריימים נספרת גם היא, למשך עשירית שנייה
  const hold = (el, k) => { const dn = e => { e.preventDefault(); inp[k] = 1; tap[k] = .1; el.classList.add('on'); buzz(8) }, off = () => { inp[k] = 0; el.classList.remove('on') };['pointerup', 'pointercancel'].forEach(t => on(el, t, off)); on(el, 'pointerleave', e => { if (e.pointerType === 'mouse') off() }); on(el, 'pointerdown', e => { try { el.setPointerCapture(e.pointerId) } catch (_) { } dn(e) }) };
  ['gesturestart', 'gesturechange', 'dblclick'].forEach(t => on(document, t, e => e.preventDefault(), { passive: false }));
  on(document, 'touchmove', e => { if (!e.target.closest('.scr')) e.preventDefault() }, { passive: false });
  hold($('gas'), 'gas'); hold($('brake'), 'brake'); hold($('stL'), 'stL'); hold($('stR'), 'stR');
  const WH = createWheel($('wh'), on), hudWheel = () => { $('wh').hidden = assist; $('stL').hidden = $('stR').hidden = !assist }; hudWheel();
  function gear() { if (Math.abs(ego.v) > .4) { flash('עצור לגמרי לפני החלפת הילוך'); return } ego.gear *= -1; if (park.zone) { park.gears++; park.revChk = false } $('gD').classList.toggle('on', ego.gear > 0); $('gR').classList.toggle('on', ego.gear < 0); $('gear').setAttribute('aria-label', 'הילוך: ' + (ego.gear > 0 ? 'קדימה' : 'רוורס') + '. לחיצה מחליפה'); buzz(12) }
  on($('gear'), 'pointerdown', e => { e.preventDefault(); gear() });
  function toggleSig(d) { inp.sig = inp.sig === d ? 0 : d; $('sigL').setAttribute('aria-pressed', inp.sig < 0); $('sigR').setAttribute('aria-pressed', inp.sig > 0); buzz(12) }
  let glance = null; for (const [id, y, p] of [['mirL', 43, 0], ['mirC', -27, 20], ['mirR', -63, 0]]) { const el = $(id); if (el) { el.classList.remove('on'); on(el, 'pointerdown', e => { e.preventDefault(); glance = { y, p, until: performance.now() + 1200, id }; el.classList.add('on'); buzz(8) }); on(el, 'contextmenu', e => e.preventDefault()) } }
  on($('sigL'), 'pointerdown', e => { e.preventDefault(); toggleSig(-1) }); on($('sigR'), 'pointerdown', e => { e.preventDefault(); toggleSig(1) });
  on($('rc'), 'pointerdown', e => { e.preventDefault(); gy0 = null; inp.dragYaw = inp.dragPitch = 0 });
  on($('pdone'), 'click', () => parkDone());
  const beltOn = () => { st.belt = true; $('belt').hidden = true }; on($('belt'), 'click', () => beltOn()); on(window, 'keydown', e => { if (e.code === 'KeyB') beltOn() });
  on($('quit'), 'click', () => { hooks.onQuit && hooks.onQuit() });
  let lId = null, lx = 0, ly = 0;
  on(R.domElement, 'pointerdown', e => { lId = e.pointerId; lx = e.clientX; ly = e.clientY });
  on(window, 'pointermove', e => { if (e.pointerId !== lId) return; inp.dragYaw = clamp(inp.dragYaw + (e.clientX - lx) * .25, -100, 100); inp.dragPitch = clamp(inp.dragPitch + (e.clientY - ly) * .15, -25, 25); lx = e.clientX; ly = e.clientY });
  on(window, 'pointerup', e => { if (e.pointerId === lId) lId = null });
  // מבט בהזזת הטלפון. הזווית נמדדת ביחס לאחיזה שבה התחילה הנסיעה (gy0), ולא ביחס לצפון, כדי שזה יעבוד בכל זווית אחיזה
  let gy0 = null, gyAng = null, gySettle = 0, gyLast = 0, gyRest = 0, gyRY = 0, gyRP = 0, gyMove = -1e9, gyVal = 0;
  // סיבוב קטן מספיק: בערך 8 מעלות למראה שמאל, 12 לאמצע ו-14 לימין. SEE הוא כמה רחוק ממרכז המראה המבט עדיין נספר
  const SEE = { L: 30, C: 24, R: 34 };
  const gq = new T.Quaternion(), gq1 = new T.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5)), gq0 = new T.Quaternion(), gqr = new T.Quaternion(), gE = new T.Euler(), gZ = new T.Vector3(0, 0, 1), gF = new T.Vector3();
  function onOri(e) { if (e.alpha == null || e.beta == null || e.gamma == null) return; const now = performance.now(), ang = screen.orientation?.angle ?? window.orientation ?? 0, dt = Math.min(.1, (now - gyLast) / 1000); gyLast = now;
    const val = e.alpha + e.beta * 3 + e.gamma * 7; if (Math.abs(val - gyVal) > .02) { gyVal = val; gyMove = now }
    gE.set(e.beta * DEG, e.alpha * DEG, -e.gamma * DEG, 'YXZ'); gq.setFromEuler(gE).multiply(gq1).multiply(gq0.setFromAxisAngle(gZ, -ang * DEG));
    // לפני שהנסיעה רצה, בהפסקה ומיד אחרי סיבוב המסך, "ישר קדימה" הוא פשוט האחיזה הנוכחית
    if (!st.run || ang !== gyAng) { gyAng = ang; gySettle = now + 400 }
    if (!gy0 || now < gySettle) { gy0 = (gy0 || new T.Quaternion()).copy(gq); gyRest = inp.gyroYaw = inp.gyroPitch = 0; return }
    gF.set(0, 0, -1).applyQuaternion(gqr.copy(gy0).invert().multiply(gq)); const yaw = Math.atan2(-gF.x, -gF.z) / DEG, pit = Math.asin(clamp(gF.y, -1, 1)) / DEG;
    inp.gyroYaw = gaze(yaw); inp.gyroPitch = clamp(gaze(pit) * .8, -25, 25);
    // סחיפה של החיישן ותזוזה בכיסא: סטייה קטנה נספגת לאט, ואחיזה חדשה שנשארת יציבה 5 שניות בנסיעה הופכת ל"ישר קדימה". ברוורס ובחניה לא, כי שם מסתכלים הרבה זמן במראה
    if (Math.hypot(yaw - gyRY, pit - gyRP) > 4) { gyRY = yaw; gyRP = pit; gyRest = 0 } else if (ego.gear > 0 && !park.zone && ego.v > 1) gyRest += dt;
    if (Math.hypot(yaw, pit) < 4) gy0.slerp(gq, Math.min(1, dt / 6)); else if (gyRest > 5) { gy0.slerp(gq, Math.min(1, dt * 3)); gyRY = yaw; gyRP = pit } }
  if (cfg.gyro !== false) on(window, 'deviceorientation', onOri);
  // כפתורי המראות הם גיבוי: הם מוצגים רק כשהחיישן כבוי, חסר, בלי אישור או לא זז 4 שניות (טלפון על מעמד). אז גם המבט חוזר לישר, כדי שכל לחיצה תסתכל ותחזור
  let gyAlive = null; function gyroCheck() { const a = performance.now() - gyMove < 4000; if (a === gyAlive) return; gyAlive = a; $('mirs').hidden = a; if (!a) { gy0 = null; inp.gyroYaw = inp.gyroPitch = 0 } }

  // ---------- מצב הנסיעה, הבוחן והחוקים
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const st = { t: 0, run: false, errs: [], good: {}, flags: {}, inLeftT: 0, overSp: 0, done: false, lastLane: 1, frame: 0, path: [[ego.x, ego.z]], dist: 0, bad: new Set(), mo: startParked ? 0 : 2, slowT: 0, hesT: 0, stillT: 0, belt: !startParked || !!cfg.bot, sig0: 0, sigT: -9, introT: 0, pend: null };
  function flash(txt, col = '#FFC917', who) { const el = $('err'); if (who) { const b = document.createElement('b'), t = document.createElement('span'); b.textContent = who; t.textContent = txt; el.replaceChildren(b, t) } else el.textContent = txt; el.classList.toggle('iv', !!who); el.style.setProperty('--c', col); el.classList.add('on'); clearTimeout(flash.tm); flash.tm = setTimeout(() => el.classList.remove('on'), who ? 6500 : 4500) }
  // hit = מגע אמיתי. בשיעור, טעות חמורה שהמורה הספיק למנוע לא עוצרת את הנסיעה: הוא בולם, מסביר, וממשיכים
  const well = k => { st.good[k] = (st.good[k] || 0) + 1 }; // מה שנעשה נכון, לפי אותם קודים בני שתי אותיות של הטעויות
  function err(k, sev, txt, sayTxt, hit) { const id = k.slice(0, 2); if (st.flags[k] || st.done || st.ending || park.demo || (st.iv && (sev === 'l' || st.iv.m === 'w' && IV[id] === 'w'))) return; st.flags[k] = 1; const G = segs[ego.ci], m = sev !== 'l' && !hit && stepIn(IV[id], id);
    st.errs.push({ sev, txt, k: id, key: k, v: Math.round(Math.abs(ego.v) * 3.6), t: st.t, x: ego.x, z: ego.z, edge: G.edge.id, street: G.node && G.node.name && ego.s > G.len - 30 ? G.node.name : G.edge.name, ...(m ? { iv: m } : {}) }); st.bad.add(G.edge.id);
    buzz(m ? [140, 60, 140] : sev === 'l' ? 40 : [60, 60, 60]);
    if (m) { const s = SAYT.iv[m] + '. ' + (sayTxt || txt); flash(txt, '#E8452C', (COACH ? 'המורה ' : 'הבוחן ') + (m === 'b' ? 'בלם' : 'תפס את ההגה')); if (cfg.voice) { st.introT = Math.max(st.introT, st.t + 1 + s.length * .075); say(s) } }
    else if (COACH || sev === 'x') { flash(txt, sev === 'l' ? '#FFC917' : '#E8452C'); say(sayTxt || txt) }
    if (sev === 'x' && (TEST || hit || id === 'wr' || id === 'ne')) { if (m) st.ending = st.t; else finish(true) } }
  const WHO = TEST ? 't' : 'c'; V.init(); if (cfg.voice) V.preload(flat(SAYT), WHO);
  let lastSay = ''; function say(s) { if (!cfg.voice || s === lastSay) return; lastSay = s; V.speak(s, WHO) }
  // הוראה חדשה מוצגת ונאמרת. silent = מוצגת בלי קול (בטסט הבוחן שותק כשממשיכים ישר)
  function instr(s, silent) { const el = $('instr'); if (el.textContent === s) return; el.textContent = s; if (silent) lastSay = ''; else if (st.t < st.introT) st.pend = s; else say(s) }
  const checked = (n, s = 5) => st.t - mirrors.find(m => m.name === n).last < s + (s >= 5 && st.ref ? st.t - st.ref.t0 : 0); // במעבר נתיב המבט נמדד לפי הרגע שבו התחילו לעבור
  const pos = o => W(o.g, o.s, o.d);
  const RTURN = { R: Math.PI / 2, S: 0, L: -Math.PI / 2 };
  function ringRem(g) { const ph = Math.atan2(ego.x - g.c[0], -(ego.z - g.c[1])); let rem = angDiff(ph, g.hd + RTURN[g.turn]); if (rem < -.3) rem += 2 * Math.PI; return { ph, rem, r: Math.hypot(ego.x - g.c[0], ego.z - g.c[1]) } }
  function bez(P0, P1, P2, P3, n = 24) { const pts = []; for (let i = 0; i <= n; i++) { const u = i / n, a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, c = 3 * u * u * (1 - u), d = u ** 3; pts.push([a * P0[0] + b * P1[0] + c * P2[0] + d * P3[0], a * P0[1] + b * P1[1] + c * P2[1] + d * P3[1]]) } return pts }
  function turnPath(g, t, dIn, dOut, ext = 40) { const A = armFrame(g, t), e = dIn < 2.5 && dOut < 2.5 ? JW + 3.8 : JW + 1; const P0 = W(g, g.len - e, dIn), P3 = W(A, e, dOut), k = (e > JW + 1 ? .4 : .5) * Math.hypot(P3[0] - P0[0], P3[1] - P0[1]), P1 = W(g, g.len - e + k, dIn), P2 = W(A, e - k, dOut), pts = []; // בנתיב הפנימי יש מקום לקשת רחבה ונוחה
    for (let q = g.len - 16; q < g.len - e; q += 1.5) pts.push(W(g, q, dIn)); pts.push(...bez(P0, P1, P2, P3)); for (let q = e + 2; q < ext; q += 2) pts.push(W(A, q, dOut)); return pts }
  function pursue(pts, L) { let bi = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p[0] - ego.x, p[1] - ego.z); if (d < bd) { bd = d; bi = i } }); for (let i = bi; i < pts.length; i++) if (Math.hypot(pts[i][0] - ego.x, pts[i][1] - ego.z) >= L) return pts[i]; return pts[pts.length - 1] }
  function obb(x1, z1, h1, w1, l1, x2, z2, h2, w2, l2) { const ax = [[Math.sin(h1), -Math.cos(h1)], [Math.cos(h1), Math.sin(h1)], [Math.sin(h2), -Math.cos(h2)], [Math.cos(h2), Math.sin(h2)]], dx = x2 - x1, dz = z2 - z1;
    const ext = (h, w, l, a) => l * Math.abs(Math.sin(h) * a[0] - Math.cos(h) * a[1]) + w * Math.abs(Math.cos(h) * a[0] + Math.sin(h) * a[1]); return ax.every(a => Math.abs(dx * a[0] + dz * a[1]) < ext(h1, w1, l1, a) + ext(h2, w2, l2, a)) }
  // רכב מוביל (משאית, אוטובוס, רכב שיצא מחניה) שמגיע לצומת: ממשיך ישר אם אפשר, אחרת פונה ונעלם מהעין
  function leadExit(o) { const g = o.g; if (!g.jt) return false; const ok = k => g.arms[k] && !g.arms[k].noentry;
    if (g.jt !== 'rb' && g.jt !== 'bend' && ok('S')) { o.thru = true; return true }
    const k = ['R', 'S', 'L'].find(ok); if (!k) return false; let pts;
    if (g.jt === 'rb') { const A = armFrame(g, { L: -1, S: 0, R: 1 }[k]); pts = [W(g, g.len - g.jw - 2, o.d)]; let ph = g.hd + Math.PI - .45; const end = g.hd + RTURN[k] + .45; while (angDiff(ph, end) > 0 || pts.length < 3) { pts.push([g.c[0] + g.rr * Math.sin(ph), g.c[1] - g.rr * Math.cos(ph)]); ph -= .18; if (pts.length > 60) break } for (let q = g.jw + 2; q < 130; q += 3) pts.push(W(A, q, 1.8)) }
    else pts = turnPath(g, k === 'L' ? -1 : 1, o.d, 1.8, 130).filter(p => { const [s] = loc(g, p[0], p[1]); return s > o.s });
    o.path = pts; o.pi = 0; o.nextG = k === g.turn ? segs[g.i + 1] : null; const [x, z] = pos(o); o.g = IDF; o.s = -z; o.d = x; o.ho = g.hd; return true }
  function followPath(o, dt) { let move = o.v * dt; while (move > 1e-4 && o.pi < o.path.length) { const p = o.path[o.pi], dx = p[0] - o.d, dz = p[1] + o.s, L = Math.hypot(dx, dz); if (L < .01) { o.pi++; continue } const k = Math.min(1, move / L); o.d += dx * k; o.s -= dz * k; const th = Math.atan2(dx, -dz); o.ho += angDiff(th, o.ho) * Math.min(1, dt * 6); if (k >= 1) o.pi++; move -= L * k }
    if (o.nextG) { const n = o.nextG, [ns, nd] = loc(n, o.d, -o.s); if (ns > n.j0 + 14 && Math.abs(angDiff(o.ho, n.hd)) < .25) { o.g = n; o.s = ns; o.d = nd; o.ho = 0; o.path = null; o.nextG = null; o.thru = false; o.state = 'run'; return } }
    if (o.pi >= o.path.length || Math.hypot(o.d - ego.x, -o.s - ego.z) > 170) { o.on = false; o.m.visible = false } }

  // ---------- התערבות: דוושת הבלם של מי שיושב ליד הנהג, או יד על ההגה
  const HB = cfg.rain ? 7 : 9; // בלימת חירום, חזקה מזו של הנהג. לכן מי שבולם בזמן לא מפעיל אותה
  const laneFree = d => { const G = segs[ego.ci]; return !obs.some(o => o.on && o.g === G && Math.abs(o.d - d) < 2.1 && Math.abs(o.s - ego.s) < o.len / 2 + 4.5) };
  function stepIn(m, id) { if (!m || park.zone) return null; let to = 0, tgt = null, soft = false;
    if (m === 'w') { const G = segs[ego.ci], Ls = lanesAt(G, ego.s + 6); tgt = id === 'us' && Ls.length > 1 ? (ego.d > 2.85 ? 1.45 : 4.3) : id === 'bl' ? 1.45 : nearest(Ls, Math.max(ego.d, .5)); if (!laneFree(tgt)) { m = 'b'; tgt = null } }
    if (id === 'sp') { to = limitAt(segs[ego.ci]) / 3.6; soft = true } if (id === 'cy') to = 3.5;
    ivOff(); st.iv = { m, to, soft, t: 0 }; if (m === 'w') { st.tgt = tgt; st.ref = null; st.opp = false; st.offW = st.off = 0; st.iv.dir = st.hd = tgt > ego.d ? 1 : -1 } else if (st.opp && ego.d > .5) { st.tgt = null; st.ref = null; st.opp = false }
    const el = $(m === 'b' ? 'brake' : !assist ? 'wh' : tgt > ego.d ? 'stR' : 'stL'); el.classList.add('iv'); el.dataset.who = COACH ? 'המורה' : 'הבוחן'; st.iv.el = el; if (cfg.voice) V.stepIn(m); return m }
  function ivOff() { const v = st.iv; if (!v) return; st.iv = null; v.el.classList.remove('iv') }
  function ivEnd(v) { if (v.m === 'w' ? v.t > .8 && st.tgt == null || v.t > 4.5 : v.to ? ego.v <= v.to + .1 : ego.v < .05 && v.t > 1.8) ivOff() }
  // האם גם בלימת חירום ברגע זה בקושי תספיק כדי להגיע לנקודה (dist מטר) במהירות vmax, והבלימה של הנהג עצמו לא תספיק
  function late(dist, brk, vmax = 0) { const v = ego.v, e = v * v - vmax * vmax; return v > vmax + .3 && e / (2 * HB) + .1 * v >= dist && !(brk && e / (2 * BR) <= dist) }
  // לפני כל צעד: מחפש סכנה שהנהג כבר לא יכול למנוע לבד
  function guard(brk) { if (st.iv && st.iv.m === 'b' && !st.iv.to || st.ending || st.done || park.zone || ego.gear < 0 || ego.v < .3) return; const G = segs[ego.ci], v = ego.v, front = ego.s + 2.1;
    const act = (k, sev, txt) => { if (st.flags[k]) stepIn('b', k.slice(0, 2)); else err(k, sev, txt) };
    if (!G.passed && !G.stopped && (G.jt === 'stop' || G.jt === 'light')) { const d = G.line + .5 - front;
      if (d > (G.jt === 'light' ? .5 : -.5) && late(d, brk)) { if (G.jt === 'stop') { act('st' + ego.ci, 'h', 'לא עצרת עצירה מלאה לפני קו העצירה בתמרור עצור'); return }
        if ((st.t + G.ph) % LC >= 12 && (st.t + G.ph) % LC + d / v < LC) { act('rl' + ego.ci, 'x', 'מעבר באור אדום'); return } } }
    const who = (s, back, dAt, wide) => { const d = s - back - ego.s; if (d < -.5) return null; const x = dAt(Math.max(0, d) / v); return wide(x) ? d : null };
    for (const p of peds) if (p.g === G && p.state === 'walk') { const d = who(p.s, 3.9, t => p.d + p.dir * 1.4 * t, x => Math.abs(x) < 5.6 && (p.dir > 0 || x > -1)); if (d != null && late(d, brk)) { act('pd' + p.s, 'x', 'לא נתת זכות קדימה להולך רגל במעבר חצייה'); return } }
    for (const j of jays) if (j.g === G && j.state === 'walk') { const at = t => j.d - 1.3 * t; let d = who(j.s, 4, at, x => x < 5.2 && x > -1.5); if (d != null && late(d, brk, 2.9)) { act('pj' + j.s, 'h', 'לא האטת ליד הולך רגל שירד לכביש'); return }
      d = who(j.s, 3.1, at, x => Math.abs(x - ego.d) < 1.7); if (d != null && late(d, brk)) { act('ph' + j.s, 'x', 'כמעט פגעת בהולך רגל'); return } }
    for (const b of balls) if (b.g === G && b.state === 'roll' && b.s > ego.s) { let d = b.s - 2.5 - ego.s; const ta = b.t + Math.max(0, d) / v; if (!b.judged && ta > 1.3 && ta < 6 && late(d, brk, 6)) { b.judged = 1; act('pb' + b.s, 'h', 'כדור התגלגל לכביש ולא האטת. ילד רץ אחריו'); return }
      d = who(b.s - .6, 3.1, t => Math.max(-2.6, b.kd - 2.6 * Math.max(0, t - Math.max(0, 1.3 - b.t))), x => Math.abs(x - ego.d) < 1.7); if (d != null && late(d, brk)) { act('ph' + b.s, 'x', 'כמעט פגעת בילד שרץ אחרי הכדור'); return } }
    for (const c of scoots) if (c.g === G && c.state === 'go') { const d = who(c.s, 3.1, t => { const t1 = Math.max(0, (c.d - 1.95) / 3.6), rest = c.d > 1.8 ? 1.6 - c.pause : 0; return t <= t1 ? c.d - 3.6 * t : c.d > 1.8 ? 1.95 - 3.6 * Math.max(0, t - t1 - rest) : c.d - 3.6 * t }, x => Math.abs(x - ego.d) < 1.9); if (d != null && late(d, brk)) { act('sc' + c.s, 'x', 'כמעט פגעת ברוכב קורקינט'); return } }
    const o = crash(HB, .1); if (o && !(brk && !crash(BR, 0))) { st.near = o.kind + '@' + (o.s - ego.s).toFixed(1) + ',' + o.d.toFixed(1); act('cr' + ego.ci, 'x', o.kind === 'cyc' ? 'כמעט פגעת ברוכב אופניים' : 'כמעט התנגשת ברכב') } }
  // האם הרכב יפגע במשהו שלפניו גם אם יבלום בעוצמה dec אחרי השהיה. בודק את המסלול הנוכחי של ההגה וגם את המסלול המתוכנן, ורק אם שניהם פוגעים זו סכנה
  function crash(dec, delay) { const G = segs[ego.ci], v0 = ego.v; if (v0 < 1) return null; const reach = v0 * v0 / (2 * dec) + v0 * (delay + .35) + 9, near = [];
    for (const o of obs) { if (!o.on || o.kind === 'amb') continue; const [x, z] = pos(o); if (Math.abs(x - ego.x) + Math.abs(z - ego.z) > reach * 1.5 + 12) continue; if (crosses.includes(o) && !o.egoYields || opps.includes(o) && G.turn !== 'L' || onc.includes(o) && ego.d > .9) continue;
      let vx = o.vx || 0, vz = o.vz || 0; if (!o.path && leads.includes(o)) { const q = vx * o.g.dx + vz * o.g.dz; vx = o.g.dx * q; vz = o.g.dz * q } // רכב שיוצא מתחנה מתיישר בנתיב שלו ולא ממשיך הצידה
      near.push({ o, x, z, vx, vz, h: o.g.hd + o.ho }) }
    if (!near.length) return null; const box_ = G.jt && (ego.s > G.len - 14 || G.inRing), plan = box_ ? (G.path && G.intent ? 'path' : assist && G.jt !== 'rb' && G.jt !== 'bend' ? 'lane' : null) : assist || ego.ci > 0 && ego.s < G.j0 + 16 ? 'lane' : null;
    const run = mode => { let x = ego.x, z = ego.z, h = ego.hd, v = v0, s = ego.s, d = ego.d, pi = 0; const aim = st.opp ? -1.8 : box_ ? (ego.d > 2.85 ? 4.3 : 1.8) : nearest(lanesAt(G, ego.s + 4), Math.max(ego.d, .5)); if (mode === 'path') { let bd = 1e9; G.path.forEach((p, i) => { const q = Math.hypot(p[0] - x, p[1] - z); if (q < bd) { bd = q; pi = i } }) }
      for (let t = 0, D = .07; v > .4 && t < 4; t += D) { const ds = v * D; if (t >= delay) v = Math.max(0, v - dec * D);
        if (mode === 'path') { let left = ds; while (left > 0 && pi < G.path.length - 1) { const p = G.path[pi + 1], L = Math.hypot(p[0] - x, p[1] - z); if (L < .05) { pi++; continue } h = Math.atan2(p[0] - x, -(p[1] - z)); const k = Math.min(1, left / L); x += (p[0] - x) * k; z += (p[1] - z) * k; left -= L * k; if (k >= 1) pi++ } }
        else if (mode === 'lane') { s += ds; const nd = st.ref && !box_ ? refAt(st.ref.u + (s - ego.s) / shiftLen(v0)) : d + clamp(aim - d, -.35 * ds, .35 * ds); h = G.hd + Math.atan2(nd - d, Math.max(ds, .01)); d = nd;[x, z] = W(G, s, d) }
        else { h += ds / 2.6 * Math.tan(ego.steer); x += Math.sin(h) * ds; z -= Math.cos(h) * ds }
        for (const n of near) { const ox = n.x + n.vx * t, oz = n.z + n.vz * t, a = (ox - x) * Math.sin(h) - (oz - z) * Math.cos(h); if (a < .5 || a > 14) continue; const m = Math.abs(angDiff(h, n.h)) < .6 && Math.hypot(n.vx, n.vz) < v0 ? Math.min(1.5, (v0 - Math.hypot(n.vx, n.vz)) * .15) : 0;
          if (obb(x + Math.sin(h) * m / 2, z - Math.cos(h) * m / 2, h, assist ? .82 : .97, 2.1 + m / 2, ox, oz, n.h, n.o.w - .05, n.o.len / 2)) return n.o } } return null };
    const o = run(''); return o && (!plan || run(plan)) ? o : null }

  function step(dt) {
    if (cfg.bot && window.__manual !== 2) bot(dt);
    const kg = keys.ArrowUp || keys.KeyW, kb = keys.ArrowDown || keys.KeyS, kl = keys.ArrowLeft || keys.KeyA, kr = keys.ArrowRight || keys.KeyD;
    let gas = Math.max(inp.gas, kg ? 1 : 0), brk = Math.max(inp.brake, kb ? 1 : 0);
    let sT = (inp.stR || tap.stR > 0 || kr ? 1 : 0) - (inp.stL || tap.stL > 0 || kl ? 1 : 0); tap.stL -= dt; tap.stR -= dt; const real = !assist; let a = 0; if (real) { if (cfg.bot && window.__manual !== 2) human(dt); a = WH.read(dt, sT); if (Math.abs(a) > .25) sT = Math.sign(a) }
    // ההגה המצויר מסתובב מיד עם הלחיצה, גם כשהרכב עומד וגם כשהגלגלים כמעט לא זזים במהירות גבוהה
    st.press = (st.press || 0) + ((st.iv || park.demo ? 0 : sT * turned(st.prs ? st.prs.t : 1) || (segs[ego.ci].intent && !segs[ego.ci].path && ego.v > 1 ? segs[ego.ci].intent * .3 : 0)) - (st.press || 0)) * Math.min(1, dt * (sT ? 12 : 5));
    let pilot = 0; if (PK && park.zone) { const o = pilotNow(dt); if (o) { gas = o.gas; brk = o.brk; sT = o.st; pilot = 1 } else if (park.lead && PK.hold(PCAP)) { gas = 0; brk = 1 } }
    if (st.ending && (ego.v < .05 || st.t - st.ending > 2.5)) { finish(true); return }
    guard(brk); const iv = st.iv; let bf; // הדוושות נלחצות בהדרגה, כדי שנגיעה קצרה תהיה עדינה
    st.pg = gas ? Math.min(1, Math.max(.45, (st.pg || 0) + dt * 1.6)) : 0; st.pb = brk ? Math.min(1, Math.max(.45, (st.pb || 0) + dt * 1.8)) : 0; bf = brk * st.pb * BR; // אחרי התערבות מתחילים מחדש: דוושה או הגה שנשארו לחוצים לא נספרים עד שעוזבים ולוחצים שוב
    if (iv && !(cfg.bot && !window.__manual)) st.lock = { gas: real && iv.m === 'w' ? 0 : 1, st: sT, a: 1, t: 0 }; else if (st.lock) { if (!gas) st.lock.gas = 0; if (sT !== st.lock.st) st.lock.st = 0; if (st.lock.gas) gas = 0; if (real && (Math.abs(a) < .3 || (st.lock.t += dt) > 1)) st.lock.a = st.lock.st = 0; if (st.lock.st) sT = 0; if (real && st.lock.a) a = 0; if (!st.lock.gas && !st.lock.st && !(real && st.lock.a)) st.lock = null }
    if (iv) { iv.t += dt; gas = 0; sT = 0; if (iv.m === 'b') bf = iv.soft ? 4 : HB; else bf = Math.min(bf, 2) }
    const g = segs[ego.ci], inBox = !!g.jt && (ego.s > g.len - g.jw - (g.jt === 'rb' ? 7 : 1) || g.inRing);
    // עם עזר נהיגה, לחיצה על ההגה מעבירה נתיב אחד לאותו צד. בלי עזר, ובחניה, ההגה ידני
    const pSt = PK && park.zone ? PK.cur() : null; if (pSt && (ego.gear < 0 || (sT && ego.s > PS - 16)) && !(park.lead && (pSt.id === 'sig' || pSt.id === 'stop'))) park.man = true;
    const laneMode = (assist || park.lead && !real) && !park.man && ego.gear > 0; if (laneMode) { steerPress(g, sT, inBox, dt); inp.steer = 0 } else inp.steer = sT ? clamp((inp.steer * sT < 0 ? 0 : inp.steer) + sT * dt * (park.man ? 2.2 : 1.4), -1, 1) : 0; if (real && !pilot) inp.steer = park.man || ego.gear < 0 ? clamp(a * 1.25, -1, 1) : 0; st.prevST = sT; let sIn = inp.steer;
    // היגוי אמיתי: בצומת ובכיכר מחשבים איפה ההגה צריך להיות, אבל רק כדי לעדן סיבוב שהנהג כבר עושה ולסמן אותו בשיעור (feel.js)
    const free = real && !park.man && ego.gear > 0 && !(iv && iv.m === 'w'), zone = free && (g.jt === 'rb' ? ego.s > g.len - g.jw - 6 || g.inRing : g.jt && g.turn !== 'S' && ego.s > g.len - 14); if (free) { if (!cfg.bot) { st.tgt = st.ref = null; st.opp = ego.d < -.2 } if (zone && g.jt !== 'rb') g.intent = { L: -1, R: 1 }[g.turn] }
    // תקרת ההגה יורדת עם המהירות, כדי שכוח הצידה לא יעבור את מה שמרגיש כפנייה רגילה
    const v2 = Math.max(1, ego.v * ego.v); let cap = Math.min(.62 / (1 + Math.abs(ego.v) / 6), Math.atan(AY * 2.6 / v2)), tight = false; const crawl = park.zone && ego.s > PS - 14 && Math.abs(ego.v) < 3; if (crawl && park.man) cap = PCAP; // תמרון איטי: רדיוס סיבוב קבוע
    if ((assist || zone || (iv && iv.m === 'w')) && Math.abs(sIn) < .05 && ego.gear > 0 && ego.v > .3 && !park.man) {
      let aim; const nx = segs[ego.ci + 1], armD = t => nx && lanesAt(nx, 14).length > 1 ? (t > 0 ? 4.3 : 1.45) : 1.8;
      if (g.jt === 'rb' && (ego.s > g.len - g.jw - 6 || g.inRing)) { if (g.er == null) g.er = g.rb2 ? (ego.d < 2.85 ? RRI : RRO) : RR; const r = ringRem(g), la = .55 * RR / g.er; cap = Math.max(cap, .45); tight = true; if (r.rem > (g.er === RRI ? .8 : .5) + (real ? ego.v * .2 / g.er : 0)) aim = [g.c[0] + g.er * Math.sin(r.ph - la), g.c[1] - g.er * Math.cos(r.ph - la)]; else aim = W(nx, real ? Math.max(g.jw + 2, loc(nx, ego.x, ego.z)[0] + 5.5) : g.jw + 2, 1.8) }
      else if (g.jt && ego.s > g.len - 14) {
        if (g.jt === 'bend' && g.intent == null) g.intent = { L: -1, R: 1 }[g.turn] || 0; // עקומה בכביש: שמירת הנתיב ממשיכה. בצומת פונים רק אם הנהג סובב את ההגה
        if (g.intent) { if (!g.path) { g.dIn = ego.d > 2.85 ? 4.3 : lanesAt(g, ego.s).length > 1 ? 1.45 : 1.8; g.path = turnPath(g, g.intent, g.dIn, g.trapped ? 1.8 : armD(g.intent)) } aim = pursue(g.path, 4.5); cap = .62; tight = true } else aim = W(g, ego.s + 8, ego.d > 2.85 && !(nx && ego.s > g.len - JW && lanesAt(nx, nx.j0 + 14).length < 2) ? 4.3 : 1.8)
      }
      else { const Ls = lanesAt(g, ego.s + 4); if (st.tgt != null && ((st.ref && st.ref.to === st.tgt && st.ref.u >= 1) || (st.tgt > 0 && !Ls.includes(st.tgt)))) st.tgt = null;
        // מעבר נתיב הוא עקומה רכה שמתארכת עם המהירות, ולא קפיצה של ההגה אל הנתיב השני
        if (st.tgt == null) st.ref = null; else if (!st.ref || st.ref.to !== st.tgt) st.ref = { ...(st.glide && !st.ref ? glide(ego.d, st.tgt) : { from: st.ref ? refAt(st.ref.u) : ego.d, to: st.tgt, u: 0 }), t0: st.t }; st.glide = false;
        const look = Math.max(st.ref && ego.v < 7 ? 5 : 8, ego.v * (st.ref ? .9 : 1.3)) * (st.offT > 2.4 && !st.ref ? .65 : 1); let d; // אחרי נגיעה הרכב מגיב מיד, ואז חוזר למבט רגוע קדימה
        if (st.ref) { const L = iv ? Math.max(8, ego.v * 2.2) : shiftLen(ego.v); st.ref.u += ego.v * dt / L; d = refAt(st.ref.u + look / L) }
        else { const c = st.opp ? -1.8 : nearest(Ls, Math.max(ego.d - (st.off || 0), .5)); d = st.opp ? c : clamp(c + (st.off || 0), Math.min(c, 1), Math.max(c, Math.min(c + 1.2, 4.7))) }
        aim = W(g, ego.s + look, d) }
      const er = angDiff(Math.atan2(aim[0] - ego.x, -(aim[1] - ego.z)), ego.hd), dist = Math.max(3, Math.hypot(aim[0] - ego.x, aim[1] - ego.z)); st.need = Math.atan(5.2 * Math.sin(er) / dist); sIn = clamp(st.need / cap, -1, 1)
    }
    if (free) { const psi = angDiff(ego.hd, g.hd), n = zone ? st.need || 0 : 0, c0 = !zone ? 0 : Math.max(clamp((Math.abs(n) - .03) / .07, 0, 1), Math.abs(psi) > .2 ? 1 : 0); st.c = (st.c || 0) + (c0 - (st.c || 0)) * Math.min(1, dt * 9); const auto = zone && g.auto; cap = .62; tight = true; if (!auto) sIn = steerReal({ a, v: ego.v, need: n, k: 0, psi, c: st.c, quick: ego.ci > 0 && ego.s < g.j0 + 14, calm: !!g.jt && (g.turn !== 'S' || g.jt === 'rb') && ego.s > g.len - g.jw - 14 }) / cap; st.a = auto ? wheelFor(st.need || 0, ego.v) : a } else if (real) { st.c = 0; st.a = iv && iv.m === 'w' ? wheelFor(st.need || 0, ego.v) : pilot ? inp.steer : a }
    { const k = (sIn * cap - ego.steer) * Math.min(1, dt * (cap > .5 ? 8 : 5)), back = ego.steer * k < 0, off = !st.ref && Math.abs(angDiff(ego.hd, g.hd)) > .12, lim = park.man || crawl ? 9 : tight || (assist && (off || inBox)) ? 9 : Math.min(1.4, (back ? 24 : 14) * 2.6 / v2) * dt; ego.steer += clamp(k, -lim, lim) } // ההגה עצמו מסתובב בהדרגה, לאט יותר ככל שנוסעים מהר
    if (crawl) { const s = ego.gear, u = Math.abs(ego.v), mx = s > 0 ? 2.2 : 1.3; ego.v = s * Math.max(0, u + ((gas && u < mx ? 1.1 : 0) - (gas ? 0 : .9) - brk * BR) * dt) }
    else if (ego.gear > 0) ego.v = clamp(ego.v + (gas * st.pg * ease(g, tight) * 2.4 - bf - .3 - .003 * ego.v * ego.v) * dt, 0, g.limit > 50 ? 25 : Math.max(19, ego.v - 2 * dt)); else ego.v = clamp(ego.v - gas * 1.6 * dt + (brk * BR + .3) * dt, -2.8, 0);
    ego.hd += ego.v / 2.6 * Math.tan(ego.steer) * dt;
    const da = angDiff(ego.hd, g.hd); st.al = Math.abs(sIn) < .05 && !st.ref && !(st.offT > 2.4) && !inBox && !park.man && !real ? Math.min(1, (st.al || 0) + dt * 1.5) : 0; if (st.al && Math.abs(da) < .6 && ego.v > 0) ego.hd -= da * (1 - Math.exp(-1.6 * st.al * dt));
    // היד נכנסת מהר ויוצאת לאט יותר. ההגה מסתובב לצד הנתיב וחוזר, יותר ממה שהגלגלים זזים, כדי שיראו את זה
    { const w = iv && iv.m === 'w', u = w && st.ref ? st.ref.u : 1; st.hk = clamp((st.hk || 0) + (w ? dt / .22 : -dt / .4), 0, 1); const to = w && u < 1 ? iv.dir * (u < .5 ? .7 : .35) * Math.sin(2 * Math.PI * u) * st.hk : 0; st.wv = (st.wv || 0) + (to - (st.wv || 0)) * Math.min(1, dt * 12) }
    if (iv) ivEnd(iv);
    const px0 = ego.x, pz0 = ego.z, ph0 = ego.hd - ego.v / 2.6 * Math.tan(ego.steer) * dt; ego.x += Math.sin(ego.hd) * ego.v * dt; ego.z -= Math.cos(ego.hd) * ego.v * dt; if (park.man) { const w = 1.3 * (ego.hd - ph0); ego.x += Math.cos(ego.hd) * w; ego.z += Math.sin(ego.hd) * w } // בחניה הרכב מסתובב סביב הסרן האחורי, ולכן האף נפתח החוצה
    st.dist += Math.abs(ego.v) * dt;
    [ego.s, ego.d] = loc(g, ego.x, ego.z);
    { const p = st.path[st.path.length - 1]; if (Math.hypot(ego.x - p[0], ego.z - p[1]) > 10) st.path.push([ego.x, ego.z]) }
    // מבט: ג'ירו, גרירה או מקלדת
    gyroCheck(); if (glance && performance.now() > glance.until) glance = null;
    const ky = keys.KeyZ ? 43 : keys.KeyC ? -63 : keys.KeyX ? -27 : glance ? glance.y : 0, kp = keys.KeyX ? 20 : glance ? glance.p : 0;
    if (lId == null) { inp.dragYaw *= Math.pow(.15, dt); inp.dragPitch *= Math.pow(.15, dt); if (Math.abs(inp.dragYaw) < .5) inp.dragYaw = 0; if (Math.abs(inp.dragPitch) < .5) inp.dragPitch = 0 }
    const ty = ky || clamp(inp.gyroYaw - inp.dragYaw, -100, 100), tp = ky ? kp : clamp(inp.gyroPitch - inp.dragPitch, -25, 25);
    inp.lookYaw += (ty - inp.lookYaw) * Math.min(1, dt * 10); inp.lookPitch += (tp - inp.lookPitch) * Math.min(1, dt * 10);
    const fwd = new T.Vector3(0, 0, -1).applyEuler(new T.Euler((inp.lookPitch - 2) * DEG, inp.lookYaw * DEG, 0, 'YXZ'));
    for (const m of mirrors) { const d = m.pos.clone().sub(HEAD).normalize(); m.dwell = fwd.angleTo(d) < SEE[m.name] * DEG ? (m.dwell || 0) + dt : 0; const seen = m.dwell > .12; if (seen) m.last = st.t;
      // מסגרת המראה (והכפתור, אם הוא מוצג) נדלקת בצהוב כשהמבט נספר, ומהבהבת כשהמורה מבקש להסתכל בה
      if (seen !== !!m.seen) { m.seen = seen; if (seen && !glance && inp.gyroYaw) buzz(15) } const b = $('mir' + m.name); if (b) b.classList.toggle('on', seen || !!glance && glance.id === b.id);
      m.fr.material.color.setHex(seen || hintEl && hintEl === b && st.t % .8 < .4 ? 0xFFC917 : 0x111111) }
    if (inp.lookYaw > 75) mirrors[0].last = st.t; if (inp.lookYaw < -85) mirrors[1].last = st.t;
    // מעבר בין מקטעים בצומת
    if (g.jt && (ego.s > g.len - g.jw - 2 || g.inRing)) { const n = segs[ego.ci + 1], [s2, d2] = loc(n, ego.x, ego.z);
      if (g.jt === 'rb') { const r = ringRem(g); if (r.r < g.jw - 1.5) g.inRing = 1; if (g.inRing && r.rem < 1.4 && inp.sig === 1) g.exSig = 1; if (g.inRing && Math.abs(ego.v) * 3.6 > 34) err('rv' + ego.ci, 'l', 'מהירות גבוהה מדי בכיכר') }
      if (s2 > n.j0 + .5 && Math.abs(d2) < JW + .5) {
        if (g.jt === 'rb') { if (g.exSig) well('rx'); if (!st.flags['ry' + ego.ci]) well('ry'); if (!g.exSig) err('rx' + ego.ci, 'l', 'לא אותתת ימינה לפני היציאה מהכיכר'); inp.sig = 0 }
        else if (g.turn !== 'S' && g.jt !== 'bend') { if (g.sigSeen) well('ts'); if (g.mirSeen) well('tm'); if (g.turn === 'L' && g.sawOpp && !st.flags['lo' + g.i]) well('lo'); if (!g.sigSeen) err('ts' + ego.ci, 'l', 'לא אותתת לפני הפנייה'); if (!g.mirSeen) err('tm' + ego.ci, 'l', 'לא הסתכלת במראה לפני הפנייה') }
        ego.ci++;[ego.s, ego.d] = [s2, d2]; st.lastLane = 1; st.tgt = null; st.opp = false; st.subN = 0; st.krT = 0; if (g.turn !== 'S') inp.sig = 0;
        for (const o of onc) { o.g = n; o.s = ego.s + rnd(120, 200) + (o === onc[1] ? 120 : 0); o.d = -1.8; if (o.s > n.len - 25) o.s = -999 } }
      else if (g.jt === 'rb') { if (g.inRing && ringRem(g).r > g.jw + 3) { again(g); return } if (real && g.inRing && !(iv && iv.m === 'w') && ringRem(g).r < (g.rb2 ? RRI : RR) - 3.2) err('cb' + ego.ci, 'h', 'ההגה לא היה מסובב מספיק, והרכב עלה על אי הכיכר') }
      else { const offS = ego.s > g.len + JW + .5 && Math.abs(ego.d) < JW, side = ego.s > g.len - JW && ego.s < g.len + JW && Math.abs(ego.d) > JW + 1.5 ? (ego.d > 0 ? 'R' : 'L') : null;
        if (side && side !== g.turn) { const a = g.arms[side]; if (a && a.noentry) { err('ne', 'x', 'נכנסת לרחוב שהכניסה אליו אסורה (תמרור אין כניסה)'); return } again(g); return }
        if (g.turn !== 'S' && offS) { again(g); return } } }
    if (st.pend && st.t >= st.introT) { const s = st.pend; st.pend = null; if ($('instr').textContent === s) say(s) }
    // פס האטה: כל סרן עולה ויורד בנפרד, והמתלים ממשיכים להתנדנד רגע אחרי. מהר יותר = חבטה חזקה יותר
    { const Gb = segs[ego.ci], hAt = q => { let h = 0; for (const f of Gb.feats) if (f.t === 'bump') { const u = Math.abs(q - f.s) / .95; if (u < 1) h = Math.max(h, .13 * Math.cos(u * Math.PI / 2) ** 2) } return h };
      const hf = hAt(ego.s + 1.35), hr = hAt(ego.s - 1.35), kick = 1 + Math.min(.8, Math.abs(ego.v) / 12);
      sus.vy += (((hf + hr) * .36 * kick - sus.y) * 150 - sus.vy * 9) * dt; sus.y += sus.vy * dt; sus.vp += (((hf - hr) / 2.7 * .62 * kick - (iv && iv.m === 'b' && !iv.soft && ego.v > .3 && !calm ? .05 : 0) - sus.p) * 150 - sus.vp * 9) * dt; sus.p += sus.vp * dt;
      for (const f of Gb.feats) if (f.t === 'bump') for (const ax of [1.35, -1.35]) { const k = f.s + ':' + ax, was = sus.hit[k], now = ego.s + ax > f.s; if (was === false && now && ego.v > .5) { if (cfg.voice) V.thump(ego.v / 9); try { navigator.vibrate && navigator.vibrate(ego.v > 7 ? 70 : 35) } catch (e) { } } sus.hit[k] = now } }
    const G = segs[ego.ci], box_ = G.jt && (ego.s > G.len - G.jw - 1 || G.inRing), inStart = ego.ci > 0 && ego.s < G.j0 + 20, front = ego.s + 2.1, kmh = Math.abs(ego.v) * 3.6, lim = limitAt(G);
    // ---- חוקים כלליים: חגורה, איתות, מראות, רוורס, עקיפה בצומת, מהירות לפני צומת
    if (!st.belt && kmh > 2) { st.belt = true; $('belt').hidden = true; err('bt', 'h', 'התחלת לנסוע בלי חגורת בטיחות') }
    if (inp.sig !== st.sig0) { st.sig0 = inp.sig; st.sigT = st.t }
    { const turnSoon = G.jt && G.turn !== 'S' && ego.s > G.len - 95;
      if (inp.sig !== 0 && st.t - st.sigT > 15 && !turnSoon && !box_ && !park.zone && st.mo >= 2 && ego.d > 0 && kmh > 8) err('sn' + ego.ci, 'l', 'שכחת איתות דלוק');
      const lastMir = Math.max(st.mcT || 0, ...mirrors.map(m => m.last || 0)); if (st.mo >= 2 && !park.zone && kmh > 15 && st.t - lastMir > 40) { err('mc' + Math.min(st.mcN = (st.mcN || 0) + 1, 2), 'l', 'נסעת זמן רב בלי מבט במראות'); st.mcT = st.t }
      if (ego.v < -2.6) { if (!st.rfOn) err('rf' + (st.rfN = (st.rfN || 0) + 1), 'l', 'נסיעה לאחור מהירה מדי'); st.rfOn = 1 } else if (ego.v > -1.5) st.rfOn = 0;
      if (G.jt && G.jt !== 'bend' && !box_ && !park.zone && ego.d < -.6 && ego.s > G.len - G.jw - 16 && kmh > 5) err('ox' + ego.ci, 'h', 'עקיפה בצומת או ממש לפניו');
      if ((G.jt === 'yield' || G.jt === 'open') && front > G.line - 9 && front < G.line && kmh > 33) err('ja' + ego.ci, 'l', 'התקרבת לצומת מהר מדי') }
    // ---- תנועה אחרת
    const slow = [...dads, ...leads.filter(o => o.state !== 'wait' || o.kind === 'truck'), ...cycs];
    // רכב חירום: מופיע מאחור עם אורות כחולים וסירנה. מי שמאט ונצמד לימין, הוא עוקף אותו משמאל
    let ambOn = false; for (const a of ambs) { if (a.state === 'off') continue; const gg = a.g;
      if (a.state === 'wait') { if (G === gg && ego.s > a.s0 && ego.d > .3) { a.state = 'go'; a.on = a.m.visible = true; a.s = ego.s - 58; a.v = 14; for (const o of onc) { o.s = -999; o.on = o.m.visible = false } } else continue }
      const same = gg === G && !a.path, gap = same ? ego.s - a.s : -99, give = kmh < 22 && ego.d > .9, behind = gap > -4;
      if (behind) { ambOn = true; if (gap < 22 && gap > 5 && !give) a.w0 += dt; if (a.w0 > 2.2) err('em' + gg.i, 'h', 'לא פינית דרך לרכב חירום') }
      const pass = behind && gap < 26 && (give || a.w0 > 2.2), td = pass ? -1.75 : a.d; a.d += clamp(td - a.d, -3.2 * dt, 3.2 * dt);
      const free = !behind || Math.abs(a.d - ego.d) > 2.3; a.v += clamp((free ? 16 : gap < 9 ? Math.max(0, ego.v - 1) : gap < 16 ? ego.v : 16) - a.v, -8 * dt, 4 * dt);
      const dist = Math.hypot(pos(a)[0] - ego.x, pos(a)[1] - ego.z); if (cfg.voice) V.siren(clamp(1.1 - dist / 110, 0, 1));
      if (a.path) followPath(a, dt); else { a.s += a.v * dt; if (!a.thru && gg.jt && a.s > gg.len - gg.jw - 4 && !leadExit(a)) a.on = false; if (a.thru && gg.turn === 'S' && a.s > gg.len + gg.jw + 1) { a.g = segs[gg.i + 1]; a.s -= gg.len; a.thru = false } }
      if (!a.on || dist > 140 || (same && ego.ci > gg.i)) { a.on = a.m.visible = false; a.state = 'off'; V.siren(0) } }
    st.ambOn = ambOn;
    for (const d of dads) if (d.kind === 'works' && !d.tr && G === d.g && ego.s > d.s - 78 && !dads.some(q => q !== d && q.on && q.g === G && q.s < d.s && q.s > ego.s - 9)) { d.tr = 1; const o = onc[0]; if (ego.d > .3 && !ambOn) { o.g = G; o.s = Math.min(d.s + 68, G.len - 12); o.v = o.v0 = 8.5 } } // תמיד מגיע רכב ממול לקטע הצר
    if (G.jam && G.jam.on) { const J = G.jam, green = ['g', 'gf'].includes(lightState(G)); if (!J.rel && ((green && ego.s > G.len - 28 && kmh < 4) || G.passed)) J.rel = st.t + 5; if (J.rel && st.t > J.rel) { for (const o of J.cars) if (o.state === 'jam' && (!o.back || st.t > J.rel + 1.2)) o.state = 'run'; if (st.t > J.rel + 2.6) J.on = false }
      st.jbT = box_ && kmh < 2 ? (st.jbT || 0) + dt : 0; if (st.jbT > 1.2) err('jb' + ego.ci, 'h', 'נכנסת לצומת בלי מקום לצאת ממנו') }
    for (const o of leads) if (o.state === 'hold') { if (o.ped.state === 'done' || (o.ped.state === 'walk' && o.ped.d < 1.2)) o.state = 'run'; else if (G === o.g && front > o.s + 1.8 && front < o.s + 5 && kmh > 16) err('wp' + ego.ci, 'h', 'עברת רכב שעצר לפני מעבר חצייה בלי להאט') }
    for (const o of onc) { if (o.g !== G) o.g = G; if (ambOn) continue; const gap = o.s - ego.s - 4.2;
      if (ego.d < .3 && gap > 0 && gap < 55 && o.on) { o.v = Math.max(0, o.v - (gap < 25 ? 9 : 4) * dt); if (gap < 16 && o.v < o.v0 * .5 && ego.v > 1) { if (dads.some(q => q.kind === 'works' && q.g === G && Math.abs(q.s - ego.s) < 26)) err('nr' + ego.ci, 'h', 'נכנסת לקטע הצר כשרכב בא ממולך'); else err('oc' + st.ovN, 'h', 'עקיפה שאילצה רכב מהכיוון הנגדי לבלום') } } else o.v = Math.min(o.v0, o.v + 3 * dt);
      o.s -= o.v * dt; if ((o.s < ego.s - 50 || o.s < G.j0 + 2) && !(o.s > -900 && (ego.d < .3 || slow.some(q => q.on && q.g === G && q.s - ego.s > -5 && q.s - ego.s < 60)))) { const ns = ego.s + rnd(150, 260); if (ns < G.len - 25) { o.s = ns; o.v = o.v0 = fast(G) ? rnd(17, 20) : rnd(9, 11) } else o.s = -999 } o.m.visible = o.on = o.s > -900 }
    for (const o of rings) { const er = Math.hypot(ego.x - o.rg.c[0], ego.z - o.rg.c[1]), eph = Math.atan2(ego.x - o.rg.c[0], -(ego.z - o.rg.c[1])), ga = angDiff(o.ph, eph);
      const cf = er < o.rg.jw - .3 && er > 4 && ga > 0 && ga < 1.5; if (o.cv == null) o.cv = o.rv; o.cv = cf ? Math.max(0, o.cv - 6 * dt) : Math.min(o.rv, o.cv + 2 * dt); o.ph -= o.cv / o.rr * dt;
      if (cf && ga < .7 && o.rg === G && ego.v > .5 && Math.abs(angDiff(ringRem(G).ph, G.hd + Math.PI)) < .7 && ringRem(G).r < G.jw + 2) err('ry' + ego.ci, 'h', 'לא נתת זכות קדימה לרכב בתוך הכיכר'); o.s = o.rr * Math.cos(o.ph); o.d = o.rr * Math.sin(o.ph); o.ho = o.ph - Math.PI / 2 }
    for (const c of crosses) { const gg = c.g, u = c.dir * c.d, egoIn = G === gg && ego.s > gg.len - JW + .5, passed = ego.ci > gg.i, ls = gg.jt === 'light' ? lightState(gg) : null;
      const yields = gg.jt === 'stop' || gg.jt === 'yield' || (gg.jt === 'light' && ls !== 'g' && ls !== 'gf') || (gg.jt === 'open' && c.dir < 0); c.egoYields = yields && !gg.okIn; // מי שנכנס בירוק ונתקע באמצע לא נחשב כמי שלא נתן זכות קדימה
      const go = passed || (gg.jt === 'light' ? ls === 'r' : yields), waiting = !go && u <= -JW - 3 && u > -JW - 5;
      const [cx, cz] = pos(c), h = gg.hd + c.ho, ahead = (ego.x - cx) * Math.sin(h) - (ego.z - cz) * Math.cos(h), side = Math.abs((ego.x - cx) * Math.cos(h) + (ego.z - cz) * Math.sin(h));
      const aeb = ahead > 0 && ahead < 8 && side < 2.4; c.aeb = aeb && c.v > 0; c.moving = !waiting && !aeb && !(egoIn && u < -JW && u > -JW - 6); if (c.moving) c.d += c.dir * c.v * dt; if (u > 45) c.d = -c.dir * rnd(40, 60); c.m.visible = c.on = Math.abs(c.d) < 44 && Math.abs(ego.ci - gg.i) < 2 }
    for (const o of opps) { const gg = o.g; if (!o.on) continue; const ls = gg.jt === 'light' ? lightState(gg) : 'g', mayGo = ls === 'g' || ls === 'gf';
      if (o.state === 'wait' && G === gg && ego.s > gg.len - 52) o.state = 'go';
      if (o.state === 'go') { const [cx, cz] = pos(o), h = gg.hd + Math.PI, ahead = (ego.x - cx) * Math.sin(h) - (ego.z - cz) * Math.cos(h), side = Math.abs((ego.x - cx) * Math.cos(h) + (ego.z - cz) * Math.sin(h)); o.aeb = ahead > 0 && ahead < 10 && side < 2.3;
        const hold = !mayGo && o.s > gg.len + JW + 3 && o.s < gg.len + JW + 9; o.v = o.aeb || hold ? Math.max(0, o.v - 12 * dt) : Math.min(9, o.v + 4 * dt); o.s -= o.v * dt;
        if (o.aeb && G === gg && box_ && ego.v > .5 && gg.turn === 'L' && o.s > gg.len - 3) err('lo' + gg.i, 'h', 'לא נתת זכות קדימה לרכב שבא ממול בפנייה שמאלה');
        if (o.s < gg.j0 + 4 || (ego.ci > gg.i && Math.hypot(cx - ego.x, cz - ego.z) > 90)) { o.on = false; o.m.visible = false } } }
    for (const p of peds) { if (p.state === 'wait' && G === p.g && p.s - ego.s < (p.tr ? Math.max(p.tr, ego.v * 3.6) : Math.max(45, ego.v * 4)) && p.s > ego.s + 6) p.state = 'walk'; if (p.state === 'walk') { p.d += p.dir * 1.4 * dt; if (p.dir * p.d > 6.5) { p.state = 'done'; if (G === p.g && ego.s < p.s + 2 && !st.flags['pd' + p.s]) well('pd') } } }
    for (const o of leads) { if (!o.on) continue; const gg = o.g;
      if (o.path) { const [x, z] = pos(o), h = o.g.hd + o.ho, dx = ego.x - x, dz = ego.z - z, ah = dx * Math.sin(h) - dz * Math.cos(h), sd = Math.abs(dx * Math.cos(h) + dz * Math.sin(h)); // רכב שפונה בצומת עוצר לפניך ולא נכנס בך
        const block = ah > 0 && ah < o.len / 2 + 7 && sd < 2.3; o.v = block ? Math.max(0, o.v - 9 * dt) : Math.min(o.vmax, o.v + 1.5 * dt); if (o.v > 0) followPath(o, dt); continue }
      const gap = gg === G ? o.s - ego.s : 999, lane = () => o.d0 && lanesAt(gg, o.s + 12).includes(o.d0) ? o.d0 : (gg.wide || gg.pk != null ? lanesAt(gg, o.s + 12) : [1.8]).slice(-1)[0];   // רכב איטי נצמד לימין
      if (o.state === 'wait') { if (o.kind === 'truck') { if (gap < (fast(gg) ? 120 : 70) && gap > -20) o.state = 'run' } else if (gap < Math.max(o.kind === 'bus' ? 45 : 40, ego.v * (o.kind === 'bus' ? 4.5 : 4.2)) && gap > (o.kind === 'bus' ? 22 : 26)) { o.state = 'sig'; o.tm = 0 } }
      else if (o.state === 'sig') { o.tm += dt; o.hz.forEach(h => h.visible = st.t % .5 < .25); const safe = gap > 14 + ego.v * 1.3 || gap < -(o.len / 2 + 4) || gg !== G; // יוצא רק כשיש רווח. אם עקפת אוטובוס שמאותת, זו טעות
        if (o.tm > 1.7 && !safe && o.kind === 'bus' && gap < 6 && gap > -6 && ego.v > 2.5 && Math.abs(ego.d - nearest(lanesAt(gg, o.s), 4.3)) < 1.3) err('bs' + gg.i, 'h', 'לא אפשרת לאוטובוס לצאת מהתחנה'); if (o.tm > 1.7 && safe) o.state = 'out' }
      if (o.state === 'out' || o.state === 'run') { const nxg = gg.turn === 'S' ? segs[gg.i + 1] : null, td0 = o.thru && o.s > gg.len + JW ? (nxg ? lanesAt(nxg, nxg.j0 + 14).slice(-1)[0] : 1.8) : lane(), merging0 = o.state === 'out' && o.d > td0 + .5;
        // רכב עומד בדרך: המשאית או האוטובוס עוקפים אותו משמאל, אלא אם אתה כבר שם
        const dd = merging0 ? null : dads.find(q => q.on && q.g === gg && q.s - o.s > -(o.len / 2 + 7) && q.s - o.s < 26 && Math.abs(q.d - td0) < 2.4), egoLeft = dd && gg === G && ego.d < o.d - 1 && ego.s > o.s - 18 && ego.s < o.s + o.len / 2 + 8, td = dd && !egoLeft ? dd.d - 3.05 : td0, merging = o.state === 'out' && o.d > td + .5; if (o.hz) o.hz.forEach(h => h.visible = merging && st.t % .5 < .25);
        if (merging && o.kind === 'bus' && gg === G && ego.s > o.s - 7 && ego.s < o.s + 8 && ego.v > 2.5 && Math.abs(ego.d - td) < 1.3) err('bs' + gg.i, 'h', 'לא אפשרת לאוטובוס לצאת מהתחנה');
        const blockEgo = gg === G && Math.abs(ego.d - o.d) < 2.6 && ego.s - o.s > 0 && ego.s - o.s < o.len / 2 + 7 + o.v, red = !o.thru && gg.jt === 'light' && !['g', 'gf'].includes(lightState(gg)) && o.s > gg.line - o.len / 2 - 9 && o.s < gg.line - o.len / 2;
        const jam = (dd && egoLeft && dd.s - o.s < o.len / 2 + 9 && o.d > dd.d - 2.4) || leads.some(q => q !== o && q.on && !q.path && q.g === gg && q.state !== 'wait' && q.state !== 'sig' && q.s > o.s && q.s - o.s < (q.len + o.len) / 2 + 6 && Math.abs(q.d - o.d) < 2.2);
        o.v = blockEgo || red || jam ? Math.max(0, o.v - 7 * dt) : Math.min(fast(gg) && o.s > gg.len - 130 ? Math.max(11, o.v - 3 * dt) : fast(gg) ? Math.max(o.vmax, o.kind === 'bus' ? 12 : 15) : Math.min(o.vmax, 11), o.v + (fast(gg) ? 2.6 : 1.6) * dt); o.s += o.v * dt; if (td !== o.d && !(gg === G && Math.abs(ego.s - o.s) < o.len / 2 + 5 && ego.d > td - 2.6 && o.d - td > .4)) o.d += clamp(td - o.d, -dt * (dd ? 1.7 : 1.1), dt * (dd ? 1.7 : 1.1));
        const beside = !o.thru && gg.jt === 'rb' && gg === G && Math.abs(ego.d - o.d) > 1.8 && ego.s > o.s - 16 && o.s > gg.len - gg.jw - o.len / 2 - 3 && (o.hw = (o.hw || 0) + dt) < 9; if (beside) { o.s -= o.v * dt; o.v = 0 } // לא נכנס לכיכר כשאתה לצידו
        if (!beside && !o.thru && o.s > gg.len - gg.jw - o.len / 2 - 1 && !leadExit(o)) { o.on = false; o.m.visible = false }
        if (o.thru && gg.turn === 'S' && o.s > gg.len + gg.jw + 1) { o.g = segs[gg.i + 1]; o.s -= gg.len; o.thru = false }
        if (o.thru && (o.s > gg.len + 150 || (ego.ci > gg.i && Math.hypot(pos(o)[0] - ego.x, pos(o)[1] - ego.z) > 150))) { o.on = false; o.m.visible = false } } }
    for (const c of cycs) { if (c.state === 'wait' && G === c.g && c.s - ego.s < 75) c.state = 'ride'; if (c.state === 'ride') { c.v = 4; c.s += c.v * dt; if (c.s > c.g.len - 55) { c.d += dt * 1.6; if (c.d > 6.6) { c.state = 'done'; c.v = 0; c.on = false } } } }
    for (const sc of scoots) { if (sc.state === 'wait' && G === sc.g && sc.s - ego.s < Math.max(12, ego.v * 3.6) && sc.s > ego.s) sc.state = 'go'; if (sc.state === 'go') { if (sc.d < 2.1 && sc.d > 1.8 && sc.pause < 1.6) sc.pause += dt; else sc.d -= 3.6 * dt; if (sc.d < -7) sc.state = 'done' } }
    for (const j of jays) { if (j.state === 'wait' && G === j.g && j.s - ego.s < Math.max(34, ego.v * 4.4) && j.s > ego.s + 8) j.state = 'walk'; if (j.state === 'walk') { j.d -= 1.3 * dt; if (j.d < -6.4) j.state = 'done' } }
    for (const b of balls) { if (b.state === 'wait' && G === b.g && b.s - ego.s < Math.max(36, ego.v * 4.2) && b.s > ego.s + 10) { b.state = 'roll'; b.t = 0 }
      if (b.state !== 'wait') { b.t += dt; b.d = Math.max(-3.2, b.d - 5 * dt * Math.max(.15, 1 - b.t / 2.4)); if (b.t > 1.3 && b.kd > -2.6) b.kd -= 2.6 * dt; if (b.t > 1.3 && !b.judged && ego.s > b.s - 2 && G === b.g) { b.judged = 1; if (kmh > 22 && b.t < 6) err('pb' + b.s, 'h', 'כדור התגלגל לכביש ולא האטת. ילד רץ אחריו') } } }
    for (const d of dads) d.hz.forEach(h => h.visible = st.t % .6 < .3);
    // ---- החוקים
    if (kmh > lim + 5) { st.overSp += dt; if (st.overSp > 2) err('sp' + ego.ci + Math.round(ego.s / 100), kmh > lim + 12 ? 'h' : 'l', `מהירות ${Math.round(kmh)} באזור ${lim}`, 'מהירות גבוהה מדי') } else st.overSp = 0;
    const lane = ego.d > 0 ? 1 : -1, zk = ego.ci + '_' + Math.round(ego.s / 40);
    let passing = slow.some(o => o.on && o.g === G && Math.abs(ego.s - o.s) < 45); if (passing) st.passT = st.t; else if (st.t - (st.passT || -99) < 8) passing = true;
    if (st.mo < 2) { if (ego.v > .2 && !st.mo) { st.mo = 1; if (COACH && !assist && cfg.hints !== false) flash('עכשיו מסובבים קצת את ההגה שמאלה, ומיישרים כשמגיעים לנתיב', '#23A55A') } if (inp.sig === -1) st.moSig = 1; if (checked('L', 6)) st.moMir = 1;
      if (ego.d < 3.5) { st.mo = 2; if (!st.moSig) err('mo', 'l', 'יצאת מהחניה בלי איתות שמאלה'); if (!st.moMir) err('mm', 'l', 'יצאת מהחניה בלי מבט במראה השמאלית'); if (inp.sig === -1) st.sigOffAt = st.t + 1.2 } }
    if (st.sigOffAt && st.t > st.sigOffAt) { if (inp.sig === -1) inp.sig = 0; st.sigOffAt = 0 }
    if (!box_ && !inStart && ego.v > 0) {
      if (lane !== st.lastLane) {
        if (inp.sig === (lane < 0 ? -1 : 1)) well('sl'); if (checked(lane < 0 ? 'L' : 'R', 6) || checked('C', 6)) well('ml'); if (lane < 0) { st.ovN = (st.ovN || 0) + 1; if (inp.sig !== -1) err('sl' + zk, 'l', 'מעבר נתיב בלי איתות'); else if (st.t - st.sigT < .7) err('sq' + zk, 'l', 'אותתת ומיד סטית. מאותתים לפני, לא תוך כדי'); if (!checked('L') && !checked('C')) err('ml' + zk, 'l', 'מעבר נתיב בלי מבט במראות');
          if (solid(G, ego.s)) err('so' + zk, 'h', 'חציית קו הפרדה רצוף'); if (nearCw(G, ego.s, 6)) err('oj' + zk, 'h', 'עקיפה במעבר חצייה') }
        else { if (inp.sig !== 1) err('sr' + zk, 'l', 'חזרה לנתיב בלי איתות'); if (!checked('C', 6) && !checked('R', 6)) err('mr' + zk, 'l', 'חזרה לנתיב בלי מבט במראה') }
        st.lastLane = lane }
      const Ls = lanesAt(G, ego.s); if (lane > 0 && Ls.length === 2) { const si = ego.d > 2.85 ? 1 : 0;
        if (st.subN === 2 && si !== st.sub) { const zz = zk + 's' + si; if (inp.sig === (si ? 1 : -1)) well('sl'); if (checked(si ? 'R' : 'L') || checked('C')) well('ml'); if (si === 0) { if (inp.sig !== -1) err('ul' + zz, 'l', 'מעבר נתיב שמאלה בלי איתות'); else if (st.t - st.sigT < .7) err('sq' + zz, 'l', 'אותתת ומיד סטית. מאותתים לפני, לא תוך כדי'); if (!checked('L') && !checked('C')) err('um' + zz, 'l', 'מעבר נתיב בלי מבט במראה') }
          else { if (inp.sig !== 1) err('ur' + zz, 'l', 'מעבר נתיב ימינה בלי איתות'); else if (st.t - st.sigT < .7) err('sq' + zz, 'l', 'אותתת ומיד סטית. מאותתים לפני, לא תוך כדי'); if (!checked('R') && !checked('C')) err('um' + zz, 'l', 'מעבר נתיב בלי מבט במראה') }
          if (G.pk != null && ego.s > G.sol && front < G.line + 1) err('us' + zz, 'h', 'חציית קו רצוף בין נתיבים') }
        st.sub = si; st.subN = 2 } else st.subN = 0;
      st.blT = G.bl && ego.d > 2.85 && ego.s > G.bl[0] + 9 && ego.s < G.bl[1] - 3 ? (st.blT || 0) + dt : 0; if (st.blT > 1) err('bl' + ego.ci, 'h', 'נסיעה בנתיב תחבורה ציבורית');
      if (G.mg && ego.s > G.mg + 2 && ego.s < G.mg + 25 && ego.d > 3.4) err('mg' + ego.ci, 'h', 'לא השתלבת בנתיב השמאלי לפני שהנתיב הסתיים');
      if (lane > 0 && Ls.length === 2 && ego.d < 2.85) { const need = (G.pk != null && ego.s > G.len - 95 && G.mv[0].includes(G.turn)) || (G.jt && G.turn === 'L' && ego.s > G.len - 95) || (G.mg && ego.s > G.mg - 55) || (G.bl && ego.s < G.bl[1] + 25) || slow.some(o => o.on && o.g === G && o.d > 3 && o.s - ego.s > -14 && o.s - ego.s < 70) || G.feats.some(f => f.t === 'bus' && f.s - ego.s > -10 && f.s - ego.s < 60) || ego.s < G.j0 + 18;
        st.krT = need ? 0 : (st.krT || 0) + dt; if (st.krT > 9) err('kr' + ego.ci, 'l', 'נסיעה בנתיב השמאלי בלי סיבה') } else st.krT = 0;
      { const tr = slow.filter(o => o.on && o.v > 0 && o.g === G && Math.abs(o.d - ego.d) < 1.5 && o.s > ego.s).sort((a, b) => a.s - b.s)[0]; const gap = tr ? tr.s - ego.s - tr.len / 2 - 2.1 : 99; st.fdT = tr && ego.v > 3 && gap < Math.max(2.5, ego.v * (cfg.rain ? .9 : .7)) ? (st.fdT || 0) + dt : 0; if (st.fdT > 2.5) err('fd' + ego.ci, 'l', 'לא שמרת מרחק מהרכב שלפניך'); st.lead = tr && gap < 40 }
      for (const f of G.feats) if (f.t === 'bump' && Math.abs(ego.s - f.s) < 1.2 && kmh > 32) err('bp' + ego.ci, 'l', 'מהירות גבוהה מדי על פס האטה');
      for (const c of cycs) if (c.state === 'ride' && c.g === G && Math.abs(ego.s - c.s) < 2.6 && ego.v > c.v + 1 && Math.abs(ego.d - c.d) - 1.27 < 1.5) err('cy' + ego.ci, 'h', 'עקפת רוכב אופניים בלי לשמור מרחק צד');
      if (lane < 0) { st.inLeftT += dt; if (st.inLeftT > 6 && !passing) err('lf' + (st.ovN || 0) + '_' + ego.ci, 'l', 'נסיעה ממושכת בנתיב הנגדי') } else st.inLeftT = 0;
      if (Math.abs(ego.d) > 5.6 && !lot(G, ego.s, 1) && !busBay(G, ego.s, ego.d > 0 ? 1 : -1)) err('cb' + zk, 'h', 'עלייה על שפת המדרכה') }
    else { st.lastLane = lane; st.subN = 0 }
    // קצב נסיעה: איטי מדי בלי סיבה
    { const reason = st.t < 10 || park.zone || box_ || st.lead || st.ambOn || lane < 0 || (G.jt && ego.s > G.len - 75) || ego.s < G.j0 + 28 || (G === PG && ego.s > END_S - 60) || G.feats.some(f => f.s - ego.s > -8 && f.s - ego.s < 50 && !(f.t === 'bus' && !f.bus)) || G.mg && Math.abs(ego.s - G.mg) < 40;
      st.slowT = !reason && kmh < lim * .42 ? st.slowT + dt : 0; if (st.slowT > 12) { err('sw' + (st.swN = (st.swN || 0) + 1), 'l', 'נסיעה איטית מדי בלי סיבה'); st.slowT = 0 } }
    if (G.jt) {
      const ls = G.jt === 'light' ? lightState(G) : null;
      if (front > G.line - 9 && front < G.line + .6 && kmh < 1) G.stopped = true;
      if (G.jt !== 'rb' && G.turn !== 'S' && ego.s > G.len - 70 && ego.s < G.len - JW) { if (inp.sig === (G.turn === 'L' ? -1 : 1)) G.sigSeen = 1; if (checked(G.turn, .5) || checked('C', .5)) G.mirSeen = 1 }
      if (front > G.line && !G.passed && (!G.ls0 || kmh < 1)) G.ls0 = ls; // הצבע ברגע שהרכב חצה את הקו הוא שקובע
      if (!G.passed && front > G.line + 1) { G.passed = true; G.okIn = ls === 'g' || ls === 'gf' || ls === 'y'; if (G.jt === 'stop' && G.stopped) well('st'); if (G.jt === 'light' && G.stopped && G.okIn) well('rl'); if (G.mv && G.mv[ego.d > 2.85 ? 1 : 0].includes(G.turn)) well('wl'); G.sawOpp = opps.some(o => o.g === G && o.on && o.state === 'go');
        if (G.jt === 'stop' && !G.stopped) err('st' + ego.ci, 'h', 'לא עצרת עצירה מלאה לפני קו העצירה בתמרור עצור');
        if (G.jt === 'light' && (G.ls0 === 'r' || G.ls0 === 'ry')) err('rl' + ego.ci, 'x', 'מעבר באור אדום');
        if (G.jt === 'light' && ls === 'y') { const tY = ((st.t + G.ph) % LC) - 9.5; if (tY * ego.v > ego.v * 1 + ego.v * ego.v / (BR * 1.55) + 5) err('yl' + ego.ci, 'l', 'נכנסת לצומת בצהוב כשאפשר היה לעצור') }
        if (G.mv && !G.mv[ego.d > 2.85 ? 1 : 0].includes(G.turn)) err('wl' + ego.ci, 'h', 'נסיעה בנתיב שלא מתאים לכיוון שלך (לפי החצים)') }
      // היסוס: עומדים מול צומת פנוי כשמותר לנסוע
      { const c = crosses.find(c => c.g === G), threat = st.ambOn || (G.jam && G.jam.on) || c && c.on && c.egoYields && c.dir * c.d > -40 && c.dir * c.d < 8, ring = G.jt === 'rb' && rings.some(o => o.rg === G), may = !G.passed && (G.jt === 'light' ? (ls === 'g' || ls === 'gf') : G.jt === 'stop' ? G.stopped : G.jt !== 'bend'), opp = opps.some(o => o.g === G && o.on && o.state === 'go');
        st.hesT = may && !threat && !ring && !opp && !st.lead && kmh < 1 && front > G.line - 14 && ![...peds, ...jays].some(p => p.g === G && p.state === 'walk') ? st.hesT + dt : 0; if (st.hesT > (G.jt === 'stop' ? 9 : 7)) err('hs' + ego.ci, 'l', 'היסוס: עמדת מול צומת פנוי') }
      if (box_ && ego.v > .5) { const c = crosses.find(c => c.g === G);
        if (c && c.aeb && c.dir * c.d < 2 && c.dir * c.d > -16 && c.egoYields) err('yd' + ego.ci, 'h', G.jt === 'open' ? 'צומת בלי תמרורים: לא נתת זכות קדימה לרכב שבא מימין' : 'לא נתת זכות קדימה בצומת');
        if (G.turn !== 'S' && kmh > 30) err('tv' + ego.ci, 'l', 'מהירות גבוהה מדי בפנייה') } }
    for (const p of peds) if (p.g === G && p.state === 'walk') { const on = Math.abs(p.d) < 5.6 && (p.dir > 0 || p.d > -1); if (on && ego.s > p.s - 3.9 && ego.s < p.s + 2 && ego.v > .3) err('pd' + p.s, 'x', 'לא נתת זכות קדימה להולך רגל במעבר חצייה') }
    for (const j of jays) if (j.g === G && j.state === 'walk' && j.d < 5.2 && j.d > -1.5 && ego.s > j.s - 4 && ego.s < j.s + 2 && ego.v > 3) err('pj' + j.s, 'h', 'לא האטת ליד הולך רגל שירד לכביש');
    { const cw = G.feats.find(f => f.t === 'cw' && Math.abs(ego.s - f.s) < 3.2); st.stillT = cw && kmh < .5 && !park.zone ? st.stillT + dt : 0; if (st.stillT > 2.5) err('pw' + ego.ci, 'l', 'עצרת על מעבר חצייה') }
    // התנגשויות
    for (const o of obs) if (o.on) { const [x, z] = pos(o), k = o.px != null && Math.hypot(x - o.px, z - o.pz) < 30 * dt ? 1 / dt : 0; o.vx = (x - o.px) * k || 0; o.vz = (z - o.pz) * k || 0; o.px = x; o.pz = z }
    for (const o of obs) { if (!o.on) continue; const [px, pz] = pos(o); if (Math.abs(px - ego.x) + Math.abs(pz - ego.z) > 16) continue;
      if (obb(ego.x, ego.z, ego.hd, .92, 2.12, px, pz, o.g.hd + o.ho, o.w, o.len / 2)) { if (park.zone && o.kind === 'parked' && Math.abs(ego.v) < 2.2) { ego.x = px0; ego.z = pz0; ego.hd = ph0; ego.v = 0; err('pc', 'h', 'נגעת ברכב חונה בזמן החניה'); flash('נגעת ברכב חונה. תקן בזהירות', '#E8452C') } else if (Math.abs(ego.v) < .3 && o.v > .5 && o.path) { o.v = 0; o.on = false; o.m.visible = false } // עמדת במקום ורכב אחר נגע בך: זו לא טעות שלך
        else { st.hit = o.kind + '@' + Math.round(o.s) + ',' + o.d.toFixed(1); err('cr', 'x', o.kind === 'cyc' ? 'פגיעה ברוכב אופניים' : 'התנגשות ברכב', '', true); ego.v = 0 } } }
    for (const sc of scoots) if (sc.state === 'go') { const [x, z] = pos(sc); if (Math.hypot(x - ego.x, z - ego.z) < 1.8) err('sc', 'x', 'פגיעה ברוכב קורקינט', '', true) }
    for (const p of [...peds, ...jays]) if (p.state === 'walk') { const [x, z] = pos(p); if (Math.hypot(x - ego.x, z - ego.z) < 1.6) err('ph', 'x', 'פגיעה בהולך רגל', '', true) }
    for (const b of balls) if (b.state === 'roll' && b.t > 1.3) { const [x, z] = W(b.g, b.s, b.kd); if (Math.hypot(x - ego.x, z - ego.z) < 1.5) err('ph', 'x', 'פגיעה בילד שרץ אחרי הכדור', '', true) }
    if (st.done) return;
    // ---- הבוחן: הוראות. בטסט הבוחן אומר רק לאן לפנות. בשיעור המורה גם מסביר
    if (!PARK && G === PG && ego.s > END_S) { st.lessonDone = true; finish(); return }
    if (G === PG && ego.s > PS - 40) { if (!park.zone) { park.zone = true; if (park.lead && cfg.demo) demoStart() }
      PK.update(dt, park.lead);
      if (!park.sig && ego.d > 3.4 && ego.s > PS - 20) { park.sig = true; if (inp.sig !== 1) err('ps', 'l', 'לא אותתת ימינה לפני החניה') }
      if (ego.v < -.3 && !park.revChk) { park.revChk = true; if (!checked('C', 4) && !checked('R', 4) && !checked('L', 4)) err('pr' + park.gears, 'l', 'רוורס בלי הסתכלות לאחור') }
      if (park.gears > 8) err('pg', 'l', 'יותר מדי תיקונים בחניה');
      if (ego.s > G.len - 25) { err('np', 'h', 'לא ביצעת את החניה'); finish(); return }
if (!HINT) { instr(PT === 'par' ? SAYT.parkPar : SAYT.parkPerp); return }
      if (park.demo && park.demo.t < 5) instr(SAYC.pk.demo); else instr(PK.text()); return }
    if (st.mo < 2) { instr(!st.belt ? SAYT.belt : HINT ? SAYC.moveOut : SAYT.go); return }
    if (HINT && st.t < 4) { instr(SAYC.careful); return }
    if (HINT && lane < 0 && !passing && !box_) { instr(SAYC.backRight); return }
    const exists = k => G.arms && G.arms[k], idle = () => instr(SAYT.straight, !HINT);
    if (G.jt === 'rb' && (ego.s > G.len - 90 || G.inRing)) { const ex = SAYT.exit[['R', 'S', 'L'].filter(exists).indexOf(G.turn)], inL = G.mv && G.mv[0].includes(G.turn), inR = G.mv && G.mv[1].includes(G.turn);
      instr(!HINT ? ex : G.inRing && ringRem(G).rem < 1.4 ? SAYC.exitNow : ex + '. ' + (G.rb2 ? SAYC.rb2[inL && !inR ? 'L' : inR && !inL ? 'R' : 'S'] : SAYC.rbYield)); return }
    if (HINT && st.ambOn) { instr(SAYC.amb); return }
    if (HINT && fast(G) && ego.s > G.len - DROP - 75 && ego.s < G.len - 95 && kmh > 54) { instr(SAYC.slow); return }
    if (HINT && fast(G) && ego.s > G.j0 + 6 && ego.s < G.j0 + 70) { instr(SAYC.fast); return }
    if (HINT && G.edge.zone && !(segs[ego.ci - 1] && segs[ego.ci - 1].edge.zone) && ego.s < G.j0 + 40) { instr(SAYC.zone); return }
    if (HINT && G.jam && G.jam.on && ego.s > G.len - 45) { instr(SAYC.jam); return }
    if (HINT && G.bl && ego.s > G.j0 + 4 && ego.s < G.bl[1] - 5) { instr(SAYC.busl); return }
    if (HINT && G.mg && ego.s > G.mg - 50 && ego.s < G.mg + 3 && ego.d > 2.85) { instr(SAYC.merge); return }
    if (HINT && G.jt === 'bend' && ego.s > G.len - 80) { instr(SAYC.bend[G.turn]); return }
    if (st.krT > 3 && HINT) { instr(SAYC.backRight); return }
    if (G.trap && ego.s > G.j0 + 12) { instr(SAYT.first[G.trap]); return }
    if (G.jt && G.jt !== 'bend' && ego.s > G.len - 80) { const prev = segs[ego.ci - 1], cont = prev && prev.trap === G.turn; let s = cont ? SAYT.first[G.turn] : SAYT.turn[G.turn];
      if (!HINT) { if (G.turn === 'S') idle(); else instr(s); return }
      s += G.jt === 'stop' ? '. ' + SAYC.stop : G.jt === 'yield' ? '. ' + SAYC.yield : G.jt === 'open' ? '. ' + SAYC.open : G.turn !== 'S' ? '. ' + SAYC.sigMir : ''; if (G.mv) s += '. ' + SAYC.arrows;
      if (G.turn !== 'S' && (assist ? ego.s > G.len - 32 && !G.intent : ego.s > G.len - 17 && Math.abs(st.a || 0) < .2)) s = SAYC.now[G.turn]; instr(s); return }
    if (HINT && G.noov && ego.s < G.j0 + 40) { instr(SAYC.noov); return }
    if (G === PG && PARK && ego.s > PS - 90) { instr(PT === 'par' ? SAYT.parkSoonPar : SAYT.parkSoonPerp); return }
    const nx = HINT && G.feats.find(f => f.s > ego.s - 4 && f.s < ego.s + 60 && SAYC.feat[f.t]);
    if (nx) instr(SAYC.feat[nx.t]); else idle();
  }
  // לא פנו איפה שהתבקשו: זו לא טעות (הנחיות משרד התחבורה לבוחנים, 2016, כלל 17). חוזרים אל לפני הצומת ומנסים שוב, ובפעם השלישית מי שיושב ליד מסובב
  function again(g) { const two = lanesAt(g, g.len - 50).length > 1, d = two ? (g.turn === 'L' ? 1.45 : 4.3) : 1.8, s = Math.max(g.j0 + 6, g.len - 52), [x, z] = W(g, s, d); g.miss = (g.miss || 0) + 1; if (g.miss > 2) g.auto = 1; Object.assign(ego, { x, z, hd: g.hd, v: 0, steer: 0, s, d }); Object.assign(g, { path: null, intent: null, inRing: 0, er: null, passed: false, stopped: false, trapped: false }); st.tgt = st.ref = null; st.opp = false; st.c = 0; WH.center(); inp.sig = 0;
    for (const o of obs) if (o.on && o.kind !== 'dad') { const [ox, oz] = pos(o); if (Math.hypot(ox - x, oz - z) < 13 && !o.path) { o.s -= 26 * (o.g === g && o.s > s ? -1 : 1) } } const f = $('fadeB'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    flash(g.auto ? 'חוזרים לפני הצומת. הפעם ' + (COACH ? 'המורה' : 'הבוחן') + ' יסובב את ההגה, רק גז ובלם' : 'לא נורא, זו לא טעות. חוזרים לפני הצומת. מאטים ומסובבים את ההגה ' + { L: 'שמאלה', R: 'ימינה', S: 'לפי הכיכר' }[g.turn], '#23A55A') }
  // בקשת פנייה: הנהג סובב את ההגה לפני הצומת. בלי זה הרכב ממשיך ישר
  function turnReq(g, dir) { const k = dir < 0 ? 'L' : 'R'; if (g.path || ego.s > g.len - g.jw + 2.5) return; if (!g.arms[k]) { flash('אין פנייה ' + (dir < 0 ? 'שמאלה' : 'ימינה') + ' בצומת הזה'); return }
    g.intent = dir; g.trapped = k !== g.turn; flash(dir < 0 ? 'פונים שמאלה' : 'פונים ימינה', '#23A55A') }
  const refAt = u => curveAt(st.ref, u);
  // ההגה עם עזר נהיגה: הרכב נוטה הצידה כל עוד לוחצים, ומתיישר כשעוזבים. נתיב מוחלף כשמחזיקים עד הקו (feel.js). לפני צומת כל לחיצה היא פנייה
  function steerPress(g, sT, inBox, dt) {
    if (st.offT > 0 && (st.offT -= dt) <= 0) st.offW = 0; st.off = settle(st.off || 0, st.offW || 0, dt);
    if (!sT) { const p = st.prs; st.prs = null; if (p && !p.used && p.nudge && COACH && !st.offTip) { st.offTip = 1; flash('ההגה מתיישר כשעוזבים. כדי לעבור נתיב מאותתים ומחזיקים', '#23A55A') } return }
    if (!st.prs || st.prs.dir !== sT) st.prs = { dir: sT, t: 0, used: false, nudge: !inBox, o0: st.off * sT > 0 ? st.off : 0 }; const p = st.prs; p.t += dt; if (p.used) return;
    const J = g.jt && g.jt !== 'rb' && g.jt !== 'bend', two = lanesAt(g, ego.s + 6).length > 1, edge = !two || (sT > 0 ? ego.d > 2.85 : ego.d < 2.85), blocked = [...dads, ...leads, ...cycs].some(o => o.on && o.g === g && o.s > ego.s && o.s - ego.s < 60 && Math.abs(o.d - ego.d) < 2);
    // מרגע שנאמרה ההוראה, לחיצה לצד הפנייה נקלטת כבר עכשיו והרכב יפנה כשיגיע לצומת. אם צריך קודם לעבור נתיב או לעקוף, אותה לחיצה עושה גם את זה
    const early = J && ego.s > g.len - 82 && g.turn === (sT < 0 ? 'L' : 'R') && !(sT < 0 && edge && dads.some(o => o.on && o.g === g && o.s > ego.s && o.s - ego.s < 60));
    if (J && (ego.s > g.len - 32 || early)) { p.used = true; p.t = 1; st.offW = 0; if (!edge && ego.s < g.len - 40) laneShift(sT); turnReq(g, sT); return }
    if (g.intent && J && sT !== g.intent) { g.intent = null; g.trapped = false } // לחיצה לצד השני מבטלת
    // לנתיב הנגדי עוברים רק בכוונה: כשיש את מי לעקוף, כשמאותתים שמאלה, או בלחיצה ארוכה
    if (inBox) return; const out = sT > 0 && edge, opp = sT < 0 && edge && !blocked && inp.sig !== -1; st.offT = 3.5; st.offW = p.o0 + sT * lean(p.t); if (out || opp) st.offW = clamp(st.offW, -.5, .5);
    if (!out && (opp ? p.t > OPP_HOLD : st.offW * sT >= reach(inp.sig === sT))) { p.used = true; st.offW = 0; st.glide = !st.ref; laneShift(sT) } }
  // עם עזר נהיגה, גז לחוץ שומר על המהירות המותרת ולא ממשיך להאיץ, ובפנייה הרכב לא מאיץ מעל 22 קמ"ש
  const ease = (g, tight) => { if (!assist) return 1; const k = ego.v * 3.6, a = clamp((limitAt(g) + 2 - k) / 4, .1, 1); return tight && g.intent ? Math.min(a, clamp((23 - k) / 4, 0, 1)) : a };
  function laneShift(dir) { const G = segs[ego.ci], Ls = [-1.8, ...lanesAt(G, ego.s + 6)], cur = st.tgt != null ? st.tgt : st.opp ? -1.8 : nearest(lanesAt(G, ego.s), Math.max(ego.d, .5)); const i = clamp(Ls.indexOf(nearest(Ls, cur)) + dir, 0, Ls.length - 1); st.tgt = Ls[i]; st.opp = st.tgt < 0 }
  function parkDone() { if (!park.zone || st.done || park.demo) return; if (Math.abs(ego.v) > .3) { flash('עצור לגמרי ואז לחץ'); return }
    const { lvl } = measure(PT, pose(), PS);
    if (lvl < 0) { flash('הרכב עדיין לא בתוך החניה. תקן ולחץ שוב'); return }
    if (lvl === 1) err('pn', 'l', 'החניה לא מדויקת: הרכב עקום או לא במרכז המקום'); st.parked = true; finish() }
  // ---------- חניה: המורה מוביל שלב אחר שלב, מדגים מלמעלה, ואפשר להתחיל את החניה מחדש
  function pilotNow(dt) { const D = park.demo; if (!D && (!cfg.bot || window.__manual)) return null; let wait = false;
    if (D) { D.t += dt; if (D.i !== PK.i) { D.i = PK.i; D.w = 0 } D.w += dt; wait = D.t < 5 || D.w < 1.3 || (V.busy() && D.w < 7) }
    const o = PK.pilot(PCAP, wait); if (o.look) { const m = mirrors.find(m => 'mir' + m.name === o.look); m.last = st.t }
    if (o.done) { if (!D) { parkDone(); return o } D.end = (D.end || 0) + dt; if (D.end > 2.2) demoStop() } return o }
  function toStart() { const [x, z] = W(PG, PS - 20, 1.8); Object.assign(ego, { x, z, hd: PG.hd, v: 0, steer: 0, s: PS - 20, d: 1.8 }); if (ego.gear < 0) gear(); Object.assign(park, { gears: 0, revChk: false, sig: false, man: false }); inp.sig = 0; inp.steer = 0; st.tgt = null; st.opp = false; mirrors.forEach(m => { m.last = -99 }); PK.reset() }
  function demoStart() { toStart(); park.demo = { t: 0, i: 0, w: 0 }; egoM.visible = true; cab.visible = false }
  function demoStop() { if (!park.demo) return; park.demo = null; egoM.visible = false; cab.visible = true; toStart(); flash(SAYC.pk.turn, '#23A55A'); V.stop(); lastSay = '' }
  // התחלה מחדש מוחקת רק את הטעויות של החניה עצמה
  function parkAgain() { if (!park.zone || st.done || TEST) return; const K = ['pc', 'pr', 'ps', 'pg', 'pn']; st.errs = st.errs.filter(e => !K.includes(e.k)); for (const k in st.flags) if (K.includes(k.slice(0, 2))) delete st.flags[k]; if (!st.errs.some(e => e.edge === PG.edge.id)) st.bad.delete(PG.edge.id); toStart(); lastSay = '' }
  on($('pAgain'), 'click', () => { if (park.demo) demoStop(); else parkAgain() }); on($('pDemo'), 'click', () => { if (!park.demo) { parkAgain(); demoStart() } });
  let hintEl = null;
  function parkHud() { const show = COACH && park.zone && !st.done; let h = null;
    if (show) { const c = PK.cur(), D = park.demo, k = PK.i + 1, r = PK.dist, m = r == null ? '' : r > .9 ? ' · עוד ' + Math.round(r) + ' מ׳' : r > -.5 ? ' · עצור עכשיו' : '', key = [k, !!D, m].join();
      if (key !== st.pkKey) { st.pkKey = key; $('hud').classList.add('pstep'); $('exWho').textContent = (D ? 'הדגמה: ' : '') + 'שלב ' + k + ' מתוך ' + PK.steps.length + m;
        $('pWheel').style.transform = 'rotate(' + (c.want || 0) * 110 + 'deg)'; $('pWheel').classList.toggle('t', !!c.want); $('pDots').replaceChildren(...PK.steps.map((_, i) => { const b = document.createElement('i'); b.className = i < PK.i ? 'd' : i === PK.i ? 'n' : ''; return b })); $('pAgain').hidden = false; $('pAgain').textContent = D ? 'דילוג' : 'מהתחלה' }
      h = D && c.want ? (c.want > 0 ? 'stR' : 'stL') : PK.hint() }
    $('pDemo').hidden = !show || !!park.demo || !$('pdone').hidden;
    const n = h ? $(!assist && /^st[LR]$/.test(h) ? 'wh' : h) : null; if (n !== hintEl) { if (hintEl) hintEl.classList.remove('hint'); if (n) n.classList.add('hint'); hintEl = n } }
  function parkHudOff() { if (hintEl) hintEl.classList.remove('hint'); $('hud').classList.remove('pk', 'pstep'); for (const id of ['pDemo', 'pAgain', 'pdone']) $(id).hidden = true }
  function finish(halt) { if (st.done) return; st.done = true; ivOff(); const n = { l: 0, h: 0, x: 0 }; st.errs.forEach(e => n[e.sev]++);
    V.siren(0); const complete = PARK ? !!st.parked : !!st.lessonDone, pass = !n.x && !n.h && n.l <= 2 && complete; st.path.push([ego.x, ego.z]);
    const edges = segs.filter((g, i) => i < ego.ci || (i === ego.ci && complete)).map(g => ({ id: g.edge.id, clean: !st.bad.has(g.edge.id) }));
    const res = { pass, complete, n, errs: st.errs, good: st.good, time: st.t, dist: st.dist, path: st.path, edges, parked: !!st.parked, stopped: halt === true, route };
    // אחרי התערבות מחכים שההסבר בקול ייגמר לפני שעוברים מסך
    const t0 = performance.now(), end = () => { if (disposed) return; if (st.ending && V.busy() && performance.now() - t0 < 6000) { setTimeout(end, 150); return } st.run = false; hooks.onFinish && hooks.onFinish(res) }; setTimeout(end, halt === true ? 1300 : 700) }

  // ---------- נהג אוטומטי לבדיקות (cfg.bot)
  const PK = PARK ? createPark(PT === 'par' ? 'par' : cfg.park === 'back' ? 'back' : 'front', { S, W, g: PG, PS, ego, inp, SAY: SAYC.pk, pose, gear, looked: (n, s) => checked(n, s) }) : null; park.lead = COACH && !!cfg.teach;
  const bs = { lc: 0 };
  // נהג הבדיקה מסובב את ההגה כמו אדם: מגיב באיחור ולא מדייק. __gasOnly = מי שרק לוחץ גז
  const HQ = []; let keep = null; function human(dt) { const H = window.__human || { lag: .15, err: .08 }, G = segs[ego.ci], Ls = lanesAt(G, ego.s + 4); if (park.zone && park.man) { WH.auto = null; return } const T_ = st.opp ? -1.8 : st.tgt != null ? st.tgt : keep != null && Ls.includes(keep) ? keep : nearest(Ls, Math.max(ego.d, .5)); if (st.tgt != null || st.opp) keep = T_ > 0 ? T_ : null; else keep = T_; if (st.tgt != null && Math.abs(ego.d - st.tgt) < .35) st.tgt = null;
    const c = st.c || 0, e = T_ - ego.d - Math.sin(angDiff(ego.hd, G.hd)) * Math.max(2, ego.v * .7), flat = Math.abs(e) < .15 ? 0 : clamp(e / 1.3, -.9, .9), want = wheelFor(st.need || 0, ego.v) * c + flat * (1 - c); HQ.push([st.t, want * (1 + H.err * Math.sin(st.t * 1.7))]); while (HQ.length > 1 && HQ[1][0] <= st.t - H.lag) HQ.shift(); const w = window.__gasOnly ? 0 : HQ[0][1], a0 = WH.auto || 0; WH.auto = a0 + clamp(w - a0, -dt * 3.5, dt * 3.5) }
  function bot(dt) { if (park.zone && window.__manual) return; const G = segs[ego.ci], kmh = ego.v * 3.6, front = ego.s + 2.1; let v = (fast(G) && ego.s > G.len - DROP - 45 ? 50 : limitAt(G)) - 5, stopAt = 1e9; keys.KeyZ = keys.KeyC = keys.KeyX = 0; inp.stL = inp.stR = 0;
    const stopFor = s => { stopAt = Math.min(stopAt, s) }; if (window.__novice && G.jt && G.jt !== 'rb' && G.jt !== 'bend' && G.turn !== 'S' && ego.s > G.len - 78) { G.nv = (G.nv || 0) + dt; if (G.nv > .5 && G.nv < .75) inp[G.turn === 'L' ? 'stL' : 'stR'] = 1 } // נהג מתחיל לוחץ על ההגה מיד כששומע את ההוראה
    if (assist && !window.__novice && G.jt && G.jt !== 'rb' && G.jt !== 'bend' && G.turn !== 'S' && ego.s > G.len - 26 && !G.intent) turnReq(G, G.turn === 'L' ? -1 : 1); if (st.t % 18 < .4) keys.KeyX = 1; if ((G.jt === 'yield' || G.jt === 'open') && ego.s > G.len - 50) v = Math.min(v, 26);
    if (st.mo < 2) { inp.sig = -1; keys.KeyZ = st.t < 1.2 ? 1 : 0; if (st.t < 1.4) { inp.gas = 0; inp.brake = 1; return } }
    if (park.zone) { inp.gas = inp.brake = 0; return } // את החניה מבצע הנהג האוטומטי של park.js
    if (G.jt) { const ls = G.jt === 'light' ? lightState(G) : null, dl = G.line - front;
      if (dl < 45 && !G.passed) v = Math.min(v, G.jt === 'rb' ? 22 : G.turn !== 'S' || G.jt !== 'prio' && G.jt !== 'light' ? 24 : v);
      if (!G.passed) { if (G.jt === 'stop' && !G.stopped) stopFor(G.line - .8); if (G.jt === 'light' && (ls === 'r' || ls === 'ry' || (ls === 'y' && (G.ys ??= dl > 6)))) stopFor(G.line - .8); if (ls === 'g') G.ys = null;
        const c = crosses.find(c => c.g === G); if (c && c.on && c.egoYields && c.dir * c.d > -38 && c.dir * c.d < 7) stopFor(G.line - .8);
        if (G.jt === 'rb' && rings.some(o => { if (o.rg !== G) return false; const ga = angDiff(o.ph, G.hd + Math.PI); return ga > -.5 && ga < 2.1 })) stopFor(G.line - .8);
        if (G.jt === 'rb' && leads.some(o => { if (!o.on || !o.path || o.v < .5) return false; const [x, z] = pos(o), dx = x - G.c[0], dz = z - G.c[1], ga = angDiff(Math.atan2(dx, -dz), G.hd + Math.PI); return Math.hypot(dx, dz) < G.jw + 4 && ga > -.7 && ga < 2.3 })) stopFor(G.line - .8);
        const o = opps.find(o => o.g === G && o.on && o.state === 'go' && o.s > G.len - 6); if (o && G.turn === 'L') stopFor(G.line - .8) }
      if (G.jt !== 'rb' && G.turn !== 'S' && ego.s > G.len - 62) { inp.sig = G.turn === 'L' ? -1 : 1; if (ego.s > G.len - 50 && ego.s < G.len - 30) keys[G.turn === 'L' ? 'KeyZ' : 'KeyC'] = 1 }
      if (G.jt === 'rb' && G.inRing && ringRem(G).rem < 1.4) inp.sig = 1;
      if (G.jt === 'bend' && ego.s > G.len - 40) v = Math.min(v, 22); if (ego.s > G.len - G.jw - 2) v = Math.min(v, G.turn === 'S' && G.jt !== 'rb' ? v : 22) }
    if (st.ambOn) v = Math.min(v, 14); if (G.jam && G.jam.on && !G.passed) stopFor(G.line - .8);
    for (const f of G.feats) { const d = f.s - ego.s; if (f.t === 'bump' && d > -2 && d < 22) v = Math.min(v, 24); if (f.t === 'cw' && d > 0 && d < 40) v = Math.min(v, 34) }
    for (const p of peds) if (p.g === G && p.s > ego.s && (p.state === 'walk' && Math.abs(p.d) < 6 && (p.dir > 0 || p.d > -1.5))) stopFor(p.s - 5.2);
    for (const j of jays) if (j.g === G && j.s > ego.s && j.state === 'walk' && j.d > -2.5) stopFor(j.s - 5);
    for (const sc of scoots) if (sc.g === G && sc.s > ego.s && sc.state === 'go' && sc.d > -2.5) stopFor(sc.s - 5);
    for (const b of balls) if (b.g === G && b.s > ego.s - 2 && b.state === 'roll' && b.t < 7) { v = Math.min(v, 12); if (b.kd > -2.4 && b.t > 1) stopFor(b.s - 5) }
    // עקיפה ומעבר נתיב
    const Ls = lanesAt(G, ego.s), all = [...dads, ...leads, ...cycs].filter(o => o.on && o.g === G);
    for (const o of leads) if (o.on && o.path) { const [ls, ld] = loc(G, o.d, -o.s); if (ls > ego.s && ls - ego.s < 70 && Math.abs(ld) < 8) all.push({ s: ls, d: ego.d, v: o.v, len: o.len, kind: o.kind, state: 'run' }) }
    for (const o of leads) if (o.on && o.g !== G && o.state !== 'wait' && o.state !== 'sig') { const [ox, oz] = pos(o), dx = ox - ego.x, dz = oz - ego.z, ah = dx * Math.sin(ego.hd) - dz * Math.cos(ego.hd), dist = Math.hypot(dx, dz), lat = Math.abs(dx * Math.cos(ego.hd) + dz * Math.sin(ego.hd)); if (ah > 0 && lat < 4.5) { if (dist < o.len / 2 + 9) stopFor(ego.s + 2.1); else if (dist < o.len / 2 + 14 + ego.v * 1.5) v = Math.min(v, Math.max(8, o.v * 3.6)) } }
    const blk = all.filter(o => o.s > ego.s - (o.v > 1 ? 0 : 8) && o.d < 5.6).sort((a, b) => a.s - b.s)[0];
    if (G.jt === 'rb' && (G.inRing || ego.s > G.len - G.jw - 8)) v = Math.min(v, 22);
    for (const o of leads) if (o.on && o.g === G && o.s > ego.s && (o.state === 'sig' || (o.state === 'out' && o.d > nearest(Ls, Math.min(o.d, 4.3)) + .5)) && o.s - ego.s < 60 && !(Ls.length === 2 && ego.d < 2.85 && o.d > 3.6)) stopFor(o.s - o.len / 2 - 17);
    if (bs.ch) { const c = bs.ch; c.t += dt; inp.sig = c.dir; if (c.t < 1) keys[c.dir < 0 ? 'KeyZ' : 'KeyC'] = 1; if (!c.done && c.t > (G.pk != null && ego.s > G.len - 110 ? .85 : 1.1)) { st.tgt = c.want; st.opp = false; c.done = 1 } if (c.done && (Math.abs(ego.d - c.want) < .5 || c.t > 14)) { bs.ch = null; if (!(G.jt && G.turn !== 'S' && ego.s > G.len - 62)) inp.sig = 0 } }
    else if (Ls.length === 2 && !bs.ov) { let want = 4.3; if (G.pk != null && ego.s > G.len - 110) want = G.mv[1].includes(G.turn) ? 4.3 : 1.45; else if (G.jt && G.turn === 'L' && G.pk == null && ego.s > G.len - 90) want = 1.45; if (G.mg && ego.s < G.mg + 5) want = 1.45; if (G.bl && ego.s < G.bl[1] - 2) want = 1.45;
      const sd = all.find(o => o.s > ego.s - 8 && o.d > 3 && o.d < 5.6 && (o.kind === 'dad' || o.v < 1) && !(G.bl && ego.s > G.bl[1] - 2) && o.state !== 'sig' && o.state !== 'wait' && o.s - ego.s < 60); if (sd && !(G.pk != null && ego.s > G.len - 110)) want = 1.45;
      const cur = ego.d > 2.85 ? 4.3 : 1.45, occ = all.some(o => (want > 3 ? o.d > 3 : o.d < 3) && o.s - ego.s > -14 && o.s - ego.s < (o.v > 2 ? 14 + Math.max(0, ego.v - o.v) * 3.5 : 55));
      if (want !== cur && occ && G.pk != null && ego.s > G.len - 125 && ego.s < G.len - 48) v = Math.min(v, 12); if (want !== cur && !occ && !(G.pk != null && ego.s > G.len - 48) && (G.mg ? lanesAt(G, ego.s + 3).length === 2 : ego.s > G.j0 + 8 && lanesAt(G, ego.s + 25).length === 2)) bs.ch = { dir: want < cur ? -1 : 1, want, t: 0 } }
    else if (blk && (blk.kind === 'dad' || blk.kind === 'works') && !bs.ov && blk.s - ego.s < 30 && blk.s > ego.s) { v = Math.min(v, 14); const clear = !onc.some(o => o.on && o.s > ego.s - 6 && o.s - ego.s < 125) && !solid(G, ego.s) && !solid(G, ego.s + 12) && !st.ambOn; if (clear) bs.ov = { o: blk, t: 0, ph: 0 }; else stopFor(blk.s - blk.len / 2 - (blk.kind === 'works' ? 6 : 9)) }
    const fr = all.filter(o => o.s > ego.s && Math.abs(o.d - ego.d) < 1.9).sort((a, b) => a.s - b.s)[0];
    if (fr && !bs.ov) { const blk = fr, gap = blk.s - ego.s - blk.len / 2 - 2.1, aim = st.tgt != null ? st.tgt : nearest(Ls, Math.max(ego.d, .5)), away = Math.abs(aim - blk.d) > 2; if (gap < 9 + ego.v * 1.2) v = Math.min(v, away ? (gap < 5 ? 5 : 14) : Math.max(0, blk.v * 3.6 - (gap < 6 ? 12 : 2))); if (gap < (away ? 1.2 : 4)) stopFor(ego.s + 2.1) }
    if (bs.ov) { const o = bs.ov; o.t += dt; if (o.ph === 0) { inp.sig = -1; keys.KeyZ = 1; v = Math.min(v, 12); if (o.t > .9) { laneShift(-1); o.ph = 1 } }
      else if (o.ph === 1) { v = 34; if (ego.s > o.o.s + o.o.len / 2 + 7) { const rt = all.filter(d => d !== o.o && d.d > 0 && d.d < 4 && d.s > ego.s - 11), nx = rt.find(d => !(d.v > 1) && d.s - ego.s < 38), mv = rt.find(d => d.v > 1 && d.s - ego.s < 17); if (nx) o.o = nx; else if (mv) v = Math.max(8, mv.v * 3.6 - 10); else { o.ph = 2; o.t = 0 } } } else if (o.ph === 2) { inp.sig = 1; keys.KeyC = 1; v = 30; if (o.t > .9) { laneShift(1); o.ph = 3 } } else { inp.sig = 1; if (ego.d > 1.2) { bs.ov = null; inp.sig = 0 } } }
    if (G === PG && PARK && ego.s > PS - 50) v = Math.min(v, 15);
    const dStop = stopAt - front, vStop = dStop < 90 ? Math.sqrt(Math.max(0, 2 * 3.2 * (dStop - .4))) * 3.6 : 999; v = Math.min(v, vStop);
    inp.gas = kmh < v - 1 ? 1 : 0; inp.brake = kmh > v + 2 || (dStop < .6) ? 1 : 0 }

  // ---------- ציור
  function render() {
    st.frame++;
    for (const o of obs) { if (!o.on || !o.m) continue; const [x, z] = pos(o); o.m.position.set(x, 0, z); o.m.rotation.y = -(o.g.hd + o.ho) }
    for (const p of peds) { const [x, z] = pos(p); p.m.position.set(x, .15, z) }
    for (const j of jays) { const [x, z] = pos(j); j.m.position.set(x, j.d > 5.8 ? .15 : 0, z) }
    for (const b of balls) { let [x, z] = W(b.g, b.s, b.d); b.m.position.set(x, .22 + (b.d > 5.8 ? .15 : 0), z); b.m.rotation.x += .1;[x, z] = W(b.g, b.s - .6, b.kd); b.kid.position.set(x, b.kd > 5.8 ? .15 : 0, z) }
    for (const sc of scoots) { const [x, z] = pos(sc); sc.m.position.set(x, 0, z); sc.m.rotation.y = -(sc.g.hd - Math.PI / 2) }
    for (const g of segs) if (g.lamps) { const s = lightState(g), bl = st.t % .7 < .35; g.lamps.forEach((m, k) => { const lit = k === 0 ? (s === 'r' || s === 'ry') : k === 1 ? (s === 'y' || s === 'ry') : (s === 'g' || (s === 'gf' && bl)); m.material.color.setHex(lit ? m.userData.c : 0x222222) }) }
    if (rain) { rain.position.set(ego.x, 5 - (st.t * 13) % 10 - 5, ego.z); rain.rotation.set(-Math.min(.6, ego.v / 26), -ego.hd, 0, 'YXZ'); const a = (1 - Math.cos(st.t * 4.2)) / 2 * 1.5 - .1; wipers.forEach(w => { w.rotation.z = 1.35 - a * 1.6 }) }
    if (sunG) { const h = sunG.userData.h; sunG.position.set(ego.x + Math.sin(h) * 260, 34, ego.z - Math.cos(h) * 260) }
    for (const a of ambs) if (a.on) a.bl.forEach((q, k) => { q.visible = (st.t * 5 + k) % 2 < 1 });
    cab.position.set(ego.x, sus.y, ego.z); cab.rotation.y = -ego.hd; cab.rotation.x = sus.p; cab.updateMatrixWorld(true); if (!assist) { const a = st.a || 0; wheel.rotation.z = -a * TURN; WH.draw(a, COACH && cfg.hints !== false && (st.c || 0) > .25 && ego.v > .5 && st.need ? wheelFor(st.need, ego.v) * st.c : null) } else wheel.rotation.z = -clamp(ego.steer * (4 + Math.abs(ego.v) * .5) + .75 * (st.press || 0), -2.5, 2.5) - (st.wv || 0); drawHand();
    cam.position.copy(HEAD).applyMatrix4(cab.matrixWorld); cam.rotation.set((-2 + inp.lookPitch) * DEG + sus.p * Math.cos(inp.lookYaw * DEG), -ego.hd + inp.lookYaw * DEG, 0, 'YXZ');
    if (cfg.bot && window.__top) { cam.position.set(ego.x + Math.sin(ego.hd) * (window.__topF ?? 15), window.__top, ego.z - Math.cos(ego.hd) * (window.__topF ?? 15) + .01); cam.rotation.set(-Math.PI / 2, -ego.hd, 0, 'YXZ') }
    if (PK) PK.draw(st.t, COACH && park.zone, calm);
    if (park.demo) { egoM.position.set(ego.x, 0, ego.z); egoM.rotation.y = -ego.hd; const [x, z] = W(PG, PS + 1.5, PT === 'par' ? 5.2 : 7.4); cam.position.set(x, PT === 'par' ? 11.5 : 13.5, z); cam.rotation.set(-Math.PI / 2, -PG.hd - Math.PI / 2, 0, 'YXZ') }
    // מראה אחת בכל פריים, בתורות. במכשיר איטי המראות מתעדכנות לאט יותר, כדי שהכביש יישאר חלק
    if (st.frame % q.mir === 0 && !park.demo) { const m = mirrors[(st.frame / q.mir | 0) % 3]; m.cam.position.copy(m.cpos).applyMatrix4(cab.matrixWorld); m.cam.rotation.set(0, -ego.hd + m.yaw, 0);
      for (const o of mirrors) o.m.visible = o.fr.visible = false; R.setRenderTarget(m.rt); R.render(S, m.cam); for (const o of mirrors) o.m.visible = o.fr.visible = true }
    R.setRenderTarget(null); R.render(S, cam);
    const rv = ego.gear < 0 && !park.demo; $('rcam').hidden = !rv; $('pdone').hidden = !park.zone || st.done || !!park.demo || (COACH && !(PK.cur().id === 'end' && Math.abs(ego.v) < .3 && measure(PT, pose(), PS).lvl >= 0)); if (PK) parkHud(); $('hud').classList.toggle('pk', park.zone);
    if (!rv) rcBox = null; if (rv) { rcamC.position.set(0, 1.05, 2.15).applyMatrix4(cab.matrixWorld); rcamC.rotation.set(-28 * DEG, -ego.hd + Math.PI, 0, 'YXZ'); R.setRenderTarget(rcamT); R.render(S, rcamC); R.setRenderTarget(null);
      const [b, c] = rcBox ||= [$('rcam').getBoundingClientRect(), R.domElement.getBoundingClientRect()], Wd = c.width, Hd = c.height; ocam.right = Wd; ocam.top = Hd; ocam.updateProjectionMatrix(); rq.scale.set(b.width, b.height, 1); rq.position.set(b.left - c.left + b.width / 2, Hd - (b.top - c.top + b.height / 2), 0);
      R.autoClear = false; R.clearDepth(); R.render(hud, ocam); R.autoClear = true }
    txt('kmh', String(Math.round(Math.abs(ego.v) * 3.6))); const G = segs[ego.ci]; txt('lim', String(limitAt(G))); txt('street', G.edge.name);
    // שלט הנתיבים של הצומת מוצג גם על המסך, כי השלט שבצד הדרך קטן מדי בטלפון. זה אותו מידע, בלי לומר באיזה נתיב לבחור
    { const key = G.mv && G.pk != null && ego.s > G.pk - 40 && ego.s < G.line ? G.mv.map(x => x.join('')).join('|') : ''; if (key !== st.laneKey) { st.laneKey = key; const el = $('lanes'); el.hidden = !key;
        if (key) { const AR = { L: '↰', S: '↑', R: '↱' }, NM = { L: 'שמאלה', S: 'ישר', R: 'ימינה' }; el.replaceChildren(...G.mv.map(set => { const b = document.createElement('b'); b.textContent = set.map(k => AR[k]).join(''); return b })); el.setAttribute('aria-label', 'שלט נתיבים. נתיב שמאלי: ' + G.mv[0].map(k => NM[k]).join(' או ') + '. נתיב ימני: ' + G.mv[1].map(k => NM[k]).join(' או ')) } } }
    const bl = st.t % .8 < .4; $('sigL').classList.toggle('on', inp.sig === -1 && bl); $('sigR').classList.toggle('on', inp.sig === 1 && bl); $('sigL').classList.toggle('act', inp.sig === -1); $('sigR').classList.toggle('act', inp.sig === 1); if (st.sigA !== inp.sig) { st.sigA = inp.sig; $('sigL').setAttribute('aria-pressed', inp.sig < 0); $('sigR').setAttribute('aria-pressed', inp.sig > 0) }
  }
  let prev = performance.now(), redraw = true, rcBox = null; // בהפסקה לא מציירים שוב ושוב את אותה תמונה: חוסך סוללה וחום
  // איכות מסתגלת: אם הפריימים איטיים מורידים רזולוציה ואת קצב המראות, עד שהנסיעה חלקה
  const q = { pr: Math.min(devicePixelRatio || 1, 1.5), mir: 1, ft: 16, n: 0 };
  function tune(ms) { q.ft += (Math.min(ms, 100) - q.ft) * .06; if (++q.n < 75) return; q.n = 0; if (q.ft < 21) return; if (q.mir < 2) q.mir = 2; else if (q.pr > .8) { q.pr = Math.max(.8, q.pr - .2); R.setPixelRatio(q.pr); fit() } else if (q.mir < 4) q.mir = 4; q.ft = 16 }
  function loop(now) { if (disposed) return; const raw = now - prev, dt = Math.min(.05, raw / 1000); prev = now; if (st.run && !st.done) { st.t += dt; step(dt); if (!cfg.bot) tune(raw) } else if (!cfg.bot && !redraw) { raf = requestAnimationFrame(loop); return } redraw = false; render(); raf = requestAnimationFrame(loop) }
  function fit() { const el = $('simRoot'), w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; R.setSize(w, h, false); R.domElement.style.width = w + 'px'; R.domElement.style.height = h + 'px'; cam.aspect = w / h; cam.updateProjectionMatrix(); redraw = true; rcBox = null }
  ['resize', 'orientationchange'].forEach(t => on(window, t, () => { if (t === 'orientationchange') gy0 = null; fit(); setTimeout(fit, 300); setTimeout(fit, 900) })); if (window.visualViewport) on(visualViewport, 'resize', fit);
  $('gD').classList.add('on'); $('gR').classList.remove('on'); $('instr').textContent = 'מוכן?'; $('exWho').textContent = COACH ? 'המורה אומר' : 'הבוחן אומר'; parkHudOff(); $('err').classList.remove('on'); for (const id of ['brake', 'stL', 'stR']) $(id).classList.remove('iv'); fit(); render();
  raf = requestAnimationFrame(loop);
  const api = {
    start() { gyroCheck(); st.run = true; st.started = true; if (cfg.rain && cfg.voice) setTimeout(() => { if (!disposed) V.rain(1) }, 300); $('belt').hidden = st.belt; prev = performance.now(); fit(); V.unlock(); if (cfg.voice && cfg.intro) { V.speak(cfg.intro, 'c'); st.introT = Math.min(14, 1 + cfg.intro.length * .075) } },
    pause(b) { if (st.done || !st.started) return; st.run = !b; if (b) { inp.gas = inp.brake = inp.stL = inp.stR = 0; for (const k in keys) keys[k] = 0; for (const id of ['gas', 'brake', 'stL', 'stR']) $(id).classList.remove('on'); V.stop(); V.siren(0); V.rain(0) } else { prev = performance.now(); if (cfg.rain && cfg.voice) V.rain(1) } },
    setAssist(v) { assist = v; hudWheel() },
    // אחרי אישור חיישן התנועה באייפון נרשמים אליו שוב, כי הרישום שלפני האישור לא תמיד מקבל נתונים
    gyroOn() { if (disposed || cfg.gyro === false) return; window.removeEventListener('deviceorientation', onOri); on(window, 'deviceorientation', onOri) },
    get running() { return st.run && !st.done },
    dispose() { if (disposed) return; disposed = true; V.siren(0); V.rain(0); $('belt').hidden = true; cancelAnimationFrame(raf); ac.abort(); clearTimeout(flash.tm); V.stop(); parkHudOff(); if (PK) PK.dispose();
      S.traverse(o => { if (o.geometry && o.geometry !== UB) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { if (x.map) x.map.dispose(); x.dispose() }) }); UB.dispose();
      mirrors.forEach(m => m.rt.dispose()); rcamT.dispose(); R.dispose(); try { R.forceContextLoss() } catch (e) { } R.domElement.remove() },
    debug: { ego, WH, wheel, inp, st, segs, sus, q, bs, keys, step, finish, park, PK, demoStart, demoStop, parkAgain, render, PG, PS, PT, obs, onc, crosses, opps, peds, leads, cycs, scoots, jays, balls, dads, ambs, rings, mirrors, lightState, lanesAt, R, S, cam, cab, lamps: () => segs.flatMap(g => g.lamps || []), info: () => R.info.render }
  };
  return api;
}
