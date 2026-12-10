extends Node3D
## Fake PlayerCar for headless examiner tests: same vars/methods as the contract API.
var speed := 0.0
var gear: StringName = &"D"
var signal_dir := 0
var steer_angle := 0.0
var lane: Dictionary = {}
var odometer := 0.0
var half_extents := Vector2(0.9, 2.1)
var look: StringName = &"front"
var fwd := Vector3.FORWARD
func heading() -> Vector3: return fwd
func look_yaw_deg() -> float: return 0.0
func look_target() -> StringName: return look
