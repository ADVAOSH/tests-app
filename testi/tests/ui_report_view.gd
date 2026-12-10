extends Control
## Visual test: report with a sample summary. Optional user arg after frame count: "pass".

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	Game.lesson = Lessons.by_id(&"junctions")
	var args := OS.get_cmdline_user_args()
	var ok := args.size() > 3 and args[3] == "pass"
	var faults: Array = [] if ok else [
		{"id": &"a", "severity": Game.Sev.LIGHT, "title": "לא אותת לפני פנייה", "detail": "מאותתים לפחות 3 שניות לפני הפנייה", "time": 42.0, "pos": Vector3.ZERO},
		{"id": &"b", "severity": Game.Sev.LIGHT, "title": "לא הסתכל במראה ימנית", "detail": "לפני פנייה ימינה בודקים מראה ושטח מת", "time": 97.0, "pos": Vector3.ZERO},
		{"id": &"c", "severity": Game.Sev.SEVERE, "title": "לא נעצר בקו העצירה", "detail": "בתמרור עצור עוצרים עצירה מלאה לפני הקו", "time": 163.0, "pos": Vector3.ZERO},
		{"id": &"d", "severity": Game.Sev.LIGHT, "title": "מהירות מעל המותר", "detail": "58 קמ\"ש באזור של 50", "time": 201.0, "pos": Vector3.ZERO},
	]
	var rep: Control = (load("res://ui/report.tscn") as PackedScene).instantiate()
	add_child(rep)
	rep.call("show_summary", {
		"passed": ok, "stopped": false, "light": 0 if ok else 3, "severe": 0 if ok else 1, "faults": faults,
		"duration": 368.0, "distance": 2140.0, "title": "צמתים וזכות קדימה",
		"good": ["נתת זכות קדימה להולכי רגל במעבר חצייה", "שמרת על מרחק מהרכב שלפניך", "עצרת באור אדום בזמן"],
	})
