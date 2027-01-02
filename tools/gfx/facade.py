# חזיתות בניינים שנבנות ב-Blender: חלונות שקועים, תריסי גלילה, מרפסות עם עומק, מזגנים, מעקות, ואור רך שמצייר את הצללים.
# python3 tools/gfx/facade.py <old|mid|tower|plain|ground> <0|1 חיפוי אבן> <תיקיית עבודה> app/gfx
# המשבצות זהות לאלה של cities/js/facade.js: ארבעה טורים של 256 (4 מטר) וארבע שורות של 256 (3.2 מטר). יוצאים wall-*.webp ומפת ברק wall-*-g.webp
import sys, math, random, os
import bpy, numpy as np
from PIL import Image, ImageFilter
STYLE, STONE, TMP, OUT = sys.argv[1], sys.argv[2] == '1', sys.argv[3], sys.argv[4]
R = random.Random({'old': 5, 'mid': 9, 'tower': 14, 'plain': 21, 'ground': 33}[STYLE]); GR = STYLE == 'ground'; PW = 2048 if GR else 1024; rr = R.uniform; pick = R.choice
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene
COL = bpy.data.collections.new('wall'); SC.collection.children.link(COL)
MAT = {}
def mat(name, c, kind='solid', rough=.7):
    if name in MAT: return MAT[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*[v ** 2.2 for v in c], 1); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = .2; m['kind'] = kind; MAT[name] = m; return m
WALL = mat('wall', (.93, .92, .9)); CONC = mat('conc', (.86, .85, .82)); FRAME = mat('frame', (.88, .88, .87)); DARK = mat('dark', (.10, .105, .11)); ROOM = mat('room', (.34, .32, .29)); METAL = mat('metal', (.36, .38, .4)); GREY = mat('grey', (.62, .63, .63))
GL = mat('glass', (.5, .5, .5), 'glass'); RAILG = mat('railg', (.58, .68, .72), 'glass'); BROWN = mat('brown', (.42, .3, .2))
SL = [mat('slat%d' % i, c, 'slat') for i, c in enumerate([(.93, .92, .89), (.88, .86, .81), (.95, .95, .93), (.8, .78, .73)])]
CURT = [mat('cur%d' % i, c) for i, c in enumerate([(.9, .87, .8), (.72, .66, .58), (.8, .84, .86), (.93, .93, .92)])]
CLO = [mat('clo%d' % i, c) for i, c in enumerate([(.72, .28, .24), (.9, .9, .87), (.3, .45, .64), (.8, .66, .34), (.45, .55, .46), (.2, .22, .27)])]
LEAF = mat('leaf', (.28, .42, .16)); POT = mat('pot', (.62, .34, .22))
if STONE:
    t = WALL.node_tree; n = t.nodes.new('ShaderNodeTexBrick'); g = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0); t.links.new(g.outputs['Object'], mp.inputs['Vector']); t.links.new(mp.outputs['Vector'], n.inputs['Vector'])
    n.inputs['Scale'].default_value = 1; n.inputs['Brick Width'].default_value = .6; n.inputs['Row Height'].default_value = .2667; n.inputs['Mortar Size'].default_value = .008; n.inputs['Mortar Smooth'].default_value = .4; n.inputs['Bias'].default_value = 0
    n.inputs['Color1'].default_value = (.9, .83, .7, 1); n.inputs['Color2'].default_value = (.7, .62, .49, 1); n.inputs['Mortar'].default_value = (.5, .44, .35, 1)
    ns = t.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 14; ns.inputs['Detail'].default_value = 8; t.links.new(mp.outputs['Vector'], ns.inputs['Vector']); ad = t.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = -.6; t.links.new(n.outputs['Fac'], ad.inputs[0]); sc = t.nodes.new('ShaderNodeMath'); sc.operation = 'MULTIPLY'; sc.inputs[1].default_value = .8; t.links.new(ns.outputs['Fac'], sc.inputs[0]); t.links.new(sc.outputs[0], ad.inputs[2])
    bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Distance'].default_value = .03; bp.inputs['Strength'].default_value = .9; t.links.new(ad.outputs[0], bp.inputs['Height']); b = t.nodes['Principled BSDF']; t.links.new(bp.outputs['Normal'], b.inputs['Normal']); t.links.new(n.outputs['Color'], b.inputs['Base Color'])
PANES = []
MESH = {}   # כל התיבות מאותו חומר הופכות לעצם אחד
def box(x0, x1, y0, y1, d0, d1, m, key=None):   # x,y במשבצות של הציור (y יורד), d עומק במטרים פנימה
    d0 = -.008 if d0 == 0 else d0   # שתי דפנות באותו מישור מצטיירות שחורות
    a, b, c, d = x0 / 64, x1 / 64, -y1 / 80, -y0 / 80; L = MESH.setdefault((m.name, key), ([], [])); k = len(L[0])
    L[0].extend([(a, d0, c), (b, d0, c), (b, d1, c), (a, d1, c), (a, d0, d), (b, d0, d), (b, d1, d), (a, d1, d)]); L[1].extend([tuple(k + i for i in f) for f in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]])
def cyl(x, y, r, d0, d1, m, axis='y', h=0, n=20):
    L = MESH.setdefault((m.name, None), ([], [])); k = len(L[0]); X, Z = x / 64, -y / 80
    for i in range(n):
        a = 2 * math.pi * i / n; c, s = math.cos(a) * r, math.sin(a) * r
        L[0].extend([(X + c, d0, Z + s), (X + c, d1, Z + s)] if axis == 'y' else [(X + c, d0 + s, Z), (X + c, d0 + s, Z - h)])
    for i in range(n): j = (i + 1) % n; L[1].append((k + 2 * i, k + 2 * j, k + 2 * j + 1, k + 2 * i + 1))
    L[1].append(tuple(k + 2 * i for i in range(n))); L[1].append(tuple(k + 2 * i + 1 for i in reversed(range(n))))
HOLES = []
def room(x0, x1, y0, y1, d): # חדר חשוך מאחורי חלון, ולפעמים וילון
    for a in [(x0 - 20, x1 + 20, y0 - 20, y1 + 30, d + 1.6, d + 1.7), (x0 - 24, x0 - 20, y0 - 20, y1 + 30, d, d + 1.7), (x1 + 20, x1 + 24, y0 - 20, y1 + 30, d, d + 1.7), (x0 - 24, x1 + 24, y0 - 24, y0 - 20, d, d + 1.7), (x0 - 24, x1 + 24, y1 + 30, y1 + 34, d, d + 1.7)]: box(*a, ROOM)
    r = R.random()
    if r < .55:
        m = pick(CURT); w = x1 - x0; n = int(w / 3.2)
        for i in range(n):
            f = i / n
            if r < .22 or f < .28 or f > .74: box(x0 + i * 3.2, x0 + i * 3.2 + 3.4, y0 - 6, y1 + 6, d + .12 + .03 * math.sin(i * 1.7), d + .14 + .03 * math.sin(i * 1.7), m)
def pane(x0, x1, y0, y1, d): box(x0, x1, y0, y1, d, d + .004, GL, 'pane')
def slats(x0, x1, y0, y1, d, m, flat=False):
    y = y0
    while y < y1 - 1: box(x0, x1, y, min(y1, y + 3.5), d, d + .03, m); box(x0, x1, y + 3.3, min(y1, y + 4.6), d + .012, d + .035, m); y += 4.5
def frame(x0, x1, y0, y1, d, n=2, t=3.2):
    box(x0, x1, y0, y0 + t * 1.25, d - .03, d + .04, FRAME); box(x0, x1, y1 - t * 1.25, y1, d - .03, d + .04, FRAME); w = (x1 - x0) / n
    for i in range(n + 1): X = x0 + i * w; box(max(x0, X - t / 2 - (i == n) * t / 2), min(x1, X + t / 2 + (i == 0) * t / 2), y0 + .3, y1 - .3, d - .034, d + .036, FRAME)
    for i in range(n): box(x0 + i * w + t * .8, x0 + i * w + t * 1.6, y0, y1, d - .01 + .025 * (i % 2), d + .03, GREY)
def win(x, y, w, h, sh=None):
    sh = R.random() if sh is None else sh; HOLES.append((x, x + w, y, y + h)); room(x, x + w, y, y + h, .17); frame(x, x + w, y, y + h, .15, 3 if w > 120 and R.random() < .35 else 2); pane(x, x + w, y, y + h, .16)
    k = 0 if sh < .3 else rr(.2, .5) if sh < .55 else rr(.6, .85) if sh < .8 else 1; box(x, x + w, y, y + 7, .03, .12, FRAME)
    if k: slats(x + 2, x + w - 2, y + 7, y + 7 + (h - 9) * k, .07, pick(SL))
    box(x - 7, x + w + 7, y + h, y + h + 6, -.09, .2, CONC)
    if R.random() < .18: [box(x + i * 7, x + i * 7 + 1.3, y - 1, y + h + 1, -.03, -.01, FRAME) for i in range(int(w / 7) + 1)]; [box(x, x + w, y + h * q, y + h * q + 1.6, -.03, -.012, FRAME) for q in (.02, .5, .97)]
def ac(x, y):
    box(x, x + 54, y, y + 46, -.36, -.06, FRAME); cyl(x + 20, y + 23, .25, -.365, -.3, DARK); [cyl(x + 20, y + 23, q, -.372, -.366, GREY) for q in ()]
    for i in range(9): box(x + 5, x + 35, y + 6 + i * 4, y + 7.2 + i * 4, -.378, -.366, GREY)
    box(x + 42, x + 50, y + 8, y + 14, -.37, -.36, GREY); box(x + 4, x + 7, y + 46, y + 50, -.34, 0, METAL); box(x + 46, x + 49, y + 46, y + 50, -.34, 0, METAL); cyl(x + 50, y + 40, .022, -.04, -.04, FRAME, 'z', rr(.5, 1.4))
def wash(x, y, d, n):
    box(x - 4, x + n * 11 + 4, y, y + .8, d, d + .01, GREY)
    for i in range(n): box(x + i * 11, x + i * 11 + rr(7, 10), y, y + rr(22, 48), d, d + .012, pick(CLO))
def plant(x, y, d):
    box(x, x + 14, y - 16, y, d, d + .22, POT)
    for _ in range(46): a, b = x + 7 + R.gauss(0, 7), y - 30 + R.gauss(0, 11); box(a, a + rr(3, 6), b, b + rr(2, 6), d + rr(-.1, .3), d + rr(.3, .32), LEAF)
def closed(x, y):
    HOLES.append((x + 10, x + 246, y + 44, y + 156)); k = pick([3, 4, 4]); w = 236 / k; room(x + 10, x + 246, y + 44, y + 156, .2); box(x + 10, x + 246, y + 38, y + 46, -.02, .2, CONC)
    for i in range(k):
        X = x + 10 + i * w; r = R.random(); d = .05 + .04 * (i % 2); frame(X, X + w, y + 46, y + 156, d, 1)
        if r < .55: slats(X + 3, X + w - 3, y + 50, y + 152, d, pick(SL))
        else: pane(X + 3, X + w - 3, y + 50, y + 152, d); r < .7 and slats(X + 3, X + w - 3, y + 50, y + 50 + rr(25, 70), d + .03, pick(SL))
    box(x + 4, x + 252, y + 156, y + 220, -.07, .1, WALL); box(x + 2, x + 254, y + 153, y + 158, -.1, .12, CONC); box(x + 2, x + 254, y + 217, y + 222, -.09, .1, CONC)
def openb(x, y, rail):
    D = 1.25; HOLES.append((x + 6, x + 250, y + 22, y + 216)); box(x + 2, x + 6, y + 18, y + 220, 0, D, WALL); box(x + 250, x + 254, y + 18, y + 220, 0, D, WALL); box(x + 2, x + 254, y + 16, y + 22, 0, D + .2, CONC); box(x + 2, x + 254, y + 212, y + 222, -.06, D, CONC)
    box(x + 2, x + 40, y + 18, y + 216, D, D + .15, WALL); box(x + 176, x + 254, y + 18, y + 216, D, D + .15, WALL); box(x + 40, x + 176, y + 18, y + 52, D, D + .15, WALL); room(x + 40, x + 176, y + 52, y + 212, D + .1); frame(x + 40, x + 176, y + 52, y + 212, D + .08, 2, 4); pane(x + 40, x + 176, y + 52, y + 212, D + .09)
    if R.random() < .45: slats(x + 43, x + 173, y + 54, y + 54 + rr(30, 110), D + .03, pick(SL))
    if R.random() < .45: wash(x + 180, y + 78, .5, 5)
    if R.random() < .5: plant(x + pick([14, 30, 205]), y + 212, .3)
    if R.random() < .35: box(x + 186, x + 236, y + 60, y + 100, D - .28, D, FRAME)
    if rail == 'glass': box(x + 6, x + 250, y + 144, y + 214, -.03, -.015, RAILG, 'rail'); box(x + 2, x + 254, y + 138, y + 143, -.05, .01, GREY); [box(x + q, x + q + 2, y + 142, y + 216, -.02, .02, GREY) for q in (4, 86, 168, 250)]
    elif rail == 'bars': [box(x + 4 + i * 8, x + 5.5 + i * 8, y + 142, y + 216, -.03, 0, METAL) for i in range(32)]; box(x + 2, x + 254, y + 138, y + 143, -.05, .02, METAL)
    else: box(x + 2, x + 254, y + 142, y + 218, -.06, .08, WALL); box(x, x + 256, y + 138, y + 143, -.09, .11, CONC)
def small(x, y): win(x + 34, y + 62, 56, 62); ac(x + 142, y + rr(80, 116)) if R.random() < .75 else win(x + 150, y + 62, 56, 62)
def wide(x, y): win(x + 54, y + 56, 148, 104)
def blank(x, y): R.random() < .35 and ac(x + 100, y + 96)
# קומת הקרקע: שורה של עמודים וחניה, חנויות, כניסה וחלונות עם סורגים, וקיר אבן
SHOPC = [(.70, .15, .17), (.12, .31, .63), (.17, .54, .31), (.13, .14, .17), (.88, .63, .11), (.48, .25, .55), (.90, .46, .18), (.94, .93, .9)]; LAMP = mat('lamp', (1, .9, .72)); LAMP.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, .86, .62, 1); LAMP.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 3.2; TILE = mat('tile', (.72, .7, .66)); WOOD = mat('wood', (.55, .38, .24))
def shop(i, x, y):
    col = mat('shop%d' % i, SHOPC[i]); HOLES.append((x + 8, x + 248, y + 76, y + 256)); D = 2.6; box(x + 4, x + 8, y + 70, y + 260, 0, D, TILE); box(x + 248, x + 252, y + 70, y + 260, 0, D, TILE); box(x, x + 256, y + 70, y + 76, .0, D, TILE); box(x, x + 256, y + 256, y + 262, .0, D, TILE); box(x, x + 256, y + 70, y + 260, D, D + .1, mat('back', (.86, .83, .77)))
    for q in range(5): box(x + 24 + q * 44, x + 54 + q * 44, y + 77, y + 79, .5, 1.6, LAMP)
    if i == 5: slats(x + 10, x + 246, y + 78, y + 254, .04, SL[3]); box(x + 110, x + 140, y + 246, y + 250, .0, .04, METAL)
    else:
        for lv in range(3):
            yy = y + 142 + lv * 36; box(x + 20, x + 152, yy, yy + 2.5, .55, 1.0, WOOD); X = x + 22
            while X < x + 148: w = rr(5, 13); box(X, X + w, yy - rr(12, 27), yy, .6, .6 + rr(.1, .3), mat('pr%d' % R.randrange(12), [(.8, .3, .2), (.92, .85, .7), (.35, .5, .7), (.9, .7, .25), (.4, .6, .35), (.93, .93, .93), (.6, .2, .4), (.2, .25, .35), (.95, .5, .3), (.5, .7, .75), (.75, .65, .5), (.3, .3, .3)][R.randrange(12)])); X += w + rr(1, 4)
        box(x + 176, x + 240, y + 190, y + 250, 1.5, 2.1, WOOD); box(x + 176, x + 240, y + 186, y + 190, 1.45, 2.15, TILE)
        frame(x + 10, x + 162, y + 78, y + 254, .08, 2, 4); pane(x + 10, x + 162, y + 78, y + 254, .09); frame(x + 166, x + 246, y + 78, y + 254, .3, 2, 4); pane(x + 166, x + 246, y + 78, y + 254, .31); box(x + 203, x + 205, y + 160, y + 200, .2, .24, GREY); box(x + 209, x + 211, y + 160, y + 200, .2, .24, GREY)
        if i % 2 == 0: [box(x + 14 + q * 30, x + 40 + q * 30, y + 226, y + 244, -.5, -.05, pick([WOOD, GREY, LEAF])) for q in range(4) if i in (0, 2)]
    box(x + 5, x + 251, y + 22, y + 72, -.2, 0, col); box(x + 3, x + 253, y + 19, y + 22, -.24, 0, METAL); box(x + 3, x + 253, y + 72, y + 75, -.24, 0, METAL)
    if i % 2:
        for q in range(12):
            L = MESH.setdefault((('frame' if q % 2 else col.name), None), ([], [])); k = len(L[0]); a, b = (x + 6 + q * 20.4) / 64, (x + 26.4 + q * 20.4) / 64; L[0].extend([(a, -.02, -(y + 76) / 80), (b, -.02, -(y + 76) / 80), (b, -.95, -(y + 106) / 80), (a, -.95, -(y + 106) / 80), (a, -.95, -(y + 120) / 80), (b, -.95, -(y + 120) / 80)]); L[1].extend([(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 5, k + 4)])
CARS = []
def car(x, y, d, c):   # הרכבים החונים מתחת לבניין הם אותם דגמים של הרחוב
    import json, struct
    b = open(f'{OUT}/cars.bin', 'rb').read(); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n]); q = H[pick(list(H)[:2])]; v = np.frombuffer(b, '<i2', q[1] * 8, 4 + n + q[0]).reshape(-1, 8).astype(float)
    me = bpy.data.meshes.new('car'); P = v[:, :3] / 8000; me.from_pydata([(p[2], p[0], p[1]) for p in P], [], [(i, i + 1, i + 2) for i in range(0, len(P), 3)]); u = me.uv_layers.new(); u.data.foreach_set('uv', np.stack([v[:, 6] / 32767, v[:, 7] / 32767], 1).ravel())
    m = bpy.data.materials.new('car'); m.use_nodes = True; t = m.node_tree; im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.abspath(f'{TMP}/cars.png')); mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[7].default_value = (*c, 1); gt = t.nodes.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .9; im.image.alpha_mode = 'CHANNEL_PACKED'; t.links.new(im.outputs[1], gt.inputs[0]); t.links.new(gt.outputs[0], mx.inputs[0]); t.links.new(im.outputs[0], mx.inputs[6]); t.links.new(mx.outputs[2], t.nodes['Principled BSDF'].inputs['Base Color']); m['kind'] = 'solid'; MAT['car%d' % len(CARS)] = m; me.materials.append(m)
    o = bpy.data.objects.new('car', me); o.location = ((x + 128) / 64, d + .9, -y / 80); COL.objects.link(o); CARS.append(o)
def ground():
    for i in range(8): x = i * 256; shop(i, x, 256)
    HOLES.append((0, 2048, 26, 256)); box(0, 2048, 20, 26, 0, 7, CONC); box(0, 2048, 252, 260, 0, 7, TILE); box(0, 2048, 0, 260, 7, 7.2, WALL); cars = [(.5, .52, .54), (.8, .8, .8), (.3, .03, .03), (.04, .09, .2)]
    for x in range(0, 2048, 256):
        if x % 1024 == 512: box(x + 20, x + 236, 26, 256, 1.2, 6, WALL); box(x + 72, x + 184, 84, 252, 1.05, 1.22, FRAME); box(x + 80, x + 126, 92, 250, 1.0, 1.1, GL, 'pane'); box(x + 130, x + 176, 92, 250, 1.0, 1.1, GL, 'pane'); box(x + 78, x + 178, 90, 252, 1.04, 1.06, ROOM); box(x + 196, x + 226, 130, 190, 1.1, 1.2, GREY); box(x + 100, x + 156, 30, 34, 1, 1.15, LAMP)
        elif x % 1024 != 256 or R.random() < .5: car(x, 254, 1.6 + rr(0, 1), cars[R.randrange(4)])
        box(x - 12, x + 12, 20, 256, .05, .45, WALL)
    for i in range(8):
        x, y = i * 256, 512
        if i % 4 == 1:
            HOLES.append((x + 70, x + 190, y + 50, y + 256)); box(x + 66, x + 70, y + 46, y + 258, 0, .9, TILE); box(x + 190, x + 194, y + 46, y + 258, 0, .9, TILE); box(x + 66, x + 194, y + 44, y + 50, 0, .9, TILE); box(x + 66, x + 194, y + 250, y + 258, -.3, .9, TILE); frame(x + 70, x + 190, y + 50, y + 250, .85, 2, 5); pane(x + 70, x + 190, y + 50, y + 250, .86); room(x + 70, x + 190, y + 50, y + 250, .9); box(x + 40, x + 220, y + 34, y + 44, -.9, .05, CONC); box(x + 204, x + 234, y + 120, y + 180, -.05, .02, GREY); plant(x + 30, y + 254, -.3)
        else: win(x + 56, y + 60, 140, 96, rr(.1, .7)); [box(x + 54 + q * 9.1, x + 55.6 + q * 9.1, y + 56, y + 160, -.08, -.06, METAL) for q in range(17)]; [box(x + 52, x + 202, y + q, y + q + 2, -.085, -.06, METAL) for q in (58, 106, 156)]
        if i % 4 == 2: ac(x + 206, y + 40)
    yy = 768
    while yy < 1023:   # אבן מסותתת
        X = 0
        while X < 2048: w = min(2048 - X, rr(34, 76)); w = w if 2048 - X - w > 20 else 2048 - X; c = R.randrange(4); box(X + .8, X + w - .8, yy + 1, yy + 20.3, -rr(.03, .07), .1, mat('st%d' % c, [(.86, .8, .7), (.8, .73, .62), (.9, .85, .76), (.76, .7, .6)][c])); X += w
        yy += 21.333
if GR: ground()
T = {'ground': None, 'old': [closed, wide, small, wide], 'mid': [lambda x, y: openb(x, y, 'wall'), wide, small, lambda x, y: openb(x, y, 'bars') if R.random() < .5 else closed(x, y)], 'tower': [lambda x, y: openb(x, y, 'glass'), wide, wide, small], 'plain': [wide, small, wide, blank]}[STYLE]
for r in range(0 if GR else 4):
    for c in range(4): T[c](c * 256, r * 256)
    box(0, 1024, r * 256 + 251, r * 256 + 255, -.012, .05, CONC)
if STYLE == 'old': cyl(2 * 256 + 122, 0, .055, -.08, -.08, FRAME, 'z', 12.8); [box(2 * 256 + 117, 2 * 256 + 127, q, q + 4, -.1, 0, GREY) for q in range(60, 1024, 128)]
# הקיר: כל השטח שאינו חור
xs = sorted({0, PW, *[h[0] for h in HOLES], *[h[1] for h in HOLES]}); ys = sorted({0, 1024, *[h[2] for h in HOLES], *[h[3] for h in HOLES]})
for b, d in zip(ys, ys[1:]):
    run = None
    for a, c in zip(xs, xs[1:]):
        mx, my = (a + c) / 2, (b + d) / 2; solid = not any(h[0] < mx < h[1] and h[2] < my < h[3] for h in HOLES)
        if solid: run = (run[0], c) if run else (a, c)
        if run and (not solid or c == PW): box(run[0], run[1], b, d, 1e-6, .22, WALL); run = None
OB = []
for (name, key), (V, F) in MESH.items():
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.materials.append(MAT[name]); o = bpy.data.objects.new(name + (key or ''), me); COL.objects.link(o); OB.append((o, key))
for dx in (-1, 0, 1):
    for dz in (-1, 0, 1):
        if dx or dz: e = bpy.data.objects.new('i', None); e.instance_type = 'COLLECTION'; e.instance_collection = COL; e.location = (dx * PW / 64, 0, dz * 12.8); SC.collection.objects.link(e)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = PW / 64; cam.location = (PW / 128, -20, -6.4); cam.rotation_euler = (math.pi / 2, 0, 0); SC.collection.objects.link(cam); SC.camera = cam
W = bpy.data.worlds.new('w'); SC.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (.92, .96, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .55
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 2.6; sun.data.angle = .22; sun.data.color = (1, .97, .92); sun.rotation_euler = (math.radians(38), math.radians(-14), 0); SC.collection.objects.link(sun)
SC.render.engine = 'CYCLES'; C = SC.cycles; C.samples = 28; C.use_denoising = True; C.max_bounces = 5; SC.render.resolution_x = 2560 if GR else 1920; SC.render.resolution_y = 1024 if GR else 1536; SC.view_settings.view_transform = 'Standard'
def shot(p): SC.render.filepath = p; bpy.ops.render.render(write_still=True)
for o, k in OB: o.hide_render = k == 'pane'
id_ = 'wall-' + STYLE + ('-stone' if STONE else ''); shot(f'{TMP}/{id_}.png')
# מפת הברק: ירוק = חספוס, כחול = כמה זה מראה
for o, k in OB: o.hide_render = False
for m in MAT.values():
    t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); k = m['kind']; e.inputs[0].default_value = (0, .07, .36, 1) if k == 'glass' else (0, .78, 0, 1) if k == 'slat' else (0, .9, 0, 1); t.links.new(e.outputs[0], o.inputs[0])
sun.hide_render = True; W.node_tree.nodes['Background'].inputs[1].default_value = 0; C.samples = 6; C.use_denoising = False; SC.view_settings.view_transform = 'Raw'; shot(f'{TMP}/{id_}-g.png')
Image.open(f'{TMP}/{id_}-g.png').convert('RGB').resize((1024, 512) if GR else (512, 512), Image.LANCZOS).save(f'{OUT}/{id_}-g.webp', quality=70, method=6)
a = np.asarray(Image.open(f'{TMP}/{id_}.png').convert('RGB'), float) / 255; rng = np.random.default_rng(3); h, w, _ = a.shape
# לכלוך וגשם: פסים אנכיים עדינים וגוונים לא אחידים
def nz(cx, cy): g = np.tile(rng.random((cy, cx)), (3, 3)); im = Image.fromarray((g * 255).astype('uint8')).resize((3 * w, 3 * h), Image.BICUBIC); return np.asarray(im, float)[h:2 * h, w:2 * w] / 255 - .5
v = 1 + nz(7, 5) * .09 + nz(170, 4) * .07 * (nz(9, 6) > 0) + nz(320, 256) * .05
gl = np.asarray(Image.open(f'{TMP}/{id_}-g.png').convert('RGB'), float)[..., 2:] / 92; a = a * (1 - (1 - v[..., None]) * (1 - np.clip(gl, 0, 1)))
q = np.percentile(a.mean(2), 80); a = a * (.95 if not STONE else .86) / q
a = a * (1 - gl.clip(0, 1) * .1) + gl.clip(0, 1) * np.array([.10, .135, .17]) * (1 + 1.3 * nz(11, 9) + 1.6 * nz(30, 5))[..., None]   # השמיים על הזכוכית
im = Image.fromarray((a.clip(0, 1) * 255).astype('uint8'))
if GR:   # שמות כלליים על השלטים, לא של עסק אמיתי
    from PIL import ImageDraw, ImageFont
    im = im.transpose(Image.FLIP_LEFT_RIGHT); d = ImageDraw.Draw(im); k = w / 2048; ky = h / 1024
    for i, t in enumerate(['פיצה', 'מכבסה', 'ירקות ופירות', 'מספרה', 'מאפייה', 'כלי בית', 'פלאפל', 'אופטיקה']): d.text(((2048 - i * 256 - 128) * k, (256 + 47) * ky), t, font=ImageFont.truetype(f'{TMP}/rubik.ttf', int(33 * k)), fill=(30, 60, 120) if i == 7 else (30, 32, 38) if i == 4 else (250, 249, 244), anchor='mm')
    im = im.transpose(Image.FLIP_LEFT_RIGHT)   # הבתים מציירים את המרקם מימין לשמאל, אז רק הכיתוב הפוך כאן
SZ = (2560, 1024) if GR else (1536, 1536); im.resize(SZ, Image.LANCZOS).save(f'{OUT}/{id_}.webp', quality=80, method=6); im.resize((SZ[0] // 2, SZ[1] // 2), Image.LANCZOS).save(f'{OUT}/{id_}-s.webp', quality=78, method=6)
