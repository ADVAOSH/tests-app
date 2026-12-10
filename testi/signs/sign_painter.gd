class_name SignPainter
extends RefCounted
## Procedural painter for Israeli road signs. Software scanline rasteriser working at 4x
## supersampling (native Image.fill_rect spans, then box-filtered down). No binary assets.
## Coordinates used by the draw helpers: unit square [-1, 1], +x right, +y DOWN.

const CELL := 192          ## final pixels per sign
const SS := 4              ## supersampling factor (power of two)
const R := 0.94            ## outer extent of every sign inside its cell

const RED := Color("d81f2b")
const BLUE := Color("1558ad")
const YELLOW := Color("ffc61a")
const BLACK := Color("15161a")
const WHITE := Color("ffffff")

var _img: Image
var _n := CELL * SS
var _font := RID()
var _glyphs := {}

func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and _font.is_valid():
		TextServerManager.get_primary_interface().free_rid(_font)

## Returns a CELL x CELL RGBA8 image of the sign (transparent outside the plate).
func paint(type: StringName) -> Image:
	_img = Image.create(_n, _n, false, Image.FORMAT_RGBA8)
	_draw(type)
	var f := SS
	while f > 1:
		_img.shrink_x2()
		f >>= 1
	return _img

# ------------------------------------------------------------------ raster core

func _begin(edge: Color) -> void:
	_img.fill(Color(edge.r, edge.g, edge.b, 0.0))

func _px(v: Vector2) -> Vector2:
	return (v * 0.5 + Vector2(0.5, 0.5)) * float(_n)

func _fill_px(contours: Array, col: Color) -> void:
	var ymin := INF
	var ymax := -INF
	for c: PackedVector2Array in contours:
		for p in c:
			ymin = minf(ymin, p.y)
			ymax = maxf(ymax, p.y)
	var r0 := clampi(ceili(ymin - 0.5), 0, _n - 1)
	var r1 := clampi(ceili(ymax - 0.5) - 1, 0, _n - 1)
	if r1 < r0:
		return
	var rows: Array[PackedVector2Array] = []
	rows.resize(r1 - r0 + 1)
	for c: PackedVector2Array in contours:
		var cnt := c.size()
		for i in cnt:
			var a := c[i]
			var b := c[(i + 1) % cnt]
			if a.y == b.y:
				continue
			var dir := 1.0 if b.y > a.y else -1.0
			var lo := minf(a.y, b.y)
			var hi := maxf(a.y, b.y)
			var i0 := maxi(ceili(lo - 0.5), r0)
			var i1 := mini(ceili(hi - 0.5) - 1, r1)
			var slope := (b.x - a.x) / (b.y - a.y)
			for y in range(i0, i1 + 1):
				rows[y - r0].append(Vector2(a.x + (float(y) + 0.5 - a.y) * slope, dir))
	for k in rows.size():
		var row := rows[k]
		if row.size() < 2:
			continue
		row.sort()
		var w := 0
		var xs := 0.0
		for cr in row:
			if w == 0:
				xs = cr.x
			w += int(cr.y)
			if w == 0:
				var xa := clampi(roundi(xs), 0, _n)
				var xb := clampi(roundi(cr.x), 0, _n)
				if xb > xa:
					_img.fill_rect(Rect2i(xa, r0 + k, xb - xa, 1), col)

func poly(pts: PackedVector2Array, col: Color) -> void:
	var c := PackedVector2Array()
	c.resize(pts.size())
	for i in pts.size():
		c[i] = _px(pts[i])
	_fill_px([c], col)

func ellipse(c: Vector2, rx: float, ry: float, col: Color) -> void:
	var pc := _px(c)
	var prx := rx * 0.5 * float(_n)
	var pry := ry * 0.5 * float(_n)
	var r0 := clampi(ceili(pc.y - pry - 0.5), 0, _n - 1)
	var r1 := clampi(ceili(pc.y + pry - 0.5) - 1, 0, _n - 1)
	for y in range(r0, r1 + 1):
		var t := (float(y) + 0.5 - pc.y) / pry
		var dx := prx * sqrt(maxf(1.0 - t * t, 0.0))
		var xa := clampi(roundi(pc.x - dx), 0, _n)
		var xb := clampi(roundi(pc.x + dx), 0, _n)
		if xb > xa:
			_img.fill_rect(Rect2i(xa, y, xb - xa, 1), col)

func disc(c: Vector2, r: float, col: Color) -> void:
	ellipse(c, r, r, col)

func rect(c: Vector2, half: Vector2, col: Color) -> void:
	poly(PackedVector2Array([c - half, c + Vector2(half.x, -half.y), c + half, c + Vector2(-half.x, half.y)]), col)

## Polygon with rounded (convex) corners.
func rounded(pts: PackedVector2Array, rad: float, steps := 8) -> PackedVector2Array:
	var out := PackedVector2Array()
	var cnt := pts.size()
	for i in cnt:
		var p := pts[i]
		var u := (pts[(i + cnt - 1) % cnt] - p).normalized()
		var v := (pts[(i + 1) % cnt] - p).normalized()
		var half := acos(clampf(u.dot(v), -1.0, 1.0)) * 0.5
		var t := rad / tan(half)
		var cen := p + (u + v).normalized() * (rad / sin(half))
		var p1 := p + u * t
		var p2 := p + v * t
		for k in steps + 1:
			var q := p1.lerp(p2, float(k) / float(steps))
			out.append(cen + (q - cen).normalized() * rad)
	return out

func rpoly(pts: PackedVector2Array, rad: float, col: Color) -> void:
	poly(rounded(pts, rad), col)

func rrect(c: Vector2, half: Vector2, rad: float, col: Color) -> void:
	rpoly(PackedVector2Array([c - half, c + Vector2(half.x, -half.y), c + half, c + Vector2(-half.x, half.y)]), rad, col)

func scaled(pts: PackedVector2Array, about: Vector2, k: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p in pts:
		out.append(about + (p - about) * k)
	return out

## Thick segment. Butt ends unless `caps`.
func seg(a: Vector2, b: Vector2, w: float, col: Color, caps := true) -> void:
	var d := (b - a).normalized()
	var nrm := Vector2(-d.y, d.x) * w * 0.5
	poly(PackedVector2Array([a + nrm, b + nrm, b - nrm, a - nrm]), col)
	if caps:
		disc(a, w * 0.5, col)
		disc(b, w * 0.5, col)

## Thick polyline with round joints; `caps` rounds the two ends as well.
func line(pts: PackedVector2Array, w: float, col: Color, caps := false) -> void:
	for i in pts.size() - 1:
		seg(pts[i], pts[i + 1], w, col, false)
		if i > 0 or caps:
			disc(pts[i], w * 0.5, col)
	if caps:
		disc(pts[pts.size() - 1], w * 0.5, col)

## Polyline shaft + triangular head starting at the last point.
func arrow(pts: PackedVector2Array, w: float, hl: float, hw: float, col: Color) -> void:
	line(pts, w, col)
	var e := pts[pts.size() - 1]
	var d := (e - pts[pts.size() - 2]).normalized()
	var nrm := Vector2(-d.y, d.x) * hw * 0.5
	var base := e - d * 0.01
	poly(PackedVector2Array([base + nrm, e + d * hl, base - nrm]), col)

func arc(c: Vector2, r: float, a0: float, a1: float, steps := 14) -> PackedVector2Array:
	var out := PackedVector2Array()
	for k in steps + 1:
		var a := deg_to_rad(lerpf(a0, a1, float(k) / float(steps)))
		out.append(c + Vector2(cos(a), -sin(a)) * r)   # angle measured counter-clockwise on screen
	return out

func mirror(pts: PackedVector2Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p in pts:
		out.append(Vector2(-p.x, p.y))
	return out

# ------------------------------------------------------------------ text (Rubik outlines, bold)

func _glyph(ch: int) -> Dictionary:
	if _glyphs.has(ch):
		return _glyphs[ch]
	var ts := TextServerManager.get_primary_interface()
	if not _font.is_valid():
		_font = ts.create_font()
		ts.font_set_data(_font, FileAccess.get_file_as_bytes("res://fonts/Rubik.ttf"))
		ts.font_set_variation_coordinates(_font, {ts.name_to_tag("wght"): 700})
	var gi := ts.font_get_glyph_index(_font, 200, ch, 0)
	var d := ts.font_get_glyph_contours(_font, 200, gi)
	var contours: Array[PackedVector2Array] = []
	var pts: PackedVector3Array = d.get("points", PackedVector3Array())
	var ends: PackedInt32Array = d.get("contours", PackedInt32Array())
	var start := 0
	for e in ends:
		contours.append(_flatten(pts, start, e))
		start = e + 1
	var g := {"c": contours, "adv": ts.font_get_glyph_advance(_font, 200, gi).x}
	_glyphs[ch] = g
	return g

func _flatten(pts: PackedVector3Array, s: int, e: int) -> PackedVector2Array:
	var out := PackedVector2Array()
	var cnt := e - s + 1
	if cnt < 2:
		return out
	var i0 := 0
	while i0 < cnt and pts[s + i0].z != 1.0:
		i0 += 1
	if i0 == cnt:
		i0 = 0
	var first := pts[s + i0]
	var last := Vector2(first.x, first.y)
	out.append(last)
	var has_ctrl := false
	var ctrl := Vector2.ZERO
	for k in range(1, cnt + 1):
		var p3 := pts[s + (i0 + k) % cnt]
		var p := Vector2(p3.x, p3.y)
		if p3.z != 0.0:
			if has_ctrl:
				_quad(out, last, ctrl, p)
				has_ctrl = false
			else:
				out.append(p)
			last = p
		else:
			if has_ctrl:
				var mid := (ctrl + p) * 0.5
				_quad(out, last, ctrl, mid)
				last = mid
			ctrl = p
			has_ctrl = true
	return out

func _quad(out: PackedVector2Array, a: Vector2, c: Vector2, b: Vector2) -> void:
	for k in range(1, 6):
		var t := float(k) / 5.0
		out.append(a.lerp(c, t).lerp(c.lerp(b, t), t))

## Text centred on `c`; `h` = cap height in unit coords.
func text(s: String, c: Vector2, h: float, col: Color, squeeze := 1.0) -> void:
	var k := h / 140.0
	var total := 0.0
	for i in s.length():
		total += float(_glyph(s.unicode_at(i)).adv)
	var x := c.x - total * k * squeeze * 0.5
	var base := c.y + h * 0.5
	for i in s.length():
		var g := _glyph(s.unicode_at(i))
		var cs: Array = []
		for gc: PackedVector2Array in g.c:
			var pc := PackedVector2Array()
			pc.resize(gc.size())
			for j in gc.size():
				pc[j] = _px(Vector2(x + gc[j].x * k * squeeze, base + gc[j].y * k))
			cs.append(pc)
		if not cs.is_empty():
			_fill_px(cs, col)
		x += float(g.adv) * k * squeeze

# ------------------------------------------------------------------ pictograms

## Walking figure, total height h, centred on c. dir = 1 walks right, -1 left.
func person(c: Vector2, h: float, col: Color, dir := 1.0) -> void:
	var f := func(x: float, y: float) -> Vector2: return c + Vector2(x * dir, y) * h
	disc(f.call(0.03, -0.405), 0.105 * h, col)
	line(PackedVector2Array([f.call(0.0, -0.22), f.call(-0.02, 0.04)]), 0.2 * h, col, true)
	line(PackedVector2Array([f.call(0.0, 0.03), f.call(0.15, 0.24), f.call(0.17, 0.47)]), 0.115 * h, col, true)
	line(PackedVector2Array([f.call(-0.03, 0.03), f.call(-0.1, 0.26), f.call(-0.26, 0.44)]), 0.115 * h, col, true)
	line(PackedVector2Array([f.call(0.02, -0.24), f.call(0.19, -0.1), f.call(0.3, -0.16)]), 0.085 * h, col, true)
	line(PackedVector2Array([f.call(-0.02, -0.24), f.call(-0.17, -0.08), f.call(-0.2, 0.06)]), 0.085 * h, col, true)

func _hand(col: Color) -> void:
	var k := 1.18
	var o := Vector2(0.0, -0.04)
	rrect(o + Vector2(0.03, 0.2) * k, Vector2(0.275, 0.24) * k, 0.1 * k, col)
	rrect(o + Vector2(0.03, 0.5) * k, Vector2(0.2, 0.15) * k, 0.04, col)
	var w := 0.128 * k
	seg(o + Vector2(-0.18, 0.1) * k, o + Vector2(-0.18, -0.4) * k, w, col)
	seg(o + Vector2(-0.04, 0.1) * k, o + Vector2(-0.04, -0.52) * k, w, col)
	seg(o + Vector2(0.1, 0.1) * k, o + Vector2(0.1, -0.47) * k, w, col)
	seg(o + Vector2(0.24, 0.1) * k, o + Vector2(0.24, -0.31) * k, w, col)
	seg(o + Vector2(-0.14, 0.34) * k, o + Vector2(-0.45, 0.03) * k, 0.14 * k, col)

# ------------------------------------------------------------------ sign bases

const _TRI_UP: Array[Vector2] = [Vector2(0, -0.9), Vector2(0.97, 0.78), Vector2(-0.97, 0.78)]

func _warning() -> void:
	_begin(RED)
	var t := PackedVector2Array(_TRI_UP)
	rpoly(t, 0.11, RED)
	rpoly(scaled(t, Vector2(0, 0.22), 0.69), 0.045, WHITE)

func _prohibit_base(inner: Color = WHITE) -> void:
	_begin(RED)
	disc(Vector2.ZERO, R, RED)
	disc(Vector2.ZERO, R * 0.77, inner)

func _slash(flip := false) -> void:
	var a := Vector2(-0.58, -0.58)
	var b := Vector2(0.58, 0.58)
	if flip:
		a.x = -a.x
		b.x = -b.x
	seg(a, b, 0.15, RED, false)

func _mandatory() -> void:
	_begin(WHITE)
	disc(Vector2.ZERO, R, WHITE)
	disc(Vector2.ZERO, R * 0.955, BLUE)

func _blue_square(half := Vector2(R, R)) -> void:
	_begin(WHITE)
	rrect(Vector2.ZERO, half, 0.13, WHITE)
	rrect(Vector2.ZERO, half - Vector2(0.045, 0.045), 0.095, BLUE)

func _turn_pts(dir: float) -> PackedVector2Array:
	return PackedVector2Array([Vector2(-0.22 * dir, 0.58), Vector2(-0.22 * dir, -0.1), Vector2(0.2 * dir, -0.1)])

# ------------------------------------------------------------------ signs

func _draw(type: StringName) -> void:
	var s := String(type)
	if s.begins_with("speed_") and s.substr(6).is_valid_int():
		_prohibit_base()
		var num := s.substr(6)
		if num.length() <= 2:
			text(num, Vector2(0, 0.0), 0.66, BLACK, 0.92)
		else:
			text(num, Vector2(0, 0.0), 0.5, BLACK, 0.86)
		return
	match type:
		&"stop":
			_begin(WHITE)
			var o := PackedVector2Array()
			for k in 8:
				var a := deg_to_rad(22.5 + 45.0 * float(k))
				o.append(Vector2(cos(a), sin(a)) * (R / cos(deg_to_rad(22.5))) * 0.985)
			poly(o, WHITE)
			poly(scaled(o, Vector2.ZERO, 0.925), RED)
			_hand(WHITE)
		&"yield":
			_begin(RED)
			var t := PackedVector2Array([Vector2(0, 0.9), Vector2(-0.97, -0.78), Vector2(0.97, -0.78)])
			rpoly(t, 0.11, RED)
			rpoly(scaled(t, Vector2(0, -0.22), 0.6), 0.04, WHITE)
		&"no_entry":
			_begin(WHITE)
			disc(Vector2.ZERO, R, WHITE)
			disc(Vector2.ZERO, R * 0.955, RED)
			rrect(Vector2.ZERO, Vector2(0.64, 0.135), 0.02, WHITE)
		&"roundabout":
			_mandatory()
			for k in 3:
				var a0 := 100.0 + 120.0 * float(k)
				arrow(arc(Vector2.ZERO, 0.5, a0, a0 + 62.0, 10), 0.17, 0.3, 0.42, WHITE)
		&"straight_only":
			_mandatory()
			arrow(PackedVector2Array([Vector2(0, 0.62), Vector2(0, -0.26)]), 0.2, 0.4, 0.56, WHITE)
		&"right_only":
			_mandatory()
			arrow(_turn_pts(1.0), 0.2, 0.4, 0.56, WHITE)
		&"left_only":
			_mandatory()
			arrow(_turn_pts(-1.0), 0.2, 0.4, 0.56, WHITE)
		&"keep_right":
			_mandatory()
			arrow(PackedVector2Array([Vector2(-0.46, -0.46), Vector2(0.2, 0.2)]), 0.2, 0.4, 0.56, WHITE)
		&"no_left", &"no_right":
			_prohibit_base()
			var dir := -1.0 if type == &"no_left" else 1.0
			arrow(PackedVector2Array([Vector2(-0.17 * dir, 0.5), Vector2(-0.17 * dir, -0.08), Vector2(0.12 * dir, -0.08)]), 0.15, 0.3, 0.4, BLACK)
			_slash(type == &"no_right")
		&"no_uturn":
			_prohibit_base()
			var pts := PackedVector2Array([Vector2(0.23, 0.5), Vector2(0.23, -0.1)])
			pts.append_array(arc(Vector2(0, -0.1), 0.23, 0.0, 180.0, 12))
			pts.append(Vector2(-0.23, 0.08))
			arrow(pts, 0.14, 0.28, 0.38, BLACK)
			_slash()
		&"no_parking":
			_prohibit_base(BLUE)
			_slash()
		&"no_stopping":
			_prohibit_base(BLUE)
			_slash()
			_slash(true)
		&"crosswalk":
			_blue_square()
			rpoly(PackedVector2Array([Vector2(0, -0.7), Vector2(0.76, 0.66), Vector2(-0.76, 0.66)]), 0.05, WHITE)
			person(Vector2(-0.02, 0.09), 0.8, BLACK, -1.0)
			for k in 5:
				rect(Vector2(-0.44 + 0.22 * float(k), 0.535), Vector2(0.07, 0.055), BLACK)
		&"parking":
			_blue_square()
			text("P", Vector2(0.02, 0.0), 1.12, WHITE)
		&"dead_end":
			_blue_square()
			rect(Vector2(0, 0.2), Vector2(0.13, 0.52), WHITE)
			rect(Vector2(0, -0.42), Vector2(0.5, 0.17), WHITE)
			rect(Vector2(0, -0.42), Vector2(0.455, 0.125), RED)
		&"one_way":
			_blue_square(Vector2(0.68, R))
			arrow(PackedVector2Array([Vector2(0, 0.66), Vector2(0, -0.22)]), 0.2, 0.46, 0.6, WHITE)
		&"priority_road":
			_begin(BLACK)
			var d := PackedVector2Array([Vector2(0, -R), Vector2(R, 0), Vector2(0, R), Vector2(-R, 0)])
			rpoly(d, 0.1, BLACK)
			rpoly(scaled(d, Vector2.ZERO, 0.955), 0.08, WHITE)
			rpoly(scaled(d, Vector2.ZERO, 0.66), 0.05, BLACK)
			rpoly(scaled(d, Vector2.ZERO, 0.625), 0.04, YELLOW)
		&"narrow_road":
			_warning()
			var l := PackedVector2Array([Vector2(-0.3, 0.56), Vector2(-0.3, 0.34), Vector2(-0.12, 0.12), Vector2(-0.12, -0.14)])
			line(l, 0.085, BLACK)
			line(mirror(l), 0.085, BLACK)
		&"bump":
			_warning()
			var dome := arc(Vector2(0, 0.47), 1.0, 0.0, 180.0, 24)
			var dp := PackedVector2Array()
			for p in dome:
				dp.append(Vector2(p.x * 0.3, 0.47 + (p.y - 0.47) * 0.27))
			poly(dp, BLACK)
			rect(Vector2(0, 0.5), Vector2(0.5, 0.04), BLACK)
		&"school":
			_warning()
			person(Vector2(-0.17, 0.25), 0.6, BLACK, 1.0)
			person(Vector2(0.2, 0.33), 0.44, BLACK, 1.0)
		&"lane_merge":
			_warning()
			line(PackedVector2Array([Vector2(-0.1, 0.56), Vector2(-0.1, -0.16)]), 0.1, BLACK)
			line(PackedVector2Array([Vector2(0.24, 0.56), Vector2(0.24, 0.36), Vector2(0.0, 0.1)]), 0.1, BLACK)
		_:
			_warning()
			seg(Vector2(0, -0.08), Vector2(0, 0.28), 0.11, BLACK)
			disc(Vector2(0, 0.49), 0.065, BLACK)
