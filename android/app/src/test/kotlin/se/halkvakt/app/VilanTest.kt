package se.halkvakt.app

import androidx.core.content.UnusedAppRestrictionsConstants as U
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** DECISIONS #1167: hinkarna följer Samsungs 3 och 16 dygn och Androids 90, och vilans status blir av, pa eller saknas. */
class VilanTest {
    @Test fun buckets() {
        assertEquals("0-3", Raknare.oppnadHink(0)); assertEquals("0-3", Raknare.oppnadHink(3))
        assertEquals("4-16", Raknare.oppnadHink(4)); assertEquals("4-16", Raknare.oppnadHink(16))
        assertEquals("17-90", Raknare.oppnadHink(17)); assertEquals("17-90", Raknare.oppnadHink(90))
        assertEquals("over90", Raknare.oppnadHink(91))
    }
    @Test fun status() {
        assertEquals("av", Raknare.vilaOrd(U.DISABLED))
        for (s in listOf(U.API_30_BACKPORT, U.API_30, U.API_31)) assertEquals("pa", Raknare.vilaOrd(s))
        assertEquals("saknas", Raknare.vilaOrd(U.FEATURE_NOT_AVAILABLE))
        assertEquals("saknas", Raknare.vilaOrd(U.ERROR))
    }

    // DECISIONS #1169: the rows and the notice.
    @Test fun rowShowsForTheThreeKindsOnly() {
        for (st in listOf(U.API_30_BACKPORT, U.API_30, U.API_31)) assertTrue(Vilan.vilaPa(st))
        for (st in listOf(U.DISABLED, U.FEATURE_NOT_AVAILABLE, U.ERROR)) assertFalse(Vilan.vilaPa(st))
        assertFalse(Vilan.vilaPa(null))
    }
    @Test fun samsungByMaker() { assertTrue(Vilan.arSamsung("samsung")); assertTrue(Vilan.arSamsung("Samsung")); assertFalse(Vilan.arSamsung("Google")) }
    @Test fun noticeAfterUpdateWhenItCanSleep() =
        assertTrue(Vilan.skaNotisa(true, false, forstaEfterUppdatering = true, dagarSedanSedd = 0, dagarSedanNotis = null, notiserOk = true))
    @Test fun noticeAfter60DaysUnseen() {
        assertTrue(Vilan.skaNotisa(false, true, false, dagarSedanSedd = 60, dagarSedanNotis = null, notiserOk = true))
        assertFalse(Vilan.skaNotisa(false, true, false, dagarSedanSedd = 59, dagarSedanNotis = null, notiserOk = true))
    }
    @Test fun noNoticeWhenItCannotSleep() = assertFalse(Vilan.skaNotisa(false, false, true, 100, null, true))
    @Test fun atMostEvery60Days() {
        assertFalse(Vilan.skaNotisa(true, false, true, 100, dagarSedanNotis = 59, notiserOk = true))
        assertTrue(Vilan.skaNotisa(true, false, true, 100, dagarSedanNotis = 60, notiserOk = true))
    }
    @Test fun noNoticeWithoutNotifications() = assertFalse(Vilan.skaNotisa(true, true, true, 100, null, notiserOk = false))
}
