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
