// Introduktionens val (kort #652): vilken skärm som visas efter vilket svar. Ren logik utan Android, så att den
// går att prova i JVM (IntroTest). Skärmarna bor i ui/IntroSkarm.kt, rutorna begärs i MainActivity.
package se.halkvakt.app

object Intro {
    /** Som på iPhone (variant 2, 3/12): välkomstens tre bilder, platsen (med Alltid och självstarten), frågan om kommunen, notiserna, klart. */
    enum class Steg { VALKOMMEN, PLATSEN, FRAGAN, NOTISER, KLAR }

    /** Platsstegets lägen, efter vad Android svarar. */
    enum class PlatsSkarm { FRAGA, KLAR, EXAKT_BEHOVS, NEKAD }
    /** Platsstegets lägen när platsen är exakt: sidan före "Tillåt alltid" (den står kvar bakom Androids rutor), på, eller föraren startar själv. */
    enum class Sjalv { FRAGA, PA, STARTAR_SJALV }
    enum class NotisSkarm { FRAGA, PA, AV }
    enum class SlutSkarm { REDO, REDO_NAR_DU_STARTAR, NASTAN_REDO }

    /** exakt = ACCESS_FINE_LOCATION, ungefarlig = bara COARSE. fragad = platsrutan har visats i den här introduktionen. */
    fun platsSkarm(exakt: Boolean, ungefarlig: Boolean, fragad: Boolean): PlatsSkarm = when {
        exakt -> PlatsSkarm.KLAR
        ungefarlig -> PlatsSkarm.EXAKT_BEHOVS
        fragad -> PlatsSkarm.NEKAD
        else -> PlatsSkarm.FRAGA
    }

    /** Efter systemets sida om "Tillåt alltid" (kod 12), som begärs först, direkt efter sidan som förklarar den. Med ett ja
     *  står sidan kvar (FRAGA) medan Android frågar om rörelse och Bluetooth; utan startar föraren själv. */
    fun efterHelaTiden(bakgrund: Boolean): Sjalv = if (bakgrund) Sjalv.FRAGA else Sjalv.STARTAR_SJALV

    /** Efter rutorna om rörelse och Bluetooth (kod 11), som bara begärs när bakgrundsplatsen finns. */
    fun efterSjalvstartsrutorna(beviljade: Boolean, bakgrund: Boolean): Sjalv = when {
        !beviljade -> Sjalv.STARTAR_SJALV
        bakgrund -> Sjalv.PA
        else -> Sjalv.FRAGA
    }

    /** fragas = Android 13+, där notiser kräver ett ja. Äldre Android har dem på från början. */
    fun notisSkarm(pa: Boolean, fragas: Boolean, fragad: Boolean): NotisSkarm = when {
        pa -> NotisSkarm.PA
        fragas && !fragad -> NotisSkarm.FRAGA
        else -> NotisSkarm.AV
    }

    fun slutSkarm(exakt: Boolean, sjalvstart: Boolean): SlutSkarm = when {
        !exakt -> SlutSkarm.NASTAN_REDO
        sjalvstart -> SlutSkarm.REDO
        else -> SlutSkarm.REDO_NAR_DU_STARTAR
    }

    /** After the location step: the kommun question only with exact location (the phone cannot work out the kommun without it),
     *  only where the build may ask (Platsdelning.tillaten) and only for a driver who has not answered. */
    fun efterPlatsen(exakt: Boolean, fragas: Boolean): Steg = if (exakt && fragas) Steg.FRAGAN else Steg.NOTISER

    /** After Android's notification dialog, whether it came from "Ja, varna mig" or from the notification step: with
     *  notifications on the final screen, after a no the notification step in its state "avslagna" (3c on the board), which
     *  leads to the phone's settings. With notifications already on no dialog is shown, and the answer is the same. */
    fun efterNotisrutan(notiser: Boolean): Steg = if (notiser) Steg.KLAR else Steg.NOTISER

    /** The final screen's row about the kommun warnings. null where the build does not ask about the kommun. */
    enum class KommunRad { PA, REGLAGET_AV, NOTISER_AV, KOMMUN_AV, BADA_AV }
    fun kommunRad(tillaten: Boolean, delar: Boolean, reglage: Boolean, notiser: Boolean): KommunRad? = when {
        !tillaten -> null
        delar && notiser -> if (reglage) KommunRad.PA else KommunRad.REGLAGET_AV
        delar -> KommunRad.NOTISER_AV
        notiser -> KommunRad.KOMMUN_AV
        else -> KommunRad.BADA_AV
    }

    /** The light in the top bar of the final screen: green only when every row is on. */
    fun alltPa(sjalvstart: Boolean, notiser: Boolean, kommun: KommunRad?): Boolean =
        sjalvstart && notiser && (kommun == null || kommun == KommunRad.PA)

    /** En installation som redan har gett platsen har använt appen före introduktionen och får inte den påtvingad. En
     *  påbörjad introduktion (DECISIONS #1162) visas igen: platsen kom då ur introduktionen själv, och föraren stängde appen
     *  före resten (Bengt 18/12: rörelse, Bluetooth och notiser frågades aldrig, och självstarten förblev av). */
    fun visasVidStart(introKlar: Boolean, harPlats: Boolean, paborjad: Boolean = false): Boolean = !introKlar && (!harPlats || paborjad)

    /** Steget en påbörjad introduktion fortsätter på: där föraren slutade. Utan sparat steg börjar den från början. */
    fun startSteg(sparat: String?): Steg = Steg.entries.firstOrNull { it.name == sparat } ?: Steg.VALKOMMEN

    /** DECISIONS #1162: tillbaka på sidan före "Tillåt alltid" när Alltid redan är valt går introduktionen vidare av sig själv,
     *  också när Android stängde appen medan systemets sida var öppen (då kommer svaret på rutan aldrig). En gång per sida,
     *  så att Androids rutor om rörelse och Bluetooth inte begärs två gånger. */
    fun gaVidareSjalv(steg: Steg, exakt: Boolean, bakgrund: Boolean, sjalv: Sjalv, redanBegard: Boolean): Boolean =
        steg == Steg.PLATSEN && exakt && bakgrund && sjalv == Sjalv.FRAGA && !redanBegard
}
