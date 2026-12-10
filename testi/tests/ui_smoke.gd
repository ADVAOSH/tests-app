extends SceneTree
## Headless logic test for the HUD: multi-touch routing, look drag, signals, gear, pause.

func _touch(i: int, pos: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = i; e.position = pos; e.pressed = down
	root.push_input(e, true)

func _drag(i: int, pos: Vector2, rel: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = i; e.position = pos; e.relative = rel
	root.push_input(e, true)

func _initialize() -> void:
	var ctl: Variant = root.get_node("Ctl")
	var holder := Node.new()
	root.add_child(holder)
	var player := Node3D.new()
	holder.add_child(player)
	var hud: Control = (load("res://ui/hud.tscn") as PackedScene).instantiate()
	holder.add_child(hud)
	hud.call("setup", player, null)
	for i in 3: await process_frame
	var sz: Vector2 = root.get_visible_rect().size
	var gas := Vector2(sz.x - 80, sz.y - 100)
	var steer_r := Vector2(240, sz.y - 90)
	_touch(0, gas, true)
	_touch(1, steer_r, true)
	_touch(2, Vector2(sz.x * 0.5, 300), true)
	_drag(2, Vector2(sz.x * 0.5 + 100, 300), Vector2(100, 0))
	for i in 30: await process_frame
	var ok := true
	if ctl.touch_throttle < 0.5: ok = false; print("FAIL throttle ", ctl.touch_throttle)
	if ctl.touch_steer < 0.5: ok = false; print("FAIL steer ", ctl.touch_steer)
	if ctl.look_drag.x < 10.0: ok = false; print("FAIL look ", ctl.look_drag)
	_touch(2, Vector2(sz.x * 0.5 + 100, 300), false)
	_touch(1, steer_r, false)
	for i in 30: await process_frame
	if ctl.touch_throttle < 0.9 or absf(ctl.touch_steer) > 0.01: ok = false; print("FAIL hold/release ", ctl.touch_throttle, ctl.touch_steer)
	if ctl.look_drag.x < 10.0: ok = false; print("FAIL look snapped back")
	_touch(0, gas, false)
	_touch(0, Vector2(sz.x - 80, sz.y - 270), true); _touch(0, Vector2(sz.x - 80, sz.y - 270), false)
	if ctl.signal_dir != 1: ok = false; print("FAIL signal ", ctl.signal_dir)
	_touch(0, Vector2(sz.x * 0.5 - 40, sz.y - 50), true); _touch(0, Vector2(sz.x * 0.5 - 40, sz.y - 50), false)
	if ctl.gear != &"R": ok = false; print("FAIL gear ", ctl.gear)
	_touch(0, Vector2(sz.x * 0.5 + 115, sz.y - 50), true); _touch(0, Vector2(sz.x * 0.5 + 115, sz.y - 50), false)
	if ctl.look_drag != Vector2.ZERO: ok = false; print("FAIL recenter ", ctl.look_drag)
	_touch(0, Vector2(50, 45), true); _touch(0, Vector2(50, 45), false)
	if not paused: ok = false; print("FAIL pause")
	hud.call("_resume")
	if paused: ok = false; print("FAIL resume")
	# report + menu instantiate without errors
	var rep: Control = (load("res://ui/report.tscn") as PackedScene).instantiate()
	rep.call("show_summary", {"passed": true, "stopped": false, "light": 0, "severe": 0, "faults": [], "duration": 10.0, "distance": 100.0, "title": "x", "good": []})
	holder.add_child(rep)
	holder.add_child((load("res://ui/menu.tscn") as PackedScene).instantiate())
	for i in 3: await process_frame
	print("UI SMOKE ", "OK" if ok else "FAILED")
	quit()
