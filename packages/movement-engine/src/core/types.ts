/**
 * Shapes shared by the whole engine. A pose track is what a pose reader (Apple Vision today)
 * hands over; a clip is the same movement cleaned and sampled at a steady rate.
 */

/** Raw poses: one flat [x, y, confidence] list per frame, x and y 0..1 from the top-left. */
export type PoseTrack = {
  times: number[]
  frames: number[][]
  /** Picture size, for the width-to-height ratio; square is assumed when missing. */
  width?: number
  height?: number
}

/** How a body's joints connect, and which joints swap sides in a mirror. */
export type SkeletonSpec = {
  name: string
  joints: readonly string[]
  /** Joint index pairs, drawn and compared as bones. */
  bones: readonly (readonly [number, number])[]
  /** Left and right joint pairs, swapped when mirroring. */
  mirrorPairs: readonly (readonly [number, number])[]
  /** Joints whose middle is the body's centre (the hips). */
  centre: readonly number[]
  /** Joints at the top and bottom of the torso; their distance is the body's size. */
  torsoTop: readonly number[]
  torsoBottom: readonly number[]
  /** Bones (indexes into `bones`) compared when judging shape. */
  compareBones: readonly number[]
  /** Named body parts, each a list of bone indexes, for feedback and colours. */
  limbs: Readonly<Record<string, readonly number[]>>
  /** Joints at the ends of the limbs, where direction changes show most. */
  endJoints: readonly number[]
}

/**
 * Movement sampled at a steady rate. `data` holds x, y, confidence per joint per frame,
 * with x already scaled by the picture's width over height so distances are true.
 * Confidence 0 means the joint wasn't seen.
 */
export type Clip = {
  spec: SkeletonSpec
  fps: number
  /** Time of frame 0, in the source video's seconds. */
  start: number
  frameCount: number
  data: Float32Array
}

export const STRIDE = 3
