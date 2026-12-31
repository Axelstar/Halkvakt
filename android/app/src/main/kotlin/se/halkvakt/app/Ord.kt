// THE WORDS OF VARIANT 2 (Malin's board "Variant 2 · varje val från början till slut", 3/12 2026), in one place so that they
// can be corrected without rebuilding the screens: the introduction, the final screen, the start page's box, the sheets, the
// group Notiser under Inställningar and Integritet. The app has no strings.xml; this file is where these texts live. The
// iPhone's words, with "telefonen" and "Android" where the board says iPhone, and Android's own steps where they differ
// (one location dialog, Tillåt alltid on a page in the phone's settings, Fysisk aktivitet and Enheter i närheten).
// Pure Kotlin without Android, so the rules that pick a text can be tested (IntroTest, KommunvarningTest).
package se.halkvakt.app

object Ord {
    /** The sentence on the start page, in the introduction and under Integritet (Platsord.lofte on iPhone). A Play production
     *  build carries the old one until platsdelningen is released there. */
    fun lofte(platsdelning: Boolean) =
        if (platsdelning) "Din exakta position skickas aldrig till Halkvakt av sig själv." else "Din position skickas aldrig till Halkvakt av sig själv."

    // ── Välkomsten (0a, 0b, 0c, 0d; 0d is Malin's fourth picture 4/12, DECISIONS #1047) ──
    val BILDTITLAR = listOf("Hör om halkan innan du är där", "Planera resan, eller bara kör", "Så får du ut mest av Halkvakt",
        "Du kör, du bedömer väglaget")
    /** 0d, and the sheet behind the start page's row with the same title. */
    const val BEDOMER_RUBRIK = "Du kör, du bedömer väglaget"
    const val BEDOMER_RAD = "Halkvakt är ett stöd, inte en garanti"
    const val BEDOMER_INGRESS = "Halkvakt är ett stöd, inte en garanti. Den säger till när vi vet något om vägen framför dig."
    val BEDOMER_RADER = listOf(
        "Trafikverkets rapporter" to "Väglag, olyckor, vilt och fartkameror.",
        "Vägväderstationer" to "Mäter hur kall vägbanan är. Kall och fuktig väg ger frysrisk.",
        "Tyst är inte samma som fritt" to "På mindre vägar och mellan stationerna kan Halkvakt vara tyst. Kör alltid efter väglaget.",
    )
    const val KOM_IGANG = "Kom igång"
    const val REPLIK = "Risk för halka på väg 40 framför dig."   // the engine's real line (DECISIONS #444)
    const val KORT_ETIKETT = "Halkvakt varnar"
    const val KORT_OM = "Om 30 s"                                 // the engine's lead (warnLeadS)
    val HALKRADER = listOf(
        "Rösten och en notis" to "I telefonen eller i bilens högtalare, så att du kan fokusera på körningen.",
        "Du väljer vad vi varnar för" to "Halka, olyckor, fartkameror, vilt och frysrisk.",
        "Ungefär 30 sekunder innan" to "När vakten är igång säger Halkvakt till ungefär 30 sekunder innan du är framme vid varningen.",
    )
    val RESRADER = listOf(
        Triple("Före resan", "Planera resan", "Se varningarna längs vägen innan du åker."),
        Triple("När du kör", "Vakten startar själv", "Slipp tänka på att starta appen. Vakten startar av sig själv om du har platsdelning Alltid."),
    )
    const val RESMAL = "Till Umeå"
    const val RESVARNINGAR = "3 varningar"
    // The board's middle tile is "Bilen når 30 km/h", which is iPhone's rule. Android's self-start is the phone's activity
    // recognition and the car's Bluetooth (Autostart.kt), so the tile says that.
    val RESSTEG = listOf("Du kör från parkeringen", "Telefonen märker att du åker bil", "Vakten startar själv")
    const val MEST_PLATSEN = "Platsen: Alltid"
    const val MEST_NOTISER = "Notiser"
    const val MEST_KOMMUN = "Din kommun"
    const val MEST_LJUDET = "Ljudet på"
    /** What should be on. The row about the kommun stands only where the question is asked. */
    fun mestrader(platsdelning: Boolean) = listOfNotNull(
        MEST_PLATSEN to "Vakten startar själv, du behöver aldrig komma ihåg den.",
        MEST_NOTISER to if (platsdelning) "Se varningen på skärmen, även före resan." else "Se varningen på skärmen medan du kör.",
        (MEST_KOMMUN to "Få veta när det är halt i kommunen där telefonen står, innan du åker.").takeIf { platsdelning },
        MEST_LJUDET to "Så att du hör varningen medan du kör.",
    )
    fun mestIngress(antal: Int) = "${if (antal == 3) "Tre" else "Fyra"} saker som gör stor skillnad."

    // ── 1b: the last line on the page before Android's page about Alltid ──
    fun alltidLofte(platsdelning: Boolean) =
        if (platsdelning) "Din exakta position skickas aldrig till Halkvakt, även med Alltid." else "Din position skickas aldrig till Halkvakt, även med Alltid."

    // ── 1d: the driver starts the guard ──
    const val STARTAR_RUBRIK = "Du startar vakten"
    const val STARTAR_TEXT = "Halkvakt varnar precis som vanligt, men kan inte starta av sig själv. Du måste komma ihåg att öppna appen och starta vakten själv innan du börjar köra."
    const val STARTAR_KORT = "Låt vakten starta själv"
    const val STARTAR_KORT_TEXT = "Ändra platsen till Alltid i telefonens inställningar:"
    fun startarSteg(alltid: String) = listOf("Tryck Öppna Inställningar", "Välj Behörigheter, sedan Plats", "Välj $alltid och gå tillbaka")
    /** The location is already on Alltid, but Android's two permissions for the self-start are missing. */
    const val STARTAR_KORT_TEXT_BEHORIGHETER = "Tillåt det självstarten behöver i telefonens inställningar:"
    val STARTAR_STEG_BEHORIGHETER = listOf("Tryck Öppna Inställningar", "Välj Behörigheter", "Tillåt Fysisk aktivitet och gå tillbaka")   // Enheter i närheten är inget krav sedan DECISIONS #1162
    const val OPPNA_INSTALLNINGAR = "Öppna Inställningar"
    const val FORTSATT_UTAN_ALLTID = "Fortsätt utan Alltid"
    const val FORTSATT_UTAN_SJALVSTART = "Fortsätt utan självstart"

    // ── 2: the question ──
    // Screen 2 as Malin's board draws it (Axel 4/12 19.27, DECISIONS #1052; the iPhone uses the same words).
    const val FRAGA_RUBRIK = "När det är halt i din kommun säger Halkvakt till"
    const val EXEMPEL_PA_NOTIS = "Exempel på notis"
    const val FRAGA_EXEMPEL = "Gul varning för blixthalka i Göteborg"
    const val FRAGA_SPARAS = "Vi sparar kommunen där telefonen är när du öppnar appen och när vakten stannar, kopplat till ett slumpat nummer. Aldrig din exakta position. Halka är säsongsbunden, så kommunerna sparas från en vinter till nästa. Läs mer eller ta bort delning när du vill under Integritet."
    /** Why the list is kept 12 months (Axel 4/12, DECISIONS #1044): in the sheet; the question says it in its box (#1052). */
    const val VARFOR_12_MANADER = "Halka är säsongsbunden. Med 90 dagar töms listan under sommaren, och nästa vinter vet appen inte längre var du brukar köra. Med 12 månader följer listan med från en vinter till nästa."
    const val VARFOR_12_MANADER_RUBRIK = "Därför 12 månader."
    const val POLICY_LANK = "Läs mer i vår integritetspolicy."
    const val POLICY = "https://halkvakt.se/integritet.html"
    const val JA = "Ja, varna mig"
    const val INTE_NU = "Inte nu"

    // ── 3a, 3c, 3b: the notification step ──
    const val NOTIS_RUBRIK = "Få varningar under körningen"
    const val NOTIS_RUBRIK_PA = "Se varningen på skärmen"
    const val NOTIS_TEXT = "Rösten varnar alltid. Med notiser syns varningen också som en banner överst på skärmen, vilken app du än har framme."
    const val NOTIS_EXEMPEL = "Fartkamera om 500 meter. Gränsen är 80."   // the engine's real line
    const val BANNER_ETIKETT = "Fartkamera · 500 m"
    const val BANNER_TID = "6 s"
    const val REKOMMENDERAS = "Rekommenderas"
    const val REKOMMENDERAS_RUBRIK = "Halkvakt fungerar bäst med notiser."
    const val REKOMMENDERAS_TEXT = "Många har telefonen på ljudlös eller låg volym. Då är det bannern som visar varningen."
    const val SLA_PA_NOTISER = "Slå på notiser"
    const val SLA_PA_I_INSTALLNINGAR = "Slå på i Inställningar"
    const val BARA_ROSTEN = "Inte nu, bara rösten"

    // ── 4a, 4b: the final screen ──
    const val REDO = "Vakten är redo"
    const val REDO_NAR_DU_STARTAR = "Redo när du startar"
    const val REDO_ALLT_PA = "Du behöver inte göra något mer. Kör som vanligt, så säger Halkvakt till."
    const val REDO_NAGOT_AV = "Kör som vanligt, så säger Halkvakt till. En del är avstängt, tryck för att ändra."
    const val HAR_DU_NU = "Det här har du nu"
    const val START_PA = "Vakten startar själv"
    const val START_PA_TEXT = "När du kör iväg. Du behöver inte öppna appen."
    const val START_AV = "Startar inte av sig själv"
    const val START_AV_TEXT = "Starta vakten i appen före varje körning."
    const val ANDRA_TILL_ALLTID = "Ändra till Alltid"
    const val SLA_PA_SJALVSTART = "Slå på självstart"
    const val VARNAR_ALLT = "Varnar för allt på vägen"
    const val VARNAR_ALLT_TEXT = "Halka, olyckor, fartkameror, vilt och frysrisk."
    fun varnarNagra(antal: Int) = "Varnar för $antal av 5 slags faror"
    const val VARNAR_NAGRA_TEXT = "Du väljer vilka under Inställningar."
    const val KOMMUN_PA = "Varningar inom kommunen"
    const val KOMMUN_PA_TEXT = "En notis när det är halt i kommunen, inte bara när du kör."
    const val KOMMUN_AV = "Inga varningar inom kommunen"
    const val KOMMUN_AV_NOTISER = "Du har godkänt kommundata, men notiserna är av. Slå på dem så får du varningarna."
    const val KOMMUN_AV_KOMMUN = "Godkänn att vi använder din kommun, så får du en notis när det är halt där."
    const val KOMMUN_AV_BADA = "Godkänn att vi använder din kommun och slå på notiser, för varningar inom kommunen och under körningen."
    /** Not on the board: the introduction shown again after the driver has turned the toggle off. */
    const val KOMMUN_AV_REGLAGET = "Du har stängt av dem. Slå på Varningar inom kommunen under Inställningar."
    const val NOTISER_PA = "Pushnotiser under resans gång"
    const val NOTISER_PA_TEXT = "För alla aktiva varningar."
    const val NOTISER_AV = "Notiserna är av"
    const val NOTISER_AV_TEXT = "Inga pushnotiser alls, varken under resans gång eller om varningar inom kommunen."
    /** A build that does not ask about the kommun. */
    const val NOTISER_AV_TEXT_UTAN_KOMMUN = "Inga pushnotiser under resans gång. Rösten varnar ändå."
    const val KLAR = "Klar"
    const val ALLT_GAR_ATT_ANDRA = "Allt går att ändra i Inställningar"

    // ── 4c: the final screen without the location ──
    const val NASTAN_REDO = "Nästan redo"
    const val NASTAN_REDO_TEXT = "En sak saknas. Utan platsen vet Halkvakt inte vad som ligger framför dig och kan inte varna."
    const val DET_HAR_SAKNAS = "Det här saknas"
    const val PLATSEN = "Platsen"
    const val EXAKT_PLATS = "Exakt plats"   // Android's own: the location is approximate
    const val PLATSEN_TEXT = "Slå på den så kan vakten varna dig på vägen."
    const val FAR_DU_MED_PLATSEN = "Det här får du när platsen är på"
    const val SLA_PA_PLATSEN = "Slå på platsen"
    const val GOR_DET_SENARE = "Gör det senare"

    // ── The start page ──
    const val STARTAR_SJALV_NAR_DU_KOR = "Vakten startar själv när du kör."
    const val TRYCK_STARTA = "Tryck Starta vakten innan du kör."
    const val BASTA_UPPLEVELSE = "För bästa upplevelse"
    /** The page Start when the phone lacks what the self-start needs (DECISIONS #1051). */
    fun sjalvstartSaknas(saknas: List<String>): String {
        val lista = if (saknas.size > 1) saknas.dropLast(1).joinToString(", ") + " och " + saknas.last() else saknas.first()
        return "Vakten kan inte starta själv. Det här saknas i telefonens inställningar för Halkvakt: $lista."
    }
    /** The page Start when the driver came back from the button's way without what the self-start needs: what to press next. */
    fun sjalvstartInteAn(steg: Sjalvstartsvagen.Steg, alltid: String): String = "Självstarten är inte på än. " + when (steg) {
        Sjalvstartsvagen.Steg.FRAGA_ALLTID -> "Tryck $SLA_PA_SJALVSTART igen och välj $alltid på telefonens sida."
        Sjalvstartsvagen.Steg.FRAGA_RORELSE -> "Tryck $SLA_PA_SJALVSTART igen och välj Tillåt när telefonen frågar."
        else -> "Följ stegen här under."
    }
    /** The way on the phone's own pages, where Android no longer asks: only what is missing (saknas, the words of the yellow line).
     *  What Android will still ask about (rorelseFragas) is left to the button. On a Samsung with Android 10 the row lies below the
     *  edge of the screen (J6, 28/12). */
    fun sjalvstartSteg(saknas: List<String>, alltid: String, ungefarlig: Boolean, rorelseFragas: Boolean): List<String> = buildList {
        add("Tryck $OPPNA_INSTALLNINGAR")
        val platsen = listOfNotNull("Välj $alltid".takeIf { "Plats: $alltid" in saknas }, "Slå på Använd exakt plats".takeIf { ungefarlig })
        if (platsen.isNotEmpty()) { add("Välj Behörigheter (rulla ned om det inte syns), sedan Plats"); addAll(platsen) }
        if (!rorelseFragas) for (namn in listOf("Fysisk aktivitet", "Enheter i närheten")) if (namn in saknas)
            add(if (size == 1) "Välj Behörigheter (rulla ned om det inte syns), sedan $namn och Tillåt" else "Gå tillbaka, välj $namn och Tillåt")
        add("Gå tillbaka till Halkvakt")
    }
    const val GA_TILL_INSTALLNINGAR = "Gå till Inställningar"
    const val KVITTO = "Klart. Varningar inom kommunen är på."

    // ── The sheets ──
    const val STANG = "Stäng"
    const val BLAD_KOMMUN = "Varningar inom din kommun"
    val BLAD_KOMMUN_STYCKEN = listOf(
        "Därför är det bra." to "Du får veta när det är halt i kommunen där telefonen står eller senast stod, även när vakten inte är på. Högst en notis om dagen, och när SMHI varnar.",
        "Det här sparar vi." to FRAGA_SPARAS,
        "Så skyddas det." to "Inget konto och inget namn. Uppgifterna raderas om du inte använder appen på 12 månader, och du kan radera dem själv under Integritet.",
        VARFOR_12_MANADER_RUBRIK to VARFOR_12_MANADER,
    )
    const val GODKANN = "Godkänn kommundata"
    const val GODKANN_OCH_NOTISER = "Godkänn och slå på notiser"
    /** Under the button where Android has not asked about notifications, so that its own dialog comes next. */
    const val NASTA_STEG_RUTAN = "I nästa steg frågar Android om notiser. Välj Tillåt."
    /** Under the button after a no in Android's dialog: it is not shown again. */
    const val NASTA_STEG_INSTALLNINGAR = "Nästa steg öppnar telefonens inställningar. Där slår du på notiser."
    const val BLAD_NOTISER = "Två sorters notiser"
    val BLAD_NOTISER_1 = "1. Under resans gång." to "Varningar på vägen framför dig när vakten är på, alltså nära dig och inte i hela kommunen. Som notis utöver rösten. Kräver bara att notiserna är på."
    val BLAD_NOTISER_2 = "2. Inom din kommun." to "En notis när det är halt i kommunen där telefonen står eller senast stod, även när du inte kör. Högst en om dagen, och när SMHI varnar."
    const val BLAD_NOTISER_3 = "När du inte kör vet appen inte var du är. För att skicka rätt varning sparar vi din kommun, kopplat till ett slumpat nummer. Aldrig din exakta position."
    const val BLAD_SJALVSTART = "Vakten startar själv"
    // The board's second paragraph says that iPhone wakes Halkvakt and that the guard starts above 30 km/h. Android wakes the
    // app through activity recognition and the car's Bluetooth, with no speed to quote, so the paragraph says that instead.
    val BLAD_SJALVSTART_STYCKEN = listOf(
        "När platsen är på Alltid känner Halkvakt av när du börjar köra och startar vakten av sig själv. Du behöver inte komma ihåg att öppna appen.",
        "Så går det till: telefonen märker att du åker bil, eller att bilens Bluetooth kopplas, och väcker Halkvakt. Då startar vakten och varnar som vanligt.",
        "Vi byggde självstarten för att det är lätt att glömma att starta vakten innan man kör. Nu kan du fokusera på körningen och har en sak mindre att komma ihåg.",
    )
    const val BLAD_SJALVSTART_OCH_NOTISER = "Självstart och notiser"
    val BLAD_SN_SJALVSTART = "Självstart." to "Med platsen på Alltid känner Halkvakt av när du börjar köra och startar vakten själv. Telefonen väcker appen när den märker att du åker bil, eller när bilens Bluetooth kopplas."
    val BLAD_SN_NOTISER = "Notiser under körningen." to "Varningar på vägen framför dig kommer som notis, utöver rösten i bilen. De gäller det som är nära dig, inte hela kommunen."
    val BLAD_SN_KOMMUN = "Notiser inom kommunen." to "En notis när det är halt i din kommun, även när du inte kör. Högst en om dagen, och när SMHI varnar. Appen vet inte var du är när du inte kör, så därför behöver du också slå på delning av kommundata."
    const val BLAD_SN_FOT = "Vi byggde det här för att det är lätt att glömma att starta vakten innan man kör. Nu kan du fokusera på körningen och har mindre att komma ihåg."
    const val BLAD_SJALVSTART_OCH_KOMMUN = "Självstart och kommundata"
    val BLAD_SK_KOMMUN = "Kommundata." to "Godkänn att vi använder din kommun, så får du en notis när det är halt där, även när du inte kör. Högst en om dagen, och när SMHI varnar. Appen vet inte var du är när du inte kör, så kommunen behövs för att rätt varning ska nå dig."

    // Without the location (S10 on the board).
    const val PLATSEN_AV = "Platsen är avstängd för Halkvakt"
    fun platsenAvText(alltid: String) = "Vakten behöver din position i telefonen för att kunna varna. Slå på Plats → Tillåt bara när appen används eller $alltid."
    // With approximate location (Android's own state, after 1f): the words of 1f, in the start page's card.
    const val EXAKT_BEHOVS = "Exakt plats behövs"
    const val EXAKT_BEHOVS_TEXT = "Med ungefärlig plats vet Halkvakt inte vilken väg du kör på, och kan inte varna."
    const val PLATSEN_UNGEFARLIG = "Platsen är ungefärlig"
    const val PLATSEN_UNGEFARLIG_TEXT = "Vakten behöver din exakta position i telefonen för att kunna varna. Slå på Plats → Använd exakt plats."
    // Under the card, where Nära dig otherwise stands (as on iPhone).
    const val HALKAN_I_LANDET = "Halkan i landet just nu"
    const val HALKAN_I_LANDET_TEXT = "Slå på platsen för att se vad som finns nära dig."
    const val BLAD_PLATSEN = "Därför behövs platsen"
    val BLAD_PLATSEN_STYCKEN = listOf(
        "Halkvakt jämför var du är med varningarna på vägen framför dig. Utan platsen vet appen inte vad som ligger framför dig och kan inte varna.",
        "Välj Alltid, så startar vakten dessutom själv när du kör. Din exakta position skickas aldrig till Halkvakt.",
    )

    // ── Inställningar ──
    const val START_AUTOMATISK = "Automatisk"
    const val START_AUTOMATISK_TEXT = "Vakten känner av när du kör och startar själv."
    const val START_MANUELL = "Manuell"
    const val START_MANUELL_TEXT = "Starta vakten i appen före varje körning. Välj Alltid för platsen så startar den själv."
    /** DECISIONS #1170: the phone has given everything, and only the toggle is off; "Välj Alltid" was untrue then. */
    const val START_MANUELL_AV_TEXT = "Starta vakten i appen före varje körning, eller slå på självstarten så startar den själv."
    // Without the location (I8 on the board): what the three rows say then.
    const val START_UTAN_PLATS = "Av"
    const val START_AV_PLATSEN = "Platsen är avstängd för Halkvakt. Vakten kan inte varna."
    const val REGLAGE_KRAVER_PLATSEN = "Kräver att platsen är på."
    const val REGLAGE_RESAN_UTAN_PLATS = "Aktiveras när du delar platsen."
    const val NOTISER = "Notiser"
    const val REGLAGE_KOMMUN = "Varningar inom kommunen"
    const val REGLAGE_PA = "En notis när det är halt i kommunen, högst en om dagen, och vid varningar från SMHI."
    const val REGLAGE_AV = "Av. Din kommun delas fortfarande, ändra under Integritet."
    const val REGLAGE_KRAVER = "Kräver att du delar din kommun. Tryck för att läsa mer och godkänna."
    const val AV_I_TELEFONEN = "Av i telefonens inställningar. Reglaget öppnar inställningar."
    const val REGLAGE_RESAN = "Under resans gång"
    const val REGLAGE_RESAN_PA = "För alla aktiva varningar."
    const val INTEGRITET_TEXT = "Kommundata, vad som sparas och Radera min data."
    const val KOMMUNDATA_PA = "Kommundata på"

    // ── Integritet ──
    // Betatestet är borttaget (DECISIONS #1044): platsdelningen är det enda undantaget.
    const val LOFTET_UNDANTAG = "All matchning mot vägdata sker lokalt i appen. Inget konto. Ett undantag, bara om du själv säger ja: platsdelningen, som sparar vilken kommun du är i."
    const val LOFTET_UTAN_UNDANTAG = "All matchning mot vägdata sker lokalt i appen. Inget konto."
    const val RAKNAREN = "Appen räknar anonymt hur många som går igenom introduktionen, vilka behörigheter som väljs, hur ofta och ungefär hur länge vakten är på, om den startar av sig själv, vilka varningar som sägs, vilka inställningar som ändras, om notiserna om kommunen och om självstarten visas och öppnas och vad som går fel. Ett ord per händelse, med appens version. Aldrig var du är, hur långt du kör eller vem du är."
    const val KOMMUNDATA = "Kommundata"
    const val DELA_MIN_KOMMUN = "Dela min kommun"
    const val DELA_TEXT = "Vi sparar kommunen där telefonen är när du öppnar appen och när vakten stannar, kopplat till ett slumpat nummer. Ger en notis när det är halt i din kommun och när SMHI varnar."
    /** The yellow box in KommunRuta, on every kommun notice (DECISIONS #1152). */
    const val RUTA_IGANG = "Se till att Halkvakt är igång under körningar, så får du varningar längs vägen med röst och notiser."
    /** The button under it, when the guard cannot start by itself (DECISIONS #1200). */
    const val RUTA_SJALVSTART = "Låt vakten starta själv"
    const val DIN_DATA = "Din data"
    const val DELAR_INTE = "Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss."
    const val KOMMUN = "Kommun"
    const val KOMMUN_INTE_LAST = "Inte läst än"
    const val SKICKAD = "Skickad"
    const val SKICKAD_INTE_AN = "Inte än"
    const val SKICKAD_FEL = "Gick inte, försöker igen"
    /** A debug build asks and shows everything but sends nothing (Platsdelning.kt). */
    const val SKICKAS_INTE = "Skickas inte från ett utvecklarbygge"
    const val DITT_NUMMER = "Ditt nummer, om du mejlar oss om din data:"
    /** The number as the board shows it: the first twelve characters of the id, in three groups (7F3A-92C1-0B4E). The row on the
     *  server carries the whole id, and these twelve are its beginning. */
    fun kortNummer(id: String): String = id.filter { it.isLetterOrDigit() }.take(12).uppercase().chunked(4).joinToString("-")
    const val RADERA = "Radera min data"
    const val RADERAR = "Raderar"
    const val RADERING_FEL = "Det gick inte att nå servern. Raden tas bort nästa gång appen öppnas med nät."
}
