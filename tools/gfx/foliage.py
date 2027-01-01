# בונה את משבצות העלים ב-plants.webp: ענפים דקים עם עלים קטנים, במקום גוש עלים גדולים. כך עץ נראה כמו עץ גם מקרוב.
# שימוש: python3 foliage.py <תיקיית LeafSet של ambientCG, CC0> <plants.webp קיים> <תיקיית פלט>
import sys, math, random
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, old, out = sys.argv[1:4]
random.seed(5)

def leaves(n):
    c = Image.open(f'{src}/{n}/{n}_1K-JPG_Color.jpg').convert('RGB'); a = Image.open(f'{src}/{n}/{n}_1K-JPG_Opacity.jpg').convert('L')
    m = np.asarray(a) > 110; lab, k = nd.label(m); L = []
    for i, s in enumerate(nd.find_objects(lab)):
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h * w < 2500: continue
        al = np.where(lab[s] == i + 1, np.asarray(a)[s], 0).astype(np.uint8); im = np.dstack([np.asarray(c)[s], al]); im = Image.fromarray(im, 'RGBA')
        ys, xs = np.nonzero(al > 110); ang = math.degrees(math.atan2(*reversed(np.linalg.eigh(np.cov(np.vstack([xs, ys])))[1][:, 1])))  # הציר הארוך שוכב לרוחב
        im = im.rotate(ang, expand=True, resample=Image.BICUBIC); im = im.crop(im.getbbox()); L.append(im)
    return L

def tile(L, size, px, twigs, tone, gap=1.0, reach=.47):
    S = size; im = Image.new('RGBA', (S, S)); items = []
    for t in range(twigs):  # ענפים: מתפצלים מהמרכז, והעלים יושבים לאורכם משני הצדדים
        a = t * 2.39996 + random.uniform(-.3, .3); r0 = random.uniform(0, .55) * reach * S; R = reach * S * random.uniform(.72, 1); x, y = S / 2 + math.cos(a) * r0, S / 2 + math.sin(a) * r0; b = a + random.uniform(-.7, .7); d = r0; depth = random.random()
        while d < R:
            st = px * .42 * gap; x += math.cos(b) * st; y += math.sin(b) * st; b += random.uniform(-.16, .16); d = math.hypot(x - S / 2, y - S / 2)
            for s in (-1, 1):
                items.append((depth + random.uniform(-.12, .12), x, y, b + s * random.uniform(.5, 1.15), random.uniform(.75, 1.15)))
    items.sort()
    n = len(items)
    for i, (dp, x, y, b, k) in enumerate(items):
        l = random.choice(L); w = max(5, int(px * k)); h = max(3, int(w * l.height / l.width * random.uniform(.7, 1))); q = l.resize((w, h), Image.LANCZOS)
        v = (.42 + .75 * i / n) * random.uniform(.88, 1.12); A = np.asarray(q).astype(float); A[..., 0] *= v * tone[0] * random.uniform(.93, 1.07); A[..., 1] *= v * tone[1]; A[..., 2] *= v * tone[2]; q = Image.fromarray(np.clip(A, 0, 255).astype(np.uint8), 'RGBA')
        q = q.rotate(-math.degrees(b), expand=True, resample=Image.BICUBIC); im.alpha_composite(q, (max(0, min(S - q.width, int(x + math.cos(b) * w * .45 - q.width / 2))), max(0, min(S - q.height, int(y + math.sin(b) * w * .45 - q.height / 2)))))
    return im

at = Image.open(old).convert('RGBA'); H = at.width // 2
a, b, c = leaves('LeafSet013'), leaves('LeafSet022'), leaves('LeafSet024'); print([len(x) for x in (a, b, c)], [i.size for i in a[:3]])
D = tile(a, H, 52, 150, (.95, 1.0, .9)); A = tile(b, H, 50, 95, (1.05, 1.04, .95), 1.15)
def match(im, rgb, sat):  # גוון ירוק עמום, כמו פיקוס ואלון בארץ ולא ירוק זוהר
    X = np.asarray(im).astype(float); m = X[..., 3] > 110; g = X[..., :3].mean(2, keepdims=True); X[..., :3] = g + (X[..., :3] - g) * sat; X[..., :3] *= np.array(rgb) / X[m][:, :3].mean(0); return Image.fromarray(np.clip(X, 0, 255).astype(np.uint8), 'RGBA')
D = match(D, (96, 112, 60), .6); A = match(A, (110, 126, 76), .6)
at.paste(D, (0, 0)); at.paste(A, (0, H))
# צבע מתחת לשקוף: בלי זה נוצר קו בהיר סביב כל עלה כשהתמונה מוקטנת
X = np.asarray(at).copy(); m = X[..., 3] > 40; idx = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); X[..., :3] = X[..., :3][tuple(idx)]; at = Image.fromarray(X, 'RGBA')
at.save(f'{out}/plants.webp', quality=70, method=6, exact=True); at.resize((1024, 1024), Image.LANCZOS).save(f'{out}/plants-s.webp', quality=70, method=6, exact=True)
