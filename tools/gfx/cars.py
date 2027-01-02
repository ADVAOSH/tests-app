# בונה את app/gfx/cars.webp, cars-s.webp, cars.bin: רכבים מציאותיים מתוך Gazebo Fuel (CC0). שימוש: python3 cars.py <תיקיית מקורות> <old.png> <app/gfx>
# מקורות: hatch/ = OpenRoboticsTest/Hatchback copy, prius/ = kvitlich/Prius Hybrid (fuel.gazebosim.org). old.png = המרקם המצויר של carTex ב-look.js, לרחוקים ולמסחרית.
# אלפא בתמונה היא קוד חומר: 255 צבע, 200 פלסטיק ופנסים, 130 זכוכית. הסמלים על הגלגלים נמחקים.
import sys, struct, json, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
SRC, OLD, OUT = sys.argv[1:4]; N = 1024; PAINT, PART, GLASS = 255, 200, 130
atlas = np.zeros((2048, 2048, 4), np.uint8); atlas[..., 3] = PART
def load(f): return np.array(Image.open(f).convert('RGBA'))
def poly(pts): m = Image.new('L', (N, N)); ImageDraw.Draw(m).polygon(pts, fill=255); return np.array(m) > 0
def body(f, glass, x0):
    a = load(f); rgb = a[..., :3].astype(float); hard = a[..., 3] < 128; lum = rgb.mean(-1)
    if x0: hard &= ~(poly([(428, 70), (655, 0), (655, 125), (428, 210)]) & (lum > 130)) # המראות של הסדאן נצבעות עם הגוף
    code = np.where(hard, PART, PAINT); g = np.zeros((N, N), bool)
    for lo, hi, p in glass: g |= poly(p) & hard & (lum >= lo) & (lum <= hi)
    g = nd.binary_closing(nd.binary_opening(g, iterations=1), iterations=2) & hard
    tint = np.stack([26 + lum * .1, 32 + lum * .11, 38 + lum * .12], -1); rgb = np.where(g[..., None], tint, rgb); code = np.where(g, GLASS, code)
    frame = np.zeros((N, N), bool)
    for _, _, p in glass: frame |= poly(p) & hard & ~g
    rgb = np.where(frame[..., None], rgb * .3, rgb); rgb = np.where((code == PAINT)[..., None], 255 * (np.clip(rgb / 255, 0, 1) ** .75), rgb)
    ring = nd.binary_dilation(hard, iterations=2) & ~hard; rgb = np.where(ring[..., None], rgb * .12, rgb); code = np.where(ring, PART, code) # פס גומי כהה, כדי שלא יהיה קו בהיר סביב החלונות
    atlas[:N, x0:x0 + N, :3] = rgb; atlas[:N, x0:x0 + N, 3] = code; return rgb, code
B = {'hatch': body(f'{SRC}/hatch/materials/textures/hatchback.png', [(70, 255, [(228, 110), (370, 110), (370, 760), (228, 760)]), (90, 255, [(325, 535), (525, 535), (525, 815), (325, 815)]), (90, 255, [(756, 690), (925, 690), (925, 832), (756, 832)])], 0),
     'sedan': body(f'{SRC}/prius/materials/textures/Hybrid.png', [(70, 255, [(205, 100), (312, 100), (312, 740), (205, 740)]), (90, 255, [(262, 78), (450, 78), (450, 230), (262, 230)]), (90, 255, [(280, 515), (450, 515), (450, 775), (280, 775)]), (0, 80, [(660, 830), (915, 830), (915, 890), (660, 890)])], N)}
# גלגלים: תצלום, בלי הסמל שבמרכז
w = load(f'{SRC}/hatch/materials/textures/wheels3.png'); im = Image.fromarray(w[..., :3])
for cx, cy in ((127, 127), (383, 127), (383, 383)):
    for r in range(17, 0, -1): v = int(88 + 60 * (1 - r / 17)); ImageDraw.Draw(im).ellipse([cx - r, cy - r, cx + r, cy + r], fill=(v, v, v + 3))
w = np.array(im); atlas[1024:1536, 0:512, :3] = np.clip(w * 1.12, 0, 255); 
# לוחיות צהובות
f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 46); PL = {}
for i, (k, t) in enumerate((('hatch', '38-214-57'), ('sedan', '715-06-482'), ('suv', '264-91-803'))):
    p = Image.new('RGB', (340, 76), (238, 186, 22)); d = ImageDraw.Draw(p); d.rectangle([0, 0, 339, 75], outline=(40, 34, 10), width=4); d.rectangle([4, 4, 34, 71], fill=(26, 66, 150)); d.text((188, 38), t, fill=(24, 22, 18), font=f, anchor='mm'); atlas[1040 + i * 90:1116 + i * 90, 560:900, :3] = np.array(p); PL[k] = (560, 1040 + i * 90, 900, 1116 + i * 90)
old = np.array(Image.open(OLD).convert('RGBA')); atlas[1024:, 1024:] = old
# רקע ריק מקבל את הצבע השכן, כדי שלא ייכנס כהה מהצד בהקטנה
img = Image.fromarray(atlas, 'RGBA'); img.save(f'{OUT}/cars.webp', quality=88, method=6, alpha_quality=100, exact=True); img.resize((1024, 1024), Image.BOX).save(f'{OUT}/cars-s.webp', quality=86, method=6, alpha_quality=100, exact=True)
def obj(f):
    V, U, Nn, G, g = [], [], [], {}, None
    for l in open(f):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([*map(float, p[1:4])])
        elif p[0] == 'vt': U.append([*map(float, p[1:3])])
        elif p[0] == 'vn': Nn.append([*map(float, p[1:4])])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f':
            q = [[*map(int, x.split('/'))] for x in p[1:]]
            for i in range(1, len(q) - 1): G.setdefault(g, []).append([[V[a - 1], U[b - 1], Nn[c - 1]] for a, b, c in (q[0], q[i], q[i + 1])])
    return {k: np.array([[sum(v, []) for v in t] for t in F]) for k, F in G.items()}
def build(f, k, S, plates):
    G = obj(f); P = []; off = 0 if k == 'hatch' else N
    for g, t in G.items():
        if 'Interior' in g or 'Steering' in g: continue
        t = t.copy(); t[..., 0:3] *= S; p = np.stack([-t[..., 0], t[..., 2], t[..., 1]], -1); n = np.stack([-t[..., 5], t[..., 7], t[..., 6]], -1); u = t[..., 3] % 1.000001; v = 1 - t[..., 4] % 1.000001
        if 'Wheel' in g: u, v = u * 512, 1024 + v * 512
        elif 'Windows' in g: u, v = np.full_like(u, 1024 + 360), np.full_like(v, 640)
        else: u, v = u * N + off, v * N
        P.append(np.concatenate([p, n, (u / 2048)[..., None], (1 - v / 2048)[..., None]], -1))
    A = np.concatenate(P); zc = (A[..., 2].max() + A[..., 2].min()) / 2; A[..., 2] -= zc; A[..., 1] -= A[..., 1].min()
    # זוהר בלימה: רשת של נקודות אדומות מהמרקם, על פני הגוף
    rgb = B[k][0]; red = (rgb[..., 0] > 100) & (rgb[..., 0] > 1.55 * rgb[..., 1]) & (rgb[..., 0] > 1.5 * rgb[..., 2]); C = 10; T = []; body_ = [t for t in A if t[:, 2].mean() > .8 and t[:, 7].mean() > .5]
    for t in body_:
        q = np.stack([t[:, 6] * 2048 - off, (1 - t[:, 7]) * 2048], -1); lo, hi = np.floor(q.min(0) / C).astype(int), np.ceil(q.max(0) / C).astype(int); M = np.array([q[1] - q[0], q[2] - q[0]]).T
        if abs(np.linalg.det(M)) < 1e-6: continue
        I = np.linalg.inv(M); at = lambda x, y: (lambda b: t[0, :3] + b[0] * (t[1, :3] - t[0, :3]) + b[1] * (t[2, :3] - t[0, :3]))(I @ (np.array([x, y]) - q[0])); nn = np.cross(t[1, :3] - t[0, :3], t[2, :3] - t[0, :3]); nn /= np.linalg.norm(nn) + 1e-9
        for cx in range(lo[0], hi[0]):
            for cy in range(lo[1], hi[1]):
                x, y = (cx + .5) * C, (cy + .5) * C; b = I @ (np.array([x, y]) - q[0])
                if b.min() < 0 or b.sum() > 1 or not (0 <= x < N and 0 <= y < N) or not red[int(y), int(x)]: continue
                c = [at(x + sx * C / 2, y + sy * C / 2) + nn * .006 for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; tri = [c[0], c[1], c[2], c[0], c[2], c[3]]
                if np.dot(np.cross(c[1] - c[0], c[2] - c[0]), nn) < 0: tri = [c[0], c[2], c[1], c[0], c[3], c[2]]
                T += tri
    def plate(y, back, tilt=0):
        x0, y0, x1, y1 = PL[k]; s = 1 if back else -1; pts = A[(np.abs(A[..., 0]) < .3) & (np.abs(A[..., 1] - y) < .12)]; z = (pts[:, 2].max() + .012) if back else (pts[:, 2].min() - .012); w, h = .26, .058
        c = [(-w * s * -1 * -1, y - h, z), (w * s, y - h, z), (w * s, y + h, z), (-w * s, y + h, z)]; c[0] = (-w * s, y - h, z); uv = [(x0, y1), (x1, y1), (x1, y0), (x0, y0)]
        return np.array([[[*c[i], 0, 0, s, uv[i][0] / 2048, 1 - uv[i][1] / 2048] for i in t] for t in ((0, 1, 2), (0, 2, 3))], float)
    A = np.concatenate([A, plate(plates[0], False), plate(plates[1], True)]); print(k, len(A), 'tail', len(T) // 3, A[..., :3].reshape(-1, 3).min(0).round(2), A[..., :3].reshape(-1, 3).max(0).round(2)); return A, np.array(T)
M = {'hatch': build(f'{SRC}/hatch/meshes/hatchback.obj', 'hatch', .0254, (.46, .78)), 'sedan': build(f'{SRC}/prius/meshes/Hybrid.obj', 'sedan', .01, (.42, .78))}
head, blob = {}, b''
for k, (A, T) in M.items():
    a = A.reshape(-1, 8); q = np.concatenate([np.round(a[:, :3] * 8000), np.round(a[:, 3:6] * 32767), np.round(a[:, 6:8] * 32767)], -1).astype('<i2'); t = np.round(T * 8000).astype('<i2'); head[k] = [len(blob), len(q), len(blob) + q.nbytes, len(t)]; blob += q.tobytes() + t.tobytes()
h = json.dumps(head).encode(); h += b' ' * (-(len(h) + 4) % 4); open(f'{OUT}/cars.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob)
