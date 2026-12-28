// Swift twin of engine/src/*.ts and android/engine — keep the three in lockstep.
// No clocks, no randomness, no I/O. Any semantic change lands in ALL THREE and is
// proven by the shared vectors.
import Foundation

public enum HazardKind: String, CaseIterable {
    case accident, slippery_segment, icing_point, wildlife, camera, kandidat, smavag, viltstracka
    // Spoken priority = declaration order above. Losers are DROPPED, never queued.
    // `kandidat` (DECISIONS #562, #577) comes after every warning that is measured, and `smavag` (DECISIONS #828, #844) after the
    // candidate: neither can ever drop or delay a warning above it because it spoke. Mirrors PRIORITY in engine/src/types.ts.
    // `viltstracka` (docs/TROSKLAR-VILT.md, DECISIONS #1190) is last of all: accidents in past years, while the sun is down.
    var priority: Int { HazardKind.allCases.firstIndex(of: self)! }
}

public struct PointMeta {
    public var surfaceTempC: Double? = nil
    public var moisture: Bool = false
    /// icing_point — punkten är en BRO (#38): temp/fukt från närmaste station, tröskel +3.
    public var bridge: Bool = false
    /// accident — vägnummer ur Trafikverket ("E18", "25"). Rösten säger VAR (2/9).
    public var road: String? = nil
    public var active: Bool = true
    public var speedLimitKmh: Int? = nil
    /// accident — Trafikverket SeverityCode (1 Ingen, 2 Liten, 4 Stor, 5 Mycket stor påverkan).
    public var severityCode: Int? = nil
    /// accident — EndTime pre-formatted "HH:MM" Europe/Stockholm by the publisher.
    /// The engine reads no clocks and knows no timezones; the string arrives ready to speak.
    public var endTimeLocal: String? = nil
    /// icing_point — S3 (DECISIONS #222, #524): timmar sedan regn och ytans fall på 30 min, positivt = faller. nil ⇒ tyst.
    public var rainH: Double? = nil
    public var fall30C: Double? = nil
    /// icing_point bro, den nya regeln (DECISIONS #1101, #1106, #1107): publiceringen har avgjort att bron talar. `station` är
    /// stationen bron läser, en fara per station (villkor 3); `lines` är brons linjer, en per OSM-väg, för vägtestet (villkor 4) och
    /// tystnaden nära en halkvarning (villkor 5). Spegel av engine/src/types.ts.
    public var station: String? = nil
    public var lines: [[[Double]]] = []
    /// wildlife — the animal in Trafikverket's report ("älg", live.json `djur`), or nil when it names none. The voice says it
    /// (DECISIONS #1190).
    public var art: String? = nil
    public init(surfaceTempC: Double? = nil, moisture: Bool = false, active: Bool = true,
                speedLimitKmh: Int? = nil, severityCode: Int? = nil, endTimeLocal: String? = nil,
                bridge: Bool = false, road: String? = nil, rainH: Double? = nil, fall30C: Double? = nil,
                station: String? = nil, lines: [[[Double]]] = [], art: String? = nil) {
        self.surfaceTempC = surfaceTempC; self.moisture = moisture; self.active = active
        self.speedLimitKmh = speedLimitKmh; self.severityCode = severityCode; self.endTimeLocal = endTimeLocal
        self.bridge = bridge; self.road = road; self.rainH = rainH; self.fall30C = fall30C
        self.station = station; self.lines = lines; self.art = art
    }
}

public extension PointMeta {
    /// Whether an icing_point meets the rule the voice warns by, without the distance (DECISIONS #922): a station at +1 °C or
    /// colder with moisture, a bridge at +3 °C or colder with moisture, or S3 (the beta, only when `rainH` is present). The
    /// start page and the list show only these. Mirror of the `.icing_point` branch in `AlertEngine` and of frysriskGaller in Types.kt.
    func frysriskGaller(_ cfg: EngineConfig = EngineConfig()) -> Bool {
        // Broarna, den nya regeln (DECISIONS #1101): publiceringen har redan avgjort att bron talar.
        if bridge, station != nil { return true }
        guard let t = surfaceTempC else { return false }
        if t <= (bridge ? 3 : 1), moisture { return true }
        guard !bridge, let rainH, let fall30C else { return false }
        return t >= cfg.efterhalkaYtaMinC && t <= cfg.efterhalkaYtaMaxC && fall30C >= cfg.efterhalkaFall30C && rainH <= cfg.efterhalkaRegnH
    }
}

/// Which utterance of a serious accident this is (DECISIONS #28). Mirrors AccidentStep in texts.ts.
public enum AccidentStep: String { case early, reminder, late }

public struct SegmentMeta {
    public var code: Int? = nil
    public var info: [String] = []
    /// The stretch's road, "E4" or "40" (live.json `road`, DECISIONS #882); the voice says it (DECISIONS #965).
    public var road: String? = nil
    public init(code: Int? = nil, info: [String] = [], road: String? = nil) { self.code = code; self.info = info; self.road = road }
    /// Which A1 line a stretch that speaks gets — mirror of halkaRapporterad in engine.ts (Axel 24/11; vectors v72–v75). True when a
    /// ConditionInfo word is a halkord, or the class is 3 (Mycket besvärligt) or 4 (Is- och snövägbana): "halka rapporterad". False,
    /// which for a stretch that speaks is class 2 (Besvärligt (risk för)) with no such word: the line, the card and the lists say risk.
    public var halkaRapporterad: Bool { (code ?? 0) >= Halkord.halkaRapporteradKod || info.contains(where: Halkord.traff) }
}

/// The engine's halkord, one copy for the engine and for halkaRapporterad above.
enum Halkord {
    // Mirrors engine.ts SLIPPERY_INFO, word start; modd (slush) since 20/11, DECISIONS #915, vectors v61–v63.
    static let info = try! NSRegularExpression(
        pattern: "(?<![a-zåäö])(is|halka|halkrisk|halkig|halt|mycket besvärligt|modd)",
        options: [.caseInsensitive])
    // Snow/frost also count inside compounds — "Nysnö", "Rimfrost" (kort #97). Mirrors engine.ts SLIPPERY_STAM.
    static let stam = try! NSRegularExpression(pattern: "(snö|frost)", options: [.caseInsensitive])
    /// Mirror of HALKA_RAPPORTERAD_KOD in engine.ts (kontraktsgrinden).
    static let halkaRapporteradKod = 3
    static func traff(_ ord: String) -> Bool {
        let r = NSRange(ord.startIndex..., in: ord)
        return info.firstMatch(in: ord, range: r) != nil || stam.firstMatch(in: ord, range: r) != nil
    }
}

public enum Hazard {
    case point(id: String, kind: HazardKind, lon: Double, lat: Double, bearing: Double?, meta: PointMeta)
    case segment(id: String, line: [[Double]], meta: SegmentMeta)
    /// One stretch where the candidate's database rule says `varnar` (live.json `kandidat`, DECISIONS #576, #577): only the
    /// warning points [lon, lat], no threshold. One hazard per stretch, so the repeat rule holds per stretch.
    case kandidat(id: String, points: [[Double]], segmentHazardId: String?)
    /// S — one state road without road-condition measurement (DECISIONS #828, #844), mirror of SmavagHazard in types.ts: its points
    /// [lon, lat] in order along the road and the indices of those that warn. Roads without a warning point belong here too: the
    /// road test first decides which road the car is on, among all of them.
    /// `road`: the road's number, "E4" or "1052" (the point file's `nummer`, DECISIONS #965); the voice says it.
    case smavag(id: String, points: [[Double]], warn: [Int], road: String? = nil)
    /// V — one stretch of a state road with many wildlife accidents (docs/TROSKLAR-VILT.md §2, DECISIONS #1190), mirror of
    /// ViltstrackaHazard in types.ts: the road's number and the line [lon, lat] from one end to the other. It warns while the car
    /// is ON it, not ahead of it, and says how much of it is left. A road "" is a state road beside a stretch, never spoken (#1197).
    case viltstracka(id: String, road: String, line: [[Double]])

    public var id: String {
        switch self {
        case .point(let id, _, _, _, _, _): return id
        case .segment(let id, _, _): return id
        case .kandidat(let id, _, _): return id
        case .smavag(let id, _, _, _): return id
        case .viltstracka(let id, _, _): return id
        }
    }
}

public struct Fix {
    public let t: Double, lon: Double, lat: Double
    public let speedKmh: Double?, headingDeg: Double?
    /// Metres above sea level, only when the platform says the value is valid (CLLocation.verticalAccuracy > 0). A phone above
    /// maxAltitudeM is not in a car.
    public let altitudeM: Double?
    /// The radius of uncertainty of the position in metres (CLLocation.horizontalAccuracy when it is not negative). A fix worse
    /// than maxAccuracyM is not a car's GPS position and is dropped.
    public let accuracyM: Double?
    /// Unix seconds (CLLocation.timestamp). Used for one thing, the height of the sun at the car (V); t may count from anything.
    /// Without it the wildlife stretches are silent.
    public let utcS: Double?
    public init(t: Double, lon: Double, lat: Double, speedKmh: Double? = nil, headingDeg: Double? = nil, altitudeM: Double? = nil,
                accuracyM: Double? = nil, utcS: Double? = nil) {
        self.t = t; self.lon = lon; self.lat = lat; self.speedKmh = speedKmh; self.headingDeg = headingDeg
        self.altitudeM = altitudeM; self.accuracyM = accuracyM; self.utcS = utcS
    }
}

public struct Alert: Equatable {
    public let t: Double
    public let hazardId: String
    public let kind: HazardKind
    public let distanceM: Int
    public let text: String
    /// Serious accidents only — which of the two-step calls (DECISIONS #28, #443). nil otherwise.
    public let step: AccidentStep?
    /// S3: the frost-risk call came from the post-rain beta rule (DECISIONS #524). Kandidaten: always (DECISIONS #562).
    /// The warning card marks it as beta.
    public let beta: Bool
    public init(t: Double, hazardId: String, kind: HazardKind, distanceM: Int, text: String, step: AccidentStep? = nil, beta: Bool = false) {
        self.t = t; self.hazardId = hazardId; self.kind = kind; self.distanceM = distanceM; self.text = text; self.step = step
        self.beta = beta
    }
}

public struct EngineConfig {
    public var corridorHalfAngleDeg = 35.0
    public var minSpeedKmh = 15.0
    // Ej bil: above this speed, or above this altitude when the fix carries one, the phone cannot be in a car on a Swedish road
    // and the step is silent. Proposed start values — the same numbers as engine/src/types.ts (kontraktsgrinden).
    public var maxSpeedKmh = 160.0
    public var maxAltitudeM = 1500.0
    // GPS-kvalitet: a fix whose reported accuracy is worse than this is dropped. Proposed start value — the same number as
    // engine/src/types.ts (kontraktsgrinden).
    public var maxAccuracyM = 50.0
    public var globalCooldownS = 10.0   // #127: var 45; prioritetsmedveten nu
    public var repeatMinS = 600.0
    public var repeatMinM = 5000.0
    public var cameraTriggerM = 500.0
    public var accidentMaxAheadM = 10_000.0
    public var accidentSeriousMinSeverity = 5
    public var accidentNearM = 2_000.0
    public var warnLeadS = 30.0
    public var leadMinM = 400.0
    public var leadMaxM = 3000.0
    public var segmentSampleM = 100.0
    public var cameraBearingToleranceDeg = 60.0
    // S3 (DECISIONS #222, #524): betans startvärden — samma tal som engine/src/types.ts och sql/028 (kontraktsgrinden).
    public var efterhalkaYtaMinC = 1.0
    public var efterhalkaYtaMaxC = 3.0
    public var efterhalkaFall30C = 0.8
    public var efterhalkaRegnH = 2.0
    // K (DECISIONS #581): tyst så här länge efter samma sträckas halkvarning — samma tal som engine/src/types.ts (kontraktsgrinden).
    public var kandidatEfterHalkaS = 120.0
    // Taket (DECISIONS #606): högst en kandidat per så här många sekunder — samma tal som engine/src/types.ts (kontraktsgrinden).
    public var kandidatTakS = 600.0
    // Halkzonen (DECISIONS #624): sträckor inom så här många meter är en zon för reprisregeln — samma tal som engine/src/types.ts
    // (kontraktsgrinden).
    public var halkZonM = 500.0
    // A1, vägtestet (Skeppsbron 24/11): en hal sträcka talar bara när bilen är inom så här många meter och grader från sträckans
    // linje eller dess raka förlängning — samma tal som engine/src/types.ts (kontraktsgrinden).
    public var halkaPaM = 80.0
    public var halkaPaGrader = 30.0
    // S, vägtestet (DECISIONS #844): inom så här många meter och grader från linjen mellan två grannpunkter, så många fixar i rad;
    // grannar längre isär än smavagKordaMaxM har ingen linje — samma tal som engine/src/types.ts (kontraktsgrinden).
    public var smavagPaM = 80.0
    public var smavagPaGrader = 30.0
    public var smavagPaFixar = 3
    public var smavagKordaMaxM = 3000.0
    // S, tystnaden efter ett besked (DECISIONS #828, #863): båda ska ha gått — samma tal som engine/src/types.ts (kontraktsgrinden).
    public var smavagTystS = 1800.0
    public var smavagTystM = 20000.0
    // Broarna (DECISIONS #1101, #1107): inom så här många meter och grader från brons linje eller dess raka förlängning (villkor 4);
    // nästa bro från samma station efter broStationTystS och högst ett brorop per broTakS (villkor 3) — samma tal som
    // engine/src/types.ts (kontraktsgrinden).
    public var broPaM = 40.0
    public var broPaGrader = 30.0
    public var broStationTystS = 1800.0
    public var broTakS = 600.0
    // V, viltrösten (docs/TROSKLAR-VILT.md §2–§5, DECISIONS #1190, #1197): solen är nere under viltSolGrader, vägtestet i meter och
    // grader, sträckan följd i viltFoljtM, minst viltMinKvarM kvar, upprepning efter viltUpprepaS om viltUpprepaKvarM är kvar, och
    // viltVantaS efter en annan varning — samma tal som engine/src/types.ts (kontraktsgrinden).
    public var viltSolGrader = -0.833
    public var viltPaM = 80.0
    public var viltPaGrader = 30.0
    public var viltFoljtM = 500.0
    public var viltMinKvarM = 1500.0
    public var viltUpprepaS = 1200.0
    public var viltUpprepaKvarM = 5000.0
    public var viltVantaS = 60.0
    public init() {}
}

// MARK: - Geo (mirror of geo.ts — same formula sequences)

enum Geo {
    static let R = 6_371_000.0
    static let D2R = Double.pi / 180.0

    static func haversineM(_ aLon: Double, _ aLat: Double, _ bLon: Double, _ bLat: Double) -> Double {
        let dLat = (bLat - aLat) * D2R
        let dLon = (bLon - aLon) * D2R
        let s = pow(sin(dLat / 2), 2) + cos(aLat * D2R) * cos(bLat * D2R) * pow(sin(dLon / 2), 2)
        return 2 * R * asin(sqrt(s))
    }

    static func bearingDeg(_ aLon: Double, _ aLat: Double, _ bLon: Double, _ bLat: Double) -> Double {
        let p1 = aLat * D2R, p2 = bLat * D2R, dl = (bLon - aLon) * D2R
        let y = sin(dl) * cos(p2)
        let x = cos(p1) * sin(p2) - sin(p1) * cos(p2) * cos(dl)
        let th = atan2(y, x) / D2R
        return (th + 360).truncatingRemainder(dividingBy: 360)
    }

    /// Mirror of distToSegmentM in geo.ts (DECISIONS #844): metres from p to the straight segment a–b in a flat plane around p,
    /// the same arithmetic step for step.
    static func distToSegmentM(_ pLon: Double, _ pLat: Double, _ aLon: Double, _ aLat: Double, _ bLon: Double, _ bLat: Double) -> Double {
        let kx = R * D2R * cos(pLat * D2R), ky = R * D2R
        let ax = (aLon - pLon) * kx, ay = (aLat - pLat) * ky
        let dx = (bLon - aLon) * kx, dy = (bLat - aLat) * ky
        let l2 = dx * dx + dy * dy
        let t = l2 > 0 ? max(0, min(1, -(ax * dx + ay * dy) / l2)) : 0
        return hypot(ax + t * dx, ay + t * dy)
    }

    /// Mirror of andelLangs in geo.ts: how far along the segment a–b the point nearest p lies, 0 at a and 1 at b.
    static func andelLangs(_ pLon: Double, _ pLat: Double, _ aLon: Double, _ aLat: Double, _ bLon: Double, _ bLat: Double) -> Double {
        let kx = R * D2R * cos(pLat * D2R), ky = R * D2R
        let ax = (aLon - pLon) * kx, ay = (aLat - pLat) * ky
        let dx = (bLon - aLon) * kx, dy = (bLat - aLat) * ky
        let l2 = dx * dx + dy * dy
        return l2 > 0 ? max(0, min(1, -(ax * dx + ay * dy) / l2)) : 0
    }

    /// Mirror of solhojdDeg in sol.ts, the same steps: degrees above the horizon of the sun's centre at the Unix time utcS.
    static func solhojdDeg(_ utcS: Double, _ lon: Double, _ lat: Double) -> Double {
        let n: Double = utcS / 86_400 - 10_957.5   // days since 1 January 2000, 12 UTC
        let g: Double = (357.528 + 0.9856003 * n) * D2R
        let medel: Double = 280.46 + 0.9856474 * n
        let l: Double = (medel + 1.915 * sin(g) + 0.02 * sin(2 * g)) * D2R
        let e: Double = (23.439 - 0.0000004 * n) * D2R
        let ra: Double = atan2(cos(e) * sin(l), cos(l))
        let dec: Double = asin(sin(e) * sin(l))
        let h: Double = (280.46061837 + 360.98564736629 * n + lon) * D2R - ra
        let s: Double = sin(lat * D2R) * sin(dec)
        let c: Double = cos(lat * D2R) * cos(dec) * cos(h)
        return asin(s + c) / D2R
    }

    static func angDiffDeg(_ a: Double, _ b: Double) -> Double {
        let d = abs(a - b).truncatingRemainder(dividingBy: 360)
        return d > 180 ? 360 - d : d
    }

    /// Mirror of reachWindow in geo.ts (DECISIONS #795): half-widths in degrees of a window around the points that holds every
    /// position within distM of one of them, for a position inside [−90, 90] × [−180, 180] — the proof is in geo.ts. nil when no
    /// window proves anything (distM not in [0, πR), the window reaching a pole or the antimeridian, no finite point), and for a
    /// point shorter than [lon, lat]: the full scan reads it on every fix and fails there, as before the grid.
    static func reachWindow(_ pts: [[Double]], _ distM: Double) -> (dLat: Double, dLon: Double)? {
        guard distM >= 0, distM < Double.pi * R else { return nil }
        var minLat = Double.infinity, maxLat = -Double.infinity, maxAbsLon = -Double.infinity
        for p in pts {
            if p.count < 2 { return nil }
            let lon = p[0], lat = p[1]
            if !lat.isFinite || !lon.isFinite { continue }
            if lat < minLat { minLat = lat }
            if lat > maxLat { maxLat = lat }
            if abs(lon) > maxAbsLon { maxAbsLon = abs(lon) }
        }
        let dLat = distM / R / D2R
        let latMax = max(abs(minLat - dLat), abs(maxLat + dLat))
        guard latMax < 90 else { return nil }
        let k = sin(distM / (2 * R)) / cos(latMax * D2R)
        guard k < 1 else { return nil }
        let dLon = 2 * asin(k) / D2R
        guard maxAbsLon + dLon < 180 else { return nil }
        return (dLat, dLon)
    }

    static func samplePolyline(_ line: [[Double]], _ stepM: Double) -> [[Double]] {
        var out: [[Double]] = []
        for i in 0..<line.count {
            let a = line[i]
            out.append(a)
            if i == line.count - 1 { break }
            let b = line[i + 1]
            let segLen = haversineM(a[0], a[1], b[0], b[1])
            let n = Int(floor(segLen / stepM))
            if n >= 1 {
                for k in 1...n {
                    let f = (Double(k) * stepM) / segLen
                    if f >= 1 { break }
                    out.append([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
                }
            }
        }
        return out
    }
}

// MARK: - Texts (exact product copy — mirror of texts.ts)

enum Texts {
    /// S3, efterhalkan som märkt beta (DECISIONS #222, #524) — spegel av EFTERHALKA_TEXT i texts.ts.
    static let efterhalkaText = "Halkvakt tror: frysrisk framöver."
    /// Kandidatens betavarning (DECISIONS #562, #573) — spegel av KANDIDAT_TEXT i texts.ts.
    static let kandidatText = "Halkvakt tror: halka framöver."
    /// Småvägsröstens betavarning (DECISIONS #828) — spegel av SMAVAG_TEXT i texts.ts.
    static let smavagText = "Risk för halka på småvägarna framöver."
    /// A1 when the report names no ice, snow, frost, slush or slipperiness (SegmentMeta.halkaRapporterad is false) — spegel av
    /// HALKRISK_TEXT i texts.ts.
    static let halkriskText = "Risk för halka på vägen framför dig."

    /// A1 with the road's number when the data has one — spegel av halkaText i texts.ts (Bengt 25/11, DECISIONS #965).
    static func halkaText(rapporterad: Bool, road: String?) -> String {
        let on = roadPhrase(road)
        if on.isEmpty { return rapporterad ? "Varning: halka rapporterad på vägen framför dig." : halkriskText }
        return rapporterad ? "Varning: halka rapporterad\(on) framför dig." : "Risk för halka\(on) framför dig."
    }
    /// S with the road's number when the point file has one — spegel av smavagText i texts.ts (DECISIONS #965).
    static func smavagMedVag(_ road: String?) -> String {
        let on = roadPhrase(road)
        return on.isEmpty ? smavagText : "Risk för halka\(on) framöver."
    }

    /// V, viltrösten (docs/TROSKLAR-VILT.md §1, DECISIONS #1190) — spegel av viltstrackaText i texts.ts.
    static func viltstrackaText(_ road: String, _ kvarM: Double) -> String {
        "Många viltolyckor\(roadPhrase(road)) de närmaste \(Int((kvarM / 1000).rounded())) kilometerna."
    }

    /// " på E18" / " på väg 25" / "" när numret saknas.
    static func roadPhrase(_ road: String?) -> String {
        guard let r = road?.trimmingCharacters(in: .whitespaces), !r.isEmpty else { return "" }
        return r.first!.isLetter ? " på \(r)" : " på väg \(r)"
    }

    static func alertText(_ kind: HazardKind, _ distanceM: Double, _ speedLimitKmh: Int?,
                          _ step: AccidentStep? = nil, _ endTimeLocal: String? = nil,
                          _ bridge: Bool = false, _ road: String? = nil, _ art: String? = nil) -> String {
        switch kind {
        case .accident:
            // VAR, inte bara hur långt. "E18" läses "E arton"; blott nummer blir "olycka på
            // 25" — därför "väg 25" när numret saknar bokstav.
            let on = Texts.roadPhrase(road)
            let km = max(1, Int((distanceM / 1000).rounded()))
            switch step {
            case .early:
                let base = "Allvarlig olycka\(on) \(km) kilometer framför dig — stor påverkan på trafiken. "
                    + "Överväg annan väg."
                if let t = endTimeLocal { return "\(base) Beräknas röjd vid \(t)." }
                return base
            case .reminder:
                return "Sakta ner — olycksplats strax framför dig."
            case .late:
                return "Allvarlig olycka\(on) \(km) kilometer framför dig — stor påverkan. Sakta ner."
            case .none:
                return "Olycka rapporterad\(on) \(km) kilometer framför dig."
            }
        case .slippery_segment:
            return "Varning: halka rapporterad på vägen framför dig."
        case .icing_point:
            if bridge {
                // Bro (#38): säg VAD och ungefär VAR — föraren letar efter bron.
                let m = max(100, Int((distanceM / 100).rounded()) * 100)
                return "Frysrisk framöver — bro om \(m) meter."
            }
            return "Isrisk framöver — vägbanan nära noll grader."
        case .wildlife:
            // An animal reported right now, by its name when the report has one (DECISIONS #1190) — spegel av texts.ts.
            let namn = art?.trimmingCharacters(in: .whitespaces) ?? ""
            let djur = namn.isEmpty ? "djur" : namn
            return "\(djur.prefix(1).uppercased())\(djur.dropFirst()) vid vägen framöver."
        case .camera:
            if let limit = speedLimitKmh { return "Fartkamera om 500 meter. Gränsen är \(limit)." }
            return "Fartkamera om 500 meter."
        case .kandidat:
            return kandidatText
        case .smavag:
            return smavagText
        case .viltstracka:
            return ""   // needs the road and what is left: viltstrackaText, called by the engine
        }
    }
}

// MARK: - The grid (mirror of HazardGrid in engine.ts, DECISIONS #795)

/// One hazard list by grid cell, each cell's list ascending as the hazards came. A fix evaluates only its own cell's hazards.
struct HazardGrid {
    /// Cell size in degrees, latitude and longitude alike. Samma tal i engine.ts och Engine.kt (kontraktsgrinden).
    static let cellDeg = 0.05
    /// Metres added to every reach before its window is drawn. Samma tal i engine.ts och Engine.kt (kontraktsgrinden).
    static let marginM = 100.0
    /// A window wider than this many cells per point goes to the always-list. Samma tal i engine.ts och Engine.kt (kontraktsgrinden).
    static let maxCells = 4096.0
    /// Every hazard, ascending: what a fix outside the grid, and the test's full scan, evaluate.
    private(set) var all: [Int] = []
    private var cells: [Int: [Int]] = [:]
    private var always: [Int] = []

    /// Hazard i — added in ascending order — produces a candidate only within reachM of one of pts.
    mutating func add(_ i: Int, _ pts: [[Double]], _ reachM: Double) {
        all.append(i)
        guard let w = Geo.reachWindow(pts, reachM + HazardGrid.marginM),
              (2 * w.dLat / HazardGrid.cellDeg + 2) * (2 * w.dLon / HazardGrid.cellDeg + 2) <= HazardGrid.maxCells else {
            always.append(i)
            return
        }
        var prev: (Int, Int, Int, Int)? = nil
        for p in pts {
            let lon = p[0], lat = p[1]
            if !lat.isFinite || !lon.isFinite { continue }   // never within reach (reachWindow)
            let r0 = HazardGrid.index(lat - w.dLat), r1 = HazardGrid.index(lat + w.dLat)
            let c0 = HazardGrid.index(lon - w.dLon), c1 = HazardGrid.index(lon + w.dLon)
            if let q = prev, q == (r0, r1, c0, c1) { continue }   // same cells as the previous point
            prev = (r0, r1, c0, c1)
            for r in stride(from: r0, through: r1, by: 1) {
                for c in stride(from: c0, through: c1, by: 1) {
                    let key = HazardGrid.key(r, c)
                    if cells[key]?.last != i { cells[key, default: []].append(i) }
                }
            }
        }
    }

    /// The hazards that can produce a candidate at the fix, ascending; a fix outside [−90, 90] × [−180, 180] gets all of them.
    func near(_ lon: Double, _ lat: Double) -> [Int] {
        guard abs(lat) <= 90, abs(lon) <= 180 else { return all }
        let found = cells[HazardGrid.key(HazardGrid.index(lat), HazardGrid.index(lon))]
        if always.isEmpty { return found ?? always }
        guard let cell = found else { return always }
        var out: [Int] = []   // two ascending lists without common members
        out.reserveCapacity(cell.count + always.count)
        var a = 0, b = 0
        while a < cell.count || b < always.count {
            if b >= always.count || (a < cell.count && cell[a] < always[b]) { out.append(cell[a]); a += 1 } else { out.append(always[b]); b += 1 }
        }
        return out
    }

    private static func index(_ deg: Double) -> Int { Int((deg / cellDeg).rounded(.down)) }
    /// One number per cell, as in engine.ts (a clash would only add hazards to a cell).
    private static func key(_ r: Int, _ c: Int) -> Int { r * 65536 + c }
}

// MARK: - Engine (mirror of engine.ts state machine)

public final class AlertEngine {
    private let cfg: EngineConfig
    private struct Point { let id: String; let kind: HazardKind; let lon, lat: Double; let bearing: Double?; let meta: PointMeta }
    private struct Segment { let id: String; let meta: SegmentMeta; let samples: [[Double]]; let line: [[Double]]; let pa: [[Double]] }
    private struct Kandidat { let id: String; let points: [[Double]]; let segmentHazardId: String? }
    /// S (DECISIONS #844): one small road, and whether the line to the previous point exists (neighbours within smavagKordaMaxM).
    private struct Smavag { let id: String; let points: [[Double]]; let warn: [Int]; let linje: [Bool]; let road: String? }
    /// V (DECISIONS #1190): one wildlife stretch, with the metres along its line up to every point.
    private struct Viltstracka { let id: String; let road: String; let line: [[Double]]; let langs: [Double] }
    private var points: [Point] = []
    private var segments: [Segment] = []
    private var kandidater: [Kandidat] = []
    private var smavagar: [Smavag] = []
    private var smavagById: [String: Int] = [:]
    private var pointGrid = HazardGrid()
    private var segmentGrid = HazardGrid()
    private var kandidatGrid = HazardGrid()
    private var smavagGrid = HazardGrid()
    private var viltstrackor: [Viltstracka] = []
    private var viltGrid = HazardGrid()
    /// Test only (DECISIONS #795): evaluate every hazard on every fix, as before the grid. GridTests runs both paths side by side;
    /// their answers are the same by construction, so nothing else sets it.
    var bruteForce = false

    private var prevFix: Fix?
    private var lastHeadingDeg: Double?
    private var odometerM = 0.0
    private var lastSpokenT: Double?
    /// Vad som senast sades — spärren får bara tysta något som INTE är viktigare (#127).
    private var lastSpokenKind: HazardKind?
    /// V: when another kind of warning last spoke — the wildlife stretches wait viltVantaS after it.
    private var lastAnnatT: Double?
    /// V: the line the car follows now, marked or not, and the odometer when it came onto it (DECISIONS #1197).
    private var viltVid: String?
    private var viltVidOdoM = 0.0
    /// När kandidaten senast talade — taket räknas därifrån, oavsett sträcka (DECISIONS #606).
    private var lastKandidatT: Double?
    /// S, the road test (DECISIONS #844): the road the car followed on the last fixes and for how many fixes in a row, by id.
    private var smavagVag: String?
    private var smavagFixar = 0
    /// S: when and where the small-roads voice last spoke (DECISIONS #828).
    private var lastSmavagT: Double?
    private var lastSmavagOdoM = 0.0
    private var fired: [String: (t: Double, odo: Double)] = [:]
    /// Halkzonen (kort #360): whether two stretches are neighbours, per sorted id pair (the geometry does not change).
    private var zonGrannar: [String: Bool] = [:]
    /// Broarna, villkor 3 (DECISIONS #1101): när en bro senast talade — skyddsnätet räknas därifrån, vilken station det än gäller.
    private var lastBroT: Double?
    /// Broarna, villkor 4: vägtestets linjer per bro-id, varje linje rakt förlängd i båda ändar som A1:s.
    private var broPa: [String: [[[Double]]]] = [:]
    /// Broarna, villkor 5: om en bro ligger inom halkZonM från en sträcka, per bro och sträcka; geometrin ändras inte.
    private var broHalka: [String: Bool] = [:]

    private let slipperyInfo = Halkord.info
    private let slipperyStam = Halkord.stam

    public init(_ hazards: [Hazard], _ cfg: EngineConfig = EngineConfig()) {
        self.cfg = cfg
        ingest(hazards)
    }

    private func ingest(_ hazards: [Hazard]) {
        points = []
        segments = []
        kandidater = []
        smavagar = []
        smavagById = [:]
        pointGrid = HazardGrid()
        segmentGrid = HazardGrid()
        kandidatGrid = HazardGrid()
        smavagGrid = HazardGrid()
        viltstrackor = []
        viltGrid = HazardGrid()
        broPa = [:]
        for h in hazards {
            switch h {
            case .point(let id, let kind, let lon, let lat, let bearing, let meta):
                pointGrid.add(points.count, [[lon, lat]], reachOf(kind))
                points.append(Point(id: id, kind: kind, lon: lon, lat: lat, bearing: bearing, meta: meta))
                if kind == .icing_point, meta.bridge, meta.station != nil { broPa[id] = meta.lines.map { paLinje($0) } }
            case .segment(let id, let line, let meta):
                let samples = Geo.samplePolyline(line, cfg.segmentSampleM)
                segmentGrid.add(segments.count, samples, reachOf(.slippery_segment))
                segments.append(Segment(id: id, meta: meta, samples: samples, line: line, pa: paLinje(line)))
            case .kandidat(let id, let pts, let seg):
                kandidatGrid.add(kandidater.count, pts, reachOf(.kandidat))
                kandidater.append(Kandidat(id: id, points: pts, segmentHazardId: seg))
            case .smavag(let id, let pts, let warn, let road):
                let linje = pts.indices.map { k in
                    k > 0 && Geo.haversineM(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]) <= cfg.smavagKordaMaxM
                }
                smavagGrid.add(smavagar.count, Geo.samplePolyline(pts, cfg.segmentSampleM), reachOf(.smavag))
                smavagById[id] = smavagar.count
                smavagar.append(Smavag(id: id, points: pts, warn: warn, linje: linje, road: road))
            case .viltstracka(let id, let road, let line):
                var langs = [Double](repeating: 0, count: line.count)
                for k in stride(from: 1, to: line.count, by: 1) {
                    langs[k] = langs[k - 1] + Geo.haversineM(line[k - 1][0], line[k - 1][1], line[k][0], line[k][1])
                }
                viltGrid.add(viltstrackor.count, Geo.samplePolyline(line, cfg.segmentSampleM), reachOf(.viltstracka))
                viltstrackor.append(Viltstracka(id: id, road: road, line: line, langs: langs))
            }
        }
    }

    /// The grid's reach (DECISIONS #795), mirror of reachOf in engine.ts — the derivation is there. max(NaN, x) is NaN here (the
    /// NaN stands first), and NaN or infinity gives a reach no window bounds: always evaluated.
    private func reachOf(_ kind: HazardKind) -> Double {
        switch kind {
        case .camera: return cfg.cameraTriggerM
        case .accident: return cfg.accidentMaxAheadM
        case .icing_point, .wildlife, .slippery_segment, .kandidat: return max(cfg.leadMaxM, EngineConfig().leadMaxM)
        // S: the road test needs a line within smavagPaM, and every point of a line lies within half a sample step of a sample.
        case .smavag: return cfg.smavagPaM + cfg.segmentSampleM
        case .viltstracka: return cfg.viltPaM + cfg.segmentSampleM   // V: the same
        }
    }

    /// Halkzonen (#360): the two stretches' lines lie within halkZonM — measured line to line by the route filter, the same
    /// function as engine/src/rutfilter.ts. Cached per pair.
    private func grannar(_ a: Segment, _ b: Segment) -> Bool {
        let nyckel = a.id < b.id ? "\(a.id)|\(b.id)" : "\(b.id)|\(a.id)"
        if let v = zonGrannar[nyckel] { return v }
        let v = !RouteFilter.alongRoute([.segment(id: b.id, line: b.line, meta: b.meta)], a.line, marginM: cfg.halkZonM).isEmpty
        zonGrannar[nyckel] = v
        return v
    }

    /// Swap the hazard set mid-drive (fresh snapshot) WITHOUT losing memory: odometer,
    /// heading, cooldown clock and the fired-map survive, so the guard never re-announces
    /// something it just said. Ids are stable across snapshots; entries for vanished ids
    /// are kept on purpose (flicker-out/in must still obey the repeat rules).
    public func updateHazards(_ hazards: [Hazard]) { ingest(hazards) }

    public func step(_ fix: Fix) -> Alert? {
        // GPS-kvalitet: a position this uncertain is not a car's GPS position. Dropped before anything is remembered.
        if (fix.accuracyM ?? 0) > cfg.maxAccuracyM { return nil }
        let (speedKmhOpt, headingOpt) = kinematics(fix)
        if let p = prevFix { odometerM += Geo.haversineM(p.lon, p.lat, fix.lon, fix.lat) }
        prevFix = fix
        if let h = headingOpt { lastHeadingDeg = h }

        guard let speedKmh = speedKmhOpt, speedKmh >= cfg.minSpeedKmh else { return nil }
        // Ej bil: faster than any car on a Swedish road, or higher than any Swedish road ⇒ a plane or a fast train. Silent.
        if speedKmh > cfg.maxSpeedKmh || (fix.altitudeM ?? 0) > cfg.maxAltitudeM { return nil }
        guard let heading = lastHeadingDeg else { return nil }

        let speedMps = speedKmh * 1000 / 3600
        let leadM = min(cfg.leadMaxM, max(cfg.leadMinM, speedMps * cfg.warnLeadS))

        // `alertKey` is what the repeat rules remember — normally the hazard id, but a SERIOUS
        // accident owns two voice slots ("<id>#early" / "<id>#near") so the 2 km reminder is not
        // swallowed by the suppression following the 10 km call (DECISIONS #28). Internal only:
        // the emitted Alert keeps its hazardId, so the shared vector log shape is unchanged.
        struct Candidate {
            let id: String; let kind: HazardKind; let distM: Double; let limit: Int?
            var alertKey: String; var step: AccidentStep? = nil; var endTimeLocal: String? = nil
            var bridge: Bool = false
            var road: String? = nil
            var beta: Bool = false
            var art: String? = nil
        }
        var candidates: [Candidate] = []

        // The grid (DECISIONS #795), mirror of step in engine.ts: only the hazards whose reach holds the fix, in the full scan's order.
        // There a NaN lead lets a stretch speak at any distance and sends the stretches to the full scan; here a stretch tests
        // `b <= leadM`, which NaN never passes, but the rule is kept so the three ports stay one algorithm.
        let allStretches = bruteForce || leadM.isNaN
        // S, the road test (DECISIONS #844): which small road the car follows, before any of its warning points may speak.
        smavagPa(fix, heading)
        for i in (bruteForce ? pointGrid.all : pointGrid.near(fix.lon, fix.lat)) {
            let p = points[i]
            let (ahead, distM) = isAhead(fix, heading, p.lon, p.lat)
            if !ahead { continue }
            switch p.kind {
            case .camera:
                if distM > cfg.cameraTriggerM { continue }
                // Trafikverkets Bearing = riktningen kameran TITTAR, rakt MOT trafiken den
                // fotograferar. Övervakad färdriktning = bearing + 180° (Bengts mätning E4 2/9).
                if let b = p.bearing,
                   Geo.angDiffDeg((b + 180).truncatingRemainder(dividingBy: 360), heading) > cfg.cameraBearingToleranceDeg { continue }
                candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM,
                                            limit: p.meta.speedLimitKmh, alertKey: p.id))
            case .accident:
                // A3 grading (DECISIONS #28): mild keeps the old single line; serious speaks
                // early (routing decision, exits remain) and again inside 2 km (speed only).
                // Joined the road inside 2 km? Then no early call was heard, so speak LATE copy:
                // same facts, no reroute advice that can no longer be acted on.
                if distM <= cfg.accidentMaxAheadM {
                    let sev = p.meta.severityCode
                    let serious = sev != nil && sev! >= cfg.accidentSeriousMinSeverity
                    if !serious {
                        candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM,
                                                    limit: nil, alertKey: p.id, road: p.meta.road))
                    } else if distM <= cfg.accidentNearM {
                        let earlySpoken = fired["\(p.id)#early"] != nil
                        candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM, limit: nil,
                                                    alertKey: "\(p.id)#near",
                                                    step: earlySpoken ? .reminder : .late,
                                                    endTimeLocal: p.meta.endTimeLocal, road: p.meta.road))
                    } else if fired["\(p.id)#early"] == nil {
                        // The early call is ONE-SHOT per hazard (#211, 20/9): rule 2 would re-arm it
                        // after 10 min + 5 km, which a slow approach passes before 2 km. Exactly two.
                        candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM, limit: nil,
                                                    alertKey: "\(p.id)#early", step: .early,
                                                    endTimeLocal: p.meta.endTimeLocal, road: p.meta.road))
                    }
                }
            case .icing_point:
                if p.meta.bridge, let station = p.meta.station {
                    if broTalar(fix, heading, p.id, p.meta, distM, leadM) {
                        candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM, limit: nil, alertKey: "bro@\(station)",
                                                    bridge: true, road: p.meta.road))
                    }
                    continue
                }
                // Broar (#38): brobanan fryser först — närmaste station på +3 räcker.
                if let t = p.meta.surfaceTempC, t <= (p.meta.bridge ? 3 : 1), p.meta.moisture {
                    if distM <= leadM {
                        candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM, limit: nil, alertKey: p.id,
                                                    bridge: p.meta.bridge, road: p.meta.road))
                    }
                } else if !p.meta.bridge, let t = p.meta.surfaceTempC, let rainH = p.meta.rainH, let fall30 = p.meta.fall30C,
                          t >= cfg.efterhalkaYtaMinC, t <= cfg.efterhalkaYtaMaxC,
                          fall30 >= cfg.efterhalkaFall30C, rainH <= cfg.efterhalkaRegnH, distM <= leadM {
                    // S3 — efterhalkan som märkt beta (DECISIONS #222, #524), spegel av engine.ts: +1…+3 °C, fallit snabbt
                    // efter regn inom 2 h. Bara stationer — broarna behåller sin +3-regel.
                    candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM, limit: nil, alertKey: p.id, beta: true))
                }
            case .wildlife:
                if p.meta.active, distM <= leadM {
                    candidates.append(Candidate(id: p.id, kind: p.kind, distM: distM, limit: nil, alertKey: p.id, art: p.meta.art))
                }
            case .slippery_segment, .kandidat, .smavag, .viltstracka:
                continue
            }
        }
        for i in (allStretches ? segmentGrid.all : segmentGrid.near(fix.lon, fix.lat)) {
            let s = segments[i]
            if !halkig(s.meta) { continue }
            var best: Double?
            for pt in s.samples {
                let (ahead, distM) = isAhead(fix, heading, pt[0], pt[1])
                if ahead && (best == nil || distM < best!) { best = distM }
            }
            if let b = best, b <= leadM, paHalkan(fix, heading, s.pa) {
                candidates.append(Candidate(id: s.id, kind: .slippery_segment, distM: b, limit: nil, alertKey: s.id))
            }
        }
        // Kandidaten (DECISIONS #562, #577), spegel av evaluateKandidat i engine.ts: the rule lives in the database, so no
        // threshold here — only the corridor and the lead over the stretch's points. One key per stretch.
        for i in (allStretches ? kandidatGrid.all : kandidatGrid.near(fix.lon, fix.lat)) {
            let k = kandidater[i]
            var best: Double?
            for pt in k.points {
                let (ahead, distM) = isAhead(fix, heading, pt[0], pt[1])
                if ahead && (best == nil || distM < best!) { best = distM }
            }
            // (c), DECISIONS #581: tyst i kandidatEfterHalkaS efter att samma sträckas halkvarning (A1) talat.
            if let s = k.segmentHazardId, let a1 = fired[s], fix.t - a1.t < cfg.kandidatEfterHalkaS { continue }
            // Taket, DECISIONS #606: högst en kandidat per kandidatTakS, vilken sträcka det än gäller.
            if let lk = lastKandidatT, fix.t - lk < cfg.kandidatTakS { continue }
            if let b = best, b <= leadM {
                candidates.append(Candidate(id: k.id, kind: .kandidat, distM: b, limit: nil, alertKey: k.id, beta: true))
            }
        }
        // S — småvägsröstens betavarning (DECISIONS #828, #844), spegel av evaluateSmavag i engine.ts: only the road the car follows
        // may speak, with K's corridor and lead over its warning points; then silent until both smavagTystS and smavagTystM passed.
        if let vag = smavagVag, smavagFixar >= cfg.smavagPaFixar,
           lastSmavagT.map({ fix.t - $0 >= cfg.smavagTystS && odometerM - lastSmavagOdoM >= cfg.smavagTystM }) ?? true,
           let i = smavagById[vag] {
            let v = smavagar[i]
            var best: Double?
            for j in v.warn where j >= 0 && j < v.points.count {
                let (ahead, distM) = isAhead(fix, heading, v.points[j][0], v.points[j][1])
                if ahead && distM <= leadM && (best == nil || distM < best!) { best = distM }
            }
            if let b = best {
                candidates.append(Candidate(id: v.id, kind: .smavag, distM: b, limit: nil, alertKey: v.id, beta: true))
            }
        }
        if let v = viltstrackan(fix, heading) {
            candidates.append(Candidate(id: v.id, kind: .viltstracka, distM: v.kvarM, limit: nil, alertKey: v.id, road: v.road))
        }
        if candidates.isEmpty { return nil }

        let rearmed: ((t: Double, odo: Double)) -> Bool = { f in
            fix.t - f.t >= self.cfg.repeatMinS && self.odometerM - f.odo >= self.cfg.repeatMinM
        }
        var eligible: [Candidate] = []
        for c in candidates {
            if let f = fired[c.alertKey], !rearmed(f) { continue }
            // Broarna, villkor 3: en fara per station, tyst i broStationTystS utöver upprepningsregeln.
            if let f = fired[c.alertKey], c.alertKey.hasPrefix("bro@"), fix.t - f.t < cfg.broStationTystS { continue }
            // Halkzonen (kort #360, DECISIONS #621, #624): a neighbour stretch within halkZonM spoke and is not re-armed.
            if c.kind == .slippery_segment, let a = segments.first(where: { $0.id == c.id }),
               segments.contains(where: { s in
                   s.id != c.id && (fired[s.id].map { !rearmed($0) } ?? false) && grannar(a, s)
               }) { continue }
            eligible.append(c)
        }
        if eligible.isEmpty { return nil }

        let win = eligible.sorted {
            if $0.kind.priority != $1.kind.priority { return $0.kind.priority < $1.kind.priority }
            if $0.distM != $1.distM { return $0.distM < $1.distM }
            return $0.alertKey < $1.alertKey
        }[0]

        // Regel 1b: PRIORITETSMEDVETEN spärr (#127). Får bara kasta en vinnare vars prioritet
        // inte är högre än det senast sagda. Is får avbryta en kamera; en kamera aldrig is.
        if let last = lastSpokenT, fix.t - last < cfg.globalCooldownS {
            let lastP = lastSpokenKind?.priority ?? Int.max
            if win.kind.priority >= lastP { return nil }
        }

        lastSpokenT = fix.t
        lastSpokenKind = win.kind
        if win.kind != .viltstracka { lastAnnatT = fix.t }
        if win.kind == .kandidat { lastKandidatT = fix.t }
        if win.alertKey.hasPrefix("bro@") { lastBroT = fix.t }
        if win.kind == .smavag { lastSmavagT = fix.t; lastSmavagOdoM = odometerM }
        fired[win.alertKey] = (fix.t, odometerM)
        let segMeta = win.kind == .slippery_segment ? segments.first(where: { $0.id == win.id })?.meta : nil
        let smavagRoad = win.kind == .smavag ? smavagById[win.id].map { smavagar[$0].road } ?? nil : nil
        let text: String
        if win.beta && win.kind == .icing_point {
            text = Texts.efterhalkaText
        } else if let m = segMeta {
            text = Texts.halkaText(rapporterad: m.halkaRapporterad, road: m.road)
        } else if win.kind == .smavag {
            text = Texts.smavagMedVag(smavagRoad)
        } else if win.kind == .viltstracka {
            text = Texts.viltstrackaText(win.road ?? "", win.distM)
        } else {
            text = Texts.alertText(win.kind, win.distM, win.limit, win.step, win.endTimeLocal, win.bridge, win.road, win.art)
        }
        return Alert(t: fix.t, hazardId: win.id, kind: win.kind, distanceM: Int(win.distM.rounded()), text: text,
                     step: win.step, beta: win.beta)
    }

    public func run(_ trace: [Fix]) -> [Alert] { trace.compactMap { step($0) } }

    /// Broarna, den nya regeln (DECISIONS #1101, #1106, #1107), spegel av evaluateBro i engine.ts. Publiceringen har avgjort att bron
    /// talar, så motorn lägger bara till vägtestet på brons linjer (villkor 4), skyddsnätet (villkor 3; nyckeln per station sätts av
    /// anroparen) och tystnaden nära en sträcka som rösten räknar som varnad (villkor 5): en vars halkvarning inte har släppts, eller
    /// en hal sträcka som halkzonen tystar med den (kort #360).
    private func broTalar(_ fix: Fix, _ heading: Double, _ id: String, _ meta: PointMeta, _ distM: Double, _ leadM: Double) -> Bool {
        if !(distM <= leadM) { return false }
        let pa4 = (broPa[id] ?? []).contains { pa in
            stride(from: 1, to: pa.count, by: 1).contains { k in
                let a = pa[k - 1], b = pa[k]
                guard Geo.distToSegmentM(fix.lon, fix.lat, a[0], a[1], b[0], b[1]) <= cfg.broPaM else { return false }
                let r = Geo.bearingDeg(a[0], a[1], b[0], b[1])
                return min(Geo.angDiffDeg(r, heading), Geo.angDiffDeg((r + 180).truncatingRemainder(dividingBy: 360), heading)) <= cfg.broPaGrader
            }
        }
        if !pa4 { return false }
        if let lb = lastBroT, fix.t - lb < cfg.broTakS { return false }
        let varnade = segments.filter { s in
            guard let g = fired[s.id] else { return false }
            return !(fix.t - g.t >= cfg.repeatMinS && odometerM - g.odo >= cfg.repeatMinM)
        }
        if !varnade.isEmpty {
            // Brons linje mot sträckan först (billigt: brons linje är kort), grannprovet bara för sträckorna vid bron. Spegel av
            // engine.ts; samma utfall som i omvänd ordning, utan de långa stegen (Fable 11/12).
            for s in segments {
                let sjalv = varnade.contains(where: { $0.id == s.id })
                if !sjalv && !halkig(s.meta) { continue }
                let nyckel = "\(id)|\(s.id)"
                let nara = broHalka[nyckel] ?? meta.lines.contains { l in
                    l.count > 1 && !RouteFilter.alongRoute([.segment(id: s.id, line: s.line, meta: s.meta)], l, marginM: cfg.halkZonM).isEmpty
                }
                broHalka[nyckel] = nara
                if nara && (sjalv || varnade.contains(where: { grannar(s, $0) })) { return false }
            }
        }
        return true
    }

    /// Om en sträcka rapporterar halka och alltså får tala (A1): klass 2 eller sämre, eller ett halkord. Spegel av halkig i engine.ts;
    /// prövas per sträcka och av villkor 5, som behöver de sträckor halkzonen tystar.
    private func halkig(_ m: SegmentMeta) -> Bool {
        (m.code ?? 0) >= 2 || m.info.contains { info in
            let r = NSRange(info.startIndex..., in: info)
            return slipperyInfo.firstMatch(in: info, range: r) != nil || slipperyStam.firstMatch(in: info, range: r) != nil
        }
    }

    /// A1, the road test, mirror of paLinje in engine.ts: the stretch's break points without repeats, with one point added before the
    /// first and one after the last, straight on along the first and the last line as far as the longest lead. Fewer than two
    /// different points give no line, and such a stretch never speaks.
    private func paLinje(_ line: [[Double]]) -> [[Double]] {
        var pts: [[Double]] = []
        for p in line {
            if let f = pts.last, f[0] == p[0], f[1] == p[1] { continue }
            pts.append(p)
        }
        if pts.count < 2 { return [] }
        func ut(_ a: [Double], _ b: [Double]) -> [Double] {
            let k = reachOf(.slippery_segment) / Geo.haversineM(a[0], a[1], b[0], b[1])
            return [a[0] + (a[0] - b[0]) * k, a[1] + (a[1] - b[1]) * k]
        }
        return [ut(pts[0], pts[1])] + pts + [ut(pts[pts.count - 1], pts[pts.count - 2])]
    }

    /// A1, the road test, mirror of paHalkan in engine.ts: the car is on the stretch's road when the fix lies within halkaPaM of one
    /// of its lines (the stretch and its two ends drawn straight on) and the heading is at most halkaPaGrader from that line's
    /// direction, either way. The corridor alone let a stretch on another road speak (Skeppsbron 24/11).
    private func paHalkan(_ fix: Fix, _ heading: Double, _ pa: [[Double]]) -> Bool {
        for k in stride(from: 1, to: pa.count, by: 1) {
            let a = pa[k - 1], b = pa[k]
            if !(Geo.distToSegmentM(fix.lon, fix.lat, a[0], a[1], b[0], b[1]) <= cfg.halkaPaM) { continue }
            let r = Geo.bearingDeg(a[0], a[1], b[0], b[1])
            if min(Geo.angDiffDeg(r, heading), Geo.angDiffDeg((r + 180).truncatingRemainder(dividingBy: 360), heading)) <= cfg.halkaPaGrader {
                return true
            }
        }
        return false
    }

    /// S, the road test (DECISIONS #844), mirror of smavagPa in engine.ts: the nearest straight line between two neighbouring points
    /// of any small road within smavagPaM of the fix and within smavagPaGrader of its direction, either way. The same road on
    /// consecutive fixes counts up; another road, or none, starts over. Ascending road and point order; a strictly nearer line wins.
    private func smavagPa(_ fix: Fix, _ heading: Double) {
        var bestId: String?
        var bestD = Double.infinity
        for i in (bruteForce ? smavagGrid.all : smavagGrid.near(fix.lon, fix.lat)) {
            let v = smavagar[i]
            for k in stride(from: 1, to: v.points.count, by: 1) where v.linje[k] {
                let a = v.points[k - 1], b = v.points[k]
                let d = Geo.distToSegmentM(fix.lon, fix.lat, a[0], a[1], b[0], b[1])
                if !(d <= cfg.smavagPaM) || !(d < bestD) { continue }
                let r = Geo.bearingDeg(a[0], a[1], b[0], b[1])
                if min(Geo.angDiffDeg(r, heading), Geo.angDiffDeg((r + 180).truncatingRemainder(dividingBy: 360), heading)) > cfg.smavagPaGrader {
                    continue
                }
                bestId = v.id; bestD = d
            }
        }
        if let b = bestId, b == smavagVag { smavagFixar += 1 } else { smavagVag = bestId; smavagFixar = bestId == nil ? 0 : 1 }
    }

    /// V — viltrösten (docs/TROSKLAR-VILT.md, DECISIONS #1190), mirror of evaluateViltstracka in engine.ts: the stretch with the
    /// nearest line that passes the road test, while the sun is down and at least viltMinKvarM is left in the driving direction.
    /// A line without a road number wins but never speaks, and the stretch must have been followed for viltFoljtM (#1197).
    private func viltstrackan(_ fix: Fix, _ heading: Double) -> (id: String, road: String, kvarM: Double)? {
        var best: (id: String, road: String, kvarM: Double)?
        var bestD = Double.infinity
        for i in (bruteForce ? viltGrid.all : viltGrid.near(fix.lon, fix.lat)) {
            let v = viltstrackor[i]
            for k in stride(from: 1, to: v.line.count, by: 1) {
                let a = v.line[k - 1], b = v.line[k]
                let d = Geo.distToSegmentM(fix.lon, fix.lat, a[0], a[1], b[0], b[1])
                if !(d <= cfg.viltPaM) || !(d < bestD) { continue }
                let r = Geo.bearingDeg(a[0], a[1], b[0], b[1])
                let framat = Geo.angDiffDeg(r, heading) <= cfg.viltPaGrader
                if !framat && Geo.angDiffDeg((r + 180).truncatingRemainder(dividingBy: 360), heading) > cfg.viltPaGrader { continue }
                let vid = v.langs[k - 1] + Geo.andelLangs(fix.lon, fix.lat, a[0], a[1], b[0], b[1]) * (v.langs[k] - v.langs[k - 1])
                best = (v.id, v.road, framat ? v.langs[v.langs.count - 1] - vid : vid)
                bestD = d
            }
        }
        if best?.id != viltVid { viltVid = best?.id; viltVidOdoM = odometerM }
        guard let h = best, !h.road.isEmpty, odometerM - viltVidOdoM >= cfg.viltFoljtM, h.kvarM >= cfg.viltMinKvarM else { return nil }
        guard let utcS = fix.utcS else { return nil }
        if let la = lastAnnatT, fix.t - la < cfg.viltVantaS { return nil }
        if let f = fired[h.id], fix.t - f.t < cfg.viltUpprepaS || h.kvarM < cfg.viltUpprepaKvarM { return nil }
        guard Geo.solhojdDeg(utcS, fix.lon, fix.lat) < cfg.viltSolGrader else { return nil }
        return h
    }

    private func kinematics(_ fix: Fix) -> (Double?, Double?) {
        var speedKmh = fix.speedKmh
        var headingDeg = fix.headingDeg
        if let p = prevFix {
            let dt = fix.t - p.t
            let dM = Geo.haversineM(p.lon, p.lat, fix.lon, fix.lat)
            if speedKmh == nil && dt > 0 { speedKmh = dM / dt * 3.6 }
            if headingDeg == nil && dM >= 5 { headingDeg = Geo.bearingDeg(p.lon, p.lat, fix.lon, fix.lat) }
        }
        return (speedKmh, headingDeg)
    }

    private func isAhead(_ fix: Fix, _ heading: Double, _ lon: Double, _ lat: Double, nearM: Double = 30) -> (Bool, Double) {
        let distM = Geo.haversineM(fix.lon, fix.lat, lon, lat)
        if distM < nearM { return (true, distM) }
        let ahead = Geo.angDiffDeg(Geo.bearingDeg(fix.lon, fix.lat, lon, lat), heading) <= cfg.corridorHalfAngleDeg
        return (ahead, distM)
    }
}
