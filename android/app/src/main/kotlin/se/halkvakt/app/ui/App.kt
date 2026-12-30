// Halkvakts UI — appens rot och flikraden. Skärmarna (designöverlämningen v2, DECISIONS #444)
// bor i Skinn.kt, varningskortet i WarningCardScreen.kt. Gult bara för det som gör något och för varningen; grönt = på.
// Skill-regler: en lägsta ansvarig ägare per state (DataStore/tjänstens StateFlows),
// composables konsumerar; trappan bor orörd i MainActivity.
package se.halkvakt.app.ui

import android.graphics.Typeface
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.delay
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.flow.first
import se.halkvakt.app.AppEvents
import se.halkvakt.app.GuardService
import se.halkvakt.app.MainActivity
import se.halkvakt.app.Nearby
import se.halkvakt.app.NearbyItem
import se.halkvakt.app.Prefs
import se.halkvakt.app.R
import se.halkvakt.engine.HazardKind

// Skinnet v3 (DECISIONS #47): tokens bor i Theme.kt och speglar iOS Theme.swift exakt.
// De gamla namnen står kvar som alias så vyerna nedan inte behöver röras i samma varv.
private val Gul = Brand.yellow
private val Natt = Brand.bg
private val Text = Brand.text
private val Dis = Brand.dim
private val Yta = Brand.panel
private val Kant = Brand.stroke
private val GronLjus = Brand.greenText
private val Teal = Brand.blue

private val Scheme = darkColorScheme(
    primary = Gul, onPrimary = Natt, background = Natt, onBackground = Text,
    surface = Yta, onSurface = Text, surfaceVariant = Kant, onSurfaceVariant = Dis,
    secondary = Teal,
)

/** Ikonsetet (designen v2, DECISIONS #444) — sex ikoner, samma former som iOS. Logomärket är INTE en av dem. */
@Composable
fun HazardIcon(k: HazardKind, size: Dp = 24.dp, tint: Color = Brand.yellow) {
    Icon(
        painter = painterResource(when (k) {
            HazardKind.SLIPPERY_SEGMENT -> R.drawable.ikon_halka
            HazardKind.ICING_POINT      -> R.drawable.ikon_frysrisk
            HazardKind.ACCIDENT         -> R.drawable.ikon_olycka
            HazardKind.WILDLIFE         -> R.drawable.ikon_vilt
            HazardKind.CAMERA           -> R.drawable.ikon_kamera
            HazardKind.KANDIDAT         -> R.drawable.ikon_halka   // #577
            HazardKind.SMAVAG           -> R.drawable.ikon_halka   // #828: småvägsrösten, som K
            HazardKind.VILTSTRACKA      -> R.drawable.ikon_vilt    // #1190: viltrösten
        }),
        contentDescription = rubrik(k),
        tint = tint,
        modifier = Modifier.size(size),
    )
}

@Composable
fun HalkvaktApp(activity: MainActivity) {
    MaterialTheme(colorScheme = Scheme) {
        var tab by rememberSaveable { mutableStateOf(0) }
        // Planera resa på startsidan (DECISIONS #982): fliken Resor med markören i sökrutan. Ett tryck på fliken medan den
        // visas går hem till listan (resorHem byter nyckel, så fliken börjar om).
        var sokFokus by remember { mutableStateOf(false) }
        var resorHem by remember { mutableStateOf(0) }
        // Introduktionen (kort #652): visas för en ny installation tills den är genomgången eller överhoppad, och igen från
        // Inställningar. En installation som redan gett platsen har använt appen förut och får den inte påtvingad.
        val ctxIntro = LocalContext.current
        val introKlar by remember { Prefs.introKlar(ctxIntro) }.collectAsStateWithLifecycle(initialValue = null)
        var visaIntro by rememberSaveable { mutableStateOf(false) }
        var introStart by rememberSaveable { mutableStateOf(0) }
        val fotoIntro by activity.fotostudioIntro.collectAsStateWithLifecycle()
        LaunchedEffect(introKlar) {
            val klar = introKlar ?: return@LaunchedEffect
            // DECISIONS #1162: a started introduction goes on where the driver stopped, also when the location came from it.
            val sparat = if (klar) null else withContext(Dispatchers.IO) { runCatching { Prefs.introSteg(ctxIntro).first() }.getOrNull() }
            if (se.halkvakt.app.Intro.visasVidStart(klar, activity.platsLage() != MainActivity.Plats.INGEN, paborjad = sparat != null && se.halkvakt.app.Brytare.pa(ctxIntro, "intro_fortsatt"))) {
                introStart = se.halkvakt.app.Intro.startSteg(sparat).ordinal; visaIntro = true
            } else if (!klar) withContext(Dispatchers.IO) { runCatching {
                Prefs.setIntroKlar(ctxIntro); se.halkvakt.app.Raknare.introSteg(ctxIntro, "hoppad") } }   // #1162: skipped, the location was there
        }
        // Favoriter 2a (#817): notisen och raden på Redo öppnar fliken med dagens resor överst.
        val visaFavoriter by se.halkvakt.app.Favoriter.visaFliken.collectAsStateWithLifecycle()
        LaunchedEffect(visaFavoriter) { if (visaFavoriter) { tab = 1; se.halkvakt.app.Favoriter.visaFliken.value = false } }
        // Den planerade resan (DECISIONS #983): fliken Resor öppnar den och nollar flaggan.
        val visaResan by se.halkvakt.app.AvreseNotis.visaResan.collectAsStateWithLifecycle()
        LaunchedEffect(visaResan) { if (visaResan) tab = 1 }
        // Kommunnotisens ruta (DECISIONS #1116): startsidan med rutan över.
        val ruta by se.halkvakt.app.Kommunnotis.ruta.collectAsStateWithLifecycle()
        LaunchedEffect(ruta) { if (ruta != null) tab = 0 }
        // Självstartsnotisen (DECISIONS #1164): Inställningar, där sidan Start öppnas och flaggan nollas.
        val visaStart by se.halkvakt.app.SjalvstartNotis.visaStart.collectAsStateWithLifecycle()
        LaunchedEffect(visaStart) { if (visaStart) tab = 2 }
        val warning by GuardService.currentWarning.collectAsStateWithLifecycle()
        val running by GuardService.runningFlow.collectAsStateWithLifecycle()
        DisposableEffect(running) {
            val w = activity.window
            if (running) w.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            onDispose { w.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
        }
        if (introKlar == null) { Box(Modifier.fillMaxSize().background(Natt)); return@MaterialTheme }
        if ((visaIntro || fotoIntro != null) && !running) {
            // The photo studio's walk is not a started introduction: only the real one saves its step (#1162).
            IntroScreen(activity, startSteg = fotoIntro ?: introStart, sparaSteg = fotoIntro == null) { visaIntro = false; introStart = 0; activity.fotostudioIntro.value = null }
            return@MaterialTheme
        }
        ruta?.takeIf { !running }?.let {
            // Read again when the driver comes back from the phone's settings: a self-start that works needs no button (DECISIONS #1200).
            val autostart by activity.autostartOn.collectAsStateWithLifecycle()
            val behorighet by activity.behorighetLage.collectAsStateWithLifecycle()
            val knapp = remember(autostart, behorighet) { activity.rutansSjalvstart() }
            KommunRuta(it, if (knapp) activity::rutansSjalvstartTryck else null) { se.halkvakt.app.Kommunnotis.ruta.value = null }
        }
        Box(Modifier.fillMaxSize().background(Natt)) {
            Box(Modifier.fillMaxSize().statusBarsPadding()) {
                // Ingen flikrad medan vakten kör: körläget täcker allt (designen v2, DECISIONS #444).
                if (running) PaVaktScreen(activity)
                else when (tab) {
                    0 -> RedoScreen(activity, planera = { sokFokus = true; tab = 1 }, installningar = { tab = 2 })
                    // Kort #357, #659, DECISIONS #616, #982: den mittersta fliken, Resor, med sökningen och den planerade resan.
                    1 -> key(resorHem) { FavoriterScreen(activity, fokusera = sokFokus) { sokFokus = false } }
                    else -> SettingsScreen(activity) { visaIntro = true }
                }
            }
            if (!running) {
                Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(130.dp).background(TabFade))
                Box(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 8.dp)) {
                    FloatingTabBar(tab) { if (it == 1 && tab == 1) resorHem++; tab = it }
                }
            }
            // Kort ersätter kort (designen 04): det nya glider upp och täcker, det gamla krymper och tonar bort.
            // Nyckeln är ShownWarning-instansen, så en ny varning ger ett nytt kort och en ny 8-sekundersstapel.
            AnimatedContent(
                targetState = warning,
                transitionSpec = {
                    (slideInVertically(tween(380, easing = CubicBezierEasing(.2f, .8f, .2f, 1f))) { it }) togetherWith
                        (scaleOut(tween(380), targetScale = .92f) + fadeOut(tween(380)))
                },
                label = "varningskort",
            ) { w -> if (w != null) WarningCardScreen(w.card) }
        }
        // Förklaringen FÖRE Androids behörighetsruta (Plays krav på tydlig redogörelse; iOS har den i introduktionen).
        val d by activity.disclosure.collectAsStateWithLifecycle()
        d?.let { dis ->
            AlertDialog(
                onDismissRequest = { activity.disclosure.value = null },
                containerColor = Yta, titleContentColor = Text, textContentColor = Dis,
                title = { Text(dis.titel, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold) },
                text = { Text(dis.text, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 22.sp) },
                // "Fortsätt", inte "Tillåt": själva valet görs i Androids ruta (samma regel som Apple 5.1.1(iv) på iOS).
                confirmButton = { TextButton({ activity.disclosure.value = null; dis.onFortsatt() }) { Text("Fortsätt", color = Gul, fontWeight = FontWeight.Bold) } },
                dismissButton = { TextButton({ activity.disclosure.value = null }) { Text("Inte nu", color = Dis) } },
            )
        }
    }
}

