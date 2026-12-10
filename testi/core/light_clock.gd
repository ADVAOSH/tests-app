class_name LightClock
## Deterministic Israeli traffic-light cycle. Everyone (visuals, NPCs, examiner) asks this.
## States: &"green", &"green_blink", &"yellow", &"red", &"red_yellow"
const GREEN := 14.0
const BLINK := 3.0
const YELLOW := 3.0
const ALL_RED := 2.0
const RED_YELLOW := 1.5
const HALF := GREEN + BLINK + YELLOW + ALL_RED  # one group's active window
const CYCLE := HALF * 2.0

## group is 0 or 1 (the two crossing directions of a junction). t = Game.sim_time. offset = LightSpec.offset.
static func state(group: int, t: float, offset: float = 0.0) -> StringName:
	var p := fposmod(t + offset - float(group) * HALF, CYCLE)
	if p < GREEN: return &"green"
	if p < GREEN + BLINK: return &"green_blink"
	if p < GREEN + BLINK + YELLOW: return &"yellow"
	if p < CYCLE - RED_YELLOW: return &"red"
	return &"red_yellow"

static func must_stop(st: StringName) -> bool:
	return st == &"red" or st == &"red_yellow" or st == &"yellow"
