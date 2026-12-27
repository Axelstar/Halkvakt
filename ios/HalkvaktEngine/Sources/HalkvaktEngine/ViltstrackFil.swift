// Mirror of engine/src/viltstrackfil.ts — keep 1:1 (docs/TROSKLAR-VILT.md, DECISIONS #1190). Held to
// engine/fixtures/viltstrackprov.json by ViltstrackFilTests, like the TS and Kotlin readers. `linje` is [lon, lat] of the first point
// and then the step to each next one, in whole 1e-5 degrees. Silence is a feature: an unknown schema, a name used twice, a road number
// the voice cannot say, or a line that is not whole numbers inside Sweden gives no stretches at all, never a guess. The same goes for
// a file without `tysta`, the roads beside the stretches: they become stretches without a road number, never spoken (DECISIONS #1197).
// Nothing downloads the file yet: the voice is off until it has its own switch.
import Foundation

public enum ViltstrackFil {
    /// The declared range of the coordinates, in 1e-5 degrees: Sweden with a margin — samma tal som VILT_LON och VILT_LAT i viltstrackfil.ts.
    static let viltLon = 1_000_000...2_500_000
    static let viltLat = 5_500_000...7_000_000

    public static func hazards(_ doc: [String: Any]?) -> [Hazard] {
        guard let doc, (doc["schema"] as? NSNumber)?.doubleValue == 1, let strackor = doc["strackor"] as? [[String: Any]],
              let tysta = doc["tysta"] as? [Any] else { return [] }
        var ut: [Hazard] = []
        var namn = Set<String>()
        for s in strackor {
            guard let id = s["id"] as? String, !id.isEmpty, namn.insert(id).inserted, let vag = s["vag"] as? String, SmavagFil.vagnummer(vag),
                  let line = punkter(s["linje"]) else { return [] }
            ut.append(.viltstracka(id: "vst:\(id)", road: vag, line: line))
        }
        for (i, l) in tysta.enumerated() {
            guard let line = punkter(l) else { return [] }
            ut.append(.viltstracka(id: "tyst:\(i)", road: "", line: line))
        }
        return ut
    }

    /// The points of one line, or nil when it is not whole numbers inside Sweden.
    private static func punkter(_ v: Any?) -> [[Double]]? {
        guard let linje = v as? [Any], linje.count >= 4, linje.count % 2 == 0 else { return nil }
        var line: [[Double]] = []
        line.reserveCapacity(linje.count / 2)
        var x = 0, y = 0
        for j in stride(from: 0, to: linje.count, by: 2) {
            guard let dx = heltal(linje[j]), let dy = heltal(linje[j + 1]) else { return nil }
            x += dx
            y += dy
            guard viltLon.contains(x), viltLat.contains(y) else { return nil }
            line.append([Double(x) / 1e5, Double(y) / 1e5])
        }
        return line
    }

    /// A whole number, or nil (a fraction, a word or null). Beyond a billion it is no step in Sweden, and Int(_:) must not trap.
    private static func heltal(_ v: Any) -> Int? {
        guard let d = (v as? NSNumber)?.doubleValue, d == d.rounded(), abs(d) < 1e9 else { return nil }
        return Int(d)
    }
}
