// The trip's kilometres as executable claims: drives sampled the way GuardService samples them.
package se.halkvakt.app

import kotlin.test.Test
import kotlin.test.assertEquals

class TripDistanceTest {

    /** Metres the trip shows after [lengthM] at [kmh] with a position every [everyMs]. */
    private fun drive(lengthM: Double, kmh: Double, everyMs: Long): Double {
        val dtS = everyMs / 1000.0
        val stepM = kmh / 3.6 * dtS
        val steps = (lengthM / stepM).toInt()
        return (1..steps).sumOf { TripDistance.countedM(stepM, dtS) } + TripDistance.countedM(lengthM - steps * stepM, dtS)
    }

    /** The fault: far from every hazard the positions come 15 s apart, and from 120 km/h every step was thrown away. */
    @Test fun everyCadenceCountsTheWholeDriveAtEverySpeedACarDrives() {
        for (everyMs in listOf(CadencePolicy.NEAR_MS, CadencePolicy.MID_MS, CadencePolicy.FAR_MS))
            for (kmh in 10..155 step 5)
                assertEquals(50_000.0, drive(50_000.0, kmh.toDouble(), everyMs), 1.0, "$kmh km/h, a position every $everyMs ms")
    }

    /** 4.5 km without GPS at 70 km/h: the next exact position is on the other side. */
    @Test fun aTunnelCounts() {
        assertEquals(4_500.0, TripDistance.countedM(4_500.0, 4_500.0 / (70 / 3.6)), 0.001)
    }

    /** Two kilometres in one second, there and back, is a GPS jump. */
    @Test fun aJumpDoesNotCount() {
        assertEquals(0.0, TripDistance.countedM(2_000.0, 1.0))
        assertEquals(0.0, TripDistance.countedM(2_000.0, 0.0), "the same moment twice is never a drive")
    }

    /** A phone in an aeroplane: 800 km/h, a position every 15 s. */
    @Test fun aFlightDoesNotCount() {
        assertEquals(0.0, TripDistance.countedM(800 / 3.6 * 15, 15.0))
    }

    /** A step under 500 m counts whatever the speed looks like, as before: at 1 Hz a few metres of GPS noise look like speed. */
    @Test fun aShortStepAlwaysCounts() {
        assertEquals(60.0, TripDistance.countedM(60.0, 1.0))
        assertEquals(499.0, TripDistance.countedM(499.0, 1.0))
    }
}
