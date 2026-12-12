// Platsdelningen: what the app sends to app-enhet and when (mirror of iOS Platsdelning.swift and of app-enhet/regler.ts).
package se.halkvakt.app

import org.json.JSONObject
import se.halkvakt.app.Platsdelning.Besok
import se.halkvakt.app.Platsdelning.Lage
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PlatsdelningTest {
    private val dygn = 86_400_000L
    private val id = "3f2b8c1e-5a4d-4e6f-9a7b-0c1d2e3f4a5b"

    @Test fun jaSatterBadeDelningenOchReglagetOchSkaparNumretEnGang() {
        val ja = Platsdelning.svara(Lage(), ja = true, nyttId = id)
        assertTrue(ja.delar); assertTrue(ja.reglage); assertEquals(id, ja.id); assertTrue(ja.andrad)
        assertEquals(id, Platsdelning.svara(ja, ja = true, nyttId = "ett-annat").id, "numret byts inte av ett ja till")
    }

    @Test fun nejStangerReglagetOchBeharNumretTillsRadenArBorta() {
        val nej = Platsdelning.svara(Platsdelning.svara(Lage(), true, id), ja = false, nyttId = "")
        assertFalse(nej.delar); assertFalse(nej.reglage); assertEquals(id, nej.id, "raden på servern ska kunna tas bort")
        assertFalse(Platsdelning.skaSkickas(nej.copy(kommun = "1480"), 0L), "efter ett nej skickas ingenting")
        assertEquals(null, Platsdelning.svara(Lage(), ja = false, nyttId = "").id, "ett nej utan tidigare ja skapar inget nummer")
    }

    @Test fun kommunlistanBarDeTioSenasteFranTolvManader() {
        var l = Platsdelning.svara(Lage(), true, id).copy(andrad = false)
        l = Platsdelning.notera(l, "1480", "Göteborg", 0L)
        assertTrue(l.andrad, "en ny kommun skickas"); assertEquals("1480", l.kommun)
        l = Platsdelning.notera(l.copy(andrad = false), "1480", "Göteborg", dygn)
        assertFalse(l.andrad, "samma kommun igen ändrar inte listans koder"); assertEquals(dygn, l.kommuner.single().sedd)
        l = Platsdelning.notera(l, "1280", "Malmö", 300 * dygn)
        assertEquals(listOf("1280", "1480"), l.kommuner.map { it.k }, "Göteborg sågs för 299 dagar sedan: inom tolv månader")
        l = Platsdelning.notera(l, "1280", "Malmö", 367 * dygn)
        assertEquals(listOf("1280"), l.kommuner.map { it.k }, "Göteborg sågs för mer än 365 dagar sedan")
        (1..12).forEach { l = Platsdelning.notera(l, "01${10 + it}", "K$it", 367 * dygn + it) }
        assertEquals(Platsdelning.MAX_KOMMUNER, l.kommuner.size); assertEquals("0122", l.kommuner.first().k, "senast sedda först")
    }

    @Test fun radenSkickasNarDenArNyAndradEllerAldreAnEttDygn() {
        val l = Lage(svar = true, id = id, kommun = "1480", kommuner = listOf(Besok("1480", "Göteborg", 0L)), skickad = 10 * dygn)
        assertFalse(Platsdelning.skaSkickas(l, 10 * dygn + 1000))
        assertTrue(Platsdelning.skaSkickas(l.copy(andrad = true), 10 * dygn + 1000))
        assertTrue(Platsdelning.skaSkickas(l, 11 * dygn + 1))
        assertFalse(Platsdelning.skaSkickas(l.copy(kommun = null, andrad = true), 20 * dygn), "utan kommun finns inget att skicka")
        assertFalse(Platsdelning.skaSkickas(Lage(kommun = "1480", andrad = true), 20 * dygn), "aldrig utan förarens ja")
    }

    @Test fun kroppenBarBaraFaltenServernTarEmot() {
        val l = Lage(svar = true, id = id, kommun = "1480", kommunNamn = "Göteborg",
            kommuner = listOf(Besok("1480", "Göteborg", 5L), Besok("1280", "Malmö", 3L)), reglage = true)
        val o = JSONObject(Platsdelning.kropp(l))
        assertEquals(setOf("id", "app", "kommun", "erbj", "kommuner", "varn"), o.keySet(), "ett okänt fält fäller anropet (app-enhet/regler.ts)")
        assertEquals(true, o.get("varn"), "reglaget Varningar inom kommunen")
        assertEquals(false, JSONObject(Platsdelning.kropp(l.copy(reglage = false))).get("varn"), "reglaget av: kommunen delas, men servern skickar ingen kommunvarning")
        assertEquals(id, o.get("id")); assertEquals("android", o.get("app")); assertEquals("1480", o.get("kommun")); assertEquals(false, o.get("erbj"))
        assertEquals("""["1480","1280"]""", o.getJSONArray("kommuner").toString(), "bara koder: inget namn, ingen tid")
        val medAdress = JSONObject(Platsdelning.kropp(l.copy(token = "f".repeat(152))))
        assertEquals("f".repeat(152), medAdress.get("token"), "notisadressen från Google följer med när den finns")
        assertEquals(setOf("id", "app", "kommun", "erbj", "kommuner", "varn", "token"), medAdress.keySet())
    }

    @Test fun notisadressenSparasBaraEfterJaOchSkickasNarDenArNy() {
        val ja = Lage(svar = true, id = id, kommun = "1480")
        assertEquals(null, Platsdelning.nyAdress(Lage(), "adress").token, "ingen adress före förarens ja")
        assertEquals(null, Platsdelning.nyAdress(Lage(svar = false, id = id), "adress").token, "ingen adress efter ett nej")
        val ny = Platsdelning.nyAdress(ja, "adress")
        assertEquals("adress", ny.token); assertTrue(ny.andrad, "en ny adress skickas")
        assertFalse(Platsdelning.nyAdress(ny.copy(andrad = false), "adress").andrad, "samma adress igen ändrar ingenting")
    }

    @Test fun enNotisVisasAldrigMedanVaktenGarOchBaraNarAllaTreLagenArPa() {
        val m = mapOf("slag" to "varning", "rubrik" to "Gul varning för blixthalka i Göteborg", "text" to "Kör försiktigt.")
        assertEquals("Gul varning för blixthalka i Göteborg" to "Kör försiktigt.", Kommunnotis.notis(m, vaktenGar = false, skickas = true))
        assertEquals(null, Kommunnotis.notis(m, vaktenGar = true, skickas = true), "aldrig när du kör (DECISIONS #923)")
        assertEquals(null, Kommunnotis.notis(m, vaktenGar = false, skickas = false), "reglaget stängt sedan servern senast hörde")
        assertEquals("Prov" to "Hej", Kommunnotis.notis(mapOf("slag" to "prov", "rubrik" to "Prov", "text" to "Hej"), vaktenGar = false, skickas = false), "provnotisen går till en telefon, inte efter kommunen")
        assertEquals(null, Kommunnotis.notis(mapOf("slag" to "varning", "rubrik" to "Bara rubrik"), vaktenGar = false, skickas = true), "ett ofullständigt meddelande visas inte")
    }

    @Test fun enVarningUnderKorningHallsTillsVaktenStannar() {
        val m = mapOf("slag" to "varning", "rubrik" to "Halka i Lund", "text" to "T", "varfor" to "V", "sen" to "S")
        assertTrue(Kommunnotis.halls(m, vaktenGar = true, skickas = true), "hålls under körning (DECISIONS #1116)")
        assertFalse(Kommunnotis.halls(m, vaktenGar = false, skickas = true), "visas direkt när vakten inte går")
        assertFalse(Kommunnotis.halls(m, vaktenGar = true, skickas = false), "inte när reglaget är av")
        assertFalse(Kommunnotis.halls(mapOf("slag" to "erbjudande", "rubrik" to "R", "text" to "T"), vaktenGar = true, skickas = true), "ett erbjudande hålls inte")
    }
}
