// בודק את המעבר בין העמודים: כל עמוד בלחיצה אחת, כפתור החזרה של הטלפון, שמירת מקום הגלילה, והמסמכים בתוך האפליקציה.
// קודם: python3 -m http.server 8765 משורש הריפו. אחר כך: node tools/nav-check.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = []; let bad = 0, n = 0;
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }); p.on('pageerror', e => errs.push(e.message));
  const eq = (a, w, t) => { n++; const g = JSON.stringify(a) === JSON.stringify(w); if (!g) bad++; console.log((g ? 'ok   ' : 'FAIL ') + t + (g ? '' : `: ${JSON.stringify(a)} במקום ${JSON.stringify(w)}`)) };
  const at = () => p.evaluate(() => __app.state.screen), wait = (ms = 260) => p.waitForTimeout(ms), tap = async s => { await p.click(s); await wait() };
  const phoneBack = async () => { await p.evaluate(() => history.back()); await wait() }, bar = () => p.isVisible('#tabs'), cur = () => p.evaluate(() => { const c = document.querySelector('#tabs [aria-current]'); return c && c.dataset.tab });
  await p.addInitScript(() => { if (location.protocol === 'http:' && !localStorage.getItem('testi2')) localStorage.setItem('testi2', JSON.stringify({ onboarded: 1, seenHow: 1, voice: false, gyro: false })) });
  const URL0 = 'http://localhost:8765/app/index.html?bot=1'; await p.goto('about:blank'); await p.goto(URL0); await p.waitForFunction(() => window.__app && __app.state.screen); await wait();
  const T = { btnHome: 'home', btnLessons: 'lessons', btnTest: 'test', btnProgress: 'progress', btnAccount: 'account' };
  for (const from of Object.keys(T)) for (const to of Object.keys(T)) if (from !== to) { await tap('#' + from); await tap('#' + to); eq([await at(), await cur(), await bar()], [T[to], T[to], true], `${T[from]} אל ${T[to]} בלחיצה אחת`) }
  for (const k of Object.keys(T).slice(1)) { await tap('#' + k); await phoneBack(); eq(await at(), 'home', `חזרה בטלפון מ-${T[k]} מגיעה לבית`) }
  // שיעור מתוך הרשימה חוזר לרשימה, לאותו מקום
  await tap('#btnLessons'); await p.evaluate(() => { document.querySelector('#lessons .page').scrollTop = 900 }); await p.evaluate(() => document.querySelector('[data-l="rb"]').click()); await wait();
  eq([await at(), await bar()], ['lesson', false], 'מסך שיעור בלי הכביש התחתון'); await phoneBack(); eq([await at(), await p.evaluate(() => document.querySelector('#lessons .page').scrollTop)], ['lessons', 900], 'חזרה מהשיעור לאותו מקום ברשימה');
  await tap('#btnLessons'); await wait(700); eq(await p.evaluate(() => document.querySelector('#lessons .page').scrollTop), 0, 'לחיצה על העמוד הנוכחי גוללת למעלה');
  await tap('#btnSigns'); await tap('#btnQuiz'); await phoneBack(); eq([await at(), await p.isVisible('#signBook')], ['signs', true], 'חזרה מהחידון לרשימת התמרורים'); await phoneBack(); eq(await at(), 'lessons', 'ומשם לשיעורים');
  for (const [k, s] of [['#btnRules0', 'rules'], ['#btnFacts', 'facts']]) { await tap(k); eq(await at(), s, s + ' נפתח'); await tap(`#${s} [data-back]`); eq(await at(), 'lessons', s + ' חוזר לשיעורים') }
  // חשבון, הגדרות ומסמכים
  await tap('#btnAccount'); await tap('#btnSettings'); eq([await at(), await cur()], ['settings', 'account'], 'הגדרות בתוך החשבון'); await phoneBack(); eq(await at(), 'account', 'חזרה מההגדרות לחשבון');
  for (const f of ['contact', 'privacy', 'terms', 'cancel', 'accessibility']) { await tap(`#account a[href="${f}.html"]`); eq([await at(), (await p.textContent('#docBody')).length > 500, await p.locator('#docBody h1').count() > 0], ['doc', true, true], 'מסמך ' + f + ' בתוך האפליקציה'); await phoneBack(); eq(await at(), 'account', 'וחזרה לחשבון') }
  await tap('#account a[href="contact.html"]'); await p.evaluate(() => document.querySelector('#docBody a[href^="cancel.html"]').click()); await wait(); eq((await p.textContent('#docBody h1')).includes('ביטול'), true, 'קישור ממסמך למסמך'); await phoneBack(); eq((await p.textContent('#docBody h1')).includes('קשר'), true, 'וחזרה למסמך הקודם'); await phoneBack(); eq(await at(), 'account', 'ואז לחשבון');
  await tap('#btnHome'); await tap('#hDays'); eq([await at(), await p.evaluate(() => document.activeElement.id)], ['account', 'setDate'], 'תאריך הטסט נפתח מהבית');
  await tap('#btnTest'); await tap('#btnTType'); await phoneBack(); eq([await at(), await p.isVisible('#ttModal')], ['test', false], 'חזרה סוגרת חלון ונשארת בעמוד');
  // נסיעה: יציאה חוזרת לשיעור, וסיום נותן דוח שחוזר לעמוד שממנו יצאנו
  await p.setViewportSize({ width: 844, height: 390 }); await wait(400); await tap('#btnLessons'); await p.evaluate(() => __app.openLesson('start')); await wait(); await p.click('#btnDrive'); await p.waitForFunction(() => window.__drive, null, { timeout: 60000 }); await wait(500);
  eq([await at(), await bar()], ['drive', false], 'נסיעה בלי הכביש התחתון'); await phoneBack(); eq([await at(), await p.isVisible('#pause')], ['drive', true], 'חזרה בנסיעה פותחת הפסקה'); await tap('#btnPauseQuit'); eq(await at(), 'lesson', 'יציאה מהנסיעה חוזרת לשיעור'); await phoneBack(); eq(await at(), 'lessons', 'ומשם לרשימה');
  await p.evaluate(() => { __app.openLesson('start'); __app.state.ctx = { lesson: __app.LESSONS[0], title: 'x', mode: 'lesson', when: Date.now() }; __app.finishDrive({ pass: true, complete: true, time: 60, n: { l: 0, h: 0, x: 0 }, path: [[200, 200], [300, 200]], edges: [], errs: [] }) }); await wait(); eq(await at(), 'report', 'סיום נסיעה פותח דוח'); await phoneBack(); eq(await at(), 'lessons', 'חזרה מהדוח לעמוד שממנו יצאנו');
  await tap('#btnProgress'); await p.evaluate(() => document.getElementById('btnLast').click()); await wait(); eq(await at(), 'report', 'הדוח האחרון נפתח מההתקדמות'); await phoneBack(); eq(await at(), 'progress', 'וחוזר להתקדמות');
  await tap('#btnHome'); await Promise.all([p.waitForURL('about:blank', { timeout: 5000 }).catch(() => { }), p.evaluate(() => history.back()).catch(() => { })]); eq(p.url(), 'about:blank', 'חזרה מהבית יוצאת מהאפליקציה');
  // באפליקציה המותקנת כפתור החזרה מגיע מהטלפון ולא מהיסטוריית הדפדפן, וכמה חזרות ברצף עובדות גם בלי נגיעה במסך
  { const q = await b.newPage({ viewport: { width: 390, height: 844 } }); q.on('pageerror', e => errs.push(e.message));
    await q.addInitScript(() => { localStorage.setItem('testi2', JSON.stringify({ onboarded: 1, seenHow: 1, voice: false, gyro: false, recent: 5 })); window.__n = []; window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', nativePromise: async (p, m) => { __n.push(m); return {} }, addListener: (p, e, f) => { if (e === 'backButton') window.__back = f } } });
    await q.goto(URL0); await q.waitForFunction(() => window.__app && __app.state.screen); const len = await q.evaluate(() => history.length), S = () => q.evaluate(() => __app.state.screen), B = async () => { await q.evaluate(() => __back()); await q.waitForTimeout(260) };
    for (const c of ['#btnLessons', '[data-l="start"]', '#btnDrive']) { await q.waitForSelector(c); await q.evaluate(c => document.querySelector(c).click(), c); await q.waitForTimeout(300) } await q.waitForFunction(() => __app.state.screen === 'drive' && __app.state.drive); await q.waitForTimeout(800);
    await B(); eq(await q.isVisible('#pause'), true, 'באפליקציה: חזרה בנסיעה פותחת הפסקה'); await B(); eq([await q.isVisible('#pause'), await S()], [false, 'drive'], 'באפליקציה: חזרה נוספת ממשיכה בנסיעה');
    await B(); await q.click('#btnPauseQuit'); await q.waitForTimeout(500); eq(await S(), 'lesson', 'באפליקציה: יציאה מההפסקה לשיעור'); await B(); eq(await S(), 'lessons', 'באפליקציה: חזרה לרשימה'); await B(); eq(await S(), 'home', 'באפליקציה: חזרה לבית');
    await B(); eq([await S(), await q.evaluate(() => __n.includes('minimizeApp'))], ['home', true], 'באפליקציה: חזרה מהבית יוצאת מהאפליקציה'); eq(await q.evaluate(() => history.length), len, 'באפליקציה: בלי היסטוריית דפדפן'); eq(await q.evaluate(() => Array.isArray(__app.store.d.recent)), true, 'נתון שמור פגום מתוקן'); await q.close() }
  eq(errs, [], 'בלי שגיאות דף'); console.log(`${n - bad}/${n}`); await b.close(); process.exit(bad ? 1 : 0);
})();
