import { NativeModule, requireOptionalNativeModule } from "expo"

export type PoseTrack = {
  times: number[]
  /** 19 joints × (x, y, confidence) per frame, 0..1 from the top-left; empty when no one was found. */
  frames: number[][]
  /** Upright picture size the points are measured against (0 when unknown). */
  width?: number
  height?: number
}

export type MediaInfo = {
  duration: number
  hasVideo: boolean
  hasAudio: boolean
  title?: string
  artist?: string
  /** file:// URI of the embedded cover art, saved as a JPEG. */
  artworkUri?: string
}

export type SideBySideOptions = {
  referenceUri: string
  takeUri: string
  referenceStart: number
  referenceEnd: number
  speed: number
  referenceMirrored: boolean
  posterUri?: string
  posterTitle?: string
  watermark?: string
  referencePoses?: PoseTrack
  takePoses?: PoseTrack
  /** Match colours per bone over the take's time (build 4 and later). */
  takeBoneBands?: { times: number[]; bands: string[] }
  /** Drawn on the take's half, like "82 · Great" (build 4 and later). */
  scoreText?: string
}

export type LiveScoreAdvice = {
  ok: boolean
  thermal: "nominal" | "fair" | "serious" | "critical" | "unknown"
  lowPower: boolean
  memoryGB: number
}

type MirrorStudioEvents = {
  /** Share video progress, 0 to 1 (build 8 and later). */
  onShareProgress: (event: { progress: number }) => void
}

declare class MirrorStudioModule extends NativeModule<MirrorStudioEvents> {
  isTestFlight(): boolean
  readMediaInfoAsync(uri: string): Promise<MediaInfo>
  detectPosesAsync(uri: string, fps: number): Promise<PoseTrack>
  exportSideBySideAsync(options: SideBySideOptions): Promise<{ uri: string }>
  /** Build 4 and later. */
  liveScoreAdvice?: () => LiveScoreAdvice
  /** Share templates, from a JSON spec (build 7 and later). */
  renderShareVideoAsync?: (spec: string) => Promise<{ uri: string }>
  renderShareImageAsync?: (spec: string) => Promise<{ uri: string }>
  /** 2 from build 8: whole-video side by side and onShareProgress. Missing on build 7. */
  shareVersion?: () => number
}

/** Null on builds made before this module existed (build 2 and earlier), and off iOS. */
export default requireOptionalNativeModule<MirrorStudioModule>("MirrorStudio")
