extends SceneTree
## Junction scenarios on a hand-built map (independent of WorldGen): stop sign, indicator, mirrors, lights.
const FakePlayer := preload("res://tests/examiner_fake_player.gd")
var _fails := 0
var _checks: Array = []

func _check(cond: bool, what: String) -> void:
	print(("  ok   " if cond else "  FAIL ") + what)
	if not cond: _fails += 1

func _map(control: StringName) -> RoadMap:
	var m := RoadMap.new()
	var a := RoadMap.Lane.new()
	for i in 61: a.points.append(Vector3(1.65, 0, -i * 2.0))          # north, 120 m
	a.control = control; a.junction_id = 0; a.light_id = 0 if control == &"light" else -1
	var c := RoadMap.Lane.new(); c.kind = &"connector"; c.turn = &"R"; c.junction_id = 0
	for i in 10:
		var ang := float(i) / 9.0 * PI * 0.5
		c.points.append(Vector3(1.65 + 5.0 - cos(ang) * 5.0, 0, -120.0 - sin(ang) * 5.0))
	var b := RoadMap.Lane.new()
	for i in 61: b.points.append(Vector3(6.65 + i * 2.0, 0, -125.0))   # east
	m.add_lane(a); m.add_lane(c); m.add_lane(b)
	m.link(0, 1); m.link(1, 2)
	var j := RoadMap.Junction.new(); j.id = 0; j.center = Vector3(0, 0, -126); j.kind = control if control != &"" else &"plain"
	j.incoming = [0]; j.outgoing = [2]; j.inner = [1]
	m.junctions.append(j)
	var lt := RoadMap.LightSpec.new(); lt.id = 0; lt.group = 0
	m.lights.append(lt)
	m.rebuild_index()
	return m

## drives A -> C -> B. opts: stop (full stop before the line), signal, mirror
func _run(control: StringName, opts: Dictionary, sim_time_at_line: float = 5.0) -> Array:
	var m := _map(control)
	var game: Node = root.get_node("Game")
	var p: Node3D = FakePlayer.new(); root.add_child(p)
	var ex: Node = (load("res://examiner/examiner.gd") as GDScript).new(); root.add_child(ex)
	ex.call("setup", m, p, {"id": &"t", "minutes": 5, "is_test": false})
	var seq := [0, 1, 2]
	var k := 0
	var s := 5.0
	var dt := 0.05
	var v := 8.0
	var stopped_for := 0.0
	var t := 0.0
	# time the arrival at the line (front at s = 117.9)
	game.set("sim_time", sim_time_at_line - (117.9 - 5.0 - 2.1 + 2.1) / v)
	_checks.clear()
	while t < 60.0:
		var lane: RoadMap.Lane = m.lanes[seq[k]]
		var tv := v
		if k == 0 and opts.get("stop", false) and s > 116.5 and stopped_for < 1.5:
			tv = 0.0; stopped_for += dt
		if k == 0 and s > 60.0:
			if opts.get("signal", false): p.set("signal_dir", 1)
			if opts.get("mirror", false) and s < 75.0: p.set("look", &"mirror_right")
			else: p.set("look", &"front")
		if k == 2: p.set("signal_dir", 0)
		s += tv * dt
		if s >= lane.length and k < 2:
			s -= lane.length; k += 1; lane = m.lanes[seq[k]]
		if k == 2 and s > 60.0: break
		p.position = m.lane_pos(lane.id, s)
		p.set("fwd", m.lane_dir(lane.id, s))
		p.set("lane", m.project_on(lane.id, p.position))
		p.set("speed", tv)
		p.set("odometer", float(p.get("odometer")) + tv * dt)
		game.set("sim_time", float(game.get("sim_time")) + dt)
		ex.call("tick", dt)
		t += dt
	var ids: Array = (ex.get("faults") as Array).map(func(f: Dictionary) -> StringName: return f.id)
	var route: Array = ex.get("route")
	ex.free(); p.free()
	return [ids, route]

func _initialize() -> void:
	var bus: Node = root.get_node("Bus")
	var instr: Array = []
	var lists: Array = []
	bus.connect("instruction", func(t: String, k: StringName) -> void: instr.append(t))
	bus.connect("checklist_changed", func(t: String, items: Array) -> void: lists.append([t, items]))
	var r := _run(&"stop", {"stop": true, "signal": true, "mirror": true})
	_check((r[0] as Array).is_empty(), "stop + signal + mirror: clean " + str(r[0]))
	_check(instr.has("בצומת הקרוב פנה ימינה"), "right-turn instruction given: " + str(instr))
	_check(lists.any(func(l: Array) -> bool: return l[0] == "לפני הפנייה ימינה"), "turn checklist shown")
	_check(lists.size() > 0 and (lists[lists.size() - 1][1] as Array).is_empty(), "checklist cleared at the end")
	_check(instr.any(func(t: String) -> bool: return t.contains("עצירה מלאה") or t.contains("פנייה ימינה יפה")), "praise given")
	r = _run(&"stop", {"signal": true, "mirror": true})
	_check(r[0] == [&"stop_sign"], "rolling the stop sign: " + str(r[0]))
	r = _run(&"stop", {"stop": true})
	_check(r[0] == [&"no_signal"], "no indicator + no mirror = ONE light fault: " + str(r[0]))
	r = _run(&"stop", {"stop": true, "signal": true})
	_check(r[0] == [&"no_mirror"], "no mirror: " + str(r[0]))
	r = _run(&"light", {"signal": true, "mirror": true}, 5.0)
	_check((r[0] as Array).is_empty(), "green light: clean " + str(r[0]))
	r = _run(&"light", {"signal": true, "mirror": true}, 15.0)
	_check((r[0] as Array).is_empty(), "blinking green: clean " + str(r[0]))
	r = _run(&"light", {"signal": true, "mirror": true}, 26.0)
	_check(r[0] == [&"red_light"], "red light: " + str(r[0]))
	r = _run(&"light", {"signal": true, "mirror": true}, 19.9)
	_check(r[0] == [&"yellow_light"], "late yellow (could have stopped): " + str(r[0]))
	r = _run(&"light", {"signal": true, "mirror": true}, 17.3)
	_check((r[0] as Array).is_empty(), "yellow too close to stop: clean " + str(r[0]))
	print("EXAMINER JUNCTION TEST ", "PASSED" if _fails == 0 else "FAILED (%d)" % _fails)
	quit(1 if _fails > 0 else 0)
