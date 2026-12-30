// התמרורים בעולם. הציורים עצמם הם של האפליקציה (app/js/signs.js): מועתקים לכאן, כי העמוד הזה עומד לבד.
import * as T from 'three';
import { DRAW } from './sign-art.js';
import { keepR } from './rules.js';
const num = n => g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.lineWidth = 16; g.strokeStyle = '#d0021b'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); g.fillStyle = '#000'; g.font = 'bold 56px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 68) };
const ART = { stop: DRAW.stop, yield: DRAW.yield, rb: DRAW.rb, cw: DRAW.cw, noentry: DRAW.noentry, noL: DRAW.noL, noR: DRAW.noR, rbW: DRAW.rbW, pedW: DRAW.pedW, lightW: DRAW.lightW, kids: DRAW.kids, keepR, ...Object.fromEntries([30, 40, 50, 60, 70, 80, 90].map(n => [n, num('' + n)])) }, KEYS = Object.keys(ART), ROUND = 5;
// ציור של תמרור אחד, לתיבת ההסבר שבמסך הנהיגה
const warn = g => { g.fillStyle = '#d3232b'; g.beginPath(); g.moveTo(64, 8); g.lineTo(122, 112); g.lineTo(6, 112); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 32); g.lineTo(102, 100); g.lineTo(26, 100); g.fill(); g.fillStyle = '#111'; g.fillRect(58, 52, 12, 26); g.beginPath(); g.arc(64, 89, 6.5, 0, 7); g.fill() };
export const paintSign = (g, k) => { g.clearRect(0, 0, 128, 128); g.save(); (k === 'van' ? warn : ART[k] || ART.stop)(g); g.restore() };
// לוח אחד לכל התמרורים ובו גם הצד האחורי, וכל התמרורים בעולם נכנסים לאותם משולשים
export function signSet(Bag) {
  const c = document.createElement('canvas'); c.width = c.height = 640; const g = c.getContext('2d'); KEYS.forEach((k, i) => { g.save(); g.translate(i % ROUND * 128, Math.floor(i / ROUND) * 128); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); ART[k](g); g.restore() }); { g.save(); g.translate(512, 512); g.fillStyle = '#9aa0a4'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#878d91'; g.fillRect(56, 6, 16, 116); g.restore() }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = new T.MeshLambertMaterial({ map: t, vertexColors: true, alphaTest: .5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .22 }), bag = new Bag(m, true, 0, false);
  const uv = i => { const x = i % ROUND / 5, y = 1 - Math.floor(i / ROUND) / 5, e = .002; return [[x + e, y - .2 + e], [x + .2 - e, y - .2 + e], [x + .2 - e, y - e], [x + e, y - e]] }, BACK = uv(24);
  // כל תמרור: עמוד אפור, פנים אל הנהג וגב אפור. כיכר מקבלת זכות קדימה ומתחתיה חיצי כיכר, כמו בארץ
  return { bag, add(flat, [kind, x, z, y, hd]) { const s = Math.sin(hd), co = Math.cos(hd), L = kind === 'rbY' ? ['yield', 'rb'] : [kind], w = .42, top = 2.15 + L.length * .86; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const p = (q, yy) => [x + co * (a * .035 + (a ? 0 : q)) + s * (b * .035 + (b ? 0 : q)), y + yy, z + s * (a * .035 + (a ? 0 : q)) - co * (b * .035 + (b ? 0 : q))]; flat.quad(p(-.035, 0), p(.035, 0), p(.035, top), p(-.035, top), [co * a + s * b, 0, s * a - co * b], 0xa2a8ab) }
    L.forEach((k, i) => { const y0 = y + 2.15 + (L.length - 1 - i) * .88, f = (r, h, d) => [x + co * r - s * d, y0 + h, z + s * r + co * d]; const q = (d, u, n, m) => { const A = f(-w * m, 0, d), B = f(w * m, 0, d), C = f(w * m, .84, d), D = f(-w * m, .84, d), b = bag.at(x, z); bag.tri(b, A, B, C, n, 0xffffff, u[0], u[1], u[2]); bag.tri(b, A, C, D, n, 0xffffff, u[0], u[2], u[3]) }; q(.06, uv(KEYS.indexOf(k)), [-s, 0, co], 1); if (k === 'rb' || k === 'keepR' || k === 'noentry' || +k || /^no/.test(k)) q(.045, BACK, [s, 0, -co], -1) }) } };
}
// חצים צבועים על הנתיבים: לוח אחד לכל הצורות
export const ARROWS = ['S', 'L', 'R', 'SL', 'SR'];
export function arrowTex() { const c = document.createElement('canvas'); c.width = 640; c.height = 256; const g = c.getContext('2d'); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 20; const tip = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -48); g.lineTo(27, 4); g.lineTo(-27, 4); g.fill(); g.restore() };
  ARROWS.forEach((k, i) => { const x = i * 128 + 64; g.beginPath(); g.moveTo(x, 250); g.lineTo(x, /S/.test(k) ? 58 : 128); g.stroke(); if (/S/.test(k)) tip(x, 56, 0); for (const s of [-1, 1]) if (k.includes(s < 0 ? 'L' : 'R')) { g.beginPath(); g.moveTo(x, 176); g.quadraticCurveTo(x, 120, x + s * 22, 118); g.stroke(); tip(x + s * 20, 118, s * Math.PI / 2) } });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
