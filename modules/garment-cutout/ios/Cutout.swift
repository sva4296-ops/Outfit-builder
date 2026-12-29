import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

enum CutoutError: Error {
  case unreadableImage
  case noSubject
  case notSaved
}

struct Cutout {
  let url: URL
  let width: Int
  let height: Int
  let colors: [String]
}

private let maxPixelSize = 1024

func cutOut(photo: URL, keepBackground: Bool, into folder: URL) throws -> Cutout {
  let upright = try loadUpright(photo)
  let image = keepBackground ? upright : try maskSubject(in: upright)

  // Redrawing gives both paths the same known pixel layout, for the colors and for the PNG.
  guard
    let context = CGContext(
      data: nil,
      width: image.width,
      height: image.height,
      bitsPerComponent: 8,
      bytesPerRow: image.width * 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    )
  else { throw CutoutError.notSaved }
  context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))

  let url = folder.appendingPathComponent("\(UUID().uuidString).png")
  guard
    let output = context.makeImage(),
    let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { throw CutoutError.notSaved }
  CGImageDestinationAddImage(destination, output, nil)
  guard CGImageDestinationFinalize(destination) else { throw CutoutError.notSaved }

  return Cutout(
    url: url,
    width: image.width,
    height: image.height,
    colors: keepBackground ? [] : dominantColors(in: context)
  )
}

/// Decodes the photo already downscaled and with its EXIF orientation applied.
private func loadUpright(_ url: URL) throws -> CGImage {
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: maxPixelSize,
  ]
  guard
    let source = CGImageSourceCreateWithURL(url as CFURL, nil),
    let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
  else { throw CutoutError.unreadableImage }
  return image
}

private func maskSubject(in image: CGImage) throws -> CGImage {
  let request = VNGenerateForegroundInstanceMaskRequest()
  let handler = VNImageRequestHandler(cgImage: image)
  try handler.perform([request])
  guard let result = request.results?.first, !result.allInstances.isEmpty else {
    throw CutoutError.noSubject
  }
  let buffer = try result.generateMaskedImage(
    ofInstances: result.allInstances,
    from: handler,
    croppedToInstancesExtent: true
  )
  let masked = CIImage(cvPixelBuffer: buffer)
  guard let output = CIContext().createCGImage(masked, from: masked.extent) else {
    throw CutoutError.noSubject
  }
  return output
}

/// Groups opaque pixels into coarse bins, then keeps the largest ones that look different.
/// Same steps and numbers as `dominantColors` in GarmentCutoutModule.kt.
private func dominantColors(in context: CGContext) -> [String] {
  guard let data = context.data else { return [] }
  let pixels = data.assumingMemoryBound(to: UInt8.self)
  var bins = [(count: Int, red: Int, green: Int, blue: Int)](repeating: (0, 0, 0, 0), count: 4096)
  var total = 0
  for offset in stride(from: 0, to: context.width * context.height * 4, by: 12) where pixels[offset + 3] == 255 {
    let red = Int(pixels[offset]), green = Int(pixels[offset + 1]), blue = Int(pixels[offset + 2])
    let bin = (red >> 4) << 8 | (green >> 4) << 4 | (blue >> 4)
    bins[bin].count += 1
    bins[bin].red += red
    bins[bin].green += green
    bins[bin].blue += blue
    total += 1
  }

  var picked: [(count: Int, color: [Int])] = []
  for bin in bins.filter({ $0.count > 0 }).sorted(by: { $0.count > $1.count }) {
    let color = [bin.red / bin.count, bin.green / bin.count, bin.blue / bin.count]
    if let near = picked.firstIndex(where: { distance($0.color, color) < 60 }) {
      picked[near].count += bin.count
    } else {
      picked.append((bin.count, color))
    }
  }
  return picked
    .filter { $0.count * 20 >= total }
    .sorted { $0.count > $1.count }
    .prefix(3)
    .map { String(format: "#%02X%02X%02X", $0.color[0], $0.color[1], $0.color[2]) }
}

private func distance(_ a: [Int], _ b: [Int]) -> Double {
  sqrt(zip(a, b).reduce(0.0) { $0 + pow(Double($1.0 - $1.1), 2) })
}
