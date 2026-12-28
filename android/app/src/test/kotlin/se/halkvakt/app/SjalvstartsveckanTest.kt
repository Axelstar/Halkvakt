package se.halkvakt.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** DECISIONS #1193: one word per phone, seven days after the self-start was turned on, about what those seven days gave. */
class SjalvstartsveckanTest {
    private val t0 = 1_800_000_000_000L
    private val vecka = Sjalvstartsveckan.VECKA_MS

    @Test fun theWeekIsSevenDays() = assertEquals(604_800_000L, vecka)

    @Test fun insideTheWeekFromTheFirstToTheLastMillisecond() {
        assertTrue(Sjalvstartsveckan.iVeckan(t0, t0))
        assertTrue(Sjalvstartsveckan.iVeckan(t0, t0 + vecka - 1))
        assertFalse(Sjalvstartsveckan.iVeckan(t0, t0 + vecka))
    }
    /** A start on day 8 must not rescue a silent week, however late Android runs the job. */
    @Test fun aWeekThatIsOverTakesNothingMore() = assertFalse(Sjalvstartsveckan.iVeckan(t0, t0 + vecka + 86_400_000L))
    @Test fun aWeekThatNeverBeganHoldsNothing() = assertFalse(Sjalvstartsveckan.iVeckan(0L, t0))

    @Test fun theWordIsReadyWhenTheWeekIsOver() {
        assertFalse(Sjalvstartsveckan.over(t0, t0 + vecka - 1))
        assertTrue(Sjalvstartsveckan.over(t0, t0 + vecka))
        assertFalse(Sjalvstartsveckan.over(0L, t0))
    }

    @Test fun theThreeOutcomes() {
        assertEquals("ny_startad", Sjalvstartsveckan.ord(ny = true, signal = true, startad = true))
        assertEquals("ny_signal", Sjalvstartsveckan.ord(ny = true, signal = true, startad = false))
        assertEquals("ny_ingen", Sjalvstartsveckan.ord(ny = true, signal = false, startad = false))
    }
    /** The car's Bluetooth starts the guard without the phone ever saying "in a vehicle". */
    @Test fun aStartCountsAsAStartWithoutASignal() =
        assertEquals("ny_startad", Sjalvstartsveckan.ord(ny = true, signal = false, startad = true))
    @Test fun aPhoneThatHadItOnBeforeIsKeptApart() {
        assertEquals("tidigare_startad", Sjalvstartsveckan.ord(ny = false, signal = true, startad = true))
        assertEquals("tidigare_signal", Sjalvstartsveckan.ord(ny = false, signal = true, startad = false))
        assertEquals("tidigare_ingen", Sjalvstartsveckan.ord(ny = false, signal = false, startad = false))
    }

    /** A press on the notice "Kör du?" and a service that Android restarts are not the phone starting the guard by itself. */
    @Test fun onlyTheFourWaysOfTheSelfStartAreAStart() {
        listOf("overgang", "avlasning", "bluetooth", "ring").forEach { assertTrue(it, Sjalvstartsveckan.egenStart(it)) }
        listOf("notis", "omstart", null).forEach { assertFalse("$it", Sjalvstartsveckan.egenStart(it)) }
    }
}
