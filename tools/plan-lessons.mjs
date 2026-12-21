// בוחר לכל שיעור מסלול ברירת מחדל ואזור קבוע על המפה, וכותב את app/js/routes.js.
// מריצים שוב רק אם משנים את המפה (map.js) או את דרישות השיעורים: node tools/plan-lessons.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../app/js/', import.meta.url));
if (!fs.existsSync(root + 'routes.js')) fs.writeFileSync(root + 'routes.js', 'export const ROUTES = {};\n');
const M = await import(root + 'map.js'), { LESSONS, lessonOpt } = await import(root + 'content.js');
const R = M.rng(7), ZC = 6, ZR = 6, out = {}, used = new Set();
const zoneNodes = (zc, zr, pad) => Object.values(M.NODES).filter(n => { const c = n.c * ZC / M.NC, r = n.r * ZR / M.NR; return c >= zc - pad && c < zc + 1 + pad && r >= zr - pad && r < zr + 1 + pad }).map(n => n.id);
LESSONS.forEach((l, i) => {
  const zr = Math.floor(i / ZC), k = i % ZC, zc = zr % 2 ? k : ZC - 1 - k; let best = null;   // נחש: מתחילים למעלה מימין
  for (const pad of [0, .5, 1, 2, 6]) { const starts = zoneNodes(zc, zr, pad).filter(id => !used.has(id)); if (!starts.length) continue;
    const r = M.genRoute(l.n, { ...lessonOpt(l), starts, rand: R, tries: 3000 }); if (r && (!best || r.miss < best.miss)) best = r; if (best && !best.miss) break }
  if (!best || best.miss) throw new Error('no route for lesson ' + l.id + ' miss=' + (best && best.miss));
  used.add(best[0]); out[l.id] = [...best]; console.log(l.id.padEnd(9), best.join(' '));
});
fs.writeFileSync(root + 'routes.js', '// נוצר על ידי tools/plan-lessons.mjs. לא לערוך ביד.\nexport const ROUTES = ' + JSON.stringify(out).replace(/],/g, '],\n  ').replace('{', '{\n  ').replace(/}$/, '\n}') + ';\n');
