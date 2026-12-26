// פס הכנה: תשלום חד פעמי לזמן קצוב דרך החנות של הטלפון. בלי שרת ובלי חשבון.
// החנות היא מקור האמת: שואלים אותה מה נקנה ומתי, ומחשבים מזה עד מתי הפס פעיל. במכשיר נשמר רק תאריך הסיום, כדי שהפס יעבוד גם בלי רשת.
// אפל: מוצר מסוג Non-Renewing Subscription. גוגל: מוצר חד פעמי שנשאר "בבעלות" עד הקנייה הבאה, ולכן אפשר לשחזר אותו.
import { PAYCFG } from './paycfg.js';

export const PASSES = [
  { id: 'testi_pass_week', name: 'שבוע', len: '7 ימים', ils: 30, days: 7 },
  { id: 'testi_pass_month', name: 'חודש', len: '30 ימים', ils: 55, days: 30 },
  { id: 'testi_pass_3months', name: '3 חודשים', len: '90 ימים', ils: 90, days: 90, months: 3 }
];
const byId = id => PASSES.find(p => p.id === id);
const KEY = 'testi_pass', SIMKEY = 'testi_pass_sim';
const read = k => { try { return JSON.parse(localStorage.getItem(k)) } catch (e) { return null } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };

const C = window.Capacitor, native = !!(C && C.nativePromise && C.isNativePlatform && C.isNativePlatform());
const ios = native && C.getPlatform && C.getPlatform() === 'ios';
// בפיתוח על המחשב אפשר לבדוק את כל המצבים מהכתובת. באתר הציבורי הפרמטר לא עובד
const dev = !native && ['localhost', '127.0.0.1'].includes(location.hostname) ? new URLSearchParams(location.search).get('pay') : null;
export const mode = dev || (native ? PAYCFG.native : PAYCFG.web);

const call = (method, opts = {}) => C.nativePromise('NativePurchases', method, opts);
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

const STORE = {
  products: async () => (await within(call('getProducts', { productIdentifiers: PASSES.map(p => p.id), productType: 'inapp' }), 20000)).products || [],
  purchases: async () => (await within(call('getPurchases', { productType: 'inapp' }), 20000)).purchases || [],
  buy: id => call('purchaseProduct', { productIdentifier: id, productType: 'inapp', quantity: 1, isConsumable: false, autoAcknowledgePurchases: true }),
  ack: t => call('acknowledgePurchase', { purchaseToken: t }),
  consume: t => call('consumePurchase', { purchaseToken: t }),
  restore: () => ios ? call('restorePurchases') : Promise.resolve()
};
const SIM = {
  products: async () => PASSES.map(p => ({ identifier: p.id, priceString: p.ils + ' ₪', price: p.ils, currencyCode: 'ILS' })),
  purchases: async () => read(SIMKEY) || [],
  buy: async id => { const t = { productIdentifier: id, purchaseDate: new Date().toISOString(), purchaseToken: String(Date.now()), purchaseState: '1', isAcknowledged: true }; write(SIMKEY, [...(read(SIMKEY) || []), t]); return t },
  ack: async () => { }, consume: async t => write(SIMKEY, (read(SIMKEY) || []).filter(x => x.purchaseToken !== t)), restore: async () => { }
};
// גרסת הבדיקה יושבת בקישור ציבורי, ולכן הקנייה המדומה בה מפסיקה לעבוד בתאריך שנקבע בבנייה
const simOver = mode === 'sim' && PAYCFG.simUntil > 0 && Date.now() > PAYCFG.simUntil;
const shop = mode === 'store' ? STORE : mode === 'sim' && !simOver ? SIM : null;

// קנייה תקפה: לא הוחזרה, ובגוגל גם שולמה בפועל ("1"). תשלום שממתין לאישור עוד לא פותח
const valid = t => t && byId(t.productIdentifier) && !t.revocationDate && (t.purchaseState == null || String(t.purchaseState) === '1');
// פסים שנקנו זה על גבי זה מתחברים: השני מתחיל כשהראשון נגמר
export function untilOf(list) {
  let end = 0;
  for (const t of list.filter(valid).map(t => ({ p: byId(t.productIdentifier), at: Date.parse(t.purchaseDate) || Date.now() })).sort((a, b) => a.at - b.at)) end = Math.max(end, t.at) + t.p.days * 864e5;
  return end;
}

// last = הקנייה האחרונה, בשביל "פרטי העסקה". המחיר נשמר רק במכשיר שבו קנו, כי החנות לא מחזירה אותו בשחזור
let until = 0, last = null; { const c = read(KEY); if (shop && c && Number.isFinite(c.until)) { until = c.until; if (c.last && byId(c.last.id) && Number.isFinite(c.last.at)) last = { id: c.last.id, at: c.last.at, price: typeof c.last.price === 'string' ? c.last.price.slice(0, 30) : '', order: typeof c.last.order === 'string' ? c.last.order.slice(0, 60) : '' } } }
const subs = []; export const onChange = f => subs.push(f);
function note(list, price) { const t = list.filter(valid).sort((a, b) => Date.parse(b.purchaseDate) - Date.parse(a.purchaseDate))[0]; if (!t) return; const at = Date.parse(t.purchaseDate) || Date.now(), same = last && last.id === t.productIdentifier && Math.abs(last.at - at) < 6e4; last = { id: t.productIdentifier, at, price: price || (same ? last.price : ''), order: String(t.orderId || (ios && t.transactionId) || '') } }
function setUntil(u) { const was = until; until = u; write(KEY, u || last ? { until: u, last } : null); if (was !== u) subs.forEach(f => f()) }
export const gated = mode !== 'open';           // האם יש בכלל תוכן נעול בסביבה הזאת
export const sells = !!shop;                    // האם אפשר לקנות כאן
export const active = () => until > Date.now();
export const unlocked = () => !gated || active();
export const endDate = () => new Date(until);
export const deal = () => last && { ...last, pass: byId(last.id) };

// שואל את החנות מה נקנה. אם השאלה נכשלה (אין רשת, החנות לא זמינה) משאירים את מה שידוע, כדי שמי ששילם לא יינעל
export async function sync() {
  if (!shop) return false;
  const list = await shop.purchases();
  for (const t of list) if (valid(t) && t.isAcknowledged === false && t.purchaseToken) shop.ack(t.purchaseToken).catch(() => { }); // גוגל מחזירה את הכסף על קנייה שלא אושרה תוך 3 ימים
  note(list); setUntil(untilOf(list)); return active();
}

let cache = null;
export async function products() {
  if (!shop) return []; if (cache) return cache;
  const got = await shop.products(), out = PASSES.map(p => ({ pass: p, item: got.find(x => x.identifier === p.id) })).filter(x => x.item && x.item.priceString);
  if (out.length === PASSES.length) cache = out; return out;
}

const kind = e => { const s = `${e && e.code || ''} ${e && e.message || ''}`.toLowerCase(); return /cancel/.test(s) ? 'cancel' : /pending/.test(s) ? 'pending' : /already_owned|already owned/.test(s) ? 'owned' : 'error' };
// תוצאה: ok, cancel (ביטול), pending (ממתין לאישור, למשל של הורה), error
export async function buy(id) {
  if (!shop) return 'error';
  // פס שנגמר משתחרר רק כאן, רגע לפני קנייה חדשה. שחרור ברקע היה מוחק קנייה תקפה אם שעון הטלפון לא נכון
  const free = async () => { const list = await shop.purchases(), u = untilOf(list); if (u > Date.now()) { setUntil(u); return true } if (!ios) for (const t of list) if (valid(t) && t.purchaseToken) await shop.consume(t.purchaseToken); return false };
  try {
    if (await free()) return 'ok';
    const t = await shop.buy(id);
    if (!valid(t)) return 'pending';
    note([t], cache && (cache.find(x => x.pass.id === id) || { item: {} }).item.priceString); setUntil(Math.max(until, untilOf([t]))); sync().catch(() => { }); return 'ok';
  } catch (e) {
    const k = kind(e); if (k !== 'cancel') console.warn('purchase', e && e.code, e && e.message);
    if (k === 'cancel' || k === 'pending') return k;
    try { if (await sync()) return 'ok' } catch (_) { } // ייתכן שהקנייה עברה והתשובה אבדה
    return 'error';
  }
}
export async function restore() { if (!shop) return false; await shop.restore(); return sync() }

export function init() {
  if (!shop) return;
  const quiet = () => sync().catch(() => { });
  quiet(); document.addEventListener('visibilitychange', () => { if (!document.hidden) quiet() });
  // קנייה שאושרה מאוחר יותר (אישור הורה, תשלום שהושלם) מגיעה כאן
  if (native && mode === 'store' && C.addListener) try { C.addListener('NativePurchases', 'transactionUpdated', quiet) } catch (e) { }
}
