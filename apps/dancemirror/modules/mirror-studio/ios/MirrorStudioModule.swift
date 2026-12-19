import AVFoundation
import CoreImage
import ExpoModulesCore
import UIKit
import Vision

internal final class MirrorStudioException: GenericException<String> {
  override var reason: String {
    param
  }
}

/// A recorded pose track: one entry per sampled frame.
struct PoseTrack: Record {
  @Field var times: [Double] = []
  /// Each frame is 57 numbers (19 joints × x, y, confidence), x and y from 0 to 1 with the
  /// origin top-left of the upright picture, or an empty array when no one was found.
  @Field var frames: [[Double]] = []
  @Field var width: Double = 0
  @Field var height: Double = 0
}

struct SideBySideOptions: Record {
  @Field var referenceUri: String = ""
  @Field var takeUri: String = ""
  /// The part of the reference the take was danced against, in reference seconds.
  @Field var referenceStart: Double = 0
  @Field var referenceEnd: Double = 0
  /// Reference playback speed while the take was recorded (0.5 means slow-mo).
  @Field var speed: Double = 1
  @Field var referenceMirrored: Bool = false
  /// When the reference is music only, this picture fills its half.
  @Field var posterUri: String? = nil
  /** Shown with a music note on a dark card when a song has no cover art. */
  @Field var posterTitle: String? = nil
  @Field var watermark: String? = nil
  @Field var referencePoses: PoseTrack? = nil
  @Field var takePoses: PoseTrack? = nil
  /// Match colours for the take's bones, so the export shows green, amber and red like Compare.
  @Field var takeBoneBands: BoneBands? = nil
  /// A short line drawn on the take's half, like "82 · Great".
  @Field var scoreText: String? = nil
}

/// Per-bone match colours over the take's own time.
struct BoneBands: Record {
  @Field var times: [Double] = []
  /// One string per bone, one character per time: "2" matching, "1" close, "0" off, anything else none.
  @Field var bands: [String] = []
}

/// On-phone tools for MirrorStep: Vision body poses, artwork from music files,
/// a side-by-side export of a take next to its reference, and a TestFlight check.
public class MirrorStudioModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MirrorStudio")

    // Share video progress, 0 to 1, while renderShareVideoAsync runs.
    Events("onShareProgress")

    // 2: whole-video side by side and progress events (build 8).
    Function("shareVersion") { () -> Int in 3 }

    /// True on a TestFlight install, whose receipt is the sandbox one.
    Function("isTestFlight") { () -> Bool in
      Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
    }

    /// Title, artist, duration and embedded cover art of an audio or video file.
    AsyncFunction("readMediaInfoAsync") { (uri: String, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          promise.resolve(try MediaInfo.read(uri: uri))
        } catch {
          promise.reject(MirrorStudioException(error.localizedDescription))
        }
      }
    }

    /// Finds one dancer's body pose about `fps` times a second through a video.
    AsyncFunction("detectPosesAsync") { (uri: String, fps: Double, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          promise.resolve(try PoseDetector.detect(uri: uri, fps: fps))
        } catch {
          promise.reject(MirrorStudioException(error.localizedDescription))
        }
      }
    }

    /// Whether live colours can run now: off in Low Power Mode, when the phone is hot, or on
    /// phones with little memory, where recording falls back to plain.
    Function("liveScoreAdvice") { () -> [String: Any] in
      let info = ProcessInfo.processInfo
      var thermal = "nominal"
      switch info.thermalState {
      case .nominal: thermal = "nominal"
      case .fair: thermal = "fair"
      case .serious: thermal = "serious"
      case .critical: thermal = "critical"
      @unknown default: thermal = "unknown"
      }
      let memoryGB = Double(info.physicalMemory) / 1_073_741_824
      let cool = info.thermalState == .nominal || info.thermalState == .fair
      let ok = !info.isLowPowerModeEnabled && cool && memoryGB >= 2.8
      return ["ok": ok, "thermal": thermal, "lowPower": info.isLowPowerModeEnabled, "memoryGB": memoryGB]
    }

    /// The record camera with live body pose: a preview, about `poseFps` poses a second as events,
    /// and a silent recording (mirrored for the front camera, like a mirror).
    View(MirrorCameraView.self) {
      Events("onCameraReady", "onPose", "onCameraError")

      Prop("facing") { (view: MirrorCameraView, value: String) in
        view.setFacing(value)
      }

      Prop("livePose") { (view: MirrorCameraView, value: Bool) in
        view.setLivePose(value)
      }

      Prop("poseFps") { (view: MirrorCameraView, value: Double) in
        view.setPoseFps(value)
      }

      AsyncFunction("startRecording") { (view: MirrorCameraView, maxDuration: Double, promise: Promise) in
        view.startRecording(maxDuration: maxDuration, promise: promise)
      }

      AsyncFunction("stopRecording") { (view: MirrorCameraView) in
        view.stopRecording()
      }
    }

    /// Stitches the reference and a take side by side into one mp4 with the reference sound.
    /// Share templates (build 7 and later): a JSON spec in, an mp4 or a PNG in Caches out.
    AsyncFunction("renderShareVideoAsync") { (spec: String, promise: Promise) in
      ShareRenderer.renderVideo(json: spec, progress: { [weak self] value in
        self?.sendEvent("onShareProgress", ["progress": value])
      }) { result in
        switch result {
        case .success(let url): promise.resolve(["uri": url.absoluteString])
        case .failure(let error): promise.reject(MirrorStudioException(error.localizedDescription))
        }
      }
    }

    AsyncFunction("renderShareImageAsync") { (spec: String, promise: Promise) in
      ShareRenderer.renderImage(json: spec) { result in
        switch result {
        case .success(let url): promise.resolve(["uri": url.absoluteString])
        case .failure(let error): promise.reject(MirrorStudioException(error.localizedDescription))
        }
      }
    }

    AsyncFunction("exportSideBySideAsync") { (options: SideBySideOptions, promise: Promise) in
      SideBySideExporter.export(options: options) { result in
        switch result {
        case .success(let url):
          promise.resolve(["uri": url.absoluteString])
        case .failure(let error):
          promise.reject(MirrorStudioException(error.localizedDescription))
        }
      }
    }
  }
}

// MARK: - Shared helpers

enum StudioFiles {
  static func fileURL(_ uri: String) -> URL? {
    if uri.hasPrefix("file://") {
      if let url = URL(string: uri), url.isFileURL { return url }
      let raw = String(uri.dropFirst("file://".count))
      return URL(fileURLWithPath: raw.removingPercentEncoding ?? raw)
    }
    if uri.hasPrefix("/") { return URL(fileURLWithPath: uri) }
    return nil
  }

  static func tempURL(_ ext: String) -> URL {
    FileManager.default.temporaryDirectory
      .appendingPathComponent("mirrorstep-\(UUID().uuidString).\(ext)")
  }

  static func cachesURL(_ ext: String) -> URL {
    let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    return dir.appendingPathComponent("mirrorstep-\(UUID().uuidString).\(ext)")
  }

  /// How a track's frames must be turned to stand upright.
  static func orientation(for t: CGAffineTransform) -> CGImagePropertyOrientation {
    switch (round(t.a), round(t.b), round(t.c), round(t.d)) {
    case (0, 1, -1, 0): return .right
    case (0, -1, 1, 0): return .left
    case (-1, 0, 0, -1): return .down
    case (-1, 0, 0, 1): return .upMirrored
    case (1, 0, 0, -1): return .downMirrored
    case (0, 1, 1, 0): return .leftMirrored
    case (0, -1, -1, 0): return .rightMirrored
    default: return .up
    }
  }

  static func uprightSize(_ natural: CGSize, _ o: CGImagePropertyOrientation) -> CGSize {
    switch o {
    case .left, .right, .leftMirrored, .rightMirrored:
      return CGSize(width: abs(natural.height), height: abs(natural.width))
    default:
      return CGSize(width: abs(natural.width), height: abs(natural.height))
    }
  }
}

// MARK: - Media info

enum MediaInfo {
  static func read(uri: String) throws -> [String: Any] {
    guard let url = StudioFiles.fileURL(uri) else {
      throw MirrorStudioException("Only files on the phone can be opened.")
    }
    let asset = AVURLAsset(url: url)
    var out: [String: Any] = [
      "duration": CMTimeGetSeconds(asset.duration).isFinite ? CMTimeGetSeconds(asset.duration) : 0,
      "hasVideo": !asset.tracks(withMediaType: .video).isEmpty,
      "hasAudio": !asset.tracks(withMediaType: .audio).isEmpty,
    ]
    var items = asset.commonMetadata
    for format in asset.availableMetadataFormats {
      items.append(contentsOf: asset.metadata(forFormat: format))
    }
    for item in items {
      guard let key = item.commonKey else { continue }
      if key == .commonKeyTitle, out["title"] == nil, let v = item.stringValue, !v.isEmpty {
        out["title"] = v
      } else if key == .commonKeyArtist, out["artist"] == nil, let v = item.stringValue, !v.isEmpty {
        out["artist"] = v
      } else if key == .commonKeyArtwork, out["artworkUri"] == nil {
        let data = item.dataValue ?? (item.value as? Data)
        if let data, let image = UIImage(data: data), let jpeg = image.jpegData(compressionQuality: 0.9) {
          let dest = StudioFiles.cachesURL("jpg")
          if (try? jpeg.write(to: dest)) != nil {
            out["artworkUri"] = dest.absoluteString
          }
        }
      }
    }
    return out
  }
}

// MARK: - Poses

enum PoseDetector {
  static let joints: [VNHumanBodyPoseObservation.JointName] = [
    .nose, .leftEye, .rightEye, .leftEar, .rightEar, .neck,
    .leftShoulder, .rightShoulder, .leftElbow, .rightElbow, .leftWrist, .rightWrist,
    .root, .leftHip, .rightHip, .leftKnee, .rightKnee, .leftAnkle, .rightAnkle,
  ]

  /// Bone pairs, as indexes into `joints`.
  static let bones: [(Int, Int)] = [
    (5, 6), (5, 7), (6, 8), (8, 10), (7, 9), (9, 11),
    (5, 12), (12, 13), (12, 14), (13, 15), (15, 17), (14, 16), (16, 18),
    (0, 5), (6, 7), (13, 14),
  ]

  static func detect(uri: String, fps: Double) throws -> [String: Any] {
    guard let url = StudioFiles.fileURL(uri) else {
      throw MirrorStudioException("Only files on the phone can be opened.")
    }
    let asset = AVURLAsset(url: url)
    guard let track = asset.tracks(withMediaType: .video).first else {
      return ["times": [Double](), "frames": [[Double]](), "width": 0, "height": 0]
    }
    let orientation = StudioFiles.orientation(for: track.preferredTransform)
    let upright = StudioFiles.uprightSize(track.naturalSize, orientation)
    let reader = try AVAssetReader(asset: asset)
    let maxSeconds = 600.0
    reader.timeRange = CMTimeRange(
      start: .zero,
      duration: CMTime(seconds: min(maxSeconds, CMTimeGetSeconds(asset.duration)), preferredTimescale: 600)
    )
    let output = AVAssetReaderTrackOutput(
      track: track,
      outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    )
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw MirrorStudioException("This video can't be read.") }
    reader.add(output)
    guard reader.startReading() else {
      throw MirrorStudioException(reader.error?.localizedDescription ?? "This video can't be read.")
    }

    let step = 1.0 / max(1, min(30, fps))
    var next = 0.0
    var times: [Double] = []
    var frames: [[Double]] = []
    let request = VNDetectHumanBodyPoseRequest()

    while reader.status == .reading {
      guard let sample = output.copyNextSampleBuffer() else { break }
      let t = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
      guard t.isFinite, t + 0.0005 >= next else { continue }
      next = t + step
      guard let pixels = CMSampleBufferGetImageBuffer(sample) else { continue }
      var frame: [Double] = []
      autoreleasepool {
        let handler = VNImageRequestHandler(cvPixelBuffer: pixels, orientation: orientation, options: [:])
        if (try? handler.perform([request])) != nil,
          let people = request.results, !people.isEmpty {
          // The biggest person in the picture is the dancer.
          let best = people.max { a, b in area(a) < area(b) }
          if let best, let points = try? best.recognizedPoints(.all) {
            frame.reserveCapacity(joints.count * 3)
            for name in joints {
              if let p = points[name], p.confidence > 0.1 {
                frame.append(Double(p.location.x))
                frame.append(Double(1 - p.location.y))
                frame.append(Double(p.confidence))
              } else {
                frame.append(contentsOf: [0, 0, 0])
              }
            }
          }
        }
      }
      times.append(t)
      frames.append(frame)
    }
    if reader.status == .reading { reader.cancelReading() }
    if reader.status == .failed {
      throw MirrorStudioException(reader.error?.localizedDescription ?? "This video can't be read.")
    }
    return ["times": times, "frames": frames, "width": upright.width, "height": upright.height]
  }

  /// The biggest person's 19 joints as x, y, confidence (top-left origin), or empty.
  static func points(of people: [VNHumanBodyPoseObservation]) -> [Double] {
    guard let best = people.max(by: { a, b in area(a) < area(b) }),
      let found = try? best.recognizedPoints(.all)
    else { return [] }
    var frame: [Double] = []
    frame.reserveCapacity(joints.count * 3)
    for name in joints {
      if let p = found[name], p.confidence > 0.1 {
        frame.append(Double(p.location.x))
        frame.append(Double(1 - p.location.y))
        frame.append(Double(p.confidence))
      } else {
        frame.append(contentsOf: [0, 0, 0])
      }
    }
    return frame
  }

  private static func area(_ o: VNHumanBodyPoseObservation) -> CGFloat {
    guard let points = try? o.recognizedPoints(.all) else { return 0 }
    let found = points.values.filter { $0.confidence > 0.1 }
    guard let minX = found.map({ $0.location.x }).min(),
      let maxX = found.map({ $0.location.x }).max(),
      let minY = found.map({ $0.location.y }).min(),
      let maxY = found.map({ $0.location.y }).max()
    else { return 0 }
    return (maxX - minX) * (maxY - minY)
  }

  /// The frame nearest to `time`, or nil when there is none close by.
  static func frame(in track: PoseTrack?, at time: Double) -> [Double]? {
    guard let track, !track.times.isEmpty, track.times.count == track.frames.count else { return nil }
    var lo = 0
    var hi = track.times.count - 1
    while lo < hi {
      let mid = (lo + hi) / 2
      if track.times[mid] < time { lo = mid + 1 } else { hi = mid }
    }
    var best = lo
    if lo > 0, abs(track.times[lo - 1] - time) < abs(track.times[lo] - time) { best = lo - 1 }
    guard abs(track.times[best] - time) < 0.35 else { return nil }
    let f = track.frames[best]
    return f.count == joints.count * 3 ? f : nil
  }
}

// MARK: - Side-by-side export

final class SideBySideInstruction: NSObject, AVVideoCompositionInstructionProtocol {
  let timeRange: CMTimeRange
  let enablePostProcessing = false
  let containsTweening = true
  let requiredSourceTrackIDs: [NSValue]?
  let passthroughTrackID = kCMPersistentTrackID_Invalid

  let referenceTrackID: CMPersistentTrackID
  let takeTrackID: CMPersistentTrackID
  let referenceOrientation: CGImagePropertyOrientation
  let takeOrientation: CGImagePropertyOrientation
  let referenceMirrored: Bool
  let poster: CIImage?
  let watermark: CGImage?
  let referenceStart: Double
  let speed: Double
  let referencePoses: PoseTrack?
  let takePoses: PoseTrack?
  let takeBandTimes: [Double]
  let takeBands: [[UInt8]]
  let badge: CGImage?

  init(
    timeRange: CMTimeRange, referenceTrackID: CMPersistentTrackID, takeTrackID: CMPersistentTrackID,
    referenceOrientation: CGImagePropertyOrientation, takeOrientation: CGImagePropertyOrientation,
    referenceMirrored: Bool, poster: CIImage?, watermark: CGImage?, referenceStart: Double, speed: Double,
    referencePoses: PoseTrack?, takePoses: PoseTrack?, takeBoneBands: BoneBands?, badge: CGImage?
  ) {
    self.timeRange = timeRange
    self.referenceTrackID = referenceTrackID
    self.takeTrackID = takeTrackID
    var ids: [NSValue] = [NSNumber(value: takeTrackID)]
    if referenceTrackID != kCMPersistentTrackID_Invalid { ids.append(NSNumber(value: referenceTrackID)) }
    self.requiredSourceTrackIDs = ids
    self.referenceOrientation = referenceOrientation
    self.takeOrientation = takeOrientation
    self.referenceMirrored = referenceMirrored
    self.poster = poster
    self.watermark = watermark
    self.referenceStart = referenceStart
    self.speed = speed
    self.referencePoses = referencePoses
    self.takePoses = takePoses
    self.takeBandTimes = takeBoneBands?.times ?? []
    self.takeBands = (takeBoneBands?.bands ?? []).map { Array($0.utf8) }
    self.badge = badge
  }

  /// Colour per bone at the take's `time`, or nil where none is known.
  func boneColors(at time: Double) -> [CGColor?]? {
    guard !takeBandTimes.isEmpty, !takeBands.isEmpty else { return nil }
    var lo = 0
    var hi = takeBandTimes.count - 1
    while lo < hi {
      let mid = (lo + hi) / 2
      if takeBandTimes[mid] < time { lo = mid + 1 } else { hi = mid }
    }
    guard abs(takeBandTimes[lo] - time) < 0.4 else { return nil }
    return takeBands.map { row -> CGColor? in
      guard lo < row.count else { return nil }
      switch row[lo] {
      case UInt8(ascii: "2"): return SideBySideInstruction.green
      case UInt8(ascii: "1"): return SideBySideInstruction.amber
      case UInt8(ascii: "0"): return SideBySideInstruction.red
      default: return nil
      }
    }
  }

  static let green = UIColor(red: 0.204, green: 0.827, blue: 0.6, alpha: 0.95).cgColor
  static let amber = UIColor(red: 0.984, green: 0.749, blue: 0.141, alpha: 0.95).cgColor
  static let red = UIColor(red: 0.973, green: 0.443, blue: 0.443, alpha: 0.95).cgColor
}

final class SideBySideCompositor: NSObject, AVVideoCompositing {
  private let ciContext = CIContext(options: [.cacheIntermediates: false])
  private var renderContext: AVVideoCompositionRenderContext?

  var sourcePixelBufferAttributes: [String: Any]? {
    [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
  }

  var requiredPixelBufferAttributesForRenderContext: [String: Any] {
    [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
  }

  func renderContextChanged(_ newRenderContext: AVVideoCompositionRenderContext) {
    renderContext = newRenderContext
  }

  func startRequest(_ request: AVAsynchronousVideoCompositionRequest) {
    guard let instruction = request.videoCompositionInstruction as? SideBySideInstruction,
      let out = request.renderContext.newPixelBuffer()
    else {
      request.finish(with: MirrorStudioException("The export couldn't draw a frame."))
      return
    }
    let width = CGFloat(CVPixelBufferGetWidth(out))
    let height = CGFloat(CVPixelBufferGetHeight(out))
    let pane = CGSize(width: width / 2, height: height)
    let time = CMTimeGetSeconds(request.compositionTime)

    var canvas = CIImage(color: CIColor(red: 0, green: 0, blue: 0)).cropped(
      to: CGRect(x: 0, y: 0, width: width, height: height))

    var referenceFit: CGRect?
    if instruction.referenceTrackID != kCMPersistentTrackID_Invalid,
      let buffer = request.sourceFrame(byTrackID: instruction.referenceTrackID) {
      let placed = place(
        CIImage(cvPixelBuffer: buffer), orientation: instruction.referenceOrientation,
        mirrored: instruction.referenceMirrored, in: CGRect(origin: .zero, size: pane))
      canvas = placed.image.composited(over: canvas)
      referenceFit = placed.rect
    } else if let poster = instruction.poster {
      let placed = place(poster, orientation: .up, mirrored: false, in: CGRect(origin: .zero, size: pane))
      canvas = placed.image.composited(over: canvas)
    }

    var takeFit: CGRect?
    if let buffer = request.sourceFrame(byTrackID: instruction.takeTrackID) {
      let placed = place(
        CIImage(cvPixelBuffer: buffer), orientation: instruction.takeOrientation, mirrored: false,
        in: CGRect(x: pane.width, y: 0, width: pane.width, height: pane.height))
      canvas = placed.image.composited(over: canvas)
      takeFit = placed.rect
    }

    ciContext.render(canvas, to: out)

    CVPixelBufferLockBaseAddress(out, [])
    defer { CVPixelBufferUnlockBaseAddress(out, []) }
    if let base = CVPixelBufferGetBaseAddress(out),
      let ctx = CGContext(
        data: base, width: Int(width), height: Int(height), bitsPerComponent: 8,
        bytesPerRow: CVPixelBufferGetBytesPerRow(out), space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    {
      let lineWidth = max(3, width / 270)
      if let rect = referenceFit,
        let pose = PoseDetector.frame(
          in: instruction.referencePoses, at: instruction.referenceStart + time * instruction.speed) {
        drawSkeleton(pose, in: rect, mirrored: instruction.referenceMirrored, ctx: ctx, lineWidth: lineWidth)
      }
      if let rect = takeFit, let pose = PoseDetector.frame(in: instruction.takePoses, at: time) {
        drawSkeleton(
          pose, in: rect, mirrored: false, ctx: ctx, lineWidth: lineWidth,
          colors: instruction.boneColors(at: time))
      }
      if let badge = instruction.badge {
        let w = CGFloat(badge.width)
        let h = CGFloat(badge.height)
        let margin = width * 0.02
        ctx.draw(badge, in: CGRect(x: pane.width + margin, y: height - h - margin, width: w, height: h))
      }
      if let mark = instruction.watermark {
        let w = CGFloat(mark.width)
        let h = CGFloat(mark.height)
        let margin = width * 0.025
        ctx.setAlpha(0.6)
        ctx.draw(mark, in: CGRect(x: width - w - margin, y: margin, width: w, height: h))
        ctx.setAlpha(1)
      }
    }
    request.finish(withComposedVideoFrame: out)
  }

  func cancelAllPendingVideoCompositionRequests() {}

  /// Stands the picture upright, flips it if asked, and fits it inside `box` (bottom-left origin).
  private func place(
    _ source: CIImage, orientation: CGImagePropertyOrientation, mirrored: Bool, in box: CGRect
  ) -> (image: CIImage, rect: CGRect) {
    var image = source.oriented(orientation)
    image = image.transformed(by: CGAffineTransform(translationX: -image.extent.minX, y: -image.extent.minY))
    if mirrored {
      image = image.transformed(
        by: CGAffineTransform(scaleX: -1, y: 1).translatedBy(x: -image.extent.width, y: 0))
      image = image.transformed(by: CGAffineTransform(translationX: -image.extent.minX, y: -image.extent.minY))
    }
    let size = image.extent.size
    guard size.width > 0, size.height > 0 else { return (image, .zero) }
    let scale = min(box.width / size.width, box.height / size.height)
    let w = size.width * scale
    let h = size.height * scale
    let rect = CGRect(x: box.minX + (box.width - w) / 2, y: box.minY + (box.height - h) / 2, width: w, height: h)
    image = image
      .transformed(by: CGAffineTransform(scaleX: scale, y: scale))
      .transformed(by: CGAffineTransform(translationX: rect.minX, y: rect.minY))
      .cropped(to: box)
    return (image, rect)
  }

  private func drawSkeleton(
    _ pose: [Double], in rect: CGRect, mirrored: Bool, ctx: CGContext, lineWidth: CGFloat,
    colors: [CGColor?]? = nil
  ) {
    func point(_ i: Int) -> CGPoint? {
      guard pose[i * 3 + 2] > 0.1 else { return nil }
      var x = pose[i * 3]
      if mirrored { x = 1 - x }
      let yTop = pose[i * 3 + 1]
      return CGPoint(x: rect.minX + CGFloat(x) * rect.width, y: rect.minY + CGFloat(1 - yTop) * rect.height)
    }
    ctx.setLineCap(.round)
    ctx.setLineWidth(lineWidth)
    let plain = UIColor(red: 0.35, green: 0.95, blue: 0.85, alpha: 0.95).cgColor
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
    for i in 0..<PoseDetector.joints.count {
      guard let p = point(i) else { continue }
      let r = lineWidth * 0.9
      ctx.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
    }
  }
}

enum SideBySideExporter {
  static func export(options: SideBySideOptions, done: @escaping (Result<URL, Error>) -> Void) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        try run(options: options, done: done)
      } catch {
        done(.failure(error))
      }
    }
  }

  private static func run(options: SideBySideOptions, done: @escaping (Result<URL, Error>) -> Void) throws {
    guard let takeURL = StudioFiles.fileURL(options.takeUri),
      let referenceURL = StudioFiles.fileURL(options.referenceUri)
    else { throw MirrorStudioException("Only files on the phone can be exported.") }

    let take = AVURLAsset(url: takeURL)
    let reference = AVURLAsset(url: referenceURL)
    guard let takeTrack = take.tracks(withMediaType: .video).first else {
      throw MirrorStudioException("This take has no video.")
    }
    let takeDuration = take.duration
    guard CMTimeGetSeconds(takeDuration) > 0.1 else { throw MirrorStudioException("This take is empty.") }

    let speed = options.speed > 0 ? options.speed : 1
    let refStart = max(0, options.referenceStart)
    let refAvailable = CMTimeGetSeconds(reference.duration) - refStart
    let refEnd = options.referenceEnd > refStart ? options.referenceEnd : refStart + CMTimeGetSeconds(takeDuration) * speed
    let refLength = max(0, min(refEnd - refStart, refAvailable, CMTimeGetSeconds(takeDuration) * speed))
    let refRange = CMTimeRange(
      start: CMTime(seconds: refStart, preferredTimescale: 600),
      duration: CMTime(seconds: refLength, preferredTimescale: 600))
    let outDuration = CMTime(seconds: refLength / speed, preferredTimescale: 600)
    let total = CMTimeMinimum(takeDuration, outDuration.seconds > 0.1 ? outDuration : takeDuration)

    let composition = AVMutableComposition()
    guard
      let takeComp = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw MirrorStudioException("The export couldn't start.") }
    try takeComp.insertTimeRange(CMTimeRange(start: .zero, duration: total), of: takeTrack, at: .zero)

    var referenceID = kCMPersistentTrackID_Invalid
    var referenceOrientation = CGImagePropertyOrientation.up
    var referenceSize = CGSize(width: 1080, height: 1920)
    if refLength > 0.1, let refVideo = reference.tracks(withMediaType: .video).first,
      let refComp = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
    {
      try refComp.insertTimeRange(refRange, of: refVideo, at: .zero)
      if abs(speed - 1) > 0.001 {
        refComp.scaleTimeRange(CMTimeRange(start: .zero, duration: refRange.duration), toDuration: outDuration)
      }
      referenceID = refComp.trackID
      referenceOrientation = StudioFiles.orientation(for: refVideo.preferredTransform)
      referenceSize = StudioFiles.uprightSize(refVideo.naturalSize, referenceOrientation)
    }
    if refLength > 0.1, let refAudio = reference.tracks(withMediaType: .audio).first,
      let audioComp = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
    {
      try audioComp.insertTimeRange(refRange, of: refAudio, at: .zero)
      if abs(speed - 1) > 0.001 {
        audioComp.scaleTimeRange(CMTimeRange(start: .zero, duration: refRange.duration), toDuration: outDuration)
      }
    }

    var poster: CIImage?
    if referenceID == kCMPersistentTrackID_Invalid {
      if let p = options.posterUri, let url = StudioFiles.fileURL(p), let img = UIImage(contentsOfFile: url.path),
        let cg = img.cgImage {
        poster = CIImage(cgImage: cg)
        referenceSize = CGSize(width: cg.width, height: cg.height)
      } else if let card = makeSongCard(title: options.posterTitle ?? "") {
        poster = CIImage(cgImage: card)
        referenceSize = CGSize(width: card.width, height: card.height)
      }
    }

    let takeOrientation = StudioFiles.orientation(for: takeTrack.preferredTransform)
    let takeSize = StudioFiles.uprightSize(takeTrack.naturalSize, takeOrientation)

    // Each half is 540 wide; the height fits the taller of the two pictures.
    let paneWidth: CGFloat = 540
    func fittedHeight(_ s: CGSize) -> CGFloat { s.width > 0 ? paneWidth * s.height / s.width : paneWidth }
    var height = max(fittedHeight(takeSize), fittedHeight(referenceSize))
    height = min(1920, max(540, height))
    height = (height / 2).rounded() * 2
    let renderSize = CGSize(width: paneWidth * 2, height: height)

    let watermark = options.watermark.flatMap { makeWatermark($0, canvasWidth: renderSize.width) }
    let badge = options.scoreText.flatMap { makeBadge($0, canvasWidth: renderSize.width) }

    let instruction = SideBySideInstruction(
      timeRange: CMTimeRange(start: .zero, duration: total), referenceTrackID: referenceID,
      takeTrackID: takeComp.trackID, referenceOrientation: referenceOrientation, takeOrientation: takeOrientation,
      referenceMirrored: options.referenceMirrored, poster: poster, watermark: watermark,
      referenceStart: refStart, speed: speed, referencePoses: options.referencePoses, takePoses: options.takePoses,
      takeBoneBands: options.takeBoneBands, badge: badge)

    let video = AVMutableVideoComposition()
    video.customVideoCompositorClass = SideBySideCompositor.self
    video.renderSize = renderSize
    video.frameDuration = CMTime(value: 1, timescale: 30)
    video.instructions = [instruction]

    guard let session = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality) else {
      throw MirrorStudioException("The export couldn't start.")
    }
    let out = StudioFiles.cachesURL("mp4")
    session.outputURL = out
    session.outputFileType = .mp4
    session.videoComposition = video
    session.audioTimePitchAlgorithm = .spectral
    session.shouldOptimizeForNetworkUse = true
    session.exportAsynchronously {
      switch session.status {
      case .completed:
        done(.success(out))
      default:
        try? FileManager.default.removeItem(at: out)
        done(.failure(session.error ?? MirrorStudioException("The export didn't finish.")))
      }
    }
  }

  /// A dark card with a music note and the song's title, for songs without cover art.
  private static func makeSongCard(title: String) -> CGImage? {
    let size = CGSize(width: 1080, height: 1920)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let renderer = UIGraphicsImageRenderer(size: size, format: format)
    let image = renderer.image { ctx in
      let colors = [
        UIColor(red: 0.106, green: 0.106, blue: 0.133, alpha: 1).cgColor,
        UIColor(red: 0.165, green: 0.039, blue: 0.071, alpha: 1).cgColor,
      ]
      if let gradient = CGGradient(
        colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray, locations: [0, 1]) {
        ctx.cgContext.drawLinearGradient(
          gradient, start: .zero, end: CGPoint(x: size.width, y: size.height), options: [])
      }
      let note = "\u{266A}" as NSString
      let noteAttrs: [NSAttributedString.Key: Any] = [
        .font: UIFont.systemFont(ofSize: 300, weight: .bold),
        .foregroundColor: UIColor.white.withAlphaComponent(0.85),
      ]
      let noteSize = note.size(withAttributes: noteAttrs)
      note.draw(
        at: CGPoint(x: (size.width - noteSize.width) / 2, y: size.height * 0.36 - noteSize.height / 2),
        withAttributes: noteAttrs)
      let style = NSMutableParagraphStyle()
      style.alignment = .center
      let titleAttrs: [NSAttributedString.Key: Any] = [
        .font: UIFont.systemFont(ofSize: 64, weight: .heavy),
        .foregroundColor: UIColor.white,
        .paragraphStyle: style,
      ]
      (title as NSString).draw(
        in: CGRect(x: 80, y: size.height * 0.52, width: size.width - 160, height: 240),
        withAttributes: titleAttrs)
    }
    return image.cgImage
  }

  /// A dark rounded label with white text, for the take's score.
  private static func makeBadge(_ text: String, canvasWidth: CGFloat) -> CGImage? {
    guard !text.isEmpty else { return nil }
    let font = UIFont.systemFont(ofSize: max(20, canvasWidth * 0.028), weight: .heavy)
    let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: UIColor.white]
    let textSize = (text as NSString).size(withAttributes: attrs)
    let padX = font.pointSize * 0.6
    let padY = font.pointSize * 0.3
    let size = CGSize(width: ceil(textSize.width + padX * 2), height: ceil(textSize.height + padY * 2))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let renderer = UIGraphicsImageRenderer(size: size, format: format)
    let image = renderer.image { _ in
      let path = UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: size.height / 2)
      UIColor.black.withAlphaComponent(0.55).setFill()
      path.fill()
      (text as NSString).draw(at: CGPoint(x: padX, y: padY), withAttributes: attrs)
    }
    return image.cgImage
  }

  private static func makeWatermark(_ text: String, canvasWidth: CGFloat) -> CGImage? {
    let font = UIFont.systemFont(ofSize: max(18, canvasWidth * 0.024), weight: .bold)
    let attrs: [NSAttributedString.Key: Any] = [
      .font: font,
      .foregroundColor: UIColor.white,
      .shadow: {
        let s = NSShadow()
        s.shadowColor = UIColor.black.withAlphaComponent(0.6)
        s.shadowBlurRadius = 4
        s.shadowOffset = CGSize(width: 0, height: 1)
        return s
      }(),
    ]
    let size = (text as NSString).size(withAttributes: attrs)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let renderer = UIGraphicsImageRenderer(
      size: CGSize(width: ceil(size.width) + 8, height: ceil(size.height) + 8), format: format)
    let image = renderer.image { _ in
      (text as NSString).draw(at: CGPoint(x: 4, y: 4), withAttributes: attrs)
    }
    return image.cgImage
  }
}
