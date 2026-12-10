extends Control
## Home screen: brand panel + "טסט מלא" on the right, scrolling route-plate lesson list,
## settings and "how it works" on the left. All layout is literal LTR; text is RTL.

const SIDE_W := 440.0

var _side: Control
var _scroll: ScrollContainer
var _sections: Dictionary = {}
var _margins := Vector4.ZERO

func _ready() -> void:
	layout_direction = Control.LAYOUT_DIRECTION_LTR
	theme = UITheme.theme()
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_margins = UITheme.safe_margins(get_viewport())
	_build()
	get_viewport().size_changed.connect(queue_redraw)

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), UITheme.CREAM)
	if _side:
		var x := _side.global_position.x - global_position.x
		draw_rect(Rect2(x, 0, size.x - x, size.y), UITheme.NAVY)

func _build() -> void:
	var row := HBoxContainer.new()
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.add_theme_constant_override("separation", 0)
	add_child(row)

	# ---- lesson column (left) ----
	var col := MarginContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("margin_left", int(_margins.x) + 12)
	col.add_theme_constant_override("margin_right", 0)
	col.add_theme_constant_override("margin_top", int(_margins.y))
	col.add_theme_constant_override("margin_bottom", 0)
	row.add_child(col)
	_scroll = ScrollContainer.new()
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	col.add_child(_scroll)
	var pad := MarginContainer.new()
	pad.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pad.add_theme_constant_override("margin_left", 20)
	pad.add_theme_constant_override("margin_right", 30)
	pad.add_theme_constant_override("margin_top", 26)
	pad.add_theme_constant_override("margin_bottom", 40)
	_scroll.add_child(pad)
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 14)
	pad.add_child(list)

	list.add_child(_section("lessons", "שיעורים", "בוחרים נושא ומתרגלים אותו עד שזה יושב", UITheme.RED))
	var n := 0
	for l: Dictionary in Lessons.ALL:
		if l.get("is_test", false):
			continue
		n += 1
		list.add_child(_lesson_row(l, n))

	list.add_child(_gap(18))
	list.add_child(_section("settings", "הגדרות", "", UITheme.SIGN_BLUE))
	list.add_child(_settings_panel())

	list.add_child(_gap(18))
	list.add_child(_section("how", "איך זה עובד", "", UITheme.RED))
	var steps := [
		"הבוחן נותן הוראות, ואתם נוסעים לפי התמרורים וחוקי התנועה.",
		"לפני כל פנייה מסתכלים במראות ומאותתים. מזיזים את הטלפון או גוררים את המסך כדי להסתכל.",
		"בסוף הנסיעה מקבלים טופס עם הטעויות, בדיוק כמו בטסט. טסטי בודק חוקי תנועה, לא כישרון נהיגה.",
	]
	for i in steps.size():
		list.add_child(_step_row(i + 1, steps[i]))
	var note := UITheme.label("טסטי הוא כלי תרגול ואינו מחליף שיעורי נהיגה עם מורה.", 16, 500, UITheme.INK_SOFT)
	list.add_child(_gap(4))
	list.add_child(note)

	# ---- kerb divider ----
	row.add_child(UITap.new(func(c: UITap) -> void:
		UITheme.kerb(c, Rect2(Vector2.ZERO, c.size), UITheme.RED, UITheme.WHITE, 30.0)
		c.draw_rect(Rect2(0, 0, 3, c.size.y), UITheme.NAVY_DEEP), Vector2(16, 0), false))

	# ---- brand panel (right) ----
	_side = MarginContainer.new()
	_side.custom_minimum_size = Vector2(SIDE_W + _margins.z, 0)
	(_side as MarginContainer).add_theme_constant_override("margin_left", 30)
	(_side as MarginContainer).add_theme_constant_override("margin_right", 30 + int(_margins.z))
	(_side as MarginContainer).add_theme_constant_override("margin_top", 30 + int(_margins.y))
	(_side as MarginContainer).add_theme_constant_override("margin_bottom", 26 + int(_margins.w))
	row.add_child(_side)
	_side.item_rect_changed.connect(queue_redraw)
	var sv := VBoxContainer.new()
	sv.add_theme_constant_override("separation", 10)
	_side.add_child(sv)

	sv.add_child(UITap.new(_draw_logo, Vector2(0, 132), false))
	var tag := UITheme.label("מתרגלים את הטסט.\nבלי בוחן על הראש.", 30, 700, UITheme.CREAM, true)
	tag.add_theme_constant_override("line_spacing", -4)
	sv.add_child(tag)
	var sub := UITheme.label("סימולטור לטסט המעשי: תמרורים, זכות קדימה, מראות ואיתות.", 18, 400, Color(UITheme.CREAM, 0.72))
	sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sv.add_child(sub)
	var flex := Control.new()
	flex.size_flags_vertical = Control.SIZE_EXPAND_FILL
	flex.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sv.add_child(flex)

	var test: Dictionary = Lessons.by_id(&"mock_test")
	var cta := UITap.new(_draw_cta, Vector2(0, 128))
	cta.data = test
	cta.tapped.connect(func() -> void: Game.start_drive(&"mock_test"))
	sv.add_child(cta)
	sv.add_child(_gap(6))
	var links := HBoxContainer.new()
	links.add_theme_constant_override("separation", 12)
	sv.add_child(links)
	for pair: Array in [["how", "איך זה עובד"], ["settings", "הגדרות"]]:
		var b := UITap.new(_draw_link, Vector2(0, 64))
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.data = pair[1]
		var key: String = pair[0]
		b.tapped.connect(func() -> void: _scroll_to(key))
		links.add_child(b)

func _gap(h: float) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, h)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

func _scroll_to(key: String) -> void:
	var c: Control = _sections.get(key)
	if c == null:
		return
	var tw := create_tween()
	tw.tween_property(_scroll, "scroll_vertical", int(c.position.y + 10), 0.35).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)

# ------------------------------------------------------------ pieces ----

func _lab(parent: Control, text: String, size: int, weight: int, col: Color, display: bool, l: float, t: float, r: float, h: float) -> Label:
	var lab := UITheme.label(text, size, weight, col, display)
	lab.anchor_left = 0.0; lab.anchor_right = 1.0; lab.anchor_top = 0.0; lab.anchor_bottom = 0.0
	lab.offset_left = l; lab.offset_right = -r; lab.offset_top = t; lab.offset_bottom = t + h
	lab.clip_text = true
	parent.add_child(lab)
	return lab

func _section(key: String, title: String, sub: String, stripe: Color) -> Control:
	var c := UITap.new(func(c: UITap) -> void:
		UITheme.kerb(c, Rect2(c.size.x - 120, c.size.y - 12, 120, 8), stripe, UITheme.WHITE, 20.0)
		c.draw_rect(Rect2(c.size.x - 120, c.size.y - 12, 120, 8), UITheme.NAVY, false, 2.0), Vector2(0, 74 if sub == "" else 96), false)
	_lab(c, title, 38, 800, UITheme.NAVY, true, 0, 2, 0, 48)
	if sub != "":
		_lab(c, sub, 18, 500, UITheme.INK_SOFT, false, 0, 50, 0, 28)
	_sections[key] = c
	return c

func _lesson_row(l: Dictionary, n: int) -> Control:
	var c := UITap.new(func(c: UITap) -> void:
		var dy := 4.0 if c.down else 0.0
		var r := Rect2(0, dy, c.size.x, c.size.y - 6)
		if not c.down:
			UITheme.rrect(c, Rect2(0, 6, c.size.x, c.size.y - 6), UITheme.NAVY, 18)
		UITheme.rrect(c, r, UITheme.PAPER if c.down else UITheme.WHITE, 18, 3, UITheme.NAVY)
		UITheme.sign_disc(c, Vector2(c.size.x - 58, r.get_center().y), 34, str(n))
		# minutes on a small yellow plate
		var mins: int = l.get("minutes", 0)
		var pr := Rect2(62, r.get_center().y - 21, 104, 42)
		UITheme.rrect(c, pr, UITheme.YELLOW, 9, 3, UITheme.NAVY)
		UITheme.text_c(c, UITheme.font(true, 700), pr.get_center(), ("%d דק׳" % mins) if mins > 0 else "בלי שעון", 19, UITheme.NAVY)
		UITheme.chevron(c, Vector2(32, r.get_center().y), 20, PI, UITheme.NAVY, 5.0), Vector2(0, 118))
	var t := _lab(c, l.title, 27, 700, UITheme.NAVY, true, 184, 14, 112, 36)
	var d := _lab(c, l.desc, 17, 400, UITheme.INK_SOFT, false, 184, 52, 112, 52)
	d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	d.clip_text = false
	d.add_theme_constant_override("line_spacing", -2)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var id: StringName = l.id
	c.tapped.connect(func() -> void: Game.start_drive(id))
	return c

func _step_row(n: int, text: String) -> Control:
	var c := UITap.new(func(c: UITap) -> void:
		UITheme.blue_disc(c, Vector2(c.size.x - 26, 28), 24)
		UITheme.disc(c, Vector2(c.size.x - 26, 28), 24, Color(0, 0, 0, 0))
		UITheme.text_c(c, UITheme.font(true, 800), Vector2(c.size.x - 26, 28), str(n), 24, UITheme.WHITE), Vector2(0, 66), false)
	var lab := _lab(c, text, 20, 500, UITheme.NAVY, false, 0, 2, 66, 60)
	lab.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	lab.clip_text = false
	lab.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	return c

func _settings_panel() -> Control:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UITheme.pad(UITheme.box(UITheme.WHITE, 18, 3, UITheme.NAVY), 3, 3))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	p.add_child(v)
	v.add_child(_toggle_row("assist", "עזרי נהיגה", "שמירה על הנתיב ופנייה אוטומטית לפי האיתות", false))
	v.add_child(_toggle_row("gyro", "הזזת הטלפון למבט", "מסובבים את הטלפון כדי להסתכל במראות ולצדדים", true))
	v.add_child(_quality_row())
	v.add_child(_toggle_row("sound", "צלילים", "מנוע, איתות והוראות הבוחן", true))
	return p

func _toggle_row(key: String, title: String, desc: String, line: bool) -> Control:
	var c := UITap.new(func(c: UITap) -> void:
		if line:
			c.draw_rect(Rect2(20, 0, c.size.x - 40, 2), UITheme.LINE)
		var on: bool = Game.settings.get(key, false)
		var tr := Rect2(22, c.size.y * 0.5 - 22, 84, 44)
		UITheme.rrect(c, tr, UITheme.GREEN if on else UITheme.CREAM, 22, 3, UITheme.NAVY)
		var kx := tr.position.x + 22 if on else tr.end.x - 22
		UITheme.disc(c, Vector2(kx, tr.get_center().y), 15, UITheme.NAVY)
		UITheme.disc(c, Vector2(kx, tr.get_center().y), 11, UITheme.WHITE)
		var st := "פועל" if on else "כבוי"
		UITheme.text_c(c, UITheme.font(false, 700), Vector2(tr.end.x + 38, tr.get_center().y), st, 17, UITheme.NAVY if on else UITheme.INK_SOFT), Vector2(0, 88))
	_lab(c, title, 23, 700, UITheme.NAVY, true, 190, 14, 22, 32)
	_lab(c, desc, 17, 400, UITheme.INK_SOFT, false, 190, 46, 22, 28)
	c.tapped.connect(func() -> void:
		Game.set_setting(key, not bool(Game.settings.get(key, false)))
		c.queue_redraw())
	return c

func _quality_row() -> Control:
	var c := UITap.new(func(c: UITap) -> void:
		c.draw_rect(Rect2(20, 0, c.size.x - 40, 2), UITheme.LINE), Vector2(0, 88), false)
	_lab(c, "איכות גרפיקה", 23, 700, UITheme.NAVY, true, 340, 14, 22, 32)
	_lab(c, "נמוכה חוסכת סוללה ורצה חלק גם בטלפון ישן", 17, 400, UITheme.INK_SOFT, false, 340, 46, 22, 28)
	var names := ["נמוכה", "בינונית", "גבוהה"]
	var segs: Array[UITap] = []
	for i in 3:
		# visual order right-to-left: low on the right
		var q := i
		var s := UITap.new(func(s: UITap) -> void:
			var on: bool = int(Game.settings.get("quality", 1)) == q
			UITheme.rrect(s, Rect2(0, 0, s.size.x, s.size.y), UITheme.NAVY if on else UITheme.CREAM, 12, 3, UITheme.NAVY)
			UITheme.text_c(s, UITheme.font(true, 700), s.size * 0.5, names[q], 19, UITheme.YELLOW if on else UITheme.NAVY), Vector2(98, 52))
		s.position = Vector2(22 + (2 - i) * 104, 18)
		s.size = Vector2(98, 52)
		c.add_child(s)
		segs.append(s)
		s.tapped.connect(func() -> void:
			Game.set_setting("quality", q)
			for o in segs:
				o.queue_redraw())
	return c

# ------------------------------------------------------------ drawing ----

func _draw_logo(c: UITap) -> void:
	var w := c.size.x
	UITheme.sign_disc(c, Vector2(w - 62, 62), 62, "ט", false, 1.12)
	UITheme.plate(c, Rect2(w - 62 - 62 - 22 - 236, 20, 236, 84), "טסטי", 60)

func _draw_cta(c: UITap) -> void:
	var dy := 6.0 if c.down else 0.0
	var r := Rect2(0, dy, c.size.x, c.size.y - 10)
	if not c.down:
		UITheme.rrect(c, Rect2(0, 10, c.size.x, c.size.y - 10), UITheme.NAVY_DEEP, 22)
	UITheme.rrect(c, r, UITheme.RED, 22, 4, UITheme.WHITE)
	var f := UITheme.font(true, 900)
	var title := "טסט מלא"
	var ts := f.get_string_size(title, HORIZONTAL_ALIGNMENT_LEFT, -1, 52)
	c.draw_string(f, Vector2(r.end.x - 28 - ts.x, r.position.y + 62), title, HORIZONTAL_ALIGNMENT_LEFT, -1, 52, UITheme.WHITE)
	var f2 := UITheme.font(false, 500)
	var mins: int = (c.data as Dictionary).get("minutes", 12)
	var sub := "%d דקות · מסלול אקראי עם בוחן" % mins
	var ss := f2.get_string_size(sub, HORIZONTAL_ALIGNMENT_LEFT, -1, 18)
	c.draw_string(f2, Vector2(r.end.x - 28 - ss.x, r.position.y + 96), sub, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(1, 1, 1, 0.92))
	var dc := Vector2(r.position.x + 58, r.get_center().y)
	UITheme.disc(c, dc, 32, UITheme.WHITE)
	UITheme.arrow(c, dc, 38, -PI * 0.5, UITheme.RED)

func _draw_link(c: UITap) -> void:
	var r := Rect2(0, 0, c.size.x, c.size.y)
	UITheme.rrect(c, r, UITheme.NAVY_SOFT if c.down else UITheme.NAVY, 14, 3, Color(UITheme.CREAM, 0.55))
	UITheme.text_c(c, UITheme.font(true, 600), r.get_center(), str(c.data), 21, UITheme.CREAM)
