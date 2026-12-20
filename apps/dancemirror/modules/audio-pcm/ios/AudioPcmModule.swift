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

  private static func resolveFileURL(_ uri: String) -> URL? {
    if uri.hasPrefix("file://") {
      if let url = URL(string: uri), url.isFileURL {
        return url
      }
      let rawPath = String(uri.dropFirst("file://".count))
      let decoded = rawPath.removingPercentEncoding ?? rawPath
      return URL(fileURLWithPath: decoded)
    }
    if uri.hasPrefix("/") {
      return URL(fileURLWithPath: uri)
    }
    return nil
  }

  private static func decode(uri: String, sampleRate: Double) throws -> [String: Any] {
    guard let url = resolveFileURL(uri) else {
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

    let out = FileManager.default.temporaryDirectory
      .appendingPathComponent("audio-pcm-\(UUID().uuidString).f32")
    FileManager.default.createFile(atPath: out.path, contents: nil)
    let handle = try FileHandle(forWritingTo: out)
    defer { try? handle.close() }

    // Cap at 10 minutes of mono Float32 audio (~53 MB) so very long videos can't OOM the app.
    let maxBytes = Int(sampleRate * 600) * MemoryLayout<Float>.size
    var totalBytes = 0
    while reader.status == .reading && totalBytes < maxBytes {
      guard let sample = output.copyNextSampleBuffer() else { break }
      guard let block = CMSampleBufferGetDataBuffer(sample) else { continue }
      let length = CMBlockBufferGetDataLength(block)
      if length == 0 { continue }
      let take = min(length, maxBytes - totalBytes)
      var chunk = Data(count: take)
      let status = chunk.withUnsafeMutableBytes { raw -> OSStatus in
        guard let base = raw.baseAddress else { return -1 }
        return CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: take, destination: base)
      }
      if status == kCMBlockBufferNoErr {
        handle.write(chunk)
        totalBytes += take
      }
    }
    if reader.status == .reading {
      reader.cancelReading()
    }
    if reader.status == .failed {
      try? FileManager.default.removeItem(at: out)
      throw AudioPcmException(reader.error?.localizedDescription ?? "reading failed")
    }

    let count = totalBytes / MemoryLayout<Float>.size
    return [
      "hasAudio": true,
      "uri": out.absoluteString,
      "sampleRate": sampleRate,
      "sampleCount": count,
      "duration": Double(count) / sampleRate,
    ]
  }
}
