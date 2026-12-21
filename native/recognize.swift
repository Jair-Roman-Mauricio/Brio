import Foundation
import Vision
import ImageIO
var output:[String] = []
for arg in CommandLine.arguments.dropFirst() {
    autoreleasepool {
        let url = URL(fileURLWithPath: arg)
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["es-ES", "en-US"]
        request.usesLanguageCorrection = true
        do {
            try VNImageRequestHandler(url: url, options: [:]).perform([request])
            let rows = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
            output.append(rows.joined(separator:"\n"))
        } catch {
            output.append("")
        }
    }
}
FileHandle.standardOutput.write(try JSONEncoder().encode(output))
