class_name CarCockpit
extends RefCounted
## Procedural geometry for the learner car: first-person interior, steering wheel, exterior body.
## Car space: origin at ground centre, forward -Z, driver on the LEFT (x < 0).

const EYE := Vector3(-0.37, 1.2, 0.18)
const WHEEL_POS := Vector3(-0.37, 0.885, -0.33)
const WHEEL_TILT := deg_to_rad(-24.0)
const MIRROR_C := Vector3(0.0, 1.372, -0.44)
const MIRROR_L := Vector3(-1.05, 1.075, -0.66)
const MIRROR_R := Vector3(1.05, 1.075, -0.66)
const MIRROR_C_SIZE := Vector2(0.27, 0.085)
const MIRROR_S_SIZE := Vector2(0.215, 0.135)
const DIAL_L := Vector3(-0.452, 0.935, -0.598)
const DIAL_R := Vector3(-0.288, 0.935, -0.598)
const DIAL_RADIUS := 0.056

const C_BODY := Color("f1f0ea")
const C_DASH := Color("262a33")
const C_DASH2 := Color("343946")
const C_TRIM := Color("8b8d93")
const C_PILLAR := Color("9c978c")
const C_ROOF := Color("d9d3c6")
const C_SEAT := Color("1b2a5a")
const C_SEAT2 := Color("243670")
const C_BLACK := Color("121317")
const C_CREAM := Color("e4ddd0")
const C_YELLOW := Color("ffce1f")
const C_SCREEN := Color("1d4f86")

static func build_interior() -> ArrayMesh:
	var b := CarMesh.new()
	# --- hood + cowl (seen through the windscreen)
	b.box_at(Vector3(0, 0.978, -1.58), Vector3(1.78, 0.05, 1.08), C_BODY, Vector3(deg_to_rad(-5.0), 0, 0))
	b.box_at(Vector3(0, 1.004, -1.58), Vector3(0.95, 0.008, 1.06), Color("fbfaf5"), Vector3(deg_to_rad(-5.0), 0, 0))
	b.box_at(Vector3(0, 0.972, -1.09), Vector3(1.74, 0.03, 0.12), C_BLACK)
	# --- dashboard
	b.box_at(Vector3(0, 0.968, -0.84), Vector3(1.72, 0.064, 0.46), C_DASH)
	b.box_at(Vector3(0, 0.985, -0.615), Vector3(1.72, 0.035, 0.05), C_DASH2, Vector3(deg_to_rad(35), 0, 0))
	b.box_at(Vector3(0, 0.74, -0.66), Vector3(1.72, 0.42, 0.1), C_DASH2)
	b.box_at(Vector3(0.5, 0.905, -0.606), Vector3(0.62, 0.022, 0.012), C_TRIM)
	b.box_at(Vector3(0.5, 0.80, -0.606), Vector3(0.52, 0.006, 0.012), C_BLACK)      # glovebox seam
	b.box_at(Vector3(0.5, 0.66, -0.606), Vector3(0.52, 0.006, 0.012), C_BLACK)
	for x: float in [-0.74, 0.74]:
		b.box_at(Vector3(x, 0.90, -0.604), Vector3(0.15, 0.06, 0.014), C_BLACK)
		b.box_at(Vector3(x, 0.90, -0.598), Vector3(0.13, 0.008, 0.006), C_TRIM)
	# binnacle
	b.box_at(Vector3(-0.37, 1.012, -0.665), Vector3(0.46, 0.035, 0.36), C_DASH)
	b.box_at(Vector3(-0.37, 1.032, -0.69), Vector3(0.36, 0.02, 0.28), C_DASH)
	for x: float in [-0.59, -0.15]:
		b.box_at(Vector3(x, 0.94, -0.575), Vector3(0.03, 0.13, 0.17), C_DASH)
	b.box_at(Vector3(-0.37, 0.935, -0.606), Vector3(0.42, 0.15, 0.01), C_BLACK)
	for dc: Vector3 in [DIAL_L, DIAL_R]:
		b.disc(Transform3D(Basis(), dc + Vector3(0, 0, -0.002)), DIAL_RADIUS + 0.006, C_TRIM, 24)
		b.disc(Transform3D(Basis(), dc + Vector3(0, 0, -0.001)), DIAL_RADIUS, Color("0b0c10"), 24)
		for i in 13:
			var ang := deg_to_rad(120.0 - 20.0 * float(i))
			var bs := Basis(Vector3.BACK, ang)
			var major := i % 2 == 0
			var tcol := Color("e5262f") if (dc == DIAL_L and i >= 10) else Color("f2f2f2")
			b.box(Transform3D(bs, dc + bs * Vector3(0, DIAL_RADIUS - (0.009 if major else 0.006), 0)),
				Vector3(0.004 if major else 0.0025, 0.014 if major else 0.008, 0.001), tcol)
	# centre stack + screen
	b.box_at(Vector3(0.02, 0.78, -0.585), Vector3(0.3, 0.34, 0.07), C_DASH)
	b.box_at(Vector3(0.02, 0.70, -0.548), Vector3(0.24, 0.05, 0.006), C_BLACK)
	for x: float in [-0.06, 0.02, 0.10]:
		b.disc(Transform3D(Basis(), Vector3(x, 0.70, -0.544)), 0.017, C_TRIM, 10)
	b.box_at(Vector3(0.02, 1.02, -0.70), Vector3(0.27, 0.15, 0.022), C_BLACK, Vector3(deg_to_rad(-12), deg_to_rad(-14), 0))
	var sb := Basis.from_euler(Vector3(deg_to_rad(-12), deg_to_rad(-14), 0))
	b.box(Transform3D(sb, Vector3(0.02, 1.02, -0.70) + sb * Vector3(0, 0, 0.012)), Vector3(0.245, 0.125, 0.002), C_SCREEN)
	b.box(Transform3D(sb, Vector3(0.02, 1.02, -0.70) + sb * Vector3(-0.06, 0.02, 0.0135)), Vector3(0.09, 0.05, 0.001), Color("3f86c8"))
	b.box(Transform3D(sb, Vector3(0.02, 1.02, -0.70) + sb * Vector3(0.05, -0.03, 0.0135)), Vector3(0.11, 0.012, 0.001), Color("9cc4ea"))
	b.box(Transform3D(sb, Vector3(0.02, 1.02, -0.70) + sb * Vector3(0.05, 0.03, 0.0135)), Vector3(0.11, 0.03, 0.001), C_YELLOW)
	# console + gear lever
	b.box_at(Vector3(0, 0.44, 0.1), Vector3(0.22, 0.3, 1.3), C_DASH2)
	b.box_at(Vector3(0, 0.63, -0.2), Vector3(0.025, 0.12, 0.025), C_TRIM)
	b.box_at(Vector3(0, 0.70, -0.2), Vector3(0.05, 0.05, 0.06), C_BLACK)
	b.box_at(Vector3(0, 0.28, 0.3), Vector3(1.74, 0.04, 3.2), Color("1a1b20"))
	# --- doors
	for sx: float in [-1.0, 1.0]:
		b.box_at(Vector3(0.885 * sx, 0.645, 0.1), Vector3(0.09, 0.71, 2.34), C_DASH2)
		b.box_at(Vector3(0.87 * sx, 1.008, 0.1), Vector3(0.12, 0.03, 2.34), C_DASH)
		b.box_at(Vector3(0.838 * sx, 0.78, 0.02), Vector3(0.012, 0.2, 0.95), C_CREAM)
		b.box_at(Vector3(0.82 * sx, 0.70, 0.0), Vector3(0.05, 0.05, 0.55), C_DASH)       # armrest
		b.box_at(Vector3(0.838 * sx, 0.78, 0.98), Vector3(0.012, 0.2, 0.6), C_CREAM)
		# A pillar, roof rail, B pillar, C pillar
		b.beam(Vector3(0.855 * sx, 0.99, -1.05), Vector3(0.75 * sx, 1.47, -0.33), 0.085, 0.11, C_PILLAR)
		b.beam(Vector3(0.75 * sx, 1.475, -0.36), Vector3(0.76 * sx, 1.475, 1.36), 0.1, 0.07, C_PILLAR, Vector3.RIGHT)
		b.beam(Vector3(0.88 * sx, 1.0, 0.44), Vector3(0.77 * sx, 1.47, 0.44), 0.07, 0.13, C_PILLAR)
		b.beam(Vector3(0.87 * sx, 1.0, 1.52), Vector3(0.74 * sx, 1.47, 1.3), 0.08, 0.4, C_PILLAR)
		# outside mirror housing + arm
		var mp := MIRROR_L if sx < 0.0 else MIRROR_R
		var mb := mirror_basis(mp, 0.55)
		b.box(Transform3D(mb, mp + mb * Vector3(0, 0, -0.035)), Vector3(MIRROR_S_SIZE.x + 0.03, MIRROR_S_SIZE.y + 0.03, 0.065), C_BLACK)
		b.box_at(Vector3(0.94 * sx, 1.03, -0.68), Vector3(0.12, 0.035, 0.06), C_BLACK)
	# --- roof, headers, visors
	b.box_at(Vector3(0, 1.515, 0.5), Vector3(1.56, 0.04, 1.8), C_ROOF)
	b.box_at(Vector3(0, 1.48, -0.345), Vector3(1.5, 0.075, 0.13), C_PILLAR)
	for x: float in [-0.37, 0.37]:
		b.box_at(Vector3(x, 1.462, -0.215), Vector3(0.38, 0.016, 0.15), C_ROOF)
	b.box_at(Vector3(0, 1.47, 1.32), Vector3(1.5, 0.08, 0.12), C_PILLAR)
	# centre mirror housing + stem
	var cb := mirror_basis(MIRROR_C, 1.0)
	b.box(Transform3D(cb, MIRROR_C + cb * Vector3(0, 0, -0.014)), Vector3(MIRROR_C_SIZE.x + 0.022, MIRROR_C_SIZE.y + 0.02, 0.024), C_BLACK)
	b.beam(MIRROR_C + Vector3(0, 0.03, -0.03), Vector3(0, 1.47, -0.5), 0.035, 0.03, C_BLACK)
	# --- seats
	for x: float in [-0.37, 0.37]:
		b.box_at(Vector3(x, 0.47, 0.28), Vector3(0.48, 0.13, 0.5), C_SEAT)
		b.box_at(Vector3(x, 0.78 if x > 0.0 else 0.74, 0.57), Vector3(0.48, 0.62 if x > 0.0 else 0.54, 0.12), C_SEAT, Vector3(deg_to_rad(-8), 0, 0))
		b.box_at(Vector3(x, 0.78 if x > 0.0 else 0.74, 0.505), Vector3(0.26, 0.5 if x > 0.0 else 0.44, 0.02), C_SEAT2, Vector3(deg_to_rad(-8), 0, 0))
	b.box_at(Vector3(0.37, 1.2, 0.62), Vector3(0.25, 0.17, 0.09), C_SEAT)
	b.box_at(Vector3(0, 0.47, 1.02), Vector3(1.5, 0.13, 0.46), C_SEAT)
	b.box_at(Vector3(0, 0.76, 1.3), Vector3(1.5, 0.5, 0.12), C_SEAT, Vector3(deg_to_rad(-10), 0, 0))
	for x: float in [-0.42, 0.42]:
		b.box_at(Vector3(x, 1.07, 1.36), Vector3(0.22, 0.13, 0.08), C_SEAT2)
	# --- rear shelf + tailgate
	b.box_at(Vector3(0, 0.985, 1.58), Vector3(1.64, 0.04, 0.36), C_DASH)
	b.box_at(Vector3(0, 0.66, 1.76), Vector3(1.72, 0.7, 0.06), C_DASH2)
	return b.commit()

## Steering wheel in its own XY plane (axis +Z toward the driver).
static func build_wheel() -> ArrayMesh:
	var b := CarMesh.new()
	var id := Transform3D.IDENTITY
	b.torus(id, 0.178, 0.0165, Color("2b2d35"), 30, 7)
	b.torus(Transform3D(Basis(), Vector3(0, 0, 0.002)), 0.178, 0.0175, Color("454852"), 6, 7, deg_to_rad(60), deg_to_rad(120))
	b.box_at(Vector3(0, -0.01, -0.01), Vector3(0.34, 0.036, 0.02), Color("1d1f25"))
	b.box_at(Vector3(0, -0.09, -0.01), Vector3(0.04, 0.16, 0.02), Color("1d1f25"))
	b.box_at(Vector3(0, -0.012, 0.0), Vector3(0.105, 0.085, 0.035), Color("24262d"))
	b.box_at(Vector3(0, -0.012, 0.019), Vector3(0.04, 0.012, 0.002), C_TRIM)
	b.box_at(Vector3(-0.115, -0.01, 0.002), Vector3(0.04, 0.02, 0.004), C_TRIM)
	b.box_at(Vector3(0.115, -0.01, 0.002), Vector3(0.04, 0.02, 0.004), C_TRIM)
	b.box_at(Vector3(0, 0, -0.08), Vector3(0.06, 0.06, 0.14), C_BLACK)
	return b.commit()

## Exterior body (only rendered by the mirror / reverse cameras). Shaded, not baked.
static func build_exterior() -> ArrayMesh:
	var b := CarMesh.new()
	b.bake = false
	var glass := Color("27323f")
	b.box_at(Vector3(0, 0.62, 0), Vector3(1.8, 0.62, 4.2), C_BODY)
	b.box_at(Vector3(0, 0.33, 0), Vector3(1.82, 0.16, 4.22), Color("2a2c33"))
	b.box_at(Vector3(0, 1.17, 0.3), Vector3(1.64, 0.5, 2.5), glass)
	b.box_at(Vector3(0, 1.45, 0.3), Vector3(1.6, 0.08, 2.3), C_BODY)
	for sx: float in [-1.0, 1.0]:
		b.box_at(Vector3(0.83 * sx, 1.17, 0.44), Vector3(0.03, 0.5, 0.12), C_BODY)
		b.box_at(Vector3(0.83 * sx, 1.17, 1.42), Vector3(0.03, 0.5, 0.3), C_BODY)
		b.box_at(Vector3(0.83 * sx, 1.17, -0.85), Vector3(0.03, 0.5, 0.1), C_BODY)
		for z: float in [-1.3, 1.3]:
			b.box_at(Vector3(0.86 * sx, 0.32, z), Vector3(0.22, 0.64, 0.64), Color("15161a"))
			b.box_at(Vector3(0.975 * sx, 0.32, z), Vector3(0.01, 0.3, 0.3), C_TRIM)
		b.box_at(Vector3(0.74 * sx, 0.78, 2.105), Vector3(0.26, 0.12, 0.02), Color("e5262f"))
	b.box_at(Vector3(0, 0.56, 2.11), Vector3(0.5, 0.11, 0.01), C_YELLOW)
	# roof "ל" learner sign
	b.box_at(Vector3(0, 1.515, 0.2), Vector3(0.5, 0.05, 0.2), Color("2a2c33"))
	b.box_at(Vector3(0, 1.66, 0.2), Vector3(0.44, 0.26, 0.12), C_YELLOW)
	return b.commit()

## Basis whose +Z (mirror face) points from the mirror toward the driver's eye (blended with straight back).
static func mirror_basis(pos: Vector3, toward_eye: float) -> Basis:
	var n := Vector3.BACK.lerp((EYE - pos).normalized(), toward_eye).normalized()
	return Basis.looking_at(-n, Vector3.UP)
