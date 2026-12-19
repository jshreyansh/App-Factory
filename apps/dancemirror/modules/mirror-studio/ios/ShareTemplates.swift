import AVFoundation
import CoreImage
import UIKit

// MARK: - Spec (sent from JS as JSON)

/// A share video: scenes played one after another at 1080 × 1920, 30 fps, with the reference's
/// music under all of them. JS decides what each scene shows; this file draws and animates it.
struct ShareSpec: Decodable {
  var iconUri: String?
  var audioUri: String?
  /// "off", "plain" or "colors".
  var skeleton: String?
  var scenes: [ShareScene]
}

struct ShareScene: Decodable {
  /// "best", "split", "journey", "progress", "step" or "logo".
  var kind: String
  var duration: Double
  var clips: [ShareClip]?
  /// Reference-audio second this scene's music starts at, or nil for silence.
  var audioStart: Double?
  /// Reference seconds per output second for the music.
  var audioRate: Double?
  var title: String?
  var leftLabel: String?
  var rightLabel: String?
  var badge: String?
  var steps: [ShareStepMark]?
  var caption: String?
  /// Adds the running time, like "Same moment · 0:04".
  var captionClock: Bool?
  /// "fade", "open", "slide" or "story".
  var intro: String?
  /// Fades to black over the last moments.
  var outro: Bool?
  var storyCount: Int?
  var storyIndex: Int?
  var heading: String?
  var headingSub: String?
  var best: Bool?
  var progress: ShareProgress?
  /// "count" or "curve", shown from `endPanelAt` (scene seconds).
  var endPanel: String?
  var endPanelAt: Double?
  var panelTitle: String?
  var stepCard: ShareStepCard?
  /// Split scenes: both pictures whole, portrait and side by side, instead of filling the frame.
  var fit: Bool?
}

struct ShareClip: Decodable {
  var uri: String
  /// Source second the clip starts at.
  var start: Double
  /// Source seconds per output second.
  var rate: Double
  var mirrored: Bool?
  var poses: ShareTrack?
  var bands: ShareBands?
  var posterUri: String?
  var posterTitle: String?
}

struct ShareTrack: Decodable {
  var times: [Double]
  var frames: [[Double]]
}

struct ShareBands: Decodable {
  var times: [Double]
  var bands: [String]
}

struct ShareStepMark: Decodable {
  /// Scene seconds.
  var at: Double
  var label: String
}

struct SharePoint: Decodable {
  var take: Int
  var score: Double
}

struct ShareProgress: Decodable {
  var label: String
  var from: Int
  var to: Int
  var points: [SharePoint]
  /// Take number of the best take.
  var bestTake: Int
  var subline: String
  var note: String
  /// Draw the curve only up to this take number.
  var upto: Int?
}

struct ShareStepCard: Decodable {
  var label: String
  var title: String
  var accent: String
  var count: Int
  /// Steps learned, 0-based.
  var learned: [Int]
  var note: String
}

// MARK: - Module entry points

enum ShareRenderer {
  static let size = CGSize(width: 1080, height: 1920)
  static let fps: Int32 = 30

  static func renderVideo(
    json: String, progress: ((Double) -> Void)? = nil, done: @escaping (Result<URL, Error>) -> Void
  ) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let spec = try JSONDecoder().decode(ShareSpec.self, from: Data(json.utf8))
        try run(spec: spec, progress: progress, done: done)
      } catch {
        done(.failure(error))
      }
    }
  }

  /// The last frame of the spec's first card scene (the progress card), as a PNG.
  static func renderImage(json: String, done: @escaping (Result<URL, Error>) -> Void) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let spec = try JSONDecoder().decode(ShareSpec.self, from: Data(json.utf8))
        guard let scene = spec.scenes.first else { throw MirrorStudioException("Nothing to draw.") }
        let icon = spec.iconUri.flatMap(loadImage)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        let image = renderer.image { ctx in
          let c = ctx.cgContext
          c.scaleBy(x: size.width / ShareArt.W, y: size.width / ShareArt.W)
          ShareArt.drawCard(scene, t: 1000, icon: icon, ctx: c)
        }
        guard let data = image.pngData() else { throw MirrorStudioException("The picture couldn't be made.") }
        let out = StudioFiles.cachesURL("png")
        try data.write(to: out)
        done(.success(out))
      } catch {
        done(.failure(error))
      }
    }
  }

  static func loadImage(_ uri: String) -> UIImage? {
    guard let url = StudioFiles.fileURL(uri) else { return nil }
    return UIImage(contentsOfFile: url.path)
  }

  private static func frames(_ seconds: Double) -> CMTime {
    CMTime(value: CMTimeValue(max(1, (seconds * Double(fps)).rounded(.down))), timescale: fps)
  }

  private static func run(
    spec: ShareSpec, progress: ((Double) -> Void)?, done: @escaping (Result<URL, Error>) -> Void
  ) throws {
    let filler = try fillerAsset()
    guard let fillerVideo = filler.tracks(withMediaType: .video).first else {
      throw MirrorStudioException("The video couldn't start.")
    }
    let fillerLength = filler.duration
    let composition = AVMutableComposition()
    guard
      let fillerComp = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw MirrorStudioException("The video couldn't start.") }

    let icon = spec.iconUri.flatMap(loadImage)
    let skeleton = spec.skeleton ?? "colors"

    var audioAsset: AVURLAsset?
    var audioSource: AVAssetTrack?
    if let a = spec.audioUri, let url = StudioFiles.fileURL(a) {
      let asset = AVURLAsset(url: url)
      audioAsset = asset
      audioSource = asset.tracks(withMediaType: .audio).first
    }
    var audioComp: AVMutableCompositionTrack?
    if audioSource != nil {
      audioComp = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
    }

    var cursor = CMTime.zero
    var instructions: [ShareInstruction] = []
    var assets: [String: AVURLAsset] = [:]

    for scene in spec.scenes {
      var wanted = max(0.2, scene.duration)
      var placed: [ShareRuntimeClip] = []
      var sources: [(AVAssetTrack, ShareClip)?] = []

      // Clamp the scene to what its clips can play.
      for clip in scene.clips ?? [] {
        guard let url = StudioFiles.fileURL(clip.uri) else {
          sources.append(nil)
          continue
        }
        let asset = assets[clip.uri] ?? AVURLAsset(url: url)
        assets[clip.uri] = asset
        guard let track = asset.tracks(withMediaType: .video).first else {
          sources.append(nil)
          continue
        }
        let rate = clip.rate > 0 ? clip.rate : 1
        let available = (CMTimeGetSeconds(asset.duration) - max(0, clip.start)) / rate
        wanted = min(wanted, available)
        sources.append((track, clip))
      }
      if !(scene.clips ?? []).isEmpty && wanted < 0.4 { continue }

      let duration = frames(wanted)
      let range = CMTimeRange(start: cursor, duration: duration)

      // A blank clip under every scene so each frame is drawn, cards included.
      try fillerComp.insertTimeRange(CMTimeRange(start: .zero, duration: fillerLength), of: fillerVideo, at: cursor)
      fillerComp.scaleTimeRange(CMTimeRange(start: cursor, duration: fillerLength), toDuration: duration)

      var required: [NSValue] = [NSNumber(value: fillerComp.trackID)]
      for (index, clip) in (scene.clips ?? []).enumerated() {
        let source = index < sources.count ? sources[index] : nil
        var runtime = ShareRuntimeClip(clip: clip, skeleton: skeleton)
        if let (track, _) = source,
          let comp = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
        {
          let rate = clip.rate > 0 ? clip.rate : 1
          let sourceRange = CMTimeRange(
            start: CMTime(seconds: max(0, clip.start), preferredTimescale: 600),
            duration: CMTime(seconds: CMTimeGetSeconds(duration) * rate, preferredTimescale: 600))
          try comp.insertTimeRange(sourceRange, of: track, at: cursor)
          comp.scaleTimeRange(CMTimeRange(start: cursor, duration: sourceRange.duration), toDuration: duration)
          runtime.trackID = comp.trackID
          runtime.orientation = StudioFiles.orientation(for: track.preferredTransform)
          runtime.size = StudioFiles.uprightSize(track.naturalSize, runtime.orientation)
          required.append(NSNumber(value: comp.trackID))
        } else {
          runtime.poster = posterImage(clip)
          if let p = runtime.poster { runtime.size = p.extent.size }
        }
        runtime.frame(over: CMTimeGetSeconds(duration))
        placed.append(runtime)
      }

      if let audioComp, let audioSource, let audioAsset, let start = scene.audioStart, start >= 0 {
        let rate = (scene.audioRate ?? 1) > 0 ? (scene.audioRate ?? 1) : 1
        let total = CMTimeGetSeconds(audioAsset.duration)
        let length = min(CMTimeGetSeconds(duration) * rate, total - start)
        if length > 0.1 {
          let src = CMTimeRange(
            start: CMTime(seconds: start, preferredTimescale: 600),
            duration: CMTime(seconds: length, preferredTimescale: 600))
          try audioComp.insertTimeRange(src, of: audioSource, at: cursor)
          if abs(rate - 1) > 0.001 {
            audioComp.scaleTimeRange(
              CMTimeRange(start: cursor, duration: src.duration),
              toDuration: CMTime(seconds: length / rate, preferredTimescale: 600))
          }
        }
      }

      instructions.append(
        ShareInstruction(timeRange: range, scene: scene, clips: placed, required: required, icon: icon))
      cursor = cursor + duration
    }

    guard !instructions.isEmpty else { throw MirrorStudioException("There was nothing to put in the video.") }

    let video = AVMutableVideoComposition()
    video.customVideoCompositorClass = ShareCompositor.self
    video.renderSize = size
    video.frameDuration = CMTime(value: 1, timescale: fps)
    video.instructions = instructions

    guard let session = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality) else {
      throw MirrorStudioException("The video couldn't start.")
    }
    if let audioComp, !audioComp.segments.isEmpty {
      let params = AVMutableAudioMixInputParameters(track: audioComp)
      let total = cursor
      let fadeIn = CMTime(seconds: 0.3, preferredTimescale: 600)
      let fadeOut = CMTime(seconds: min(1.4, CMTimeGetSeconds(total) / 3), preferredTimescale: 600)
      params.setVolumeRamp(fromStartVolume: 0, toEndVolume: 1, timeRange: CMTimeRange(start: .zero, duration: fadeIn))
      params.setVolumeRamp(
        fromStartVolume: 1, toEndVolume: 0, timeRange: CMTimeRange(start: total - fadeOut, duration: fadeOut))
      let mix = AVMutableAudioMix()
      mix.inputParameters = [params]
      session.audioMix = mix
    }
    let out = StudioFiles.cachesURL("mp4")
    session.outputURL = out
    session.outputFileType = .mp4
    session.videoComposition = video
    session.audioTimePitchAlgorithm = .spectral
    session.shouldOptimizeForNetworkUse = true
    // Reports how far along the export is, a few times a second.
    var timer: DispatchSourceTimer?
    if let progress {
      let t = DispatchSource.makeTimerSource(queue: DispatchQueue.main)
      t.schedule(deadline: .now() + 0.1, repeating: 0.15)
      var last: Float = -1
      t.setEventHandler {
        let p = session.progress
        if p - last >= 0.01 {
          last = p
          progress(Double(p))
        }
      }
      t.resume()
      timer = t
    }
    session.exportAsynchronously {
      timer?.cancel()
      switch session.status {
      case .completed:
        done(.success(out))
      default:
        try? FileManager.default.removeItem(at: out)
        done(.failure(session.error ?? MirrorStudioException("The video didn't finish.")))
      }
    }
  }

  private static func posterImage(_ clip: ShareClip) -> CIImage? {
    if let p = clip.posterUri, let img = loadImage(p), let cg = img.cgImage { return CIImage(cgImage: cg) }
    return ShareArt.songCard(title: clip.posterTitle ?? "").map { CIImage(cgImage: $0) }
  }

  /// Two seconds of black at 128 × 128, made once and kept in Caches.
  private static func fillerAsset() throws -> AVURLAsset {
    let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let url = dir.appendingPathComponent("mirrorstep-share-filler-1.mp4")
    if FileManager.default.fileExists(atPath: url.path) {
      let asset = AVURLAsset(url: url)
      if CMTimeGetSeconds(asset.duration) > 1, !asset.tracks(withMediaType: .video).isEmpty { return asset }
      try? FileManager.default.removeItem(at: url)
    }
    let tmp = StudioFiles.tempURL("mp4")
    let writer = try AVAssetWriter(outputURL: tmp, fileType: .mp4)
    let input = AVAssetWriterInput(
      mediaType: .video,
      outputSettings: [
        AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 128, AVVideoHeightKey: 128,
      ])
    input.expectsMediaDataInRealTime = false
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(
      assetWriterInput: input,
      sourcePixelBufferAttributes: [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
        kCVPixelBufferWidthKey as String: 128, kCVPixelBufferHeightKey as String: 128,
      ])
    guard writer.canAdd(input) else { throw MirrorStudioException("The video couldn't start.") }
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? MirrorStudioException("The video couldn't start.") }
    writer.startSession(atSourceTime: .zero)
    var buffer: CVPixelBuffer?
    CVPixelBufferCreate(
      kCFAllocatorDefault, 128, 128, kCVPixelFormatType_32BGRA,
      [kCVPixelBufferIOSurfacePropertiesKey as String: [:]] as CFDictionary, &buffer)
    guard let black = buffer else { throw MirrorStudioException("The video couldn't start.") }
    CVPixelBufferLockBaseAddress(black, [])
    if let base = CVPixelBufferGetBaseAddress(black) {
      memset(base, 0, CVPixelBufferGetDataSize(black))
      // Opaque alpha.
      let bytes = base.assumingMemoryBound(to: UInt8.self)
      let rowBytes = CVPixelBufferGetBytesPerRow(black)
      for y in 0..<128 { for x in 0..<128 { bytes[y * rowBytes + x * 4 + 3] = 255 } }
    }
    CVPixelBufferUnlockBaseAddress(black, [])
    for i in 0..<60 {
      while !input.isReadyForMoreMediaData { usleep(2000) }
      adaptor.append(black, withPresentationTime: CMTime(value: CMTimeValue(i), timescale: 30))
    }
    input.markAsFinished()
    let wait = DispatchSemaphore(value: 0)
    writer.endSession(atSourceTime: CMTime(value: 60, timescale: 30))
    writer.finishWriting { wait.signal() }
    wait.wait()
    guard writer.status == .completed else { throw writer.error ?? MirrorStudioException("The video couldn't start.") }
    try? FileManager.default.removeItem(at: url)
    try FileManager.default.moveItem(at: tmp, to: url)
    return AVURLAsset(url: url)
  }
}

// MARK: - Clips at render time

struct ShareRuntimeClip {
  var trackID = kCMPersistentTrackID_Invalid
  var orientation = CGImagePropertyOrientation.up
  var size = CGSize(width: 1080, height: 1920)
  var poster: CIImage?
  let start: Double
  let rate: Double
  let mirrored: Bool
  let poses: ShareTrack?
  let drawPoses: Bool
  let bandTimes: [Double]
  let bands: [[UInt8]]
  /// Where the dancer is in the picture, 0..1 from the top-left, and how much of it they cover.
  var focus = CGPoint(x: 0.5, y: 0.5)
  var extent = CGSize(width: 0.55, height: 0.85)

  init(clip: ShareClip, skeleton: String) {
    start = max(0, clip.start)
    rate = clip.rate > 0 ? clip.rate : 1
    mirrored = clip.mirrored ?? false
    poses = clip.poses
    drawPoses = skeleton != "off" && clip.poses != nil
    if skeleton == "colors", let b = clip.bands {
      bandTimes = b.times
      bands = b.bands.map { Array($0.utf8) }
    } else {
      bandTimes = []
      bands = []
    }
  }

  /// Works out where the dancer stands over the clip, so the picture can be framed on them.
  mutating func frame(over seconds: Double) {
    guard let poses, !poses.times.isEmpty else { return }
    let end = start + seconds * rate
    var xs: [Double] = []
    var ys: [Double] = []
    for (i, t) in poses.times.enumerated() where t >= start - 0.2 && t <= end + 0.2 {
      let f = poses.frames[i]
      guard f.count == 57 else { continue }
      for j in 0..<19 where f[j * 3 + 2] > 0.3 {
        xs.append(f[j * 3])
        ys.append(f[j * 3 + 1])
      }
    }
    guard xs.count > 40 else { return }
    xs.sort()
    ys.sort()
    func pct(_ a: [Double], _ p: Double) -> Double { a[min(a.count - 1, max(0, Int(Double(a.count - 1) * p)))] }
    var x0 = pct(xs, 0.03)
    var x1 = pct(xs, 0.97)
    let y0 = pct(ys, 0.02)
    let y1 = pct(ys, 0.98)
    if mirrored {
      (x0, x1) = (1 - x1, 1 - x0)
    }
    focus = CGPoint(x: (x0 + x1) / 2, y: (y0 + y1) / 2)
    extent = CGSize(width: max(0.2, x1 - x0), height: max(0.3, y1 - y0))
  }

  func sourceTime(_ local: Double) -> Double { start + local * rate }

  func pose(at local: Double) -> [Double]? {
    guard drawPoses, let poses, !poses.times.isEmpty, poses.times.count == poses.frames.count else { return nil }
    let time = sourceTime(local)
    var lo = 0
    var hi = poses.times.count - 1
    while lo < hi {
      let mid = (lo + hi) / 2
      if poses.times[mid] < time { lo = mid + 1 } else { hi = mid }
    }
    var best = lo
    if lo > 0, abs(poses.times[lo - 1] - time) < abs(poses.times[lo] - time) { best = lo - 1 }
    guard abs(poses.times[best] - time) < 0.35 else { return nil }
    let f = poses.frames[best]
    return f.count == 57 ? f : nil
  }

  func boneColors(at local: Double) -> [CGColor?]? {
    guard !bandTimes.isEmpty, !bands.isEmpty else { return nil }
    let time = sourceTime(local)
    var lo = 0
    var hi = bandTimes.count - 1
    while lo < hi {
      let mid = (lo + hi) / 2
      if bandTimes[mid] < time { lo = mid + 1 } else { hi = mid }
    }
    guard abs(bandTimes[lo] - time) < 0.4 else { return nil }
    return bands.map { row -> CGColor? in
      guard lo < row.count else { return nil }
      switch row[lo] {
      case UInt8(ascii: "2"): return SideBySideInstruction.green
      case UInt8(ascii: "1"): return SideBySideInstruction.amber
      case UInt8(ascii: "0"): return SideBySideInstruction.red
      default: return nil
      }
    }
  }
}

final class ShareInstruction: NSObject, AVVideoCompositionInstructionProtocol {
  let timeRange: CMTimeRange
  let enablePostProcessing = false
  let containsTweening = true
  let requiredSourceTrackIDs: [NSValue]?
  let passthroughTrackID = kCMPersistentTrackID_Invalid

  let scene: ShareScene
  let clips: [ShareRuntimeClip]
  let icon: UIImage?

  init(timeRange: CMTimeRange, scene: ShareScene, clips: [ShareRuntimeClip], required: [NSValue], icon: UIImage?) {
    self.timeRange = timeRange
    self.scene = scene
    self.clips = clips
    self.requiredSourceTrackIDs = required
    self.icon = icon
  }
}

// MARK: - Compositor

final class ShareCompositor: NSObject, AVVideoCompositing {
  private let ciContext = CIContext(options: [.cacheIntermediates: false])

  var sourcePixelBufferAttributes: [String: Any]? {
    [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
  }

  var requiredPixelBufferAttributesForRenderContext: [String: Any] {
    [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
  }

  func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {}

  func cancelAllPendingVideoCompositionRequests() {}

  func startRequest(_ request: AVAsynchronousVideoCompositionRequest) {
    guard let instruction = request.videoCompositionInstruction as? ShareInstruction,
      let out = request.renderContext.newPixelBuffer()
    else {
      request.finish(with: MirrorStudioException("The video couldn't draw a frame."))
      return
    }
    let width = CGFloat(CVPixelBufferGetWidth(out))
    let height = CGFloat(CVPixelBufferGetHeight(out))
    let scene = instruction.scene
    let local = max(0, CMTimeGetSeconds(request.compositionTime - instruction.timeRange.start))
    let duration = CMTimeGetSeconds(instruction.timeRange.duration)
    let s = width / ShareArt.W

    // 1. Pictures, through Core Image (bottom-left origin).
    let fitSplit = scene.kind == "split" && scene.fit == true
    // Whole videos side by side sit on the card colour; everything else is filled edge to edge.
    let base = fitSplit ? CIColor(red: 0.067, green: 0.067, blue: 0.075) : CIColor(red: 0, green: 0, blue: 0)
    var canvas = CIImage(color: base).cropped(to: CGRect(x: 0, y: 0, width: width, height: height))
    var skeletons: [(pose: [Double], rect: CGRect, box: CGRect, clip: ShareRuntimeClip)] = []
    let boxes = ShareArt.clipBoxes(scene, t: local, width: width, height: height)
    for (index, clip) in instruction.clips.enumerated() where index < boxes.count {
      let box = boxes[index]
      guard box.visible.width > 1, box.visible.height > 1 else { continue }
      var image: CIImage?
      if clip.trackID != kCMPersistentTrackID_Invalid, let buffer = request.sourceFrame(byTrackID: clip.trackID) {
        image = CIImage(cvPixelBuffer: buffer).oriented(clip.orientation)
      } else if let poster = clip.poster {
        image = poster
      }
      guard var picture = image else { continue }
      picture = picture.transformed(
        by: CGAffineTransform(translationX: -picture.extent.minX, y: -picture.extent.minY))
      if clip.mirrored && clip.poster == nil {
        picture = picture.transformed(
          by: CGAffineTransform(scaleX: -1, y: 1).translatedBy(x: -picture.extent.width, y: 0))
        picture = picture.transformed(
          by: CGAffineTransform(translationX: -picture.extent.minX, y: -picture.extent.minY))
      }
      let src = picture.extent.size
      guard src.width > 0, src.height > 0 else { continue }
      let rect =
        fitSplit
        ? ShareArt.whole(src: src, box: box.frame)
        : ShareArt.layout(
          src: src, box: box.frame, focus: clip.poster == nil ? clip.focus : CGPoint(x: 0.5, y: 0.5),
          extent: clip.poster == nil ? clip.extent : CGSize(width: 1, height: 1), zoom: box.zoom)
      let visibleCI = ShareArt.ci(box.visible, height: height)
      if !rect.contains(box.frame.insetBy(dx: 1, dy: 1)) {
        // Soft, dark copy of the picture behind it where it doesn't reach the edges.
        let fill = max(box.frame.width / src.width, box.frame.height / src.height)
        let small: CGFloat = 0.25
        let bgRect = CGRect(
          x: box.frame.midX - src.width * fill / 2, y: box.frame.midY - src.height * fill / 2,
          width: src.width * fill, height: src.height * fill)
        let bgCI = ShareArt.ci(bgRect, height: height)
        let bg = picture
          .transformed(by: CGAffineTransform(scaleX: fill * small, y: fill * small))
          .clampedToExtent()
          .applyingGaussianBlur(sigma: 14)
          .applyingFilter("CIColorControls", parameters: [kCIInputBrightnessKey: -0.18, kCIInputSaturationKey: 1.15])
          .transformed(by: CGAffineTransform(scaleX: 1 / small, y: 1 / small))
          .transformed(by: CGAffineTransform(translationX: bgCI.minX, y: bgCI.minY))
          .cropped(to: visibleCI)
        canvas = bg.composited(over: canvas)
      }
      let rectCI = ShareArt.ci(rect, height: height)
      let placed = picture
        .transformed(by: CGAffineTransform(scaleX: rect.width / src.width, y: rect.height / src.height))
        .transformed(by: CGAffineTransform(translationX: rectCI.minX, y: rectCI.minY))
        .cropped(to: visibleCI)
      canvas = placed.composited(over: canvas)
      if let pose = clip.pose(at: local) { skeletons.append((pose, rect, box.visible, clip)) }
    }

    // Frosted glass behind panels.
    for glass in ShareArt.glassRects(scene, t: local, duration: duration) {
      let r = CGRect(x: glass.minX * s, y: glass.minY * s, width: glass.width * s, height: glass.height * s)
      let rCI = ShareArt.ci(r, height: height)
      let blurred = canvas.clampedToExtent().applyingGaussianBlur(sigma: 22).cropped(to: rCI)
      canvas = blurred.composited(over: canvas)
    }

    ciContext.render(canvas, to: out)

    // 2. Drawing, through Core Graphics with UIKit's top-left origin.
    CVPixelBufferLockBaseAddress(out, [])
    defer { CVPixelBufferUnlockBaseAddress(out, []) }
    if let base = CVPixelBufferGetBaseAddress(out),
      let ctx = CGContext(
        data: base, width: Int(width), height: Int(height), bitsPerComponent: 8,
        bytesPerRow: CVPixelBufferGetBytesPerRow(out), space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    {
      ctx.translateBy(x: 0, y: height)
      ctx.scaleBy(x: 1, y: -1)
      UIGraphicsPushContext(ctx)
      for item in skeletons {
        ctx.saveGState()
        ctx.clip(to: item.box)
        ShareArt.drawSkeleton(
          item.pose, in: item.rect, mirrored: item.clip.mirrored, ctx: ctx, lineWidth: max(4, width / 220),
          colors: item.clip.boneColors(at: local))
        ctx.restoreGState()
      }
      ctx.saveGState()
      ctx.scaleBy(x: s, y: s)
      ShareArt.drawScene(scene, t: local, duration: duration, icon: instruction.icon, ctx: ctx)
      ctx.restoreGState()
      UIGraphicsPopContext()
    }
    request.finish(withComposedVideoFrame: out)
  }
}

// MARK: - Art direction

/// Everything drawn on top of the pictures, in design points: 360 × 640, top-left origin.
enum ShareArt {
  static let W: CGFloat = 360
  static let H: CGFloat = 640

  static let red = UIColor(red: 0.882, green: 0, blue: 0.176, alpha: 1)
  static let card = UIColor(red: 0.067, green: 0.067, blue: 0.075, alpha: 1)
  static let grey = UIColor(red: 0.631, green: 0.631, blue: 0.667, alpha: 1)
  static let light = UIColor(red: 0.831, green: 0.831, blue: 0.847, alpha: 1)
  static let dot = UIColor(red: 0.102, green: 0.102, blue: 0.114, alpha: 1)

  // Easing.
  static func clamp(_ v: Double) -> Double { min(1, max(0, v)) }
  static func span(_ t: Double, _ a: Double, _ b: Double) -> Double { clamp((t - a) / max(0.0001, b - a)) }
  static func out3(_ x: Double) -> Double { 1 - pow(1 - x, 3) }
  static func inOut(_ x: Double) -> Double { x < 0.5 ? 4 * x * x * x : 1 - pow(-2 * x + 2, 3) / 2 }
  static func back(_ x: Double) -> Double {
    let c1 = 1.70158
    let c3 = c1 + 1
    return 1 + c3 * pow(x - 1, 3) + c1 * pow(x - 1, 2)
  }

  static func ci(_ r: CGRect, height: CGFloat) -> CGRect {
    CGRect(x: r.minX, y: height - r.maxY, width: r.width, height: r.height)
  }

  struct ClipBox {
    var frame: CGRect
    var visible: CGRect
    var zoom: CGFloat
  }

  /// Where each clip goes at time `t`, in pixels, top-left origin.
  static func clipBoxes(_ scene: ShareScene, t: Double, width: CGFloat, height: CGFloat) -> [ClipBox] {
    let full = CGRect(x: 0, y: 0, width: width, height: height)
    switch scene.kind {
    case "split":
      let gap = round(width / W * 2)
      let paneW = (width - gap) / 2
      // Whole videos: each pane portrait, centred on the card.
      let paneH = scene.fit == true ? round(paneW * 16 / 9) : height
      let top = scene.fit == true ? round((height - paneH) / 2) : 0
      var left = CGRect(x: 0, y: top, width: paneW, height: paneH)
      var right = CGRect(x: paneW + gap, y: top, width: paneW, height: paneH)
      var leftVisible = left
      var rightVisible = right
      if scene.intro == "open" {
        let e = CGFloat(out3(span(t, 0.05, 0.75)))
        leftVisible = CGRect(x: paneW * (1 - e), y: top, width: paneW * e, height: paneH)
        rightVisible = CGRect(x: right.minX, y: top, width: paneW * e, height: paneH)
      } else if scene.intro == "slide" {
        let e = CGFloat(out3(span(t, 0, 0.7)))
        left = left.offsetBy(dx: -paneW * (1 - e), dy: 0)
        right = right.offsetBy(dx: paneW * (1 - e), dy: 0)
        leftVisible = left
        rightVisible = right
      }
      return [ClipBox(frame: left, visible: leftVisible, zoom: 1), ClipBox(frame: right, visible: rightVisible, zoom: 1)]
    case "journey":
      let z = 1 + 0.08 * (1 - out3(span(t, 0, 0.45)))
      return [ClipBox(frame: full, visible: full, zoom: CGFloat(z))]
    default:
      let z = 1 + 0.06 * (1 - out3(span(t, 0, 1.1)))
      return [ClipBox(frame: full, visible: full, zoom: CGFloat(z))]
    }
  }

  /// The whole picture inside its box, centred, nothing cut off.
  static func whole(src: CGSize, box: CGRect) -> CGRect {
    let scale = min(box.width / src.width, box.height / src.height)
    let w = src.width * scale
    let h = src.height * scale
    return CGRect(x: box.midX - w / 2, y: box.midY - h / 2, width: w, height: h)
  }

  /// Design-point frame of the panes when a split shows whole videos.
  static var fitPane: (top: CGFloat, height: CGFloat) {
    let paneH = (W - 2) / 2 * 16 / 9
    return ((H - paneH) / 2, paneH)
  }

  /// Fits a picture to its box: fills it, unless that would cut the dancer off, then shows more.
  static func layout(src: CGSize, box: CGRect, focus: CGPoint, extent: CGSize, zoom: CGFloat) -> CGRect {
    let fill = max(box.width / src.width, box.height / src.height)
    let fit = min(box.width / src.width, box.height / src.height)
    let needW = min(1, extent.width + 0.16)
    let needH = min(1, extent.height + 0.1)
    var scale = max(fit, min(fill, box.width / (src.width * needW), box.height / (src.height * needH)))
    scale *= zoom
    let w = src.width * scale
    let h = src.height * scale
    var x = box.midX - focus.x * w
    var y = box.midY - focus.y * h
    x = w >= box.width ? min(box.minX, max(box.maxX - w, x)) : box.midX - w / 2
    y = h >= box.height ? min(box.minY, max(box.maxY - h, y)) : box.midY - h / 2
    return CGRect(x: x, y: y, width: w, height: h)
  }

  static func drawSkeleton(
    _ pose: [Double], in rect: CGRect, mirrored: Bool, ctx: CGContext, lineWidth: CGFloat, colors: [CGColor?]?
  ) {
    func point(_ i: Int) -> CGPoint? {
      guard pose[i * 3 + 2] > 0.1 else { return nil }
      var x = pose[i * 3]
      if mirrored { x = 1 - x }
      return CGPoint(x: rect.minX + CGFloat(x) * rect.width, y: rect.minY + CGFloat(pose[i * 3 + 1]) * rect.height)
    }
    ctx.setLineCap(.round)
    ctx.setLineWidth(lineWidth)
    let plain = UIColor(red: 0.353, green: 0.949, blue: 0.851, alpha: 0.95).cgColor
    // A soft dark outline first so the lines read on bright clothes.
    ctx.setStrokeColor(UIColor.black.withAlphaComponent(0.28).cgColor)
    ctx.setLineWidth(lineWidth * 2.2)
    for bone in PoseDetector.bones {
      guard let p = point(bone.0), let q = point(bone.1) else { continue }
      ctx.move(to: p)
      ctx.addLine(to: q)
    }
    ctx.strokePath()
    ctx.setLineWidth(lineWidth)
    for (index, bone) in PoseDetector.bones.enumerated() {
      guard let p = point(bone.0), let q = point(bone.1) else { continue }
      var color = plain
      if let colors, index < colors.count, let c = colors[index] { color = c }
      ctx.setStrokeColor(color)
      ctx.move(to: p)
      ctx.addLine(to: q)
      ctx.strokePath()
    }
    ctx.setFillColor(UIColor.white.cgColor)
    for i in 0..<19 {
      guard let p = point(i) else { continue }
      let r = lineWidth * 0.95
      ctx.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
    }
  }

  // MARK: Text and shapes

  static func font(_ size: CGFloat, _ weight: UIFont.Weight, digits: Bool = false) -> UIFont {
    digits ? UIFont.monospacedDigitSystemFont(ofSize: size, weight: weight) : UIFont.systemFont(ofSize: size, weight: weight)
  }

  static func text(
    _ s: String, _ size: CGFloat, _ weight: UIFont.Weight, _ color: UIColor, kern: CGFloat = 0, digits: Bool = false
  ) -> NSAttributedString {
    NSAttributedString(
      string: s, attributes: [.font: font(size, weight, digits: digits), .foregroundColor: color, .kern: kern])
  }

  /// The largest size up to `size` at which a heavy line fits `width`.
  static func fitSize(_ s: String, _ size: CGFloat, width: CGFloat) -> CGFloat {
    let w = text(s, size, .heavy, .white, kern: -1).size().width
    return w <= width ? size : max(28, floor(size * width / w))
  }

  static func join(_ parts: [NSAttributedString]) -> NSAttributedString {
    let m = NSMutableAttributedString()
    parts.forEach { m.append($0) }
    return m
  }

  static func fillRound(_ r: CGRect, _ radius: CGFloat, _ color: UIColor) {
    color.setFill()
    UIBezierPath(roundedRect: r, cornerRadius: radius).fill()
  }

  static func strokeRound(_ r: CGRect, _ radius: CGFloat, _ color: UIColor, _ width: CGFloat = 1) {
    color.setStroke()
    let p = UIBezierPath(roundedRect: r.insetBy(dx: width / 2, dy: width / 2), cornerRadius: radius)
    p.lineWidth = width
    p.stroke()
  }

  /// A rounded label. `x` is its left edge, or its right edge when `alignRight`.
  @discardableResult
  static func pill(
    _ label: String, x: CGFloat, y: CGFloat, fill: UIColor, alignRight: Bool = false, alpha: CGFloat = 1,
    size: CGFloat = 13, ctx: CGContext
  ) -> CGRect {
    let t = text(label, size, .bold, .white)
    let ts = t.size()
    let r = CGRect(x: alignRight ? x - ts.width - 24 : x, y: y, width: ts.width + 24, height: ts.height + 12)
    ctx.saveGState()
    ctx.setAlpha(alpha)
    fillRound(r, 14, fill)
    t.draw(at: CGPoint(x: r.minX + 12, y: r.minY + 6))
    ctx.restoreGState()
    return r
  }

  static func drawIcon(_ icon: UIImage?, _ r: CGRect, radius: CGFloat) {
    guard let icon else {
      fillRound(r, radius, red)
      return
    }
    UIGraphicsGetCurrentContext()?.saveGState()
    UIBezierPath(roundedRect: r, cornerRadius: radius).addClip()
    icon.draw(in: r)
    UIGraphicsGetCurrentContext()?.restoreGState()
  }

  /// The small MirrorStep mark that sits in a corner of every video frame.
  static func mark(right: CGFloat, top: CGFloat, icon: UIImage?) {
    let t = text("MirrorStep", 11, .bold, .white)
    let ts = t.size()
    let w = 4 + 22 + 6 + ts.width + 9
    let r = CGRect(x: W - right - w, y: top, width: w, height: 30)
    fillRound(r, 15, UIColor.black.withAlphaComponent(0.42))
    drawIcon(icon, CGRect(x: r.minX + 4, y: r.minY + 4, width: 22, height: 22), radius: 5)
    t.draw(at: CGPoint(x: r.minX + 32, y: r.midY - ts.height / 2))
  }

  /// The take-by-take curve. `draw` is how much of the line is drawn, 0..1.
  static func curve(
    _ points: [SharePoint], bestTake: Int, upto: Int?, in r: CGRect, draw: Double, mini: Bool, pop: Double = 1,
    ctx: CGContext
  ) {
    guard !points.isEmpty else { return }
    let shown = points.filter { upto == nil || $0.take <= upto! }
    let scores = points.map(\.score)
    let lo = scores.min() ?? 0
    let hi = scores.max() ?? 100
    let plotTop = r.minY + (mini ? 10 : r.height * 0.15)
    let plotBottom = r.maxY - (mini ? 26 : r.height * 0.25)
    let x0 = r.minX + 14
    let x1 = r.maxX - 14
    func pos(_ i: Int, _ s: Double) -> CGPoint {
      let x = points.count == 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * CGFloat(i) / CGFloat(points.count - 1)
      let f = hi - lo < 0.5 ? 0.5 : (hi - s) / (hi - lo)
      return CGPoint(x: x, y: plotTop + (plotBottom - plotTop) * CGFloat(f))
    }
    let all = points.enumerated().map { pos($0.offset, $0.element.score) }
    let pts = Array(all.prefix(shown.count))

    // Labels under every slot.
    for (i, p) in points.enumerated() {
      let label = text("T\(p.take)", mini ? 10 : 12, .semibold, grey)
      let ls = label.size()
      label.draw(at: CGPoint(x: all[i].x - ls.width / 2, y: r.maxY - ls.height - (mini ? 4 : 2)))
    }

    // Line, drawn in. `draw` runs along the takes: 0.5 of three takes is the first line done.
    let along = pts.count > 1 ? CGFloat(clamp(draw)) * CGFloat(pts.count - 1) : 0
    if pts.count > 1, along > 0 {
      let path = UIBezierPath()
      path.move(to: pts[0])
      for i in 1..<pts.count {
        let f = min(1, along - CGFloat(i - 1))
        guard f > 0 else { break }
        path.addLine(to: CGPoint(x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f))
        if f < 1 { break }
      }
      path.lineWidth = mini ? 3 : 4
      path.lineCapStyle = .round
      path.lineJoinStyle = .round
      UIColor.white.setStroke()
      path.stroke()
    }

    // Dots appear as the line reaches them; the best one pops in red.
    for (i, p) in pts.enumerated() {
      let reached = pts.count > 1 ? CGFloat(i) <= along + 0.001 : draw > 0
      guard reached else { continue }
      let isBest = shown[i].take == bestTake && pop > 0
      var radius: CGFloat = mini ? 4 : 5
      if isBest { radius = (mini ? 6 : 7) * CGFloat(max(0.4, back(clamp(pop)))) }
      let d = CGRect(x: p.x - radius, y: p.y - radius, width: radius * 2, height: radius * 2)
      (isBest ? red : UIColor.white).setFill()
      UIBezierPath(ovalIn: d).fill()
      dot.setStroke()
      let ring = UIBezierPath(ovalIn: d)
      ring.lineWidth = 2
      ring.stroke()
    }
    _ = ctx
  }

  /// "52 to 89", with "to" in grey and the second number in red.
  static func fromTo(_ from: Int, _ to: Int, size: CGFloat, small: CGFloat) -> NSAttributedString {
    if to <= from {
      return text("\(to)", size, .heavy, red, digits: true)
    }
    return join([
      text("\(from) ", size, .heavy, .white, digits: true),
      text("to", small, .semibold, grey),
      text(" \(to)", size, .heavy, red, digits: true),
    ])
  }

  // MARK: Glass

  static func panelRect(_ scene: ShareScene) -> CGRect {
    switch scene.kind {
    case "journey": return CGRect(x: 12, y: H - 16 - 104, width: W - 24, height: 104)
    default: return CGRect(x: 12, y: H - 16 - 132, width: W - 24, height: 132)
    }
  }

  static func countRect() -> CGRect { CGRect(x: W / 2 - 110, y: H / 2 - 52, width: 220, height: 104) }

  /// Regions to blur under the frosted panels at time `t`.
  static func glassRects(_ scene: ShareScene, t: Double, duration: Double) -> [CGRect] {
    if scene.kind == "journey", scene.progress != nil {
      return [panelRect(scene)]
    }
    if scene.kind == "split", let at = scene.endPanelAt, t >= at {
      let e = out3(span(t, at, at + 0.5))
      if scene.endPanel == "curve", scene.progress != nil {
        return [panelRect(scene).offsetBy(dx: 0, dy: CGFloat(40 * (1 - e)))]
      }
      if scene.endPanel == "count" {
        let k = CGFloat(0.85 + 0.15 * back(e))
        let r = countRect()
        return [CGRect(x: r.midX - r.width * k / 2, y: r.midY - r.height * k / 2, width: r.width * k, height: r.height * k)]
      }
    }
    return []
  }

  // MARK: Scenes

  static func drawScene(_ scene: ShareScene, t: Double, duration: Double, icon: UIImage?, ctx: CGContext) {
    switch scene.kind {
    case "best": drawBest(scene, t: t, duration: duration, icon: icon, ctx: ctx)
    case "split": drawSplit(scene, t: t, duration: duration, icon: icon, ctx: ctx)
    case "journey": drawJourney(scene, t: t, duration: duration, icon: icon, ctx: ctx)
    default: drawCard(scene, t: t, icon: icon, ctx: ctx)
    }
    // Fade from and to black.
    var black = 0.0
    if scene.intro == "fade" { black = max(black, 1 - span(t, 0, 0.35)) }
    if scene.outro == true { black = max(black, span(t, duration - 0.3, duration)) }
    if black > 0.001 {
      UIColor.black.withAlphaComponent(CGFloat(black)).setFill()
      UIRectFillUsingBlendMode(CGRect(x: 0, y: 0, width: W, height: H), .normal)
    }
  }

  static func drawCard(_ scene: ShareScene, t: Double, icon: UIImage?, ctx: CGContext) {
    switch scene.kind {
    case "progress": drawProgress(scene, t: t, icon: icon, ctx: ctx)
    case "step": drawStepCard(scene, t: t, icon: icon, ctx: ctx)
    default: drawLogo(t: t, icon: icon, ctx: ctx)
    }
  }

  /// One take, full screen: move name, the step you're on, a thin progress line.
  static func drawBest(_ scene: ShareScene, t: Double, duration: Double, icon: UIImage?, ctx: CGContext) {
    // A gentle shade at the top and bottom so labels read on any video.
    shade(ctx)
    mark(right: 14, top: 14, icon: icon)
    if let title = scene.title {
      let e = out3(span(t, 0.2, 0.65))
      pill(title, x: 14 - CGFloat(44 * (1 - e)), y: 18, fill: UIColor.black.withAlphaComponent(0.5), alpha: CGFloat(e), ctx: ctx)
    }
    if let steps = scene.steps, let current = steps.last(where: { $0.at <= t + 0.001 }) {
      let e = out3(span(t, current.at, current.at + 0.35))
      pill(current.label, x: 14 - CGFloat(24 * (1 - e)), y: H - 30 - 28, fill: red, alpha: CGFloat(e), ctx: ctx)
    }
    if let badge = scene.badge {
      let e = out3(span(t, 0.45, 0.9))
      pill(badge, x: W - 14, y: H - 30 - 28, fill: UIColor.black.withAlphaComponent(0.5), alignRight: true, alpha: CGFloat(e), ctx: ctx)
    }
    let track = CGRect(x: 14, y: H - 14 - 3, width: W - 28, height: 3)
    fillRound(track, 1.5, UIColor.white.withAlphaComponent(0.25))
    fillRound(CGRect(x: track.minX, y: track.minY, width: track.width * CGFloat(clamp(t / max(0.1, duration))), height: 3), 1.5, .white)
  }

  /// Two pictures side by side: labels, a caption, then a closing panel.
  static func drawSplit(_ scene: ShareScene, t: Double, duration: Double, icon: UIImage?, ctx: CGContext) {
    let fit = scene.fit == true
    let pane = fit ? fitPane : (top: CGFloat(0), height: H)
    if !fit { shade(ctx) }
    // White divider, growing from the middle when the split opens.
    let grow = scene.intro == "open" ? out3(span(t, 0, 0.5)) : scene.intro == "slide" ? out3(span(t, 0.3, 0.8)) : 1
    let dh = pane.height * CGFloat(grow)
    UIColor.white.setFill()
    UIRectFill(CGRect(x: W / 2 - 1, y: pane.top + (pane.height - dh) / 2, width: 2, height: dh))

    mark(right: 14, top: 14, icon: icon)
    let le = out3(span(t, 0.35, 0.8))
    let labelY = fit ? pane.top - 40 : 60
    if let l = scene.leftLabel {
      pill(l, x: 12 - CGFloat(50 * (1 - le)), y: labelY, fill: UIColor.black.withAlphaComponent(0.5), alpha: CGFloat(le), ctx: ctx)
    }
    if let r = scene.rightLabel {
      pill(r, x: W - 12 + CGFloat(50 * (1 - le)), y: labelY, fill: red, alignRight: true, alpha: CGFloat(le), ctx: ctx)
    }

    let panelAt = scene.endPanelAt ?? .infinity
    // Caption under both: the step you're on, or the same moment ticking.
    let captionAlpha = span(t, 0.6, 1.0) * (1 - span(t, panelAt - 0.25, panelAt))
    if captionAlpha > 0.01 {
      var label = scene.caption
      if let steps = scene.steps, let current = steps.last(where: { $0.at <= t + 0.001 }) { label = current.label }
      if scene.captionClock == true, let base = label {
        let secs = Int(t)
        label = "\(base) · 0:\(String(format: "%02d", secs % 60))"
      }
      if let label {
        let tt = text(label, 13, .bold, .white, digits: true)
        let w = tt.size().width + 24
        let captionY = fit ? pane.top + pane.height + 14 : H - 40 - 28
        pill(label, x: (W - w) / 2, y: captionY, fill: UIColor.black.withAlphaComponent(0.55), alpha: CGFloat(captionAlpha), ctx: ctx)
      }
    }

    guard t >= panelAt else { return }
    let e = out3(span(t, panelAt, panelAt + 0.5))
    if scene.endPanel == "count", let p = scene.progress {
      UIColor.black.withAlphaComponent(CGFloat(0.35 * e)).setFill()
      UIRectFillUsingBlendMode(CGRect(x: 0, y: 0, width: W, height: H), .normal)
      let k = CGFloat(0.85 + 0.15 * back(e))
      let base = countRect()
      let r = CGRect(x: base.midX - base.width * k / 2, y: base.midY - base.height * k / 2, width: base.width * k, height: base.height * k)
      ctx.saveGState()
      ctx.setAlpha(CGFloat(e))
      fillRound(r, 22, UIColor(red: 0.067, green: 0.067, blue: 0.075, alpha: 0.78))
      strokeRound(r, 22, UIColor.white.withAlphaComponent(0.2))
      let c = out3(span(t, panelAt + 0.2, panelAt + 1.3))
      let shownTo = p.to <= p.from ? p.to : p.from + Int((Double(p.to - p.from) * c).rounded())
      let n = fromTo(p.from, max(shownTo, p.from), size: 40 * k, small: 22 * k)
      let ns = n.size()
      n.draw(at: CGPoint(x: r.midX - ns.width / 2, y: r.minY + 14 * k))
      let sub = text(p.subline, 14 * k, .semibold, light)
      let ss = sub.size()
      sub.draw(at: CGPoint(x: r.midX - ss.width / 2, y: r.minY + 14 * k + ns.height + 2))
      ctx.restoreGState()
    } else if scene.endPanel == "curve", let p = scene.progress {
      let r = panelRect(scene).offsetBy(dx: 0, dy: CGFloat(40 * (1 - e)))
      ctx.saveGState()
      ctx.setAlpha(CGFloat(e))
      fillRound(r, 18, UIColor(red: 0.078, green: 0.078, blue: 0.094, alpha: 0.62))
      strokeRound(r, 18, UIColor.white.withAlphaComponent(0.16))
      if let title = scene.panelTitle {
        text(title, 14, .bold, .white).draw(at: CGPoint(x: r.minX + 16, y: r.minY + 10))
      }
      let draw = inOut(span(t, panelAt + 0.25, panelAt + 1.5))
      curve(
        p.points, bestTake: p.bestTake, upto: p.upto, in: CGRect(x: r.minX + 4, y: r.minY + 34, width: r.width - 8, height: r.height - 38),
        draw: draw, mini: true, pop: span(t, panelAt + 1.4, panelAt + 1.75), ctx: ctx)
      ctx.restoreGState()
    }
  }

  /// One take of the journey: story bars, which take this is, and the curve growing.
  static func drawJourney(_ scene: ShareScene, t: Double, duration: Double, icon: UIImage?, ctx: CGContext) {
    shade(ctx)
    // A quick white flash on each cut.
    let flash = 0.22 * (1 - span(t, 0, 0.18))
    if flash > 0.001 {
      UIColor.white.withAlphaComponent(CGFloat(flash)).setFill()
      UIRectFillUsingBlendMode(CGRect(x: 0, y: 0, width: W, height: H), .normal)
    }
    let count = max(1, scene.storyCount ?? 1)
    let index = scene.storyIndex ?? 0
    let gap: CGFloat = 4
    let bw = (W - 24 - gap * CGFloat(count - 1)) / CGFloat(count)
    for i in 0..<count {
      let r = CGRect(x: 12 + CGFloat(i) * (bw + gap), y: 12, width: bw, height: 3)
      fillRound(r, 1.5, UIColor.white.withAlphaComponent(0.3))
      let f: CGFloat = i < index ? 1 : i == index ? CGFloat(clamp(t / max(0.1, duration))) : 0
      if f > 0 { fillRound(CGRect(x: r.minX, y: r.minY, width: r.width * f, height: 3), 1.5, .white) }
    }
    mark(right: 14, top: 28, icon: icon)

    let e = out3(span(t, 0.05, 0.4))
    ctx.saveGState()
    ctx.setAlpha(CGFloat(e))
    ctx.translateBy(x: 0, y: CGFloat(10 * (1 - e)))
    if let heading = scene.heading {
      let h = join([text(heading, 26, .heavy, .white), text(" \(scene.headingSub ?? "")", 15, .semibold, light)])
      let hs = h.size()
      h.draw(at: CGPoint(x: 14, y: 30))
      if scene.best == true {
        let tag = text("Best", 13, .bold, .white)
        let ts = tag.size()
        let r = CGRect(x: 14 + hs.width + 8, y: 30 + (hs.height - ts.height - 6) / 2 + 2, width: ts.width + 16, height: ts.height + 6)
        fillRound(r, 10, red)
        tag.draw(at: CGPoint(x: r.minX + 8, y: r.minY + 3))
      }
    }
    ctx.restoreGState()

    if let p = scene.progress {
      let r = panelRect(scene)
      fillRound(r, 18, UIColor(red: 0.078, green: 0.078, blue: 0.094, alpha: 0.5))
      strokeRound(r, 18, UIColor.white.withAlphaComponent(0.16))
      // The previous takes are already drawn; the newest one draws in.
      let shown = p.points.filter { $0.take <= (p.upto ?? Int.max) }.count
      let grow = inOut(span(t, 0.15, 0.7))
      let draw = shown <= 1 ? grow : (Double(shown - 2) + grow) / Double(shown - 1)
      curve(
        p.points, bestTake: p.bestTake, upto: p.upto, in: CGRect(x: r.minX + 4, y: r.minY + 8, width: r.width - 8, height: r.height - 10),
        draw: draw, mini: true,
        pop: scene.best == true ? span(t, 0.6, 0.95) : 1, ctx: ctx)
    }
  }

  /// The progress card: "52 to 89 in 6 takes" with the curve drawing in.
  static func drawProgress(_ scene: ShareScene, t: Double, icon: UIImage?, ctx: CGContext) {
    card.setFill()
    UIRectFill(CGRect(x: 0, y: 0, width: W, height: H))
    guard let p = scene.progress else { return }
    let rise = out3(span(t, 0, 0.6))
    ctx.saveGState()
    ctx.setAlpha(CGFloat(rise))
    ctx.translateBy(x: 0, y: CGFloat(16 * (1 - rise)))
    text(p.label.uppercased(), 12, .bold, grey, kern: 0.72).draw(at: CGPoint(x: 26, y: 64))
    let draw = inOut(span(t, 0.35, 1.9))
    let shownTo = p.to <= p.from ? p.to : p.from + Int((Double(p.to - p.from) * draw).rounded())
    fromTo(p.from, max(p.from, shownTo), size: 64, small: 64 * 0.62).draw(at: CGPoint(x: 24, y: 92))
    text(p.subline, 22, .bold, .white).draw(at: CGPoint(x: 26, y: 172))
    ctx.restoreGState()

    curve(
      p.points, bestTake: p.bestTake, upto: nil, in: CGRect(x: 26, y: 232, width: 308, height: 210), draw: draw,
      mini: false, pop: span(t, 1.8, 2.15), ctx: ctx)

    let noteAlpha = span(t, 1.9, 2.4)
    if noteAlpha > 0 {
      ctx.saveGState()
      ctx.setAlpha(CGFloat(noteAlpha))
      let style = NSMutableParagraphStyle()
      style.lineSpacing = 3
      let note = NSAttributedString(
        string: p.note, attributes: [.font: font(14, .regular), .foregroundColor: grey, .paragraphStyle: style])
      note.draw(with: CGRect(x: 26, y: 458, width: 308, height: 60), options: [.usesLineFragmentOrigin], context: nil)
      ctx.restoreGState()
    }
    footer(icon: icon, alpha: rise)
  }

  /// One take only: the step it covers, ticked off among the routine's steps.
  static func drawStepCard(_ scene: ShareScene, t: Double, icon: UIImage?, ctx: CGContext) {
    card.setFill()
    UIRectFill(CGRect(x: 0, y: 0, width: W, height: H))
    guard let c = scene.stepCard else { return }
    let rise = out3(span(t, 0, 0.6))
    ctx.saveGState()
    ctx.setAlpha(CGFloat(rise))
    ctx.translateBy(x: 0, y: CGFloat(16 * (1 - rise)))
    text(c.label.uppercased(), 12, .bold, grey, kern: 0.72).draw(at: CGPoint(x: 26, y: 64))
    let size = min(fitSize(c.title, 60, width: 312), fitSize(c.accent, 60, width: 312))
    text(c.title, size, .heavy, .white, kern: -1).draw(at: CGPoint(x: 24, y: 92 + (60 - size) * 0.6))
    text(c.accent, size, .heavy, red, kern: -1).draw(at: CGPoint(x: 24, y: 92 + size * 1.13 + (60 - size) * 0.6))
    ctx.restoreGState()

    let count = min(8, max(0, c.count))
    if count > 0 {
      let size: CGFloat = count > 6 ? 34 : 42
      let gap: CGFloat = 10
      let total = CGFloat(count) * size + CGFloat(count - 1) * gap
      let x0 = (W - total) / 2
      for i in 0..<count {
        let appear = back(span(t, 0.45 + Double(i) * 0.08, 0.8 + Double(i) * 0.08))
        guard appear > 0.01 else { continue }
        let k = CGFloat(appear)
        let cx = x0 + CGFloat(i) * (size + gap) + size / 2
        let cy: CGFloat = 300
        let r = CGRect(x: cx - size * k / 2, y: cy - size * k / 2, width: size * k, height: size * k)
        let learned = c.learned.contains(i)
        let on = learned && t >= 1.2
        (on ? red : UIColor(red: 0.18, green: 0.18, blue: 0.2, alpha: 1)).setFill()
        UIBezierPath(ovalIn: r).fill()
        if on {
          let tick = UIBezierPath()
          let u = r.width / 42
          tick.move(to: CGPoint(x: r.midX - 9 * u, y: r.midY + 1 * u))
          tick.addLine(to: CGPoint(x: r.midX - 2.5 * u, y: r.midY + 7 * u))
          tick.addLine(to: CGPoint(x: r.midX + 10 * u, y: r.midY - 7 * u))
          tick.lineWidth = 3.5 * u
          tick.lineCapStyle = .round
          tick.lineJoinStyle = .round
          UIColor.white.setStroke()
          tick.stroke()
        } else {
          let n = text("\(i + 1)", 15 * k, .bold, learned ? .white : grey)
          let ns = n.size()
          n.draw(at: CGPoint(x: r.midX - ns.width / 2, y: r.midY - ns.height / 2))
        }
      }
    }
    let noteAlpha = span(t, 1.4, 1.9)
    if noteAlpha > 0 {
      ctx.saveGState()
      ctx.setAlpha(CGFloat(noteAlpha))
      let note = NSAttributedString(string: c.note, attributes: [.font: font(15, .medium), .foregroundColor: grey])
      note.draw(with: CGRect(x: 26, y: 350, width: 308, height: 60), options: [.usesLineFragmentOrigin], context: nil)
      ctx.restoreGState()
    }
    footer(icon: icon, alpha: rise)
  }

  /// The last second: the app icon with a red glow.
  static func drawLogo(t: Double, icon: UIImage?, ctx: CGContext) {
    UIColor.black.setFill()
    UIRectFill(CGRect(x: 0, y: 0, width: W, height: H))
    let center = CGPoint(x: W / 2, y: H / 2 - 40)
    let glow = out3(span(t, 0.05, 0.7))
    if glow > 0,
      let g = CGGradient(
        colorsSpace: CGColorSpaceCreateDeviceRGB(),
        colors: [red.withAlphaComponent(CGFloat(0.5 * glow)).cgColor, red.withAlphaComponent(0).cgColor] as CFArray,
        locations: [0, 1])
    {
      ctx.drawRadialGradient(g, startCenter: center, startRadius: 0, endCenter: center, endRadius: 210, options: [])
    }
    let k = CGFloat(max(0, 0.6 + 0.4 * back(span(t, 0, 0.55))))
    let side = 150 * k
    ctx.saveGState()
    ctx.setAlpha(CGFloat(span(t, 0, 0.2)))
    drawIcon(icon, CGRect(x: center.x - side / 2, y: center.y - side / 2, width: side, height: side), radius: 34 * k)
    ctx.restoreGState()
    let e = out3(span(t, 0.25, 0.65))
    ctx.saveGState()
    ctx.setAlpha(CGFloat(e))
    let name = text("MirrorStep", 32, .heavy, .white, kern: -0.3)
    let ns = name.size()
    name.draw(at: CGPoint(x: W / 2 - ns.width / 2, y: center.y + 75 + 16 + CGFloat(10 * (1 - e))))
    let sub = text("Dance Practice", 16, .medium, grey)
    let ss = sub.size()
    sub.draw(at: CGPoint(x: W / 2 - ss.width / 2, y: center.y + 75 + 16 + ns.height + 2 + CGFloat(10 * (1 - e))))
    ctx.restoreGState()
  }

  static func footer(icon: UIImage?, alpha: Double) {
    UIGraphicsGetCurrentContext()?.saveGState()
    UIGraphicsGetCurrentContext()?.setAlpha(CGFloat(alpha))
    drawIcon(icon, CGRect(x: 26, y: H - 28 - 34, width: 34, height: 34), radius: 9)
    text("MirrorStep", 15, .heavy, .white).draw(at: CGPoint(x: 70, y: H - 28 - 34))
    text("Practised with MirrorStep", 12, .regular, grey).draw(at: CGPoint(x: 70, y: H - 28 - 15))
    UIGraphicsGetCurrentContext()?.restoreGState()
  }

  /// Dark fades at the top and bottom of a video frame, behind the labels.
  static func shade(_ ctx: CGContext) {
    let space = CGColorSpaceCreateDeviceRGB()
    if let top = CGGradient(
      colorsSpace: space, colors: [UIColor.black.withAlphaComponent(0.38).cgColor, UIColor.black.withAlphaComponent(0).cgColor] as CFArray,
      locations: [0, 1])
    {
      ctx.drawLinearGradient(top, start: .zero, end: CGPoint(x: 0, y: 120), options: [])
      ctx.drawLinearGradient(top, start: CGPoint(x: 0, y: H), end: CGPoint(x: 0, y: H - 170), options: [])
    }
  }

  /// A dark card with a music note and the song's title, for songs without cover art.
  static func songCard(title: String) -> CGImage? {
    let size = CGSize(width: 1080, height: 1920)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let image = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
      let colors = [
        UIColor(red: 0.106, green: 0.106, blue: 0.133, alpha: 1).cgColor,
        UIColor(red: 0.165, green: 0.039, blue: 0.071, alpha: 1).cgColor,
      ]
      if let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray, locations: [0, 1]) {
        ctx.cgContext.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: size.width, y: size.height), options: [])
      }
      let note = text("\u{266A}", 300, .bold, UIColor.white.withAlphaComponent(0.85))
      let ns = note.size()
      note.draw(at: CGPoint(x: (size.width - ns.width) / 2, y: size.height * 0.36 - ns.height / 2))
      let style = NSMutableParagraphStyle()
      style.alignment = .center
      NSAttributedString(
        string: title, attributes: [.font: font(64, .heavy), .foregroundColor: UIColor.white, .paragraphStyle: style]
      ).draw(in: CGRect(x: 80, y: size.height * 0.52, width: size.width - 160, height: 240))
    }
    return image.cgImage
  }
}
