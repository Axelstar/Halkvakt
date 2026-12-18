// Introduktionen (kort #652): vilken skärm som följer på vilket svar i Androids rutor.
package se.halkvakt.app

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class IntroTest {
    @Test fun platsstegetHarEttLagePerSvar() {
        assertEquals(Intro.PlatsSkarm.FRAGA, Intro.platsSkarm(exakt = false, ungefarlig = false, fragad = false))
        assertEquals(Intro.PlatsSkarm.KLAR, Intro.platsSkarm(exakt = true, ungefarlig = true, fragad = true))
        assertEquals(Intro.PlatsSkarm.EXAKT_BEHOVS, Intro.platsSkarm(exakt = false, ungefarlig = true, fragad = true), "ungefärlig plats räcker inte")
        assertEquals(Intro.PlatsSkarm.NEKAD, Intro.platsSkarm(exakt = false, ungefarlig = false, fragad = true))
        assertEquals(Intro.PlatsSkarm.EXAKT_BEHOVS, Intro.platsSkarm(exakt = false, ungefarlig = true, fragad = false), "ändrad i inställningarna")
    }

    @Test fun bakgrundsplatsenBegarsForstOchRutornaEfterat() {
        assertEquals(Intro.Sjalv.FRAGA, Intro.efterHelaTiden(bakgrund = true), "sidan står kvar medan Android frågar om rörelse och Bluetooth")
        assertEquals(Intro.Sjalv.STARTAR_SJALV, Intro.efterHelaTiden(bakgrund = false), "valde inte Tillåt alltid")
        assertEquals(Intro.Sjalv.PA, Intro.efterSjalvstartsrutorna(beviljade = true, bakgrund = true))
        assertEquals(Intro.Sjalv.STARTAR_SJALV, Intro.efterSjalvstartsrutorna(beviljade = false, bakgrund = true), "ett nej: föraren startar själv")
        assertEquals(Intro.Sjalv.STARTAR_SJALV, Intro.efterSjalvstartsrutorna(beviljade = false, bakgrund = false))
        assertEquals(Intro.Sjalv.FRAGA, Intro.efterSjalvstartsrutorna(beviljade = true, bakgrund = false), "bakgrundsplatsen togs bort under tiden: fråga igen")
    }

    @Test fun notiserFragasBaraDarAndroidKraverEttJa() {
        assertEquals(Intro.NotisSkarm.FRAGA, Intro.notisSkarm(pa = false, fragas = true, fragad = false))
        assertEquals(Intro.NotisSkarm.AV, Intro.notisSkarm(pa = false, fragas = true, fragad = true))
        assertEquals(Intro.NotisSkarm.PA, Intro.notisSkarm(pa = true, fragas = false, fragad = false), "före Android 13 är de på")
        assertEquals(Intro.NotisSkarm.AV, Intro.notisSkarm(pa = false, fragas = false, fragad = false), "avstängda i systemet")
    }

    @Test fun slutskarmenFoljerPlatsenOchSjalvstarten() {
        assertEquals(Intro.SlutSkarm.REDO, Intro.slutSkarm(exakt = true, sjalvstart = true))
        assertEquals(Intro.SlutSkarm.REDO_NAR_DU_STARTAR, Intro.slutSkarm(exakt = true, sjalvstart = false))
        assertEquals(Intro.SlutSkarm.NASTAN_REDO, Intro.slutSkarm(exakt = false, sjalvstart = false))
        assertEquals(Intro.SlutSkarm.NASTAN_REDO, Intro.slutSkarm(exakt = false, sjalvstart = true), "utan exakt plats kan vakten inte varna")
    }

    @Test fun enInstallationSomRedanGettPlatsenFarInteIntroduktionen() {
        assertTrue(Intro.visasVidStart(introKlar = false, harPlats = false), "ny installation")
        assertFalse(Intro.visasVidStart(introKlar = false, harPlats = true), "använde appen före introduktionen; fotostudion likaså")
        assertFalse(Intro.visasVidStart(introKlar = true, harPlats = false))
    }

    /** Bengt 18/12 (DECISIONS #1162): stängd efter platsfrågan, med Alltid eller bara När du använder appen. Platsen finns,
     *  men introduktionen var påbörjad: den visas igen och fortsätter där föraren slutade. */
    @Test fun enPaborjadIntroduktionFortsatterDarForarenSlutade() {
        assertTrue(Intro.visasVidStart(introKlar = false, harPlats = true, paborjad = true), "stängd efter platsfrågan")
        assertTrue(Intro.visasVidStart(introKlar = false, harPlats = false, paborjad = true))
        assertFalse(Intro.visasVidStart(introKlar = true, harPlats = true, paborjad = true), "genomgången är genomgången")
        assertEquals(Intro.Steg.PLATSEN, Intro.startSteg("PLATSEN"))
        assertEquals(Intro.Steg.NOTISER, Intro.startSteg("NOTISER"))
        assertEquals(Intro.Steg.VALKOMMEN, Intro.startSteg(null), "inget sparat steg: från början")
        assertEquals(Intro.Steg.VALKOMMEN, Intro.startSteg("OKANT"), "ett steg som inte finns längre: från början")
    }

    /** Tillbaka på sidan före Alltid med Alltid redan valt (Android stängde appen bakom systemets sida): vidare direkt, en gång. */
    @Test fun alltidRedanValtGarVidareSjalvEnGang() {
        val S = Intro.Steg.PLATSEN; val F = Intro.Sjalv.FRAGA
        assertTrue(Intro.gaVidareSjalv(S, exakt = true, bakgrund = true, sjalv = F, redanBegard = false))
        assertFalse(Intro.gaVidareSjalv(S, exakt = true, bakgrund = true, sjalv = F, redanBegard = true), "rutorna begärs inte två gånger")
        assertFalse(Intro.gaVidareSjalv(S, exakt = true, bakgrund = false, sjalv = F, redanBegard = false), "bara När du använder appen: sidan står kvar")
        assertFalse(Intro.gaVidareSjalv(S, exakt = false, bakgrund = true, sjalv = F, redanBegard = false))
        assertFalse(Intro.gaVidareSjalv(S, exakt = true, bakgrund = true, sjalv = Intro.Sjalv.STARTAR_SJALV, redanBegard = false), "ett nej i rutorna står kvar")
        assertFalse(Intro.gaVidareSjalv(Intro.Steg.NOTISER, exakt = true, bakgrund = true, sjalv = F, redanBegard = false))
    }

    @Test fun fraganOmKommunenKommerBaraMedExaktPlats() {
        assertEquals(Intro.Steg.FRAGAN, Intro.efterPlatsen(exakt = true, fragas = true))
        assertEquals(Intro.Steg.NOTISER, Intro.efterPlatsen(exakt = false, fragas = true), "utan exakt plats kan telefonen inte räkna ut kommunen")
        assertEquals(Intro.Steg.NOTISER, Intro.efterPlatsen(exakt = true, fragas = false), "butiksbygget frågar inte, och den som redan svarat får inte frågan igen")
    }

    @Test fun efterNotisrutanKommerSlutskarmenEllerStegetOmAvslagnaNotiser() {
        assertEquals(Intro.Steg.KLAR, Intro.efterNotisrutan(notiser = true), "Tillåt, eller notiserna var redan på")
        assertEquals(Intro.Steg.NOTISER, Intro.efterNotisrutan(notiser = false), "Tillåt inte: steget med Slå på i Inställningar (3c)")
    }

    @Test fun slutskarmensRadOmKommunenHarEttLagePerKombination() {
        assertEquals(Intro.KommunRad.PA, Intro.kommunRad(tillaten = true, delar = true, reglage = true, notiser = true))
        assertEquals(Intro.KommunRad.NOTISER_AV, Intro.kommunRad(tillaten = true, delar = true, reglage = true, notiser = false))
        assertEquals(Intro.KommunRad.KOMMUN_AV, Intro.kommunRad(tillaten = true, delar = false, reglage = false, notiser = true))
        assertEquals(Intro.KommunRad.BADA_AV, Intro.kommunRad(tillaten = true, delar = false, reglage = false, notiser = false))
        assertEquals(Intro.KommunRad.REGLAGET_AV, Intro.kommunRad(tillaten = true, delar = true, reglage = false, notiser = true), "introduktionen visad igen efter att föraren stängt av reglaget")
        assertEquals(null, Intro.kommunRad(tillaten = false, delar = true, reglage = true, notiser = true), "butiksbygget har ingen rad om kommunen")
    }

    @Test fun lampanArGronBaraNarAlltArPa() {
        assertTrue(Intro.alltPa(sjalvstart = true, notiser = true, kommun = Intro.KommunRad.PA))
        assertTrue(Intro.alltPa(sjalvstart = true, notiser = true, kommun = null), "butiksbygget: raden om kommunen finns inte")
        assertFalse(Intro.alltPa(sjalvstart = false, notiser = true, kommun = Intro.KommunRad.PA))
        assertFalse(Intro.alltPa(sjalvstart = true, notiser = false, kommun = Intro.KommunRad.NOTISER_AV))
        assertFalse(Intro.alltPa(sjalvstart = true, notiser = true, kommun = Intro.KommunRad.KOMMUN_AV))
    }

    @Test fun numretVisasSomPaBradan() {
        assertEquals("1033-5E2A-EEDB", Ord.kortNummer("10335e2a-eedb-46ca-8214-29b24820e65a"), "de tolv första tecknen i tre grupper, som 7F3A-92C1-0B4E på brädan")
        assertEquals("AB12", Ord.kortNummer("ab12"), "ett kortare id visas som det är")
    }
}
