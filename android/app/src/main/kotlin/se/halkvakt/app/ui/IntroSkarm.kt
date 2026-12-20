// Introduktionen (kort #652), ombyggd som iPhone-appens 28/11 (DECISIONS #979) och som variant 2 den 3/12: välkomstens tre
// bilder, platsen med Alltid, frågan om kommunen (bara där Platsdelning.tillaten), notiserna och en slutskärm med fyra rader.
// Samma upplägg och texter som på iPhone, ritad för Androids egna rutor.
// Varje skärm före en ruta är redogörelsen Play kräver, och säger vilket val som ska göras. Varje svar har sitt läge.
// Vilken skärm som följer på vilket svar avgörs i Intro.kt (ren logik, IntroTest); rutorna begärs i MainActivity.
package se.halkvakt.app.ui

import android.view.accessibility.AccessibilityManager
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import se.halkvakt.app.Intro
import se.halkvakt.app.Intro.Sjalv
import se.halkvakt.app.Intro.Steg
import se.halkvakt.app.Ord
import se.halkvakt.app.MainActivity
import se.halkvakt.app.MainActivity.Plats
import se.halkvakt.app.Platsdelning
import se.halkvakt.app.Prefs
import se.halkvakt.app.Raknare
import se.halkvakt.engine.HazardKind

private val IntroText2 = Color(0xFFA9B5BB)
private val IntroLinje = Color(0xFF1E282D)
private val IntroRing = Color(0xFF34424A)
private val IntroSpar = Color(0xFF26323A)

// Kartan på startsidan hämtas från Google utan ett tryck sedan DECISIONS #1000, så platsens text säger det, som iPhones säger Apple.
private val PLATSTEXT =
    Platsdelning.lofte + " Appen hämtar samma vägdata till alla och jämför med var du är, i din telefon. Kartan på startsidan kommer från Google, som får veta ungefär vilket område den visar. Inget konto behövs."

@Composable
fun IntroScreen(activity: MainActivity, startSteg: Int = 0, sparaSteg: Boolean = false, onKlar: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var steg by rememberSaveable { mutableStateOf(Steg.entries[startSteg.coerceIn(0, Steg.entries.size - 1)]) }
    var sjalv by rememberSaveable { mutableStateOf(Sjalv.FRAGA) }
    var fragadPlats by rememberSaveable { mutableStateOf(false) }
    var vantarPaInstallningar by rememberSaveable { mutableStateOf(false) }
    // DECISIONS #1162: the dialogs about movement and Bluetooth are asked for once per page. Not saveable on purpose: when
    // Android closed the app behind its page about Alltid, the answer to the dialog never comes, and a new page asks again.
    var vantarPaAlltid by remember { mutableStateOf(false) }
    var begardSjalvstart by remember { mutableStateOf(false) }
    val lage by activity.behorighetLage.collectAsStateWithLifecycle()
    val svar by activity.introSvar.collectAsStateWithLifecycle()
    val autostart by activity.autostartOn.collectAsStateWithLifecycle()
    val avstangda by remember { Prefs.disabledKinds(ctx) }.collectAsStateWithLifecycle(initialValue = emptySet())
    val plats = remember(lage) { activity.platsLage() }
    val notiserPa = remember(lage) { activity.notiserOk() }
    val bakgrund = remember(lage) { activity.bakgrundOk() }
    val exakt = plats == Plats.EXAKT
    // The kommun question (variant 2): its own step after the location, for a driver who has not answered. The links on the
    // final screen show the same step again, and lead back to the final screen.
    val pd = platsdelningLage()
    var fragaFranSlutet by rememberSaveable { mutableStateOf(false) }
    fun efterPlatsen() { steg = Intro.efterPlatsen(exakt, Platsdelning.tillaten && pd.svar == null) }
    fun svara(ja: Boolean) {
        if (!ja && fragaFranSlutet) { steg = Steg.KLAR; return }   // "Inte nu" changes nothing
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { Platsdelning.svara(ctx, ja) } }
            // A yes: Android's notification dialog at once, where Android has not asked (Android 13+). Its answer (13) leads on.
            if (ja) { activity.platsdelningUppdatera(); activity.introBegarNotiser() } else steg = Steg.NOTISER
        }
    }
    // Valets namn på den här telefonens sida om platsen, så att introduktionen säger samma ord som Android.
    val alltid = remember { activity.alltidEtikett() }

    // Ett svar hanteras en gång. Löpnumret skiljer ett nytt svar från ett gammalt när introduktionen visas igen.
    var hanterat by rememberSaveable { mutableStateOf(svar.second) }
    LaunchedEffect(svar) {
        if (svar.second == hanterat) return@LaunchedEffect
        hanterat = svar.second
        when (svar.first) {
            10 -> fragadPlats = true
            // Alltid först, direkt efter sidan som förklarar den. Med ett ja frågar Android sedan om rörelse och Bluetooth.
            12 -> {
                vantarPaAlltid = false
                sjalv = Intro.efterHelaTiden(activity.bakgrundOk())
                if (sjalv == Sjalv.FRAGA) { begardSjalvstart = true; activity.introBegarSjalvstart() }
            }
            11 -> {
                // #1162: the answers about movement and Bluetooth, once per phone and value.
                val svaren = activity.sjalvstartSvar()
                withContext(Dispatchers.IO) { runCatching { svaren.forEach { Raknare.introSteg(ctx, it) } } }
                sjalv = Intro.efterSjalvstartsrutorna(activity.sjalvstartBehorigheter(), activity.bakgrundOk())
                // With the self-start on the introduction goes on to the question, as on iPhone after Ändra till Tillåt alltid.
                // From the final screen's link it stays there, and the row turns green.
                if (sjalv == Sjalv.PA) { activity.introSlaPaSjalvstart(); if (steg == Steg.PLATSEN) efterPlatsen() }
            }
            // After Android's notification dialog: the final screen with a yes, the step about notifications turned off with a no.
            13 -> steg = Intro.efterNotisrutan(activity.notiserOk())
        }
    }
    // Tillbaka från telefonens inställningar: har föraren valt Alltid där går introduktionen vidare av sig själv.
    LaunchedEffect(lage) {
        if (!vantarPaInstallningar) return@LaunchedEffect
        vantarPaInstallningar = false
        if (activity.platsLage() == Plats.EXAKT && activity.bakgrundOk()) { begardSjalvstart = true; activity.introBegarSjalvstart() }
        withContext(Dispatchers.IO) { runCatching { Raknare.introSteg(ctx, "tillbaka") } }   // #1162
    }
    // DECISIONS #1162: on the page before Alltid with Alltid already chosen (Android closed the app behind its page, or the
    // introduction went on after the driver closed the app), straight on to the dialogs about movement and Bluetooth.
    LaunchedEffect(lage, steg, sjalv) {
        if (se.halkvakt.app.Brytare.pa(activity, "intro_vidare") && Intro.gaVidareSjalv(steg, exakt = activity.platsLage() == Plats.EXAKT, bakgrund = activity.bakgrundOk(), sjalv = sjalv,
                redanBegard = begardSjalvstart || vantarPaAlltid || vantarPaInstallningar)) {
            begardSjalvstart = true; activity.introBegarSjalvstart()
        }
    }

    // #1081: each step the driver reaches, once per phone, so the admin page can show where drivers stop.
    // #1162: the step is saved, so that a started introduction goes on here when the app is opened again.
    LaunchedEffect(steg) { withContext(Dispatchers.IO) { runCatching {
        if (sparaSteg) Prefs.setIntroSteg(ctx, steg.name)
        Raknare.introSteg(ctx, steg.name.lowercase()) } } }

    fun klar() {
        val platsVal = when { exakt && bakgrund -> "alltid"; exakt -> "nar"; plats == Plats.UNGEFARLIG -> "ungefar"; else -> "ingen" }
        val kommunVal = when (pd.svar) { true -> "ja"; false -> "nej"; null -> "ingen" }
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { Prefs.setIntroKlar(ctx); Raknare.onboardingKlar(ctx, platsVal, notiserPa, kommunVal) } }
            onKlar()
        }
    }

    /** For the driver who starts the guard: the app's page in the phone's settings, where Alltid (or the two permissions the
     *  self-start needs) is chosen. Back in the app the introduction goes on by itself. */
    fun andraTillAlltid() { vantarPaInstallningar = true; activity.openAppSettings() }
    val alltidLank = if (bakgrund) Ord.SLA_PA_SJALVSTART else Ord.ANDRA_TILL_ALLTID

    val sjalvPa = autostart && bakgrund
    val ljus = if (sjalvPa) Brand.green else Brand.yellow
    val topp: Pair<String, Color> = when (steg) {
        Steg.VALKOMMEN -> "Välkommen" to Brand.yellow
        // 1e and 1f keep "Steg 1 av 2" in the bar, as the board draws them: what is wrong stands in yellow above the heading.
        Steg.PLATSEN -> when (Intro.platsSkarm(exakt, plats == Plats.UNGEFARLIG, fragadPlats)) {
            Intro.PlatsSkarm.EXAKT_BEHOVS, Intro.PlatsSkarm.NEKAD -> "Steg 1 av 2" to Brand.yellow
            else -> "Steg 1 av 2" to ljus
        }
        Steg.FRAGAN -> "Steg 2 av 2" to Brand.green
        Steg.NOTISER -> "Steg 2 av 2" to if (notiserPa) Brand.green else Brand.yellow
        Steg.KLAR -> when (Intro.slutSkarm(exakt, sjalvPa)) {
            Intro.SlutSkarm.NASTAN_REDO -> "En sak kvar" to Brand.yellow
            // Green only when every row on the final screen is on.
            else -> "Klart" to if (Intro.alltPa(sjalvPa, notiserPa, Intro.kommunRad(Platsdelning.tillaten, pd.delar, pd.reglage, notiserPa))) Brand.green else Brand.yellow
        }
    }

    Column(Modifier.fillMaxSize().background(Brand.bg).statusBarsPadding().navigationBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(top = 20.dp).height(48.dp).padding(horizontal = 28.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Lockup()
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                MonoLabel(topp.first); StatusLight(topp.second)
            }
        }
        when (steg) {
            Steg.VALKOMMEN -> Sida(Ord.KOM_IGANG, { steg = Steg.PLATSEN }) { Valkomstbilder() }

            Steg.PLATSEN -> when (Intro.platsSkarm(exakt, plats == Plats.UNGEFARLIG, fragadPlats)) {
                Intro.PlatsSkarm.FRAGA -> Sida("Fortsätt", { activity.introBegarPlats() }) {
                    Rubrik("Nu slår vi på vakten", "Först platsen: vakten behöver veta var du är för att kunna varna.")
                    Etikett("Din plats", top = 20.dp, bottom = 6.dp)
                    Brodtext(PLATSTEXT, Brand.text, Modifier.padding(horizontal = 4.dp))
                    Etikett("I nästa ruta från Android", top = 22.dp)
                    // Knapparnas namn är avlästa på en svensk Android 14 (introprov 14/11): "När du använder appen", inte "När appen används".
                    ValLista(listOf("Exakt" to true, "När du använder appen" to true, "Bara den här gången" to false, "Tillåt inte" to false))
                    Fot("Sedan visar Android en sida till. Vi visar vad du väljer där också.")
                }
                // Platsen är exakt. Som på iPhone hör Alltid till samma steg: en sida före Androids sida, och ett läge per svar.
                Intro.PlatsSkarm.KLAR -> when (if (sjalvPa) Sjalv.PA else if (sjalv == Sjalv.PA) Sjalv.STARTAR_SJALV else sjalv) {
                    Sjalv.FRAGA -> Sida("Fortsätt", { vantarPaAlltid = true; activity.introBegarBakgrund() }) {
                        Rubrik("Bra. En sida till: Alltid", "Med $alltid startar vakten själv när du kör. Du behöver inte öppna appen före resan.")
                        // Redogörelsen Play kräver, direkt före systemets sida: vad som läses, när och varför.
                        Brodtext("Halkvakt läser då platsen även när appen är stängd eller skärmen släckt, men bara medan vakten är på och notisen Halkvakt vaktar syns. Den jämförs med vägdata i telefonen och skickas aldrig till Halkvakt av sig själv.",
                            IntroText2, Modifier.padding(top = 14.dp))
                        Etikett("På nästa sida från Android")
                        // Det som är förvalt och valet som ska göras, som iPhone visar sin rutas två knappar. Sidan har två val till
                        // (Fråga varje gång, Tillåt inte); med dem hamnade raden om bakåt under knappen på en smal skärm.
                        // Det förvaldas namn är avläst på en svensk Android 14 (introprov 14/11).
                        ValLista(listOf("Tillåt bara när appen används" to false, alltid to true))
                        Fot("Tryck sedan bakåt för att komma tillbaka hit. Sist frågar Android om fysisk aktivitet och enheter i närheten. Välj Tillåt i båda, så märker telefonen att du åker bil.")
                        Fot(Ord.alltidLofte(Platsdelning.tillaten))
                    }
                    // The self-start is on: no page of its own (the board, 3/12). The introduction goes on to the question.
                    Sjalv.PA -> LaunchedEffect(Unit) { efterPlatsen() }
                    Sjalv.STARTAR_SJALV -> Sida(Ord.OPPNA_INSTALLNINGAR, { andraTillAlltid() },
                        lank = if (bakgrund) Ord.FORTSATT_UTAN_SJALVSTART else Ord.FORTSATT_UTAN_ALLTID, onLank = { efterPlatsen() }) {
                        Rubrik(Ord.STARTAR_RUBRIK, Ord.STARTAR_TEXT)
                        Column(Modifier.padding(top = 24.dp).fillMaxWidth().background(Brand.yellow.copy(alpha = .06f), RoundedCornerShape(18.dp))
                            .border(1.dp, Brand.yellow.copy(alpha = .6f), RoundedCornerShape(18.dp)).padding(horizontal = 20.dp).padding(top = 18.dp)) {
                            Text(Ord.STARTAR_KORT, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                            Brodtext(if (bakgrund) Ord.STARTAR_KORT_TEXT_BEHORIGHETER else Ord.STARTAR_KORT_TEXT, IntroText2, Modifier.padding(top = 6.dp))
                            val rader = if (bakgrund) Ord.STARTAR_STEG_BEHORIGHETER else Ord.startarSteg(alltid)
                            rader.forEachIndexed { i, r -> StegRad({ Nummer(i + 1) }, r, null, divider = i < rader.size - 1) }
                        }
                    }
                }
                Intro.PlatsSkarm.EXAKT_BEHOVS -> Sida(Ord.OPPNA_INSTALLNINGAR, { andraTillAlltid() },
                    lank = "Fortsätt utan exakt plats", onLank = { steg = Steg.NOTISER }) {
                    MonoLabel("Platsen är ungefärlig", Brand.yellow, size = 11.sp, modifier = Modifier.padding(bottom = 8.dp))
                    Rubrik("Exakt plats behövs",
                        "Med ungefärlig plats vet Halkvakt inte vilken väg du kör på, och kan inte varna. Det ändras i telefonens inställningar.")
                    Etikett("Så gör du")
                    Atgardslista(listOf("Tryck ${Ord.OPPNA_INSTALLNINGAR}", "Tryck Behörigheter, sedan Plats", "Slå på Använd exakt plats", "Kom tillbaka hit"))
                }
                Intro.PlatsSkarm.NEKAD -> Sida(Ord.OPPNA_INSTALLNINGAR, { andraTillAlltid() },
                    lank = "Fortsätt utan plats", onLank = { steg = Steg.NOTISER }) {
                    MonoLabel("Platsen är av", Brand.yellow, size = 11.sp, modifier = Modifier.padding(bottom = 8.dp))
                    Rubrik("Vakten kan inte varna",
                        "Utan platsen vet Halkvakt inte vad som ligger framför dig. Det ändras i telefonens inställningar.")
                    Etikett("Så gör du")
                    Atgardslista(listOf("Tryck ${Ord.OPPNA_INSTALLNINGAR}", "Tryck Behörigheter, sedan Plats",
                        "Välj $alltid eller Tillåt bara när appen används", "Kom tillbaka hit"))
                }
            }

            Steg.FRAGAN -> Sida(Ord.JA, { svara(ja = true) }, lank = Ord.INTE_NU, onLank = { svara(ja = false) }) { KommunFraga() }

            Steg.NOTISER -> when (Intro.notisSkarm(notiserPa, activity.notiserFragas(), fragad = !activity.notiserKanFragas())) {
                // 3a: Android has not asked. The button shows Android's dialog.
                Intro.NotisSkarm.FRAGA -> Sida(Ord.SLA_PA_NOTISER, { activity.introBegarNotiser() }, lank = Ord.BARA_ROSTEN, onLank = { steg = Steg.KLAR }) {
                    NotisFraga()
                }
                // 3b: notifications are on (before Android 13 from the start, or turned on in the phone's settings).
                Intro.NotisSkarm.PA -> Sida("Fortsätt", { steg = Steg.KLAR }) {
                    Rubrik(Ord.NOTIS_RUBRIK_PA, Ord.NOTIS_TEXT); ExempelBanner()
                    Spacer(Modifier.height(14.dp))
                    RowPanel { StegRad({ Bock() }, Ord.NOTISER, null, marke = "På", markeFarg = Brand.green, divider = false) }
                }
                // 3c: after Tillåt inte. Android does not ask again, so the button opens the phone's settings.
                Intro.NotisSkarm.AV -> Sida(Ord.SLA_PA_I_INSTALLNINGAR, { activity.openNotisInstallningar() }, lank = Ord.BARA_ROSTEN, onLank = { steg = Steg.KLAR }) {
                    NotisFraga()
                }
            }

            Steg.KLAR -> {
                val antalPa = 5 - avstangda.count { it in INTRO_FEM }
                when (Intro.slutSkarm(exakt, sjalvPa)) {
                    // Variant 2 (3/12): four rows, each on (green tick) or off (grey ring, with a link that turns it on).
                    Intro.SlutSkarm.REDO, Intro.SlutSkarm.REDO_NAR_DU_STARTAR -> Sida(Ord.KLAR, { klar() }, fot = Ord.ALLT_GAR_ATT_ANDRA) {
                        val kommun = Intro.kommunRad(Platsdelning.tillaten, pd.delar, pd.reglage, notiserPa)
                        val fragan = { fragaFranSlutet = true; steg = Steg.FRAGAN }
                        Rubrik(if (sjalvPa) Ord.REDO else Ord.REDO_NAR_DU_STARTAR, when {
                            !sjalvPa -> null
                            Intro.alltPa(sjalvPa, notiserPa, kommun) -> Ord.REDO_ALLT_PA
                            else -> Ord.REDO_NAGOT_AV
                        })
                        Etikett(Ord.HAR_DU_NU)
                        RowPanel {
                            if (sjalvPa) StegRad({ Bock() }, Ord.START_PA, Ord.START_PA_TEXT)
                            else StegRad({ Ring() }, Ord.START_AV, Ord.START_AV_TEXT, lank = alltidLank, onLank = { andraTillAlltid() })
                            // Says "allt" only when all five are on: the introduction can be shown again after the driver has turned one off.
                            if (antalPa == 5) StegRad({ Bock() }, Ord.VARNAR_ALLT, Ord.VARNAR_ALLT_TEXT, under = { FemIkoner(30.dp) })
                            else StegRad({ Bock() }, Ord.varnarNagra(antalPa), Ord.VARNAR_NAGRA_TEXT)
                            when (kommun) {
                                null -> {}
                                Intro.KommunRad.PA -> StegRad({ Bock() }, Ord.KOMMUN_PA, Ord.KOMMUN_PA_TEXT)
                                Intro.KommunRad.REGLAGET_AV -> StegRad({ Ring() }, Ord.KOMMUN_AV, Ord.KOMMUN_AV_REGLAGET)
                                Intro.KommunRad.NOTISER_AV -> StegRad({ Ring() }, Ord.KOMMUN_AV, Ord.KOMMUN_AV_NOTISER, lank = Ord.SLA_PA_NOTISER, onLank = { activity.slaPaNotiser() })
                                Intro.KommunRad.KOMMUN_AV -> StegRad({ Ring() }, Ord.KOMMUN_AV, Ord.KOMMUN_AV_KOMMUN, lank = Ord.GODKANN, onLank = fragan)
                                Intro.KommunRad.BADA_AV -> StegRad({ Ring() }, Ord.KOMMUN_AV, Ord.KOMMUN_AV_BADA, lank = Ord.GODKANN_OCH_NOTISER, onLank = fragan)
                            }
                            if (notiserPa) StegRad({ Bock() }, Ord.NOTISER_PA, Ord.NOTISER_PA_TEXT, divider = false)
                            else StegRad({ Ring() }, Ord.NOTISER_AV, if (kommun == null) Ord.NOTISER_AV_TEXT_UTAN_KOMMUN else Ord.NOTISER_AV_TEXT,
                                lank = Ord.SLA_PA_NOTISER, onLank = { activity.slaPaNotiser() }, divider = false)
                        }
                    }
                    // 4c on the board: no location, so nothing is on yet.
                    Intro.SlutSkarm.NASTAN_REDO -> Sida(Ord.SLA_PA_PLATSEN, { steg = Steg.PLATSEN }, lank = Ord.GOR_DET_SENARE, onLank = { klar() }) {
                        Rubrik(Ord.NASTAN_REDO, Ord.NASTAN_REDO_TEXT)
                        Etikett(Ord.DET_HAR_SAKNAS)
                        RowPanel {
                            StegRad({ Ring() }, if (plats == Plats.UNGEFARLIG) Ord.EXAKT_PLATS else Ord.PLATSEN, Ord.PLATSEN_TEXT,
                                marke = "Av", markeFarg = Brand.yellow, divider = false)
                        }
                        Etikett(Ord.FAR_DU_MED_PLATSEN)
                        RowPanel {
                            StegRad({ Ring() }, Ord.VARNAR_ALLT, Ord.VARNAR_ALLT_TEXT, under = { FemIkoner(30.dp) }, divider = Platsdelning.tillaten)
                            if (Platsdelning.tillaten) StegRad({ Ring() }, Ord.KOMMUN_PA, Ord.KOMMUN_PA_TEXT, divider = false)
                        }
                    }
                }
            }
        }
    }
}

private val INTRO_FEM = setOf(HazardKind.SLIPPERY_SEGMENT, HazardKind.CAMERA, HazardKind.ACCIDENT, HazardKind.WILDLIFE, HazardKind.ICING_POINT)

/* ---------- Byggstenar ---------- */

/** En sida: innehållet rullar, knappen ligger fast nederst med en länk eller en fotrad under. */
@Composable
private fun ColumnScope.Sida(knapp: String, onKnapp: () -> Unit, lank: String? = null, onLank: (() -> Unit)? = null,
                             fot: String? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 28.dp).padding(top = 28.dp, bottom = 16.dp),
        content = content)
    Column(Modifier.fillMaxWidth().padding(bottom = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        YellowPill(knapp, onClick = onKnapp)
        Box(Modifier.heightIn(min = 44.dp), contentAlignment = Alignment.Center) {
            when {
                lank != null && onLank != null -> MonoLink(lank, onLank)
                fot != null -> MonoLabel(fot)
            }
        }
    }
}

@Composable
private fun Rubrik(titel: String, text: String?) {
    Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 30.sp, lineHeight = 34.sp,
        letterSpacing = (-0.025).em)
    text?.let { Text(it, color = IntroText2, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 22.sp, modifier = Modifier.padding(top = 12.dp)) }
}

@Composable
private fun Etikett(text: String, top: androidx.compose.ui.unit.Dp = 24.dp, bottom: androidx.compose.ui.unit.Dp = 10.dp) =
    MonoLabel(text, modifier = Modifier.padding(start = 4.dp, top = top, bottom = bottom))

@Composable
private fun Brodtext(text: String, color: Color, modifier: Modifier = Modifier) =
    Text(text, color = color, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 20.sp, modifier = modifier)

/** En rad löptext under en panel eller en rubrik. */
@Composable
private fun Fot(text: String) = Brodtext(text, IntroText2, Modifier.padding(start = 4.dp, end = 4.dp, top = 14.dp))

@Composable
private fun Nummer(n: Int) {
    Box(Modifier.size(22.dp).border(1.dp, Brand.dim, CircleShape), contentAlignment = Alignment.Center) {
        Text("$n", color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.SemiBold, fontSize = 11.sp)
    }
}

@Composable
private fun Bock() {
    Box(Modifier.size(22.dp).background(Brand.green, CircleShape), contentAlignment = Alignment.Center) {
        Icon(Icons.Filled.Check, contentDescription = "Klart", tint = Brand.bg, modifier = Modifier.size(15.dp))
    }
}

@Composable
private fun Ring() = Box(Modifier.size(22.dp).border(2.dp, IntroRing, CircleShape))

@Composable
private fun StegRad(lead: @Composable () -> Unit, titel: String, text: String?, marke: String? = null,
                    markeFarg: Color = Brand.dim, divider: Boolean = true, lank: String? = null, onLank: (() -> Unit)? = null,
                    under: (@Composable () -> Unit)? = null) {
    Column {
        Row(Modifier.fillMaxWidth().padding(vertical = 15.dp), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            lead()
            Column(Modifier.weight(1f)) {
                Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp, lineHeight = 21.sp)
                text?.let { Text(it, color = IntroText2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 3.dp)) }
                under?.let { Box(Modifier.padding(top = 8.dp)) { it() } }
                if (lank != null && onLank != null) MonoLink("$lank →", onLank)
            }
            marke?.let { MonoLabel(it, markeFarg, modifier = Modifier.padding(top = 4.dp)) }
        }
        if (divider) DashedDivider()
    }
}

/** Rutans val som Android visar dem, med de rätta förbockade och märkta. */
@Composable
private fun ValLista(rader: List<Pair<String, Boolean>>) {
    Column(Modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).border(1.dp, IntroLinje, RoundedCornerShape(18.dp))
        .padding(horizontal = 20.dp)) {
        rader.forEachIndexed { i, (text, vald) ->
            Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                if (vald) Bock() else Ring()
                Text(text, color = if (vald) Brand.text else IntroText2, fontFamily = Typo.sans,
                    fontWeight = if (vald) FontWeight.SemiBold else FontWeight.Normal, fontSize = 16.sp, modifier = Modifier.weight(1f))
                if (vald) MonoLabel("Välj den", Brand.green)
            }
            if (i < rader.size - 1) DashedDivider()
        }
    }
}

@Composable
private fun Atgardslista(rader: List<String>) = RowPanel {
    rader.forEachIndexed { i, r -> StegRad({ Nummer(i + 1) }, r, null, divider = i < rader.size - 1) }
}

/** 3a and 3c: why notifications, an example, the recommendation and what Halkvakt sends. */
@Composable
private fun NotisFraga() {
    Rubrik(Ord.NOTIS_RUBRIK, Ord.NOTIS_TEXT)
    Etikett(Ord.EXEMPEL_PA_NOTIS, top = 20.dp, bottom = 8.dp)
    NotisExempel("nu", Ord.NOTIS_EXEMPEL)
    Column(Modifier.padding(top = 14.dp).fillMaxWidth().border(1.dp, Brand.yellow.copy(alpha = .6f), RoundedCornerShape(18.dp)).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        MonoLabel(Ord.REKOMMENDERAS, Brand.onAmber, modifier = Modifier.background(Brand.yellow, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 4.dp))
        Text(Ord.REKOMMENDERAS_RUBRIK, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
        Brodtext(Ord.REKOMMENDERAS_TEXT, IntroText2)
    }
}

/** A notification as it looks on the lock screen: the mark, the app's name, a time and the text. */
@Composable
private fun NotisExempel(tid: String, text: String) {
    Row(Modifier.fillMaxWidth().background(Color(0xFF1A2327), RoundedCornerShape(18.dp)).padding(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(36.dp).background(Brand.bg, RoundedCornerShape(9.dp)), contentAlignment = Alignment.Center) { Mark(18.dp) }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Halkvakt", color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Text(tid, color = Brand.dim, fontFamily = Typo.sans, fontSize = 14.sp)
            }
            Text(text, color = IntroText2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 19.sp)
        }
    }
}

/* ---------- Välkomstens fyra bilder (DECISIONS #979; nya 2/12 som på iPhone, DECISIONS #1019; fyra 4/12, DECISIONS #1047) ---------- */

private val BILDTITLAR = Ord.BILDTITLAR
private val REPLIK = Ord.REPLIK
private val HALKRADER = Ord.HALKRADER
private val RESRADER = Ord.RESRADER
private val RESSTEG = Ord.RESSTEG
private val MESTRADER = Ord.mestrader(Platsdelning.tillaten)

/** What Halkvakt does, Planera resa and the self-start, what should be on, and that the driver judges the road. They move on
 *  by themselves after 6.5 seconds and stop at the last; a tap on the left third goes back a picture, a tap elsewhere forward
 *  (Axel and Malin 4/12, DECISIONS #1047). With TalkBack the picture only changes on a tap.
 *  The line is the engine's real one (DECISIONS #444), and 30 seconds is the engine's lead (warnLeadS). */
@Composable
private fun Valkomstbilder() {
    val ctx = LocalContext.current
    val talkback = remember { ctx.getSystemService(AccessibilityManager::class.java).isTouchExplorationEnabled }
    var bild by rememberSaveable { mutableStateOf(0) }
    val antal = BILDTITLAR.size
    LaunchedEffect(bild) { if (!talkback && bild < antal - 1) { delay(6500); bild++ } }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        repeat(antal) { Box(Modifier.weight(1f).height(3.dp).background(if (it <= bild) Brand.text else IntroSpar, CircleShape)) }
    }
    // For TalkBack a picture is one element with what it shows, and a tap moves on.
    val syns = when (bild) {
        0 -> "Exempel: $REPLIK " + HALKRADER.joinToString(" ") { "${it.first}. ${it.second}" }
        1 -> RESRADER.joinToString(" ") { "${it.first}: ${it.second}. ${it.third}" }
        2 -> MESTRADER.joinToString(" ") { "${it.first}. ${it.second}" }
        else -> "${Ord.BEDOMER_INGRESS} " + Ord.BEDOMER_RADER.joinToString(" ") { "${it.first}. ${it.second}" }
    }
    val beskrivning = "${BILDTITLAR[bild]}. $syns"
    Column(Modifier.padding(top = 18.dp).fillMaxWidth()
        .pointerInput(Unit) { detectTapGestures { p -> bild = if (p.x < size.width / 3f) maxOf(bild - 1, 0) else (bild + 1) % antal } }
        // The title is read here, in the composition, as the description is: read inside the lambda it could change before the
        // description did, and the dump on API 32 caught 0c's title over 0b's rows (introprov 4/12).
        .clearAndSetSemantics { contentDescription = beskrivning; onClick("Nästa bild") { bild = (bild + 1) % antal; true } },
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(BILDTITLAR[bild], color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 30.sp, lineHeight = 34.sp,
            letterSpacing = (-0.025).em)
        when (bild) {
            0 -> HalkBild()
            1 -> ResBild()
            2 -> MestBild()
            else -> BedomerBild()
        }
    }
}

/** The app's five warnings with their own icons, in a row. */
@Composable
private fun FemIkoner(storlek: Dp = 40.dp) {
    Row(horizontalArrangement = Arrangement.spacedBy(storlek / 4)) {
        listOf(HazardKind.SLIPPERY_SEGMENT, HazardKind.ACCIDENT, HazardKind.CAMERA, HazardKind.WILDLIFE, HazardKind.ICING_POINT).forEach {
            Box(Modifier.size(storlek).background(Brand.yellow, CircleShape), contentAlignment = Alignment.Center) { HazardIcon(it, storlek * 0.6f, Brand.onAmber) }
        }
    }
}

/** Picture 1: the card with the line, and three rows about how the warning comes. */
@Composable
private fun HalkBild() {
    Column(Modifier.fillMaxWidth().background(Brand.amber, RoundedCornerShape(16.dp)).padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            MonoLabel(Ord.KORT_ETIKETT, Brand.onAmber, 11.sp); MonoLabel(Ord.KORT_OM, Brand.onAmber, 11.sp)
        }
        Text("”$REPLIK”", color = Brand.onAmber, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp, lineHeight = 21.sp)
    }
    RowPanel {
        HALKRADER.forEachIndexed { n, (titel, text) ->
            StegRad({ Nummer(n + 1) }, titel, text, divider = n < HALKRADER.size - 1, under = if (n == 1) ({ FemIkoner(34.dp) }) else null)
        }
    }
}

/** Picture 4 (0d): the responsibility (kort #648, DECISIONS #899), once, before the guard is used: where Halkvakt's warnings
 *  come from and that silence is not a clear road. It moved here from picture 1 (DECISIONS #1047). */
@Composable
private fun BedomerBild() {
    Text(Ord.BEDOMER_INGRESS, color = IntroText2, fontFamily = Typo.sans, fontSize = 16.sp, lineHeight = 22.sp)
    BedomerRader()
}

/** Picture 2: before the trip (Planera resa) and when you drive (the self-start). */
@Composable
private fun ResBild() {
    @Composable fun rubrik(n: Int) = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        val (etikett, titel, text) = RESRADER[n]
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(22.dp).background(Brand.yellow, CircleShape), contentAlignment = Alignment.Center) {
                Text("${n + 1}", color = Brand.onAmber, fontFamily = Typo.mono, fontWeight = FontWeight.SemiBold, fontSize = 11.sp)
            }
            MonoLabel(etikett, Brand.yellow)
        }
        Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 19.sp)
        Text(text, color = IntroText2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 20.sp)
    }
    val ram = Modifier.fillMaxWidth().border(1.dp, IntroLinje, RoundedCornerShape(20.dp))
    rubrik(0)
    Column(ram.padding(horizontal = 16.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(Ord.RESMAL, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 20.sp)
            MonoLabel(Ord.RESVARNINGAR, Brand.yellow)
        }
        // The route with three warnings along it. The picture's own measures are 270 × 76.
        BoxWithConstraints(Modifier.fillMaxWidth().background(Color(0xFF0B1013), RoundedCornerShape(12.dp)).padding(8.dp).aspectRatio(270f / 76f)) {
            val s = maxWidth / 270f
            Canvas(Modifier.fillMaxSize()) {
                val k = size.width / 270f
                drawPath(Path().apply {
                    moveTo(14 * k, 66 * k)
                    cubicTo(60 * k, 62 * k, 70 * k, 46 * k, 110 * k, 40 * k)
                    cubicTo(160 * k, 32 * k, 205 * k, 16 * k, 256 * k, 10 * k)
                }, Color(0xFF33424A), style = Stroke(5 * k, cap = StrokeCap.Round))
            }
            listOf(Triple(HazardKind.SLIPPERY_SEGMENT, 74, 50), Triple(HazardKind.ACCIDENT, 158, 30), Triple(HazardKind.WILDLIFE, 234, 14)).forEach { (slag, x, y) ->
                Box(Modifier.offset(s * x - 15.dp, s * y - 15.dp).size(30.dp).background(Brand.yellow, CircleShape)
                    .border(2.dp, Color(0xFF0B1013), CircleShape), contentAlignment = Alignment.Center) { HazardIcon(slag, 18.dp, Brand.onAmber) }
            }
        }
    }
    rubrik(1)
    Row(ram.padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        RESSTEG.forEachIndexed { n, steg ->
            val sist = n == RESSTEG.size - 1
            Box(Modifier.weight(1f).heightIn(min = 46.dp).background(if (sist) Brand.yellow else Color(0xFF1A2327), RoundedCornerShape(10.dp))
                .padding(horizontal = 4.dp, vertical = 8.dp), contentAlignment = Alignment.Center) {
                Text(steg, color = if (sist) Brand.onAmber else Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 12.sp,
                    lineHeight = 15.sp, textAlign = TextAlign.Center)
            }
            if (!sist) Text("→", color = Brand.dim, fontFamily = Typo.sans, fontSize = 14.sp)
        }
    }
}

/** Picture 3: what should be on. */
@Composable
private fun MestBild() {
    Column {
        Text(Ord.mestIngress(MESTRADER.size), color = IntroText2, fontFamily = Typo.sans, fontSize = 16.sp,
            modifier = Modifier.padding(bottom = 6.dp))
        MESTRADER.forEach { (titel, text) ->
            Row(Modifier.padding(vertical = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Box(Modifier.size(52.dp).background(Brand.yellow, CircleShape), contentAlignment = Alignment.Center) {
                    when (titel) {
                        Ord.MEST_PLATSEN -> Icon(Icons.Filled.LocationOn, null, tint = Brand.onAmber, modifier = Modifier.size(26.dp))
                        Ord.MEST_NOTISER -> Icon(Icons.Filled.Notifications, null, tint = Brand.onAmber, modifier = Modifier.size(26.dp))
                        Ord.MEST_KOMMUN -> Icon(Icons.Filled.Home, null, tint = Brand.onAmber, modifier = Modifier.size(26.dp))
                        // A loudspeaker with two sound waves: the core icon set has none.
                        else -> Canvas(Modifier.size(26.dp)) {
                            val u = size.width / 24f
                            drawPath(Path().apply { moveTo(3 * u, 9 * u); lineTo(7 * u, 9 * u); lineTo(12 * u, 4 * u); lineTo(12 * u, 20 * u); lineTo(7 * u, 15 * u); lineTo(3 * u, 15 * u); close() }, Brand.onAmber)
                            listOf(4f, 7.5f).forEach { r -> drawArc(Brand.onAmber, -45f, 90f, false, Offset((13 - r) * u, (12 - r) * u), Size(2 * r * u, 2 * r * u), style = Stroke(2 * u, cap = StrokeCap.Round)) }
                        }
                    }
                }
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 18.sp)
                    Text(text, color = IntroText2, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 21.sp)
                }
            }
            DashedDivider()
        }
    }
}

/* ---------- Frågan om kommunen (step 2 on the board; the words live in Ord.kt) ---------- */

@Composable
private fun KommunFraga() {
    val uri = LocalUriHandler.current
    Rubrik(Ord.FRAGA_RUBRIK, null)
    Etikett(Ord.EXEMPEL_PA_NOTIS, top = 20.dp, bottom = 8.dp)
    NotisExempel("06.40", Ord.FRAGA_EXEMPEL)
    Box(Modifier.padding(top = 14.dp).fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).border(1.dp, IntroLinje, RoundedCornerShape(18.dp))
        .padding(16.dp)) { Brodtext(Ord.FRAGA_SPARAS, Brand.text) }
    Text(Ord.POLICY_LANK, color = IntroText2, fontFamily = Typo.sans, fontSize = 12.sp, textDecoration = TextDecoration.Underline,
        modifier = Modifier.heightIn(min = 44.dp).clickable { uri.openUri(Ord.POLICY) }.wrapContentHeight())
}

/** En banner som den ser ut över en annan app. */
@Composable
private fun ExempelBanner(blek: Boolean = false) {
    Row(Modifier.padding(top = 20.dp).fillMaxWidth().background(Color(0xFF1A2327), RoundedCornerShape(16.dp)).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Mark(20.dp, if (blek) Brand.dim else Brand.yellow)
        Column(Modifier.weight(1f)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MonoLabel(Ord.BANNER_ETIKETT, if (blek) IntroRing else Brand.dim, 9.sp)
                MonoLabel(Ord.BANNER_TID, if (blek) IntroRing else Brand.dim, 9.sp)
            }
            Text(Ord.NOTIS_EXEMPEL, color = if (blek) Brand.dim else Brand.text, fontFamily = Typo.sans, fontSize = 13.sp,
                modifier = Modifier.padding(top = 2.dp))
            // The card's countdown, as on the board: 72 % left.
            Box(Modifier.padding(top = 8.dp).fillMaxWidth().height(3.dp).background(IntroSpar, CircleShape)) {
                Box(Modifier.fillMaxWidth(.72f).height(3.dp).background(if (blek) Brand.dim else Brand.yellow, CircleShape))
            }
        }
    }
}

/** 0d's three rows, also in the sheet behind the start page's row Du kör, du bedömer väglaget. */
@Composable
fun BedomerRader() {
    Column(Modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).padding(horizontal = 20.dp, vertical = 18.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Ord.BEDOMER_RADER.forEach { (titel, text) ->
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                Text(text, color = IntroText2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 20.sp)
            }
        }
    }
}
