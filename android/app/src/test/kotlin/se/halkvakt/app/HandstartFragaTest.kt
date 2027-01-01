package se.halkvakt.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** DECISIONS #1204: en gång, efter en resa som startades för hand, när självstarten är av och föraren inte själv slog av den. */
class HandstartFragaTest {
    private fun fragas(startadSjalv: Boolean = false, km: Double = 12.0, sjalvstartPa: Boolean = false, avslagenForHand: Boolean = false,
                       redanFragad: Boolean = false, notiserOk: Boolean = true) =
        HandstartFraga.skaFragas(startadSjalv, km, sjalvstartPa, avslagenForHand, redanFragad, notiserOk)

    @Test fun aTripStartedByHandGetsTheQuestion() = assertTrue(fragas())
    @Test fun aPassThatStartedByItselfGetsNothing() = assertFalse(fragas(startadSjalv = true))
    @Test fun aTryAtHomeIsNotATrip() {
        assertFalse(fragas(km = 0.0))
        assertFalse(fragas(km = HandstartFraga.MIN_KM - 0.01))
        assertTrue(fragas(km = HandstartFraga.MIN_KM))
    }
    @Test fun withTheSelfStartOnThereIsNothingToAsk() = assertFalse(fragas(sjalvstartPa = true))
    @Test fun turnedOffByHandIsAChoice() = assertFalse(fragas(avslagenForHand = true))
    @Test fun onlyOnce() = assertFalse(fragas(redanFragad = true))
    @Test fun noNotificationsKeepsTheChance() = assertFalse(fragas(notiserOk = false))

    // The counter: the rules of the notice after an update, with this notice's own words.
    @Test fun theFirstTapCountsAndWaitsForTheTurnOn() {
        assertEquals(HandstartFraga.ORD_TRYCKT to SjalvstartNotis.VANTAR, HandstartFraga.vidTryck(SjalvstartNotis.INGET, sjalvstartPa = false))
        assertEquals(HandstartFraga.ORD_TRYCKT to SjalvstartNotis.KLART, HandstartFraga.vidTryck(SjalvstartNotis.INGET, sjalvstartPa = true))
    }
    @Test fun theSameIntentAgainCountsNothing() {
        assertEquals(null to SjalvstartNotis.VANTAR, HandstartFraga.vidTryck(SjalvstartNotis.VANTAR, sjalvstartPa = false))
        assertEquals(null to SjalvstartNotis.KLART, HandstartFraga.vidTryck(SjalvstartNotis.KLART, sjalvstartPa = true))
    }
    @Test fun theTurnOnCountsOnceAndOnlyAfterATap() {
        assertEquals(HandstartFraga.ORD_PA_EFTER to SjalvstartNotis.KLART, HandstartFraga.vidPaslag(SjalvstartNotis.VANTAR))
        assertEquals(null to SjalvstartNotis.INGET, HandstartFraga.vidPaslag(SjalvstartNotis.INGET))
        assertEquals(null to SjalvstartNotis.KLART, HandstartFraga.vidPaslag(SjalvstartNotis.KLART))
    }
    @Test fun theWordsAreNotThoseOfTheNoticeAfterAnUpdate() {
        val egna = setOf(HandstartFraga.ORD_VISAD, HandstartFraga.ORD_TRYCKT, HandstartFraga.ORD_PA_EFTER)
        assertEquals(3, egna.size)
        assertTrue(egna.intersect(setOf(SjalvstartNotis.ORD_VISAD, SjalvstartNotis.ORD_TRYCKT, SjalvstartNotis.ORD_PA_EFTER)).isEmpty())
    }
}
