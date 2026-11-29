// Sparade sökta resor (kort #659; DECISIONS #985, #986): SokresLager mot en tillfällig katalog. Högst fem, samma plats en gång,
// åt båda hållen eller bara dit, och filen bär namnet, adressen som text och platsens id, aldrig koordinater eller vägen.
package se.halkvakt.app

import org.json.JSONArray
import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SokresorTest {
    private fun mapp(): File = Files.createTempDirectory("sokresor").toFile()

    @Test fun enSparadResaLiggerKvarINastaProcess() {
        val m = mapp(); val l = SokresLager(m)
        assertEquals(SokresLager.Svar.SPARAD, l.spara(" Jobbet ", "Provgatan 1, Lund", "id-1"))
        assertEquals(SokresLager.Svar.SPARAD, l.spara("Stugan", "Provvägen 3, Åre", "id-2", fran = "Exempelvägen 2, Lund"))
        val igen = SokresLager(m).resor.value
        assertEquals(l.resor.value, igen)
        assertEquals(listOf("Jobbet", "Stugan"), igen.map { it.namn })
        assertNull(igen[0].fran); assertEquals("Exempelvägen 2, Lund", igen[1].fran)
        assertEquals("id-2", igen[1].placeId); assertEquals("Provvägen 3, Åre", igen[1].text)
    }

    @Test fun tomtNamnGerAdressenSomNamn() {
        val l = SokresLager(mapp())
        l.spara("  ", "Provgatan 1, Lund", "id-1")
        assertEquals("Provgatan 1, Lund", l.resor.value.single().namn)
    }

    @Test fun sammaPlatsSparasInteTvaGanger() {
        val l = SokresLager(mapp())
        l.spara("Jobbet", "Provgatan 1, Lund", "id-1")
        assertTrue(l.finns("id-1")); assertFalse(l.finns("id-2"))
        assertEquals(SokresLager.Svar.SPARAD, l.spara("Kontoret", "Provgatan 1, Lund", "id-1"))
        assertEquals(listOf("Jobbet"), l.resor.value.map { it.namn })
    }

    @Test fun denSjatteNekasOchEnBorttagenGerPlats() {
        val m = mapp(); val l = SokresLager(m)
        repeat(Sokresor.MAX) { assertEquals(SokresLager.Svar.SPARAD, l.spara("Resa $it", "Adress $it", "id-$it")) }
        assertEquals(SokresLager.Svar.FULLT, l.spara("En till", "Adress 9", "id-9"))
        assertEquals(Sokresor.MAX, SokresLager(m).resor.value.size)
        l.taBort(l.resor.value[1].id)
        assertEquals(listOf("Resa 0", "Resa 2", "Resa 3", "Resa 4"), SokresLager(m).resor.value.map { it.namn })
        assertEquals(SokresLager.Svar.SPARAD, l.spara("En till", "Adress 9", "id-9"))
    }

    @Test fun denSistaBorttagnaTarBortFilen() {
        val m = mapp(); val l = SokresLager(m)
        l.spara("Jobbet", "Provgatan 1, Lund", "id-1")
        assertTrue(File(m, Sokresor.FIL).isFile)
        l.taBort(l.resor.value.single().id)
        assertTrue(l.resor.value.isEmpty()); assertFalse(File(m, Sokresor.FIL).exists())
    }

    @Test fun filenBarBaraNamnTextIdOchFran() {
        val resor = listOf(Sokresa("a", "Jobbet", "Provgatan 1, Lund", "id-1"), Sokresa("b", "Stugan", "Provvägen 3, Åre", "id-2", "Exempelvägen 2, Lund"))
        val json = Sokresor.tillJson(resor)
        assertEquals(resor, Sokresor.franJson(json))
        val a = JSONArray(json)
        (0 until a.length()).forEach { assertEquals(setOf("id", "namn", "text", "placeId", "fran"), a.getJSONObject(it).keySet()) }
    }

    @Test fun enTrasigFilGerEnTomListaOchAldrigFlerAnFem() {
        assertTrue(Sokresor.franJson("inte json").isEmpty())
        assertTrue(Sokresor.franJson("""[{"id":"a","namn":"Jobbet"}]""").isEmpty())
        val sju = (1..7).map { Sokresa("$it", "Resa $it", "Adress $it", "id-$it") }
        assertEquals(Sokresor.MAX, Sokresor.franJson(Sokresor.tillJson(sju)).size)
    }
}
