package se.halkvakt.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** DECISIONS #1164: en gång, bara när självstarten är av och föraren inte själv slog av den, och bara när notisen syns. */
class SjalvstartNotisTest {
    @Test fun offNeverTurnedOnGetsTheNotice() {
        assertTrue(SjalvstartNotis.skaVisas(sjalvstartPa = false, avslagenForHand = false, redanVisad = false, notiserOk = true))
    }
    @Test fun onGetsNothing() {
        assertFalse(SjalvstartNotis.skaVisas(sjalvstartPa = true, avslagenForHand = false, redanVisad = false, notiserOk = true))
    }
    @Test fun turnedOffByHandIsAChoice() {
        assertFalse(SjalvstartNotis.skaVisas(sjalvstartPa = false, avslagenForHand = true, redanVisad = false, notiserOk = true))
    }
    @Test fun onlyOnce() {
        assertFalse(SjalvstartNotis.skaVisas(sjalvstartPa = false, avslagenForHand = false, redanVisad = true, notiserOk = true))
    }
    @Test fun noNotificationsKeepsTheChance() {
        assertFalse(SjalvstartNotis.skaVisas(sjalvstartPa = false, avslagenForHand = false, redanVisad = false, notiserOk = false))
    }

    // DECISIONS #1200: the last notice, only to the driver who tapped the first one and never got the self-start on.
    private fun igen(pa: Boolean = false, forHand: Boolean = false, tryck: Int = SjalvstartNotis.VANTAR, redan: Boolean = false, notiser: Boolean = true) =
        SjalvstartNotis.skaVisasIgen(pa, forHand, tryck, redan, notiser)
    @Test fun aDriverWhoTappedAndGotStuckGetsOneMore() {
        assertTrue(igen())
        assertFalse("only once", igen(redan = true))
    }
    @Test fun aDriverWhoLetTheNoticeBeGetsNoMore() { assertFalse(igen(tryck = SjalvstartNotis.INGET)) }
    @Test fun aSelfStartThatCameOnGetsNoMore() {
        assertFalse("on now", igen(pa = true))
        assertFalse("on after the tap", igen(tryck = SjalvstartNotis.KLART))
    }
    @Test fun theLastNoticeKeepsTheOthersRules() {
        assertFalse("turned off by hand", igen(forHand = true))
        assertFalse("no notifications", igen(notiser = false))
    }

    // DECISIONS #1185: the counter. One notice is one tap, and the turn-on counts once, after a tap that found the self-start off.
    @Test fun theFirstTapCountsAndWaitsForTheTurnOn() {
        assertEquals(SjalvstartNotis.ORD_TRYCKT to SjalvstartNotis.VANTAR, SjalvstartNotis.vidTryck(SjalvstartNotis.INGET, sjalvstartPa = false))
    }
    @Test fun theSameIntentAgainCountsNothing() {
        assertEquals(null to SjalvstartNotis.VANTAR, SjalvstartNotis.vidTryck(SjalvstartNotis.VANTAR, sjalvstartPa = false))
        assertEquals(null to SjalvstartNotis.KLART, SjalvstartNotis.vidTryck(SjalvstartNotis.KLART, sjalvstartPa = false))
    }
    @Test fun aTapWithTheSelfStartAlreadyOnDoesNotWaitForIt() {
        assertEquals(SjalvstartNotis.ORD_TRYCKT to SjalvstartNotis.KLART, SjalvstartNotis.vidTryck(SjalvstartNotis.INGET, sjalvstartPa = true))
    }
    @Test fun theTurnOnAfterATapCountsOnce() {
        assertEquals(SjalvstartNotis.ORD_PA_EFTER to SjalvstartNotis.KLART, SjalvstartNotis.vidPaslag(SjalvstartNotis.VANTAR))
        assertEquals(null to SjalvstartNotis.KLART, SjalvstartNotis.vidPaslag(SjalvstartNotis.KLART))
    }
    @Test fun aTurnOnWithoutATapCountsNothing() {
        assertEquals(null to SjalvstartNotis.INGET, SjalvstartNotis.vidPaslag(SjalvstartNotis.INGET))
    }
}
