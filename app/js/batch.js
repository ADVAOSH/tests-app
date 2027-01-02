// מאחד דברים קבועים שיש להם אותו חומר לקריאת ציור אחת (BatchedMesh). במקום מאות קריאות לתמונה נשארות עשרות,
// וזה מה שמאפשר לכרטיס מסך מובנה במחשב ולטלפון להחזיק צללים ורזולוציה מלאה. כל חלק עדיין נעלם כשהוא מחוץ לשדה הראייה
import * as T from 'three';
const keep = typeof location !== 'undefined' && /[?&]manual/.test(location.search); // כלי הבדיקה צריכים את הצורות גם אחרי שעלו לכרטיס המסך
const drop = function () { this.array = null };
class Part { // חלק אחד בתוך האיחוד. נראה רק אם הוא גם קרוב וגם דולק
  constructor(b, i) { this.b = b; this.i = i; this.on = this.near = true }
  set visible(v) { this.near = v; this.b.setVisibleAt(this.i, v && this.on) }
  set lit(v) { this.on = v; this.b.setVisibleAt(this.i, v && this.near) }
  traverse() { } }
// list: [צורה, מטריצה או null]. אותה צורה שחוזרת נשמרת פעם אחת
export function batch(S, mat, list, { order = 0, cast = false, receive = true } = {}) {
  const geos = new Map(); let V = 0, I = 0; for (const [g] of list) if (!geos.has(g)) { geos.set(g, -1); V += g.attributes.position.count; if (g.index) I += g.index.count }
  const b = new T.BatchedMesh(list.length, V, I, mat); b.renderOrder = order; b.castShadow = cast; b.receiveShadow = receive; b.frustumCulled = false; b.matrixAutoUpdate = false; b.sortObjects = !mat.transparent && list.length > 1;
  const P = list.map(([g, m]) => { let k = geos.get(g); if (k < 0) { if (!g.boundingSphere) g.computeBoundingSphere(); geos.set(g, k = b.addGeometry(g)) } const i = b.addInstance(k); if (m) b.setMatrixAt(i, m); return new Part(b, i) });
  for (const k in b.geometry.attributes) { const a = b.geometry.attributes[k]; a.clearUpdateRanges(); if (!keep) a.onUpload(drop) } if (b.geometry.index) b.geometry.index.clearUpdateRanges(); S.add(b); return P }

// אוסף גופים קבועים מתוך קבוצות (רמזורים, חצים, שלטים, בניינים מיוחדים) ומאחד אותם לפי חומר.
// far = רשימות {m} של הסתרה מרחוק: החלקים שאוחדו ממשיכים להיעלם ולהופיע יחד עם הקבוצה שלהם
const norm = g => { const o = new T.BufferGeometry(), q = g.index ? g.toNonIndexed() : g; for (const k of ['position', 'normal', 'uv', 'color']) if (q.attributes[k]) o.setAttribute(k, q.attributes[k]); return o };
const plain = m => m.type === 'MeshLambertMaterial' || m.type === 'MeshBasicMaterial' || m.type === 'MeshStandardMaterial';
const sig = m => m.map || m.normalMap || m.emissiveMap ? m.uuid : [m.type, m.color.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.side, m.transparent, m.opacity, m.vertexColors, m.polygonOffset, m.polygonOffsetFactor, m.depthWrite, m.roughness, m.metalness].join();
// שלטים קטנים: לכל אחד יש תמונה משלו. כאן הם נארזים לתמונה גדולה אחת, וכולם מצוירים יחד
function atlas(L) { const W = 2048, G = 6, by = new Map(), rows = []; for (const o of L) { const t = o.material.map; if (!by.has(t)) by.set(t, null) } const T0 = [...by.keys()].sort((a, b) => b.image.height - a.image.height); let x = 0, y = 0, h = 0; for (const t of T0) { const { width: w, height: k } = t.image; if (x + w > W) { x = 0; y += h; h = 0 } by.set(t, [x, y, w, k]); x += w + G; h = Math.max(h, k + G) } const H = y + h; if (H > 4096) return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); for (const [t, [x, y]] of by) { g.drawImage(t.image, x, y) } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = L[0].material.clone(); m.map = t; if (m.emissiveMap) m.emissiveMap = t;
  for (const o of L) { const [x, y, w, k] = by.get(o.material.map), q = o.geometry = norm(o.geometry), u = q.attributes.uv = q.attributes.uv.clone(); for (let i = 0; i < u.count; i++) u.setXY(i, (x + 1 + u.getX(i) * (w - 2)) / W, 1 - (y + 1 + (1 - u.getY(i)) * (k - 2)) / H) } for (const o of L) o.material = m; for (const t of by.keys()) t.dispose(); return m }
const isBoard = o => o.geometry.type === 'PlaneGeometry' && o.material.map?.isCanvasTexture && o.material.map.wrapS === T.ClampToEdgeWrapping && !o.material.transparent && o.material.map.image.width <= 512 && (!o.material.emissiveMap || o.material.emissiveMap === o.material.map);

export function collect(S, far, skip = new Set()) {
  { const K = new Map(); S.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && isBoard(o) && !o.userData.move) { const k = [o.material.type, o.material.side, o.material.emissiveIntensity].join(); (K.get(k) || K.set(k, []).get(k)).push(o) } }); for (const L of K.values()) if (L.length > 1) atlas(L) }
  const by = new Map(), own = new Map(), G = new Map(); S.updateMatrixWorld(true); for (const f of far) if (f.m.isObject3D) own.set(f.m, f);
  const go = (o, f, lit) => { if (skip.has(o) || o.isBatchedMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isLight || o.isCamera || o.userData.move) return; f = own.get(o) || f; if (!o.visible && !o.userData.lamp && !f) return;
    if (o.isMesh && !Array.isArray(o.material) && plain(o.material) && o.material.visible && o.frustumCulled && !o.children.length) { const at = Object.keys(o.geometry.attributes).filter(k => k !== 'uv2').sort().join(), k = [sig(o.material), at, o.renderOrder, o.castShadow, o.receiveShadow].join('|'); (by.get(k) || by.set(k, []).get(k)).push([o, f]) }
    else for (const c of [...o.children]) go(c, f) };
  for (const c of [...S.children]) go(c, null);
  for (const L of by.values()) { if (L.length < 2) continue; const a = L[0][0], P = batch(S, a.material, L.map(([o]) => [G.get(o.geometry) || G.set(o.geometry, norm(o.geometry)).get(o.geometry), o.matrixWorld.clone()]), { order: a.renderOrder, cast: a.castShadow, receive: a.receiveShadow });
    L.forEach(([o, f], i) => { const p = P[i]; if (o.userData.lamp) { p.lit = false; o.userData.part = p } o.parent.remove(o); if (f) { (f.parts ||= []).push(p); p.visible = f.m.visible } }) }
  for (const f of far) if (f.parts) { const g = f.m; f.m = { parts: f.parts, set visible(v) { g.visible = v; for (const p of this.parts) p.visible = v }, traverse: h => g.traverse(h) } } }

// רכבים שנוסעים: כל הגופים בקריאת ציור אחת, כל הפנסים בשנייה וכל הצללים בשלישית. כל רכב נשאר קבוצה רגילה עם מקום וכיוון, ו-sync מעתיק אותם
export class Fleet { constructor(S, mat) { this.S = S; this.mat = mat; this.L = [] }
  add(geo, tail, blob, color, tailM) { const g = new T.Group(); g.userData.t = { material: tailM }; g.userData.move = 1; g.visible = false; this.S.add(g); this.L.push({ g, geo, tail, blob, color }); return g }
  build() { const L = this.L, S = this.S; if (!L.length) return; const one = (k, m, o) => batch(S, m, L.map(c => [c[k], null]), o)[0].b; this.A = one('geo', this.mat, { cast: false }); L.forEach((c, i) => this.A.setColorAt(i, c.color)); this.B = one('tail', new T.MeshBasicMaterial(), { receive: false }); for (let i = 0; i < L.length; i++) this.B.setColorAt(i, L[i].g.userData.t.material.color); blobs(L); this.C = batch(S, L[0].blob.material.clone(), L.map(c => [c.blob.geometry, null]), { order: .5, receive: false })[0].b; this.sync() }
  sync() { if (!this.A) return; this.L.forEach((c, i) => { const v = c.g.visible; if (v !== c.v) { c.v = v; for (const b of [this.A, this.C]) b.setVisibleAt(i, v) } const lit = v && c.g.userData.t.material.color.r > .9; if (lit !== c.lit) { c.lit = lit; this.B.setVisibleAt(i, lit) } if (!v) return; c.g.updateMatrix(); for (const b of [this.A, this.B, this.C]) b.setMatrixAt(i, c.g.matrix); const m = c.g.userData.t.material; if (m !== c.m) { c.m = m; this.B.setColorAt(i, m.color) } }) } }
const blobs = L => { const seen = new Set(); for (const { blob } of L) if (!seen.has(blob.geometry)) { seen.add(blob.geometry); blob.updateMatrix(); blob.geometry.applyMatrix4(blob.matrix) } };
