import XCTest
@testable import HalkvaktEngine

// The self-start log on the phone: what woke the app, when, whether the speed check passed, how long the probe took and why
// a wake did not start the guard. Rolling, at most `Sjalvstartslogg.max` lines, and never a position.
final class SjalvstartsloggTests: XCTestCase {
    func testTheLogRollsAndKeepsTheNewest() {
        var logg = Sjalvstartslogg()
        for i in 0..<(Sjalvstartslogg.max + 5) { logg.lagg(.init(t: Double(i), vad: .vaknade, vag: .forflyttning)) }
        XCTAssertEqual(logg.rader.count, Sjalvstartslogg.max)
        XCTAssertEqual(logg.rader.first?.t, 5)
        XCTAssertEqual(logg.rader.last?.t, Double(Sjalvstartslogg.max + 4))
    }

    func testTheTextATesterCopies() {
        var logg = Sjalvstartslogg()
        let t0 = 1_764_870_000.0   // 4/12 2025 17:40 UTC
        logg.lagg(.init(t: t0, vad: .vaknade, vag: .staket))
        logg.lagg(.init(t: t0 + 91, vad: .ingenBilfart, vag: .staket, provS: 91, lagen: 60, exakta: 52, bastaRad: 3))
        logg.lagg(.init(t: t0 + 91, vad: .staketLagt, orsak: "efter prov"))
        logg.lagg(.init(t: t0 + 240, vad: .avbojd, vag: .forflyttning, orsak: "vila"))
        logg.lagg(.init(t: t0 + 300, vad: .vaknade, vag: .staket))
        logg.lagg(.init(t: t0 + 341, vad: .startade, vag: .staket, provS: 41, lagen: 30, exakta: 30, bastaRad: 5))
        logg.lagg(.init(t: t0 + 400, vad: .staketInte, orsak: "taket, 3 på 30 min"))
        XCTAssertEqual(logg.text(zon: TimeZone(identifier: "UTC")!), """
        4/12 17:40:00 vaknade · staket
        4/12 17:41:31 ingen bilfart · staket · prov 91 s · 60 lägen, 52 exakta, bästa rad 3
        4/12 17:41:31 staket lagt · efter prov
        4/12 17:44:00 avböjd · förflyttning · vila
        4/12 17:45:00 vaknade · staket
        4/12 17:45:41 startade · staket · prov 41 s · 30 lägen, 30 exakta, bästa rad 5
        4/12 17:46:40 staket inte lagt · taket, 3 på 30 min
        """)
    }

    /// The file holds what the text shows and nothing more: no coordinate, no speed series, no distance.
    func testTheFileCarriesNoPosition() throws {
        var logg = Sjalvstartslogg()
        logg.lagg(.init(t: 1000, vad: .startade, vag: .staket, provS: 41, lagen: 30, exakta: 30, bastaRad: 5))
        let json = String(decoding: try JSONEncoder().encode(logg), as: UTF8.self)
        for ord in ["lat", "lon", "coord", "kmh", "speed", "meter", "dist"] {
            XCTAssertFalse(json.localizedCaseInsensitiveContains(ord), "\(ord) in \(json)")
        }
        XCTAssertEqual(try JSONDecoder().decode(Sjalvstartslogg.self, from: Data(json.utf8)), logg)
    }
}
