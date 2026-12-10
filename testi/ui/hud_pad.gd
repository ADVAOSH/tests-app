class_name HudPad
extends Control
## One touch zone of the driving HUD. The HUD routes fingers to pads itself (true multi-touch),
## so pads ignore the normal GUI mouse path and only draw + hold state.

signal pressed_down
signal released

var kind: StringName = &""
var held := false
var active := false      ## toggle state (indicator on, gear selected)
var lit := true          ## blink phase for indicators
var text := ""
var value := 0.0         ## pedal travel 0..1

func _init(p_kind: StringName = &"", p_text: String = "") -> void:
	kind = p_kind
	text = p_text
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func press() -> void:
	held = true
	queue_redraw()
	pressed_down.emit()

func release() -> void:
	if not held:
		return
	held = false
	queue_redraw()
	released.emit()

func set_active(a: bool) -> void:
	if a != active:
		active = a
		queue_redraw()

func _draw() -> void:
	var r := Rect2(Vector2.ZERO, size)
	var c := size * 0.5
	match kind:
		&"gas", &"brake":
			var gas := kind == &"gas"
			var col := UITheme.GREEN if gas else UITheme.RED
			var dy := 6.0 if held else 0.0
			if not held:
				UITheme.rrect(self, Rect2(0, 8, size.x, size.y - 8), Color(UITheme.NAVY_DEEP, 0.9), 20)
			var face := Rect2(0, dy, size.x, size.y - 8)
			UITheme.pedal(self, face, col.darkened(0.18) if held else col, Color(1, 1, 1, 0.28), UITheme.WHITE)
			UITheme.text_c(self, UITheme.font(true, 800), Vector2(c.x, face.end.y - 30), text, 26, UITheme.WHITE)
		&"steer_l", &"steer_r":
			var rad := minf(size.x, size.y) * 0.5
			if not held:
				UITheme.disc(self, c + Vector2(0, 5), rad - 3, Color(UITheme.NAVY_DEEP, 0.9))
			var cc := c + Vector2(0, 3 if held else 0)
			UITheme.blue_disc(self, cc, rad - 4, UITheme.SIGN_BLUE.darkened(0.22) if held else UITheme.SIGN_BLUE)
			UITheme.arrow(self, cc, rad * 1.05, -PI * 0.5 if kind == &"steer_l" else PI * 0.5, UITheme.YELLOW if held else UITheme.WHITE)
		&"sig_l", &"sig_r":
			var on := active and lit
			UITheme.rrect(self, r, UITheme.AMBER if on else Color(UITheme.NAVY, 0.92), 16, 3, UITheme.AMBER if active else Color(UITheme.CREAM, 0.8))
			UITheme.arrow(self, c, size.y * 0.62, -PI * 0.5 if kind == &"sig_l" else PI * 0.5, UITheme.NAVY if on else UITheme.AMBER)
		&"gear":
			if active:
				UITheme.rrect(self, r.grow(-3), UITheme.YELLOW, 11)
			elif held:
				UITheme.rrect(self, r.grow(-3), UITheme.NAVY_SOFT, 11)
			UITheme.text_c(self, UITheme.font(true, 900), c, text, 32, UITheme.NAVY if active else UITheme.CREAM)
		&"recenter":
			var rad2 := minf(size.x, size.y) * 0.5
			UITheme.disc(self, c, rad2, Color(UITheme.CREAM, 0.85))
			UITheme.disc(self, c, rad2 - 3, UITheme.NAVY_SOFT if held else Color(UITheme.NAVY, 0.94))
			UITheme.recenter_icon(self, c, rad2 * 0.52, UITheme.YELLOW if active else UITheme.CREAM)
		&"pause":
			UITheme.rrect(self, r, UITheme.NAVY_SOFT if held else Color(UITheme.NAVY, 0.92), 16, 3, Color(UITheme.CREAM, 0.8))
			UITheme.pause_bars(self, c, size.y * 0.62, UITheme.CREAM)
		&"button":
			UITheme.rrect(self, r, UITheme.YELLOW.darkened(0.12) if held else UITheme.YELLOW, 12, 3, UITheme.NAVY)
			UITheme.text_c(self, UITheme.font(true, 700), c, text, 20, UITheme.NAVY)
		&"close":
			UITheme.cross(self, c, 22, Color(UITheme.CREAM, 0.9), 4.0)
