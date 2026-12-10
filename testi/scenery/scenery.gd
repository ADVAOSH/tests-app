class_name Scenery
extends RefCounted
## Static scenery: buildings, parks, street furniture, trees, parked cars, sky + sun.
## Everything is generated in code and merged into a handful of draw calls.

const LOT_Y := 0.2            ## ground level inside blocks (sidewalk top is 0.15)
const SIDE_Y := 0.15
const CELL := 250.0           ## MultiMesh chunk size (for frustum / range culling)
const VEHICLE_KIT := "res://traffic/vehicle_kit.gd"

const PLASTER: Array[Color] = [
	Color("f4f1ea"), Color("efe8dc"), Color("eadfca"), Color("e4d6ba"), Color("f6f4ef"),
	Color("e2dccf"), Color("ead2b8"), Color("dfe0dc"), Color("f0e6d0"), Color("e8e2d6"),
]
const STONE: Array[Color] = [Color("e3d3b0"), Color("dcc9a2"), Color("e8dabb"), Color("dfcfa9")]
const SHUTTER: Array[Color] = [Color("f1efe9"), Color("c4bcad"), Color("8b7059"), Color("5f8270"), Color("6f8ba4"), Color("d8d2c4")]
const AWNING: Array[Color] = [Color("c8372d"), Color("2f7d5b"), Color("2c5aa0"), Color("e3a21a"), Color("7a2e4f"), Color("e9e2d2"), Color("d8652a")]
const CAR_COLORS: Array[Color] = [
	Color("f2f2f0"), Color("f2f2f0"), Color("e8e8e6"), Color("c9ccd1"), Color("c9ccd1"), Color("7c8087"),
	Color("26282e"), Color("2f4e8c"), Color("b5282e"), Color("d7cfbd"), Color("5c7d8f"),
]
const GLASS_LO := Color("2b3848")
const GLASS_HI := Color("5d7c96")
const ROOF := Color("cdc8bd")
const HEDGE := Color("4d7d3c")
const HEDGE_TOP := Color("6c9c4c")
const BOUG := Color("c2327e")
const GRASS := Color("7fa655")
const PAVING := Color("c2baa9")
const METAL := Color("5a5f66")
const BUS_GREEN := Color("2f7a55")


class Ctx:
	extends RefCounted
	var map: RoadMap
	var rng := RandomNumberGenerator.new()
	var bld: Array[SceneryMB] = []
	var props := SceneryMB.new()
	var trees := {}                 ## kind(String) -> Array of [Transform3D, Color]
	var lamps: Array = []           ## [Transform3D, Color]
	var solids: Node3D
	var bounds := Rect2()
	var school_blocks := {}
	var n_buildings := 0
	var placed: Array[Vector2] = [] ## street prop positions (avoid overlaps)
	var lod := 1.0                  ## 1 = full building detail; lowered automatically on big maps

	func mb_at(x: float) -> SceneryMB:
		var t := (x - bounds.position.x) / maxf(bounds.size.x, 1.0)
		return bld[clampi(int(t * float(bld.size())), 0, bld.size() - 1)]

	func add_tree(kind: String, pos: Vector3, scale: float) -> void:
		var b := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(scale, scale * rng.randf_range(0.9, 1.12), scale))
		var k := rng.randf_range(0.86, 1.08)
		var col := Color(k * rng.randf_range(0.94, 1.04), k, k * rng.randf_range(0.9, 1.0))
		if not trees.has(kind):
			trees[kind] = []
		(trees[kind] as Array).append([Transform3D(b, pos), col])


# =============================================================================== public

static func build(map: RoadMap, p_seed: int) -> Node3D:
	var root := Node3D.new()
	root.name = "Scenery"
	var cx := Ctx.new()
	cx.map = map
	cx.rng.seed = hash(p_seed) ^ 0x5EED
	for i in 3:
		cx.bld.append(SceneryMB.new())
	cx.solids = Node3D.new()
	cx.solids.name = "Solids"
	root.add_child(cx.solids)
	if map == null:
		_environment(root)
		return root
	cx.bounds = map.bounds
	if cx.bounds.size.x <= 1.0 or cx.bounds.size.y <= 1.0:
		var first := true
		for b in map.blocks:
			cx.bounds = b if first else cx.bounds.merge(b)
			first = false

	var area := 0.0
	for b in map.blocks:
		area += absf(b.size.x * b.size.y)
	cx.lod = clampf(70000.0 / maxf(area / 430.0 * 540.0, 1.0), 0.3, 1.0)

	_environment(root)
	_blocks(cx)
	_street_props(cx)
	_crosswalk_bollards(cx)
	_parking(cx, root)

	var mat := _material(false)
	var tris := 0
	var draws := 1  # sky
	for i in cx.bld.size():
		if cx.bld[i].is_empty():
			continue
		var mi := MeshInstance3D.new()
		mi.name = "Buildings%d" % i
		mi.mesh = cx.bld[i].commit()
		mi.material_override = mat
		root.add_child(mi)
		tris += cx.bld[i].tri_count()
		draws += 1
	if not cx.props.is_empty():
		var pm := MeshInstance3D.new()
		pm.name = "Props"
		pm.mesh = cx.props.commit()
		pm.material_override = mat
		root.add_child(pm)
		tris += cx.props.tri_count()
		draws += 1

	var total_trees := 0
	for kind: String in cx.trees.keys():
		total_trees += (cx.trees[kind] as Array).size()
	if total_trees > 370:
		var keep := 370.0 / float(total_trees)
		for kind: String in cx.trees.keys():
			var src: Array = cx.trees[kind]
			var dst: Array = []
			var acc := 0.0
			for it: Array in src:
				acc += keep
				if acc >= 1.0:
					acc -= 1.0
					dst.append(it)
			cx.trees[kind] = dst
	var mat2 := _material(true)
	var tree_meshes := {"ficus": _ficus_mesh(), "palm": _palm_mesh(), "cypress": _cypress_mesh()}
	for kind: String in cx.trees.keys():
		var r := _multimeshes(root, "Trees_" + kind, tree_meshes[kind] as ArrayMesh, cx.trees[kind] as Array, mat2, 300.0)
		tris += r.x
		draws += r.y
	var lr := _multimeshes(root, "Lamps", _lamp_mesh(), cx.lamps, mat, 240.0)
	tris += lr.x
	draws += lr.y

	var nt := 0
	for kind: String in cx.trees.keys():
		nt += (cx.trees[kind] as Array).size()
	root.set_meta("stats", "bld_tris=%d props_tris=%d trees=%d lamps=%d lod=%.2f" % [cx.bld[0].tri_count() + cx.bld[1].tri_count() + cx.bld[2].tri_count(), cx.props.tri_count(), nt, cx.lamps.size(), cx.lod])
	root.set_meta("triangles", tris)
	root.set_meta("draw_calls", draws)
	root.set_meta("buildings", cx.n_buildings)
	return root


# =============================================================================== environment

static func _quality() -> int:
	var loop := Engine.get_main_loop()
	if loop is SceneTree:
		var g := (loop as SceneTree).root.get_node_or_null("Game")
		if g != null:
			var s: Variant = g.get("settings")
			if s is Dictionary and (s as Dictionary).has("quality"):
				return int((s as Dictionary)["quality"])
	return 1

static func _environment(root: Node3D) -> void:
	var q := _quality()
	var env := Environment.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color("4a8edb")
	sky_mat.sky_horizon_color = Color("cfe0ee")
	sky_mat.sky_curve = 0.11
	sky_mat.ground_horizon_color = Color("cfe0ee")
	sky_mat.ground_bottom_color = Color("c4cfd6")
	sky_mat.sun_angle_max = 22.0
	sky_mat.sun_curve = 0.12
	sky_mat.energy_multiplier = 1.0
	var sky := Sky.new()
	sky.sky_material = sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("e6e3e2")
	env.ambient_light_energy = 0.4
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.0
	env.tonemap_white = 6.0
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_light_color = Color("cfe0ee")
	env.fog_light_energy = 1.0
	env.fog_sun_scatter = 0.0
	env.fog_density = 1.0
	env.fog_depth_begin = 60.0
	env.fog_depth_end = 330.0
	env.fog_depth_curve = 1.3
	env.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.name = "Env"
	we.environment = env
	root.add_child(we)

	var sun := DirectionalLight3D.new()
	sun.name = "Sun"
	sun.rotation_degrees = Vector3(-50.0, -128.0, 0.0)
	sun.light_color = Color("fff5e8")
	sun.light_energy = 0.46
	sun.shadow_enabled = q >= 1
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS if q >= 2 else DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 60.0
	sun.directional_shadow_fade_start = 0.75
	sun.shadow_bias = 0.06
	sun.shadow_normal_bias = 1.5
	sun.shadow_opacity = 0.72
	root.add_child(sun)

static func _material(two_sided: bool) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.roughness = 1.0
	m.metallic_specular = 0.0
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	if two_sided:
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m

static func _multimeshes(root: Node3D, nm: String, mesh: ArrayMesh, items: Array, mat: Material, vis_end: float) -> Vector2i:
	if items.is_empty() or mesh.get_surface_count() == 0:
		return Vector2i.ZERO
	var cells := {}
	for it: Array in items:
		var t: Transform3D = it[0]
		var k := Vector2i(floori(t.origin.x / CELL), floori(t.origin.z / CELL))
		if not cells.has(k):
			cells[k] = []
		(cells[k] as Array).append(it)
	@warning_ignore("integer_division")
	var mesh_tris := (mesh.surface_get_arrays(0)[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3
	var n := 0
	for k: Vector2i in cells.keys():
		var arr: Array = cells[k]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = mesh
		mm.instance_count = arr.size()
		for i in arr.size():
			mm.set_instance_transform(i, arr[i][0] as Transform3D)
			mm.set_instance_color(i, arr[i][1] as Color)
		var mmi := MultiMeshInstance3D.new()
		mmi.name = "%s_%d_%d" % [nm, k.x, k.y]
		mmi.multimesh = mm
		mmi.material_override = mat
		mmi.visibility_range_end = vis_end + CELL * 0.7
		root.add_child(mmi)
		n += 1
	return Vector2i(mesh_tris * items.size(), n)


# =============================================================================== blocks

static func _blocks(cx: Ctx) -> void:
	var subs: Array[Rect2] = []
	for b in cx.map.blocks:
		if b.size.x < 4.0 or b.size.y < 4.0:
			continue
		_split(b.abs(), subs, cx.rng)
	# school blocks: nearest sub-block to each school zone
	for z in cx.map.zones:
		if z.type != &"school":
			continue
		var best := -1
		var bd := 60.0
		for i in subs.size():
			if minf(subs[i].size.x, subs[i].size.y) < 26.0:
				continue
			var d := _rect_dist(subs[i], Vector2(z.center.x, z.center.z))
			if d < bd:
				bd = d
				best = i
		if best >= 0:
			cx.school_blocks[best] = Vector2(z.center.x, z.center.z)
	var parks := 0
	for i in subs.size():
		var r := subs[i]
		var m := minf(r.size.x, r.size.y)
		if cx.school_blocks.has(i):
			_school(cx, r, cx.school_blocks[i] as Vector2)
		elif m < 14.0:
			_garden(cx, r)
		elif (m < 30.0 and r.get_area() < 1500.0) or cx.rng.randf() < 0.13 or (i == 3 and parks == 0 and subs.size() > 4):
			_park(cx, r)
			parks += 1
		else:
			_residential(cx, r, i)

static func _split(r: Rect2, out: Array[Rect2], rng: RandomNumberGenerator) -> void:
	var along_x := r.size.x >= r.size.y
	var l := r.size.x if along_x else r.size.y
	if l <= 115.0:
		out.append(r)
		return
	var n := int(ceil(l / 85.0))
	var t0 := 0.0
	for i in n:
		var t1 := l * float(i + 1) / float(n)
		if i < n - 1:
			t1 += rng.randf_range(-8.0, 8.0)
		if along_x:
			out.append(Rect2(r.position.x + t0, r.position.y, t1 - t0, r.size.y))
		else:
			out.append(Rect2(r.position.x, r.position.y + t0, r.size.x, t1 - t0))
		t0 = t1

static func _rect_dist(r: Rect2, p: Vector2) -> float:
	var dx := maxf(maxf(r.position.x - p.x, p.x - r.end.x), 0.0)
	var dz := maxf(maxf(r.position.y - p.y, p.y - r.end.y), 0.0)
	return Vector2(dx, dz).length()

static func _ground(mb: SceneryMB, r: Rect2, y: float, col: Color) -> void:
	mb.xf = Transform3D.IDENTITY
	var cc := r.get_center()
	mb.face(Vector3(cc.x, y, cc.y), Vector3.RIGHT, Vector3.FORWARD, r.size.x, r.size.y, col)

static func _hedge(mb: SceneryMB, a: Vector3, b: Vector3, h: float, th: float, col: Color, top: Color) -> void:
	var d := b - a
	var l := d.length()
	if l < 0.6:
		return
	var keep := mb.xf
	mb.xf = keep * Transform3D(Basis(Vector3.UP, atan2(d.x, d.z)), (a + b) * 0.5)
	mb.box(Vector3(0, h * 0.5, 0), Vector3(th, h, l), col, top, false, 0.18)
	mb.xf = keep

static func _garden(cx: Ctx, r: Rect2) -> void:
	var mb := cx.mb_at(r.get_center().x)
	_ground(mb, r, LOT_Y, GRASS.darkened(0.05))
	var n := int(r.get_area() / 70.0)
	for i in n:
		var p := Vector3(cx.rng.randf_range(r.position.x + 1.5, r.end.x - 1.5), LOT_Y, cx.rng.randf_range(r.position.y + 1.5, r.end.y - 1.5))
		cx.add_tree("cypress" if cx.rng.randf() < 0.4 else "ficus", p, cx.rng.randf_range(0.75, 1.0))

static func _residential(cx: Ctx, r: Rect2, idx: int) -> void:
	var rng := cx.rng
	var mb := cx.mb_at(r.get_center().x)
	_ground(mb, r, LOT_Y, PAVING.lerp(Color("cbc2ad"), rng.randf()))
	var m := minf(r.size.x, r.size.y)
	var sb := 2.4
	var stone_block := rng.randf() < 0.2
	var lots: Array = []   # [center: Vector3, yaw, w, d, edge]
	var wide := 7.0 if cx.lod < 0.6 else 0.0
	var dp := clampf(m * 0.4, 9.0, 13.0)
	if m >= 2.0 * (dp + sb) + 6.0:
		_row(lots, r.position.x + sb, r.end.x - sb, r.end.y - sb - dp * 0.5, true, 0.0, dp, 0, rng, wide)
		_row(lots, r.position.x + sb, r.end.x - sb, r.position.y + sb + dp * 0.5, true, PI, dp, 1, rng, wide)
		var z0 := r.position.y + sb + dp + 3.5
		var z1 := r.end.y - sb - dp - 3.5
		_row(lots, z0, z1, r.end.x - sb - dp * 0.5, false, PI * 0.5, dp, 2, rng, wide)
		_row(lots, z0, z1, r.position.x + sb + dp * 0.5, false, -PI * 0.5, dp, 3, rng, wide)
		# courtyard green + trees
		var inner := r.grow(-(sb + dp + 3.0))
		if inner.size.x > 5.0 and inner.size.y > 5.0:
			_ground(mb, inner, LOT_Y + 0.03, GRASS.lerp(Color("93ad62"), rng.randf()))
			for i in int(inner.get_area() / 320.0) + 1:
				var p := Vector3(rng.randf_range(inner.position.x + 2.0, inner.end.x - 2.0), LOT_Y, rng.randf_range(inner.position.y + 2.0, inner.end.y - 2.0))
				cx.add_tree("ficus" if rng.randf() < 0.7 else "palm", p, rng.randf_range(0.9, 1.25))
	else:
		dp = minf(m - 2.0 * sb, 15.0)
		var flip := idx % 2 == 0
		if r.size.x >= r.size.y:
			_row(lots, r.position.x + sb, r.end.x - sb, r.get_center().y, true, 0.0 if flip else PI, dp, 0, rng, wide)
		else:
			_row(lots, r.position.y + sb, r.end.y - sb, r.get_center().x, false, PI * 0.5 if flip else -PI * 0.5, dp, 2, rng, wide)
	var shop_edge := {}
	for e in 4:
		shop_edge[e] = rng.randf() < 0.33
	for lot: Array in lots:
		var ctr: Vector3 = lot[0]
		var w: float = lot[2]
		var stone := stone_block if rng.randf() < 0.85 else not stone_block
		var floors := rng.randi_range(3, 6)
		if stone:
			floors = rng.randi_range(3, 4)
		var shop: bool = shop_edge[lot[4]] and rng.randf() < 0.8 and w >= 10.0
		var xf := Transform3D(Basis(Vector3.UP, lot[1] as float), Vector3(ctr.x, LOT_Y, ctr.z))
		_building(cx, cx.mb_at(ctr.x), xf, w, lot[3] as float, floors, 1 if stone else 0, shop, sb)

static func _row(lots: Array, a0: float, a1: float, fixed: float, along_x: bool, yaw: float, dp: float, edge: int, rng: RandomNumberGenerator, wide := 0.0) -> void:
	var l := a1 - a0
	if l < 9.0:
		return
	var gap := 4.0
	var n := maxi(1, int(round((l + gap) / (rng.randf_range(15.0, 21.0) + wide + gap))))
	var bw := (l - gap * float(n - 1)) / float(n)
	if bw > 27.0 + wide:
		n += 1
		bw = (l - gap * float(n - 1)) / float(n)
	for i in n:
		var t := a0 + bw * 0.5 + (bw + gap) * float(i)
		var jw := bw - rng.randf_range(0.0, 2.0)
		var jd := dp - rng.randf_range(0.0, 1.5)
		var ctr := Vector3(t, 0, fixed) if along_x else Vector3(fixed, 0, t)
		# keep the facade line: shift shallower buildings forward
		var fwd := Basis(Vector3.UP, yaw) * Vector3.BACK
		ctr += fwd * (dp - jd) * 0.5
		lots.append([ctr, yaw, jw, jd, edge])


# =============================================================================== one building
## Local frame: origin = footprint centre on the ground, +Z = street facade, X = width.

static func _window(mb: SceneryMB, ctr: Vector3, right: Vector3, w: float, h: float, state: int, sh: Color, frame: Color, with_frame: bool) -> void:
	var up := Vector3.UP
	var nrm := right.cross(up)
	if with_frame:
		mb.face(ctr + nrm * 0.03, right, up, w + 0.24, h + 0.24, frame)
	var p := ctr + nrm * 0.06
	if state >= 2:
		mb.face(p, right, up, w, h, sh.darkened(0.1), sh)
		return
	mb.face(p, right, up, w, h, GLASS_LO, GLASS_HI)
	if state == 1:
		var k := 0.45
		mb.face(p + up * (h * (1.0 - k) * 0.5) + nrm * 0.02, right, up, w, h * k, sh.darkened(0.08), sh)

static func _building(cx: Ctx, mb: SceneryMB, xf: Transform3D, w: float, d: float, floors: int, style: int, shop: bool, setback: float) -> void:
	var rng := cx.rng
	cx.n_buildings += 1
	mb.xf = xf
	var X := Vector3.RIGHT
	var Y := Vector3.UP
	var Z := Vector3.BACK
	var wall: Color = PLASTER[rng.randi() % PLASTER.size()]
	if style == 1:
		wall = STONE[rng.randi() % STONE.size()]
	elif style == 2:
		wall = Color("f3f0e9")
	var sh: Color = SHUTTER[rng.randi() % SHUTTER.size()]
	if style == 1:
		sh = [Color("5f8270"), Color("8b7059"), Color("4f6f8a")][rng.randi() % 3]
	var accent: Color = AWNING[rng.randi() % AWNING.size()]
	var pilotis := style == 0 and not shop and floors >= 4 and rng.randf() < 0.3
	var fh := 3.0
	var gh := 3.7 if shop else 3.0
	var hgt := gh + fh * float(floors - 1)
	var hw := w * 0.5
	var hd := d * 0.5
	var vary := 0.045 if style == 1 else 0.015
	var frame := wall.lightened(0.35) if style != 1 else wall.darkened(0.12)

	# ---- walls, floor by floor (subtle tint steps; grounded darker base)
	var y0 := 0.0
	for f in floors:
		var h := gh if f == 0 else fh
		if f == 0 and pilotis:
			mb.box(Vector3(0, h * 0.5, -hd * 0.15), Vector3(w * 0.5, h, d * 0.55), wall.darkened(0.22))
			var nc := maxi(2, int(w / 5.5))
			for i in nc + 1:
				var px := lerpf(-hw + 0.3, hw - 0.3, float(i) / float(nc))
				mb.box(Vector3(px, h * 0.5, hd - 0.3), Vector3(0.45, h, 0.45), wall.darkened(0.04))
				if i == 0 or i == nc:
					mb.box(Vector3(px, h * 0.5, -hd + 0.3), Vector3(0.45, h, 0.45), wall.darkened(0.04))
			mb.face(Vector3(0, h, 0), X, Z, w, d, wall.darkened(0.38))
		elif cx.lod < 0.6 and f >= 1:
			if f == 1:
				var hh2 := hgt - y0
				var yc2 := y0 + hh2 * 0.5
				mb.face(Vector3(0, yc2, hd), X, Y, w, hh2, wall)
				mb.face(Vector3(0, yc2, -hd), -X, Y, w, hh2, wall)
				mb.face(Vector3(hw, yc2, 0), -Z, Y, d, hh2, wall)
				mb.face(Vector3(-hw, yc2, 0), Z, Y, d, hh2, wall)
		else:
			var k := 1.0 + rng.randf_range(-vary, vary)
			var tint := Color(wall.r * k, wall.g * k, wall.b * k)
			var lo := tint.darkened(0.12) if f == 0 else tint
			var yc := y0 + h * 0.5
			mb.face(Vector3(0, yc, hd), X, Y, w, h, lo, tint)
			mb.face(Vector3(0, yc, -hd), -X, Y, w, h, lo, tint)
			mb.face(Vector3(hw, yc, 0), -Z, Y, d, h, lo, tint)
			mb.face(Vector3(-hw, yc, 0), Z, Y, d, h, lo, tint)
		y0 += h

	# ---- openings
	var sides := [[Z, X, w, hd], [-Z, -X, w, hd], [X, -Z, d, hw], [-X, Z, d, hw]]
	var win_w := 1.05 if style == 1 else 1.35
	var win_h := 1.45 if style == 1 else 1.3
	if style == 2:
		win_w = 1.9
	for si in 4:
		var nrm: Vector3 = sides[si][0]
		var right: Vector3 = sides[si][1]
		var span: float = sides[si][2]
		var dist: float = sides[si][3]
		var pitch := 3.1 if si == 0 else (3.6 if si == 1 else 4.2)
		var ncols := maxi(1, int(span / pitch))
		var cw := span / float(ncols)
		# balcony pairs on the street facade
		var balc := {}
		if si == 0 and style != 2 and ncols >= 3:
			if ncols >= 5:
				balc[0] = true
				balc[ncols - 2] = true
			elif rng.randf() < 0.5:
				balc[0] = true
			else:
				balc[ncols - 2] = true
		var bal_col := wall.lightened(0.25) if rng.randf() < 0.6 else wall.darkened(0.08)
		var door_col := int(ncols / 2.0)
		y0 = 0.0
		for f in floors:
			var h := gh if f == 0 else fh
			var base := y0
			y0 += h
			if f == 0 and (pilotis or (shop and si == 0)):
				continue
			var k := 0
			while k < ncols:
				var u := -span * 0.5 + cw * (float(k) + 0.5)
				var p := nrm * dist + right * u
				if f > 0 and balc.has(k):
					var bu := u + cw * 0.5
					var bw := cw * 2.0 - 0.9
					var bp := nrm * dist + right * bu
					# recessed door behind + parapet box with dark "inside" top
					_window(mb, bp + Y * (base + 1.2), right, bw * 0.55, 2.2, rng.randi() % 3, sh, frame, false)
					var keep := mb.xf
					mb.xf = keep * Transform3D(Basis(right, Y, nrm), bp + nrm * 0.65 + Y * (base + 0.48))
					mb.box(Vector3.ZERO, Vector3(bw, 1.15, 1.3), bal_col, wall.darkened(0.5), true, 0.06)
					mb.xf = keep
					k += 2
					continue
				if f == 0 and si == 0 and k == door_col:
					mb.face(p + Y * 1.15 + nrm * 0.05, right, Y, 1.5, 2.3, Color("3a3f48"), Color("59626e"))
					var keep2 := mb.xf
					mb.xf = keep2 * Transform3D(Basis(right, Y, nrm), p + nrm * 0.6 + Y * 2.55)
					mb.box(Vector3.ZERO, Vector3(2.4, 0.16, 1.2), wall.lightened(0.3), Color(-1, 0, 0), true)
					mb.xf = keep2
					k += 1
					continue
				var st := rng.randi() % 3
				if si != 0 and rng.randf() < 0.25 + (1.0 - cx.lod) * (0.6 if si == 1 else 0.15):
					k += 1
					continue
				if cx.lod < 0.75 and st == 1:
					st = 0 if rng.randf() < 0.5 else 2
				_window(mb, p + Y * (base + 1.65), right, win_w, win_h, 0 if style == 2 else st, sh, frame, si == 0 and cx.lod >= 0.55)
				if style == 2 and si == 0:
					var pc: Color = [Color("2c6fb7"), Color("f0b323"), Color("d8433a"), Color("3f9a63")][(k + f) % 4]
					mb.face(p + Y * (base + 0.62) + nrm * 0.05, right, Y, win_w, 0.6, pc)
				elif rng.randf() < 0.13 * cx.lod:
					var keep3 := mb.xf
					mb.xf = keep3 * Transform3D(Basis(right, Y, nrm), p + nrm * 0.22 + Y * (base + 0.62) + right * 0.2)
					mb.box(Vector3.ZERO, Vector3(0.85, 0.55, 0.38), Color("dcdcd6"), Color(-1, 0, 0), true, 0.1)
					mb.xf = keep3
				k += 1

	# ---- shops on the ground floor
	if shop:
		var units := maxi(1, int(w / 6.5))
		var uw := w / float(units)
		for i in units:
			var ux := -hw + uw * (float(i) + 0.5)
			var ac: Color = AWNING[rng.randi() % AWNING.size()]
			mb.face(Vector3(ux, 1.35, hd + 0.05), X, Y, uw - 0.9, 2.5, Color("26303c"), Color("6b879c"))
			mb.face(Vector3(ux, 0.07, hd + 0.07), X, Y, uw - 0.9, 0.3, wall.darkened(0.3))
			var sign_col := ac if rng.randf() < 0.6 else Color("f4efe2")
			mb.face(Vector3(ux, 3.2, hd + 0.06), X, Y, uw - 0.5, 0.62, sign_col.darkened(0.08), sign_col)
			if rng.randf() < 0.75:
				var aw := uw - 0.5
				var a := Vector3(ux - aw * 0.5, 2.38, hd + 1.35)
				var b := Vector3(ux + aw * 0.5, 2.38, hd + 1.35)
				var c2 := Vector3(ux + aw * 0.5, 2.88, hd + 0.04)
				var d2 := Vector3(ux - aw * 0.5, 2.88, hd + 0.04)
				var an := Vector3(0, 1.3, 0.5).normalized()
				mb.quad(a, b, c2, d2, an, ac, ac.lightened(0.08))
				mb.quad(a, b, c2, d2, -an, ac.darkened(0.35), ac.darkened(0.3))
				mb.face(Vector3(ux, 2.26, hd + 1.35), X, Y, aw, 0.26, ac.darkened(0.12), ac.darkened(0.04))

	# ---- roof
	mb.face(Vector3(0, hgt, 0), X, -Z, w, d, ROOF.darkened(rng.randf_range(0.0, 0.08)))
	var ph := 0.65
	var pc2 := wall.lightened(0.1) if style != 1 else wall
	var py := hgt + ph * 0.5
	var pin := pc2.darkened(0.12)
	mb.face(Vector3(0, py, hd), X, Y, w, ph, pc2)
	mb.face(Vector3(0, py, -hd), -X, Y, w, ph, pc2)
	mb.face(Vector3(hw, py, 0), -Z, Y, d, ph, pc2)
	mb.face(Vector3(-hw, py, 0), Z, Y, d, ph, pc2)
	mb.face(Vector3(0, py, hd - 0.03), -X, Y, w, ph, pin)
	mb.face(Vector3(0, py, -hd + 0.03), X, Y, w, ph, pin)
	mb.face(Vector3(hw - 0.03, py, 0), Z, Y, d, ph, pin)
	mb.face(Vector3(-hw + 0.03, py, 0), -Z, Y, d, ph, pin)
	var sx := rng.randf_range(-hw * 0.4, hw * 0.4)
	mb.box(Vector3(sx, hgt + 1.25, -hd * 0.35), Vector3(3.2, 2.5, 3.4), wall.darkened(0.05))
	# solar water heaters, all facing "south" (+Z world)
	var south := Basis(Vector3.UP, -xf.basis.get_euler().y)
	var nh := clampi(int(float(floors - 1 + (rng.randi() % 2)) * maxf(cx.lod, 0.5)), 2, 5) if style != 2 else 2
	for i in nh:
		var px := lerpf(-hw + 1.6, hw - 1.6, (float(i) + 0.5) / float(nh)) + rng.randf_range(-0.4, 0.4)
		if absf(px - sx) < 2.6:
			px = sx + (2.8 if px >= sx else -2.8)
		px = clampf(px, -hw + 1.3, hw - 1.3)
		var pz := rng.randf_range(hd * 0.15, hd - 2.0)
		_solar(mb, xf * Transform3D(south, Vector3(px, hgt, pz)), cx.lod >= 0.6)
	mb.xf = xf
	for i in rng.randi_range(1, 3 if cx.lod > 0.6 else 1):
		var px2 := rng.randf_range(-hw + 1.2, hw - 1.2)
		mb.box(Vector3(px2, hgt + 0.4, rng.randf_range(-hd + 1.0, -hd * 0.1) + 3.0 * signf(px2 - sx) * 0.0), Vector3(1.0, 0.75, 0.5), Color("d6d6d0"), Color("bdbdb8"))

	# ---- front garden: hedge / stone wall with an entrance gap
	if not shop and setback > 1.2:
		var hz := hd + setback - 0.45
		var hc := HEDGE
		var ht := HEDGE_TOP
		var hh := rng.randf_range(0.8, 1.2)
		if style == 1:
			hc = wall.darkened(0.06)
			ht = wall.lightened(0.1)
			hh = 0.75
		elif rng.randf() < 0.2:
			hc = BOUG.darkened(0.15)
			ht = BOUG.lightened(0.1)
		var k2 := 1.0 + rng.randf_range(-0.08, 0.08)
		hc = Color(hc.r * k2, hc.g * k2, hc.b * k2)
		_hedge(mb, Vector3(-hw, 0, hz), Vector3(-1.4, 0, hz), hh, 0.6, hc, ht)
		_hedge(mb, Vector3(1.4, 0, hz), Vector3(hw, 0, hz), hh, 0.6, hc, ht)

static func _solar(mb: SceneryMB, xf: Transform3D, full: bool) -> void:
	mb.xf = xf
	var tilt := Basis(Vector3.RIGHT, deg_to_rad(38.0))
	var up := tilt * Vector3.UP
	var fw := tilt * Vector3.FORWARD
	var pc := Vector3(0, 0.62, 0.35)
	mb.face(pc, Vector3.RIGHT, fw, 1.15, 1.9, Color("16233d"), Color("24375a"))
	mb.face(pc - up * 0.02, Vector3.RIGHT, -fw, 1.15, 1.9, Color("7d8289"))
	mb.cyl(Vector3(-0.62, 1.3, -0.5), Vector3(0.62, 1.3, -0.5), 0.3, 0.3, 5 if full else 4, Color("f4f4f1"), Color("f4f4f1"), true)
	mb.face(Vector3(0, 0.5, -0.5), Vector3.RIGHT, Vector3.UP, 0.95, 1.0, Color("9a9da2"))
	mb.face(Vector3(0, 0.5, -0.5), Vector3.LEFT, Vector3.UP, 0.95, 1.0, Color("9a9da2"))


# =============================================================================== park / school

static func _bench(mb: SceneryMB, xf: Transform3D) -> void:
	## +Z = the way the sitter looks
	mb.xf = xf
	var wood := Color("9a6a3c")
	mb.box(Vector3(0, 0.45, 0), Vector3(1.7, 0.08, 0.5), wood, wood.lightened(0.12), true)
	mb.box(Vector3(0, 0.78, -0.24), Vector3(1.7, 0.42, 0.07), wood.darkened(0.06))
	mb.box(Vector3(-0.7, 0.22, 0), Vector3(0.08, 0.44, 0.45), METAL)
	mb.box(Vector3(0.7, 0.22, 0), Vector3(0.08, 0.44, 0.45), METAL)

static func _bin(mb: SceneryMB, xf: Transform3D, col: Color) -> void:
	mb.xf = xf
	mb.cyl(Vector3(0, 0.12, 0), Vector3(0, 0.95, 0), 0.24, 0.29, 6, col.darkened(0.15), col, false)
	mb.cyl(Vector3(0, 0.95, 0), Vector3(0, 1.0, 0), 0.31, 0.2, 6, Color("33373d"), Color("33373d"), false)
	mb.cyl(Vector3(0, 0, 0), Vector3(0, 0.12, 0), 0.05, 0.05, 4, METAL)

static func _park(cx: Ctx, r: Rect2) -> void:
	var rng := cx.rng
	var mb := cx.mb_at(r.get_center().x)
	var cc := r.get_center()
	_ground(mb, r, LOT_Y, GRASS)
	_ground(mb, r.grow(-3.0), LOT_Y + 0.02, GRASS.lerp(Color("95b663"), 0.6))
	# paths
	var sand := Color("dccba4")
	mb.face(Vector3(cc.x, LOT_Y + 0.04, cc.y), Vector3.RIGHT, Vector3.FORWARD, r.size.x, 2.2, sand)
	mb.face(Vector3(cc.x, LOT_Y + 0.045, cc.y), Vector3.RIGHT, Vector3.FORWARD, 2.2, r.size.y, sand)
	# perimeter hedge with gaps at the path ends
	var e := 0.5
	for sgn: float in [-1.0, 1.0]:
		var z := cc.y + sgn * (r.size.y * 0.5 - e)
		_hedge(mb, Vector3(r.position.x + e, LOT_Y, z), Vector3(cc.x - 1.6, LOT_Y, z), 0.6, 0.6, HEDGE, HEDGE_TOP)
		_hedge(mb, Vector3(cc.x + 1.6, LOT_Y, z), Vector3(r.end.x - e, LOT_Y, z), 0.6, 0.6, HEDGE, HEDGE_TOP)
		var x := cc.x + sgn * (r.size.x * 0.5 - e)
		_hedge(mb, Vector3(x, LOT_Y, r.position.y + e), Vector3(x, LOT_Y, cc.y - 1.6), 0.6, 0.6, HEDGE, HEDGE_TOP)
		_hedge(mb, Vector3(x, LOT_Y, cc.y + 1.6), Vector3(x, LOT_Y, r.end.y - e), 0.6, 0.6, HEDGE, HEDGE_TOP)
	# playground in one quadrant
	var qx := (1.0 if rng.randf() < 0.5 else -1.0)
	var qz := (1.0 if rng.randf() < 0.5 else -1.0)
	var pg := Vector3(cc.x + qx * minf(r.size.x * 0.25, 12.0), LOT_Y, cc.y + qz * minf(r.size.y * 0.25, 12.0))
	var ps := minf(minf(r.size.x, r.size.y) * 0.5 - 4.0, 11.0)
	if ps >= 6.0:
		mb.xf = Transform3D(Basis.IDENTITY, pg)
		mb.face(Vector3(0, 0.06, 0), Vector3.RIGHT, Vector3.FORWARD, ps, ps, Color("c9714b"), Color("d3805a"))
		# swing
		var red := Color("d8433a")
		var sxp := -ps * 0.22
		for s2: float in [-1.4, 1.4]:
			mb.cyl(Vector3(sxp + s2, 0, -0.9), Vector3(sxp + s2, 2.3, 0), 0.06, 0.06, 4, red)
			mb.cyl(Vector3(sxp + s2, 0, 0.9), Vector3(sxp + s2, 2.3, 0), 0.06, 0.06, 4, red)
		mb.cyl(Vector3(sxp - 1.5, 2.3, 0), Vector3(sxp + 1.5, 2.3, 0), 0.06, 0.06, 4, red)
		for s3: float in [-0.6, 0.6]:
			mb.box(Vector3(sxp + s3, 0.55, 0), Vector3(0.5, 0.06, 0.25), Color("2b2f36"), Color(-1, 0, 0), true)
			mb.box(Vector3(sxp + s3 - 0.22, 1.42, 0), Vector3(0.025, 1.75, 0.025), METAL)
			mb.box(Vector3(sxp + s3 + 0.22, 1.42, 0), Vector3(0.025, 1.75, 0.025), METAL)
		# slide tower
		var tx := ps * 0.22
		var yel := Color("f0b323")
		for lx: float in [-0.55, 0.55]:
			for lz: float in [-0.55, 0.55]:
				mb.box(Vector3(tx + lx, 1.4, lz), Vector3(0.1, 2.8, 0.1), Color("2c6fb7"))
		mb.box(Vector3(tx, 1.35, 0), Vector3(1.3, 0.12, 1.3), yel, yel, true)
		mb.cyl(Vector3(tx, 2.8, 0), Vector3(tx, 3.6, 0), 1.05, 0.0, 4, red)
		mb.box_rot(Vector3(tx, 0.72, 1.75), Basis(Vector3.RIGHT, deg_to_rad(33.0)), Vector3(0.7, 0.08, 2.6), yel.lightened(0.1), yel, true)
	# benches along the paths
	for i in 4:
		var along := rng.randf_range(4.0, maxf(5.0, r.size.x * 0.5 - 4.0)) * (1.0 if i % 2 == 0 else -1.0)
		var side := 1.0 if i < 2 else -1.0
		var bp := Vector3(cc.x + along, LOT_Y, cc.y + side * 1.7)
		if r.grow(-2.0).has_point(Vector2(bp.x, bp.z)):
			_bench(mb, Transform3D(Basis(Vector3.UP, PI if side > 0.0 else 0.0), bp))
	# trees
	var n := clampi(int(r.get_area() / 110.0), 3, 40)
	for i in n:
		var p := Vector3(rng.randf_range(r.position.x + 3.0, r.end.x - 3.0), LOT_Y, rng.randf_range(r.position.y + 3.0, r.end.y - 3.0))
		if absf(p.x - cc.x) < 2.6 or absf(p.z - cc.y) < 2.6:
			continue
		if absf(p.x - pg.x) < ps * 0.5 + 1.5 and absf(p.z - pg.z) < ps * 0.5 + 1.5:
			continue
		var t := rng.randf()
		cx.add_tree("ficus" if t < 0.6 else ("palm" if t < 0.82 else "cypress"), p, rng.randf_range(0.9, 1.35))

static func _school(cx: Ctx, r: Rect2, toward: Vector2) -> void:
	var rng := cx.rng
	var mb := cx.mb_at(r.get_center().x)
	var cc := r.get_center()
	_ground(mb, r, LOT_Y, Color("c9c2b2"))
	# the yard and the facade face the street that carries the school zone
	var dv := toward - r.get_center()
	var face_x := absf(dv.x) / maxf(r.size.x, 1.0) > absf(dv.y) / maxf(r.size.y, 1.0)
	var l := r.size.y if face_x else r.size.x
	var m := r.size.x if face_x else r.size.y
	var bw := minf(l - 10.0, 52.0)
	var bd := minf(m * 0.32, 13.0)
	var yaw := 0.0
	if face_x:
		yaw = PI * 0.5 if dv.x >= 0.0 else -PI * 0.5
	elif dv.y < 0.0:
		yaw = PI
	var fwd := Basis(Vector3.UP, yaw) * Vector3.BACK
	var right := Basis(Vector3.UP, yaw) * Vector3.RIGHT
	var ctr := Vector3(cc.x, LOT_Y, cc.y) - fwd * (m * 0.5 - 3.0 - bd * 0.5)
	_building(cx, mb, Transform3D(Basis(Vector3.UP, yaw), ctr), bw, bd, 3, 2, false, 0.0)
	# sports court
	var court := Transform3D(Basis(Vector3.UP, yaw), Vector3(cc.x, LOT_Y, cc.y) + fwd * (m * 0.14))
	mb.xf = court
	var cl := minf(bw * 0.55, 26.0)
	var cd := minf(m * 0.3, 14.0)
	mb.face(Vector3(0, 0.03, 0), Vector3.RIGHT, Vector3.FORWARD, cl, cd, Color("4f8f78"))
	mb.face(Vector3(0, 0.05, 0), Vector3.RIGHT, Vector3.FORWARD, 0.12, cd, Color("f2f2ee"))
	for s: float in [-1.0, 1.0]:
		mb.face(Vector3(s * (cl * 0.5 - 0.1), 0.05, 0), Vector3.RIGHT, Vector3.FORWARD, 0.12, cd, Color("f2f2ee"))
		mb.box(Vector3(s * (cl * 0.5 + 0.3), 1.5, 0), Vector3(0.12, 3.0, 0.12), METAL)
		mb.box(Vector3(s * (cl * 0.5 - 0.1), 3.1, 0), Vector3(0.08, 1.0, 1.6), Color("f4f4f0"), Color(-1, 0, 0), true)
	# perimeter fence: low wall + green rail + posts (gate gap in front)
	var e := 0.4
	var wall_c := Color("e9e2d2")
	var rail := Color("2f7a55")
	var corners := [Vector3(r.position.x + e, LOT_Y, r.position.y + e), Vector3(r.end.x - e, LOT_Y, r.position.y + e),
		Vector3(r.end.x - e, LOT_Y, r.end.y - e), Vector3(r.position.x + e, LOT_Y, r.end.y - e)]
	mb.xf = Transform3D.IDENTITY
	for i in 4:
		var a: Vector3 = corners[i]
		var b: Vector3 = corners[(i + 1) % 4]
		_hedge(mb, a, b, 0.6, 0.25, wall_c.darkened(0.08), wall_c)
		_hedge(mb, a + Vector3.UP * 1.55, b + Vector3.UP * 1.55, 0.07, 0.07, rail, rail)
		_hedge(mb, a + Vector3.UP * 1.05, b + Vector3.UP * 1.05, 0.05, 0.05, rail, rail)
		var seg := (b - a).length()
		var np := maxi(1, int(seg / 5.0))
		for j in np:
			var pp := a.lerp(b, float(j) / float(np))
			mb.box(pp + Vector3.UP * 1.1, Vector3(0.09, 1.0, 0.09), rail)
	# flag pole with flag
	var fp := Vector3(cc.x, LOT_Y, cc.y) + fwd * (m * 0.5 - 2.5) + right * (bw * 0.3)
	mb.xf = Transform3D(Basis(Vector3.UP, yaw), fp)
	mb.cyl(Vector3.ZERO, Vector3(0, 7.5, 0), 0.06, 0.04, 5, Color("d9dadc"))
	var white := Color("f7f7f4")
	var blue := Color("1f4fb0")
	for sgn: float in [1.0, -1.0]:
		var nz := Vector3(0, 0, sgn)
		var rt := Vector3.RIGHT if sgn > 0.0 else Vector3.LEFT
		var o := Vector3(0.95, 6.7, 0.0)
		mb.face(o + nz * 0.01, rt, Vector3.UP, 1.8, 1.3, white)
		mb.face(o + Vector3(0, 0.45, 0) + nz * 0.02, rt, Vector3.UP, 1.8, 0.16, blue)
		mb.face(o + Vector3(0, -0.45, 0) + nz * 0.02, rt, Vector3.UP, 1.8, 0.16, blue)
		mb.tri(o + Vector3(-0.22, -0.12, 0) + nz * 0.02, o + Vector3(0.22, -0.12, 0) + nz * 0.02, o + Vector3(0, 0.26, 0) + nz * 0.02, nz, blue)
	# a few trees in the yard
	for i in 6:
		var tp := Vector3(cc.x, LOT_Y, cc.y) + fwd * (m * 0.5 - 3.0) + right * lerpf(-l * 0.5 + 4.0, l * 0.5 - 4.0, float(i) / 5.0)
		if absf((tp - fp).dot(right)) > 2.0:
			cx.add_tree("ficus" if i % 3 != 0 else "cypress", tp, rng.randf_range(0.9, 1.15))


# =============================================================================== street furniture

static func _in_bay(map: RoadMap, p: Vector3, grow: float) -> bool:
	for b in map.bays:
		var d := (p - b.center).rotated(Vector3.UP, -b.yaw)
		if absf(d.x) <= b.size.x * 0.5 + grow and absf(d.z) <= b.size.y * 0.5 + grow:
			return true
	return false

static func _in_block(map: RoadMap, p: Vector3, grow: float) -> bool:
	var q := Vector2(p.x, p.z)
	for b in map.blocks:
		if b.grow(grow).has_point(q):
			return true
	return false

## True if `p` is a safe sidewalk spot: off every lane, off bays, away from junction mouths and sign poles.
static func _clear(cx: Ctx, p: Vector3, margin: float, spacing: float) -> bool:
	var map := cx.map
	var pr := map.project(p, Vector3.ZERO, 6.0)
	if not pr.is_empty():
		var lw: float = map.lanes[pr["lane"] as int].width
		if (pr["dist"] as float) < lw * 0.5 + margin:
			return false
	if _in_bay(map, p, 0.5):
		return false
	for j in map.junctions:
		if Vector2(p.x - j.center.x, p.z - j.center.z).length() < j.radius + 1.0:
			return false
	for s in map.signs:
		if Vector2(p.x - s.pos.x, p.z - s.pos.z).length() < 1.3:
			return false
	for lt in map.lights:
		if Vector2(p.x - lt.pos.x, p.z - lt.pos.z).length() < 1.3:
			return false
	var q := Vector2(p.x, p.z)
	for o in cx.placed:
		if o.distance_to(q) < spacing:
			return false
	return true

static func _street_props(cx: Ctx) -> void:
	var map := cx.map
	var rng := cx.rng
	var lamp_i := 0
	for l in map.lanes:
		if l.kind != &"drive" or l.points.size() < 2 or l.length < 14.0:
			continue
		var sides: Array[float] = []
		if l.right < 0:
			sides.append(1.0)
		if l.left < 0 and not l.oncoming_left:
			sides.append(-1.0)
		for sg in sides:
			var street_tree := "ficus"
			var tr := rng.randf()
			if tr > 0.82:
				street_tree = "palm"
			elif tr > 0.7:
				street_tree = "cypress"
			var bus_s := rng.randf_range(30.0, maxf(31.0, l.length - 25.0)) if (l.length > 70.0 and sg > 0.0 and rng.randf() < 0.45) else -1.0
			var slot := 0
			var s := 7.0 + rng.randf_range(0.0, 3.0)
			while s < l.length - 6.0:
				var lp := map.lane_pos(l.id, s)
				var dir := map.lane_dir(l.id, s)
				var rv := dir.cross(Vector3.UP) * sg
				var in_cw := not map.zones_at(lp, &"crosswalk").is_empty()
				# find the kerb-side strip: just past the lane edge, pushed beyond any parking bay
				var off := l.width * 0.5 + 0.9
				var p := lp + rv * off
				var guard := 0
				while _in_bay(map, p, 0.75) and guard < 16:
					off += 0.5
					p = lp + rv * off
					guard += 1
				p.y = SIDE_Y
				var ok := not in_cw and guard < 16 and not _in_block(map, p, -0.2)
				if bus_s > 0.0 and s >= bus_s:
					bus_s = -1.0
					var bp := lp + rv * (off + 1.25)
					bp.y = SIDE_Y
					if ok and _clear(cx, bp, 2.0, 4.0) and not _in_block(map, bp, 0.3) and _clear(cx, p, 0.6, 0.5):
						_bus_stop(cx.props, Transform3D(Basis.looking_at(rv, Vector3.UP), bp))
						cx.placed.append(Vector2(bp.x, bp.z))
						cx.placed.append(Vector2(bp.x + dir.x * 2.5, bp.z + dir.z * 2.5))
						cx.placed.append(Vector2(bp.x - dir.x * 2.5, bp.z - dir.z * 2.5))
				elif ok:
					var kind := slot % 6
					if kind == 0:
						if _clear(cx, p, 0.55, 3.0):
							cx.lamps.append([Transform3D(Basis.looking_at(rv, Vector3.UP), p), Color.WHITE])
							cx.placed.append(Vector2(p.x, p.z))
							lamp_i += 1
					elif kind == 2 or kind == 4:
						if _clear(cx, p, 0.75, 4.5):
							cx.add_tree(street_tree, p, rng.randf_range(0.85, 1.1))
							cx.placed.append(Vector2(p.x, p.z))
					elif rng.randf() < 0.3:
						var bp2 := lp + rv * (off + 1.0)
						bp2.y = SIDE_Y
						if _clear(cx, bp2, 1.2, 2.5) and not _in_block(map, bp2, 0.2):
							if rng.randf() < 0.55:
								_bench(cx.props, Transform3D(Basis.looking_at(rv, Vector3.UP), bp2))
							else:
								_bin(cx.props, Transform3D(Basis.IDENTITY, bp2), Color("2f7a55") if rng.randf() < 0.7 else Color("e07b1f"))
							cx.placed.append(Vector2(bp2.x, bp2.z))
				slot += 1
				s += 7.0

static func _bus_stop(mb: SceneryMB, xf: Transform3D) -> void:
	## +Z faces the road. Green steel shelter, pale glass back, bench, yellow stop flag.
	mb.xf = xf
	var g := BUS_GREEN
	for px: float in [-1.7, 1.7]:
		mb.box(Vector3(px, 1.2, -0.55), Vector3(0.1, 2.4, 0.1), g)
	mb.box(Vector3(0, 2.46, 0.05), Vector3(3.9, 0.12, 1.6), g.lightened(0.08), g.lightened(0.15), true)
	mb.box(Vector3(0, 2.36, 0.83), Vector3(3.9, 0.2, 0.05), g)
	mb.face(Vector3(0, 1.35, -0.55), Vector3.RIGHT, Vector3.UP, 3.3, 1.7, Color("a9c9cf"), Color("cfe3e6"))
	mb.face(Vector3(0, 1.35, -0.56), Vector3.LEFT, Vector3.UP, 3.3, 1.7, Color("a9c9cf"), Color("cfe3e6"))
	mb.face(Vector3(-1.72, 1.35, -0.05), Vector3.BACK, Vector3.UP, 0.9, 1.7, Color("e9e4d6"))
	mb.face(Vector3(-1.71, 1.35, -0.05), Vector3.FORWARD, Vector3.UP, 0.9, 1.7, Color("d8433a"), Color("f0b323"))
	mb.box(Vector3(0, 0.48, -0.3), Vector3(2.4, 0.07, 0.4), g.darkened(0.1), g, true)
	mb.box(Vector3(-1.0, 0.24, -0.3), Vector3(0.07, 0.48, 0.3), METAL)
	mb.box(Vector3(1.0, 0.24, -0.3), Vector3(0.07, 0.48, 0.3), METAL)
	# stop flag
	mb.cyl(Vector3(2.4, 0, 0.5), Vector3(2.4, 2.8, 0.5), 0.04, 0.04, 4, METAL)
	mb.box(Vector3(2.4, 2.55, 0.5), Vector3(0.06, 0.6, 0.6), Color("ffce1f"), Color(-1, 0, 0), true)
	mb.box(Vector3(2.4, 2.55, 0.5), Vector3(0.07, 0.24, 0.38), Color("16224a"), Color(-1, 0, 0), true)

static func _solid(cx: Ctx, pos: Vector3, yaw: float, he: Vector2, nm: String) -> Node3D:
	var nd := Node3D.new()
	nd.name = nm
	nd.position = pos
	nd.rotation.y = yaw
	nd.add_to_group("solid")
	nd.set_meta("half_extents", he)
	cx.solids.add_child(nd)
	return nd

static func _crosswalk_bollards(cx: Ctx) -> void:
	var n := 0
	for z in cx.map.zones:
		if z.type != &"crosswalk" or z.radius > 0.0:
			continue
		for sx: float in [-1.0, 1.0]:
			for sz: float in [-1.0, 1.0]:
				var loc := Vector3(sx * (z.size.x * 0.5 + 0.55), 0, sz * (z.size.y * 0.5 + 0.35))
				var p := z.center + loc.rotated(Vector3.UP, z.yaw)
				p.y = SIDE_Y
				if not _clear(cx, p, 0.4, 0.8):
					continue
				cx.props.xf = Transform3D(Basis.IDENTITY, p)
				cx.props.cyl(Vector3.ZERO, Vector3(0, 0.62, 0), 0.085, 0.08, 4, Color("3d4148"), Color("4b5059"))
				cx.props.cyl(Vector3(0, 0.62, 0), Vector3(0, 0.74, 0), 0.085, 0.085, 4, Color("f2f2ee"))
				cx.props.cyl(Vector3(0, 0.74, 0), Vector3(0, 0.88, 0), 0.08, 0.0, 4, Color("4b5059"))
				cx.placed.append(Vector2(p.x, p.z))
				_solid(cx, p, 0.0, Vector2(0.12, 0.12), "Bollard%d" % n)
				n += 1


# =============================================================================== parking

static func _cone(mb: SceneryMB, p: Vector3) -> void:
	mb.xf = Transform3D(Basis.IDENTITY, p)
	var o := Color("f26a1b")
	mb.box(Vector3(0, 0.02, 0), Vector3(0.36, 0.04, 0.36), Color("2a2c31"))
	mb.cyl(Vector3(0, 0.04, 0), Vector3(0, 0.26, 0), 0.14, 0.095, 7, o)
	mb.cyl(Vector3(0, 0.26, 0), Vector3(0, 0.4, 0), 0.095, 0.067, 7, Color("f6f6f2"))
	mb.cyl(Vector3(0, 0.4, 0), Vector3(0, 0.62, 0), 0.067, 0.022, 7, o, o, true)

static func _box_car(mb: SceneryMB, xf: Transform3D, col: Color) -> void:
	mb.xf = xf
	mb.box(Vector3(0, 0.62, 0), Vector3(1.74, 0.62, 4.2), col, col, true, 0.12)
	mb.box(Vector3(0, 1.17, 0.25), Vector3(1.55, 0.5, 2.2), Color("27323f"), col)
	mb.face(Vector3(0, 0.6, -2.11), Vector3.LEFT, Vector3.UP, 0.5, 0.12, Color("ffce1f"))
	mb.face(Vector3(0, 0.6, 2.11), Vector3.RIGHT, Vector3.UP, 0.5, 0.12, Color("ffce1f"))
	for wx: float in [-0.8, 0.8]:
		for wz: float in [-1.35, 1.35]:
			mb.box(Vector3(wx, 0.32, wz), Vector3(0.24, 0.64, 0.64), Color("1c1d21"))

static func _parking(cx: Ctx, root: Node3D) -> void:
	var map := cx.map
	var rng := cx.rng
	var vk: GDScript = null
	if ResourceLoader.exists(VEHICLE_KIT):
		vk = load(VEHICLE_KIT) as GDScript
		if vk != null and not vk.can_instantiate():
			vk = null
	var cars := Node3D.new()
	cars.name = "ParkedCars"
	root.add_child(cars)
	var hl := SceneryMB.new()
	for b in map.bays:
		var basis := Basis(Vector3.UP, b.yaw)
		if b.target:
			var fwd := basis * Vector3.FORWARD
			var rgt := basis * Vector3.RIGHT
			var hx := b.size.x * 0.5
			var hz := b.size.y * 0.5
			for sgn: float in [-1.0, 1.0]:
				# cones on the two corners away from the kerb-side ambiguity: both ends, centre line of the bay edge
				var cp := b.center + fwd * (sgn * (hz - 0.25)) + rgt * (hx - 0.3)
				cp.y = 0.0
				var pr := map.project(cp, Vector3.ZERO, 6.0)
				if not pr.is_empty() and (pr["dist"] as float) < map.lanes[pr["lane"] as int].width * 0.5 + 0.1:
					cp = b.center + fwd * (sgn * (hz - 0.25)) - rgt * (hx - 0.3)
					cp.y = 0.0
				_cone(cx.props, cp)
				_solid(cx, cp, 0.0, Vector2(0.2, 0.2), "Cone")
			# ground highlight: soft fill + brighter frame
			hl.xf = Transform3D(basis, b.center + Vector3(0, 0.025, 0))
			var fill := Color(1.0, 0.72, 0.15, 0.2)
			var edge := Color(1.0, 0.72, 0.15, 0.75)
			hl.face(Vector3.ZERO, Vector3.RIGHT, Vector3.FORWARD, b.size.x - 0.3, b.size.y - 0.3, fill)
			var t := 0.14
			hl.face(Vector3(0, 0.004, -hz + 0.15), Vector3.RIGHT, Vector3.FORWARD, b.size.x - 0.3, t, edge)
			hl.face(Vector3(0, 0.004, hz - 0.15), Vector3.RIGHT, Vector3.FORWARD, b.size.x - 0.3, t, edge)
			hl.face(Vector3(-hx + 0.15, 0.004, 0), Vector3.RIGHT, Vector3.FORWARD, t, b.size.y - 0.3, edge)
			hl.face(Vector3(hx - 0.15, 0.004, 0), Vector3.RIGHT, Vector3.FORWARD, t, b.size.y - 0.3, edge)
			continue
		if not b.occupied:
			continue
		var col: Color = CAR_COLORS[rng.randi() % CAR_COLORS.size()]
		var yaw := b.yaw
		if b.kind == &"perpendicular" and rng.randf() < 0.5:
			yaw += PI
		var jitter := Vector3(rng.randf_range(-0.08, 0.08), 0, rng.randf_range(-0.25, 0.25)).rotated(Vector3.UP, b.yaw)
		var pos := Vector3(b.center.x, 0.0, b.center.z) + jitter
		var he := Vector2(0.9, 2.1)
		var made: Node3D = null
		if vk != null:
			var kr := rng.randf()
			var kind: StringName = &"car"
			if kr < 0.35:
				kind = &"hatch"
			elif kr < 0.45 and b.size.y >= 5.6 and b.size.x >= 2.3:
				kind = &"van"
			var sz: Variant = vk.call("size", kind)
			if sz is Vector2 and ((sz as Vector2).x * 2.0 > b.size.x or (sz as Vector2).y * 2.0 > b.size.y):
				kind = &"hatch"
				sz = vk.call("size", kind)
			var res: Variant = vk.call("make", kind, col)
			if res is Node3D:
				made = res as Node3D
				if sz is Vector2:
					he = sz as Vector2
		if made == null:
			made = Node3D.new()
			_box_car(cx.props, Transform3D(Basis(Vector3.UP, yaw), pos), col)
		else:
			_limit_range(made, 85.0)
		made.name = "Parked%d" % b.id
		made.position = pos
		made.rotation.y = yaw
		made.add_to_group("solid")
		made.set_meta("half_extents", he)
		cars.add_child(made)
	if not hl.is_empty():
		var mi := MeshInstance3D.new()
		mi.name = "TargetHighlight"
		mi.mesh = hl.commit()
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)

static func _limit_range(nd: Node, dist: float) -> void:
	if nd is GeometryInstance3D:
		(nd as GeometryInstance3D).visibility_range_end = dist
	for ch in nd.get_children():
		_limit_range(ch, dist)


# =============================================================================== instanced meshes

static func _ficus_mesh() -> ArrayMesh:
	var mb := SceneryMB.new()
	var bark := Color("7a6450")
	mb.cyl(Vector3.ZERO, Vector3(0, 2.7, 0), 0.2, 0.15, 4, bark.darkened(0.15), bark)
	var lo := Color("386b33")
	var hi := Color("6fa44a")
	mb.blob(Vector3(0, 4.1, 0), Vector3(2.3, 1.75, 2.3), 7, 4, lo, hi)
	mb.blob(Vector3(0.9, 4.9, 0.4), Vector3(1.5, 1.15, 1.5), 5, 3, lo.lightened(0.05), hi.lightened(0.06))
	return mb.commit()

static func _cypress_mesh() -> ArrayMesh:
	var mb := SceneryMB.new()
	mb.cyl(Vector3.ZERO, Vector3(0, 1.0, 0), 0.14, 0.12, 5, Color("6b5847"))
	var lo := Color("27502f")
	var hi := Color("4a7d44")
	mb.cyl(Vector3(0, 0.7, 0), Vector3(0, 2.6, 0), 0.45, 0.85, 6, lo, lo.lerp(hi, 0.4))
	mb.cyl(Vector3(0, 2.6, 0), Vector3(0, 5.6, 0), 0.85, 0.55, 6, lo.lerp(hi, 0.4), hi)
	mb.cyl(Vector3(0, 5.6, 0), Vector3(0, 8.2, 0), 0.55, 0.0, 6, hi)
	return mb.commit()

static func _palm_mesh() -> ArrayMesh:
	var mb := SceneryMB.new()
	var bark := Color("8c7356")
	mb.cyl(Vector3.ZERO, Vector3(0.15, 3.2, 0), 0.24, 0.19, 6, bark.darkened(0.12), bark)
	mb.cyl(Vector3(0.15, 3.2, 0), Vector3(0.25, 6.6, 0), 0.19, 0.16, 6, bark, bark.lightened(0.06))
	var top := Vector3(0.25, 6.6, 0)
	mb.blob(top + Vector3(0, 0.1, 0), Vector3(0.42, 0.4, 0.42), 5, 2, Color("7a6a3c"), Color("9a8a4c"))
	var lo := Color("3f7a36")
	var hi := Color("78ac4c")
	var nf := 9
	for i in nf:
		var a := TAU * float(i) / float(nf) + 0.2 * float(i % 2)
		var d := Vector3(cos(a), 0, sin(a))
		var sd := d.cross(Vector3.UP)
		var lift := 0.9 if i % 2 == 0 else 0.45
		var p0 := top
		var p1 := top + d * 1.5 + Vector3.UP * lift
		var p2 := top + d * 2.9 + Vector3.UP * (lift - 0.9)
		var p3 := top + d * 3.6 + Vector3.UP * (lift - 2.1)
		var w0 := 0.1
		var w1 := 0.55
		var w2 := 0.42
		mb.quad(p0 - sd * w0, p0 + sd * w0, p1 + sd * w1, p1 - sd * w1, Vector3.UP, lo, hi)
		mb.quad(p1 - sd * w1, p1 + sd * w1, p2 + sd * w2, p2 - sd * w2, (Vector3.UP + d * 0.6).normalized(), hi, hi.darkened(0.06))
		mb.tri(p2 - sd * w2, p2 + sd * w2, p3, (Vector3.UP + d).normalized(), lo.lightened(0.05))
	return mb.commit()

static func _lamp_mesh() -> ArrayMesh:
	## +Z points to the road
	var mb := SceneryMB.new()
	var steel := Color("6b7178")
	mb.cyl(Vector3.ZERO, Vector3(0, 0.9, 0), 0.11, 0.09, 6, steel.darkened(0.2), steel)
	mb.cyl(Vector3(0, 0.9, 0), Vector3(0, 7.2, 0), 0.075, 0.055, 5, steel, steel.lightened(0.1))
	mb.cyl(Vector3(0, 7.2, 0), Vector3(0, 7.55, 1.7), 0.05, 0.045, 4, steel.lightened(0.1))
	mb.box(Vector3(0, 7.55, 2.0), Vector3(0.34, 0.13, 0.85), Color("4f545b"), Color("5d636b"), false)
	mb.face(Vector3(0, 7.48, 2.0), Vector3.RIGHT, Vector3.BACK, 0.26, 0.7, Color("fff3c4"))
	return mb.commit()
