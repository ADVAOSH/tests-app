class_name UITap
extends Control
## Code-drawn control. `draw_fn(self)` paints it; when `interactive`, emits `tapped` on a clean
## tap (works inside a ScrollContainer: a drag/scroll cancels the tap).

signal tapped

var draw_fn: Callable
var interactive := true
var down := false
var data: Variant = null
var _press_pos := Vector2.ZERO
var _press_gpos := Vector2.ZERO

func _init(p_draw: Callable = Callable(), p_min: Vector2 = Vector2.ZERO, p_interactive: bool = true) -> void:
	draw_fn = p_draw
	custom_minimum_size = p_min
	interactive = p_interactive
	mouse_filter = Control.MOUSE_FILTER_PASS if p_interactive else Control.MOUSE_FILTER_IGNORE
	layout_direction = Control.LAYOUT_DIRECTION_LTR

func _draw() -> void:
	if draw_fn.is_valid():
		draw_fn.call(self)

func _gui_input(e: InputEvent) -> void:
	if not interactive:
		return
	if e is InputEventMouseButton and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		var mb := e as InputEventMouseButton
		if mb.pressed:
			down = true
			_press_pos = mb.global_position
			_press_gpos = global_position
			queue_redraw()
		elif down:
			down = false
			queue_redraw()
			var clean := mb.global_position.distance_to(_press_pos) < 16.0 and global_position.distance_to(_press_gpos) < 4.0
			if clean and Rect2(Vector2.ZERO, size).has_point(mb.position):
				tapped.emit()
	elif e is InputEventMouseMotion and down:
		if (e as InputEventMouseMotion).global_position.distance_to(_press_pos) > 16.0 or global_position.distance_to(_press_gpos) > 4.0:
			down = false
			queue_redraw()

func _notification(what: int) -> void:
	if what == NOTIFICATION_MOUSE_EXIT and down:
		down = false
		queue_redraw()
