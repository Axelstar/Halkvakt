// På en flygbana (DECISIONS #988): samma prov som FlygbanorTests.swift, och den riktiga filen läst en gång. Inom 60 m från en
// banas mittlinje är telefonen inte på en väg.
package se.halkvakt.engine

import org.json.JSONObject
import java.io.File
import kotlin.math.PI
import kotlin.math.cos
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class FlygbanorTest {
    // Arlanda 01L/19R, ur data/flygplatser/flygbanor.json.
    private val arlanda = Flygbanor(listOf(doubleArrayOf(17.9132, 59.6373, 17.9238, 59.6664)))

    @Test fun banansMittLiggerPaDen() {
        assertTrue(arlanda.pa(17.9185, 59.65185))
    }

    @Test fun banansKantLiggerPaDen() {
        // 30 m öster om mitten: 30 / (111 320 · cos 59,65°) grader longitud.
        assertTrue(arlanda.pa(17.9185 + 30 / (111_320 * cos(59.65 * PI / 180)), 59.65185))
    }

    @Test fun enVagHundrafemtioMeterVidSidanGorDetInte() {
        // DECISIONS #990: väg 279 ligger 150 m från Brommas bana.
        assertFalse(arlanda.pa(17.9185 + 150 / (111_320 * cos(59.65 * PI / 180)), 59.65185))
    }

    @Test fun bortomBanansSlutGorDetInte() {
        // 500 m söder om den södra tröskeln, på den förlängda mittlinjen: inflygningen, över vägar.
        assertFalse(arlanda.pa(17.9132, 59.6373 - 500.0 / 111_320))
    }

    @Test fun e4VasterOmArlandaGorDetInte() {
        assertFalse(arlanda.pa(17.86, 59.65))
    }

    @Test fun tabellenIAppenGarAttLasa() {
        val fil = """{"kalla":"x","urval":"y","banor":[{"flygplats":"ESSA","bana":"01L/19R","linje":[17.9132,59.6373,17.9238,59.6664]}]}"""
        val b = Flygbanor.las(JSONObject(fil).toMap())
        assertEquals(1, b.linjer.size)
        assertTrue(b.pa(17.9185, 59.65185))
    }

    @Test fun denRiktigaFilenHarFyrtionioBanor() {
        var d = File(System.getProperty("user.dir")).absoluteFile
        while (!File(d, "data/flygplatser/flygbanor.json").isFile) d = d.parentFile ?: error("data/flygplatser hittades inte")
        val b = Flygbanor.las(JSONObject(File(d, "data/flygplatser/flygbanor.json").readText()).toMap())
        assertEquals(49, b.linjer.size)
        assertTrue(b.pa(17.9185, 59.65185))
    }
}
