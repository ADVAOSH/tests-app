extends Node3D
## Scenery test view. Extra user arg (4th) picks the camera: street | street2 | aerial | park | bay
func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	var mode := args[3] if args.size() > 3 else "street"
	var sd := int(args[4]) if args.size() > 4 else 7
	var frac := float(args[5]) if args.size() > 5 else 0.45
	var map := WorldGen.generate(sd, &"city")
	var has_school := false
	for z in map.zones:
		if z.type == &"school": has_school = true
	if not has_school and not map.lanes.is_empty():
		var sz := RoadMap.Zone.new()
		sz.id = map.zones.size(); sz.type = &"school"; sz.size = Vector2(8, 40)
		sz.center = map.lane_pos(map.start_lane, map.lanes[map.start_lane].length * 0.75)
		map.zones.append(sz)
	var t0 := Time.get_ticks_msec()
	var sc := Scenery.build(map, sd)
	print("scenery build ms: ", Time.get_ticks_msec() - t0)
	add_child(sc)
	_test_ground(map)
	print("scenery triangles=", sc.get_meta("triangles", 0), " draw_calls~=", sc.get_meta("draw_calls", 0),
		" buildings=", sc.get_meta("buildings", 0), " ", sc.get_meta("stats", ""), " solids=", get_tree().get_nodes_in_group("solid").size())
	var cam := Camera3D.new()
	cam.fov = 70.0
	cam.far = 600.0
	add_child(cam)
	var lane := map.start_lane
	var s := map.start_s + 20.0
	if mode == "street2" or mode == "aerial2" or mode == "side":
		s = map.lanes[lane].length * frac
	elif mode == "bay" and not map.bays.is_empty():
		for b in map.bays:
			if b.target:
				var pr := map.project(b.center, Vector3.ZERO, 12.0)
				if not pr.is_empty():
					lane = pr["lane"]; s = maxf(float(pr["s"]) - 16.0, 0.0)
	var p := map.lane_pos(lane, s)
	var d := map.lane_dir(lane, s)
	if mode == "aerial2":
		cam.position = p + Vector3(0, 32, 0) - d * 38.0 + d.cross(Vector3.UP) * 6.0
		cam.look_at(p + d * 12.0)
	elif mode == "bay":
		cam.position = p + Vector3(0, 4.0, 0) + d * 4.0
		cam.look_at(p + d * 16.0 + d.cross(Vector3.UP) * 3.0)
	elif mode == "aerial":
		var c := map.bounds.get_center()
		cam.position = p + Vector3(40, 70, 60)
		cam.look_at(p + d * 60.0)
	elif mode == "side":
		cam.position = p + Vector3(0, 9, 0) - d * 5.0
		cam.look_at(p + d * 30.0 + d.cross(Vector3.UP) * 18.0 + Vector3(0, 6, 0))
	else:
		cam.position = p + Vector3(0, 1.2, 0)
		cam.look_at(cam.position + d * 10.0 + Vector3(0, 0.6, 0))
	cam.make_current()

func _test_ground(map: RoadMap) -> void:
	var mb := SceneryMB.new()
	var b := map.bounds.grow(200.0)
	var c := b.get_center()
	mb.face(Vector3(c.x, 0.14, c.y), Vector3.RIGHT, Vector3.FORWARD, b.size.x, b.size.y, Color("b9b4aa"))
	for l in map.lanes:
		for i in range(l.points.size() - 1):
			var a := l.points[i]
			var e := l.points[i + 1]
			var r := (e - a).normalized().cross(Vector3.UP) * (l.width * 0.5 + 0.02)
			mb.quad(a - r + Vector3(0, 0.145, 0), a + r + Vector3(0, 0.145, 0), e + r + Vector3(0, 0.145, 0), e - r + Vector3(0, 0.145, 0), Vector3.UP, Color("3a3d45"), Color("3a3d45"))
	for bay in map.bays:
		mb.xf = Transform3D(Basis(Vector3.UP, bay.yaw), bay.center + Vector3(0, 0.146, 0))
		mb.face(Vector3.ZERO, Vector3.RIGHT, Vector3.FORWARD, bay.size.x, bay.size.y, Color("464a53"))
	var mi := MeshInstance3D.new()
	mi.mesh = mb.commit()
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	mi.material_override = m
	add_child(mi)
