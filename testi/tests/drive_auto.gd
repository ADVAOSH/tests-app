extends Node
## Test wrapper: runs the drive scene with auto throttle. args via env: LESSON, SEED, LOOK, GAS
func _ready() -> void:
	Game.lesson = Lessons.by_id(StringName(OS.get_environment("LESSON") if OS.has_environment("LESSON") else "mock_test"))
	Game.seed_value = int(OS.get_environment("SEED")) if OS.has_environment("SEED") else 3
	Game.sim_time = 0.0
	Ctl.reset()
	add_child((load("res://drive/drive.tscn") as PackedScene).instantiate())
	Bus.fault_recorded.connect(func(f: Dictionary) -> void: print("FAULT ", f.id, " ", f.title))
	Bus.instruction.connect(func(t: String, k: StringName) -> void: print("INSTR ", t))
func _process(_dt: float) -> void:
	var gas := float(OS.get_environment("GAS")) if OS.has_environment("GAS") else 0.35
	Ctl.touch_throttle = gas
	if OS.has_environment("LOOK"): Ctl.look_drag.x = float(OS.get_environment("LOOK"))
