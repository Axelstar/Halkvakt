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
}
