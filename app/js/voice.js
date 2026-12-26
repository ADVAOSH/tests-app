// קול: מנגן הקלטות מוכנות (audio/) של המורה ושל הבוחן. משפט שאין לו הקלטה נאמר בקול המובנה של המכשיר.
// כל משפט מוקלט בנפרד, והשם של הקובץ נגזר מהטקסט, כך שאותו קוד משמש גם את כלי ההקלטה (tools/tts.mjs).

export const hash = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) } return (h >>> 0).toString(16).padStart(8, '0') };
export const split = t => String(t).replace(/([.?!])\s+/g, '$1\n').split('\n').map(s => s.replace(/[.\s]+$/, '').trim()).filter(Boolean);
export const clipId = (who, sentence) => who + '_' + hash(sentence);

let ctx = null, man = null, manP = null, tok = 0, src = null, speaking = false;
const cache = new Map();
// באייפון: כמו נגן, כדי שהמורה יישמע גם כשמתג השקט דלוק
export function unlock() { try { if (!ctx) { if (navigator.audioSession) navigator.audioSession.type = 'playback'; const A = window.AudioContext || window.webkitAudioContext; if (A) ctx = new A() } if (ctx && ctx.state !== 'running') ctx.resume() } catch (e) { } }
export function init() { return manP || (manP = fetch('audio/manifest.json').then(r => r.ok ? r.json() : { files: [] }).then(j => { man = new Set(j.files || []) }).catch(() => { man = new Set() })) }
function load(id) { if (!cache.has(id)) cache.set(id, fetch('audio/' + id + '.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).catch(() => null)); return cache.get(id) }
const ready = ids => man && ctx && ctx.state === 'running' && ids.length && ids.every(id => man.has(id));
export function preload(texts, who) { init().then(() => { if (!ctx) return; for (const t of texts) for (const p of split(t)) { const id = clipId(who, p); if (man.has(id)) load(id) } }) }
export function stop() { tok++; speaking = false; try { if (src) src.stop() } catch (e) { } src = null; try { speechSynthesis.cancel() } catch (e) { } }
export const busy = () => speaking;
export function speak(text, who = 'c') {
  stop(); const my = tok, ids = split(text).map(p => clipId(who, p)); speaking = true;
  if (ready(ids)) { (async () => { for (const id of ids) { const buf = await load(id); if (my !== tok) return; if (!buf) continue;
      await new Promise(done => { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.onended = done; src = s; s.start() }); if (my !== tok) return } speaking = false })(); return }
  try { const u = new SpeechSynthesisUtterance(text); u.lang = 'he-IL'; u.onend = u.onerror = () => { if (my === tok) speaking = false }; speechSynthesis.speak(u); setTimeout(() => { if (my === tok) speaking = false }, 1500 + text.length * 90) } catch (e) { speaking = false }
}
// חבטה עמומה כשגלגל עולה על פס האטה
export function thump(k = 1) { if (!ctx || ctx.state !== 'running') return; try { const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + .14);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.min(.6, .18 + .4 * k), t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .2); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + .22) } catch (e) { } }
// מישהו אחר נגע בדוושה או בהגה: בבלם חריקת צמיגים קצרה, בהגה טפיחה של יד
export function stepIn(m) { if (!ctx || ctx.state !== 'running') return; thump(1); if (m !== 'b') return; try { const t = ctx.currentTime, b = ctx.createBuffer(1, ctx.sampleRate * .6, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(1150, t); f.frequency.linearRampToValueAtTime(820, t + .55); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.32, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + .58); s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(t) } catch (e) { } }
// סירנה של רכב חירום, לפי המרחק (0 עד 1), ורעש גשם קבוע
let sir = null, rn = null;
export function siren(k) { if (!ctx) return; try { if (k <= 0) { if (sir) { sir.o.stop(); sir.l.stop(); sir = null } return } if (ctx.state !== 'running') return;
    if (!sir) { const o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 780; l.frequency.value = .9; lg.gain.value = 260; l.connect(lg); lg.connect(o.frequency); g.gain.value = 0; o.connect(g); g.connect(ctx.destination); o.start(); l.start(); sir = { o, l, g } }
    sir.g.gain.setTargetAtTime(.1 * k * k, ctx.currentTime, .1) } catch (e) { } }
export function rain(k) { if (!ctx) return; try { if (!k) { if (rn) { rn.stop(); rn = null } return } if (rn) return; const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = .035; rn = ctx.createBufferSource(); rn.buffer = b; rn.loop = true; rn.connect(f); f.connect(g); g.connect(ctx.destination); rn.start() } catch (e) { } }
