// מקליט את כל המשפטים של המורה (c) ושל הבוחן (t) ב-Gemini TTS, ושומר אותם ב-app/audio/.
//
//   GCP_TTS_SA_KEY=...  node tools/tts.mjs            מקליט רק מה שחסר (Gemini TTS דרך Google Cloud)
//   GEMINI_API_KEY=...  node tools/tts.mjs            אותו דבר עם מפתח של AI Studio
//   node tools/tts.mjs --list                          מדפיס את רשימת המשפטים, בלי להקליט
//   node tools/tts.mjs --force                         מקליט הכול מחדש
//   node tools/tts.mjs --nikud                         מקליט מחדש רק משפטים שיש בהם מילה מטבלת הניקוד
//   node tools/tts.mjs --prune                         מוחק הקלטות של משפטים שכבר לא בשימוש
//
// המפתח נקרא רק ממשתני הסביבה GCP_TTS_SA_KEY / GEMINI_API_KEY (או GOOGLE_API_KEY). הוא לא נכתב לשום קובץ ולא מודפס.
// עם GCP_TTS_SA_KEY ההקלטה עוברת דרך Vertex AI. בלעדיו: Cloud Text-to-Speech, ואם המפתח הוא של AI Studio הכלי עובר ל-Gemini API לבד.
// בסביבת ענן עם פרוקסי מריצים עם NODE_USE_ENV_PROXY=1.
// משתנים אופציונליים: TTS_API (cloud/studio), TTS_MODEL, TTS_VOICE_C, TTS_VOICE_T, TTS_PARALLEL, TTS_LOUD, TTS_ONLY (מזהים מופרדים בפסיק).
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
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
// טעויות שבהן הבוחן מתערב (הטבלה IV) נאמרות גם הן בטסט. act() היא קריאה ל-err מתוך ההתערבות המוקדמת
const IVK = new Set([...between('const IV = {', 'export function createDrive(').matchAll(/(\w\w): '/g)].map(m => m[1]));
for (const { index: i } of sim.matchAll(/(?:err|act)\(/g)) {
  if (/[\w$.]/.test(sim[i - 1] || '')) continue;
  let d = 0, j = i + 3, q = null; for (; j < sim.length; j++) { const c = sim[j]; if (q) { if (c === '\\') j++; else if (c === q) q = null } else if (c === "'" || c === '`' || c === '"') q = c; else if (c === '(') d++; else if (c === ')' && --d === 0) break }
  const call = sim.slice(i, j + 1); if (call.startsWith('err(k,')) continue;
  const tpl = call.includes('`'), texts = lits(tpl ? call.replace(/`[^`]*`/g, '') : call), stop = /,\s*'x'\s*,/.test(call) || IVK.has((call.match(/^(?:err|act)\('(\w\w)/) || [])[1]);
  for (const t of texts) { add(coach, t); if (stop) add(tester, t) }
}
// הוראה שנאמרת רק בערים האמיתיות (app/cities/js/drive.js)
for (const set of [coach, tester]) add(set, 'בצומת הבא בצע פניית פרסה');
for (const l of LESSONS) add(coach, lessonIntro(l));
const jobs = [...[...coach].map(s => ['c', s]), ...[...tester].map(s => ['t', s])].map(([who, text]) => ({ who, text, id: clipId(who, text) }));
if (args.has('--list')) { for (const j of jobs) console.log(j.who, j.id, j.text); console.log(`\n${coach.size} משפטים למורה, ${tester.size} לבוחן, ${jobs.reduce((n, j) => n + j.text.length, 0)} תווים בסך הכול`); process.exit(0) }

// ---------- הקלטה
const KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = process.env.TTS_MODEL || 'gemini-2.5-flash-tts';
const VOICE = { c: process.env.TTS_VOICE_C || 'Achird', t: process.env.TTS_VOICE_T || 'Charon' };
const STYLE = {
  c: 'A calm, warm Israeli driving instructor sitting next to a student. Natural native spoken Hebrew, clear, relaxed pace, friendly and encouraging',
  t: 'An official Israeli driving test examiner. Natural native spoken Hebrew, short, neutral, matter-of-fact, no emotion'
};
// מילים שבלי ניקוד Gemini קרא לא נכון (למשל "המשך" כמו "המשיך"). הניקוד נשלח רק למודל, שם הקובץ נגזר מהטקסט המקורי.
const NIKUD = { 'המשך': 'הַמְשֵׁךְ', 'חנה': 'חֲנֵה', 'אותתת': 'אוֹתַתָּ', 'האטת': 'הֵאַטְתָּ', 'נכנסת': 'נִכְנַסְתָּ', 'לחץ': 'לְחַץ', 'מאותת': 'מְאוֹתֵת', 'במקומך': 'בִּמְקוֹמְךָ', 'מרוכב': 'מֵרוֹכֵב', 'סטית': 'סָטִיתָ' };
const say = t => t.replace(/[\u05d0-\u05ea]+/g, w => NIKUD[w] || w);
const LOUD = +(process.env.TTS_LOUD || -19);   // עוצמה ממוצעת של כל קליפ, בדציבלים
fs.mkdirSync(out, { recursive: true });
const have = id => fs.existsSync(out + id + '.mp3') && fs.statSync(out + id + '.mp3').size > 800;
const ONLY = process.env.TTS_ONLY && new Set(process.env.TTS_ONLY.split(','));
const todo = jobs.filter(j => args.has('--nikud') ? say(j.text) !== j.text : ONLY ? ONLY.has(j.id) : args.has('--force') || !have(j.id));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SA_KEY = process.env.GCP_TTS_SA_KEY;
let api = process.env.TTS_API || (SA_KEY ? 'vertex' : 'cloud');   // vertex = Gemini דרך Google Cloud, cloud = Cloud Text-to-Speech, studio = Gemini API
async function cloud(j) {
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ input: { prompt: 'Say this as: ' + STYLE[j.who], text: say(j.text) }, voice: { languageCode: 'he-IL', name: VOICE[j.who], modelName: MODEL }, audioConfig: { audioEncoding: 'MP3' } }) });
  if (!r.ok) throw Object.assign(new Error('Cloud TTS ' + r.status + ': ' + (await r.text()).slice(0, 300)), { status: r.status });
  return Buffer.from((await r.json()).audioContent, 'base64');
}
// ---------- Gemini TTS 3.8: הסגנון נשלח בשדה נפרד (speech metadata) ולא בתוך הטקסט, אחרת המודל מקריא גם אותו.
const gain = f => { const o = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, n = k => +(o.match(new RegExp(k + ': (-?[\\d.]+) dB')) || [0, 0])[1]; return Math.min(LOUD - n('mean_volume'), -1 - n('max_volume')) };
// WAV (24kHz, 16 ביט, מונו) -> MP3: חותך שקט בהתחלה ובסוף, משווה עוצמה בין הקליפים, ומשאיר 60 אלפיות שנייה של שקט בקצוות
function toMp3(b64, id) {
  const wav = out + id + '.wav', cut = out + id + '.cut.wav', mp3 = out + id + '.tmp.mp3'; fs.writeFileSync(wav, Buffer.from(b64, 'base64'));
  try {
    const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06';
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', wav, '-af', `${trim},areverse,${trim},areverse`, cut]);
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', cut, '-af', `volume=${gain(cut).toFixed(1)}dB`, '-ar', '24000', '-ac', '1', '-b:a', '48k', mp3]);
    return fs.readFileSync(mp3);
  } finally { for (const f of [wav, cut, mp3]) fs.rmSync(f, { force: true }) }
}
async function post(name, url, key, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
  if (!r.ok) { const t = (await r.text()).slice(0, 300); throw Object.assign(new Error(name + ' ' + r.status + ': ' + t), { status: r.status, daily: /per day/i.test(t) }) }
  return r.json();
}
// Gemini דרך Google Cloud (Vertex AI), עם מפתח שמקושר לחשבון שירות: GCP_TTS_SA_KEY
async function vertex(j) {
  const model = process.env.TTS_MODEL || 'gemini-3.8-flash-tts';
  const d = await post('Vertex AI', `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent`, SA_KEY,
    { contents: [{ role: 'user', parts: [{ text: say(j.text), speechMetadata: { style: STYLE[j.who] } }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { languageCode: 'he-IL', voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE[j.who] } } } } });
  const part = d.candidates?.[0]?.content?.parts?.find(p => p.inlineData); if (!part) throw new Error('Vertex AI: no audio in the response');
  return toMp3(part.inlineData.data, j.id);
}
// Gemini API (מפתח של AI Studio). ברמה החינמית יש רק 10 בקשות ביום למודל.
async function studio(j) {
  const model = process.env.TTS_MODEL || 'gemini-3.8-flash-tts';
  const d = await post('Gemini API', 'https://generativelanguage.googleapis.com/v1beta/interactions', KEY,
    { model, input: [{ type: 'user_input', content: [{ type: 'text', text: say(j.text), annotations: [{ type: 'speech_metadata', style: STYLE[j.who] }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: VOICE[j.who] }] } });
  const part = d.steps?.flatMap(s => s.content || []).find(c => c.type === 'audio' && c.data); if (!part) throw new Error('Gemini API: no audio in the response');
  return toMp3(part.data, j.id);
}
const API = { cloud, studio, vertex };
async function record(j) {
  for (let k = 0; ; k++) {
    try { const buf = await API[api](j); if (buf.length < 800) throw new Error('empty audio'); fs.writeFileSync(out + j.id + '.mp3', buf); return }
    catch (e) {
      if (api === 'cloud' && (e.status === 403 || e.status === 400 || e.status === 401) && !record.switched) { record.switched = true; record.cloudErr = e.message; api = 'studio'; console.log('Cloud Text-to-Speech לא קיבל את המפתח, מנסה דרך Gemini API…'); k--; continue }
      if (!e.daily && (e.status === 429 || e.status >= 500 || !e.status) && k < 6) { if (!record.warned) { record.warned = true; console.log('ממתין ומנסה שוב:', e.message.slice(0, 160)) } await sleep(2000 * 2 ** k); continue }
      throw e;
    }
  }
}
if (todo.length) {
  if (!(api === 'vertex' ? SA_KEY : KEY)) { console.error(`חסר מפתח: צריך להגדיר GCP_TTS_SA_KEY או GEMINI_API_KEY. ${todo.length} משפטים מחכים להקלטה.`); process.exit(2) }
  console.log(`מקליט ${todo.length} משפטים (${jobs.filter(j => have(j.id)).length} כבר קיימים). מורה: ${VOICE.c}, בוחן: ${VOICE.t}`);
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
