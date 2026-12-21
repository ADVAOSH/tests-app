// מקליט את כל המשפטים של המורה (c) ושל הבוחן (t) ב-Gemini TTS, ושומר אותם ב-app/audio/.
//
//   GEMINI_API_KEY=...  node tools/tts.mjs            מקליט רק מה שחסר
//   node tools/tts.mjs --list                          מדפיס את רשימת המשפטים, בלי להקליט
//   node tools/tts.mjs --force                         מקליט הכול מחדש
//   node tools/tts.mjs --prune                         מוחק הקלטות של משפטים שכבר לא בשימוש
//
// המפתח נקרא רק ממשתנה הסביבה GEMINI_API_KEY (או GOOGLE_API_KEY). הוא לא נכתב לשום קובץ ולא מודפס.
// ברירת המחדל היא Cloud Text-to-Speech עם מודל Gemini TTS. אם המפתח הוא של Gemini API (AI Studio), הכלי עובר אליו לבד.
// בסביבת ענן עם פרוקסי מריצים עם NODE_USE_ENV_PROXY=1.
// משתנים אופציונליים: TTS_MODEL, TTS_VOICE_C, TTS_VOICE_T, TTS_PARALLEL.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../app/', import.meta.url)), out = app + 'audio/';
const { split, clipId } = await import(app + 'js/voice.js');
const { LESSONS, lessonIntro } = await import(app + 'js/content.js');
const args = new Set(process.argv.slice(2));
const HE = /[\u0590-\u05FF]/;

// ---------- איסוף המשפטים מהקוד
const sim = fs.readFileSync(app + 'js/sim.js', 'utf8');
const lits = src => [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map(m => m[1].replace(/\\'/g, "'")).filter(s => HE.test(s));
const between = (a, b) => sim.slice(sim.indexOf(a), sim.indexOf(b));
const tester = new Set(), coach = new Set();
const add = (set, text) => split(text).forEach(s => set.add(s));
lits(between('/*SAY-T*/', '/*SAY-C*/')).forEach(s => { add(tester, s); add(coach, s) });
lits(between('/*SAY-C*/', '/*SAY-END*/')).forEach(s => add(coach, s));
// כל קריאה ל-err(key, sev, text[, sayText]): הטקסט נאמר בשיעור, וטעות שעוצרת את הטסט (x) נאמרת גם בטסט
for (let i = sim.indexOf('err('); i >= 0; i = sim.indexOf('err(', i + 4)) {
  if (/[\w$.]/.test(sim[i - 1] || '')) continue;
  let d = 0, j = i + 3, q = null; for (; j < sim.length; j++) { const c = sim[j]; if (q) { if (c === '\\') j++; else if (c === q) q = null } else if (c === "'" || c === '`' || c === '"') q = c; else if (c === '(') d++; else if (c === ')' && --d === 0) break }
  const call = sim.slice(i, j + 1); if (call.startsWith('err(k,')) continue;
  const tpl = call.includes('`'), texts = lits(tpl ? call.replace(/`[^`]*`/g, '') : call), stop = /,\s*'x'\s*,/.test(call);
  for (const t of texts) { add(coach, t); if (stop) add(tester, t) }
}
for (const l of LESSONS) add(coach, lessonIntro(l));
const jobs = [...[...coach].map(s => ['c', s]), ...[...tester].map(s => ['t', s])].map(([who, text]) => ({ who, text, id: clipId(who, text) }));
if (args.has('--list')) { for (const j of jobs) console.log(j.who, j.id, j.text); console.log(`\n${coach.size} משפטים למורה, ${tester.size} לבוחן, ${jobs.reduce((n, j) => n + j.text.length, 0)} תווים בסך הכול`); process.exit(0) }

// ---------- הקלטה
const KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = process.env.TTS_MODEL || 'gemini-2.5-flash-tts';
const VOICE = { c: process.env.TTS_VOICE_C || 'Achird', t: process.env.TTS_VOICE_T || 'Charon' };
const STYLE = {
  c: 'You are a calm, warm Israeli driving instructor sitting next to a student. Say this in natural spoken Hebrew, clearly and at a relaxed pace, friendly and encouraging',
  t: 'You are an official Israeli driving test examiner. Say this in natural spoken Hebrew: short, neutral, matter-of-fact, no emotion'
};
fs.mkdirSync(out, { recursive: true });
const have = id => fs.existsSync(out + id + '.mp3') && fs.statSync(out + id + '.mp3').size > 800;
const todo = jobs.filter(j => args.has('--force') || !have(j.id));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let api = 'cloud';
async function cloud(j) {
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ input: { prompt: STYLE[j.who], text: j.text }, voice: { languageCode: 'he-IL', name: VOICE[j.who], modelName: MODEL }, audioConfig: { audioEncoding: 'MP3' } }) });
  if (!r.ok) throw Object.assign(new Error('Cloud TTS ' + r.status + ': ' + (await r.text()).slice(0, 300)), { status: r.status });
  return Buffer.from((await r.json()).audioContent, 'base64');
}
async function studio(j) {
  const model = process.env.TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: STYLE[j.who] + ': ' + j.text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE[j.who] } } } } }) });
  if (!r.ok) throw Object.assign(new Error('Gemini API ' + r.status + ': ' + (await r.text()).slice(0, 300)), { status: r.status });
  const part = (await r.json()).candidates?.[0]?.content?.parts?.find(p => p.inlineData); if (!part) throw new Error('Gemini API: no audio in the response');
  const pcm = out + j.id + '.pcm'; fs.writeFileSync(pcm, Buffer.from(part.inlineData.data, 'base64'));   // PCM 24kHz, 16 ביט, מונו
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', pcm, '-b:a', '48k', out + j.id + '.tmp.mp3']) } finally { fs.rmSync(pcm, { force: true }) }
  const buf = fs.readFileSync(out + j.id + '.tmp.mp3'); fs.rmSync(out + j.id + '.tmp.mp3'); return buf;
}
async function record(j) {
  for (let k = 0; ; k++) {
    try { const buf = await (api === 'cloud' ? cloud(j) : studio(j)); if (buf.length < 800) throw new Error('empty audio'); fs.writeFileSync(out + j.id + '.mp3', buf); return }
    catch (e) {
      if (api === 'cloud' && (e.status === 403 || e.status === 400 || e.status === 401) && !record.switched) { record.switched = true; record.cloudErr = e.message; api = 'studio'; console.log('Cloud Text-to-Speech לא קיבל את המפתח, מנסה דרך Gemini API…'); k--; continue }
      if ((e.status === 429 || e.status >= 500 || !e.status) && k < 6) { await sleep(2000 * 2 ** k); continue }
      throw e;
    }
  }
}
if (todo.length) {
  if (!KEY) { console.error(`חסר מפתח: צריך להגדיר GEMINI_API_KEY. ${todo.length} משפטים מחכים להקלטה.`); process.exit(2) }
  console.log(`מקליט ${todo.length} משפטים (${jobs.length - todo.length} כבר קיימים). מורה: ${VOICE.c}, בוחן: ${VOICE.t}`);
  let done = 0, failed = 0; const queue = [...todo], N = +(process.env.TTS_PARALLEL || 3);
  await Promise.all(Array.from({ length: N }, async () => { for (let j; (j = queue.shift());) { try { await record(j); done++ } catch (e) { failed++; console.error('נכשל:', j.who, j.text, '\n  ', e.message, record.cloudErr ? '\n   (Cloud TTS: ' + record.cloudErr + ')' : '') ; if (failed > 5) { queue.length = 0 } } if ((done + failed) % 20 === 0) console.log(`${done + failed}/${todo.length}`) } }));
  console.log(`הוקלטו ${done}, נכשלו ${failed}`);
}
const wanted = new Set(jobs.map(j => j.id));
if (args.has('--prune')) for (const f of fs.readdirSync(out)) if (f.endsWith('.mp3') && !wanted.has(f.slice(0, -4))) fs.rmSync(out + f);
const files = jobs.map(j => j.id).filter(have);
fs.writeFileSync(out + 'manifest.json', JSON.stringify({ v: 1, files }) + '\n');
console.log(`manifest: ${files.length} מתוך ${jobs.length} משפטים מוקלטים`);
process.exit(files.length === jobs.length ? 0 : 1);
