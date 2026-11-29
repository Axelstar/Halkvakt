// PROVKÖRNINGEN (DECISIONS #989): en påhittad resa förbi påhittade faror, för att se och höra vad föraren får utan en bil.
// Bara i TestFlight-byggen, och startad för hand under Betatest. Den kör sin egen motor över sina egna faror och säger
// varningarna genom samma röst och samma banner som en riktig resa, så att bilens skärm (CarPlay) går att pröva i Apples
// CarPlay Simulator.
//
// Den går INTE genom vakten: ingen räknare, ingen historik, inget facit, ingen sparad resa, ingen kommun och ingen plats.
// Ingenting lämnar telefonen, och telefonens riktiga position används inte. En egen platslyssnare hålls igång bara för att
// iOS ska låta appen leva när bilens skärm visar något annat (kartan); dess lägen läses aldrig.
import CoreLocation
import Foundation
import HalkvaktEngine
import Observation

@MainActor
@Observable
final class Provkorning {
    static let shared = Provkorning()

    struct Replik: Identifiable, Equatable {
        let id = UUID()
        let t: Date
        let text: String
    }

    /// En provkörning pågår. Bilens skärm och Betatest läser den.
    private(set) var aktiv = false
    /// Var den påhittade bilen är, och farorna längs den påhittade vägen: det bilens skärm räknar Nära dig ur.
    private(set) var plats: (lon: Double, lat: Double)?
    private(set) var faror: [Hazard] = []
    private(set) var sagt: [Replik] = []
    /// Sekunder kvar, för raden under Betatest.
    private(set) var kvarS = 0

    @ObservationIgnored private var uppgift: Task<Void, Never>?
    @ObservationIgnored private let vaken = CLLocationManager()

    private init() {}

    /// Resan: rakt norrut i 90 km/h i fem minuter, 7,5 km. En halksträcka, en fartkamera och en frysrisk vid vägen.
    private static let start = (lon: 15.0, lat: 58.0)
    private static let fartMs = 25.0
    private static let langdS = 300
    private static func lat(_ m: Double) -> Double { start.lat + m / 111_320 }
    private static let banansFaror: [Hazard] = [
        .segment(id: "prov:halka", line: [[start.lon, lat(1200)], [start.lon, lat(3200)]], meta: SegmentMeta(code: 2, info: ["Is"], road: "E4")),
        .point(id: "prov:kamera", kind: .camera, lon: start.lon, lat: lat(4700), bearing: 180, meta: PointMeta(speedLimitKmh: 90)),
        .point(id: "prov:frysrisk", kind: .icing_point, lon: start.lon, lat: lat(6600), bearing: nil,
               meta: PointMeta(surfaceTempC: -0.5, moisture: true)),
    ]

    func starta() {
        guard Platsord.testbygge, !aktiv else { return }
        // Bilens skärm startar den riktiga vakten när den ansluts. Den stängs, så att bara provkörningen talar.
        if GuardManager.shared.running { GuardManager.shared.stop() }
        aktiv = true
        sagt = []
        faror = Self.banansFaror
        plats = Self.start
        kvarS = Self.langdS
        vaken.allowsBackgroundLocationUpdates = true
        vaken.pausesLocationUpdatesAutomatically = false
        vaken.startUpdatingLocation()
        let motor = AlertEngine(faror, EngineConfig.withPrefs())
        uppgift = Task { [weak self] in
            for s in 0..<Self.langdS {
                guard let self, !Task.isCancelled else { return }
                let lat = Self.lat(Self.fartMs * Double(s))
                self.plats = (Self.start.lon, lat)
                self.kvarS = Self.langdS - s
                let fix = Fix(t: Date.now.timeIntervalSince1970, lon: Self.start.lon, lat: lat, speedKmh: Self.fartMs * 3.6,
                              headingDeg: 0, altitudeM: 30, accuracyM: 5)
                if let varning = motor.step(fix) {
                    self.sagt.append(Replik(t: .now, text: varning.text))
                    SpeechService.shared.speak(varning.text)
                    Task { await HeadsUpService.shared.show(varning) }
                }
                try? await Task.sleep(for: .seconds(1))
            }
            self?.stoppa()
        }
    }

    func stoppa() {
        uppgift?.cancel()
        uppgift = nil
        vaken.stopUpdatingLocation()
        aktiv = false
        plats = nil
        faror = []
        kvarS = 0
    }
}
