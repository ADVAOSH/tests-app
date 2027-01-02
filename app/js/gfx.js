// המנוע הגרפי המשותף לסימולטור הראשי ולערים: שמיים מצולמים, אור והשתקפויות מהשמיים (IBL), חומרים פיזיקליים (PBR),
// צללים, וכביש רטוב שמשקף את הרחוב. הקבצים ב-app/gfx, והמקורות שלהם ב-app/gfx/CREDITS.md.
// loadGfx() נקראת לפני שבונים עולם. קובץ שלא נטען פשוט חסר: החומר נשאר בצבע אחיד, והנסיעה עובדת.
import * as T from 'three';
import { loadPeople } from './people.js';
const base = new URL('../gfx/', import.meta.url).href, TX = {}, SKY = {};
export const SUN = new T.Vector3(-.52, .74, .42).normalize(); // כיוון השמש בשני העולמות
// דרגת איכות: 2 מלאה, 1 בלי השתקפות חיה בכביש, 0 לטלפון חלש (בלי צללים ובלי מפות בליטות). נשמרת בין נסיעות
const KEY = 'testi-gfx3', cl = v => Math.max(0, Math.min(2, v | 0));
export const tier = () => { try { const v = localStorage.getItem(KEY); if (v !== null) return cl(+v); const m = navigator.deviceMemory || 8; return m <= 2 ? 0 : m <= 4 ? 1 : 2 } catch (e) { return 2 } };
// אם הנסיעה לא הייתה חלקה גם אחרי כל ההורדות, הנסיעה הבאה מתחילה בדרגה אחת פחות
export const setTier = v => { try { localStorage.setItem(KEY, cl(v)) } catch (e) { } };
// חומרים שנשמרים בין נסיעות נבנים מחדש כשהדרגה השתנתה, כדי שהירידה תורגש כבר בעולם הבא ולא רק אחרי סגירה
const fresh = []; let built = null; export const onTier = f => { fresh.push(f) };
// מדידה מאחורי מסך הטעינה, פעם אחת במכשיר: כמה זמן לוקחת תמונה. מחזירה true אם ירדנו דרגה וצריך לבנות את העולם מחדש
export const measured = () => { try { return localStorage.getItem(KEY) !== null } catch (e) { return true } };
export function probe(R, draw) { if (measured()) return false; const gl = R.getContext(), px = new Uint8Array(4), one = () => { const a = performance.now(); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a }; for (let i = 0; i < 4; i++) one(); const ms = [one(), one(), one(), one(), one()].sort((a, b) => a - b)[2], t = tier(), n = ms > 64 ? 0 : ms > 38 ? Math.max(0, t - 1) : t; setTier(n); return n < t }

const img = (n, o = {}) => TX[n] ||= new T.TextureLoader().loadAsync(base + n + '.webp').then(t => { t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping; if (!o.data) t.colorSpace = T.SRGBColorSpace; t.anisotropy = o.an || (o.data ? 4 : tier() > 1 ? 16 : 4); return TX[n] = t }).catch(() => { TX[n] = null; return null });
export const tx = n => TX[n] && TX[n].isTexture ? TX[n] : null;
// מפת השתקפות קטנה (256x128, RGBE) שמסובבת כך שהשמש בה נמצאת בכיוון של SUN
const AZ = { day: 214.1, grey: 168, low: 220.4 };
async function sky(kind) { if (SKY[kind]) return; const [b, t] = await Promise.all([fetch(base + `env-${kind}.bin`).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer() }), img('sky-' + kind + (kind !== 'grey' && tier() > 1 && Math.max(screen.width, screen.height) > 1100 ? '-l' : ''), { an: 1 })]).catch(() => [null, null]); if (!b) return; const s = new Uint8Array(b), W = 256, H = 128, o = new Uint16Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = ((H - 1 - y) * W + x) * 4, f = Math.pow(2, s[i + 3] - 136); const lu = (s[i] * .3 + s[i + 1] * .55 + s[i + 2] * .15) * f; for (let k = 0; k < 3; k++) o[j + k] = T.DataUtils.toHalfFloat((s[i + k] * f) * .6 + lu * .4); o[j + 3] = 15360 }
  const e = new T.DataTexture(o, W, H, T.RGBAFormat, T.HalfFloatType); e.mapping = T.EquirectangularReflectionMapping; e.minFilter = e.magFilter = T.LinearFilter; e.wrapS = T.RepeatWrapping; e.needsUpdate = true; SKY[kind] = { env: e, map: t } }
// רכבים: מיקום, כיוון ומקום במרקם לכל קודקוד, ומשטחי זוהר לבלימה. נבנו ב-tools/gfx/cars.py
let CARS = null; export const carParts = k => CARS && CARS[k]; async function loadCars() { if (CARS) return; try { const r = await fetch(base + 'cars.bin'); if (!r.ok) return; const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = {}; for (const k in H) { const [a, c, t, m] = H[k], q = new Int16Array(b, 4 + n + a, c * 8), P = [], N = [], U = []; for (let i = 0; i < c * 8; i += 8) { P.push(q[i] / 8000, q[i + 1] / 8000, q[i + 2] / 8000); N.push(q[i + 3] / 32767, q[i + 4] / 32767, q[i + 5] / 32767); U.push(q[i + 6] / 32767, q[i + 7] / 32767) } o[k] = { P, N, U, T: Array.from(new Int16Array(b, 4 + n + t, m * 3), v => v / 8000) } } CARS = o } catch (e) { } }
// צורות העצים, tools/gfx/trees.py. לכל עץ: מקום, כיוון האור, משבצת במרקם, וצל שחושב מראש
let TREES = null; export const treeParts = k => TREES && TREES[k]; async function loadTrees() { if (TREES) return; try { const r = await fetch(base + 'trees.bin'); if (!r.ok) return; const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = {}; for (const k in H) { const [a, c, m, s] = H[k], at = 4 + n + a, P = new Int16Array(b, at, c * 4), N = new Int8Array(b, at + c * 8, c * 4), U = new Uint16Array(b, at + c * 12, c * 2), C = new Uint8Array(b, at + c * 16, c * 4), three = (q, k) => Float32Array.from({ length: c * 3 }, (_, i) => q[(i / 3 | 0) * 4 + i % 3] * k); o[k] = { position: three(P, s), normal: three(N, 1 / 127), uv: Float32Array.from(U, v => v / 65535), color: three(C, 2 / 255), index: new Uint16Array(b, at + c * 20, m) } } TREES = o } catch (e) { } }
// לכל קודקוד בתא הנהג: איפה הוא בתמונת האור. בקובץ: אורך, רשימת החומרים, ואז המקומות
let CABL = null; export const cabinLight = () => CABL; async function loadCabin() { if (CABL) return; try { const r = await fetch(base + 'cabin.bin'); if (!r.ok) return; const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = {}; for (const k in H) o[k] = new Uint16Array(b, 4 + n + H[k][0], H[k][1] * 2); CABL = o } catch (e) { } }
export const WALLS = stone => ['ground', ...['old', 'mid', 'tower', 'plain'].map(k => k + (stone ? '-stone' : ''))]; // חזיתות שנבנו ב-Blender, tools/gfx/facade.py
export function loadGfx(kinds = ['day'], names, walls = [...WALLS(), 'old-stone', 'mid-stone']) { const n = tier() > 0; if (built !== null && built !== tier()) for (const f of fresh) f(); built = tier(); return Promise.all([...kinds.map(sky), loadPeople(names), loadCars(), loadTrees(), loadCabin(), img('cabin', { clamp: 1, an: 4, data: 1 }), img(n ? 'cars' : 'cars-s', { clamp: 1, an: n ? 8 : 4 }), img(n ? 'plants' : 'plants-s', { clamp: 1, an: 4 }), ...walls.flatMap(k => n ? [img('wall-' + k, { an: 8 }), img('wall-' + k + '-g', { data: 1 })] : [img('wall-' + k + '-s')]), ...['asphalt', 'paving', 'grass', 'dirt', 'stucco', 'stone', 'roof', 'hedge'].map(k => img('tex/' + k)), img('tex/wear', { data: 1, an: n ? 8 : 4 }), ...(n ? ['asphalt-n', 'paving-n', 'stucco-n', 'stone-n', 'leather-n'].map(k => img('tex/' + k, { data: 1 })) : [])]) }

// ---------- חומרים
// מרקם שנמדד לפי המקום בעולם ולא לפי הצורה: אותו אספלט ממשיך בלי תפר בין קטעי כביש, גם על קופסאות שנמתחו
const WUV = k => `#include <uv_vertex>
  { mat4 wM = modelMatrix;
  #ifdef USE_INSTANCING
    wM = modelMatrix * instanceMatrix;
  #endif
  vec3 wP = ( wM * vec4( position, 1. ) ).xyz, wN = normalize( mat3( wM ) * normal ); vec2 wU = ( abs( wN.y ) > .5 ? wP.xz : vec2( dot( wP.xz, vec2( -wN.z, wN.x ) ), wP.y ) ) * ${(1 / k).toFixed(4)};
  #ifdef USE_MAP
    vMapUv = wU;
  #endif
  #ifdef USE_NORMALMAP
    vNormalMapUv = wU;
  #endif
  }`;
// שינוי גוון איטי לאורך הרחוב, כדי שהמרקם לא ייראה כמו אריח שחוזר
const MAC = (k, a) => `#include <map_fragment>
  #ifdef USE_MAP
  { float mac = texture2D( map, vMapUv * ${k.toFixed(3)} ).g * .6 + texture2D( map, vMapUv.yx * ${(k * .37).toFixed(4)} ).g * .4; diffuseColor.rgb *= 1. + ( mac - .6 ) * ${a.toFixed(2)}; }
  #endif`;
// wet = כביש רטוב: שלוליות חלקות שבהן משתקף הרחוב עצמו (planar reflection), ומסביבן אספלט כהה ולח
const wetU = { tRefl: { value: null }, mRefl: { value: new T.Matrix4() }, kRefl: { value: 0 } };
function wetShader(s) { Object.assign(s.uniforms, wetU); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mRefl; varying vec4 vRefl; varying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 q = vec4( transformed, 1. );
  #ifdef USE_INSTANCING
    q = instanceMatrix * q;
  #endif
  q = modelMatrix * q; vWp = q.xyz; vRefl = mRefl * q; }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
  uniform sampler2D tRefl; uniform float kRefl; varying vec4 vRefl; varying vec3 vWp; float pud;
  float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
  pud = smoothstep( .42, .68, n2( vWp.xz * .23 ) * .65 + n2( vWp.xz * .9 ) * .35 ); diffuseColor.rgb *= mix( .62, .4, pud );`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( .5, .06, pud );')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize( mix( normal, nonPerturbedNormal, .55 + .42 * pud ) );')
    .replace('#include <opaque_fragment>', `if ( kRefl > 0. ) { vec2 uv = vRefl.xy / vRefl.w; float jit = ( h2( gl_FragCoord.xy ) - .5 ) * mix( .07, .006, pud ); vec3 rf = vec3( 0. ); for ( int i = -2; i <= 2; i ++ ) rf += texture2D( tRefl, uv + vec2( normal.x * .02, jit + float( i ) * mix( .022, .002, pud ) ) ).rgb; rf *= .2;
    float fr = pow( 1. - clamp( dot( normalize( vViewPosition ), nonPerturbedNormal ), 0., 1. ), 3. ); outgoingLight = mix( outgoingLight, rf, clamp( mix( .1, .28, pud ) + fr * mix( .5, .68, pud ), 0., .92 ) ); }
  #include <opaque_fragment>`) }
// בדרגה 0 אותם חומרים בלי ברק: בערך חצי מהחישוב לכל נקודה במסך
export const Mat = o => { if (tier() > 0) return new T.MeshStandardMaterial(o); const { roughness, metalness, roughnessMap, metalnessMap, normalMap, envMapIntensity, ...r } = o; if (metalness > .5) r.color = new T.Color(r.color ?? 0xffffff).multiplyScalar(.7); return new T.MeshLambertMaterial(r) };
const cache = {}; onTier(() => { for (const k in cache) delete cache[k] });
// k = גודל האריח במטרים, mac = [תדירות, עוצמה] של שינוי הגוון
export function surf(name, { map, n, k = 4, rough = .9, metal = 0, ns = 1, mac, wet, env = 1, color = 0xffffff, offset, ...o } = {}) {
  const id = name + (wet ? '-wet' : ''); if (cache[id]) return cache[id]; const N = tier() > 0 && n ? tx('tex/' + n) : null, M = Mat({ color, map: map ? tx('tex/' + map) : null, normalMap: N, roughness: rough, metalness: metal, envMapIntensity: env, ...o }); if (N) M.normalScale.set(ns, ns);
  if (offset) Object.assign(M, { polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset * 4 });
  M.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', WUV(k)); if (mac) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', MAC(...mac)); if (wet) wetShader(s) }; M.customProgramCacheKey = () => 'w' + k + (mac || '') + (wet ? 1 : 0); M.userData.keep = true; return cache[id] = M }
// אותם חומרים לעולם שבו קואורדינטות המרקם כבר נמצאות בצורה (הערים)
export function pbr(o) { const { n, ns = 1, ...r } = o, N = tier() > 0 && n ? tx('tex/' + n) : null, m = Mat({ roughness: .84, metalness: 0, ...r, normalMap: N }); if (N) m.normalScale.set(ns, ns); return m }

// ---------- שמיים, אור והשתקפות
// מזג אוויר: [שמיים, עוצמת השמש, צבע השמש, עוצמת אור השמיים, חשיפה, צבע האובך, תחילת האובך, סופו]
const MOOD = { '': ['day', 4.1, 0xfff0dc, 1.75, .8, 0xb9cbdc, 90, 520], cloud: ['grey', 1.1, 0xf4f4ff, .62, .74, 0xc3c8cc, 80, 430], morn: ['day', 3.9, 0xffe2b8, 1.6, .8, 0xd3d3cd, 60, 420], low: ['low', 3.6, 0xffb36b, 1.05, .82, 0xe0bd98, 45, 330], rain: ['grey', .35, 0xe4ebf2, .46, .74, 0x9da5ab, 25, 230], city: ['day', 5.2, 0xfff0d8, 1.35, .8, 0xbfd0df, 380, 1500], hill: ['day', 5.2, 0xfff0d8, 1.35, .8, 0xcbd7df, 200, 1100], dusk: ['low', 4.6, 0xffc07a, 1.2, .86, 0xe2c6a8, 200, 1300] };
export function setupSky(R, S, mood = '', { dir = SUN, radius = 1000 } = {}) {
  const [kind, si, sc, ei, ex, fog, f0, f1] = MOOD[mood] || MOOD[''], K = SKY[kind]; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = ex; S.background = new T.Color(fog); S.fog = new T.Fog(fog, f0, f1);
  const sun = new T.DirectionalLight(sc, si); S.add(sun, sun.target); sun.position.copy(dir).multiplyScalar(200); let dome = null, rt = null;
  if (K) { const pm = new T.PMREMGenerator(R), a = Math.atan2(dir.z, dir.x), az = AZ[kind] / 180 * Math.PI; rt = pm.fromEquirectangular(K.env); pm.dispose(); S.environment = rt.texture; S.environmentIntensity = ei; S.environmentRotation.y = az - Math.PI - a; // השמש בהשתקפות נמצאת איפה שהשמש בשמיים
    // כיפת שמיים: רק מעל האופק, והפס התחתון נמס אל צבע האובך
    const g = new T.SphereGeometry(radius, 40, 16, 0, Math.PI * 2, 0, Math.PI * .505), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - (1 - u.getY(i)) * 1.0);
    const m = new T.MeshBasicMaterial({ map: K.map, side: T.BackSide, fog: false, depthWrite: false, toneMapped: false }), fc = new T.Color(fog); m.onBeforeCompile = s => { s.uniforms.fc = { value: fc.clone().multiplyScalar(1) }; s.uniforms.lo = { value: mood === 'rain' ? .34 : .13 }; s.uniforms.gain = { value: mood === 'rain' ? .8 : 1 }; s.fragmentShader = 'uniform vec3 fc; uniform float lo, gain;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix( fc, diffuseColor.rgb * gain, smoothstep( .01, lo, vMapUv.y ) );') };
    dome = new T.Mesh(g, m); dome.rotation.y = (Math.atan2(Math.sin(az), -Math.cos(az)) - a); dome.renderOrder = 5; dome.frustumCulled = false; dome.matrixAutoUpdate = true; S.add(dome) }
  else S.add(new T.HemisphereLight(0xdde9ff, 0xa89c82, 2));
  // צבע האובך עובר את אותו איזון חשיפה כמו העולם, ולכן מחשבים אותו הפוך כדי שיתלכד עם השמיים
  const inv = c => { const L = (v) => { let a = 0, b = 12; for (let i = 0; i < 30; i++) { const m = (a + b) / 2, x = m * ex / .6; (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .432951) + .238081) < v ? a = m : b = m } return a }; return new T.Color(L(c.r), L(c.g), L(c.b)) }; S.fog.color.copy(inv(new T.Color(fog))); 
  const glow = dome && kind !== 'grey' ? sunGlow(S, dome, dir, radius, sc, kind === 'low' ? 1 : .8) : null;
  return { sun, dome, kind, glare: glow ? glow.update : () => { }, dispose() { rt && rt.dispose() } } }
// השמש עצמה, ההילה שלה, והסינוור בשמשה כשנוסעים מולה. שאילתת הסתרה של כרטיס המסך אומרת אם השמש באמת נראית עכשיו,
// ולכן הסינוור נעלם מאחורי בית, עץ או תקרת הרכב
let glowT; function sunGlow(S, dome, dir, radius, color, k) {
  if (!glowT) { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), q = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (const [a, v] of [[0, 1], [.035, 1], [.06, .62], [.12, .3], [.25, .12], [.5, .035], [1, 0]]) q.addColorStop(a, `rgba(255,255,255,${v})`); g.fillStyle = q; g.fillRect(0, 0, 256, 256); glowT = new T.CanvasTexture(c); glowT.colorSpace = T.SRGBColorSpace }
  const d = dir.clone().normalize(), add = o => new T.MeshBasicMaterial({ map: glowT, color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, ...o }), R0 = radius * .92;
  const disc = new T.Mesh(new T.PlaneGeometry(R0 * .5, R0 * .5), add({ opacity: k })); disc.position.copy(d).multiplyScalar(R0); disc.renderOrder = 6; disc.frustumCulled = false; const holder = new T.Group(); holder.add(disc); S.add(holder); disc.lookAt(0, 0, 0);
  const pin = new T.Mesh(new T.PlaneGeometry(R0 * .018, R0 * .018), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false })); pin.position.copy(disc.position); pin.quaternion.copy(disc.quaternion); pin.renderOrder = 7; pin.frustumCulled = false; holder.add(pin);
  const veil = new T.Mesh(new T.PlaneGeometry(1, 1), add({ opacity: 0, depthTest: false })); veil.renderOrder = 50; veil.visible = false; veil.frustumCulled = false; veil.layers.set(3); S.add(veil);
  let main = null, q = null, wait = false, on = 0, seen = 0; pin.onBeforeRender = (R, _, c) => { const gl = R.getContext(); if (c !== main || wait || !gl.createQuery) return; q ||= gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, q); wait = 1 }; pin.onAfterRender = R => { if (wait === 1) { const gl = R.getContext(); gl.endQuery(gl.ANY_SAMPLES_PASSED); wait = 2 } };
  const v = new T.Vector3(), f = new T.Vector3();
  return { update(R, cam, dt = .016) { main = cam; cam.layers.enable(3); holder.position.set(cam.position.x, dome.position.y, cam.position.z); const gl = R.getContext(); if (wait === 2 && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { on = gl.getQueryParameter(q, gl.QUERY_RESULT); wait = false }
    f.set(0, 0, -1).applyQuaternion(cam.quaternion); const a = Math.max(0, f.dot(d)); seen += ((on && a > .3 ? 1 : 0) - seen) * Math.min(1, dt * 7); const o = seen * k * (.25 + .55 * a ** 6); veil.visible = o > .01; if (!veil.visible) return; veil.material.opacity = o; v.copy(d).multiplyScalar(1.2).add(cam.position); veil.position.copy(v); veil.quaternion.copy(cam.quaternion); veil.scale.setScalar(3.4) } } }
// הכיוון של השמש לנסיעה הזאת. בחורף בארץ היא בדרום, ולכן בוחרים בין בוקר, צהריים ואחר הצהריים את השעה שבה רוב המסלול מואר מהצד:
// ככה רואים צללים על הכביש והחזיתות מקבלות נפח. paths = [כיוון נסיעה ברדיאנים, אורך]
export function pickSun(list, el = 40) { const L = []; for (let a = 115; a <= 245; a += 10) { const r = a * Math.PI / 180; let s = 0, w = 0; for (const [h, l] of list) { const d = Math.cos(h - r); s += l * (1 - d * d + (d > 0 ? .12 : 0)); w += l } L.push([s / (w || 1), r]) } L.sort((a, b) => b[0] - a[0]); const r = L[Math.floor(Math.random() * 4)][1], e = el * Math.PI / 180; return SUN.set(Math.sin(r) * Math.cos(e), Math.sin(e), -Math.cos(r) * Math.cos(e)) }
export const resetSun = () => SUN.set(-.52, .74, .42).normalize();
// צללי השמש: מצוירים מחדש רק אחרי תזוזה, כי הבתים והעצים לא זזים. ככה הטלפון עומד בזה
export function setupShadows(R, sun, dir = SUN, size = 78, px = 2048) { R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false; sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 10, far: 420 }); sun.shadow.mapSize.set(px, px); sun.shadow.normalBias = .05; sun.shadow.bias = -.0005; let X = 1e9, Z = 1e9, H = 9;
  return (x, y, z, hd) => { if (Math.hypot(x - X, z - Z) < 12 && Math.abs(Math.atan2(Math.sin(hd - H), Math.cos(hd - H))) < .5) return false; X = x; Z = z; H = hd; const q = size * 2 / px, a = Math.round((x + Math.sin(hd) * size * .6) / q) * q, b = Math.round((z - Math.cos(hd) * size * .6) / q) * q; sun.target.position.set(a, y, b); sun.position.set(a, y, b).addScaledVector(dir, 200); R.shadowMap.needsUpdate = true; return true } }

// השתקפות הרחוב בכביש הרטוב: מצלמה הפוכה מתחת לכביש מציירת תמונה קטנה, והאספלט קורא ממנה
export function createReflection(R, S, hide) { const rt = new T.WebGLRenderTarget(512, 256, { type: T.HalfFloatType }), c = new T.PerspectiveCamera(), m = wetU.mRefl.value, t = new T.Vector3(), up = new T.Vector3(); wetU.tRefl.value = rt.texture; wetU.kRefl.value = 1;
  return { draw(cam) { cam.updateMatrixWorld(); c.position.setFromMatrixPosition(cam.matrixWorld); t.set(0, 0, -1).transformDirection(cam.matrixWorld).add(c.position); up.set(0, 1, 0).transformDirection(cam.matrixWorld); up.y *= -1; c.position.y *= -1; t.y *= -1; c.up.copy(up); c.lookAt(t); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
      m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); const L = hide(), v = L.map(o => o.visible), k = wetU.kRefl.value; L.forEach(o => o.visible = false); wetU.kRefl.value = 0; R.setRenderTarget(rt); R.render(S, c); R.setRenderTarget(null); wetU.kRefl.value = k; L.forEach((o, i) => o.visible = v[i]) },
    off() { wetU.kRefl.value = 0 },
    dispose() { rt.dispose(); wetU.kRefl.value = 0; wetU.tRefl.value = null } } }
// מחבר את כל החלקים הקבועים של דבר אחד לפי חומר, כדי שהטלפון יצייר פחות קריאות. free = חלקים שזזים בעצמם
export function bake(G, free = []) { const by = new Map(), v = new T.Vector3(), nm = new T.Matrix3(); for (const m of [...G.children]) { if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || Array.isArray(m.material) || m.material.transparent || free.includes(m) || m.children.length) continue; (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m) }
  for (const [mat, L] of by) { if (L.length < 2) continue; const P = [], N = [], U = [], C = mat.vertexColors ? [] : null; for (const m of L) { m.updateMatrix(); nm.getNormalMatrix(m.matrix); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); if (C) { const c = g.attributes.color; C.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1) } } G.remove(m) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); if (C) g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); const q = new T.Mesh(g, mat); q.receiveShadow = L[0].receiveShadow; G.add(q) } return G }
// מראות ומצלמת רוורס: שומרים את טווח האור המלא, כדי שהתמונה במראה תיראה כמו הרחוב עצמו
export const mirrorType = R => R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float') ? T.HalfFloatType : T.UnsignedByteType;
// צל רך של דברים שזזים: כתם כהה מתחת, ומריחה לכיוון שבו השמש מטילה צל
let softT; export function softShadow(w, l, h = 1, dir = SUN, dark = .55) { if (!softT) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), d = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const u = Math.max(0, Math.abs(x - 31.5) / 31.5 - .45) / .55, v = Math.max(0, Math.abs(y - 31.5) / 31.5 - .45) / .55, r = Math.min(1, Math.hypot(u, v)); d.data[(y * 64 + x) * 4 + 3] = 255 * (1 - r) ** 2 * (1 + 2 * r) } g.putImageData(d, 0, 0); softT = new T.CanvasTexture(c) }
  const m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map: softT, color: 0x05070a, transparent: true, opacity: dark, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 })); m.rotation.x = -Math.PI / 2; m.position.y = .035; m.renderOrder = 2; return m }
// כביש משומש: סדקים, זפת וכתמים, לפי המקום בעולם, באריח של 30 מטר. הדגימה השנייה מסובבת ומטשטשת את החזרה
export function worn(m, amp = 1) { const W = tx('tex/wear'), was = m.onBeforeCompile, key = m.customProgramCacheKey(); if (!W || m.userData.worn) return m; m.userData.worn = 1; m.onBeforeCompile = (s, r) => { was && was.call(m, s, r); s.uniforms.wearT = { value: W }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vWear;').replace('#include <fog_vertex>', '#include <fog_vertex>\n vec4 wW = vec4( transformed, 1. );\n #ifdef USE_BATCHING\n wW = batchingMatrix * wW;\n #endif\n #ifdef USE_INSTANCING\n wW = instanceMatrix * wW;\n #endif\n vWear = ( modelMatrix * wW ).xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vWear; uniform sampler2D wearT;').replace('#include <color_fragment>', `#include <color_fragment>\n float w1 = texture2D( wearT, vWear / 30. ).g, w2 = texture2D( wearT, vec2( vWear.x * .83 + vWear.y * .56, vWear.y * .83 - vWear.x * .56 ) / 71. ).g; diffuseColor.rgb *= 1. + ${amp.toFixed(2)} * ( ( w1 - .5 ) * 1.7 + ( w2 - .5 ) * .9 );`) }; m.customProgramCacheKey = () => key + 'worn' + amp; return m }
// גבעה רחוקה נשארת גבעה כחלחלה ולא נעלמת לגמרי באוויר
export function hazy(m, top = .8) { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { was && was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * vec3( .5, .63, .78 ), ${top.toFixed(2)} * smoothstep( fogNear, fogFar * 1.6, vFogDepth ) );\n #endif`) }; m.customProgramCacheKey = () => key + 'hazy' + top; return m }
