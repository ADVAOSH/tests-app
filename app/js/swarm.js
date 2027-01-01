// משותף לסימולטור הראשי ולערים
import * as T from 'three';
// הרבה עותקים של אותו דבר (עצים, רכבים חונים, פנסים): קריאת ציור אחת לקרובים ואחת לרחוקים, במקום אחת לכל גוש.
// הרשימות מתמלאות מחדש כשהנהג מתקדם, ונכנס אליהן רק מה שלפניו או קרוב אליו
export class Swarm {
  static ground = () => 0; // גובה הקרקע. בערים עם הרים world3d.js מחליף את זה

  constructor(S, list, near, far, mat, set, { hi = 48, mid = 78, cut = 380, cast = true, back = 70 } = {}) { const n = list.length, M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), Y = new T.Vector3(0, 1, 0), O = { scale: new T.Vector3(), rot: 0, y: 0, color: null }; Object.assign(this, { hi, cut, mid, back, m: new Float32Array(n * 16), c: null, cell: new Map(), list });
    list.forEach((p, i) => { O.scale.set(1, 1, 1); O.rot = O.y = 0; O.color = null; set(p, O); M.compose(V.set(p[0], O.y + Swarm.ground(p[0], p[1]), p[1]), Q.setFromAxisAngle(Y, O.rot), O.scale).toArray(this.m, i * 16); if (O.color) (this.c ||= new Float32Array(n * 3)).set([O.color.r, O.color.g, O.color.b], i * 3); const k = Math.floor(p[0] / 40) * 4096 + Math.floor(p[1] / 40); (this.cell.get(k) || this.cell.set(k, []).get(k)).push(i) });
    const mk = (g, cap, sh) => { const q = new T.InstancedMesh(g, mat, Math.max(1, cap)); q.count = 0; q.frustumCulled = false; q.castShadow = sh; q.receiveShadow = sh; q.renderOrder = mat.alphaTest ? 1 : 0; q.matrixAutoUpdate = false; q.instanceMatrix.setUsage(T.DynamicDrawUsage); if (this.c) { q.instanceColor = new T.InstancedBufferAttribute(new Float32Array(Math.max(1, cap) * 3), 3); q.instanceColor.setUsage(T.DynamicDrawUsage) } S.add(q); return q };
    // קרובים, אמצע (עדיין מטילים צל) ורחוקים
    this.L = far ? [mk(near, n, cast), mk(far, n, cast, 1), mk(far, n, false)] : [mk(near, n, cast), null, mk(near, n, false)] }
  update(x, z, dx, dz) { const L = this.L, N = [0, 0, 0], r = Math.ceil(this.cut / 40), cx = Math.floor(x / 40), cz = Math.floor(z / 40), h2 = this.hi ** 2, m2 = this.mid ** 2, c2 = this.cut ** 2; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const q = this.cell.get((cx + a) * 4096 + cz + b); if (q) for (const i of q) { const p = this.list[i], X = p[0] - x, Z = p[1] - z, d = X * X + Z * Z; if (d > c2 || X * dx + Z * dz < -this.back) continue; const k = L[1] ? d < h2 ? 0 : d < m2 ? 1 : 2 : d < m2 ? 0 : 2, t = L[k], o = N[k]++; for (let v = 0, A = t.instanceMatrix.array, s = i * 16, e = o * 16; v < 16; v++) A[e + v] = this.m[s + v]; if (this.c) for (let v = 0, A = t.instanceColor.array; v < 3; v++) A[o * 3 + v] = this.c[i * 3 + v] } }
    L.forEach((t, k) => { if (!t) return; t.count = N[k]; t.visible = N[k] > 0; for (const [A, w] of [[t.instanceMatrix, 16], [t.instanceColor, 3]]) if (A && N[k]) { A.clearUpdateRanges(); A.addUpdateRange(0, N[k] * w); A.needsUpdate = true } }) }
}
