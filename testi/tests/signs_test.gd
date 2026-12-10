extends SceneTree
func _initialize() -> void:
	var t0 := Time.get_ticks_msec()
	var tex := SignKit.sign_texture(&"stop")
	print("atlas ms: ", Time.get_ticks_msec() - t0, " size ", tex.get_size())
	for t in SignKit.TYPES:
		assert(SignKit.sign_texture(t) != null)
		assert(SignKit.sign_name(t) != "")
	assert(SignKit.sign_texture(&"nonsense") != null and SignKit.sign_name(&"speed_50") == "מהירות מרבית 50 קמ\"ש")
	assert(SignKit.sign_texture(&"speed_110").get_size() == Vector2(SignPainter.CELL, SignPainter.CELL))
	(SignKit.sign_texture(&"stop") as AtlasTexture).atlas.get_image().save_png("/tmp/signs_atlas.png")
	var m := WorldGen.generate(1)
	var n := SignKit.build(m)
	root.add_child(n)
	var draws := 0
	for c in n.find_children("*", "GeometryInstance3D", true, false):
		draws += 1
	print("signs: ", m.signs.size(), " lights: ", m.lights.size(), " geometry nodes (draw calls): ", draws)
	assert(draws <= 4)
	for i in 3:
		await process_frame
	print("signs_test OK")
	quit()
