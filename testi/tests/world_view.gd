extends Node3D
## Visual check of WorldGen + RoadBuilder. Env: WV_PRESET, WV_SEED, WV_VIEW = top | street | junction | rb | lot | merge
func _ready() -> void:
	var preset := StringName(OS.get_environment("WV_PRESET") if OS.has_environment("WV_PRESET") else "city")
	var sd := int(OS.get_environment("WV_SEED")) if OS.has_environment("WV_SEED") else 1
	var view := OS.get_environment("WV_VIEW") if OS.has_environment("WV_VIEW") else "top"
	var map := WorldGen.generate(sd, preset)
	add_child(RoadBuilder.build(map))
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.62, 0.78, 0.93)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(1, 0.97, 0.92)
	env.ambient_light_energy = 0.55
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-55, 35, 0)
	sun.light_energy = 1.1
	add_child(sun)
	# debug posts for signs / lights so placement can be judged
	for s in map.signs: _post(s.pos, s.yaw, Color(0.9, 0.2, 0.2))
	for l in map.lights: _post(l.pos, l.yaw, Color(0.1, 0.1, 0.1))
	var cam := Camera3D.new()
	cam.far = 2000.0
	add_child(cam)
	var focus := Vector3.ZERO
	var want: StringName = &""
	match view:
		"rb": want = &"roundabout"
		"junction": want = &"light"
	if want != &"":
		for j in map.junctions:
			if j.kind == want:
				focus = j.center
				break
	if view == "lot":
		for b in map.bays:
			if b.kind == &"perpendicular" and b.target: focus = b.center
	if view == "par":
		for b in map.bays:
			if b.kind == &"parallel" and b.target: focus = b.center
	if view == "merge":
		for z in map.zones:
			if z.type == &"narrow": focus = z.center
	match view:
		"top":
			cam.projection = Camera3D.PROJECTION_ORTHOGONAL
			cam.size = maxf(map.bounds.size.y, map.bounds.size.x * 0.5625) * 1.02
			cam.position = Vector3(map.bounds.get_center().x, 300, map.bounds.get_center().y)
			cam.rotation_degrees = Vector3(-90, 0, 0)
		"street":
			var p := map.lane_pos(map.start_lane, map.start_s)
			var d := map.lane_dir(map.start_lane, map.start_s)
			cam.position = p + Vector3(0, 1.25, 0)
			cam.look_at(p + d * 30.0 + Vector3(0, 0.6, 0))
			cam.fov = 70
		"drive":
			var lid := int(OS.get_environment("WV_LANE"))
			var l := map.lanes[lid]
			var p := map.lane_pos(lid, l.length - 38.0)
			var d := map.lane_dir(lid, l.length - 38.0)
			cam.position = p + Vector3(0, 1.25, 0)
			cam.look_at(p + d * 30.0 + Vector3(0, 0.3, 0))
			cam.fov = 70
		_:
			cam.position = focus + Vector3(26, 34, 30)
			cam.look_at(focus)
			cam.fov = 55

func _post(pos: Vector3, yaw: float, c: Color) -> void:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(0.6, 0.6, 0.08)
	mi.mesh = bm
	var mat := StandardMaterial3D.new()
	mat.albedo_color = c
	mi.material_override = mat
	mi.position = pos + Vector3(0, 2.3, 0)
	mi.rotation.y = yaw
	add_child(mi)
	var pole := MeshInstance3D.new()
	var pm := BoxMesh.new()
	pm.size = Vector3(0.07, 2.2, 0.07)
	pole.mesh = pm
	pole.position = pos + Vector3(0, 1.1, 0.0)
	add_child(pole)
	# small nub on the face side (+Z rotated by yaw)
	var nub := MeshInstance3D.new()
	var nm := BoxMesh.new()
	nm.size = Vector3(0.2, 0.2, 0.2)
	nub.mesh = nm
	nub.position = pos + Vector3(0, 2.3, 0) + Vector3(0, 0, 0.15).rotated(Vector3.UP, yaw)
	add_child(nub)
