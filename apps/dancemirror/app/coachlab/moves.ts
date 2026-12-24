/**
 * Coach lab move checks. Each move reads a few joint angles two ways: from Apple's 3D pose
 * (works from any side) and from the 2D picture (only true when the move is side-on to the
 * camera). Filming from the side and comparing the two is how the lab tests 3D accuracy.
 */

export type Vec3 = [number, number, number]
export type Joints3D = Record<string, Vec3>
export type Joints2D = Record<string, [number, number]>

export type MoveId = "squat" | "lunge" | "pushup" | "warrior2" | "tree"

export type Reading = {
  key: string
  label: string
  /** From the 3D pose, in degrees, or null when a joint is missing. */
  three: number | null
  /** From the 2D picture, in degrees, or null when a joint is missing. */
  two: number | null
  /** What a good rep looks like, for people. */
  target: string
  /** Whether the 3D reading is in the target range right now. */
  ok: boolean | null
}

export type MoveCheck = {
  readings: Reading[]
  /** One short line a coach would say now. */
  cue: string
}

type Pose = { three: Joints3D; two: Joints2D; width: number; height: number }

type MoveDef = {
  id: MoveId
  name: string
  /** How to stand for the two takes. */
  howTo: string
  check: (pose: Pose) => MoveCheck
}

const DEG = 180 / Math.PI

/** The angle at b, between a and c, in degrees. */
export function angle3(a?: Vec3, b?: Vec3, c?: Vec3): number | null {
  if (!a || !b || !c) return null
  const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]
  const nu = Math.hypot(u[0], u[1], u[2])
  const nv = Math.hypot(v[0], v[1], v[2])
  if (nu < 1e-6 || nv < 1e-6) return null
  const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (nu * nv)
  return Math.acos(Math.max(-1, Math.min(1, cos))) * DEG
}

/** The same angle in the picture. Points are 0..1, so they are scaled by the picture size. */
export function angle2(
  a: [number, number] | undefined,
  b: [number, number] | undefined,
  c: [number, number] | undefined,
  width: number,
  height: number,
): number | null {
  if (!a || !b || !c) return null
  const s = (p: [number, number]): Vec3 => [p[0] * width, p[1] * height, 0]
  return angle3(s(a), s(b), s(c))
}

/** How far a segment is from level ground, 0 = level, 90 = straight up or down. */
export function tilt3(a?: Vec3, b?: Vec3): number | null {
  if (!a || !b) return null
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const len = Math.hypot(dx, dy, dz)
  if (len < 1e-6) return null
  return Math.asin(Math.min(1, Math.abs(dy) / len)) * DEG
}

export function tilt2(
  a: [number, number] | undefined,
  b: [number, number] | undefined,
  width: number,
  height: number,
): number | null {
  if (!a || !b) return null
  const dx = (b[0] - a[0]) * width
  const dy = (b[1] - a[1]) * height
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return null
  return Math.asin(Math.min(1, Math.abs(dy) / len)) * DEG
}

/** How far the trunk (hips to neck) leans from upright, 0 = upright. */
function lean3(j: Joints3D): number | null {
  const t = tilt3(j.root, j.neck)
  return t == null ? null : 90 - t
}

function lean2(p: Pose): number | null {
  const t = tilt2(p.two.root ?? mid2(p.two.leftHip, p.two.rightHip), p.two.neck, p.width, p.height)
  return t == null ? null : 90 - t
}

function mid2(a?: [number, number], b?: [number, number]): [number, number] | undefined {
  if (!a || !b) return undefined
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

function avg(a: number | null, b: number | null): number | null {
  if (a == null) return b
  if (b == null) return a
  return (a + b) / 2
}

type Side = "left" | "right"
const knee3 = (j: Joints3D, s: Side) => angle3(j[`${s}Hip`], j[`${s}Knee`], j[`${s}Ankle`])
const knee2 = (p: Pose, s: Side) =>
  angle2(p.two[`${s}Hip`], p.two[`${s}Knee`], p.two[`${s}Ankle`], p.width, p.height)
const hip3 = (j: Joints3D, s: Side) => angle3(j[`${s}Shoulder`], j[`${s}Hip`], j[`${s}Knee`])
const hip2 = (p: Pose, s: Side) =>
  angle2(p.two[`${s}Shoulder`], p.two[`${s}Hip`], p.two[`${s}Knee`], p.width, p.height)
const elbow3 = (j: Joints3D, s: Side) => angle3(j[`${s}Shoulder`], j[`${s}Elbow`], j[`${s}Wrist`])
const elbow2 = (p: Pose, s: Side) =>
  angle2(p.two[`${s}Shoulder`], p.two[`${s}Elbow`], p.two[`${s}Wrist`], p.width, p.height)
const line3 = (j: Joints3D, s: Side) => angle3(j[`${s}Shoulder`], j[`${s}Hip`], j[`${s}Ankle`])
const line2 = (p: Pose, s: Side) =>
  angle2(p.two[`${s}Shoulder`], p.two[`${s}Hip`], p.two[`${s}Ankle`], p.width, p.height)

/** The bent knee is the front knee (lunge, warrior). Picks the side by the 3D pose. */
function frontSide(j: Joints3D): Side {
  const l = knee3(j, "left")
  const r = knee3(j, "right")
  if (l == null) return "right"
  if (r == null) return "left"
  return l <= r ? "left" : "right"
}
const other = (s: Side): Side => (s === "left" ? "right" : "left")

function within(v: number | null, lo: number, hi: number): boolean | null {
  return v == null ? null : v >= lo && v <= hi
}

const round = (v: number | null) => (v == null ? null : Math.round(v))

function reading(
  key: string,
  label: string,
  three: number | null,
  two: number | null,
  target: string,
  ok: boolean | null,
): Reading {
  return { key, label, three: round(three), two: round(two), target, ok }
}

export const MOVES: MoveDef[] = [
  {
    id: "squat",
    name: "Squat",
    howTo:
      "Feet shoulder-width. Sit back and down, then stand. Do 5 facing the phone, then 5 side-on.",
    check(p) {
      const j = p.three
      const knee = avg(knee3(j, "left"), knee3(j, "right"))
      const hip = avg(hip3(j, "left"), hip3(j, "right"))
      const lean = lean3(j)
      const cue =
        knee == null
          ? "Step back until your whole body is in the picture."
          : knee > 160
            ? "Sit back and down."
            : knee > 100
              ? "Lower, if your knees are happy."
              : lean != null && lean > 50
                ? "Good depth. Lift your chest a little."
                : "Good depth."
      return {
        cue,
        readings: [
          reading(
            "knee",
            "Knee bend",
            knee,
            avg(knee2(p, "left"), knee2(p, "right")),
            "100° or less at the bottom",
            within(knee, 0, 100),
          ),
          reading(
            "hip",
            "Hip bend",
            hip,
            avg(hip2(p, "left"), hip2(p, "right")),
            "about 70–100° at the bottom",
            within(hip, 60, 105),
          ),
          reading(
            "lean",
            "Trunk lean",
            lean,
            lean2(p),
            "under 45° from upright",
            within(lean, 0, 45),
          ),
        ],
      }
    },
  },
  {
    id: "lunge",
    name: "Lunge",
    howTo: "Long step forward, drop the back knee toward the floor. 5 facing the phone, 5 side-on.",
    check(p) {
      const j = p.three
      const f = frontSide(j)
      const front = knee3(j, f)
      const back = knee3(j, other(f))
      const cue =
        front == null
          ? "Step back until your whole body is in the picture."
          : front > 150
            ? "Step forward and lower."
            : front < 75
              ? "Front knee is very bent. Take a longer step."
              : front <= 105
                ? "Good. Push back up through the front heel."
                : "A bit lower."
      return {
        cue,
        readings: [
          reading(
            "front",
            "Front knee",
            front,
            knee2(p, f),
            "about 90° at the bottom",
            within(front, 80, 105),
          ),
          reading(
            "back",
            "Back knee",
            back,
            knee2(p, other(f)),
            "about 90° at the bottom",
            within(back, 75, 115),
          ),
          reading(
            "lean",
            "Trunk lean",
            lean3(j),
            lean2(p),
            "under 20° from upright",
            within(lean3(j), 0, 20),
          ),
        ],
      }
    },
  },
  {
    id: "pushup",
    name: "Push-up",
    howTo: "Phone on the floor, 2 metres away. 5 with your head toward the phone, 5 side-on.",
    check(p) {
      const j = p.three
      const elbow = avg(elbow3(j, "left"), elbow3(j, "right"))
      const line = avg(line3(j, "left"), line3(j, "right"))
      const cue =
        elbow == null
          ? "Get your whole body in the picture."
          : line != null && line < 160
            ? "Keep a straight line from shoulders to ankles."
            : elbow > 150
              ? "Lower your chest."
              : elbow <= 95
                ? "Good depth. Press up."
                : "A little lower."
      return {
        cue,
        readings: [
          reading(
            "elbow",
            "Elbow bend",
            elbow,
            avg(elbow2(p, "left"), elbow2(p, "right")),
            "90° or less at the bottom",
            within(elbow, 0, 95),
          ),
          reading(
            "line",
            "Body line",
            line,
            avg(line2(p, "left"), line2(p, "right")),
            "165° or more (straight)",
            within(line, 165, 180),
          ),
        ],
      }
    },
  },
  {
    id: "warrior2",
    name: "Warrior II",
    howTo:
      "Wide stance, front knee over the ankle, arms out level. Hold 10 s facing the phone, 10 s side-on.",
    check(p) {
      const j = p.three
      const f = frontSide(j)
      const front = knee3(j, f)
      const back = knee3(j, other(f))
      const arms = avg(tilt3(j.leftShoulder, j.leftWrist), tilt3(j.rightShoulder, j.rightWrist))
      const arms2 = avg(
        tilt2(p.two.leftShoulder, p.two.leftWrist, p.width, p.height),
        tilt2(p.two.rightShoulder, p.two.rightWrist, p.width, p.height),
      )
      const cue =
        front == null
          ? "Step back until your whole body is in the picture."
          : front > 120
            ? "Bend the front knee more."
            : back != null && back < 160
              ? "Straighten the back leg."
              : arms != null && arms > 15
                ? "Arms level with the floor."
                : "Strong. Hold it."
      return {
        cue,
        readings: [
          reading("front", "Front knee", front, knee2(p, f), "about 90°", within(front, 80, 110)),
          reading(
            "back",
            "Back leg",
            back,
            knee2(p, other(f)),
            "165° or more (straight)",
            within(back, 160, 180),
          ),
          reading("arms", "Arm level", arms, arms2, "within 15° of level", within(arms, 0, 15)),
        ],
      }
    },
  },
  {
    id: "tree",
    name: "Tree pose",
    howTo:
      "Stand on one leg, other foot on the inner thigh or calf, hands together. 10 s facing the phone, 10 s side-on.",
    check(p) {
      const j = p.three
      const lifted = frontSide(j)
      const stand = knee3(j, other(lifted))
      const raised = knee3(j, lifted)
      const lean = lean3(j)
      const cue =
        stand == null
          ? "Step back until your whole body is in the picture."
          : raised != null && raised > 150
            ? "Lift one foot to the other leg."
            : stand < 165
              ? "Straighten the standing leg."
              : lean != null && lean > 10
                ? "Stand taller, hips over the foot."
                : "Steady. Breathe."
      return {
        cue,
        readings: [
          reading(
            "stand",
            "Standing leg",
            stand,
            knee2(p, other(lifted)),
            "170° or more (straight)",
            within(stand, 168, 180),
          ),
          reading(
            "raised",
            "Lifted knee",
            raised,
            knee2(p, lifted),
            "bent, under 90°",
            within(raised, 0, 90),
          ),
          reading(
            "lean",
            "Trunk lean",
            lean,
            lean2(p),
            "under 10° from upright",
            within(lean, 0, 10),
          ),
        ],
      }
    },
  },
]

export function moveById(id: MoveId): MoveDef {
  return MOVES.find((m) => m.id === id) ?? MOVES[0]
}

/** The gap between the 3D and 2D readings, which matters when you are side-on. */
export function gap(r: Reading): number | null {
  return r.three == null || r.two == null ? null : Math.abs(r.three - r.two)
}

/**
 * Says what to fix when the body is not fully in the picture. Image points run 0..1 from
 * the top-left. Feet at the bottom edge make Vision guess the legs (seen in the first test
 * logs), so this comes before any move cue.
 */
export function framingCue(image: Record<string, [number, number]>): string | null {
  const feet = [image.leftAnkle, image.rightAnkle].filter(Boolean)
  if (feet.length < 2 || feet.some((p) => p[1] > 0.95)) {
    return "Step back or tilt the phone down: keep both feet in the picture."
  }
  const top = image.topHead ?? image.head
  if (!top || top[1] < 0.03) return "Step back: keep your head in the picture."
  return null
}
