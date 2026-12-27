// בונה את העולם התלת־ממדי מנתוני הרחובות האמיתיים. יחידות: מטרים. x מזרחה, z דרומה.
import * as T from 'three';
export const LW = 3.3;
const COL = { asph: 0x3f444f, walk: 0xcfc7b4, ground: 0xb9b48d, grass: 0x86ad68, white: 0xf3f3f0, curb: 0xa9a294, leaf: 0x4c8538, leaf2: 0x5d9444, trunk: 0x6b4a2b, pole: 0x777b84 };
const CH = 220, rnd = s => { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
export const wayW = w => w.o ? Math.max(4.4, w.n * LW + (w.g ? 1.6 : .6)) : Math.max(w.n * LW, 3.5) * 2;

// אוסף משולשים לפי ריבועים של 220 מטר, כדי שהטלפון יצייר רק את מה שבשדה הראייה
class Bag {
  constructor(mat, uv) { this.m = mat; this.uv = uv; this.c = new Map(); this.col = new T.Color() }
  at(x, z) { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let b = this.c.get(k); if (!b) this.c.set(k, b = { p: [], n: [], c: [], u: [] }); return b }
  tri(b, A, B, C, n, col, ua, ub, uc) { b.p.push(...A, ...B, ...C); this.col.setHex(col); for (let i = 0; i < 3; i++) { b.n.push(...n); b.c.push(this.col.r, this.col.g, this.col.b) } if (this.uv) b.u.push(...ua, ...ub, ...uc) }
  quad(A, B, C, D, n, col, uv) { const b = this.at(A[0], A[2]); uv = uv || [[0, 0], [1, 0], [1, 1], [0, 1]]; this.tri(b, A, B, C, n, col, uv[0], uv[1], uv[2]); this.tri(b, A, C, D, n, col, uv[0], uv[2], uv[3]) }
  done(S) { for (const b of this.c.values()) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); if (this.uv) g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); const m = new T.Mesh(g, this.m); m.matrixAutoUpdate = false; S.add(m) } this.c.clear() }
}
const UP = [0, 1, 0];
function facade(draw) { const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); draw(g); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t }
export function textBoard(txt, w, h, bg = '#1c6b3a', fg = '#fff') { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, c.width - 16, c.height - 16); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; let fs = c.height * .52; do { g.font = '700 ' + fs + 'px Rubik, sans-serif'; fs *= .93 } while (g.measureText(txt).width > c.width - 50); g.fillText(txt, 256, c.height / 2 + 4); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, side: T.DoubleSide })) }

export function buildWorld(S, WD) {
  const N = WD.nodes, R = rnd(7), flat = new Bag(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  // חלוקת הכביש לקטעים: רצועה עם פינות מחוברות
  const strip = (pts, half, dy, col, a = -half, b = half) => { const L = pts.length; const nr = pts.map((_, i) => { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(L - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; return [-(q[2] - p[2]) / l, (q[0] - p[0]) / l] });
    for (let i = 0; i < L - 1; i++) { const P = pts[i], Q = pts[i + 1], f = (p, n, d) => [p[0] + n[0] * d, p[1] + dy, p[2] + n[1] * d]; flat.quad(f(P, nr[i], a), f(P, nr[i], b), f(Q, nr[i + 1], b), f(Q, nr[i + 1], a), UP, col) } };
  const disc = (x, y, z, r, col, k = 14) => { for (let i = 0; i < k; i++) { const a = i / k * 6.2832, b = (i + 1) / k * 6.2832; flat.tri(flat.at(x, z), [x, y, z], [x + r * Math.cos(b), y, z + r * Math.sin(b)], [x + r * Math.cos(a), y, z + r * Math.sin(a)], UP, col) } };
  const dens = q => { const o = [q[0]]; for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]), k = Math.ceil(L / 60); for (let j = 1; j <= k; j++) o.push(a.map((v, t) => v + (b[t] - v) * j / k)) } return o };
  const big = new T.Mesh(new T.PlaneGeometry(9000, 9000), new T.MeshLambertMaterial({ color: COL.ground, depthWrite: false })); big.renderOrder = -1; big.rotation.x = -Math.PI / 2; big.position.set(800, -.06, -1200); S.add(big);
  const poly = (f, y, col) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push(new T.Vector2(f[i], f[i + 1])); for (const t of T.ShapeUtils.triangulateShape(p, [])) flat.tri(flat.at(p[t[0]].x, p[t[0]].y), ...t.map(i => [p[i].x, y, p[i].y]), UP, col) };
  for (const g of WD.g) poly(g, -.03, COL.grass);
  for (const s of WD.sv) { const q = []; for (let i = 0; i < s.length; i += 2) q.push([s[i], 0, s[i + 1]]); strip(dens(q), 2.4, .015, 0x5a5e66) }
  for (const s of WD.rail) { const q = []; for (let i = 0; i < s.length; i += 2) q.push([s[i], 0, s[i + 1]]); const d = dens(q); strip(d, 1.7, .0, 0x8b8272); strip(d, 0, .06, 0x55585e, -.8, -.68); strip(d, 0, .06, 0x55585e, .68, .8) }
  // רוחב הכביש הרחב ביותר בכל צומת, כדי לדעת איפה לעצור את הסימונים
  const wide = N.map(() => 0); for (const w of WD.ways) for (const i of w.i) wide[i] = Math.max(wide[i], wayW(w));
  for (const w of WD.ways) { const q = w.i.map(i => [N[i][0], N[i][2], N[i][1]]), h = wayW(w) / 2, d = dens(q), rk = w.r * .003;
    strip(d, h + (w.r >= 5 ? 1.2 : 2.6), .02, w.r >= 5 ? 0x9a978c : COL.walk); strip(d, h + .22, .035, COL.curb); strip(d, h, .05 + rk, COL.asph);
    for (const i of w.i) if (N[i][4] >= 3) { disc(N[i][0], N[i][2] + .05 + rk, N[i][1], h, COL.asph) }
    if (Math.max(...q.map(p => p[1])) > 1) { // דופן ועמודים לגשר
      for (let i = 1; i < d.length; i++) { const a = d[i - 1], b = d[i]; if (a[1] < 1 && b[1] < 1) continue; const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / l, nz = (b[0] - a[0]) / l; for (const s of [-1, 1]) { const f = (p, y) => [p[0] + nx * s * (h + .9), y, p[2] + nz * s * (h + .9)]; flat.quad(f(a, a[1] + .8), f(b, b[1] + .8), f(b, Math.max(0, b[1] - 1)), f(a, Math.max(0, a[1] - 1)), [nx * s, 0, nz * s], 0xb9b6ab) }
        const f = (p, s) => [p[0] + nx * s * (h + .9), p[1] - .9, p[2] + nz * s * (h + .9)]; if (w.b) flat.quad(f(a, -1), f(b, -1), f(b, 1), f(a, 1), [0, -1, 0], 0x8f8c83) } }
    // סימוני נתיבים
    const lines = []; if (w.g) { } else if (w.o) { for (let k = 1; k < w.n; k++) lines.push([(k - w.n / 2) * LW, 1]) } else { lines.push([0, w.r >= 2 ? 0 : 1]); for (let k = 1; k < w.n; k++) lines.push([k * LW, 1], [-k * LW, 1]) }
    let run = 0; const mk = i => N[i][4] >= 3 ? wide[i] / 2 + 5 : 0;
    for (let i = 1; i < w.i.length; i++) { const a = q[i - 1], b = q[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-6, ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, s0 = mk(w.i[i - 1]), s1 = L - mk(w.i[i]);
      for (const [o, dash] of lines) for (let s = Math.max(s0, dash ? s0 - (run % 9) : s0); s < s1; s += dash ? 9 : 40) { const e = Math.min(s1, s + (dash ? 3 : 40)), t = Math.max(s0, s); if (e - t < .4) continue; const f = (s, d) => [a[0] + ux * s - uz * (o + d), a[1] + (b[1] - a[1]) * s / L + .085 + rk, a[2] + uz * s + ux * (o + d)]; flat.quad(f(t, -.07), f(t, .07), f(e, .07), f(e, -.07), UP, COL.white) }
      if (w.r >= 4) for (const o of [-h + .3, h - .3]) if (s1 > s0) { const f = (s, d) => [a[0] + ux * s - uz * (o + d), a[1] + (b[1] - a[1]) * s / L + .085 + rk, a[2] + uz * s + ux * (o + d)]; flat.quad(f(s0, -.07), f(s0, .07), f(s1, .07), f(s1, -.07), UP, o < 0 && w.o ? 0xe9c33a : COL.white) }
      run += L } }
  // מעברי חצייה
  for (const [x, z, hd, wd] of WD.cw) { const dx = Math.sin(hd), dz = -Math.cos(hd), rx = Math.cos(hd), rz = Math.sin(hd); for (let d = -wd / 2 + .4; d < wd / 2 - .3; d += 1) { const f = (s, e) => [x + dx * s + rx * (d + e), .095, z + dz * s + rz * (d + e)]; flat.quad(f(-1.6, 0), f(-1.6, .5), f(1.6, .5), f(1.6, 0), UP, COL.white) } }
  // איים בכיכרות: מרכז הטבעת
  const rings = []; { const seen = new Set(); for (const w of WD.ways) if (w.g && !seen.has(w)) { const grp = [w]; seen.add(w); for (let k = 0; k < grp.length; k++) for (const v of WD.ways) if (v.g && !seen.has(v) && v.i.some(i => grp[k].i.includes(i))) { seen.add(v); grp.push(v) } const ids = [...new Set(grp.flatMap(v => v.i))], xs = ids.map(i => N[i][0]), zs = ids.map(i => N[i][1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, r = ids.reduce((a, i) => a + Math.hypot(N[i][0] - x, N[i][1] - z), 0) / ids.length; rings.push({ x, z, r, ids: new Set(ids) }); const ri = r - wayW(w) / 2; if (ri > .8) { disc(x, .16, z, ri, COL.curb, 24); disc(x, .2, z, ri - .35, COL.grass, 24) } } }

  // ---------- בניינים
  const win = facade(g => { g.fillStyle = '#8fa3b5'; g.fillRect(20, 34, 36, 50); g.fillRect(74, 34, 36, 50); g.fillStyle = '#5d6f80'; g.fillRect(20, 34, 36, 9); g.fillRect(74, 34, 36, 9); g.fillStyle = '#d9d5cb'; g.fillRect(0, 120, 128, 8); g.fillStyle = '#fafafa'; g.fillRect(16, 84, 44, 5); g.fillRect(70, 84, 44, 5) });
  const shed = facade(g => { g.fillStyle = 'rgba(0,0,0,.07)'; for (let i = 0; i < 128; i += 16) g.fillRect(i, 0, 5, 128); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, 128, 5) });
  const wb = new Bag(new T.MeshLambertMaterial({ vertexColors: true, map: win, side: T.DoubleSide }), true), sb = new Bag(new T.MeshLambertMaterial({ vertexColors: true, map: shed, side: T.DoubleSide }), true);
  const PW = [0xeadfc8, 0xe2d6bd, 0xf1ebdd, 0xd8cdb8, 0xe6d3c0, 0xdad9d2], PI = [0xd8dade, 0xc3ccd4, 0xe4e0d6, 0xb8c2c8, 0xcfd6cc];
  for (const b of WD.b) { const ind = b[0], h = b[1], q = b.slice(2), n = q.length / 2, col = (ind ? PI : PW)[Math.floor(R() * (ind ? 5 : 6))], bag = ind ? sb : wb; let u = 0;
    for (let i = 0; i < n; i++) { const x0 = q[i * 2], z0 = q[i * 2 + 1], j = (i + 1) % n, x1 = q[j * 2], z1 = q[j * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < .05) continue; const nx = (z1 - z0) / L, nz = -(x1 - x0) / L, k = ind ? L / 4 : Math.max(1, Math.round(L / 4)), v = ind ? h / 8 : Math.max(1, Math.round(h / 3.1)); bag.quad([x0, 0, z0], [x1, 0, z1], [x1, h, z1], [x0, h, z0], [nx, 0, nz], col, [[u, 0], [u + k, 0], [u + k, v], [u, v]]);
      if (ind && L > 12) { const f = (t, y) => [x0 + (x1 - x0) * t + nx * .06, y, z0 + (z1 - z0) * t + nz * .06]; flat.quad(f(.08, .3), f(.92, .3), f(.92, 3), f(.08, 3), [nx, 0, nz], 0x5d7283); flat.quad(f(.05, 3.3), f(.95, 3.3), f(.95, 4.3), f(.05, 4.3), [nx, 0, nz], [0xb5412f, 0x2b5fa5, 0x2f7d4f, 0xd9a520, 0x55606b][Math.floor(R() * 5)]) } }
    const p = []; for (let i = 0; i < n; i++) p.push(new T.Vector2(q[i * 2], q[i * 2 + 1])); const roof = !ind && h < 8 ? 0xb4654a : 0xc9c4b6; for (const t of T.ShapeUtils.triangulateShape(p, [])) flat.tri(flat.at(p[t[0]].x, p[t[0]].y), ...t.map(i => [p[i].x, h, p[i].y]), UP, roof) }
  // ---------- עצים ופנסים: עצים מהמפה, ועוד עצים לאורך המדרכות
  const onRoad = new Map(), key = (x, z) => Math.round(x / 4) + ',' + Math.round(z / 4); for (const w of WD.ways) { const h = wayW(w) / 2 + 1; for (let i = 1; i < w.i.length; i++) { const a = N[w.i[i - 1]], b = N[w.i[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s <= L; s += 2) for (let d = -h; d <= h; d += 2) onRoad.set(key(a[0] + (b[0] - a[0]) * s / L - (b[1] - a[1]) / L * d, a[1] + (b[1] - a[1]) * s / L + (b[0] - a[0]) / L * d), 1) } }
  for (const s of WD.sv) for (let i = 2; i < s.length; i += 2) { const L = Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); for (let q = 0; q <= L; q += 3) onRoad.set(key(s[i - 2] + (s[i] - s[i - 2]) * q / L, s[i - 1] + (s[i + 1] - s[i - 1]) * q / L), 1) }
  for (const b of WD.b) for (let i = 2; i < b.length; i += 2) { const j = i + 2 < b.length ? i + 2 : 2, L = Math.hypot(b[j] - b[i], b[j + 1] - b[i + 1]) || 1; for (let q = 0; q <= L; q += 3) onRoad.set(key(b[i] + (b[j] - b[i]) * q / L, b[i + 1] + (b[j + 1] - b[i + 1]) * q / L), 1) }
  const trees = [], poles = []; for (let i = 0; i < WD.t.length; i += 2) if (!onRoad.has(key(WD.t[i], WD.t[i + 1]))) trees.push([WD.t[i], WD.t[i + 1]]);
  for (const w of WD.ways) { if (w.g || w.r % 1 || w.b) continue; const h = wayW(w) / 2; let nt = 8, np = 14, run = 0; for (let i = 1; i < w.i.length; i++) { const a = N[w.i[i - 1]], b = N[w.i[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; const put = (s, d) => [a[0] + ux * s - uz * d, a[1] + uz * s + ux * d];
      for (; nt < run + L; nt += 11 + R() * 9) for (const s of [-1, 1]) { const p = put(nt - run, s * (h + 3.4)); if (a[2] < .5 && R() < (w.r <= 2 ? .75 : .45) && !onRoad.has(key(...p))) trees.push(p) } for (; np < run + L; np += 34) { const s = w.o ? 1 : Math.floor(np / 34) % 2 ? 1 : -1, p = put(np - run, s * (h + 1.3)); if (a[2] < .5 && !onRoad.has(key(...put(np - run, s * (h + 2.6))))) poles.push([...p, Math.atan2(-uz * -s, ux * -s)]) } run += L } }
  const M4 = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), SC = new T.Vector3(), YA = new T.Vector3(0, 1, 0);
  const inst = (list, geo, mat, set) => { const g = new Map(); for (const p of list) { const k = Math.floor(p[0] / CH) + ',' + Math.floor(p[1] / CH); (g.get(k) || g.set(k, []).get(k)).push(p) } for (const L of g.values()) { const m = new T.InstancedMesh(geo, mat, L.length); L.forEach((p, i) => { set(p, i); m.setMatrixAt(i, M4) }); m.computeBoundingSphere(); S.add(m) } };
  trees.forEach(t => { t[2] = .75 + R() * .6; t[3] = R() * 6 });
  inst(trees, new T.CylinderGeometry(.13, .19, 2.4, 5), new T.MeshLambertMaterial({ color: COL.trunk }), p => M4.compose(V.set(p[0], 1.2 * p[2], p[1]), Q.identity(), SC.set(p[2], p[2], p[2])));
  inst(trees, new T.IcosahedronGeometry(1.75, 1), new T.MeshLambertMaterial({ color: COL.leaf, flatShading: true }), p => M4.compose(V.set(p[0], 3.5 * p[2], p[1]), Q.setFromAxisAngle(YA, p[3]), SC.set(p[2], p[2] * .92, p[2])));
  const pg = new T.BoxGeometry(.13, 7, .13); pg.translate(0, 3.5, 0); const ag = new T.BoxGeometry(1.8, .1, .16); ag.translate(.85, 7, 0); const pm = new T.MeshLambertMaterial({ color: COL.pole }); for (const g of [pg, ag]) inst(poles, g, pm, p => M4.compose(V.set(p[0], 0, p[1]), Q.setFromAxisAngle(YA, -p[2]), SC.set(1, 1, 1)));
  flat.done(S); wb.done(S); sb.done(S);
  return { rings, wide };
}
