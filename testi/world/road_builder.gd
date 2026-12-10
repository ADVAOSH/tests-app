class_name RoadBuilder
extends RefCounted
## Builds all static road visuals for a RoadMap into ONE mesh / ONE vertex-colour material:
## ground, asphalt, raised sidewalk slabs with kerbs, painted kerbs, roundabout islands, markings.

const ASPHALT := Color(0.227, 0.239, 0.271)
const KERB := Color(0.62, 0.62, 0.61)
const WALK := Color(0.74, 0.72, 0.68)
const WALK2 := Color(0.76, 0.73, 0.67)
const PLOT := Color(0.70, 0.64, 0.52)
const GROUND := Color(0.66, 0.65, 0.50)
const GRASS := Color(0.36, 0.56, 0.27)
const GRASS2 := Color(0.44, 0.63, 0.30)
const H := 0.15
const KW := 0.28
const ARC_N := 6

var v := PackedVector3Array()
var nrm := PackedVector3Array()
var col := PackedColorArray()

static func build(map: RoadMap) -> Node3D:
	var geom: Dictionary = map.get_meta(&"geom", {})
	if geom.is_empty():
		geom = WorldGen.generate(map.seed_value, map.preset).get_meta(&"geom", {})
	var b := RoadBuilder.new()
	return b._build(geom)

static func material() -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.roughness = 1.0
	mat.metallic_specular = 0.0
	return mat

func _build(geom: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = "Roads"
	var bounds: Rect2 = geom.bounds
	var big := bounds.grow(1200.0)
	_flat(big, -0.04, GROUND)
	_flat(bounds.grow(-1.0), 0.0, ASPHALT)
	var slabs: Array = geom.slabs
	for s: Dictionary in slabs: _slab(s)
	var kerbs: Array = geom.kerbs
	for k: Dictionary in kerbs: _kerb_paint(k)
	var islands: Array = geom.islands
	for isl: Dictionary in islands: _island(isl.c, isl.r)
	var mv: PackedVector3Array = geom.mv
	var mc: PackedColorArray = geom.mc
	for i in range(0, mv.size(), 3):
		_tri(mv[i], mv[i + 1], mv[i + 2], Vector3.UP, mc[i])
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = nrm
	arr[Mesh.ARRAY_COLOR] = col
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	mesh.surface_set_material(0, material())
	var mi := MeshInstance3D.new()
	mi.name = "RoadMesh"
	mi.mesh = mesh
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(mi)
	root.set_meta(&"triangles", v.size() / 3)
	return root

# -- primitives (winding fixed automatically from the wanted normal)

func _tri(a: Vector3, b: Vector3, c: Vector3, n: Vector3, color: Color) -> void:
	if (b - a).cross(c - a).dot(n) > 0.0:
		var t := b
		b = c
		c = t
	v.append(a); v.append(b); v.append(c)
	nrm.append(n); nrm.append(n); nrm.append(n)
	col.append(color); col.append(color); col.append(color)

func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3, color: Color) -> void:
	_tri(a, b, c, n, color)
	_tri(a, c, d, n, color)

func _flat(r: Rect2, y: float, color: Color) -> void:
	_quad(Vector3(r.position.x, y, r.position.y), Vector3(r.end.x, y, r.position.y), Vector3(r.end.x, y, r.end.y), Vector3(r.position.x, y, r.end.y), Vector3.UP, color)

# -- slabs

## Outline of a cell inset by t. Every corner yields ARC_N + 1 points.
func _loop(rect: Rect2, corners: Array, t: float) -> PackedVector2Array:
	var r := rect.grow(-t)
	var ks: Array[Vector2] = [r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)]
	var e_in: Array[Vector2] = [Vector2(0, -1), Vector2(1, 0), Vector2(0, 1), Vector2(-1, 0)]
	var out := PackedVector2Array()
	for k in 4:
		var kp := ks[k]
		var ein := e_in[k]
		var eout := e_in[(k + 1) % 4]
		var cs: Dictionary = corners[k]
		var type: int = cs.t
		if type == 1:
			var rho := maxf(float(cs.r) - t, 0.0)
			var ctr := kp - ein * rho + eout * rho
			for q in ARC_N + 1:
				var th := PI * 0.5 * q / ARC_N
				out.append(ctr + (ein * sin(th) - eout * cos(th)) * rho)
		elif type == 2:
			var c: Vector2 = cs.c
			var rb: float = float(cs.r) + t
			var vv := kp - c
			var di := vv.dot(ein)
			var dq := vv.dot(eout)
			var disc_i := di * di - vv.length_squared() + rb * rb
			var disc_o := dq * dq - vv.length_squared() + rb * rb
			if disc_i <= 0.0 or disc_o <= 0.0:
				for q in ARC_N + 1: out.append(kp)
				continue
			var p0 := kp - ein * maxf(di + sqrt(disc_i), 0.0)
			var p1 := kp + eout * maxf(-dq + sqrt(disc_o), 0.0)
			var a0 := (p0 - c).angle()
			var a1 := (p1 - c).angle()
			for q in ARC_N + 1:
				var ang := lerp_angle(a0, a1, float(q) / ARC_N)
				out.append(c + Vector2(cos(ang), sin(ang)) * rb)
		else:
			for q in ARC_N + 1: out.append(kp)
	return out

func _ring(a: PackedVector2Array, ya: float, b: PackedVector2Array, yb: float, n: Vector3, color: Color, radial_normal: bool = false) -> void:
	var cnt := a.size()
	for k in cnt:
		var k2 := (k + 1) % cnt
		var a0 := Vector3(a[k].x, ya, a[k].y)
		var a1 := Vector3(a[k2].x, ya, a[k2].y)
		var b0 := Vector3(b[k].x, yb, b[k].y)
		var b1 := Vector3(b[k2].x, yb, b[k2].y)
		var nn := n
		if radial_normal:
			var e := a1 - a0
			if e.length_squared() < 0.00001: continue
			nn = Vector3(-e.z, 0, e.x).normalized()
			# make it point away from the slab (rect centre side given in n)
			if nn.dot(a0 - n) < 0.0: nn = -nn
		if a0.distance_squared_to(a1) > 0.00001: _tri(a0, a1, b1, nn, color)
		if b0.distance_squared_to(b1) > 0.00001: _tri(a0, b1, b0, nn, color)

func _slab(s: Dictionary) -> void:
	var rect: Rect2 = s.rect
	var corners: Array = s.corners
	var l0 := _loop(rect, corners, 0.0)
	var l1 := _loop(rect, corners, KW)
	var l2 := _loop(rect, corners, WorldGen.SIDEWALK)
	var ctr2 := rect.get_center()
	var ctr := Vector3(ctr2.x, 0, ctr2.y)
	_ring(l0, H, l0, 0.0, ctr, KERB * 0.86, true)          # kerb face
	_ring(l0, H, l1, H, Vector3.UP, KERB)                    # kerb top
	_ring(l1, H, l2, H, Vector3.UP, WALK)                    # sidewalk
	var inner := rect.grow(-WorldGen.SIDEWALK)
	if inner.size.x <= 0.5 or inner.size.y <= 0.5: return
	var c := Vector3(ctr2.x, H, ctr2.y)
	for k in l2.size():
		var k2 := (k + 1) % l2.size()
		if l2[k].distance_squared_to(l2[k2]) < 0.00001: continue
		_tri(Vector3(l2[k].x, H, l2[k].y), Vector3(l2[k2].x, H, l2[k2].y), c, Vector3.UP, PLOT)

# -- painted kerbs (red-white / blue-white), 1 m stripes laid over the grey kerb

func _kerb_paint(k: Dictionary) -> void:
	var a: Vector3 = k.a
	var b: Vector3 = k.b
	var n: Vector3 = k.n
	var c1: Color = k.c1
	var c2: Color = k.c2
	var len := a.distance_to(b)
	var cnt := maxi(1, roundi(len))
	var d := (b - a) / cnt
	var up := Vector3(0, H + 0.004, 0)
	for i in cnt:
		var p := a + d * i + n * 0.012
		var q := p + d
		var color := c1 if i % 2 == 0 else c2
		_quad(p + up, q + up, q + up - n * (KW + 0.012), p + up - n * (KW + 0.012), Vector3.UP, color)
		_quad(p, q, q + up, p + up, n, color * 0.9)

# -- roundabout island

func _island(c: Vector3, r: float) -> void:
	var n := 32
	for k in n:
		var a0 := TAU * k / n
		var a1 := TAU * (k + 1) / n
		var d0 := Vector3(cos(a0), 0, sin(a0))
		var d1 := Vector3(cos(a1), 0, sin(a1))
		var kc := WorldGen.RED if k % 2 == 0 else WorldGen.KWHITE
		var up := Vector3(0, H + 0.03, 0)
		_quad(c + d0 * r, c + d1 * r, c + d1 * r + up, c + d0 * r + up, (d0 + d1).normalized(), kc * 0.9)
		_quad(c + d0 * r + up, c + d1 * r + up, c + d1 * (r - 0.4) + up, c + d0 * (r - 0.4) + up, Vector3.UP, kc)
		# paved collar then planted mound
		_quad(c + d0 * (r - 0.4) + up, c + d1 * (r - 0.4) + up, c + d1 * (r - 1.3) + up, c + d0 * (r - 1.3) + up, Vector3.UP, WALK2)
		var m0 := c + d0 * (r - 1.3) + up
		var m1 := c + d1 * (r - 1.3) + up
		var h0 := c + d0 * (r * 0.4) + Vector3(0, 0.75, 0)
		var h1 := c + d1 * (r * 0.4) + Vector3(0, 0.75, 0)
		var gc := GRASS if k % 2 == 0 else GRASS2
		var nn := ((d0 + d1).normalized() * 0.25 + Vector3.UP).normalized()
		_quad(m0, m1, h1, h0, nn, gc)
		_tri(h0, h1, c + Vector3(0, 0.9, 0), Vector3.UP, gc.lerp(GRASS2, 0.5))
