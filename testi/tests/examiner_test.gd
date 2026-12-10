extends SceneTree
## Headless examiner test: fake player driven along a lane of WorldGen.generate(1).

const FakePlayer := preload("res://tests/examiner_fake_player.gd")
var _fails := 0
var _finished: Array = []
var _instr: Array = []

func _check(cond: bool, what: String) -> void:
	print(("  ok   " if cond else "  FAIL ") + what)
	if not cond: _fails += 1

func _make(map: RoadMap, lesson: Dictionary) -> Array:
	var p: Node3D = FakePlayer.new()
	root.add_child(p)
	var ex: Node = (load("res://examiner/examiner.gd") as GDScript).new()
	root.add_child(ex)
	ex.call("setup", map, p, lesson)
	return [ex, p]

func _place(map: RoadMap, p: Node3D, lane_id: int, s: float) -> void:
	p.position = map.lane_pos(lane_id, s)
	p.set("fwd", map.lane_dir(lane_id, s))
	p.set("lane", map.project_on(lane_id, p.position))

## drive along one lane at `kmh` from s0 for `secs` (stops before the lane end)
func _drive(ex: Node, map: RoadMap, p: Node3D, lane_id: int, s0: float, kmh: float, secs: float) -> float:
	var dt := 0.05
	var s := s0
	var v := kmh / 3.6
	var max_s: float = map.lanes[lane_id].length - 45.0
	var t := 0.0
	while t < secs and s < max_s:
		s += v * dt
		p.set("speed", v)
		p.set("odometer", float(p.get("odometer")) + v * dt)
		_place(map, p, lane_id, s)
		ex.call("tick", dt)
		t += dt
	return s

func _longest_lane(map: RoadMap) -> int:
	var best := map.start_lane
	var bl := 0.0
	for l in map.lanes:
		if l.kind == &"drive" and l.length > bl:
			bl = l.length; best = l.id
	return best

func _initialize() -> void:
	var bus: Node = root.get_node_or_null("Bus")
	var game: Node = root.get_node_or_null("Game")
	_check(bus != null and game != null, "autoloads present")
	bus.connect("drive_finished", func(s: Dictionary) -> void: _finished.append(s))
	bus.connect("instruction", func(t: String, k: StringName) -> void: _instr.append([t, k]))
	var map := WorldGen.generate(1)
	var lid := _longest_lane(map)
	var limit := float(map.lanes[lid].speed_limit)
	print("lane ", lid, " length ", map.lanes[lid].length, " limit ", limit)
	var practice := {"id": &"t", "minutes": 5}
	var test := {"id": &"t", "minutes": 12, "is_test": true}

	print("clean driving at the limit")
	var a := _make(map, test)
	var ex: Node = a[0]
	var s_end := _drive(ex, map, a[1], lid, 5.0, limit, 14.0)
	var f1: Array = ex.get("faults")
	_check(f1.is_empty(), "no faults (got %s)" % str(f1.map(func(f: Dictionary) -> StringName: return f.id)))
	_check((ex.get("route") as Array).size() >= 1, "route planned")
	var sm: Dictionary = ex.call("summary")
	_check(sm.passed == true and sm.stopped == false and sm.title == "עברת את הטסט", "clean summary passes: " + str(sm.title))
	for k: String in ["passed", "stopped", "light", "severe", "faults", "duration", "distance", "title", "good"]:
		_check(sm.has(k), "summary has " + k)
	_check(sm.good is Array and sm.faults is Array and sm.distance > 50.0 and sm.duration > 5.0, "summary values sane")
	ex.free(); a[1].free()

	print("30 km/h over the limit for 5 s (after the grace period)")
	a = _make(map, practice)
	ex = a[0]
	var s2 := _drive(ex, map, a[1], lid, 5.0, limit, 7.0)
	s2 = _drive(ex, map, a[1], lid, s2, limit + 30.0, 5.0)
	var ids: Array = (ex.get("faults") as Array).map(func(f: Dictionary) -> StringName: return f.id)
	_check(ids.has(&"speeding_severe") or ids.has(&"speeding"), "speeding fault recorded: " + str(ids))
	_check(ids.size() == 1, "exactly one fault for one incident")
	_check(_finished.is_empty(), "practice drive not stopped by speeding")
	ex.free(); a[1].free()

	print("pedestrian collision")
	a = _make(map, practice)
	ex = a[0]
	_drive(ex, map, a[1], lid, 5.0, limit * 0.6, 1.0)
	var ped := Node3D.new()
	ped.add_to_group("npc"); ped.add_to_group("pedestrian")
	root.add_child(ped)
	bus.emit_signal("collision", ped)
	var fl: Array = ex.get("faults")
	_check(fl.size() == 1 and fl[0].severity == 2 and fl[0].id == &"hit_pedestrian", "STOP fault on pedestrian hit")
	_drive(ex, map, a[1], lid, 30.0, 0.0, 2.0)
	_check(_finished.size() == 1, "drive_finished emitted once (%d)" % _finished.size())
	if _finished.size() > 0:
		var fs: Dictionary = _finished[0]
		_check(fs.passed == false and fs.stopped == true and fs.title != "", "summary: failed + stopped, title " + str(fs.title))
	ex.free(); a[1].free()

	print("object collision in a test stops it; in practice it does not")
	_finished.clear()
	a = _make(map, test)
	ex = a[0]
	_drive(ex, map, a[1], lid, 5.0, limit, 2.0)
	var car := Node3D.new(); car.add_to_group("npc"); root.add_child(car)
	bus.emit_signal("collision", car)
	bus.emit_signal("collision", car)
	_drive(ex, map, a[1], lid, 40.0, 0.0, 2.0)
	_check((ex.get("faults") as Array).size() == 1 and _finished.size() == 1, "one STOP, finished once")
	ex.free(); a[1].free()

	print("parking lesson")
	_finished.clear()
	var pmap := WorldGen.generate(1, &"parking")
	var bay: RoadMap.ParkingBay = null
	for b in pmap.bays:
		if b.target: bay = b
	if bay != null:
		a = _make(pmap, {"id": &"p", "minutes": 0, "parking": bay.kind})
		ex = a[0]
		var p: Node3D = a[1]
		p.position = bay.center
		p.set("fwd", Vector3.FORWARD.rotated(Vector3.UP, bay.yaw))
		p.set("lane", {})
		p.set("gear", &"P")
		for i in 160: ex.call("tick", 0.05)
		_check(_finished.size() == 1, "parking judged and finished")
		if _finished.size() > 0:
			print("    parking summary: ", _finished[0].title, " faults=", (_finished[0].faults as Array).map(func(f: Dictionary) -> StringName: return f.id), " good=", _finished[0].good)
			_check(_finished[0].severe == 0, "centred parking has no severe fault")
		ex.free(); p.free()
	else:
		print("  (no target bay in map, skipped)")

	print("instructions seen: ", _instr.size())
	print("EXAMINER TEST ", "PASSED" if _fails == 0 else "FAILED (%d)" % _fails)
	quit(1 if _fails > 0 else 0)
