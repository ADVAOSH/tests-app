// ההגה שעל המסך: מסובבים אותו באצבע כמו הגה, וכשעוזבים הוא חוזר לבד למרכז. משותף לשיעורים ולערים.
import { TURN } from './feel.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const WHEEL = '<svg viewBox="0 0 200 200" aria-hidden="true"><path id="whm" d="M0 -82 L-10 -99 L10 -99 Z"/><g id="whr"><circle cx="0" cy="0" r="76" class="rim"/><path d="M-70 4 Q0 -14 70 4 L66 20 Q34 16 20 34 L14 70 L-14 70 L-20 34 Q-34 16 -66 20 Z" class="spoke"/><circle cx="0" cy="14" r="15" class="hub"/><path d="M-12.500 -75 A76 76 0 0 1 12.500 -75" class="top"/></g></svg>'.replace('viewBox="0 0 200 200"', 'viewBox="-100 -100 200 200"');
export function createWheel(el, on) { if (!el.firstElementChild || !el.querySelector('#whr')) el.insertAdjacentHTML('afterbegin', WHEEL); const rot = el.querySelector('#whr'), mark = el.querySelector('#whm'); let pid = null, x = 0, y = 0, ang = 0, tb = -1e9, mid = false, shown = '', shownM = null;
  const W = { a: 0, auto: null }; // auto = ההגה של נהג הבדיקה
  on(el, 'contextmenu', e => e.preventDefault());
  const grab = e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId) } catch (_) { } pid = e.pointerId; x = e.clientX; y = e.clientY; const b = el.getBoundingClientRect(); mid = Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2) < b.width * .2; el.classList.add('on') }; on(el, 'pointerdown', grab);
  // אצבע שנחתה קצת מחוץ להגה עדיין תופסת את ההגה, ולא מזיזה את המבט
  W.near = e => { if (el.hidden || pid !== null) return false; const b = el.getBoundingClientRect(); if (!b.width || Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) > b.width * .95) return false; grab(e); return true };
  // סיבוב ההגה באצבע מזיז גם את הטלפון עצמו. בזמן הסיבוב, וקצת אחריו, תזוזת הטלפון לא נחשבת למבט
  W.busy = () => { const now = performance.now(); if (pid !== null && Math.abs(ang) > .1) tb = now; return now - tb < 800 };
  // האצבע גוררת את החישוק. מי שהתחיל ליד המרכז פשוט מזיז ימינה ושמאלה
  on(el, 'pointermove', e => { if (e.pointerId !== pid) return; const b = el.getBoundingClientRect(), R = b.width / 2, dx = e.clientX - x, dy = e.clientY - y, rx = x - b.left - R, ry = y - b.top - R, h = Math.hypot(rx, ry) || 1; ang = clamp(ang + (mid ? dx / (R * .8) : (rx * dy - ry * dx) / h / Math.max(h, R * .6)), -TURN, TURN); x = e.clientX; y = e.clientY; tb = performance.now() });
  const up = e => { if (e.pointerId !== pid) return; pid = null; el.classList.remove('on') }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(el, t, up);
  W.read = (dt, key) => { if (W.auto !== null) ang = W.auto * TURN; else if (pid === null) { if (key) ang = clamp((ang * key < 0 ? 0 : ang) + key * dt * 2.6, -TURN, TURN); else ang -= Math.sign(ang) * Math.min(Math.abs(ang), dt * (2 + Math.abs(ang) * 4)) } return W.a = ang / TURN };
  W.center = () => { ang = 0; W.a = 0; pid = null; el.classList.remove('on') };
  // a = לאן ההגה מסובב עכשיו (גם כשמי שיושב ליד מחזיק אותו). need = לאן המורה ממליץ לסובב, או null
  W.draw = (a, need) => { const t = 'rotate(' + (a * TURN * 57.3).toFixed(1) + ')'; if (t !== shown) rot.setAttribute('transform', shown = t); const m = need === null || need === undefined ? '' : 'rotate(' + (need * TURN * 57.3).toFixed(0) + ')' + (Math.abs(a - need) < .2 ? '!' : ''); if (m !== shownM) { shownM = m; mark.style.display = m ? '' : 'none'; if (m) { mark.setAttribute('transform', m.replace('!', '')); mark.classList.toggle('ok', m.endsWith('!')) } } };
  W.draw(0, null); return W }
