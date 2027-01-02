// בדיקת פס ההכנה מקצה לקצה מול חנות מדומה שמתנהגת כמו גוגל וכמו אפל, דרך אותו גשר של Capacitor שהאפליקציה משתמשת בו.
// קודם: python3 -m http.server 8765 משורש הריפו. אחר כך: node tools/pay-test.cjs [תיקייה לצילומי מסך]
const { chromium } = require('playwright');
const URL0 = 'http://localhost:8765/app/index.html', shots = process.argv[2];
const DAY = 864e5; let bad = 0, n = 0;
const ok = (c, t) => { n++; if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + t) };
// החנות המדומה: owned נשמר ב-localStorage בנפרד, כאילו הוא אצל גוגל או אפל
const fake = ({ platform, owned, fail }) => {
  const g = k => JSON.parse(localStorage.getItem(k) || '[]'), s = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  if (owned && !localStorage.getItem('fake_init')) { s('fake_owned', owned); s('fake_init', 1) }
  const F = window.__fake = { log: [], fail: fail || {}, listeners: [], next: 'ok', add(id, at, x) { s('fake_owned', [...g('fake_owned'), { productIdentifier: id, purchaseDate: new Date(at).toISOString().slice(0, 19) + 'Z', transactionId: 't' + Math.random(), purchaseToken: 'k' + Math.random(), ...(platform === 'android' ? { purchaseState: '1', isAcknowledged: true } : {}), ...x }]) }, owned: () => g('fake_owned') };
  const err = (m, code) => Promise.reject(Object.assign(new Error(m), { code })), a = platform === 'android';
  const M = {
    getProducts: () => F.fail.products ? err('net') : { products: [['week', 30], ['month', 55], ['3months', 90]].map(([k, p]) => ({ identifier: 'testi_pass_' + k, price: p, priceString: '₪' + p + '.00', currencyCode: 'ILS' })) },
    getPurchases: () => F.fail.purchases ? err('Failed to query', 'QUERY_PURCHASES_FAILED') : { purchases: g('fake_owned') },
    purchaseProduct: o => { if (F.next === 'cancel') return err(a ? 'x' : 'User cancelled', a ? 'USER_CANCELED' : undefined); if (F.next === 'pending') return err(a ? 'Purchase is pending' : 'Transaction pending', a ? 'PURCHASE_PENDING' : undefined); if (F.next === 'error') return err('boom');
      if (a && g('fake_owned').some(t => t.productIdentifier === o.productIdentifier)) return err('owned', 'ITEM_ALREADY_OWNED'); F.add(o.productIdentifier, Date.now()); if (F.next === 'lost') return err('SERVICE_DISCONNECTED'); return g('fake_owned').pop() },
    acknowledgePurchase: o => { s('fake_owned', g('fake_owned').map(t => t.purchaseToken === o.purchaseToken ? { ...t, isAcknowledged: true } : t)) },
    consumePurchase: o => { s('fake_owned', g('fake_owned').filter(t => t.purchaseToken !== o.purchaseToken)) },
    restorePurchases: () => ({})
  };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => platform, addListener: (p, e, f) => { if (p === 'NativePurchases') F.listeners.push(f) },
    nativePromise: async (p, m, o) => { if (p !== 'NativePurchases') return {}; F.log.push(m); if (F.hang) await new Promise(r => setTimeout(r, F.hang)); return M[m](o) } };
};
(async () => {
  const b = await chromium.launch({ args: ['--host-resolver-rules=MAP site.test 127.0.0.1'] }), errs = [];
  const open = async (o = {}, q = '?bot=1', state = {}, vp = { width: 390, height: 844 }) => { const c = await b.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
    await p.addInitScript(d => { if (!localStorage.getItem('testi2')) localStorage.setItem('testi2', JSON.stringify(d)) }, { onboarded: 1, seenHow: 2, voice: false, ...state }); if (o.platform) await p.addInitScript(fake, o); await p.goto(URL0 + q); await p.waitForFunction(() => window.__app && __app.state.screen); await p.waitForTimeout(250); return p };
  const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }) };
  const vis = (p, s) => p.locator(s).isVisible(), scr = p => p.evaluate(() => __app.state.screen), act = p => p.evaluate(() => __app.Pay.active());
  const lesson = (p, i) => p.evaluate(i => __app.openLesson(__app.LESSONS[i].id), i).then(() => p.waitForTimeout(150));
  const T = (p, ms = 250) => p.waitForTimeout(ms);
  const drives = p => p.evaluate(() => { window.__sd = 0; const o = document.getElementById('loading'); new MutationObserver(() => { window.__sd++ }).observe(o, { attributes: true }) });

  { const p = await open(); ok(!(await p.evaluate(() => __app.Pay.gated)), 'האתר: הכול פתוח'); await lesson(p, 10); ok((await p.textContent('#btnDrive')).includes('יוצאים'), 'האתר: שיעור 11 נפתח'); await p.evaluate(() => __app.show('settings')); ok(!(await vis(p, '#btnPassS')), 'האתר: אין שורת פס'); await p.context().close() }
  { const p = await open({}, '?bot=1&pay=locked'); await p.evaluate(() => __app.openPass('home')); await T(p); ok(await vis(p, '#pasApp') && !(await vis(p, '#btnBuy')), 'אתר נעול: מפנה לאפליקציה בלי כפתור קנייה'); await p.context().close() }
  // ניסיונות לפתוח בלי לשלם
  { const c = await b.newContext(), p = await c.newPage(); await p.goto(URL0.replace('localhost', 'site.test') + '?bot=1&pay=sim'); await p.waitForSelector('.screen.on'); ok(await p.evaluate(async () => !window.__app && !(await import('./js/pay.js')).sells), 'אתר ציבורי: ?bot ו-?pay לא עושים כלום'); await c.close() }
  { const p = await open({}, '?bot=1&pay=locked'); await p.evaluate(() => localStorage.setItem('testi_pass', JSON.stringify({ until: Date.now() + 9e9 }))); await p.reload(); await p.waitForFunction(() => window.__app); ok(!(await p.evaluate(() => __app.Pay.unlocked())), 'אתר נעול: פס שנכתב ביד לא פותח'); await p.context().close() }
  { const p = await open({ platform: 'android' }); await p.evaluate(() => localStorage.setItem('testi_pass', JSON.stringify({ until: Date.now() + 9e9 }))); await p.reload(); await p.waitForFunction(() => window.__app && !__app.Pay.active(), null, { timeout: 5000 }).catch(() => { }); ok(!(await act(p)), 'אפליקציה: פס שנכתב ביד נסגר אחרי שאלה לחנות'); await p.context().close() }
  for (const [days, want] of [[1, true], [-1, false]]) { const c = await b.newContext(), p = await c.newPage(); await p.addInitScript(fake, { platform: 'android' });
    await p.route('**/js/paycfg.js', r => r.fulfill({ contentType: 'text/javascript', body: `export const PAYCFG = { native: 'sim', simUntil: ${Date.now() + days * DAY}, web: 'open' }; export const SELLER = '';` }));
    await p.goto(URL0 + '?bot=1'); await p.waitForFunction(() => window.__app); ok(await p.evaluate(w => __app.Pay.sells === w && !__app.Pay.unlocked(), want), 'גרסת בדיקה: קנייה מדומה ' + (want ? 'עובדת לפני התאריך' : 'כבויה אחרי התאריך')); await c.close() }

  for (const platform of ['android', 'ios']) {
    const P = platform + ': ';
    { const p = await open({ platform });
      await lesson(p, 3); ok((await p.textContent('#btnDrive')).includes('יוצאים'), P + 'שיעור 4 חינם');
      await lesson(p, 4); ok((await p.textContent('#btnDrive')).includes('פס'), P + 'שיעור 5 נעול'); if (platform === 'android') await shot(p, 'lesson-locked');
      await p.click('#btnDrive'); await T(p); ok(await scr(p) === 'pass', P + 'שיעור נעול פותח את מסך הפס'); await shot(p, 'pass-' + platform);
      ok((await p.locator('#pasOpts button').count()) === 3 && (await p.textContent('#btnBuy')).includes('₪55'), P + 'שלושה פסים, מחיר מהחנות');
      await p.click('#btnBuy'); await T(p); ok((await p.textContent('#pasMsg')).includes('התיבה') && !(await p.evaluate(() => __fake.log.includes('purchaseProduct'))), P + 'בלי אישור גיל אין קנייה'); await p.check('#pasAge');
      await p.evaluate(() => { __fake.next = 'cancel' }); await p.click('#btnBuy'); await T(p); ok((await p.textContent('#pasMsg')).includes('בוטלה') && !(await act(p)), P + 'ביטול');
      await p.evaluate(() => { __fake.next = 'pending' }); await p.click('#btnBuy'); await T(p); ok((await p.textContent('#pasMsg')).includes('ממתינה'), P + 'ממתין לאישור הורה');
      await p.evaluate(() => { __fake.next = 'error' }); await p.click('#btnBuy'); await T(p); ok((await p.textContent('#pasMsg')).includes('לא הושלמה') && !(await act(p)), P + 'שגיאה לא פותחת');
      await p.click('#btnRestore'); await T(p); ok((await p.textContent('#pasMsg')).includes('לא נמצא'), P + 'שחזור בלי קנייה');
      await p.evaluate(() => { __fake.next = 'ok'; __fake.hang = 300; __fake.log = [] }); await p.locator('#pasOpts button').nth(0).click(); await p.evaluate(() => { const b = document.getElementById('btnBuy'); b.click(); b.click() }); await T(p, 1800);
      ok(await act(p) && await scr(p) === 'lesson' && (await p.textContent('#btnDrive')).includes('יוצאים'), P + 'קנייה פותחת וחוזרת לשיעור');
      ok(await p.evaluate(() => __fake.log.filter(x => x === 'purchaseProduct').length) === 1, P + 'לחיצה כפולה קונה פעם אחת');
      const d = await p.evaluate(() => (__app.Pay.endDate() - Date.now()) / 864e5); ok(d > 6.9 && d < 7.1, P + 'שבוע = 7 ימים');
      await p.evaluate(() => { __fake.hang = 0; __app.openPass('home') }); await T(p); ok(!(await vis(p, '#btnBuy')) && (await p.textContent('#pasH')).includes('פעיל'), P + 'פס פעיל: אין קנייה כפולה'); ok((await p.textContent('#pasDealL')).includes('₪30'), P + 'פרטי העסקה עם המחיר ששולם'); if (platform === 'android') await shot(p, 'pass-active');
      await p.evaluate(() => { document.getElementById('btnResetYes').click() }); await T(p); await p.reload(); await p.waitForFunction(() => window.__app && __app.state.screen); await T(p); ok(await act(p), P + 'מחיקת נתונים לא מוחקת קנייה');
      await p.context().close() }
    { const p = await open({ platform, owned: [{ productIdentifier: 'testi_pass_month', purchaseDate: new Date(Date.now() - 5 * DAY).toISOString(), purchaseToken: 'a', ...(platform === 'android' ? { purchaseState: '1', isAcknowledged: false } : {}) }] }); ok(await act(p), P + 'טלפון חדש: הפס חוזר לבד');
      if (platform === 'android') ok(await p.evaluate(() => __fake.owned()[0].isAcknowledged), P + 'קנייה לא מאושרת מאושרת');
      await p.addInitScript(() => { window.__fake.fail = { purchases: true, products: true } }); await p.reload(); await p.waitForFunction(() => window.__app && __app.state.screen); await T(p); ok(await act(p), P + 'בלי רשת: מי ששילם נשאר פתוח'); await p.context().close() }
    { const p = await open({ platform, owned: [{ productIdentifier: 'testi_pass_week', purchaseDate: new Date(Date.now() - 8 * DAY).toISOString(), purchaseToken: 'a', ...(platform === 'android' ? { purchaseState: '1', isAcknowledged: true } : {}) }] }); ok(!(await act(p)), P + 'פס שנגמר נסגר'); ok(await p.evaluate(() => __fake.owned().length) === 1, P + 'פס שנגמר לא נמחק ברקע');
      await p.evaluate(() => __app.openPass('home')); await T(p); await p.locator('#pasOpts button').nth(0).click(); await p.check('#pasAge'); await p.click('#btnBuy'); await T(p, 500); ok(await act(p), P + 'אפשר לקנות שוב את אותו פס'); await p.context().close() }
    { const p = await open({ platform }); await p.evaluate(() => { __fake.next = 'lost'; __app.openPass('home') }); await T(p); await p.check('#pasAge'); await p.click('#btnBuy'); await T(p, 500); ok(await act(p), P + 'התשובה אבדה אבל הקנייה עברה: נפתח'); await p.context().close() }
    { const p = await open({ platform }); await p.evaluate(() => { __app.show('lessons'); __fake.add('testi_pass_month', Date.now()); __fake.listeners.forEach(f => f({})) }); await T(p); ok(await act(p), P + 'אישור מאוחר של הורה פותח'); await p.context().close() }
    { const p = await open({ platform, fail: { products: true } }); await p.evaluate(() => __app.openPass('home')); await T(p); ok((await p.textContent('#pasMsg')).includes('לא זמינה') && (await p.textContent('#btnBuy')) === 'ניסיון נוסף', P + 'החנות לא זמינה'); await p.evaluate(() => { __fake.fail = {} }); await p.click('#btnBuy'); await T(p); ok((await p.locator('#pasOpts button').count()) === 3, P + 'ניסיון נוסף טוען'); await p.context().close() }
    { const own = [['week', 3], ['month', 1]].map(([k, ago], i) => ({ productIdentifier: 'testi_pass_' + k, purchaseDate: new Date(Date.now() - ago * DAY).toISOString(), purchaseToken: 'k' + i, ...(platform === 'android' ? { purchaseState: '1', isAcknowledged: true } : {}) })); const p = await open({ platform, owned: own }); const d = await p.evaluate(() => (__app.Pay.endDate() - Date.now()) / 864e5); ok(d > 32.9 && d < 33.1 + 1, P + 'שני פסים מתחברים: ' + d.toFixed(1)); await p.context().close() }
    { const p = await open({ platform, owned: [{ productIdentifier: 'testi_pass_month', purchaseDate: new Date().toISOString(), purchaseToken: 'a', ...(platform === 'android' ? { purchaseState: '0' } : { revocationDate: new Date().toISOString() }) }] }); ok(!(await act(p)), P + (platform === 'android' ? 'תשלום ממתין לא פותח' : 'קנייה שהוחזרה לא פותחת')); await p.context().close() }
  }
  // טסטים ודוח בחינם
  { const p = await open({ platform: 'android' }); await p.evaluate(() => __app.openTest()); await T(p); ok((await p.textContent('#tTypeName')) === 'טסט קצר' && await vis(p, '#btnIgnite'), 'ברירת המחדל בחינם: טסט קצר'); await p.click('#btnTType'); await T(p); await shot(p, 'test-types'); await p.click('[data-t=full]'); await T(p); ok(!(await vis(p, '#btnIgnite')) && await vis(p, '#btnShut'), 'טסט מלא נעול'); await shot(p, 'test-locked');
    const res = { pass: false, stopped: false, complete: true, time: 200, n: { l: 2, h: 1, x: 0 }, path: [[100, 100], [300, 100]], edges: [], errs: ['st', 'yr', 'ts'].map((k, i) => ({ k, sev: i ? 'l' : 'h', txt: 'טעות ' + i, street: 'הרצל', t: 30, x: 100 + i * 50, z: 100 })) };
    await p.evaluate(r => { __app.state.ctx = { title: 'טסט קצר', mode: 'test', tid: 'short', when: Date.now() }; __app.finishDrive(r) }, res); await T(p); ok((await p.locator('#rList li').count()) === 1 && (await p.textContent('#rMoreTxt')).includes('עוד 2'), 'דוח חינמי: טעות אחת ועוד 2 נעולות'); await shot(p, 'report-free');
    await p.evaluate(() => { __app.store.d.ttype = 'short'; __app.openTest() }); await T(p); ok(!(await vis(p, '#btnIgnite')) && (await p.textContent('#tShutTxt')).includes('מחר'), 'טסט קצר שני באותו יום נעול'); await shot(p, 'test-used');
    await p.evaluate(() => { __app.store.d.freeDay = '2020-1-1'; __app.openTest() }); await T(p); ok(await vis(p, '#btnIgnite'), 'למחרת נפתח שוב');
    await p.evaluate(() => { __app.show('report'); document.getElementById('btnMore').click() }); await T(p); await p.check('#pasAge'); await p.click('#btnBuy'); await T(p, 500); ok(await scr(p) === 'report' && (await p.locator('#rList li').count()) === 3, 'קנייה מהדוח פותחת את כולו'); await p.context().close() }
  // הערים האמיתיות הן חלק מהפס: מסלול אחד פתוח לכולם
  for (const paid of [0, 1]) { const p = await open({ platform: 'android', owned: paid ? [{ productIdentifier: 'testi_pass_month', purchaseDate: new Date().toISOString(), purchaseToken: 'a', purchaseState: '1', isAcknowledged: true }] : null }), W = paid ? 'ערים, עם פס: ' : 'ערים, בלי פס: '; await T(p, 400);
    const town = async r => { await p.goto(URL0.replace('index.html', 'cities/index.html') + '?r=' + r); await p.waitForFunction(r => document.querySelector('#routes [aria-pressed=true]')?.dataset.id === r, r, { timeout: 8000 }); await T(p) };
    await town('halutz'); ok((await p.textContent('#go')).includes('לצאת'), W + 'חלוצי התעשייה פתוח'); await p.click('#go'); await p.waitForFunction(() => !document.getElementById('drive').hidden && document.getElementById('load').hidden, null, { timeout: 90000 }); ok(await p.locator('#view canvas').count() > 0, W + 'הנסיעה בחלוצי התעשייה עולה');
    if (paid) { const all = await p.evaluate(async () => (await import('./js/cities.js')).default.flatMap(c => c.routes.map(r => r.id))); let open_ = 0, far = 0; for (const r of all) { if (await town(r).then(() => 0, () => 1)) { if (await p.locator(`#routes [data-id="${r}"]`).count()) throw Error(r); far++; continue } /* מסלול שיוצא רחוק מאזור הטסט לא מוצג ברשימה */ open_ += (await p.textContent('#go')).includes('לצאת') } ok(far < 6 && open_ > 65 && open_ === all.length - far, W + open_ + ' מתוך ' + (all.length - far) + ' מסלולים פתוחים') }
    else { await town('haifa-1'); ok((await p.textContent('#go')).includes('פס'), W + 'חיפה נעולה'); await p.click('#go'); await p.waitForSelector('#btnBuy', { state: 'visible', timeout: 15000 }).catch(() => { }); ok(await vis(p, '#btnBuy'), W + 'עיר נעולה מובילה למסך הפס') }
    await p.context().close() }
  // נסיעה אמיתית נפתחת אחרי קנייה, ונגישות וגודל בכל המסכים
  for (const [w, h] of [[360, 640], [390, 844], [640, 360], [844, 390]]) for (const big of [0, 1]) { const p = await open({ platform: 'ios' }, '?bot=1', { big }, { width: w, height: h });
    for (const [name, go] of [['pass', () => __app.openPass('home')], ['test', () => { __app.store.d.ttype = 'full'; __app.openTest() }], ['lessons', () => { __app.drawLessons(); __app.show('lessons') }]]) { await p.evaluate(go); await T(p, 300);
      const r = await p.evaluate(() => { const s = document.querySelector('.screen.on'), out = []; for (const e of s.querySelectorAll('button,a.lnk,label')) { const b = e.getBoundingClientRect(); if (!b.width) continue; if (b.height < 43.5 || b.width < 43.5) out.push('small ' + e.id + ' ' + Math.round(b.height)); if (b.left < -1 || b.right > innerWidth + 1) out.push('off ' + (e.id || e.textContent)) } for (const e of s.querySelectorAll('.page,.testTxt')) if (e.scrollWidth > e.clientWidth + 1) out.push('wide ' + e.className); for (const e of s.querySelectorAll('.pasOpts strong')) { const b = e.getBoundingClientRect(), q = e.parentElement.getBoundingClientRect(); if (b.left < q.left || b.right > q.right) out.push('price') } return out });
      if (name === 'test') ok(await p.evaluate(() => { const b = document.getElementById('btnShut').getBoundingClientRect(); return b.bottom <= innerHeight }), `${w}x${h}${big ? ' גדול' : ''} כפתור הפס בטסט נראה בלי גלילה`);
      ok(!r.length, `${w}x${h}${big ? ' גדול' : ''} ${name} ${r.join(', ')}`); if (name !== 'lessons' || w === 390) await shot(p, `${name}-${w}x${h}${big ? '-big' : ''}`) }
    await p.context().close() }
  // מחיקת כל הנתונים: נשארים רק הפס ורשומה נקייה. תיקון טעות בשיעור נעול מוביל לפס
  { const p = await open({}, '?bot=1&pay=locked'); const left = await p.evaluate(() => { for (const k of ['testi_cities', 'testi_drawn', 'testi_map', 'testi-gfx', 'testi-real-lv2', 'testi_new', 'testi_pass']) localStorage.setItem(k, '1'); document.getElementById('btnResetYes').click(); return Object.keys(localStorage).sort().join(' ') }); ok(left === 'testi2 testi_pass', 'מחיקת כל הנתונים משאירה רק: ' + left);
    await p.evaluate(() => { localStorage.removeItem('testi_pass') }); await p.reload(); await p.waitForFunction(() => window.__app); await p.evaluate(() => { __app.state.ctx = { lesson: __app.LESSONS[10] }; __app.state.rt = { i: 0 }; __app.state.res = { errs: [{}] }; __app.driveRetry() }); await T(p); ok(await vis(p, '#pass'), 'תיקון טעות בשיעור נעול מוביל לפס'); await p.context().close() }
  ok(!errs.length, 'בלי שגיאות דף ' + errs.join(' | ')); console.log(`${n - bad}/${n}`); await b.close(); process.exit(bad ? 1 : 0);
})();
