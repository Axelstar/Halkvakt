// "I NÄRHETEN" — ren Swift-tvilling av android Nearby.kt. Människorader ur
// snapshotens maskindata: frysrisk "+0,4° och vått", kameror "80 km/h",
// halka Trafikverkets infotext. Håll i takt med Kotlin-versionen.
import Foundation
import HalkvaktEngine

struct NearbyItem: Identifiable {
    let id: String
    let kind: HazardKind
    let distM: Double
    let secondary: String?
    /// A stretch whose report names no ice, snow, frost, slush or slipperiness (SegmentMeta.halkaRapporterad): the list says Halkrisk.
    var halkrisk = false
    /// The row's title: the kind's, and for a stretch Halka or Halkrisk like the warning card.
    var rubrik: String {
        kind == .slippery_segment ? WarningCard.halkrubrik(rapporterad: !halkrisk) : VaktenView.rubrik(kind.rawValue)
    }
}

enum Nearby {
    /// Radie för "omkring dig" — sex mil.
    static let maxM = 60_000.0

    static func nearest(_ hazards: [Hazard], lon: Double, lat: Double, n: Int = 6) -> [NearbyItem] {
        hazards.compactMap { h -> NearbyItem? in
            guard visas(h) else { return nil }
            let d = distanceM(h, lon: lon, lat: lat)
            guard d <= maxM else { return nil }
            return NearbyItem(id: h.id, kind: kind(of: h), distM: d, secondary: secondary(h), halkrisk: halkrisk(h))
        }
        .sorted { $0.distM < $1.distM }
        .prefix(n)
        .map { $0 }
    }

    /// Det som står i listan och på kartan. Kandidaten (#577) gör det inte: den är en modells punkter, och rösten och kortet
    /// bär den. Småvägsrösten (#828) inte heller: en modell på vägar utan mätning, som K. Viltrösten (#1190) inte heller: olyckor
    /// under fem år, inte ett läge. Frysrisken står bara när den
    /// uppfyller röstens regel (DECISIONS #922): filen bär varje station på +3 eller kallare, också de torra.
    static func visas(_ h: Hazard) -> Bool {
        switch h {
        case .kandidat, .smavag, .viltstracka: return false
        case .point(_, let kind, _, _, _, let meta) where kind == .icing_point: return meta.frysriskGaller()
        default: return true
        }
    }

    static func halkrisk(_ h: Hazard) -> Bool {
        if case .segment(_, _, let meta) = h { return !meta.halkaRapporterad }
        return false
    }

    static func kind(of h: Hazard) -> HazardKind {
        switch h {
        case .point(_, let kind, _, _, _, _): return kind
        case .segment: return .slippery_segment
        case .kandidat: return .kandidat
        case .smavag: return .smavag
        case .viltstracka: return .viltstracka
        }
    }

    static func distanceM(_ h: Hazard, lon: Double, lat: Double) -> Double {
        switch h {
        case .point(_, _, let plon, let plat, _, _):
            return haversineM(lon, lat, plon, plat)
        case .segment(_, let line, _):
            return line.map { haversineM(lon, lat, $0[0], $0[1]) }.min() ?? .infinity
        case .kandidat(_, let points, _):
            return points.map { haversineM(lon, lat, $0[0], $0[1]) }.min() ?? .infinity
        case .smavag(_, let points, let warn, _):
            return warn.compactMap { $0 >= 0 && $0 < points.count ? points[$0] : nil }
                .map { haversineM(lon, lat, $0[0], $0[1]) }.min() ?? .infinity
        case .viltstracka(_, _, let line):
            return line.map { haversineM(lon, lat, $0[0], $0[1]) }.min() ?? .infinity
        }
    }

    /// Detaljrad, eller nil när källraden räcker (vilt/olycka).
    static func secondary(_ h: Hazard) -> String? {
        switch h {
        case .segment(_, _, let meta):
            return meta.info.first
        case .kandidat, .smavag, .viltstracka:
            return nil
        case .point(_, let kind, _, _, _, let meta):
            switch kind {
            case .icing_point:
                var s: String
                if let t = meta.surfaceTempC {
                    s = String(format: "%.1f°", t).replacingOccurrences(of: ".", with: ",")
                    if t >= 0 { s = "+" + s }
                } else {
                    s = "Nära noll"
                }
                if meta.moisture { s += " och vått" }
                return s
            case .camera:
                return meta.speedLimitKmh.map { "\($0) km/h" }
            default:
                return nil
            }
        }
    }

    static func distText(_ m: Double) -> String {
        if m < 950 {
            let steg = max(50, Int((m / 50).rounded()) * 50)
            return "\(steg) m"
        }
        // Från en mil utan decimal: 40,0 km sa mer än måttet bär (Axels inspelning 28/11).
        if m >= 9950 { return String(format: "%.0f km", m / 1000) }
        return String(format: "%.1f km", m / 1000).replacingOccurrences(of: ".", with: ",")
    }

    static func haversineM(_ lon1: Double, _ lat1: Double, _ lon2: Double, _ lat2: Double) -> Double {
        let r = 6_371_000.0
        let dLat = (lat2 - lat1) * .pi / 180
        let dLon = (lon2 - lon1) * .pi / 180
        let a = sin(dLat / 2) * sin(dLat / 2) +
                cos(lat1 * .pi / 180) * cos(lat2 * .pi / 180) * sin(dLon / 2) * sin(dLon / 2)
        return 2 * r * atan2(sqrt(a), sqrt(1 - a))
    }
}
