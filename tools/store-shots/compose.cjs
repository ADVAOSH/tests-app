// מרכיב את תמונות החנויות מצילומים אמיתיים של האפליקציה (capture.cjs).
// שימוש: node tools/store-shots/compose.cjs <תיקיית צילומים> <תיקיית פלט>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [src, out] = process.argv.slice(2), root = path.join(__dirname, '../..');
const uri = (f, t) => `data:${t || 'image/png'};base64,` + fs.readFileSync(f).toString('base64');
const font = fs.readdirSync(root + '/app/fonts').filter(f => f.endsWith('.woff2')).map(f => `@font-face{font-family:R;font-weight:300 900;src:url(${uri(root + '/app/fonts/' + f, 'font/woff2')});${/hebrew/i.test(f) ? 'unicode-range:U+0590-05FF,U+200C-2010,U+20AA;' : ''}}`).join('');
const SHOTS = [
  { f: 'drive-ped-9-12', t: 'נוהגים בטסט, לפני הטסט', c: '#F7F1E3' },
  { f: 'city-haifa-1-1200', t: 'רחובות אמיתיים ב-46 ערים', c: '#FFC917' },
  { f: 'home', t: '56 שיעורים על מפה אחת', s: 'מתחילים ברחוב שקט, ומתקדמים עד טסט מלא.', c: '#BFE3F2' },
  { f: 'drive-works-5-40', t: 'הבוחן אומר לאן, אתם נוהגים', c: '#BFE3F2' },
  { f: 'report', t: 'דוח אחרי כל נסיעה', s: 'המסלול שנסעתם, והטעויות שהבוחן רשם.', c: '#F7F1E3' },
  { f: 'drive-works-5-46', t: 'מסתכלים במראות כמו ברכב', c: '#BFE3F2' },
  { f: 'city-safed-1-400', t: 'נוסעים גם בצפת, בחיפה ובירושלים', c: '#FFC917' },
  { f: 'signs', t: 'לומדים את התמרורים', s: 'מה כל תמרור דורש מכם, ותרגול זיהוי קצר.', c: '#F7F1E3' },
];
const SIZES = { 'google-play': [1920, 1080], 'app-store': [2622, 1206] };
const css = `${font}*{box-sizing:border-box;margin:0}body{font-family:R;direction:rtl;color:#1A2030;overflow:hidden}
.w{width:100vw;height:100vh;position:relative;overflow:hidden}h1,p{text-wrap:balance}h1{font-weight:800;line-height:1.05;letter-spacing:-.02em}
.dr h1{font-size:9vh;text-align:center;height:19vh;line-height:19vh}.dr img{position:absolute;top:19vh;left:50%;transform:translateX(-50%);height:77vh;border-radius:4vh;border:1vh solid #1A2030}
.sc{display:flex;align-items:center;gap:7vw;padding:0 8vw}.sc h1{font-size:13.5vh}.sc p{font-size:5.4vh;line-height:1.35;margin-top:4vh;font-weight:500}.sc .tx{flex:1}.sc img{height:112vh;margin-top:22vh;align-self:flex-start;margin-top:9vh;border-radius:6vh;border:1.2vh solid #1A2030}`;
(async () => {
  const b = await chromium.launch();
  for (const [dir, [w, h]] of Object.entries(SIZES)) {
    fs.mkdirSync(`${out}/${dir}`, { recursive: true }); const p = await b.newPage({ viewport: { width: w, height: h } });
    let i = 0; for (const s of SHOTS) {
      const img = `<img src="${uri(`${src}/${s.f}.png`)}">`;
      await p.setContent(`<style>${css}</style><div class="w ${s.s ? 'sc' : 'dr'}" style="background:${s.c}">${s.s ? `<div class="tx"><h1>${s.t}</h1><p>${s.s}</p></div>${img}` : `<h1>${s.t}</h1>${img}`}</div>`);
      await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${out}/${dir}/${++i}.jpg`, type: 'jpeg', quality: 92 });
    } await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1024, height: 500 } });
  await p.setContent(`<style>${font}*{margin:0;box-sizing:border-box}body{font-family:R;direction:rtl;background:#23A55A;color:#fff;overflow:hidden}.a{position:absolute;right:70px;top:120px;width:480px}.a img{width:300px}.a h1{font-size:46px;font-weight:800;line-height:1.15;margin-top:32px}.m{position:absolute;left:70px;top:70px;height:380px}</style><img class="m" src="${uri(root + '/android-res/testi-mascot-happy.png')}"><div class="a"><img src="${uri(root + '/app/img/testi-logo-plate.svg', 'image/svg+xml')}"><h1>תרגול הטסט המעשי, בתלת ממד</h1></div>`);
  await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${out}/google-play/feature-1024x500.jpg`, type: 'jpeg', quality: 95 });
  await b.close();
})();
