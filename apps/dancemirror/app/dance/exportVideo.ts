/** Stitches the reference and a take side by side into one mp4, on the phone (build 3 and later). */
import type { Session, Take } from "./sessions"
import { ensureReferencePoses, ensureTakePoses } from "./skeleton"
import MirrorStudio from "../../modules/mirror-studio"

export const WATERMARK = "Made with MirrorStep"

export const canExportSideBySide = MirrorStudio !== null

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
  })
  return uri
}
