extends Control
## Visual test: HUD over a flat background with a fake player and fake Bus emissions.
## Optional user arg after the frame count: "pause" | "stop" | "reverse".

class FakeLane:
	var speed_limit := 50

class FakeMap:
	var lanes: Array = []

class FakePlayer extends Node3D:
	var speed := 8.9
	var gear: StringName = &"D"
	var signal_dir := 1
	var lane: Dictionary = {"lane": 0, "s": 10.0, "lateral": 0.0}
	var map: FakeMap = FakeMap.new()
	var cam_tex: Texture2D = null
	func look_target() -> StringName:
		return &"mirror_right"
	func reverse_camera_texture() -> Texture2D:
		return cam_tex
	func request_motion_permission() -> void:
		print("motion permission requested")

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.color = Color("7d93ad")
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)
	var road := ColorRect.new()
	road.color = Color("4a4f5a")
	road.anchor_right = 1.0; road.anchor_top = 0.55; road.anchor_bottom = 1.0
	road.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(road)
	var player := FakePlayer.new()
	player.map.lanes = [FakeLane.new()]
	add_child(player)
	var mode := ""
	var args := OS.get_cmdline_user_args()
	if args.size() > 3:
		mode = args[3]
	var hud: Control = (load("res://ui/hud.tscn") as PackedScene).instantiate()
	hud.set("force_hint", mode == "")
	add_child(hud)
	Ctl.reset()
	if mode == "reverse":
		var img := Image.create(32, 18, false, Image.FORMAT_RGB8)
		img.fill(Color("56627a"))
		player.cam_tex = ImageTexture.create_from_image(img)
		Ctl.set_gear(&"R")
		player.speed = -1.2
	hud.call("setup", player, null)
	Ctl.set_signal(1)
	await get_tree().process_frame
	Bus.instruction.emit("בצומת הבא פנה ימינה", &"turn_right")
	Bus.checklist_changed.emit("בדיקות לפני פנייה", [
		{"text": "מראה פנימית", "done": true},
		{"text": "מראה ימנית", "done": true},
		{"text": "שטח מת מימין", "done": false},
		{"text": "איתות ימינה", "done": true},
	])
	Bus.fault_recorded.emit({"id": &"no_signal", "severity": Game.Sev.LIGHT, "title": "לא אותת לפני פנייה", "detail": "מאותתים לפחות 3 שניות לפני הפנייה", "time": 42.0, "pos": Vector3.ZERO})
	if mode == "stop" or mode == "reverse":
		Bus.fault_recorded.emit({"id": &"x", "severity": Game.Sev.SEVERE, "title": "לא נעצר בקו העצירה", "detail": "בתמרור עצור עוצרים עצירה מלאה", "time": 50.0, "pos": Vector3.ZERO})
	if mode == "stop":
		Bus.fault_recorded.emit({"id": &"red", "severity": Game.Sev.STOP, "title": "מעבר באור אדום", "detail": "", "time": 61.0, "pos": Vector3.ZERO})
	if mode == "pause":
		hud.call("_open_pause")
