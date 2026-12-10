extends Node3D
## Visual test for the PlayerCar cockpit / mirrors.
## Extra user args after the shot tool's 3: [look_yaw_deg] [look_pitch_deg] [gear] [signal] [overlay: rev]
func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	var yaw := float(args[3]) if args.size() > 3 else 0.0
	var pitch := float(args[4]) if args.size() > 4 else 0.0
	var gear: StringName = StringName(args[5]) if args.size() > 5 else &"D"
	var sig := int(args[6]) if args.size() > 6 else 0
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("9fd0f2")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("cfd8e6")
	e.ambient_light_energy = 0.7
	env.environment = e
	add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, 35, 0)
	sun.shadow_enabled = true
	add_child(sun)
	var m := WorldGen.generate(1)
	var built := false
	if ClassDB.class_exists("RoadBuilder") or ResourceLoader.exists("res://world/road_builder.gd"):
		var rb: Variant = load("res://world/road_builder.gd")
		if rb != null and rb.has_method("build"):
			add_child(rb.call("build", m) as Node3D)
			built = true
	if not built:
		_box(Vector3(0, -0.05, 0), Vector3(600, 0.1, 600), Color("3a3d45"))
	var car := PlayerCar.new()
	add_child(car)
	car.setup(m, m.start_lane, m.start_s + 30.0)
	car.set_frozen(true)
	var f := car.heading()
	var r := f.cross(Vector3.UP)
	var p := car.position
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var cols: Array[Color] = [Color("e5262f"), Color("ffce1f"), Color("2f7fd0"), Color("3fae5a"), Color("efe8dc"), Color("f08a24")]
	for i in 14:
		var side := -1.0 if i % 2 == 0 else 1.0
		var along := -40.0 + float(i) * 7.0
		var h := rng.randf_range(4.0, 11.0)
		_box(p + f * along + r * side * 12.0 + Vector3(0, h * 0.5, 0), Vector3(5, h, 5), cols[i % cols.size()].lerp(Color("efe8dc"), 0.55))
	# "vehicles" behind / beside for the mirrors
	_box(p - f * 9.0 + Vector3(0, 0.75, 0), Vector3(1.8, 1.5, 4.2), Color("e5262f"))
	_box(p - f * 7.0 - r * 3.3 + Vector3(0, 0.75, 0), Vector3(1.8, 1.5, 4.2), Color("2f7fd0"))
	_box(p - f * 6.0 + r * 3.0 + Vector3(0, 0.6, 0), Vector3(0.8, 1.2, 1.8), Color("ffce1f"))
	_box(p + f * 16.0 + Vector3(0, 0.75, 0), Vector3(1.8, 1.5, 4.2), Color("efe8dc"))
	_box(p - f * 4.2 + r * 0.9 + Vector3(0, 0.35, 0), Vector3(0.35, 0.7, 0.35), Color("f08a24"))
	var ctl := car.ctl()
	ctl.set("look_drag", Vector2(yaw, pitch))
	ctl.set("gear", gear)
	ctl.set("signal_dir", sig)
	ctl.set("touch_steer", 0.0)
	if args.size() > 7 and args[7] == "rev":
		var layer := CanvasLayer.new()
		add_child(layer)
		var tr := TextureRect.new()
		tr.texture = car.reverse_camera_texture()
		tr.layout_direction = Control.LAYOUT_DIRECTION_LTR
		tr.flip_h = true
		tr.position = Vector2(40, 40)
		tr.size = Vector2(640, 400)
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		layer.add_child(tr)
	if args.size() > 8:
		car.steer_angle = float(args[8])

func _box(pos: Vector3, size: Vector3, col: Color) -> void:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	var mat := StandardMaterial3D.new()
	mat.albedo_color = col
	mi.material_override = mat
	mi.position = pos
	add_child(mi)
