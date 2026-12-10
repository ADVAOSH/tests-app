extends SceneTree
## Headless smoke test for Scenery: builds for a few seeds / presets + degenerate maps, prints budgets.
func _initialize() -> void:
	var ok := true
	for preset: StringName in [&"city", &"parking", &"roundabout"]:
		for sd in [1, 7]:
			var map := WorldGen.generate(sd, preset)
			var t0 := Time.get_ticks_msec()
			var sc := Scenery.build(map, sd)
			var ms := Time.get_ticks_msec() - t0
			root.add_child(sc)
			var solids := 0
			var bad := 0
			var on_lane := 0
			for n in sc.find_children("*", "Node3D", true, false):
				if (n as Node).is_in_group("solid"):
					solids += 1
					if not (n as Node).has_meta("half_extents"): bad += 1
			var geo := sc.find_children("*", "GeometryInstance3D", true, false).size()
			var tris: int = sc.get_meta("triangles", 0)
			print("%s seed %d: %d ms, merged tris=%d, merged draws~=%d, geometry nodes (incl. parked cars)=%d, buildings=%d, solids=%d" % [preset, sd, ms, tris, sc.get_meta("draw_calls", 0), geo, sc.get_meta("buildings", 0), solids])
			print("   ", sc.get_meta("stats", ""))
			if bad > 0 or tris > 125000: ok = false
			# determinism
			var sc2 := Scenery.build(map, sd)
			if sc2.get_meta("triangles", 0) != tris: ok = false; print("  NOT deterministic")
			sc2.free()
			sc.queue_free()
	var e := Scenery.build(RoadMap.new(), 3)
	print("empty map children: ", e.get_child_count())
	e.free()
	var n2 := Scenery.build(null, 3)
	n2.free()
	print("SCENERY TEST ", "OK" if ok else "FAILED")
	quit()
