import AVFoundation
import ExpoModulesCore
import UIKit
import Vision

/// The record camera with live body pose.
///
/// One capture session feeds three things: the preview, a silent recording (mirrored for the
/// front camera, like expo-camera's `mirror`), and Vision body pose about `poseFps` times a second.
/// Vision runs on its own queue and skips frames while busy, so the camera never waits for it.
///
/// The view only holds the preview and talks to JS on the main thread. Everything that runs on
/// the camera's queues lives in `MirrorCameraPipeline`, a plain NSObject, so no main-actor code
/// is ever called from a background queue.
final class MirrorCameraView: ExpoView {
  let onCameraReady = EventDispatcher()
  let onPose = EventDispatcher()
  let onCameraError = EventDispatcher()

  private let pipeline: MirrorCameraPipeline
  private let previewLayer: AVCaptureVideoPreviewLayer
  private var lastOrientation: AVCaptureVideoOrientation?

  required init(appContext: AppContext? = nil) {
    let pipeline = MirrorCameraPipeline()
    self.pipeline = pipeline
    previewLayer = AVCaptureVideoPreviewLayer(session: pipeline.session)
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    previewLayer.videoGravity = .resizeAspectFill
    layer.addSublayer(previewLayer)

    pipeline.onReady = { [weak self] in
      DispatchQueue.main.async { self?.onCameraReady([:]) }
    }
    pipeline.onError = { [weak self] message in
      DispatchQueue.main.async { self?.onCameraError(["message": message]) }
    }
    pipeline.onPose = { [weak self] payload in
      DispatchQueue.main.async { self?.onPose(payload) }
    }
  }

  deinit {
    pipeline.stop()
  }

  func setFacing(_ value: String) {
    pipeline.setFacing(value == "back" ? .back : .front)
  }

  func setLivePose(_ value: Bool) {
    pipeline.setLivePose(value)
  }

  func setPoseFps(_ value: Double) {
    pipeline.setPoseFps(value)
  }

  func startRecording(maxDuration: Double, promise: Promise) {
    pipeline.startRecording(maxDuration: maxDuration) { uri, error in
      if let uri {
        promise.resolve(["uri": uri])
      } else {
        promise.reject(MirrorStudioException(error ?? "The recording didn't save."))
      }
    }
  }

  func stopRecording() {
    pipeline.stopRecording()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    previewLayer.frame = bounds
    applyOrientation()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      applyOrientation()
      pipeline.start()
    } else {
      pipeline.stop()
    }
  }

  private func applyOrientation() {
    let next = MirrorCameraView.orientation(window?.windowScene?.interfaceOrientation)
    if let connection = previewLayer.connection, connection.isVideoOrientationSupported,
      connection.videoOrientation != next {
      connection.videoOrientation = next
    }
    if next != lastOrientation {
      lastOrientation = next
      pipeline.setOrientation(next)
    }
  }

  private static func orientation(_ o: UIInterfaceOrientation?) -> AVCaptureVideoOrientation {
    switch o {
    case .landscapeLeft: return .landscapeLeft
    case .landscapeRight: return .landscapeRight
    case .portraitUpsideDown: return .portraitUpsideDown
    default: return .portrait
    }
  }
}

/// Capture session, recording and live pose. Session work runs on `sessionQueue`; frames,
/// recording state and pose scheduling on `videoQueue`; Vision on `visionQueue`.
final class MirrorCameraPipeline: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  let session = AVCaptureSession()

  var onReady: (() -> Void)?
  var onError: ((String) -> Void)?
  var onPose: (([String: Any]) -> Void)?

  private let output = AVCaptureVideoDataOutput()
  private let sessionQueue = DispatchQueue(label: "mirrorstep.camera.session")
  private let videoQueue = DispatchQueue(label: "mirrorstep.camera.video")
  private let visionQueue = DispatchQueue(label: "mirrorstep.camera.vision")
  private let request = VNDetectHumanBodyPoseRequest()

  // Session state, only touched on `sessionQueue`.
  private var position: AVCaptureDevice.Position = .front
  private var orientation: AVCaptureVideoOrientation = .portrait
  private var configured = false

  // Frame state, only touched on `videoQueue`.
  private var livePose = true
  private var poseFps: Double = 15
  private var writer: AVAssetWriter?
  private var writerInput: AVAssetWriterInput?
  private var recordingURL: URL?
  private var recordingStart: CMTime?
  private var maxDuration: Double = 0
  private var recordDone: ((String?, String?) -> Void)?
  private var visionBusy = false
  private var lastPoseTime: Double = -10

  // MARK: Settings

  func setFacing(_ wanted: AVCaptureDevice.Position) {
    sessionQueue.async {
      guard wanted != self.position else { return }
      self.position = wanted
      guard self.configured, !self.isRecording() else { return }
      self.session.beginConfiguration()
      self.addInput()
      self.applyConnection()
      self.session.commitConfiguration()
    }
  }

  func setOrientation(_ next: AVCaptureVideoOrientation) {
    sessionQueue.async {
      self.orientation = next
      // Changing the connection mid-recording would break the file, so wait until it's done.
      if self.configured, !self.isRecording() { self.applyConnection() }
    }
  }

  func setLivePose(_ value: Bool) {
    videoQueue.async { self.livePose = value }
  }

  func setPoseFps(_ value: Double) {
    videoQueue.async { self.poseFps = value }
  }

  // MARK: Session

  func start() {
    sessionQueue.async {
      if !self.configured {
        self.session.beginConfiguration()
        if self.session.canSetSessionPreset(.high) { self.session.sessionPreset = .high }
        guard self.addInput() else {
          self.session.commitConfiguration()
          return
        }
        self.output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        self.output.alwaysDiscardsLateVideoFrames = true
        self.output.setSampleBufferDelegate(self, queue: self.videoQueue)
        guard self.session.canAddOutput(self.output) else {
          self.session.commitConfiguration()
          self.onError?("The camera couldn't start.")
          return
        }
        self.session.addOutput(self.output)
        self.applyConnection()
        self.session.commitConfiguration()
        self.configured = true
      }
      if !self.session.isRunning { self.session.startRunning() }
      if self.session.isRunning {
        self.onReady?()
      } else {
        self.onError?("The camera couldn't start.")
      }
    }
  }

  func stop() {
    sessionQueue.async {
      self.videoQueue.sync { self.finishWriting() }
      if self.session.isRunning { self.session.stopRunning() }
    }
  }

  /// Only on `sessionQueue`.
  private func isRecording() -> Bool {
    videoQueue.sync { self.writer != nil }
  }

  /// Only on `sessionQueue`, inside a configuration block.
  @discardableResult
  private func addInput() -> Bool {
    for input in session.inputs { session.removeInput(input) }
    guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position),
      let input = try? AVCaptureDeviceInput(device: device),
      session.canAddInput(input)
    else {
      onError?("The camera couldn't start.")
      return false
    }
    session.addInput(input)
    return true
  }

  /// Upright frames for the current screen orientation; mirrored for the front camera.
  /// Only on `sessionQueue`.
  private func applyConnection() {
    guard let connection = output.connection(with: .video) else { return }
    if connection.isVideoOrientationSupported { connection.videoOrientation = orientation }
    if connection.isVideoMirroringSupported {
      connection.automaticallyAdjustsVideoMirroring = false
      connection.isVideoMirrored = position == .front
    }
  }

  // MARK: Recording

  func startRecording(maxDuration: Double, done: @escaping (String?, String?) -> Void) {
    videoQueue.async {
      if self.writer != nil {
        done(nil, "Already recording.")
        return
      }
      let url = StudioFiles.tempURL("mp4")
      guard let writer = try? AVAssetWriter(outputURL: url, fileType: .mp4) else {
        done(nil, "The recording couldn't start.")
        return
      }
      var settings: [String: Any] = [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: 1080,
        AVVideoHeightKey: 1920,
      ]
      if let recommended = self.output.recommendedVideoSettingsForAssetWriter(writingTo: .mp4) {
        settings = recommended
      }
      let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
      input.expectsMediaDataInRealTime = true
      guard writer.canAdd(input) else {
        done(nil, "The recording couldn't start.")
        return
      }
      writer.add(input)
      guard writer.startWriting() else {
        done(nil, writer.error?.localizedDescription ?? "The recording couldn't start.")
        return
      }
      self.writer = writer
      self.writerInput = input
      self.recordingURL = url
      self.recordingStart = nil
      self.maxDuration = maxDuration
      self.recordDone = done
    }
  }

  func stopRecording() {
    videoQueue.async { self.finishWriting() }
  }

  /// Only on `videoQueue`.
  private func finishWriting() {
    guard let writer, let input = writerInput else { return }
    let done = recordDone
    let url = recordingURL
    let began = recordingStart != nil
    self.writer = nil
    self.writerInput = nil
    self.recordDone = nil
    self.recordingURL = nil
    self.recordingStart = nil
    guard began, writer.status == .writing else {
      writer.cancelWriting()
      done?(nil, "Nothing was recorded.")
      return
    }
    input.markAsFinished()
    writer.finishWriting {
      if writer.status == .completed, let url {
        done?(url.absoluteString, nil)
      } else {
        done?(nil, writer.error?.localizedDescription ?? "The recording didn't save.")
      }
    }
  }

  // MARK: Frames

  func captureOutput(
    _ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection
  ) {
    let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
    if let writer, let input = writerInput, writer.status == .writing {
      if recordingStart == nil {
        writer.startSession(atSourceTime: pts)
        recordingStart = pts
      }
      if input.isReadyForMoreMediaData { input.append(sampleBuffer) }
      if let start = recordingStart, maxDuration > 0,
        CMTimeGetSeconds(CMTimeSubtract(pts, start)) >= maxDuration {
        finishWriting()
      }
    }
    if livePose { readPose(sampleBuffer, at: pts) }
  }

  /// Only on `videoQueue`.
  private func readPose(_ sampleBuffer: CMSampleBuffer, at pts: CMTime) {
    let t = CMTimeGetSeconds(pts)
    let gap = 1.0 / max(1, min(30, poseFps))
    guard !visionBusy, t.isFinite, t - lastPoseTime >= gap - 0.005,
      let pixels = CMSampleBufferGetImageBuffer(sampleBuffer)
    else { return }
    visionBusy = true
    lastPoseTime = t
    let since = recordingStart.map { CMTimeGetSeconds(CMTimeSubtract(pts, $0)) } ?? -1
    let request = self.request
    visionQueue.async {
      var frame: [Double] = []
      var light = 0.0
      autoreleasepool {
        let handler = VNImageRequestHandler(cvPixelBuffer: pixels, orientation: .up, options: [:])
        if (try? handler.perform([request])) != nil, let people = request.results, !people.isEmpty {
          frame = PoseDetector.points(of: people)
        }
        light = MirrorCameraPipeline.brightness(pixels)
      }
      let width = Double(CVPixelBufferGetWidth(pixels))
      let height = Double(CVPixelBufferGetHeight(pixels))
      self.videoQueue.async { self.visionBusy = false }
      self.onPose?([
        "frame": frame,
        "width": width,
        "height": height,
        "light": light,
        "recordingTime": since,
      ])
    }
  }

  /// Average brightness of a BGRA picture, 0 (black) to 1, from a 16 × 16 grid of points.
  static func brightness(_ pixels: CVPixelBuffer) -> Double {
    CVPixelBufferLockBaseAddress(pixels, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(pixels, .readOnly) }
    guard CVPixelBufferGetPixelFormatType(pixels) == kCVPixelFormatType_32BGRA,
      let base = CVPixelBufferGetBaseAddress(pixels)
    else { return 0.5 }
    let width = CVPixelBufferGetWidth(pixels)
    let height = CVPixelBufferGetHeight(pixels)
    let row = CVPixelBufferGetBytesPerRow(pixels)
    guard width > 0, height > 0 else { return 0.5 }
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    var sum = 0.0
    for gy in 0..<16 {
      for gx in 0..<16 {
        let x = (gx * 2 + 1) * width / 32
        let y = (gy * 2 + 1) * height / 32
        let o = y * row + x * 4
        let b = Double(bytes[o])
        let g = Double(bytes[o + 1])
        let r = Double(bytes[o + 2])
        sum += 0.299 * r + 0.587 * g + 0.114 * b
      }
    }
    return sum / 256 / 255
  }
}
