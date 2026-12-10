extends SceneTree
## Headless traffic soak test: 120 simulated seconds, static fake player.
func _obb_overlap(a: Npc, b: Npc) -> bool:
	var ha := a.half_extents - Vector2(0.12, 0.12)
	var hb := b.half_extents - Vector2(0.12, 0.12)
	var d := b.position - a.position
	d.y = 0.0
	if d.length() > ha.length() + hb.length(): return false
	var axes: Array[Vector3] = [a.dir, a.dir.cross(Vector3.UP), b.dir, b.dir.cross(Vector3.UP)]
	for ax in axes:
		var ra := absf(ax.dot(a.dir)) * ha.y + absf(ax.dot(a.dir.cross(Vector3.UP))) * ha.x
		var rb := absf(ax.dot(b.dir)) * hb.y + absf(ax.dot(b.dir.cross(Vector3.UP))) * hb.x
		if absf(d.dot(ax)) > ra + rb: return false
	return true

func _run(p_seed: int, preset: StringName, moving: bool) -> int:
	var map: RoadMap = load("res://tests/traffic_fake_map.gd").build() if preset == &"fake" else WorldGen.generate(p_seed, preset)
	var fails := 0
	if map == null:
		print("  no map"); return 0
	var player := Node3D.new()
	root.add_child(player)
	var route: Array[int] = []
	var rr := RandomNumberGenerator.new()
	rr.seed = p_seed
	if not map.lanes.is_empty():
		var sl := clampi(map.start_lane, 0, map.lanes.size() - 1)
		player.position = map.lane_pos(sl, map.start_s)
		var d := map.lane_dir(sl, map.start_s)
		player.rotation.y = atan2(-d.x, -d.z)
		route = map.random_route(sl, 2500.0, rr)
	var t := Traffic.new()
	t.auto_step = false
	root.add_child(t)
	t.setup(map, player, p_seed, 1.0, true)
	var dt := 1.0 / 30.0
	var overlaps := 0
	var off_lane := 0
	var max_stuck := 0.0
	var max_n := 0
	var moved := 0.0
	var ri := 0
	var ps := map.start_s
	var ev := {}
	var ped_cross := 0
	for i in int(120.0 / dt):
		if moving and not route.is_empty():
			# fake player driving its route at ~36 km/h (ignores everything: worst case for NPCs)
			ps += 10.0 * dt
			while ri < route.size() - 1 and ps > map.lanes[route[ri]].length:
				ps -= map.lanes[route[ri]].length
				ri += 1
			ps = minf(ps, map.lanes[route[ri]].length)
			player.position = map.lane_pos(route[ri], ps)
			var pd := map.lane_dir(route[ri], ps)
			player.rotation.y = atan2(-pd.x, -pd.z)
		t.step(dt, float(i) * dt)
		if t._ev_kind != &"": ev[t._ev_kind] = true
		max_n = maxi(max_n, t.vehicles.size())
		for a in t.vehicles:
			moved += a.speed * dt
			max_stuck = maxf(max_stuck, a.stuck)
			if a.stuck > 45.0 and a.stuck < 45.0 + dt * 1.5:
				var al := map.lanes[a.lane_id]
				print("   stuck45 t=%.0f %s l%d(%s ctl=%s next=%d) s=%.1f/%.1f dbg=%s wait=%.1f claim=%d static=%s dP=%.0f" % [i * dt, a.kind, a.lane_id, al.kind, al.control, a.next_lane, a.s, al.length, a.dbg, a.wait, a.claim, a.blocked_by_static, a.position.distance_to(player.position)])
			if a.lane_id < 0 or a.lane_id >= map.lanes.size() or a.s < -0.01 or a.s > map.lanes[a.lane_id].length + 0.01:
				off_lane += 1
			elif a.position.distance_to(map.lane_pos(a.lane_id, a.s)) > absf(a.lat) + 0.05 + 0.5:
				off_lane += 1
			if not a.is_in_group(&"npc"): fails += 1
			for b in t.vehicles:
				if a.get_instance_id() < b.get_instance_id() and _obb_overlap(a, b):
					overlaps += 1
					if overlaps <= 3:
						print("   overlap t=%.1f %s(l%d s%.1f lat%.1f %s) x %s(l%d s%.1f lat%.1f %s)" % [i * dt, a.kind, a.lane_id, a.s, a.lat, map.lanes[a.lane_id].kind, b.kind, b.lane_id, b.s, b.lat, map.lanes[b.lane_id].kind])
		for p in t.peds:
			if p.crossing_zone >= 0: ped_cross += 1
			if p.lane_id != -1 or not p.is_in_group(&"pedestrian"): fails += 1
	print("  seed %d %s moving=%s: lanes=%d max_npc=%d peds=%d driven=%.0fm overlaps=%d off_lane=%d max_stuck=%.1fs events=%s ped_cross_frames=%d" % [
		p_seed, preset, moving, map.lanes.size(), max_n, t.peds.size(), moved, overlaps, off_lane, max_stuck, ev.keys(), ped_cross])
	if overlaps > 0: fails += 1
	if off_lane > 0: fails += 1
	if max_stuck > Traffic.STUCK_LIMIT + 1.0: fails += 1
	if max_n > Traffic.MAX_VEHICLES + 1: fails += 1
	t.queue_free()
	player.queue_free()
	return fails

func _initialize() -> void:
	var fails := 0
	# kit sanity
	for k: StringName in [&"car", &"hatch", &"van", &"truck", &"bus", &"moto", &"scooter", &"taxi"]:
		var v := VehicleKit.make(k, Color(0.5, 0.2, 0.2))
		var aabb := (v as MeshInstance3D).mesh.get_aabb()
		var sz := VehicleKit.size(k)
		if absf(aabb.position.y) > 0.05 or aabb.size.z > sz.y * 2.0 + 0.3 or aabb.size.z < sz.y * 2.0 - 0.5:
			print("  kit size mismatch ", k, " ", aabb, " ", sz); fails += 1
		v.free()
	# empty map must not crash
	var empty := Traffic.new()
	root.add_child(empty)
	empty.auto_step = false
	empty.setup(RoadMap.new(), Node3D.new(), 1, 1.0, true)
	empty.step(0.1)
	empty.queue_free()
	for cfg: Array in [[11, &"fake", false], [12, &"fake", true], [13, &"fake", true], [14, &"fake", false], [1, &"city", false], [2, &"city", true], [3, &"city", true], [4, &"roundabout", true], [5, &"junctions", true], [6, &"lanes", true], [7, &"quiet", false]]:
		fails += _run(cfg[0], cfg[1], cfg[2])
	print("TRAFFIC TEST ", "PASSED" if fails == 0 else "FAILED (%d)" % fails)
	quit(1 if fails > 0 else 0)
