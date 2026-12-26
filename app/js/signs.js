// ציורי התמרורים. אותו ציור משמש גם את העולם התלת ממדי (sim.js) וגם את מסכי הלימוד (app.js).
// הציורים מפושטים. השמות לפי לוח התמרורים הישראלי. כל תמרור שברשימה כאן באמת מופיע בנסיעות.
const disc = (g, edge, fill, w) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = edge; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = fill; g.beginPath(); g.arc(64, 64, 60 - w, 0, 7); g.fill() };
const plate = g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1f5ccc'; g.fillRect(6, 6, 116, 116) };
const arrow = (g, x0, y0, x1, y1, c, w) => { const L = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / L, dy = (y1 - y0) / L, h = w * 1.7; g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - dx * h, y1 - dy * h); g.stroke(); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - dx * h - dy * h * .8, y1 - dy * h + dx * h * .8); g.lineTo(x1 - dx * h + dy * h * .8, y1 - dy * h - dx * h * .8); g.fill() };
const noTurn = s => g => { disc(g, '#d0021b', '#fff', 14); g.save(); g.translate(64, 64); g.scale(s, 1); g.translate(-64, -64); g.strokeStyle = '#111'; g.lineWidth = 11; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(50, 96); g.lineTo(50, 54); g.lineTo(68, 54); g.stroke(); arrow(g, 62, 54, 94, 54, '#111', 11); g.restore(); g.strokeStyle = '#d0021b'; g.lineWidth = 11; g.beginPath(); if (s > 0) { g.moveTo(26, 26); g.lineTo(102, 102) } else { g.moveTo(102, 26); g.lineTo(26, 102) } g.stroke() };
const ring = n => (g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.lineWidth = 16; g.strokeStyle = '#d0021b'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); g.fillStyle = '#000'; g.font = 'bold 56px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 68) });
const warn = fn => (g => { const tri = m => { g.beginPath(); g.moveTo(64, 6 + m * 1.6); g.lineTo(124 - m * 1.5, 116 - m * .7); g.lineTo(4 + m * 1.5, 116 - m * .7); g.fill() }; g.fillStyle = '#d0021b'; tri(0); g.fillStyle = '#fff'; tri(13); g.strokeStyle = g.fillStyle = '#111'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; fn(g) });
export const DRAW = { 50: ring('50'), 30: ring('30'), 80: ring('80'),
  zone: (g => { g.fillStyle = '#fff'; g.fillRect(4, 4, 120, 120); g.strokeStyle = '#1f5ccc'; g.lineWidth = 7; g.strokeRect(8, 8, 112, 112); g.lineWidth = 9; g.strokeStyle = '#d0021b'; g.beginPath(); g.arc(64, 48, 30, 0, 7); g.stroke(); g.fillStyle = '#111'; g.font = '800 34px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('30', 64, 50); g.fillStyle = '#1f5ccc'; g.fillRect(24, 92, 80, 18); g.fillStyle = '#fff'; g.font = '700 15px Rubik, Arial'; g.fillText('אזור', 64, 102) }),
  stop: (g => { const oct = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(64 + r * Math.cos(a), 64 + r * Math.sin(a)) } g.fill() }; g.fillStyle = '#fff'; oct(62); g.fillStyle = '#d0021b'; oct(55);
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(44, 58, 40, 38, 10); g.fill(); for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(44 + i * 10.5, 30 + (i % 3 ? 0 : 6), 8, 34, 4); g.fill() } g.beginPath(); g.roundRect(80, 60, 9, 24, 4); g.fill() }),
  cw: (g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1f5ccc'; g.fillRect(6, 6, 116, 116); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 14); g.lineTo(114, 104); g.lineTo(14, 104); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(64, 46, 7, 0, 7); g.fill(); g.fillRect(58, 54, 11, 26); g.fillRect(52, 78, 7, 18); g.fillRect(68, 78, 7, 18); for (let i = 0; i < 4; i++) g.fillRect(30 + i * 18, 98, 10, 4) }),
  yield: (g => { const tri = m => { g.beginPath(); g.moveTo(m, 8 + m * .6); g.lineTo(128 - m, 8 + m * .6); g.lineTo(64, 122 - m * 1.1); g.fill() }; g.fillStyle = '#d0021b'; tri(2); g.fillStyle = '#fff'; tri(20) }),
  rb: (g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#1f5ccc'; g.beginPath(); g.arc(64, 64, 57, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 11;
    for (let k = 0; k < 3; k++) { const a0 = k * 2.094 - .3, a1 = a0 - 1.35; g.beginPath(); g.arc(64, 64, 30, a0, a1, true); g.stroke(); const hx = 64 + 30 * Math.cos(a1), hy = 64 + 30 * Math.sin(a1), tx = Math.sin(a1), ty = -Math.cos(a1); g.beginPath(); g.moveTo(hx + tx * 14, hy + ty * 14); g.lineTo(hx + Math.cos(a1) * 12, hy + Math.sin(a1) * 12); g.lineTo(hx - Math.cos(a1) * 12, hy - Math.sin(a1) * 12); g.fill() } }),
  bendR: warn(g => { g.beginPath(); g.moveTo(56, 104); g.lineTo(56, 74); g.lineTo(76, 60); g.stroke(); g.beginPath(); g.moveTo(88, 52); g.lineTo(70, 52); g.lineTo(80, 68); g.fill() }),
  bendL: warn(g => { g.beginPath(); g.moveTo(72, 104); g.lineTo(72, 74); g.lineTo(52, 60); g.stroke(); g.beginPath(); g.moveTo(40, 52); g.lineTo(58, 52); g.lineTo(48, 68); g.fill() }),
  bump: warn(g => { g.beginPath(); g.moveTo(34, 100); g.lineTo(46, 100); g.quadraticCurveTo(64, 66, 82, 100); g.lineTo(94, 100); g.stroke() }),
  xing: warn(g => { g.lineWidth = 11; g.beginPath(); g.moveTo(42, 62); g.lineTo(86, 106); g.moveTo(86, 62); g.lineTo(42, 106); g.stroke() }),
  kids: warn(g => { for (const [x, s] of [[50, 1], [78, .8]]) { g.beginPath(); g.arc(x, 58 + (1 - s) * 14, 6 * s, 0, 7); g.fill(); g.lineWidth = 8 * s; g.beginPath(); g.moveTo(x, 68 + (1 - s) * 12); g.lineTo(x, 88); g.moveTo(x, 88); g.lineTo(x - 8 * s, 106); g.moveTo(x, 88); g.lineTo(x + 8 * s, 106); g.moveTo(x - 9 * s, 76); g.lineTo(x + 9 * s, 76); g.stroke() } }),
  noov: (g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.lineWidth = 14; g.strokeStyle = '#d0021b'; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.stroke(); const car = (x, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, 46, 26, 44, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(x + 5, 54, 16, 10) }; car(36, '#d0021b'); car(66, '#111') }),
  noentry: (g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#d0021b'; g.beginPath(); g.arc(64, 64, 57, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(24, 53, 80, 22) }),
  merge: (g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1f5ccc'; g.fillRect(6, 6, 116, 116); g.strokeStyle = '#fff'; g.lineWidth = 11; g.beginPath(); g.moveTo(44, 112); g.lineTo(44, 26); g.stroke(); g.beginPath(); g.moveTo(84, 112); g.lineTo(84, 78); g.lineTo(58, 46); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(44, 14); g.lineTo(58, 34); g.lineTo(30, 34); g.fill() }),
  busS: (g => { g.fillStyle = '#111'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#ffc917'; g.fillRect(5, 5, 118, 118); g.fillStyle = '#111'; g.beginPath(); g.roundRect(28, 30, 72, 58, 10); g.fill(); g.fillStyle = '#ffc917'; g.fillRect(36, 38, 56, 22); g.fillStyle = '#111'; g.fillRect(62, 38, 4, 22); g.beginPath(); g.arc(44, 92, 9, 0, 7); g.arc(84, 92, 9, 0, 7); g.fill() }),
  lightW: warn(g => { g.fillRect(52, 50, 24, 56); for (const [y, c] of [[60, '#e02020'], [77, '#ffb000'], [94, '#23a55a']]) { g.fillStyle = c; g.beginPath(); g.arc(64, y, 7, 0, 7); g.fill() } }),
  rbW: warn(g => { g.lineWidth = 7; for (let k = 0; k < 3; k++) { const a0 = k * 2.094 - .3, a1 = a0 - 1.3, r = 19, x = 64 + r * Math.cos(a1), y = 80 + r * Math.sin(a1), tx = Math.sin(a1), ty = -Math.cos(a1); g.beginPath(); g.arc(64, 80, r, a0, a1, true); g.stroke(); g.beginPath(); g.moveTo(x + tx * 10, y + ty * 10); g.lineTo(x + Math.cos(a1) * 8, y + Math.sin(a1) * 8); g.lineTo(x - Math.cos(a1) * 8, y - Math.sin(a1) * 8); g.fill() } }),
  stopW: warn(g => { g.save(); g.translate(64, 78); g.scale(.4, .4); g.translate(-64, -64); DRAW.stop(g); g.restore() }),
  pedW: warn(g => { g.beginPath(); g.arc(66, 50, 6, 0, 7); g.fill(); g.lineWidth = 8; g.beginPath(); g.moveTo(65, 61); g.lineTo(63, 80); g.lineTo(53, 97); g.moveTo(63, 80); g.lineTo(75, 97); g.moveTo(52, 74); g.lineTo(64, 65); g.lineTo(77, 74); g.stroke(); g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(36 + i * 17, 105); g.lineTo(42 + i * 17, 105); g.stroke() } }),
  works: warn(g => { g.beginPath(); g.arc(56, 50, 6, 0, 7); g.fill(); g.lineWidth = 8; g.beginPath(); g.moveTo(54, 62); g.lineTo(48, 80); g.lineTo(38, 102); g.moveTo(48, 80); g.lineTo(58, 102); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(52, 66); g.lineTo(82, 94); g.stroke(); g.beginPath(); g.moveTo(72, 106); g.lineTo(86, 88); g.lineTo(100, 106); g.fill() }),
  narrow: (g => { disc(g, '#d0021b', '#fff', 14); arrow(g, 46, 96, 46, 32, '#d0021b', 11); arrow(g, 82, 32, 82, 96, '#111', 11) }),
  noR: noTurn(1), noL: noTurn(-1),
  nostop: (g => { disc(g, '#d0021b', '#1f5ccc', 13); g.strokeStyle = '#d0021b'; g.lineWidth = 12; g.beginPath(); g.moveTo(27, 27); g.lineTo(101, 101); g.moveTo(101, 27); g.lineTo(27, 101); g.stroke() }),
  parkS: (g => { plate(g); g.fillStyle = '#fff'; g.font = '900 92px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 64, 69) }),
  busl: (g => { plate(g); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(16, 40, 54, 48, 8); g.fill(); g.fillStyle = '#1f5ccc'; g.fillRect(22, 47, 42, 18); g.fillStyle = '#fff'; g.beginPath(); g.arc(29, 91, 7, 0, 7); g.arc(57, 91, 7, 0, 7); g.fill(); arrow(g, 94, 104, 94, 26, '#ffc917', 12) })
};
// התמרורים שמופיעים בנסיעות: מפתח -> [שם, מה עושים כשרואים אותו, קבוצה]
export const GROUPS = { prio: 'זכות קדימה', warn: 'אזהרה', ban: 'איסור והגבלה', info: 'הוראה ומידע' };
export const SIGNS = {
  stop: ['עצור', 'עוצרים עצירה מלאה לפני קו העצירה, גם כשהצומת ריק. נכנסים רק כשהדרך פנויה.', 'prio'],
  yield: ['תן זכות קדימה', 'מאטים ומוכנים לעצור. אם מישהו מתקרב, נותנים לו לעבור קודם.', 'prio'],
  narrow: ['דרך צרה: זכות קדימה לבא ממול', 'מחכים לפני הקטע הצר עד שמי שבא ממולך עובר, ורק אז נכנסים.', 'prio'],
  rb: ['כיכר', 'נוסעים סביב הכיכר בכיוון החצים. זכות קדימה למי שכבר בתוכה.', 'prio'],
  xing: ['הצטלבות לפניך', 'צומת בלי תמרורים. מאטים ונותנים זכות קדימה לבא מימין.', 'warn'],
  stopW: ['תמרור עצור בהמשך', 'מתחילים להאט עכשיו. התמרור עצמו יכול להיות מוסתר מאחורי עץ או רכב.', 'warn'],
  lightW: ['רמזור לפניך', 'מסתכלים רחוק ומוכנים לעצור אם האור מתחלף.', 'warn'],
  rbW: ['כיכר לפניך', 'מאטים, מבט שמאלה, ובודקים מאיזה נתיב נכנסים.', 'warn'],
  pedW: ['מעבר חצייה בקרבת מקום', 'מורידים רגל מהגז ומחפשים מי מתקרב לכביש.', 'warn'],
  kids: ['ילדים בקרבת מקום', 'אזור של בית ספר. נוסעים לאט ומצפים להפתעות.', 'warn'],
  bump: ['פסי האטה', 'מאטים לפני הפס ועוברים אותו לאט.', 'warn'],
  bendR: ['עקומה חדה ימינה', 'מאטים לפני העקומה, לא בתוכה.', 'warn'],
  bendL: ['עקומה חדה שמאלה', 'מאטים לפני העקומה, לא בתוכה.', 'warn'],
  works: ['עבודות בכביש', 'מאטים. יכול להיות שהנתיב חסום, ושצריך לתת לבא ממול לעבור.', 'warn'],
  noentry: ['אין כניסה', 'לא נכנסים לרחוב הזה, גם אם הבוחן ביקש לפנות באפשרות הראשונה.', 'ban'],
  noR: ['אסור לפנות ימינה', 'ממשיכים, ופונים בהזדמנות הבאה שמותרת.', 'ban'],
  noL: ['אסור לפנות שמאלה', 'ממשיכים, ופונים בהזדמנות הבאה שמותרת.', 'ban'],
  noov: ['אסור לעקוף', 'נשארים מאחורי הרכב שלפניך ברווח בטוח.', 'ban'],
  nostop: ['אסור לעצור ולחנות', 'לא עוצרים כאן, גם לא לרגע, אלא אם התנועה מחייבת.', 'ban'],
  30: ['מהירות מרבית 30', 'עד 30 קמ"ש. זה הגבול העליון, לא המהירות הרצויה.', 'ban'],
  80: ['מהירות מרבית 80', 'כביש בין־עירוני. שומרים מרחק גדול, ומחפשים את התמרור שמוריד את המהירות לפני הצומת.', 'ban'],
  zone: ['אזור מיתון תנועה', 'עד 30 קמ"ש בכל הרחובות של האזור, עד שהוא נגמר. ילדים והולכי רגל בכל מקום.', 'info'],
  50: ['מהירות מרבית 50', 'עד 50 קמ"ש. בגשם או בצפיפות נוסעים לאט יותר.', 'ban'],
  busl: ['נתיב תחבורה ציבורית', 'הנתיב שמימין לקו הצהוב שמור לאוטובוסים ולמוניות. נוסעים בנתיב השמאלי עד שהקו נגמר.', 'info'],
  cw: ['מעבר חצייה', 'כאן המעבר עצמו. הולך רגל שחוצה מקבל זכות קדימה.', 'info'],
  merge: ['נתיב מסתיים', 'משתלבים מוקדם: מראה, איתות, מעבר.', 'info'],
  busS: ['תחנת אוטובוס', 'אוטובוס שמאותת מקבל לצאת מהתחנה.', 'info'],
  parkS: ['חניה', 'מקום שמותר לחנות בו.', 'info']
};
// ציור התמרור כתמונה, למסכי האפליקציה
const cache = {};
export function signImg(k) { if (!cache[k]) { const c = document.createElement('canvas'); c.width = c.height = 128; DRAW[k](c.getContext('2d')); cache[k] = c.toDataURL() } return cache[k] }
