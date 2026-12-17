// Räknarens ord om kommunnotisen (DECISIONS #1141): vakten startad inom två timmar efter att rutan öppnades.
package se.halkvakt.app

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class RaknareTest {
    private val t = 1_800_000_000_000L

    @Test fun vaktenInomTvaTimmarEfterEnOppnadNotisRaknas() {
        assertEquals("halka", Raknare.vaktEfter("halka|$t", t))
        assertEquals("period_start", Raknare.vaktEfter("period_start|$t", t + 7_200_000L))
        assertNull(Raknare.vaktEfter("halka|$t", t + 7_200_001L), "efter två timmar")
        assertNull(Raknare.vaktEfter("halka|$t", t - 1), "klockan ställd bakåt")
        assertNull(Raknare.vaktEfter("halka", t), "en trasig rad")
    }
}
