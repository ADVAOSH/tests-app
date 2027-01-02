# משבצות העלים ב-plants.webp, נבנות ב-Blender: ענפים אמיתיים בתלת ממד עם אלפי עלים קטנים, ואור רך שיורד ביניהם. ככה יש עומק ולא ציור שטוח.
# python3 tools/gfx/leaves.py <plants.webp קיים, משם נלקחת קליפת הגזע> <תיקיית פלט>
# הסידור זהה ל-TILE ב-cities/js/look.js. הצבעים מיושרים לממוצע קבוע, כך שהתאורה במשחק לא משתנה.
import sys, math, random
import bpy, numpy as np
from mathutils import Vector, Matrix
from PIL import Image
from scipy import ndimage as nd
OLD, OUT = sys.argv[1:3]; R = random.Random(8); rr = R.uniform
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene
SC.render.engine = 'CYCLES'; SC.cycles.samples = 24; SC.cycles.use_denoising = False; SC.render.film_transparent = True; SC.view_settings.view_transform = 'Standard'; SC.render.image_settings.color_mode = 'RGBA'; SC.cycles.transparent_max_bounces = 4; SC.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; SC.render.threads_mode = 'AUTO'
W = bpy.data.worlds.new('w'); SC.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .75
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 1.6; sun.data.angle = .6; sun.rotation_euler = (.25, .2, 0); SC.collection.objects.link(sun)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.location = (0, 0, 10); SC.collection.objects.link(cam); SC.camera = cam

m = bpy.data.materials.new('leaf'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; at = t.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'col'; t.links.new(at.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .45; b.inputs['Specular IOR Level'].default_value = .35
tr = t.nodes.new('ShaderNodeBsdfTranslucent'); t.links.new(at.outputs['Color'], tr.inputs['Color']); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .35; t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(tr.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], t.nodes['Material Output'].inputs['Surface'])

class Bag:
    def __init__(s): s.v, s.f, s.c = [], [], []
    def leaf(s, p, d, up, l, w, col, fold=.25, sag=.12, n=4):  # עלה מקופל לאורך האמצע ומתכופף בקצה
        d = d.normalized(); side = d.cross(up)
        side = side.normalized() if side.length > 1e-4 else Vector((1, 0, 0)); up = side.cross(d); k = len(s.v)
        for i in range(n + 1):
            u = i / n; h = w * math.sin(math.pi * min(1, .06 + u * .93)) ** .8; c = p + d * (l * u) - Vector((0, 0, 1)) * (sag * l * u * u); s.v += [c - side * h + up * (fold * h), c, c + side * h + up * (fold * h)]
        for i in range(n):
            a = k + 3 * i
            for q in ((a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)): s.f.append(q); s.c.append(col)
    def stick(s, a, b, r0, r1, col):
        d = (b - a).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); k = len(s.v)
        for p, r in ((a, r0), (b, r1)):
            for i in range(5): t = i * 1.2566; s.v.append(p + (x * math.cos(t) + y * math.sin(t)) * r)
        for i in range(5): j = (i + 1) % 5; s.f.append((k + i, k + j, k + 5 + j, k + 5 + i)); s.c.append(col)
    def render(s, w, h, span, name):
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in s.v], [], s.f); a = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.repeat(np.array([(*c, 1) for c in s.c], np.float32), [len(f) for f in s.f], axis=0).ravel()); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(s.f)); o = bpy.data.objects.new(name, me); SC.collection.objects.link(o)
        cam.data.ortho_scale = span; SC.render.resolution_x, SC.render.resolution_y = w, h; SC.render.filepath = f'/tmp/_{name}.png'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o); print(name, len(s.f), flush=True)
        return np.asarray(Image.open(f'/tmp/_{name}.png').convert('RGBA')).astype(float)
V = lambda x, y, z=0: Vector((x, y, z)); WOOD = (.16, .12, .08)
green = lambda a, b: (lambda k, y: ((a[0] + y * .05) * k, (a[1] + y * .035) * k, a[2] * k))(rr(.75, 1.25), R.random() ** 2 * b)

def spray(B, n, reach, leaf, step, pinnate=0, flower=0):  # ענפים יוצאים מהמרכז לכל הכיוונים, מתפצלים, והעלים יושבים לאורכם
    def grow(p, a, pit, l, depth):
        s = 0; turn = rr(-.5, .5)
        while s < l:
            st = step * rr(.8, 1.2); d = V(math.cos(a) * math.cos(pit), math.sin(a) * math.cos(pit), math.sin(pit)); q = p + d * st; B.stick(p, q, .008 * (1 - .6 * s / l), .007 * (1 - .6 * s / l), WOOD); p = q; s += st; a += turn * .12 + rr(-.12, .12); pit += rr(-.14, .1) - .02
            if math.hypot(p.x, p.y) > reach * (.86 + .14 * math.sin(3 * math.atan2(p.y, p.x) + 1) * math.cos(2 * math.atan2(p.y, p.x))): break
            for g in (-1, 1):
                aa = a + g * rr(.5, 1.25); ld = V(math.cos(aa), math.sin(aa), rr(-.35, .55)); up = V(rr(-.45, .45), rr(-.45, .45), 1)
                if pinnate:
                    L = leaf * rr(2.6, 3.6); ld.normalize(); sd = ld.cross(up).normalized(); K = 6; col = green(GR, 1.2); B.stick(p, p + ld * L, .003, .002, WOOD)
                    for i in range(K):
                        for h in (-1, 1): B.leaf(p + ld * (L * (i + .6) / K), ld * .55 + sd * h, up, leaf * rr(.8, 1.05), leaf * .2, tuple(c * rr(.9, 1.1) for c in col), .2, .2, 2)
                elif flower and R.random() < flower:
                    c0 = p + ld.normalized() * leaf * rr(.3, 1); k = rr(.75, 1.2); col = (.62 * k, .05 * k * rr(.6, 1.6), .27 * k)
                    for i in range(3): t = i * 2.094 + rr(0, 1); B.leaf(c0, V(math.cos(t), math.sin(t), rr(.1, .8)), V(0, 0, 1), leaf * .8, leaf * .33, col, .3, -.1, 3)
                else: B.leaf(p, ld, up, leaf * rr(.75, 1.15), leaf * WID * rr(.85, 1.1), green(GR, 1))
            if depth and R.random() < FORK: grow(p, a + R.choice((-1, 1)) * rr(.45, 1.1), pit + rr(-.3, .3), (l - s) * rr(.5, .9), depth - 1)
    for i in range(n):
        a = i * 2.39996 + rr(-.3, .3); z = rr(-.35, .3); r0 = rr(0, .16); grow(V(math.cos(a) * r0, math.sin(a) * r0, z), a + rr(-.25, .25), rr(-.1, .3), reach * rr(.55, 1.1) - r0 * .6, 1)

def match(X, rgb, sat, hi=.8):
    al = X[..., 3] > 110; g = X[..., :3].mean(2, keepdims=True); X[..., :3] = g + (X[..., :3] - g) * sat; f = np.array(rgb) / X[al][:, :3].mean(0); X[..., :3] *= f; mu = np.array(rgb); d = X[..., :3] - mu; X[..., :3] = np.where(d > 0, mu + d * hi, X[..., :3]); return X
H = 1024; at0 = Image.open(OLD).convert('RGBA'); assert at0.width == 2048; A = np.asarray(at0).astype(float).copy()
FORK = .2; GR, WID = (.11, .17, .05), .22; B = Bag(); spray(B, 15, .93, .085, .04); A[:H, :H] = 0; D = match(B.render(H, H, 2, 'dense'), (86, 101, 56), .8)
FORK = .2; GR, WID = (.16, .22, .07), .2; B = Bag(); spray(B, 11, .84, .038, .085, pinnate=1); Y = match(B.render(H, H, 2, 'airy'), (100, 115, 70), .8)
FORK = .3; GR, WID = (.12, .2, .06), .3; B = Bag(); spray(B, 15, .92, .065, .042, flower=.36); P = B.render(H, H, 2, 'bloom')
A[:H, :H] = D; A[H:, :H] = Y; A[H:, H:] = P
# כף תמר: שני טורי עלעלים צרים בצורת V לאורך ציר מתעקל
B = Bag(); GR = (.14, .19, .09); ax = lambda u: V(-.985 + 1.9 * u, .0, .1 * math.sin(u * 3.1))
for i in range(40): B.stick(ax(i / 40), ax((i + 1) / 40), .014 * (1 - .75 * i / 40), .014 * (1 - .75 * (i + 1) / 40), (.32, .34, .15))
for i in range(112):
    u = .03 + .97 * i / 112; L = .47 * math.sin(math.pi * min(1, u * .86 + .13)) ** .55
    for g in (-1, 1): a = rr(.72, 1.02) * (1 - .45 * u); B.leaf(ax(u), V(math.cos(a), g * math.sin(a), rr(.05, .5)), V(0, -g * .5, 1), L * rr(.88, 1.06), .0085, green(GR, .8), .5, rr(.1, .35), 4)
A[H // 2:H, H:] = match(B.render(H, H // 2, 2, 'frond'), (98, 112, 74), .85)
# כף וושינגטוניה
B = Bag(); GR = (.13, .2, .07); c = V(0, -.5); B.stick(V(0, -.99), c, .03, .024, (.4, .42, .2)); n = 46
for i in range(n): a = math.pi * (-.06 + 1.12 * i / (n - 1)); l = 1.28 * (.78 + .22 * math.sin(max(0, min(math.pi, a)))) * rr(.93, 1.04); l = min(l, .95 / max(.01, abs(math.cos(a)))); B.leaf(c, V(math.cos(a), math.sin(a), rr(-.05, .2)), V(0, 0, 1), l, .05, green(GR, .8), .8 * (1 if i % 2 else -1), .1, 6)
F = match(B.render(492, 492, 2, 'fan'), (98, 114, 66), .85); A[:H // 2, H:H + 512] = 0; A[10:502, 1034:1526] = F
# גזע תמר: בסיסי כפות חתוכים, שורה מעל שורה
B = Bag()
for r in range(-1, 15):
    for k in range(-1, 9): x = -.5 + (k + (.5 if r % 2 else 0)) / 8; y = -1 + r / 7; g = rr(.75, 1.2); col = (.3 * g, .235 * g, .16 * g); B.leaf(V(x + .0625, y - .03, .02), V(0, 1, .42), V(0, 0, 1), .2, .085, col, -.5, .0, 4)
B.v += [V(-1, -2, -.02), V(1, -2, -.02), V(1, 2, -.02), V(-1, 2, -.02)]; k = len(B.v); B.f.append((k - 4, k - 3, k - 2, k - 1)); B.c.append((.1, .08, .06))
q = B.render(256, 512, 2, 'trunk'); q[..., 3] = 255; A[:512, 1792:] = match(q, (128, 112, 90), .8)
A = np.clip(A, 0, 255)
X = A.astype(np.uint8); ok = X[..., 3] > 60; idx = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); X[..., :3] = X[..., :3][tuple(idx)]; at0 = Image.fromarray(X, 'RGBA')  # צבע מתחת לשקוף, בלי קו בהיר סביב עלים
at0.save(f'{OUT}/plants.webp', quality=72, method=6, exact=True); at0.resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/plants-s.webp', quality=72, method=6, exact=True)
