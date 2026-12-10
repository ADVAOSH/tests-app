class_name ExaminerRules
## Rule table of the examiner. sev: 0 = LIGHT, 1 = SEVERE, 2 = STOP (same order as Game.Sev).
## cd = cooldown in seconds before the same rule (same incident key) may be recorded again.

const TABLE: Dictionary = {
	&"speeding": {"title": "מהירות מעל המותר", "sev": 0, "cd": 25.0},
	&"speeding_severe": {"title": "מהירות מופרזת", "sev": 1, "cd": 30.0},
	&"too_slow": {"title": "נסיעה איטית מדי ללא סיבה", "sev": 0, "cd": 90.0},
	&"red_light": {"title": "מעבר באור אדום", "sev": 2, "cd": 8.0},
	&"yellow_light": {"title": "כניסה לצומת באור צהוב", "sev": 0, "cd": 8.0},
	&"stop_sign": {"title": "אי עצירה מלאה בתמרור עצור", "sev": 1, "cd": 8.0},
	&"stop_past_line": {"title": "עצירה אחרי קו העצירה", "sev": 0, "cd": 8.0},
	&"no_give_way": {"title": "אי מתן זכות קדימה", "sev": 1, "cd": 8.0},
	&"give_way_danger": {"title": "אי מתן זכות קדימה - סיכון", "sev": 2, "cd": 8.0},
	&"pedestrian_yield": {"title": "אי מתן זכות קדימה להולך רגל", "sev": 1, "cd": 10.0},
	&"pedestrian_danger": {"title": "סיכון הולך רגל במעבר חצייה", "sev": 2, "cd": 10.0},
	&"stop_on_crosswalk": {"title": "עצירה על מעבר חצייה", "sev": 0, "cd": 40.0},
	&"stop_in_junction": {"title": "עצירה בתוך הצומת", "sev": 0, "cd": 40.0},
	&"collision": {"title": "התנגשות", "sev": 2, "cd": 3.0},
	&"hit_pedestrian": {"title": "פגיעה בהולך רגל", "sev": 2, "cd": 3.0},
	&"kerb_touch": {"title": "נגיעה באבן השפה", "sev": 0, "cd": 6.0},
	&"cone_touch": {"title": "נגיעה בקונוס", "sev": 0, "cd": 6.0},
	&"parking_touch_car": {"title": "נגיעה ברכב חונה", "sev": 1, "cd": 6.0},
	&"off_road": {"title": "עלייה על המדרכה", "sev": 1, "cd": 15.0},
	&"oncoming_lane": {"title": "סטייה לנתיב הנגדי", "sev": 1, "cd": 20.0},
	&"wrong_way": {"title": "נסיעה נגד כיוון התנועה", "sev": 2, "cd": 20.0},
	&"wrong_lane_arrow": {"title": "פנייה מנתיב שלא מתאים לחץ", "sev": 0, "cd": 8.0},
	&"no_signal": {"title": "פנייה ללא איתות", "sev": 0, "cd": 6.0},
	&"no_signal_lane": {"title": "מעבר נתיב ללא איתות", "sev": 0, "cd": 6.0},
	&"no_mirror": {"title": "לא הסתכלת במראות", "sev": 0, "cd": 12.0},
	&"tailgating": {"title": "אי שמירת מרחק", "sev": 0, "cd": 45.0},
	&"keep_right": {"title": "אי היצמדות לימין", "sev": 0, "cd": 120.0},
	&"overtake_no_gap": {"title": "עקיפה מול תנועה נגדית", "sev": 1, "cd": 20.0},
	&"roundabout_exit_signal": {"title": "יציאה מכיכר ללא איתות", "sev": 0, "cd": 6.0},
	&"no_stopping": {"title": "עצירה במקום אסור", "sev": 0, "cd": 60.0},
	&"reverse_danger": {"title": "נסיעה לאחור מסוכנת", "sev": 1, "cd": 30.0},
	&"ignored_instructions": {"title": "התעלמות מהוראות הבוחן", "sev": 0, "cd": 9999.0},
	&"parking_on_line": {"title": "חנייה על קו הסימון", "sev": 0, "cd": 1.0},
	&"parking_outside": {"title": "חנייה מחוץ לסימון", "sev": 1, "cd": 1.0},
	&"parking_crooked": {"title": "הרכב לא ישר בחנייה", "sev": 0, "cd": 1.0},
	&"parking_far_from_kerb": {"title": "רחוק מדי מאבן השפה", "sev": 0, "cd": 1.0},
	&"parking_no_mirrors": {"title": "נסיעה לאחור בלי להסתכל", "sev": 0, "cd": 1.0},
	&"parking_incomplete": {"title": "החנייה לא הושלמה", "sev": 1, "cd": 1.0},
}

static func rule(id: StringName) -> Dictionary:
	return TABLE.get(id, {"title": String(id), "sev": 0, "cd": 10.0})
