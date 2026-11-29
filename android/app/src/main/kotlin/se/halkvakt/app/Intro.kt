// Introduktionens val (kort #652): vilken skärm som visas efter vilket svar. Ren logik utan Android, så att den
// går att prova i JVM (IntroTest). Skärmarna bor i ui/IntroSkarm.kt, rutorna begärs i MainActivity.
package se.halkvakt.app

object Intro {
    /** Som på iPhone sedan DECISIONS #979: välkomstens tre bilder, platsen (med Alltid och självstarten), notiserna, klart. */
    enum class Steg { VALKOMMEN, PLATSEN, NOTISER, KLAR }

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

    /** En installation som redan har gett platsen har använt appen före introduktionen och får inte den påtvingad. */
    fun visasVidStart(introKlar: Boolean, harPlats: Boolean): Boolean = !introKlar && !harPlats
}
