extends Node3D
## Screenshot scene: vehicle line-up (mode 0/1) or a street scene (mode 2). Set with user arg after frames: e.g. "... 30 lineup2"
func _ready() -> void:
	var mode := "lineup"
	for a in OS.get_cmdline_user_args():
		if a in ["lineup", "lineup2", "people", "street"]: mode = a
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.62, 0.80, 0.95)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.75, 0.80, 0.9)
	e.ambient_light_energy = 0.5
	env.environment = e
	add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-48, -35, 0)
	sun.light_color = Color(1.0, 0.96, 0.88)
	sun.light_energy = 1.0
	sun.shadow_enabled = true
	add_child(sun)
	var cam := Camera3D.new()
	add_child(cam)
	if mode == "street":
		_street(cam)
		return
	var ground := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(80, 80)
	ground.mesh = pm
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color(0.30, 0.31, 0.35)
	ground.material_override = gm
	add_child(ground)
	if mode == "people":
		for i in 8:
			var p := VehicleKit.pedestrian(i)
			p.position = Vector3(-3.5 + i * 1.0, 0, 0)
			p.rotation.y = PI + 0.5
			add_child(p)
		var sc := VehicleKit.make(&"scooter")
		sc.position = Vector3(-1.2, 0, 2.2); sc.rotation.y = PI + 0.7
		add_child(sc)
		var mo := VehicleKit.make(&"moto")
		mo.position = Vector3(1.2, 0, 2.2); mo.rotation.y = PI + 0.7
		add_child(mo)
		cam.position = Vector3(0, 1.7, 6.5)
		cam.look_at(Vector3(0, 0.9, 0.8))
		cam.fov = 45
		return
	var kinds: Array[StringName] = [&"scooter", &"moto", &"hatch", &"car", &"taxi", &"van", &"truck", &"bus"]
	var cols: Array[Color] = [Color.WHITE, Color.WHITE, Color(0.16, 0.30, 0.58), Color(0.72, 0.13, 0.14), Color.WHITE, Color(0.93, 0.93, 0.91), Color(0.93, 0.55, 0.16), Color.WHITE]
	var x := -14.5
	for i in kinds.size():
		var v := VehicleKit.make(kinds[i], cols[i])
		var hw := VehicleKit.size(kinds[i]).x
		x += hw
		v.position = Vector3(x, 0, 0)
		v.rotation.y = (PI + 0.6) if mode == "lineup" else -0.6
		add_child(v)
		x += hw + 1.9
	cam.position = Vector3(0.5, 6.0, 22.0)
	cam.look_at(Vector3(0.5, 0.8, 0))
	cam.fov = 42

func _street(cam: Camera3D) -> void:
	var map := WorldGen.generate(7, &"city")
	if ClassDB.class_exists(&"Node3D") and ResourceLoader.exists("res://world/road_builder.gd"):
		var rb: Variant = load("res://world/road_builder.gd")
		if rb != null and rb.has_method("build"):
			add_child(rb.build(map))
	var player := Node3D.new()
	add_child(player)
	var sl: int = clampi(map.start_lane, 0, maxi(map.lanes.size() - 1, 0))
	if map.lanes.size() > 0:
		player.position = map.lane_pos(sl, map.start_s)
		var d := map.lane_dir(sl, map.start_s)
		player.rotation.y = atan2(-d.x, -d.z)
	var t := Traffic.new()
	add_child(t)
	t.auto_step = false
	t.setup(map, player, 7, 1.0, true)
	t.debug_fill(player.position - player.basis.z * 30.0, 50.0)
	for i in 70:
		t.step(0.05, float(i) * 0.05)
	cam.position = player.position + Vector3(-9.0, 9.0, 0) + player.basis.z * 6.0
	cam.look_at(player.position - player.basis.z * 26.0 + Vector3(0, 0.5, 0))
	cam.fov = 60
