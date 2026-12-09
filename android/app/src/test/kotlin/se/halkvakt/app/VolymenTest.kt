package se.halkvakt.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** DECISIONS #1071: höj bara under 30 %, till 70 % och aldrig över max. */
class VolymenTest {
    @Test fun enoughIsLeftAlone() {
        assertNull(Volymen.malNiva(5, 15))    // 33 %
        assertNull(Volymen.malNiva(15, 15))
    }
    @Test fun lowIsRaisedTo70() {
        assertEquals(11, Volymen.malNiva(0, 15))   // ceil(10,5)
        assertEquals(11, Volymen.malNiva(4, 15))   // 27 %
        assertEquals(18, Volymen.malNiva(2, 25))   // ceil(17,5)
    }
    @Test fun noStreamNoChange() {
        assertNull(Volymen.malNiva(0, 0))
    }
    /** Reglaget under Inställningar → Rösten (Axel 9/12): andelen blir systemets närmaste steg, inom 0–max. */
    @Test fun sliderMapsToNearestStep() {
        assertEquals(0, Volymen.steg(0f, 15))
        assertEquals(15, Volymen.steg(1f, 15))
        assertEquals(8, Volymen.steg(0.5f, 15))    // 7,5 → 8
        assertEquals(15, Volymen.steg(1.4f, 15))
        assertEquals(0, Volymen.steg(-0.2f, 15))
        assertEquals(0, Volymen.steg(0.7f, 0))
    }
}
