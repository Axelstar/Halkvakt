// The trip's kilometres — PURE and unit-tested, same discipline as CadencePolicy.
//
// GuardService adds up the steps between exact GPS positions. Until 27/12 2026 a step of 500 m or more was always thrown away as
// a GPS jump. But a car makes such steps: the positions come every 15 s far from every hazard (CadencePolicy.FAR_MS), and at
// 120 km/h that is 500 m, and after a tunnel the next exact position can be kilometres away. The trip then showed too few
// kilometres. iOS has no such limit and counts them.
//
// The rule: a step under 500 m always counts, as before. A longer step counts when a car can have driven it in the time that
// passed, at most the engine's maxSpeedKmh. A real jump, and a phone in an aeroplane, is still thrown away.
package se.halkvakt.app

import se.halkvakt.engine.EngineConfig

object TripDistance {
    const val ALWAYS_BELOW_M = 500.0

    /** Metres to add for a step of [stepM] metres that took [dtS] seconds. A step across a tunnel is the straight line. */
    fun countedM(stepM: Double, dtS: Double): Double = when {
        stepM < ALWAYS_BELOW_M -> stepM
        dtS > 0 && stepM / dtS * 3.6 <= EngineConfig().maxSpeedKmh -> stepM
        else -> 0.0
    }
}
