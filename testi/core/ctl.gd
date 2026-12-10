extends Node
## Player input state (autoload "Ctl"). The HUD writes these, the PlayerCar reads them.
## Keyboard fallback is handled here (arrows/WASD, Q/E signals, R gear, mouse drag = look).

var throttle := 0.0        ## 0..1
var brake := 0.0           ## 0..1
var steer := 0.0           ## -1 (left) .. 1 (right)
var signal_dir := 0        ## -1 left, 0 off, 1 right
var gear: StringName = &"D"  ## &"D" | &"R" | &"P"
var look_drag := Vector2.ZERO  ## accumulated drag look offset in degrees (x = yaw, +right ; y = pitch)
var touch_throttle := 0.0
var touch_brake := 0.0
var touch_steer := 0.0

signal recenter_requested
signal gear_changed(gear: StringName)
signal signal_changed(dir: int)

func reset() -> void:
	throttle = 0.0; brake = 0.0; steer = 0.0; signal_dir = 0; gear = &"D"; look_drag = Vector2.ZERO
	touch_throttle = 0.0; touch_brake = 0.0; touch_steer = 0.0

func set_signal(d: int) -> void:
	d = clampi(d, -1, 1)
	if d == signal_dir: return
	signal_dir = d
	signal_changed.emit(d)

func toggle_signal(d: int) -> void:
	set_signal(0 if signal_dir == d else d)

func set_gear(g: StringName) -> void:
	if g == gear: return
	gear = g
	gear_changed.emit(g)

func recenter() -> void:
	look_drag = Vector2.ZERO
	recenter_requested.emit()

func _process(_dt: float) -> void:
	var kt := 1.0 if (Input.is_key_pressed(KEY_UP) or Input.is_key_pressed(KEY_W)) else 0.0
	var kb := 1.0 if (Input.is_key_pressed(KEY_DOWN) or Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_SPACE)) else 0.0
	var ks := 0.0
	if Input.is_key_pressed(KEY_LEFT) or Input.is_key_pressed(KEY_A): ks -= 1.0
	if Input.is_key_pressed(KEY_RIGHT) or Input.is_key_pressed(KEY_D): ks += 1.0
	throttle = maxf(kt, touch_throttle)
	brake = maxf(kb, touch_brake)
	steer = clampf(ks + touch_steer, -1.0, 1.0)

func _unhandled_key_input(e: InputEvent) -> void:
	if not e.pressed or e.echo: return
	match e.keycode:
		KEY_Q: toggle_signal(-1)
		KEY_E: toggle_signal(1)
		KEY_R: set_gear(&"R" if gear == &"D" else &"D")
		KEY_C: recenter()
