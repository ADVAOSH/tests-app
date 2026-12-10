class_name SignLights
extends Node3D
## Lamps of ALL traffic lights: two MultiMeshes (lenses + additive glow) with per-instance colours.
## One _process for the whole map; colours are rewritten only when a (group, offset) phase changes.

const ON: Array[Color] = [Color(1.0, 0.16, 0.14), Color(1.0, 0.74, 0.1), Color(0.14, 0.95, 0.42)]
const OFF: Array[Color] = [Color(0.2, 0.035, 0.035), Color(0.2, 0.14, 0.03), Color(0.03, 0.17, 0.08)]

var _lens: MultiMesh
var _glow: MultiMesh
var _game: Node = null     ## the `Game` autoload (looked up at runtime so --script tools compile too)
var _phases: Array[Dictionary] = []     ## {group, offset, lights: Array of light indices, code}

func setup(specs: Array[RoadMap.LightSpec], xfs: Array[Transform3D]) -> void:
	var n := specs.size()
	_lens = _make_mm(_disc_mesh(SignKit.LAMP_R, 14), n * 3)
	_glow = _make_mm(_glow_mesh(0.46), n * 3)
	var by_key := {}
	for i in n:
		for k in 3:
			var y := SignKit.LAMP_Y + SignKit.LAMP_STEP * float(1 - k)
			_lens.set_instance_transform(i * 3 + k, xfs[i] * Transform3D(Basis.IDENTITY, Vector3(0, y, SignKit.LAMP_Z)))
			_glow.set_instance_transform(i * 3 + k, xfs[i] * Transform3D(Basis.IDENTITY, Vector3(0, y, SignKit.LAMP_Z + 0.03)))
		var key := Vector2(float(specs[i].group), specs[i].offset)
		if not by_key.has(key):
			by_key[key] = _phases.size()
			_phases.append({"group": specs[i].group, "offset": specs[i].offset, "lights": [], "code": -1})
		var lst: Array = _phases[by_key[key]].lights
		lst.append(i)
	var lens_mat := StandardMaterial3D.new()
	lens_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	lens_mat.vertex_color_use_as_albedo = true
	_add_mmi("Lenses", _lens, lens_mat)
	var glow_mat := StandardMaterial3D.new()
	glow_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glow_mat.vertex_color_use_as_albedo = true
	glow_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	glow_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	glow_mat.albedo_texture = _glow_tex()
	glow_mat.disable_fog = true
	_add_mmi("Glow", _glow, glow_mat)

func _ready() -> void:
	_refresh()

func _process(_dt: float) -> void:
	_refresh()

func _refresh() -> void:
	if _game == null:
		_game = get_node_or_null(^"/root/Game") if is_inside_tree() else null
	var t: float = _game.get(&"sim_time") if _game != null else 0.0
	for ph in _phases:
		var st := LightClock.state(ph.group, t, ph.offset)
		var code := 0          # bit0 red, bit1 yellow, bit2 green
		match st:
			&"green": code = 4
			&"green_blink": code = 4 if fposmod(t, 0.8) < 0.4 else 0
			&"yellow": code = 2
			&"red": code = 1
			&"red_yellow": code = 3
		if code == ph.code:
			continue
		ph.code = code
		for li: int in ph.lights:
			for k in 3:
				var on := (code & (1 << k)) != 0
				_lens.set_instance_color(li * 3 + k, ON[k] if on else OFF[k])
				_glow.set_instance_color(li * 3 + k, ON[k] * 0.75 if on else Color(0, 0, 0, 0))

func _make_mm(mesh: Mesh, count: int) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = count
	return mm

func _add_mmi(nm: String, mm: MultiMesh, mat: Material) -> void:
	var mmi := MultiMeshInstance3D.new()
	mmi.name = nm
	mmi.multimesh = mm
	mmi.material_override = mat
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mmi)

static func _disc_mesh(r: float, sides: int) -> ArrayMesh:
	var v := PackedVector3Array([Vector3(0, 0, 0.02)])
	var c := PackedColorArray([Color(1, 1, 1)])
	var idx := PackedInt32Array()
	for k in sides:
		var a := TAU * float(k) / float(sides)
		v.append(Vector3(cos(a) * r, sin(a) * r, 0))
		c.append(Color(0.72, 0.72, 0.72))      # darker rim = cheap domed look
		idx.append_array(PackedInt32Array([0, 1 + (k + 1) % sides, 1 + k]))
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_INDEX] = idx
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m

static func _glow_mesh(h: float) -> ArrayMesh:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-h, h, 0), Vector3(h, h, 0), Vector3(h, -h, 0), Vector3(-h, -h, 0)])
	arr[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)])
	arr[Mesh.ARRAY_COLOR] = PackedColorArray([Color.WHITE, Color.WHITE, Color.WHITE, Color.WHITE])
	arr[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m

static func _glow_tex() -> ImageTexture:
	var n := 48
	var img := Image.create(n, n, false, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var d := Vector2(float(x) + 0.5 - n * 0.5, float(y) + 0.5 - n * 0.5).length() / (n * 0.5)
			var a := pow(clampf(1.0 - d, 0.0, 1.0), 2.2)
			img.set_pixel(x, y, Color(a, a, a, 1.0))
	return ImageTexture.create_from_image(img)
