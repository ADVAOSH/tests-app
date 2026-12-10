class_name WorldGen
extends RefCounted
## Procedural street-grid generator. Produces a RoadMap (lane graph, zones, signs, lights, bays,
## blocks) plus a render description stored in `map.get_meta(&"geom")` for RoadBuilder.
## Layout: axis-aligned grid of streets. Node (i, j) sits at (X[i], 0, Z[j]); horizontal
## segments run west->east (A = west), vertical ones north->south (A = north; -Z is north).

const DIRS: Array[Vector3] = [Vector3(0, 0, -1), Vector3(1, 0, 0), Vector3(0, 0, 1), Vector3(-1, 0, 0)]  # N E S W
const SIDEWALK := 3.0
const CORNER_R := 3.0
const RB_R := 9.5        ## roundabout ring lane centre radius
const RB_IN := 7.0       ## island radius
const RB_OUT := 12.0     ## ring outer edge
const RB_BITE := 12.6    ## kerb radius around the roundabout
const RB_D := 14.0       ## arm lanes end this far from the centre
const RB_DELTA := 0.56   ## angular offset of entry/exit points from the arm axis
const MY := 0.02         ## marking height above asphalt
const MARGIN := 30.0     ## outer frame depth
const WHITE := Color(0.94, 0.94, 0.91)
const YELLOW := Color(0.97, 0.76, 0.12)
const RED := Color(0.86, 0.17, 0.18)
const BLUE := Color(0.16, 0.36, 0.78)
const KWHITE := Color(0.95, 0.95, 0.93)

var m: RoadMap
var rng := RandomNumberGenerator.new()
var cfg: Dictionary = {}
var nx := 0
var nz := 0
var X: Array[float] = []
var Z: Array[float] = []
var hseg: Array = []   # [j][i] -> Dictionary
var vseg: Array = []   # [i][j] -> Dictionary
var segs: Array[Dictionary] = []
var nodes: Array = []  # [i][j] -> Dictionary
var row_type: Array[StringName] = []
var col_type: Array[StringName] = []
var mv := PackedVector3Array()
var mc := PackedColorArray()
var slabs: Array[Dictionary] = []
var kerbs: Array[Dictionary] = []
var islands: Array[Dictionary] = []
var par_groups: Array = []
var perp_groups: Array = []

static func generate(p_seed: int, preset: StringName = &"city") -> RoadMap:
	var g := WorldGen.new()
	return g._run(p_seed, preset)

static func _prof(p: StringName) -> Dictionary:
	match p:
		&"avenue": return {"hw": 7.0, "off": [1.65, 4.95], "w": 3.3, "speed": 70}
		&"merge": return {"hw": 7.0, "off": [1.65, 4.95], "w": 3.3, "speed": 70}
		&"street_p": return {"hw": 5.8, "off": [1.75], "w": 3.5, "speed": 50}
		&"oneway": return {"hw": 3.0, "off": [0.0], "w": 3.6, "speed": 50}
		&"lot": return {"hw": 8.0, "off": [1.5], "w": 3.0, "speed": 30}
	return {"hw": 3.5, "off": [1.75], "w": 3.5, "speed": 50}

static func _cfg(preset: StringName) -> Dictionary:
	match preset:
		&"quiet":
			return {"nx": 3, "nz": 3, "lo": 84.0, "hi": 110.0, "avenue": false, "oneway": false, "lot": false, "park": 0.0, "remove": 0,
				"forced": [&"plain", &"yield", &"stop"], "w": {&"plain": 3.0, &"yield": 2.0, &"stop": 1.0}, "school": true, "cwmid": 0.4}
		&"junctions":
			return {"nx": 4, "nz": 3, "lo": 80.0, "hi": 104.0, "avenue": false, "oneway": false, "lot": false, "park": 0.0, "remove": 1,
				"forced": [&"light", &"light", &"stop", &"yield", &"plain"], "w": {&"plain": 2.0, &"yield": 2.0, &"stop": 2.0, &"light": 2.0}, "school": false, "cwmid": 0.2}
		&"roundabout":
			return {"nx": 4, "nz": 3, "lo": 84.0, "hi": 104.0, "avenue": false, "oneway": false, "lot": false, "park": 0.0, "remove": 0,
				"forced": [&"roundabout", &"roundabout", &"yield"], "w": {&"plain": 2.0, &"yield": 3.0, &"stop": 1.0}, "school": false, "cwmid": 0.2}
		&"lanes":
			return {"nx": 4, "nz": 3, "lo": 90.0, "hi": 116.0, "avenue": true, "oneway": true, "lot": false, "park": 0.0, "remove": 0,
				"forced": [&"light", &"stop", &"yield"], "w": {&"plain": 1.0, &"yield": 2.0, &"stop": 2.0, &"light": 2.0}, "school": false, "cwmid": 0.2}
		&"parking":
			return {"nx": 3, "nz": 3, "lo": 80.0, "hi": 96.0, "avenue": false, "oneway": false, "lot": true, "park": 1.0, "remove": 0,
				"forced": [&"plain", &"yield"], "w": {&"plain": 3.0, &"yield": 2.0, &"stop": 1.0}, "school": false, "cwmid": 0.0}
	return {"nx": 6, "nz": 5, "lo": 88.0, "hi": 112.0, "avenue": true, "oneway": true, "lot": true, "park": 0.45, "remove": 3,
		"forced": [&"roundabout", &"roundabout", &"light", &"stop", &"yield", &"plain", &"stop", &"yield"],
		"w": {&"plain": 3.0, &"yield": 2.5, &"stop": 2.5, &"light": 2.0}, "school": true, "cwmid": 0.3}

# ------------------------------------------------------------------ main

func _run(p_seed: int, preset: StringName) -> RoadMap:
	m = RoadMap.new()
	m.seed_value = p_seed
	m.preset = preset
	var names: Array[StringName] = [&"city", &"quiet", &"junctions", &"roundabout", &"lanes", &"parking"]
	rng.seed = p_seed * 7919 + names.find(preset) * 104729 + 17
	cfg = _cfg(preset)
	nx = cfg.nx
	nz = cfg.nz
	_layout()
	_assign_kinds()
	for s in segs:
		if s.ok: _make_lanes(s)
	for i in nx:
		for j in nz:
			_make_node(nodes[i][j])
	for i in nx:
		for j in nz:
			for d in 4:
				_decorate_arm(nodes[i][j], d)
	for s in segs:
		if s.ok: _decorate_seg(s)
	_pick_targets()
	_make_slabs()
	_pick_start()
	m.set_meta(&"geom", {"mv": mv, "mc": mc, "slabs": slabs, "kerbs": kerbs, "islands": islands, "bounds": m.bounds})
	m.rebuild_index()
	return m

# ------------------------------------------------------------------ layout

func _layout() -> void:
	var lo: float = cfg.lo
	var hi: float = cfg.hi
	X.append(0.0)
	for i in range(1, nx): X.append(X[i - 1] + snappedf(rng.randf_range(lo, hi), 2.0))
	Z.append(0.0)
	for j in range(1, nz): Z.append(Z[j - 1] + snappedf(rng.randf_range(lo, hi), 2.0))
	var ox := snappedf(X[nx - 1] * 0.5, 2.0)
	var oz := snappedf(Z[nz - 1] * 0.5, 2.0)
	for i in nx: X[i] -= ox
	for j in nz: Z[j] -= oz
	# street types
	var park: float = cfg.park
	for j in nz:
		row_type.append(&"street")
		if j > 0 and j < nz - 1 and rng.randf() < park: row_type[j] = &"street_p"
	for i in nx:
		col_type.append(&"street")
		if i > 0 and i < nx - 1 and rng.randf() < park * 0.6: col_type[i] = &"street_p"
	var av_row := -1
	if cfg.avenue:
		av_row = 1 + rng.randi() % (nz - 2)
		row_type[av_row] = &"avenue"
	var ow_col := -1
	var ow_dir := 1
	if cfg.oneway:
		ow_col = 1 + rng.randi() % (nx - 2)
		col_type[ow_col] = &"oneway"
		ow_dir = 1 if rng.randf() < 0.5 else -1
	var merge_flip := rng.randf() < 0.5
	for j in nz:
		var row: Array = []
		for i in nx - 1:
			var p := row_type[j]
			var s := _new_seg(true, i, j, p)
			if p == &"avenue" and ((not merge_flip and i == nx - 2) or (merge_flip and i == 0)):
				s.prof = &"merge"
				s.flip = merge_flip
			row.append(s)
		hseg.append(row)
	for i in nx:
		var col: Array = []
		for j in nz - 1:
			var s := _new_seg(false, i, j, col_type[i])
			if col_type[i] == &"oneway": s.dir = ow_dir
			col.append(s)
		vseg.append(col)
	# parking lot: one interior row segment
	if cfg.lot:
		var rows: Array[int] = []
		for j in range(1, nz - 1):
			if row_type[j] != &"avenue": rows.append(j)
		if not rows.is_empty():
			var lj := rows[rng.randi() % rows.size()]
			var li := rng.randi() % (nx - 1)
			var ls: Dictionary = hseg[lj][li]
			ls.prof = &"lot"
			if m.preset == &"parking":
				for i in nx - 1:
					if i != li: hseg[lj][i].prof = &"street_p"
	# removals -> T junctions
	var tries := 0
	var removed := 0
	var want: int = cfg.remove
	while removed < want and tries < 60:
		tries += 1
		var s: Dictionary = segs[rng.randi() % segs.size()]
		if not s.ok or s.prof != &"street": continue
		var a := _seg_node(s, true)
		var b := _seg_node(s, false)
		if s.h and (s.j == 0 or s.j == nz - 1): continue
		if not s.h and (s.i == 0 or s.i == nx - 1): continue
		if _deg(a) < 4 or _deg(b) < 4: continue
		s.ok = false
		removed += 1
	# school segment
	if cfg.school:
		var cand: Array[Dictionary] = []
		for s in segs:
			if s.ok and s.prof == &"street" and s.len > 70.0: cand.append(s)
		if not cand.is_empty():
			var sc: Dictionary = cand[rng.randi() % cand.size()]
			sc.school = true
			sc.cw = snappedf(float(sc.len) * 0.5, 1.0)
	# nodes
	for i in nx:
		var col: Array = []
		for j in nz:
			col.append({"i": i, "j": j, "pos": Vector3(X[i], 0, Z[j]), "kind": &"", "bend": false, "minor": 0, "jid": -1, "d": [3.0, 3.0, 3.0, 3.0]})
		nodes.append(col)

func _new_seg(horiz: bool, i: int, j: int, prof: StringName) -> Dictionary:
	var a := Vector3(X[i], 0, Z[j])
	var b := Vector3(X[i + 1], 0, Z[j]) if horiz else Vector3(X[i], 0, Z[j + 1])
	var s := {"id": segs.size(), "h": horiz, "i": i, "j": j, "prof": prof, "dir": 0, "flip": false, "school": false, "cw": -1.0,
		"ok": true, "a": a, "b": b, "len": a.distance_to(b), "u": (b - a).normalized(),
		"fs": [], "fe": [], "bs": [], "be": [], "dA": 3.0, "dB": 3.0, "cwA": false, "cwB": false, "slA": 3.5, "slB": 3.5}
	segs.append(s)
	return s

func _seg_node(s: Dictionary, a_end: bool) -> Vector2i:
	var i: int = s.i
	var j: int = s.j
	if a_end: return Vector2i(i, j)
	return Vector2i(i + 1, j) if s.h else Vector2i(i, j + 1)

func _arm(i: int, j: int, dir: int) -> Dictionary:
	var s: Dictionary = {}
	match dir:
		0:
			if j > 0: s = vseg[i][j - 1]
		1:
			if i < nx - 1: s = hseg[j][i]
		2:
			if j < nz - 1: s = vseg[i][j]
		3:
			if i > 0: s = hseg[j][i - 1]
	if s.is_empty() or not s.ok: return {}
	return s

func _deg(n: Vector2i) -> int:
	var c := 0
	for d in 4:
		if not _arm(n.x, n.y, d).is_empty(): c += 1
	return c

func _hw(s: Dictionary) -> float:
	if s.is_empty(): return 0.0
	var p := _prof(s.prof)
	return p.hw

static func _right(d: Vector3) -> Vector3:
	return Vector3(-d.z, 0, d.x)

static func _yaw(d: Vector3) -> float:
	return atan2(-d.x, -d.z)

# ------------------------------------------------------------------ junction kinds

func _assign_kinds() -> void:
	var cands: Array[Dictionary] = []
	for i in nx:
		for j in nz:
			var nd: Dictionary = nodes[i][j]
			var deg := 0
			var axis_cnt := [0, 0]
			for d in 4:
				if not _arm(i, j, d).is_empty():
					deg += 1
					axis_cnt[d % 2] += 1
			nd.deg = deg
			if deg == 3: nd.minor = 0 if axis_cnt[0] == 1 else 1
			elif row_type[j] == &"avenue": nd.minor = 0
			else: nd.minor = rng.randi() % 2
			if deg <= 2:
				nd.kind = &"plain"
				nd.bend = true
			elif row_type[j] == &"avenue":
				var r := rng.randf()
				nd.kind = &"light" if r < 0.72 else (&"stop" if r < 0.86 else &"yield")
			else:
				cands.append(nd)
	for k in range(cands.size() - 1, 0, -1):
		var o := rng.randi() % (k + 1)
		var tmp: Dictionary = cands[k]
		cands[k] = cands[o]
		cands[o] = tmp
	var forced: Array = cfg.forced
	for fk: StringName in forced:
		for nd in cands:
			if nd.kind != &"": continue
			if fk == &"roundabout" and not _rb_ok(nd): continue
			nd.kind = fk
			break
	var w: Dictionary = cfg.w
	var total := 0.0
	for k: StringName in w: total += float(w[k])
	for nd in cands:
		if nd.kind != &"": continue
		var r := rng.randf() * total
		for k: StringName in w:
			r -= float(w[k])
			if r <= 0.0:
				nd.kind = k
				break
		if nd.kind == &"": nd.kind = &"plain"
	# arm distances + crosswalk flags
	for i in nx:
		for j in nz:
			var nd: Dictionary = nodes[i][j]
			var kind: StringName = nd.kind
			for d in 4:
				var s := _arm(i, j, d)
				if s.is_empty(): continue
				var dist := RB_D
				if kind != &"roundabout":
					dist = maxf(_hw(_arm(i, j, (d + 1) % 4)), _hw(_arm(i, j, (d + 3) % 4))) + CORNER_R
				nd.d[d] = dist
				var cw := false
				if not nd.bend and s.prof != &"lot":
					if kind == &"light": cw = true
					elif kind == &"roundabout": cw = rng.randf() < 0.6
					else: cw = rng.randf() < 0.45
				if d == 1 or d == 2:
					s.dA = dist
					s.cwA = cw
				else:
					s.dB = dist
					s.cwB = cw

func _rb_ok(nd: Dictionary) -> bool:
	var i: int = nd.i
	var j: int = nd.j
	if i == 0 or j == 0 or i == nx - 1 or j == nz - 1: return false
	for d in 4:
		var s := _arm(i, j, d)
		if s.is_empty(): continue
		if s.prof != &"street" and s.prof != &"street_p": return false
		var o := Vector2i(i, j) + Vector2i(int(DIRS[d].x), int(DIRS[d].z))
		if nodes[o.x][o.y].kind == &"roundabout": return false
	return true

# ------------------------------------------------------------------ lanes

func _path(s: Dictionary, t0: float, t1: float, off0: float, off1: float, tf: float, tt: float) -> PackedVector3Array:
	var a: Vector3 = s.a
	var u: Vector3 = s.u
	var sgn := 1.0 if t1 > t0 else -1.0
	var r := _right(u) * sgn
	var n := maxi(1, ceili(absf(t1 - t0) / 1.9))
	var pts := PackedVector3Array()
	for k in n + 1:
		var t := lerpf(t0, t1, float(k) / n)
		var off := off0
		if not is_equal_approx(off0, off1): off = lerpf(off0, off1, smoothstep(tf, tt, t))
		pts.append(a + u * t + r * off)
	return pts

func _lane(s: Dictionary, pts: PackedVector3Array, w: float, speed: int, kind: StringName = &"drive") -> int:
	var l := RoadMap.Lane.new()
	l.points = pts
	l.width = w
	l.speed_limit = speed
	l.kind = kind
	l.road_id = s.id
	return m.add_lane(l)

func _pair(ids: Array) -> void:
	for k in ids.size():
		var l: RoadMap.Lane = m.lanes[ids[k]]
		if k > 0: l.left = ids[k - 1]
		if k < ids.size() - 1: l.right = ids[k + 1]

func _make_lanes(s: Dictionary) -> void:
	var p := _prof(s.prof)
	var len: float = s.len
	var da: float = s.dA
	var db: float = s.dB
	var w: float = p.w
	var speed: int = p.speed
	if s.school: speed = 30
	var offs: Array = p.off
	var kind: StringName = &"parking" if s.prof == &"lot" else &"drive"
	if s.prof == &"merge":
		_make_merge(s)
		return
	var dir: int = s.dir
	if dir >= 0:
		var ids: Array = []
		for o: float in offs: ids.append(_lane(s, _path(s, da, len - db, o, o, 0, 0), w, speed, kind))
		_pair(ids)
		if dir == 0: m.lanes[ids[0]].oncoming_left = true
		s.fs = ids
		s.fe = ids
	if dir <= 0:
		var ids: Array = []
		for o: float in offs: ids.append(_lane(s, _path(s, len - db, da, o, o, 0, 0), w, speed, kind))
		_pair(ids)
		if dir == 0: m.lanes[ids[0]].oncoming_left = true
		s.bs = ids
		s.be = ids

## Avenue segment that narrows from 2+2 lanes (wide end W) to 1+1 (narrow end N).
func _make_merge(s: Dictionary) -> void:
	var len: float = s.len
	var flip: bool = s.flip
	var dw: float = s.dB if flip else s.dA
	var dn: float = s.dA if flip else s.dB
	var m0 := snappedf(len * 0.42, 2.0)
	var m1 := m0 + 24.0
	s.m0 = m0
	s.m1 = m1
	# q = distance from the wide end; t = q or len - q
	var la := _lane(s, _path(s, _qt(s, dw), _qt(s, m1), 1.65, 1.75, _qt(s, m0), _qt(s, m1)), 3.3, 70)
	var ra := _lane(s, _path(s, _qt(s, dw), _qt(s, m1), 4.95, 1.75, _qt(s, m0), _qt(s, m1)), 3.3, 70)
	var s1 := _lane(s, _path(s, _qt(s, m1), _qt(s, len - dn), 1.75, 1.75, 0, 0), 3.5, 50)
	var t1 := _lane(s, _path(s, _qt(s, len - dn), _qt(s, m1), 1.75, 1.75, 0, 0), 3.5, 50)
	var lb := _lane(s, _path(s, _qt(s, m1), _qt(s, dw), 1.75, 1.65, _qt(s, m1), _qt(s, m0)), 3.3, 70)
	var rb := _lane(s, _path(s, _qt(s, m1), _qt(s, dw), 1.75, 4.95, _qt(s, m1), _qt(s, m0)), 3.3, 70)
	_pair([la, ra])
	_pair([lb, rb])
	for id: int in [la, s1, t1, lb]: m.lanes[id].oncoming_left = true
	m.link(la, s1)
	m.link(ra, s1)
	m.link(t1, lb)
	m.link(t1, rb)
	if flip:
		s.bs = [la, ra]; s.be = [s1]; s.fs = [t1]; s.fe = [lb, rb]
	else:
		s.fs = [la, ra]; s.fe = [s1]; s.bs = [t1]; s.be = [lb, rb]
	s.merge_lanes = [la, ra, s1, t1, lb, rb]

func _qt(s: Dictionary, q: float) -> float:
	if s.flip: return float(s.len) - q
	return q

func _in(s: Dictionary, is_a: bool) -> Array:
	if s.is_empty(): return []
	return s.be if is_a else s.fe

func _out(s: Dictionary, is_a: bool) -> Array:
	if s.is_empty(): return []
	return s.fs if is_a else s.bs

# ------------------------------------------------------------------ junctions

func _bezier(p0: Vector3, d0: Vector3, p1: Vector3, d1: Vector3, k0: float, k1: float) -> PackedVector3Array:
	var c0 := p0 + d0 * k0
	var c1 := p1 - d1 * k1
	var approx := p0.distance_to(c0) + c0.distance_to(c1) + c1.distance_to(p1)
	var n := maxi(2, ceili(approx / 1.4))
	var pts := PackedVector3Array()
	for k in n + 1:
		var t := float(k) / n
		pts.append(p0.bezier_interpolate(c0, c1, p1, t))
	return pts

func _connector(a: int, b: int, turn: StringName, jid: int, pts: PackedVector3Array = PackedVector3Array()) -> int:
	var la: RoadMap.Lane = m.lanes[a]
	var lb: RoadMap.Lane = m.lanes[b]
	var p0 := la.points[la.points.size() - 1]
	var p1 := lb.points[0]
	if pts.is_empty():
		var d0 := (p0 - la.points[la.points.size() - 2]).normalized()
		var d1 := (lb.points[1] - p1).normalized()
		var dl := p1 - p0
		if d0.dot(d1) > 0.9:
			var k := dl.length() * 0.33
			pts = _bezier(p0, d0, p1, d1, k, k)
		else:
			pts = _bezier(p0, d0, p1, d1, absf(dl.dot(d0)) * 0.5523, absf(dl.dot(d1)) * 0.5523)
	var l := RoadMap.Lane.new()
	l.points = pts
	l.width = minf(la.width, lb.width)
	l.speed_limit = mini(la.speed_limit, lb.speed_limit)
	l.kind = &"connector"
	l.turn = turn
	l.junction_id = jid
	var id := m.add_lane(l)
	m.link(a, id)
	m.link(id, b)
	m.junctions[jid].inner.append(id)
	return id

func _make_node(nd: Dictionary) -> void:
	var i: int = nd.i
	var j: int = nd.j
	var kind: StringName = nd.kind
	var jn := RoadMap.Junction.new()
	jn.id = m.junctions.size()
	jn.center = nd.pos
	jn.kind = kind
	m.junctions.append(jn)
	nd.jid = jn.id
	var rad := 0.0
	var minor: int = nd.minor
	for d in 4:
		var s := _arm(i, j, d)
		if s.is_empty(): continue
		var is_a := d == 1 or d == 2
		rad = maxf(rad, float(nd.d[d]))
		for id: int in _in(s, is_a):
			var l: RoadMap.Lane = m.lanes[id]
			l.junction_id = jn.id
			jn.incoming.append(id)
			match kind:
				&"light": l.control = &"light"
				&"roundabout": l.control = &"roundabout"
				&"stop", &"yield": l.control = kind if d % 2 == minor else &"priority"
				_: l.control = &""
		for id: int in _out(s, is_a): jn.outgoing.append(id)
	jn.radius = RB_OUT if kind == &"roundabout" else rad
	var z := RoadMap.Zone.new()
	z.type = &"roundabout" if kind == &"roundabout" else &"junction"
	z.center = nd.pos
	z.radius = jn.radius
	z.data = {"junction": jn.id, "kind": kind, "bend": nd.bend}
	_zone(z)
	if kind == &"roundabout":
		_make_roundabout(nd, jn)
		return
	for a in 4:
		var s := _arm(i, j, a)
		var ins := _in(s, a == 1 or a == 2)
		if ins.is_empty(): continue
		var moves := {}
		for b in 4:
			if b == a: continue
			var outs := _out(_arm(i, j, b), b == 1 or b == 2)
			if outs.is_empty(): continue
			var rel := (b - a - 2 + 8) % 4
			moves["S" if rel == 0 else ("R" if rel == 1 else "L")] = outs
		var lane_moves: Array = []
		if ins.size() == 1:
			lane_moves = [moves.keys()]
		else:
			var left: Array = []
			var right: Array = []
			for k: String in ["S", "R"]:
				if moves.has(k): right.append(k)
			if moves.has("L"):
				left = ["L"]
				if right.is_empty(): right = ["L"]
				# a left-only lane is fine only if someone else feeds the inner lane straight ahead
				var feeder := _arm(i, j, (a + 1) % 4)
				if moves.has("S") and _in(feeder, (a + 1) % 4 == 1 or (a + 1) % 4 == 2).is_empty(): left = ["L", "S"]
			else:
				left = ["S"] if moves.has("S") else ["R"]
			lane_moves = [left, right]
			for k in 2:
				var arrow := ""
				for c: String in ["L", "S", "R"]:
					if (lane_moves[k] as Array).has(c): arrow += c
				m.lanes[ins[k]].arrow = arrow
		for idx in ins.size():
			for letter: String in lane_moves[idx]:
				var outs: Array = moves[letter]
				var cnt := 0
				for lm: Array in lane_moves:
					if lm.has(letter): cnt += 1
				var tgt: int = outs[mini(idx, outs.size() - 1)]
				if cnt < 2:
					if letter == "L": tgt = outs[0]
					elif letter == "R" or ins.size() == 1: tgt = outs[outs.size() - 1]
				_connector(ins[idx], tgt, &"S" if nd.bend else StringName(letter), jn.id)

func _ring_pt(c: Vector3, phi: float) -> Vector3:
	return c + Vector3(cos(phi), 0, -sin(phi)) * RB_R

func _ring_arc(c: Vector3, p0: float, p1: float) -> PackedVector3Array:
	var n := maxi(2, ceili((p1 - p0) * RB_R / 1.5))
	var pts := PackedVector3Array()
	for k in n + 1: pts.append(_ring_pt(c, lerpf(p0, p1, float(k) / n)))
	return pts

func _make_roundabout(nd: Dictionary, jn: RoadMap.Junction) -> void:
	var i: int = nd.i
	var j: int = nd.j
	var c: Vector3 = nd.pos
	islands.append({"c": c, "r": RB_IN})
	# arms sorted counter-clockwise: E(0), N(90), W(180), S(270)
	var order: Array[int] = []
	for d: int in [1, 0, 3, 2]:
		if not _arm(i, j, d).is_empty(): order.append(d)
	var n := order.size()
	var phis: Array[float] = []
	for d in order: phis.append(fposmod(PI * 0.5 - PI * 0.5 * d, TAU))
	var pass_seg: Array[int] = []   # exit_k -> entry_k
	var link_seg: Array[int] = []   # entry_k -> exit_{k+1}
	for k in n:
		var phi := phis[k]
		var nxt := phis[(k + 1) % n]
		if nxt <= phi: nxt += TAU
		var l1 := RoadMap.Lane.new()
		l1.points = _ring_arc(c, phi - RB_DELTA, phi + RB_DELTA)
		var l2 := RoadMap.Lane.new()
		l2.points = _ring_arc(c, phi + RB_DELTA, nxt - RB_DELTA)
		for l: RoadMap.Lane in [l1, l2]:
			l.kind = &"roundabout"
			l.width = RB_OUT - RB_IN
			l.speed_limit = 30
			l.junction_id = jn.id
			l.turn = &"S"
			jn.inner.append(m.add_lane(l))
		pass_seg.append(l1.id)
		link_seg.append(l2.id)
	for k in n:
		m.link(pass_seg[k], link_seg[k])
		m.link(link_seg[k], pass_seg[(k + 1) % n])
	for k in n:
		var d := order[k]
		var s := _arm(i, j, d)
		var is_a := d == 1 or d == 2
		var phi := phis[k]
		var tin := Vector3(-sin(phi + RB_DELTA), 0, -cos(phi + RB_DELTA))
		var tout := Vector3(-sin(phi - RB_DELTA), 0, -cos(phi - RB_DELTA))
		for id: int in _in(s, is_a):
			var l: RoadMap.Lane = m.lanes[id]
			var p0 := l.points[l.points.size() - 1]
			var p1 := _ring_pt(c, phi + RB_DELTA)
			var kk := p0.distance_to(p1) * 0.4
			_connector(id, link_seg[k], &"S", jn.id, _bezier(p0, -DIRS[d], p1, tin, kk, kk))
		for id: int in _out(s, is_a):
			var l: RoadMap.Lane = m.lanes[id]
			var p0 := _ring_pt(c, phi - RB_DELTA)
			var p1 := l.points[0]
			var kk := p0.distance_to(p1) * 0.4
			_connector(link_seg[(k - 1 + n) % n], id, &"R", jn.id, _bezier(p0, tout, p1, DIRS[d], kk, kk))
	# ring paint
	_circle(c, RB_IN + 0.35, 0.15, YELLOW, 40, false)
	_circle(c, RB_OUT - 0.2, 0.15, WHITE, 48, true)

# ------------------------------------------------------------------ zones / signs helpers

func _zone(z: RoadMap.Zone) -> RoadMap.Zone:
	z.id = m.zones.size()
	m.zones.append(z)
	return z

func _box_zone(type: StringName, center: Vector3, along: Vector3, across: float, length: float, data: Dictionary) -> RoadMap.Zone:
	var z := RoadMap.Zone.new()
	z.type = type
	z.center = center
	z.yaw = _yaw(along)
	z.size = Vector2(across, length)
	z.data = data
	return _zone(z)

func _sign(type: StringName, pos: Vector3, travel: Vector3, data: Dictionary = {}) -> void:
	var s := RoadMap.SignSpec.new()
	s.type = type
	s.pos = pos
	s.yaw = atan2(-travel.x, -travel.z)
	s.data = data
	m.signs.append(s)

func _kerb(a: Vector3, b: Vector3, n: Vector3, c1: Color) -> void:
	kerbs.append({"a": a, "b": b, "n": n, "c1": c1, "c2": KWHITE})

# ------------------------------------------------------------------ paint helpers

func _tri(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	a.y = MY; b.y = MY; c.y = MY
	mv.append(a); mv.append(b); mv.append(c)
	mc.append(col); mc.append(col); mc.append(col)

func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
	_tri(a, b, c, col)
	_tri(a, c, d, col)

func _line(p: Vector3, q: Vector3, w: float, col: Color) -> void:
	var d := q - p
	if d.length_squared() < 0.0001: return
	var r := _right(d.normalized()) * (w * 0.5)
	_quad(p - r, p + r, q + r, q - r, col)

func _dashes(p: Vector3, q: Vector3, w: float, col: Color, dash: float = 2.0, gap: float = 4.0) -> void:
	var len := p.distance_to(q)
	if len < 0.5: return
	var d := (q - p) / len
	var t := gap * 0.5
	while t + dash <= len:
		_line(p + d * t, p + d * (t + dash), w, col)
		t += dash + gap

func _circle(c: Vector3, r: float, w: float, col: Color, n: int, dashed: bool) -> void:
	for k in n:
		if dashed and k % 2 == 1: continue
		var a0 := TAU * k / n
		var a1 := TAU * (k + 1) / n
		var d0 := Vector3(cos(a0), 0, sin(a0))
		var d1 := Vector3(cos(a1), 0, sin(a1))
		_quad(c + d0 * (r - w), c + d0 * (r + w), c + d1 * (r + w), c + d1 * (r - w), col)

## Row of yield triangles from p to q, tips pointing against `travel` (toward the driver).
func _teeth(p: Vector3, q: Vector3, travel: Vector3) -> void:
	var len := p.distance_to(q)
	var n := maxi(1, int(len / 0.75))
	var d := (q - p) / len
	var step := len / n
	for k in n:
		var a := p + d * (k * step + 0.1)
		var b := p + d * ((k + 1) * step - 0.1)
		_tri(a, b, (a + b) * 0.5 - travel * 0.7, WHITE)

func _zebra(c: Vector3, along: Vector3, hw: float, depth: float) -> void:
	var r := _right(along)
	var x := -hw + 0.35
	while x + 0.5 <= hw - 0.2:
		var a := c + r * x - along * (depth * 0.5)
		_quad(a, a + r * 0.5, a + r * 0.5 + along * depth, a + along * depth, WHITE)
		x += 1.0

## Painted lane arrow; tail at `pos`, pointing along `dir`, ~3.6 m long.
func _arrow(pos: Vector3, dir: Vector3, code: String) -> void:
	var r := _right(dir)
	var has_s := code.contains("S")
	var top := 3.6 if has_s else 2.3
	_quad(_ap(pos, dir, r, -0.09, 0), _ap(pos, dir, r, 0.09, 0), _ap(pos, dir, r, 0.09, top - 1.2 if has_s else top), _ap(pos, dir, r, -0.09, top - 1.2 if has_s else top), WHITE)
	if has_s:
		_tri(_ap(pos, dir, r, -0.4, top - 1.3), _ap(pos, dir, r, 0.4, top - 1.3), _ap(pos, dir, r, 0, top), WHITE)
	for side: float in [-1.0, 1.0]:
		if (side < 0.0 and not code.contains("L")) or (side > 0.0 and not code.contains("R")): continue
		var y := 1.5 if has_s else 2.2
		_quad(_ap(pos, dir, r, 0, y - 0.09), _ap(pos, dir, r, side * 0.65, y - 0.09), _ap(pos, dir, r, side * 0.65, y + 0.09), _ap(pos, dir, r, 0, y + 0.09), WHITE)
		_tri(_ap(pos, dir, r, side * 0.6, y - 0.42), _ap(pos, dir, r, side * 0.6, y + 0.42), _ap(pos, dir, r, side * 1.4, y), WHITE)

func _ap(pos: Vector3, dir: Vector3, r: Vector3, x: float, y: float) -> Vector3:
	return pos + r * x + dir * y

# ------------------------------------------------------------------ arm decoration

func _decorate_arm(nd: Dictionary, dir: int) -> void:
	var s := _arm(nd.i, nd.j, dir)
	if s.is_empty(): return
	var is_a := dir == 1 or dir == 2
	var ins := _in(s, is_a)
	var outs := _out(s, is_a)
	var c: Vector3 = nd.pos
	var a := DIRS[dir]
	var t := -a
	var r := _right(t)
	var d: float = nd.d[dir]
	var hw := _hw(s)
	var kind: StringName = nd.kind
	var jid: int = nd.jid
	var cw: bool = s.cwA if is_a else s.cwB
	var cw0 := d + (1.6 if kind == &"roundabout" else 0.6)
	var sl := (cw0 + 3.9) if cw else (d + 0.5)
	if is_a: s.slA = sl
	else: s.slB = sl
	var side := hw + 0.9
	if cw:
		var cc := c + a * (cw0 + 1.5)
		_zebra(cc, a, hw, 3.0)
		_box_zone(&"crosswalk", cc, a, hw * 2.0, 3.0, {"junction": jid, "lanes": ins + outs})
	if ins.is_empty():
		_sign(&"no_entry", c + a * (d + 1.0) + r * side, a, {"junction": jid})
		_sign(&"no_entry", c + a * (d + 1.0) - r * side, a, {"junction": jid})
		return
	if outs.is_empty() and not nd.bend:
		pass
	if s.prof == &"oneway" and not outs.is_empty() and ins.is_empty():
		pass
	var l0: RoadMap.Lane = m.lanes[ins[0]]
	var l1: RoadMap.Lane = m.lanes[ins[ins.size() - 1]]
	var lat0 := (l0.points[l0.points.size() - 1] - c).dot(r) - l0.width * 0.5
	var lat1 := (l1.points[l1.points.size() - 1] - c).dot(r) + l1.width * 0.5
	var control: StringName = l0.control
	var data := {"lane": ins[0], "junction": jid}
	var sd := sl + 1.0
	var has_line := control == &"stop" or control == &"light"
	var has_yield := control == &"yield" or control == &"roundabout"
	if has_yield: sl = d + 0.5   # yield line sits at the junction edge, after the crosswalk
	sd = sl + 1.0
	if has_line:
		_line(c + a * sl + r * (lat0 + 0.1), c + a * sl + r * (lat1 - 0.1), 0.5, WHITE)
	elif has_yield:
		_teeth(c + a * sl + r * (lat0 + 0.1), c + a * sl + r * (lat1 - 0.1), t)
	if has_line or has_yield:
		for id: int in ins:
			var l: RoadMap.Lane = m.lanes[id]
			var lat := (l.points[l.points.size() - 1] - c).dot(r)
			_box_zone(&"stop_line" if has_line else &"yield_line", c + a * sl + r * lat, t, l.width, 0.6,
				{"lane": id, "s": l.length - (sl - d), "junction": jid, "control": control})
	match control:
		&"stop": _sign(&"stop", c + a * sd + r * side, t, data)
		&"yield": _sign(&"yield", c + a * sd + r * side, t, data)
		&"priority": _sign(&"priority_road", c + a * (sd + 6.0) + r * side, t, data)
		&"roundabout":
			_sign(&"yield", c + a * sd + r * side, t, data)
			_sign(&"roundabout", c + a * (sd + 14.0) + r * side, t, data)
		&"light":
			var lt := RoadMap.LightSpec.new()
			lt.id = m.lights.size()
			lt.pos = c + a * (sl + 0.3) + r * side
			lt.yaw = atan2(-t.x, -t.z)
			lt.group = dir % 2
			if not nd.has("loff"): nd.loff = snappedf(rng.randf() * 30.0, 0.5)
			lt.offset = nd.loff
			lt.junction_id = jid
			m.lights.append(lt)
			for id: int in ins: m.lanes[id].light_id = lt.id
	if cw:
		_sign(&"crosswalk", c + a * (sd + 3.0) + r * side, t, data)
	if s.prof == &"oneway" and outs.is_empty():
		pass
	if (cw or has_line) and s.prof != &"lot":
		var ns_len := 12.0
		_box_zone(&"no_stopping", c + a * (d + ns_len * 0.5) + r * (hw - 1.25), t, 2.5, ns_len, {"lane": ins[ins.size() - 1], "junction": jid})
		_kerb(c + a * d + r * hw, c + a * (d + ns_len) + r * hw, -r, RED)
	for id: int in ins:
		var l: RoadMap.Lane = m.lanes[id]
		if l.arrow == "": continue
		var lat := (l.points[l.points.size() - 1] - c).dot(r)
		_arrow(c + a * (sl + 5.6) + r * lat, t, l.arrow)
		_arrow(c + a * (sl + 25.0) + r * lat, t, l.arrow)
	# turn restrictions next to one-way streets
	if not nd.bend and kind != &"roundabout":
		for rel: int in [1, 3]:
			var b := (dir + 2 + rel) % 4
			var os := _arm(nd.i, nd.j, b)
			if os.is_empty(): continue
			if _out(os, b == 1 or b == 2).is_empty():
				_sign(&"no_right" if rel == 1 else &"no_left", c + a * (sd + 9.0) + r * side, t, data)

# ------------------------------------------------------------------ segment decoration

func _decorate_seg(s: Dictionary) -> void:
	var a: Vector3 = s.a
	var u: Vector3 = s.u
	var ru := _right(u)
	var len: float = s.len
	var sa: float = s.slA
	var sb: float = len - float(s.slB)
	var da: float = s.dA
	var db: float = s.dB
	var p := _prof(s.prof)
	var hw: float = p.hw
	var side := hw + 0.9
	var prof: StringName = s.prof
	var cwmid: float = s.cw
	if cwmid < 0.0 and prof == &"street" and len > 76.0 and rng.randf() < float(cfg.cwmid):
		cwmid = snappedf(len * rng.randf_range(0.4, 0.6), 1.0)
	match prof:
		&"avenue":
			_line(a + u * sa + ru * 0.16, a + u * sb + ru * 0.16, 0.12, WHITE)
			_line(a + u * sa - ru * 0.16, a + u * sb - ru * 0.16, 0.12, WHITE)
			_dashes(a + u * sa + ru * 3.3, a + u * (sb - 24.0) + ru * 3.3, 0.12, WHITE)
			_line(a + u * (sb - 24.0) + ru * 3.3, a + u * sb + ru * 3.3, 0.12, WHITE)
			_line(a + u * sa - ru * 3.3, a + u * (sa + 24.0) - ru * 3.3, 0.12, WHITE)
			_dashes(a + u * (sa + 24.0) - ru * 3.3, a + u * sb - ru * 3.3, 0.12, WHITE)
			for sg: float in [-1.0, 1.0]:
				_line(a + u * da + ru * sg * (hw - 0.3), a + u * (len - db) + ru * sg * (hw - 0.3), 0.14, YELLOW)
		&"merge":
			var flip: bool = s.flip
			var m0: float = s.m0
			var m1: float = s.m1
			var qw: float = float(s.slB) if flip else float(s.slA)
			var qn: float = len - (float(s.slA) if flip else float(s.slB))
			var dw: float = db if flip else da
			var dn: float = da if flip else db
			_line(_mq(s, qw, 0.16), _mq(s, m1, 0.16), 0.12, WHITE)
			_line(_mq(s, qw, -0.16), _mq(s, m1, -0.16), 0.12, WHITE)
			_dashes(_mq(s, m1, 0), _mq(s, qn - 14.0, 0), 0.12, WHITE)
			_line(_mq(s, qn - 14.0, 0), _mq(s, qn, 0), 0.12, WHITE)
			for sg: float in [-1.0, 1.0]:
				_dashes(_mq(s, qw + (24.0 if (sg < 0.0) != flip else 0.0), sg * 3.3), _mq(s, m0 - 2.0, sg * 3.3), 0.12, WHITE)
				_line(_mq(s, m0, sg * (hw - 0.3)), _mq(s, m1 + 4.0, sg * 3.6), 0.14, WHITE)
				_line(_mq(s, m1 + 4.0, sg * 3.6), _mq(s, len - dn, sg * 3.6), 0.14, WHITE)
				_line(_mq(s, dw, sg * (hw - 0.3)), _mq(s, len - dn, sg * (hw - 0.3)), 0.14, YELLOW)
				# hatching on the dropped lane
				var q := m1 + 8.0
				while q < len - dn - 6.0:
					_line(_mq(s, q, sg * 3.9), _mq(s, q + 2.5, sg * (hw - 0.6)), 0.14, WHITE)
					q += 7.0
			# the wide-end approach solid divider (arriving side)
			var arr := -1.0 if not flip else 1.0
			_line(_mq(s, qw, arr * 3.3 * (1.0 if not flip else 1.0)), _mq(s, qw + 24.0, arr * 3.3), 0.12, WHITE)
			var toward := u * (-1.0 if flip else 1.0)
			var rt := _right(toward)
			var ml: Array = s.merge_lanes
			_box_zone(&"narrow", _mq(s, (m0 + m1) * 0.5, 0) + rt * 3.5, toward, 7.0, m1 - m0 + 16.0, {"lanes": [ml[0], ml[1]], "into": ml[2]})
			_sign(&"lane_merge", _mq(s, m0 - 30.0, 0) + rt * side, toward, {"lane": ml[1]})
			_sign(&"speed_50", _mq(s, m1 + 6.0, 0) + rt * side, toward, {"lane": ml[2]})
			_sign(&"speed_70", _mq(s, m0 - 6.0, 0) - rt * side, -toward, {"lane": ml[4]})
			_arrow(_mq(s, m0 - 14.0, 0) + rt * 4.95, toward, "L")
		&"oneway":
			var dirn: int = s.dir
			var tr := u * float(dirn)
			var st := a + u * (sa + 10.0) if dirn > 0 else a + u * (sb - 10.0)
			_arrow(st, tr, "S")
			_arrow(st + tr * (sb - sa) * 0.5, tr, "S")
			_sign(&"one_way", st + _right(tr) * side, tr, {"lane": (s.fs[0] if dirn > 0 else s.bs[0])})
			for sg: float in [-1.0, 1.0]:
				_line(a + u * da + ru * sg * (hw - 0.3), a + u * (len - db) + ru * sg * (hw - 0.3), 0.12, WHITE)
		_:
			if sb - sa > 56.0:
				_line(a + u * sa, a + u * (sa + 14.0), 0.12, WHITE)
				_dashes(a + u * (sa + 14.0), a + u * (sb - 14.0), 0.12, WHITE)
				_line(a + u * (sb - 14.0), a + u * sb, 0.12, WHITE)
			else:
				_dashes(a + u * sa, a + u * sb, 0.12, WHITE)
	# parallel bays
	if prof == &"street_p":
		var q0 := da + 14.0
		var n := int((len - db - 14.0 - q0) / 6.0)
		q0 += (len - db - 14.0 - q0 - n * 6.0) * 0.5
		for sg: float in [1.0, -1.0]:
			var grp: Array = []
			for k in n:
				grp.append(_bay(&"parallel", a + u * (q0 + k * 6.0 + 3.0) + ru * sg * (hw - 1.15), u * sg, Vector2(2.3, 6.0)))
			for k in n + 1:
				_line(a + u * (q0 + k * 6.0) + ru * sg * 3.55, a + u * (q0 + k * 6.0) + ru * sg * hw, 0.12, WHITE)
			_dashes(a + u * q0 + ru * sg * 3.55, a + u * (q0 + n * 6.0) + ru * sg * 3.55, 0.1, WHITE, 1.0, 1.0)
			_kerb(a + u * q0 + ru * sg * hw, a + u * (q0 + n * 6.0) + ru * sg * hw, -ru * sg, BLUE)
			par_groups.append(grp)
			_sign(&"parking", a + u * (q0 - 1.0 if sg > 0.0 else q0 + n * 6.0 + 1.0) + ru * sg * side, u * sg)
	elif prof == &"lot":
		var q0 := da + 9.0
		var n := int((len - db - 9.0 - q0) / 2.5)
		q0 += (len - db - 9.0 - q0 - n * 2.5) * 0.5
		for sg: float in [1.0, -1.0]:
			var grp: Array = []
			for k in n:
				grp.append(_bay(&"perpendicular", a + u * (q0 + k * 2.5 + 1.25) + ru * sg * 5.5, ru * sg, Vector2(2.5, 5.0)))
			for k in n + 1:
				_line(a + u * (q0 + k * 2.5) + ru * sg * 3.0, a + u * (q0 + k * 2.5) + ru * sg * 8.0, 0.12, WHITE)
			perp_groups.append(grp)
			_sign(&"parking", a + u * (da + 4.0 if sg > 0.0 else len - db - 4.0) + ru * sg * side, u * sg)
	# speed signs at lane starts
	for sg: float in [1.0, -1.0]:
		var starts: Array = s.fs if sg > 0.0 else s.bs
		if starts.is_empty(): continue
		var l: RoadMap.Lane = m.lanes[starts[0]]
		var pos := a + u * (da + 9.0 if sg > 0.0 else len - db - 9.0) + ru * sg * side
		if s.school:
			_sign(&"school", pos, u * sg, {"lane": l.id})
			_sign(&"speed_30", pos + u * sg * 3.0, u * sg, {"lane": l.id})
		elif l.speed_limit != 50 or rng.randf() < 0.35:
			_sign(StringName("speed_%d" % l.speed_limit), pos, u * sg, {"lane": l.id})
	if s.school:
		_box_zone(&"school", a + u * (len * 0.5), u, hw * 2.0 + 8.0, len - da - db, {"road": s.id})
	if cwmid > 0.0:
		var cc := a + u * cwmid
		_zebra(cc, u, hw, 3.4)
		_box_zone(&"crosswalk", cc, u, hw * 2.0, 3.4, {"junction": -1, "lanes": s.fs + s.bs})
		for sg: float in [1.0, -1.0]:
			var starts: Array = s.fs if sg > 0.0 else s.bs
			if starts.is_empty(): continue
			var tr := u * sg
			_sign(&"crosswalk", cc - tr * 2.6 + ru * sg * side, tr, {"lane": starts[0]})
			if s.school: _sign(&"bump", cc - tr * 22.0 + ru * sg * side, tr, {"lane": starts[0]})
			_box_zone(&"no_stopping", cc - tr * 6.7 + ru * sg * (hw - 1.25), tr, 2.5, 10.0, {"lane": starts[0]})
			_kerb(cc - tr * 11.7 + ru * sg * hw, cc - tr * 1.7 + ru * sg * hw, -ru * sg, RED)

## Point on a merge segment: q metres from the wide end, lateral `lat` (right of the wide->narrow direction).
func _mq(s: Dictionary, q: float, lat: float) -> Vector3:
	var a: Vector3 = s.a
	var u: Vector3 = s.u
	var sgn := -1.0 if s.flip else 1.0
	return a + u * _qt(s, q) + _right(u) * sgn * lat

func _bay(kind: StringName, center: Vector3, dir: Vector3, size: Vector2) -> RoadMap.ParkingBay:
	var b := RoadMap.ParkingBay.new()
	b.id = m.bays.size()
	b.kind = kind
	b.center = center
	b.yaw = _yaw(dir)
	b.size = size
	b.occupied = rng.randf() < 0.55
	m.bays.append(b)
	return b

func _pick_targets() -> void:
	for groups: Array in [par_groups, perp_groups]:
		var ok: Array = []
		for g: Array in groups:
			if g.size() >= 3: ok.append(g)
		if ok.is_empty(): continue
		var g: Array = ok[rng.randi() % ok.size()]
		var k := 1 + rng.randi() % (g.size() - 2)
		var tb: RoadMap.ParkingBay = g[k]
		tb.target = true
		tb.occupied = false
		(g[k - 1] as RoadMap.ParkingBay).occupied = true
		(g[k + 1] as RoadMap.ParkingBay).occupied = true

# ------------------------------------------------------------------ slabs / blocks

func _edge_hw(s: Dictionary) -> float:
	if not s.ok: return 0.0
	return _hw(s)

func _make_slabs() -> void:
	for i in nx - 1:
		for j in nz - 1:
			var top: Dictionary = hseg[j][i]
			var bot: Dictionary = hseg[j + 1][i]
			var lft: Dictionary = vseg[i][j]
			var rgt: Dictionary = vseg[i + 1][j]
			var x0 := X[i] + _edge_hw(lft)
			var x1 := X[i + 1] - _edge_hw(rgt)
			var z0 := Z[j] + _edge_hw(top)
			var z1 := Z[j + 1] - _edge_hw(bot)
			var rect := Rect2(x0, z0, x1 - x0, z1 - z0)
			var corners: Array = [
				_corner(nodes[i][j], top, lft), _corner(nodes[i + 1][j], top, rgt),
				_corner(nodes[i + 1][j + 1], bot, rgt), _corner(nodes[i][j + 1], bot, lft)]
			slabs.append({"rect": rect, "corners": corners})
			var blk := rect.grow(-(SIDEWALK + 0.4))
			if blk.size.x > 8.0 and blk.size.y > 8.0: m.blocks.append(blk)
	# outer frame
	var e := 3.5
	var ox0 := X[0] - e
	var ox1 := X[nx - 1] + e
	var oz0 := Z[0] - e
	var oz1 := Z[nz - 1] + e
	var sq: Array = [{"t": 0}, {"t": 0}, {"t": 0}, {"t": 0}]
	var frames: Array[Rect2] = [
		Rect2(ox0 - MARGIN, oz0 - MARGIN, ox1 - ox0 + MARGIN * 2.0, MARGIN),
		Rect2(ox0 - MARGIN, oz1, ox1 - ox0 + MARGIN * 2.0, MARGIN),
		Rect2(ox0 - MARGIN, oz0, MARGIN, oz1 - oz0),
		Rect2(ox1, oz0, MARGIN, oz1 - oz0)]
	for fr in frames:
		slabs.append({"rect": fr, "corners": sq})
		m.blocks.append(fr.grow(-(SIDEWALK + 0.4)))
	m.bounds = Rect2(ox0 - MARGIN, oz0 - MARGIN, ox1 - ox0 + MARGIN * 2.0, oz1 - oz0 + MARGIN * 2.0)

func _corner(nd: Dictionary, s1: Dictionary, s2: Dictionary) -> Dictionary:
	if nd.kind == &"roundabout":
		var c: Vector3 = nd.pos
		return {"t": 2, "c": Vector2(c.x, c.z), "r": RB_BITE}
	if not s1.ok or not s2.ok: return {"t": 0}
	return {"t": 1, "r": CORNER_R}

func _pick_start() -> void:
	var cand: Array[int] = []
	var fallback: Array[int] = []
	for s in segs:
		if not s.ok or s.prof != &"street" or s.school: continue
		for ids: Array in [s.fs, s.bs]:
			if ids.is_empty(): continue
			var l: RoadMap.Lane = m.lanes[ids[0]]
			fallback.append(l.id)
			if l.length > 60.0 and (l.control == &"" or l.control == &"priority"): cand.append(l.id)
	if cand.is_empty(): cand = fallback
	if cand.is_empty(): cand = [0]
	m.start_lane = cand[rng.randi() % cand.size()]
	m.start_s = 8.0
