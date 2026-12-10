extends Node3D
## One drive session: generates the world and wires every system together.

var map: RoadMap
var player: PlayerCar
var examiner: Examiner
var traffic: Traffic
var hud: Node
var _finished := false

func _ready() -> void:
	var lesson: Dictionary = Game.lesson if not Game.lesson.is_empty() else Lessons.ALL[0]
	Game.lesson = lesson
	map = WorldGen.generate(Game.seed_value, lesson.preset)
	add_child(RoadBuilder.build(map))
	add_child(Scenery.build(map, Game.seed_value))
	add_child(SignKit.build(map))
	var start_lane := map.start_lane
	var start_s := map.start_s
	if lesson.has("parking"):
		var st := _parking_start(lesson.parking)
		if not st.is_empty():
			start_lane = st.lane; start_s = st.s
	player = PlayerCar.new()
	add_child(player)
	player.setup(map, start_lane, start_s)
	traffic = Traffic.new()
	add_child(traffic)
	traffic.setup(map, player, Game.seed_value, float(lesson.get("traffic", 0.6)), bool(lesson.get("events", false)))
	examiner = Examiner.new()
	add_child(examiner)
	examiner.setup(map, player, lesson)
	hud = (load("res://ui/hud.tscn") as PackedScene).instantiate()
	add_child(hud)
	hud.call("setup", player, examiner)
	Bus.drive_finished.connect(_on_finished)
	Bus.quit_requested.connect(_on_quit)

## Start ~25 m before the target bay, on the nearest lane heading past it.
func _parking_start(kind: StringName) -> Dictionary:
	for b in map.bays:
		if b.target and b.kind == kind:
			var best := {}
			var bd := INF
			for l in map.lanes:
				if l.kind == &"connector" or l.kind == &"roundabout": continue
				var r := map.project_on(l.id, b.center)
				# parallel bays are on the driver's right
				if r.dist < bd and (kind != &"parallel" or r.lateral > 0.0):
					bd = r.dist; best = r
			if best.is_empty() or bd > 12.0: return {}
			return {"lane": best.lane, "s": maxf(best.s - 25.0, 2.0)}
	return {}

func _on_quit() -> void:
	_on_finished(examiner.summary())

func _on_finished(summary: Dictionary) -> void:
	if _finished: return
	_finished = true
	Game.last_summary = summary
	player.set_frozen(true)
	hud.queue_free()
	var rep: Node = (load("res://ui/report.tscn") as PackedScene).instantiate()
	add_child(rep)
	rep.call("show_summary", summary)
