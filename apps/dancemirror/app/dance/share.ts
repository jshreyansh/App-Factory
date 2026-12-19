/** Renders a share template on the phone (build 7 and later), then saves or shares it. */
import { Linking, Share } from "react-native"
import { Asset } from "expo-asset"
import * as MediaLibrary from "expo-media-library"
import type { LimbColours } from "@app-factory/movement-engine"

import { boneBandsFromLimbs } from "./exportVideo"
import { getSession, type Session } from "./sessions"
import { buildShareSpec, templateInfo, type SkeletonMode, type TemplateId } from "./shareTemplates"
import { ensureReferencePoses, ensureTakePoses, readPoses, type PoseTrack } from "./skeleton"
import { readTakeScore } from "./takeScoring"
import MirrorStudio from "../../modules/mirror-studio"

/** True on builds whose phone code can draw the templates. */
export const canShareTemplates =
  !!MirrorStudio?.renderShareVideoAsync && !!MirrorStudio?.renderShareImageAsync

/**
 * 1 on build 7; 2 on build 8 (whole-video side by side, real progress); 3 from build 9, where the
 * phone only draws basic pieces and every template is a layout in app code (motion-cards).
 */
export const shareVersion: number = canShareTemplates
  ? typeof MirrorStudio?.shareVersion === "function"
    ? MirrorStudio.shareVersion()
    : 1
  : 0

/** Side by side with both videos whole needs build 8's renderer. */
export const canFitSideBySide = shareVersion >= 2

/** True when the renderer reports how far along it is. */
export const hasRealProgress = shareVersion >= 2

let iconUri: string | undefined

async function appIcon(): Promise<string | undefined> {
  if (iconUri) return iconUri
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const asset = Asset.fromModule(require("../../assets/images/app-icon-ios.png"))
    await asset.downloadAsync()
    iconUri = asset.localUri ?? undefined
  } catch {
    iconUri = undefined
  }
  return iconUri
}

/** The takes a template shows, so their poses can be read first. */
function takesFor(session: Session, template: TemplateId, picks: string[]): string[] {
  if (template === "journey") return session.takes.map((t) => t.id)
  if (template === "progress") return []
  return picks
}

export type PreviewSkeleton = {
  reference: PoseTrack | null
  /** By the take's file. */
  takes: Record<string, { poses: PoseTrack | null; limbs: LimbColours | null }>
}

/** Poses for the preview's skeleton, worked out the same way the export does. */
export async function previewSkeleton(
  sessionId: string,
  template: TemplateId,
  picks: string[],
): Promise<PreviewSkeleton> {
  const session = getSession(sessionId)
  const out: PreviewSkeleton = { reference: null, takes: {} }
  if (!session) return out
  const ids = takesFor(session, template, picks)
  await Promise.all(
    ids.map(async (id) => {
      const take = session.takes.find((t) => t.id === id)
      if (!take) return
      const poses = await ensureTakePoses(sessionId, id).catch(() => null)
      out.takes[take.uri] = { poses, limbs: readTakeScore(take)?.limbs ?? null }
    }),
  )
  if (template === "sideBySide" && session.kind !== "audio") {
    out.reference = await ensureReferencePoses(sessionId).catch(() => null)
  }
  return out
}

export type Rendered = { uri: string; kind: "image" | "video" }

export async function renderTemplate(
  sessionId: string,
  template: TemplateId,
  picks: string[],
  skeleton: SkeletonMode,
  options: { fit?: boolean; onProgress?: (fraction: number) => void } = {},
): Promise<Rendered> {
  const session0 = getSession(sessionId)
  if (template === "mine") {
    const take = session0?.takes.find((t) => t.id === picks[0]) ?? session0?.takes.at(-1)
    if (!take) throw new Error("This take is gone.")
    options.onProgress?.(1)
    return { uri: take.uri, kind: "video" }
  }
  if (
    !MirrorStudio?.renderShareVideoAsync ||
    !MirrorStudio.renderShareImageAsync ||
    shareVersion < 3
  ) {
    throw new Error("Update MirrorStep to make share videos.")
  }
  const session = getSession(sessionId)
  if (!session) throw new Error("This practice is gone.")
  const info = templateInfo(template)
  const ids = takesFor(session, template, picks)
  const takePoses: Record<string, ReturnType<typeof readPoses>> = {}
  const takeBands: Record<string, ReturnType<typeof boneBandsFromLimbs> | null> = {}
  // Poses frame the picture on the dancer even with the skeleton off. With it off, only poses
  // already read are used, so nothing new has to be worked out first.
  await Promise.all(
    ids.map(async (id) => {
      const take = session.takes.find((t) => t.id === id)
      if (!take) return
      takePoses[id] =
        skeleton === "off" ? readPoses(take.posesUri) : await ensureTakePoses(sessionId, id)
      const judged = readTakeScore(take)
      takeBands[id] = judged?.limbs ? boneBandsFromLimbs(judged.limbs) : null
    }),
  )
  const needsReference = template === "sideBySide" && session.kind !== "audio"
  const referencePoses = needsReference
    ? skeleton === "off"
      ? readPoses(session.refPosesUri)
      : await ensureReferencePoses(sessionId)
    : null
  const fresh = getSession(sessionId) ?? session
  const spec = buildShareSpec({
    session: fresh,
    template,
    picks,
    skeleton,
    iconUri: await appIcon(),
    referencePoses,
    takePoses,
    takeBands,
    fit: options.fit && canFitSideBySide,
  })
  if (spec.scenes.length === 0) throw new Error("There's nothing to put in this one yet.")
  const json = JSON.stringify(spec)
  const listener =
    hasRealProgress && options.onProgress && info.kind === "video"
      ? MirrorStudio.addListener("onShareProgress", (e) => options.onProgress?.(e.progress))
      : null
  try {
    const { uri } =
      info.kind === "image"
        ? await MirrorStudio.renderShareImageAsync(json)
        : await MirrorStudio.renderShareVideoAsync(json)
    options.onProgress?.(1)
    return { uri, kind: info.kind }
  } finally {
    listener?.remove()
  }
}

/** Saves to Photos. Returns the new item's id, for opening it in Instagram. */
export async function saveToPhotos(uri: string): Promise<string | null> {
  const perm = await MediaLibrary.requestPermissionsAsync(true)
  if (!perm.granted) throw new Error("Allow adding to Photos to save it.")
  try {
    const asset = await MediaLibrary.createAssetAsync(uri)
    return asset.id
  } catch {
    await MediaLibrary.saveToLibraryAsync(uri)
    return null
  }
}

/**
 * Saves to Photos and opens Instagram with it ready to post. Returns false when Instagram
 * isn't on the phone, so the caller can fall back to the share sheet.
 */
export async function openInInstagram(uri: string): Promise<boolean> {
  const id = await saveToPhotos(uri)
  if (!id) return false
  const localId = id.split("/")[0]
  const url = `instagram://library?LocalIdentifier=${encodeURIComponent(localId)}`
  try {
    if (!(await Linking.canOpenURL(url))) return false
    await Linking.openURL(url)
    return true
  } catch {
    return false
  }
}

export async function shareFile(uri: string): Promise<void> {
  await Share.share({ url: uri })
}
