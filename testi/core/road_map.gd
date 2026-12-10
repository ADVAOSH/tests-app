class_name RoadMap
extends RefCounted
## Pure data description of the generated world + spatial queries.
## Conventions: metres, Y up, road surface at y = 0, sidewalk top at y = 0.15.
## Israel drives on the RIGHT. A lane's `points` run in the direction of travel.
## "lateral" is the signed offset from a lane centre-line: positive = to the driver's RIGHT.

class Lane:
	var id := -1
	var points := PackedVector3Array()   ## centre-line, spacing <= 2 m, y = 0
	var width := 3.3
	var speed_limit := 50                ## km/h
	var kind: StringName = &"drive"      ## &"drive" | &"connector" (inside a junction) | &"roundabout" (ring segment) | &"parking" (lot aisle)
	var turn: StringName = &""           ## connectors only: &"S" | &"L" | &"R" (&"U" unused)
	var arrow := ""                      ## arrows painted near the END of a drive lane: "" or combo of L,S,R e.g. "L", "SR"
	var next: Array[int] = []            ## successor lane ids
	var prev: Array[int] = []
	var left := -1                       ## same-direction neighbour lane on the left (-1 none)
	var right := -1                      ## same-direction neighbour lane on the right
	var oncoming_left := false           ## true if immediately left of this lane is oncoming traffic (no median)
	var road_id := -1
	var junction_id := -1                ## connectors / roundabout lanes: owning junction. drive lanes: junction at lane END (-1 if dead end)
	var control: StringName = &""        ## rule at the END of a drive lane: &"" (right-hand priority) | &"stop" | &"yield" | &"light" | &"roundabout" | &"priority" (has right of way)
	var light_id := -1                   ## LightSpec id if control == &"light"
	var length := 0.0
	var cum := PackedFloat32Array()      ## cumulative distance per point

class Junction:
	var id := -1
	var center := Vector3.ZERO
	var radius := 10.0
	var kind: StringName = &"plain"      ## &"plain" | &"stop" | &"yield" | &"light" | &"roundabout"
	var incoming: Array[int] = []        ## drive lanes ending here
	var outgoing: Array[int] = []        ## drive lanes starting here
	var inner: Array[int] = []           ## connector / roundabout lanes inside

class Zone:
	var id := -1
	var type: StringName = &""           ## &"crosswalk" | &"stop_line" | &"junction" | &"roundabout" | &"no_stopping" | &"school" | &"narrow"
	var center := Vector3.ZERO
	var yaw := 0.0                       ## rotation around Y (radians); local -Z is "along the road"
	var size := Vector2(1, 1)            ## oriented box: x = across, y = along (full sizes). Ignored when radius > 0
	var radius := 0.0                    ## > 0 => circle
	var data := {}                       ## e.g. {"lane": id} for stop_line, {"junction": id}
	func contains(p: Vector3) -> bool:
		var d := p - center
		if radius > 0.0:
			return Vector2(d.x, d.z).length() <= radius
		var l := d.rotated(Vector3.UP, -yaw)
		return absf(l.x) <= size.x * 0.5 and absf(l.z) <= size.y * 0.5

class SignSpec:
	var type: StringName = &""           ## see CONTRACT.md sign list (e.g. &"stop", &"yield", &"speed_30", &"roundabout")
	var pos := Vector3.ZERO              ## pole base (on the sidewalk)
	var yaw := 0.0                       ## the sign FACE looks along +Z rotated by yaw, i.e. toward the approaching driver
	var data := {}

class LightSpec:
	var id := -1
	var pos := Vector3.ZERO              ## pole base
	var yaw := 0.0                       ## lamp faces +Z rotated by yaw (toward approaching driver)
	var group := 0                       ## 0 / 1 : phase group, see LightClock
	var offset := 0.0                    ## per-junction time offset
	var junction_id := -1

class ParkingBay:
	var id := -1
	var kind: StringName = &"parallel"   ## &"parallel" | &"perpendicular"
	var center := Vector3.ZERO
	var yaw := 0.0                       ## a correctly parked car has this yaw (or yaw + PI for perpendicular)
	var size := Vector2(2.5, 5.0)        ## x = width, y = length
	var occupied := false                ## scenery puts a parked car here
	var target := false                  ## the bay the lesson asks the player to park in

var seed_value := 0
var preset: StringName = &"city"
var bounds := Rect2()                    ## XZ extents of the whole map
var lanes: Array[Lane] = []              ## index == Lane.id
var junctions: Array[Junction] = []      ## index == id
var zones: Array[Zone] = []
var signs: Array[SignSpec] = []
var lights: Array[LightSpec] = []        ## index == id
var bays: Array[ParkingBay] = []
var blocks: Array[Rect2] = []            ## axis-aligned XZ rects (already inset behind the sidewalks) free for buildings / parks
var start_lane := 0                      ## where the player starts
var start_s := 5.0

# ---------------------------------------------------------------- building helpers

func add_lane(l: Lane) -> int:
	l.id = lanes.size()
	lanes.append(l)
	finalize_lane(l)
	return l.id

func finalize_lane(l: Lane) -> void:
	l.cum = PackedFloat32Array()
	l.cum.resize(l.points.size())
	var acc := 0.0
	for i in l.points.size():
		if i > 0: acc += l.points[i].distance_to(l.points[i - 1])
		l.cum[i] = acc
	l.length = acc

func link(a: int, b: int) -> void:
	if not lanes[a].next.has(b): lanes[a].next.append(b)
	if not lanes[b].prev.has(a): lanes[b].prev.append(a)

# ---------------------------------------------------------------- queries

## Position on lane at arc-length s (clamped).
func lane_pos(id: int, s: float) -> Vector3:
	var l := lanes[id]
	var n := l.points.size()
	if n == 0: return Vector3.ZERO
	if s <= 0.0 or n == 1: return l.points[0]
	if s >= l.length: return l.points[n - 1]
	var i := _seg(l, s)
	var t := (s - l.cum[i]) / maxf(l.cum[i + 1] - l.cum[i], 0.0001)
	return l.points[i].lerp(l.points[i + 1], t)

## Unit travel direction on lane at s.
func lane_dir(id: int, s: float) -> Vector3:
	var l := lanes[id]
	var n := l.points.size()
	if n < 2: return Vector3.FORWARD
	var i := clampi(_seg(l, clampf(s, 0.0, l.length)), 0, n - 2)
	var d := l.points[i + 1] - l.points[i]
	return d.normalized() if d.length_squared() > 0.000001 else Vector3.FORWARD

func _seg(l: Lane, s: float) -> int:
	var lo := 0
	var hi := l.cum.size() - 2
	while lo < hi:
		var mid := (lo + hi + 1) >> 1
		if l.cum[mid] <= s: lo = mid
		else: hi = mid - 1
	return lo

## Project a world position on one lane. Returns {s, lateral, dist, dir}.
func project_on(id: int, pos: Vector3) -> Dictionary:
	var l := lanes[id]
	var best := INF
	var bs := 0.0
	var blat := 0.0
	var bdir := Vector3.FORWARD
	for i in range(l.points.size() - 1):
		var a := l.points[i]
		var ab := l.points[i + 1] - a
		var len2 := ab.length_squared()
		if len2 < 0.000001: continue
		var t := clampf((pos - a).dot(ab) / len2, 0.0, 1.0)
		var q := a + ab * t
		var dv := pos - q
		dv.y = 0.0
		var d2 := dv.length_squared()
		if d2 < best:
			best = d2
			bs = l.cum[i] + sqrt(len2) * t
			bdir = ab.normalized()
			# right vector of travel dir = dir x UP
			blat = dv.dot(bdir.cross(Vector3.UP))
	return {"lane": id, "s": bs, "lateral": blat, "dist": sqrt(best) if best < INF else INF, "dir": bdir}

## Best lane for a position. If `heading` (unit vector) is given, lanes pointing the other way are penalised.
## `prefer` (lane ids) get a small bonus - pass the current lane and its successors for stability.
## Returns {} if nothing within max_dist, else {lane, s, lateral, dist, dir}.
func project(pos: Vector3, heading := Vector3.ZERO, max_dist := 8.0, prefer: Array = []) -> Dictionary:
	var best := {}
	var best_score := INF
	for id in _candidates(pos, max_dist):
		var r := project_on(id, pos)
		if r.dist > max_dist: continue
		var score: float = r.dist
		if heading != Vector3.ZERO:
			score += (1.0 - heading.dot(r.dir)) * 4.0
		if prefer.has(id): score -= 1.0
		if score < best_score:
			best_score = score
			best = r
	return best

## All zones containing pos (optionally of one type).
func zones_at(pos: Vector3, type: StringName = &"") -> Array[Zone]:
	var out: Array[Zone] = []
	for z in zones:
		if type != &"" and z.type != type: continue
		if z.contains(pos): out.append(z)
	return out

## Random legal route: list of lane ids starting at `from`, following `next`, about `min_len` metres long.
func random_route(from: int, min_len: float, rng: RandomNumberGenerator) -> Array[int]:
	var out: Array[int] = [from]
	var total := lanes[from].length
	var cur := from
	var guard := 0
	while total < min_len and guard < 500:
		guard += 1
		var nx := lanes[cur].next
		if nx.is_empty(): break
		cur = nx[rng.randi() % nx.size()]
		out.append(cur)
		total += lanes[cur].length
	return out

# -- simple uniform grid for fast candidate lookup (built lazily)
const _CELL := 16.0
var _grid := {}
var _grid_built := false

func rebuild_index() -> void:
	_grid.clear()
	for l in lanes:
		var seen := {}
		for p in l.points:
			var k := Vector2i(floori(p.x / _CELL), floori(p.z / _CELL))
			if seen.has(k): continue
			seen[k] = true
			if not _grid.has(k): _grid[k] = []
			_grid[k].append(l.id)
	_grid_built = true

func _candidates(pos: Vector3, max_dist: float) -> Array:
	if not _grid_built: rebuild_index()
	var r := int(ceil(max_dist / _CELL))
	var c := Vector2i(floori(pos.x / _CELL), floori(pos.z / _CELL))
	var out := {}
	for dx in range(-r, r + 1):
		for dz in range(-r, r + 1):
			var k := c + Vector2i(dx, dz)
			if _grid.has(k):
				for id in _grid[k]: out[id] = true
	return out.keys()
