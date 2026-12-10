class_name CarMesh
extends RefCounted
## Tiny vertex-colour mesh builder used by the player car (cockpit + exterior body).
## With `bake` the light is baked into the vertex colours (for an unshaded material).

const LIGHT := Vector3(0.16, 0.86, -0.48)

var bake := true
var _v := PackedVector3Array()
var _n := PackedVector3Array()
var _c := PackedColorArray()

func _shade(col: Color, nrm: Vector3) -> Color:
	if not bake: return col
	var s := lerpf(0.5, 1.04, nrm.dot(LIGHT.normalized()) * 0.5 + 0.5)
	return Color(col.r * s, col.g * s, col.b * s, 1.0)

## a,b,c,d counter-clockwise when seen from the front.
func quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
	var nrm := (b - a).cross(c - a).normalized()
	var k := _shade(col, nrm)
	for p: Vector3 in [a, c, b, a, d, c]:
		_v.append(p); _n.append(nrm); _c.append(k)

func tri(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	var nrm := (b - a).cross(c - a).normalized()
	var k := _shade(col, nrm)
	for p: Vector3 in [a, c, b]:
		_v.append(p); _n.append(nrm); _c.append(k)

func box(xf: Transform3D, size: Vector3, col: Color) -> void:
	var h := size * 0.5
	var ax: Array[Vector3] = [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
	var hs: Array[float] = [h.x, h.y, h.z]
	for i in 3:
		var iu := (i + 1) % 3
		var iv := (i + 2) % 3
		for sgn: float in [1.0, -1.0]:
			var o := ax[i] * hs[i] * sgn
			var u := ax[iu] * hs[iu]
			var w := ax[iv] * hs[iv]
			if sgn < 0.0:
				var t := u; u = w; w = t
			quad(xf * (o - u - w), xf * (o + u - w), xf * (o + u + w), xf * (o - u + w), col)

func box_at(center: Vector3, size: Vector3, col: Color, rot := Vector3.ZERO) -> void:
	box(Transform3D(Basis.from_euler(rot), center), size, col)

## Box stretched from p0 to p1. w = size along `side` hint, d = size along the remaining axis.
func beam(p0: Vector3, p1: Vector3, w: float, d: float, col: Color, side := Vector3.RIGHT) -> void:
	var y := (p1 - p0).normalized()
	var z := side.cross(y).normalized()
	var x := y.cross(z).normalized()
	box(Transform3D(Basis(x, y, z), (p0 + p1) * 0.5), Vector3(w, p0.distance_to(p1), d), col)

## Disc facing local +Z.
func disc(xf: Transform3D, r: float, col: Color, seg := 20) -> void:
	for i in seg:
		var a0 := TAU * float(i) / float(seg)
		var a1 := TAU * float(i + 1) / float(seg)
		tri(xf * Vector3.ZERO, xf * Vector3(cos(a0) * r, sin(a0) * r, 0), xf * Vector3(cos(a1) * r, sin(a1) * r, 0), col)

## Torus in the local XY plane (axis Z). Optional arc range in radians.
func torus(xf: Transform3D, big_r: float, small_r: float, col: Color, seg := 28, sides := 7, a_from := 0.0, a_to := TAU) -> void:
	for i in seg:
		var a0 := lerpf(a_from, a_to, float(i) / float(seg))
		var a1 := lerpf(a_from, a_to, float(i + 1) / float(seg))
		for j in sides:
			var b0 := TAU * float(j) / float(sides)
			var b1 := TAU * float(j + 1) / float(sides)
			var p00 := _tp(big_r, small_r, a0, b0)
			var p10 := _tp(big_r, small_r, a1, b0)
			var p11 := _tp(big_r, small_r, a1, b1)
			var p01 := _tp(big_r, small_r, a0, b1)
			quad(xf * p00, xf * p10, xf * p11, xf * p01, col)

func _tp(big_r: float, small_r: float, a: float, b: float) -> Vector3:
	var rr := big_r + cos(b) * small_r
	return Vector3(cos(a) * rr, sin(a) * rr, sin(b) * small_r)

func commit() -> ArrayMesh:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = _v
	arr[Mesh.ARRAY_NORMAL] = _n
	arr[Mesh.ARRAY_COLOR] = _c
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m

static func material(unshaded: bool) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	else:
		m.roughness = 0.7
		m.metallic_specular = 0.3
	return m
