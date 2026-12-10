class_name Examiner
extends Node
## The examiner: traffic-rule judging, scoring, navigation instructions and checklists.
## Philosophy: lenient and fair. Judges AFTER the act, one fault per incident, generous
## tolerances, benefit of the doubt, grace period at the start. Never nags.
## Talks to the rest of the game only through Bus signals and the duck-typed PlayerCar API.

const TICK := 0.05              ## rule evaluation step (20 Hz is plenty)
const GRACE := 6.0              ## no faults (except collisions) in the first seconds
const HALF_LEN := 2.1
const SEV_LIGHT := 0
const SEV_SEVERE := 1
const SEV_STOP := 2
const MAX_SEVERE := 2           ## fail at >= 2 severe
const MAX_LIGHT := 6            ## fail at >= 6 light
const ANNOUNCE_DIST := 80.0
const PRAISE_GAP := 25.0
const PARK_TIME_LIMIT := 360.0
const ORDINALS: Array[String] = ["הראשונה", "השנייה", "השלישית", "הרביעית", "החמישית"]

var route: Array[int] = []
var faults: Array[Dictionary] = []

var map: RoadMap
var player: Node3D
var lesson: Dictionary = {}
var is_test := false
var parking_kind: StringName = &""
var finished := false

# -- clock / finish
var _t := 0.0
var _acc := 0.0
var _finish_at := -1.0
var _stopped := false
var _odo0 := 0.0
var _time_limit := 0.0
var _good: Array[String] = []
var _last_fault := {}
var _last_fault_t := -100.0
var _last_praise_t := -100.0

# -- player snapshot
var _pos := Vector3.ZERO
var _head := Vector3.FORWARD
var _speed := 0.0
var _sig := 0
var _gear: StringName = &"D"
var _look: StringName = &"front"
var _odo := 0.0
var _proj := {}
var _plane: RoadMap.Lane = null      ## raw projected lane
var _s := 0.0
var _lat := 0.0
var _cur: RoadMap.Lane = null        ## debounced current lane
var _cand := -1
var _cand_t := 0.0
var _hist: Array = []                ## [t, signal, look]
var _npcs: Array[Node] = []
var _zone_by_id := {}
var _stop_s_cache := {}

# -- rule state
var _eff_limit := 50.0
var _over_t := 0.0
var _over20_t := 0.0
var _over_reported := false
var _slow_t := 0.0
var _still_t := 0.0
var _offroad_t := 0.0
var _onc_t := 0.0
var _onc_reported := false
var _wrong_t := 0.0
var _wrong_d := 0.0
var _tail_t := 0.0
var _right_t := 0.0
var _rev_d := 0.0
var _fwd_t := 0.0
var _coll_last := {}
var _ped_zone := -1
var _ped_worst := -1
var _ped_waited := false

# -- approach / junction pass
var _appr_lane := -1
var _appr_stopped := false
var _appr_waited := false
var _appr_slow := false
var _light_prev: StringName = &""
var _yellow_could_stop := false
var _line_lane := -1
var _pass_on := false
var _pass_from: RoadMap.Lane = null
var _pass_t0 := 0.0
var _pass_odo0 := 0.0
var _pass_stop_before := false
var _pass_stop_after := false
var _pass_stop_judged := false
var _pass_waited := false
var _pass_ring := false
var _pass_obs := {}                  ## npc instance id -> {cat:int, sev:int}
var _npc_prev_speed := {}

# -- navigation
var _ri := 0
var _rng := RandomNumberGenerator.new()
var _announced_lane := -1
var _announced_text := ""
var _pending_turn := ""              ## "L" | "R" | "S" | "O" (roundabout) | ""
var _deviations := 0
var _route_len_target := 0.0

# -- checklist
var _cl_mode: StringName = &""
var _cl_title := ""
var _cl_texts: Array[String] = []
var _cl_done: Array[bool] = []
var _cl_dir := 0
var _cl_sig := ""

# -- parking
var _bay: RoadMap.ParkingBay = null
var _park_still := 0.0
var _park_reversed := 0.0
var _park_looked_back := false
var _park_judged := false


func setup(p_map: RoadMap, p_player: Node3D, p_lesson: Dictionary) -> void:
	map = p_map
	player = p_player
	lesson = p_lesson
	is_test = bool(lesson.get("is_test", false))
	parking_kind = lesson.get("parking", &"")
	_rng.seed = int(Game.seed_value) * 7919 + 13
	if not Bus.collision.is_connected(_on_collision):
		Bus.collision.connect(_on_collision)
	_t = 0.0
	finished = false
	faults.clear()
	_good.clear()
	if map == null or player == null:
		return
	for z in map.zones:
		_zone_by_id[z.id] = z
	_odo0 = _pf(&"odometer", 0.0)
	var minutes: float = float(lesson.get("minutes", 0))
	_time_limit = minutes * 60.0 if minutes > 0.0 else PARK_TIME_LIMIT
	_route_len_target = maxf(minutes * 60.0 * 7.5, 250.0)
	var start := clampi(map.start_lane, 0, maxi(map.lanes.size() - 1, 0))
	if parking_kind != &"":
		_bay = _find_bay()
		route.clear()
		if not map.lanes.is_empty():
			route.append(start)
	elif not map.lanes.is_empty():
		route = _plan(start, "")
	_ri = 0
	if not map.lanes.is_empty():
		_eff_limit = float(map.lanes[start].speed_limit)
	call_deferred(&"_intro")


func _intro() -> void:
	if finished:
		return
	if parking_kind != &"":
		if _bay == null:
			Bus.instruction.emit("מצא מקום חנייה פנוי וחנה בו", &"park")
		elif parking_kind == &"parallel":
			Bus.instruction.emit("חנה במקביל בחנייה המסומנת בקונוסים", &"park")
		else:
			Bus.instruction.emit("היכנס לחנייה המסומנת בניצב", &"park")
		_cl_start(&"park", "חנייה", ["איתות לפני הכניסה", "מבט במראות", "עצירה בתוך הסימון"] as Array[String], 0)
	else:
		Bus.instruction.emit("כשאתה מוכן, צא לדרך", &"info")
		_cl_start(&"start", "יציאה לדרך", ["מראה פנימית", "מראה שמאלית", "איתות שמאלה"] as Array[String], -1)


func _physics_process(dt: float) -> void:
	if finished or player == null:
		return
	_acc += dt
	if _acc >= TICK:
		var step := _acc
		_acc = 0.0
		tick(step)


func _ready() -> void:
	if not Bus.collision.is_connected(_on_collision):
		Bus.collision.connect(_on_collision)


## One evaluation step. Called from _physics_process; tests call it directly.
func tick(dt: float) -> void:
	if finished or map == null or not is_instance_valid(player):
		return
	_t += dt
	_read_player()
	_update_lane(dt)
	_check_line_crossing()
	_check_approach()
	_check_pass(dt)
	_check_speed(dt)
	_check_position(dt)
	_check_standing(dt)
	_check_traffic(dt)
	_check_pedestrians()
	_update_nav()
	_update_checklist()
	_check_parking(dt)
	_check_finish()


# ================================================================ helpers

func _pf(p: StringName, def: float) -> float:
	var v: Variant = player.get(p)
	if v is float or v is int:
		return float(v)
	return def

func _nf(n: Node, p: StringName, def: float) -> float:
	var v: Variant = n.get(p)
	if v is float or v is int:
		return float(v)
	return def

func _lane(id: int) -> RoadMap.Lane:
	if map == null or id < 0 or id >= map.lanes.size():
		return null
	return map.lanes[id]

func _junction(id: int) -> RoadMap.Junction:
	if map == null or id < 0 or id >= map.junctions.size():
		return null
	return map.junctions[id]

func _is_road(l: RoadMap.Lane) -> bool:
	return l != null and (l.kind == &"drive" or l.kind == &"parking")

func _is_ped(n: Node) -> bool:
	if n == null:
		return false
	if n.is_in_group(&"pedestrian"):
		return true
	var k: Variant = n.get(&"kind")
	return (k is StringName or k is String) and String(k) == "pedestrian"

func _read_player() -> void:
	_pos = player.global_position if player.is_inside_tree() else player.position
	_speed = _pf(&"speed", 0.0)
	if player.has_method(&"heading"):
		var h: Variant = player.call(&"heading")
		if h is Vector3 and (h as Vector3).length_squared() > 0.01:
			_head = (h as Vector3).normalized()
	else:
		_head = -player.transform.basis.z
	_sig = int(_pf(&"signal_dir", 0.0))
	var g: Variant = player.get(&"gear")
	_gear = StringName(g) if (g is StringName or g is String) else &"D"
	_look = &"front"
	if player.has_method(&"look_target"):
		var lt: Variant = player.call(&"look_target")
		if lt is StringName or lt is String:
			_look = StringName(lt)
	_odo = _pf(&"odometer", 0.0)
	var pl: Variant = player.get(&"lane")
	if pl is Dictionary:
		_proj = pl
	else:
		var prefer: Array = []
		if _cur != null:
			prefer.append(_cur.id)
			prefer.append_array(_cur.next)
		_proj = map.project(_pos, _head, 8.0, prefer)
	_plane = _lane(int(_proj.get("lane", -1))) if not _proj.is_empty() else null
	_s = float(_proj.get("s", 0.0))
	_lat = float(_proj.get("lateral", 0.0))
	_hist.append([_t, _sig, _look])
	while _hist.size() > 0 and _t - float(_hist[0][0]) > 20.0:
		_hist.pop_front()
	_npcs.clear()
	if is_inside_tree():
		_npcs.assign(get_tree().get_nodes_in_group(&"npc"))

func _signalled(dir: int, t0: float, t1: float) -> bool:
	for h: Array in _hist:
		var ht: float = h[0]
		if ht >= t0 and ht <= t1 and int(h[1]) == dir:
			return true
	return false

func _looked(targets: Array, t0: float, t1: float) -> bool:
	for h: Array in _hist:
		var ht: float = h[0]
		if ht >= t0 and ht <= t1 and targets.has(h[2]):
			return true
	return false

func _side_targets(dir: int, with_center: bool) -> Array:
	var out: Array = [&"mirror_left", &"shoulder_left"] if dir < 0 else [&"mirror_right", &"shoulder_right"]
	if with_center:
		out.append(&"mirror_center")
	return out

func _fault(id: StringName, detail: String = "", sev_override: int = -1, key: String = "") -> bool:
	if finished:
		return false
	var rule := ExaminerRules.rule(id)
	var sev: int = sev_override if sev_override >= 0 else int(rule.get("sev", 0))
	var physical := id == &"collision" or id == &"hit_pedestrian"
	if _t < GRACE and not physical:
		return false
	var k := String(id) + "|" + key
	if _last_fault.has(k) and _t - float(_last_fault[k]) < float(rule.get("cd", 10.0)):
		return false
	# one fault per incident: a light fault right after another fault is swallowed
	if sev == SEV_LIGHT and _t - _last_fault_t < 2.0:
		return false
	_last_fault[k] = _t
	_last_fault_t = _t
	var f := {"id": id, "severity": sev, "title": String(rule.get("title", "")), "detail": detail, "time": _t, "pos": _pos}
	faults.append(f)
	Bus.fault_recorded.emit(f)
	if sev == SEV_STOP and (is_test or id == &"hit_pedestrian"):
		_stopped = true
		_schedule_finish(1.5)
	return true

func _praise(text: String, force: bool = false) -> void:
	if not _good.has(text):
		_good.append(text)
	if force or _t - _last_praise_t >= PRAISE_GAP:
		_last_praise_t = _t
		Bus.instruction.emit(text, &"praise")

func _schedule_finish(delay: float) -> void:
	if _finish_at < 0.0:
		_finish_at = _t + delay

func _count(sev: int) -> int:
	var n := 0
	for f in faults:
		if int(f.severity) == sev:
			n += 1
	return n

func _stop_s(l: RoadMap.Lane) -> float:
	if _stop_s_cache.has(l.id):
		return float(_stop_s_cache[l.id])
	var v := l.length
	for z in map.zones:
		if z.type == &"stop_line" and int(z.data.get("lane", -1)) == l.id:
			v = float(map.project_on(l.id, z.center).s)
			break
	_stop_s_cache[l.id] = v
	return v

func _near_bay(dist: float) -> bool:
	for b in map.bays:
		if Vector2(b.center.x - _pos.x, b.center.z - _pos.z).length() < dist + maxf(b.size.x, b.size.y) * 0.5:
			return true
	return false

func _npc_ahead_in_lane(max_gap: float) -> Node:
	if _cur == null:
		return null
	var best: Node = null
	var best_gap := max_gap
	for n in _npcs:
		if _is_ped(n) or int(_nf(n, &"lane_id", -1.0)) != _cur.id:
			continue
		var he: Variant = n.get(&"half_extents")
		var hl: float = (he as Vector2).y if he is Vector2 else 2.0
		var gap := _nf(n, &"s", 0.0) - _s - HALF_LEN - hl
		if gap > -1.0 and gap < best_gap:
			best_gap = gap
			best = n
	return best

func _npc_pos(n: Node) -> Vector3:
	var n3 := n as Node3D
	if n3 == null:
		return Vector3(1e9, 0, 1e9)
	return n3.global_position if n3.is_inside_tree() else n3.position


# ================================================================ lane tracking

func _update_lane(dt: float) -> void:
	if _plane == null:
		_cand = -1
		return
	if _cur == null:
		_cur = _plane
		_nav_on_lane(_cur, false)
		return
	if _plane.id == _cur.id:
		_cand = -1
		return
	if _cand != _plane.id:
		_cand = _plane.id
		_cand_t = 0.0
	_cand_t += dt
	if _cand_t >= 0.2:
		var old := _cur
		_cur = _plane
		_cand = -1
		_on_lane_switch(old, _cur)

func _on_lane_switch(a: RoadMap.Lane, b: RoadMap.Lane) -> void:
	var a_road := _is_road(a)
	var b_road := _is_road(b)
	if a_road and b_road:
		if b.id == a.left or b.id == a.right:
			_on_lane_change(a, b, -1 if b.id == a.left else 1)
			_nav_on_lane(b, false)
		elif a.next.has(b.id):
			if not _pass_on:
				_begin_pass(a)
			_end_pass(b)
		elif _pass_on:
			_end_pass(b)
		else:
			_nav_on_lane(b, false)
	elif a_road and not b_road:
		if not _pass_on:
			_begin_pass(a)
		if b.kind == &"roundabout":
			_pass_ring = true
	elif not a_road and b_road:
		if _pass_on:
			_end_pass(b)
		else:
			_nav_on_lane(b, true)
	else:
		if b.kind == &"roundabout":
			_pass_ring = true

func _on_lane_change(_a: RoadMap.Lane, b: RoadMap.Lane, dir: int) -> void:
	if parking_kind != &"" or absf(_speed) < 1.5:
		return
	# merges / very start or end of a lane are not judged
	if _s < 6.0 or b.length - _s < 6.0:
		return
	var sig_ok := _signalled(dir, _t - 8.0, _t)
	var mir_ok := _looked(_side_targets(dir, false), _t - 6.0, _t)
	var side := "שמאלה" if dir < 0 else "ימינה"
	if not sig_ok:
		_fault(&"no_signal_lane", "עברת נתיב " + side + " בלי לאותת" + ("" if mir_ok else " ובלי להסתכל במראה"))
	elif not mir_ok:
		_fault(&"no_mirror", "לפני מעבר נתיב " + side + " מסתכלים במראה ומעבר לכתף")
	else:
		_praise("מעבר נתיב יפה, עם מראה ואיתות")


# ================================================================ junction approach + pass

func _check_line_crossing() -> void:
	if _cur == null or _plane != _cur or not _is_road(_cur) or _cur.junction_id < 0:
		return
	if _pass_on or _line_lane == _cur.id or _speed <= 0.2:
		return
	if _s + HALF_LEN >= _stop_s(_cur) + 0.4:
		_begin_pass(_cur)

func _check_approach() -> void:
	if _pass_on or _cur == null or not _is_road(_cur) or _cur.junction_id < 0 or _plane != _cur:
		return
	if _appr_lane != _cur.id:
		_appr_lane = _cur.id
		_appr_stopped = false
		_appr_waited = false
		_appr_slow = false
		_light_prev = &""
		_yellow_could_stop = false
	var dist := _stop_s(_cur) - (_s + HALF_LEN)
	if dist > 60.0:
		return
	if dist < 10.0 and dist > -0.6 and absf(_speed) < 0.45:
		_appr_stopped = true
	if dist < 25.0 and absf(_speed) < 8.4:
		_appr_slow = true
	if dist < 14.0 and absf(_speed) < 1.2 and not _appr_waited:
		for n in _npcs:
			if _prio_cat(n, _cur) == 1 and _nf(n, &"speed", 0.0) > 1.5 and _npc_pos(n).distance_to(_pos) < 30.0:
				_appr_waited = true
				break
	if _cur.control == &"light":
		var st := _light_state(_cur, 0.0)
		if st == &"yellow" and _light_prev != &"yellow":
			var v := maxf(_speed, 0.0)
			# comfortable stop: 1 s reaction + 3 m/s² braking, plus a little margin
			_yellow_could_stop = dist > v * 1.0 + v * v / 6.0 + 2.0
		_light_prev = st

func _light_state(l: RoadMap.Lane, back: float) -> StringName:
	if l.light_id < 0 or l.light_id >= map.lights.size():
		return &"green"
	var sp := map.lights[l.light_id]
	return LightClock.state(sp.group, Game.sim_time - back, sp.offset)

func _begin_pass(a: RoadMap.Lane) -> void:
	_pass_on = true
	_pass_from = a
	_line_lane = a.id
	_pass_t0 = _t
	_pass_odo0 = _odo
	var mine := _appr_lane == a.id
	_pass_stop_before = mine and _appr_stopped
	_pass_waited = mine and _appr_waited
	_pass_stop_after = false
	_pass_stop_judged = a.control != &"stop"
	_pass_ring = false
	_pass_obs.clear()
	_npc_prev_speed.clear()
	if a.control == &"light":
		var st := _light_state(a, 0.0)
		var key := "j%d" % a.junction_id
		if st == &"red":
			# benefit of the doubt: the light turned red a blink ago
			if _light_state(a, 0.35) == &"yellow":
				if _yellow_could_stop:
					_fault(&"yellow_light", "האור התחלף לאדום בזמן הכניסה לצומת", -1, key)
			else:
				_fault(&"red_light", "נכנסת לצומת באור אדום", -1, key)
		elif st == &"red_yellow":
			if LightClock.state(map.lights[a.light_id].group, Game.sim_time + 0.4, map.lights[a.light_id].offset) != &"green":
				_fault(&"red_light", "נסעת לפני שהאור התחלף לירוק", -1, key)
		elif st == &"yellow":
			if _yellow_could_stop:
				_fault(&"yellow_light", "היה אפשר לעצור בבטחה לפני הצומת", -1, key)

func _check_pass(dt: float) -> void:
	if not _pass_on:
		return
	var a := _pass_from
	var travelled := _odo - _pass_odo0
	if a.control == &"stop" and not _pass_stop_judged:
		if absf(_speed) < 0.45 and travelled < 5.0:
			_pass_stop_after = true
		if travelled > 6.5:
			_judge_stop(a)
	# who did we cut off? (judged when the junction is cleared)
	for n in _npcs:
		var cat := _prio_cat(n, a)
		if cat == 0:
			continue
		var nid := n.get_instance_id()
		var nspd := absf(_nf(n, &"speed", 0.0))
		var prev: float = _npc_prev_speed.get(nid, nspd)
		_npc_prev_speed[nid] = nspd
		var d := _pos - _npc_pos(n)
		d.y = 0.0
		var dist := d.length()
		if dist > 30.0:
			continue
		var f := Vector3.ZERO
		var vel: Variant = n.get(&"velocity")
		if vel is Vector3 and (vel as Vector3).length() > 0.5:
			f = (vel as Vector3).normalized()
		else:
			var nl := _lane(int(_nf(n, &"lane_id", -1.0)))
			if nl == null:
				continue
			f = map.lane_dir(nl.id, _nf(n, &"s", 0.0))
		var in_cone := d.dot(f) > 0.0 and absf(d.cross(f).y) < 2.6
		if not in_cone:
			continue
		var sev := -1
		if nspd > 2.0 and dist < maxf(7.0, nspd * 1.5):
			sev = SEV_SEVERE
		if dist < 15.0 and prev > 3.0 and (prev - nspd) / maxf(dt, 0.001) > 5.0:
			sev = SEV_STOP
		if nspd > 2.5 and dist < 4.5:
			sev = SEV_STOP
		if sev >= 0:
			var o: Dictionary = _pass_obs.get(nid, {"cat": cat, "sev": -1})
			o.sev = maxi(int(o.sev), sev)
			_pass_obs[nid] = o
	if _t - _pass_t0 > 45.0:
		_pass_on = false
		_cl_clear_if([&"turn", &"ring"])

func _judge_stop(a: RoadMap.Lane) -> void:
	_pass_stop_judged = true
	var key := "j%d" % a.junction_id
	if _pass_stop_before:
		_praise("עצירה מלאה בתמרור עצור, יפה")
	elif _pass_stop_after:
		_fault(&"stop_past_line", "עצרת, אבל אחרי קו העצירה", -1, key)
	else:
		_fault(&"stop_sign", "בתמרור עצור חובה לעצור עצירה מלאה לפני הקו", -1, key)

func _end_pass(b: RoadMap.Lane) -> void:
	var a := _pass_from
	_pass_on = false
	_cl_clear_if([&"turn", &"ring"])
	if a == null or b == null or a.id == b.id:
		_line_lane = -1
		return
	if not _pass_stop_judged:
		_judge_stop(a)
	var turn := _turn_between(a, b)
	var j := _junction(a.junction_id)
	var ring := _pass_ring or a.control == &"roundabout" or (j != null and j.kind == &"roundabout")
	var key := "j%d" % a.junction_id
	var had_fault := false
	# --- right of way
	var worst := -1
	for o: Dictionary in _pass_obs.values():
		if int(o.cat) == 1 or (int(o.cat) == 2 and turn == "L"):
			worst = maxi(worst, int(o.sev))
	if worst == SEV_STOP:
		had_fault = _fault(&"give_way_danger", "רכב עם זכות קדימה נאלץ לבלום בגללך", -1, key)
	elif worst == SEV_SEVERE:
		had_fault = _fault(&"no_give_way", "נכנסת לפני רכב שהייתה לו זכות קדימה", -1, key)
	elif _pass_waited:
		_praise("נתת זכות קדימה כמו שצריך")
	# --- indicator + mirrors, judged now that the turn is done
	if ring:
		if not _signalled(1, maxf(_pass_t0, _t - 7.0), _t):
			had_fault = _fault(&"roundabout_exit_signal", "ביציאה מהכיכר מאותתים ימינה", -1, key) or had_fault
		elif not had_fault:
			_praise("יציאה יפה מהכיכר, עם איתות")
	elif turn == "L" or turn == "R":
		var dir := -1 if turn == "L" else 1
		var side := "שמאלה" if dir < 0 else "ימינה"
		var sig_ok := _signalled(dir, _pass_t0 - 10.0, _t)
		var mir_ok := _looked(_side_targets(dir, true), _pass_t0 - 8.0, _pass_t0 + 2.0)
		if not sig_ok:
			had_fault = _fault(&"no_signal", "פנית " + side + " בלי לאותת" + ("" if mir_ok else " ובלי להסתכל במראות"), -1, key) or had_fault
		elif not mir_ok:
			had_fault = _fault(&"no_mirror", "לפני פנייה " + side + " מסתכלים במראות", -1, key) or had_fault
		elif not had_fault:
			_praise("פנייה " + side + " יפה, עם מראות ואיתות")
	# --- painted arrows
	if a.arrow != "" and turn.length() == 1 and "LSR".contains(turn) and not a.arrow.contains(turn) and not ring:
		_fault(&"wrong_lane_arrow", "הנתיב שבחרת לא מתאים לכיוון הפנייה", -1, key)
	_nav_on_lane(b, true)

## "L" | "R" | "S" | "U" between an incoming road lane and the road lane reached after the junction.
func _turn_between(a: RoadMap.Lane, b: RoadMap.Lane) -> String:
	for cid in a.next:
		var c := _lane(cid)
		if c != null and c.kind == &"connector" and c.next.has(b.id) and c.turn != &"":
			return String(c.turn)
	if a.points.size() < 2 or b.points.size() < 2:
		return "S"
	return _turn_from_dirs(map.lane_dir(a.id, a.length), map.lane_dir(b.id, minf(4.0, b.length)))

func _turn_from_dirs(d1: Vector3, d2: Vector3) -> String:
	var dot := d1.dot(d2)
	var cy := d1.cross(d2).y
	if dot < -0.7:
		return "U"
	if absf(cy) < 0.5:
		return "S"
	return "R" if cy < 0.0 else "L"

## 0 = no priority over us, 1 = crossing traffic with priority, 2 = oncoming (matters when we turn left).
func _prio_cat(n: Node, a: RoadMap.Lane) -> int:
	if n == null or a == null or _is_ped(n):
		return 0
	var nl := _lane(int(_nf(n, &"lane_id", -1.0)))
	if nl == null or nl.junction_id != a.junction_id or a.junction_id < 0:
		return 0
	if nl.id == a.id or nl.id == a.left or nl.id == a.right:
		return 0
	var src := nl
	if nl.kind == &"roundabout":
		return 1 if (a.control == &"roundabout" or a.control == &"yield" or a.control == &"stop" or a.control == &"") else 0
	if nl.kind == &"connector":
		if nl.prev.is_empty():
			return 0
		src = _lane(nl.prev[0])
		if src == null or src.id == a.id or src.id == a.left or src.id == a.right:
			return 0
		if src.kind == &"roundabout":
			return 1
	if src.points.size() < 2 or a.points.size() < 2:
		return 0
	var my_dir := map.lane_dir(a.id, a.length)
	var their_dir := map.lane_dir(src.id, src.length)
	var dot := my_dir.dot(their_dir)
	if dot > 0.7:
		return 0   # same direction as us
	var c2 := src.control
	if dot < -0.7:
		# oncoming: they have priority over our left turn unless they must stop/yield and we need not
		if (c2 == &"stop" or c2 == &"yield") and not (a.control == &"stop" or a.control == &"yield"):
			return 0
		return 2
	match a.control:
		&"stop", &"yield":
			return 1 if (c2 == &"" or c2 == &"priority") else 0
		&"":
			if c2 == &"priority":
				return 1
			# right-hand rule: a vehicle coming from our right travels towards our left
			var my_right := my_dir.cross(Vector3.UP)
			return 1 if (c2 == &"" and their_dir.dot(my_right) < -0.5) else 0
	return 0


# ================================================================ continuous rules

func _check_speed(dt: float) -> void:
	if _cur == null:
		return
	var limit := float(_cur.speed_limit)
	if limit <= 0.0:
		return
	# a lower limit is phased in, so nobody is caught at the sign itself
	_eff_limit = limit if limit >= _eff_limit else maxf(limit, _eff_limit - 4.0 * dt)
	var kmh := absf(_speed) * 3.6
	var over := kmh - _eff_limit
	if over > 7.0:
		_over_t += dt
	else:
		_over_t = maxf(0.0, _over_t - dt * 2.0)
		if _over_t <= 0.0:
			_over_reported = false
	_over20_t = _over20_t + dt if over > 20.0 else 0.0
	if _over20_t >= 1.5:
		if _fault(&"speeding_severe", "נסעת %d קמ\"ש באזור של %d" % [int(kmh), int(limit)]):
			_over_reported = true
			_last_fault[&"speeding|"] = _t
		_over20_t = 0.0
	elif _over_t >= 3.0 and not _over_reported and over <= 20.0:
		_over_reported = true
		_fault(&"speeding", "נסעת %d קמ\"ש באזור של %d" % [int(kmh), int(limit)])
	# far too slow, with every excuse accepted
	var excused := parking_kind != &"" or _cur.kind != &"drive" or limit < 50.0 or _sig != 0 \
		or _gear != &"D" or _s < 40.0 or _cur.length - _s < 70.0 or _pass_on
	if not excused and kmh > 4.0 and kmh < limit * 0.4:
		if _npc_ahead_in_lane(40.0) != null or not map.zones_at(_pos + _head * 12.0).is_empty() or _near_bay(10.0):
			_slow_t = 0.0
		else:
			_slow_t += dt
			if _slow_t >= 15.0:
				_slow_t = 0.0
				_fault(&"too_slow", "הדרך פנויה, אפשר לנסוע במהירות הזרימה")
	else:
		_slow_t = maxf(0.0, _slow_t - dt)

func _check_position(dt: float) -> void:
	if parking_kind != &"":
		return
	var moving := absf(_speed) > 1.0
	# --- off road / sidewalk
	var off := false
	if _proj.is_empty() or _plane == null:
		off = not map.lanes.is_empty() and not _near_bay(8.0)
	elif _plane.kind == &"drive" and _s > 4.0 and _plane.length - _s > 4.0:
		var hw := _plane.width * 0.5
		if _plane.right < 0 and _lat > hw + 1.0 and not _near_bay(4.0):
			off = true
		if _plane.left < 0 and not _plane.oncoming_left and _lat < -(hw + 1.0) and not _near_bay(4.0):
			off = true
	if off and moving and map.zones_at(_pos, &"junction").is_empty():
		_offroad_t += dt
		if _offroad_t >= 1.2:
			_offroad_t = 0.0
			_fault(&"off_road", "הרכב עלה על המדרכה או ירד מהכביש")
	else:
		_offroad_t = maxf(0.0, _offroad_t - dt)
	if _plane == null or _plane.kind != &"drive":
		_onc_t = 0.0
		_wrong_t = 0.0
		_wrong_d = 0.0
		return
	# --- against the direction of travel (one-way / no entry)
	var ldir: Vector3 = _proj.get("dir", _head)
	if _speed > 1.5 and _head.dot(ldir) < -0.6 and absf(_lat) < _plane.width * 0.5 + 0.5:
		_wrong_t += dt
		_wrong_d += _speed * dt
		if _wrong_t >= 2.5 and _wrong_d >= 10.0:
			_wrong_t = 0.0
			_wrong_d = 0.0
			_fault(&"wrong_way", "נכנסת לרחוב נגד כיוון התנועה")
	else:
		_wrong_t = 0.0
		_wrong_d = 0.0
	# --- oncoming lane
	var in_onc := _plane.oncoming_left and _lat < -(_plane.width * 0.5 + 0.5) and _s > 12.0 and _plane.length - _s > 12.0
	if in_onc and _speed > 2.0:
		_onc_t += dt
		var obstacle := false
		for n in _npcs:
			if _is_ped(n):
				continue
			var np := _npc_pos(n)
			var rel := np - _pos
			var ahead := rel.dot(_head)
			var flagged: bool = n.get(&"is_stopped_obstacle") == true
			if (flagged or absf(_nf(n, &"speed", 0.0)) < 1.5) and ahead > -12.0 and ahead < 35.0 and absf(rel.cross(_head).y) < 6.0 and int(_nf(n, &"lane_id", -1.0)) == _plane.id:
				obstacle = true
		if not obstacle and get_tree() != null and is_inside_tree():
			for sn in get_tree().get_nodes_in_group(&"solid"):
				var s3 := sn as Node3D
				if s3 == null:
					continue
				var rel2 := s3.global_position - _pos
				var ah := rel2.dot(_head)
				if ah > -8.0 and ah < 25.0 and absf(rel2.cross(_head).y - 0.0) < 4.5 and map.project_on(_plane.id, s3.global_position).dist < _plane.width * 0.5:
					obstacle = true
					break
		if obstacle:
			if not _onc_reported:
				for n in _npcs:
					if _is_ped(n):
						continue
					var vel: Variant = n.get(&"velocity")
					if not (vel is Vector3):
						continue
					var v := vel as Vector3
					if v.length() < 2.0 or v.normalized().dot(_head) > -0.5:
						continue
					var rel3 := _npc_pos(n) - _pos
					var ahead3 := rel3.dot(_head)
					if ahead3 > 0.0 and absf(rel3.cross(_head).y) < 2.3 and ahead3 < maxf(22.0, (_speed + v.length()) * 2.5):
						_onc_reported = true
						_fault(&"overtake_no_gap", "עקפת את המכשול כשמולך הגיע רכב")
						break
		elif _onc_t >= 2.0 and not _onc_reported:
			_onc_reported = true
			_fault(&"oncoming_lane", "נסעת בנתיב של התנועה הנגדית")
	else:
		if _onc_t > 0.0 and not in_onc:
			_onc_reported = false
		_onc_t = 0.0
	# --- reversing on a through road
	if _speed < -0.5 and not _near_bay(15.0):
		_rev_d += -_speed * dt
		_fwd_t = 0.0
		if _rev_d > 12.0:
			_rev_d = 0.0
			_fault(&"reverse_danger", "נסיעה ארוכה לאחור בכביש")
	elif _speed > 1.0:
		_fwd_t += dt
		if _fwd_t > 3.0:
			_rev_d = 0.0

func _check_standing(dt: float) -> void:
	if absf(_speed) > 0.3 or parking_kind != &"" or _cur == null:
		_still_t = 0.0
		return
	_still_t += dt
	if _still_t < 3.5:
		return
	var busy := false   # someone close by: assume the driver is waiting for them
	for n in _npcs:
		if _npc_pos(n).distance_to(_pos) < 14.0:
			busy = true
			break
	if not map.zones_at(_pos, &"crosswalk").is_empty():
		if _still_t >= 4.0 and not busy:
			_fault(&"stop_on_crosswalk", "לא עוצרים על מעבר חצייה")
	elif _cur.kind == &"connector" or _cur.kind == &"roundabout":
		if _still_t >= 7.0 and not busy:
			_fault(&"stop_in_junction", "לא נעצרים בתוך הצומת כשהדרך פנויה")
	elif not map.zones_at(_pos, &"no_stopping").is_empty():
		var red := _cur.control == &"light" and _cur.length - _s < 40.0
		if _still_t >= 6.0 and not busy and not red:
			_fault(&"no_stopping", "כאן אסור לעצור")

func _check_traffic(dt: float) -> void:
	if _cur == null or _cur.kind != &"drive":
		_tail_t = 0.0
		_right_t = 0.0
		return
	# --- tailgating
	var lead := _npc_ahead_in_lane(30.0)
	var tail := false
	if lead != null and _speed > 6.0:
		var he: Variant = lead.get(&"half_extents")
		var hl: float = (he as Vector2).y if he is Vector2 else 2.0
		var gap := _nf(lead, &"s", 0.0) - _s - HALF_LEN - hl
		tail = gap / _speed < 0.7
	if tail:
		_tail_t += dt
		if _tail_t >= 4.0:
			_tail_t = 0.0
			_fault(&"tailgating", "שמור מרחק של שתי שניות מהרכב שלפניך")
	else:
		_tail_t = maxf(0.0, _tail_t - dt * 2.0)
	# --- keep right
	var r := _lane(_cur.right)
	var reason := r == null or r.kind != &"drive" or _speed < 5.0 or parking_kind != &"" \
		or _pending_turn == "L" or _pending_turn == "O" or _cur.length - _s < 120.0 or _s < 30.0 \
		or _cur.arrow.contains("L") or (r.arrow != "" and not r.arrow.contains("S"))
	if not reason:
		for n in _npcs:
			if int(_nf(n, &"lane_id", -1.0)) == r.id and absf(_nf(n, &"s", 0.0) - _s) < 45.0:
				reason = true
				break
	if reason:
		_right_t = 0.0
	else:
		_right_t += dt
		if _right_t >= 30.0:
			_right_t = 0.0
			_fault(&"keep_right", "כשהנתיב הימני פנוי נוסעים בו")

func _check_pedestrians() -> void:
	var over_zone := -1
	var worst := -1
	var right := _head.cross(Vector3.UP)
	for n in _npcs:
		if not _is_ped(n):
			continue
		var zid := int(_nf(n, &"crossing_zone", -1.0))
		if zid < 0 or not _zone_by_id.has(zid):
			continue
		var z: RoadMap.Zone = _zone_by_id[zid]
		var np := _npc_pos(n)
		var rel := np - _pos
		rel.y = 0.0
		var on_zone := z.contains(_pos + _head * HALF_LEN) or z.contains(_pos) or z.contains(_pos - _head * 1.6)
		if not on_zone:
			if absf(_speed) < 0.4 and rel.length() < 14.0 and rel.dot(_head) > 0.0:
				_ped_waited = true
			continue
		over_zone = zid
		if absf(_speed) < 1.0:
			continue
		var ahead := rel.dot(_head)
		var side := rel.dot(right)
		if ahead < -2.5:
			continue
		var vel: Variant = n.get(&"velocity")
		var pv: Vector3 = vel if vel is Vector3 else Vector3.ZERO
		# already past our path and walking away: fine
		if absf(side) > 1.8 and pv.dot(right) * signf(side) > 0.2:
			continue
		if (absf(side) < 2.2 and ahead < 5.5) or rel.length() < 2.8:
			worst = maxi(worst, SEV_STOP)
		elif absf(side) < 6.0:
			worst = maxi(worst, SEV_SEVERE)
	if over_zone >= 0:
		_ped_zone = over_zone
		_ped_worst = maxi(_ped_worst, worst)
		_ped_waited = false
		if _ped_worst == SEV_STOP:
			_fault(&"pedestrian_danger", "הולך רגל היה במעבר החצייה ממש לפניך", -1, "z%d" % over_zone)
	elif _ped_zone >= 0:
		# left the crosswalk: judge now
		if _ped_worst == SEV_SEVERE:
			_fault(&"pedestrian_yield", "הולך רגל חצה ולא עצרת לו", -1, "z%d" % _ped_zone)
		_ped_zone = -1
		_ped_worst = -1
	elif _ped_waited and absf(_speed) > 2.0:
		_ped_waited = false
		_praise("עצרת להולך הרגל, מצוין")

func _on_collision(node: Node) -> void:
	if finished or map == null or player == null:
		return
	var key := "null" if node == null else str(node.get_instance_id())
	if _coll_last.has(key) and _t - float(_coll_last[key]) < 3.0:
		return
	_coll_last[key] = _t
	_pos = player.global_position if player.is_inside_tree() else player.position
	var parking := parking_kind != &"" or _near_bay(3.0)
	var slow := absf(_pf(&"speed", 0.0)) < 2.0
	if node == null:
		if parking or slow:
			_fault(&"kerb_touch", "נגעת באבן השפה", SEV_LIGHT if slow else SEV_SEVERE)
		else:
			_fault(&"collision", "התנגשות במדרכה או במבנה")
		return
	if _is_ped(node):
		_fault(&"hit_pedestrian", "פגיעה בהולך רגל")
		return
	if node.is_in_group(&"npc"):
		_fault(&"collision", "התנגשות ברכב אחר")
		return
	var kind := String(node.get_meta(&"kind", "")).to_lower() + "|" + String(node.name).to_lower()
	if kind.contains("cone") or kind.contains("bollard"):
		_fault(&"cone_touch", "נגעת בקונוס", SEV_LIGHT if parking else SEV_SEVERE)
	elif parking and slow:
		_fault(&"parking_touch_car", "נגעת ברכב חונה בזמן החנייה")
	else:
		_fault(&"collision", "התנגשות בעצם בדרך")


# ================================================================ navigation + instructions

func _plan(from: int, prefer_turn: String) -> Array[int]:
	var best: Array[int] = [from]
	var best_score := -1.0
	if _lane(from) == null:
		return best
	for i in 6:
		var r := map.random_route(from, _route_len_target, _rng)
		var kinds := {}
		var turns := {}
		var total := 0.0
		var first_turn := ""
		for k in r.size():
			var l := _lane(r[k])
			if l == null:
				continue
			total += l.length
			if l.kind == &"connector":
				turns[l.turn] = true
			if _is_road(l) and l.junction_id >= 0 and k + 1 < r.size():
				var j := _junction(l.junction_id)
				kinds[j.kind if j != null else l.control] = true
				if first_turn == "":
					first_turn = _route_turn(r, k)
		var score := float(kinds.size()) * 10.0 + float(turns.size()) * 4.0 + minf(total / maxf(_route_len_target, 1.0), 1.0) * 6.0
		if prefer_turn != "" and first_turn == prefer_turn:
			score += 100.0
		if score > best_score:
			best_score = score
			best = r
	return best

## Turn letter at the junction after road lane route[i]: "L" | "R" | "S" | "U" | "O" (roundabout) | "".
func _route_turn(r: Array[int], i: int) -> String:
	var a := _lane(r[i])
	if a == null or i + 1 >= r.size():
		return ""
	var j := _junction(a.junction_id)
	if a.control == &"roundabout" or (j != null and j.kind == &"roundabout"):
		return "O"
	var c := _lane(r[i + 1])
	if c == null:
		return ""
	if c.kind == &"roundabout":
		return "O"
	if c.kind == &"connector" and c.turn != &"":
		return String(c.turn)
	# geometry fallback: next road lane on the route
	for k in range(i + 1, mini(i + 6, r.size())):
		var b := _lane(r[k])
		if _is_road(b) and b.points.size() >= 2 and a.points.size() >= 2:
			var t := _turn_from_dirs(map.lane_dir(a.id, a.length), map.lane_dir(b.id, minf(4.0, b.length)))
			return t if (a.junction_id >= 0 or t != "S") else ""
	return ""

func _roundabout_exit_no(r: Array[int], i: int) -> int:
	var exits := 0
	for k in range(i + 1, mini(i + 14, r.size() - 1)):
		var x := _lane(r[k])
		if x == null:
			break
		if _is_road(x):
			break
		var nxt := r[k + 1]
		var leaves := false
		for nid in x.next:
			var nl := _lane(nid)
			if nl != null and x.kind == &"roundabout" and nl.kind != &"roundabout":
				exits += 1
				if nid == nxt:
					leaves = true
		if leaves:
			break
	return maxi(exits, 1)

func _instruction_for(i: int) -> Array:
	var a := _lane(route[i])
	var t := _route_turn(route, i)
	if a == null or t == "":
		return ["", &"info", ""]
	var at_light := a.control == &"light"
	match t:
		"R":
			return ["פנה ימינה ברמזור" if at_light else "בצומת הקרוב פנה ימינה", &"turn_right", t]
		"L":
			return ["פנה שמאלה ברמזור" if at_light else "בצומת הקרוב פנה שמאלה", &"turn_left", t]
		"S":
			return ["ברמזור המשך ישר" if at_light else "בצומת המשך ישר", &"straight", t]
		"U":
			return ["בסוף הרחוב הסתובב וחזור", &"turn_left", t]
		"O":
			var n := _roundabout_exit_no(route, i)
			var kind: StringName = &"turn_right" if n == 1 else (&"straight" if n == 2 else &"turn_left")
			return ["בכיכר צא ביציאה " + ORDINALS[clampi(n - 1, 0, ORDINALS.size() - 1)], kind, "O%d" % n]
	return ["", &"info", ""]

func _nav_on_lane(l: RoadMap.Lane, after_junction: bool) -> void:
	if l == null or parking_kind != &"" or route.is_empty():
		return
	for k in range(_ri, mini(_ri + 5, route.size())):
		if route[k] == l.id:
			_ri = k
			return
	if not _is_road(l):
		return   # inside a junction: wait and see where the driver comes out
	# the driver went another way: calmly re-plan from where they actually are
	var expected := _lane(route[clampi(_ri, 0, route.size() - 1)])
	var sibling := expected != null and (expected.left == l.id or expected.right == l.id)
	var keep := _pending_turn if sibling else ""
	if after_junction and _announced_text != "" and not sibling:
		_deviations += 1
		if is_test and _deviations == 3:
			_fault(&"ignored_instructions", "כמה פעמים נסעת לכיוון אחר ממה שהתבקשת")
	route = _plan(l.id, keep.left(1))
	_ri = 0
	if not sibling:
		_announced_lane = -1
		_announced_text = ""
		_pending_turn = ""

func _update_nav() -> void:
	if parking_kind != &"" or _cur == null or route.is_empty() or _ri >= route.size():
		return
	if _cur.id != route[_ri]:
		if _cand < 0 and _plane == _cur and not _pass_on:
			_nav_on_lane(_cur, false)
		return
	# keep the route long enough
	if route.size() - _ri <= 2 and _t < _time_limit:
		var last := _lane(route[route.size() - 1])
		if last != null and not last.next.is_empty():
			var ext := map.random_route(last.id, 1200.0, _rng)
			for k in range(1, ext.size()):
				route.append(ext[k])
	if not _is_road(_cur) or _ri + 1 >= route.size() or _t < 2.5:
		return
	var rem := _cur.length - _s
	if rem < ANNOUNCE_DIST and _s > 2.0:
		var ins := _instruction_for(_ri)
		var text: String = ins[0]
		if text != "" and (_announced_lane != _cur.id or _announced_text != text) and not (_announced_text == text and _lane(_announced_lane) != null and _lane(_announced_lane).junction_id == _cur.junction_id):
			Bus.instruction.emit(text, ins[1])
			_pending_turn = ins[2]
			var t: String = ins[2]
			if t == "R":
				_cl_start(&"turn", "לפני הפנייה ימינה", ["מראה פנימית", "מראה ימנית", "איתות ימינה"] as Array[String], 1)
			elif t == "L":
				_cl_start(&"turn", "לפני הפנייה שמאלה", ["מראה פנימית", "מראה שמאלית", "איתות שמאלה"] as Array[String], -1)
			elif t.begins_with("O"):
				_cl_start(&"ring", "כיכר", ["האטה לפני הכניסה", "מבט שמאלה לתנועה בכיכר", "איתות ימינה ביציאה"] as Array[String], 1)
			else:
				_cl_clear_if([&"turn", &"ring"])
		_announced_lane = _cur.id
		_announced_text = text
	elif rem >= ANNOUNCE_DIST and _announced_lane != _cur.id:
		_pending_turn = ""


# ================================================================ checklist

func _cl_start(mode: StringName, title: String, texts: Array[String], dir: int) -> void:
	_cl_mode = mode
	_cl_title = title
	_cl_texts = texts
	_cl_dir = dir
	_cl_done.clear()
	for i in texts.size():
		_cl_done.append(false)
	_cl_sig = ""
	_cl_emit()

func _cl_clear_if(modes: Array) -> void:
	if _cl_mode != &"" and modes.has(_cl_mode):
		_cl_mode = &""
		_cl_texts = []
		_cl_done.clear()
		_cl_sig = ""
		Bus.checklist_changed.emit("", [])

func _cl_emit() -> void:
	var sig := _cl_title
	var items: Array = []
	for i in _cl_texts.size():
		items.append({"text": _cl_texts[i], "done": _cl_done[i]})
		sig += "1" if _cl_done[i] else "0"
	if sig != _cl_sig:
		_cl_sig = sig
		Bus.checklist_changed.emit(_cl_title, items)

func _update_checklist() -> void:
	if _cl_mode == &"" or _cl_done.size() < 3:
		return
	var side_mirror: StringName = &"mirror_left" if _cl_dir < 0 else &"mirror_right"
	var side_shoulder: StringName = &"shoulder_left" if _cl_dir < 0 else &"shoulder_right"
	match _cl_mode:
		&"start", &"turn":
			if _look == &"mirror_center": _cl_done[0] = true
			if _look == side_mirror or _look == side_shoulder: _cl_done[1] = true
			if _sig == _cl_dir: _cl_done[2] = true
			if _cl_mode == &"start" and _odo - _odo0 > 12.0:
				if _cl_done[1] and _cl_done[2]:
					_praise("יציאה יפה לדרך, עם מראה ואיתות", true)
				_cl_clear_if([&"start"])
				return
		&"ring":
			if _appr_slow or _pass_on: _cl_done[0] = _cl_done[0] or _appr_slow
			if _look == &"mirror_left" or _look == &"shoulder_left" or (player.has_method(&"look_yaw_deg") and float(player.call(&"look_yaw_deg")) < -20.0):
				_cl_done[1] = true
			if _pass_on and _sig == 1: _cl_done[2] = true
		&"park":
			if _sig != 0: _cl_done[0] = true
			if _look != &"front": _cl_done[1] = true
			if _bay != null and _car_in_bay(0.15): _cl_done[2] = true
	_cl_emit()


# ================================================================ parking

func _find_bay() -> RoadMap.ParkingBay:
	var fallback: RoadMap.ParkingBay = null
	for b in map.bays:
		if b.target and b.kind == parking_kind:
			return b
		if b.target and fallback == null:
			fallback = b
	if fallback != null:
		return fallback
	for b in map.bays:
		if not b.occupied and b.kind == parking_kind:
			return b
	return null

## Largest overhang (m) of the car's corners beyond the bay lines: x = across, y = along.
func _bay_overhang() -> Vector2:
	var he: Variant = player.get(&"half_extents")
	var h: Vector2 = he if he is Vector2 else Vector2(0.9, HALF_LEN)
	var right := _head.cross(Vector3.UP)
	var ox := -INF
	var oz := -INF
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			var corner: Vector3 = _pos + right * (h.x * sx) + _head * (h.y * sz)
			var l := (corner - _bay.center).rotated(Vector3.UP, -_bay.yaw)
			ox = maxf(ox, absf(l.x) - _bay.size.x * 0.5)
			oz = maxf(oz, absf(l.z) - _bay.size.y * 0.5)
	return Vector2(ox, oz)

func _car_in_bay(tol: float) -> bool:
	var o := _bay_overhang()
	return o.x <= tol and o.y <= tol

func _bay_angle_err() -> float:
	var bay_fwd := Vector3.FORWARD.rotated(Vector3.UP, _bay.yaw)
	return rad_to_deg(acos(clampf(absf(bay_fwd.dot(_head)), 0.0, 1.0)))

func _check_parking(dt: float) -> void:
	if parking_kind == &"" or _park_judged:
		return
	if _speed < -0.3:
		_park_reversed += -_speed * dt
		if _look != &"front":
			_park_looked_back = true
	if _bay == null:
		return
	var l := (_pos - _bay.center).rotated(Vector3.UP, -_bay.yaw)
	var centre_in := absf(l.x) < _bay.size.x * 0.5 and absf(l.z) < _bay.size.y * 0.5
	var near := absf(l.x) < _bay.size.x * 0.5 + 1.0 and absf(l.z) < _bay.size.y * 0.5 + 1.5
	if absf(_speed) < 0.2 and near and _t > 3.0:
		_park_still += dt
	else:
		_park_still = 0.0
		return
	var done := (_gear == &"P" and _park_still >= 0.4) or (_park_still >= 2.0 and centre_in and _bay_angle_err() < 25.0)
	if done:
		_judge_parking()

func _judge_parking() -> void:
	_park_judged = true
	_last_fault_t = -100.0
	var o := _bay_overhang()
	var over := maxf(o.x, o.y)
	var ok := true
	if over > 0.4:
		ok = false
		_fault(&"parking_outside", "חלק מהרכב נשאר מחוץ לסימון החנייה")
	elif over > 0.12:
		ok = false
		_last_fault_t = -100.0
		_fault(&"parking_on_line", "הרכב עומד על קו הסימון")
	else:
		_praise("הרכב בתוך הסימון", true)
	var ang := _bay_angle_err()
	_last_fault_t = -100.0
	if ang > 20.0:
		ok = false
		_fault(&"parking_crooked", "הרכב עומד באלכסון (%d מעלות)" % int(ang), SEV_SEVERE)
	elif ang > 9.0:
		ok = false
		_fault(&"parking_crooked", "הרכב לא לגמרי ישר (%d מעלות)" % int(ang))
	else:
		_good.append("הרכב ישר בחנייה")
	if _bay.kind == &"parallel" and over <= 0.4:
		# the kerb is on the side of the bay that is farther from the road
		var bay_right := Vector3.RIGHT.rotated(Vector3.UP, _bay.yaw)
		var kerb_sign := 1.0
		var pr := map.project(_bay.center, Vector3.ZERO, 12.0)
		if not pr.is_empty():
			var to_road: Vector3 = map.lane_pos(int(pr.lane), float(pr.s)) - _bay.center
			kerb_sign = -1.0 if to_road.dot(bay_right) > 0.0 else 1.0
		var lx := (_pos - _bay.center).dot(bay_right) * kerb_sign
		var he: Variant = player.get(&"half_extents")
		var hx: float = (he as Vector2).x if he is Vector2 else 0.9
		var kerb_gap := _bay.size.x * 0.5 - (lx + hx)
		_last_fault_t = -100.0
		if kerb_gap > 0.6:
			ok = false
			_fault(&"parking_far_from_kerb", "%d ס\"מ מאבן השפה, רצוי עד 40" % int(kerb_gap * 100.0))
		elif kerb_gap <= 0.42:
			_good.append("מרחק טוב מאבן השפה")
	_last_fault_t = -100.0
	if _park_reversed > 2.0 and not _park_looked_back:
		_fault(&"parking_no_mirrors", "בנסיעה לאחור מסתכלים במראות ולאחור")
	elif _park_reversed > 2.0:
		_good.append("הסתכלת במראות בנסיעה לאחור")
	if ok and faults.is_empty():
		Bus.instruction.emit("חנייה מצוינת", &"praise")
	else:
		Bus.instruction.emit("סיימנו את החנייה", &"info")
	_schedule_finish(1.5)


# ================================================================ finish + summary

func _check_finish() -> void:
	if _finish_at < 0.0:
		if parking_kind != &"":
			if _t >= _time_limit and not _park_judged:
				_park_judged = true
				_fault(&"parking_incomplete", "הזמן נגמר לפני שהרכב חנה במקום")
				_schedule_finish(1.5)
		elif _t >= _time_limit and (_cur == null or _is_road(_cur) or _t >= _time_limit + 20.0):
			Bus.instruction.emit("סיימנו, אפשר לעצור בצד", &"info")
			_schedule_finish(1.5)
		elif _cur != null and not route.is_empty() and _cur.id == route[route.size() - 1] \
				and _cur.next.is_empty() and _cur.length - _s < 12.0 and _odo - _odo0 > 30.0:
			Bus.instruction.emit("הגענו, סיימנו את הנסיעה", &"info")
			_schedule_finish(1.5)
	if _finish_at >= 0.0 and _t >= _finish_at:
		finished = true
		_cl_mode = &""
		Bus.checklist_changed.emit("", [])
		Bus.drive_finished.emit(summary())

func summary() -> Dictionary:
	var light := _count(SEV_LIGHT)
	var severe := _count(SEV_SEVERE)
	var stops := _count(SEV_STOP)
	var passed := stops == 0 and severe < MAX_SEVERE and light < MAX_LIGHT and not (severe >= 1 and light >= 4)
	var distance := maxf(0.0, _odo - _odo0)
	var good: Array[String] = _good.duplicate()
	var ids := {}
	for f in faults:
		ids[f.id] = true
	if parking_kind == &"" and distance > 250.0:
		if not ids.has(&"speeding") and not ids.has(&"speeding_severe"):
			good.append("שמרת על המהירות המותרת")
		if not ids.has(&"no_signal") and not ids.has(&"no_signal_lane") and not ids.has(&"roundabout_exit_signal"):
			good.append("איתתת בזמן")
		if stops == 0 and severe == 0:
			good.append("נסיעה בטוחה, בלי טעויות חמורות")
	var title := ""
	if parking_kind != &"":
		if faults.is_empty():
			title = "חנייה מושלמת"
		elif passed:
			title = "חנייה טובה"
		else:
			title = "נתרגל את החנייה שוב"
	elif is_test:
		if stops > 0:
			title = "הטסט הופסק"
		else:
			title = "עברת את הטסט" if passed else "נכשלת בטסט"
	else:
		if stops > 0 and _stopped:
			title = "הנסיעה הופסקה"
		elif faults.is_empty():
			title = "נסיעה מצוינת"
		elif passed:
			title = "כל הכבוד, נסיעה טובה"
		else:
			title = "יש עוד על מה לעבוד"
	return {
		"passed": passed,
		"stopped": stops > 0 if is_test else _stopped,
		"light": light,
		"severe": severe,
		"faults": faults.duplicate(),
		"duration": _t,
		"distance": distance,
		"title": title,
		"good": good,
	}
