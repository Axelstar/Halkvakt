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

    /** Viltrösten (#1190) räknas utan avstånd: bilen är redan på sträckan. Servern måste känna ordet (test/viltrostens-ord.test.ts). */
    @Test fun viltrostenHarEttEgetOrdIStalletForEttAvstand() {
        assertEquals("viltstracka:pa_strackan", Raknare.varningsord("viltstracka", 17_190))
        assertEquals("kandidat:400-800", Raknare.varningsord("kandidat", 655))
        assertEquals("camera:under400", Raknare.varningsord("camera", 0))
    }

    /** DECISIONS #1210: how many passes one phone found interrupted in a day, one row per day, and the words for the number. */
    @Test fun everyInterruptedPassIsOneMoreOnItsDay() {
        var rader = emptyList<String>()
        repeat(23) { rader = Raknare.avbrottTill(rader, "2027-01-01") }
        assertEquals(listOf("2027-01-01|23"), rader)
        assertEquals(listOf("2027-01-01|23", "2027-01-02|1"), Raknare.avbrottTill(rader, "2027-01-02"), "en ny dag är en ny rad")
        assertEquals(listOf("2027-01-01|1"), Raknare.avbrottTill(listOf("2027-01-01|trasig"), "2027-01-01"), "en trasig rad börjar om")
    }

    /** Only a day that is over has its number. The day that is going on is never sent, and keeps its row. */
    @Test fun onlyADayThatIsOverIsSent() {
        val rader = listOf("2026-12-30|2", "2027-01-01|23", "2027-01-04|1")
        assertEquals(listOf("2027-01-04|1") to listOf("2-4", "over9"), Raknare.avbrottKlara(rader, "2027-01-04"))
        assertEquals(emptyList<String>() to listOf("2-4", "over9", "1"), Raknare.avbrottKlara(rader, "2027-01-05"))
        assertEquals(emptyList<String>() to emptyList<String>(), Raknare.avbrottKlara(emptyList(), "2027-01-05"))
    }

    @Test fun theNumberIsSentInFourGroups() {
        val vantat = mapOf(1 to "1", 2 to "2-4", 4 to "2-4", 5 to "5-9", 9 to "5-9", 10 to "over9", 400 to "over9")
        for ((n, ord) in vantat) assertEquals(ord, Raknare.avbrottHink(n), "$n avbrott")
    }

    /** The day is the Swedish one, as on the server: midnight is 23.00 UTC in winter and 22.00 in summer. */
    @Test fun theDayIsSwedish() {
        assertEquals("2027-01-01", Raknare.svensktDygn(java.time.Instant.parse("2027-01-01T22:59:59Z").toEpochMilli()))
        assertEquals("2027-01-02", Raknare.svensktDygn(java.time.Instant.parse("2027-01-01T23:00:00Z").toEpochMilli()))
        assertEquals("2027-07-02", Raknare.svensktDygn(java.time.Instant.parse("2027-07-01T22:00:00Z").toEpochMilli()))
    }
}
