# המסחרית הלבנה: צורה משלנו (בלי דגם ובלי סמל), מצטרפת לרכבים שב-cars.webp ו-cars.bin. להריץ אחרי cars.py.
# python3 tools/gfx/van.py <תיקייה עם cars.webp ו-cars.bin מ-cars.py> app/gfx
# המרקם יושב ברבע הפנוי של התמונה: צד, חצי חזית וחצי גב, 152 פיקסלים למטר. אלפא היא קוד חומר כמו ב-cars.py.
import sys, struct, json, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
SRC, OUT = sys.argv[1:3]; K = 152; X0, Y0 = 0, 1540; Q = 4; PAINT, PART, GLASS = 255, 200, 130
L = 2.38; lerp = lambda T: (lambda v: float(np.interp(v, [a for a, _ in T], [b for _, b in T])))
def smooth(T, n=3):   # עקומה חלקה דרך הנקודות, בלי לחרוג מהן
    from scipy.interpolate import PchipInterpolator as Pc; return Pc([a for a, _ in T], [b for _, b in T])
TOP = smooth([(-2.38, .93), (-2.3, 1.0), (-2.05, 1.08), (-1.78, 1.15), (-1.66, 1.22), (-1.05, 1.78), (-.85, 1.88), (-.4, 1.945), (.8, 1.97), (2.0, 1.94), (2.26, 1.9), (2.38, 1.8)])
BOT = smooth([(-2.38, .34), (-2.2, .25), (-1.9, .24), (2.0, .27), (2.38, .36)])
WID = smooth([(-2.38, .8), (-2.25, .885), (-1.9, .935), (-1.2, .955), (1.9, .955), (2.25, .945), (2.38, .915)])
BELT = 1.14
def half(z, n=17):   # חתך: מלמטה למעלה ואל אמצע הגג
    t, b, w = float(TOP(z)), float(BOT(z)), float(WID(z)); be = min(BELT, t - .07); r = .1 if t < 1.25 else .15; top = w - (.055 if t < 1.25 else .055 + .115 * min(1, (t - BELT) / .8))
    P = [(w * .9, b), (w * .965, b + .05), (w * .99, b + .16), (w * 1.0, b + (be - b) * .45), (w * 1.0, b + (be - b) * .62), (w * .985, be - .1), (w * .972, be)]
    hi = t - r; x1 = lambda y: w * .972 + (top - w * .972) * (y - be) / max(.01, t - be)
    P += [(x1(be + (hi - be) * q), be + (hi - be) * q) for q in (.33, .66, 1)]
    for a in (22, 45, 68): a = math.radians(a); P.append((x1(hi) - r * (1 - math.cos(a)), hi + r * math.sin(a) * .93))
    e = P[-1]; P += [(e[0] * q, t + .012 * (1 - q) + (e[1] - t) * q ** 6) for q in (.86, .6, .3, 0)]; return P
def bow(x, z):   # החזית והגב קמורים גם במבט מלמעלה
    f = max(0, (-z - 1.0) / 1.38); g = max(0, (z - 2.1) / .28); return z + .13 * f * (abs(x) / .95) ** 2.6 - .05 * g * (abs(x) / .95) ** 3
Z = [-2.38, -2.34, -2.26, -2.12, -1.95, -1.78, -1.68, -1.5, -1.3, -1.12, -.98, -.85, -.6, -.3, .2, .8, 1.4, 1.9, 2.15, 2.27, 2.34, 2.38]; S = []
for z in Z: h = half(z); r = h + [(-x, y) for x, y in h[-2::-1]]; S.append([(x, y, bow(x, z)) for x, y in r])
F = []; m = len(S[0])
for i in range(1, len(S)):
    for j in range(m - 1): a, b, c, d = S[i - 1][j], S[i - 1][j + 1], S[i][j + 1], S[i][j]; F += [(a, b, c), (a, c, d)]
for s, f in ((S[0], 0), (S[-1], 1)):   # פנים: רצועות רוחב, עם בטן קלה החוצה
    H = (m - 1) // 2; rows = [(s[j], s[m - 1 - j]) for j in range(H + 1)]; N = 7
    def row(k): (x0, y0, z0), (x1, y1, z1) = rows[k]; return [(x0 + (x1 - x0) * q, y0, z0 + (-1 if not f else 1) * (.055 if not f else .02) * (1 - (2 * q - 1) ** 2) * math.sin(math.pi * min(1, max(0, (y0 - .3) / (.75 if not f else 1.6))))) for q in [i / N for i in range(N + 1)]]
    G = [row(k) for k in range(H + 1)]
    for k in range(H):
        for i in range(N): a, b, c, d = G[k][i], G[k][i + 1], G[k + 1][i + 1], G[k + 1][i]; F += [(a, c, b), (a, d, c)] if f else [(a, b, c), (a, c, d)]
T3 = np.array([t for t in F], float); n = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0]); ok = np.linalg.norm(n, axis=1) > 1e-7; T3, n = T3[ok], n[ok]; c = T3.mean(1) - [0, 1, 0]; flip = (n * (c * [1, 1, .6])).sum(1) < 0; T3[flip] = T3[flip][:, ::-1]; n[flip] *= -1
U3 = n / np.linalg.norm(n, axis=1)[:, None]; at = {}
for i, t in enumerate(T3):
    for v in t: at.setdefault(tuple(np.round(v * 500).astype(int)), []).append(i)
def nor(i, v):
    q = [j for j in at[tuple(np.round(v * 500).astype(int))] if U3[j] @ U3[i] > .6]; s = n[q].sum(0); return s / np.linalg.norm(s)
FX, BX = 733, 880; side = lambda z, y: (X0 + (z + L) * K, Y0 + (2.0 - y) * K); front = lambda x, y: (X0 + FX + abs(x) * K, Y0 + (2.0 - y) * K); back = lambda x, y: (X0 + BX + abs(x) * K, Y0 + (2.0 - y) * K); PL = (X0 + 20, Y0 + 400)
V = []
def put(p, n, u): V.append([*p, *n, u[0] / 2048, 1 - u[1] / 2048])
for i, t in enumerate(T3):
    u = U3[i]; zc = t[:, 2].mean()
    for v in t:
        if abs(u[0]) > .62: w = side(v[2], v[1])
        elif u[1] > .9 or u[1] < -.6: w = PL if u[1] > 0 else (PL[0] + 60, PL[1])
        else: w = front(v[0], v[1]) if zc < 0 else back(v[0], v[1])
        put(v, nor(i, v), w)
WH, WR = (-1.5, 1.42), .335   # גלגלים: צמיג מעוגל וחישוק מצולם ששקוע מעט
for z in WH:
    for s in (-1, 1):
        prof = [(.72, .95), (.74, 1.0), (.935, 1.0), (.968, .955), (.974, .8), (.96, .72)]
        for i in range(22):
            A, B = i / 22 * 2 * math.pi, (i + 1) / 22 * 2 * math.pi; pt = lambda a, k: (s * prof[k][0], WR + math.sin(a) * WR * prof[k][1], z + math.cos(a) * WR * prof[k][1]); uv = lambda a, r: (383 + math.cos(a) * 120 * r, 1024 + 383 - math.sin(a) * 120 * r)
            for k in range(5):
                q = [pt(A, k), pt(B, k), pt(B, k + 1), pt(A, k + 1)]; nn = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0])); rad = np.array([0, math.sin((A + B) / 2), math.cos((A + B) / 2)]) * (1 if k < 3 else .2) + np.array([s * (.1 if k < 2 else 1 if k > 2 else .6), 0, 0]); od = (0, 1, 2, 0, 2, 3) if nn @ rad > 0 else (0, 2, 1, 0, 3, 2); rad /= np.linalg.norm(rad)
                for o in od: put(q[o], rad, uv(A if o in (0, 3) else B, .97 if k < 3 else prof[k + (o > 1)][1]))
            q = [pt(A, 5), pt(B, 5), (s * .945, WR, z)]; od = (0, 2, 1) if s > 0 else (0, 1, 2)
            if np.cross(np.subtract(q[od[1]], q[od[0]]), np.subtract(q[od[2]], q[od[0]]))[0] * s < 0: od = od[::-1]
            for o in od: put(q[o], (s, 0, 0), (383, 1407) if o == 2 else uv(A if o == 0 else B, .72))
def blob(c, r, uv, k=8, h=5):   # מראה חיצונית
    for i in range(h):
        for j in range(k):
            g = lambda a, b: (lambda t, p: np.array([math.sin(t) * math.cos(p), math.cos(t), math.sin(t) * math.sin(p)]))(a / h * math.pi, b / k * 2 * math.pi); q = [g(i, j), g(i, j + 1), g(i + 1, j + 1), g(i + 1, j)]; sq = lambda v: np.sign(v) * np.abs(v) ** .55 * r + c
            for o in (0, 1, 2, 0, 2, 3): put(sq(q[o]), q[o], uv)
DK = (PL[0] + 60, PL[1])
for s in (-1, 1): blob(np.array([s * 1.09, 1.28, -1.2]), np.array([.1, .15, .06]), DK); blob(np.array([s * .98, 1.17, -1.2]), np.array([.07, .03, .035]), DK, 6, 3)

# ---------- ציור
W, H = 1024, 508; im = Image.new('RGB', (W * Q, H * Q), (255, 255, 255)); co = Image.new('L', im.size, PAINT); d, e = ImageDraw.Draw(im), ImageDraw.Draw(co)
loc = lambda f: (lambda a, b: ((f(a, b)[0] - X0) * Q, (f(a, b)[1] - Y0) * Q)); sd = loc(side); fr, bk = (lambda x, y: ((FX + (x or -.03) * K) * Q, (2.0 - y) * K * Q)), (lambda x, y: ((BX + (x or -.005) * K) * Q, (2.0 - y) * K * Q))   # באמצע ממשיכים טיפה מעבר לקו, כדי שלא ייווצר תפר בהיר
def rnd(P, r=.03, n=5):   # פינות מעוגלות
    o = []; P = [np.array(p, float) for p in P]
    for i, p in enumerate(P): a, b = P[i - 1] - p, P[(i + 1) % len(P)] - p; la, lb = np.linalg.norm(a), np.linalg.norm(b); k = min(r, la * .45, lb * .45); A, B = p + a / la * k, p + b / lb * k; o += [(1 - t) ** 2 * A + 2 * t * (1 - t) * p + t * t * B for t in np.linspace(0, 1, n)]
    return o
def poly(f, P, c, code, r=.03): q = [f(*p) for p in rnd(P, r)]; d.polygon(q, fill=c); e.polygon(q, fill=code)
def seam(f, P, w=.008, c=(40, 42, 46), close=False): q = [f(*p) for p in P]; q += q[:1] if close else []; d.line(q, fill=c, width=max(1, int(w * K * Q)), joint='curve')
def soft(f, P, a, blur, r=.05):   # צל רך
    global im, d; mk = Image.new('L', im.size, 0); ImageDraw.Draw(mk).polygon([f(*p) for p in rnd(P, r)], fill=int(a * 255)); im.paste((0, 0, 0), (0, 0), mk.filter(ImageFilter.GaussianBlur(blur * K * Q))); d = ImageDraw.Draw(im)
BLK, SEAL, GLS = (30, 31, 33), (13, 14, 16), (34, 43, 51)
# צד
soft(sd, [(-2.5, .55), (2.5, .55), (2.5, .1), (-2.5, .1)], .22, .07)
for z in (.05, 1.28): soft(sd, [(z, 1.68), (z + 1.0, 1.68), (z + 1.0, 1.2), (z, 1.2)], .1, .012, .06); q = rnd([(z + .012, 1.665), (z + .988, 1.665), (z + .988, 1.212), (z + .012, 1.212)], .055); d.polygon([sd(*p) for p in q], fill=(250, 250, 250))   # פאנלים שקועים
soft(sd, [(-1.9, .83), (2.3, .83), (2.3, .78), (-1.9, .78)], .13, .012, .01)
poly(sd, [(-2.5, .47), (-1.98, .45), (-1.0, .4), (.95, .4), (1.9, .46), (2.5, .5), (2.5, .0), (-2.5, .0)], BLK, PART, .02)
for z in WH:
    for r, c in ((WR + .095, BLK), (WR + .06, (6, 6, 7))): p = [(z + math.cos(t) * r, WR + .02 + math.sin(t) * r) for t in np.linspace(0, 2 * math.pi, 50)]; d.polygon([sd(*q) for q in p], fill=c); e.polygon([sd(*q) for q in p], fill=PART)
poly(sd, [(-1.56, 1.205), (-1.02, 1.70), (-.34, 1.735), (-.34, 1.2)], SEAL, PART, .04); poly(sd, [(-1.44, 1.228), (-1.27, 1.39), (-1.27, 1.228)], GLS, GLASS, .02); poly(sd, [(-1.235, 1.228), (-1.235, 1.42), (-.985, 1.665), (-.372, 1.705), (-.372, 1.228)], GLS, GLASS, .03)
seam(sd, [(-1.3, .42), (-1.33, .8), (-1.3, 1.16), (-1.02, 1.73), (-.3, 1.77), (-.3, .42)]); seam(sd, [(.95, .42), (.95, 1.78), (-.3, 1.78)]); seam(sd, [(-.3, 1.12), (2.2, 1.12)], .02, (70, 72, 76)); seam(sd, [(1.0, 1.135), (2.2, 1.135)], .006, (150, 152, 155)); seam(sd, [(2.3, .45), (2.31, 1.86)]); seam(sd, [(-1.95, .48), (-1.98, 1.02), (-1.66, 1.18)])
for z in (-.5, -.12): soft(sd, [(z - .09, 1.06), (z + .09, 1.06), (z + .09, 1.0), (z - .09, 1.0)], .35, .01); poly(sd, [(z - .085, 1.045), (z + .085, 1.045), (z + .085, 1.015), (z - .085, 1.015)], (36, 37, 40), PART, .012)
seam(sd, [(1.62, .98), (1.82, .98), (1.82, .8), (1.62, .8)], .006, (90, 92, 96), True); poly(sd, [(-1.02, .93), (-.9, .93), (-.9, .9), (-1.02, .9)], (205, 120, 40), PART, .01)
def lamp(f, P, r=.03): soft(f, P, .5, .012); poly(f, P, (24, 26, 29), PART, r)
lamp(sd, [(-2.5, .93), (-2.06, .985), (-1.98, .96), (-2.12, .8), (-2.5, .74)]); poly(sd, [(-2.5, .905), (-2.09, .96), (-2.15, .82), (-2.5, .77)], (196, 206, 214), PART); poly(sd, [(-2.12, .955), (-2.04, .962), (-2.12, .85), (-2.16, .86)], (214, 130, 44), PART, .01)
poly(sd, [(2.28, 1.34), (2.5, 1.34), (2.5, .74), (2.3, .74)], (22, 10, 10), PART, .02); poly(sd, [(2.3, 1.32), (2.5, 1.32), (2.5, .76), (2.32, .76)], (158, 22, 17), PART, .02)
def cut(x0, x1):   # כל מבט מצויר לבד, כדי שלא יזלוג לשכן
    global im, co, d, e
    b = (int(x0 * Q), 0, int(x1 * Q), H * Q); O.paste(im.crop(b), b[:2]); OC.paste(co.crop(b), b[:2]); im = Image.new('RGB', (W * Q, H * Q), (255, 255, 255)); co = Image.new('L', im.size, PAINT); d, e = ImageDraw.Draw(im), ImageDraw.Draw(co)
O, OC = im.copy(), co.copy(); cut(0, 728)
# חזית
poly(fr, [(0, 1.86), (.72, 1.84), (.845, 1.2), (.8, 1.14), (0, 1.12)], SEAL, PART, .05); poly(fr, [(-.0, 1.825), (.69, 1.8), (.805, 1.235), (.77, 1.2), (0, 1.185)], (30, 38, 45), GLASS, .05)
seam(fr, [(.02, 1.185), (.3, 1.2), (.66, 1.215)], .014, (8, 8, 9)); seam(fr, [(0, 1.0), (.5, 1.0), (.86, 1.07)], .008)
poly(fr, [(0, .93), (.5, .935), (.52, .78), (0, .76)], (18, 19, 21), PART, .02)
for y in (.9, .86, .82, .785): seam(fr, [(0, y), (.505, y + .003)], .01, (92, 95, 99))
lamp(fr, [(.5, .945), (.97, .985), (.97, .76), (.58, .75)]); poly(fr, [(.535, .92), (.97, .955), (.97, .785), (.6, .775)], (190, 200, 208), PART)
for x, r in ((.68, .062), (.82, .055)):
    for k, c in ((1, (70, 78, 86)), (.78, (226, 232, 238)), (.45, (120, 134, 146)), (.22, (246, 249, 252))): a, b = fr(x, .853); q = r * k * K * Q; d.ellipse([a - q, b - q, a + q, b + q], fill=c)
soft(fr, [(0, .735), (1, .735), (1, .7), (0, .7)], .3, .012); poly(fr, [(-.1, .47), (1.05, .5), (1.05, .1), (-.1, .1)], BLK, PART, .02); poly(fr, [(-.1, .68), (.5, .68), (.56, .5), (-.1, .5)], (15, 16, 18), PART, .03); poly(fr, [(-.1, .42), (.62, .42), (.56, .33), (-.1, .33)], (10, 11, 12), PART, .02)
for y in (.645, .6, .55): seam(fr, [(0, y), (.5, y)], .008, (52, 54, 58))
poly(fr, [(.64, .6), (.82, .61), (.82, .53), (.67, .52)], (40, 42, 45), PART, .02); poly(fr, [(.69, .588), (.77, .592), (.77, .54), (.69, .538)], (205, 212, 218), PART, .02)
cut(728, 879)
# גב
soft(bk, [(0, .55), (1, .55), (1, .2), (0, .2)], .25, .05); poly(bk, [(-.1, .52), (1.05, .54), (1.05, .1), (-.1, .1)], BLK, PART, .02); seam(bk, [(0, .5), (.95, .52)], .01, (64, 66, 70))
poly(bk, [(.07, 1.72), (.66, 1.69), (.72, 1.2), (.07, 1.18)], SEAL, PART, .06); poly(bk, [(.095, 1.695), (.64, 1.665), (.695, 1.225), (.095, 1.205)], GLS, GLASS, .05)
seam(bk, [(0, .56), (0, 1.86)], .03); seam(bk, [(0, 1.85), (.7, 1.83), (.79, 1.2), (.8, .56), (0, .55)])
soft(bk, [(0, 1.0), (.62, 1.0), (.62, .66), (0, .66)], .1, .012); d.polygon([bk(*p) for p in rnd([(.0, .99), (.605, .99), (.605, .675), (.0, .675)], .04)], fill=(247, 247, 247))
poly(bk, [(.05, 1.09), (.2, 1.09), (.2, 1.05), (.05, 1.05)], (36, 37, 40), PART, .012)
poly(bk, [(.8, 1.35), (1.05, 1.35), (1.05, .73), (.82, .73)], (22, 10, 10), PART, .02)
for y0, y1, c in ((1.335, 1.09, (164, 24, 18)), (1.08, .97, (222, 140, 62)), (.96, .87, (226, 222, 218)), (.86, .745, (150, 20, 15))): poly(bk, [(.815, y0), (1.05, y0), (1.05, y1), (.825, y1)], c, PART, .012)
cut(879, 1024); im, co = O, OC
im = im.filter(ImageFilter.GaussianBlur(1.2)).resize((W, H), Image.BOX); co = co.resize((W, H), Image.BOX); A = np.dstack([np.array(im), np.array(co)]); x, y = PL[0] - X0, PL[1] - Y0; A[y - 16:y + 16, x - 16:x + 30] = (255, 255, 255, PAINT); A[y - 16:y + 16, x + 40:x + 90] = (*BLK, PART)
at_ = np.array(Image.open(f'{SRC}/cars.webp').convert('RGBA')); at_[Y0:Y0 + H, X0:X0 + W] = A
p = Image.new('RGB', (340, 76), (238, 186, 22)); g = ImageDraw.Draw(p); g.rectangle([0, 0, 339, 75], outline=(40, 34, 10), width=4); g.rectangle([4, 4, 34, 71], fill=(26, 66, 150)); g.text((188, 38), '592-37-104', fill=(24, 22, 18), font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 46), anchor='mm'); at_[1310:1386, 560:900, :3] = np.array(p); at_[1310:1386, 560:900, 3] = PART
for s, zz, y in ((-1, -2.45, .43), (1, 2.415, .62)): q = [(-.26 * s, y - .058, zz), (.26 * s, y - .058, zz), (.26 * s, y + .058, zz), (-.26 * s, y + .058, zz)]; uv = [(560, 1386), (900, 1386), (900, 1310), (560, 1310)]; [put(q[o], (0, 0, s), uv[o]) for o in (0, 1, 2, 0, 2, 3)]
T = []
for s in (-1, 1):
    for y0, y1 in ((1.33, 1.1), (.855, .75)): q = [(s * .825, y0, 2.37), (s * .9, y0, 2.345), (s * .9, y1, 2.35), (s * .825, y1, 2.375)]; q = [(a, b, c + .02) for a, b, c in q]; T += [q[o] for o in ((0, 2, 1, 0, 3, 2) if s > 0 else (0, 1, 2, 0, 2, 3))]
img = Image.fromarray(at_, 'RGBA'); img.save(f'{OUT}/cars.webp', quality=88, method=6, alpha_quality=100, exact=True); img.resize((1024, 1024), Image.BOX).save(f'{OUT}/cars-s.webp', quality=86, method=6, alpha_quality=100, exact=True)
b = open(f'{SRC}/cars.bin', 'rb').read(); hl = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + hl]); body = b[4 + hl:]; a = np.array(V); q = np.concatenate([np.round(a[:, :3] * 8000), np.round(a[:, 3:6] * 32767), np.round(a[:, 6:8] * 32767)], -1).clip(-32767, 32767).astype('<i2'); t = np.round(np.array(T) * 8000).astype('<i2')
assert 'van' not in head, 'קודם להריץ את cars.py'; head['van'] = [len(body), len(q), len(body) + q.nbytes, len(t)]; body += q.tobytes() + t.tobytes(); h = json.dumps(head).encode(); h += b' ' * (-(len(h) + 4) % 4); open(f'{OUT}/cars.bin', 'wb').write(struct.pack('<I', len(h)) + h + body); print('van', len(a) // 3, a[:, :3].min(0).round(2), a[:, :3].max(0).round(2), len(body))
im.save('/tmp/van.png')
