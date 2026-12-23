import AVFoundation
import ExpoModulesCore
import RealityKit
import UIKit
import Vision

/// The coach lab screen's native part: the camera, Apple's 3D body pose, and a 3D figure that
/// copies you live. Drag the figure to turn it, pinch to zoom, double-tap to go back to the
/// camera's own view. One of the two (figure or camera) fills the view and the other sits small
/// in the top-right corner; tap the small one to swap them.
final class CoachLabView: ExpoView {
  let onCameraReady = EventDispatcher()
  let onPose3D = EventDispatcher()
  let onCameraError = EventDispatcher()

  private let pipeline: CoachLabPipeline
  private let cameraBox = UIView()
  private let previewLayer: AVCaptureVideoPreviewLayer
  private let overlay = CAShapeLayer()
  // The 3D view is made a moment after the screen opens, not in init: RealityKit's first
  // start-up runs on the main thread and froze the screen on build 12 (Sentry app hang).
  private var arView: ARView?
  private var figure: CoachFigure?
  private var camera: PerspectiveCamera?
  private var sceneScheduled = false

  private var swapped = false
  private var frozen = false
  private var pipTop: CGFloat = 110
  private var smoothing: Float = 0.55

  // Orbit around the body. `baseDir` points from the hips to the phone the last time the
  // view was reset, so the default view matches what the camera sees.
  private var baseDir = SIMD3<Float>(0, 0, 1)
  private var hasBase = false
  private var yaw: Float = 0
  private var pitch: Float = 0
  private var distance: Float = 3.0
  private var pinchStart: Float = 3.0

  required init(appContext: AppContext? = nil) {
    let pipeline = CoachLabPipeline()
    self.pipeline = pipeline
    previewLayer = AVCaptureVideoPreviewLayer(session: pipeline.session)
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black

    cameraBox.backgroundColor = .black
    cameraBox.clipsToBounds = true
    previewLayer.videoGravity = .resizeAspectFill
    cameraBox.layer.addSublayer(previewLayer)
    overlay.fillColor = UIColor.clear.cgColor
    overlay.lineWidth = 3
    overlay.lineCap = .round
    overlay.strokeColor = UIColor(red: 0.42, green: 0.95, blue: 0.75, alpha: 0.95).cgColor
    cameraBox.layer.addSublayer(overlay)

    addSubview(cameraBox)

    let tapCamera = UITapGestureRecognizer(target: self, action: #selector(onTapCamera))
    cameraBox.addGestureRecognizer(tapCamera)

    pipeline.onReady = { [weak self] in
      DispatchQueue.main.async { self?.onCameraReady([:]) }
    }
    pipeline.onError = { [weak self] message in
      DispatchQueue.main.async { self?.onCameraError(["message": message]) }
    }
    pipeline.onResult = { [weak self] result, done in
      DispatchQueue.main.async {
        self?.apply(result)
        done()
      }
    }
  }

  deinit {
    pipeline.stop()
  }

  /// Builds the 3D view, its lights and the figure. Called once, after the screen is up.
  private func makeScene() {
    guard arView == nil else { return }
    let arView = ARView(frame: bounds, cameraMode: .nonAR, automaticallyConfigureSession: false)
    arView.environment.background = .color(UIColor(red: 0.06, green: 0.07, blue: 0.09, alpha: 1))
    arView.renderOptions.insert(.disableMotionBlur)
    let anchor = AnchorEntity(world: SIMD3<Float>(0, 0, 0))
    let light = DirectionalLight()
    light.light.intensity = 2600
    light.look(at: SIMD3<Float>(0, 0, 0), from: SIMD3<Float>(1.5, 3, 2.5), relativeTo: nil)
    let fill = DirectionalLight()
    fill.light.intensity = 900
    fill.look(at: SIMD3<Float>(0, 0, 0), from: SIMD3<Float>(-2, 1, -2), relativeTo: nil)
    let figure = CoachFigure()
    let camera = PerspectiveCamera()
    camera.camera.fieldOfViewInDegrees = 45
    anchor.addChild(figure.root)
    anchor.addChild(light)
    anchor.addChild(fill)
    anchor.addChild(camera)
    arView.scene.addAnchor(anchor)

    let pan = UIPanGestureRecognizer(target: self, action: #selector(onPan(_:)))
    arView.addGestureRecognizer(pan)
    let pinch = UIPinchGestureRecognizer(target: self, action: #selector(onPinch(_:)))
    arView.addGestureRecognizer(pinch)
    let reset = UITapGestureRecognizer(target: self, action: #selector(onDoubleTap))
    reset.numberOfTapsRequired = 2
    arView.addGestureRecognizer(reset)
    let tapFigure = UITapGestureRecognizer(target: self, action: #selector(onTapFigure))
    tapFigure.require(toFail: reset)
    arView.addGestureRecognizer(tapFigure)

    self.arView = arView
    self.figure = figure
    self.camera = camera
    insertSubview(arView, belowSubview: cameraBox)
    placeCamera()
    setNeedsLayout()
  }

  // MARK: Props

  func setFacing(_ value: String) {
    pipeline.setFacing(value == "back" ? .back : .front)
    hasBase = false
  }

  func setFrozen(_ value: Bool) {
    frozen = value
  }

  func setSwapped(_ value: Bool) {
    guard value != swapped else { return }
    swapped = value
    setNeedsLayout()
  }

  func setPipTop(_ value: Double) {
    pipTop = CGFloat(value)
    setNeedsLayout()
  }

  func setSmoothing(_ value: Double) {
    // 0 = raw poses, 0.9 = very smooth (and a little late).
    smoothing = Float(max(0, min(0.9, value)))
  }

  func resetOrbit() {
    yaw = 0
    pitch = 0
    distance = 3.0
    hasBase = false
    placeCamera()
  }

  func turnOrbit(degrees: Double) {
    yaw += Float(degrees * .pi / 180)
    placeCamera()
  }

  // MARK: Layout

  override func layoutSubviews() {
    super.layoutSubviews()
    let pipWidth = min(150, bounds.width * 0.34)
    let pip = CGRect(x: bounds.width - pipWidth - 12, y: pipTop, width: pipWidth, height: pipWidth * 16 / 9)
    if let arView {
      let big: UIView = swapped ? cameraBox : arView
      let small: UIView = swapped ? arView : cameraBox
      big.frame = bounds
      small.frame = pip
      big.layer.cornerRadius = 0
      big.layer.borderWidth = 0
      small.layer.cornerRadius = 18
      small.layer.borderWidth = 1
      small.layer.borderColor = UIColor(white: 1, alpha: 0.25).cgColor
      bringSubviewToFront(small)
    } else {
      // Until the 3D view is ready, the camera fills the screen.
      cameraBox.frame = bounds
      cameraBox.layer.cornerRadius = 0
      cameraBox.layer.borderWidth = 0
    }
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    previewLayer.frame = cameraBox.bounds
    overlay.frame = cameraBox.bounds
    CATransaction.commit()
    if let connection = previewLayer.connection, connection.isVideoOrientationSupported {
      connection.videoOrientation = .portrait
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      pipeline.start()
      if arView == nil, !sceneScheduled {
        sceneScheduled = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in
          guard let self, self.window != nil else {
            self?.sceneScheduled = false
            return
          }
          self.makeScene()
        }
      }
    } else {
      pipeline.stop()
    }
  }

  // MARK: Gestures

  @objc private func onPan(_ g: UIPanGestureRecognizer) {
    let t = g.translation(in: g.view)
    g.setTranslation(.zero, in: g.view)
    yaw -= Float(t.x) * 0.008
    pitch = max(-1.35, min(1.35, pitch + Float(t.y) * 0.006))
    placeCamera()
  }

  @objc private func onPinch(_ g: UIPinchGestureRecognizer) {
    if g.state == .began { pinchStart = distance }
    distance = max(1.0, min(8.0, pinchStart / Float(max(0.2, g.scale))))
    placeCamera()
  }

  @objc private func onDoubleTap() {
    resetOrbit()
  }

  @objc private func onTapFigure() {
    if swapped { setSwapped(false) }
  }

  @objc private func onTapCamera() {
    if !swapped { setSwapped(true) }
  }

  /// Puts the 3D camera on a sphere around the hips: the phone's own direction, turned by yaw
  /// and pitch, `distance` metres away.
  private func placeCamera() {
    guard let camera else { return }
    let up = SIMD3<Float>(0, 1, 0)
    var flat = SIMD3<Float>(baseDir.x, 0, baseDir.z)
    if simd_length(flat) < 0.01 { flat = SIMD3<Float>(0, 0, 1) }
    flat = simd_normalize(flat)
    var dir = simd_quatf(angle: yaw, axis: up).act(flat)
    let right = simd_normalize(simd_cross(up, dir))
    dir = simd_quatf(angle: -pitch, axis: right).act(dir)
    let target = SIMD3<Float>(0, 0.15, 0)
    camera.look(at: target, from: target + dir * distance, upVector: up, relativeTo: nil)
  }

  // MARK: Results

  private func apply(_ result: CoachLabResult) {
    if !result.joints.isEmpty {
      if !hasBase, let cam = result.cameraFromRoot {
        let d = SIMD3<Float>(cam.x, cam.y, cam.z)
        if simd_length(d) > 0.1 {
          baseDir = simd_normalize(d)
          hasBase = true
          placeCamera()
        }
      }
      if !frozen { figure?.update(result.joints, smoothing: smoothing) }
    }
    drawOverlay(result)

    var joints: [String: [Double]] = [:]
    for (k, p) in result.joints { joints[k] = [Double(p.x), Double(p.y), Double(p.z)] }
    var image: [String: [Double]] = [:]
    for (k, p) in result.image { image[k] = [Double(p.x), Double(p.y)] }
    var payload: [String: Any] = [
      "joints": joints,
      "image": image,
      "width": Double(result.imageSize.width),
      "height": Double(result.imageSize.height),
      "bodyHeight": Double(result.bodyHeight),
      "measuredHeight": result.measuredHeight,
      "ms": result.ms,
      "time": result.time,
    ]
    if let cam = result.cameraFromRoot {
      payload["camera"] = [Double(cam.x), Double(cam.y), Double(cam.z)]
    }
    onPose3D(payload)
  }

  /// The 2D joints (from the same 3D result) on the small or big camera picture.
  private func drawOverlay(_ result: CoachLabResult) {
    let size = result.imageSize
    let box = cameraBox.bounds
    guard size.width > 0, size.height > 0, box.width > 0 else { return }
    let scale = max(box.width / size.width, box.height / size.height)
    let ox = (box.width - size.width * scale) / 2
    let oy = (box.height - size.height * scale) / 2
    func at(_ name: String) -> CGPoint? {
      guard let p = result.image[name] else { return nil }
      return CGPoint(x: ox + p.x * size.width * scale, y: oy + p.y * size.height * scale)
    }
    let path = UIBezierPath()
    for (a, b) in CoachFigure.bonePairs {
      guard let pa = at(a), let pb = at(b) else { continue }
      path.move(to: pa)
      path.addLine(to: pb)
    }
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    overlay.path = path.cgPath
    CATransaction.commit()
  }
}

/// One 3D pose. Joints are metres from the hips (Vision's skeleton space); image points are
/// 0..1 from the top-left of the upright, already-mirrored picture.
struct CoachLabResult {
  var joints: [String: SIMD3<Float>] = [:]
  var image: [String: CGPoint] = [:]
  var imageSize: CGSize = .zero
  var cameraFromRoot: SIMD4<Float>?
  var bodyHeight: Float = 0
  var measuredHeight = false
  var ms: Double = 0
  var time: Double = 0
}

/// A plain 3D figure: rounded limbs and joints, left side blue, right side orange, on a floor.
@MainActor
final class CoachFigure {
  let root = Entity()

  static let bonePairs: [(String, String)] = [
    ("root", "leftHip"), ("leftHip", "leftKnee"), ("leftKnee", "leftAnkle"),
    ("root", "rightHip"), ("rightHip", "rightKnee"), ("rightKnee", "rightAnkle"),
    ("root", "spine"), ("spine", "neck"), ("neck", "head"),
    ("neck", "leftShoulder"), ("leftShoulder", "leftElbow"), ("leftElbow", "leftWrist"),
    ("neck", "rightShoulder"), ("rightShoulder", "rightElbow"), ("rightElbow", "rightWrist"),
  ]

  private var joints: [String: ModelEntity] = [:]
  private var bones: [(String, String, ModelEntity)] = []
  private let head: ModelEntity
  private let floor: ModelEntity
  private var smoothed: [String: SIMD3<Float>] = [:]

  init() {
    let left = SimpleMaterial(color: UIColor(red: 0.35, green: 0.72, blue: 1.0, alpha: 1), roughness: 0.45, isMetallic: false)
    let right = SimpleMaterial(color: UIColor(red: 1.0, green: 0.58, blue: 0.3, alpha: 1), roughness: 0.45, isMetallic: false)
    let middle = SimpleMaterial(color: UIColor(white: 0.92, alpha: 1), roughness: 0.5, isMetallic: false)
    func material(_ a: String, _ b: String) -> SimpleMaterial {
      if a.hasPrefix("left") || b.hasPrefix("left") { return left }
      if a.hasPrefix("right") || b.hasPrefix("right") { return right }
      return middle
    }

    let boneMesh = MeshResource.generateBox(width: 0.075, height: 1, depth: 0.075, cornerRadius: 0.02)
    for (a, b) in CoachFigure.bonePairs {
      let e = ModelEntity(mesh: boneMesh, materials: [material(a, b)])
      e.isEnabled = false
      root.addChild(e)
      bones.append((a, b, e))
    }
    let jointMesh = MeshResource.generateSphere(radius: 0.055)
    for name in ["root", "spine", "neck", "leftShoulder", "leftElbow", "leftWrist", "rightShoulder",
      "rightElbow", "rightWrist", "leftHip", "leftKnee", "leftAnkle", "rightHip", "rightKnee", "rightAnkle"]
    {
      let e = ModelEntity(mesh: jointMesh, materials: [material(name, name)])
      e.isEnabled = false
      root.addChild(e)
      joints[name] = e
    }
    head = ModelEntity(mesh: MeshResource.generateSphere(radius: 0.11), materials: [middle])
    head.isEnabled = false
    root.addChild(head)

    let floorMat = SimpleMaterial(color: UIColor(white: 0.32, alpha: 1), roughness: 0.9, isMetallic: false)
    floor = ModelEntity(mesh: MeshResource.generatePlane(width: 3, depth: 3, cornerRadius: 1.5), materials: [floorMat])
    floor.position = SIMD3<Float>(0, -0.95, 0)
    root.addChild(floor)
  }

  func update(_ points: [String: SIMD3<Float>], smoothing: Float) {
    let keep = smoothing
    for (name, p) in points {
      if let old = smoothed[name] {
        smoothed[name] = old * keep + p * (1 - keep)
      } else {
        smoothed[name] = p
      }
    }
    for (name, e) in joints {
      if let p = smoothed[name], points[name] != nil {
        e.position = p
        e.isEnabled = true
      } else {
        e.isEnabled = false
      }
    }
    for (a, b, e) in bones {
      guard points[a] != nil, points[b] != nil, let pa = smoothed[a], let pb = smoothed[b] else {
        e.isEnabled = false
        continue
      }
      let v = pb - pa
      let len = simd_length(v)
      guard len > 0.001 else {
        e.isEnabled = false
        continue
      }
      e.isEnabled = true
      e.position = (pa + pb) / 2
      e.orientation = simd_quatf(from: SIMD3<Float>(0, 1, 0), to: v / len)
      e.scale = SIMD3<Float>(1, len, 1)
    }
    if let h = smoothed["head"], points["head"] != nil {
      let top = smoothed["topHead"] ?? h
      head.position = (h + top) / 2
      head.isEnabled = true
    } else {
      head.isEnabled = false
    }
    let feet = ["leftAnkle", "rightAnkle"].compactMap { points[$0] != nil ? smoothed[$0]?.y : nil }
    if let low = feet.min() {
      floor.position = SIMD3<Float>(0, low - 0.07, 0)
    }
  }
}

/// Capture session and 3D pose. Session work runs on `sessionQueue`; frames on `videoQueue`;
/// Vision on `visionQueue`, skipping frames while it is busy so the camera never waits.
final class CoachLabPipeline: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  let session = AVCaptureSession()

  var onReady: (() -> Void)?
  var onError: ((String) -> Void)?
  /// Called on the Vision queue. Call `done` once the pose is drawn, so the next frame can go.
  var onResult: ((CoachLabResult, @escaping () -> Void) -> Void)?

  private let output = AVCaptureVideoDataOutput()
  private let sessionQueue = DispatchQueue(label: "coachlab.camera.session")
  private let videoQueue = DispatchQueue(label: "coachlab.camera.video")
  private let visionQueue = DispatchQueue(label: "coachlab.camera.vision")
  private var request: AnyObject?

  private var position: AVCaptureDevice.Position = .front
  private var configured = false
  private var visionBusy = false

  override init() {
    super.init()
    if #available(iOS 17.0, *) {
      request = VNDetectHumanBodyPose3DRequest()
    }
  }

  func setFacing(_ wanted: AVCaptureDevice.Position) {
    sessionQueue.async {
      guard wanted != self.position else { return }
      self.position = wanted
      guard self.configured else { return }
      self.session.beginConfiguration()
      self.addInput()
      self.applyConnection()
      self.session.commitConfiguration()
    }
  }

  func start() {
    sessionQueue.async {
      if !self.configured {
        if self.request == nil {
          self.onError?("3D body tracking needs iOS 17 or later.")
        }
        self.session.beginConfiguration()
        if self.session.canSetSessionPreset(.hd1280x720) { self.session.sessionPreset = .hd1280x720 }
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
      if self.session.isRunning { self.session.stopRunning() }
    }
  }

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

  /// Upright portrait frames; mirrored for the front camera so they match the preview.
  private func applyConnection() {
    guard let connection = output.connection(with: .video) else { return }
    if connection.isVideoOrientationSupported { connection.videoOrientation = .portrait }
    if connection.isVideoMirroringSupported {
      connection.automaticallyAdjustsVideoMirroring = false
      connection.isVideoMirrored = position == .front
    }
  }

  func captureOutput(
    _ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection
  ) {
    guard !visionBusy, let request, let pixels = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    visionBusy = true
    let time = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer))
    visionQueue.async {
      var result = CoachLabResult()
      autoreleasepool {
        if #available(iOS 17.0, *), let request = request as? VNDetectHumanBodyPose3DRequest {
          result = Pose3D.read(request, pixels: pixels)
        }
      }
      result.time = time
      result.imageSize = CGSize(width: CVPixelBufferGetWidth(pixels), height: CVPixelBufferGetHeight(pixels))
      // Only take the next frame once this pose has been drawn, so poses never pile up on
      // the main thread.
      let release = { self.videoQueue.async { self.visionBusy = false } }
      if let onResult = self.onResult {
        onResult(result, release)
      } else {
        release()
      }
    }
  }
}

@available(iOS 17.0, *)
enum Pose3D {
  static let names: [(VNHumanBodyPose3DObservation.JointName, String)] = [
    (.root, "root"), (.spine, "spine"), (.centerShoulder, "neck"), (.centerHead, "head"), (.topHead, "topHead"),
    (.leftShoulder, "leftShoulder"), (.leftElbow, "leftElbow"), (.leftWrist, "leftWrist"),
    (.rightShoulder, "rightShoulder"), (.rightElbow, "rightElbow"), (.rightWrist, "rightWrist"),
    (.leftHip, "leftHip"), (.leftKnee, "leftKnee"), (.leftAnkle, "leftAnkle"),
    (.rightHip, "rightHip"), (.rightKnee, "rightKnee"), (.rightAnkle, "rightAnkle"),
  ]

  static func read(_ request: VNDetectHumanBodyPose3DRequest, pixels: CVPixelBuffer) -> CoachLabResult {
    var result = CoachLabResult()
    let handler = VNImageRequestHandler(cvPixelBuffer: pixels, orientation: .up, options: [:])
    let start = CACurrentMediaTime()
    do {
      try handler.perform([request])
    } catch {
      result.ms = (CACurrentMediaTime() - start) * 1000
      return result
    }
    result.ms = (CACurrentMediaTime() - start) * 1000
    guard let body = request.results?.first else { return result }
    for (joint, key) in names {
      guard let point = try? body.recognizedPoint(joint) else { continue }
      let c = point.position.columns.3
      result.joints[key] = SIMD3<Float>(c.x, c.y, c.z)
      if let p = try? body.pointInImage(joint) {
        // Vision's image points start bottom-left; flip to top-left.
        result.image[key] = CGPoint(x: p.location.x, y: 1 - p.location.y)
      }
    }
    result.cameraFromRoot = body.cameraOriginMatrix.columns.3
    result.bodyHeight = body.bodyHeight
    result.measuredHeight = body.heightEstimation == .measured
    return result
  }
}
