# האור בתוך תא הנהג: כמה אור מהחלונות מגיע לכל נקודה, עם צללים רכים בין החלקים. מחושב פעם אחת ב-Blender ונשמר כתמונה.
# python3 tools/gfx/cabin.py cabin.json app/gfx     (cabin.json: חומר -> [מיקומים, כיוונים], מיוצא מ-createCabin אחרי bake)
# צריך להריץ שוב אחרי כל שינוי בצורה של התא. אם לא הורץ, התא מוצג בלי תמונת האור
import sys, json, struct
import bpy, numpy as np
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1:3]; D = json.load(open(SRC)); EYE = np.array([-.4, 1.42, .3]); LIT = ['leather', 'soft', 'pad', 'pillar', 'lining', 'trim']; N = 1024
bpy.ops.wm.read_factory_settings(use_empty=True); SC = bpy.context.scene
m = bpy.data.materials.new('w'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.42, .41, .4, 1); m.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
def mesh(name, P, mt):
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], [(i, i + 1, i + 2) for i in range(0, len(P), 3)]); me.materials.append(mt); o = bpy.data.objects.new(name, me); SC.collection.objects.link(o); return o
def facing(P):   # פאות דקות מופנות אל הנהג, כדי שהאור יימדד בצד שרואים. הסדר של הקודקודים מוחזר אחר כך
    T = P.reshape(-1, 3, 3); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); flip = ((EYE - T.mean(1)) * n).sum(1) < 0; Q = T.copy(); Q[flip] = Q[flip][:, [0, 2, 1]]; return Q.reshape(-1, 3), flip
objs, flips, ranges, k = [], [], {}, 0; A = []
for name in LIT: P = np.array(D[name][0]).reshape(-1, 3); Q, f = facing(P); A.append(Q); flips.append(f); ranges[name] = (k, len(P)); k += len(P)
o = mesh('lit', np.concatenate(A), m)
for name in D:
    if name not in LIT: mesh(name, np.array(D[name][0]).reshape(-1, 3), m)
def quad(pts): q = [pts[i] for i in (0, 1, 2, 0, 2, 3)]; mesh('wall', np.array(q, float), m)
quad([(-1.1, 2.12, .5), (1.1, 2.12, .5), (1.1, 2.12, 1.2), (-1.1, 2.12, 1.2)]); quad([(-1.1, 2.2, 1.2), (1.1, 2.2, 1.2), (1.1, .1, 1.2), (-1.1, .1, 1.2)]); quad([(-1.3, .1, -1.5), (1.3, .1, -1.5), (1.3, .1, 1.3), (-1.3, .1, 1.3)])
quad([(-40, 0, -40), (40, 0, -40), (40, 0, 40), (-40, 0, 40)])
W = bpy.data.worlds.new('w'); SC.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[1].default_value = 1
bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5) if False else None
bpy.ops.object.mode_set(mode='OBJECT')
# פריסה: על עותק מחובר (כדי שמשטח אחד יישאר שלם), ואז העתקה לפי סדר הפאות
c = o.copy(); c.data = o.data.copy(); SC.collection.objects.link(c); o.select_set(False); c.select_set(True); bpy.context.view_layer.objects.active = c; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=.004, area_weight=0); bpy.ops.object.mode_set(mode='OBJECT')
print('faces', len(o.data.polygons), len(c.data.polygons)); cu = c.data.uv_layers.active.data
import mathutils
if len(c.data.polygons) == len(o.data.polygons): uv = np.array([cu[l].uv for p in c.data.polygons for l in p.loop_indices])
else:   # פאות מנוונות נעלמו בחיבור: מתאימים לפי מרכז הפאה
    kd = mathutils.kdtree.KDTree(len(c.data.polygons)); [kd.insert(p.center, p.index) for p in c.data.polygons]; kd.balance(); uv = np.zeros((len(o.data.polygons) * 3, 2))
    for p in o.data.polygons:
        q = c.data.polygons[kd.find(p.center)[1]]; co = [(c.data.vertices[c.data.loops[l].vertex_index].co, cu[l].uv) for l in q.loop_indices]
        for j, l in enumerate(p.loop_indices): v = o.data.vertices[o.data.loops[l].vertex_index].co; uv[l] = min(co, key=lambda a: (a[0] - v).length)[1]
# הקודקודים לא תמיד באותו סדר בתוך הפאה, לכן בודקים לפי מקום
if len(c.data.polygons) == len(o.data.polygons):
    for p, q in zip(o.data.polygons, c.data.polygons):
        co = [(c.data.vertices[c.data.loops[l].vertex_index].co, cu[l].uv) for l in q.loop_indices]
        for l in p.loop_indices: v = o.data.vertices[o.data.loops[l].vertex_index].co; uv[l] = min(co, key=lambda a: (a[0] - v).length)[1]
bpy.data.objects.remove(c); o.data.uv_layers.new(name='b'); o.data.uv_layers['b'].data.foreach_set('uv', uv.ravel()); o.data.uv_layers.active = o.data.uv_layers['b']
im = bpy.data.images.new('b', N, N, float_buffer=True); t = m.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; t.nodes.active = n
o.select_set(True); bpy.context.view_layer.objects.active = o; SC.render.engine = 'CYCLES'; SC.cycles.samples = 400; SC.cycles.max_bounces = 6; b = SC.render.bake; b.use_pass_color = False; b.use_pass_direct = b.use_pass_indirect = True; b.margin = 6
bpy.ops.object.bake(type='DIFFUSE'); a = np.array(im.pixels[:]).reshape(N, N, 4)[::-1, :, :3].mean(2); ok = a > 0; print('light', np.percentile(a[ok], [5, 25, 50, 75, 95]))
a = (a / np.percentile(a[ok], 90)).clip(0, 1.05) / 1.05; a = .16 + .84 * a ** .8   # אף פעם לא שחור לגמרי
Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.8)).convert('RGB').save(OUT + '/cabin.webp', quality=84, method=6)
B, H, off = b'', {}, 0; uv[:, 1] = uv[:, 1]
for name, f in zip(LIT, flips):
    s, c_ = ranges[name]; u = uv[s:s + c_].reshape(-1, 3, 2).copy(); u[f] = u[f][:, [0, 2, 1]]; d = (u.reshape(-1, 2).clip(0, 1) * 65535).round().astype('<u2').tobytes(); H[name] = [off, c_]; B += d; off += len(d)
j = json.dumps(H).encode(); j += b' ' * (-len(j) % 4); open(OUT + '/cabin.bin', 'wb').write(struct.pack('<I', len(j)) + j + B)
