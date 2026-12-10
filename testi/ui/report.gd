extends Control
## End-of-drive report styled like the examiner's test form.

var _summary: Dictionary = {}
var _built := false

func _ready() -> void:
	layout_direction = Control.LAYOUT_DIRECTION_LTR
	theme = UITheme.theme()
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	process_mode = Node.PROCESS_MODE_ALWAYS
	if not _summary.is_empty():
		_rebuild()

func show_summary(summary: Dictionary) -> void:
	_summary = summary
	if is_node_ready():
		_rebuild()

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), UITheme.NAVY)

func _fmt_time(t: float) -> String:
	var s := int(maxf(t, 0.0))
	return "%02d:%02d" % [s / 60, s % 60]

func _gap(h: float, expand: bool = false) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, h)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if expand:
		c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	return c

func _rebuild() -> void:
	for ch in get_children():
		remove_child(ch)
		ch.queue_free()
	_built = true
	var m := UITheme.safe_margins(get_viewport())
	var passed: bool = _summary.get("passed", false)
	var stopped: bool = _summary.get("stopped", false)
	var faults: Array = _summary.get("faults", [])
	var good: Array = _summary.get("good", [])
	var n_light := int(_summary.get("light", 0))
	var n_severe := int(_summary.get("severe", 0))
	var n_stop := 0
	for f: Variant in faults:
		if f is Dictionary and int((f as Dictionary).get("severity", 0)) == Game.Sev.STOP:
			n_stop += 1
	if stopped and n_stop == 0:
		n_stop = 1

	var sheet := PanelContainer.new()
	sheet.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	sheet.offset_left = m.x + 22; sheet.offset_right = -(m.z + 22)
	sheet.offset_top = m.y + 18; sheet.offset_bottom = -(m.w + 18)
	var ss := UITheme.box(UITheme.PAPER, 14, 0)
	ss.border_width_top = 0
	sheet.add_theme_stylebox_override("panel", ss)
	add_child(sheet)
	var outer := VBoxContainer.new()
	outer.add_theme_constant_override("separation", 0)
	sheet.add_child(outer)
	outer.add_child(UITap.new(func(c: UITap) -> void:
		UITheme.rrect(c, Rect2(0, 0, c.size.x, 28), UITheme.RED, 14)
		UITheme.kerb(c, Rect2(14, 0, c.size.x - 28, 14), UITheme.RED, UITheme.WHITE, 30.0)
		c.draw_rect(Rect2(0, 14, c.size.x, 14), UITheme.PAPER), Vector2(0, 14), false))
	var body := HBoxContainer.new()
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 0)
	outer.add_child(body)

	# ---- left: findings list ----
	var lm := MarginContainer.new()
	lm.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lm.add_theme_constant_override("margin_left", 22)
	lm.add_theme_constant_override("margin_right", 8)
	lm.add_theme_constant_override("margin_top", 14)
	lm.add_theme_constant_override("margin_bottom", 6)
	body.add_child(lm)
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	lm.add_child(scroll)
	var lpad := MarginContainer.new()
	lpad.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lpad.add_theme_constant_override("margin_right", 18)
	lpad.add_theme_constant_override("margin_bottom", 20)
	scroll.add_child(lpad)
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 8)
	lpad.add_child(list)
	list.add_child(_head("הערות הבוחן", "%d" % faults.size()))
	if faults.is_empty():
		var none := UITheme.label("נסיעה נקייה. הבוחן לא רשם אף טעות.", 21, 600, UITheme.GREEN)
		list.add_child(none)
	for f: Variant in faults:
		if f is Dictionary:
			list.add_child(_fault_row(f as Dictionary))
	if not good.is_empty():
		list.add_child(_gap(10))
		list.add_child(_head("מה היה טוב", ""))
		for g: Variant in good:
			list.add_child(_good_row(str(g)))

	# ---- dashed fold line ----
	body.add_child(UITap.new(func(c: UITap) -> void:
		var y := 18.0
		while y < c.size.y - 18.0:
			c.draw_line(Vector2(1, y), Vector2(1, y + 10), UITheme.LINE, 3.0)
			y += 20.0, Vector2(3, 0), false))

	# ---- right: verdict ----
	var rm := MarginContainer.new()
	rm.custom_minimum_size = Vector2(430, 0)
	rm.add_theme_constant_override("margin_left", 26)
	rm.add_theme_constant_override("margin_right", 28)
	rm.add_theme_constant_override("margin_top", 12)
	rm.add_theme_constant_override("margin_bottom", 18)
	body.add_child(rm)
	var rv := VBoxContainer.new()
	rv.add_theme_constant_override("separation", 6)
	rm.add_child(rv)
	var title := str(_summary.get("title", ""))
	if title == "":
		title = str(Game.lesson.get("title", "נסיעה"))
	rv.add_child(UITheme.label("טופס סיכום נסיעה", 18, 700, UITheme.INK_SOFT))
	var tl := UITheme.label(title, 34, 800, UITheme.NAVY, true)
	tl.clip_text = true
	rv.add_child(tl)
	var verdict := "עברת" if passed else ("הטסט הופסק" if stopped else "לא עברת")
	var vcol := UITheme.GREEN if passed else UITheme.RED
	var vsub := "כל הכבוד, ככה נוסעים בטסט." if passed else ("הבוחן עצר את הנסיעה. מנסים שוב." if stopped else "עוד קצת תרגול וזה שם.")
	rv.add_child(UITap.new(func(c: UITap) -> void:
		var f := UITheme.font(true, 900)
		var fs := 58 if verdict.length() <= 7 else 44
		var ts := f.get_string_size(verdict, HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
		var w := ts.x + 56.0
		var ctr := Vector2(c.size.x - w * 0.5 - 8, c.size.y * 0.5)
		c.draw_set_transform(ctr, -0.06, Vector2.ONE)
		UITheme.rrect(c, Rect2(-w * 0.5, -46, w, 92), Color(vcol, 0.08), 14, 5, vcol)
		UITheme.rrect(c, Rect2(-w * 0.5 + 9, -37, w - 18, 74), Color(0, 0, 0, 0), 8, 2, vcol)
		UITheme.text_c(c, f, Vector2.ZERO, verdict, fs, vcol)
		c.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE), Vector2(0, 118), false))
	rv.add_child(UITheme.label(vsub, 19, 500, UITheme.NAVY))
	rv.add_child(_gap(6))

	var counts := HBoxContainer.new()
	counts.add_theme_constant_override("separation", 10)
	rv.add_child(counts)
	# literal left→right, so the lightest severity ends up on the right (read first)
	for d: Array in [[Game.SEV_NAME[2], n_stop, UITheme.RED], [Game.SEV_NAME[1], n_severe, UITheme.ORANGE], [Game.SEV_NAME[0], n_light, UITheme.YELLOW]]:
		var nm: String = d[0]
		var cnt: int = d[1]
		var col: Color = d[2]
		var b := UITap.new(func(c: UITap) -> void:
			UITheme.rrect(c, Rect2(Vector2.ZERO, c.size), UITheme.WHITE, 12, 3, UITheme.NAVY)
			UITheme.rrect(c, Rect2(3, 3, c.size.x - 6, 10), col, 0)
			UITheme.text_c(c, UITheme.font(true, 800), Vector2(c.size.x * 0.5, 46), str(cnt), 42, UITheme.NAVY if cnt > 0 else Color(UITheme.NAVY, 0.3))
			UITheme.text_c(c, UITheme.font(false, 700), Vector2(c.size.x * 0.5, 82), nm, 16, UITheme.NAVY), Vector2(0, 100), false)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		counts.add_child(b)
	var dur := float(_summary.get("duration", 0.0))
	var dist := float(_summary.get("distance", 0.0))
	var dist_txt := ("%.1f ק\"מ" % (dist / 1000.0)) if dist >= 1000.0 else ("%d מ׳" % int(dist))
	rv.add_child(_gap(2))
	rv.add_child(UITheme.label("זמן נסיעה %s  ·  מרחק %s" % [_fmt_time(dur), dist_txt], 18, 600, UITheme.INK_SOFT))
	rv.add_child(_gap(4, true))
	var again := _button("נסיעה חוזרת", UITheme.YELLOW, 80)
	again.tapped.connect(func() -> void: Game.start_drive(Game.lesson.get("id", &"first_drive")))
	rv.add_child(again)
	var menu := _button("חזרה לתפריט", UITheme.WHITE, 70)
	menu.tapped.connect(func() -> void: Game.go_menu())
	rv.add_child(menu)

func _head(text: String, count: String) -> Control:
	var c := UITap.new(func(c: UITap) -> void:
		c.draw_rect(Rect2(0, c.size.y - 5, c.size.x, 3), UITheme.NAVY)
		if count != "":
			UITheme.disc(c, Vector2(20, 22), 18, UITheme.NAVY)
			UITheme.text_c(c, UITheme.font(true, 800), Vector2(20, 22), count, 20, UITheme.YELLOW), Vector2(0, 50), false)
	var lab := UITheme.label(text, 28, 800, UITheme.NAVY, true)
	lab.anchor_right = 1
	lab.offset_bottom = 42
	c.add_child(lab)
	return c

func _fault_row(f: Dictionary) -> Control:
	var sev := clampi(int(f.get("severity", 0)), 0, 2)
	var col: Color = [UITheme.YELLOW, UITheme.ORANGE, UITheme.RED][sev]
	var detail := str(f.get("detail", ""))
	var tm := _fmt_time(float(f.get("time", 0.0)))
	var c := UITap.new(func(c: UITap) -> void:
		UITheme.rrect(c, Rect2(Vector2.ZERO, c.size), UITheme.WHITE, 10, 2, UITheme.NAVY)
		UITheme.rrect(c, Rect2(c.size.x - 16, 2, 14, c.size.y - 4), col, 0)
		c.draw_rect(Rect2(c.size.x - 18, 2, 2, c.size.y - 4), UITheme.NAVY)
		var chip := Rect2(14, c.size.y * 0.5 - 30, 112, 30)
		UITheme.rrect(c, chip, col, 8, 2, UITheme.NAVY)
		UITheme.text_c(c, UITheme.font(false, 700), chip.get_center(), Game.SEV_NAME[sev], 15, UITheme.WHITE if sev > 0 else UITheme.NAVY)
		UITheme.text_c(c, UITheme.font(true, 600), Vector2(70, c.size.y * 0.5 + 18), tm, 18, UITheme.INK_SOFT), Vector2(0, 80 if detail != "" else 60), false)
	var t := UITheme.label(str(f.get("title", "")), 22, 700, UITheme.NAVY, true)
	t.anchor_right = 1
	t.offset_left = 140; t.offset_right = -32; t.offset_top = 10; t.offset_bottom = 42
	t.clip_text = true
	c.add_child(t)
	if detail != "":
		var d := UITheme.label(detail, 17, 400, UITheme.INK_SOFT)
		d.anchor_right = 1
		d.offset_left = 140; d.offset_right = -32; d.offset_top = 42; d.offset_bottom = 70
		d.clip_text = true
		c.add_child(d)
	else:
		t.offset_top = 14; t.offset_bottom = 46
	return c

func _good_row(text: String) -> Control:
	var c := UITap.new(func(c: UITap) -> void:
		var m := Vector2(c.size.x - 18, c.size.y * 0.5)
		UITheme.disc(c, m, 14, UITheme.GREEN)
		UITheme.check(c, m, 16, UITheme.WHITE, 3.5), Vector2(0, 38), false)
	var lab := UITheme.label(text, 20, 500, UITheme.NAVY)
	lab.anchor_right = 1; lab.anchor_bottom = 1
	lab.offset_right = -46
	lab.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	lab.clip_text = true
	c.add_child(lab)
	return c

func _button(text: String, bg: Color, h: float) -> UITap:
	var b := UITap.new(func(c: UITap) -> void:
		var dy := 4.0 if c.down else 0.0
		if not c.down:
			UITheme.rrect(c, Rect2(0, 6, c.size.x, c.size.y - 6), UITheme.NAVY, 16)
		UITheme.rrect(c, Rect2(0, dy, c.size.x, c.size.y - 6), bg, 16, 3, UITheme.NAVY)
		UITheme.text_c(c, UITheme.font(true, 800), Vector2(c.size.x * 0.5, (c.size.y - 6) * 0.5 + dy), text, 26, UITheme.NAVY), Vector2(0, h))
	b.mouse_filter = Control.MOUSE_FILTER_STOP
	return b
