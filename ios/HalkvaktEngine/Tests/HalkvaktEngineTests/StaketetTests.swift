import XCTest
@testable import HalkvaktEngine

// The parking fence laid again (R1 in the self-start analysis 4/12): a wake that did not start the guard lays a new fence
// where the phone is, a fence wake is not held back by the five-minute rest, and at most three new fences are laid in
// 30 minutes. Whole trips: SjalvstartSimTests.
final class StaketetTests: XCTestCase {
    func testAFenceWakeSkipsTheRestButNotTheManualStop() {
        let t = 10_000.0
        // A probe failed a minute ago.
        XCTAssertNil(Staketet.avbojer(.staket, t: t, stoppadForHand: nil, misslyckat: t - 60))
        XCTAssertEqual(Staketet.avbojer(.forflyttning, t: t, stoppadForHand: nil, misslyckat: t - 60), .vila)
        XCTAssertNil(Staketet.avbojer(.forflyttning, t: t, stoppadForHand: nil, misslyckat: t - 300), "the rest is five minutes")
        // The driver stopped the guard by hand nine minutes ago: no wake may start it, the fence's neither.
        XCTAssertEqual(Staketet.avbojer(.staket, t: t, stoppadForHand: t - 540, misslyckat: nil), .stoppadForHand)
        XCTAssertEqual(Staketet.avbojer(.forflyttning, t: t, stoppadForHand: t - 540, misslyckat: nil), .stoppadForHand)
        XCTAssertNil(Staketet.avbojer(.staket, t: t, stoppadForHand: t - 600, misslyckat: nil), "the stop rule is ten minutes")
    }

    func testAtMostThreeNewFencesInThirtyMinutes() {
        var s = Staketet()
        XCTAssertTrue(s.nytt(t: 0))
        XCTAssertTrue(s.nytt(t: 200))
        XCTAssertTrue(s.nytt(t: 400))
        XCTAssertFalse(s.nytt(t: 600), "the fourth inside 30 min")
        XCTAssertFalse(s.nytt(t: 1799))
        XCTAssertTrue(s.nytt(t: 1800), "the first has left the window")
        XCTAssertFalse(s.nytt(t: 1900), "the second and third are still inside it")
        XCTAssertTrue(s.nytt(t: 2000))
    }

    /// A refused fence is not counted: the cap counts fences laid, not attempts.
    func testARefusedAttemptDoesNotUseTheCap() {
        var s = Staketet()
        for t in [0.0, 10, 20] { XCTAssertTrue(s.nytt(t: t)) }
        for t in [30.0, 40, 50, 60] { XCTAssertFalse(s.nytt(t: t)) }
        XCTAssertTrue(s.nytt(t: 1800))
    }
}

extension StaketetTests {
    /// The app is started again by iOS for each wake: the cap holds when the times are carried over.
    func testTheCapHoldsOverARelaunch() {
        var s = Staketet()
        for t in [0.0, 100, 200] { XCTAssertTrue(s.nytt(t: t)) }
        var efter = Staketet(lagda: s.lagda)
        XCTAssertFalse(efter.nytt(t: 300))
    }
}
