import { registerWebModule, NativeModule } from "expo"

import type { DecodeResult } from "./AudioPcmModule"

/**
 * Web: decode with the browser's Web Audio API, mix to mono and resample to `sampleRate`.
 * Returns the samples as a blob: URI holding Float32 little-endian data.
 */
class AudioPcmModule extends NativeModule {
  async decodeToMonoPcmAsync(uri: string, sampleRate: number): Promise<DecodeResult> {
    const bytes = await (await fetch(uri)).arrayBuffer()
    const ctx = new AudioContext()
    let decoded: AudioBuffer
    try {
      decoded = await ctx.decodeAudioData(bytes)
    } catch {
      await ctx.close()
      return { hasAudio: false, sampleRate, sampleCount: 0, duration: 0 }
    }
    await ctx.close()
    const frames = Math.ceil(decoded.duration * sampleRate)
    const offline = new OfflineAudioContext(1, Math.max(1, frames), sampleRate)
    const src = offline.createBufferSource()
    src.buffer = decoded
    src.connect(offline.destination)
    src.start()
    const rendered = await offline.startRendering()
    const mono = rendered.getChannelData(0)
    const copy = new Float32Array(mono.length)
    copy.set(mono)
    const blob = new Blob([copy.buffer], { type: "application/octet-stream" })
    return {
      hasAudio: true,
      uri: URL.createObjectURL(blob),
      sampleRate,
      sampleCount: copy.length,
      duration: copy.length / sampleRate,
    }
  }
}

export default registerWebModule(AudioPcmModule, "AudioPcm")
