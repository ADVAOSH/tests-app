extends Node3D
## Extra user arg after the frame count: "close" = close-up camera, "sheet" = 2D sheet of the HUD textures + Hebrew names.
## Visual check: every sign on a pole + traffic lights in every phase + HUD textures strip.
func _ready() -> void:
	var m := RoadMap.new()
	var types := SignKit.TYPES.slice(0, 25)
	for i in types.size():
		var s := RoadMap.SignSpec.new()
		s.type = types[i]
		@warning_ignore("integer_division")
		var row := i / 9
		s.pos = Vector3(-5.2 + 1.3 * float(i % 9) + 0.65 * float(row % 2), 0.0, -2.6 * float(row))
		if i >= 18:
			s.pos.x = -4.55 + 1.3 * float(i - 18) + 0.0
		m.signs.append(s)
	var back := RoadMap.SignSpec.new()      # one seen from behind + a stacked pair
	back.type = &"stop"; back.pos = Vector3(6.6, 0, 1.2); back.yaw = PI * 0.8
	m.signs.append(back)
	for t: StringName in [&"yield", &"roundabout"]:
		var s2 := RoadMap.SignSpec.new()
		s2.type = t; s2.pos = Vector3(-6.6, 0, 1.2); s2.yaw = 0.25
		m.signs.append(s2)
	var offs: Array[float] = [0.0, 15.0, 18.5, 23.0, 43.0]
	for i in offs.size():
		var l := RoadMap.LightSpec.new()
		l.id = i; l.pos = Vector3(-5.0 + 2.5 * float(i), 0.0, -8.2); l.yaw = 0.0; l.offset = offs[i]
		if i == 0: l.yaw = 0.5
		m.lights.append(l)
	add_child(SignKit.build(m))
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new(); pm.size = Vector2(60, 60)
	var gm := StandardMaterial3D.new(); gm.albedo_color = Color("b9b4a8")
	pm.material = gm; ground.mesh = pm
	add_child(ground)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, -30, 0)
	add_child(sun)
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR; e.background_color = Color("9cc9ee")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color("dfe6f0"); e.ambient_light_energy = 0.7
	env.environment = e
	add_child(env)
	var cam := Camera3D.new()
	cam.fov = 50.0
	add_child(cam)
	var args := OS.get_cmdline_user_args()
	if args.size() > 3 and args[3] == "sheet":
		_sheet()
	if args.size() > 3 and args[3] == "close":
		cam.look_at_from_position(Vector3(-1.5, 2.5, 5.0), Vector3(-1.6, 2.45, 0.0))
		cam.fov = 40.0
	else:
		cam.look_at_from_position(Vector3(0.0, 5.4, 9.0), Vector3(0.0, 2.2, -3.0))

func _sheet() -> void:
	var bg := ColorRect.new()
	bg.color = Color("16224a")
	bg.size = Vector2(1280, 720)
	add_child(bg)
	var font: Font = load("res://fonts/Heebo.ttf")
	var types := SignKit.TYPES.slice(0, 25)
	types.append(&"speed_110")
	types.append(&"whatever")
	for i in types.size():
		var cell := Vector2(142, 178)
		@warning_ignore("integer_division")
		var p := Vector2(1280 - 142 - (i % 9) * cell.x, 6 + (i / 9) * cell.y)   # RTL order
		var tr := TextureRect.new()
		tr.texture = SignKit.sign_texture(types[i])
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.position = p + Vector2(10, 0); tr.size = Vector2(122, 122)
		add_child(tr)
		var lb := Label.new()
		lb.text = SignKit.sign_name(types[i])
		lb.add_theme_font_override(&"font", font)
		lb.add_theme_font_size_override(&"font_size", 15)
		lb.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lb.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		lb.position = p + Vector2(0, 124); lb.size = Vector2(142, 50)
		add_child(lb)
