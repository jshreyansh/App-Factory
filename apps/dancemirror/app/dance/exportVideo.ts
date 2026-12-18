/** Stitches the reference and a take side by side into one mp4, on the phone (build 3 and later). */
import { limbOfBone, VISION_19, type LimbColours } from "@app-factory/movement-engine"

import type { Session, Take } from "./sessions"
import { ensureReferencePoses, ensureTakePoses } from "./skeleton"
import { readTakeScore } from "./takeScoring"
import MirrorStudio from "../../modules/mirror-studio"

export const WATERMARK = "Made with MirrorStep"

export const canExportSideBySide = MirrorStudio !== null

const LIMB_OF_BONE = limbOfBone(VISION_19)

/** The take's per-limb match colours, spread to one row per bone in the skeleton's bone order. */
export function boneBandsFromLimbs(limbs: LimbColours): { times: number[]; bands: string[] } {
  const blank = "-".repeat(limbs.times.length)
  return {
    times: limbs.times,
    bands: LIMB_OF_BONE.map((limb) => {
      const i = limbs.names.indexOf(limb)
      return i >= 0 ? (limbs.bands[i] ?? blank) : blank
    }),
  }
}

export async function exportSideBySide(
  session: Session,
  take: Take,
  opts: { watermark: boolean; skeleton: boolean },
): Promise<string> {
  if (!MirrorStudio) throw new Error("Update the app to export side by side.")
  const isMusic = session.kind === "audio"
  const [referencePoses, takePoses] = opts.skeleton
    ? await Promise.all([
        isMusic ? Promise.resolve(null) : ensureReferencePoses(session.id),
        ensureTakePoses(session.id, take.id),
      ])
    : [null, null]
  const judged = readTakeScore(take)
  const { uri } = await MirrorStudio.exportSideBySideAsync({
    referenceUri: session.videoUri,
    takeUri: take.uri,
    referenceStart: take.segmentStart,
    referenceEnd: take.segmentEnd,
    speed: take.speed || 1,
    referenceMirrored: session.mirrored,
    posterUri: isMusic ? session.posterUri : undefined,
    posterTitle: isMusic ? session.title : undefined,
    watermark: opts.watermark ? WATERMARK : undefined,
    referencePoses: referencePoses ?? undefined,
    takePoses: takePoses ?? undefined,
    takeBoneBands: takePoses && judged?.limbs ? boneBandsFromLimbs(judged.limbs) : undefined,
    scoreText: opts.skeleton && judged ? `${judged.score} · ${judged.label}` : undefined,
  })
  return uri
}
