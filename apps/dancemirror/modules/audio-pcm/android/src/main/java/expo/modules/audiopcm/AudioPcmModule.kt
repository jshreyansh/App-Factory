package expo.modules.audiopcm

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Android is not shipped yet. Report "no audio" so the app falls back to marking steps by hand.
class AudioPcmModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AudioPcm")

    AsyncFunction("decodeToMonoPcmAsync") { _: String, sampleRate: Double, promise: Promise ->
      promise.resolve(
        mapOf(
          "hasAudio" to false,
          "sampleRate" to sampleRate,
          "sampleCount" to 0,
          "duration" to 0
        )
      )
    }
  }
}
