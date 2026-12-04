// The parking fence laid again (R1 in the self-start analysis 4/12 2026; Axel 4/12: "jag tror vi måste göra detta"). iPhone only:
// Android is woken by activity recognition (Autostart.kt), so this rule has no Kotlin twin. Lives in the engine package because it
// is pure and the package is what CI tests (as Fartkollen).
//
// Before: the parking fence was laid only when the guard stopped, so it woke the app once. A probe that missed car speed (the slow
// way out of a car park, a 30 zone, a red light) left only the significant location change, which needs about 500 m, a change of
// cell mast and the five-minute rest: ten to fifteen minutes on Bengt's drive 4/12. Now a wake that does not start the guard lays
// a new fence where the phone is, a fence wake is not held back by the rest (the phone has left the place where the last probe
// ended, so it is not a late delivery of the same movement), and at most three new fences are laid in 30 minutes, so that a walk
// does not probe every three minutes. The speed rule itself (Fartkollen, DECISIONS #969) is unchanged.
import Foundation

/// What woke the app.
public enum Vackning: String, Codable, Sendable { case staket, forflyttning }

/// Why a wake did not start a probe.
public enum Avbojd: String, Codable, Sendable {
    /// The driver stopped the guard by hand less than `efterStoppS` ago.
    case stoppadForHand = "stoppad_for_hand"
    /// A probe failed less than `vilaS` ago (significant location changes only).
    case vila
}

public struct Staketet: Equatable, Sendable {
    /// A guard stopped by hand is not started again by a wake within ten minutes.
    public static let efterStoppS: TimeInterval = 10 * 60
    /// The rest after a failed probe, for a significant location change.
    public static let vilaS: TimeInterval = 5 * 60
    /// At most `nyaMax` new fences in `fonsterS`.
    public static let nyaMax = 3
    public static let fonsterS: TimeInterval = 30 * 60

    /// When the new fences inside the window were laid. The app keeps them over a relaunch: iOS starts the app again in the
    /// background for each wake, so a count held only in memory would never reach the cap.
    public private(set) var lagda: [TimeInterval]

    public init(lagda: [TimeInterval] = []) { self.lagda = lagda }

    /// Whether a wake at `t` is declined, and why; nil = probe. Times in seconds (any epoch).
    public static func avbojer(_ vag: Vackning, t: TimeInterval, stoppadForHand: TimeInterval?, misslyckat: TimeInterval?) -> Avbojd? {
        if let s = stoppadForHand, t - s < efterStoppS { return .stoppadForHand }
        if vag == .forflyttning, let f = misslyckat, t - f < vilaS { return .vila }
        return nil
    }

    /// May a new fence be laid at `t`? Counts it when yes.
    public mutating func nytt(t: TimeInterval) -> Bool {
        lagda.removeAll { t - $0 >= Self.fonsterS }
        guard lagda.count < Self.nyaMax else { return false }
        lagda.append(t)
        return true
    }
}
