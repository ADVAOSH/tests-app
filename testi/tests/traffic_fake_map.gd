extends RefCounted
## Synthetic RoadMap for traffic tests: three 4-way junctions in a row (light, stop/priority, plain),
## two-way arms, dead ends on the outside, one mid-block crosswalk.
const R := 9.0
const ARM := 90.0
const DIRS: Array[Vector3] = [Vector3(1, 0, 0), Vector3(0, 0, 1), Vector3(-1, 0, 0), Vector3(0, 0, -1)]

static func _line(m: RoadMap, a: Vector3, b: Vector3, kind: StringName = &"drive") -> RoadMap.Lane:
	var l := RoadMap.Lane.new()
	var n := maxi(2, int(ceil(a.distance_to(b) / 2.0)) + 1)
	for i in n: l.points.append(a.lerp(b, float(i) / float(n - 1)))
	l.kind = kind
	l.oncoming_left = kind == &"drive"
	m.add_lane(l)
	return l

static func build() -> RoadMap:
	var m := RoadMap.new()
	var kinds: Array[StringName] = [&"light", &"stop", &"plain"]
	var ins := []    # [junction][arm] -> lane id
	var outs := []
	for ji in 3:
		var j := RoadMap.Junction.new()
		j.id = ji
		j.center = Vector3((ji - 1) * 140.0, 0, 0)
		j.radius = R
		j.kind = kinds[ji]
		m.junctions.append(j)
		ins.append([-1, -1, -1, -1]); outs.append([-1, -1, -1, -1])
	for ji in 3:
		var j := m.junctions[ji]
		for ai in 4:
			var d := DIRS[ai]
			var r_out := d.cross(Vector3.UP) * 1.65
			var r_in := (-d).cross(Vector3.UP) * 1.65
			var edge := j.center + d * R
			if ai == 0 and ji < 2:
				var j2 := m.junctions[ji + 1]
				var far := j2.center - d * R
				var a := _line(m, edge + r_out, far + r_out)
				outs[ji][0] = a.id; ins[ji + 1][2] = a.id
				var b := _line(m, far + r_in, edge + r_in)
				ins[ji][0] = b.id; outs[ji + 1][2] = b.id
			elif ai == 2 and ji > 0:
				pass
			else:
				outs[ji][ai] = _line(m, edge + r_out, edge + d * ARM + r_out).id
				ins[ji][ai] = _line(m, edge + d * ARM + r_in, edge + r_in).id
	for ji in 3:
		var j := m.junctions[ji]
		for ai in 4:
			var il := m.lanes[ins[ji][ai]]
			il.junction_id = ji
			j.incoming.append(il.id)
			j.outgoing.append(outs[ji][ai])
			var ns := ai % 2 == 1
			match j.kind:
				&"light":
					var ls := RoadMap.LightSpec.new()
					ls.id = m.lights.size(); ls.group = 0 if ns else 1; ls.junction_id = ji
					m.lights.append(ls)
					il.control = &"light"; il.light_id = ls.id
				&"stop": il.control = &"stop" if ns else &"priority"
				_: il.control = &""
			var in_dir := -DIRS[ai]
			var a := il.points[il.points.size() - 1]
			for ao in 4:
				if ao == ai: continue
				var ol := m.lanes[outs[ji][ao]]
				var b := ol.points[0]
				var c := RoadMap.Lane.new()
				c.kind = &"connector"
				c.junction_id = ji
				var side := DIRS[ao].dot(in_dir.cross(Vector3.UP))
				c.turn = &"R" if side > 0.5 else (&"L" if side < -0.5 else &"S")
				var ctrl := (a + b) * 0.5
				if c.turn != &"S":
					ctrl = Vector3(b.x, 0, a.z) if absf(in_dir.x) > 0.5 else Vector3(a.x, 0, b.z)
				for k in 11:
					var t := float(k) / 10.0
					c.points.append(a.lerp(ctrl, t).lerp(ctrl.lerp(b, t), t))
				m.add_lane(c)
				j.inner.append(c.id)
				m.link(il.id, c.id); m.link(c.id, ol.id)
	var z := RoadMap.Zone.new()
	z.id = 0; z.type = &"crosswalk"; z.center = Vector3(-70, 0, 0); z.yaw = PI * 0.5; z.size = Vector2(6.6, 4.0)
	m.zones.append(z)
	m.bounds = Rect2(-240, -110, 480, 220)
	m.start_lane = ins[1][1]
	m.start_s = 20.0
	m.rebuild_index()
	return m
