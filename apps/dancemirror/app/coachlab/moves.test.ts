import {
  angle2,
  angle3,
  framingCue,
  gap,
  moveById,
  tilt3,
  type Joints2D,
  type Joints3D,
} from "./moves"

// A person side-on in a deep squat: knees bent to 90°, trunk upright. y is up, metres.
const squat3: Joints3D = {
  root: [0, 0, 0],
  spine: [0, 0.25, 0],
  neck: [0, 0.5, 0],
  head: [0, 0.65, 0],
  leftShoulder: [0, 0.5, 0.15],
  rightShoulder: [0, 0.5, -0.15],
  leftHip: [0, 0, 0.1],
  rightHip: [0, 0, -0.1],
  leftKnee: [0.45, 0, 0.1],
  rightKnee: [0.45, 0, -0.1],
  leftAnkle: [0.45, -0.45, 0.1],
  rightAnkle: [0.45, -0.45, -0.1],
}

// The same pose in the picture (x right, y down), seen from the side, on a 1:1 picture.
const squat2: Joints2D = {
  root: [0.4, 0.5],
  neck: [0.4, 0.2],
  leftShoulder: [0.4, 0.2],
  rightShoulder: [0.4, 0.2],
  leftHip: [0.4, 0.5],
  rightHip: [0.4, 0.5],
  leftKnee: [0.7, 0.5],
  rightKnee: [0.7, 0.5],
  leftAnkle: [0.7, 0.8],
  rightAnkle: [0.7, 0.8],
}

describe("coach lab angles", () => {
  it("measures a right angle in 3D and 2D", () => {
    expect(angle3([1, 0, 0], [0, 0, 0], [0, 1, 0])).toBeCloseTo(90)
    expect(angle2([1, 0], [0, 0], [0, 1], 100, 100)).toBeCloseTo(90)
  })

  it("scales picture points by the picture size", () => {
    // In a 1:2 picture, (1,1) from the origin is not 45° but about 63°.
    expect(angle2([1, 0], [0, 0], [1, 1], 100, 200)).toBeCloseTo(63.43, 1)
  })

  it("returns null when a joint is missing", () => {
    expect(angle3(undefined, [0, 0, 0], [1, 0, 0])).toBeNull()
  })

  it("reads level and upright", () => {
    expect(tilt3([0, 0, 0], [1, 0, 0])).toBeCloseTo(0)
    expect(tilt3([0, 0, 0], [0, 1, 0])).toBeCloseTo(90)
  })
})

describe("coach lab moves", () => {
  const pose = { three: squat3, two: squat2, width: 1000, height: 1000 }

  it("sees a deep squat as good depth, with 3D and 2D agreeing side-on", () => {
    const check = moveById("squat").check(pose)
    const knee = check.readings.find((r) => r.key === "knee")!
    expect(knee.three).toBe(90)
    expect(knee.two).toBe(90)
    expect(knee.ok).toBe(true)
    expect(gap(knee)).toBe(0)
    expect(check.cue).toMatch(/Good depth/)
  })

  it("asks to step back when legs are missing", () => {
    const check = moveById("squat").check({ three: {}, two: {}, width: 1, height: 1 })
    expect(check.cue).toMatch(/whole body/)
    expect(check.readings.every((r) => r.three == null)).toBe(true)
  })

  it("picks the bent knee as the front knee in a lunge", () => {
    const lunge: Joints3D = {
      ...squat3,
      rightKnee: [0, -0.45, -0.1],
      rightAnkle: [0, -0.9, -0.1],
    }
    const check = moveById("lunge").check({ three: lunge, two: {}, width: 1, height: 1 })
    expect(check.readings[0].three).toBe(90)
    expect(check.readings[1].three).toBe(180)
  })

  it("falls back to the first move for an unknown id", () => {
    // @ts-expect-error testing a bad id
    expect(moveById("nope").id).toBe("squat")
  })
})

describe("framingCue", () => {
  const body: Record<string, [number, number]> = {
    topHead: [0.5, 0.2],
    leftAnkle: [0.55, 0.85],
    rightAnkle: [0.45, 0.85],
  }
  it("is quiet when the whole body is in the picture", () => {
    expect(framingCue(body)).toBeNull()
  })
  it("asks to step back when a foot is at the bottom edge", () => {
    expect(framingCue({ ...body, leftAnkle: [0.55, 0.97] })).toMatch(/feet/)
  })
  it("asks to step back when a foot is missing", () => {
    const { rightAnkle: _drop, ...rest } = body
    expect(framingCue(rest)).toMatch(/feet/)
  })
  it("asks to step back when the head is cut off", () => {
    expect(framingCue({ ...body, topHead: [0.5, 0.01] })).toMatch(/head/)
  })
})
