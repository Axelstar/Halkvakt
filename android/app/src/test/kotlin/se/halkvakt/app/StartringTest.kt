package se.halkvakt.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** DECISIONS #1166: en ring bara vid bakgrundsspärren, aldrig från ringen själv och aldrig för omstart, notis eller handstart. */
class StartringTest {
    @Test fun sparrLaysARing() {
        for (v in listOf("overgang", "avlasning", "bluetooth")) assertTrue(Startring.skaLaggas(v, "sparr"))
    }
    @Test fun neverFromTheRing() = assertFalse(Startring.skaLaggas("ring", "sparr"))
    @Test fun onlyTheBlock() {
        assertFalse(Startring.skaLaggas("avlasning", "plats"))
        assertFalse(Startring.skaLaggas("avlasning", "annat"))
    }
    @Test fun notForOtherWays() {
        assertFalse(Startring.skaLaggas(null, "sparr"))
        assertFalse(Startring.skaLaggas("omstart", "sparr"))
        assertFalse(Startring.skaLaggas("notis", "sparr"))
    }
}
