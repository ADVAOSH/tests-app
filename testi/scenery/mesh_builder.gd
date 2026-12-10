class_name SceneryMB
extends RefCounted
## Tiny vertex-colour mesh accumulator used by Scenery (flat shaded low-poly).

var v := PackedVector3Array()
var n := PackedVector3Array()
var c := PackedColorArray()
var ix := PackedInt32Array()
var xf := Transform3D.IDENTITY

func tri_count() -> int:
	@warning_ignore("integer_division")
	return ix.size() / 3

func tri(a: Vector3, b: Vector3, d: Vector3, nrm: Vector3, col: Color) -> void:
	var i0 := v.size()
	var wn := (xf.basis * nrm).normalized()
	v.append(xf * a); v.append(xf * b); v.append(xf * d)
	n.append(wn); n.append(wn); n.append(wn)
	c.append(col); c.append(col); c.append(col)
	if (b - a).cross(d - a).dot(nrm) < 0.0:
		ix.append(i0); ix.append(i0 + 1); ix.append(i0 + 2)
	else:
		ix.append(i0); ix.append(i0 + 2); ix.append(i0 + 1)

## a,b get `col`, e,d get `col2` (perimeter order a,b,e,d).
func quad(a: Vector3, b: Vector3, e: Vector3, d: Vector3, nrm: Vector3, col: Color, col2: Color) -> void:
	var i0 := v.size()
	var wn := (xf.basis * nrm).normalized()
	v.append(xf * a); v.append(xf * b); v.append(xf * e); v.append(xf * d)
	n.append(wn); n.append(wn); n.append(wn); n.append(wn)
	c.append(col); c.append(col); c.append(col2); c.append(col2)
	if (b - a).cross(e - a).dot(nrm) < 0.0:
		ix.append(i0); ix.append(i0 + 1); ix.append(i0 + 2)
		ix.append(i0); ix.append(i0 + 2); ix.append(i0 + 3)
	else:
		ix.append(i0); ix.append(i0 + 2); ix.append(i0 + 1)
		ix.append(i0); ix.append(i0 + 3); ix.append(i0 + 2)

## Rectangle centred at `ctr`, spanned by unit vectors right/up; normal = right x up. Bottom edge gets col, top col2.
func face(ctr: Vector3, right: Vector3, up: Vector3, w: float, h: float, col: Color, col2: Color = Color(-1, 0, 0)) -> void:
	var c2 := col if col2.r < 0.0 else col2
	var r := right * (w * 0.5)
	var u := up * (h * 0.5)
	quad(ctr - r - u, ctr + r - u, ctr + r + u, ctr - r + u, right.cross(up), col, c2)

func box(ctr: Vector3, size: Vector3, col: Color, top_col: Color = Color(-1, 0, 0), bottom := false, shade := 0.0) -> void:
	var X := Vector3.RIGHT
	var Y := Vector3.UP
	var Z := Vector3.BACK
	var lo := col.darkened(shade) if shade > 0.0 else col
	face(ctr + Z * size.z * 0.5, X, Y, size.x, size.y, lo, col)
	face(ctr - Z * size.z * 0.5, -X, Y, size.x, size.y, lo, col)
	face(ctr + X * size.x * 0.5, -Z, Y, size.z, size.y, lo, col)
	face(ctr - X * size.x * 0.5, Z, Y, size.z, size.y, lo, col)
	face(ctr + Y * size.y * 0.5, X, -Z, size.x, size.z, col if top_col.r < 0.0 else top_col)
	if bottom:
		face(ctr - Y * size.y * 0.5, X, Z, size.x, size.z, col.darkened(0.35))

func box_rot(ctr: Vector3, basis: Basis, size: Vector3, col: Color, top_col: Color = Color(-1, 0, 0), bottom := false) -> void:
	var keep := xf
	xf = xf * Transform3D(basis, ctr)
	box(Vector3.ZERO, size, col, top_col, bottom)
	xf = keep

## Cylinder / cone frustum from p0 to p1.
func cyl(p0: Vector3, p1: Vector3, r0: float, r1: float, sides: int, col: Color, col2: Color = Color(-1, 0, 0), cap := false) -> void:
	var c2 := col if col2.r < 0.0 else col2
	var ax := (p1 - p0).normalized()
	var u := ax.cross(Vector3.UP)
	if u.length_squared() < 0.001:
		u = Vector3.RIGHT
	u = u.normalized()
	var w := ax.cross(u).normalized()
	for i in sides:
		var a0 := TAU * float(i) / float(sides)
		var a1 := TAU * float(i + 1) / float(sides)
		var d0 := u * cos(a0) + w * sin(a0)
		var d1 := u * cos(a1) + w * sin(a1)
		var nm := (d0 + d1).normalized()
		if r1 <= 0.0001:
			tri(p0 + d0 * r0, p0 + d1 * r0, p1, nm, col)
		else:
			quad(p0 + d0 * r0, p0 + d1 * r0, p1 + d1 * r1, p1 + d0 * r1, nm, col, c2)
		if cap:
			if r1 > 0.0001:
				tri(p1, p1 + d0 * r1, p1 + d1 * r1, ax, c2)
			tri(p0, p0 + d0 * r0, p0 + d1 * r0, -ax, col)

## Faceted ellipsoid.
func blob(ctr: Vector3, rad: Vector3, segs: int, rings: int, col_bot: Color, col_top: Color) -> void:
	for j in rings:
		var l0 := -PI * 0.5 + PI * float(j) / float(rings)
		var l1 := -PI * 0.5 + PI * float(j + 1) / float(rings)
		for i in segs:
			var a0 := TAU * float(i) / float(segs)
			var a1 := TAU * float(i + 1) / float(segs)
			var p00 := Vector3(cos(l0) * cos(a0), sin(l0), cos(l0) * sin(a0))
			var p01 := Vector3(cos(l0) * cos(a1), sin(l0), cos(l0) * sin(a1))
			var p10 := Vector3(cos(l1) * cos(a0), sin(l1), cos(l1) * sin(a0))
			var p11 := Vector3(cos(l1) * cos(a1), sin(l1), cos(l1) * sin(a1))
			var mid := (p00 + p01 + p10 + p11) * 0.25
			var nm := (mid / rad).normalized()
			var hsh := absf(fmod(sin(float(i) * 12.9898 + float(j) * 78.233) * 43758.5453, 1.0))
			var col := col_bot.lerp(col_top, clampf(mid.y * 0.5 + 0.5 + (hsh - 0.5) * 0.25, 0.0, 1.0))
			if j == 0:
				tri(ctr + p00 * rad, ctr + p10 * rad, ctr + p11 * rad, nm, col)
			elif j == rings - 1:
				tri(ctr + p00 * rad, ctr + p01 * rad, ctr + p10 * rad, nm, col)
			else:
				quad(ctr + p00 * rad, ctr + p01 * rad, ctr + p11 * rad, ctr + p10 * rad, nm, col, col)

func is_empty() -> bool:
	return ix.is_empty()

func commit() -> ArrayMesh:
	var m := ArrayMesh.new()
	if ix.is_empty():
		return m
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_INDEX] = ix
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m
