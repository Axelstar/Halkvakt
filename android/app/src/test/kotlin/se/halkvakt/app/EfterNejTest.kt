package se.halkvakt.app

import org.junit.Assert.assertEquals
import org.junit.Test

/** DECISIONS #1165: tiden från det första nejet till starten, i fyra hinkar; 30 minuter eller mer är ingen start. */
class EfterNejTest {
    @Test fun buckets() {
        assertEquals("under1", Raknare.efterNejHink(0))
        assertEquals("under1", Raknare.efterNejHink(59_999))
        assertEquals("1-5", Raknare.efterNejHink(60_000))
        assertEquals("1-5", Raknare.efterNejHink(299_999))
        assertEquals("5-30", Raknare.efterNejHink(300_000))
        assertEquals("5-30", Raknare.efterNejHink(1_799_999))
        assertEquals("ingen", Raknare.efterNejHink(1_800_000))
    }
    @Test fun omstartAndNotisAreNeverANo() {
        assertEquals(setOf("overgang", "avlasning", "bluetooth", "ring"), Raknare.NEJ_VAGAR)
    }
}
