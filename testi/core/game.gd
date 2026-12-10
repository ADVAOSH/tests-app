extends Node
## Global game state (autoload "Game").

enum Sev { LIGHT, SEVERE, STOP }   ## טעות קלה / טעות חמורה / עצירת טסט
const SEV_NAME := ["טעות קלה", "טעות חמורה", "עצירת טסט"]

const MENU_SCENE := "res://ui/menu.tscn"
const DRIVE_SCENE := "res://drive/drive.tscn"

var settings := {
	"assist": true,      ## lane keeping + auto-turn by signal
	"gyro": true,        ## head-look with phone motion
	"sound": true,
	"quality": 1,        ## 0 low, 1 medium, 2 high
}
var sim_time := 0.0       ## seconds since the drive started (paused when tree paused)
var lesson: Dictionary = {}   ## current lesson (see core/lessons.gd)
var seed_value := 0
var last_summary: Dictionary = {}

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_load()

func _process(dt: float) -> void:
	if not get_tree().paused:
		sim_time += dt

func start_drive(lesson_id: StringName, p_seed: int = 0) -> void:
	lesson = Lessons.by_id(lesson_id)
	seed_value = p_seed if p_seed != 0 else int(Time.get_unix_time_from_system()) % 100000
	sim_time = 0.0
	Ctl.reset()
	get_tree().paused = false
	get_tree().change_scene_to_file(DRIVE_SCENE)

func go_menu() -> void:
	get_tree().paused = false
	get_tree().change_scene_to_file(MENU_SCENE)

func set_setting(key: String, value: Variant) -> void:
	settings[key] = value
	_save()

func _save() -> void:
	var f := FileAccess.open("user://settings.json", FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(settings))

func _load() -> void:
	if not FileAccess.file_exists("user://settings.json"): return
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string("user://settings.json"))
	if d is Dictionary:
		for k in d:
			if settings.has(k): settings[k] = d[k]
