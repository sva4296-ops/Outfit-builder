import ExpoModulesCore

public class GarmentCutoutModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GarmentCutout")

    AsyncFunction("cutOut") { (uri: URL, keepBackground: Bool) -> [String: Any] in
      do {
        let folder = FileManager.default.temporaryDirectory
        let cutout = try cutOut(photo: uri, keepBackground: keepBackground, into: folder)
        return [
          "uri": cutout.url.absoluteString,
          "width": cutout.width,
          "height": cutout.height,
          "colors": cutout.colors,
        ]
      } catch CutoutError.noSubject {
        throw Exception(name: "NoSubjectException", description: "No subject found in the photo", code: "ERR_NO_SUBJECT")
      }
    }
  }
}
