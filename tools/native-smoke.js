// בדיקת עשן באפליקציה המותקנת, רק בבניות בדיקה ב-CI (tools/native-smoke.sh מכניס את הקובץ). לא נכנס לבניית חנות.
// לוחץ דרך המסכים האמיתיים עד נסיעה, ומציג על המסך מה עובד במכשיר.
const out = { csp: [], err: [] };
addEventListener('securitypolicyviolation', e => out.csp.push(e.violatedDirective + ' ' + e.blockedURI));
addEventListener('error', e => out.err.push(e.message)); addEventListener('unhandledrejection', e => out.err.push(String(e.reason)));
const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 60000) => { for (let t = 0; t < ms; t += 200) { if (f()) return true; await wait(200) } return false };
const box = document.createElement('pre'); box.id = 'smoke';
box.style.cssText = 'position:fixed;left:25%;top:30%;z-index:9999;margin:0;padding:6px;background:#000c;color:#fff;font:10px/1.3 monospace;direction:ltr;text-align:left;pointer-events:none;white-space:pre-wrap;max-width:60%';
const say = s => { out.step = s; box.textContent = JSON.stringify(out, null, 1); document.body.append(box); console.log('SMOKE ' + JSON.stringify(out)) };
(async () => {
  await until(() => document.querySelector('.screen.on')); await wait(1500); say('open');
  if ($('onboard').classList.contains('on')) $('btnStart').click();
  await wait(6000); $('btnGo').click(); await wait(2500); $('btnDrive').click();
  out.howto = await until(() => !$('howto').hidden, 120000); await wait(1500); $('btnHowGo').click();
  await until(() => innerWidth > innerHeight, 20000);
  let n = 0, t0 = performance.now(), motion = 0; addEventListener('deviceorientation', () => motion++);
  const tick = () => { n++; requestAnimationFrame(tick) }; tick(); await wait(8000);
  const s = getComputedStyle(document.documentElement), gl = document.createElement('canvas').getContext('webgl2');
  Object.assign(out, { size: innerWidth + 'x' + innerHeight, dpr: devicePixelRatio, fps: +(n / (performance.now() - t0) * 1000).toFixed(1), canvas: !!$('simCanvas'), webgl2: !!gl, motion,
    safe: ['--st', '--sr', '--sb', '--sl'].map(k => s.getPropertyValue(k).trim()).join(' '), wake: 'wakeLock' in navigator, tts: 'speechSynthesis' in window, native: !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()),
    store: !!localStorage.getItem('testi2'), clips: await fetch('audio/manifest.json').then(r => r.json()).then(j => j.files.length).catch(e => String(e)) });
  say('done');
  // tools/android-smoke.sh לוחץ עכשיו על כפתור החזרה של הטלפון: קודם הפסקה, ואז חזרה לנסיעה
  if (await until(() => !$('pause').hidden, 60000)) { say('back'); if (await until(() => $('pause').hidden, 60000)) say('back2') }
})().catch(e => { out.err.push(String(e)); say('failed') });
