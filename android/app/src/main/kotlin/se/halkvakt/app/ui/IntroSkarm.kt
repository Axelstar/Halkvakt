// Introduktionen (kort #652), ombyggd som iPhone-appens 28/11 (DECISIONS #979): välkomstens tre bilder, platsen med Alltid,
// notiserna och en slutskärm. Samma upplägg och texter som på iPhone, ritad för Androids egna rutor.
// Varje skärm före en ruta är redogörelsen Play kräver, och säger vilket val som ska göras. Varje svar har sitt läge.
// Vilken skärm som följer på vilket svar avgörs i Intro.kt (ren logik, IntroTest); rutorna begärs i MainActivity.
package se.halkvakt.app.ui

import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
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
import se.halkvakt.app.MainActivity
import se.halkvakt.app.MainActivity.Plats
import se.halkvakt.app.Prefs
import se.halkvakt.app.Raknare
import se.halkvakt.engine.HazardKind
import kotlin.math.PI
import kotlin.math.cos

private val IntroText2 = Color(0xFFA9B5BB)
private val IntroLinje = Color(0xFF1E282D)
private val IntroRing = Color(0xFF34424A)
private val IntroSpar = Color(0xFF26323A)

// Kartan på startsidan hämtas från Google utan ett tryck sedan DECISIONS #1000, så platsens text säger det, som iPhones säger Apple.
private const val PLATSTEXT =
    "Din position skickas aldrig till Halkvakt av sig själv. Appen hämtar samma vägdata till alla och jämför med var du är, i din telefon. Kartan på startsidan kommer från Google, som får veta ungefär vilket område den visar. Inget konto behövs."

@Composable
fun IntroScreen(activity: MainActivity, startSteg: Int = 0, onKlar: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var steg by rememberSaveable { mutableStateOf(Steg.entries[startSteg.coerceIn(0, Steg.entries.size - 1)]) }
    var sjalv by rememberSaveable { mutableStateOf(Sjalv.FRAGA) }
    var fragadPlats by rememberSaveable { mutableStateOf(false) }
    // Android har frågat om Alltid eller om rörelse och Bluetooth en gång. Efter ett nej visar Android inte alltid sin sida
    // igen, så nästa försök går genom appens sida i telefonens inställningar, som alltid öppnas.
    var fragadSjalv by rememberSaveable { mutableStateOf(false) }
    var vantarPaInstallningar by rememberSaveable { mutableStateOf(false) }
    var fragadNotiser by rememberSaveable { mutableStateOf(false) }
    val lage by activity.behorighetLage.collectAsStateWithLifecycle()
    val svar by activity.introSvar.collectAsStateWithLifecycle()
    val autostart by activity.autostartOn.collectAsStateWithLifecycle()
    val avstangda by remember { Prefs.disabledKinds(ctx) }.collectAsStateWithLifecycle(initialValue = emptySet())
    val plats = remember(lage) { activity.platsLage() }
    val notiserPa = remember(lage) { activity.notiserOk() }
    val bakgrund = remember(lage) { activity.bakgrundOk() }
    val exakt = plats == Plats.EXAKT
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
            12 -> { fragadSjalv = true; sjalv = Intro.efterHelaTiden(activity.bakgrundOk()); if (sjalv == Sjalv.FRAGA) activity.introBegarSjalvstart() }
            11 -> {
                fragadSjalv = true
                sjalv = Intro.efterSjalvstartsrutorna(activity.sjalvstartBehorigheter(), activity.bakgrundOk())
                if (sjalv == Sjalv.PA) activity.introSlaPaSjalvstart()
            }
            13 -> fragadNotiser = true
        }
    }
    // Tillbaka från telefonens inställningar: har föraren valt Alltid där går introduktionen vidare av sig själv.
    LaunchedEffect(lage) {
        if (!vantarPaInstallningar) return@LaunchedEffect
        vantarPaInstallningar = false
        if (activity.bakgrundOk()) activity.introBegarSjalvstart()
    }

    fun klar() {
        scope.launch {
            withContext(Dispatchers.IO) { runCatching { Prefs.setIntroKlar(ctx); Raknare.onboardingKlar(ctx) } }
            onKlar()
        }
    }

    /** Länken för den som startar själv: tillbaka till sidan om Alltid, eller till telefonens inställningar när Android redan har frågat. */
    fun andraTillAlltid() {
        steg = Steg.PLATSEN
        if (fragadSjalv) { vantarPaInstallningar = true; activity.openAppSettings() } else sjalv = Sjalv.FRAGA
    }
    val alltidLank = if (bakgrund) "Slå på självstart" else "Ändra till Alltid"

    val sjalvPa = autostart && bakgrund
    val ljus = if (sjalvPa) Brand.green else Brand.yellow
    val topp: Pair<String, Color> = when (steg) {
        Steg.VALKOMMEN -> "Välkommen" to Brand.yellow
        Steg.PLATSEN -> when (Intro.platsSkarm(exakt, plats == Plats.UNGEFARLIG, fragadPlats)) {
            Intro.PlatsSkarm.EXAKT_BEHOVS -> "Platsen är ungefärlig" to Brand.yellow
            Intro.PlatsSkarm.NEKAD -> "Platsen är av" to Brand.yellow
            else -> "Steg 1 av 2" to ljus
        }
        Steg.NOTISER -> "Steg 2 av 2" to ljus
        Steg.KLAR -> when (Intro.slutSkarm(exakt, sjalvPa)) {
            Intro.SlutSkarm.REDO -> "Klart" to Brand.green
            Intro.SlutSkarm.REDO_NAR_DU_STARTAR -> "Klart" to Brand.yellow
            Intro.SlutSkarm.NASTAN_REDO -> "En sak kvar" to Brand.yellow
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
            Steg.VALKOMMEN -> Sida("Kom igång", { steg = Steg.PLATSEN }) {
                Valkomstbilder()
                // Ansvaret (kort #648, DECISIONS #899), en gång, innan vakten används: var Halkvakt varnar och att tyst inte är fri väg.
                Brodtext("Halkvakt är ett stöd, inte en garanti. Den varnar för halka främst på de större vägarna där Trafikverket rapporterar väglaget, och är ofta tyst på mindre vägar och gator. Att den är tyst betyder inte att vägen är fri från halka. Kör alltid efter väglaget.",
                    Brand.dim, Modifier.padding(top = 18.dp))
            }

            Steg.PLATSEN -> when (Intro.platsSkarm(exakt, plats == Plats.UNGEFARLIG, fragadPlats)) {
                Intro.PlatsSkarm.FRAGA -> Sida("Fortsätt", { activity.introBegarPlats() }) {
                    Rubrik("Nu slår vi på vakten", "Först platsen: vakten behöver veta var du är för att kunna varna.")
                    Etikett("Din plats", top = 20.dp, bottom = 6.dp)
                    Brodtext(PLATSTEXT, Brand.text, Modifier.padding(horizontal = 4.dp))
                    // Kort #357 (DECISIONS #616): introduktionen säger att resor kan sparas, och var.
                    Brodtext("Sparar du resor som favoriter stannar de också i telefonen.", IntroText2, Modifier.padding(start = 4.dp, end = 4.dp, top = 6.dp))
                    Etikett("I nästa ruta från Android", top = 22.dp)
                    // Knapparnas namn är avlästa på en svensk Android 14 (introprov 14/11): "När du använder appen", inte "När appen används".
                    ValLista(listOf("Exakt" to true, "När du använder appen" to true, "Bara den här gången" to false, "Tillåt inte" to false))
                    Fot("Sedan visar Android en sida till. Vi visar vad du väljer där också.")
                }
                // Platsen är exakt. Som på iPhone hör Alltid till samma steg: en sida före Androids sida, och ett läge per svar.
                Intro.PlatsSkarm.KLAR -> when (if (sjalvPa) Sjalv.PA else if (sjalv == Sjalv.PA) Sjalv.STARTAR_SJALV else sjalv) {
                    Sjalv.FRAGA -> Sida("Fortsätt", { activity.introBegarBakgrund() },
                        lank = "Inte nu, jag startar själv", onLank = { sjalv = Sjalv.STARTAR_SJALV }) {
                        Rubrik("Bra. En sida till: Alltid", "Med $alltid startar vakten själv när du kör. Du behöver inte öppna appen före resan.")
                        // Redogörelsen Play kräver, direkt före systemets sida: vad som läses, när och varför.
                        Brodtext("Halkvakt läser då platsen även när appen är stängd eller skärmen släckt, men bara medan vakten är på och notisen Halkvakt vaktar syns. Den jämförs med vägdata i telefonen och skickas aldrig till Halkvakt av sig själv.",
                            IntroText2, Modifier.padding(top = 14.dp))
                        Etikett("På nästa sida från Android")
                        // Valet som ska göras och det som är förvalt, som iPhone visar sin rutas två knappar. Sidan har två val till
                        // (Fråga varje gång, Tillåt inte); med dem hamnade raden om bakåt under knappen på en smal skärm.
                        // Det förvaldas namn är avläst på en svensk Android 14 (introprov 14/11).
                        ValLista(listOf(alltid to true, "Tillåt bara när appen används" to false))
                        Fot("Tryck sedan bakåt för att komma tillbaka hit. Sist frågar Android om fysisk aktivitet och enheter i närheten. Välj Tillåt i båda, så märker telefonen att du åker bil.")
                    }
                    Sjalv.PA -> Sida("Fortsätt", { steg = Steg.NOTISER }) {
                        Rubrik("Platsen är klar", "Du valde $alltid. Vakten startar själv när du kör.")
                        Etikett("Så blir det")
                        RowPanel {
                            StegRad({ Bock() }, "Platsen", null, marke = "Alltid", markeFarg = Brand.green)
                            StegRad({ Bock() }, "Självstart när du kör", "Vakten lär sig bilens Bluetooth vid nästa körning.",
                                marke = "På", markeFarg = Brand.green, divider = false)
                        }
                        Fot(PLATSTEXT)
                    }
                    Sjalv.STARTAR_SJALV -> Sida("Fortsätt", { steg = Steg.NOTISER }, lank = alltidLank, onLank = { andraTillAlltid() }) {
                        Rubrik("Du startar vakten själv",
                            "Halkvakt varnar precis som vanligt. Du öppnar bara appen och trycker Starta vakten före varje resa.")
                        Etikett("Så blir det")
                        RowPanel {
                            StegRad({ Bock() }, "Alla varningar, när vakten är på", "Öppna Halkvakt och tryck Starta vakten före resan.")
                            StegRad({ Ring() }, "Självstart när du kör", when {
                                !fragadSjalv -> "Vill du slippa trycka? Ändra platsen till $alltid."
                                !bakgrund -> "Vill du slippa trycka? Tryck Ändra till Alltid, sedan Behörigheter och Plats, och välj $alltid."
                                else -> "Vill du slippa trycka? Tryck Slå på självstart, sedan Behörigheter, och tillåt Fysisk aktivitet och Enheter i närheten."
                            }, marke = "Av", divider = false)
                        }
                    }
                }
                Intro.PlatsSkarm.EXAKT_BEHOVS -> Sida("Öppna inställningar", { activity.openAppSettings() },
                    lank = "Fortsätt utan exakt plats", onLank = { steg = Steg.NOTISER }) {
                    Rubrik("Exakt plats behövs",
                        "Med ungefärlig plats vet Halkvakt inte vilken väg du kör på, och kan inte varna. Det ändras i telefonens inställningar.")
                    Etikett("Så gör du")
                    Atgardslista(listOf("Tryck Öppna inställningar", "Tryck Behörigheter, sedan Plats", "Slå på Använd exakt plats", "Kom tillbaka hit"))
                }
                Intro.PlatsSkarm.NEKAD -> Sida("Öppna inställningar", { activity.openAppSettings() },
                    lank = "Fortsätt utan plats", onLank = { steg = Steg.NOTISER }) {
                    Rubrik("Vakten kan inte varna",
                        "Utan platsen vet Halkvakt inte vad som ligger framför dig. Det ändras i telefonens inställningar.")
                    Etikett("Så gör du")
                    Atgardslista(listOf("Tryck Öppna inställningar", "Tryck Behörigheter, sedan Plats",
                        "Välj Tillåt bara när appen används", "Kom tillbaka hit"))
                }
            }

            Steg.NOTISER -> when (Intro.notisSkarm(notiserPa, activity.notiserFragas(), fragadNotiser)) {
                Intro.NotisSkarm.FRAGA -> Sida("Fortsätt", { activity.introBegarNotiser() }, lank = "Inte nu", onLank = { steg = Steg.KLAR }) {
                    NotisRubrik(); ExempelBanner(); NotisLista()
                }
                Intro.NotisSkarm.PA -> Sida("Fortsätt", { steg = Steg.KLAR }) {
                    NotisRubrik(); ExempelBanner()
                    Spacer(Modifier.height(14.dp))
                    RowPanel { StegRad({ Bock() }, "Notiser", null, marke = "På", markeFarg = Brand.green, divider = false) }
                }
                Intro.NotisSkarm.AV -> Sida("Fortsätt", { steg = Steg.KLAR }, lank = "Slå på i inställningar", onLank = { activity.openAppSettings() }) {
                    NotisRubrik(); Box(Modifier.padding(top = 0.dp)) { ExempelBanner(blek = true) }
                    Fot("Notiserna är avslagna. Rösten varnar ändå, men varken bannern eller notisen Halkvakt vaktar syns.")
                }
            }

            Steg.KLAR -> {
                val antalPa = 5 - avstangda.count { it in INTRO_FEM }
                when (Intro.slutSkarm(exakt, sjalvPa)) {
                    Intro.SlutSkarm.REDO -> Sida("Klar", { klar() }, fot = "Allt går att ändra i Inställningar") {
                        Rubrik("Vakten är redo", "Nästa gång du kör säger rösten till om något ligger framför dig.")
                        Etikett("Det här har du nu")
                        RowPanel {
                            StegRad({ Bock() }, "Varningar", null, marke = "$antalPa av 5", markeFarg = Brand.green)
                            StegRad({ Bock() }, "Start", null, marke = "Själv när du kör", markeFarg = Brand.green)
                            BannerRad(notiserPa)
                        }
                        Etikett("Så fungerar det")
                        RowPanel {
                            StegRad({ Nummer(1) }, "Du kör iväg", "Vakten startar själv.")
                            StegRad({ Nummer(2) }, "Rösten säger till", "Innan du är framme vid faran.")
                            StegRad({ Nummer(3) }, "Du parkerar", "Vakten stänger av sig efter 15 minuter.", divider = false)
                        }
                    }
                    Intro.SlutSkarm.REDO_NAR_DU_STARTAR -> Sida("Klar", { klar() }, lank = alltidLank, onLank = { andraTillAlltid() }) {
                        Rubrik("Redo när du startar", "Vakten varnar så fort du tryckt Starta vakten. Den vaknar inte av sig själv.")
                        Etikett("Det här har du nu")
                        RowPanel {
                            StegRad({ Bock() }, "Varningar", null, marke = "$antalPa av 5", markeFarg = Brand.green)
                            StegRad({ Bock() }, "Start", null, marke = "Du trycker själv")
                            BannerRad(notiserPa)
                        }
                        Etikett("Så fungerar det")
                        RowPanel {
                            StegRad({ Nummer(1) }, "Öppna Halkvakt före resan", "Tryck Starta vakten.")
                            StegRad({ Nummer(2) }, "Rösten säger till", "Innan du är framme vid faran.")
                            StegRad({ Nummer(3) }, "Du parkerar", "Vakten stänger av sig efter 15 minuter.", divider = false)
                        }
                    }
                    Intro.SlutSkarm.NASTAN_REDO -> Sida("Slå på platsen", { steg = Steg.PLATSEN }, lank = "Gör det senare", onLank = { klar() }) {
                        Rubrik("Nästan redo", "En sak saknas för att vakten ska kunna varna.")
                        Etikett("Det här saknas")
                        RowPanel {
                            StegRad({ Ring() }, if (plats == Plats.UNGEFARLIG) "Exakt plats" else "Platsen",
                                "Utan den vet vakten inte vad som ligger framför dig.", marke = "Av", markeFarg = Brand.yellow, divider = false)
                        }
                        Etikett("Det här har du nu")
                        RowPanel {
                            StegRad({ Bock() }, "Varningar", null, marke = "$antalPa av 5", markeFarg = Brand.green)
                            BannerRad(notiserPa)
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
private fun Rubrik(titel: String, text: String) {
    Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 30.sp, lineHeight = 34.sp,
        letterSpacing = (-0.025).em)
    Text(text, color = IntroText2, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 22.sp, modifier = Modifier.padding(top = 12.dp))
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
                    markeFarg: Color = Brand.dim, divider: Boolean = true) {
    Column {
        Row(Modifier.fillMaxWidth().padding(vertical = 15.dp), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            lead()
            Column(Modifier.weight(1f)) {
                Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp, lineHeight = 21.sp)
                text?.let { Text(it, color = IntroText2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 3.dp)) }
            }
            marke?.let { MonoLabel(it, markeFarg, modifier = Modifier.padding(top = 4.dp)) }
        }
        if (divider) DashedDivider()
    }
}

@Composable
private fun BannerRad(pa: Boolean) =
    if (pa) StegRad({ Bock() }, "Banner på skärmen", null, marke = "På", markeFarg = Brand.green, divider = false)
    else StegRad({ Ring() }, "Banner på skärmen", "Rösten varnar ändå.", marke = "Av", divider = false)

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

@Composable
private fun NotisRubrik() = Rubrik("Se varningen på skärmen",
    "Rösten varnar alltid. Med notiser syns varningen också som en banner överst på skärmen, vilken app du än har framme.")

@Composable
private fun NotisLista() {
    Etikett("Halkvakt skickar")
    RowPanel {
        StegRad({ Bock() }, "Varningar medan du kör", null)
        StegRad({ Bock() }, "Notisen Halkvakt vaktar", "Visar att vakten är på.")
        StegRad({ Bock() }, "En fråga efter resan, om du vill spara den", null, divider = false)
    }
}

/* ---------- Välkomstens tre bilder (DECISIONS #979) ---------- */

private val BILDER = listOf(
    Triple("Varnad innan du är framme", "Kör som vanligt. Halkvakt säger till i bilens högtalare.", "Exempel: Risk för halka på väg 40 framför dig."),
    Triple("En röst i bilen, inget att titta på", "Halkvakt säger till när något ligger framför dig. Sedan är den tyst.",
        "Exempel: Olycka rapporterad på E6 2 kilometer framför dig."),
    Triple("Vi varnar för", "Fem slags varningar, alla påslagna från början.", ""),
)

/** Kartan, Rösten och Ikonerna. De går vidare av sig själva efter 5,5 sekunder och stannar på den sista; ett tryck byter bild.
 *  Med TalkBack byts bilden bara av ett tryck, och med animationerna avstängda i telefonen står bilderna stilla.
 *  Replikerna är motorns riktiga (DECISIONS #444), aldrig påhittade. */
@Composable
private fun Valkomstbilder() {
    val ctx = LocalContext.current
    val stilla = remember { Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    val talkback = remember { ctx.getSystemService(AccessibilityManager::class.java).isTouchExplorationEnabled }
    var bild by rememberSaveable { mutableStateOf(0) }
    LaunchedEffect(bild) { if (!talkback && bild < 2) { delay(5500); bild++ } }
    val (titel, text, syns) = BILDER[bild]
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        repeat(3) { Box(Modifier.weight(1f).height(3.dp).background(if (it <= bild) Brand.text else IntroSpar, CircleShape)) }
    }
    Column(Modifier.padding(top = 18.dp).fillMaxWidth().pointerInput(Unit) { detectTapGestures { bild = (bild + 1) % 3 } }) {
        Rubrik(titel, text)
        Spacer(Modifier.height(16.dp))
        // Kartan och Rösten ritas om hela tiden: för TalkBack är de en bild med en mening, som går att trycka på.
        val bildModifier = Modifier.clearAndSetSemantics { contentDescription = syns; onClick("Nästa bild") { bild = (bild + 1) % 3; true } }
        when (bild) {
            0 -> KartBild(stilla, bildModifier)
            1 -> RostBild(stilla, bildModifier)
            else -> IkonBild()
        }
    }
}

/** Ett varv på `ms` millisekunder, 0 till 1, om och om igen. */
@Composable
private fun varv(ms: Int): Float {
    val v by rememberInfiniteTransition(label = "varv").animateFloat(0f, 1f, infiniteRepeatable(tween(ms, easing = LinearEasing)), label = "t")
    return v
}

/** Kartan: en väg, en gul sträcka med halka, en prick som kör mot den och kortet med repliken innan pricken är framme. */
@Composable
private fun KartBild(stilla: Boolean, modifier: Modifier) {
    // Ett varv är sju sekunder. Stilla: pricken en bit före sträckan och kortet framme.
    val t = if (stilla) 0.5f else varv(7000)
    val botten = Color(0xFF0B1013)
    BoxWithConstraints(modifier.fillMaxWidth().aspectRatio(340f / 300f).clip(RoundedCornerShape(18.dp)).background(botten)
        .border(1.dp, IntroLinje, RoundedCornerShape(18.dp))) {
        val s = maxWidth / 340f   // bildens egna mått är 340 × 300
        Canvas(Modifier.fillMaxSize()) {
            val k = size.width / 340f
            for (x in 40..280 step 60) drawLine(Color(0xFF141B1F), Offset(x * k, 100 * k), Offset(x * k, 300 * k), 1.dp.toPx())
            for (y in 130..280 step 50) drawLine(Color(0xFF141B1F), Offset(0f, y * k), Offset(340 * k, y * k), 1.dp.toPx())
            val vag = Path().apply {
                moveTo(40 * k, 282 * k)
                cubicTo(40 * k, 215 * k, 150 * k, 245 * k, 170 * k, 190 * k)
                cubicTo(190 * k, 135 * k, 290 * k, 180 * k, 300 * k, 118 * k)
            }
            val linje = Stroke(7 * k, cap = StrokeCap.Round)
            drawPath(vag, Color(0xFF33424A), style = linje)
            val matt = PathMeasure().apply { setPath(vag, false) }
            val halka = Path().also { matt.getSegment(0.66f * matt.length, 0.9f * matt.length, it, true) }
            drawPath(halka, Brand.yellow, style = linje)
            val prick = matt.getPosition((t / 0.88f).coerceIn(0f, 1f) * matt.length)
            val synlig = if (t < 0.88f) 1f else (1 - (t - 0.88f) / 0.08f).coerceAtLeast(0f)
            drawCircle(botten, 9.dp.toPx(), prick, alpha = synlig)
            drawCircle(Brand.text, 6.dp.toPx(), prick, alpha = synlig)
        }
        Row(Modifier.offset(s * 206, s * 208), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            HazardIcon(HazardKind.SLIPPERY_SEGMENT, 26.dp, Brand.yellow)
            MonoLabel("Halka", Brand.yellow, 11.sp)
        }
        MonoLabel("Du kör", size = 11.sp, modifier = Modifier.offset(s * 62, s * 268))
        // Kortet tonar in när pricken närmar sig sträckan och ut när den har passerat.
        val kortet = when {
            t < 0.26f || t > 0.88f -> 0f
            t < 0.31f -> (t - 0.26f) / 0.05f
            t > 0.78f -> (0.88f - t) / 0.1f
            else -> 1f
        }
        Column(Modifier.padding(14.dp).fillMaxWidth().alpha(kortet).background(Brand.amber, RoundedCornerShape(16.dp))
            .padding(horizontal = 16.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                MonoLabel("Halkvakt varnar", Brand.onAmber, 11.sp); MonoLabel("Halka", Brand.onAmber, 11.sp)
            }
            Text("”Risk för halka på väg 40 framför dig.”", color = Brand.onAmber, fontFamily = Typo.sans, fontWeight = FontWeight.Medium,
                fontSize = 16.sp, lineHeight = 21.sp)
        }
    }
}

private val STAPLAR = listOf(30, 67, 44, 81, 58, 35, 72, 49, 86, 63, 40, 77, 54, 31, 68, 45, 82, 59, 36, 73, 50, 87, 64, 41, 78, 55)
private val REPLIK = listOf("Olycka", "rapporterad", "på", "E6", "2", "kilometer", "framför", "dig.")

/** Rösten: staplar som rör sig som ljud, och repliken som kommer ord för ord. */
@Composable
private fun RostBild(stilla: Boolean, modifier: Modifier) {
    val svang = if (stilla) 0f else varv(900)                 // 0,9 sekunder per svängning, staplarna i otakt
    val sek = if (stilla) null else varv(5500) * 5.5f         // tiden i replikens varv
    Column(modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).border(1.dp, IntroLinje, RoundedCornerShape(18.dp))
        .padding(horizontal = 20.dp, vertical = 22.dp)) {
        Canvas(Modifier.fillMaxWidth().height(96.dp)) {
            val lucka = 4.dp.toPx()
            val bredd = (size.width - lucka * (STAPLAR.size - 1)) / STAPLAR.size
            STAPLAR.forEachIndexed { n, h ->
                val utslag = if (stilla) 0.6f else 0.12f + 0.88f * (0.5f - 0.5f * cos(2 * PI.toFloat() * (svang + n * 0.13f / 0.9f)))
                val hojd = h.dp.toPx() * utslag
                drawRoundRect(Brand.yellow, Offset(n * (bredd + lucka), (size.height - hojd) / 2), Size(bredd, hojd), CornerRadius(3.dp.toPx()))
            }
        }
        MonoLabel("Olycka", Brand.yellow, 11.sp, Modifier.padding(top = 18.dp))
        Text(buildAnnotatedString {
            REPLIK.forEachIndexed { n, ord ->
                val synlig = when {
                    sek == null -> 1f
                    sek > 4.5f -> (1 - (sek - 4.5f) / 0.55f).coerceAtLeast(0f)
                    else -> ((sek - 0.5f - 0.24f * n) / 0.25f).coerceIn(0f, 1f)
                }
                withStyle(SpanStyle(color = Brand.text.copy(alpha = synlig))) { append(if (n == 0) ord else " $ord") }
            }
        }, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 22.sp, lineHeight = 30.sp,
            modifier = Modifier.padding(top = 8.dp).heightIn(min = 64.dp))
    }
}

private val IKONRADER = listOf(
    Triple(HazardKind.SLIPPERY_SEGMENT, "Halka", "Rapporterade hala vägsträckor"),
    Triple(HazardKind.CAMERA, "Fartkameror", "500 meter innan, med hastighetsgränsen"),
    Triple(HazardKind.ACCIDENT, "Olyckor och hinder", "Trafikverkets pågående lägen"),
    Triple(HazardKind.WILDLIFE, "Vilt", "Djur på vägen"),
    Triple(HazardKind.ICING_POINT, "Frysrisk", "Vägbanan nära noll och vått"),
)

/** Ikonerna: appens fem varningar med sina egna ikoner, en rad i taget. */
@Composable
private fun IkonBild() {
    var visas by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { visas = true }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        IKONRADER.forEachIndexed { n, (kind, titel, text) ->
            val a by animateFloatAsState(if (visas) 1f else 0f, tween(500, 300 + 350 * n), label = "rad")
            Row(Modifier.fillMaxWidth().graphicsLayer { alpha = a; translationX = (a - 1) * 14.dp.toPx() }
                .background(Brand.panel, RoundedCornerShape(16.dp)).border(1.dp, IntroLinje, RoundedCornerShape(16.dp))
                .padding(horizontal = 14.dp, vertical = 11.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Box(Modifier.size(44.dp).background(Brand.yellow, CircleShape), contentAlignment = Alignment.Center) {
                    HazardIcon(kind, 26.dp, Brand.onAmber)
                }
                Column {
                    Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
                    Text(text, color = Brand.dim, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 17.sp, modifier = Modifier.padding(top = 2.dp))
                }
            }
        }
    }
}

/** En banner som den ser ut över en annan app. */
@Composable
private fun ExempelBanner(blek: Boolean = false) {
    Row(Modifier.padding(top = 20.dp).fillMaxWidth().background(Color(0xFF1A2327), RoundedCornerShape(16.dp)).padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Mark(20.dp, if (blek) Brand.dim else Brand.yellow)
        Column(Modifier.weight(1f)) {
            MonoLabel("Fartkamera · 500 m", if (blek) IntroRing else Brand.dim, 9.sp)
            Text("Fartkamera om 500 meter. Gränsen är 80.", color = if (blek) Brand.dim else Brand.text, fontFamily = Typo.sans, fontSize = 13.sp,
                modifier = Modifier.padding(top = 2.dp))
        }
    }
}
