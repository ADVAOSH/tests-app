extends SceneTree
## Headless validity test for WorldGen: seeds 1..20, all presets.

var fails := 0

func _fail(ctx: String, msg: String) -> void:
	fails += 1
	if fails < 40: print("FAIL [", ctx, "] ", msg)

func _initialize() -> void:
	var presets: Array[StringName] = [&"city", &"quiet", &"junctions", &"roundabout", &"lanes", &"parking"]
	var t0 := Time.get_ticks_msec()
	for preset in presets:
		var stats := {}
		for sd in range(1, 21):
			var m := WorldGen.generate(sd, preset)
			_check(m, "%s/%d" % [preset, sd], stats)
			if sd == 1:
				var m2 := WorldGen.generate(sd, preset)
				if m2.lanes.size() != m.lanes.size() or m2.signs.size() != m.signs.size() or m2.lanes[m.lanes.size() - 1].points != m.lanes[m.lanes.size() - 1].points:
					_fail(String(preset), "not deterministic")
				var m3 := WorldGen.generate(sd + 1, preset)
				if m3.bounds == m.bounds and m3.lanes.size() == m.lanes.size(): _fail(String(preset), "seeds look identical")
				var node := RoadBuilder.build(m)
				print(preset, ": lanes=", m.lanes.size(), " junctions=", m.junctions.size(), " zones=", m.zones.size(), " signs=", m.signs.size(),
					" lights=", m.lights.size(), " bays=", m.bays.size(), " blocks=", m.blocks.size(), " bounds=", m.bounds.size, " tris=", node.get_meta(&"triangles"))
				node.free()
		print("   kinds over 20 seeds: ", stats)
	print("time ms: ", Time.get_ticks_msec() - t0)
	print("WORLD TEST ", "OK" if fails == 0 else "FAILED (%d)" % fails)
	quit(0 if fails == 0 else 1)

func _check(m: RoadMap, ctx: String, stats: Dictionary) -> void:
	var n := m.lanes.size()
	if n == 0:
		_fail(ctx, "no lanes")
		return
	for l in m.lanes:
		if l.points.size() < 2: _fail(ctx, "lane %d too few points" % l.id)
		if l.next.is_empty(): _fail(ctx, "lane %d (%s) has no next" % [l.id, l.kind])
		if l.prev.is_empty(): _fail(ctx, "lane %d (%s) has no prev" % [l.id, l.kind])
		for i in range(1, l.points.size()):
			if l.points[i].distance_to(l.points[i - 1]) > 2.001:
				_fail(ctx, "lane %d spacing %.2f" % [l.id, l.points[i].distance_to(l.points[i - 1])])
				break
		for nx in l.next:
			if nx < 0 or nx >= n:
				_fail(ctx, "bad next")
				continue
			var o := m.lanes[nx]
			if not o.prev.has(l.id): _fail(ctx, "asymmetric link %d->%d" % [l.id, nx])
			var gap := l.points[l.points.size() - 1].distance_to(o.points[0])
			if gap > 0.5: _fail(ctx, "gap %.2f between %d(%s) and %d(%s)" % [gap, l.id, l.kind, nx, o.kind])
			var d0 := m.lane_dir(l.id, l.length)
			var d1 := m.lane_dir(nx, 0.0)
			if d0.dot(d1) < 0.8: _fail(ctx, "kink between %d and %d (dot %.2f)" % [l.id, nx, d0.dot(d1)])
		for pv in l.prev:
			if not m.lanes[pv].next.has(l.id): _fail(ctx, "asymmetric prev")
		for side: int in [l.left, l.right]:
			if side >= n: _fail(ctx, "bad neighbour")
		if l.left >= 0 and m.lanes[l.left].right != l.id: _fail(ctx, "left/right mismatch")
		if l.kind == &"drive" or l.kind == &"parking":
			if l.control == &"light":
				if l.light_id < 0 or l.light_id >= m.lights.size(): _fail(ctx, "lane %d bad light id" % l.id)
			if l.junction_id >= m.junctions.size(): _fail(ctx, "bad junction id")
			if l.junction_id >= 0 and not m.junctions[l.junction_id].incoming.has(l.id): _fail(ctx, "lane not in junction.incoming")
			if not (l.speed_limit in [30, 50, 70]): _fail(ctx, "odd speed")
		else:
			if l.junction_id < 0 or l.junction_id >= m.junctions.size(): _fail(ctx, "inner lane w/o junction")
			if l.kind == &"connector" and not (l.turn in [&"S", &"L", &"R"]): _fail(ctx, "connector w/o turn")
	for j in m.junctions:
		stats[j.kind] = int(stats.get(j.kind, 0)) + 1
		for id in j.incoming + j.outgoing + j.inner:
			if id < 0 or id >= n: _fail(ctx, "junction bad lane id")
		if j.incoming.is_empty() or j.outgoing.is_empty() or j.inner.is_empty(): _fail(ctx, "empty junction %d" % j.id)
	for i in m.lights.size():
		var lt := m.lights[i]
		if lt.id != i: _fail(ctx, "light id")
		if lt.junction_id < 0 or lt.junction_id >= m.junctions.size(): _fail(ctx, "light junction")
		if not (lt.group in [0, 1]): _fail(ctx, "light group")
	for z in m.zones:
		if z.data.has("lane") and (int(z.data.lane) < 0 or int(z.data.lane) >= n): _fail(ctx, "zone lane ref")
		if z.data.has("junction") and int(z.data.junction) >= m.junctions.size(): _fail(ctx, "zone junction ref")
		if z.type == &"stop_line":
			var pr := m.project_on(int(z.data.lane), z.center)
			if float(pr.dist) > 0.3: _fail(ctx, "stop line off its lane")
	for s in m.signs:
		if s.data.has("lane") and (int(s.data.lane) < 0 or int(s.data.lane) >= n): _fail(ctx, "sign lane ref")
		if not m.bounds.has_point(Vector2(s.pos.x, s.pos.z)): _fail(ctx, "sign out of bounds")
		# sign must be on a sidewalk, i.e. not on any lane
		var pr := m.project(s.pos, Vector3.ZERO, 6.0)
		if not pr.is_empty():
			var ln := m.lanes[int(pr.lane)]
			if float(pr.dist) < ln.width * 0.5 and ln.kind != &"connector": _fail(ctx, "sign %s stands on lane %d" % [s.type, ln.id])
	for b in m.blocks:
		if b.size.x <= 0.0 or b.size.y <= 0.0: _fail(ctx, "bad block")
		for l in m.lanes:
			if b.has_point(Vector2(l.points[0].x, l.points[0].z)):
				_fail(ctx, "lane %d starts inside a block" % l.id)
				break
	if m.start_lane < 0 or m.start_lane >= n: _fail(ctx, "start lane")
	elif m.lanes[m.start_lane].kind != &"drive": _fail(ctx, "start lane kind")
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	for k in 5:
		var route := m.random_route(m.start_lane, 1500.0, rng)
		var total := 0.0
		for id in route: total += m.lanes[id].length
		if total < 1500.0: _fail(ctx, "route only %.0f m" % total)
	# reachability: every lane reachable from start
	var seen := {m.start_lane: true}
	var stack: Array[int] = [m.start_lane]
	while not stack.is_empty():
		var cur: int = stack.pop_back()
		for nx in m.lanes[cur].next:
			if not seen.has(nx):
				seen[nx] = true
				stack.append(nx)
	if seen.size() != n: _fail(ctx, "only %d/%d lanes reachable from start" % [seen.size(), n])
	# preset content
	var types := {}
	for z in m.zones: types[z.type] = true
	for s in m.signs: types[s.type] = true
	var need: Array[StringName] = [&"junction", &"crosswalk"]
	match m.preset:
		&"city": need.append_array([&"roundabout", &"stop_line", &"no_stopping", &"school", &"narrow", &"lane_merge", &"no_entry", &"one_way", &"stop", &"yield", &"speed_30", &"speed_70", &"priority_road"])
		&"roundabout": need.append(&"roundabout")
		&"lanes": need.append_array([&"narrow", &"lane_merge", &"no_entry", &"one_way", &"speed_70"])
		&"junctions": need.append_array([&"stop", &"yield", &"stop_line"])
	for t in need:
		if not types.has(t): _fail(ctx, "missing %s" % t)
	if m.preset == &"city" or m.preset == &"parking":
		var tp := 0
		var tq := 0
		for b in m.bays:
			if b.target and b.kind == &"parallel": tp += 1
			if b.target and b.kind == &"perpendicular": tq += 1
			if b.target and b.occupied: _fail(ctx, "target bay occupied")
		if tq != 1: _fail(ctx, "perpendicular targets = %d" % tq)
		if m.preset == &"parking" and tp != 1: _fail(ctx, "parallel targets = %d" % tp)
	if (m.preset == &"city" or m.preset == &"junctions" or m.preset == &"lanes") and m.lights.is_empty(): _fail(ctx, "no lights")
