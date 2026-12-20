import type { SkeletonSpec } from "./types"

/**
 * Apple Vision's 19-point body, in the order MirrorStudio's detectPosesAsync returns it.
 * Left and right are the person's own.
 */
export const VISION_19: SkeletonSpec = {
  name: "vision19",
  joints: [
    "nose",
    "leftEye",
    "rightEye",
    "leftEar",
    "rightEar",
    "neck",
    "leftShoulder",
    "rightShoulder",
    "leftElbow",
    "rightElbow",
    "leftWrist",
    "rightWrist",
    "root",
    "leftHip",
    "rightHip",
    "leftKnee",
    "rightKnee",
    "leftAnkle",
    "rightAnkle",
  ],
  bones: [
    [5, 6], // 0 neck to left shoulder
    [5, 7], // 1 neck to right shoulder
    [6, 8], // 2 left upper arm
    [8, 10], // 3 left forearm
    [7, 9], // 4 right upper arm
    [9, 11], // 5 right forearm
    [5, 12], // 6 spine
    [12, 13], // 7 root to left hip
    [12, 14], // 8 root to right hip
    [13, 15], // 9 left thigh
    [15, 17], // 10 left shin
    [14, 16], // 11 right thigh
    [16, 18], // 12 right shin
    [0, 5], // 13 head
    [6, 7], // 14 shoulder line
    [13, 14], // 15 hip line
  ],
  mirrorPairs: [
    [1, 2],
    [3, 4],
    [6, 7],
    [8, 9],
    [10, 11],
    [13, 14],
    [15, 16],
    [17, 18],
  ],
  centre: [13, 14, 12],
  torsoTop: [5, 6, 7],
  torsoBottom: [12, 13, 14],
  compareBones: [2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15],
  limbs: {
    leftArm: [2, 3],
    rightArm: [4, 5],
    leftLeg: [9, 10],
    rightLeg: [11, 12],
    body: [0, 1, 6, 7, 8, 13, 14, 15],
  },
  endJoints: [10, 11, 17, 18, 0],
}

/** Which named body part each bone belongs to. */
export function limbOfBone(spec: SkeletonSpec): string[] {
  const out: string[] = spec.bones.map(() => "body")
  for (const [name, bones] of Object.entries(spec.limbs)) for (const b of bones) out[b] = name
  return out
}
