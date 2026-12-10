extends Control
## Driving HUD. Literal LTR layout (gas on the right like a real car), RTL Hebrew text.
## Touch is routed per finger in _input(), so gas + steering + look-drag work at the same time.

const LOOK_DEG_PER_PX := 0.22
const LOOK_NAMES := {
	&"mirror_center": "מראה פנימית", &"mirror_left": "מראה שמאלית", &"mirror_right": "מראה ימנית",
	&"shoulder_left": "שטח מת משמאל", &"shoulder_right": "שטח מת מימין", &"rear": "מבט לאחור",
}

## Set before setup() to show the motion hint even if it was already seen (used by tests).
var force_hint := false

var _player: Node3D = null
var _examiner: Node = null
var _map: Object = null
var _safe: Control
var _pads: Array[HudPad] = []
var _fingers: Dictionary = {}      # finger index -> HudPad, or null for a look-drag finger
var _gas: HudPad
var _brake: HudPad
var _steer_l: HudPad
var _steer_r: HudPad
var _sig_l: HudPad
var _sig_r: HudPad
var _recenter: HudPad
var _gear_pads: Dictionary = {}
var _speedo: UITap
var _shown_speed := -1
var _limit := 0
var _banner: PanelContainer
var _banner_text: Label
var _banner_icon: UITap
var _banner_kind: StringName = &"info"
var _banner_tween: Tween
var _check_panel: PanelContainer
var _check_box: VBoxContainer
var _toasts: VBoxContainer
var _stop_band: PanelContainer
var _stop_title: Label
var _pip: Control
var _pip_tex: TextureRect
var _hint: Control
var _chip: PanelContainer
var _chip_label: Label
var _overlay: Control
var _blink_t := 0.0
var _has_look := false
var _has_cam := false

func _ready() -> void:
	layout_direction = Control.LAYOUT_DIRECTION_LTR
	theme = UITheme.theme()
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	process_mode = Node.PROCESS_MODE_ALWAYS
	_build()
	_apply_safe_area()
	get_viewport().size_changed.connect(_apply_safe_area)
	Bus.instruction.connect(_on_instruction)
	Bus.checklist_changed.connect(_on_checklist)
	Bus.fault_recorded.connect(_on_fault)
	Ctl.gear_changed.connect(func(_g: StringName) -> void: _sync_gear())
	_sync_gear()

func setup(player: Node3D, examiner: Node) -> void:
	_player = player
	_examiner = examiner
	_map = null
	for src: Object in [examiner, player]:
		if src != null and _map == null:
			var m: Variant = src.get("map")
			if m is Object:
				_map = m
	_has_look = player != null and player.has_method("look_target")
	_has_cam = player != null and player.has_method("reverse_camera_texture")
	_maybe_show_hint()

func _exit_tree() -> void:
	Ctl.touch_throttle = 0.0
	Ctl.touch_brake = 0.0
	Ctl.touch_steer = 0.0

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_WM_WINDOW_FOCUS_OUT:
		_release_all()

# ------------------------------------------------------------- layout ----

func _place(c: Control, ax: float, ay: float, x: float, y: float, w: float, h: float) -> void:
	c.anchor_left = ax; c.anchor_right = ax; c.anchor_top = ay; c.anchor_bottom = ay
	c.offset_left = x; c.offset_top = y; c.offset_right = x + w; c.offset_bottom = y + h

func _pad(parent: Control, kind: StringName, text: String = "") -> HudPad:
	var p := HudPad.new(kind, text)
	parent.add_child(p)
	_pads.append(p)
	return p

func _apply_safe_area() -> void:
	var m := UITheme.safe_margins(get_viewport())
	_safe.offset_left = m.x + 20.0
	_safe.offset_top = m.y + 16.0
	_safe.offset_right = -(m.z + 20.0)
	_safe.offset_bottom = -(m.w + 16.0)

func _build() -> void:
	_safe = Control.new()
	_safe.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_safe.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_safe)

	# pedals (right)
	_gas = _pad(_safe, &"gas", "גז")
	_place(_gas, 1, 1, -136, -204, 136, 204)
	_brake = _pad(_safe, &"brake", "בלם")
	_place(_brake, 1, 1, -310, -150, 158, 150)
	# steering (left)
	_steer_l = _pad(_safe, &"steer_l")
	_place(_steer_l, 0, 1, 0, -136, 136, 136)
	_steer_r = _pad(_safe, &"steer_r")
	_place(_steer_r, 0, 1, 152, -136, 136, 136)
	# indicators, one per side
	_sig_l = _pad(_safe, &"sig_l")
	_place(_sig_l, 0, 1, 12, -228, 112, 72)
	_sig_l.pressed_down.connect(func() -> void: Ctl.toggle_signal(-1))
	_sig_r = _pad(_safe, &"sig_r")
	_place(_sig_r, 1, 1, -124, -292, 112, 72)
	_sig_r.pressed_down.connect(func() -> void: Ctl.toggle_signal(1))

	# gear plate + recentre (bottom centre)
	var gear_bg := UITap.new(func(c: UITap) -> void:
		UITheme.rrect(c, Rect2(Vector2.ZERO, c.size), Color(UITheme.NAVY, 0.94), 16, 3, Color(UITheme.CREAM, 0.8)), Vector2.ZERO, false)
	_safe.add_child(gear_bg)
	_place(gear_bg, 0.5, 1, -150, -74, 216, 74)
	var gi := 0
	for g: StringName in [&"P", &"R", &"D"]:
		var gp := _pad(gear_bg, &"gear", String(g))
		gp.position = Vector2(6 + gi * 68, 4)
		gp.size = Vector2(68, 66)
		gp.pressed_down.connect(func() -> void: Ctl.set_gear(g))
		_gear_pads[g] = gp
		gi += 1
	_recenter = _pad(_safe, &"recenter")
	_place(_recenter, 0.5, 1, 80, -72, 70, 70)
	_recenter.pressed_down.connect(func() -> void: Ctl.recenter())

	# pause (top-left)
	var pause := _pad(_safe, &"pause")
	_place(pause, 0, 0, 0, 0, 68, 64)
	pause.pressed_down.connect(_open_pause)

	# speedometer + limit sign (top-right)
	_speedo = UITap.new(_draw_speedo, Vector2.ZERO, false)
	_safe.add_child(_speedo)
	_place(_speedo, 1, 0, -236, 0, 236, 96)

	# examiner banner (top centre)
	var bc := CenterContainer.new()
	bc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bc.anchor_left = 0.0; bc.anchor_right = 1.0
	bc.offset_left = 80; bc.offset_right = -246; bc.offset_top = 0; bc.offset_bottom = 72
	_safe.add_child(bc)
	_banner = PanelContainer.new()
	_banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var bs := UITheme.box(Color(UITheme.NAVY, 0.96), 18, 3, UITheme.WHITE, 4, Color(UITheme.NAVY_DEEP, 0.6))
	bs.content_margin_left = 24; bs.content_margin_right = 9; bs.content_margin_top = 8; bs.content_margin_bottom = 8
	_banner.add_theme_stylebox_override("panel", bs)
	bc.add_child(_banner)
	var bh := HBoxContainer.new()
	bh.add_theme_constant_override("separation", 12)
	bh.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_banner.add_child(bh)
	_banner_text = UITheme.label("", 27, 700, UITheme.WHITE, true)
	bh.add_child(_banner_text)
	var who := UITheme.label("הבוחן", 17, 700, UITheme.YELLOW)
	who.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	who.size_flags_vertical = Control.SIZE_FILL
	bh.add_child(who)
	_banner_icon = UITap.new(_draw_banner_icon, Vector2(52, 52), false)
	bh.add_child(_banner_icon)
	_banner.modulate.a = 0.0

	# checklist (left, under pause)
	_check_panel = PanelContainer.new()
	_check_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var cs := UITheme.box(Color(UITheme.NAVY, 0.92), 16, 0)
	cs.content_margin_left = 16; cs.content_margin_right = 16; cs.content_margin_top = 12; cs.content_margin_bottom = 14
	cs.border_width_right = 6
	cs.border_color = UITheme.YELLOW
	_check_panel.add_theme_stylebox_override("panel", cs)
	_safe.add_child(_check_panel)
	_check_panel.anchor_left = 0; _check_panel.anchor_right = 0
	_check_panel.offset_left = 0; _check_panel.offset_top = 80; _check_panel.offset_right = 280
	_check_panel.custom_minimum_size = Vector2(280, 0)
	_check_box = VBoxContainer.new()
	_check_box.add_theme_constant_override("separation", 6)
	_check_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_check_panel.add_child(_check_box)
	_check_panel.visible = false

	# fault toasts (under the banner)
	_toasts = VBoxContainer.new()
	_toasts.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toasts.add_theme_constant_override("separation", 8)
	_toasts.anchor_left = 0.5; _toasts.anchor_right = 0.5
	_toasts.offset_left = -250 - 83; _toasts.offset_right = 250 - 83; _toasts.offset_top = 84
	_safe.add_child(_toasts)

	# test-stop band (full width, ignores side margins on purpose)
	_stop_band = PanelContainer.new()
	_stop_band.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var ss := UITheme.box(UITheme.RED, 0)
	ss.border_width_top = 5; ss.border_width_bottom = 5; ss.border_color = UITheme.WHITE
	ss.content_margin_top = 14; ss.content_margin_bottom = 16
	_stop_band.add_theme_stylebox_override("panel", ss)
	_stop_band.anchor_left = 0; _stop_band.anchor_right = 1
	_stop_band.offset_top = 200
	add_child(_stop_band)
	var sv := VBoxContainer.new()
	sv.add_theme_constant_override("separation", -4)
	_stop_band.add_child(sv)
	var st := UITheme.label("עצירת טסט", 46, 900, UITheme.WHITE, true)
	st.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sv.add_child(st)
	_stop_title = UITheme.label("", 24, 600, UITheme.WHITE)
	_stop_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sv.add_child(_stop_title)
	_stop_band.visible = false

	# reverse camera picture-in-picture
	_pip = UITap.new(func(c: UITap) -> void:
		UITheme.rrect(c, Rect2(Vector2.ZERO, c.size), UITheme.NAVY, 14, 0)
		var tag := Rect2(c.size.x - 138, c.size.y - 34, 132, 28)
		UITheme.text_c(c, UITheme.font(true, 700), tag.get_center(), "מצלמת רוורס", 16, UITheme.YELLOW), Vector2.ZERO, false)
	_safe.add_child(_pip)
	_place(_pip, 0.5, 1, -170, -370, 340, 232)
	_pip_tex = TextureRect.new()
	_pip_tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_pip_tex.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	_pip_tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_pip_tex.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_pip_tex.offset_left = 5; _pip_tex.offset_top = 5; _pip_tex.offset_right = -5; _pip_tex.offset_bottom = -37
	_pip_tex.clip_contents = true
	_pip.add_child(_pip_tex)
	_pip.visible = false

	# what the driver is looking at
	_chip = PanelContainer.new()
	_chip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_chip.add_theme_stylebox_override("panel", UITheme.pad(UITheme.box(UITheme.CREAM, 10, 3, UITheme.NAVY), 14, 3))
	_chip_label = UITheme.label("", 19, 700, UITheme.NAVY, true)
	_chip_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_chip.add_child(_chip_label)
	var cc := CenterContainer.new()
	cc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cc.anchor_left = 0; cc.anchor_right = 1; cc.anchor_top = 1; cc.anchor_bottom = 1
	cc.offset_top = -126; cc.offset_bottom = -86
	_safe.add_child(cc)
	cc.add_child(_chip)
	_chip.visible = false

	_build_hint()
	_build_overlay()

func _build_hint() -> void:
	_hint = UITap.new(func(c: UITap) -> void:
		UITheme.rrect(c, Rect2(0, 5, c.size.x, c.size.y - 5), Color(UITheme.NAVY_DEEP, 0.7), 18)
		UITheme.rrect(c, Rect2(0, 0, c.size.x, c.size.y - 5), UITheme.NAVY, 18, 3, UITheme.YELLOW)
		UITheme.phone_tilt(c, Vector2(c.size.x - 50, (c.size.y - 5) * 0.5), 44, UITheme.CREAM, UITheme.YELLOW), Vector2.ZERO, false)
	_safe.add_child(_hint)
	_place(_hint, 0.5, 1, -306, -226, 600, 83)
	var lab := UITheme.label("הזיזו את הטלפון כדי להסתכל במראות", 20, 700, UITheme.WHITE, true)
	lab.anchor_right = 1; lab.anchor_bottom = 1
	lab.offset_left = 176; lab.offset_right = -88; lab.offset_bottom = -5
	lab.clip_text = true
	lab.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_hint.add_child(lab)
	var ok := _pad(_hint, &"button", "הבנתי")
	ok.name = "Ok"
	ok.position = Vector2(58, 11)
	ok.size = Vector2(110, 56)
	ok.pressed_down.connect(_hint_accept)
	var x := _pad(_hint, &"close")
	x.position = Vector2(4, 9)
	x.size = Vector2(56, 60)
	x.pressed_down.connect(_hint_dismiss)
	_hint.visible = false

func _build_overlay() -> void:
	_overlay = ColorRect.new()
	(_overlay as ColorRect).color = Color(UITheme.NAVY_DEEP, 0.86)
	_overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_overlay.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(_overlay)
	var cc := CenterContainer.new()
	cc.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_overlay.add_child(cc)
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", UITheme.pad(UITheme.box(UITheme.CREAM, 22, 4, UITheme.NAVY, 8, UITheme.NAVY_DEEP), 30, 24))
	panel.custom_minimum_size = Vector2(470, 0)
	cc.add_child(panel)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	panel.add_child(v)
	var title := UITheme.label("עצרנו בצד", 44, 900, UITheme.NAVY, true)
	v.add_child(title)
	v.add_child(UITap.new(func(c: UITap) -> void:
		UITheme.kerb(c, Rect2(0, 2, c.size.x, 8), UITheme.RED, UITheme.WHITE, 22.0)
		c.draw_rect(Rect2(0, 2, c.size.x, 8), UITheme.NAVY, false, 2.0), Vector2(0, 16), false))
	var defs := [
		["ממשיכים לנסוע", UITheme.YELLOW, UITheme.NAVY, _resume],
		["סיום הנסיעה וקבלת טופס", UITheme.WHITE, UITheme.NAVY, _end_drive],
		["חזרה לתפריט", UITheme.WHITE, UITheme.NAVY, _to_menu],
	]
	for d: Array in defs:
		var bg: Color = d[1]
		var fg: Color = d[2]
		var txt: String = d[0]
		var b := UITap.new(func(c: UITap) -> void:
			var dy := 4.0 if c.down else 0.0
			if not c.down:
				UITheme.rrect(c, Rect2(0, 5, c.size.x, c.size.y - 5), UITheme.NAVY, 16)
			UITheme.rrect(c, Rect2(0, dy, c.size.x, c.size.y - 5), bg, 16, 3, UITheme.NAVY)
			UITheme.text_c(c, UITheme.font(true, 700), Vector2(c.size.x * 0.5, (c.size.y - 5) * 0.5 + dy), txt, 24, fg), Vector2(0, 73))
		b.mouse_filter = Control.MOUSE_FILTER_STOP
		b.tapped.connect(d[3] as Callable)
		v.add_child(b)
	_overlay.visible = false

# -------------------------------------------------------------- input ----

func _pad_at(pos: Vector2) -> HudPad:
	for i in range(_pads.size() - 1, -1, -1):
		var p := _pads[i]
		if p.is_visible_in_tree() and p.get_global_rect().grow(6.0).has_point(pos):
			return p
	return null

func _input(e: InputEvent) -> void:
	if _overlay.visible:
		return
	if e is InputEventScreenTouch:
		var t := e as InputEventScreenTouch
		if t.pressed:
			var p := _pad_at(t.position)
			_fingers[t.index] = p
			if p != null:
				p.press()
				get_viewport().set_input_as_handled()
		elif _fingers.has(t.index):
			var held: HudPad = _fingers[t.index]
			_fingers.erase(t.index)
			if held != null and not _fingers.values().has(held):
				held.release()
	elif e is InputEventScreenDrag:
		var d := e as InputEventScreenDrag
		if _fingers.has(d.index) and _fingers[d.index] == null:
			var k := LOOK_DEG_PER_PX * 1280.0 / maxf(size.x, 1.0)
			Ctl.look_drag.x = clampf(Ctl.look_drag.x + d.relative.x * k, -120.0, 120.0)
			Ctl.look_drag.y = clampf(Ctl.look_drag.y - d.relative.y * k, -30.0, 30.0)

func _release_all() -> void:
	_fingers.clear()
	for p in _pads:
		p.release()

func _process(dt: float) -> void:
	if get_tree().paused:
		return
	# pedals and steering: quick ramps so taps feel soft but holds are immediate
	Ctl.touch_throttle = move_toward(Ctl.touch_throttle, 1.0 if _gas.held else 0.0, dt * (4.0 if _gas.held else 8.0))
	Ctl.touch_brake = move_toward(Ctl.touch_brake, 1.0 if _brake.held else 0.0, dt * 9.0)
	var st := (1.0 if _steer_r.held else 0.0) - (1.0 if _steer_l.held else 0.0)
	Ctl.touch_steer = move_toward(Ctl.touch_steer, st, dt * (5.0 if st != 0.0 else 7.0))

	# indicators
	_blink_t = fmod(_blink_t + dt, 0.72)
	var lit := _blink_t < 0.4
	for pair: Array in [[_sig_l, -1], [_sig_r, 1]]:
		var sp: HudPad = pair[0]
		sp.set_active(Ctl.signal_dir == int(pair[1]))
		if sp.active and sp.lit != lit:
			sp.lit = lit
			sp.queue_redraw()
	_recenter.set_active(Ctl.look_drag.length_squared() > 4.0)

	if _player == null or not is_instance_valid(_player):
		return
	var sv: Variant = _player.get("speed")
	var kmh := int(round(absf(float(sv)) * 3.6)) if (sv is float or sv is int) else 0
	var lim := _read_limit()
	if kmh != _shown_speed or lim != _limit:
		_shown_speed = kmh
		_limit = lim
		_speedo.queue_redraw()

	if _has_look:
		var target: StringName = _player.call("look_target")
		var nm: String = LOOK_NAMES.get(target, "")
		_chip.visible = nm != ""
		if nm != "" and _chip_label.text != nm:
			_chip_label.text = nm

	var show_pip := false
	if _has_cam and Ctl.gear == &"R":
		var tex: Variant = _player.call("reverse_camera_texture")
		if tex is Texture2D:
			_pip_tex.texture = tex
			_pip_tex.flip_h = true
			show_pip = true
	if _pip.visible != show_pip:
		_pip.visible = show_pip
	if show_pip and _hint.visible:
		_hint_dismiss()

func _read_limit() -> int:
	if _map == null:
		return 0
	var lane: Variant = _player.get("lane")
	if not (lane is Dictionary) or not (lane as Dictionary).has("lane"):
		return _limit
	var id := int((lane as Dictionary)["lane"])
	var lanes: Variant = _map.get("lanes")
	if lanes is Array and id >= 0 and id < (lanes as Array).size():
		var l: Variant = (lanes as Array)[id]
		if l is Object:
			var v: Variant = (l as Object).get("speed_limit")
			if v is int or v is float:
				return int(v)
	return _limit

func _sync_gear() -> void:
	for g: StringName in _gear_pads:
		(_gear_pads[g] as HudPad).set_active(Ctl.gear == g)

# ------------------------------------------------------------ drawing ----

func _draw_speedo(c: UITap) -> void:
	var plate := Rect2(c.size.x - 136, 0, 136, 92)
	UITheme.rrect(c, Rect2(plate.position + Vector2(0, 4), plate.size), Color(UITheme.NAVY_DEEP, 0.6), 18)
	UITheme.rrect(c, plate, Color(UITheme.NAVY, 0.96), 18, 3, UITheme.WHITE)
	var over := _limit > 0 and _shown_speed > _limit + 3
	UITheme.text_c(c, UITheme.font(true, 800), Vector2(plate.get_center().x, 36), str(maxi(_shown_speed, 0)), 50, UITheme.YELLOW if not over else Color("ff7a70"))
	UITheme.text_c(c, UITheme.font(false, 700), Vector2(plate.get_center().x, 73), "קמ\"ש", 17, UITheme.CREAM)
	if _limit > 0:
		UITheme.sign_disc(c, Vector2(c.size.x - 136 - 14 - 42, 46), 42, str(_limit), true)

func _draw_banner_icon(c: UITap) -> void:
	var m := c.size * 0.5
	var r := minf(c.size.x, c.size.y) * 0.5
	match _banner_kind:
		&"turn_left", &"turn_right":
			UITheme.blue_disc(c, m, r)
			UITheme.turn_arrow(c, m, r * 1.1, _banner_kind == &"turn_left", UITheme.WHITE)
		&"straight":
			UITheme.blue_disc(c, m, r)
			UITheme.arrow(c, m, r * 1.2, 0.0, UITheme.WHITE)
		&"park":
			UITheme.blue_disc(c, m, r)
			UITheme.text_c(c, UITheme.font(true, 900), m, "P", int(r * 1.15), UITheme.WHITE)
		&"praise":
			UITheme.blue_disc(c, m, r, UITheme.GREEN)
			UITheme.check(c, m, r * 1.0, UITheme.WHITE, 5.0)
		_:
			UITheme.disc(c, m, r, UITheme.YELLOW)
			UITheme.text_c(c, UITheme.font(true, 900), m, "!", int(r * 1.2), UITheme.NAVY)

# ------------------------------------------------------------- events ----

func _on_instruction(text: String, kind: StringName) -> void:
	_banner_kind = kind
	_banner_text.text = text
	_banner_text.add_theme_font_size_override("font_size", 27 if text.length() <= 30 else 22)
	_banner_icon.queue_redraw()
	if _banner_tween:
		_banner_tween.kill()
	_banner_tween = create_tween()
	_banner_tween.tween_property(_banner, "modulate:a", 1.0, 0.18)
	_banner_tween.tween_interval(7.0 if kind != &"praise" else 3.5)
	_banner_tween.tween_property(_banner, "modulate:a", 0.0, 0.7)

func _on_checklist(title: String, items: Array) -> void:
	for ch in _check_box.get_children():
		_check_box.remove_child(ch)
		ch.queue_free()
	if items.is_empty():
		_check_panel.visible = false
		return
	_check_panel.visible = true
	_check_box.add_child(UITheme.label(title, 21, 700, UITheme.YELLOW, true))
	for it: Variant in items:
		if not (it is Dictionary):
			continue
		var done: bool = (it as Dictionary).get("done", false)
		var row := UITap.new(func(c: UITap) -> void:
			var m := Vector2(c.size.x - 15, c.size.y * 0.5)
			if done:
				UITheme.disc(c, m, 13, UITheme.GREEN)
				UITheme.check(c, m, 15, UITheme.WHITE, 3.5)
			else:
				c.draw_arc(m, 11.5, 0, TAU, 28, Color(UITheme.CREAM, 0.75), 3.0, true), Vector2(0, 32), false)
		var lab := UITheme.label(str((it as Dictionary).get("text", "")), 19, 600 if not done else 500, UITheme.WHITE if not done else Color(UITheme.CREAM, 0.7))
		lab.anchor_right = 1; lab.anchor_bottom = 1
		lab.offset_right = -40
		lab.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		lab.clip_text = true
		row.add_child(lab)
		_check_box.add_child(row)
	_check_panel.reset_size()

func _on_fault(fault: Dictionary) -> void:
	var sev := int(fault.get("severity", Game.Sev.LIGHT))
	var title := str(fault.get("title", ""))
	var detail := str(fault.get("detail", ""))
	if sev == Game.Sev.STOP:
		_stop_title.text = title if detail == "" else "%s · %s" % [title, detail]
		_stop_band.visible = true
		_stop_band.modulate.a = 1.0
		var tw := create_tween()
		tw.tween_interval(4.5)
		tw.tween_property(_stop_band, "modulate:a", 0.0, 0.6)
		tw.tween_callback(func() -> void: _stop_band.visible = false)
		return
	var severe := sev == Game.Sev.SEVERE
	var bg := UITheme.ORANGE if severe else UITheme.YELLOW
	var fg := UITheme.WHITE if severe else UITheme.NAVY
	var p := PanelContainer.new()
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sb := UITheme.box(bg, 14, 3, UITheme.NAVY, 4, Color(UITheme.NAVY_DEEP, 0.6))
	sb.content_margin_left = 18; sb.content_margin_right = 18; sb.content_margin_top = 7; sb.content_margin_bottom = 9
	p.add_theme_stylebox_override("panel", sb)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", -3)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(v)
	var head := UITheme.label("%s · %s" % [Game.SEV_NAME[clampi(sev, 0, 2)], title], 21, 700, fg, true)
	head.clip_text = true
	v.add_child(head)
	if detail != "":
		var dl := UITheme.label(detail, 17, 500, fg)
		dl.clip_text = true
		v.add_child(dl)
	_toasts.add_child(p)
	while _toasts.get_child_count() > 2:
		var old := _toasts.get_child(0)
		_toasts.remove_child(old)
		old.queue_free()
	p.modulate.a = 0.0
	var tw2 := p.create_tween()
	tw2.tween_property(p, "modulate:a", 1.0, 0.15)
	tw2.tween_interval(3.6)
	tw2.tween_property(p, "modulate:a", 0.0, 0.5)
	tw2.tween_callback(p.queue_free)

# --------------------------------------------------------------- hint ----

func _hint_seen() -> bool:
	var cf := ConfigFile.new()
	if cf.load("user://ui_state.cfg") != OK:
		return false
	return bool(cf.get_value("hints", "motion", false))

func _maybe_show_hint() -> void:
	var wants := bool(Game.settings.get("gyro", true)) and not _hint_seen()
	if not (wants or force_hint):
		return
	var ok := _hint.get_node("Ok") as HudPad
	ok.text = "הפעלה" if (_player != null and _player.has_method("request_motion_permission")) else "הבנתי"
	_hint.visible = true

func _hint_accept() -> void:
	if _player != null and is_instance_valid(_player) and _player.has_method("request_motion_permission"):
		_player.call("request_motion_permission")
	_hint_dismiss()

func _hint_dismiss() -> void:
	_hint.visible = false
	var cf := ConfigFile.new()
	cf.set_value("hints", "motion", true)
	cf.save("user://ui_state.cfg")

# -------------------------------------------------------------- pause ----

func _open_pause() -> void:
	_release_all()
	Ctl.touch_throttle = 0.0
	Ctl.touch_brake = 0.0
	Ctl.touch_steer = 0.0
	_overlay.visible = true
	get_tree().paused = true

func _resume() -> void:
	_overlay.visible = false
	get_tree().paused = false

func _end_drive() -> void:
	_overlay.visible = false
	get_tree().paused = false
	Bus.quit_requested.emit()

func _to_menu() -> void:
	get_tree().paused = false
	Game.go_menu()
