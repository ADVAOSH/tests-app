# טסטי — Godot 4.5 project contract (read fully before writing code)

"טסטי" is a mobile 3D practice simulator for the Israeli practical driving test. First-person
driving; the app judges **traffic rules, not driving skill**. Hebrew UI (RTL). Must run smoothly on
mid-range phones and in a mobile browser (web export, WebGL2).

Project root: `/home/claude/tests-app/testi` (Godot project, `res://`). Engine binary:
`/home/claude/godot/godot` (4.5 stable). GDScript only, **no binary assets** — every mesh and
texture is generated in code (ArrayMesh / SurfaceTool / primitive meshes / Image). Fonts:
`res://fonts/Heebo.ttf` (UI), `res://fonts/Rubik.ttf` (display / signs).

## Hard rules for every agent
1. Edit **only the files/folders you own** (listed in your brief). Never edit `core/`,
   `project.godot`, `CONTRACT.md` or another agent's folder. If you need something from another
   system use the API below exactly; if it is missing, work around it and report it at the end.
2. Other agents work in the same tree at the same time. Their code may be a stub or temporarily
   broken; your own test scripts must depend only on `core/`, your own folder and stubs.
   Do not run git commands. Do not delete `.godot/`.
3. Static typing everywhere. Code must load with zero parse errors/warnings-as-errors on 4.5.
   Verify: `/home/claude/godot/godot --headless --path /home/claude/tests-app/testi --script res://tests/<yours>.gd`
   (a `extends SceneTree` script with `_initialize()` that ends with `quit()`).
   If new `class_name`s are not found, run `... --headless --path . --import` once first.
4. LOOK at what you build. Screenshot tool (software GL, slow but works):
   `cd /home/claude/tests-app/testi && xvfb-run -a -s "-screen 0 1280x720x24" /home/claude/godot/godot --path . --rendering-driver opengl3 --script res://tools/shot.gd -- res://tests/<your_scene>.tscn /tmp/<you>_1.png 30`
   Make a small test scene in `tests/` (prefixed with your area name) with a camera, view the PNG
   with the Read tool, and iterate until it genuinely looks good. Quality bar: a polished stylised
   mobile game, not programmer art.
5. Performance budget (whole game, mid-range phone, GL Compatibility renderer): ≤ 120 draw calls,
   ≤ 200k triangles in view, no real-time shadows from more than the one sun (assume shadows may be
   turned off: `Game.settings.quality == 0`), no per-instance unique materials, no transparent
   overdraw piles, no post-processing besides fog/tonemap. Merge static geometry into few meshes
   (vertex colours + ONE shared `StandardMaterial3D` with `vertex_color_use_as_albedo`), use
   MultiMesh for repeated props. No `_process` on hundreds of nodes.
6. Art direction: clean stylised low-poly, warm Mediterranean daylight, Israeli city feel
   (white/cream plaster Bauhaus blocks and Jerusalem-stone tones, solar water heaters on roofs,
   shutters, ficus/palm trees, red-white and blue-white kerbs, yellow licence plates). Flat colours
   with subtle vertex-colour variation; no noisy textures. Palette anchors: navy `#16224A`,
   signal red `#E5262F`, taxi yellow `#FFCE1F`, cream `#EFE8DC`, asphalt `#3A3D45`.
7. Hebrew strings are user-facing: natural, short, correct Hebrew. No emoji in UI.
8. Keep it lenient: the examiner judges **after the act** and gives the driver the benefit of the doubt.

## Conventions
Metres. Y up. Road surface y = 0, sidewalk top y = 0.15. **Right-hand traffic.** A node's forward
is its local −Z. "lateral" = signed offset from lane centre, positive = driver's right.
Player car: 4.2 m long, 1.8 m wide.

## core/ (already written — read the files, they are the source of truth)
- `core/road_map.gd` — `RoadMap` data + queries: `Lane`, `Junction`, `Zone`, `SignSpec`,
  `LightSpec`, `ParkingBay`; `project(pos, heading, max_dist, prefer)`, `project_on`, `lane_pos`,
  `lane_dir`, `zones_at`, `random_route`.
- `core/light_clock.gd` — `LightClock.state(group, Game.sim_time, offset)` → `&"green" | &"green_blink" | &"yellow" | &"red" | &"red_yellow"`.
- `core/bus.gd` (autoload `Bus`) — signals `fault_recorded`, `instruction`, `checklist_changed`,
  `collision`, `drive_finished`, `quit_requested`.
- `core/game.gd` (autoload `Game`) — `Sev {LIGHT, SEVERE, STOP}`, `SEV_NAME`, `settings`
  (`assist`, `gyro`, `sound`, `quality`), `sim_time`, `lesson`, `seed_value`, `start_drive(id)`, `go_menu()`, `set_setting`.
- `core/ctl.gd` (autoload `Ctl`) — input state: `throttle`, `brake`, `steer`, `signal_dir`,
  `gear`, `look_drag`; HUD writes `touch_throttle/touch_brake/touch_steer`, calls
  `toggle_signal`, `set_gear`, `recenter`.
- `core/lessons.gd` — `Lessons.ALL`, `Lessons.by_id`.

## Module APIs (owner in brackets). Signatures are binding.

### world/ [world agent]
```gdscript
class_name WorldGen
static func generate(p_seed: int, preset: StringName = &"city") -> RoadMap
# presets: &"quiet" | &"junctions" | &"roundabout" | &"lanes" | &"parking" | &"city"
class_name RoadBuilder
static func build(map: RoadMap) -> Node3D   # asphalt, markings, arrows, crosswalks, kerbs, sidewalks, ground
```
### scenery/ [scenery agent]
```gdscript
class_name Scenery
static func build(map: RoadMap, p_seed: int) -> Node3D
# buildings in map.blocks, trees, lamps, benches, bus stops, parked cars in occupied bays (use
# VehicleKit.make), cones marking the target bay, WorldEnvironment + sun + sky.
```
### signs/ [signs agent]
```gdscript
class_name SignKit
static func build(map: RoadMap) -> Node3D     # all map.signs + map.lights (lights animate from LightClock/Game.sim_time)
static func sign_texture(type: StringName) -> Texture2D   # also used by the HUD
static func sign_name(type: StringName) -> String          # Hebrew name
```
Sign types (StringName): `stop` (Israeli: red octagon with white raised hand), `yield`,
`no_entry`, `roundabout`, `crosswalk`, `speed_30`, `speed_50`, `speed_70`, `one_way`,
`no_left`, `no_right`, `no_uturn`, `straight_only`, `right_only`, `left_only`, `keep_right`,
`priority_road`, `no_parking`, `no_stopping`, `narrow_road`, `bump`, `school`, `dead_end`,
`parking`, `lane_merge`.
### car/ [car agent]
```gdscript
class_name PlayerCar extends Node3D
func setup(map: RoadMap, lane_id: int, s: float) -> void
var speed: float            # m/s, signed (negative in reverse)
var gear: StringName        # mirrors Ctl.gear
var signal_dir: int         # -1/0/1 (auto-cancels after a turn)
var steer_angle: float      # rad, front wheels
var lane: Dictionary        # latest map.project() result ({} when off-road)
var odometer: float         # metres driven
var half_extents: Vector2   # (0.9, 2.1)
func heading() -> Vector3   # unit forward
func look_yaw_deg() -> float            # head yaw relative to car, + = right
func look_target() -> StringName        # &"front" | &"mirror_center" | &"mirror_left" | &"mirror_right" | &"shoulder_left" | &"shoulder_right" | &"rear"
func teleport(pos: Vector3, yaw: float) -> void
func set_frozen(f: bool) -> void
signal look_changed(target: StringName)
```
### traffic/ [traffic agent]
```gdscript
class_name VehicleKit
static func make(kind: StringName, color: Color = Color.WHITE) -> Node3D
# kinds: &"car" | &"hatch" | &"van" | &"truck" | &"bus" | &"moto" | &"scooter" | &"taxi"; origin at ground centre, forward −Z
static func size(kind: StringName) -> Vector2   # half extents (x half width, y half length)
class_name Traffic extends Node3D
func setup(map: RoadMap, player: Node3D, p_seed: int, density: float, events: bool) -> void
```
Every moving actor is a Node3D in group `"npc"` exposing: `kind: StringName`
(`car/truck/bus/moto/scooter/pedestrian/…`), `speed: float` (m/s), `lane_id: int` (−1 for
pedestrians), `s: float`, `half_extents: Vector2`, `velocity: Vector3`,
`is_stopped_obstacle: bool`, and pedestrians additionally `crossing_zone: int` (Zone.id or −1)
and are also in group `"pedestrian"`.
### Solid obstacles (everybody)
Any static thing the player can hit (parked car, cone, bollard) is a Node3D in group `"solid"`
with `set_meta("half_extents", Vector2(hx, hz))` — an oriented box around its origin/yaw.
The PlayerCar tests OBB overlap against groups `"solid"` and `"npc"` and emits `Bus.collision(node)`.
### examiner/ [examiner agent]
```gdscript
class_name Examiner extends Node
func setup(map: RoadMap, player: PlayerCar, lesson: Dictionary) -> void
var route: Array[int]
var faults: Array[Dictionary]
func summary() -> Dictionary  # {passed:bool, stopped:bool, light:int, severe:int, faults:Array, duration:float, distance:float, title:String, good:Array[String]}
```
### ui/ [ui agent]
`res://ui/menu.tscn` (main scene: home + lesson list + settings; calls `Game.start_drive(id)`),
`res://ui/hud.tscn` (root script has `func setup(player: Node3D, examiner: Node) -> void`),
`res://ui/report.tscn` (root script has `func show_summary(summary: Dictionary) -> void`),
`res://ui/theme.tres` or a `UITheme` script.
### drive/ [integrator — do not touch]
`res://drive/drive.tscn` builds: `WorldGen.generate` → `RoadBuilder.build` + `Scenery.build` +
`SignKit.build` → `PlayerCar` → `Traffic` → `Examiner` → HUD; on `Bus.drive_finished` shows the report.
