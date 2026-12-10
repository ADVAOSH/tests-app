class_name SignKit
extends RefCounted
## Road signs + traffic lights. All sign faces live in ONE atlas texture / ONE material.
## Draw calls for a whole map: sign plates 1, poles + light housings 1, lamp lenses 1, lamp glow 1.

const TYPES: Array[StringName] = [
	&"stop", &"yield", &"no_entry", &"roundabout", &"crosswalk", &"speed_30", &"speed_50", &"speed_70",
	&"one_way", &"no_left", &"no_right", &"no_uturn", &"straight_only", &"right_only", &"left_only",
	&"keep_right", &"priority_road", &"no_parking", &"no_stopping", &"narrow_road", &"bump", &"school",
	&"dead_end", &"parking", &"lane_merge",
	&"speed_20", &"speed_40", &"speed_60", &"speed_80", &"speed_90", &"_unknown",
]
const NAMES := {
	&"stop": "עצור",
	&"yield": "האט ותן זכות קדימה",
	&"no_entry": "אין כניסה",
	&"roundabout": "מעגל תנועה",
	&"crosswalk": "מעבר חצייה",
	&"one_way": "כביש חד־סטרי",
	&"no_left": "אסור לפנות שמאלה",
	&"no_right": "אסור לפנות ימינה",
	&"no_uturn": "אסור לפנות פניית פרסה",
	&"straight_only": "סע ישר בלבד",
	&"right_only": "סע ימינה בלבד",
	&"left_only": "סע שמאלה בלבד",
	&"keep_right": "עבור מימין",
	&"priority_road": "דרך עם זכות קדימה",
	&"no_parking": "אסורה חנייה",
	&"no_stopping": "אסורות עצירה וחנייה",
	&"narrow_road": "הכביש הולך וצר",
	&"bump": "פס האטה",
	&"school": "ילדים בקרבת מקום",
	&"dead_end": "דרך ללא מוצא",
	&"parking": "חנייה",
	&"lane_merge": "התמזגות נתיבים",
}

const COLS := 8
const ROWS := 4
const PLATE := 0.9            ## metres, full atlas cell (visible sign is ~0.85 m)
const PLATE_Y := 2.2          ## plate centre above the pole base
const POLE_COL := Color("9da1a8")
const LIGHT_POLE_COL := Color("2c3138")
const HOUSING_COL := Color("121317")

static var _atlas: ImageTexture
static var _tex_cache := {}
static var _plate_mat: ShaderMaterial
static var _solid_mat: StandardMaterial3D

# ------------------------------------------------------------------ public API

static func sign_name(type: StringName) -> String:
	if NAMES.has(type):
		return NAMES[type]
	var s := String(type)
	if s.begins_with("speed_") and s.substr(6).is_valid_int():
		return "מהירות מרבית %s קמ\"ש" % s.substr(6)
	return "תמרור"

static func sign_texture(type: StringName) -> Texture2D:
	if _tex_cache.has(type):
		return _tex_cache[type]
	var tex: Texture2D
	var idx := TYPES.find(type)
	var s := String(type)
	if idx < 0 and s.begins_with("speed_") and s.substr(6).is_valid_int():
		# rare speed value that is not in the atlas: stand-alone texture (HUD only)
		tex = ImageTexture.create_from_image(SignPainter.new().paint(type))
	else:
		var at := AtlasTexture.new()
		at.atlas = _get_atlas()
		at.region = _cell_rect(idx if idx >= 0 else TYPES.size() - 1)
		tex = at
	_tex_cache[type] = tex
	return tex

static func build(map: RoadMap) -> Node3D:
	var root := Node3D.new()
	root.name = "Signs"
	var solid := _MeshBuf.new()
	var plates := _MeshBuf.new()
	# ---- signs (several signs on the same pole are stacked upward)
	var stack := {}
	for sp in map.signs:
		var key := Vector3i(roundi(sp.pos.x * 4.0), roundi(sp.pos.z * 4.0), roundi(sp.yaw * 8.0))
		var level: int = stack.get(key, 0)
		stack[key] = level + 1
		var xf := Transform3D(Basis(Vector3.UP, sp.yaw), sp.pos)
		var cy := PLATE_Y + float(level) * (PLATE - 0.04)
		if level == 0:
			solid.cylinder(xf, 0.04, 0.0, cy + PLATE * 0.33, 6, POLE_COL)
		else:
			solid.cylinder(xf, 0.04, cy - PLATE * 0.5, cy + PLATE * 0.33, 6, POLE_COL)
		var idx := TYPES.find(sp.type)
		if idx < 0:
			idx = TYPES.size() - 1
		plates.plate(xf * Transform3D(Basis.IDENTITY, Vector3(0, cy, 0.055)), PLATE * 0.5, _cell_uv(idx))
	if not plates.verts.is_empty():
		var mi := MeshInstance3D.new()
		mi.name = "Plates"
		mi.mesh = plates.commit(false)
		mi.material_override = _get_plate_mat()
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)
	# ---- traffic lights
	var lights: Node3D = null
	if not map.lights.is_empty():
		lights = SignLights.new()
		lights.name = "Lights"
		root.add_child(lights)
		var xfs: Array[Transform3D] = []
		for lt in map.lights:
			var xf := Transform3D(Basis(Vector3.UP, lt.yaw), lt.pos)
			xfs.append(xf)
			_light_body(solid, xf)
		(lights as SignLights).setup(map.lights, xfs)
	if not solid.verts.is_empty():
		var mi := MeshInstance3D.new()
		mi.name = "Poles"
		mi.mesh = solid.commit(true)
		mi.material_override = _get_solid_mat()
		root.add_child(mi)
	return root

# ------------------------------------------------------------------ traffic light body

const LAMP_Y := 3.0           ## centre lamp (yellow) height
const LAMP_STEP := 0.37
const LAMP_Z := 0.335         ## lens plane in front of the pole axis
const LAMP_R := 0.125

static func _light_body(b: _MeshBuf, xf: Transform3D) -> void:
	b.cylinder(xf, 0.11, 0.0, 0.9, 8, LIGHT_POLE_COL)                    # base sleeve
	b.cylinder(xf, 0.07, 0.9, LAMP_Y + 0.82, 8, LIGHT_POLE_COL)
	b.box(xf, Vector3(0, LAMP_Y, 0.09), Vector3(0.74, 1.56, 0.03), Color("f4f4f2"))      # white-bordered backboard
	b.box(xf, Vector3(0, LAMP_Y, 0.11), Vector3(0.62, 1.44, 0.03), HOUSING_COL)
	b.box(xf, Vector3(0, LAMP_Y, 0.22), Vector3(0.36, 1.16, 0.22), HOUSING_COL)          # housing
	for k in 3:
		var y := LAMP_Y + LAMP_STEP * float(1 - k)
		b.box(xf, Vector3(0, y + LAMP_R + 0.03, LAMP_Z + 0.07), Vector3(0.32, 0.025, 0.17), HOUSING_COL)   # visor
		b.box(xf, Vector3(-0.155, y + 0.03, LAMP_Z + 0.05), Vector3(0.02, LAMP_R * 1.5, 0.12), HOUSING_COL)
		b.box(xf, Vector3(0.155, y + 0.03, LAMP_Z + 0.05), Vector3(0.02, LAMP_R * 1.5, 0.12), HOUSING_COL)

# ------------------------------------------------------------------ atlas / materials

static func _cell_rect(idx: int) -> Rect2:
	var c := SignPainter.CELL
	@warning_ignore("integer_division")
	return Rect2(float((idx % COLS) * c), float((idx / COLS) * c), float(c), float(c))

static func _cell_uv(idx: int) -> Rect2:
	var r := _cell_rect(idx)
	var w := float(COLS * SignPainter.CELL)
	var h := float(ROWS * SignPainter.CELL)
	return Rect2(r.position.x / w, r.position.y / h, r.size.x / w, r.size.y / h)

static func _get_atlas() -> ImageTexture:
	if _atlas != null:
		return _atlas
	var c := SignPainter.CELL
	var img := Image.create(COLS * c, ROWS * c, false, Image.FORMAT_RGBA8)
	img.fill(Color(1, 1, 1, 0))
	var painter := SignPainter.new()
	for i in TYPES.size():
		var cell := painter.paint(TYPES[i])
		var r := _cell_rect(i)
		img.blit_rect(cell, Rect2i(0, 0, c, c), Vector2i(r.position))
	img.generate_mipmaps()
	_atlas = ImageTexture.create_from_image(img)
	return _atlas

const _PLATE_SHADER := "
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D atlas : source_color, filter_linear_mipmap, repeat_disable;
void fragment() {
	vec4 t = texture(atlas, UV);
	ALPHA = t.a;
	ALPHA_SCISSOR_THRESHOLD = 0.45;
	if (FRONT_FACING) {
		ALBEDO = t.rgb * 0.9;
		EMISSION = t.rgb * 0.3;
		ROUGHNESS = 0.55;
	} else {
		ALBEDO = vec3(0.56, 0.58, 0.61);
		ROUGHNESS = 0.8;
	}
}
"

static func _get_plate_mat() -> ShaderMaterial:
	if _plate_mat == null:
		var sh := Shader.new()
		sh.code = _PLATE_SHADER
		_plate_mat = ShaderMaterial.new()
		_plate_mat.shader = sh
		_plate_mat.set_shader_parameter(&"atlas", _get_atlas())
	return _plate_mat

static func _get_solid_mat() -> StandardMaterial3D:
	if _solid_mat == null:
		_solid_mat = StandardMaterial3D.new()
		_solid_mat.vertex_color_use_as_albedo = true
		_solid_mat.roughness = 0.75
		_solid_mat.metallic_specular = 0.3
	return _solid_mat

# ------------------------------------------------------------------ mesh buffer

class _MeshBuf:
	var verts := PackedVector3Array()
	var norms := PackedVector3Array()
	var cols := PackedColorArray()
	var uvs := PackedVector2Array()
	var idx := PackedInt32Array()

	func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3, col: Color) -> void:
		# a,b,c,d clockwise seen from the front (the side the normal points to)
		var i := verts.size()
		verts.append_array(PackedVector3Array([a, b, c, d]))
		norms.append_array(PackedVector3Array([n, n, n, n]))
		cols.append_array(PackedColorArray([col, col, col, col]))
		idx.append_array(PackedInt32Array([i, i + 1, i + 2, i, i + 2, i + 3]))

	func plate(xf: Transform3D, h: float, uv: Rect2) -> void:
		_quad(xf * Vector3(-h, h, 0), xf * Vector3(h, h, 0), xf * Vector3(h, -h, 0), xf * Vector3(-h, -h, 0), xf.basis.z, Color.WHITE)
		uvs.append_array(PackedVector2Array([uv.position, Vector2(uv.end.x, uv.position.y), uv.end, Vector2(uv.position.x, uv.end.y)]))

	func box(xf: Transform3D, c: Vector3, size: Vector3, col: Color) -> void:
		var h := size * 0.5
		var axes: Array[Vector3] = [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
		for ai in 3:
			for sgn: float in [1.0, -1.0]:
				var n: Vector3 = axes[ai] * sgn
				var u: Vector3 = axes[(ai + 1) % 3]
				var v: Vector3 = axes[(ai + 2) % 3]
				var o := c + n * h[ai]
				var du := u * h[(ai + 1) % 3]
				var dv := v * h[(ai + 2) % 3] * sgn
				# n = u x (v*sgn); clockwise seen from +n
				_quad(xf * (o - du + dv), xf * (o + du + dv), xf * (o + du - dv), xf * (o - du - dv), xf.basis * n, col)

	func cylinder(xf: Transform3D, r: float, y0: float, y1: float, sides: int, col: Color) -> void:
		for k in sides:
			var a0 := TAU * float(k) / float(sides)
			var a1 := TAU * float(k + 1) / float(sides)
			var d0 := Vector3(sin(a0), 0, cos(a0))
			var d1 := Vector3(sin(a1), 0, cos(a1))
			var i := verts.size()
			verts.append_array(PackedVector3Array([xf * (d0 * r + Vector3(0, y1, 0)), xf * (d1 * r + Vector3(0, y1, 0)), xf * (d1 * r + Vector3(0, y0, 0)), xf * (d0 * r + Vector3(0, y0, 0))]))
			norms.append_array(PackedVector3Array([xf.basis * d0, xf.basis * d1, xf.basis * d1, xf.basis * d0]))
			cols.append_array(PackedColorArray([col, col, col, col]))
			idx.append_array(PackedInt32Array([i, i + 1, i + 2, i, i + 2, i + 3]))
		# cap
		var top := xf * Vector3(0, y1, 0)
		for k in sides:
			var a0 := TAU * float(k) / float(sides)
			var a1 := TAU * float(k + 1) / float(sides)
			var i := verts.size()
			verts.append_array(PackedVector3Array([top, xf * Vector3(sin(a1) * r, y1, cos(a1) * r), xf * Vector3(sin(a0) * r, y1, cos(a0) * r)]))
			norms.append_array(PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP]))
			cols.append_array(PackedColorArray([col, col, col]))
			idx.append_array(PackedInt32Array([i, i + 1, i + 2]))

	func commit(with_colors: bool) -> ArrayMesh:
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = verts
		arr[Mesh.ARRAY_NORMAL] = norms
		if with_colors:
			arr[Mesh.ARRAY_COLOR] = cols
		else:
			arr[Mesh.ARRAY_TEX_UV] = uvs
		arr[Mesh.ARRAY_INDEX] = idx
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		return m
