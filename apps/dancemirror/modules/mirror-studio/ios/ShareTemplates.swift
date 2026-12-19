import AVFoundation
import CoreImage
import UIKit

// MARK: - Clips (part of the motion card spec in MotionCards.swift)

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


// MARK: - Module entry points

// MARK: - Module entry points

enum ShareRenderer {
  static let size = CGSize(width: 1080, height: 1920)
  static let fps: Int32 = 30

  static func renderVideo(
    json: String, progress: ((Double) -> Void)? = nil, done: @escaping (Result<URL, Error>) -> Void
  ) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let spec = try JSONDecoder().decode(MotionSpec.self, from: Data(json.utf8))
        try run(spec: spec, progress: progress, done: done)
      } catch {
        done(.failure(error))
      }
    }
  }

  /// The last frame of the spec's first scene (a card, like the progress card), as a PNG.
  static func renderImage(json: String, done: @escaping (Result<URL, Error>) -> Void) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let spec = try JSONDecoder().decode(MotionSpec.self, from: Data(json.utf8))
        guard let scene = spec.scenes.first else { throw MirrorStudioException("Nothing to draw.") }
        let icon = spec.iconUri.flatMap(loadImage)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: size, format: format)
        let image = renderer.image { ctx in
          let c = ctx.cgContext
          (MotionArt.color(scene.background) ?? .black).setFill()
          c.fill(CGRect(origin: .zero, size: size))
          c.scaleBy(x: size.width / MotionArt.W, y: size.width / MotionArt.W)
          MotionArt.draw(scene.layers, t: 1000, icon: icon, ctx: c)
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
    spec: MotionSpec, progress: ((Double) -> Void)?, done: @escaping (Result<URL, Error>) -> Void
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

  let scene: MotionScene
  let clips: [ShareRuntimeClip]
  let icon: UIImage?

  init(timeRange: CMTimeRange, scene: MotionScene, clips: [ShareRuntimeClip], required: [NSValue], icon: UIImage?) {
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
    let t = max(0, CMTimeGetSeconds(request.compositionTime - instruction.timeRange.start))
    let s = width / MotionArt.W
    let frame = CGRect(x: 0, y: 0, width: width, height: height)
    func px(_ r: CGRect) -> CGRect { CGRect(x: r.minX * s, y: r.minY * s, width: r.width * s, height: r.height * s) }

    // 1. Pictures and glass, through Core Image (bottom-left origin), in layer order.
    let base = (MotionArt.color(scene.background) ?? .black).cgColor
    var canvas = CIImage(color: CIColor(cgColor: base)).cropped(to: frame)
    var skeletons: [(pose: [Double], rect: CGRect, box: CGRect, clip: ShareRuntimeClip)] = []
    for layer in scene.layers where layer.visible(at: t) {
      let alpha = layer.alpha(at: t)
      guard alpha > 0.001 else { continue }
      if layer.type == "video" {
        guard let index = layer.clip, index >= 0, index < instruction.clips.count, let boxSpec = layer.box else { continue }
        let clip = instruction.clips[index]
        let box = px(boxSpec.at(t))
        let visible = px((layer.clipBox ?? boxSpec).at(t)).intersection(frame)
        guard !visible.isNull, visible.width > 1, visible.height > 1, box.width > 1, box.height > 1 else { continue }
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
        let zoom = CGFloat(layer.zoom.at(t, 1))
        let rect: CGRect
        switch layer.fit ?? "dancer" {
        case "whole":
          let r = ShareArt.whole(src: src, box: box)
          rect = CGRect(
            x: r.midX - r.width * zoom / 2, y: r.midY - r.height * zoom / 2, width: r.width * zoom,
            height: r.height * zoom)
        case "fill":
          let k = max(box.width / src.width, box.height / src.height) * zoom
          rect = CGRect(
            x: box.midX - src.width * k / 2, y: box.midY - src.height * k / 2, width: src.width * k,
            height: src.height * k)
        default:
          // "dancer": fills the box unless that would cut the dancer off. A poster shows whole.
          rect = ShareArt.layout(
            src: src, box: box, focus: clip.poster == nil ? clip.focus : CGPoint(x: 0.5, y: 0.5),
            extent: clip.poster == nil ? clip.extent : CGSize(width: 1, height: 1), zoom: zoom)
        }
        let visibleCI = ShareArt.ci(visible, height: height)
        var layerImage = CIImage.empty()
        if layer.backdrop == true, !rect.contains(box.insetBy(dx: 1, dy: 1)) {
          // Soft, dark copy of the picture behind it where it doesn't reach the edges.
          let fill = max(box.width / src.width, box.height / src.height)
          let small: CGFloat = 0.25
          let bgRect = CGRect(
            x: box.midX - src.width * fill / 2, y: box.midY - src.height * fill / 2,
            width: src.width * fill, height: src.height * fill)
          let bgCI = ShareArt.ci(bgRect, height: height)
          layerImage = picture
            .transformed(by: CGAffineTransform(scaleX: fill * small, y: fill * small))
            .clampedToExtent()
            .applyingGaussianBlur(sigma: 14)
            .applyingFilter("CIColorControls", parameters: [kCIInputBrightnessKey: -0.18, kCIInputSaturationKey: 1.15])
            .transformed(by: CGAffineTransform(scaleX: 1 / small, y: 1 / small))
            .transformed(by: CGAffineTransform(translationX: bgCI.minX, y: bgCI.minY))
            .cropped(to: visibleCI)
        }
        let rectCI = ShareArt.ci(rect, height: height)
        let placed = picture
          .transformed(by: CGAffineTransform(scaleX: rect.width / src.width, y: rect.height / src.height))
          .transformed(by: CGAffineTransform(translationX: rectCI.minX, y: rectCI.minY))
          .cropped(to: visibleCI)
        layerImage = placed.composited(over: layerImage)
        canvas = ShareCompositor.faded(layerImage, alpha).composited(over: canvas)
        if layer.skeleton != false, let pose = clip.pose(at: t) { skeletons.append((pose, rect, visible, clip)) }
      } else if layer.type == "glass", let boxSpec = layer.box {
        let r = px(boxSpec.at(t)).intersection(frame)
        guard !r.isNull, r.width > 1, r.height > 1 else { continue }
        let rCI = ShareArt.ci(r, height: height)
        var blurred = canvas.clampedToExtent()
          .applyingGaussianBlur(sigma: Double(CGFloat(layer.blur ?? 7.3) * s))
          .cropped(to: rCI)
        let radius = CGFloat(layer.radius ?? 0) * s
        if radius > 0, let mask = ShareCompositor.roundedMask(rCI, radius: min(radius, min(r.width, r.height) / 2)) {
          blurred = blurred.applyingFilter(
            "CIBlendWithAlphaMask", parameters: [kCIInputBackgroundImageKey: CIImage.empty(), kCIInputMaskImageKey: mask])
        }
        canvas = ShareCompositor.faded(blurred, alpha).composited(over: canvas)
      }
    }

    ciContext.render(canvas, to: out)

    // 2. Everything else, through Core Graphics with UIKit's top-left origin.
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
          colors: item.clip.boneColors(at: t))
        ctx.restoreGState()
      }
      ctx.saveGState()
      ctx.scaleBy(x: s, y: s)
      MotionArt.draw(scene.layers, t: t, icon: instruction.icon, ctx: ctx)
      ctx.restoreGState()
      UIGraphicsPopContext()
    }
    request.finish(withComposedVideoFrame: out)
  }

  private static func faded(_ image: CIImage, _ alpha: CGFloat) -> CIImage {
    guard alpha < 0.999 else { return image }
    return image.applyingFilter("CIColorMatrix", parameters: ["inputAVector": CIVector(x: 0, y: 0, z: 0, w: alpha)])
  }

  /// A white rounded rectangle on clear, for rounding the corners of glass.
  private static func roundedMask(_ r: CGRect, radius: CGFloat) -> CIImage? {
    let size = CGSize(width: ceil(r.width), height: ceil(r.height))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = false
    let img = UIGraphicsImageRenderer(size: size, format: format).image { _ in
      UIColor.white.setFill()
      UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: radius).fill()
    }
    guard let cg = img.cgImage else { return nil }
    return CIImage(cgImage: cg).transformed(by: CGAffineTransform(translationX: r.minX, y: r.minY))
  }
}

// MARK: - Picture helpers

/// Framing, skeletons and the song card, in pixels.
enum ShareArt {
  static func ci(_ r: CGRect, height: CGFloat) -> CGRect {
    CGRect(x: r.minX, y: height - r.maxY, width: r.width, height: r.height)
  }


  /// The whole picture inside its box, centred, nothing cut off.
  static func whole(src: CGSize, box: CGRect) -> CGRect {
    let scale = min(box.width / src.width, box.height / src.height)
    let w = src.width * scale
    let h = src.height * scale
    return CGRect(x: box.midX - w / 2, y: box.midY - h / 2, width: w, height: h)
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
