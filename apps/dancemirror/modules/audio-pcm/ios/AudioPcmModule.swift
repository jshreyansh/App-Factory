import AVFoundation
import ExpoModulesCore

internal final class AudioPcmException: GenericException<String> {
  override var reason: String {
    "Could not read the video's audio: \(param)"
  }
}

/// Decodes the audio track of a local video (or audio) file to mono PCM on the phone,
/// so beat detection can run in JavaScript with no server.
public class AudioPcmModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AudioPcm")

    /// Returns a mono Float32 PCM file at `sampleRate` Hz.
    /// Result: `{ hasAudio, uri?, sampleRate, sampleCount, duration }`.
    AsyncFunction("decodeToMonoPcmAsync") { (uri: String, sampleRate: Double, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          let result = try Self.decode(uri: uri, sampleRate: sampleRate)
          promise.resolve(result)
        } catch {
          promise.reject(AudioPcmException(error.localizedDescription))
        }
      }
    }
  }

  private static func decode(uri: String, sampleRate: Double) throws -> [String: Any] {
    guard let url = URL(string: uri), url.isFileURL else {
      throw AudioPcmException("only local file:// videos are supported")
    }
    let asset = AVURLAsset(url: url)
    guard let track = asset.tracks(withMediaType: .audio).first else {
      return ["hasAudio": false, "sampleRate": sampleRate, "sampleCount": 0, "duration": 0]
    }

    let reader = try AVAssetReader(asset: asset)
    let settings: [String: Any] = [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: sampleRate,
      AVNumberOfChannelsKey: 1,
      AVLinearPCMBitDepthKey: 32,
      AVLinearPCMIsFloatKey: true,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ]
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: settings)
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else {
      throw AudioPcmException("the audio format can't be decoded")
    }
    reader.add(output)
    guard reader.startReading() else {
      throw AudioPcmException(reader.error?.localizedDescription ?? "reading failed to start")
    }

    var pcm = Data()
    while reader.status == .reading {
      guard let sample = output.copyNextSampleBuffer() else { break }
      guard let block = CMSampleBufferGetDataBuffer(sample) else { continue }
      let length = CMBlockBufferGetDataLength(block)
      if length == 0 { continue }
      var chunk = Data(count: length)
      let status = chunk.withUnsafeMutableBytes { raw -> OSStatus in
        guard let base = raw.baseAddress else { return -1 }
        return CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: base)
      }
      if status == kCMBlockBufferNoErr {
        pcm.append(chunk)
      }
    }
    if reader.status == .failed {
      throw AudioPcmException(reader.error?.localizedDescription ?? "reading failed")
    }

    let out = FileManager.default.temporaryDirectory
      .appendingPathComponent("audio-pcm-\(UUID().uuidString).f32")
    try pcm.write(to: out)
    let count = pcm.count / MemoryLayout<Float>.size
    return [
      "hasAudio": true,
      "uri": out.absoluteString,
      "sampleRate": sampleRate,
      "sampleCount": count,
      "duration": Double(count) / sampleRate,
    ]
  }
}
