class_name Npc
extends Node3D
## Data holder for one traffic actor (vehicle or pedestrian). Simulated by Traffic, no _process here.
var kind: StringName = &"car"
var speed := 0.0
var lane_id := -1
var s := 0.0
var half_extents := Vector2(0.9, 2.2)
var velocity := Vector3.ZERO
var is_stopped_obstacle := false
var crossing_zone := -1

# ---- internal (Traffic only)
var next_lane := -1
var dir := Vector3.FORWARD
var lat := 0.0
var lat_target := 0.0
var v_factor := 1.0
var max_speed := 99.0
var accel := 2.2
var mode: StringName = &"drive"      ## drive | parked | filter | kerb
var stuck := 0.0
var wait := 0.0
var claim := -1
var claim_turn: StringName = &""
var from_lane := -1
var committed := false
var stop_done := false
var stop_hold := 0.0
var passing: Npc = null
var blocked_by_static := false
var age := 0.0
var is_event := false
var dead := false
var dbg: StringName = &""
var lead_static := false
var blink: Node3D = null
var indicator := 0
# pedestrians
var ped_state: StringName = &""       ## walk | wait | cross
var walk_lane := -1
var walk_dir := 1.0
var walk_off := 0.0
var pa := Vector3.ZERO
var pb := Vector3.ZERO
var pt := 0.0
var cooldown := 0.0
var zone_idx := -1
var walk_speed := 1.35
var late := false
