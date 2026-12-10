extends SceneTree
func _initialize() -> void:
	var m := WorldGen.generate(1)
	var r := m.project(Vector3(2.0, 0, -50), Vector3.FORWARD)
	print("project: ", r)
	assert(r.lane == 0 and absf(r.lateral - 0.35) < 0.01)
	print("light: ", LightClock.state(0, 0.0), " route: ", m.random_route(0, 500, RandomNumberGenerator.new()).size())
	quit()
