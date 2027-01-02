// רשימת הערים למסך הבחירה, בלי לטעון את קובצי העולם הגדולים: js/cities.js
import { existsSync, writeFileSync } from 'node:fs';
import { AREAS } from './areas.mjs';
import { FILMED } from './cities.mjs';
// מסלול ארוך שמתרחק מנקודת היציאה ואין לו תיאור שפורסם לא נכנס לרשימה: נשארים באזור הטסט
const reach = r => { let m = 0; for (let i = 0; i < r.p.length; i += 3) m = Math.max(m, Math.hypot(r.p[i] - r.p[0], r.p[i + 1] - r.p[1])); return m }, near = r => r.real || FILMED.has(r.id) || reach(r) <= 2200;
const L = []; for (const id of ['krayot', 'holon', 'beersheva', ...Object.keys(AREAS)]) { if (L.some(c => c.id === id)) continue; const f = new URL('../../app/cities/js/world-' + id + '.js', import.meta.url); if (!existsSync(f)) continue; const W = (await import(f)).default, A = AREAS[id]; L.push({ id, name: W.name, start: W.start, tests: W.routes.filter(r => r.test).length, src: A.src || (id === 'holon' ? 'site' : 'gov'), routes: W.routes.filter(r => !r.hide && !r.test && near(r)).map(r => ({ id: r.id, name: r.name, sub: r.sub, len: r.len, ...(FILMED.has(r.id) ? { film: 1 } : {}) })) }) }
writeFileSync(new URL('../../app/cities/js/cities.js', import.meta.url), '// נוצר על ידי tools/index.mjs\nexport default ' + JSON.stringify(L) + ';\n'); console.log(L.length, 'cities', L.reduce((a, c) => a + c.routes.length, 0), 'routes');
