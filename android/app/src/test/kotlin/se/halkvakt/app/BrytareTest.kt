package se.halkvakt.app

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** DECISIONS #1168: the app's switches, read from live.json's key "android". Everything on by default, the ring too. */
class BrytareTest {
    @Test fun allThirteenOnByDefault() {   // the thirteenth is the question after a trip started by hand (DECISIONS #1204)
        assertEquals(13, Brytare.NAMN.size)
        for (n in Brytare.NAMN.keys) assertTrue(n, Brytare.lage(emptyMap(), n))
    }
    @Test fun aSavedOffWins() {
        assertFalse(Brytare.lage(mapOf("ring" to false), "ring"))
        assertTrue(Brytare.lage(mapOf("ring" to false), "avlasning"))
    }
    @Test fun anUnknownNameIsOn() = assertTrue(Brytare.lage(emptyMap(), "finns_inte"))

    @Test fun liveWithoutTheKeyChangesNothing() = assertNull(Brytare.ur(JSONObject("""{"schema":1}""")))

    @Test fun liveWithTheKeyGivesSwitchesAndCounterWords() {
        val (lagen, av) = Brytare.ur(JSONObject("""{"android":{"ring":false,"bt_glom":true,"okand":false,"avlasning":"nej",
            "raknare_av":["vila","ring"]}}"""))!!
        assertEquals(mapOf("ring" to false, "bt_glom" to true), lagen)   // unknown names and non-booleans left out
        assertEquals(setOf("vila", "ring"), av)
    }

    // bt_glom in both states (the controller is pure): on forgets a learned watch, off keeps it as before #1161.
    @Test fun glomOnForgetsAWatch() {
        val c = AutostartController(setOf("AA:BB"), autoStarted = true, glom = true)
        assertEquals(AutoCmd.FORGET, c.onAclConnected("AA:BB", guardRunning = false, deviceClass = 0x0704))
        assertTrue(c.learnedCars().isEmpty())
    }
    @Test fun glomOffKeepsAWatch() {
        val c = AutostartController(setOf("AA:BB"), autoStarted = false, glom = false)
        assertEquals(AutoCmd.START, c.onAclConnected("AA:BB", guardRunning = false, deviceClass = 0x0704))
        assertEquals(setOf("AA:BB"), c.learnedCars())
    }
}
