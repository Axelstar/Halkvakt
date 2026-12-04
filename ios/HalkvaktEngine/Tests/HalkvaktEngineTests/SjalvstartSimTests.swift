// The self-start rule against whole trips: does the guard start, and how late? Deterministic, 1 Hz, speeds in km/h.
//
// The probe (Fartkollen) and the fence rule (Staketet) are the real ones. What wakes the probe is a MODEL of GuardManager and
// iOS, written out so it can be argued with:
//   * a fence wake comes when the phone is `firstWakeM` from where the fence was laid, `fordrojningS` after it got there: the
//     parking fence is 150 m (GuardManager.parkingRadiusM) and iOS reports an exit some way outside it, after 1-5 minutes by
//     Apple's word (iOS reports later than this, never earlier, so `fordrojningS` 0 is the best case);
//   * a significant location change comes when the phone is `nextWakeM` from the last wake (about 500 m), and a probe that gave
//     up holds it back for the rest (Staketet.vilaS, 5 min);
//   * `.fore`, the rule before 4/12: the parking fence fires once, and only significant location changes follow;
//   * `.omstaket` (R1, the self-start analysis 4/12): a wake that does not start the guard lays a new fence where the phone is
//     (Staketet.nytt: at most three in 30 minutes), and a fence wake is not held back by the rest (Staketet.avbojer).
import XCTest
@testable import HalkvaktEngine

final class SjalvstartSimTests: XCTestCase {
    static let firstWakeM = 200.0, nextWakeM = 500.0

    /// One second of a trip: the true speed, and what the phone says (nil = a poor fix or no speed of its own).
    struct Sec { let trueKmh: Double; let fixKmh: Double? }
    struct Result: Equatable { let startS: Int?; let startM: Int; let gpsS: Int; let probes: Int; var fences = 0 }
    enum Modell { case fore, omstaket }

    // ── Building blocks ──
    static func hold(_ kmh: Double, _ s: Int) -> [Double] { Array(repeating: kmh, count: s) }
    static func ramp(_ from: Double, _ to: Double, _ s: Int) -> [Double] { (1...s).map { from + (to - from) * Double($0) / Double(s) } }
    static func times(_ n: Int, _ part: [Double]) -> [Double] { (0..<n).flatMap { _ in part } }
    static func good(_ v: [Double]) -> [Sec] { v.map { Sec(trueKmh: $0, fixKmh: $0) } }

    // ── The profiles ──
    /// (a) City: the car park at walking pace for a minute, then streets with red lights. The first three greens reach 42 km/h
    /// for only three seconds; after that 48 km/h for fifteen.
    static let cityCar = good(hold(6, 60)
        + times(3, ramp(0, 42, 10) + hold(42, 3) + ramp(42, 0, 8) + hold(0, 30))
        + times(6, ramp(0, 48, 12) + hold(48, 15) + ramp(48, 0, 9) + hold(0, 25)))
    /// (b) Twenty seconds out of the drive, three minutes of 30 zone with one stop, then a 70 road.
    static let thirtyZoneThenSeventy = good(hold(8, 20) + ramp(8, 30, 6) + hold(30, 80) + ramp(30, 0, 6) + hold(0, 10)
        + ramp(0, 30, 8) + hold(30, 70) + ramp(30, 70, 12) + hold(70, 600))
    /// (c) Five minutes of queue (stop and go, 12 km/h at most), then normal driving.
    static let queueThenDriving = good(times(15, ramp(0, 12, 4) + hold(12, 6) + ramp(12, 0, 4) + hold(0, 6))
        + ramp(0, 50, 12) + hold(50, 60) + ramp(50, 70, 8) + hold(70, 600))
    /// (c2) The whole trip in a 30 zone: never above 32 km/h. Twenty minutes.
    static let onlyThirtyZone = good(hold(8, 20) + times(12, ramp(0, 32, 8) + hold(32, 70) + ramp(32, 0, 7) + hold(0, 15)))
    /// (c3) A 40 road driven at the limit: the phone says 38–41, never five seconds in a row at 40 or more. Twenty minutes.
    static let fortyRoadAtTheLimit = good(hold(8, 20) + ramp(8, 39, 10) + times(240, [39, 40, 41, 40, 38]))
    /// (d) Commuter on a bicycle, 15–25 km/h with a stop at every fourth minute. Thirty minutes.
    static let commuterCyclist = good(times(8, ramp(0, 20, 8) + hold(20, 60) + ramp(20, 25, 5) + hold(25, 60) + ramp(25, 15, 5)
        + hold(15, 60) + ramp(15, 0, 5) + hold(0, 22)))
    /// (e) E-bike at a steady 25 km/h. Thirty minutes.
    static let eBike = good(ramp(0, 25, 6) + hold(25, 1794))
    /// (f) Road cyclist, 30–38 km/h, with one downhill at 45 km/h for twenty seconds after ten minutes. Thirty minutes.
    static let roadCyclist = good(ramp(0, 34, 15) + times(5, hold(34, 50) + hold(38, 37) + hold(30, 30))
        + ramp(34, 45, 5) + hold(45, 20) + ramp(45, 34, 5) + times(10, hold(34, 50) + hold(38, 37) + hold(30, 30)))
    /// (f3) The same rider with the downhill after three minutes, while the first probe is still watching.
    static let roadCyclistEarlyDownhill = good(ramp(0, 34, 15) + hold(34, 165) + ramp(34, 45, 5) + hold(45, 20) + ramp(45, 34, 5)
        + times(13, hold(34, 50) + hold(38, 37) + hold(30, 30)))
    /// (f2) The same rider without the downhill.
    static let roadCyclistFlat = good(ramp(0, 34, 15) + times(15, hold(34, 50) + hold(38, 37) + hold(30, 30)))
    /// (g) City bus: 0–50 km/h, twenty seconds at 50 between stops.
    static let cityBus = good(times(20, ramp(0, 50, 15) + hold(50, 20) + ramp(50, 0, 10) + hold(0, 25)))
    /// (h) A walk at 5 km/h for thirty minutes. Every tenth fix is a poor one (no speed), and once a minute the phone claims
    /// 60 km/h on a single good fix; at the tenth minute on four good fixes in a row.
    static let walkWithJumps: [Sec] = (0..<1800).map { s in
        if s % 10 == 7 { return Sec(trueKmh: 5, fixKmh: nil) }
        if s % 60 == 30 || (600...603).contains(s) { return Sec(trueKmh: 5, fixKmh: 60) }
        return Sec(trueKmh: 5, fixKmh: 5)
    }

    /// (i) The slow way out (the analysis 4/12, chain A): three and a half minutes under 30 km/h out of a residential area,
    /// with stops at junctions and speed bumps, then a 70 road for ten minutes.
    static let slowExitThenSeventy = good(hold(6, 20) + times(4, ramp(6, 25, 8) + hold(25, 25) + ramp(25, 0, 6) + hold(0, 10)
        + ramp(0, 20, 6) + hold(20, 2)) + ramp(20, 70, 15) + hold(70, 600))
    /// (j) Out of a farm on a gravel road at 20-28 km/h for three minutes, then a 70 country road for fifteen minutes.
    static let farmThenCountryRoad = good(hold(10, 30) + times(6, ramp(18, 28, 10) + ramp(28, 20, 10) + hold(20, 10))
        + ramp(20, 70, 15) + hold(70, 900))

    /// Runs one trip. `startM` is how far the phone had travelled when the guard started; `gpsS` is how long the probe kept the
    /// full position stream on (the battery cost of probing); `fences` is how many new fences were laid after wakes.
    /// `stoppadForHandForeS`: the driver stopped the guard by hand this many seconds before the trip began.
    static func run(_ trip: [Sec], maxS: TimeInterval = Fartkollen.maxS, modell: Modell = .omstaket,
                    forstaM: Double = firstWakeM, fordrojningS: Double = 0, stoppadForHandForeS: Double? = nil) -> Result {
        var p = Fartkollen(maxS: maxS)
        var staket = Staketet()
        var m = 0.0, lastWakeM = 0.0, failedAt: Double?
        var fenceM: Double? = 0, crossedAt: Double?
        var gpsS = 0, probes = 0, fences = 0
        let stoppad = stoppadForHandForeS.map { -$0 }
        func nyttStaket(_ t: Double) {
            if modell == .omstaket, staket.nytt(t: t) { fenceM = m; crossedAt = nil; fences += 1 }
        }
        for (s, sec) in trip.enumerated() {
            m += sec.trueKmh / 3.6
            let t = Double(s)
            if !p.active {
                if let f = fenceM, crossedAt == nil, m - f >= forstaM { crossedAt = t }
                var wake: Vackning?
                if let c = crossedAt, t - c >= fordrojningS { wake = .staket }
                else if m - lastWakeM >= nextWakeM { wake = .forflyttning }
                guard let v = wake else { continue }
                let skal: Avbojd? = modell == .omstaket
                    ? Staketet.avbojer(v, t: t, stoppadForHand: stoppad, misslyckat: failedAt)
                    : Staketet.avbojer(.forflyttning, t: t, stoppadForHand: stoppad, misslyckat: failedAt)
                // A significant location change during the rest is retried when the rest is over (the best case, as before).
                if skal == .vila && v == .forflyttning { continue }
                if v == .staket { fenceM = nil; crossedAt = nil }   // iOS reports the exit once
                lastWakeM = m
                if skal != nil { nyttStaket(t); continue }
                p.begin(t: t); probes += 1
            }
            gpsS += 1
            switch p.onFix(t: t, kmh: sec.fixKmh) {
            case .startGuard: return Result(startS: s, startM: Int(m.rounded()), gpsS: gpsS, probes: probes, fences: fences)
            case .sleep: failedAt = t; nyttStaket(t)
            case .waiting: break
            }
        }
        return Result(startS: nil, startM: Int(m.rounded()), gpsS: gpsS, probes: probes, fences: fences)
    }

    static let trips: [(String, [Sec])] = [
        ("a  city car, short bursts first", cityCar), ("b  30 zone 3 min, then 70 road", thirtyZoneThenSeventy),
        ("c  queue 5 min, then driving", queueThenDriving), ("c2 only 30 zone, 20 min", onlyThirtyZone),
        ("c3 40 road at the limit, 20 min", fortyRoadAtTheLimit), ("d  commuter cyclist 15-25", commuterCyclist),
        ("e  e-bike steady 25", eBike), ("f  road cyclist, 45 downhill 20 s", roadCyclist),
        ("f3 road cyclist, 45 downhill at 3 min", roadCyclistEarlyDownhill), ("f2 road cyclist, flat", roadCyclistFlat), ("g  city bus", cityBus), ("h  walk with GPS jumps", walkWithJumps),
        ("i  slow way out, then 70 road", slowExitThenSeventy), ("j  farm gravel road, then 70", farmThenCountryRoad),
    ]

    /// The table for the new fence: every trip before (`.fore`) and after (`.omstaket`), with iOS reporting the fence exit at
    /// once (the best case) and after 3 min (Apple: "within 3 to 5 minutes on average"). The country cases (j) also with the
    /// fence exit at 500 m (a wider real radius without wifi).
    func testPrintTheFenceTable() {
        print("STAKET  trip                               model      exit 0 s                          exit 180 s")
        for (name, trip) in Self.trips {
            for modell in [Modell.fore, .omstaket] {
                let cells = [0.0, 180].map { d -> String in
                    let r = Self.run(trip, modell: modell, fordrojningS: d)
                    let start = r.startS.map { "start \($0) s" } ?? "never"
                    return "\(start), gps \(r.gpsS) s, \(r.fences) new".padding(toLength: 34, withPad: " ", startingAt: 0)
                }
                print("STAKET  \(name.padding(toLength: 38, withPad: " ", startingAt: 0)) \(modell)".padding(toLength: 58, withPad: " ", startingAt: 0) + cells.joined())
            }
        }
        for modell in [Modell.fore, .omstaket] {
            let r = Self.run(Self.farmThenCountryRoad, modell: modell, forstaM: 500, fordrojningS: 180)
            print("STAKET  j at 500 m, exit 180 s, \(modell): \(r.startS.map { "start \($0) s" } ?? "never"), gps \(r.gpsS) s")
        }
    }

    /// The table in the pull request: every trip under the old window (90 s) and the candidates.
    func testPrintTheTable() {
        print("SJALVSTART  trip                               length    90 s window         180 s window        300 s window")
        for (name, trip) in Self.trips {
            let cells = [90.0, 180, 300].map { w -> String in
                let r = Self.run(trip, maxS: w)
                let start = r.startS.map { "start \($0) s \(r.startM) m" } ?? "never"
                return "\(start), gps \(r.gpsS) s".padding(toLength: 30, withPad: " ", startingAt: 0)
            }
            print("SJALVSTART  \(name.padding(toLength: 38, withPad: " ", startingAt: 0)) \(trip.count) s   \(cells.joined())")
        }
    }

    // ── The rule as shipped (Fartkollen.startKmh 30, maxS 90), frozen ──
    func testCarTripsStartWhenTheCarFirstHoldsThirtyForFiveSeconds() {
        XCTAssertEqual(Self.run(Self.cityCar).startS, 122)                 // the first burst that holds 30 for five seconds
        XCTAssertEqual(Self.run(Self.thirtyZoneThenSeventy).startS, 44)    // already in the 30 zone
        XCTAssertEqual(Self.run(Self.onlyThirtyZone).startS, 45)           // a trip that stays in a 30 zone
        XCTAssertEqual(Self.run(Self.fortyRoadAtTheLimit).startS, 41)      // a 40 road at the limit
    }

    /// Said plainly: the price of keeping the 90 s window. A car that queues for five minutes is caught at the wake after
    /// the cooldown, not when the queue lets go. A 300 s window would start it at 311 s, and keep the positions on for up to
    /// half of a walk (906 s of 1 800) where 90 s keeps them on for a quarter (460 s).
    /// (Before the new fence, 4/12: the numbers below are `.fore`. With it the queue starts at 312 s, see the fence tests.)
    func testTheLongQueueStartsLateWithTheShortWindow() {
        XCTAssertEqual(Self.run(Self.queueThenDriving, modell: .fore).startS, 507)
        XCTAssertEqual(Self.run(Self.queueThenDriving, maxS: 300, modell: .fore).startS, 311)
    }

    func testOrdinaryBicyclesAndAWalkDoNotStart() {
        for trip in [Self.commuterCyclist, Self.eBike, Self.walkWithJumps] {
            XCTAssertNil(Self.run(trip).startS)
        }
    }

    /// Said plainly: these are not cars, and they start the guard. The price of 30 instead of 40 is the road cyclist,
    /// who holds 30 to 38 km/h on the flat.
    func testABusAndARoadCyclistDoStart() {
        XCTAssertEqual(Self.run(Self.cityBus).startS, 25)
        XCTAssertEqual(Self.run(Self.roadCyclistFlat).startS, 32)
        XCTAssertEqual(Self.run(Self.roadCyclist).startS, 32)
        XCTAssertEqual(Self.run(Self.roadCyclistEarlyDownhill).startS, 32)
    }

    // ── The new fence (R1, the self-start analysis 4/12), frozen. iOS reports the fence exit at once here (the best case);
    // testPrintTheFenceTable shows the same trips with the exit reported after three minutes. ──

    /// A trip whose first probe misses car speed: before, the next chance was a significant location change after the rest;
    /// now it is the new fence 200 m on. Fails without the change (`.fore` gives the old times).
    func testAProbeThatMissesCarSpeedLaysANewFenceAndTheNextWakeStarts() {
        let fall: [(String, [Sec], Int, Int)] = [
            ("c queue", Self.queueThenDriving, 507, 312),
            ("i slow way out", Self.slowExitThenSeventy, 441, 254),
            ("j farm road", Self.farmThenCountryRoad, 442, 216),
        ]
        for (namn, trip, fore, nu) in fall {
            XCTAssertEqual(Self.run(trip, modell: .fore).startS, fore, namn)
            let r = Self.run(trip)
            XCTAssertEqual(r.startS, nu, namn)
            XCTAssertEqual(r.fences, 1, namn)
            XCTAssertEqual(r.probes, 2, namn)
        }
    }

    /// The same with iOS three minutes late on the fence exit (Apple's 3-5 minutes): still earlier, by less.
    func testANewFenceHelpsAlsoWhenIOSIsLate() {
        XCTAssertEqual(Self.run(Self.slowExitThenSeventy, modell: .fore, fordrojningS: 180).startS, 504)
        XCTAssertEqual(Self.run(Self.slowExitThenSeventy, fordrojningS: 180).startS, 430)
        XCTAssertEqual(Self.run(Self.farmThenCountryRoad, modell: .fore, forstaM: 500, fordrojningS: 180).startS, 492)
        XCTAssertEqual(Self.run(Self.farmThenCountryRoad, forstaM: 500, fordrojningS: 180).startS, 418)
    }

    /// Case B of the analysis: the guard was stopped by hand five minutes before the trip, so the parking fence's wake is
    /// declined by the ten-minute rule. Before, that used the fence up and the next significant location change started it; now a
    /// new fence is laid where the wake came, and the first fence wake after the rule starts it.
    func testAWakeDeclinedAfterAManualStopLaysANewFence() {
        let fore = Self.run(Self.thirtyZoneThenSeventy, modell: .fore, stoppadForHandForeS: 300)
        let nu = Self.run(Self.thirtyZoneThenSeventy, stoppadForHandForeS: 300)
        XCTAssertEqual(fore.startS, 327)
        XCTAssertEqual(nu.startS, 307, "the first fence wake after the ten minutes")
        XCTAssertEqual(nu.fences, 3, "the cap counts these fences too")
    }

    /// Cars that start on the first wake start exactly as before, and the new fence adds nothing there.
    func testTripsThatStartOnTheFirstWakeAreUnchanged() {
        for (namn, trip) in Self.trips {
            let fore = Self.run(trip, modell: .fore), nu = Self.run(trip)
            if fore.probes == 1, fore.startS != nil { XCTAssertEqual(nu, fore, namn) }
        }
    }

    /// The price: no start for a bicycle or a walk, and at most three new fences in 30 minutes, so at most 4.5 more minutes of
    /// positions in half an hour (3 probes of 90 s). Frozen gpsS: walk 460 → 552 s, commuter cyclist 460 → 644 s.
    func testNoBicycleOrWalkStartsAndTheCapHoldsTheBattery() {
        for (trip, fore, nu) in [(Self.commuterCyclist, 460, 644), (Self.eBike, 460, 644), (Self.walkWithJumps, 460, 552)] {
            let a = Self.run(trip, modell: .fore), b = Self.run(trip)
            XCTAssertNil(b.startS)
            XCTAssertEqual(a.gpsS, fore)
            XCTAssertEqual(b.gpsS, nu)
            XCTAssertLessThanOrEqual(b.fences, Staketet.nyaMax)
            XCTAssertLessThanOrEqual(b.gpsS - a.gpsS, Staketet.nyaMax * Int(Fartkollen.maxS) + Staketet.nyaMax)
        }
    }
}
