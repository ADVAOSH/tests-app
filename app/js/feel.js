// תחושת ההגה, משותפת לשיעורים (js/sim.js) ולערים האמיתיות (cities/js/drive.js), כדי שהנהיגה תרגיש אותו דבר בשני המקומות.
// ההגה עובד כמו הגה: כל עוד הוא לחוץ הרכב נוטה הצידה, לאט ואז יותר, וכשעוזבים הוא מתיישר לבד.
// נתיב מוחלף רק כשמחזיקים עד קו הנתיב. מי שאותת קודם מחזיק פחות, כי כבר ברור לאן הוא רוצה.
export const AY = 4; // תאוצה הצידה מרבית, מ/ש²
export const shiftLen = v => Math.max(8, v * 2.4); // אורך מעבר נתיב במטרים
export const lean = t => t < .7 ? .2 + .3 * t + .7 * t * t : .753 + 1.28 * (t - .7); // כמה מטרים הצידה אחרי t שניות של לחיצה
export const reach = signalled => signalled ? .5 : 1; // כמה מטרים עד שהמעבר נעשה
export const OPP_HOLD = 1.5; // שניות של לחיצה עד הנתיב הנגדי, בלי איתות ובלי את מי לעקוף
const ease = u => u * u * (3 - 2 * u), U0 = .2;
export const refAt = (r, u) => r.from + (r.to - r.from) * ease(Math.max(0, Math.min(1, u)));
// ממשיכים את התנועה שהלחיצה כבר התחילה, במקום להתחיל עקומה חדשה מאפס
export const glide = (lat, to) => ({ from: (lat - ease(U0) * to) / (1 - ease(U0)), to, u: U0 });
// הסטייה בתוך הנתיב מצטברת מהר יחסית, וחוזרת לאט
export const settle = (off, want, dt) => { const k = (Math.abs(want) > Math.abs(off) ? 2 : .6) * dt; return off + Math.max(-k, Math.min(k, want - off)) };
// כמה ההגה המצויר מסתובב: מיד קצת, ועוד ככל שמחזיקים
export const turned = t => Math.min(1, .7 + t * .4);
// מבט בהזזת הטלפון: תזוזה קטנה של היד כמעט לא נראית, ותזוזה מכוונת מגיעה עד המראות (כ-12 מעלות למראה האמצעית)
export const gaze = a => { const x = Math.max(0, Math.abs(a) - 2.5); return Math.sign(a) * Math.min(x * (1 + .2 * x), 100) };

// ---------- היגוי אמיתי: הרכב נוסע לאן שההגה מסובב, ולא עוקב לבד אחרי הכביש
// בכביש ישר ההגה מזיז את הרכב הצידה בתוך הנתיב ובין הנתיבים, וכשעוזבים הרכב מתיישר עם הכביש. זה מה שעושה נהג רגיל בלי לחשוב על זה.
// בעיקול, בכיכר ובפנייה אין עזרה כשההגה עזוב: הרכב ממשיך ישר. מי שמסובב לצד הנכון ובערך במידה הנכונה מקבל תיקון קטן, כי אצבע על מסך פחות מדויקת מהגה.
export const TURN = 1.9; // כמה רדיאנים מסובבים את ההגה שעל המסך עד הסוף
const lim = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const u = lim((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u) };
export const steerMax = v => Math.min(.6, Math.atan(2.6 * 4.6 / Math.max(1, v * v))); // כל סיבוב ההגה, בזווית גלגלים. ככל שנוסעים מהר ההגה עדין יותר
const shape = a => Math.sign(a) * Math.abs(a) ** 1.25, unshape = d => Math.sign(d) * Math.abs(d) ** .8;
export const bendy = (k, turnAngle) => sm(.004, .011, Math.abs(k)) * sm(.05, .14, Math.abs(turnAngle)); // 0 = כביש ישר, 1 = עיקול שצריך לסובב בו
export const drift = v => lim(2 / Math.max(2, v), .05, .42); // הזווית הגדולה ביותר ביחס לכביש בכביש ישר
// a = ההגה (1- שמאלה עד 1 ימינה), need = זווית הגלגלים שהכביש דורש, k = עקמומיות הכביש, psi = זווית הרכב ביחס לכביש, c = bendy, quick = מיד אחרי פנייה, שם הרכב מתיישר מהר יותר, calm = ממש לפני פנייה, שבה כבר מתחילים לסובב
// soft = בערים: מי שסובב יותר מדי באותו כיוון לא עולה על המדרכה, וההגה העזוב מחזיר לאט למרכז הנתיב (mid)
export function steerReal({ a, v, need, k, psi, c, calm, quick, soft, mid = 0, early = 1 }) { const cap = steerMax(v), want = shape(a) * drift(v) * (calm ? .3 : 1) * early + (Math.abs(a) < .06 ? mid : 0), straight = Math.atan(2.6 * (k + 1.3 * (want - psi) / Math.max(quick ? 2.2 : 3.5, v * (quick ? .5 : .9)))), u0 = shape(a) * cap, hi = Math.abs(need) * 1.15 + .02, u = soft && u0 * need > 0 && Math.abs(need) > .05 && Math.abs(u0) > hi ? Math.sign(u0) * (hi + (Math.abs(u0) - hi) * .12) : u0;
  let w = 0; if (Math.abs(need) > .004 && u * need > 0) { const r = u / lim(need, -cap * 1.1, cap * 1.1); w = .86 * sm(.3, .62, r) * (1 - .8 * sm(1.9, 3.4, r)) }
  return lim(straight * (1 - c) + (u + (need - u) * w) * c, -.62, .62) }
// איפה ההגה צריך להיות עכשיו. המורה מסמן את זה על ההגה, והנהג האוטומטי של הבדיקות מסובב לשם
export const wheelFor = (need, v) => unshape(lim(need / steerMax(v), -1, 1));
