extends SceneTree
## Headless test of the PlayerCar driving model + lane assist.
func _initialize() -> void:
	var m := WorldGen.generate(1)
	var car := PlayerCar.new()
	root.add_child(car)
	car.set_physics_process(false)
	await process_frame          # the root enters the tree after _initialize
	await process_frame
	var ctl: Node = car.ctl()
	car.setup(m, m.start_lane, m.start_s)
	var start := car.position
	# start 0.4 m off-centre to make the assist work for it
	car.position += car.heading().cross(Vector3.UP) * 0.4
	ctl.set("gear", &"D")
	ctl.set("throttle", 1.0)
	ctl.set("brake", 0.0)
	ctl.set("steer", 0.0)
	var dt := 1.0 / 60.0
	var worst := 0.0
	var vmax := 0.0
	for i in 600:
		ctl.set("throttle", 1.0 if car.speed < 9.0 else 0.2)   # ~35 km/h cruise
		car.step(dt)
		vmax = maxf(vmax, car.speed)
		if i > 180 and car.path_lane() >= 0:
			var pr := m.project_on(car.path_lane(), car.position)
			var lat := absf(float(pr.lateral))
			if lat > worst + 0.05:
				var wl: RoadMap.Lane = m.lanes[car.path_lane()]
				print("  lat %.2f at step %d path %d kind %s turn %s v=%.1f public lane %s" % [lat, i, wl.id, wl.kind, wl.turn, car.speed, str(car.lane.get("lane", -1))])
			worst = maxf(worst, lat)
	var adv := car.position.distance_to(start)
	print("advanced %.1f m, odometer %.1f, speed %.1f km/h, worst lateral after 3 s %.3f m, lane %s" % [adv, car.odometer, car.speed * 3.6, worst, str(car.lane.get("lane", -1))])
	var ok := adv > 40.0 and worst < 0.5 and car.speed > 5.0
	# top speed
	for i in 2400:
		ctl.set("throttle", 1.0)
		car.step(dt)
	print("top speed %.1f km/h" % (car.speed * 3.6))
	ok = ok and car.speed * 3.6 > 80.0 and car.speed * 3.6 < 96.0
	# braking
	ctl.set("throttle", 0.0)
	ctl.set("brake", 1.0)
	for i in 400: car.step(dt)
	print("after braking %.2f m/s" % car.speed)
	ok = ok and absf(car.speed) < 0.05
	# reverse
	ctl.set("brake", 0.0)
	ctl.set("gear", &"R")
	ctl.set("throttle", 1.0)
	for i in 600: car.step(dt)
	print("reverse %.1f km/h, assist_active=%s" % [car.speed * 3.6, str(car.assist_active)])
	ok = ok and car.speed * 3.6 < -12.0 and car.speed * 3.6 > -17.0 and not car.assist_active
	# collision: a solid box right ahead
	ctl.set("gear", &"D")
	var sl: RoadMap.Lane = m.lanes[m.start_lane]
	car.setup(m, m.start_lane, 2.0)
	var box := Node3D.new()
	box.add_to_group("solid")
	box.set_meta("half_extents", Vector2(0.5, 0.5))
	root.add_child(box)
	box.position = m.lane_pos(m.start_lane, minf(22.0, sl.length))
	var hits: Array = []
	car.bus().connect("collision", func(n: Node) -> void: hits.append(n))
	for i in 600: car.step(dt)
	print("collision hits=%d, speed %.2f, gap %.2f" % [hits.size(), car.speed, car.position.distance_to(box.position)])
	ok = ok and hits.size() >= 1 and hits.size() <= 8 and car.position.distance_to(box.position) > 2.4
	# obb unit check + look target default
	ok = ok and PlayerCar.obb_overlap(Vector2.ZERO, Vector2(0, -1), Vector2(1, 2), Vector2(1.5, 0), Vector2(1, 0), Vector2(1, 1))
	ok = ok and not PlayerCar.obb_overlap(Vector2.ZERO, Vector2(0, -1), Vector2(1, 2), Vector2(3.1, 0), Vector2(1, 0), Vector2(1, 1))
	ok = ok and car.look_target() == &"front" and car.reverse_camera_texture() != null
	print("CAR TEST ", "PASSED" if ok else "FAILED")
	quit(0 if ok else 1)
