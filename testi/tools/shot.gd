extends SceneTree
## Screenshot helper. Usage (from the testi/ folder):
##   xvfb-run -a -s "-screen 0 1280x720x24" /home/claude/godot/godot --path . --rendering-driver opengl3 --script res://tools/shot.gd -- res://path/scene.tscn /tmp/out.png [frames=40]
## The scene is instanced as the current scene, `frames` frames are rendered, then a PNG is saved.
func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var scene: String = args[0]
	var out: String = args[1] if args.size() > 1 else "/tmp/shot.png"
	var frames := int(args[2]) if args.size() > 2 else 40
	var inst: Node = (load(scene) as PackedScene).instantiate()
	root.add_child(inst)
	current_scene = inst
	for i in frames:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(out)
	print("saved ", out)
	quit()
