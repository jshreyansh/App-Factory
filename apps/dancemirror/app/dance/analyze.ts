/** On-device beat analysis: decode the video's audio to PCM, then find the beat grid. */
import { File } from "expo-file-system"

import { analyzeBeats, type BeatAnalysis } from "./beats"
import AudioPcm from "../../modules/audio-pcm"

export const ANALYSIS_SAMPLE_RATE = 22050

export type AnalysisOutcome =
  | (Extract<BeatAnalysis, { detected: true }> & { duration: number })
  | (Extract<BeatAnalysis, { detected: false }> & { duration?: number })
  | { detected: false; reason: "no_audio" | "failed"; confidence: 0; duration?: number }

export async function analyzeVideoBeats(videoUri: string): Promise<AnalysisOutcome> {
  let pcmUri: string | undefined
  try {
    const decoded = await AudioPcm.decodeToMonoPcmAsync(videoUri, ANALYSIS_SAMPLE_RATE)
    if (!decoded.hasAudio || !decoded.uri || decoded.sampleCount === 0) {
      return { detected: false, reason: "no_audio", confidence: 0, duration: decoded.duration }
    }
    pcmUri = decoded.uri
    // expo-file-system can't read on web, where the PCM comes back as a blob: URI.
    const buffer = pcmUri.startsWith("file://")
      ? await new File(pcmUri).arrayBuffer()
      : await (await fetch(pcmUri)).arrayBuffer()
    const pcm = new Float32Array(buffer, 0, Math.floor(buffer.byteLength / 4))
    const result = analyzeBeats(pcm, decoded.sampleRate)
    return result.detected
      ? { ...result, duration: decoded.duration || pcm.length / decoded.sampleRate }
      : { ...result, duration: decoded.duration }
  } catch {
    return { detected: false, reason: "failed", confidence: 0 }
  } finally {
    if (pcmUri?.startsWith("file://")) {
      try {
        const f = new File(pcmUri)
        if (f.exists) f.delete()
      } catch {
        // temporary file; ignore
      }
    }
  }
}
