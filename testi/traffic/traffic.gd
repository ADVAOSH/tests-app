class_name Traffic
extends Node3D
## NPC vehicles, pedestrians and surprise events. One simulation loop for everybody (step()).

const MAX_VEHICLES := 14
const BRAKE := 2.5            ## comfortable deceleration used for planning
const HARD_BRAKE := 7.5
const STUCK_LIMIT := 60.0

var map: RoadMap
var player: Node3D
var rng := RandomNumberGenerator.new()
var density := 0.5
var events := false
var auto_step := true
var vehicles: Array[Npc] = []
var peds: Array[Npc] = []
var now := 0.0
var elapsed := 0.0

var _dt := 0.016
var _p_pos := Vector3.ZERO
var _p_prev := Vector3.INF
var _p_vel := Vector3.ZERO
var _p_fwd := Vector3.FORWARD
var _p_speed := 0.0
var _p_he := Vector2(0.9, 2.1)
var _p_lane := -1
var _p_s := 0.0
var _p_lat := 0.0
var _p_still := 0.0
var _spawn_lanes: Array[int] = []
var _walk_lanes: Array[int] = []
var _walk_off := {}
var _cw := {}                          ## lane id -> Array of [s_in, zone index]
var _zones: Array[RoadMap.Zone] = []   ## crosswalk zones
var _claims := {}                      ## junction id -> Array[Npc]
var _min_spawn := 60.0
var _max_spawn := 150.0
var _despawn := 175.0
var _spawn_t := 0.0
var _ped_t := 0.0
var _max_n := 7
var _max_walk := 4
# events
var _ev_next := 40.0
var _ev_actor: Npc = null
var _ev_kind: StringName = &""
var _ev_state := 0
var _ev_age := 0.0
var _ev_last: StringName = &""
static var _blink_mat: StandardMaterial3D
static var _blink_mesh: ArrayMesh

func setup(p_map: RoadMap, p_player: Node3D, p_seed: int, p_density: float, p_events: bool) -> void:
	map = p_map
	player = p_player
	rng.seed = p_seed * 7919 + 13
	density = clampf(p_density, 0.0, 1.0)
	events = p_events
	_max_n = int(round(MAX_VEHICLES * density))
	_max_walk = int(round(2.0 + 3.0 * density)) if density > 0.0 else 1
	if player != null:
		var he: Variant = player.get("half_extents")
		if he is Vector2: _p_he = he
	_spawn_lanes.clear(); _walk_lanes.clear(); _cw.clear(); _zones.clear(); _claims.clear()
	if map == null: return
	for l in map.lanes:
		if l.points.size() < 2 or l.kind != &"drive": continue
		if l.length >= 22.0: _spawn_lanes.append(l.id)
		if l.right == -1 and l.length >= 24.0:
			_walk_lanes.append(l.id)
			_walk_off[l.id] = _sidewalk_offset(l)
	for z in map.zones:
		if z.type != &"crosswalk": continue
		var zi := _zones.size()
		_zones.append(z)
		for l in map.lanes:
			if l.kind == &"parking": continue
			for i in l.points.size():
				if z.contains(l.points[i]):
					if not _cw.has(l.id): _cw[l.id] = []
					(_cw[l.id] as Array).append([maxf(l.cum[i] - 1.0, 0.0), zi])
					break
	var diag := map.bounds.size.length()
	if diag > 1.0 and diag < 260.0:
		_min_spawn = clampf(diag * 0.22, 14.0, 60.0)
		_despawn = maxf(175.0, diag * 1.2)

func _sidewalk_offset(l: RoadMap.Lane) -> float:
	var off := l.width * 0.5 + 1.6
	var n := l.points.size()
	var step_i := maxi(1, n / 8)
	for i in range(0, n - 1, step_i):
		var d := (l.points[mini(i + 1, n - 1)] - l.points[i]).normalized()
		var p := l.points[i] + d.cross(Vector3.UP) * off
		for b in map.bays:
			if b.center.distance_to(p) < maxf(b.size.x, b.size.y) * 0.5 + 0.4:
				return off + minf(b.size.x, b.size.y) + 0.3
	return off

func _process(dt: float) -> void:
	if not auto_step or map == null: return
	var t := -1.0
	var g := get_node_or_null("/root/Game")
	if g != null:
		var st: Variant = g.get("sim_time")
		if st is float: t = st
	step(dt, t)

## Advance the whole simulation. `t` = light clock time (Game.sim_time); < 0 => internal clock.
func step(dt: float, t: float = -1.0) -> void:
	if map == null or map.lanes.is_empty(): return
	dt = minf(dt, 0.1)
	if dt <= 0.0: return
	_dt = dt
	now = t if t >= 0.0 else now + dt
	elapsed += dt
	_update_player(dt)
	_spawn_t -= dt
	if _spawn_t <= 0.0:
		_spawn_t = 0.35
		_try_spawn()
	for n in vehicles:
		_step_vehicle(n, dt)
	_step_peds(dt)
	if events: _step_events(dt)
	_cleanup()

# ------------------------------------------------------------------ player
func _update_player(dt: float) -> void:
	if player == null or not is_instance_valid(player): return
	var inside := player.is_inside_tree()
	_p_pos = player.global_position if inside else player.position
	var bz: Vector3 = (player.global_transform.basis.z if inside else player.transform.basis.z)
	_p_fwd = -bz.normalized()
	if _p_prev != Vector3.INF:
		_p_vel = (_p_pos - _p_prev) / dt
		if _p_vel.length() > 60.0: _p_vel = Vector3.ZERO   # teleport
	_p_prev = _p_pos
	_p_speed = _p_vel.length()
	_p_still = _p_still + dt if _p_speed < 0.4 else 0.0
	var pr := map.project(_p_pos, _p_fwd, 6.0)
	if pr.is_empty():
		_p_lane = -1
	else:
		_p_lane = pr.lane
		_p_s = pr.s
		_p_lat = pr.lateral

func _in_view(p: Vector3) -> bool:
	var rel := p - _p_pos
	rel.y = 0.0
	var d := rel.length()
	if d < 0.5: return true
	return rel.dot(_p_fwd) / d > 0.25

# ------------------------------------------------------------------ spawning
func _pick_kind() -> StringName:
	var w := {&"car": 40.0, &"hatch": 28.0, &"taxi": 6.0 + 4.0 * density, &"van": 5.0 + 7.0 * density,
		&"truck": 6.0 * density, &"bus": 6.0 * density, &"moto": 3.0 + 4.0 * density, &"scooter": 2.0 * density}
	var tot := 0.0
	for k: StringName in w: tot += w[k]
	var r := rng.randf() * tot
	for k: StringName in w:
		r -= w[k]
		if r <= 0.0: return k
	return &"car"

func _make_vehicle(kind: StringName, lane_id: int, s: float) -> Npc:
	var n := Npc.new()
	n.kind = kind
	n.half_extents = VehicleKit.size(kind)
	var col := Color.WHITE
	if kind in [&"car", &"hatch", &"van"]: col = VehicleKit.random_color(rng)
	elif kind == &"truck": col = [Color(0.16, 0.30, 0.58), Color(0.72, 0.13, 0.14), Color(0.93, 0.55, 0.16), Color(0.2, 0.42, 0.36)][rng.randi() % 4]
	elif kind == &"moto": col = [Color(0.85, 0.12, 0.12), Color(0.1, 0.35, 0.75), Color(0.12, 0.12, 0.14)][rng.randi() % 3]
	n.add_child(VehicleKit.make(kind, col))
	n.lane_id = lane_id
	n.s = s
	n.v_factor = rng.randf_range(0.80, 0.96)
	match kind:
		&"truck": n.accel = 1.3; n.v_factor *= 0.9
		&"bus": n.accel = 1.4; n.v_factor *= 0.9
		&"moto": n.accel = 3.2; n.v_factor = rng.randf_range(0.95, 1.0)
		&"scooter": n.accel = 1.8; n.max_speed = 5.0
	n.add_to_group(&"npc")
	n.set_meta(&"half_extents", n.half_extents)
	_choose_next(n)
	n.dir = map.lane_dir(lane_id, s)
	if kind == &"scooter":
		n.mode = &"kerb"
		n.lat = map.lanes[lane_id].width * 0.5 - 0.25
		n.lat_target = n.lat
	add_child(n)
	vehicles.append(n)
	_place(n, 1.0)
	return n

func _spot_free(p: Vector3, r: float) -> bool:
	for o in vehicles:
		if o.position.distance_to(p) < r + o.half_extents.y: return false
	return _p_pos.distance_to(p) > r + 3.0

func _try_spawn() -> void:
	if vehicles.size() >= _max_n or _spawn_lanes.is_empty(): return
	for attempt in 8:
		var lid: int = _spawn_lanes[rng.randi() % _spawn_lanes.size()]
		var l := map.lanes[lid]
		var kind := _pick_kind()
		var hl := VehicleKit.size(kind).y
		if l.length < hl * 2.0 + 12.0: continue
		var s := rng.randf_range(hl + 1.0, l.length - hl - 9.0)
		var p := map.lane_pos(lid, s)
		var d := p.distance_to(_p_pos)
		if d < _min_spawn or d > _max_spawn: continue
		if _min_spawn >= 59.0 and d < 110.0 and _in_view(p): continue
		if not _spot_free(p, 12.0): continue
		var blocked := false
		for o in vehicles:
			if o.is_stopped_obstacle and o.lane_id == lid and o.s > s: blocked = true
		if blocked: continue
		var n := _make_vehicle(kind, lid, s)
		var v0 := float(l.speed_limit) / 3.6 * n.v_factor
		n.speed = minf(minf(v0, n.max_speed) * 0.7, sqrt(2.0 * BRAKE * maxf(l.length - s - hl - 6.0, 0.0)))
		return

## Test / screenshot helper: populate around a point regardless of the player's view.
func debug_fill(center: Vector3, radius: float) -> void:
	var keep := [_min_spawn, _max_spawn, _p_pos]
	for i in 200:
		if vehicles.size() >= _max_n: break
		_min_spawn = 9.0; _max_spawn = radius; _p_pos = center
		_try_spawn()
	_min_spawn = keep[0]; _max_spawn = keep[1]; _p_pos = keep[2]

func _choose_next(n: Npc) -> void:
	var l := map.lanes[n.lane_id]
	n.next_lane = -1
	n.indicator = 0
	var opts: Array[int] = []
	for id in l.next:
		if id < 0 or id >= map.lanes.size(): continue
		var nl := map.lanes[id]
		if nl.kind == &"parking" or nl.points.size() < 2: continue
		opts.append(id)
	if opts.is_empty(): return
	if n.mode == &"filter" and _p_lane >= 0:
		for id in opts:
			if id == _p_lane or map.lanes[id].next.has(_p_lane):
				n.next_lane = id
				return
	n.next_lane = opts[rng.randi() % opts.size()]
	if n.half_extents.y > 3.0:
		for id in opts:
			if map.lanes[id].turn == &"S": n.next_lane = id
	var t := map.lanes[n.next_lane].turn
	n.indicator = -1 if t == &"L" else (1 if t == &"R" else 0)

# ------------------------------------------------------------------ vehicle step
func _path_pos(n: Npc, ds: float) -> Vector3:
	var l := map.lanes[n.lane_id]
	var q := n.s + ds
	if q > l.length and n.next_lane >= 0:
		return map.lane_pos(n.next_lane, q - l.length)
	return map.lane_pos(n.lane_id, q)

func _place(n: Npc, w: float) -> void:
	var hl := n.half_extents.y * 0.8
	var a := _path_pos(n, -hl)
	var b := _path_pos(n, hl)
	var d := b - a
	d.y = 0.0
	if d.length() < 0.2: d = map.lane_dir(n.lane_id, n.s)
	n.dir = n.dir.lerp(d.normalized(), clampf(w, 0.0, 1.0)).normalized()
	if n.dir.length_squared() < 0.5: n.dir = d.normalized()
	var right := n.dir.cross(Vector3.UP)
	n.position = map.lane_pos(n.lane_id, n.s) + right * n.lat
	n.rotation.y = atan2(-n.dir.x, -n.dir.z)
	n.velocity = n.dir * n.speed

## Centre distance along n's path to a point (lane, s); -1 if not on the path ahead.
func _path_gap(n: Npc, olane: int, os: float) -> float:
	if olane == n.lane_id:
		return os - n.s if os > n.s else -1.0
	if n.next_lane < 0: return -1.0
	var rem := map.lanes[n.lane_id].length - n.s
	if olane == n.next_lane: return rem + os
	var nl := map.lanes[n.next_lane]
	if rem + nl.length < 45.0 and nl.next.has(olane): return rem + nl.length + os
	return -1.0

## Free distance from n's front bumper to a box seen in n's straight corridor (INF if none).
func _corridor(n: Npc, opos: Vector3, odir: Vector3, ohe: Vector2, margin: float, ignore_oncoming: bool) -> float:
	var rel := opos - n.position
	var f := rel.dot(n.dir)
	if f <= 0.0 or f > 32.0: return INF
	var l := rel.dot(n.dir.cross(Vector3.UP))
	var dd := n.dir.dot(odir)
	var olen := ohe.y
	var owid := ohe.x
	if absf(dd) < 0.6:
		olen = lerpf(ohe.x, ohe.y, 0.5)
		owid = ohe.y
	if absf(l) > n.half_extents.x + owid + margin: return INF
	if dd < -0.3 and (ignore_oncoming or absf(l) > 1.25): return INF
	return f - n.half_extents.y - olen

func _step_vehicle(n: Npc, dt: float) -> void:
	n.age += dt
	if n.blink != null:
		n.blink.visible = fmod(elapsed, 0.9) < 0.45
	if n.is_stopped_obstacle or n.mode == &"parked":
		n.speed = 0.0
		n.velocity = Vector3.ZERO
		return
	var lane := map.lanes[n.lane_id]
	var hl := n.half_extents.y
	var rem := lane.length - n.s
	var v0 := minf(float(lane.speed_limit) / 3.6 * n.v_factor, n.max_speed)
	if lane.kind == &"roundabout": v0 = minf(v0, 5.5)
	elif lane.kind != &"drive": v0 = minf(v0, 7.0 if lane.turn == &"S" else 4.5)
	elif n.next_lane >= 0 and lane.junction_id >= 0 and rem < 22.0:
		var nt := map.lanes[n.next_lane]
		if nt.turn == &"L" or nt.turn == &"R" or nt.kind == &"roundabout" or lane.control == &"roundabout" or lane.control == &"yield" or lane.control == &"stop":
			v0 = minf(v0, lerpf(5.0, v0, clampf((rem - 8.0) / 14.0, 0.0, 1.0)))
	var g0 := 1.3 if n.half_extents.x < 0.5 else 2.2
	var gap := INF
	var lead_v := 0.0
	var margin := 0.12 if (n.mode == &"filter" or n.mode == &"kerb") else 0.35
	n.blocked_by_static = false
	n.lead_static = false
	# --- other vehicles
	for o in vehicles:
		if o == n: continue
		var g := INF
		var pd := _path_gap(n, o.lane_id, o.s)
		var lat_clear := absf(o.lat - n.lat) > n.half_extents.x + o.half_extents.x + margin
		if pd >= 0.0:
			if lat_clear: continue
			g = pd - hl - o.half_extents.y
		else:
			if o.position.distance_squared_to(n.position) > 1600.0: continue
			g = _corridor(n, o.position, o.dir, o.half_extents, margin, n.passing != null and not o.is_stopped_obstacle)
		if g == INF: continue
		if o.is_stopped_obstacle or o.mode == &"parked":
			if n.passing == null and g < 16.0 and pd >= 0.0 and _left_clear(n, lane):
				n.passing = o
			if n.passing == o:
				v0 = minf(v0, 3.0 if absf(o.lat - n.lat) < 2.2 else 6.0)
				g += 1.6
			elif g < 20.0:
				n.blocked_by_static = true
		if g < gap:
			gap = g
			lead_v = maxf(o.speed * o.dir.dot(n.dir), 0.0)
			n.lead_static = o.blocked_by_static and o.speed < 0.3 and g < 12.0
	if n.lead_static and gap < 12.0: n.blocked_by_static = true
	# --- the player's car
	if player != null:
		var gp := INF
		var pd2 := _path_gap(n, _p_lane, _p_s) if _p_lane >= 0 else -1.0
		if pd2 >= 0.0 and _p_fwd.dot(n.dir) > 0.3:
			if absf(_p_lat - n.lat) <= n.half_extents.x + _p_he.x + margin:
				gp = pd2 - hl - _p_he.y
		elif _p_pos.distance_squared_to(n.position) < 1600.0:
			gp = _corridor(n, _p_pos, _p_fwd, _p_he, margin, false)
		if gp < gap:
			gap = gp
			lead_v = maxf(_p_vel.dot(n.dir), 0.0)
			if _p_still > 4.0 and gp < 15.0: n.blocked_by_static = true
	# --- passing a stopped obstacle
	if n.passing != null:
		var o2 := n.passing
		if not is_instance_valid(o2) or o2.dead or o2.lane_id != n.lane_id or n.s > o2.s + o2.half_extents.y + hl + 2.5 or not (o2.is_stopped_obstacle or o2.mode == &"parked"):
			n.passing = null
			n.lat_target = 0.0
		else:
			n.lat_target = o2.lat - o2.half_extents.x - n.half_extents.x - 0.9
	# --- stop points (distance for the front bumper)
	var stop := INF
	if lane.kind == &"drive" and not n.committed:
		if n.next_lane < 0:
			stop = rem - hl - 1.0
		elif lane.junction_id >= 0 and lane.junction_id < map.junctions.size():
			var stop_s := lane.length - 0.8
			if _cw.has(lane.id):
				for e: Array in _cw[lane.id]:
					var cs: float = e[0]
					if cs > lane.length - 16.0: stop_s = minf(stop_s, cs - 0.6)
			var dfront := stop_s - (n.s + hl)
			if dfront < 60.0:
				var go := _may_enter(n, lane, dfront)
				if go and dfront < 1.2:
					n.committed = true
				elif not go and dfront > -1.5:
					stop = maxf(dfront, 0.0)
					if n.speed < 0.3 and dfront < 4.0: n.wait += dt
	# --- pedestrians on crosswalks
	stop = minf(stop, _crosswalk_stop(n, n.lane_id, -n.s - hl))
	if n.next_lane >= 0 and rem < 40.0:
		stop = minf(stop, _crosswalk_stop(n, n.next_lane, rem - hl))
	# --- speed control
	var target := v0
	if gap < INF:
		target = minf(target, sqrt(maxf(2.0 * BRAKE * (gap - g0), 0.0) + lead_v * lead_v * 0.8) if gap > g0 else 0.0)
	if stop < INF:
		target = minf(target, sqrt(2.0 * BRAKE * maxf(stop - 0.15, 0.0)))
	if target > n.speed: n.speed = minf(target, n.speed + n.accel * dt)
	else: n.speed = maxf(target, n.speed - HARD_BRAKE * dt)
	if n.speed < 0.02: n.speed = 0.0
	n.stuck = n.stuck + dt if n.speed < 0.25 else 0.0
	# --- advance
	n.s += n.speed * dt
	var guard := 0
	while n.s >= map.lanes[n.lane_id].length and guard < 4:
		guard += 1
		var cur := map.lanes[n.lane_id]
		if n.next_lane < 0:
			n.s = cur.length
			break
		n.s -= cur.length
		if cur.kind == &"drive": n.from_lane = cur.id
		n.lane_id = n.next_lane
		n.committed = false
		n.stop_done = false
		n.stop_hold = 0.0
		n.wait = 0.0
		var nl := map.lanes[n.lane_id]
		if nl.kind == &"drive":
			_release(n)
			if n.mode == &"kerb":
				n.lat_target = nl.width * 0.5 - 0.25
		_choose_next(n)
	n.lat = move_toward(n.lat, n.lat_target, 1.4 * dt * clampf(n.speed / 2.0, 0.0, 1.0))
	_place(n, dt * 9.0)

func _left_clear(n: Npc, lane: RoadMap.Lane) -> bool:
	if not lane.oncoming_left and lane.left < 0: return false
	if lane.length - n.s < 30.0: return false
	var right := n.dir.cross(Vector3.UP)
	var w := lane.width
	for o in vehicles:
		if o == n: continue
		if not _left_ok(o.position - n.position, n.dir, right, w, o.dir, o.speed): return false
	return _left_ok(_p_pos - n.position, n.dir, right, w, _p_fwd, _p_speed)

func _left_ok(rel: Vector3, dir: Vector3, right: Vector3, w: float, odir: Vector3, ospeed: float) -> bool:
	var l := rel.dot(right)
	if l > -w * 0.45 or l < -w * 1.6: return true
	var f := rel.dot(dir)
	if f < -12.0: return true
	if dir.dot(odir) < 0.0:
		return f > 45.0 + ospeed * 6.0
	return f > 28.0

func _crosswalk_stop(n: Npc, lane_id: int, base: float) -> float:
	if not _cw.has(lane_id): return INF
	var best := INF
	for e: Array in _cw[lane_id]:
		var cs: float = e[0]
		var d := base + cs - 0.6
		if d < -1.0 or d > 45.0: continue
		var zid := _zones[e[1]].id
		for p in peds:
			if p.crossing_zone == zid:
				# only while the pedestrian is not already safely past this lane
				var rel := p.position - map.lane_pos(lane_id, cs + 2.0)
				var side := rel.dot(map.lane_dir(lane_id, cs).cross(Vector3.UP))
				var mv := p.velocity.dot(map.lane_dir(lane_id, cs).cross(Vector3.UP))
				if absf(side) < 2.4 or side * mv < 0.0:
					best = minf(best, maxf(d, 0.0))
	return best

# ------------------------------------------------------------------ junction rules
func _release(n: Npc) -> void:
	if n.claim >= 0 and _claims.has(n.claim):
		(_claims[n.claim] as Array).erase(n)
	n.claim = -1

func _approach_dist(lane_id: int, s: float) -> float:
	return map.lanes[lane_id].length - s

## May n (on drive lane `lane`, front bumper `dfront` metres before its stop line) enter the junction?
func _may_enter(n: Npc, lane: RoadMap.Lane, dfront: float) -> bool:
	var j := map.junctions[lane.junction_id]
	var ctl := lane.control
	if ctl == &"light":
		var ok := true
		if lane.light_id >= 0 and lane.light_id < map.lights.size():
			var ls := map.lights[lane.light_id]
			var st := LightClock.state(ls.group, now, ls.offset)
			if st == &"red" or st == &"red_yellow": ok = false
			elif st == &"yellow":
				ok = n.speed * n.speed / (2.0 * maxf(dfront, 0.1)) > 4.0
		if not ok:
			_release(n)
			n.wait = 0.0
			n.dbg = &"red"
			return false
	elif ctl == &"stop" and not n.stop_done:
		if dfront < 3.0 and n.speed < 0.3:
			n.stop_hold += _dt
			if n.stop_hold > 1.0: n.stop_done = true
		if not n.stop_done:
			n.wait = 0.0
			return false
	if n.claim == j.id: return true
	if dfront > 16.0 + n.speed * 2.2: return true
	var end_pos := lane.points[lane.points.size() - 1]
	var my_dir := map.lane_dir(lane.id, lane.length)
	var my_turn := map.lanes[n.next_lane].turn if n.next_lane >= 0 else &"S"
	var patient := n.wait < 9.0
	# roundabouts: give way to whoever is on the ring near my entry
	if j.kind == &"roundabout" or ctl == &"roundabout":
		var r_far := 11.0 if patient else 5.5
		for o in vehicles:
			if o == n or not j.inner.has(o.lane_id) or lane.next.has(o.lane_id) and o.from_lane == lane.id: continue
			n.dbg = &"ring"
			if not _ring_ok(o.position, o.dir, end_pos, r_far + o.half_extents.y - 2.0, 3.0 + o.half_extents.y): return false
		if _p_lane >= 0 and j.inner.has(_p_lane) and not _ring_ok(_p_pos, _p_fwd, end_pos, r_far, 5.0): return false
		return true
	# exclusive use of the junction box (compatible movements may share)
	if not _claims.has(j.id): _claims[j.id] = []
	var holders: Array = _claims[j.id]
	for h: Npc in holders:
		if not is_instance_valid(h) or h.dead: continue
		if h.from_lane == lane.id or (h.lane_id == lane.id): continue
		var hd := map.lane_dir(h.from_lane, 1e9) if h.from_lane >= 0 and h.claim_turn != &"" else h.dir
		if h.lane_id != h.from_lane and j.incoming.has(h.lane_id): hd = map.lane_dir(h.lane_id, 1e9)
		if hd.dot(my_dir) < -0.7 and my_turn != &"L" and h.claim_turn != &"L": continue
		n.dbg = &"claim"
		return false
	# the player inside the box
	if _p_pos.distance_to(j.center) < maxf(j.radius - 2.0, 3.0) and (_p_still < 6.0 or n.wait < 6.0):
		if _p_lane != lane.id:
			n.dbg = &"player_in"
			return false
	# give-way rules against approaching traffic
	n.dbg = &"yield"
	if patient:
		var right := my_dir.cross(Vector3.UP)
		for o in vehicles:
			if o == n or not j.incoming.has(o.lane_id) or o.lane_id == lane.id: continue
			if _must_yield(ctl, my_turn, my_dir, right, map.lanes[o.lane_id], _approach_dist(o.lane_id, o.s), o.speed): return false
		if _p_lane >= 0 and _p_lane != lane.id and j.incoming.has(_p_lane):
			if _must_yield(ctl, my_turn, my_dir, right, map.lanes[_p_lane], _approach_dist(_p_lane, _p_s), maxf(_p_speed, 2.0) if _p_still < 2.0 else 0.0): return false
	holders.append(n)
	n.claim = j.id
	n.claim_turn = my_turn if my_turn != &"" else &"S"
	n.from_lane = lane.id
	n.wait = 0.0
	return true

func _ring_ok(opos: Vector3, odir: Vector3, entry: Vector3, r_far: float, r_near: float) -> bool:
	var rel := entry - opos
	rel.y = 0.0
	var d := rel.length()
	if d < r_near: return false
	if d < r_far and rel.dot(odir) > -1.5: return false
	return true

func _must_yield(ctl: StringName, my_turn: StringName, my_dir: Vector3, right: Vector3, ol: RoadMap.Lane, odist: float, ospeed: float) -> bool:
	if ospeed < 1.2: return false
	if odist > maxf(14.0, ospeed * 4.5): return false
	var od := map.lane_dir(ol.id, ol.length)
	var o_minor := ol.control == &"stop" or ol.control == &"yield"
	if ctl == &"light":
		# only relevant: unprotected left turn against oncoming traffic
		return my_turn == &"L" and od.dot(my_dir) < -0.6
	if ctl == &"stop" or ctl == &"yield":
		if not o_minor: return true
	elif ctl == &"":
		if not o_minor and ol.control == &"priority": return true
		if ol.control == &"" and od.dot(right) < -0.5: return true   # coming from my right
	if my_turn == &"L" and od.dot(my_dir) < -0.6 and not (o_minor and ctl == &"priority"): return true
	return false

# ------------------------------------------------------------------ pedestrians
func _make_ped(variant: int) -> Npc:
	var n := Npc.new()
	n.kind = &"pedestrian"
	n.half_extents = VehicleKit.size(&"pedestrian")
	n.lane_id = -1
	n.add_child(VehicleKit.pedestrian(variant))
	n.add_to_group(&"npc")
	n.add_to_group(&"pedestrian")
	n.set_meta(&"half_extents", n.half_extents)
	add_child(n)
	peds.append(n)
	return n

func _walker_pos(n: Npc) -> Vector3:
	var d := map.lane_dir(n.walk_lane, n.s)
	var p := map.lane_pos(n.walk_lane, n.s) + d.cross(Vector3.UP) * n.walk_off
	p.y = 0.15
	return p

func _spawn_peds() -> void:
	var walkers := 0
	var crossers := {}
	for p in peds:
		if p.ped_state == &"walk": walkers += 1
		elif p.zone_idx >= 0: crossers[p.zone_idx] = true
	var near_min := minf(28.0, _min_spawn)
	if walkers < _max_walk and not _walk_lanes.is_empty():
		for attempt in 6:
			var lid: int = _walk_lanes[rng.randi() % _walk_lanes.size()]
			var l := map.lanes[lid]
			var s := rng.randf_range(7.0, l.length - 7.0)
			var p0 := map.lane_pos(lid, s)
			var d := p0.distance_to(_p_pos)
			if d < near_min or d > 95.0: continue
			if d < 55.0 and _in_view(p0) and near_min >= 28.0: continue
			var n := _make_ped(rng.randi() % 8)
			n.ped_state = &"walk"
			n.walk_lane = lid
			n.s = s
			n.walk_off = _walk_off.get(lid, l.width * 0.5 + 1.6) + rng.randf_range(-0.3, 0.5)
			n.walk_dir = 1.0 if rng.randf() < 0.5 else -1.0
			n.walk_speed = rng.randf_range(1.1, 1.5)
			n.position = _walker_pos(n)
			break
	if crossers.size() < 3:
		for zi in _zones.size():
			if crossers.has(zi): continue
			var z := _zones[zi]
			var d2 := z.center.distance_to(_p_pos)
			if d2 > 110.0 or d2 < minf(45.0, _min_spawn): continue
			if rng.randf() > 0.6: continue
			_make_crosser(zi, false)
			break

func _make_crosser(zi: int, late: bool) -> Npc:
	var z := _zones[zi]
	var n := _make_ped(rng.randi() % 8)
	var ax := Vector3.RIGHT.rotated(Vector3.UP, z.yaw)
	var along := Vector3.FORWARD.rotated(Vector3.UP, z.yaw)
	var side := 1.0 if rng.randf() < 0.5 else -1.0
	var jitter := along * rng.randf_range(-0.35, 0.35) * z.size.y
	n.pa = z.center + ax * side * (z.size.x * 0.5 + 0.9) + jitter
	n.pb = z.center - ax * side * (z.size.x * 0.5 + 0.9) + jitter
	n.pa.y = 0.15; n.pb.y = 0.15
	n.zone_idx = zi
	n.ped_state = &"wait"
	n.cooldown = 0.0 if late else rng.randf_range(0.0, 6.0)
	n.late = late
	n.walk_speed = 2.3 if late else rng.randf_range(1.25, 1.5)
	if late: n.pa += ax * side * 1.6
	n.position = n.pa
	n.rotation.y = atan2(-(n.pb - n.pa).x, -(n.pb - n.pa).z)
	return n

func _step_peds(dt: float) -> void:
	_ped_t -= dt
	if _ped_t <= 0.0:
		_ped_t = 0.7
		_spawn_peds()
	for n in peds:
		n.age += dt
		match n.ped_state:
			&"walk":
				var l := map.lanes[n.walk_lane]
				n.s += n.walk_dir * n.walk_speed * dt
				if n.s > l.length - 5.0: n.walk_dir = -1.0
				elif n.s < 5.0: n.walk_dir = 1.0
				var p := _walker_pos(n)
				var d := p - n.position
				n.velocity = d / dt
				n.position = p
				n.position.y = 0.15 + absf(sin(n.age * 7.0)) * 0.035
				if d.length_squared() > 1e-8: n.rotation.y = atan2(-d.x, -d.z)
				n.speed = n.walk_speed
			&"wait":
				n.velocity = Vector3.ZERO
				n.speed = 0.0
				n.cooldown -= dt
				if n.cooldown <= 0.0 and _should_cross(n):
					n.ped_state = &"cross"
					n.pt = 0.0
					n.crossing_zone = _zones[n.zone_idx].id
			&"cross":
				var total := n.pa.distance_to(n.pb)
				n.pt += n.walk_speed * dt
				var k := clampf(n.pt / maxf(total, 0.1), 0.0, 1.0)
				var p2 := n.pa.lerp(n.pb, k)
				var on_road := n.pt > 1.0 and n.pt < total - 1.0
				p2.y = (0.0 if on_road else 0.15) + absf(sin(n.age * 8.0)) * 0.035
				var dv := (n.pb - n.pa).normalized()
				n.velocity = dv * n.walk_speed
				n.speed = n.walk_speed
				n.position = p2
				n.rotation.y = atan2(-dv.x, -dv.z)
				if k >= 1.0:
					n.crossing_zone = -1
					n.ped_state = &"wait"
					n.late = false
					n.walk_speed = minf(n.walk_speed, 1.5)
					n.cooldown = rng.randf_range(14.0, 30.0)
					var tmp := n.pa; n.pa = n.pb; n.pb = tmp
					if n.pb.distance_to(n.pa) > 0.0:
						n.pb = n.pa + (n.pb - n.pa).normalized() * (_zones[n.zone_idx].size.x + 1.8)

func _should_cross(n: Npc) -> bool:
	var z := _zones[n.zone_idx]
	var rel := z.center - _p_pos
	rel.y = 0.0
	var d := rel.length()
	var approaching := d > 0.1 and _p_fwd.dot(rel / d) > 0.85 and _p_speed > 2.0
	# never step out in front of a moving NPC that can no longer stop comfortably
	for o in vehicles:
		var ro := z.center - o.position
		var od := ro.length()
		if od < 5.0 + o.speed * 2.2 and ro.dot(o.dir) > -2.0 and o.speed > 1.5: return false
	if n.late:
		var tta := d / maxf(_p_speed, 0.1)
		return approaching and d > 20.0 and tta < 3.6 and tta > 2.6
	if approaching:
		var tta2 := d / _p_speed
		return d > 24.0 and d < 65.0 and tta2 > 3.4 and tta2 < 7.0
	# idle life when the player is not about to arrive
	if d > 45.0 or _p_speed < 0.5 and d > 12.0 and not _in_view(z.center):
		return rng.randf() < 0.004
	return false

# ------------------------------------------------------------------ surprise events
func _spots_ahead(min_d: float, max_d: float) -> Array:
	var out := []
	if _p_lane < 0: return out
	var frontier := [[_p_lane, -_p_s]]
	var seen := {}
	var guard := 0
	while not frontier.is_empty() and guard < 40:
		guard += 1
		var e: Array = frontier.pop_front()
		var lid: int = e[0]
		var base: float = e[1]
		if seen.has(lid): continue
		seen[lid] = true
		var l := map.lanes[lid]
		if l.kind == &"drive":
			var s0 := maxf(14.0, min_d - base)
			var s1 := minf(l.length - 30.0, max_d - base)
			if s1 > s0: out.append([lid, rng.randf_range(s0, s1), base])
		if _cw.has(lid):
			for c: Array in _cw[lid]:
				var cd: float = base + float(c[0])
				if cd > 45.0 and cd < max_d: out.append([-1, c[1], cd])
		if base + l.length < max_d:
			for nx in l.next:
				if nx >= 0 and nx < map.lanes.size(): frontier.append([nx, base + l.length])
	return out

func _pick_spot(min_d: float, max_d: float) -> Array:
	var c := _spots_ahead(min_d, max_d)
	var best: Array = []
	for e: Array in c:
		if int(e[0]) < 0: continue
		var p := map.lane_pos(e[0], e[1])
		if not _spot_free(p, 16.0): continue
		if _cw.has(e[0]):
			var near := false
			for cwe: Array in _cw[e[0]]:
				if absf(float(cwe[0]) - float(e[1])) < 14.0: near = true
			if near: continue
		# prefer spots that are on a following lane (round a corner => appears naturally)
		if best.is_empty() or (int(e[0]) != _p_lane and int(best[0]) == _p_lane): best = e
	return best

func _add_blinkers(n: Npc, left_only: bool) -> void:
	if _blink_mat == null:
		_blink_mat = StandardMaterial3D.new()
		_blink_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_blink_mat.albedo_color = Color(1.0, 0.62, 0.05)
	var root := Node3D.new()
	var hx := n.half_extents.x
	var hz := n.half_extents.y
	for sx: float in ([-1.0] if left_only else [-1.0, 1.0]):
		for sz: float in [-1.0, 1.0]:
			var mi := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(0.2, 0.14, 0.1)
			mi.mesh = bm
			mi.material_override = _blink_mat
			mi.position = Vector3(sx * (hx - 0.12), 0.72, sz * (hz + 0.01))
			root.add_child(mi)
	n.add_child(root)
	n.blink = root

func _remove_blinkers(n: Npc) -> void:
	if n.blink != null:
		n.blink.queue_free()
		n.blink = null

func _step_events(dt: float) -> void:
	if _ev_kind != &"":
		_ev_age += dt
		if _ev_actor == null or not is_instance_valid(_ev_actor) or _ev_actor.dead or _update_event(dt):
			if _ev_actor != null and is_instance_valid(_ev_actor): _ev_actor.is_event = false
			_ev_actor = null
			_ev_kind = &""
			_ev_next = elapsed + rng.randf_range(28.0, 48.0)
		return
	if elapsed < _ev_next or player == null: return
	_ev_next = elapsed + 3.0
	if _p_lane < 0 or map.lanes[_p_lane].kind != &"drive" or _p_speed < 2.0: return
	var kinds: Array[StringName] = [&"obstacle", &"truck", &"moto", &"scooter", &"ped"]
	kinds.erase(_ev_last)
	var k: StringName = kinds[rng.randi() % kinds.size()]
	if _start_event(k):
		_ev_kind = k
		_ev_last = k
		_ev_state = 0
		_ev_age = 0.0
		if _ev_actor != null: _ev_actor.is_event = true

func _start_event(k: StringName) -> bool:
	match k:
		&"obstacle":
			var sp := _pick_spot(70.0, 140.0)
			if sp.is_empty(): return false
			var l := map.lanes[sp[0]]
			if not l.oncoming_left and l.left < 0: return false   # must be overtakable
			var n := _make_vehicle(&"van" if rng.randf() < 0.35 else &"car", sp[0], sp[1])
			n.is_stopped_obstacle = true
			n.lat = 0.3; n.lat_target = 0.3
			n.speed = 0.0
			_place(n, 1.0)
			_add_blinkers(n, false)
			_ev_actor = n
			return true
		&"truck":
			var sp2 := _pick_spot(70.0, 130.0)
			if sp2.is_empty(): return false
			var n2 := _make_vehicle(&"truck", sp2[0], sp2[1])
			n2.mode = &"parked"
			n2.lat = map.lanes[sp2[0]].width * 0.5 + 0.95
			n2.lat_target = n2.lat
			n2.speed = 0.0
			_place(n2, 1.0)
			_ev_actor = n2
			return true
		&"moto":
			var lid := _p_lane
			var s := _p_s - 48.0
			var hops := 0
			while s < 3.0 and hops < 3:
				hops += 1
				var pl := map.lanes[lid].prev
				if pl.is_empty(): return false
				lid = pl[0]
				s += map.lanes[lid].length
			if s < 3.0: return false
			var p := map.lane_pos(lid, s)
			if not _spot_free(p, 8.0) or p.distance_to(_p_pos) < 30.0 or _in_view(p): return false
			var n3 := _make_vehicle(&"moto", lid, s)
			n3.mode = &"filter"
			var ll := map.lanes[_p_lane]
			n3.lat = -(ll.width * 0.5 - 0.1) if ll.left >= 0 else (ll.width * 0.5 - 0.1)
			n3.lat_target = n3.lat
			n3.v_factor = 1.12
			n3.speed = _p_speed
			_choose_next(n3)
			_place(n3, 1.0)
			_ev_actor = n3
			return true
		&"scooter":
			var sp3 := _pick_spot(60.0, 120.0)
			if sp3.is_empty(): return false
			var n4 := _make_vehicle(&"scooter", sp3[0], sp3[1])
			n4.max_speed = 4.4
			n4.speed = 4.0
			_ev_actor = n4
			return true
		&"ped":
			for e: Array in _spots_ahead(45.0, 120.0):
				if int(e[0]) >= 0: continue
				var zi: int = e[1]
				var busy := false
				for q in peds:
					if q.zone_idx == zi: busy = true
				if busy: continue
				_ev_actor = _make_crosser(zi, true)
				return true
			return false
	return false

## Returns true when the running event is over.
func _update_event(_dt: float) -> bool:
	var n := _ev_actor
	var rel := n.position - _p_pos
	rel.y = 0.0
	var d := rel.length()
	var ahead := rel.dot(_p_fwd)
	match _ev_kind:
		&"obstacle":
			if (ahead < -40.0 and d > 40.0) or d > 190.0 or (_ev_age > 150.0 and not _in_view(n.position) and d > 50.0):
				n.dead = true
				return true
		&"truck":
			if _ev_state == 0:
				if d < maxf(36.0, _p_speed * 4.6) and ahead > 0.0 and _p_fwd.dot(n.dir) > 0.6 and _p_speed > 2.0:
					_ev_state = 1
					_ev_age = 0.0
					n.mode = &"drive"
					n.max_speed = 4.2
					n.accel = 0.9
					n.lat_target = 0.0
					_add_blinkers(n, true)
				elif d > 190.0 or _ev_age > 120.0:
					n.dead = not _in_view(n.position) or d > 150.0
					return n.dead
			else:
				if absf(n.lat) < 0.1: _remove_blinkers(n)
				if _ev_age > 14.0:
					_remove_blinkers(n)
					n.max_speed = 99.0
					n.accel = 1.3
					return true
		&"moto":
			if ahead > 32.0 or _ev_age > 45.0 or d > 120.0:
				n.mode = &"drive"
				n.lat_target = 0.0
				n.v_factor = 1.0
				return true
		&"scooter":
			if _ev_state == 0 and d < 30.0 and ahead > 8.0 and _p_fwd.dot(n.dir) > 0.6 and d / maxf(_p_speed - n.speed, 0.5) > 2.6:
				_ev_state = 1
				_ev_age = 0.0
				n.lat_target = 0.15       # careless swerve into the lane
			elif _ev_state == 1 and _ev_age > 2.8:
				_ev_state = 2
				n.lat_target = map.lanes[n.lane_id].width * 0.5 - 0.25
			if ahead < -25.0 or d > 170.0 or (_ev_state != 1 and _ev_age > 100.0):
				n.lat_target = map.lanes[n.lane_id].width * 0.5 - 0.25
				return true
		&"ped":
			if (n.ped_state == &"wait" and not n.late) or ahead < -10.0 or _ev_age > 90.0:
				n.late = false
				return true
	return false

# ------------------------------------------------------------------ housekeeping
func _cleanup() -> void:
	for i in range(vehicles.size() - 1, -1, -1):
		var n := vehicles[i]
		var d := n.position.distance_to(_p_pos)
		var kill := n.dead
		if not n.is_event:
			if d > _despawn: kill = true
			elif n.stuck > STUCK_LIMIT: kill = true
			elif n.stuck > 18.0 and (n.blocked_by_static or n.next_lane < 0) and (d > 45.0 or not _in_view(n.position)) and d > 12.0: kill = true
		if kill:
			n.dead = true
			_release(n)
			vehicles.remove_at(i)
			n.remove_from_group(&"npc")
			n.queue_free()
	for i in range(peds.size() - 1, -1, -1):
		var p := peds[i]
		var d2 := p.position.distance_to(_p_pos)
		if p.dead or (d2 > 130.0 and p.crossing_zone < 0 and not p.is_event):
			p.dead = true
			peds.remove_at(i)
			p.remove_from_group(&"npc")
			p.queue_free()
