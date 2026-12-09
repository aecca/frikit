import AVFoundation
import CoreGraphics
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let work = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
let srgb = CGColorSpace(name: CGColorSpace.sRGB)!

struct Texts: Decodable {
  struct Receipt: Decodable {
    let header: [String]
    let number: String
    let fields: [[String]]
    let items: [[String]]
    let total: [String]
    let words: String
    let payment: String
    let signature: String
    let stamp: String
  }
  struct Scan: Decodable {
    let title: String
    let paragraphs: [String]
    let signatures: [String]
  }
  struct Card: Decodable {
    let brand: String
    let title: String
    let network: String
    let hint: String
    let size: Int
    let cells: String
  }
  let receipt: Receipt
  let scan: Scan
  let card: Card
}

let texts = try JSONDecoder().decode(Texts.self, from: Data(contentsOf: work.appendingPathComponent("textos.json")))

struct Random {
  var state: UInt64

  mutating func next() -> UInt64 {
    state &+= 0x9E37_79B9_7F4A_7C15
    var value = state
    value = (value ^ (value >> 30)) &* 0xBF58_476D_1CE4_E5B9
    value = (value ^ (value >> 27)) &* 0x94D0_49BB_1331_11EB
    return value ^ (value >> 31)
  }

  mutating func unit() -> CGFloat {
    CGFloat(next() >> 11) / CGFloat(1 << 53)
  }

  mutating func between(_ low: CGFloat, _ high: CGFloat) -> CGFloat {
    low + (high - low) * unit()
  }
}

func color(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
  CGColor(
    srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255,
    alpha: alpha)
}

func gradient(_ stops: [(CGFloat, UInt32, CGFloat)]) -> CGGradient {
  CGGradient(
    colorsSpace: srgb, colors: stops.map { color($0.1, $0.2) } as CFArray, locations: stops.map { $0.0 })!
}

func canvas(_ width: Int, _ height: Int, data: UnsafeMutableRawPointer? = nil, bytesPerRow: Int = 0) -> CGContext {
  let context = CGContext(
    data: data, width: width, height: height, bitsPerComponent: 8, bytesPerRow: bytesPerRow, space: srgb,
    bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  context.translateBy(x: 0, y: CGFloat(height))
  context.scaleBy(x: 1, y: -1)
  context.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
  context.interpolationQuality = .high
  return context
}

func grain(_ context: CGContext, _ amount: CGFloat, _ seed: UInt64) {
  guard let data = context.data else { return }
  let bytes = data.bindMemory(to: UInt8.self, capacity: context.bytesPerRow * context.height)
  var random = Random(state: seed)
  for y in 0..<context.height {
    let row = bytes + y * context.bytesPerRow
    for x in 0..<context.width {
      let shift = Int((random.unit() + random.unit() - 1) * amount)
      for channel in 0..<3 {
        let at = x * 4 + channel
        row[at] = UInt8(max(0, min(255, Int(row[at]) + shift)))
      }
    }
  }
}

func ridge(_ seed: UInt64, width: CGFloat, base: CGFloat, height: CGFloat, peaks: [(CGFloat, CGFloat)], roughness: CGFloat) -> [CGPoint] {
  var random = Random(state: seed)
  var points = peaks.map { CGPoint(x: $0.0 * width, y: base - $0.1 * height) }
  var amplitude = roughness * height
  for _ in 0..<6 {
    var next: [CGPoint] = []
    for index in 0..<(points.count - 1) {
      let start = points[index]
      let end = points[index + 1]
      next.append(start)
      next.append(CGPoint(x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 + random.between(-amplitude, amplitude)))
    }
    next.append(points[points.count - 1])
    points = next
    amplitude *= 0.55
  }
  return points
}

func mountainPath(_ points: [CGPoint], bottom: CGFloat) -> CGPath {
  let path = CGMutablePath()
  path.move(to: CGPoint(x: points[0].x, y: bottom))
  for point in points { path.addLine(to: point) }
  path.addLine(to: CGPoint(x: points[points.count - 1].x, y: bottom))
  path.closeSubpath()
  return path
}

func mirrored(_ path: CGPath, across line: CGFloat) -> CGPath {
  var flip = CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 0, ty: 2 * line)
  return path.copy(using: &flip)!
}

func mountains(_ context: CGContext, _ width: CGFloat, _ horizon: CGFloat, _ height: CGFloat) -> [(CGPath, CGColor, Bool)] {
  let far = ridge(
    11, width: width, base: horizon, height: height * 0.36,
    peaks: [(0, 0.38), (0.12, 0.62), (0.22, 0.46), (0.35, 0.96), (0.5, 0.52), (0.6, 0.68), (0.72, 0.5), (0.85, 1), (1, 0.48)],
    roughness: 0.05)
  let middle = ridge(
    23, width: width, base: horizon, height: height * 0.27,
    peaks: [(0, 0.3), (0.16, 0.56), (0.3, 0.34), (0.44, 0.64), (0.58, 0.3), (0.73, 0.5), (0.88, 0.3), (1, 0.42)],
    roughness: 0.06)
  let near = ridge(
    37, width: width, base: horizon, height: height * 0.11,
    peaks: [(0, 0.3), (0.2, 0.55), (0.4, 0.3), (0.62, 0.5), (0.8, 0.25), (1, 0.4)], roughness: 0.08)
  return [
    (mountainPath(far, bottom: horizon), color(0x7a5c9e), true),
    (mountainPath(middle, bottom: horizon), color(0x523d7c), true),
    (mountainPath(near, bottom: horizon), color(0x2f2752), false),
  ]
}

func landscape(_ context: CGContext, _ width: CGFloat, _ height: CGFloat, _ time: CGFloat) {
  let horizon = height * 0.62
  context.saveGState()
  context.clip(to: CGRect(x: 0, y: 0, width: width, height: horizon))
  context.drawLinearGradient(
    gradient([(0, 0x1C2257, 1), (0.34, 0x4A3A88, 1), (0.62, 0xB2568A, 1), (0.84, 0xEE8B5A, 1), (1, 0xFFD27A, 1)]),
    start: .zero, end: CGPoint(x: 0, y: horizon), options: [])
  var stars = Random(state: 5)
  for _ in 0..<70 {
    let x = stars.between(0, width)
    let y = stars.between(0, horizon * 0.35)
    let size = stars.between(0.6, 1.6) * width / 1600
    context.setFillColor(color(0xFFFFFF, stars.between(0.15, 0.55) * (1 - time * 0.4)))
    context.fillEllipse(in: CGRect(x: x, y: y, width: size * 2, height: size * 2))
  }
  let sun = CGPoint(x: width * 0.53, y: horizon - height * (0.26 - 0.1 * time))
  let radius = height * 0.07
  context.drawRadialGradient(
    gradient([(0, 0xFFF4C9, 0.95), (0.35, 0xFFC46B, 0.45), (1, 0xFF8A4F, 0)]),
    startCenter: sun, startRadius: 0, endCenter: sun, endRadius: radius * 5, options: [])
  context.setFillColor(color(0xFFF1C2))
  context.fillEllipse(in: CGRect(x: sun.x - radius, y: sun.y - radius, width: radius * 2, height: radius * 2))
  var clouds = Random(state: 9)
  for index in 0..<7 {
    let y = clouds.between(horizon * 0.25, horizon * 0.8)
    let length = clouds.between(0.12, 0.3) * width
    let x = (clouds.between(-0.2, 1) * width + time * width * 0.05 * CGFloat(index % 3 + 1)).truncatingRemainder(dividingBy: width * 1.3) - width * 0.15
    let thickness = clouds.between(0.008, 0.02) * height
    context.setFillColor(color(index % 2 == 0 ? 0xF7A38A : 0xE07A8F, clouds.between(0.25, 0.45)))
    context.fillEllipse(in: CGRect(x: x, y: y, width: length, height: thickness))
    context.fillEllipse(in: CGRect(x: x + length * 0.2, y: y - thickness * 0.6, width: length * 0.5, height: thickness * 1.4))
  }
  context.restoreGState()
  let layers = mountains(context, width, horizon, height)
  for (path, fill, snow) in layers {
    context.addPath(path)
    context.setFillColor(fill)
    context.fillPath()
    if snow {
      context.saveGState()
      context.addPath(path)
      context.clip()
      let line = path.boundingBox.minY + path.boundingBox.height * 0.16
      let cap = CGMutablePath()
      cap.move(to: CGPoint(x: 0, y: 0))
      var edge = Random(state: 41)
      for step in 0...60 {
        cap.addLine(to: CGPoint(x: CGFloat(step) / 60 * width, y: line + edge.between(-0.012, 0.012) * height))
      }
      cap.addLine(to: CGPoint(x: width, y: 0))
      cap.closeSubpath()
      context.addPath(cap)
      context.setFillColor(color(0xF6E9F0, 0.92))
      context.fillPath()
      context.restoreGState()
    }
  }
  let shore = height * 0.88
  context.saveGState()
  context.clip(to: CGRect(x: 0, y: horizon, width: width, height: height - horizon))
  context.drawLinearGradient(
    gradient([(0, 0xF2A46B, 1), (0.18, 0xB8648A, 1), (0.55, 0x4B3C7E, 1), (1, 0x1E1F48, 1)]),
    start: CGPoint(x: 0, y: horizon), end: CGPoint(x: 0, y: height), options: [])
  for (path, fill, _) in layers {
    context.addPath(mirrored(path, across: horizon))
    context.setFillColor(fill.copy(alpha: 0.42)!)
    context.fillPath()
  }
  var waves = Random(state: 77)
  for _ in 0..<340 {
    let y = waves.between(horizon + 2, shore)
    let depth = (y - horizon) / (shore - horizon)
    let length = waves.between(0.01, 0.05) * width * (0.4 + depth)
    let x = (waves.between(0, width) + sin(time * 6.28 + y * 0.05) * 12 * (0.3 + depth))
    context.setStrokeColor(color(0xFFE3B0, waves.between(0.06, 0.22) * (1 - depth * 0.6)))
    context.setLineWidth(max(1, height * 0.0016 * (0.5 + depth)))
    context.move(to: CGPoint(x: x, y: y))
    context.addLine(to: CGPoint(x: x + length, y: y))
    context.strokePath()
  }
  var glitter = Random(state: 91)
  for _ in 0..<90 {
    let y = glitter.between(horizon + 3, shore)
    let spread = (y - horizon) / (shore - horizon) * width * 0.06 + width * 0.01
    let x = sun.x + glitter.between(-spread, spread) + sin(time * 9 + y) * 4
    let length = glitter.between(0.01, 0.035) * width
    context.setStrokeColor(color(0xFFE7A6, glitter.between(0.25, 0.7)))
    context.setLineWidth(max(1, height * 0.002))
    context.move(to: CGPoint(x: x - length / 2, y: y))
    context.addLine(to: CGPoint(x: x + length / 2, y: y))
    context.strokePath()
  }
  let boatX = width * (0.24 + time * 0.05)
  let boatY = horizon + (shore - horizon) * 0.45
  let span = width * 0.04
  let hull = CGMutablePath()
  hull.move(to: CGPoint(x: boatX - span, y: boatY - span * 0.32))
  hull.addQuadCurve(to: CGPoint(x: boatX + span, y: boatY - span * 0.32), control: CGPoint(x: boatX, y: boatY + span * 0.5))
  hull.addQuadCurve(to: CGPoint(x: boatX - span, y: boatY - span * 0.32), control: CGPoint(x: boatX, y: boatY + span * 0.12))
  context.addPath(hull)
  context.setFillColor(color(0x1B1734))
  context.fillPath()
  let sail = CGMutablePath()
  sail.move(to: CGPoint(x: boatX - span * 0.05, y: boatY - span * 1.55))
  sail.addLine(to: CGPoint(x: boatX - span * 0.05, y: boatY - span * 0.08))
  sail.addLine(to: CGPoint(x: boatX - span * 0.75, y: boatY - span * 0.18))
  sail.closeSubpath()
  context.addPath(sail)
  context.setFillColor(color(0x2B2347))
  context.fillPath()
  context.setStrokeColor(color(0x1B1734))
  context.setLineWidth(max(1, span * 0.05))
  context.move(to: CGPoint(x: boatX, y: boatY - span * 1.6))
  context.addLine(to: CGPoint(x: boatX, y: boatY))
  context.strokePath()
  context.restoreGState()
  let ground = CGMutablePath()
  ground.move(to: CGPoint(x: 0, y: height))
  var bank = Random(state: 101)
  for step in 0...40 {
    let x = CGFloat(step) / 40 * width
    ground.addLine(to: CGPoint(x: x, y: shore + sin(CGFloat(step) * 0.5) * height * 0.012 + bank.between(-0.006, 0.006) * height))
  }
  ground.addLine(to: CGPoint(x: width, y: height))
  ground.closeSubpath()
  context.addPath(ground)
  context.setFillColor(color(0x17132B))
  context.fillPath()
  var reeds = Random(state: 131)
  context.setStrokeColor(color(0x17132B))
  for _ in 0..<160 {
    let x = reeds.between(0, width)
    let top = shore - reeds.between(0.01, 0.07) * height
    context.setLineWidth(max(1, reeds.between(0.0012, 0.0026) * width))
    context.move(to: CGPoint(x: x, y: shore + height * 0.02))
    context.addQuadCurve(
      to: CGPoint(x: x + reeds.between(-0.01, 0.01) * width + sin(time * 4 + x) * 2, y: top),
      control: CGPoint(x: x, y: (top + shore) / 2))
    context.strokePath()
  }
  context.setStrokeColor(color(0x2A1F45, 0.85))
  context.setLineCap(.round)
  for index in 0..<4 {
    let x = width * (0.3 + CGFloat(index) * 0.045 + time * 0.12)
    let y = horizon * (0.42 + CGFloat(index % 2) * 0.05) - time * height * 0.03
    let span = width * (0.012 - CGFloat(index) * 0.0015)
    let flap = sin(time * 30 + CGFloat(index)) * span * 0.25
    context.setLineWidth(max(1.2, width * 0.0018))
    context.move(to: CGPoint(x: x - span, y: y - span * 0.35 + flap))
    context.addQuadCurve(to: CGPoint(x: x, y: y), control: CGPoint(x: x - span * 0.5, y: y - span * 0.45 + flap))
    context.addQuadCurve(to: CGPoint(x: x + span, y: y - span * 0.35 + flap), control: CGPoint(x: x + span * 0.5, y: y - span * 0.45 + flap))
    context.strokePath()
  }
}

func city(_ context: CGContext, _ width: CGFloat, _ height: CGFloat, _ time: CGFloat) {
  let horizon = height * 0.74
  context.drawLinearGradient(
    gradient([(0, 0x0B1230, 1), (0.45, 0x262A63, 1), (0.78, 0x7C3E78, 1), (1, 0xE27B5B, 1)]),
    start: .zero, end: CGPoint(x: 0, y: horizon), options: [.drawsAfterEndLocation])
  var stars = Random(state: 17)
  for index in 0..<120 {
    let x = stars.between(0, width)
    let y = stars.between(0, horizon * 0.55)
    let size = stars.between(0.5, 1.5) * width / 1200
    let twinkle = 0.5 + 0.5 * sin(time * 12 + CGFloat(index))
    context.setFillColor(color(0xFFFFFF, stars.between(0.2, 0.7) * (0.6 + 0.4 * twinkle) * min(1, 0.4 + time)))
    context.fillEllipse(in: CGRect(x: x, y: y, width: size * 2, height: size * 2))
  }
  let moon = CGPoint(x: width * 0.8, y: height * (0.2 - time * 0.04))
  let radius = height * 0.055
  context.drawRadialGradient(
    gradient([(0, 0xFFF6DA, 0.35), (1, 0xFFF6DA, 0)]), startCenter: moon, startRadius: radius, endCenter: moon,
    endRadius: radius * 3.2, options: [.drawsBeforeStartLocation])
  context.saveGState()
  context.addEllipse(in: CGRect(x: moon.x - radius, y: moon.y - radius, width: radius * 2, height: radius * 2))
  context.clip()
  context.setFillColor(color(0x2B315C, 0.92))
  context.fill(CGRect(x: moon.x - radius, y: moon.y - radius, width: radius * 2, height: radius * 2))
  context.addRect(CGRect(x: 0, y: 0, width: width, height: height))
  context.addEllipse(in: CGRect(x: moon.x - radius * 0.55, y: moon.y - radius * 1.25, width: radius * 2, height: radius * 2))
  context.setFillColor(color(0xFFF2CC))
  context.fillPath(using: .evenOdd)
  context.restoreGState()
  for (layer, (seed, fill, lit, minimum, maximum)) in [
    (61 as UInt64, 0x2A2B5C as UInt32, 0.25 as CGFloat, 0.18 as CGFloat, 0.42 as CGFloat),
    (73, 0x16172F, 0.55, 0.1, 0.34),
  ].enumerated() {
    var random = Random(state: seed)
    var x: CGFloat = -random.between(0, 0.03) * width
    while x < width {
      let wide = random.between(0.045, 0.1) * width
      let tall = random.between(minimum, maximum) * height
      let top = horizon - tall
      context.setFillColor(color(fill))
      context.fill(CGRect(x: x, y: top, width: wide, height: tall))
      if random.unit() < 0.3 {
        context.fill(CGRect(x: x + wide * 0.4, y: top - height * 0.03, width: wide * 0.08, height: height * 0.03))
      }
      let window = width * (layer == 0 ? 0.006 : 0.008)
      let gap = window * 1.9
      var row = top + gap
      while row < horizon - gap {
        var column = x + gap * 0.7
        while column < x + wide - window - gap * 0.3 {
          let on = random.unit() < lit * (0.45 + time * 0.9)
          let warm = random.unit() < 0.8
          context.setFillColor(on ? color(warm ? 0xFFD47E : 0xBFE3FF, layer == 0 ? 0.55 : 0.95) : color(0x0E0F22, 0.5))
          context.fill(CGRect(x: column, y: row, width: window, height: window * 1.3))
          column += gap
        }
        row += gap * 1.25
      }
      x += wide + random.between(0, 0.012) * width
    }
  }
  context.drawLinearGradient(
    gradient([(0, 0x3A2858, 1), (0.5, 0x1A1836, 1), (1, 0x0B0B1C, 1)]), start: CGPoint(x: 0, y: horizon),
    end: CGPoint(x: 0, y: height), options: [])
  var reflections = Random(state: 151)
  for _ in 0..<260 {
    let x = reflections.between(0, width)
    let y = reflections.between(horizon + 2, height)
    let length = reflections.between(0.006, 0.03) * width
    let shimmer = sin(time * 8 + y * 0.08 + x * 0.01) * 5
    context.setStrokeColor(color(reflections.unit() < 0.8 ? 0xFFC970 : 0x9FD0FF, reflections.between(0.12, 0.45) * (0.5 + time * 0.5)))
    context.setLineWidth(max(1, height * 0.002))
    context.move(to: CGPoint(x: x + shimmer, y: y))
    context.addLine(to: CGPoint(x: x + shimmer + length, y: y))
    context.strokePath()
  }
  context.setFillColor(color(0x0F0E21))
  context.fill(CGRect(x: 0, y: horizon - height * 0.004, width: width, height: height * 0.01))
}

func image(_ context: CGContext) -> CGImage {
  context.makeImage()!
}

func render(_ width: Int, _ height: Int, grainAmount: CGFloat, seed: UInt64, _ draw: (CGContext, CGFloat, CGFloat) -> Void) -> CGImage {
  let context = canvas(width, height)
  draw(context, CGFloat(width), CGFloat(height))
  grain(context, grainAmount, seed)
  return image(context)
}

func save(_ picture: CGImage, _ name: String, _ type: UTType, _ properties: [CFString: Any], into folder: URL = output) {
  let url = folder.appendingPathComponent(name)
  let destination = CGImageDestinationCreateWithURL(url as CFURL, type.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(destination, picture, properties as CFDictionary)
  guard CGImageDestinationFinalize(destination) else { fatalError("No se pudo guardar \(name)") }
}

func gray(_ picture: CGImage) -> CGImage {
  let context = CGContext(
    data: nil, width: picture.width, height: picture.height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
  context.draw(picture, in: CGRect(x: 0, y: 0, width: picture.width, height: picture.height))
  return context.makeImage()!
}

func font(_ name: String, _ size: CGFloat) -> CTFont {
  CTFontCreateWithName(name as CFString, size, nil)
}

func line(_ text: String, _ face: CTFont, _ ink: CGColor) -> CTLine {
  let attributes: [NSAttributedString.Key: Any] = [
    NSAttributedString.Key(kCTFontAttributeName as String): face,
    NSAttributedString.Key(kCTForegroundColorAttributeName as String): ink,
  ]
  return CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes))
}

func width(of text: CTLine) -> CGFloat {
  CGFloat(CTLineGetTypographicBounds(text, nil, nil, nil))
}

func write(_ context: CGContext, _ text: String, _ face: CTFont, _ ink: CGColor, x: CGFloat, y: CGFloat, align: CGFloat = 0) {
  let shaped = line(text, face, ink)
  context.textPosition = CGPoint(x: x - width(of: shaped) * align, y: y)
  CTLineDraw(shaped, context)
}

func paragraphs(_ context: CGContext, _ blocks: [(String, CTFont)], frame: CGRect, ink: CGColor, spacing: CGFloat) {
  let text = NSMutableAttributedString()
  for (index, (body, face)) in blocks.enumerated() {
    var alignment = index == 0 ? CTTextAlignment.center : CTTextAlignment.justified
    var after = spacing
    var leading = spacing * 0.35
    let style = withUnsafePointer(to: &alignment) { aligned in
      withUnsafePointer(to: &after) { spaced in
        withUnsafePointer(to: &leading) { led in
          let settings = [
            CTParagraphStyleSetting(spec: .alignment, valueSize: MemoryLayout<CTTextAlignment>.size, value: UnsafeRawPointer(aligned)),
            CTParagraphStyleSetting(spec: .paragraphSpacing, valueSize: MemoryLayout<CGFloat>.size, value: UnsafeRawPointer(spaced)),
            CTParagraphStyleSetting(spec: .lineSpacingAdjustment, valueSize: MemoryLayout<CGFloat>.size, value: UnsafeRawPointer(led)),
          ]
          return CTParagraphStyleCreate(settings, settings.count)
        }
      }
    }
    text.append(
      NSAttributedString(
        string: body + (index == blocks.count - 1 ? "" : "\n"),
        attributes: [
          NSAttributedString.Key(kCTFontAttributeName as String): face,
          NSAttributedString.Key(kCTForegroundColorAttributeName as String): ink,
          NSAttributedString.Key(kCTParagraphStyleAttributeName as String): style,
        ]))
  }
  let setter = CTFramesetterCreateWithAttributedString(text)
  context.saveGState()
  context.translateBy(x: 0, y: frame.maxY + frame.minY)
  context.scaleBy(x: 1, y: -1)
  context.textMatrix = .identity
  let laid = CTFramesetterCreateFrame(setter, CFRange(location: 0, length: 0), CGPath(rect: frame, transform: nil), nil)
  CTFrameDraw(laid, context)
  context.restoreGState()
  context.textMatrix = CGAffineTransform(scaleX: 1, y: -1)
}

func scribble(
  _ context: CGContext, center: CGFloat, baseline: CGFloat, span: CGFloat, loops: Int, seed: UInt64, ink: CGColor, weight: CGFloat
) {
  var random = Random(state: seed)
  let tilt = random.between(-0.12, -0.04)
  let height = span * random.between(0.26, 0.32)
  let reach = span / CGFloat(loops) * 0.24
  let heights = (0..<loops).map { _ in random.between(0.5, 1) }
  let start = center - span / 2
  let path = CGMutablePath()
  path.move(to: CGPoint(x: start - span * 0.05, y: baseline - height * 0.05))
  let steps = 60 * loops
  for step in 0...steps {
    let t = CGFloat(step) / CGFloat(steps)
    let angle = t * CGFloat(loops) * 2 * .pi
    let rise = height * heights[min(loops - 1, Int(t * CGFloat(loops)))] * (1 - cos(angle)) * 0.5
    let x = start + span * t - reach * sin(angle) + rise * 0.35
    let y = baseline - height * 0.15 - rise + tilt * span * (t - 0.5)
    path.addLine(to: CGPoint(x: x, y: y))
  }
  let end = path.currentPoint
  path.addQuadCurve(
    to: CGPoint(x: start - span * 0.02, y: baseline + height * 0.08), control: CGPoint(x: end.x + span * 0.12, y: baseline + height * 0.4))
  context.saveGState()
  context.addPath(path)
  context.setStrokeColor(ink)
  context.setLineWidth(weight)
  context.setLineCap(.round)
  context.setLineJoin(.round)
  context.strokePath()
  context.restoreGState()
}

func receipt() -> CGImage {
  let width = 1080
  let height = 1400
  let context = canvas(width, height)
  context.drawLinearGradient(
    gradient([(0, 0xCFC5B8, 1), (1, 0xB3A795, 1)]), start: .zero, end: CGPoint(x: CGFloat(width), y: CGFloat(height)), options: [])
  let paper = CGRect(x: 150, y: 150, width: 780, height: 1080)
  context.saveGState()
  context.translateBy(x: paper.midX, y: paper.midY)
  context.rotate(by: -1.4 * .pi / 180)
  context.translateBy(x: -paper.midX, y: -paper.midY)
  context.setShadow(offset: CGSize(width: 6, height: 14), blur: 28, color: color(0x3B2F22, 0.35))
  context.setFillColor(color(0xFBF9F3))
  context.fill(paper)
  context.setShadow(offset: .zero, blur: 0, color: nil)
  let ink = color(0x22201C)
  let soft = color(0x5B564E)
  let left = paper.minX + 64
  let right = paper.maxX - 64
  var y = paper.minY + 96
  for (index, text) in texts.receipt.header.enumerated() {
    write(context, text, font(index == 0 ? "Helvetica-Bold" : "Helvetica", index == 0 ? 38 : 24), index == 2 ? soft : ink, x: paper.midX, y: y, align: 0.5)
    y += index == 0 ? 44 : 34
  }
  y += 26
  let box = CGRect(x: right - 330, y: y - 40, width: 330, height: 58)
  context.setStrokeColor(ink)
  context.setLineWidth(2.5)
  context.stroke(box)
  write(context, texts.receipt.number, font("Helvetica-Bold", 26), ink, x: box.midX, y: box.midY + 9, align: 0.5)
  y += 80
  for field in texts.receipt.fields {
    write(context, field[0], font("Helvetica-Bold", 26), ink, x: left, y: y)
    write(context, field[1], font("Helvetica", 26), ink, x: left + 230, y: y)
    y += 44
  }
  y += 22
  context.setLineWidth(2)
  context.move(to: CGPoint(x: left, y: y))
  context.addLine(to: CGPoint(x: right, y: y))
  context.strokePath()
  y += 44
  for (index, item) in texts.receipt.items.enumerated() {
    let face = font(index == 0 ? "Helvetica-Bold" : "Helvetica", 25)
    write(context, item[0], face, ink, x: left, y: y)
    write(context, item[1], face, ink, x: right, y: y, align: 1)
    y += index == 0 ? 50 : 42
  }
  context.setLineDash(phase: 0, lengths: [6, 6])
  context.move(to: CGPoint(x: left, y: y - 16))
  context.addLine(to: CGPoint(x: right, y: y - 16))
  context.strokePath()
  context.setLineDash(phase: 0, lengths: [])
  y += 24
  write(context, texts.receipt.total[0], font("Helvetica-Bold", 30), ink, x: left, y: y)
  write(context, texts.receipt.total[1], font("Helvetica-Bold", 30), ink, x: right, y: y, align: 1)
  y += 58
  write(context, texts.receipt.words, font("Helvetica-Oblique", 24), soft, x: left, y: y)
  y += 40
  write(context, texts.receipt.payment, font("Helvetica", 24), soft, x: left, y: y)
  let signY = paper.maxY - 130
  let signCenter = left + 175
  scribble(context, center: signCenter, baseline: signY - 6, span: 250, loops: 5, seed: 7, ink: color(0x1E3A8A, 0.9), weight: 3)
  context.setStrokeColor(ink)
  context.setLineWidth(2)
  context.move(to: CGPoint(x: signCenter - 175, y: signY))
  context.addLine(to: CGPoint(x: signCenter + 175, y: signY))
  context.strokePath()
  write(context, texts.receipt.signature, font("Helvetica", 24), soft, x: signCenter, y: signY + 38, align: 0.5)
  context.saveGState()
  context.translateBy(x: right - 140, y: signY - 10)
  context.rotate(by: -9 * .pi / 180)
  let stamp = CGRect(x: -125, y: -45, width: 250, height: 90)
  context.setStrokeColor(color(0xC0262D, 0.78))
  context.setLineWidth(5)
  context.addPath(CGPath(roundedRect: stamp, cornerWidth: 14, cornerHeight: 14, transform: nil))
  context.strokePath()
  write(context, texts.receipt.stamp, font("Helvetica-Bold", 46), color(0xC0262D, 0.78), x: 0, y: 16, align: 0.5)
  context.restoreGState()
  context.restoreGState()
  grain(context, 3, 3)
  return image(context)
}

func scan() -> CGImage {
  let width = 1984
  let height = 2806
  let context = canvas(width, height)
  context.setFillColor(color(0xF3F2EE))
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  context.drawLinearGradient(
    gradient([(0, 0x000000, 0.10), (1, 0x000000, 0)]), start: .zero, end: CGPoint(x: 60, y: 0), options: [])
  context.saveGState()
  context.translateBy(x: CGFloat(width) / 2, y: CGFloat(height) / 2)
  context.rotate(by: 0.45 * .pi / 180)
  context.translateBy(x: -CGFloat(width) / 2, y: -CGFloat(height) / 2)
  let size: CGFloat = 37
  var blocks = [(texts.scan.title, font("TimesNewRomanPS-BoldMT", size * 1.2))]
  blocks += texts.scan.paragraphs.map { ($0, font("TimesNewRomanPSMT", size)) }
  paragraphs(context, blocks, frame: CGRect(x: 250, y: 260, width: CGFloat(width) - 500, height: CGFloat(height) - 760), ink: color(0x1A1A1A), spacing: size * 0.75)
  let baseline = CGFloat(height) - 330
  for (index, role) in texts.scan.signatures.enumerated() {
    let center = CGFloat(width) * (index == 0 ? 0.3 : 0.7)
    context.setStrokeColor(color(0x1A1A1A))
    context.setLineWidth(3)
    context.move(to: CGPoint(x: center - 260, y: baseline))
    context.addLine(to: CGPoint(x: center + 260, y: baseline))
    context.strokePath()
    write(context, role, font("TimesNewRomanPS-BoldMT", size), color(0x1A1A1A), x: center, y: baseline + 52, align: 0.5)
    scribble(
      context, center: center, baseline: baseline - 10, span: index == 0 ? 360 : 320, loops: index == 0 ? 6 : 4, seed: UInt64(17 + index),
      ink: color(0x23314F, 0.9), weight: 4.5)
  }
  context.restoreGState()
  grain(context, 3, 13)
  return gray(image(context))
}

final class Counter {
  var value = 0
}

func card() -> CGImage {
  let width = 720
  let height = 960
  let context = canvas(width, height)
  context.setFillColor(color(0xF6E7D4))
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  let panel = CGRect(x: 56, y: 56, width: CGFloat(width) - 112, height: CGFloat(height) - 112)
  context.setFillColor(color(0xFFFFFF))
  context.addPath(CGPath(roundedRect: panel, cornerWidth: 36, cornerHeight: 36, transform: nil))
  context.fillPath()
  let middle = CGFloat(width) / 2
  write(context, texts.card.brand, font("Helvetica-Bold", 26), color(0xC8743A), x: middle, y: 150, align: 0.5)
  write(context, texts.card.title, font("Helvetica-Bold", 44), color(0x3B2418), x: middle, y: 214, align: 0.5)
  let count = texts.card.size
  let module = CGFloat(Int(420 / CGFloat(count)))
  let side = module * CGFloat(count)
  let origin = CGPoint(x: (CGFloat(width) - side) / 2, y: 270)
  context.setFillColor(color(0x1F1B18))
  for (index, cell) in texts.card.cells.enumerated() where cell == "1" {
    context.fill(CGRect(x: origin.x + CGFloat(index % count) * module, y: origin.y + CGFloat(index / count) * module, width: module, height: module))
  }
  write(context, texts.card.network, font("Helvetica-Bold", 28), color(0x1F1B18), x: middle, y: origin.y + side + 78, align: 0.5)
  write(context, texts.card.hint, font("Helvetica", 22), color(0x6B625B), x: middle, y: origin.y + side + 122, align: 0.5)
  return image(context)
}

func video(_ name: String, seconds: Double, bitrate: Int, audio: String, draw: @escaping (CGContext, CGFloat, CGFloat, CGFloat) -> Void) {
  let url = work.appendingPathComponent(name)
  try? FileManager.default.removeItem(at: url)
  let width = 640
  let height = 360
  let rate: Int32 = 24
  let frames = Int(seconds * Double(rate))
  let writer = try! AVAssetWriter(outputURL: url, fileType: .mp4)
  writer.shouldOptimizeForNetworkUse = true
  let visual = AVAssetWriterInput(
    mediaType: .video,
    outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: width,
      AVVideoHeightKey: height,
      AVVideoColorPropertiesKey: [
        AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
        AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
        AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
      ],
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bitrate,
        AVVideoExpectedSourceFrameRateKey: Int(rate),
        AVVideoMaxKeyFrameIntervalKey: Int(rate) * 2,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
      ],
    ])
  visual.expectsMediaDataInRealTime = false
  let adaptor = AVAssetWriterInputPixelBufferAdaptor(
    assetWriterInput: visual,
    sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: width,
      kCVPixelBufferHeightKey as String: height,
    ])
  writer.add(visual)
  let asset = AVURLAsset(url: work.appendingPathComponent(audio))
  let track = asset.tracks(withMediaType: .audio)[0]
  let reader = try! AVAssetReader(asset: asset)
  let source = AVAssetReaderTrackOutput(track: track, outputSettings: nil)
  reader.add(source)
  let sound = AVAssetWriterInput(
    mediaType: .audio, outputSettings: nil, sourceFormatHint: (track.formatDescriptions[0] as! CMFormatDescription))
  sound.expectsMediaDataInRealTime = false
  writer.add(sound)
  reader.startReading()
  writer.startWriting()
  writer.startSession(atSourceTime: .zero)
  let group = DispatchGroup()
  group.enter()
  let counter = Counter()
  visual.requestMediaDataWhenReady(on: DispatchQueue(label: "video")) {
    while visual.isReadyForMoreMediaData {
      let frame = counter.value
      if frame >= frames {
        visual.markAsFinished()
        group.leave()
        return
      }
      var buffer: CVPixelBuffer?
      CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
      let pixels = buffer!
      CVPixelBufferLockBaseAddress(pixels, [])
      let context = canvas(
        width, height, data: CVPixelBufferGetBaseAddress(pixels), bytesPerRow: CVPixelBufferGetBytesPerRow(pixels))
      draw(context, CGFloat(width), CGFloat(height), CGFloat(frame) / CGFloat(max(1, frames - 1)))
      grain(context, 5, UInt64(frame + 1))
      CVPixelBufferUnlockBaseAddress(pixels, [])
      adaptor.append(pixels, withPresentationTime: CMTime(value: CMTimeValue(frame), timescale: rate))
      counter.value += 1
    }
  }
  group.enter()
  sound.requestMediaDataWhenReady(on: DispatchQueue(label: "audio")) {
    while sound.isReadyForMoreMediaData {
      guard let sample = source.copyNextSampleBuffer() else {
        sound.markAsFinished()
        group.leave()
        return
      }
      sound.append(sample)
    }
  }
  group.wait()
  let done = DispatchSemaphore(value: 0)
  writer.finishWriting { done.signal() }
  done.wait()
  guard writer.status == .completed else { fatalError("No se pudo guardar \(name): \(String(describing: writer.error))") }
}

let photo: [CFString: Any] = [
  kCGImageDestinationLossyCompressionQuality: 0.8,
  kCGImagePropertyTIFFDictionary: [
    kCGImagePropertyTIFFMake: "Ejemplo",
    kCGImagePropertyTIFFModel: "Celular de ejemplo",
    kCGImagePropertyTIFFImageDescription: "Lago al atardecer, ilustración de ejemplo",
    kCGImagePropertyTIFFDateTime: "2026:11:21 17:48:12",
  ],
  kCGImagePropertyExifDictionary: [
    kCGImagePropertyExifDateTimeOriginal: "2026:11:21 17:48:12",
    kCGImagePropertyExifDateTimeDigitized: "2026:11:21 17:48:12",
    kCGImagePropertyExifExposureTime: 1.0 / 320,
    kCGImagePropertyExifFNumber: 1.8,
    kCGImagePropertyExifISOSpeedRatings: [50],
    kCGImagePropertyExifFocalLength: 5.1,
    kCGImagePropertyExifFocalLenIn35mmFilm: 26,
    kCGImagePropertyExifLensModel: "Cámara principal 26 mm f/1.8",
  ],
  kCGImagePropertyGPSDictionary: [
    kCGImagePropertyGPSLatitude: 15.8411,
    kCGImagePropertyGPSLatitudeRef: "S",
    kCGImagePropertyGPSLongitude: 69.9842,
    kCGImagePropertyGPSLongitudeRef: "W",
    kCGImagePropertyGPSAltitude: 3812,
    kCGImagePropertyGPSAltitudeRef: 0,
  ],
]

let lake = render(1600, 1000, grainAmount: 4, seed: 1) { landscape($0, $1, $2, 0.35) }
save(lake, "paisaje.jpg", .jpeg, photo)
save(lake, "paisaje.heic", .heic, [kCGImageDestinationLossyCompressionQuality: 0.55])
let night = render(1200, 800, grainAmount: 3, seed: 2) { city($0, $1, $2, 0.8) }
save(night, "ciudad.jpg", .jpeg, [kCGImageDestinationLossyCompressionQuality: 0.78])
save(night, "ciudad.heic", .heic, [kCGImageDestinationLossyCompressionQuality: 0.55])
save(receipt(), "recibo.jpg", .jpeg, [kCGImageDestinationLossyCompressionQuality: 0.7])
save(card(), "qr-wifi.png", .png, [:])
save(scan(), "escaneo.jpg", .jpeg, [kCGImageDestinationLossyCompressionQuality: 0.55], into: work)
video("atardecer.mp4", seconds: 4.5, bitrate: 650_000, audio: "atardecer.m4a", draw: landscape)
video("ciudad.mp4", seconds: 3.5, bitrate: 480_000, audio: "ciudad.m4a", draw: city)
