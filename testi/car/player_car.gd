class_name PlayerCar
extends Node3D
## The player's learner car: kinematic bicycle model, lane assist, collisions, first-person
## cockpit with head look, three live mirrors and a reverse camera. See CONTRACT.md.

signal look_changed(target: StringName)

# Autoloads are resolved at run time (not as global identifiers) so the script also compiles
# under `--script` test runners, where autoload globals are not registered.
const CtlScript := preload("res://core/ctl.gd")
const BusScript := preload("res://core/bus.gd")
var _ctl: CtlScript = null
var _bus: BusScript = null
var _game: Node = null

# ------------------------------------------------------------------ public state (contract)
var speed := 0.0                       ## m/s, signed (negative in reverse)
var gear: StringName = &"D"            ## mirrors _ctl.gear
var signal_dir := 0                    ## -1/0/1
var steer_angle := 0.0                 ## rad, front wheels, + = right
var lane: Dictionary = {}              ## latest map.project() result ({} when off-road)
var odometer := 0.0                    ## metres driven
var half_extents := Vector2(0.9, 2.1)
var map: RoadMap = null
var frozen := false
var assist_active := false             ## true while the lane assist is steering (read-only info)

# ------------------------------------------------------------------ tuning
const WHEELBASE := 2.6
const REAR_AXLE := 1.3                 ## rear axle distance behind the origin
const MAX_STEER := 0.61
const V_MAX_FWD := 26.5
const V_MAX_REV := 4.5
const ACCEL := 3.4
const BRAKE := 8.5
const CREEP_V := 1.8
const LAT_ACC_MAX := 4.0
const WHEEL_RATIO := 9.0
const MAX_OFFSET := 3.0
const LOOK_YAW_MAX := 120.0
const LOOK_PITCH_MAX := 38.0
const GYRO_GAIN := 1.6
const FOV := 62.0
const L_WORLD := 1
const L_COCKPIT := 2
const L_BODY := 4
const L_GUIDES := 8

# ------------------------------------------------------------------ driving internals
var _thr := 0.0
var _brk := 0.0
var _path := -1                        ## lane the assist is following
var _offset := 0.0                     ## lateral target offset from the path lane centre (+ right)
var _lc_dir := 0                       ## running lane change direction
var _steer_hold := 0.0
var _steer_latch := false
var _manual_latch := false
var _prev_lane_id := -1
var _wheel_turned := 0                 ## manual mode: wheel was turned far in the signal direction
var _hit_cooldown := 0.0
var _obstacles: Array[Node3D] = []
var _obstacle_timer := 0.0

# ------------------------------------------------------------------ view internals
var _built := false
var _head: Node3D
var _cam: Camera3D
var _wheel: Node3D
var _needle_speed: Node3D
var _needle_rpm: Node3D
var _blink_l: MeshInstance3D
var _blink_r: MeshInstance3D
var _mirror_vp: Array[SubViewport] = []
var _mirror_cam: Array[Camera3D] = []
var _mirror_local: Array[Transform3D] = []
var _mirror_dir: Array[Vector2] = []     ## (yaw, pitch) in degrees from the eye, order: centre, left, right
var _rev_vp: SubViewport
var _rev_cam: Camera3D
var _rev_local: Transform3D
var _yaw := 0.0                          ## smoothed head yaw, deg, + right
var _pitch := 0.0                        ## deg, + up
var _gyro_yaw := 0.0
var _gyro_pitch := 0.0
var _gyro_still := 0.0
var _look: StringName = &"front"
var _frame := 0
var _web_gyro := false
var _blink_t := 0.0

const MIRROR_NAMES: Array[StringName] = [&"mirror_center", &"mirror_left", &"mirror_right"]

# ================================================================== lifecycle

func _services() -> void:
	if _ctl != null: return
	var tree := Engine.get_main_loop() as SceneTree
	if tree != null:
		_ctl = tree.root.get_node_or_null("Ctl") as CtlScript
		_bus = tree.root.get_node_or_null("Bus") as BusScript
		_game = tree.root.get_node_or_null("Game")
	if _ctl == null:
		_ctl = CtlScript.new()
		add_child(_ctl)
	if _bus == null:
		_bus = BusScript.new()
		add_child(_bus)

func _setting(key: String, def: Variant) -> Variant:
	if _game == null: return def
	var st: Variant = _game.get("settings")
	if st is Dictionary: return (st as Dictionary).get(key, def)
	return def

## The input state node this car reads (autoload Ctl, or a private one in bare test runners).
func ctl() -> Node:
	_services()
	return _ctl

func bus() -> Node:
	_services()
	return _bus

func _ready() -> void:
	_build()
	if not _ctl.recenter_requested.is_connected(_on_recenter):
		_ctl.recenter_requested.connect(_on_recenter)

func setup(p_map: RoadMap, lane_id: int, s: float) -> void:
	map = p_map
	_build()
	if map != null and lane_id >= 0 and lane_id < map.lanes.size():
		var d := map.lane_dir(lane_id, s)
		teleport(map.lane_pos(lane_id, s), atan2(-d.x, -d.z))
		_path = lane_id
	_update_lane()

func heading() -> Vector3:
	var b := transform.basis
	return Vector3(-b.z.x, 0.0, -b.z.z).normalized()

func teleport(pos: Vector3, yaw: float) -> void:
	_services()
	position = pos
	rotation = Vector3(0.0, yaw, 0.0)
	speed = 0.0
	steer_angle = 0.0
	_offset = 0.0
	_lc_dir = 0
	_path = -1
	_prev_lane_id = -1
	_update_lane()
	if not lane.is_empty():
		_path = int(lane.lane)
		_prev_lane_id = _path

func set_frozen(f: bool) -> void:
	frozen = f
	if f: speed = 0.0

## Lane the assist is currently following (-1 if none).
func path_lane() -> int:
	return _path

func look_yaw_deg() -> float:
	return _yaw

func look_pitch_deg() -> float:
	return _pitch

func look_target() -> StringName:
	return _look

func camera() -> Camera3D:
	return _cam

## Rear-bumper camera image (rendered only while the gear is R), as the camera sees it.
## Show it with `flip_h = true` on the TextureRect for the usual mirror-like backup-camera view.
func reverse_camera_texture() -> Texture2D:
	_build()
	return _rev_vp.get_texture()

## Live mirror texture (0 centre, 1 left, 2 right) - not flipped.
func mirror_texture(i: int) -> Texture2D:
	_build()
	return _mirror_vp[i].get_texture()

## iOS Safari needs a user gesture before motion events flow; call from a tap handler.
func request_motion_permission() -> void:
	if OS.has_feature("web"):
		_web_setup()
		JavaScriptBridge.eval("window._testiMotionPerm && window._testiMotionPerm()", true)

func _physics_process(dt: float) -> void:
	step(dt)

# ================================================================== driving

## One fixed simulation step (called from _physics_process; tests call it directly).
func step(dt: float) -> void:
	_services()
	gear = _ctl.gear
	signal_dir = _ctl.signal_dir
	if frozen or dt <= 0.0:
		speed = 0.0
		return
	_hit_cooldown = maxf(0.0, _hit_cooldown - dt)
	_thr = move_toward(_thr, clampf(_ctl.throttle, 0.0, 1.0), dt * 3.5)
	_brk = move_toward(_brk, clampf(_ctl.brake, 0.0, 1.0), dt * 7.0)
	_step_speed(dt)
	_step_steer(dt)
	var old_tf := transform
	_integrate(dt)
	_update_lane()
	_step_collision(old_tf)
	_step_signal_cancel()
	odometer += absf(speed) * dt

func _step_speed(dt: float) -> void:
	if gear == &"P":
		speed = move_toward(speed, 0.0, BRAKE * dt)
		return
	var sgn := -1.0 if gear == &"R" else 1.0
	var vmax := V_MAX_REV if gear == &"R" else V_MAX_FWD
	var v := speed * sgn
	var k := clampf(v / vmax, 0.0, 1.0)
	var drive := _thr * ACCEL * (1.0 - k * k)
	if v < CREEP_V:
		drive = maxf(drive, 0.9 * (1.0 - maxf(v, 0.0) / CREEP_V))
	speed += sgn * drive * dt
	var resist := 0.2 + 0.007 * absf(speed) + _brk * BRAKE
	speed = move_toward(speed, 0.0, resist * dt)

func _max_steer(v: float) -> float:
	var a := absf(v)
	if a < 0.5: return MAX_STEER
	return minf(MAX_STEER, atan(WHEELBASE * LAT_ACC_MAX / (a * a)))

func _step_steer(dt: float) -> void:
	var st := clampf(_ctl.steer, -1.0, 1.0)
	var want_assist: bool = bool(_setting("assist", true)) and map != null and gear == &"D"
	# manual parking: steering by hand at walking pace suspends the assist until released at speed
	if absf(speed) < 1.5 and absf(st) > 0.1:
		_manual_latch = true
	elif _manual_latch and absf(st) < 0.1 and absf(speed) > 2.0:
		_manual_latch = false
	if gear != &"D": _manual_latch = true
	var target := st * _max_steer(speed)
	var rate := 1.5
	assist_active = false
	if want_assist and not _manual_latch:
		if _path < 0 or _path >= map.lanes.size() or float(map.project_on(_path, position).dist) > 4.8:
			_path = int(lane.lane) if not lane.is_empty() else -1
			_offset = 0.0
			_lc_dir = 0
		if _path >= 0:
			assist_active = true
			target = _assist_steer(st, dt)
			rate = 2.6
	if not assist_active:
		_offset = 0.0
		_lc_dir = 0
		_steer_hold = 0.0
		if not lane.is_empty(): _path = int(lane.lane)
	steer_angle = move_toward(steer_angle, target, rate * dt)

func _assist_steer(st: float, dt: float) -> float:
	var pr := map.project_on(_path, position)
	var ln := map.lanes[_path]
	# advance along the route
	if float(pr.s) >= ln.length - 0.05:
		var nx := _choose_next(_path)
		if nx >= 0:
			_path = nx
			ln = map.lanes[_path]
			pr = map.project_on(_path, position)
	# lane change / lateral nudge from the steering buttons
	if absf(st) > 0.5:
		_steer_hold += dt
	else:
		_steer_hold = 0.0
		if absf(st) < 0.2: _steer_latch = false
	if _lc_dir == 0:
		var d := signi(int(signf(st)))
		var nb := -1
		if d != 0 and ln.kind == &"drive":
			nb = ln.left if d < 0 else ln.right
		if nb >= 0 and nb < map.lanes.size():
			if _steer_hold > 0.4 and not _steer_latch and speed > 2.0:
				_steer_latch = true
				_path = nb
				ln = map.lanes[nb]
				pr = map.project_on(nb, position)
				_offset = float(pr.lateral)
				_lc_dir = d
		else:
			var tgt := st * MAX_OFFSET if absf(st) > 0.15 else 0.0
			_offset = move_toward(_offset, tgt, (1.3 if tgt != 0.0 else 1.6) * dt)
	if _lc_dir != 0:
		_offset = move_toward(_offset, 0.0, clampf(absf(speed) * 0.16, 0.6, 1.6) * dt)
		if absf(_offset) < 0.02 and absf(float(pr.lateral)) < 0.5:
			if _ctl.signal_dir == _lc_dir: _ctl.set_signal(0)
			_lc_dir = 0
	# pure pursuit toward a look-ahead point on the route
	var ld := clampf(absf(speed) * 0.8, 4.0, 14.0)
	var tp := _path_point(_path, float(pr.s) + ld)
	if ld > 4.0:
		# shorten the look-ahead when the route bends, so corners are not cut
		var mid := _path_point(_path, float(pr.s) + ld * 0.5)
		var here := _path_point(_path, float(pr.s))
		var bend := absf((mid - here).normalized().cross(tp - mid).y) / maxf((tp - mid).length(), 0.01)
		if bend > 0.02:
			ld = lerpf(ld, 4.0, clampf(bend * 6.0, 0.0, 1.0))
			tp = _path_point(_path, float(pr.s) + ld)
	var fwd := heading()
	var right := fwd.cross(Vector3.UP)
	var rear := position - fwd * REAR_AXLE
	var to := tp - rear
	to.y = 0.0
	var d2 := maxf(to.length_squared(), 1.0)
	return clampf(atan(WHEELBASE * 2.0 * to.dot(right) / d2), -MAX_STEER, MAX_STEER)

## Point on the route `dist` metres along lane `id` (continues into the chosen successors), with the lateral offset applied.
func _path_point(id: int, s: float) -> Vector3:
	var guard := 0
	while s > map.lanes[id].length and guard < 6:
		var nx := _choose_next(id)
		if nx < 0: break
		s -= map.lanes[id].length
		id = nx
		guard += 1
	var l := map.lanes[id]
	var p := map.lane_pos(id, s)
	var d := map.lane_dir(id, s)
	if s > l.length: p += d * (s - l.length)
	return p + d.cross(Vector3.UP) * _offset

## Successor the assist will take from lane `id` given the indicator (-1 if dead end).
func _choose_next(id: int) -> int:
	var l := map.lanes[id]
	if l.next.is_empty(): return -1
	var sig := _ctl.signal_dir
	if l.kind == &"roundabout":
		var ring := -1
		var exit := -1
		for n in l.next:
			if map.lanes[n].kind == &"roundabout":
				if ring < 0: ring = n
			elif exit < 0: exit = n
		if sig == 1 and exit >= 0: return exit
		return ring if ring >= 0 else exit
	var want: StringName = &"S"
	if sig < 0: want = &"L"
	elif sig > 0: want = &"R"
	var straight := -1
	for n in l.next:
		var t := map.lanes[n].turn
		if t == want: return n
		if t == &"S" or t == &"": straight = n if straight < 0 else straight
	return straight if straight >= 0 else l.next[0]

func _integrate(dt: float) -> void:
	var fwd := heading()
	var rear := position - fwd * REAR_AXLE
	rear += fwd * speed * dt
	var yaw := rotation.y - speed / WHEELBASE * tan(steer_angle) * dt
	rotation = Vector3(0.0, yaw, 0.0)
	position = rear + heading() * REAR_AXLE
	position.y = 0.0

func _update_lane() -> void:
	if map == null:
		lane = {}
		return
	var prefer: Array = []
	if _path >= 0 and _path < map.lanes.size():
		prefer.append(_path)
		var nx := _choose_next(_path)
		if nx >= 0: prefer.append(nx)
	lane = map.project(position, heading(), 8.0, prefer)

func _step_signal_cancel() -> void:
	var id := int(lane.lane) if not lane.is_empty() else -1
	if id != _prev_lane_id:
		if _prev_lane_id >= 0 and id >= 0 and _prev_lane_id < map.lanes.size():
			var lo := map.lanes[_prev_lane_id]
			var sig := _ctl.signal_dir
			if lo.next.has(id) and sig != 0:
				if lo.kind == &"roundabout":
					if sig == 1 and map.lanes[id].kind != &"roundabout": _ctl.set_signal(0)
				elif (lo.turn == &"L" and sig == -1) or (lo.turn == &"R" and sig == 1):
					_ctl.set_signal(0)
		_prev_lane_id = id
	# without assist: cancel like a real stalk, when the wheel comes back after a turn
	if not assist_active and _ctl.signal_dir != 0 and speed > 1.0:
		var sd := _ctl.signal_dir
		if steer_angle * sd > 0.22: _wheel_turned = sd
		elif _wheel_turned == sd and steer_angle * sd < 0.04:
			_wheel_turned = 0
			_ctl.set_signal(0)
	elif _ctl.signal_dir == 0:
		_wheel_turned = 0
	signal_dir = _ctl.signal_dir

# ================================================================== collision

func _step_collision(old_tf: Transform3D) -> void:
	if not is_inside_tree(): return
	_obstacle_timer -= 1.0
	if _obstacle_timer <= 0.0:
		_obstacle_timer = 12.0
		_obstacles.clear()
		for g: StringName in [&"solid", &"npc"]:
			for n in get_tree().get_nodes_in_group(g):
				if n is Node3D and n != self: _obstacles.append(n as Node3D)
	var he := half_extents - Vector2(0.05, 0.05)
	for n in _obstacles:
		if not is_instance_valid(n) or not n.is_inside_tree(): continue
		var np := n.global_position
		var dx := np.x - global_position.x
		var dz := np.z - global_position.z
		if dx * dx + dz * dz > 144.0: continue
		var oh := _extents_of(n)
		if absf(np.y - global_position.y) > 3.0: continue
		var nb := n.global_transform.basis
		var nf := Vector2(-nb.z.x, -nb.z.z).normalized()
		if nf == Vector2.ZERO: nf = Vector2(0, -1)
		var c2 := Vector2(np.x, np.z)
		var h := heading()
		if not obb_overlap(Vector2(position.x, position.z), Vector2(h.x, h.z), he, c2, nf, oh): continue
		# only push back if our own move caused the contact
		var ob := old_tf.basis
		var was := obb_overlap(Vector2(old_tf.origin.x, old_tf.origin.z), Vector2(-ob.z.x, -ob.z.z).normalized(), he, c2, nf, oh)
		if not was:
			transform = old_tf
			speed = 0.0
		elif (c2 - Vector2(position.x, position.z)).dot(Vector2(h.x, h.z)) * speed > 0.0:
			transform = old_tf      # still pushing into it
			speed = 0.0
		if _hit_cooldown <= 0.0:
			_hit_cooldown = 1.5
			_bus.collision.emit(n)
		return

func _extents_of(n: Node3D) -> Vector2:
	if n.has_meta(&"half_extents"):
		var m: Variant = n.get_meta(&"half_extents")
		if m is Vector2: return m
	var p: Variant = n.get(&"half_extents")
	if p is Vector2: return p
	return Vector2(0.3, 0.3)

## 2D oriented box overlap (SAT). f = unit forward, h = (half width, half length).
static func obb_overlap(c1: Vector2, f1: Vector2, h1: Vector2, c2: Vector2, f2: Vector2, h2: Vector2) -> bool:
	var r1 := Vector2(-f1.y, f1.x)
	var r2 := Vector2(-f2.y, f2.x)
	var d := c2 - c1
	for a: Vector2 in [f1, r1, f2, r2]:
		var e1 := h1.x * absf(r1.dot(a)) + h1.y * absf(f1.dot(a))
		var e2 := h2.x * absf(r2.dot(a)) + h2.y * absf(f2.dot(a))
		if absf(d.dot(a)) > e1 + e2: return false
	return true

# ================================================================== view: build

func _build() -> void:
	_services()
	if _built: return
	_built = true
	var eye := CarCockpit.EYE
	# --- cockpit (main camera only)
	var mat := CarMesh.material(true)
	var interior := _mesh_node(CarCockpit.build_interior(), mat, L_COCKPIT, self)
	interior.name = "Cockpit"
	var wheel_pivot := Node3D.new()
	wheel_pivot.position = CarCockpit.WHEEL_POS
	wheel_pivot.rotation.x = CarCockpit.WHEEL_TILT
	add_child(wheel_pivot)
	_wheel = _mesh_node(CarCockpit.build_wheel(), mat, L_COCKPIT, wheel_pivot)
	# needles + blinkers
	var glow := StandardMaterial3D.new()
	glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glow.albedo_color = Color("ff7a1a")
	var nb := CarMesh.new()
	nb.box_at(Vector3(0, 0.02, 0), Vector3(0.005, 0.05, 0.002), Color.WHITE)
	var nmesh := nb.commit()
	_needle_speed = _mesh_node(nmesh, glow, L_COCKPIT, self)
	_needle_speed.position = CarCockpit.DIAL_L + Vector3(0, 0, 0.002)
	_needle_rpm = _mesh_node(nmesh, glow, L_COCKPIT, self)
	_needle_rpm.position = CarCockpit.DIAL_R + Vector3(0, 0, 0.002)
	var green := StandardMaterial3D.new()
	green.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	green.albedo_color = Color("39e06a")
	green.cull_mode = BaseMaterial3D.CULL_DISABLED
	var ab := CarMesh.new()
	ab.tri(Vector3(-0.014, 0, 0), Vector3(0.004, -0.011, 0), Vector3(0.004, 0.011, 0), Color.WHITE)
	ab.box_at(Vector3(0.009, 0, 0), Vector3(0.012, 0.009, 0.0005), Color.WHITE)
	var amesh := ab.commit()
	_blink_l = _mesh_node(amesh, green, L_COCKPIT, self)
	_blink_l.position = Vector3(-0.395, 1.0, -0.598)
	_blink_r = _mesh_node(amesh, green, L_COCKPIT, self)
	_blink_r.position = Vector3(-0.345, 1.0, -0.598)
	_blink_r.rotation.z = PI
	_blink_l.visible = false
	_blink_r.visible = false
	# --- exterior body (mirror / reverse cameras only)
	var body := _mesh_node(CarCockpit.build_exterior(), CarMesh.material(false), L_BODY, self)
	body.name = "Body"
	body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	if ResourceLoader.exists("res://fonts/Rubik.ttf"):
		for sz: float in [1.0, -1.0]:
			var lb := Label3D.new()
			lb.text = "ל"
			lb.font = load("res://fonts/Rubik.ttf") as Font
			lb.font_size = 96
			lb.pixel_size = 0.0022
			lb.modulate = Color("16224a")
			lb.outline_size = 0
			lb.layers = L_BODY
			lb.position = Vector3(0, 1.66, 0.2 + 0.065 * sz)
			lb.rotation.y = 0.0 if sz > 0.0 else PI
			add_child(lb)
	# --- head + main camera
	_head = Node3D.new()
	_head.position = eye + Vector3(0, 0, 0.09)
	add_child(_head)
	_cam = Camera3D.new()
	_cam.position = Vector3(0, 0, -0.09)
	_cam.fov = FOV
	_cam.near = 0.05
	_cam.far = 420.0
	_cam.cull_mask = L_WORLD | L_COCKPIT | 0xFFFF0
	_cam.current = true
	_head.add_child(_cam)
	# --- mirrors: centre, left, right
	var m_pos: Array[Vector3] = [CarCockpit.MIRROR_C, CarCockpit.MIRROR_L, CarCockpit.MIRROR_R]
	var m_size: Array[Vector2] = [CarCockpit.MIRROR_C_SIZE, CarCockpit.MIRROR_S_SIZE, CarCockpit.MIRROR_S_SIZE]
	var m_res: Array[Vector2i] = [Vector2i(256, 80), Vector2i(208, 130), Vector2i(208, 130)]
	var m_fov: Array[float] = [15.0, 27.0, 27.0]
	var m_yaw: Array[float] = [0.0, -8.0, 8.0]       # outward yaw (deg, + = toward +X side)
	var m_toward: Array[float] = [1.0, 0.55, 0.55]
	for i in 3:
		var vp := SubViewport.new()
		vp.size = m_res[i]
		vp.render_target_update_mode = SubViewport.UPDATE_ONCE
		vp.msaa_3d = Viewport.MSAA_DISABLED
		vp.positional_shadow_atlas_size = 0
		vp.disable_3d = false
		add_child(vp)
		var cam := Camera3D.new()
		cam.fov = m_fov[i]
		cam.near = 0.1
		cam.far = 260.0
		cam.cull_mask = (L_WORLD | 0xFFFF0) if i == 0 else (L_WORLD | L_BODY | 0xFFFF0)
		vp.add_child(cam)
		cam.current = true
		# camera looks backward (+Z of the car), yawed outward, a touch downward
		var cb := Basis(Vector3.UP, PI + deg_to_rad(m_yaw[i])) * Basis(Vector3.RIGHT, deg_to_rad(-2.5 if i > 0 else -1.0))
		var cpos := m_pos[i] if i > 0 else Vector3(0.0, 1.3, 0.3)
		_mirror_local.append(Transform3D(cb, cpos))
		_mirror_vp.append(vp)
		_mirror_cam.append(cam)
		var mm := StandardMaterial3D.new()
		mm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mm.albedo_texture = vp.get_texture()
		mm.albedo_color = Color(0.9, 0.93, 0.96)
		mm.uv1_scale = Vector3(-1, 1, 1)          # horizontal flip = real mirror
		mm.uv1_offset = Vector3(1, 0, 0)
		mm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR
		var q := QuadMesh.new()
		q.size = m_size[i]
		var glass := _mesh_node(q, mm, L_COCKPIT, self)
		glass.transform = Transform3D(CarCockpit.mirror_basis(m_pos[i], m_toward[i]), m_pos[i])
		var to := m_pos[i] - eye
		_mirror_dir.append(Vector2(rad_to_deg(atan2(to.x, -to.z)), rad_to_deg(atan2(to.y, Vector2(to.x, to.z).length()))))
	# --- reverse camera (+ mirrored copy for the HUD) and guide lines
	_rev_vp = SubViewport.new()
	_rev_vp.size = Vector2i(320, 200)
	_rev_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_rev_vp.positional_shadow_atlas_size = 0
	add_child(_rev_vp)
	_rev_cam = Camera3D.new()
	_rev_cam.fov = 92.0
	_rev_cam.near = 0.08
	_rev_cam.far = 120.0
	_rev_cam.cull_mask = L_WORLD | L_GUIDES | 0xFFFF0
	_rev_vp.add_child(_rev_cam)
	_rev_cam.current = true
	_rev_local = Transform3D(Basis(Vector3.UP, PI) * Basis(Vector3.RIGHT, deg_to_rad(-28.0)), Vector3(0, 0.95, 2.14))
	var gb := CarMesh.new()
	var cols: Array[Color] = [Color("e5262f"), Color("ffce1f"), Color("39e06a")]
	for k in 3:
		var z0 := 2.25 + float(k) * 1.1
		for sx: float in [-1.0, 1.0]:
			gb.box_at(Vector3(0.95 * sx, 0.02, z0 + 0.5), Vector3(0.07, 0.01, 0.95), cols[k])
			gb.box_at(Vector3(0.78 * sx, 0.02, z0 + 0.04), Vector3(0.4, 0.01, 0.07), cols[k])
	var gm := StandardMaterial3D.new()
	gm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	gm.vertex_color_use_as_albedo = true
	gm.vertex_color_is_srgb = true
	gm.cull_mode = BaseMaterial3D.CULL_DISABLED
	var guides := _mesh_node(gb.commit(), gm, L_GUIDES, self)
	guides.name = "ReverseGuides"
	if OS.has_feature("web") and bool(_setting("gyro", true)):
		_web_setup()

func _mesh_node(mesh: Mesh, mat: Material, layer: int, parent: Node) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.layers = layer
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi

# ================================================================== view: per frame

func _process(dt: float) -> void:
	if not _built: return
	_frame += 1
	_update_look(dt)
	# steering wheel, dials, blinkers
	_wheel.rotation.z = -steer_angle * WHEEL_RATIO
	var kmh := absf(speed) * 3.6
	_needle_speed.rotation.z = deg_to_rad(120.0 - 240.0 * clampf(kmh / 120.0, 0.0, 1.0))
	var rpm := 0.12 + 0.5 * _thr + 0.25 * fposmod(kmh, 38.0) / 38.0
	_needle_rpm.rotation.z = lerp_angle(_needle_rpm.rotation.z, deg_to_rad(120.0 - 240.0 * clampf(rpm, 0.0, 1.0)), minf(1.0, dt * 6.0))
	_blink_t += dt
	var on := fmod(_blink_t, 0.7) < 0.38
	_blink_l.visible = on and _ctl.signal_dir < 0
	_blink_r.visible = on and _ctl.signal_dir > 0
	# mirrors
	var gt := global_transform
	var quality := int(_setting("quality", 1))
	if quality <= 0:
		if _frame % 2 == 0:
			var best := 0
			var bd := INF
			for i in 3:
				var d := absf(_yaw - _mirror_dir[i].x)
				if d < bd:
					bd = d
					best = i
			_refresh_mirror(best, gt)
	else:
		_refresh_mirror(_frame % 3, gt)
	# reverse camera
	if _ctl.gear == &"R":
		if _frame % 2 == 0:
			_rev_cam.global_transform = gt * _rev_local
			_rev_vp.render_target_update_mode = SubViewport.UPDATE_ONCE

func _refresh_mirror(i: int, gt: Transform3D) -> void:
	_mirror_cam[i].global_transform = gt * _mirror_local[i]
	_mirror_vp[i].render_target_update_mode = SubViewport.UPDATE_ONCE

func _on_recenter() -> void:
	_gyro_yaw = 0.0
	_gyro_pitch = 0.0

func _update_look(dt: float) -> void:
	if bool(_setting("gyro", true)):
		if OS.has_feature("web"):
			_web_poll()
		else:
			var g := Input.get_gyroscope()
			if g != Vector3.ZERO:
				_apply_gyro(g * dt, Input.get_gravity())
	else:
		_gyro_yaw = 0.0
		_gyro_pitch = 0.0
	var ty := clampf(_gyro_yaw + _ctl.look_drag.x, -LOOK_YAW_MAX, LOOK_YAW_MAX)
	var tp := clampf(_gyro_pitch + _ctl.look_drag.y, -LOOK_PITCH_MAX, LOOK_PITCH_MAX)
	var k := minf(1.0, dt * 14.0)
	_yaw = lerpf(_yaw, ty, k)
	_pitch = lerpf(_pitch, tp, k)
	var yr := deg_to_rad(_yaw)
	_head.rotation.y = -yr
	_cam.rotation.x = deg_to_rad(_pitch)
	# the head leans toward where it looks, and forward when checking over the shoulder
	var far := clampf((absf(_yaw) - 50.0) / 70.0, 0.0, 1.0)
	_head.position = CarCockpit.EYE + Vector3(sin(yr) * 0.07, 0.0, 0.09 - far * 0.12)
	var t := _classify()
	if t != _look:
		_look = t
		look_changed.emit(t)

## Integrated device rotation (rad, screen axes: x right, y up, z toward the user) -> head angles.
func _apply_gyro(rot: Vector3, grav: Vector3) -> void:
	var up := Vector3.UP
	if grav.length() > 0.5:
		up = grav.normalized()
		if up.y + up.z < 0.0: up = -up
	var right := up.cross(Vector3.BACK)
	right = right.normalized() if right.length() > 0.2 else Vector3.RIGHT
	_gyro_yaw = clampf(_gyro_yaw - rad_to_deg(rot.dot(up)) * GYRO_GAIN, -LOOK_YAW_MAX, LOOK_YAW_MAX)
	_gyro_pitch = clampf(_gyro_pitch + rad_to_deg(rot.dot(right)) * GYRO_GAIN, -LOOK_PITCH_MAX, LOOK_PITCH_MAX)
	# kill slow drift: when the phone is held still near the centre, ease back to straight ahead
	var dtf := maxf(get_process_delta_time(), 0.001)
	if rot.length() / dtf < 0.06 and absf(_gyro_yaw) < 12.0 and absf(_gyro_pitch) < 10.0:
		_gyro_still += dtf
		if _gyro_still > 1.2:
			_gyro_yaw = move_toward(_gyro_yaw, 0.0, 8.0 * dtf)
			_gyro_pitch = move_toward(_gyro_pitch, 0.0, 8.0 * dtf)
	else:
		_gyro_still = 0.0

func _classify() -> StringName:
	var best: StringName = &""
	var bd := INF
	for i in 3:
		var tol := 19.0 if _look == MIRROR_NAMES[i] else 15.0
		var dy := absf(_yaw - _mirror_dir[i].x)
		if dy < tol and absf(_pitch - _mirror_dir[i].y) < 26.0 and dy < bd:
			bd = dy
			best = MIRROR_NAMES[i]
	if best != &"": return best
	if absf(_yaw) >= 105.0: return &"rear"
	if _yaw <= -55.0: return &"shoulder_left"
	if _yaw >= 75.0: return &"shoulder_right"
	return &"front"

# ------------------------------------------------------------------ web motion sensors

const _WEB_JS := """
(function(){
  if (window._testiGyro) return;
  var s = {rx:0, ry:0, rz:0, gx:0, gy:0, gz:0, on:false, last:0, hooked:false};
  window._testiGyro = s;
  function ang(){ var a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0); return ((a % 360) + 360) % 360; }
  function rot(x, y){ var a = ang(); if (a === 90) return [-y, x]; if (a === 270) return [y, -x]; if (a === 180) return [-x, -y]; return [x, y]; }
  function hook(){
    if (s.hooked) return; s.hooked = true;
    window.addEventListener('devicemotion', function(e){
      var r = e.rotationRate; if (!r || r.alpha === null) return;
      var now = performance.now(); var dt = s.last ? Math.min(0.1, (now - s.last) / 1000) : 0; s.last = now;
      var k = Math.PI / 180 * dt;
      var a = rot(r.beta || 0, r.gamma || 0);
      s.rx += a[0] * k; s.ry += a[1] * k; s.rz += (r.alpha || 0) * k;
      var g = e.accelerationIncludingGravity;
      if (g && g.x !== null){ var q = rot(g.x || 0, g.y || 0); s.gx = q[0]; s.gy = q[1]; s.gz = g.z || 0; }
      s.on = true;
    });
  }
  window._testiMotionPerm = function(){
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        DeviceMotionEvent.requestPermission().then(function(r){ if (r === 'granted') hook(); }).catch(function(){});
      } else { hook(); }
    } catch (err) {}
  };
  window._testiPoll = function(){
    if (!s.on) return '';
    var o = [s.rx, s.ry, s.rz, s.gx, s.gy, s.gz].join(',');
    s.rx = 0; s.ry = 0; s.rz = 0; return o;
  };
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    var once = function(){ window._testiMotionPerm(); document.removeEventListener('touchend', once); document.removeEventListener('click', once); };
    document.addEventListener('touchend', once); document.addEventListener('click', once);
  } else { hook(); }
})();
"""

func _web_setup() -> void:
	if _web_gyro: return
	_web_gyro = true
	JavaScriptBridge.eval(_WEB_JS, true)

func _web_poll() -> void:
	if not _web_gyro: _web_setup()
	var r: Variant = JavaScriptBridge.eval("window._testiPoll ? window._testiPoll() : ''", true)
	if not (r is String) or (r as String).is_empty(): return
	var p := (r as String).split_floats(",")
	if p.size() < 6: return
	_apply_gyro(Vector3(p[0], p[1], p[2]), Vector3(p[3], p[4], p[5]))
