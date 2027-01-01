// אנשים: גוף, בגדים ושיער אמיתיים על שלד, עם הליכה. הדמויות נבנו מנתוני MakeHuman (CC0), ראו app/gfx/CREDITS.md.
// loadPeople() נקראת לפני הנסיעה. אם הקבצים לא נטענו, person() מחזיר null והקורא מצייר דמות פשוטה.
import * as T from 'three';
export const ADULTS = ['man', 'woman', 'suit', 'lady', 'teen', 'grandpa', 'grandma'], KIDS = ['boy', 'girl'];
const DB = {}; let wait = null;
const V = (x, y, z) => new T.Vector3(x, y, z), base = new URL('../gfx/people/', import.meta.url).href;
async function one(n) {
  const [buf, map] = await Promise.all([fetch(base + n + '.bin').then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer() }), new T.TextureLoader().loadAsync(base + n + '.webp')]);
  const L = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L))), N = h.v, g = new T.BufferGeometry(); let o = 4 + L;
  const at = (C, k, norm, b) => { const a = new C(buf, o, N * k); o += a.byteLength; return new T.BufferAttribute(a, k, norm) };
  const p = at(Int16Array, 4), pf = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) pf[i * 3 + k] = p.array[i * 4 + k] / 14000;
  g.setAttribute('position', new T.BufferAttribute(pf, 3)); const nn = at(Int8Array, 4, true), nf = new Float32Array(N * 3); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) nf[i * 3 + k] = nn.array[i * 4 + k] / 127; g.setAttribute('normal', new T.BufferAttribute(nf, 3)); g.setAttribute('uv', at(Uint16Array, 2, true)); g.setAttribute('skinIndex', at(Uint8Array, 4)); g.setAttribute('skinWeight', at(Uint8Array, 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(buf, o, h.i), 1));
  g.boundingSphere = new T.Sphere(V(0, h.h / 2, 0), h.h * .75); map.colorSpace = T.SRGBColorSpace; map.flipY = false; map.anisotropy = 4;
  const mat = new T.MeshStandardMaterial({ map, alphaTest: .35, roughness: .82, metalness: 0, side: T.DoubleSide, envMapIntensity: .8 }); g.userData.keep = mat.userData.keep = true; DB[n] = { g, mat, b: h.b, h: h.h } }
export const loadPeople = (names = [...ADULTS, ...KIDS, 'worker']) => wait ||= Promise.all(names.map(n => one(n).catch(() => { }))).then(() => Object.keys(DB).length);
export const has = n => !!DB[n];

// סיבוב סביב ציר של העולם, גם כשהעצם עצמה נטויה. כל העצמות מתחילות בלי סיבוב, ולכן הציר המקומי זהה לציר של הגוף
const X = V(1, 0, 0), Z = V(0, 0, 1), Y = V(0, 1, 0), q1 = new T.Quaternion(), q2 = new T.Quaternion();
export function person(n, scale = 1) {
  const D = DB[n]; if (!D) return null; const bones = D.b.map(([name]) => { const b = new T.Bone(); b.name = name; return b }), B = {}; D.b.forEach(([name, p, x, y, z], i) => { const P = p < 0 ? [0, 0, 0] : D.b[p].slice(2); bones[i].position.set(x - P[0], y - P[1], z - P[2]); if (p >= 0) bones[p].add(bones[i]); B[name] = bones[i] });
  const m = new T.SkinnedMesh(D.g, D.mat), G = new T.Group(); m.add(bones[0]); m.bind(new T.Skeleton(bones)); m.castShadow = false; m.receiveShadow = false; G.add(m); G.scale.setScalar(scale);
  // הידיים יורדות מתנוחת הבסיס אל צידי הגוף. הזווית נמדדת מהשלד של כל אדם
  const dir = (a, b) => { const p = D.b.find(q => q[0] === a), c = D.b.find(q => q[0] === b); return V(c[2] - p[2], c[3] - p[3], c[4] - p[4]).normalize() }, rest = {};
  for (const s of ['l', 'r']) { const u = dir('upperarm_' + s, 'lowerarm_' + s), sg = Math.sign(u.x), lo = dir('lowerarm_' + s, 'hand_' + s); rest[s] = { sg, u: new T.Quaternion().setFromUnitVectors(u, V(sg * .13, -1, .03).normalize()) }; rest[s].e = new T.Quaternion().setFromUnitVectors(lo.clone().applyQuaternion(rest[s].u), V(sg * .06, -1, -.16).normalize()); rest[s].e.premultiply(new T.Quaternion().copy(rest[s].u).invert()).multiply(rest[s].u) }
  // גם הרגליים: בתנוחת הבסיס הן מפושקות, ואדם שעומד או הולך מחזיק אותן כמעט צמודות
  for (const s of ['l', 'r']) { const t = dir('thigh_' + s, 'foot_' + s); rest[s].k = new T.Quaternion().setFromUnitVectors(t, V(Math.sign(t.x) * .035, t.y, t.z).normalize()); rest[s].ki = rest[s].k.clone().invert() }
  const thigh = (s, a) => B['thigh_' + s].quaternion.setFromAxisAngle(X, a).multiply(rest[s].k), low = (b, s, a) => B[b + '_' + s].quaternion.copy(rest[s].ki).multiply(q1.setFromAxisAngle(X, a)).multiply(rest[s].k), foot = (s, a) => B['foot_' + s].quaternion.copy(rest[s].ki).multiply(q1.setFromAxisAngle(X, a));
  const hip = B.pelvis.position.clone(), rx = (b, a) => b.quaternion.setFromAxisAngle(X, a), H = D.h / 1.75;
  const arm = (s, sw, el) => { const r = rest[s]; B['upperarm_' + s].quaternion.copy(q1.setFromAxisAngle(X, sw)).multiply(r.u); q2.copy(r.u).invert(); q1.setFromAxisAngle(X, el); B['lowerarm_' + s].quaternion.copy(q2).multiply(q1).multiply(r.u).multiply(r.e) };
  const leg = (s, t) => { // t = מקום במחזור הצעד. הירך מתנדנדת, הברך מתכופפת כשהרגל באוויר, והעקב נוחת ראשון
    const c = Math.sin(t), fl = Math.max(0, Math.cos(t)); thigh(s, c * .42 + .06); low('calf', s, -(.08 + .95 * fl * fl * (.55 + .45 * Math.cos(t + .5)))); foot(s, .04 - .1 * c + .25 * Math.max(0, -Math.sin(t - .5)) * (1 - fl)) };
  const U = G.userData; U.h = D.h * scale; U.mesh = m; U.B = B;
  U.walk = (t, k = 1) => { if (k < .02) return U.stand(t); leg('l', t); leg('r', t + Math.PI); arm('l', -Math.sin(t) * .38, .22 + .12 * Math.max(0, -Math.sin(t))); arm('r', Math.sin(t) * .38, .22 + .12 * Math.max(0, Math.sin(t))); B.pelvis.position.set(hip.x + Math.sin(t + Math.PI / 2) * .012, hip.y + (Math.cos(t * 2) * .016 - .018) * H, hip.z); B.pelvis.quaternion.setFromAxisAngle(Y, Math.sin(t) * .09); B.spine_02.quaternion.setFromAxisAngle(Y, -Math.sin(t) * .15).multiply(q1.setFromAxisAngle(X, -.04)); rx(B.head, .03) };
  U.stand = t => { const s = Math.sin(t * .35); for (const a of ['l', 'r']) { thigh(a, .02); low('calf', a, -.05); foot(a, .03) } B.thigh_l.quaternion.multiply(q1.setFromAxisAngle(Z, -.05)); arm('l', .03, .18); arm('r', -.02, .22); B.pelvis.position.set(hip.x + s * .008, hip.y - .004, hip.z); B.pelvis.quaternion.setFromAxisAngle(Z, s * .012); B.spine_02.quaternion.setFromAxisAngle(Z, -s * .02); B.head.quaternion.setFromAxisAngle(Y, Math.sin(t * .23) * .5) };
  // רוכב: a = {lean, thigh:[l,r], calf:[l,r], arm, elbow}
  U.pose = a => { B.pelvis.position.copy(hip); rx(B.pelvis, 0); rx(B.spine_02, -(a.lean || 0) * .5); rx(B.spine_01, -(a.lean || 0) * .5); rx(B.head, (a.lean || 0) * .7); ['l', 'r'].forEach((s, i) => { thigh(s, a.thigh[i]); low('calf', s, -a.calf[i]); foot(s, a.calf[i] - a.thigh[i]); arm(s, a.arm + (a.lean || 0), a.elbow) }) };
  U.stand(Math.random() * 20); return G }
