package se.halkvakt.app

import androidx.core.content.UnusedAppRestrictionsConstants as U
import org.junit.Assert.assertEquals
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
}
