class_name VehicleKit
## Procedural stylised low-poly vehicles + people. Every model is ONE merged ArrayMesh with
## vertex colours and the single shared material. Origin = ground centre, forward = -Z.

const GLASS := Color(0.16, 0.21, 0.29)
const TYRE := Color(0.09, 0.09, 0.10)
const HUB := Color(0.72, 0.74, 0.77)
const DARK := Color(0.14, 0.15, 0.17)
const PLATE := Color(1.0, 0.81, 0.12)
const HEAD_L := Color(1.0, 0.97, 0.82)
const TAIL_L := Color(0.85, 0.08, 0.10)
const AMBER := Color(1.0, 0.58, 0.08)
const CHROME := Color(0.80, 0.82, 0.85)
const SKIN := Color(0.87, 0.66, 0.50)
const GOLD := Color(1.0, 0.78, 0.15)

const SIZES := {
	&"car": Vector2(0.88, 2.2), &"hatch": Vector2(0.86, 1.95), &"taxi": Vector2(0.88, 2.2),
	&"van": Vector2(0.98, 2.5), &"truck": Vector2(1.15, 3.6), &"bus": Vector2(1.25, 5.6),
	&"moto": Vector2(0.4, 1.05), &"scooter": Vector2(0.32, 0.6), &"pedestrian": Vector2(0.3, 0.3),
}
const CAR_COLORS: Array[Color] = [
	Color(0.86, 0.86, 0.84), Color(0.86, 0.86, 0.84), Color(0.66, 0.68, 0.71), Color(0.66, 0.68, 0.71),
	Color(0.32, 0.34, 0.38), Color(0.12, 0.13, 0.16), Color(0.72, 0.13, 0.14), Color(0.16, 0.30, 0.58),
	Color(0.55, 0.68, 0.80), Color(0.86, 0.80, 0.66), Color(0.20, 0.42, 0.36), Color(0.93, 0.55, 0.16),
]

static var _mat: StandardMaterial3D
static var _cache := {}

static func material() -> StandardMaterial3D:
	if _mat == null:
		_mat = StandardMaterial3D.new()
		_mat.vertex_color_use_as_albedo = true
		_mat.roughness = 0.55
		_mat.metallic = 0.0
		_mat.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	return _mat

static func size(kind: StringName) -> Vector2:
	return SIZES.get(kind, SIZES[&"car"])

static func random_color(rng: RandomNumberGenerator) -> Color:
	return CAR_COLORS[rng.randi() % CAR_COLORS.size()]

static func mesh(kind: StringName, color: Color = Color.WHITE) -> ArrayMesh:
	var key := String(kind) + color.to_html(false)
	if _cache.has(key): return _cache[key]
	var b := MB.new()
	match kind:
		&"hatch": _hatch(b, _soft(color))
		&"van": _van(b, _soft(color))
		&"truck": _truck(b, color)
		&"bus": _bus(b)
		&"moto": _moto(b, color)
		&"scooter": _scooter(b)
		&"taxi": _sedan(b, Color(0.88, 0.88, 0.86), true)
		_: _sedan(b, _soft(color), false)
	var m := b.commit()
	_cache[key] = m
	return m

## Pure white blows out in sunlight: keep paint slightly off-white.
static func _soft(c: Color) -> Color:
	return Color(minf(c.r, 0.87), minf(c.g, 0.87), minf(c.b, 0.86))

static func make(kind: StringName, color: Color = Color.WHITE) -> Node3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh(kind, color)
	mi.name = String(kind)
	return mi

static func pedestrian(variant: int = 0) -> Node3D:
	var key := "ped%d" % (posmod(variant, 8))
	if not _cache.has(key):
		var b := MB.new()
		_person(b, posmod(variant, 8))
		_cache[key] = b.commit()
	var mi := MeshInstance3D.new()
	mi.mesh = _cache[key]
	mi.name = "pedestrian"
	return mi

# ------------------------------------------------------------------ mesh builder
class MB:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()

	func tri(a: Vector3, b: Vector3, d: Vector3, col: Color, hint: Vector3) -> void:
		var nn := (b - a).cross(d - a)
		if nn.length_squared() < 1e-12: return
		nn = nn.normalized()
		if nn.dot(hint) < 0.0:
			var t := b; b = d; d = t
			nn = -nn
		# Godot front faces are clockwise seen from outside
		v.append(a); v.append(d); v.append(b)
		for i in 3:
			n.append(nn); c.append(col)

	func quad(a: Vector3, b: Vector3, d: Vector3, e: Vector3, col: Color, hint: Vector3) -> void:
		tri(a, b, d, col, hint)
		tri(a, d, e, col, hint)

	## Convex 8-corner solid between a bottom rect (y0) and a top rect (y1). Rect = (x0, x1, z0, z1).
	func hull(y0: float, r0: Vector4, y1: float, r1: Vector4, col: Color, top_col: Color = Color(-1, 0, 0), faces := 63) -> void:
		var p := [
			Vector3(r0.x, y0, r0.z), Vector3(r0.y, y0, r0.z), Vector3(r0.y, y0, r0.w), Vector3(r0.x, y0, r0.w),
			Vector3(r1.x, y1, r1.z), Vector3(r1.y, y1, r1.z), Vector3(r1.y, y1, r1.w), Vector3(r1.x, y1, r1.w)]
		var tc := col if top_col.r < 0.0 else top_col
		if faces & 1: quad(p[4], p[5], p[6], p[7], tc, Vector3.UP)
		if faces & 2: quad(p[0], p[1], p[2], p[3], col.darkened(0.3), Vector3.DOWN)
		if faces & 4: quad(p[0], p[1], p[5], p[4], col, Vector3.FORWARD)
		if faces & 8: quad(p[3], p[2], p[6], p[7], col, Vector3.BACK)
		if faces & 16: quad(p[0], p[3], p[7], p[4], col, Vector3.LEFT)
		if faces & 32: quad(p[1], p[2], p[6], p[5], col, Vector3.RIGHT)

	func box(center: Vector3, sz: Vector3, col: Color) -> void:
		var h := sz * 0.5
		var r := Vector4(center.x - h.x, center.x + h.x, center.z - h.z, center.z + h.z)
		hull(center.y - h.y, r, center.y + h.y, r, col)

	## Box between two points (a limb): square section `w`.
	func limb(a: Vector3, b2: Vector3, w: float, col: Color, w2: float = -1.0) -> void:
		if w2 < 0.0: w2 = w
		var d := b2 - a
		if d.length_squared() < 1e-8: return
		var f := d.normalized()
		var side := f.cross(Vector3.UP)
		if side.length_squared() < 0.01: side = f.cross(Vector3.RIGHT)
		side = side.normalized()
		var up := side.cross(f).normalized()
		var p: Array[Vector3] = []
		for k in 2:
			var o := a if k == 0 else b2
			var hw := (w if k == 0 else w2) * 0.5
			p.append(o - side * hw - up * hw); p.append(o + side * hw - up * hw)
			p.append(o + side * hw + up * hw); p.append(o - side * hw + up * hw)
		quad(p[0], p[1], p[2], p[3], col, -f)
		quad(p[4], p[5], p[6], p[7], col, f)
		quad(p[0], p[1], p[5], p[4], col, -up)
		quad(p[3], p[2], p[6], p[7], col, up)
		quad(p[0], p[3], p[7], p[4], col, -side)
		quad(p[1], p[2], p[6], p[5], col, side)

	## Wheel: cylinder along X. `out` = +1 / -1 side that gets the hub cap (0 = both).
	func wheel(center: Vector3, r: float, w: float, out: float = 0.0, seg := 10, tyre := VehicleKit.TYRE, hub := VehicleKit.HUB) -> void:
		var x0 := center.x - w * 0.5
		var x1 := center.x + w * 0.5
		for i in seg:
			var a0 := TAU * float(i) / float(seg)
			var a1 := TAU * float(i + 1) / float(seg)
			var p0 := Vector3(0, cos(a0) * r, sin(a0) * r)
			var p1 := Vector3(0, cos(a1) * r, sin(a1) * r)
			var c0 := Vector3(x0, center.y, center.z)
			var c1 := Vector3(x1, center.y, center.z)
			quad(c0 + p0, c1 + p0, c1 + p1, c0 + p1, tyre, (p0 + p1))
			tri(c0, c0 + p0, c0 + p1, tyre, Vector3.LEFT)
			tri(c1, c1 + p0, c1 + p1, tyre, Vector3.RIGHT)
			for sgn: float in [-1.0, 1.0]:
				if out != 0.0 and sgn != out: continue
				var cx := (x1 + 0.012) if sgn > 0.0 else (x0 - 0.012)
				var cc := Vector3(cx, center.y, center.z)
				tri(cc, cc + p0 * 0.58, cc + p1 * 0.58, hub, Vector3(sgn, 0, 0))

	## Low-poly ball (squashable).
	func ball(center: Vector3, rad: Vector3, col: Color, seg := 7, rings := 4) -> void:
		for j in rings:
			var t0 := PI * float(j) / float(rings)
			var t1 := PI * float(j + 1) / float(rings)
			for i in seg:
				var a0 := TAU * float(i) / float(seg)
				var a1 := TAU * float(i + 1) / float(seg)
				var p00 := Vector3(sin(t0) * cos(a0), cos(t0), sin(t0) * sin(a0))
				var p01 := Vector3(sin(t0) * cos(a1), cos(t0), sin(t0) * sin(a1))
				var p10 := Vector3(sin(t1) * cos(a0), cos(t1), sin(t1) * sin(a0))
				var p11 := Vector3(sin(t1) * cos(a1), cos(t1), sin(t1) * sin(a1))
				var hint := p00 + p01 + p10 + p11
				if j > 0: tri(center + p00 * rad, center + p01 * rad, center + p11 * rad, col, hint)
				if j < rings - 1: tri(center + p00 * rad, center + p11 * rad, center + p10 * rad, col, hint)

	func commit() -> ArrayMesh:
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = v
		arr[Mesh.ARRAY_NORMAL] = n
		arr[Mesh.ARRAY_COLOR] = c
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		m.surface_set_material(0, VehicleKit.material())
		return m

# ------------------------------------------------------------------ shared car parts
static func _wheels4(b: MB, hw: float, zf: float, zr: float, r: float, w: float = 0.22) -> void:
	for sx: float in [-1.0, 1.0]:
		b.wheel(Vector3(sx * (hw - w * 0.5 + 0.02), r, zf), r, w, sx)
		b.wheel(Vector3(sx * (hw - w * 0.5 + 0.02), r, zr), r, w, sx)

static func _plates(b: MB, zf: float, zr: float, y: float) -> void:
	b.box(Vector3(0, y, zf - 0.015), Vector3(0.46, 0.11, 0.03), PLATE)
	b.box(Vector3(0, y, zr + 0.015), Vector3(0.46, 0.11, 0.03), PLATE)

static func _lamps(b: MB, hw: float, zf: float, zr: float, y: float, lw: float = 0.34, lh: float = 0.13) -> void:
	for sx: float in [-1.0, 1.0]:
		var x := sx * (hw - lw * 0.5 - 0.06)
		b.box(Vector3(x, y, zf - 0.01), Vector3(lw, lh, 0.05), HEAD_L)
		b.box(Vector3(sx * (hw - 0.07), y, zf + 0.02), Vector3(0.1, lh, 0.1), AMBER)
		b.box(Vector3(x, y + 0.02, zr + 0.01), Vector3(lw, lh, 0.05), TAIL_L)

## Generic passenger-car body. Params in metres; z is negative at the front.
static func _car_body(b: MB, col: Color, hl: float, hw: float, p: Dictionary) -> void:
	var y0: float = p.get("y0", 0.24)          # sill
	var yb: float = p.get("yb", 0.82)          # belt line
	var yr: float = p.get("yr", 1.42)          # roof
	var cf: float = p.cf                       # cabin front base z
	var cr: float = p.cr                       # cabin rear base z
	var tf: float = p.tf                       # roof front z
	var tr: float = p.tr                       # roof rear z
	var r: float = p.get("wheel", 0.31)
	var nose: float = p.get("nose", 0.12)      # how much the bonnet drops at the front
	var ymid := y0 + (yb - y0) * 0.45
	var trim := col.darkened(0.12)
	# lower tub (slightly tucked in at the bottom, bumpers dark)
	b.hull(y0, Vector4(-hw + 0.04, hw - 0.04, -hl + 0.06, hl - 0.06), ymid, Vector4(-hw, hw, -hl, hl), DARK.lerp(col, 0.25))
	# upper body: bonnet / shoulders / boot
	b.hull(ymid, Vector4(-hw, hw, -hl, hl), yb - nose, Vector4(-hw + 0.03, hw - 0.03, -hl + 0.05, cf), col, col.lightened(0.06), 1 | 4 | 16 | 32)
	b.hull(ymid, Vector4(-hw, hw, cf, hl), yb, Vector4(-hw + 0.03, hw - 0.03, cf, hl - 0.05), col, col.lightened(0.06), 1 | 8 | 16 | 32)
	# bonnet wedge between nose height and belt line
	b.hull(yb - nose, Vector4(-hw + 0.03, hw - 0.03, -hl + 0.05, cf), yb, Vector4(-hw + 0.03, hw - 0.03, cf - 0.02, cf), col.lightened(0.06), col.lightened(0.06), 1 | 16 | 32)
	# greenhouse (glass) + roof
	var ins := 0.13
	b.hull(yb, Vector4(-hw + 0.05, hw - 0.05, cf, cr), yr - 0.05, Vector4(-hw + ins, hw - ins, tf, tr), GLASS, GLASS, 4 | 8 | 16 | 32)
	b.hull(yr - 0.05, Vector4(-hw + ins, hw - ins, tf, tr), yr, Vector4(-hw + ins + 0.04, hw - ins - 0.04, tf + 0.06, tr - 0.06), col, col.lightened(0.08))
	# pillars (A, B, C) hugging the glass
	var segs: Array = [[cf, tf, 0.07], [(cf + cr) * 0.5 + 0.1, (tf + tr) * 0.5 + 0.1, 0.09], [cr, tr, 0.09]]
	for sx: float in [-1.0, 1.0]:
		for sgm: Array in segs:
			var zb: float = sgm[0]
			var zt: float = sgm[1]
			var w: float = sgm[2]
			var zoff := 0.0
			if zb == cf: zoff = w * 0.5
			elif zb == cr: zoff = -w * 0.5
			b.limb(Vector3(sx * (hw - 0.045), yb, zb + zoff), Vector3(sx * (hw - ins + 0.005), yr - 0.04, zt + zoff), w, trim)
		# door line + handle hint, mirror
		b.box(Vector3(sx * (hw + 0.06), yb + 0.06, cf + 0.12), Vector3(0.14, 0.09, 0.08), trim)
	# grille
	b.box(Vector3(0, ymid + 0.07, -hl - 0.005), Vector3(hw * 0.9, 0.12, 0.03), DARK)
	_lamps(b, hw, -hl, hl, ymid + 0.16)
	_plates(b, -hl, hl, ymid - 0.08)
	_wheels4(b, hw, -hl + p.get("axf", 0.82), hl - p.get("axr", 0.80), r)

static func _sedan(b: MB, col: Color, taxi: bool) -> void:
	_car_body(b, col, 2.2, 0.88, {"cf": -0.80, "cr": 1.45, "tf": -0.22, "tr": 0.95, "yr": 1.42})
	if taxi:
		b.hull(1.42, Vector4(-0.26, 0.26, -0.02, 0.2), 1.58, Vector4(-0.2, 0.2, 0.02, 0.16), PLATE, PLATE.lightened(0.15))
		for sx: float in [-1.0, 1.0]:
			b.box(Vector3(sx * 0.885, 0.62, 0.35), Vector3(0.012, 0.09, 1.9), PLATE)

static func _hatch(b: MB, col: Color) -> void:
	_car_body(b, col, 1.95, 0.86, {"cf": -0.85, "cr": 1.86, "tf": -0.28, "tr": 1.62, "yr": 1.48, "yb": 0.86, "axf": 0.74, "axr": 0.62, "wheel": 0.30})

static func _van(b: MB, col: Color) -> void:
	var hl := 2.5
	var hw := 0.98
	_car_body(b, col, hl, hw, {"cf": -1.72, "cr": -0.55, "tf": -1.2, "tr": -0.55, "yr": 1.95, "yb": 0.98, "y0": 0.27, "nose": 0.1, "wheel": 0.34, "axf": 0.9, "axr": 0.95})
	# cargo body behind the cab windows
	b.hull(0.98, Vector4(-hw + 0.03, hw - 0.03, -0.55, hl - 0.05), 1.95, Vector4(-hw + 0.13, hw - 0.13, -0.55, hl - 0.1), col, col.lightened(0.08), 1 | 8 | 16 | 32)
	b.box(Vector3(0, 1.5, hl - 0.07), Vector3(1.3, 0.5, 0.03), GLASS)
	for sx: float in [-1.0, 1.0]:
		b.box(Vector3(sx * (hw - 0.07), 1.3, 0.75), Vector3(0.02, 1.05, 0.03), col.darkened(0.2))

static func _truck(b: MB, col: Color) -> void:
	var hl := 3.6
	var hw := 1.15
	var cab := col
	var boxc := Color(0.86, 0.85, 0.81)
	# chassis
	b.box(Vector3(0, 0.62, 0.3), Vector3(hw * 1.5, 0.22, hl * 2.0 - 0.7), DARK)
	# cab (flat-nose)
	b.hull(0.45, Vector4(-hw + 0.05, hw - 0.05, -hl, -hl + 1.75), 1.45, Vector4(-hw + 0.05, hw - 0.05, -hl, -hl + 1.75), cab)
	b.hull(1.45, Vector4(-hw + 0.05, hw - 0.05, -hl, -hl + 1.75), 2.35, Vector4(-hw + 0.14, hw - 0.14, -hl + 0.22, -hl + 1.7), GLASS, cab, 4 | 16 | 32 | 8)
	b.hull(2.35, Vector4(-hw + 0.14, hw - 0.14, -hl + 0.22, -hl + 1.7), 2.45, Vector4(-hw + 0.2, hw - 0.2, -hl + 0.3, -hl + 1.65), cab, cab.lightened(0.08))
	for sx: float in [-1.0, 1.0]:
		b.limb(Vector3(sx * (hw - 0.05), 1.45, -hl + 0.04), Vector3(sx * (hw - 0.14), 2.36, -hl + 0.26), 0.09, cab)
		b.box(Vector3(sx * (hw - 0.1), 1.9, -hl + 1.25), Vector3(0.1, 0.92, 0.95), cab)
		b.box(Vector3(sx * (hw + 0.12), 1.75, -hl + 0.2), Vector3(0.08, 0.34, 0.12), DARK)
	b.box(Vector3(0, 0.5, -hl - 0.03), Vector3(hw * 2.0 - 0.06, 0.26, 0.1), DARK)
	b.box(Vector3(0, 1.0, -hl - 0.01), Vector3(1.3, 0.34, 0.04), DARK)
	_lamps(b, hw, -hl, hl, 0.72, 0.36, 0.15)
	_plates(b, -hl - 0.07, hl, 0.5)
	# cargo box
	b.hull(0.95, Vector4(-hw, hw, -hl + 1.95, hl), 3.15, Vector4(-hw, hw, -hl + 1.95, hl), boxc, boxc.lightened(0.04))
	b.box(Vector3(0, 1.2, hl + 0.005), Vector3(hw * 2.0, 0.08, 0.02), TAIL_L.lerp(Color.WHITE, 0.15))
	for sx: float in [-1.0, 1.0]:
		b.box(Vector3(sx * (hw + 0.006), 1.75, 0.95), Vector3(0.012, 0.42, 3.4), col)
	b.box(Vector3(0, 0.45, hl - 0.1), Vector3(hw * 1.8, 0.1, 0.1), DARK)
	for sx: float in [-1.0, 1.0]:
		b.wheel(Vector3(sx * (hw - 0.13), 0.45, -hl + 1.0), 0.45, 0.3, sx)
		b.wheel(Vector3(sx * (hw - 0.13), 0.45, hl - 1.35), 0.45, 0.3, sx)
		b.wheel(Vector3(sx * (hw - 0.45), 0.45, hl - 1.35), 0.45, 0.26, sx)

static func _bus(b: MB) -> void:
	var hl := 5.6
	var hw := 1.25
	var green := Color(0.16, 0.56, 0.30)
	var white := Color(0.88, 0.89, 0.87)
	b.hull(0.32, Vector4(-hw + 0.04, hw - 0.04, -hl + 0.05, hl - 0.05), 0.55, Vector4(-hw, hw, -hl, hl), DARK)
	b.hull(0.55, Vector4(-hw, hw, -hl, hl), 1.25, Vector4(-hw, hw, -hl, hl), green, green, 4 | 8 | 16 | 32)
	b.hull(1.25, Vector4(-hw, hw, -hl, hl), 1.42, Vector4(-hw, hw, -hl, hl), white, white, 4 | 8 | 16 | 32)
	# window band
	b.hull(1.42, Vector4(-hw, hw, -hl, hl), 2.45, Vector4(-hw + 0.04, hw - 0.04, -hl + 0.1, hl - 0.02), GLASS, GLASS, 4 | 8 | 16 | 32)
	b.hull(2.45, Vector4(-hw + 0.04, hw - 0.04, -hl + 0.1, hl - 0.02), 2.95, Vector4(-hw + 0.1, hw - 0.1, -hl + 0.2, hl - 0.08), white, white.darkened(0.04))
	# roof AC unit
	b.hull(2.95, Vector4(-0.8, 0.8, -1.4, 1.6), 3.15, Vector4(-0.7, 0.7, -1.2, 1.4), Color(0.82, 0.83, 0.82))
	# pillars
	var z := -hl + 1.3
	while z < hl - 0.3:
		for sx: float in [-1.0, 1.0]:
			b.box(Vector3(sx * (hw - 0.01), 1.94, z), Vector3(0.06, 1.04, 0.12), white)
		z += 1.42
	for sx: float in [-1.0, 1.0]:
		b.box(Vector3(sx * (hw - 0.01), 1.94, hl - 0.2), Vector3(0.06, 1.04, 0.4), white)
		b.limb(Vector3(sx * (hw - 0.03), 1.42, -hl + 0.03), Vector3(sx * (hw - 0.07), 2.46, -hl + 0.13), 0.1, white)
		b.box(Vector3(sx * (hw + 0.16), 2.2, -hl + 0.1), Vector3(0.1, 0.4, 0.14), DARK)
		b.limb(Vector3(sx * hw, 2.5, -hl + 0.15), Vector3(sx * (hw + 0.16), 2.38, -hl + 0.1), 0.05, DARK)
	# doors on the right side (kerb side)
	for dz: float in [-hl + 0.75, 0.6]:
		b.box(Vector3(hw + 0.006, 1.45, dz), Vector3(0.014, 1.85, 1.05), GLASS.lightened(0.08))
		b.box(Vector3(hw + 0.012, 1.45, dz), Vector3(0.014, 1.85, 0.05), DARK)
	# destination board + front details
	b.box(Vector3(0, 2.68, -hl + 0.17), Vector3(1.7, 0.3, 0.06), Color(0.10, 0.10, 0.10))
	b.box(Vector3(0.1, 2.68, -hl + 0.135), Vector3(1.0, 0.14, 0.02), AMBER)
	b.box(Vector3(0, 2.0, hl - 0.015), Vector3(hw * 2.0 - 0.3, 0.75, 0.04), white)
	b.box(Vector3(0, 0.95, hl + 0.005), Vector3(1.5, 0.4, 0.02), green.darkened(0.25))
	_lamps(b, hw, -hl, hl, 0.78, 0.4, 0.16)
	_plates(b, -hl, hl, 0.48)
	for sx: float in [-1.0, 1.0]:
		b.wheel(Vector3(sx * (hw - 0.14), 0.5, -hl + 2.3), 0.5, 0.3, sx)
		b.wheel(Vector3(sx * (hw - 0.14), 0.5, hl - 2.6), 0.5, 0.3, sx)

# ------------------------------------------------------------------ people
## Seated/standing rider torso + head. Returns nothing; draws at hip position.
static func _torso(b: MB, hip: Vector3, lean: float, shirt: Color, h: float = 0.52) -> Vector3:
	var sh := hip + Vector3(0, h, -lean)
	b.limb(hip, sh, 0.30, shirt, 0.36)
	return sh

static func _head(b: MB, neck: Vector3, hair: Color, skin: Color = SKIN) -> Vector3:
	var hc := neck + Vector3(0, 0.17, -0.01)
	b.limb(neck - Vector3(0, 0.02, 0), neck + Vector3(0, 0.08, 0), 0.1, skin)
	b.ball(hc, Vector3(0.115, 0.13, 0.12), skin, 7, 4)
	b.ball(hc + Vector3(0, 0.035, 0.02), Vector3(0.122, 0.115, 0.125), hair, 7, 3)
	return hc

static func _person(b: MB, variant: int) -> void:
	var shirts: Array[Color] = [Color(0.85, 0.25, 0.22), Color(0.95, 0.95, 0.92), Color(0.20, 0.45, 0.75), Color(0.95, 0.75, 0.2),
		Color(0.3, 0.6, 0.45), Color(0.55, 0.35, 0.65), Color(0.1, 0.1, 0.12), Color(0.95, 0.55, 0.6)]
	var pants: Array[Color] = [Color(0.18, 0.22, 0.38), Color(0.25, 0.25, 0.27), Color(0.75, 0.68, 0.52), Color(0.2, 0.3, 0.5)]
	var hairs: Array[Color] = [Color(0.12, 0.09, 0.07), Color(0.35, 0.22, 0.12), Color(0.75, 0.75, 0.75), Color(0.08, 0.08, 0.08)]
	var skins: Array[Color] = [SKIN, Color(0.72, 0.52, 0.38), Color(0.93, 0.76, 0.62), Color(0.55, 0.38, 0.27)]
	var shirt := shirts[variant % shirts.size()]
	var pant := pants[(variant * 3 + 1) % pants.size()]
	var hair := hairs[(variant * 5 + 2) % hairs.size()]
	var skin := skins[(variant * 7) % skins.size()]
	var skirt := variant % 4 == 3
	# legs mid-stride
	for sx: float in [-1.0, 1.0]:
		var st := 0.14 * sx
		var foot := Vector3(sx * 0.09, 0.05, -st)
		var hipj := Vector3(sx * 0.085, 0.86, 0)
		b.limb(hipj, foot + Vector3(0, 0.03, 0), 0.15, skin if skirt else pant, 0.11)
		b.box(foot + Vector3(0, -0.01, -0.04), Vector3(0.11, 0.08, 0.24), DARK)
	if skirt:
		b.hull(0.52, Vector4(-0.21, 0.21, -0.16, 0.16), 0.92, Vector4(-0.16, 0.16, -0.11, 0.11), shirt.darkened(0.25))
	var sh := _torso(b, Vector3(0, 0.86, 0), 0.02, shirt, 0.56)
	for sx: float in [-1.0, 1.0]:
		var s0 := sh + Vector3(sx * 0.21, -0.05, 0)
		var hand := s0 + Vector3(sx * 0.04, -0.56, 0.12 * sx)
		b.limb(s0, hand, 0.1, shirt if variant % 2 == 0 else skin, 0.08)
		b.box(hand, Vector3(0.08, 0.1, 0.08), skin)
	_head(b, sh + Vector3(0, 0.02, 0), hair, skin)
	if variant % 4 == 1:   # backpack
		b.box(sh + Vector3(0, -0.24, 0.2), Vector3(0.28, 0.36, 0.14), Color(0.85, 0.4, 0.15))
	if variant % 4 == 2:   # sun hat
		b.box(sh + Vector3(0, 0.27, -0.01), Vector3(0.34, 0.02, 0.34), Color(0.9, 0.82, 0.62))
		b.box(sh + Vector3(0, 0.31, -0.01), Vector3(0.2, 0.08, 0.2), Color(0.9, 0.82, 0.62))

static func _moto(b: MB, col: Color) -> void:
	if col == Color.WHITE: col = Color(0.85, 0.12, 0.12)
	var r := 0.31
	b.wheel(Vector3(0, r, -0.72), r, 0.13, 0.0, 10, TYRE, DARK.lightened(0.25))
	b.wheel(Vector3(0, r, 0.70), r, 0.15, 0.0, 10, TYRE, DARK.lightened(0.25))
	# fork, frame, engine, tank, seat, tail
	for sx: float in [-1.0, 1.0]:
		b.limb(Vector3(sx * 0.09, r, -0.72), Vector3(sx * 0.09, 0.98, -0.46), 0.045, CHROME)
	b.limb(Vector3(0, 0.42, -0.3), Vector3(0, 0.45, 0.3), 0.3, DARK.lightened(0.12))
	b.hull(0.62, Vector4(-0.16, 0.16, -0.5, 0.05), 0.92, Vector4(-0.12, 0.12, -0.42, 0.0), col, col.lightened(0.1))
	b.hull(0.62, Vector4(-0.15, 0.15, 0.05, 0.75), 0.8, Vector4(-0.14, 0.14, 0.05, 0.7), DARK)
	b.hull(0.66, Vector4(-0.1, 0.1, 0.7, 1.0), 0.84, Vector4(-0.08, 0.08, 0.7, 1.02), col)
	b.limb(Vector3(-0.2, 0.36, 0.3), Vector3(-0.2, 0.44, 0.95), 0.09, CHROME)
	b.box(Vector3(0, 0.74, 0.3), Vector3(0.26, 0.04, 0.5), col.darkened(0.2))
	# front fairing + light + handlebar
	b.hull(0.8, Vector4(-0.15, 0.15, -0.62, -0.44), 1.12, Vector4(-0.11, 0.11, -0.56, -0.44), col)
	b.box(Vector3(0, 0.93, -0.63), Vector3(0.14, 0.12, 0.03), HEAD_L)
	b.box(Vector3(0, 1.18, -0.5), Vector3(0.2, 0.14, 0.02), GLASS)
	b.limb(Vector3(-0.33, 1.02, -0.4), Vector3(0.33, 1.02, -0.4), 0.04, DARK)
	b.box(Vector3(0, 0.78, 1.03), Vector3(0.12, 0.06, 0.03), TAIL_L)
	b.box(Vector3(0, 0.6, 1.05), Vector3(0.2, 0.1, 0.02), PLATE)
	# rider
	var jacket := Color(0.15, 0.16, 0.2)
	var hip := Vector3(0, 0.86, 0.32)
	var sh := _torso(b, hip, 0.3, jacket, 0.5)
	for sx: float in [-1.0, 1.0]:
		var knee := Vector3(sx * 0.2, 0.74, -0.12)
		b.limb(hip + Vector3(sx * 0.1, -0.03, 0), knee, 0.15, Color(0.2, 0.26, 0.42), 0.13)
		b.limb(knee, Vector3(sx * 0.2, 0.34, 0.12), 0.12, Color(0.2, 0.26, 0.42), 0.1)
		b.box(Vector3(sx * 0.2, 0.3, 0.06), Vector3(0.1, 0.09, 0.26), DARK)
		var el := sh + Vector3(sx * 0.26, -0.2, -0.16)
		b.limb(sh + Vector3(sx * 0.2, -0.04, 0), el, 0.11, jacket)
		b.limb(el, Vector3(sx * 0.3, 1.04, -0.4), 0.09, jacket, 0.08)
	var hc := sh + Vector3(0, 0.2, -0.04)
	b.ball(hc, Vector3(0.155, 0.16, 0.17), Color(0.95, 0.95, 0.95), 8, 5)
	b.box(hc + Vector3(0, 0.0, -0.135), Vector3(0.22, 0.09, 0.07), GLASS)
	b.box(hc + Vector3(0, 0.075, 0.0), Vector3(0.05, 0.18, 0.26), col)
	# delivery box (everybody's favourite)
	b.box(Vector3(0, 1.08, 0.82), Vector3(0.42, 0.42, 0.42), Color(0.1, 0.1, 0.1))
	b.box(Vector3(0, 1.08, 1.032), Vector3(0.3, 0.2, 0.01), PLATE)

## Electric kick-scooter with the neighbourhood "ars": black cap, white vest, gold chain, attitude.
static func _scooter(b: MB) -> void:
	var r := 0.13
	b.wheel(Vector3(0, r, -0.48), r, 0.07, 0.0, 8, TYRE, DARK.lightened(0.3))
	b.wheel(Vector3(0, r, 0.48), r, 0.07, 0.0, 8, TYRE, DARK.lightened(0.3))
	b.box(Vector3(0, 0.19, 0.02), Vector3(0.2, 0.06, 0.78), Color(0.2, 0.2, 0.22))
	b.box(Vector3(0, 0.225, 0.02), Vector3(0.16, 0.012, 0.6), Color(0.1, 0.75, 0.7))
	b.limb(Vector3(0, r, -0.48), Vector3(0, 1.12, -0.36), 0.055, Color(0.25, 0.25, 0.28))
	b.limb(Vector3(-0.26, 1.12, -0.36), Vector3(0.26, 1.12, -0.36), 0.045, DARK)
	b.box(Vector3(0, 0.95, -0.41), Vector3(0.07, 0.07, 0.03), HEAD_L)
	b.box(Vector3(0, 0.3, 0.56), Vector3(0.08, 0.05, 0.02), TAIL_L)
	# rider: standing sideways-ish, leaning back, one hand only on the bar
	var skin := Color(0.80, 0.58, 0.42)
	var white := Color(0.96, 0.96, 0.96)
	var jeans := Color(0.22, 0.3, 0.5)
	var hip := Vector3(0, 1.02, 0.12)
	b.limb(hip + Vector3(-0.08, 0, 0), Vector3(-0.03, 0.27, -0.1), 0.15, jeans, 0.11)
	b.limb(hip + Vector3(0.08, 0, 0), Vector3(0.04, 0.27, 0.26), 0.15, jeans, 0.11)
	b.box(Vector3(-0.03, 0.26, -0.13), Vector3(0.11, 0.07, 0.25), white)
	b.box(Vector3(0.04, 0.26, 0.23), Vector3(0.11, 0.07, 0.25), white)
	var sh := hip + Vector3(0, 0.54, 0.06)
	b.limb(hip, sh, 0.29, white, 0.37)
	# gold chain: chunky V on the chest + pendant
	var chest := sh + Vector3(0, -0.02, -0.19)
	b.limb(chest + Vector3(-0.1, 0.0, 0.02), chest + Vector3(0, -0.17, -0.02), 0.035, GOLD)
	b.limb(chest + Vector3(0.1, 0.0, 0.02), chest + Vector3(0, -0.17, -0.02), 0.035, GOLD)
	b.box(chest + Vector3(0, -0.2, -0.025), Vector3(0.07, 0.07, 0.03), GOLD)
	# arms: right on the handlebar, left hanging loose holding a phone
	var el := sh + Vector3(0.27, -0.22, -0.14)
	b.limb(sh + Vector3(0.2, -0.04, 0), el, 0.1, skin)
	b.limb(el, Vector3(0.22, 1.14, -0.36), 0.085, skin, 0.08)
	var el2 := sh + Vector3(-0.27, -0.26, 0.02)
	b.limb(sh + Vector3(-0.2, -0.04, 0), el2, 0.1, skin)
	b.limb(el2, el2 + Vector3(0.05, 0.12, -0.24), 0.085, skin, 0.08)
	b.box(el2 + Vector3(0.05, 0.16, -0.27), Vector3(0.07, 0.13, 0.02), DARK)
	# head: black cap worn low, sunglasses, a little beard line
	var neck := sh + Vector3(0, 0.02, 0)
	var hc := neck + Vector3(0, 0.17, -0.01)
	b.limb(neck - Vector3(0, 0.02, 0), neck + Vector3(0, 0.08, 0), 0.1, skin)
	b.ball(hc, Vector3(0.115, 0.13, 0.12), skin, 7, 4)
	b.ball(hc + Vector3(0, 0.04, 0.0), Vector3(0.125, 0.105, 0.13), Color(0.06, 0.06, 0.07), 7, 3)
	b.box(hc + Vector3(0, 0.055, -0.17), Vector3(0.2, 0.02, 0.14), Color(0.06, 0.06, 0.07))
	b.box(hc + Vector3(0, 0.005, -0.115), Vector3(0.2, 0.045, 0.02), Color(0.05, 0.05, 0.05))
	b.box(hc + Vector3(0, -0.085, -0.1), Vector3(0.13, 0.04, 0.03), Color(0.15, 0.1, 0.08))
