# הצורה של העצים: גזע וענפים שמתפצלים, כרטיסי עלים בקצות הענפים, וצל שמחושב לפי כמה עלווה יש מעל כל נקודה.
# python3 tools/gfx/trees.py <תיקיית פלט>   יוצא trees.bin. סוג__f הוא אותו עץ במעט משולשים, למרחק.
import sys, math, random, json, struct
import numpy as np
OUT = sys.argv[1]
TILE = dict(dense=(0, .5, .5, 1), airy=(0, 0, .5, .5), bloom=(.5, 0, 1, .5), fan=(.505, .755, .745, .995), frond=(.5, .5, 1, .75), bark=(.755, .76, .87, .99), palm=(.88, .76, .995, .99))   # כמו ב-cities/js/look.js
un = lambda v: v / (np.linalg.norm(v) or 1)
class M:
    def __init__(s, seed): s.R = random.Random(seed); s.p, s.n, s.u, s.c, s.i, s.cards = [], [], [], [], [], []
    def rr(s, a, b): return s.R.uniform(a, b)
    def quad(s, P, N, U, C):
        k = len(s.p); s.p += [list(map(float, p)) for p in P]; s.n += [un(np.array(n, float)) for n in N]; s.u += U; s.c += C; s.i += [k, k + 1, k + 2, k, k + 2, k + 3]
    def limb(s, pts, rs, k, tile, rep=1.0, tone=1):   # צינור לאורך נקודות
        a, b, c, d = TILE[tile]; pts = [np.array(p, float) for p in pts]; L = 0
        for j in range(len(pts) - 1):
            A, B = pts[j], pts[j + 1]; ax = un(B - A); x = un(np.cross(ax, [.3, .1, 1] if abs(ax[1]) > .6 else [0, 1, 0])); y = np.cross(x, ax)
            for i in range(k):
                q = lambda t, P, r: (P + (x * math.cos(t) + y * math.sin(t)) * r, x * math.cos(t) + y * math.sin(t)); t0, t1 = i / k * 2 * math.pi, (i + 1) / k * 2 * math.pi
                v = [q(t0, A, rs[j]), q(t1, A, rs[j]), q(t1, B, rs[j + 1]), q(t0, B, rs[j + 1])]; u0, u1 = a + (c - a) * i / k, a + (c - a) * (i + 1) / k
                s.quad([w[0] for w in v], [w[1] for w in v], [(u0, b), (u1, b), (u1, d), (u0, d)], [(tone,) * 3] * 4)
    def card(s, C, N, h, tile, lobe, tree, tint=(1, 1, 1), up=.35):
        N = un(np.array(N, float)); U = un(np.cross(np.array([s.rr(-1, 1), s.rr(-.3, 1), s.rr(-1, 1)]), N)); V = np.cross(N, U); a, b, c, d = TILE[tile]; C = np.array(C, float)
        P = [C + (U * p + V * r) * h for p, r in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; lc, lr = lobe; tc, tr = tree
        # האור נקבע לפי הכיוון החוצה מהגוש ומהעץ כולו, ולא לפי הכרטיס. כך רואים נפח ולא דפים
        NN = [un((p - lc) / lr) * .55 + un((p - tc) / tr) * .45 + np.array([0, up, 0]) for p in P]; s.cards.append((C, h * h * 4)); k = len(s.p); s.quad(P, NN, [(a, b), (c, b), (c, d), (a, d)], [tint] * 4); s.leafv = getattr(s, 'leafv', []) + [k, k + 1, k + 2, k + 3]
    def lobe(s, c, r, k, h, tile, tree, tint=(1, 1, 1), fill=.3, flat=.8):
        c, r = np.array(c, float), np.array(r, float); off = s.rr(0, 6)
        for i in range(k):
            v = 1 - 2 * (i + .5) / k; th = i * 2.39996 + off; q = math.sqrt(1 - v * v); d = np.array([q * math.cos(th), v, q * math.sin(th)]); f = s.rr(.25, .6) if s.R.random() < fill else s.rr(.62, .84 if len(s.p) < 400 and k < 8 else .98)
            N = d * [1, .8, 1] + np.array([s.rr(-flat, flat), s.rr(-.2, flat), s.rr(-flat, flat)]); s.card(c + d * r * f, N, h * s.rr(.8, 1.2), tile, (c, r), tree, tuple(t * s.rr(.93, 1.07) for t in tint))
    def shade(s, lo, dens=1.0, hi=1.12):   # כמה עלווה יש בין הנקודה לשמיים
        if not s.cards: return
        C = np.array([c for c, _ in s.cards]); A = np.array([a for _, a in s.cards]); D = []
        for i in range(40): y = (i + .5) / 40; t = i * 2.39996; D.append((math.sqrt(1 - y * y) * math.cos(t), y, math.sqrt(1 - y * y) * math.sin(t)))
        D = np.array(D); w = .35 + D[:, 1]; w /= w.sum()
        for k in getattr(s, 'leafv', []) + getattr(s, 'barkv', []):
            p = np.array(s.p[k]); v = C - p; t = v @ D.T; d2 = (v ** 2).sum(1)[:, None] - t ** 2; R2 = (A * .3)[:, None]; hit = np.where(t > .12, np.exp(-d2 / R2), 0).sum(0); o = (np.exp(-hit * .42 * dens) * w).sum(); f = lo + (hi - lo) * min(1, o * 1.25); s.c[k] = tuple(c * f for c in s.c[k])
def branchy(m, far, H0, r0, limbs, lobes, tile, card, k, tree, tint=(1, 1, 1), lo=.34, dens=1.0, lean=(0, 0)):
    top = np.array([lean[0], H0, lean[1]]); mid = top * .5 + np.array([m.rr(-.05, .05), 0, m.rr(-.05, .05)]); m.limb([[0, -.1, 0], [0, .25, 0], mid, top] if not far else [[0, 0, 0], top + [0, 1.3, 0]], [r0 * 1.55, r0 * 1.05, r0 * .92, r0 * .8] if not far else [r0, r0 * .8], 3 if far else 8, 'bark')
    n0 = len(m.p)
    for (c, r) in lobes:
        c = np.array(c, float)
        if not far: e = top + (c - top) * .9; md = top * .55 + e * .45 + np.array([0, .18, 0]); m.limb([top - [0, .15, 0], md, e], [r0 * .58, r0 * .4, r0 * .16], 5, 'bark')
    m.barkv = [i for i in range(n0, len(m.p))] + [i for i in range(n0) if m.p[i][1] > H0 * .8]
    tot = sum(r[0] * r[0] + 2 * r[0] * r[1] for _, r in lobes)
    for (c, r) in lobes: m.lobe(c, r, max(3, round(k * (r[0] * r[0] + 2 * r[0] * r[1]) / tot)), card, tile, tree, tint)
    m.shade(lo, dens)
def ring(m, n, rad, y, r, jit=.25): return [((math.cos(a) * rad * m.rr(1 - jit, 1 + jit * .5), y + m.rr(-.35, .35), math.sin(a) * rad * m.rr(1 - jit, 1 + jit * .5)), tuple(q * m.rr(.85, 1.12) for q in r)) for a in [i / n * 6.283 + m.rr(-.3, .3) for i in range(n)]]
A3 = lambda *v: np.array(v, float)
def ficus(far): m = M(4); L = ring(m, 6, 1.45, 4.05, (1.15, .95, 1.15)) + ring(m, 4, .95, 5.35, (1.1, .95, 1.1)) + [((.1, 6.1, 0), (.9, .75, .9))]; branchy(m, far, 2.55, .25, 0, L, 'dense', 1.2 if far else .8, 24 if far else 100, (A3(0, 4.6, 0), A3(2.6, 2.1, 2.6))); return m
def airy(far): m = M(12); L = ring(m, 7, 1.4, 4.75, (.95, .6, 1.05), .3) + ring(m, 4, .85, 5.7, (1.0, .65, 1.1)) + [((-.2, 6.3, .2), (.8, .5, .8))]; branchy(m, far, 2.7, .16, 0, L, 'airy', 1.2 if far else .8, 22 if far else 84, (A3(0, 4.9, 0), A3(3, 1.9, 3)), lo=.42, dens=.75, lean=(.18, -.08)); return m
def young(far): m = M(3); L = ring(m, 4, .45, 3.15, (.58, .6, .62)) + [((0, 3.75, 0), (.55, .5, .6))]; branchy(m, far, 2.15, .065, 0, L, 'airy', .8 if far else .54, 11 if far else 54, (A3(0, 3.1, 0), A3(1.15, 1.2, 1.15)), lo=.42, dens=.8); return m
def cypress(far):
    m = M(7); m.limb([[0, 0, 0], [0, 1.2, 0]], [.15, .1], 3 if far else 6, 'bark'); tree = (A3(0, 3.9, 0), A3(.75, 4.2, .75)); n = 22 if far else 84
    for i in range(n): u = (i + .5) / n; y = .55 + 7.3 * u; r = .6 * math.sin(math.pi * min(1, .2 + u * .8)) ** .7 * (1 - u * .35); th = i * 2.39996; d = A3(math.cos(th), 0, math.sin(th)); m.card(d * r * m.rr(.45, .85) + [0, y, 0], d + [m.rr(-.4, .4), m.rr(.1, .5), m.rr(-.4, .4)], (.66 if far else .42) * (1.1 - u * .45), 'dense', (A3(0, y - .3, 0), A3(.6, 1, .6)), tree, (.72, .8, .82), .15)
    m.shade(.4, .7); return m
def shrub(far, tile, seed, lo):
    m = M(seed); tree = (A3(0, .35, 0), A3(.8, .65, .8)); L = ring(m, 4, .36, .42, (.42, .36, .42)) + [((0, .68, 0), (.42, .34, .42))]
    for c, r in L: m.lobe(c, r, 2 if far else 6, .5 if far else .32, tile, tree)
    m.shade(lo, .6); return m
def date(far):
    m = M(9); H = 7.4; a, b, c, d = TILE['frond']; N = 14 if far else 36
    if far: m.limb([[0, 0, 0], [0, H, 0]], [.28, .22], 3, 'palm')
    else:
        ys = np.linspace(0, H, 6); [m.limb([[0, ys[i], 0], [0, ys[i + 1], 0]], [[.36, .27][i > 0], .27 if i < 4 else .24], 9, 'palm') for i in range(5)]; m.limb([[0, H - .35, 0], [0, H + .15, 0], [0, H + .6, 0]], [.25, .4, .16], 9, 'palm', tone=.8)
    for i in range(N):
        u = i / N; th = i * 2.39996 + m.rr(-.15, .15); e = 1.38 - 2.0 * u; L = m.rr(3.3, 4.1) * (1 - .12 * (u < .15)); K = 2 if far else 4; cs, sn = math.cos(th), math.sin(th); r, y, an = .12, H + .42, e; pt = [(r, y)]
        for k in range(K): r += math.cos(an) * L / K; y += math.sin(an) * L / K; an -= (1.15 - .45 * u) * (1.0 / K) * (.5 + k / K * 1.2); pt.append((r, y))
        dry = .88 < u; v = .55 + .55 * (1 - u); col = (v * 1.55, v * 1.12, v * .82) if dry else (v * .98, v, v * 1.02); w = (.66 if far else .58); rl = m.rr(-.5, .5)
        for k in range(K):
            for sd in ((0,) if far else (-1, 1)):   # הכף מקופלת ל-V
                q = lambda j, s: A3(cs * pt[j][0] - sn * w * s, pt[j][1] + (.3 * abs(s) * w if not far else 0) + rl * s * w, sn * pt[j][0] + cs * w * s); uu = lambda j: a + (c - a) * j / K; mid = (b + d) / 2
                S0, S1, V0, V1 = (-1, 1, b, d) if far else ((-1, 0, b, mid) if sd < 0 else (0, 1, mid, d)); nn = A3(cs * .35 + sn * sd * .35, 1, sn * .35 - cs * sd * .35); tip = lambda j: tuple(x * (.7 + .4 * j / K) for x in col)
                m.quad([q(k, S0), q(k + 1, S0), q(k + 1, S1), q(k, S1)], [nn] * 4, [(uu(k), V0), (uu(k + 1), V0), (uu(k + 1), V1), (uu(k), V1)], [tip(k), tip(k + 1), tip(k + 1), tip(k)])
    return m
def fan(far):
    m = M(15); H = 9.2; a, b, c, d = TILE['fan']; N = 15 if far else 40
    m.limb([[0, 0, 0], [0, H, 0]] if far else [[0, 0, 0], [0, .5, 0], [.03, H * .5, .02], [0, H, 0]], [.22, .15] if far else [.34, .22, .17, .15], 3 if far else 8, 'bark', tone=.95)
    for i in range(N):
        u = i / N; th = i * 2.39996 + m.rr(-.2, .2); e = 1.35 - 2.75 * u; ce, se, cs, sn = math.cos(e), math.sin(e), math.cos(th), math.sin(th); r0 = m.rr(.5, .9) if u < .7 else m.rr(.05, .3); L = m.rr(1.5, 1.8); w = m.rr(.8, .95) * (1 if u < .7 else .75); dry = u > .72; tw = m.rr(-.6, .6); ct, st = math.cos(tw), math.sin(tw)
        q = lambda r, s, dr: A3(cs * ce * r - (sn * ct + cs * se * st) * w * s, H + .1 + se * r - dr + ce * st * w * s, sn * ce * r + (cs * ct - sn * se * st) * w * s); v = .5 + .6 * (1 - u); col = (v * 1.75, v * 1.3, v * .95) if dry else (v, v, v); dk = tuple(x * .6 for x in col)
        if not far and not dry: m.limb([[cs * .1, H, sn * .1], list(q(r0 + .15, 0, 0))], [.02, .014], 3, 'bark', tone=.8)
        nn = A3(cs * max(.2, ce) * .6, .8 if not dry else .25, sn * max(.2, ce) * .6); md = r0 + L * .55
        if far: m.quad([q(r0, -1, 0), q(r0, 1, 0), q(r0 + L, 1, .45), q(r0 + L, -1, .45)], [nn] * 4, [(a, b), (c, b), (c, d), (a, d)], [dk, dk, col, col])
        else: h = b + (d - b) * .55; m.quad([q(r0, -1, 0), q(r0, 1, 0), q(md, 1, .1), q(md, -1, .1)], [nn] * 4, [(a, b), (c, b), (c, h), (a, h)], [dk, dk, col, col]); m.quad([q(md, -1, .1), q(md, 1, .1), q(r0 + L, 1, .6), q(r0 + L, -1, .6)], [nn] * 4, [(a, h), (c, h), (c, d), (a, d)], [col] * 4)
    return m
ALL = dict(ficus=ficus, airy=airy, young=young, cypress=cypress, bush=lambda f: shrub(f, 'dense', 5, .4), bloom=lambda f: shrub(f, 'bloom', 6, .55), date=date, fan=fan)
head, body = {}, b''
for k, f in ALL.items():
    for far in (0, 1):
        m = f(far); P = np.array(m.p); s = np.abs(P).max() / 32767; n = len(P); N = np.array(m.n); pos = np.hstack([np.round(P / s), np.zeros((n, 1))]).astype('<i2'); nor = np.hstack([np.round(N * 127), np.zeros((n, 1))]).astype('i1'); uv = np.round(np.clip(np.array(m.u), 0, 1) * 65535).astype('<u2'); col = np.hstack([np.clip(np.round(np.array(m.c) * 127.5), 0, 255), np.zeros((n, 1))]).astype('u1'); ix = np.array(m.i, '<u2')
        blob = pos.tobytes() + nor.tobytes() + uv.tobytes() + col.tobytes() + ix.tobytes(); blob += b'\0' * (-len(blob) % 4); head[k + ('__f' if far else '')] = [len(body), n, len(ix), s]; body += blob; print(k, far, n, len(ix) // 3, P.min(0).round(1), P.max(0).round(1))
h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(f'{OUT}/trees.bin', 'wb').write(struct.pack('<I', len(h)) + h + body); print(len(h) + len(body))
