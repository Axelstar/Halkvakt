package se.halkvakt.app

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
}
