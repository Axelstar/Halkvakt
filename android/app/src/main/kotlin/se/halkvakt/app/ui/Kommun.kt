// The kommun warnings after the introduction (variant 2, 3/12): the start page's box "För bästa upplevelse", the sheets behind
// the ⓘ and the links, the group Notiser under Inställningar, and Kommundata and Din data under Integritet. The rules live in
// Kommunvarning.kt (pure, KommunvarningTest) and the state in Platsdelning.kt; these composables only render and call.
package se.halkvakt.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import se.halkvakt.app.BuildConfig
import se.halkvakt.app.Kommunvarning
import se.halkvakt.app.Kommunvarning.Blad
import se.halkvakt.app.MainActivity
import se.halkvakt.app.Ord
import se.halkvakt.app.Platsdelning
import se.halkvakt.app.Prefs
import se.halkvakt.app.Raknare
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val Text2 = androidx.compose.ui.graphics.Color(0xFFA9B5BB)

/** What the driver has chosen about the kommun, read from the store. */
@Composable
fun platsdelningLage(): Platsdelning.Lage {
    val ctx = LocalContext.current
    val l by remember { Platsdelning.lage(ctx) }.collectAsStateWithLifecycle(initialValue = Platsdelning.Lage())
    return l
}

/** Notifications allowed in the phone, read again after every dialog and every return from the phone's settings. */
@Composable
fun notiserPa(activity: MainActivity): Boolean {
    val lage by activity.behorighetLage.collectAsStateWithLifecycle()
    return remember(lage) { activity.notiserOk() }
}

@Composable
private fun Stycke(fet: String?, text: String) =
    Text(buildAnnotatedString {
        fet?.let { withStyle(SpanStyle(color = Brand.text, fontWeight = FontWeight.SemiBold)) { append("$it ") } }
        append(text)
    }, color = Text2, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 22.sp)

/** A sheet from the bottom: a heading, its paragraphs, one yellow button and a link that closes it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Bladet(rubrik: String, knapp: String, onKnapp: () -> Unit, lank: String, onStang: () -> Unit,
                   fot: String? = null, content: @Composable ColumnScope.() -> Unit) {
    ModalBottomSheet(onDismissRequest = onStang, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Brand.panel) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 24.dp).padding(bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(rubrik, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, lineHeight = 29.sp)
            content()
            Column(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                // As wide as the sheet: "Godkänn och slå på notiser" does not fit the 220 dp of the other buttons.
                YellowPill(knapp, modifier = Modifier.fillMaxWidth().height(56.dp)) { onStang(); onKnapp() }
                fot?.let { Text(it, color = Brand.dim, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 18.sp, textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 10.dp)) }
                MonoLink(lank, onStang)
            }
        }
    }
}

/** The sheet behind the ⓘ and the links. The sheets of the box För bästa upplevelse, where Alltid or the notifications are
 *  missing, open the phone's page for the app (Appinformation), where both are set (Axel 4/12 19.04, DECISIONS #1051), or
 *  Android's own dialogs and page for the self-start while it still shows them (DECISIONS #1162, #1184); the
 *  sheet about the location (PLATSEN) leads to the app's own tab Inställningar (installningar). The sheet Varningar inom din
 *  kommun carries the consent, and onGodkand runs after the driver's yes. */
@Composable
fun KommunBlad(blad: Blad, activity: MainActivity, onStang: () -> Unit, installningar: () -> Unit = {}, onGodkand: () -> Unit = {}) {
    @Composable fun info(rubrik: String, telefonen: Boolean = true, content: @Composable ColumnScope.() -> Unit) =
        // #1162: sjalvstartAtgard shows Android's dialog where it still may, and otherwise opens the phone's page for the app.
        Bladet(rubrik, if (telefonen && activity.sjalvstartDirekt()) Ord.SLA_PA_SJALVSTART else Ord.GA_TILL_INSTALLNINGAR,
            if (telefonen) ({ activity.sjalvstartAtgard(); Unit }) else installningar, Ord.STANG, onStang,
            content = content)
    @Composable fun par(p: Pair<String, String>) = Stycke(p.first, p.second)
    when (blad) {
        Blad.KOMMUN -> {
            val notiser = notiserPa(activity)
            Bladet(Ord.BLAD_KOMMUN, if (notiser) Ord.GODKANN else Ord.GODKANN_OCH_NOTISER, { activity.godkannKommundata(); onGodkand() }, Ord.INTE_NU, onStang,
                // Android shows its own dialog where it still may; only after a no does the way go through the phone's settings.
                fot = when { notiser -> null; activity.notiserKanFragas() -> Ord.NASTA_STEG_RUTAN; else -> Ord.NASTA_STEG_INSTALLNINGAR }) { Ord.BLAD_KOMMUN_STYCKEN.forEach { par(it) } }
        }
        Blad.NOTISER -> info(Ord.BLAD_NOTISER) {
            par(Ord.BLAD_NOTISER_1)
            if (Platsdelning.tillaten) { par(Ord.BLAD_NOTISER_2); Stycke(null, Ord.BLAD_NOTISER_3) }
        }
        Blad.SJALVSTART -> info(Ord.BLAD_SJALVSTART) { Ord.BLAD_SJALVSTART_STYCKEN.forEach { Stycke(null, it) } }
        Blad.SJALVSTART_OCH_NOTISER, Blad.SJALVSTART_NOTISER_OCH_KOMMUN -> info(Ord.BLAD_SJALVSTART_OCH_NOTISER) {
            par(Ord.BLAD_SN_SJALVSTART); par(Ord.BLAD_SN_NOTISER)
            if (blad == Blad.SJALVSTART_NOTISER_OCH_KOMMUN) par(Ord.BLAD_SN_KOMMUN)
            Stycke(null, Ord.BLAD_SN_FOT)
        }
        Blad.SJALVSTART_OCH_KOMMUN -> info(Ord.BLAD_SJALVSTART_OCH_KOMMUN) {
            Ord.BLAD_SJALVSTART_STYCKEN.forEach { Stycke(null, it) }
            par(Ord.BLAD_SK_KOMMUN)
        }
        Blad.PLATSEN -> info(Ord.BLAD_PLATSEN, telefonen = false) { Ord.BLAD_PLATSEN_STYCKEN.forEach { Stycke(null, it) } }
    }
}

/** The start page of a phone where the location is off for Halkvakt: what is missing, the way into the phone's settings and
 *  the ⓘ with the reason. It stands where the buttons otherwise are. */
@Composable
fun PlatsenAv(activity: MainActivity, ungefarlig: Boolean, installningar: () -> Unit) {
    var blad by rememberSaveable { mutableStateOf(false) }
    if (blad) KommunBlad(Blad.PLATSEN, activity, { blad = false }, installningar)
    Column(Modifier.fillMaxWidth().background(Brand.yellow.copy(alpha = .06f), RoundedCornerShape(18.dp))
        .border(1.dp, Brand.yellow.copy(alpha = .6f), RoundedCornerShape(18.dp)).padding(start = 20.dp, end = 8.dp, bottom = 18.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(if (ungefarlig) Ord.PLATSEN_UNGEFARLIG else Ord.PLATSEN_AV, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, modifier = Modifier.weight(1f))
            Box(Modifier.size(48.dp).clickable(role = Role.Button, onClickLabel = "Läs mer") { blad = true }, contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.Info, contentDescription = "Läs mer", tint = Brand.yellow, modifier = Modifier.size(22.dp))
            }
        }
        Column(Modifier.padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Stycke(null, if (ungefarlig) Ord.PLATSEN_UNGEFARLIG_TEXT else Ord.platsenAvText(activity.alltidEtikett()))
            YellowPill(Ord.OPPNA_INSTALLNINGAR) { activity.openAppSettings() }
        }
    }
}

/** The start page's box: one row per thing that is missing, the ⓘ and a link. Nothing missing: no box. After a yes from
 *  here the box is gone and a receipt shows for a moment. */
@Composable
fun BastaUpplevelse(activity: MainActivity, sjalvstart: Boolean, behorigheterOk: Boolean = false) {
    val pd = platsdelningLage()
    val saknas = Kommunvarning.saknas(sjalvstart, notiserPa(activity), pd.delar.takeIf { Platsdelning.tillaten }, behorigheterOk)
    var blad by rememberSaveable { mutableStateOf<Blad?>(null) }
    var kvitto by remember { mutableStateOf(false) }
    LaunchedEffect(kvitto) { if (kvitto) { delay(4000); kvitto = false } }
    blad?.let { KommunBlad(it, activity, { blad = null }) { kvitto = true } }
    if (kvitto && pd.delar) Row(Modifier.padding(top = 24.dp).fillMaxWidth().border(1.dp, Brand.green, RoundedCornerShape(18.dp)).padding(horizontal = 20.dp, vertical = 16.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(12.dp).background(Brand.green, androidx.compose.foundation.shape.CircleShape))
        Text(Ord.KVITTO, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 15.sp)
    }
    val visa = Kommunvarning.blad(saknas) ?: return
    // Open the first time after the introduction; ^ folds it to one row, the choice is kept in the phone, and a tap on the row
    // opens it again (Axel and Malin 4/12, DECISIONS #1047). Nothing missing: no box, open or folded (the return above).
    val scope = rememberCoroutineScope()
    // null until the store is read, so that a folded box does not flash open
    val ihop = Prefs.bastaIhop(activity).map<Boolean, Boolean?> { it }.collectAsState(initial = null).value ?: return
    val satt = { v: Boolean -> scope.launch { Prefs.setBastaIhop(activity, v) }; Unit }
    Column(Modifier.padding(top = 24.dp).fillMaxWidth().background(Brand.yellow.copy(alpha = .06f), RoundedCornerShape(18.dp))
        .border(1.dp, Brand.yellow.copy(alpha = .6f), RoundedCornerShape(18.dp))
        .then(if (ihop) Modifier.clickable(role = Role.Button, onClickLabel = "Öppna") { satt(false) } else Modifier)
        .padding(start = 20.dp, end = 8.dp, bottom = if (ihop) 0.dp else 6.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(Ord.BASTA_UPPLEVELSE, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 16.sp)
            // The ⓘ opens the sheet in both states.
            Box(Modifier.size(48.dp).clickable(role = Role.Button, onClickLabel = "Läs mer") { blad = visa }, contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.Info, contentDescription = "Läs mer", tint = Brand.yellow, modifier = Modifier.size(22.dp))
            }
            Spacer(Modifier.weight(1f))
            Box(Modifier.size(48.dp).clickable(role = Role.Button, onClickLabel = if (ihop) "Öppna" else "Fäll ihop") { satt(!ihop) },
                contentAlignment = Alignment.Center) {
                Box(Modifier.size(28.dp).background(Brand.yellow.copy(alpha = .16f), androidx.compose.foundation.shape.CircleShape),
                    contentAlignment = Alignment.Center) {
                    Icon(if (ihop) Icons.Filled.KeyboardArrowDown else Icons.Filled.KeyboardArrowUp,
                        contentDescription = if (ihop) "Öppna" else "Fäll ihop", tint = Brand.yellow, modifier = Modifier.size(20.dp))
                }
            }
        }
        if (!ihop) {
            Column(Modifier.padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { saknas.forEach { Stycke(it.titel, it.text) } }
            // Only the kommun missing: its own sheet. Alltid or the notifications missing: the phone's page for the app (DECISIONS #1051).
        val lank = if (visa != Blad.KOMMUN && activity.sjalvstartDirekt()) Ord.SLA_PA_SJALVSTART else Kommunvarning.lank(saknas)
        MonoLink("$lank →") { if (visa == Blad.KOMMUN) blad = visa else activity.sjalvstartAtgard() }   // #1162
        }
    }
}

/** DECISIONS #1169: the rows about the app's sleep, on the start page under För bästa upplevelse and on the page Start. Android's
 *  hibernation while it is on; on a Samsung its own list until the driver presses Klart. Nothing to say: no rows. */
@Composable
fun VilaRader(activity: MainActivity) {
    val ctx = LocalContext.current
    val lage by se.halkvakt.app.Vilan.lage.collectAsStateWithLifecycle()
    // The status is a ListenableFuture: read off the main thread, again each time the app comes back (MainActivity.onResume).
    val vilaPa by produceState<Boolean?>(null, lage) { value = withContext(Dispatchers.IO) { se.halkvakt.app.Vilan.vilaPa(se.halkvakt.app.Vilan.status(ctx)) } }
    val samsung = remember(lage) { se.halkvakt.app.Vilan.samsungOkvitterad(ctx) }
    if (vilaPa != true && !samsung) return
    Column(Modifier.padding(top = 16.dp).fillMaxWidth().background(Brand.yellow.copy(alpha = .06f), RoundedCornerShape(18.dp))
        .border(1.dp, Brand.yellow.copy(alpha = .6f), RoundedCornerShape(18.dp)).padding(start = 20.dp, end = 8.dp, top = 14.dp, bottom = 6.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (vilaPa == true) {
            Column(Modifier.padding(end = 12.dp)) { Stycke(se.halkvakt.app.Vilan.RAD_TITEL, se.halkvakt.app.Vilan.RAD_TEXT) }
            MonoLink("${se.halkvakt.app.Vilan.RAD_KNAPP} →") { se.halkvakt.app.Vilan.oppnaVila(activity) }
        }
        if (samsung) {
            Column(Modifier.padding(end = 12.dp)) { Stycke(se.halkvakt.app.Vilan.SAMSUNG_TITEL, se.halkvakt.app.Vilan.SAMSUNG_TEXT) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                MonoLink("${se.halkvakt.app.Vilan.SAMSUNG_KNAPP} →") { se.halkvakt.app.Vilan.oppnaSamsung(activity) }
                Spacer(Modifier.width(8.dp))
                MonoLink(se.halkvakt.app.Vilan.KLART) { se.halkvakt.app.Vilan.samsungKlar(ctx) }
            }
        }
    }
}

/** The start page's row under the map (Malin's board 4/12, DECISIONS #1047): a tap opens 0d's content as a sheet. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BedomerRad() {
    var oppen by rememberSaveable { mutableStateOf(false) }
    Row(Modifier.padding(top = 20.dp).fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp))
        .clickable(role = Role.Button) { oppen = true }.padding(horizontal = 20.dp, vertical = 16.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(Ord.BEDOMER_RUBRIK, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
            Text(Ord.BEDOMER_RAD, color = Text2, fontFamily = Typo.sans, fontSize = 14.sp)
        }
        Text("›", color = Brand.dim, fontFamily = Typo.sans, fontSize = 24.sp)
    }
    if (oppen) ModalBottomSheet(onDismissRequest = { oppen = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Brand.panel) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 24.dp).padding(bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(Ord.BEDOMER_RUBRIK, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 24.sp, lineHeight = 29.sp)
            Text(Ord.BEDOMER_INGRESS, color = Text2, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 22.sp)
            BedomerRader()
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { MonoLink(Ord.STANG) { oppen = false } }
        }
    }
}

/** Inställningar, the group Notiser: the two toggles and their states. */
@Composable
fun NotisGrupp(activity: MainActivity, plats: Boolean) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val pd = platsdelningLage()
    val notiser = notiserPa(activity)
    var blad by rememberSaveable { mutableStateOf(false) }
    if (blad) KommunBlad(Blad.KOMMUN, activity, { blad = false })
    MonoLabel(Ord.NOTISER, modifier = Modifier.padding(top = 24.dp, start = 4.dp, bottom = 10.dp))
    RowPanel {
        if (Platsdelning.tillaten) {
            val rad = Kommunvarning.rad(Kommunvarning.Lage(notiser, pd.delar, pd.reglage))
            // Without the location the phone cannot work out the kommun: the row says so, and a tap does nothing.
            if (!plats) GreenToggleRow(Ord.REGLAGE_KOMMUN, Ord.REGLAGE_KRAVER_PLATSEN, false, Brand.yellow) {}
            else GreenToggleRow(Ord.REGLAGE_KOMMUN, rad.text, rad.pa, if (rad.gul) Brand.yellow else Brand.dim) {
                when (rad.tryck) {
                    Kommunvarning.Tryck.STANG_AV, Kommunvarning.Tryck.SLA_PA -> scope.launch {
                        val pa = rad.tryck == Kommunvarning.Tryck.SLA_PA
                        withContext(Dispatchers.IO) { Platsdelning.setReglage(ctx, pa)
                            runCatching { Raknare.installning(ctx, "kommunvarning:${if (pa) "pa" else "av"}") } }   // #1141
                        activity.platsdelningUppdatera()
                    }
                    Kommunvarning.Tryck.BLADET -> blad = true
                    Kommunvarning.Tryck.NOTISERNA -> activity.slaPaNotiser()
                }
            }
            DashedDivider()
        }
        // Android does not let an app turn its own notifications off, so the toggle opens the phone's settings both ways.
        GreenToggleRow(Ord.REGLAGE_RESAN, if (!notiser) Ord.AV_I_TELEFONEN else if (plats) Ord.REGLAGE_RESAN_PA else Ord.REGLAGE_RESAN_UTAN_PLATS, notiser,
            if (notiser && plats) Brand.dim else Brand.yellow) { if (notiser) activity.openNotisInstallningar() else activity.slaPaNotiser() }
    }
}

private fun dagOchTid(ms: Long): String {
    val sv = Locale("sv", "SE")
    val idag = SimpleDateFormat("yyyyMMdd", sv).let { it.format(Date(ms)) == it.format(Date()) }
    return SimpleDateFormat(if (idag) "'I dag' HH.mm" else "d MMM HH.mm", sv).format(Date(ms))
}

/** Integritet: the switch Dela min kommun and everything saved about this phone, with Radera min data. kort is the card
 *  with the policy, which stands between the number and the button. */
@Composable
fun Kommundata(activity: MainActivity, kort: @Composable () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val pd = platsdelningLage()
    var blad by rememberSaveable { mutableStateOf(false) }
    var raderar by remember { mutableStateOf(false) }
    var raderingFel by remember { mutableStateOf(false) }
    if (blad) KommunBlad(Blad.KOMMUN, activity, { blad = false })
    // Turning the switch off is Radera min data: the answer becomes no and the row on the server is removed.
    val radera: () -> Unit = {
        if (!raderar) { raderar = true; scope.launch { raderingFel = !withContext(Dispatchers.IO) { Platsdelning.radera(ctx) }; raderar = false } }
    }
    MonoLabel(Ord.KOMMUNDATA, modifier = Modifier.padding(top = 24.dp, start = 4.dp, bottom = 10.dp))
    RowPanel { GreenToggleRow(Ord.DELA_MIN_KOMMUN, Ord.DELA_TEXT, pd.delar) { if (pd.delar) radera() else blad = true } }
    MonoLabel(Ord.DIN_DATA, modifier = Modifier.padding(top = 24.dp, start = 4.dp, bottom = 10.dp))
    if (!pd.delar) {
        Text(Ord.DELAR_INTE, color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 21.sp, modifier = Modifier.padding(horizontal = 4.dp))
        if (raderingFel) Text(Ord.RADERING_FEL, color = Brand.yellow, fontFamily = Typo.sans, fontSize = 13.sp, modifier = Modifier.padding(top = 10.dp, start = 4.dp))
        Spacer(Modifier.height(24.dp)); kort()
        return
    }
    RowPanel {
        // Every kommun saved (the phone has stood in them during the last 12 months, DECISIONS #1019, #1044), the latest first.
        ReceiptRow(Ord.KOMMUN, pd.kommuner.joinToString(", ") { it.n }.ifEmpty { Ord.KOMMUN_INTE_LAST })
        ReceiptRow(Ord.SKICKAD, when {
            BuildConfig.DEBUG -> Ord.SKICKAS_INTE
            pd.skickad > 0 -> dagOchTid(pd.skickad)
            pd.fel -> Ord.SKICKAD_FEL
            else -> Ord.SKICKAD_INTE_AN
        }, divider = false)
    }
    pd.id?.let {
        Text(Ord.DITT_NUMMER, color = Brand.dim, fontFamily = Typo.sans, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp, start = 4.dp))
        androidx.compose.foundation.text.selection.SelectionContainer {
            Text(Ord.kortNummer(it), color = Text2, fontFamily = Typo.mono, fontSize = 11.sp, modifier = Modifier.padding(top = 4.dp, start = 4.dp))
        }
    }
    Spacer(Modifier.height(24.dp)); kort()
    Box(Modifier.fillMaxWidth().padding(top = 20.dp), contentAlignment = Alignment.Center) {
        NeutralPill(if (raderar) Ord.RADERAR else Ord.RADERA, onClick = radera)
    }
}
