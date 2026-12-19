import CoreImage
import UIKit

// MARK: - Motion card spec, version 3 (sent from JS as JSON)
//
// The phone only knows the basic pieces below. Every template is a list of these layers, built in
// app code (packages/motion-cards and app/dance/shareLayouts.ts), so a template can be added,
// changed or removed by a live update. The preview draws the same spec, so the two always match.
// The sums here mirror packages/motion-cards/src/anim.ts: keep them in step.

struct MotionSpec: Decodable {
  var version: Int?
  var iconUri: String?
  var audioUri: String?
  /// "off", "plain" or "colors".
  var skeleton: String?
  var scenes: [MotionScene]
}

struct MotionScene: Decodable {
  var duration: Double
  var background: String?
  var clips: [ShareClip]?
  /// Reference-audio second this scene's music starts at, or nil for silence.
  var audioStart: Double?
  /// Reference seconds per output second for the music.
  var audioRate: Double?
  var layers: [MotionLayer]
}

struct MotionKey: Decodable {
  var t: Double
  var v: Double
  var ease: String?
}

/// A number, or keyframes: held before the first and after the last.
enum MotionAnim: Decodable {
  case value(Double)
  case keys([MotionKey])

  init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if let v = try? c.decode(Double.self) {
      self = .value(v)
    } else {
      self = .keys(try c.decode([MotionKey].self))
    }
  }

  func at(_ t: Double, _ fallback: Double = 0) -> Double {
    switch self {
    case .value(let v): return v
    case .keys(let keys):
      guard let first = keys.first, let last = keys.last else { return fallback }
      if t <= first.t { return first.v }
      for i in 1..<keys.count where t < keys[i].t {
        let p = keys[i - 1]
        let k = keys[i]
        let x = (t - p.t) / max(0.0001, k.t - p.t)
        return p.v + (k.v - p.v) * MotionArt.ease(k.ease, MotionArt.clamp(x))
      }
      return last.v
    }
  }
}

extension Optional where Wrapped == MotionAnim {
  func at(_ t: Double, _ fallback: Double = 0) -> Double {
    switch self {
    case .some(let a): return a.at(t, fallback)
    case .none: return fallback
    }
  }
}

struct MotionBox: Decodable {
  var x: MotionAnim
  var y: MotionAnim
  var w: MotionAnim
  var h: MotionAnim

  func at(_ t: Double) -> CGRect {
    CGRect(x: x.at(t), y: y.at(t), width: w.at(t), height: h.at(t))
  }
}

struct MotionSpan: Decodable {
  var text: String?
  var number: MotionAnim?
  var clock: Bool?
  var size: Double
  var weight: String
  var color: String
  var kern: Double?
  var digits: Bool?
}

struct MotionTag: Decodable {
  var text: String
  var size: Double
  var weight: String
  var color: String
  var kern: Double?
  var digits: Bool?
  var fill: String
  var padX: Double
  var padY: Double
  var radius: Double
  var gap: Double
}

struct MotionPillIcon: Decodable {
  var size: Double
  var radius: Double
  var gap: Double
}

struct MotionPill: Decodable {
  var fill: String
  var padLeft: Double
  var padRight: Double
  var padY: Double
  var radius: Double
  var height: Double?
  var icon: MotionPillIcon?
}

struct MotionDot: Decodable {
  var radius: Double
  var fill: String
  var ring: String
  var ringWidth: Double
}

struct MotionHighlight: Decodable {
  var index: Int
  var at: Double
  var radius: Double
  var fill: String
  var scale: MotionAnim
}

/// One layer. Which fields matter depends on `type`; types this build doesn't know are skipped.
struct MotionLayer: Decodable {
  var type: String
  var from: Double?
  var until: Double?
  var opacity: MotionAnim?
  // video
  var clip: Int?
  var box: MotionBox?
  var clipBox: MotionBox?
  var fit: String?
  var zoom: MotionAnim?
  var backdrop: Bool?
  var skeleton: Bool?
  // glass, rect, image, glow
  var radius: Double?
  var blur: Double?
  // rect, oval
  var fill: String?
  var stroke: String?
  var strokeWidth: Double?
  // check, line, glow; text wraps at `width`
  var color: String?
  var width: Double?
  // gradient
  var colors: [String]?
  var start: [Double]?
  var end: [Double]?
  // text, glow
  var x: MotionAnim?
  var y: MotionAnim?
  var anchor: [Double]?
  var spans: [MotionSpan]?
  var tags: [MotionTag]?
  var pill: MotionPill?
  var lineSpacing: Double?
  var lineHeight: Double?
  var fitWidth: Double?
  var minSize: Double?
  // image
  var source: String?
  // line
  var points: [[Double]]?
  var draw: MotionAnim?
  var dot: MotionDot?
  var highlight: MotionHighlight?
  // group
  var dx: MotionAnim?
  var dy: MotionAnim?
  var scale: MotionAnim?
  var pivot: [Double]?
  var layers: [MotionLayer]?

  func visible(at t: Double) -> Bool {
    if let from, t < from { return false }
    if let until, t >= until { return false }
    return true
  }

  func alpha(at t: Double) -> CGFloat { CGFloat(MotionArt.clamp(opacity.at(t, 1))) }
}

// MARK: - Drawing

/// Draws layers in design points (360 × 640, top-left origin) on a Core Graphics context.
/// Videos and glass are drawn by the compositor with Core Image, before everything here.
enum MotionArt {
  static let W: CGFloat = 360
  static let H: CGFloat = 640

  static func clamp(_ v: Double) -> Double { min(1, max(0, v)) }

  static func ease(_ name: String?, _ x: Double) -> Double {
    switch name {
    case "out": return 1 - pow(1 - x, 3)
    case "inOut": return x < 0.5 ? 4 * x * x * x : 1 - pow(-2 * x + 2, 3) / 2
    case "back":
      let c1 = 1.70158
      let c3 = c1 + 1
      return 1 + c3 * pow(x - 1, 3) + c1 * pow(x - 1, 2)
    default: return x
    }
  }

  static func clockText(_ t: Double) -> String {
    String(format: "0:%02d", Int(floor(max(0, t))) % 60)
  }

  /// "#RRGGBB" or "#RRGGBBAA".
  static func color(_ hex: String?) -> UIColor? {
    guard var s = hex, s.hasPrefix("#") else { return nil }
    s.removeFirst()
    guard s.count == 6 || s.count == 8, let n = UInt64(s, radix: 16) else { return nil }
    let r, g, b, a: CGFloat
    if s.count == 8 {
      r = CGFloat((n >> 24) & 0xFF) / 255
      g = CGFloat((n >> 16) & 0xFF) / 255
      b = CGFloat((n >> 8) & 0xFF) / 255
      a = CGFloat(n & 0xFF) / 255
    } else {
      r = CGFloat((n >> 16) & 0xFF) / 255
      g = CGFloat((n >> 8) & 0xFF) / 255
      b = CGFloat(n & 0xFF) / 255
      a = 1
    }
    return UIColor(red: r, green: g, blue: b, alpha: a)
  }

  static func weight(_ name: String) -> UIFont.Weight {
    switch name {
    case "medium": return .medium
    case "semibold": return .semibold
    case "bold": return .bold
    case "heavy": return .heavy
    default: return .regular
    }
  }

  static func font(_ size: CGFloat, _ weight: String, digits: Bool) -> UIFont {
    let w = self.weight(weight)
    return digits ? UIFont.monospacedDigitSystemFont(ofSize: size, weight: w) : UIFont.systemFont(ofSize: size, weight: w)
  }

  // Pictures named in a spec, read once.
  private static var images: [String: UIImage] = [:]
  private static let imageLock = NSLock()

  static func image(_ uri: String) -> UIImage? {
    imageLock.lock()
    defer { imageLock.unlock() }
    if let hit = images[uri] { return hit }
    guard let img = ShareRenderer.loadImage(uri) else { return nil }
    images[uri] = img
    return img
  }

  static func draw(_ layers: [MotionLayer], t: Double, icon: UIImage?, ctx: CGContext) {
    for layer in layers { draw(layer, t: t, icon: icon, ctx: ctx) }
  }

  static func draw(_ layer: MotionLayer, t: Double, icon: UIImage?, ctx: CGContext) {
    guard layer.visible(at: t) else { return }
    let alpha = layer.alpha(at: t)
    guard alpha > 0.001 else { return }
    switch layer.type {
    case "group":
      let k = CGFloat(layer.scale.at(t, 1))
      guard k > 0.001 else { return }
      let px = CGFloat(layer.pivot?.first ?? Double(W / 2))
      let py = CGFloat(layer.pivot?.dropFirst().first ?? Double(H / 2))
      ctx.saveGState()
      let fade = alpha < 0.999
      if fade {
        ctx.setAlpha(alpha)
        ctx.beginTransparencyLayer(auxiliaryInfo: nil)
      }
      ctx.translateBy(x: CGFloat(layer.dx.at(t)), y: CGFloat(layer.dy.at(t)))
      ctx.translateBy(x: px, y: py)
      ctx.scaleBy(x: k, y: k)
      ctx.translateBy(x: -px, y: -py)
      draw(layer.layers ?? [], t: t, icon: icon, ctx: ctx)
      if fade { ctx.endTransparencyLayer() }
      ctx.restoreGState()
    case "rect", "oval":
      guard let b = layer.box?.at(t), b.width > 0, b.height > 0 else { return }
      let radius = layer.type == "oval" ? min(b.width, b.height) / 2 : min(CGFloat(layer.radius ?? 0), min(b.width, b.height) / 2)
      ctx.saveGState()
      ctx.setAlpha(alpha)
      if let fill = color(layer.fill) {
        fill.setFill()
        UIBezierPath(roundedRect: b, cornerRadius: radius).fill()
      }
      if let stroke = color(layer.stroke) {
        let w = CGFloat(layer.strokeWidth ?? 1)
        let p = UIBezierPath(roundedRect: b.insetBy(dx: w / 2, dy: w / 2), cornerRadius: max(0, radius - w / 2))
        p.lineWidth = w
        stroke.setStroke()
        p.stroke()
      }
      ctx.restoreGState()
    case "check":
      guard let b = layer.box?.at(t), b.width > 0 else { return }
      let u = b.width / 42
      let tick = UIBezierPath()
      tick.move(to: CGPoint(x: b.midX - 9 * u, y: b.midY + 1 * u))
      tick.addLine(to: CGPoint(x: b.midX - 2.5 * u, y: b.midY + 7 * u))
      tick.addLine(to: CGPoint(x: b.midX + 10 * u, y: b.midY - 7 * u))
      tick.lineWidth = CGFloat(layer.width ?? 3)
      tick.lineCapStyle = .round
      tick.lineJoinStyle = .round
      ctx.saveGState()
      ctx.setAlpha(alpha)
      (color(layer.color) ?? .white).setStroke()
      tick.stroke()
      ctx.restoreGState()
    case "gradient":
      guard let b = layer.box?.at(t), b.width > 0, b.height > 0 else { return }
      let cols = (layer.colors ?? []).compactMap { color($0)?.cgColor }
      guard cols.count >= 2 else { return }
      let n = CGFloat(cols.count - 1)
      let locations = (0..<cols.count).map { CGFloat($0) / n }
      guard
        let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: cols as CFArray, locations: locations)
      else { return }
      let s = layer.start ?? [0, 0]
      let e = layer.end ?? [0, 1]
      let p0 = CGPoint(x: b.minX + b.width * CGFloat(s.first ?? 0), y: b.minY + b.height * CGFloat(s.last ?? 0))
      let p1 = CGPoint(x: b.minX + b.width * CGFloat(e.first ?? 0), y: b.minY + b.height * CGFloat(e.last ?? 1))
      ctx.saveGState()
      ctx.setAlpha(alpha)
      ctx.clip(to: b)
      ctx.drawLinearGradient(g, start: p0, end: p1, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
      ctx.restoreGState()
    case "glow":
      guard let c = color(layer.color), let r = layer.radius, r > 0 else { return }
      let center = CGPoint(x: layer.x.at(t), y: layer.y.at(t))
      guard
        let g = CGGradient(
          colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [c.cgColor, c.withAlphaComponent(0).cgColor] as CFArray,
          locations: [0, 1])
      else { return }
      ctx.saveGState()
      ctx.setAlpha(alpha)
      ctx.drawRadialGradient(g, startCenter: center, startRadius: 0, endCenter: center, endRadius: CGFloat(r), options: [])
      ctx.restoreGState()
    case "image":
      guard let b = layer.box?.at(t), b.width > 0, b.height > 0 else { return }
      let picture = layer.source == "icon" ? icon : layer.source.flatMap(image)
      let radius = min(CGFloat(layer.radius ?? 0), min(b.width, b.height) / 2)
      ctx.saveGState()
      ctx.setAlpha(alpha)
      if let picture {
        UIBezierPath(roundedRect: b, cornerRadius: radius).addClip()
        picture.draw(in: b)
      } else if layer.source == "icon" {
        UIColor(red: 0.882, green: 0, blue: 0.176, alpha: 1).setFill()
        UIBezierPath(roundedRect: b, cornerRadius: radius).fill()
      }
      ctx.restoreGState()
    case "line":
      drawLine(layer, t: t, alpha: alpha, ctx: ctx)
    case "text":
      drawText(layer, t: t, alpha: alpha, icon: icon, ctx: ctx)
    default:
      // video and glass are drawn by the compositor; anything newer is skipped.
      return
    }
  }

  // MARK: Line

  static func drawLine(_ layer: MotionLayer, t: Double, alpha: CGFloat, ctx: CGContext) {
    let pts = (layer.points ?? []).compactMap { p -> CGPoint? in
      p.count >= 2 ? CGPoint(x: p[0], y: p[1]) : nil
    }
    guard !pts.isEmpty else { return }
    let draw = clamp(layer.draw.at(t))
    let along = pts.count > 1 ? CGFloat(draw) * CGFloat(pts.count - 1) : 0
    ctx.saveGState()
    ctx.setAlpha(alpha)
    if pts.count > 1, along > 0 {
      let path = UIBezierPath()
      path.move(to: pts[0])
      for i in 1..<pts.count {
        let f = min(1, along - CGFloat(i - 1))
        guard f > 0 else { break }
        let a = pts[i - 1]
        let b = pts[i]
        path.addLine(to: CGPoint(x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f))
        if f < 1 { break }
      }
      path.lineWidth = CGFloat(layer.width ?? 3)
      path.lineCapStyle = .round
      path.lineJoinStyle = .round
      (color(layer.color) ?? .white).setStroke()
      path.stroke()
    }
    let h = layer.highlight
    for (i, p) in pts.enumerated() {
      let reached = pts.count > 1 ? CGFloat(i) <= along + 0.001 : draw > 0
      guard reached else { continue }
      let radius: CGFloat
      let fill: UIColor?
      if let h, h.index == i, t >= h.at {
        radius = CGFloat(h.radius * max(0.4, h.scale.at(t, 1)))
        fill = color(h.fill)
      } else if let dot = layer.dot {
        radius = CGFloat(dot.radius)
        fill = color(dot.fill)
      } else {
        continue
      }
      let d = CGRect(x: p.x - radius, y: p.y - radius, width: radius * 2, height: radius * 2)
      (fill ?? .white).setFill()
      UIBezierPath(ovalIn: d).fill()
      if let dot = layer.dot, let ring = color(dot.ring) {
        ring.setStroke()
        let r = UIBezierPath(ovalIn: d)
        r.lineWidth = CGFloat(dot.ringWidth)
        r.stroke()
      }
    }
    ctx.restoreGState()
  }

  // MARK: Text

  private static func attributed(
    _ text: String, size: CGFloat, weight: String, color hex: String, kern: Double?, digits: Bool?,
    lineHeight: CGFloat? = nil
  ) -> NSAttributedString {
    let f = font(size, weight, digits: digits ?? false)
    var attrs: [NSAttributedString.Key: Any] = [
      .font: f, .foregroundColor: color(hex) ?? UIColor.white, .kern: CGFloat(kern ?? 0),
    ]
    if let lineHeight {
      let style = NSMutableParagraphStyle()
      style.minimumLineHeight = lineHeight
      style.maximumLineHeight = lineHeight
      attrs[.paragraphStyle] = style
      // Centres the glyphs in the line, as the preview does.
      attrs[.baselineOffset] = (lineHeight - f.lineHeight) / 2
    }
    return NSAttributedString(string: text, attributes: attrs)
  }

  private static func spanText(_ s: MotionSpan, t: Double) -> String {
    if s.clock == true { return clockText(t) }
    if let n = s.number { return String(Int(n.at(t).rounded())) }
    return s.text ?? ""
  }

  private static func body(_ layer: MotionLayer, spans: [MotionSpan], t: Double, k: CGFloat) -> NSAttributedString {
    let biggest = CGFloat(spans.map(\.size).max() ?? 14) * k
    let base = layer.lineHeight.map { biggest * CGFloat($0) } ?? (biggest * 1.22).rounded()
    let lh = base + CGFloat(layer.lineSpacing ?? 0)
    let m = NSMutableAttributedString()
    for s in spans {
      m.append(
        attributed(
          spanText(s, t: t), size: CGFloat(s.size) * k, weight: s.weight, color: s.color,
          kern: s.kern.map { $0 * Double(k) }, digits: s.digits, lineHeight: lh))
    }
    return m
  }

  private static func measure(_ s: NSAttributedString, width: CGFloat?) -> CGSize {
    let r = s.boundingRect(
      with: CGSize(width: width ?? 100_000, height: 100_000), options: [.usesLineFragmentOrigin, .usesFontLeading],
      context: nil)
    return CGSize(width: ceil(r.width), height: ceil(r.height))
  }

  static func drawText(_ layer: MotionLayer, t: Double, alpha: CGFloat, icon: UIImage?, ctx: CGContext) {
    guard let spans = layer.spans, !spans.isEmpty else { return }
    var k: CGFloat = 1
    var text = body(layer, spans: spans, t: t, k: 1)
    if let fit = layer.fitWidth {
      // Shrinks every span together until the widest line fits.
      let natural = measure(text, width: nil).width
      if natural > CGFloat(fit) {
        let biggest = CGFloat(spans.map(\.size).max() ?? 14)
        let floorK = layer.minSize.map { CGFloat($0) / biggest } ?? 0
        k = max(floorK, CGFloat(fit) / natural)
        text = body(layer, spans: spans, t: t, k: k)
      }
    }
    let wrap = layer.width.map { CGFloat($0) } ?? layer.fitWidth.map { CGFloat($0) }
    let measured = measure(text, width: wrap)
    let textSize = CGSize(width: wrap ?? measured.width, height: measured.height)

    // The text, on its pill if it has one.
    var bodySize = textSize
    var iconSize: CGFloat = 0
    var iconGap: CGFloat = 0
    if let p = layer.pill {
      if let i = p.icon {
        iconSize = CGFloat(i.size)
        iconGap = CGFloat(i.gap)
      }
      let inner = (iconSize > 0 ? iconSize + iconGap : 0) + textSize.width
      bodySize = CGSize(
        width: CGFloat(p.padLeft) + inner + CGFloat(p.padRight),
        height: p.height.map { CGFloat($0) } ?? max(textSize.height, iconSize) + CGFloat(p.padY) * 2)
    }

    // Tags after it, like "Best".
    let tags = (layer.tags ?? []).map { tag -> (NSAttributedString, CGSize, MotionTag) in
      let s = attributed(
        tag.text, size: CGFloat(tag.size), weight: tag.weight, color: tag.color, kern: tag.kern, digits: tag.digits,
        lineHeight: (CGFloat(tag.size) * 1.22).rounded())
      let m = measure(s, width: nil)
      return (s, CGSize(width: m.width + CGFloat(tag.padX) * 2, height: m.height + CGFloat(tag.padY) * 2), tag)
    }
    let rowW = bodySize.width + tags.reduce(CGFloat(0)) { $0 + CGFloat($1.2.gap) + $1.1.width }
    let rowH = max(bodySize.height, tags.map { $0.1.height }.max() ?? 0)

    let ax = CGFloat(layer.anchor?.first ?? 0)
    let ay = CGFloat(layer.anchor?.dropFirst().first ?? 0)
    let origin = CGPoint(x: CGFloat(layer.x.at(t)) - ax * rowW, y: CGFloat(layer.y.at(t)) - ay * rowH)

    ctx.saveGState()
    ctx.setAlpha(alpha)
    let bodyRect = CGRect(x: origin.x, y: origin.y + (rowH - bodySize.height) / 2, width: bodySize.width, height: bodySize.height)
    var textRect = CGRect(origin: bodyRect.origin, size: textSize)
    if let p = layer.pill {
      (color(p.fill) ?? .clear).setFill()
      UIBezierPath(roundedRect: bodyRect, cornerRadius: min(CGFloat(p.radius), bodyRect.height / 2)).fill()
      var x = bodyRect.minX + CGFloat(p.padLeft)
      if let i = p.icon {
        let r = CGRect(x: x, y: bodyRect.midY - iconSize / 2, width: iconSize, height: iconSize)
        ctx.saveGState()
        UIBezierPath(roundedRect: r, cornerRadius: CGFloat(i.radius)).addClip()
        if let icon {
          icon.draw(in: r)
        } else {
          UIColor(red: 0.882, green: 0, blue: 0.176, alpha: 1).setFill()
          UIRectFill(r)
        }
        ctx.restoreGState()
        x += iconSize + iconGap
      }
      textRect = CGRect(x: x, y: bodyRect.midY - textSize.height / 2, width: textSize.width, height: textSize.height)
    }
    text.draw(with: textRect, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
    var x = bodyRect.maxX
    for (s, size, tag) in tags {
      x += CGFloat(tag.gap)
      let r = CGRect(x: x, y: origin.y + (rowH - size.height) / 2, width: size.width, height: size.height)
      (color(tag.fill) ?? .clear).setFill()
      UIBezierPath(roundedRect: r, cornerRadius: min(CGFloat(tag.radius), r.height / 2)).fill()
      s.draw(
        with: r.insetBy(dx: CGFloat(tag.padX), dy: CGFloat(tag.padY)), options: [.usesLineFragmentOrigin, .usesFontLeading],
        context: nil)
      x += size.width
    }
    ctx.restoreGState()
  }
}
