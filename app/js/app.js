// מעטפת האפליקציה: מפת הבית, שיעורים, טסט, דוח, התקדמות והגדרות.
import { NODES, EDGES, BOUNDS, XS, YS, mapSvg, pin, stroke, ptsD, boundsOf, nodePt, describeRoute, genRoute, nearNodes, zoneNodes, rng, MAPC, edgeBetween } from './map.js';
import { LESSONS, TESTS, WEAK2F, RULES, CATS, FACTS, BOOK, UNITS, LEVELS, simOpts, shake, lessonMinutes, testMinutes, lessonOpt, lessonIntro } from './content.js';
import { SIGNS, GROUPS, signImg } from './signs.js';
import * as Sc from './score.js';
import * as V from './voice.js';
import * as Pay from './pay.js';
import { SELLER } from './paycfg.js';

const $ = id => document.getElementById(id);
const KEY = 'testi2';
// נהג הבדיקות (?bot=1) עובד רק במחשב הפיתוח. באתר הציבורי הוא היה מאפשר להתחיל כל נסיעה בלי פס
const DEBUG = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('bot');
// כל טקסט שמגיע מהאחסון במכשיר עובר דרך esc לפני שהוא נכנס ל-HTML
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const num = x => Number.isFinite(+x) ? +x : 0;
const str = (x, n = 200) => typeof x === 'string' ? x.slice(0, n) : '';
// נתונים שמורים שנפגמו או שונו ביד לא מפילים את האפליקציה: כל שדה מוחזר לצורה שהקוד מצפה לה
function cleanRes(r) { if (!isObj(r) || !Array.isArray(r.path) || !Array.isArray(r.errs)) return null;
  const path = r.path.filter(Array.isArray).slice(0, 5000).map(p => [num(p[0]), num(p[1])]); if (!path.length) return null; const n = isObj(r.n) ? r.n : {};
  return { pass: !!r.pass, stopped: !!r.stopped, complete: !!r.complete, time: num(r.time), n: { l: num(n.l), h: num(n.h), x: num(n.x) }, path, edges: [],
    errs: r.errs.filter(isObj).slice(0, 200).map(e => ({ k: str(e.k, 8), sev: ['l', 'h', 'x'].includes(e.sev) ? e.sev : 'l', txt: str(e.txt), ...(e.iv === 'b' || e.iv === 'w' ? { iv: e.iv } : {}), street: str(e.street, 80), edge: str(e.edge, 16), ...(e.fixed ? { fixed: 1 } : {}), t: num(e.t), x: num(e.x), z: num(e.z) })) } }
// המסלול של הנסיעה האחרונה נשמר כדי שאפשר יהיה לחזור לקטע של טעות גם מחר
function cleanCfg(c) { if (!isObj(c) || !Array.isArray(c.route) || c.route.length < 3 || c.route.length > 60 || !c.route.every((n, i) => typeof n === 'string' && Object.hasOwn(NODES, n) && (!i || edgeBetween(c.route[i - 1], n)))) return null;
  return { route: c.route, park: ['par', 'perp', 'back'].includes(c.park) ? c.park : 'none', ...(c.rain ? { rain: 1 } : {}), ...(['cloud', 'morn', 'low'].includes(c.sky) ? { sky: c.sky } : {}) } }
function clean(d) {
  for (const k of ['lessons', 'edges', 'weak']) if (!isObj(d[k])) d[k] = {};
  for (const k of ['assist', 'voice', 'gyro']) d[k] = d[k] !== false;
  d.drives = Math.max(0, Math.floor(num(d.drives)));
  if (typeof d.freeDay !== 'string') d.freeDay = null;
  d.recent = (Array.isArray(d.recent) ? d.recent : []).filter(x => typeof x === 'string').slice(0, 60);
  if (typeof d.testDate !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d.testDate)) d.testDate = null;
  d.tests = (Array.isArray(d.tests) ? d.tests : []).filter(isObj).slice(-20).map(t => ({ t: num(t.t), pass: !!t.pass, n: t.n, time: num(t.time), ...(num(t.limit) ? { pts: num(t.pts), limit: num(t.limit) } : {}) }));
  for (const [k, v] of Object.entries(d.lessons)) d.lessons[k] = isObj(v) ? { n: num(v.n), pass: num(v.pass), lv: Math.max(0, Math.min(3, Math.floor(num(v.lv)) || (num(v.pass) > 0 ? 1 : 0))) } : { n: 0, pass: 0, lv: 0 };
  for (const [k, v] of Object.entries(d.edges)) if (v !== 1 && v !== 0) delete d.edges[k];
  for (const [k, w] of Object.entries(d.weak)) { if (!isObj(w) || !(num(w.n) > 0)) delete d.weak[k]; else d.weak[k] = { n: num(w.n), txt: str(w.txt), x: num(w.x), z: num(w.z), street: str(w.street, 80) } }
  const res = isObj(d.last) ? cleanRes(d.last.res) : null;
  d.last = res ? { res, mode: d.last.mode === 'test' ? 'test' : 'lesson', title: str(d.last.title, 80), lessonId: str(d.last.lessonId, 20) || null, stage: Math.max(0, Math.min(3, Math.floor(num(d.last.stage)))), cfg: cleanCfg(d.last.cfg), when: num(d.last.when) || Date.now() } : null;
  return d }
const store = {
  d: null,
  load() { let d = {}; try { d = JSON.parse(localStorage.getItem(KEY)) || {} } catch (e) { } if (!isObj(d)) d = {}; this.d = clean(Object.assign({ v: 2, assist: true, voice: true, gyro: true, lessons: {}, tests: [], edges: {}, weak: {}, drives: 0 }, d)) },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)) } catch (e) { } }
};
store.load();
const K2L = { mo: 'start', mm: 'start', kr: 'lanes', wl: 'lanes', mg: 'merge', cb: 'curve', lf: 'pass', sl: 'pass', sr: 'pass', ul: 'change', ur: 'change', ml: 'pass', mr: 'pass', um: 'change', bl: 'busl', nr: 'works', jb: 'jam', em: 'amb', wp: 'van', so: 'solid', us: 'rb2', sq: 'change', sn: 'change', mc: 'change', ts: 'turnR', tm: 'turnL', tv: 'curve', wr: 'trap', rx: 'rb', rv: 'rb', st: 'stop', rl: 'light', yl: 'light', ne: 'trap', sp: 'school', bp: 'bump', sw: 'pace', hs: 'pace', ja: 'yield', fd: 'gap', oc: 'pass', oj: 'pass', ox: 'pass', cy: 'cyc', bs: 'bus', yd: 'stop', yr: 'right', lo: 'lightL', ry: 'rb', pd: 'ped', pj: 'ped', pb: 'school', pc: 'ppar', pn: 'ppar', ps: 'ppar', pg: 'ppar', np: 'pdrive', pw: 'ped', pr: 'ppar', rf: 'ppar', bt: 'start', cr: 'surprise', sc: 'scoot', ph: 'ped' };
const L = id => LESSONS.find(l => l.id === id);
const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const times = n => n === 1 ? 'פעם אחת' : n === 2 ? 'פעמיים' : n + ' פעמים';
const midPt = (a, b) => [(NODES[a].x + NODES[b].x) / 2, (NODES[a].y + NODES[b].y) / 2];
const lessonPin = l => midPt(l.route[0], l.route[1]);
const TEST_PIN = (() => { const cx = XS[18] / 2, cy = YS[18] / 2; let b = null, bd = 1e9; for (const n of Object.values(NODES)) { const d = Math.hypot(n.x - cx, n.y - cy); if (d < bd) { bd = d; b = n } } return [b.x, b.y] })();
function lessonPath(route, park) { const n = route.length, pts = route.slice(0, n - 1).map(nodePt), a = NODES[route[n - 2]], b = NODES[route[n - 1]], k = park ? .55 : .5; pts.push([a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k]);
  const f = NODES[route[0]], s = NODES[route[1]], u = 22 / Math.hypot(s.x - f.x, s.y - f.y); pts[0] = [f.x + (s.x - f.x) * u, f.y + (s.y - f.y) * u]; return pts }
// כל שיעור עובר שלושה שלבים: עם המורה, בלי רמזים, ומול הבוחן. הושלם = עבר את השלישי
const lvOf = l => (store.d.lessons[l.id] || {}).lv || 0, isDone = l => lvOf(l) >= 3, nextLesson = () => LESSONS.find(l => !isDone(l)) || null;
const drivable = Object.values(EDGES).filter(e => !e.oneway);
const pctGreen = () => Math.round(100 * drivable.filter(e => store.d.edges[e.id] === 1).length / drivable.length);
function daysTxt() { const s = store.d.testDate; if (!s) return ''; const d = Math.ceil((new Date(s + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5); return d > 1 ? d + ' ימים לטסט' : d === 1 ? 'הטסט מחר' : d === 0 ? 'הטסט היום' : '' }
function lessonMeta(l) { const d = describeRoute(l.route), min = lessonMinutes(l.route, d.len); const rbs = d.rb + d.rb2; let what = l.park && l.n <= 2 ? 'חניה אחת' : rbs > 1 ? rbs + ' כיכרות' : d.light ? (d.light > 1 ? d.light + ' רמזורים' : 'רמזור אחד') : d.stop ? (d.stop > 1 ? d.stop + ' תמרורי עצור' : 'תמרור עצור') : d.bend ? (d.bend > 1 ? d.bend + ' עקומות' : 'עקומה אחת') : d.streets.length + ' רחובות'; return { min, what } }

// ---------- מה חינם ומה בפס. 4 השיעורים הראשונים תמיד פתוחים, וטסט קצר אחד בכל יום
const FREE_LESSONS = new Set(LESSONS.slice(0, 4).map(l => l.id)), FREE_TEST = 'short';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` };
const lessonOpen = l => Pay.unlocked() || FREE_LESSONS.has(l.id);
const testOpen = id => Pay.unlocked() || (id === FREE_TEST && store.d.freeDay !== today());

// ---------- רכיב המפה: גרירה, זום, שכבת סימונים בגודל קבוע על המסך
class MapView {
  constructor(el, onTap) { this.el = el; el.innerHTML = mapSvg(); this.svg = el.firstElementChild; this.ov = this.svg.querySelector('.ov'); this.vb = [BOUNDS.x0, BOUNDS.y0, BOUNDS.x1 - BOUNDS.x0, BOUNDS.y1 - BOUNDS.y0]; this.fn = null; this.onTap = onTap; this.bind() }
  size() { const r = this.el.getBoundingClientRect(); return [r.width || 1, r.height || 1] }
  upp() { return this.vb[2] / this.size()[0] }
  set(vb) { const [W, H] = this.size(); vb[3] = vb[2] * H / W; this.vb = vb; this.svg.setAttribute('viewBox', vb.map(v => v.toFixed(1)).join(' ')); if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.redraw() }) }
  fit(b, vis) { const [W, H] = this.size(); if (W < 2 || H < 2 || (vis && (vis.w <= 0 || vis.h <= 0))) return; const v = vis || { x: 0, y: 0, w: W, h: H }, k = Math.min(v.w / b[2], v.h / b[3]); this.set([b[0] + b[2] / 2 - (v.x + v.w / 2) / k, b[1] + b[3] / 2 - (v.y + v.h / 2) / k, W / k, H / k]) }
  overlay(fn) { this.fn = fn; this.redraw() }
  redraw() { if (this.fn) this.ov.innerHTML = this.fn(this.upp()) }
  bind() { const P = new Map(); let moved = 0, tgt = null, d0 = 0;
    this.el.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) { moved = 0; tgt = e.target } if (P.size === 2) { const a = [...P.values()]; d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) } try { this.el.setPointerCapture(e.pointerId) } catch (_) { } });
    this.el.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); const u = this.upp();
      if (P.size === 1) this.set(this.clampVb([this.vb[0] - dx * u, this.vb[1] - dy * u, this.vb[2], 0]));
      else if (P.size === 2) { const a = [...P.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (d0 > 0 && d > 0) this.zoom(d0 / d, (a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2); d0 = d } });
    const up = e => { if (!P.has(e.pointerId)) return; P.delete(e.pointerId); if (!P.size && moved < 20 && e.type === 'pointerup' && tgt && this.onTap) { const t = tgt.closest && tgt.closest('[data-lesson]'); if (t) this.onTap(t.getAttribute('data-lesson')) } };
    this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up);
    this.el.addEventListener('keydown', e => { const t = e.target.closest && e.target.closest('[data-lesson]'); if (t && this.onTap && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.onTap(t.getAttribute('data-lesson')) } });
    this.el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY) }, { passive: false }) }
  clampVb(vb) { const cx = vb[0] + vb[2] / 2, [W, H] = this.size(), h = vb[2] * H / W, cy = vb[1] + h / 2; const nx = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, cx)), ny = Math.max(BOUNDS.y0, Math.min(BOUNDS.y1, cy)); return [vb[0] + nx - cx, vb[1] + ny - cy, vb[2], 0] }
  zoom(f, px, py) { const r = this.el.getBoundingClientRect(), u = this.upp(), w = Math.max(260, Math.min(BOUNDS.x1 - BOUNDS.x0 + 400, this.vb[2] * f)), k = w / this.vb[2], mx = this.vb[0] + (px - r.left) * u, my = this.vb[1] + (py - r.top) * u; this.set(this.clampVb([mx - (mx - this.vb[0]) * k, my - (my - this.vb[1]) * k, w, 0])) }
}
function visRect(mapEl, sheetEl, top = 70) { const m = mapEl.getBoundingClientRect(), s = sheetEl.getBoundingClientRect(); return s.width < m.width * .9 ? { x: 70, y: 20, w: Math.max(80, s.left - m.left - 90), h: m.height - 40 } : { x: 24, y: top, w: m.width - 48, h: Math.max(80, s.top - m.top - top - 24) } }
const puck = (x, y, u, mood = 'happy') => { const r = 29 * u; return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${MAPC.ink}" stroke-width="${3 * u}"/><image href="img/testi-mascot-${mood}.svg" x="${x - r * .94}" y="${y - r * 1.0}" width="${r * 1.88}" height="${r * 1.88}"/>` };
const signSvg = (kind, label) => `<svg viewBox="-34 -34 68 68" aria-hidden="true">${pin(kind, 0, 0, label)}</svg>`;
function pinKind(l, i) { const done = isDone(l), nx = nextLesson(); return done ? ['done', ''] : nx && nx.id === l.id ? ['now', i + 1] : l.park && l.n <= 2 ? ['park', ''] : ['open', i + 1] }

// ---------- ניווט בין מסכים
const state = { screen: null, lesson: null, cfg: null, ctx: null, res: null, drive: null };
const maps = {};
// חמישה עמודים ראשיים בכביש התחתון, ומעליהם ערימה: מסך שנפתח מתוך עמוד נוסף לערימה, וחזרה מורידה אותו ומחזירה למקום שממנו באנו
const TABS = ['home', 'lessons', 'test', 'progress', 'account'], SUBS = ['signs', 'rules', 'facts', 'settings', 'doc'], ROOTS = [...TABS, 'onboard'];
let stack = ['home']; const pos = {}, scroller = id => $(id).querySelector('.page.scr,.sheet.scr');
function show(id) {
  const prev = state.screen, at = stack.indexOf(id), fresh = at < 0 && !ROOTS.includes(id);
  if (prev && prev !== id) { const p = scroller(prev); if (p) pos[prev] = p.scrollTop }
  if (ROOTS.includes(id)) stack = [id]; else if (id !== 'drive') { if (at < 0) stack.push(id); else stack.length = at + 1 }
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); state.screen = id;
  if (prev !== id) { $(id).classList.toggle('push', fresh); const p = scroller(id); if (p) p.scrollTop = fresh ? 0 : pos[id] || 0 }
  document.querySelector('meta[name=theme-color]').content = { test: '#1A2030', stopped: '#E8452C', onboard: '#23A55A', account: '#23A55A', drive: '#111111' }[id] || '#EFE6CF';
  // הכביש מופיע בעמודים הראשיים ובדפי הקריאה שלהם. במסכים שיש בהם פעולה אחת (שיעור, דוח, קנייה, נהיגה) הוא יורד
  const root = TABS.indexOf(stack[0]), bar = root >= 0 && (TABS.includes(id) || SUBS.includes(id) && !stack.includes('pass'));
  $('tabs').hidden = !bar; document.body.classList.toggle('nb', bar);
  if (bar) { $('tabs').style.setProperty('--i', root); $('tabs').querySelectorAll('button').forEach((b, i) => i === root ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')) }
  const scr = $(id), h = prev !== id && id !== 'drive' && scr.querySelector('h1'); if (h) { h.tabIndex = -1; try { h.focus({ preventScroll: true }) } catch (e) { } }
  hist(id);
  requestAnimationFrame(() => { try { ({ home: drawHome, lessons: drawLessons, test: drawTest, account: drawAccount, settings: drawSettings, lesson: drawLesson, report: drawReport, retry: drawRetry, pass: drawPass, progress: drawProgress, stopped: drawStopped }[id] || (() => { }))() } catch (e) { console.error(e); if (id !== 'home') show('home') } }) }
// לחיצה על העמוד שכבר נמצאים בו גוללת לראש העמוד
$('tabs').querySelectorAll('button').forEach(b => b.onclick = () => { const id = b.dataset.tab, p = scroller(id); if (state.screen === id) { if (p) p.scrollTo({ top: 0, behavior: 'smooth' }) } else show(id) });
// צעד אחד אחורה: מהחידון לרשימה, ממסמך למסמך הקודם, ממסך למסך שפתח אותו, ומעמוד ראשי לבית
function back() {
  if (state.screen === 'signs' && !$('quiz').hidden) return drawSigns();
  if (state.screen === 'doc' && docs.length > 1) { docs.pop(); return loadDoc() }
  if (stack.length > 1) stack.pop(); else stack = ['home'];
  show(stack[stack.length - 1]) }
// חזרה (כפתור הטלפון או Escape): סוגר חלון פתוח, עוצר נסיעה להפסקה, או חוזר מסך אחד
function goBack() {
  if (!$('howto').hidden) return $('btnHowGo').click();
  if (!$('ttModal').hidden) return closeTT();
  if (!$('pause').hidden) return resumeDrive();
  if (state.screen === 'drive') return state.drive ? pauseDrive(true) : undefined;
  if (state.screen !== 'home' && state.screen !== 'onboard') back() }
addEventListener('keydown', e => { if (e.key === 'Escape' && state.screen !== 'home' && state.screen !== 'onboard') { e.preventDefault(); goBack() } });
// כשחלון פתוח, המסך שמאחוריו לא מקבל מגע, פוקוס או קורא מסך
{ const modals = [...document.querySelectorAll('body > .modal')], sync = () => { const open = modals.some(m => !m.hidden); document.querySelectorAll('.screen,#tabs').forEach(s => { s.inert = open }) };
  const mo = new MutationObserver(sync); modals.forEach(m => mo.observe(m, { attributes: true, attributeFilter: ['hidden'] })) }
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', back));
// המסמכים המשפטיים נשארים קבצים רגילים (החנויות מקשרות אליהם), ובתוך האפליקציה הם נפתחים כמסך עם חזרה, בלי לטעון דף חדש
const DOCS = /^(privacy|terms|cancel|accessibility|contact)\.html(?:#([\w-]+))?$/; let docs = [];
const docTo = h => { const t = h && [...$('docBody').querySelectorAll('[id]')].find(x => x.id === h); t ? t.scrollIntoView() : scroller('doc').scrollTop = 0 };
async function loadDoc() { const [, file, hash] = docs[docs.length - 1].match(DOCS);
  try { const r = await fetch(file + '.html'); if (!r.ok) throw new Error(r.status); const m = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('main'); m.querySelectorAll('script,style,nav.top').forEach(x => x.remove()); [...m.children].forEach(x => { if (x.tagName === 'IMG') x.remove() });
    $('docBody').replaceChildren(...m.childNodes); $('docEn').hidden = !$('docBody').querySelector('[id=en]'); docTo(hash) } catch (e) { console.warn('doc', e && e.message); location.href = file + '.html' } }
function openDoc(href) { docs = state.screen === 'doc' ? [...docs, href] : [href]; $('docBody').replaceChildren(); if (state.screen !== 'doc') show('doc'); return loadDoc() }
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href'); if (DOCS.test(h)) { e.preventDefault(); openDoc(h) } else if (h[0] === '#' && $('docBody').contains(a)) { e.preventDefault(); docTo(h.slice(1)) } });
$('docEn').onclick = () => docTo('en');
addEventListener('resize', () => { clearTimeout(state.rz); state.rz = setTimeout(() => { if (state.screen && state.screen !== 'drive') show(state.screen) }, 150) });

// כפתור "חזרה" של הטלפון: מסך שאינו הבית מוסיף צעד אחד להיסטוריה, וחזרה מפעילה את כפתור החזרה של המסך. בנסיעה היא פותחת הפסקה
const ROOT = { home: 1, onboard: 1 }; let deep = false, skipPop = 0;
// באפליקציה המותקנת לא סומכים על ההיסטוריה של הדפדפן: היא מדלגת על צעדים שנוספו בלי נגיעה במסך. כפתור החזרה מגיע ישר מהטלפון, ובבית הוא יוצא מהאפליקציה
const CAP = window.Capacitor, backNative = !!(CAP && CAP.addListener && CAP.isNativePlatform && CAP.isNativePlatform());
if (backNative) CAP.addListener('App', 'backButton', () => { const modal = ['howto', 'ttModal', 'pause'].some(id => !$(id).hidden); if (ROOT[state.screen] && !modal) nat('App', 'minimizeApp'); else goBack() });
function hist(id) { if (backNative) return; try { if (ROOT[id]) { if (deep) { deep = false; skipPop++; history.back() } } else if (!deep) { deep = true; history.pushState({ testi: 1 }, '') } } catch (e) { } }
addEventListener('popstate', () => { if (skipPop) { skipPop--; return } deep = false;
  goBack();
  if (!ROOT[state.screen]) hist(state.screen) });

// ---------- בית
function drawHome() {
  const nx = nextLesson(), d = store.d; maps.home = maps.home || new MapView($('homeMap'), id => id === 'test' ? openTest() : openLesson(id));
  $('hDays').textContent = daysTxt() || 'מתי הטסט?';
  if (nx) { const m = lessonMeta(nx), i = LESSONS.indexOf(nx); $('hKick').textContent = d.drives ? 'היעד הבא' : 'מתחילים כאן'; $('hTitle').textContent = nx.title; $('hMeta').textContent = `${m.min} דקות · ${Sc.STAGES[lvOf(nx)].name} · שיעור ${i + 1} מתוך ${LESSONS.length}` }
  else { $('hKick').textContent = 'סיימת את כל השיעורים'; $('hTitle').textContent = 'טסט מלא'; $('hMeta').textContent = 'מסלול אקראי בכל העיר, עם חניה בסוף' }
  const sheet = $('homeSheet'), vis = visRect($('homeMap'), sheet), c = nx ? lessonPin(nx) : TEST_PIN, start = nx ? nodePt(nx.route[0]) : TEST_PIN;
  const w = Math.max(430, Math.min(640, vis.w * 1.25)); maps.home.fit([c[0] - w / 2, c[1] - w * vis.h / vis.w / 2, w, w * vis.h / vis.w], vis);
  // הסיכות בגודל קבוע על המסך, אז בהתרחקות הן היו עולות זו על זו. מציירים לפי חשיבות, ומי שאין לו מקום הופך לנקודה עד שמתקרבים
  maps.home.overlay(u => { const used = [], fits = (p, w, h) => { const b = [p[0], p[1], w * u, h * u]; if (used.some(q => Math.abs(q[0] - b[0]) < q[2] + b[2] && Math.abs(q[1] - b[1]) < q[3] + b[3])) return false; used.push(b); return true };
    const dot = p => `<circle cx="${p[0]}" cy="${p[1]}" r="${5 * u}" fill="${MAPC.red}" stroke="${MAPC.ink}" stroke-width="${2 * u}"/>`;
    const lp = LESSONS.map((l, i) => { const [kind, lab] = pinKind(l, i); return { l, i, kind, lab, p: lessonPin(l) } }).sort((a, b) => (b.kind === 'now') - (a.kind === 'now'));
    let dots = '', s = ''; const put = o => { if (fits(o.p, o.kind === 'now' ? 33 : 25, o.kind === 'now' ? 33 : 25)) s += pin(o.kind, o.p[0], o.p[1], o.lab, u, `data-lesson="${o.l.id}" role="button" tabindex="0" aria-label="שיעור ${o.i + 1}: ${o.l.title}${o.kind === 'done' ? ' (הושלם)' : ''}"`); else dots += dot(o.p) };
    if (nx) put(lp.shift());
    if (fits(TEST_PIN, 43, 24)) s += pin('test', TEST_PIN[0], TEST_PIN[1], 'טסט', u, 'data-lesson="test" role="button" tabindex="0" aria-label="טסט מלא"'); else dots += dot(TEST_PIN);
    const car = fits(start, 32, 32); lp.forEach(put);
    return (car ? pin('halo', start[0], start[1], '', u * .75) : '') + dots + s + (car ? puck(start[0], start[1], u) : '') });
}
$('btnGo').onclick = () => { const nx = nextLesson(); nx ? openLesson(nx.id) : openTest() };
$('hDays').onclick = () => { show('account'); $('setDate').focus() };
// כל השיעורים: רשימה אנכית, כל שורה עם מצב כתוב במילים
function drawLessons() { const d = store.d, nx = nextLesson(), done = LESSONS.filter(isDone).length;
  $('btnPassL').hidden = Pay.unlocked();
  $('lesKick').textContent = `${done} מתוך ${LESSONS.length} הושלמו`;
  $('lesList').innerHTML = UNITS.map((u, ui) => { const ls = LESSONS.filter(l => l.unit === u.id), dn = ls.filter(isDone).length;
    return `<li class="unit"><h2>${ui + 1}. ${u.title}</h2><small>${u.sub} · ${dn} מתוך ${ls.length}</small><ul class="lessons">` + ls.map(l => { const i = LESSONS.indexOf(l), [k, lab] = pinKind(l, i), m = lessonMeta(l), shut = !lessonOpen(l), stt = shut ? 'בפס' : k === 'done' ? 'הושלם' : nx && nx.id === l.id ? 'הבא בתור' : ''; return `<li><button data-l="${l.id}">${signSvg(k, lab)}<span><b>${l.title}</b><small>${m.min} דקות · ${m.what}</small>${lvOf(l) && !isDone(l) ? `<small class="stg">${stageDots(lvOf(l))} שלב ${lvOf(l)} מתוך 3 עבר</small>` : ''}</span>${stt ? `<em class="${shut ? 'shut' : k}">${stt}</em>` : ''}</button></li>` }).join('') + '</ul></li>' }).join('');
  $('lesList').querySelectorAll('button').forEach(b => b.onclick = () => openLesson(b.dataset.l)) }
// תמרורים: ספר עם ציור והסבר, ותרגול קצר של זיהוי. כל התמרורים כאן מופיעים בנסיעות
const signFig = k => `<img src="${signImg(k)}" alt="">`;
function drawSigns() { $('signBook').innerHTML = Object.entries(GROUPS).map(([g, t]) => `<h2>${t}</h2><ul class="signs">` + Object.entries(SIGNS).filter(([, x]) => x[2] === g).map(([k, x]) => `<li>${signFig(k)}<div><b>${x[0]}</b><span>${x[1]}</span></div></li>`).join('') + '</ul>').join(''); $('quiz').hidden = true; $('signBook').hidden = $('btnQuiz').hidden = false; scroller('signs').scrollTop = 0 }
const quiz = { q: [], i: 0, ok: 0 }, mix = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };
function startQuiz() { quiz.q = mix(Object.keys(SIGNS)).slice(0, 10); quiz.i = quiz.ok = 0; $('signBook').hidden = $('btnQuiz').hidden = true; $('quiz').hidden = false; drawQuiz(); document.querySelector('#signs .page').scrollTop = 0 }
function drawQuiz() { const el = $('quiz'), k = quiz.q[quiz.i];
  if (!k) { el.innerHTML = `<h2>${quiz.ok} מתוך ${quiz.q.length} נכונות</h2><p>${quiz.ok === quiz.q.length ? 'מצוין. עכשיו לזהות אותם בנסיעה.' : 'כדאי לעבור שוב על הרשימה ולנסות עוד פעם.'}</p><button class="pill ink wide" id="qAgain">עוד סיבוב</button><button class="lnk" id="qBook">לרשימת התמרורים</button>`; $('qAgain').onclick = startQuiz; $('qBook').onclick = drawSigns; return }
  const opts = mix([k, ...mix(Object.keys(SIGNS).filter(x => x !== k)).slice(0, 3)]);
  el.innerHTML = `<small>${quiz.i + 1} מתוך ${quiz.q.length}</small><img class="qimg" src="${signImg(k)}" alt="תמרור לזיהוי"><div class="qopts">` + opts.map(o => `<button data-o="${o}">${SIGNS[o][0]}</button>`).join('') + '</div><p id="qFb" role="status"></p>';
  el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const good = b.dataset.o === k; if (good) quiz.ok++; el.querySelectorAll('[data-o]').forEach(x => { x.disabled = true; if (x.dataset.o === k) x.classList.add('ok') }); if (!good) b.classList.add('no');
    $('qFb').textContent = (good ? 'נכון. ' : 'לא הפעם. ') + SIGNS[k][1]; const n = document.createElement('button'); n.className = 'pill ink wide'; n.textContent = quiz.i + 1 < quiz.q.length ? 'הבא' : 'סיום'; n.onclick = () => { quiz.i++; drawQuiz() }; el.append(n); n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }) }) }
$('btnQuiz').onclick = startQuiz; $('btnSigns').onclick = () => { drawSigns(); show('signs') };
$('btnRules0').onclick = () => { drawRules(); show('rules') }; $('btnFacts').onclick = () => show('facts');
$('btnSettings').onclick = () => show('settings');
function drawSettings() { $('setAssist').checked = store.d.easy; $('setVoice').checked = store.d.voice; $('setGyro').checked = store.d.gyro; $('setBig').checked = !!store.d.big; $('resetAsk').hidden = true }

// ---------- שיעור
// בכל פתיחה של שיעור מוגרל מסלול חדש באותו אזור, עם אותן דרישות. אם אין כזה, נשארים עם מסלול ברירת המחדל
function freshRoute(l) { const r = genRoute(l.n, { ...lessonOpt(l), starts: nearNodes(l.route[0], 2), tries: 260 }); return r && !r.miss ? [...r] : l.route }
const stageDots = n => `<i class="dots" aria-hidden="true">${[1, 2, 3].map(k => `<b class="${k <= n ? 'on' : ''}"></b>`).join('')}</i>`;
function openLesson(id, stage) { state.lesson = L(id); state.stage = stage || Math.min(3, lvOf(state.lesson) + 1); state.lroute = freshRoute(state.lesson); $('lAssist').checked = store.d.easy; show('lesson') }
function drawLesson() {
  const l = state.lesson, route = state.lroute || l.route, i = LESSONS.indexOf(l), m = lessonMeta(l), pts = lessonPath(route, l.park);
  { const b = $('btnDrive'), open = lessonOpen(l); b.firstChild.textContent = open ? 'יוצאים' : 'פתיחה עם פס הכנה'; b.classList.toggle('green', open); b.classList.toggle('yel', !open) }
  drawStages();
  $('lKick').textContent = `שיעור ${i + 1} · ${m.min} דקות`; $('lTitle').textContent = l.title; $('lWhy').textContent = l.why; $('lSigns').innerHTML = l.signs.map(k => `<li>${signFig(k)}<span>${SIGNS[k][0]}</span></li>`).join(''); $('lRules').innerHTML = l.rules.map(r => `<li>${r}</li>`).join('');
  maps.lesson = maps.lesson || new MapView($('lessonMap')); maps.lesson.fit(boundsOf(pts, 110), visRect($('lessonMap'), $('lessonSheet')));
  maps.lesson.overlay(u => { let s = stroke(ptsD(pts), MAPC.blue, 9 * u); route.slice(1, -1).forEach(n => { s += `<circle cx="${NODES[n].x}" cy="${NODES[n].y}" r="${5.5 * u}" fill="#fff" stroke="${MAPC.ink}" stroke-width="${2.5 * u}"/>` });
    const e = pts[pts.length - 1]; return s + pin(l.park ? 'park' : 'end', e[0], e[1], '', u * (l.park ? .62 : .8)) + puck(pts[0][0], pts[0][1], u * .9, 'look') });
}
function drawStages() { const lv = lvOf(state.lesson); $('lStages').innerHTML = Sc.STAGES.map(s => `<button role="radio" aria-checked="${s.n === state.stage}" data-s="${s.n}"><b>${s.n}. ${s.name}</b><small>${s.n <= lv ? 'עבר' : s.n === lv + 1 ? 'הבא' : 'אפשר לדלג לכאן'}</small></button>`).join(''); $('lStageSub').textContent = Sc.STAGES[state.stage - 1].sub + '.';
  $('lStages').querySelectorAll('button').forEach(b => b.onclick = () => { state.stage = +b.dataset.s; drawStages(); $('lStages').querySelector('[aria-checked=true]').focus({ preventScroll: true }) }) }
$('lAssist').onchange = e => { store.d.easy = e.target.checked; store.save() };
$('btnDrive').onclick = () => { const l = state.lesson; if (!lessonOpen(l)) return openPass(); goFull(); const sg = state.stage; startDrive({ mode: sg === 3 ? 'test' : 'lesson', hints: sg === 1, route: state.lroute || l.route, sky: ['', '', 'cloud', 'morn'][Math.floor(Math.random() * 4)], ...simOpts(l), ...(sg > 1 ? { teach: false } : {}), demo: sg === 1 && l.teach && !lvOf(l), intro: lessonIntro(l) }, { lesson: l, stage: sg, title: l.title }) };

// ---------- טסט
// סוג הטסט נבחר בשורת הכפתורים. "הגרלה" בוחרת סוג אקראי בכל התנעה
const TTYPES = [...TESTS, { id: 'rand', lv: 'mid', title: 'הגרלה', sub: 'סוג טסט אקראי בכל פעם', n: 13, park: 'any' }];
const ttype = () => TTYPES.find(t => t.id === store.d.ttype) || TTYPES.find(t => t.id === (Pay.unlocked() ? 'full' : FREE_TEST));
function drawTestType() { const t = ttype(); $('tKick').textContent = t.title; $('tMin').textContent = testMinutes(t); $('tSub').textContent = t.sub;
  $('tTypeName').textContent = t.title;
  // טסט נעול: במקום התנעה יש כפתור לפס, עם הסבר למה
  const open = testOpen(t.id); $('test').classList.toggle('shut', !open); $('btnIgnite').hidden = !open; $('tShut').hidden = open; $('tShutTxt').textContent = t.id === FREE_TEST ? 'הטסט החינמי של היום כבר נוצל. מחר יש עוד אחד, ועם פס הכנה אין הגבלה.' : 'הטסט הזה נפתח עם פס הכנה. בחינם יש טסט קצר אחד בכל יום.';
  $('tTypes').querySelectorAll('button').forEach(b => { const on = b.dataset.t === t.id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.querySelector('em').hidden = Pay.unlocked() || b.dataset.t === FREE_TEST }) }
$('tTypes').innerHTML = LEVELS.map(([lv, name]) => `<h3>${name}</h3>` + TTYPES.filter(t => t.lv === lv).map(t => `<button role="radio" data-t="${t.id}"><b>${t.title}<em>בפס</em></b><small>${t.sub}</small></button>`).join('')).join('');
function closeTT() { $('ttModal').hidden = true; try { $('btnTType').focus({ preventScroll: true }) } catch (e) { } }
$('tTypes').querySelectorAll('button').forEach(b => b.onclick = () => { store.d.ttype = b.dataset.t; store.save(); drawTestType(); closeTT() });
$('btnTType').onclick = () => { $('ttModal').hidden = false; const on = $('tTypes').querySelector('.on') || $('tTypes').firstElementChild; on.scrollIntoView({ block: 'center' }); try { on.focus({ preventScroll: true }) } catch (e) { } };
$('btnTTClose').onclick = closeTT;
const openTest = () => show('test');
function drawTest() { $('tAssist').checked = store.d.easy; const t = store.d.tests[store.d.tests.length - 1], b = $('tLast'); b.hidden = !(t && store.d.last && store.d.last.mode === 'test'); if (t) b.textContent = 'הטסט האחרון: ' + (t.pass ? 'עברת' : 'לא עברת'); drawTestType() }
$('tAssist').onchange = e => { store.d.easy = e.target.checked; store.save() };
function openLast() { const l = store.d.last; if (!l) return; state.res = l.res; state.ctx = { title: l.title || 'טסט מלא', mode: l.mode, lesson: l.lessonId ? L(l.lessonId) : null, stage: l.stage || 1, when: l.when }; state.cfg = l.cfg; show('report') }
$('tLast').onclick = $('btnLast').onclick = openLast;
function testCfg() { let t = ttype(); if (t.id === 'rand') { const c = TESTS.filter(x => x.id !== 'weak' && x.id !== 'long' && x.id !== 'cross' && x.id !== 'daily'); t = c[Math.floor(Math.random() * c.length)] }
  const opt = { need: t.need, max: t.max, w: t.w };
  if (t.id === 'weak') { const top = Object.entries(store.d.weak).sort((a, b) => b[1].n - a[1].n).map(([k]) => WEAK2F[k]).filter(Boolean).slice(0, 4); if (top.length) { opt.w = { S: [.3, 3] }; for (const f of top) opt.w[f] = [5, 4] } }
  // כל טסט יוצא מאזור אחר בעיר, ובין כמה מסלולים אפשריים נבחר זה שהכי פחות דומה לטסטים האחרונים.
  // הטסט היומי מוגרל מהתאריך, ולכן הוא זהה אצל כולם
  const R = t.id === 'daily' ? rng([...today()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)) : Math.random, all = t.zone ? zoneNodes(t.zone) : Object.keys(NODES), old = store.d.recent || [];
  let route = null, bs = -1e9; for (let k = 0; k < (t.id === 'daily' ? 1 : 3); k++) { let r = null; for (let q = 0; q < 6 && (!r || r.miss); q++) { const c = all[Math.floor(R() * all.length)], near = new Set(nearNodes(c, 3)); const x = genRoute(t.n, { ...opt, rand: R, tries: 160, starts: q < 4 ? all.filter(id => near.has(id)) : all }); if (x && (!r || x.miss < r.miss)) r = x }
    if (!r) continue; const sc = -r.miss * 100 - r.filter(id => old.includes(id)).length; if (sc > bs) { bs = sc; route = r } }
  route = route || genRoute(t.n, { ...opt, tries: 2000 }); if (t.id !== 'daily') { store.d.recent = [...route, ...old].slice(0, 60); store.save() }
  t = shake(t, R); const park = t.park === 'any' ? (R() < .5 ? 'par' : 'perp') : t.park;
  return { cfg: { mode: 'test', route: [...route], ...simOpts(t), park }, title: t.title } }
function startTest() { const id = ttype().id; if (!testOpen(id)) return openPass(); goFull(); const t = testCfg(); startDrive(t.cfg, { title: t.title, tid: id }) }
$('btnShut').onclick = () => openPass();
{ const b = $('btnIgnite'); let t0 = 0, raf = 0; const stop = () => { cancelAnimationFrame(raf); t0 = 0; b.style.setProperty('--p', 0) };
  const tick = () => { const p = Math.min(1, (performance.now() - t0) / 650); b.style.setProperty('--p', p); if (p >= 1) { stop(); startTest() } else raf = requestAnimationFrame(tick) };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.remove('nudge'); t0 = performance.now(); tick() }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, () => { if (t0 && t === 'pointerup') { void b.offsetWidth; b.classList.add('nudge'); try { navigator.vibrate && navigator.vibrate(30) } catch (_) { } } stop() }));
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startTest() } }) }

// ---------- נהיגה
// באפליקציה המותקנת (Capacitor) נועלים את המסך לרוחב בזמן נסיעה ומשחררים בסיום. בדפדפן זה נעשה דרך מסך מלא
const nat = (plugin, method, opts) => { try { const C = window.Capacitor; if (C && C.nativePromise && (!C.isNativePlatform || C.isNativePlatform())) return C.nativePromise(plugin, method, opts || {}).catch(() => { }) } catch (e) { } return null };
let wake = null; function keepAwake(b) { try { if (b) { if (!wake && navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { wake = w; w.addEventListener('release', () => { if (wake === w) wake = null }) }).catch(() => { }) } else if (wake) { wake.release().catch(() => { }); wake = null } } catch (e) { } }
function goFull() { keepAwake(true); if (nat('ScreenOrientation', 'lock', { orientation: 'landscape' })) return; try { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.then) p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { })).catch(() => { }) } catch (e) { } }
// באייפון צריך אישור לחיישן התנועה, ומותר לבקש אותו רק מתוך לחיצה רגילה. לחיצה ארוכה על "התנעה" לא נחשבת, ולכן מבקשים בכל לחיצה במסך הטסט או בנסיעה עד שמתקבלת תשובה
let motion = ''; function askMotion() { if (motion || !store.d.gyro || !['test', 'drive'].includes(state.screen)) return; const D = window.DeviceOrientationEvent; if (!D || !D.requestPermission) { motion = 'free'; return }
  motion = 'asking'; const drv = state.drive, was = !!(drv && drv.running); if (was) drv.pause(true);
  const back = () => { if (was && state.drive === drv && $('pause').hidden && $('howto').hidden) resumeDrive() };
  D.requestPermission().then(r => { motion = r; if (r === 'granted') { if (state.drive) state.drive.gyroOn() } else toast('בלי אישור לחיישן התנועה מסתכלים במראות בכפתורים או בגרירה על המסך.'); back() }).catch(() => { motion = ''; back() }) }
document.addEventListener('click', askMotion);
function exitFull() { keepAwake(false); if (nat('ScreenOrientation', 'unlock')) return; try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock() } catch (e) { } try { if (document.fullscreenElement) document.exitFullscreen().catch(() => { }) } catch (e) { } }
const portraitMq = matchMedia('(orientation:portrait) and (pointer:coarse)');
async function startDrive(cfg, ctx) {
  // הנסיעה הקודמת נסגרת לפני הטעינה, כדי שסיום מושהה שלה לא יסגור את החדשה
  if (state.drive) { const old = state.drive; state.drive = null; old.dispose() }
  state.run = { ...ctx, mode: cfg.mode, when: Date.now() }; if (!ctx.retry) { state.cfg = cfg; state.ctx = state.run; stack = stack.filter(x => x !== 'stopped' && x !== 'report' && x !== 'retry') } show('drive'); $('loading').hidden = false; $('howto').hidden = true;
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
  // אם התלת מימד לא נפתח במכשיר (אין WebGL, נגמר הזיכרון), חוזרים למפה עם הסבר במקום להיתקע על מסך הטעינה
  try { const { createDrive, prepare } = await import('./sim.js'); await prepare(cfg);
    if (state.screen !== 'drive') { $('loading').hidden = true; return }
    const make = () => createDrive({ ...cfg, assist: !!store.d.easy, voice: store.d.voice, gyro: store.d.gyro, bot: DEBUG }, { onFinish: finishDrive, onQuit: () => pauseDrive(true) });
    let drv = state.drive = make(); if (drv.heavy()) { state.drive = null; drv.dispose(); await prepare(cfg); if (state.screen !== 'drive') { $('loading').hidden = true; return } drv = state.drive = make() } // טלפון חלש: העולם נבנה שוב בגרפיקה קלה, לפני שיוצאים
    if (DEBUG) window.__drive = drv;
    const cv = $('simRoot').querySelector('canvas'); if (cv) cv.addEventListener('webglcontextlost', e => { if (state.drive !== drv) return; e.preventDefault(); quitDrive(); toast('התצוגה התלת ממדית נסגרה על ידי המכשיר. אפשר להתחיל את הנסיעה מחדש.') });
  } catch (e) { console.error(e); $('loading').hidden = true; quitDrive(); toast('לא הצלחנו לפתוח את הנסיעה במכשיר הזה. כדאי לסגור אפליקציות אחרות ולנסות שוב.'); return }
  $('loading').hidden = true;
  const begin = () => { if (!state.drive) return; if (portraitMq.matches) { const h = () => { if (!portraitMq.matches) { portraitMq.removeEventListener('change', h); setTimeout(begin, 500) } }; portraitMq.addEventListener('change', h); return } state.drive.start() };
  $('pause').hidden = true;
  if (store.d.seenHow !== 2) openHow(() => { store.d.seenHow = 2; /* ההגה השתנה, אז ההסבר מופיע שוב פעם אחת */ store.save(); begin() }); else begin();
}
// "איך נוהגים" נפתח מכל מקום: בתחילת נסיעה, מכפתור העזרה, מההפסקה ומההגדרות
function openHow(then) { const h = $('howto'); h.hidden = false; h.querySelector('ol').scrollTop = 0; $('btnHowGo').textContent = state.screen === 'drive' ? 'הבנתי, נוסעים' : 'הבנתי'; $('btnHowGo').onclick = () => { h.hidden = true; then && then() }; $('btnHowGo').focus({ preventScroll: true }) }
// הפסקה: עוצרת את הסימולציה. יציאה למפה רק אחרי אישור, כדי שלחיצה בטעות לא תמחק נסיעה
function pauseDrive(showCard) { if (!state.drive || state.screen !== 'drive') return; state.drive.pause(true); if (showCard && $('howto').hidden) { $('pause').hidden = false; $('btnResume').focus({ preventScroll: true }) } }
function resumeDrive() { $('pause').hidden = true; if (state.drive && !portraitMq.matches) state.drive.pause(false) }
$('btnResume').onclick = resumeDrive;
$('btnPauseHow').onclick = () => { $('pause').hidden = true; openHow(resumeDrive) };
$('btnPauseQuit').onclick = () => { $('pause').hidden = true; quitDrive() };
portraitMq.addEventListener('change', () => { if (!state.drive || state.screen !== 'drive') return; if (portraitMq.matches) state.drive.pause(true); else if ($('pause').hidden && $('howto').hidden) state.drive.pause(false) });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseDrive(true); else if (state.drive) keepAwake(true) });
addEventListener('contextmenu', e => { if (!e.target.closest('input,a,.page')) e.preventDefault() });
function endDrive() { const drv = state.drive; state.drive = null; window.__drive = null; if (drv) { try { drv.dispose() } catch (e) { console.error(e) } } exitFull() }
// הודעה קצרה שנעלמת לבד, נקראת גם על ידי קורא מסך
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(state.toastT); state.toastT = setTimeout(() => { t.hidden = true }, 7000) }
$('toast').onclick = () => { $('toast').hidden = true };
function quitDrive() { $('pause').hidden = true; $('howto').hidden = true; endDrive(); state.run = null; show(stack[stack.length - 1]) }
$('rotQuit').onclick = quitDrive;
function finishDrive(res) {
  endDrive(); const d = store.d, ctx = state.run || state.ctx; state.run = null; if (ctx.retry) return finishRetry(res, ctx); d.drives++;
  const g = Sc.grade({ errs: res.errs, sec: res.time, complete: res.complete, good: res.good }); res.pass = ctx.lesson ? Sc.stagePass(ctx.lesson.id, ctx.stage || 1, res.errs, g, res.complete) : g.pass;
  if (ctx.tid === FREE_TEST && !Pay.unlocked()) d.freeDay = today();
  if (ctx.lesson) { const r = d.lessons[ctx.lesson.id] || { n: 0, pass: 0, lv: 0 }; r.n++; if (res.pass) { r.pass++; r.lv = Math.max(r.lv || 0, ctx.stage || 1) } d.lessons[ctx.lesson.id] = r }
  else { d.tests.push({ t: Date.now(), pass: res.pass, n: res.n, time: Math.round(res.time), pts: g.pts, limit: g.limit }); d.tests = d.tests.slice(-20) }
  for (const e of res.edges) if (e.clean) d.edges[e.id] = 1; else if (d.edges[e.id] !== 1) d.edges[e.id] = 0;
  for (const e of res.errs) { if (e.k === 'wr') continue; const w = d.weak[e.k] || { n: 0 }; w.n++; w.txt = e.txt.replace(/\d+/g, m => m); w.x = Math.round(e.x); w.z = Math.round(e.z); w.street = e.street; d.weak[e.k] = w }
  res.path = res.path.map(p => [Math.round(p[0]), Math.round(p[1])]); res.errs.forEach(e => { e.x = Math.round(e.x); e.z = Math.round(e.z); e.t = Math.round(e.t) });
  d.last = { res, mode: ctx.mode, title: ctx.title, lessonId: ctx.lesson ? ctx.lesson.id : null, stage: ctx.stage || 0, cfg: cleanCfg(state.cfg), when: ctx.when }; store.save(); state.res = res;
  stack.length = 1; show(res.stopped ? 'stopped' : 'report');
}

const ivTxt = (e, mode) => !e.iv ? '' : (mode === 'test' ? 'הבוחן ' : 'המורה ') + (e.iv === 'b' ? 'בלם במקומך' : 'תפס את ההגה');
// ---------- עצירת טסט
function drawStopped() {
  const res = state.res, e = res.errs.find(x => x.sev === 'x') || res.errs[res.errs.length - 1], rule = RULES[e.k], f = Sc.fatalOf(e), rt = retryOf(e);
  $('btnRetry').textContent = rt ? 'לתקן את הקטע הזה' : 'ניסיון נוסף'; $('btnRetry').onclick = () => rt ? openRetry(res.errs.indexOf(e)) : againDrive();
  $('sForm').hidden = !f; $('sForm').textContent = f ? 'בטופס הבוחן זה מכשיל תמיד: ' + Sc.FATAL[f] : '';
  $('sHead').innerHTML = (state.ctx.mode === 'test' ? 'הטסט' : 'השיעור') + '<br>נעצר.'; $('sWhen').textContent = `דקה ${mmss(e.t)} · ${e.street}`; $('sTxt').textContent = (e.iv ? ivTxt(e, state.ctx.mode) + ': ' : '') + e.txt; $('sTip').textContent = rule ? rule[1] : '';
  const r = $('sMap').getBoundingClientRect(), w = 320, h = w * (r.height || 118) / (r.width || 342); $('sMap').innerHTML = mapSvg(pin('stop', e.x, e.z, '', .8), [e.x - w / 2, e.z - h / 2, w, h]);
}
const againDrive = () => { const l = state.ctx.lesson; if (!l) return startTest(); if (!lessonOpen(l)) return openPass(); goFull(); startDrive(state.cfg, state.ctx) };
$('btnFull').onclick = () => { stack.length = 1; show('report') };

// ---------- דוח
function drawReport() {
  const res = state.res, ctx = state.ctx, dt = new Date(ctx.when || Date.now()), l = ctx.lesson, sg = ctx.stage || 1, scored = !l || sg === 3;
  const g = Sc.grade({ errs: res.errs, sec: res.time, complete: res.complete, good: res.good }), full = Pay.unlocked(), seen = full ? res.errs : res.errs.slice(0, 1), more = res.errs.length - seen.length;
  const v = $('rVerdict'); v.textContent = res.pass ? 'עברת.' : l ? 'עוד לא.' : 'לא עברת.'; v.className = 'verdict ' + (res.pass ? 'ok' : 'no');
  $('rKind').textContent = `${ctx.title} · ${dt.getDate()}.${dt.getMonth() + 1}`;
  const st = (b, t) => `<div><b>${b}</b><span>${t}</span></div>`;
  $('rStats').innerHTML = st(mmss(res.time), 'דקות נסיעה') + (scored ? st(`${g.pts}/${g.limit}`, 'נקודות מהמותר') + st(g.fatal.length, 'מכשילות') : st(res.errs.length, 'טעויות') + st(`${sg}/3`, 'שלב'));
  { const el = $('rGoal'); let t; if (!l) t = Sc.verdictWhy(g, res.complete); else { const G = Sc.goalsOf(l.id), miss = res.errs.find(e => G.includes(e.k)), nm = Sc.STAGES[sg - 1].name;
      t = res.pass ? (sg === 3 ? `"${l.title}" הושלם, גם מול הבוחן.` : `השלב "${nm}" עבר. עכשיו אותו נושא עם פחות עזרה.`) : !res.complete && !res.stopped ? 'הנסיעה לא הושלמה, אז השלב עוד מחכה.' : miss ? 'מה לתרגל שוב: ' + miss.txt + '.' : Sc.verdictWhy(g, res.complete) }
    el.hidden = false; el.className = 'goal ' + (res.pass ? 'ok' : 'no'); el.textContent = t }
  $('rForm').hidden = !scored || !g.topics.length; $('rTopics').innerHTML = g.topics.map(t => `<li><span>${t.name}</span><small class="${t.fatal ? 'x' : t.bad ? 'l' : 'ok'}">${[t.ok ? `נכון: ${t.ok}` : '', t.bad ? (t.bad === 1 ? 'טעות אחת' : t.bad + ' טעויות') : '', t.fatal ? 'מכשיל' : t.pts ? t.pts + ' נק׳' : ''].filter(Boolean).join(' · ')}</small></li>`).join('');
  const nth = {}; $('rList').innerHTML = seen.length ? seen.map((e, i) => { const r = RULES[e.k], it = g.items[i], n = nth[e.k] = (nth[e.k] || 0) + 1, can = !e.fixed && retryOf(e);
    const cost = e.k === 'wr' ? 'לא נחשב טעות בטסט' : it.fatal ? 'מכשיל תמיד' : it.pts + ' נק׳' + (n > 1 ? ', כי זה חזר' : '');
    return `<li><span class="n ${e.fixed ? 'g' : it.fatal ? 'h' : ''}">${e.fixed ? '✓' : i + 1}</span><div><b>${esc(e.txt)}</b><small>דקה ${mmss(e.t)} · ${esc(e.street)} · ${Sc.TOPICS[Sc.info(e.k)[0]]}${scored ? ' · ' + cost : ''}${e.iv ? ' · <b class="ivt">' + ivTxt(e, ctx.mode) + '</b>' : ''}</small>${r ? `<span>${r[1]}</span>` : ''}${e.fixed ? '<small class="okk">תיקנת את זה בתרגול חוזר</small>' : can ? `<button class="fix" data-i="${i}">לנסות שוב את הקטע</button>` : ''}</div></li>` }).join('')
    : `<li class="clean">נסיעה נקייה. אף טעות לא נרשמה.</li>`;
  $('rList').querySelectorAll('.fix').forEach(b => b.onclick = () => openRetry(+b.dataset.i));
  $('rMore').hidden = !more; $('rMoreTxt').textContent = more === 1 ? 'עוד טעות אחת בדוח המלא' : `עוד ${more} טעויות בדוח המלא`;
  $('rNote').hidden = !scored; $('rNote').textContent = 'הסעיפים ומה שמכשיל תמיד: מטופס הבוחן של משרד התחבורה (נוסח 2016). הנקודות והגבול הם של טסטי, כי המשקלים האמיתיים סודיים.';
  const fix = seen.findIndex(e => !e.fixed && retryOf(e)), nF = seen.filter(e => !e.fixed && retryOf(e)).length, first = res.errs.find(e => K2L[e.k]), bp = $('btnPractice'), ba = $('btnAgain');
  const go = (b, t, fn) => { b.textContent = t; b.onclick = fn }, again = () => { if (!l) openTest(); else openLesson(l.id, sg) };
  if (l && res.pass) { const nx = sg < 3 ? null : nextLesson(); go(bp, sg < 3 ? `שלב ${sg + 1}: ${Sc.STAGES[sg].name}` : nx ? 'השיעור הבא: ' + nx.title : 'טסט מלא', () => sg < 3 ? openLesson(l.id, sg + 1) : nx ? openLesson(nx.id) : openTest()); if (fix >= 0) go(ba, 'לתקן טעות', () => openRetry(fix)); else go(ba, 'נסיעה נוספת', again) }
  else if (fix >= 0) { go(bp, nF > 1 ? `לתקן את ${nF} הטעויות` : 'לתקן את הטעות', () => openRetry(fix)); go(ba, l ? 'נסיעה נוספת' : 'טסט נוסף', again) }
  else { const t = first ? L(K2L[first.k]) : nextLesson(); go(bp, first ? 'תרגול: ' + t.title : t ? 'השיעור הבא: ' + t.title : 'טסט מלא', () => t ? openLesson(t.id) : openTest()); go(ba, l ? 'נסיעה נוספת' : 'טסט נוסף', again) }
  maps.report = maps.report || new MapView($('reportMap')); const pts = res.path.length > 1 ? res.path : [res.path[0], [res.path[0][0] + 1, res.path[0][1] + 1]];
  maps.report.fit(boundsOf(pts, 120), visRect($('reportMap'), $('reportSheet')));
  maps.report.overlay(u => { let s = stroke(ptsD(pts), MAPC.blue, 8 * u); const a = pts[0], b = pts[pts.length - 1]; s += pin('start', a[0], a[1], '', u * .8) + pin('end', b[0], b[1], '', u * .8);
    res.errs.forEach((e, i) => { s += pin(Sc.fatalOf(e) ? 'errh' : 'err', e.x, e.z, i + 1, u * .72) }); return s });
}

// ---------- תיקון: חוזרים לקטע של הטעות, עם אותו מצב, עד שזה מצליח
const retryOf = e => state.cfg && state.cfg.route && e.edge && e.k !== 'wr' ? Sc.retryCfg(state.cfg, e, i => edgeBetween(state.cfg.route[i], state.cfg.route[i + 1]).id) : null;
function openRetry(i) { state.rt = { i, mode: 'brief' }; show('retry') }
function drawRetry() { const { i, mode, why } = state.rt, e = state.res.errs[i], left = (Pay.unlocked() ? state.res.errs : state.res.errs.slice(0, 1)).map((x, k) => [x, k]).filter(([x]) => !x.fixed && retryOf(x)), nx = left.find(([, k]) => k > i) || left[0];
  $('retry').classList.toggle('won', mode === 'ok'); $('qKick').textContent = mode === 'brief' ? `${e.street} · דקה ${mmss(e.t)}` : mode === 'ok' ? 'אותו קטע, בלי הטעות' : why || 'אותו קטע, ושוב אותה טעות';
  $('qTitle').textContent = mode === 'brief' ? 'חוזרים לקטע.' : mode === 'ok' ? 'תיקנת.' : 'עוד לא.'; $('qTxt').textContent = e.txt; $('qHow').innerHTML = Sc.info(e.k)[3].map(t => `<li>${t}</li>`).join('');
  $('qImg').src = `img/testi-mascot-${mode === 'ok' ? 'happy' : mode === 'bad' ? 'oops' : 'look'}.svg`; $('qHowH').textContent = mode === 'ok' ? 'זה מה שעבד' : 'מה עושים הפעם';
  const b = $('btnFix'), o = $('btnFixBack'); if (mode === 'ok') { b.textContent = nx ? 'לטעות הבאה' : 'לדוח'; b.onclick = () => nx ? openRetry(nx[1]) : toReport() } else { b.textContent = mode === 'brief' ? 'נוסעים' : 'עוד ניסיון'; b.onclick = driveRetry }
  o.textContent = 'לדוח'; o.hidden = mode === 'ok' && !nx; o.onclick = toReport }
function toReport() { stack = stack.filter(x => x !== 'retry' && x !== 'stopped' && x !== 'report'); show('report') }
function driveRetry() { if (state.ctx.lesson && !lessonOpen(state.ctx.lesson)) return openPass(); const i = state.rt.i, c = retryOf(state.res.errs[i]); if (!c) return toReport(); goFull(); startDrive(c, { retry: 1, i, title: 'תיקון' }) }
function finishRetry(res, ctx) { const e = state.res.errs[ctx.i], ok = Sc.retryOk(e.k, res.errs, res.complete), other = !ok && !res.errs.some(x => x.k === e.k) && res.errs.find(x => Sc.fatalOf(x));
  if (ok) { e.fixed = 1; const d = store.d, w = d.weak[e.k]; if (w && --w.n <= 0) delete d.weak[e.k]; if (d.last) d.last.res = state.res; store.save() }
  state.rt = { i: ctx.i, mode: ok ? 'ok' : 'bad', why: other ? 'הפעם קרה משהו אחר: ' + other.txt : !ok && !res.complete && !res.errs.length ? 'הקטע לא הושלם' : '' }; show('retry') }

// ---------- פס הכנה: מסך הרכישה
const heDate = d => d.toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
const pay = { pick: 'testi_pass_month', items: null, busy: false, msg: '' };
$('pasSeller').textContent = SELLER; $('pasSeller').hidden = !SELLER;
$('pasAge').onchange = () => { pay.msg = ''; drawPass() };
function openPass() { exitFull(); $('pasAge').checked = false; pay.msg = ''; show('pass'); if (Pay.sells && !Pay.active()) loadPasses() }
async function loadPasses() { pay.items = null; drawPass(); let got = []; try { got = await Pay.products() } catch (e) { console.warn('products', e && e.message) } pay.items = got; if (got.length && !got.some(x => x.pass.id === pay.pick)) pay.pick = got[0].pass.id; if (state.screen === 'pass') drawPass() }
function perMonth(x) { const { price, currencyCode } = x.item; if (!x.pass.months || !(price > 0)) return ''; try { return new Intl.NumberFormat('he-IL', { style: 'currency', currency: currencyCode || 'ILS', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(price / x.pass.months) + ' לחודש' } catch (e) { return '' } }
function drawPass() {
  const on = Pay.active(), items = pay.items || [], cur = items.find(x => x.pass.id === pay.pick);
  $('pasH').textContent = on ? 'הפס פעיל.' : 'כל העיר פתוחה.';
  $('pasSub').textContent = on ? `הכול פתוח עד ${heDate(Pay.endDate())}. אחר כך האפליקציה חוזרת למצב החינמי, וההתקדמות נשמרת. הפס לא מתחדש לבד.` : 'משלמים פעם אחת, מתכוננים לטסט, וזהו. הפס לא מתחדש לבד.';
  $('pasList').innerHTML = [`כל ${LESSONS.length} השיעורים, ולא רק 4 הראשונים`, `כל ${TESTS.length} סוגי הטסטים, בלי הגבלה`, 'נסיעה ברחובות האמיתיים של 46 ערים שיש בהן טסטים', 'דוח מלא על כל טעות אחרי כל נסיעה'].map(t => `<li>${t}</li>`).join('');
  $('pasSim').hidden = Pay.mode !== 'sim'; $('pasBuy').hidden = on || !Pay.sells; $('pasApp').hidden = on || Pay.sells;
  $('pasOpts').innerHTML = items.map(x => `<button role="radio" aria-checked="${x.pass.id === pay.pick}" class="${x.pass.id === pay.pick ? 'on' : ''}" data-p="${x.pass.id}"${pay.busy ? ' disabled' : ''}><span><b>${x.pass.name}</b><small>${x.pass.months ? ['הכי משתלם', perMonth(x)].filter(Boolean).join(': ') : x.pass.len}</small></span><strong>${esc(x.item.priceString)}</strong></button>`).join('');
  $('pasOpts').querySelectorAll('button').forEach(b => b.onclick = () => { pay.pick = b.dataset.p; drawPass(); $('pasOpts').querySelector('.on').focus({ preventScroll: true }) });
  const b = $('btnBuy'), gone = pay.items && !items.length; b.disabled = pay.busy || !pay.items; b.textContent = pay.busy ? 'רגע…' : !pay.items ? 'טוען מחירים…' : gone ? 'ניסיון נוסף' : `לקנות ${cur.pass.name} ב-${cur.item.priceString}`;
  $('btnRestore').disabled = $('pasAge').disabled = pay.busy;
  $('pasEnd').textContent = cur ? `בקנייה היום הפס פתוח עד ${heDate(new Date(Date.now() + cur.pass.days * 864e5))}.` : '';
  const D = Pay.deal(); $('pasDeal').hidden = !D || !Pay.sells;
  if (D) $('pasDealL').innerHTML = [['מה נקנה', `פס הכנה, ${D.pass.name} (${D.pass.len})`], ['מחיר', D.price || 'מופיע בקבלה מהחנות'], ['תאריך הקנייה', heDate(new Date(D.at))], [on ? 'פתוח עד' : 'הסתיים ב', heDate(Pay.endDate())], ['מספר עסקה', D.order], ['המוכר', SELLER]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  const m = pay.msg || (gone ? 'החנות לא זמינה כרגע. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.' : ''); if ($('pasMsg').textContent !== m) $('pasMsg').textContent = m;
}
function passDone() { pay.msg = ''; back(); toast(`הפס פעיל עד ${heDate(Pay.endDate())}. הכול פתוח.`) }
async function payStep(work, after) { if (pay.busy) return; pay.busy = true; pay.msg = ''; drawPass(); let r; try { r = await work() } catch (e) { console.warn('pay', e && e.message); r = 'error' } pay.busy = false; if (state.screen !== 'pass') return; if (Pay.active()) return passDone(); pay.msg = after(r); drawPass() }
$('btnBuy').onclick = () => { if (pay.items && !pay.items.length) return loadPasses(); if (!$('pasAge').checked) { pay.msg = 'לפני הקנייה מסמנים את התיבה למעלה.'; drawPass(); $('pasAge').focus(); return } payStep(() => Pay.buy(pay.pick), r => ({ cancel: 'הקנייה בוטלה ולא חויבת.', pending: 'הקנייה ממתינה לאישור, למשל של הורה. הפס ייפתח לבד ברגע שהיא תאושר.' })[r] || 'הקנייה לא הושלמה. אם חויבת, לוחצים על "שחזור רכישה" והפס ייפתח.') };
$('btnRestore').onclick = () => payStep(() => Pay.restore(), r => r === 'error' ? 'לא הצלחנו לשאול את החנות. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.' : 'לא נמצא פס פעיל בחשבון החנות הזה. אם קנית בחשבון אחר, מתחברים אליו בחנות ומנסים שוב.');
$('btnMore').onclick = () => openPass(); $('btnPassL').onclick = () => openPass(); $('btnPassS').onclick = () => openPass();
// הפס נפתח או נגמר בזמן שהאפליקציה פתוחה: מציירים מחדש את המסך. בנסיעה לא נוגעים
Pay.onChange(() => { if (state.screen === 'pass') { if (!pay.busy && Pay.active()) passDone() } else if (state.screen === 'lessons') drawLessons(); else if (state.screen === 'test') drawTestType(); else if (state.screen === 'account') drawAccount(); else if (['lesson', 'report'].includes(state.screen)) show(state.screen) });

// ---------- החשבון שלי: מה שנשמר במכשיר
function drawAccount() { const d = store.d, done = LESSONS.filter(isDone).length, on = Pay.active();
  $('acSum').innerHTML = d.drives ? [`נסיעות: ${d.drives}`, `שיעורים: ${done} מתוך ${LESSONS.length}`, `טסטים: ${d.tests.length}`].map(t => `<span>${t}</span>`).join('') : 'עוד לא יצאנו לנסיעה. השיעור הראשון מחכה בבית.';
  $('setDate').value = d.testDate || ''; $('btnPassS').hidden = !Pay.gated; $('acOpen').hidden = Pay.gated; $('btnRestore2').hidden = !Pay.sells || on;
  $('acPassH').textContent = on ? 'הפס פעיל' : 'הגרסה החינמית'; $('acPassT').textContent = on ? `הכול פתוח עד ${heDate(Pay.endDate())}. פרטי העסקה כאן.` : `${FREE_LESSONS.size} שיעורים וטסט קצר אחד ביום. עם פס הכנה הכול נפתח.` }
$('btnRestore2').onclick = () => { openPass(); $('btnRestore').click() };

// ---------- המפה שלי
function drawProgress() {
  const d = store.d, weak = Object.entries(d.weak).sort((a, b) => b[1].n - a[1].n).slice(0, 3);
  $('pPct').textContent = pctGreen() + '%';
  $('pWeak').innerHTML = weak.length ? weak.map(([, w]) => `<li><span>${esc(w.txt)}</span><small>${times(w.n)}</small></li>`).join('') : '<li><span>עוד אין נקודות חלשות. צא לנסיעה ראשונה.</span></li>';
  $('pUnits').innerHTML = UNITS.map(u => { const ls = LESSONS.filter(l => l.unit === u.id), n = ls.filter(isDone).length; return `<li><span>${u.title}</span><small>${n} מתוך ${ls.length}</small><i style="--p:${ls.reduce((a, l) => a + lvOf(l), 0) / ls.length / 3}"></i></li>` }).join('');
  const T = d.tests, won = T.filter(t => t.pass).length; $('pTestSum').textContent = T.length ? `עברת ${won} מתוך ${T.length}${T.length === 20 ? ' האחרונים' : ''}.` : 'עוד לא עשית טסט. אפשר להתחיל בטסט קצר.';
  $('pTests').innerHTML = T.slice(-5).reverse().map(t => { const x = new Date(t.t); return `<li><b class="${t.pass ? 'ok' : 'no'}">${t.pass ? 'עברת' : 'לא עברת'}</b><small>${x.getDate()}.${x.getMonth() + 1} · ${mmss(t.time)} דקות${t.limit ? ` · ${t.pts}/${t.limit} נק׳` : ''}</small></li>` }).join(''); $('btnLast').hidden = !d.last;
  const target = weak.length && K2L[weak[0][0]] ? L(K2L[weak[0][0]]) : nextLesson(), b = $('btnWeak'); b.textContent = weak.length && target ? 'תרגול: ' + target.title : target ? 'לשיעור הבא' : 'טסט מלא'; b.onclick = () => target ? openLesson(target.id) : openTest();
  maps.prog = maps.prog || new MapView($('progMap')); maps.prog.fit([BOUNDS.x0 + 60, BOUNDS.y0 + 60, BOUNDS.x1 - BOUNDS.x0 - 120, BOUNDS.y1 - BOUNDS.y0 - 120], visRect($('progMap'), $('progSheet')));
  maps.prog.overlay(u => { let s = ''; for (const e of drivable) if (d.edges[e.id] === 1) { const A = NODES[e.a], B = NODES[e.b]; s += `<path d="M${A.x} ${A.y}L${B.x} ${B.y}" stroke="${MAPC.green}" stroke-width="${e.wide ? 20 : 14}" stroke-linecap="round" fill="none"/>` }
    for (const [, w] of weak) s += pin('weak', w.x, w.z, '', u * .8); return s });
}
function drawRules() { const w = store.d.weak || {}, by = {}; for (const r of BOOK) (by[RULES[r[0][0]][0]] ||= []).push(r);
  $('ruleSum').textContent = `${BOOK.length} חוקים שהבוחן של טסטי בודק בכל נסיעה. מה שמסומן "מכשיל" מופיע בטופס הבוחן ברשימה של מה שמכשיל תמיד. הנקודות הן של טסטי, כי המשקלים האמיתיים סודיים.`;
  $('ruleList').innerHTML = Object.keys(CATS).filter(c => by[c]).map(c => `<h2>${CATS[c]}</h2><ul>` + by[c].map(([ks, t]) => { const inf = Sc.info(ks[0]), sv = inf[2] ? 'x' : inf[1] >= 4 ? 'h' : 'l'; const n = ks.reduce((a, k) => a + ((w[k] && w[k].n) || 0), 0); return `<li><i class="sv ${sv}"></i><div><b>${t}</b><em class="tag ${sv}">${inf[2] ? 'מכשיל' : inf[1] ? inf[1] === 1 ? 'נקודה אחת' : inf[1] + ' נקודות' : 'לא נחשב טעות'}</em><span class="t">${RULES[ks[0]][1]}</span>${n ? `<small>קרה לך ${n === 1 ? 'פעם אחת' : n + ' פעמים'}</small>` : ''}</div></li>` }).join('') + '</ul>').join('') }
$('factList').innerHTML = FACTS.map(([t, x]) => `<li><b>${t}</b><span>${x}</span></li>`).join('');

// ---------- הגדרות ופתיחה
$('setDate').onchange = e => { store.d.testDate = e.target.value || null; store.save() };
for (const [id, k] of [['setAssist', 'easy'], ['setVoice', 'voice'], ['setGyro', 'gyro']]) $(id).onchange = e => { store.d[k] = e.target.checked; store.save(); if (k === 'gyro') motion = '' };
const applyBig = () => document.body.classList.toggle('bigtxt', !!store.d.big); applyBig();
$('setBig').onchange = e => { store.d.big = e.target.checked; store.save(); applyBig() };
// עזרה תוך כדי נסיעה: עוצר את הסימולציה ומציג שוב את "איך נוהגים"
$('help').onclick = () => { if (!state.drive || !$('howto').hidden || !$('pause').hidden) return; state.drive.pause(true); openHow(resumeDrive) };
$('btnHow2').onclick = () => openHow();
$('btnReset').onclick = () => { $('resetAsk').hidden = false; $('resetAsk').scrollIntoView({ block: 'center' }); $('btnResetNo').focus({ preventScroll: true }) }; $('btnResetNo').onclick = () => { $('resetAsk').hidden = true };
$('btnResetYes').onclick = () => { const keep = { onboarded: 1 }; try { for (const k of Object.keys(localStorage)) if (k.startsWith('testi') && !k.startsWith('testi_pass')) localStorage.removeItem(k) } catch (e) { } store.load(); Object.assign(store.d, keep); store.save(); show('home') };
$('btnStart').onclick = () => { store.d.onboarded = 1; store.d.testDate = $('obDate').value || null; store.save(); show('home') };

addEventListener('pointerdown', V.unlock, true); addEventListener('keydown', V.unlock, true); V.init(); Pay.init();
(document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => { show(store.d.onboarded ? 'home' : 'onboard'); if (store.d.onboarded && new URLSearchParams(location.search).get('go') === 'pass') { history.replaceState(history.state, '', location.pathname); openPass() } }); // ?go=pass: מגיעים מעמוד הערים, כשהמסלול שנבחר נעול
if (DEBUG) window.__app = { store, show, openLesson, openTest, startDrive, startTest, testCfg, freshRoute, state, retryOf, openRetry, driveRetry, Sc, genRoute, LESSONS, TESTS, simOpts, drawLessons, drawSigns, Pay, openPass, finishDrive, openDoc, stack: () => [...stack] };
