class_name Lessons
## Lesson catalogue. preset is passed to WorldGen.generate(seed, preset).
## focus lists the rule families the examiner stresses; minutes = target drive length (0 = until done).

const ALL: Array[Dictionary] = [
	{"id": &"first_drive", "title": "נסיעה ראשונה", "desc": "רחוב שקט, מעבר חצייה ותמרור עצור. מתרגלים הסתכלות במראות ואיתות.", "preset": &"quiet", "minutes": 4, "traffic": 0.3, "events": false},
	{"id": &"junctions", "title": "צמתים וזכות קדימה", "desc": "עצור, האט ותן זכות קדימה, רמזורים וימין קודם.", "preset": &"junctions", "minutes": 6, "traffic": 0.6, "events": false},
	{"id": &"roundabouts", "title": "כיכרות", "desc": "כניסה, זכות קדימה בתוך הכיכר ואיתות ביציאה.", "preset": &"roundabout", "minutes": 5, "traffic": 0.6, "events": false},
	{"id": &"lanes", "title": "נתיבים וחצים", "desc": "נתיבים מתפצלים, חץ פנייה בלבד, נתיב שמצטמצם ועקיפת רכב עומד.", "preset": &"lanes", "minutes": 6, "traffic": 0.7, "events": true},
	{"id": &"park_parallel", "title": "חנייה במקביל", "desc": "חנייה ברוורס בין שני רכבים, עם מצלמת רוורס.", "preset": &"parking", "minutes": 0, "traffic": 0.1, "events": false, "parking": &"parallel"},
	{"id": &"park_perp", "title": "חנייה בניצב", "desc": "כניסה לחנייה במגרש ויציאה ממנה ברוורס.", "preset": &"parking", "minutes": 0, "traffic": 0.1, "events": false, "parking": &"perpendicular"},
	{"id": &"surprises", "title": "הפתעות בדרך", "desc": "משאיות, אופנועים, קורקינטים והולכי רגל שקופצים לכביש.", "preset": &"city", "minutes": 7, "traffic": 1.0, "events": true},
	{"id": &"mock_test", "title": "טסט מלא", "desc": "מסלול אקראי בעיר עם בוחן. כמו בטסט האמיתי.", "preset": &"city", "minutes": 12, "traffic": 0.8, "events": true, "is_test": true},
]

static func by_id(id: StringName) -> Dictionary:
	for l in ALL:
		if l.id == id: return l
	return ALL[0]
