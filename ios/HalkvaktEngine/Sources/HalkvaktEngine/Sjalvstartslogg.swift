// The self-start log (the self-start analysis 4/12 2026, step 0: measure). iPhone only, TestFlight builds only. One line per event:
// what woke the app, when, whether the speed check passed, how long the probe took, and why a wake did not start the guard. It
// tells the cases A-E of the analysis apart on a tester's first drive. Never a position, a speed series or a distance; kept only
// on the phone (Application Support, excluded from the backup), never sent; a tester reads it under Om Halkvakt and copies it.
import Foundation

public struct Sjalvstartslogg: Codable, Equatable, Sendable {
    public static let max = 80

    public enum Vad: String, Codable, Sendable {
        /// The app process started (by iOS in the background, or by the driver).
        case appenStartad = "appen_startad"
        case vaknade
        case avbojd
        case startade
        case ingenBilfart = "ingen_bilfart"
        case staketLagt = "staket_lagt"
        case staketInte = "staket_inte"
        /// iOS refused the fence (monitoringDidFailFor).
        case staketFel = "staket_fel"
    }

    /// The way the guard was started or the app was woken: the two wakes, plus the starts without a probe.
    public enum Vag: String, Codable, Sendable { case staket, forflyttning, carplay, genvag, knapp }

    public struct Rad: Codable, Equatable, Sendable {
        public let t: TimeInterval
        public let vad: Vad
        public var vag: Vag?
        public var orsak: String?
        /// Seconds from the wake to the end of the probe.
        public var provS: Int?
        /// The probe's fixes, the exact ones among them, and the longest row at car speed (five starts the guard).
        public var lagen: Int?
        public var exakta: Int?
        public var bastaRad: Int?

        public init(t: TimeInterval, vad: Vad, vag: Vag? = nil, orsak: String? = nil, provS: Int? = nil,
                    lagen: Int? = nil, exakta: Int? = nil, bastaRad: Int? = nil) {
            self.t = t; self.vad = vad; self.vag = vag; self.orsak = orsak; self.provS = provS
            self.lagen = lagen; self.exakta = exakta; self.bastaRad = bastaRad
        }
    }

    public private(set) var rader: [Rad] = []

    public init() {}

    public mutating func lagg(_ rad: Rad) {
        rader.append(rad)
        if rader.count > Self.max { rader.removeFirst(rader.count - Self.max) }
    }

    /// The lines as a tester reads and copies them, oldest first.
    public func text(zon: TimeZone = .current) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "sv_SE")
        f.timeZone = zon
        f.dateFormat = "d/M HH:mm:ss"
        return rader.map { r in
            var delar = [f.string(from: Date(timeIntervalSince1970: r.t)) + " " + r.vad.ord]
            if let v = r.vag { delar.append(v.ord) }
            if let s = r.provS { delar.append("prov \(s) s") }
            if let l = r.lagen, let e = r.exakta, let b = r.bastaRad { delar.append("\(l) lägen, \(e) exakta, bästa rad \(b)") }
            if let o = r.orsak { delar.append(o) }
            return delar.joined(separator: " · ")
        }.joined(separator: "\n")
    }
}

extension Sjalvstartslogg.Vad {
    var ord: String {
        switch self {
        case .appenStartad: "appen startad"
        case .vaknade: "vaknade"
        case .avbojd: "avböjd"
        case .startade: "startade"
        case .ingenBilfart: "ingen bilfart"
        case .staketLagt: "staket lagt"
        case .staketInte: "staket inte lagt"
        case .staketFel: "staket vägrat"
        }
    }
}

extension Sjalvstartslogg.Vag {
    var ord: String {
        switch self {
        case .staket: "staket"
        case .forflyttning: "förflyttning"
        case .carplay: "CarPlay"
        case .genvag: "Genvägar"
        case .knapp: "knappen"
        }
    }
}
