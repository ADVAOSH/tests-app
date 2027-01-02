# הכביש שכבר נסעו עליו: סדקים, פסי זפת, כתמי שמן וגוונים לא אחידים. נוצר כולו מהקוד, בלי תמונה של אף אחד.
# python3 tools/gfx/wear.py app/gfx/tex/wear.webp   (אריח של 30 מטר שחוזר בלי תפר, 128 = בלי שינוי)
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
N = 2048; random.seed(11); rng = np.random.default_rng(11)
def soft(a, r):
    im = Image.fromarray(np.tile(a, (3, 3)).astype('uint8')).filter(ImageFilter.GaussianBlur(r)); return np.asarray(im, float)[N:2 * N, N:2 * N]
def noise(cells):
    g = rng.integers(0, 255, (cells, cells)).astype('uint8'); g = np.tile(g, (3, 3)); im = Image.fromarray(g).resize((3 * N, 3 * N), Image.BICUBIC); return np.asarray(im, float)[N:2 * N, N:2 * N] / 255 - .5
def draw(f):
    im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); f(lambda p, w, c: [d.line([(x + ox, y + oy) for x, y in p], fill=c, width=w, joint='curve') for ox in (-N, 0, N) for oy in (-N, 0, N)], d); return np.asarray(im, float)
def walk(x, y, a, n, step, turn, out):
    p = [(x, y)]
    for i in range(n):
        a += random.gauss(0, turn); x += math.cos(a) * step; y += math.sin(a) * step; p.append((x, y))
        if random.random() < .02: out.append((x, y, a + random.choice([-1, 1]) * random.uniform(.5, 1.2), n // 3))
    return p
base = 128 + noise(5) * 26 + noise(13) * 22 + noise(40) * 12
def cracks(line, d):
    for _ in range(26):
        todo = [(random.random() * N, random.random() * N, random.random() * 7, random.randint(25, 90))]
        while todo:
            x, y, a, n = todo.pop(); b = [];
            if n > 5: line(walk(x, y, a, n, 7, .33, b), random.choice([2, 2, 3]), random.randint(130, 230)); todo += b
def web(line, d):  # רשת סדקים צפופה, כמו במקום שהאספלט עייף
    for _ in range(5):
        cx, cy, R = random.random() * N, random.random() * N, random.uniform(60, 120); P = [(cx + random.gauss(0, R * .5), cy + random.gauss(0, R * .5)) for _ in range(46)]
        for p in P:
            for q in sorted(P, key=lambda q: math.dist(p, q))[1:4]: m = ((p[0] + q[0]) / 2 + random.gauss(0, 4), (p[1] + q[1]) / 2 + random.gauss(0, 4)); line([p, m, q], 2, 150)
def tar(line, d):
    for _ in range(9): line(walk(random.random() * N, random.random() * N, random.random() * 7, random.randint(50, 130), 9, .16, []), random.randint(6, 10), 255)
def oil(line, d):
    for _ in range(110):
        x, y, r = random.random() * N, random.random() * N, random.choice([3, 4, 6, 9, 16, 26])
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): d.ellipse([x + ox - r, y + oy - r * .8, x + ox + r, y + oy + r * .8], fill=random.randint(90, 200))
a = base - soft(draw(oil), 4) * .3 - soft(draw(cracks), .8) * .62 - soft(draw(web), .7) * .5 - soft(draw(tar), 1) * .36
Image.fromarray(np.clip(a, 0, 255).astype('uint8')).convert('RGB').save(sys.argv[1], quality=62, method=6)
