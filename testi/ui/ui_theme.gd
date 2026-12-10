class_name UITheme
extends RefCounted
## טסטי UI theme: colours, fonts, style boxes and vector icon drawing (road-signage language).
## Everything is flat colour + code-drawn vectors; no image files.

const NAVY := Color("16224a")
const NAVY_DEEP := Color("0e1736")
const NAVY_SOFT := Color("27376b")
const RED := Color("e5262f")
const YELLOW := Color("ffce1f")
const CREAM := Color("efe8dc")
const PAPER := Color("faf6ee")
const WHITE := Color("ffffff")
const SIGN_BLUE := Color("1757b8")
const GREEN := Color("1f9d55")
const ORANGE := Color("f0562b")
const AMBER := Color("ffb000")
const INK_SOFT := Color("5a6382")
const LINE := Color("d9cfbd")

static var _fonts: Dictionary = {}
static var _theme: Theme = null

## display=true → Rubik (headlines, signs, numbers); false → Heebo (text).
static func font(display: bool, weight: int = 400) -> Font:
	var key := ("r" if display else "h") + str(weight)
	if _fonts.has(key):
		return _fonts[key]
	var path := "res://fonts/Rubik.ttf" if display else "res://fonts/Heebo.ttf"
	var base: Font = null
	if ResourceLoader.exists(path):
		base = load(path) as Font
	if base == null:
		var ff := FontFile.new()
		ff.load_dynamic_font(path)
		base = ff
	var fv := FontVariation.new()
	fv.base_font = base
	var tag: int = TextServerManager.get_primary_interface().name_to_tag("wght")
	fv.variation_opentype = {tag: weight}
	_fonts[key] = fv
	return fv

static func theme() -> Theme:
	if _theme != null:
		return _theme
	var t := Theme.new()
	t.default_font = font(false, 500)
	t.default_font_size = 20
	t.set_color("font_color", "Label", NAVY)
	# slim scrollbar
	var grab := box(Color(NAVY, 0.35), 4)
	grab.content_margin_left = 3; grab.content_margin_right = 3
	t.set_stylebox("grabber", "VScrollBar", grab)
	t.set_stylebox("grabber_highlight", "VScrollBar", grab)
	t.set_stylebox("grabber_pressed", "VScrollBar", grab)
	var track := box(Color(NAVY, 0.06), 4)
	track.content_margin_left = 3; track.content_margin_right = 3
	t.set_stylebox("scroll", "VScrollBar", track)
	_theme = t
	return t

static func box(bg: Color, radius: int = 14, border: int = 0, border_col: Color = NAVY, drop: int = 0, drop_col: Color = NAVY_DEEP) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.corner_detail = 6
	s.anti_aliasing = true
	if border > 0:
		s.set_border_width_all(border)
		s.border_color = border_col
	if drop > 0:   # hard offset "sticker" shadow, never blurred
		s.shadow_color = drop_col
		s.shadow_size = 1
		s.shadow_offset = Vector2(0, drop)
	return s

static func pad(s: StyleBoxFlat, h: float, v: float) -> StyleBoxFlat:
	s.content_margin_left = h; s.content_margin_right = h
	s.content_margin_top = v; s.content_margin_bottom = v
	return s

static func label(text: String, size: int, weight: int, col: Color, display: bool = false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", font(display, weight))
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.text_direction = Control.TEXT_DIRECTION_RTL
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	return l

## Safe-area margins in viewport units: Vector4(left, top, right, bottom).
static func safe_margins(vp: Viewport) -> Vector4:
	var m := Vector4.ZERO
	var vsize: Vector2 = vp.get_visible_rect().size
	if OS.has_feature("web"):
		var js := "(function(){var d=document.createElement('div');d.style.cssText='position:fixed;left:0;top:0;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';document.body.appendChild(d);var c=getComputedStyle(d);var r=[c.paddingLeft,c.paddingTop,c.paddingRight,c.paddingBottom].map(parseFloat).join(',');d.remove();return r+','+window.innerWidth+','+window.innerHeight;})()"
		var res: Variant = JavaScriptBridge.eval(js, true)
		if res is String:
			var p: PackedStringArray = (res as String).split(",")
			if p.size() == 6 and float(p[4]) > 0.0 and float(p[5]) > 0.0:
				var sx := vsize.x / float(p[4])
				var sy := vsize.y / float(p[5])
				m = Vector4(float(p[0]) * sx, float(p[1]) * sy, float(p[2]) * sx, float(p[3]) * sy)
	elif OS.has_feature("mobile"):
		var safe: Rect2i = DisplayServer.get_display_safe_area()
		var win: Vector2i = DisplayServer.window_get_size()
		if safe.size.x > 0 and safe.size.y > 0 and win.x > 0 and win.y > 0:
			var sx2 := vsize.x / float(win.x)
			var sy2 := vsize.y / float(win.y)
			m = Vector4(safe.position.x * sx2, safe.position.y * sy2,
				(win.x - safe.end.x) * sx2, (win.y - safe.end.y) * sy2)
	m.x = clampf(m.x, 0.0, vsize.x * 0.12); m.z = clampf(m.z, 0.0, vsize.x * 0.12)
	m.y = clampf(m.y, 0.0, vsize.y * 0.12); m.w = clampf(m.w, 0.0, vsize.y * 0.12)
	return m

# ---------------------------------------------------------------- drawing ----

static func rrect(ci: CanvasItem, r: Rect2, col: Color, radius: int = 14, border: int = 0, border_col: Color = NAVY) -> void:
	ci.draw_style_box(box(col, radius, border, border_col), r)

static func text_c(ci: CanvasItem, f: Font, c: Vector2, text: String, size: int, col: Color) -> void:
	var sz := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size)
	var y := c.y + (f.get_ascent(size) - f.get_descent(size)) * 0.5
	ci.draw_string(f, Vector2(c.x - sz.x * 0.5, y), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)

static func disc(ci: CanvasItem, c: Vector2, r: float, col: Color) -> void:
	ci.draw_circle(c, r, col, true, -1.0, true)

## Prohibitory-style road sign: white disc, red ring, optional navy outline.
static func sign_disc(ci: CanvasItem, c: Vector2, r: float, text: String = "", outline: bool = true, text_scale: float = 1.0) -> void:
	if outline:
		disc(ci, c, r, NAVY)
		r -= maxf(2.0, r * 0.07)
	disc(ci, c, r, RED)
	disc(ci, c, r * 0.74, WHITE)
	if text != "":
		var size := int(r * (0.95 if text.length() <= 1 else 0.78) * text_scale)
		text_c(ci, font(true, 800), c, text, size, NAVY)

## Blue mandatory-instruction sign with a white ring.
static func blue_disc(ci: CanvasItem, c: Vector2, r: float, col: Color = SIGN_BLUE) -> void:
	disc(ci, c, r, WHITE)
	disc(ci, c, r - maxf(2.0, r * 0.08), col)

## Kerb stripes (red-white / blue-white). Fills the rect with alternating segments.
static func kerb(ci: CanvasItem, r: Rect2, a: Color = RED, b: Color = WHITE, seg: float = 28.0) -> void:
	var vertical := r.size.y > r.size.x
	var total := r.size.y if vertical else r.size.x
	var n := int(ceil(total / seg))
	for i in n:
		var from := i * seg
		var len := minf(seg, total - from)
		var col := a if i % 2 == 0 else b
		if vertical:
			ci.draw_rect(Rect2(r.position.x, r.position.y + from, r.size.x, len), col)
		else:
			ci.draw_rect(Rect2(r.position.x + from, r.position.y, len, r.size.y), col)

static func _xf(pts: PackedVector2Array, c: Vector2, s: float, ang: float, flip: bool = false) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p in pts:
		var q := Vector2(-p.x if flip else p.x, p.y)
		out.append(c + q.rotated(ang) * s)
	return out

## Fat straight arrow. ang 0 = up, PI/2 = right. s = full length in px.
static func arrow(ci: CanvasItem, c: Vector2, s: float, ang: float, col: Color) -> void:
	var pts := PackedVector2Array([
		Vector2(0, -0.5), Vector2(0.42, -0.04), Vector2(0.16, -0.04), Vector2(0.16, 0.5),
		Vector2(-0.16, 0.5), Vector2(-0.16, -0.04), Vector2(-0.42, -0.04)])
	ci.draw_colored_polygon(_xf(pts, c, s, ang), col)

## Turn arrow: comes from below, bends to the right (or left when left=true).
static func turn_arrow(ci: CanvasItem, c: Vector2, s: float, left: bool, col: Color) -> void:
	var w := 0.26
	var stem := PackedVector2Array([Vector2(-0.34, 0.5), Vector2(-0.34 + w, 0.5), Vector2(-0.34 + w, -0.02), Vector2(-0.34, -0.02)])
	var bar := PackedVector2Array([Vector2(-0.34, -0.28), Vector2(0.12, -0.28), Vector2(0.12, -0.02), Vector2(-0.34, -0.02)])
	var head := PackedVector2Array([Vector2(0.1, -0.5), Vector2(0.5, -0.15), Vector2(0.1, 0.2)])
	for poly: PackedVector2Array in [stem, bar, head]:
		ci.draw_colored_polygon(_xf(poly, c, s, 0.0, left), col)
	# round the outer corner
	var corner := Vector2(-0.34 + w * 0.5, -0.15)
	if left: corner.x = -corner.x
	disc(ci, c + corner * s, w * 0.5 * s, col)

## Chevron (>) pointing along ang (0 = right).
static func chevron(ci: CanvasItem, c: Vector2, s: float, ang: float, col: Color, width: float = 5.0) -> void:
	var a := c + Vector2(-0.25, -0.5).rotated(ang) * s
	var b := c + Vector2(0.25, 0).rotated(ang) * s
	var d := c + Vector2(-0.25, 0.5).rotated(ang) * s
	ci.draw_polyline(PackedVector2Array([a, b, d]), col, width, true)
	for p: Vector2 in [a, b, d]:
		disc(ci, p, width * 0.5, col)

static func check(ci: CanvasItem, c: Vector2, s: float, col: Color, width: float = 4.0) -> void:
	var a := c + Vector2(-0.42, 0.02) * s
	var b := c + Vector2(-0.12, 0.32) * s
	var d := c + Vector2(0.44, -0.3) * s
	ci.draw_polyline(PackedVector2Array([a, b, d]), col, width, true)
	for p: Vector2 in [a, b, d]:
		disc(ci, p, width * 0.5, col)

static func cross(ci: CanvasItem, c: Vector2, s: float, col: Color, width: float = 4.0) -> void:
	for sgn: float in [-1.0, 1.0]:
		var a := c + Vector2(-0.35, -0.35 * sgn) * s
		var b := c + Vector2(0.35, 0.35 * sgn) * s
		ci.draw_line(a, b, col, width, true)
		disc(ci, a, width * 0.5, col); disc(ci, b, width * 0.5, col)

static func pause_bars(ci: CanvasItem, c: Vector2, s: float, col: Color) -> void:
	for sgn: float in [-1.0, 1.0]:
		rrect(ci, Rect2(c.x + sgn * s * 0.2 - s * 0.11, c.y - s * 0.36, s * 0.22, s * 0.72), col, int(s * 0.07))

## Steering wheel icon.
static func wheel(ci: CanvasItem, c: Vector2, r: float, col: Color) -> void:
	ci.draw_arc(c, r * 0.84, 0, TAU, 48, col, r * 0.2, true)
	disc(ci, c, r * 0.24, col)
	ci.draw_line(c + Vector2(-r * 0.8, 0), c + Vector2(r * 0.8, 0), col, r * 0.18, true)
	ci.draw_line(c, c + Vector2(0, r * 0.8), col, r * 0.18, true)

## "Look straight ahead" icon: sight ring with ticks.
static func recenter_icon(ci: CanvasItem, c: Vector2, r: float, col: Color) -> void:
	ci.draw_arc(c, r * 0.62, 0, TAU, 40, col, r * 0.16, true)
	disc(ci, c, r * 0.17, col)
	for i in 4:
		var d := Vector2.RIGHT.rotated(i * PI * 0.5)
		ci.draw_line(c + d * r * 0.62, c + d * r, col, r * 0.16, true)

## Side mirror icon (rounded trapezoid on a stalk).
static func mirror(ci: CanvasItem, c: Vector2, s: float, col: Color, glass: Color, flip: bool = false) -> void:
	var body := PackedVector2Array([Vector2(-0.5, -0.3), Vector2(0.4, -0.36), Vector2(0.5, 0.3), Vector2(-0.38, 0.34)])
	ci.draw_colored_polygon(_xf(body, c, s, 0.0, flip), col)
	var gl := PackedVector2Array([Vector2(-0.38, -0.2), Vector2(0.32, -0.25), Vector2(0.39, 0.2), Vector2(-0.29, 0.23)])
	ci.draw_colored_polygon(_xf(gl, c, s, 0.0, flip), glass)

## Phone being tilted (for the motion hint).
static func phone_tilt(ci: CanvasItem, c: Vector2, s: float, col: Color, accent: Color) -> void:
	ci.draw_set_transform(c, -0.22, Vector2.ONE)
	rrect(ci, Rect2(-s * 0.5, -s * 0.28, s, s * 0.56), Color(0, 0, 0, 0), int(s * 0.1), maxi(3, int(s * 0.08)), col)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	ci.draw_arc(c, s * 0.72, -2.5, -2.0, 10, accent, s * 0.07, true)
	ci.draw_arc(c, s * 0.72, 0.64, 1.14, 10, accent, s * 0.07, true)

## Pedal face with grip grooves.
static func pedal(ci: CanvasItem, r: Rect2, col: Color, groove: Color, edge: Color) -> void:
	rrect(ci, r, col, 18, 4, edge)
	var n := int((r.size.y - 70.0) / 16.0)
	for i in n:
		var y := r.position.y + 22.0 + i * 16.0
		ci.draw_line(Vector2(r.position.x + 24, y), Vector2(r.end.x - 24, y), groove, 5.0, true)

## Yellow Israeli licence plate with the blue IL band on the left.
static func plate(ci: CanvasItem, r: Rect2, text: String, size: int) -> void:
	var rad := int(r.size.y * 0.16)
	rrect(ci, Rect2(r.position + Vector2(0, r.size.y * 0.07), r.size), NAVY_DEEP, rad)
	rrect(ci, r, YELLOW, rad, maxi(3, int(r.size.y * 0.055)), NAVY)
	var bw := r.size.y * 0.3
	var b := maxf(3.0, r.size.y * 0.055)
	var band := Rect2(r.position.x + b + 2, r.position.y + b + 2, bw, r.size.y - 2 * b - 4)
	rrect(ci, band, SIGN_BLUE, int(rad * 0.6))
	text_c(ci, font(true, 700), Vector2(band.get_center().x, band.end.y - band.size.y * 0.2), "IL", int(bw * 0.42), WHITE)
	var star := band.get_center() - Vector2(0, band.size.y * 0.16)
	ci.draw_arc(star, bw * 0.2, 0, TAU, 6, WHITE, 1.6, true)
	var area := Rect2(band.end.x, r.position.y, r.end.x - band.end.x, r.size.y)
	text_c(ci, font(true, 900), area.get_center(), text, size, NAVY)
