import { NativeModule, requireNativeModule } from "expo"

export type DecodeResult = {
  hasAudio: boolean
  /** file:// URI of a mono Float32 little-endian PCM file in the temporary folder. */
  uri?: string
  sampleRate: number
  sampleCount: number
  duration: number
}

declare class AudioPcmModule extends NativeModule {
  decodeToMonoPcmAsync(uri: string, sampleRate: number): Promise<DecodeResult>
}

export default requireNativeModule<AudioPcmModule>("AudioPcm")
