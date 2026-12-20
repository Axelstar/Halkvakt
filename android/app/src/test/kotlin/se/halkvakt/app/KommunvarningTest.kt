// The rules for the kommun warnings (variant 2, Malin's yes 3/12): the toggle's table, row by row, and the start page's box.
package se.halkvakt.app

import se.halkvakt.app.Kommunvarning.Blad
import se.halkvakt.app.Kommunvarning.Lage
import se.halkvakt.app.Kommunvarning.Sak
import se.halkvakt.app.Kommunvarning.Tryck
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class KommunvarningTest {
    @Test fun reglagetsTabellRadForRad() {
        val r1 = Kommunvarning.rad(Lage(notiser = true, delar = true, reglage = true))
        assertTrue(r1.pa); assertEquals(Ord.REGLAGE_PA, r1.text); assertEquals(Tryck.STANG_AV, r1.tryck)
        val r2 = Kommunvarning.rad(Lage(notiser = true, delar = true, reglage = false))
        assertFalse(r2.pa); assertEquals(Ord.REGLAGE_AV, r2.text); assertEquals(Tryck.SLA_PA, r2.tryck)
        val r3 = Kommunvarning.rad(Lage(notiser = true, delar = false, reglage = false))
        assertFalse(r3.pa); assertEquals(Ord.REGLAGE_KRAVER, r3.text); assertEquals(Tryck.BLADET, r3.tryck)
        val r4 = Kommunvarning.rad(Lage(notiser = false, delar = true, reglage = true))
        assertFalse(r4.pa, "notiserna är av i telefonen: reglaget visas av"); assertEquals(Ord.AV_I_TELEFONEN, r4.text)
        assertTrue(r4.gul); assertEquals(Tryck.NOTISERNA, r4.tryck)
        val r5 = Kommunvarning.rad(Lage(notiser = false, delar = false, reglage = false))
        assertFalse(r5.pa); assertEquals(Ord.REGLAGE_KRAVER, r5.text); assertEquals(Tryck.BLADET, r5.tryck, "bladet först, sedan telefonens inställningar")
    }

    @Test fun enVarningSkickasBaraNarAllaTreArSanna() {
        for (a in listOf(true, false)) for (b in listOf(true, false)) for (c in listOf(true, false))
            assertEquals(a && b && c, Lage(a, b, c).skickas, "A=$a B=$b C=$c")
    }

    @Test fun ettTryckIBladetSatterBadeDelningenOchReglaget() {
        assertEquals(Lage(true, true, true), Kommunvarning.godkann(Lage(true, false, false)))
        assertEquals(Lage(false, true, true), Kommunvarning.godkann(Lage(false, false, false)), "notiserna slås på i telefonen, inte av bladet")
    }

    @Test fun reglagetSlasAldrigPaUtanDelning() {
        val utan = Lage(notiser = true, delar = false, reglage = false)
        assertEquals(utan, Kommunvarning.tryck(utan), "trycket öppnar bladet och ändrar ingenting")
        // A stored C without B (should never happen) still shows off and asks for the consent.
        assertFalse(Kommunvarning.rad(Lage(true, false, true)).pa)
    }

    @Test fun reglagetStangsUtanAttDelningenStangs() {
        val av = Kommunvarning.tryck(Lage(true, true, true))
        assertEquals(Lage(true, true, false), av, "kommunen delas fortfarande")
        assertEquals(Lage(true, true, true), Kommunvarning.tryck(av), "och slås på direkt igen")
    }

    @Test fun stangsDelningenSlocknarVarningarna() {
        val efter = Kommunvarning.slutaDela(Lage(true, true, true))
        assertEquals(Lage(true, false, false), efter)
        assertEquals(Tryck.BLADET, Kommunvarning.rad(efter).tryck, "kräver nytt godkännande")
    }

    @Test fun rutanPaStartsidanHarEnRadPerSakSomSaknas() {
        assertEquals(emptyList(), Kommunvarning.saknas(sjalvstart = true, notiser = true, delar = true))
        assertNull(Kommunvarning.blad(emptyList()), "inget saknas: ingen ruta")
        assertEquals(listOf(Sak.ALLTID, Sak.NOTISER, Sak.KOMMUN), Kommunvarning.saknas(false, false, false))
        assertEquals(listOf(Sak.NOTISER), Kommunvarning.saknas(true, false, null), "butiksbygget frågar inte om kommunen")
    }

    @Test fun bladetOchLankenFoljerVadSomSaknas() {
        assertEquals(Blad.KOMMUN, Kommunvarning.blad(listOf(Sak.KOMMUN)))
        assertEquals("Godkänn kommundata", Kommunvarning.lank(listOf(Sak.KOMMUN)))
        assertEquals(Blad.NOTISER, Kommunvarning.blad(listOf(Sak.NOTISER)))
        assertEquals(Blad.NOTISER, Kommunvarning.blad(listOf(Sak.NOTISER, Sak.KOMMUN)), "självstarten är på: två sorters notiser")
        assertEquals(Blad.SJALVSTART, Kommunvarning.blad(listOf(Sak.ALLTID)))
        assertEquals(Blad.SJALVSTART_OCH_KOMMUN, Kommunvarning.blad(listOf(Sak.ALLTID, Sak.KOMMUN)))
        assertEquals(Blad.SJALVSTART_OCH_NOTISER, Kommunvarning.blad(listOf(Sak.ALLTID, Sak.NOTISER)), "kommunen är redan godkänd: två stycken")
        assertEquals(Blad.SJALVSTART_NOTISER_OCH_KOMMUN, Kommunvarning.blad(listOf(Sak.ALLTID, Sak.NOTISER, Sak.KOMMUN)), "tre stycken")
        assertEquals("Gå till Inställningar", Kommunvarning.lank(listOf(Sak.NOTISER, Sak.KOMMUN)))
    }

    // DECISIONS #1170: with everything given and only the toggle off the row says Självstart på, not Plats: Alltid.
    @Test fun onlyTheToggleOffSaysSjalvstart() {
        assertEquals(listOf(Sak.SJALVSTART), Kommunvarning.saknas(false, true, null, behorigheterOk = true))
        assertEquals(Kommunvarning.Blad.SJALVSTART, Kommunvarning.blad(listOf(Sak.SJALVSTART)))
        assertEquals(Kommunvarning.Blad.SJALVSTART_OCH_NOTISER, Kommunvarning.blad(listOf(Sak.SJALVSTART, Sak.NOTISER)))
    }
}
