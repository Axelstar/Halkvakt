// Designöverlämningen v2 (DECISIONS #444) på Android — samma skärmar som iOS: Redo (01) och Redo efter tur (01b),
// På vakt (02) med gammal data (M–N) och inställningar i två nivåer (04). Tokens i Theme.kt, kortet i WarningCardScreen.kt.
// Avviker Android från iOS är det en bugg, inte en anpassning (DECISIONS #47).
package se.halkvakt.app.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.*
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.TextButton
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import se.halkvakt.app.AgeGate
import se.halkvakt.app.AlertEntry
import se.halkvakt.app.Favoriter
import se.halkvakt.app.FavoritNotis
import se.halkvakt.app.GuardService
import se.halkvakt.app.MainActivity
import se.halkvakt.app.Matningen
import se.halkvakt.app.MattResa
import se.halkvakt.app.Missar
import se.halkvakt.app.Nearby
import se.halkvakt.app.Ord
import se.halkvakt.app.Platsdelning
import se.halkvakt.app.NearbyItem
import se.halkvakt.app.Prefs
import se.halkvakt.app.R
import se.halkvakt.app.Tipsa
import se.halkvakt.engine.HazardKind
import se.halkvakt.engine.WarningCard
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val Divider = Color(0xFF253036)
private val Line = Color(0xFF1E282D)
private val TrackOff = Color(0xFF26323A)
private val Raised = Color(0xFF1A2327)
private val Text2 = Color(0xFFA9B5BB)
private val Muted2 = Color(0xFF6F7C83)
private val Muted3 = Color(0xFF4A5A63)
private val Ring = Color(0xFF34424A)

fun klockslag(ms: Long): String = SimpleDateFormat("HH:mm", Locale("sv", "SE")).format(Date(ms))

/** Kortets rubriker (DECISIONS #444) — samma ord på iPhone och Android. */
fun rubrik(k: HazardKind) = when (k) {
    HazardKind.ACCIDENT -> "Olycka"
    HazardKind.SLIPPERY_SEGMENT -> "Halka"
    HazardKind.ICING_POINT -> "Frysrisk"
    HazardKind.WILDLIFE -> "Vilt"
    HazardKind.CAMERA -> "Fartkamera"
    HazardKind.KANDIDAT -> "Halka"   // #577: kortets rubrik, märkt BETA på kortet
    HazardKind.SMAVAG -> "Halka"     // #828: småvägsrösten, märkt BETA på kortet som K
}

/** The same for a spoken warning: a stretch is Halkrisk when the voice said risk (WarningCard.halkrubrik). */
fun rubrik(k: HazardKind, text: String) = if (k == HazardKind.SLIPPERY_SEGMENT) WarningCard.halkrubrik(text) else rubrik(k)

/* ---------- Delar som återkommer ---------- */

@Composable
fun Mark(size: Dp, tint: Color = Brand.yellow) =
    Icon(painterResource(R.drawable.ikon_mark), null, tint = tint, modifier = Modifier.size(size, size * 83f / 94f))

@Composable
fun Lockup(markSize: Dp = 16.dp, textSize: TextUnit = 12.sp) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(markSize * 0.56f)) {
        Mark(markSize)
        Text("HALKVAKT", color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.SemiBold, fontSize = textSize, letterSpacing = 0.12.em)
    }
}

/** 7 dp ljus som andas (opacitet 1 → 0,45, skala 1 → 0,8, 2,4 s). */
@Composable
fun StatusLight(color: Color) {
    val t = rememberInfiniteTransition(label = "ljus")
    val p by t.animateFloat(0f, 1f, infiniteRepeatable(tween(1200, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "puls")
    Box(Modifier.size(7.dp).scale(1f - .2f * p).alpha(1f - .55f * p).background(color, CircleShape))
}

/** Toppraden: logotypen i mitten, läget till höger med ljuset. */
@Composable
fun DesignTopBar(label: String?, color: Color, showLockup: Boolean = true) {
    Box(Modifier.fillMaxWidth().height(48.dp).padding(horizontal = 28.dp)) {
        if (showLockup) Box(Modifier.align(Alignment.Center)) { Lockup() }
        if (label != null) Row(Modifier.align(Alignment.CenterEnd), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            MonoLabel(label, if (color == Brand.yellow) Brand.dim else color)
            StatusLight(color)
        }
    }
}

@Composable
fun MonoLabel(text: String, color: Color = Brand.dim, size: TextUnit = 10.sp, modifier: Modifier = Modifier,
              maxLines: Int = Int.MAX_VALUE) =
    Text(text.uppercase(), color = color, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = size,
        letterSpacing = 0.14.em, modifier = modifier, maxLines = maxLines, overflow = TextOverflow.Ellipsis)

/** Gul kapsel 220 × 56 — bara för knappar som GÖR något. */
@Composable
fun YellowPill(title: String, color: Color = Brand.yellow, play: Boolean = false, modifier: Modifier = Modifier.size(220.dp, 56.dp), onClick: () -> Unit) {
    Row(modifier.background(color, RoundedCornerShape(28.dp)).clickable(role = Role.Button, onClick = onClick),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        if (play) { Text("▶", color = Brand.bg, fontSize = 13.sp); Spacer(Modifier.width(10.dp)) }
        Text(title, color = Brand.bg, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
    }
}

@Composable
fun NeutralPill(title: String, onClick: () -> Unit) {
    Box(Modifier.size(220.dp, 56.dp).background(Brand.panel, RoundedCornerShape(28.dp)).border(1.dp, TrackOff, RoundedCornerShape(28.dp))
        .clickable(role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Text(title, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 17.sp)
    }
}

@Composable
fun MonoLink(title: String, onClick: () -> Unit) {
    Text(title.uppercase(), color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = 11.sp,
        letterSpacing = 0.14.em, textDecoration = TextDecoration.Underline,
        modifier = Modifier.heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onClick).wrapContentHeight())
}

@Composable
fun DashedDivider(vertical: Boolean = false, modifier: Modifier = Modifier) {
    Canvas(if (vertical) modifier.width(1.dp).fillMaxHeight() else modifier.fillMaxWidth().height(1.dp)) {
        drawLine(Divider, Offset.Zero, if (vertical) Offset(0f, size.height) else Offset(size.width, 0f), 1.dp.toPx(),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx())))
    }
}

@Composable
fun RowPanel(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).padding(horizontal = 20.dp), content = content)

@Composable
fun NavRow(title: String, value: String? = null, divider: Boolean = true, sub: String? = null, subColor: Color = Brand.dim, onClick: () -> Unit) {
    Column(Modifier.clickable(onClick = onClick)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(vertical = if (sub == null) 0.dp else 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(Modifier.weight(1f)) {
                Text(title, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp)
                sub?.let { Text(it, color = subColor, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 18.sp) }
            }
            value?.let { MonoLabel(it, size = 11.sp) }
            Text("→", color = Brand.dim, fontFamily = Typo.mono, fontSize = 13.sp)
        }
        if (divider) DashedDivider()
    }
}

@Composable
fun ReceiptRow(label: String, value: String, valueColor: Color = Brand.text, divider: Boolean = true) {
    Column {
        Row(Modifier.fillMaxWidth().padding(vertical = 15.dp), verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            MonoLabel(label, size = 11.sp)
            Text(value, color = valueColor, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 15.sp,
                textAlign = TextAlign.End, modifier = Modifier.weight(1f))
        }
        if (divider) DashedDivider()
    }
}

@Composable
fun GreenToggleRow(title: String, sub: String?, checked: Boolean, subColor: Color = Brand.dim, onChange: (Boolean) -> Unit) {
    // The whole row is the switch: the line under it can say "Tryck för att läsa mer" (variant 2).
    Row(Modifier.fillMaxWidth().toggleable(checked, role = Role.Switch, onValueChange = onChange).padding(vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f)) {
            Text(title, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp)
            sub?.let { Text(it, color = subColor, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 18.sp) }
        }
        Switch(checked = checked, onCheckedChange = null,
            colors = SwitchDefaults.colors(checkedTrackColor = Brand.green, checkedThumbColor = Brand.text,
                uncheckedTrackColor = TrackOff, uncheckedThumbColor = Brand.text, uncheckedBorderColor = TrackOff))
    }
}

@Composable
fun Plinth(res: Int, height: Dp = 220.dp) =
    Image(painterResource(res), null, modifier = Modifier.fillMaxWidth().height(height))

/** Den flytande flikraden: Vakten / Resor / Inställningar, 104 × 52 dp per flik — tre i bredd ryms på 360 dp (kort #357). */
@Composable
fun FloatingTabBar(tab: Int, onTab: (Int) -> Unit) {
    Row(Modifier.background(Brand.panel, RoundedCornerShape(32.dp)).border(1.dp, Line, RoundedCornerShape(32.dp)).padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        listOf("VAKTEN", "RESOR", "INSTÄLLNINGAR").forEachIndexed { i, title ->
            Column(Modifier.size(104.dp, 52.dp).background(if (tab == i) Raised else Color.Transparent, RoundedCornerShape(26.dp))
                .clickable(role = Role.Tab) { onTab(i) }.semantics { selected = tab == i },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                when (i) {
                    0 -> Mark(16.dp, if (tab == 0) Brand.yellow else Brand.dim)
                    1 -> Icon(Icons.Filled.Star, null, tint = if (tab == 1) Brand.text else Brand.dim, modifier = Modifier.size(16.dp))
                    else -> Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        repeat(3) { Box(Modifier.size(16.dp, 2.dp).background(if (tab == 2) Brand.text else Brand.dim, RoundedCornerShape(1.dp))) }
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(title, color = if (tab == i) Brand.text else Brand.dim, fontFamily = Typo.mono, fontSize = 10.sp, letterSpacing = 0.12.em)
            }
        }
    }
}

/* ---------- 01 REDO och 01b REDO EFTER TUR ---------- */

@Composable
fun RedoScreen(activity: MainActivity, planera: () -> Unit = {}, installningar: () -> Unit = {}, overst: @Composable () -> Unit) {
    val ctx = LocalContext.current
    val historik by Prefs.history(ctx).collectAsStateWithLifecycle(initialValue = emptyList())
    val start by Prefs.tripStart(ctx).collectAsStateWithLifecycle(initialValue = 0L)
    val slut by remember { Prefs.tripEnd(ctx) }.collectAsStateWithLifecycle(initialValue = 0L to 0f)
    val disabled by remember { Prefs.disabledKinds(ctx) }.collectAsStateWithLifecycle(initialValue = emptySet())
    val autostart by activity.autostartOn.collectAsStateWithLifecycle()
    val snapshot by GuardService.snapshotInfo.collectAsStateWithLifecycle()
    // Startsidans tre lägen (DECISIONS #981): ingen plats, vakten startar själv, eller föraren startar själv.
    val behorighet by activity.behorighetLage.collectAsStateWithLifecycle()
    // Approximate location is no location for the guard (1f): the page says so, as it does when the location is denied.
    val ungefarlig = remember(behorighet) { activity.platsLage() == MainActivity.Plats.UNGEFARLIG }
    val (nekad, kanVakna) = remember(behorighet) {
        val lage = activity.platsLage()
        (activity.platsNekad() || lage == MainActivity.Plats.UNGEFARLIG) to
            (lage == MainActivity.Plats.EXAKT && activity.bakgrundOk() && activity.sjalvstartBehorigheter())
    }
    val vaknar = autostart && kanVakna
    // De tre närmaste farorna inom sex mil, utan fartkamerorna: en kamera säger ingenting om väglaget.
    val faror by activity.hazards.collectAsStateWithLifecycle()
    val plats by activity.lastLoc.collectAsStateWithLifecycle()
    val harPlats = !nekad && plats != null
    val nara = remember(faror, plats, nekad) {
        plats?.takeIf { !nekad }?.let { (lon, lat) -> Nearby.nearest(faror, lon, lat, Int.MAX_VALUE).filter { it.kind != HazardKind.CAMERA }.take(3) }
            ?: emptyList()
    }
    val narmast = nara.firstOrNull()
    // Favoriter 2a (DECISIONS #817): dagens resor pekar till Favoriter, där namnet skrivs; med brytaren av erbjuds den efter en
    // lång resa, en gång.
    val lager = remember { Favoriter.lager(ctx) }
    val erbjud by remember { Prefs.favErbjud(ctx) }.collectAsStateWithLifecycle(initialValue = false)
    val dold by remember { Prefs.favErbjudDold(ctx) }.collectAsStateWithLifecycle(initialValue = 0L)
    val dagens by lager.dagens.collectAsStateWithLifecycle()
    val (slutMs, km) = slut
    val spara = erbjud && dagens.isNotEmpty()
    val erbjudRad = Favoriter.erbjudRaden(erbjud, km.toDouble(), slutMs, dold, System.currentTimeMillis())
    val scope = rememberCoroutineScope()
    // DECISIONS #829: kortet Tipsa en vän, en gång efter femte passet, aldrig samtidigt som ett kort om resorna.
    val pass by remember { Prefs.vaktPass(ctx) }.collectAsStateWithLifecycle(initialValue = 0)
    val tipsaDold by remember { Prefs.tipsaDold(ctx) }.collectAsStateWithLifecycle(initialValue = true)
    val kor by GuardService.runningFlow.collectAsStateWithLifecycle()
    val tipsa = Tipsa.KORTET_VISAS && !spara && !erbjudRad && Tipsa.visaKortet(pass, tipsaDold, kor)
    val tur = remember(historik, start, slutMs) {
        if (start <= 0L || slutMs < start) emptyList() else historik.filter { it.t in start..slutMs }.sortedBy { it.t }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(bottom = 120.dp),
        horizontalAlignment = Alignment.CenterHorizontally) {
        // Lampan: grön när inget är rapporterat nära, gul när något är det eller platsen saknas.
        // På ett läge äldre än röstens gräns för väglag säger sidan inte Live eller att inget är rapporterat (DECISIONS #991).
        val lagetFran by activity.lagetFranMs.collectAsStateWithLifecycle()
        val farskt = lagetFran > 0 && System.currentTimeMillis() - lagetFran < AgeGate.WEATHER_MAX_MIN * 60_000
        DesignTopBar(if (snapshot == null) "Hämtar" else if (farskt) "Live" else "Gammalt läge",
            if (snapshot == null || !farskt) Muted2 else if (harPlats && narmast == null) Brand.green else Brand.yellow)
        overst()
        if (spara) Box(Modifier.padding(top = 14.dp)) {
            Row(Modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp))
                .clickable(role = Role.Button, onClickLabel = "Öppnar Resor") { Favoriter.visaFliken.value = true }
                .padding(horizontal = 20.dp, vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    MonoLabel(if (dagens.size == 1) "1 resa att spara" else "${dagens.size} resor att spara")
                    Text("${FavoritNotis.km(dagens.last().km)}. Ge den ett namn under Resor.", color = Text2, fontFamily = Typo.sans, fontSize = 14.sp)
                }
                Text("›", color = Brand.dim, fontFamily = Typo.sans, fontSize = 20.sp)
            }
        }
        if (erbjudRad) Box(Modifier.padding(top = 14.dp)) {
            Column(Modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).padding(horizontal = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
                Column(Modifier.fillMaxWidth().padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    MonoLabel("Resan slutade · ${"%.0f".format(km)} km")
                    Text("Kör du den här ofta? Slå på Spara resor.", color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp)
                    Text("Den här resan sparades inte, eftersom Spara resor var av. Nästa gång du kör frågar appen efteråt.",
                        color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 21.sp)
                }
                YellowPill("Slå på Spara resor") { scope.launch { Prefs.setFavErbjud(ctx, true) } }
                MonoLink("Inte nu") { scope.launch { Prefs.setFavErbjudDold(ctx, System.currentTimeMillis()) } }
            }
        }
        if (tipsa) Box(Modifier.padding(top = 14.dp)) {
            Column(Modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).padding(horizontal = 20.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
                Column(Modifier.fillMaxWidth().padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    MonoLabel("Fem pass med vakten")
                    Text("Kör någon du känner samma vägar?", color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp)
                    Text("Tipsa om Halkvakt. Du skickar bara en länk, inget om dig.",
                        color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 21.sp)
                }
                YellowPill("Tipsa en vän") { Tipsa.dela(ctx); scope.launch { Prefs.setTipsaDold(ctx) } }
                MonoLink("Inte nu") { scope.launch { Prefs.setTipsaDold(ctx) } }
            }
        }
        if (tur.isEmpty() && !spara && !erbjudRad && !tipsa) Plinth(R.drawable.plinth_logo) else Spacer(Modifier.height(24.dp))
        val laget = harPlats && snapshot != null && farskt
        Text(when {
            ungefarlig -> Ord.EXAKT_BEHOVS
            nekad -> "Vakten kan inte varna"
            !laget -> "Redo."
            else -> narmast?.let { "${if (it.halkrisk) WarningCard.halkrubrik(rapporterad = false) else rubrik(it.kind)} ${Nearby.distText(it.distM)} bort" }
                ?: "Inget rapporterat nära dig"
        }, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 34.sp,
            letterSpacing = (-0.03).em, lineHeight = 40.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 12.dp))
        val gorSa = if (vaknar) Ord.STARTAR_SJALV_NAR_DU_KOR else Ord.TRYCK_STARTA
        Text(when {
            ungefarlig -> Ord.EXAKT_BEHOVS_TEXT
            nekad -> "Utan platsen vet Halkvakt inte vad som ligger framför dig."
            snapshot != null && !farskt -> "Läget kunde inte hämtas just nu. Halkvakt försöker igen."
            !laget -> (if (vaknar) Ord.STARTAR_SJALV_NAR_DU_KOR + " " else "") + Platsdelning.lofte
            narmast == null -> "Inget inom sex mil just nu. $gorSa"
            else -> gorSa
        }, color = Text2, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 22.sp, textAlign = TextAlign.Center,
            modifier = Modifier.widthIn(max = 290.dp).padding(top = 14.dp))
        if (tur.isEmpty()) {
            val pa = listOf("Halka" to HazardKind.SLIPPERY_SEGMENT, "Vilt" to HazardKind.WILDLIFE, "Olyckor" to HazardKind.ACCIDENT,
                "Frysrisk" to HazardKind.ICING_POINT, "Kameror" to HazardKind.CAMERA).filter { it.second !in disabled }.map { it.first }
            // Raden med farornas namn är borta (DECISIONS #981 punkt 1). Kvar står bara beskedet att alla är avstängda.
            if (pa.isEmpty()) MonoLabel("Alla källor av", modifier = Modifier.padding(top = 18.dp))
        } else {
            Spacer(Modifier.height(24.dp))
            Kvitto(tur, start, slutMs, km)
        }
        // Den planerade resan (DECISIONS #983): ett tryck öppnar den under Resor.
        val plan by se.halkvakt.app.Resplan.plan.collectAsStateWithLifecycle()
        plan?.takeIf { se.halkvakt.app.Resplan.kommande() != null }?.let { p ->
            MonoLabel("Planerad resa", modifier = Modifier.fillMaxWidth().padding(top = 28.dp, bottom = 10.dp, start = 4.dp))
            PlaneradRad(p) { se.halkvakt.app.AvreseNotis.visaResan.value = true }
        }
        Spacer(Modifier.height(32.dp))
        // Knapparna följer vad föraren har valt för platsen (DECISIONS #981). Ingen plats: vägen in i inställningarna, utan
        // knappar som inte kan göra något. Självstart: bara Planera resa. Annars båda, med länken till självstarten.
        if (nekad) {
            PlatsenAv(activity, ungefarlig, installningar)
            // Under the card, as on iPhone and on the board. The board also draws the map here, without a position; Android's
            // map is Google's, and it is only fetched where the location is allowed (CLAUDE.md, DECISIONS #1000), so it waits.
            MonoLabel(Ord.HALKAN_I_LANDET, modifier = Modifier.fillMaxWidth().padding(top = 18.dp, bottom = 10.dp, start = 4.dp))
            Text(Ord.HALKAN_I_LANDET_TEXT, color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 20.sp,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp))
            Box(Modifier.fillMaxWidth().padding(horizontal = 4.dp)) { MonoLink(Ord.SLA_PA_PLATSEN) { activity.openAppSettings() } }
        }
        else if (vaknar) {
            YellowPill("Planera resa", onClick = planera)
            // Självstarten vilar fem minuter efter ett stopp för hand. Den som kör vidare ska kunna starta själv (DECISIONS #991).
            MonoLink("Starta vakten nu") { activity.onToggle() }
        }
        else {
            YellowPill("Starta vakten", play = true) { activity.onToggle() }
            Spacer(Modifier.height(12.dp))
            NeutralPill("Planera resa", planera)   // kort #659
            // Samma trappa som vippan under Inställningar, Start. Är vippan redan på saknas en behörighet: den slås på i
            // appens inställningar, och ett tryck på trappan hade slagit av vippan.
            MonoLink("Låt vakten starta själv") { if (autostart) activity.openAppSettings() else activity.onAutostartToggle() }
        }
        Problemrader(activity)
        // Variant 2 (3/12): what is missing for the best experience, between the buttons and the map. Not without the location:
        // then the page already says what is missing.
        if (!nekad) BastaUpplevelse(activity, vaknar, installningar)
        // Nära dig, som på iPhone: kartan och listan byggs ur läget och platsen som sidan redan har. Inte utan plats, inte på
        // ett gammalt läge och inte medan vakten går (kartan hämtade annars bilder längs den körda vägen, DECISIONS #991).
        // Kartbilderna kommer från Google (DECISIONS #1000); listan hämtar ingenting. Utan något nära har rubriken redan sagt
        // det, och kartan står då ensam och högre, som på iPhone.
        // Utan Google Play-tjänster (en del telefoner, och emulatorn) ritar Googles kartvy sin egen engelska text i stället för
        // en karta. Då visas ingen karta alls.
        val harPlay = remember {
            com.google.android.gms.common.GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx) ==
                com.google.android.gms.common.ConnectionResult.SUCCESS
        }
        if (laget && !kor && harPlay) plats?.let {
            Spacer(Modifier.height(28.dp))
            Narakarta(faror, it, if (nara.isEmpty()) 236.dp else 170.dp)
            MonoLabel("Kartan kommer från Google", Brand.faint, modifier = Modifier.fillMaxWidth().padding(top = 6.dp, start = 4.dp))
        }
        if (laget && !kor && nara.isNotEmpty()) {
            MonoLabel("Nära dig just nu", modifier = Modifier.fillMaxWidth().padding(top = 18.dp, bottom = 10.dp, start = 4.dp))
            RowPanel { nara.forEachIndexed { i, n -> NearRow(n, i < nara.size - 1) } }
        }
        // Raden om senaste turen står bara när turen hade varningar (DECISIONS #981).
        if (tur.isNotEmpty()) MonoLabel("${tur.size} ${if (tur.size == 1) "varning" else "varningar"} · visas tills nästa tur",
            Muted2, modifier = Modifier.padding(top = 16.dp))
        // Löftet står i underrubriken när platsen eller läget saknas, annars här.
        if (laget) Text(Platsdelning.lofte, color = Muted2, fontFamily = Typo.sans, fontSize = 13.sp,
            textAlign = TextAlign.Center, modifier = Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun Kvitto(tur: List<AlertEntry>, start: Long, slut: Long, km: Float) {
    Column(Modifier.fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).padding(horizontal = 20.dp)) {
        Column(Modifier.padding(vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            MonoLabel("Senaste turen")
            Text("${klockslag(start)}–${klockslag(slut)} · ${(slut - start) / 60000} MIN · ${"%.0f".format(km)} KM",
                color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = 12.sp)
        }
        tur.forEach { v ->
            DashedDivider()
            val k = runCatching { HazardKind.of(v.kind) }.getOrNull()
            Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(klockslag(v.t), color = Brand.dim, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = 12.sp)
                if (k != null) HazardIcon(k, 22.dp, Brand.text)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(k?.let { rubrik(it, v.text) } ?: v.kind, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 15.sp)
                    Text("”${v.text}”", color = Text2, fontFamily = Typo.sans, fontSize = 13.sp)
                }
            }
        }
    }
}

/**
 * Det som förut bara gick till en logg ingen skärm visade (AppEvents): varför vakten inte startade, och om rösten saknas.
 * Motsvarar iOS LocationDeniedRow — en rad med en väg vidare, ingen dialog.
 */
@Composable
fun Problemrader(activity: MainActivity) {
    val notice by activity.notice.collectAsStateWithLifecycle()
    val voice by GuardService.voiceProblem.collectAsStateWithLifecycle()
    notice?.let { ProblemRad(it, "Öppna inställningar") { activity.openAppSettings() } }
    voice?.let { ProblemRad(it, "Text till tal") { activity.openVoiceSettings() } }
}

@Composable
private fun ProblemRad(text: String, lank: String, onClick: () -> Unit) {
    Column(Modifier.padding(top = 18.dp).widthIn(max = 300.dp), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(text, color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 20.sp, textAlign = TextAlign.Center)
        MonoLink(lank, onClick)
    }
}

/* ---------- 02 PÅ VAKT ---------- */

@Composable
fun PaVaktScreen(activity: MainActivity) {
    val session by GuardService.session.collectAsStateWithLifecycle()
    val hazards by activity.hazards.collectAsStateWithLifecycle()
    val stations by activity.stations.collectAsStateWithLifecycle()
    val stale by GuardService.dataStale.collectAsStateWithLifecycle()
    val snapshot by GuardService.snapshotInfo.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val facitOn by Prefs.facitEnabled(ctx).collectAsStateWithLifecycle(initialValue = false)
    var missKvitto by remember { mutableStateOf<String?>(null) }
    var now by remember { mutableStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(1000); now = System.currentTimeMillis() } }
    val minutes = ((now - session.startedAt) / 60000).coerceAtLeast(0)
    val nearby = remember(hazards, session.lon, session.lat) {
        session.lon?.let { lon -> session.lat?.let { lat -> Nearby.nearest(hazards, lon, lat) } } ?: emptyList()
    }

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp)) {
            DesignTopBar("På", Brand.green)
            Column(Modifier.padding(top = 12.dp).fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).padding(20.dp)) {
                // Långtryck en halv sekund = ett provkort i 8 s utan röst, som på iOS (kort #280): granskaren ser en varning utan att köra.
                Row(Modifier.fillMaxWidth().height(28.dp).pointerInput(Unit) { detectTapGestures(onLongPress = { activity.demoWarning() }) },
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.size(7.dp).background(Brand.green, CircleShape)); MonoLabel("På vakt", Brand.green)
                }
                Row(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(22.dp), verticalAlignment = Alignment.Bottom) {
                    Tal("$minutes", "MIN"); Tal("%.0f".format(session.km), "KM")
                }
                DashedDivider(modifier = Modifier.padding(top = 18.dp))
                Row(Modifier.padding(top = 16.dp).height(IntrinsicSize.Min)) {
                    Stat(session.counts.values.sum(), "Varningar", Modifier.weight(1f))
                    DashedDivider(vertical = true)
                    Stat(session.counts[HazardKind.SLIPPERY_SEGMENT] ?: 0, "Halka", Modifier.weight(1f).padding(start = 16.dp))
                    DashedDivider(vertical = true)
                    Stat(session.counts[HazardKind.WILDLIFE] ?: 0, "Vilt", Modifier.weight(1f).padding(start = 16.dp))
                }
            }
            Spacer(Modifier.height(14.dp))
            Tillstand(stale, session.lastSaid)
            Row(Modifier.fillMaxWidth().padding(top = 26.dp, start = 4.dp, end = 4.dp)) {
                MonoLabel("På din väg"); Spacer(Modifier.weight(1f))
                snapshot?.let { MonoLabel(it.substringAfterLast("· "), Muted2) }
            }
            if (nearby.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                RowPanel { nearby.take(3).forEachIndexed { i, n -> NearRow(n, i < minOf(3, nearby.size) - 1) } }
            }
            Spacer(Modifier.height(28.dp))
            Column(Modifier.fillMaxWidth().padding(bottom = 22.dp), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)) {
                // Kort #203 lager 2 (Axels ja, DECISIONS #267 p. 5): sparar klockslag, närmaste station och halkavsnitt inom 2 km;
                // vad det var väljs efter resan. Bara med betatestet på.
                if (facitOn) {
                    MonoLink("Appen missade något") { scope.launch {
                        val lon = session.lon; val lat = session.lat
                        val st = if (lon != null && lat != null) Missar.narmasteStation(stations, lon, lat) else null
                        val seg = if (lon != null && lat != null) Missar.narmasteSegment(hazards, lon, lat) else null
                        val t = System.currentTimeMillis()
                        val dubbel = if (st != null) Prefs.markeraMiss(ctx, t, st, seg) else null
                        missKvitto = when {
                            st == null -> "Kunde inte markera: appen har ingen position eller stationslista än."
                            dubbel != null -> "Redan markerat ${klockslag(dubbel.t)}."
                            else -> "Markerat ${klockslag(t)} — du väljer vad det var efter resan."
                        }
                    } }
                    missKvitto?.let { Text(it, color = Brand.dim, fontSize = 12.sp, textAlign = TextAlign.Center) }
                }
                NeutralPill("Avsluta vakten") { activity.onToggle() }
            }
        }
    }
}

@Composable private fun Tal(v: String, enhet: String) = Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
    Text(v, color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = 40.sp, letterSpacing = (-0.02).em)
    MonoLabel(enhet, size = 11.sp, modifier = Modifier.padding(bottom = 8.dp))
}

@Composable private fun Stat(n: Int, label: String, modifier: Modifier) = Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
    Text("$n", color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = 22.sp)
    MonoLabel(label)
}

/** Raden under panelen: det senast sagda, annars "Tyst så länge". På gammal data är halkvarningarna avstängda, och
 *  appen får aldrig tala lugnt på gammal data: då säger raden att väglaget inte är uppdaterat (DECISIONS #899). */
@Composable
private fun Tillstand(stale: Boolean, lastSaid: Pair<String, Long>?) {
    val dashed = Modifier.fillMaxWidth().dashedBorder().padding(horizontal = 20.dp, vertical = 16.dp)
    when {
        lastSaid != null -> Column(dashed, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            MonoLabel("Senast sagt · ${klockslag(lastSaid.second)}")
            Text("”${lastSaid.first}”", color = Brand.text, fontFamily = Typo.sans, fontSize = 15.sp)
        }
        !stale -> Column(dashed, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            MonoLabel("Tyst så länge")
            Text("Inget rapporterat på din väg. Tyst betyder inte att vägen är fri från halka.", color = Text2, fontFamily = Typo.sans, fontSize = 15.sp)
        }
        else -> Column(dashed, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            MonoLabel("Väglaget är gammalt")
            Text("Väglaget är inte uppdaterat. Halkvakt varnar inte för halka just nu.", color = Text2, fontFamily = Typo.sans, fontSize = 15.sp)
        }
    }
}

/** Streckad ram, radie 18 — "Tyst så länge" och "Senast sagt". */
private fun Modifier.dashedBorder() = drawBehind {
    drawRoundRect(Divider, cornerRadius = CornerRadius(18.dp.toPx()),
        style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))))
}

@Composable
private fun NearRow(n: NearbyItem, divider: Boolean) {
    Column {
        Row(Modifier.fillMaxWidth().height(52.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            HazardIcon(n.kind, 20.dp, Brand.dim)
            Text(Nearby.distText(n.distM).uppercase(), color = Brand.text, fontFamily = Typo.mono, fontSize = 14.sp, modifier = Modifier.width(70.dp))
            // Detaljen står under rubriken och inte till höger som på iPhone: på en skärm om 360 dp ryms inte "+0,4° och vått" bredvid
            // rubriken, och den tog rubrikens plats eller klipptes.
            Column(Modifier.weight(1f)) {
                Text(if (n.halkrisk) WarningCard.halkrubrik(rapporterad = false) else rubrik(n.kind), color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 15.sp)
                n.secondary?.let { MonoLabel(it, Muted2, maxLines = 1) }
            }
        }
        if (divider) DashedDivider()
    }
}

/* ---------- 04 INSTÄLLNINGAR (två nivåer) ---------- */

private enum class Sida { VARNA_FOR, FORVARNING, START, ROSTEN, BETATEST, INTEGRITET, OM }

@Composable
/** `onIntro` null = ingen introduktion att visa igen (Android har trappan i MainActivity, ingen introduktion än). */
fun SettingsScreen(activity: MainActivity, onIntro: (() -> Unit)? = null) {
    var sida by rememberSaveable { mutableStateOf<String?>(null) }
    androidx.activity.compose.BackHandler(enabled = sida != null) { sida = null }
    AnimatedContent(sida, transitionSpec = {
        val e = CubicBezierEasing(.2f, .8f, .2f, 1f)
        if (targetState != null) slideInHorizontally(tween(420, easing = e)) { it } togetherWith fadeOut(tween(420))
        else fadeIn(tween(420)) togetherWith slideOutHorizontally(tween(420, easing = e)) { it }
    }, label = "inställningar") { s ->
        if (s == null) SettingsRoot(activity, onIntro) { sida = it.name }
        else Undersida(Sida.valueOf(s), activity, { sida = it.name }) { sida = null }
    }
}

@Composable
private fun SettingsRoot(activity: MainActivity, onIntro: (() -> Unit)?, open: (Sida) -> Unit) {
    val ctx = LocalContext.current
    val disabled by remember { Prefs.disabledKinds(ctx) }.collectAsStateWithLifecycle(initialValue = emptySet())
    val warn by remember { Prefs.warnDistanceM(ctx) }.collectAsStateWithLifecycle(initialValue = Prefs.WARN_MAX_M)
    val autostart by activity.autostartOn.collectAsStateWithLifecycle()
    val behorighet by activity.behorighetLage.collectAsStateWithLifecycle()
    val harPlats = remember(behorighet) { activity.platsLage() == MainActivity.Plats.EXAKT }
    val vaknar = autostart && harPlats && remember(behorighet) { activity.bakgrundOk() && activity.sjalvstartBehorigheter() }
    val delar = platsdelningLage().delar
    val facitOn by Prefs.facitEnabled(ctx).collectAsStateWithLifecycle(initialValue = false)
    var ingenMejl by remember { mutableStateOf(false) }
    val urklipp = LocalClipboardManager.current
    if (ingenMejl) AlertDialog(
        onDismissRequest = { ingenMejl = false },
        title = { Text("Mejla oss på ${Tipsa.ADRESS}") },
        text = { Text("Telefonen har ingen mejlapp inställd. Kopiera adressen och skriv från din vanliga mejl. Vi läser allt.") },
        confirmButton = { TextButton({ urklipp.setText(AnnotatedString(Tipsa.ADRESS)); ingenMejl = false }) { Text("Kopiera adressen", color = Brand.yellow) } },
        dismissButton = { TextButton({ ingenMejl = false }) { Text("Stäng", color = Brand.text) } },
        containerColor = Brand.panel, titleContentColor = Brand.text, textContentColor = Text2,
    )
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(top = 24.dp, bottom = 150.dp)) {
        Text("Inställningar", color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 32.sp, letterSpacing = (-0.025).em)
        Text("Allt är på från början.", color = Text2, fontFamily = Typo.sans, fontSize = 15.sp, modifier = Modifier.padding(top = 10.dp))
        Spacer(Modifier.height(28.dp))
        RowPanel {
            NavRow("Varna för", "${5 - disabled.size} av 5") { open(Sida.VARNA_FOR) }
            NavRow("Förvarning", avstand(warn)) { open(Sida.FORVARNING) }
            if (!harPlats) NavRow("Start", Ord.START_UTAN_PLATS, sub = Ord.START_AV_PLATSEN, subColor = Brand.yellow) { open(Sida.START) }
            else if (vaknar) NavRow("Start", Ord.START_AUTOMATISK, sub = Ord.START_AUTOMATISK_TEXT) { open(Sida.START) }
            else NavRow("Start", Ord.START_MANUELL, sub = Ord.START_MANUELL_TEXT, subColor = Brand.yellow) { open(Sida.START) }
            NavRow("Rösten", "Android", divider = false) { open(Sida.ROSTEN) }
        }
        NotisGrupp(activity, harPlats)
        Spacer(Modifier.height(14.dp))
        RowPanel {
            if (Prefs.betatestTillaten) NavRow("Betatest", if (facitOn) "På" else "Av") { open(Sida.BETATEST) }   // bara i testbyggen (#681)
            if (Platsdelning.tillaten) NavRow("Integritet", Ord.KOMMUNDATA_PA.takeIf { delar }, sub = Ord.INTEGRITET_TEXT) { open(Sida.INTEGRITET) }
            else NavRow("Integritet") { open(Sida.INTEGRITET) }
            onIntro?.let { NavRow("Visa introduktionen igen", onClick = it) }
            NavRow("Om Halkvakt", divider = false) { open(Sida.OM) }
        }
        // DECISIONS #829: tipsa, tyck till och betygsätt. Delningsarket, förarens mejlapp och Google Play; appen sänder inget.
        MonoLabel("Halkvakt", modifier = Modifier.padding(top = 24.dp, start = 4.dp, bottom = 10.dp))
        RowPanel {
            NavRow("Tipsa en vän") { Tipsa.dela(ctx) }
            NavRow("Tyck till") { if (!Tipsa.tyckTill(ctx)) ingenMejl = true }
            NavRow("Betygsätt Halkvakt", divider = false) { Tipsa.betyg(ctx) }
        }
        Column(Modifier.padding(top = 24.dp, start = 4.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            MonoLabel("Löftet")
            Text(Platsdelning.lofte, color = Text2, fontFamily = Typo.sans, fontSize = 15.sp)
        }
    }
}

private fun avstand(m: Float) = if (m >= 1000) "${"%.1f".format(m / 1000).replace('.', ',')} km" else "${m.toInt()} m"

@Composable
private fun Undersida(sida: Sida, activity: MainActivity, open: (Sida) -> Unit, back: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    Column(Modifier.fillMaxSize().background(Brand.bg).verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).padding(top = 8.dp, bottom = 150.dp)) {
        Text("← INSTÄLLNINGAR", color = Brand.text, fontFamily = Typo.mono, fontSize = 11.sp, letterSpacing = 0.14.em,
            modifier = Modifier.heightIn(min = 44.dp).clickable(onClick = back).wrapContentHeight())
        when (sida) {
            Sida.VARNA_FOR -> {
                val disabled by remember { Prefs.disabledKinds(ctx) }.collectAsStateWithLifecycle(initialValue = emptySet())
                SidRubrik("Varna för", "Slå av det du inte vill höra.")
                Spacer(Modifier.height(24.dp))
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    KALLOR.forEach { (k, titel, text) ->
                        val pa = k !in disabled
                        Row(Modifier.fillMaxWidth().heightIn(min = 76.dp)
                            .background(if (pa) Brand.panel else Brand.bg, RoundedCornerShape(16.dp))
                            .border(1.dp, if (pa) Line else Raised, RoundedCornerShape(16.dp))
                            .clickable(role = Role.Switch) { scope.launch { Prefs.setKindEnabled(ctx, k, !pa) } }
                            .padding(horizontal = 18.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                Text(titel, color = if (pa) Brand.text else Muted2, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 16.sp)
                                Text(text, color = if (pa) Brand.dim else Muted3, fontFamily = Typo.sans, fontSize = 13.sp)
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                                Box(Modifier.size(7.dp).background(if (pa) Brand.green else Muted2, CircleShape))
                                MonoLabel(if (pa) "På" else "Av", if (pa) Brand.green else Muted2)
                            }
                        }
                    }
                }
            }
            Sida.FORVARNING -> {
                val warn by remember { Prefs.warnDistanceM(ctx) }.collectAsStateWithLifecycle(initialValue = Prefs.WARN_MAX_M)
                SidRubrik("Förvarning", "Rösten varnar ungefär 30 sekunder före. Du kan korta det, aldrig förlänga. Gäller från nästa start av vakten.")
                Spacer(Modifier.height(24.dp))
                RowPanel {
                    listOf(400f to "Kortast", 800f to "Mellan", 1200f to "Fullt — standard").forEachIndexed { i, (m, namn) ->
                        val vald = warn == m
                        Column(Modifier.clickable(role = Role.RadioButton) { scope.launch { Prefs.setWarnDistanceM(ctx, m) } }.semantics { selected = vald }) {
                            Row(Modifier.fillMaxWidth().height(60.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text(avstand(m).uppercase(), color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = 15.sp, modifier = Modifier.width(72.dp))
                                Text(namn, color = Brand.dim, fontFamily = Typo.sans, fontSize = 14.sp, modifier = Modifier.weight(1f))
                                Box(Modifier.size(22.dp).border(2.dp, if (vald) Brand.green else Ring, CircleShape), contentAlignment = Alignment.Center) {
                                    if (vald) Box(Modifier.size(10.dp).background(Brand.green, CircleShape))
                                }
                            }
                            if (i < 2) DashedDivider()
                        }
                    }
                }
            }
            Sida.START -> {
                val autostart by activity.autostartOn.collectAsStateWithLifecycle()
                SidRubrik("Start", "Vakten känner igen när du kör och vaknar själv.")
                Spacer(Modifier.height(24.dp))
                // Å4 (kort #262): rörelseigenkänningen är huvudspåret (Autostart.kt), bilens Bluetooth startar direkt.
                // Utan "Tillåt alltid" kan vakten inte starta själv, och hälften av Android-förarna saknar det: raden säger det rakt ut.
                val behorighet by activity.behorighetLage.collectAsStateWithLifecycle()
                val utanAlltid = remember(behorighet) { !activity.bakgrundOk() }
                val alltid = remember { activity.alltidEtikett() }
                RowPanel { GreenToggleRow("Vaknar själv när du kör",
                    if (utanAlltid && !autostart) "Kräver att platsen står på $alltid. Slå på här och välj $alltid på sidan som öppnas."
                    else "Startar när telefonen märker att du åker bil, direkt om bilens Bluetooth kopplas",
                    autostart) { activity.onAutostartToggle() } }
                if (utanAlltid && autostart) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                    ProblemRad("Vakten kan inte starta själv nu: platsen står inte på $alltid. Tryck Öppna inställningar, sedan Behörigheter och Plats, och välj $alltid.",
                        "Öppna inställningar") { activity.openAppSettings() }
                }
                MonoLabel("Stoppar själv efter 15 min parkerad", Muted2, modifier = Modifier.padding(top = 16.dp, start = 4.dp))
                // 27/11: what the phone has said, so a self-start that never comes can be read here (AutostartManager.status).
                val sjalvstartLage = remember(autostart) { se.halkvakt.app.AutostartManager.status(ctx) }
                if (sjalvstartLage != null) MonoLabel(sjalvstartLage, Muted2, modifier = Modifier.padding(top = 8.dp, start = 4.dp))
                Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Column(horizontalAlignment = Alignment.CenterHorizontally) { Problemrader(activity) } }
            }
            Sida.ROSTEN -> {
                SidRubrik("Rösten", "Halkvakt talar med systemets svenska röst.")
                Text("BYT RÖST: INSTÄLLNINGAR → SYSTEM → SPRÅK → TEXT TILL TAL", color = Brand.dim, fontFamily = Typo.mono, fontSize = 10.sp,
                    letterSpacing = 0.1.em, lineHeight = 18.sp,
                    modifier = Modifier.padding(top = 24.dp).fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp))
                        .clickable { runCatching { ctx.startActivity(android.content.Intent("com.android.settings.TTS_SETTINGS")
                            .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) } }
                        .padding(horizontal = 20.dp, vertical = 16.dp))
                Box(Modifier.fillMaxWidth().padding(top = 32.dp), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        YellowPill("Testa rösten", play = true) { activity.testVoice() }
                        Problemrader(activity)
                    }
                }
            }
            Sida.BETATEST -> {
                val facitOn by Prefs.facitEnabled(ctx).collectAsStateWithLifecycle(initialValue = false)
                SidRubrik("Betatest", "Hjälp oss göra varningarna bättre.")
                Spacer(Modifier.height(24.dp))
                RowPanel { GreenToggleRow("Svara på varningarna", "Tryck Stämde eller Stämde inte efter en varning", facitOn) { on ->
                    scope.launch { Prefs.setFacitEnabled(ctx, on) } } }
                MonoLabel("Vad skickas", modifier = Modifier.padding(top = 28.dp, bottom = 10.dp, start = 4.dp))
                // S4 (Bengt #186, Axel #196): texten säger exakt vad som skickas — inget mer, inget mindre.
                RowPanel {
                    ReceiptRow("Skickas", "Varningens id, klockslag, ditt svar")
                    ReceiptRow("Vid missad", "Klockslag, närmaste mätstation, vad det var")
                    ReceiptRow("Aldrig", "Konto, resa, position", divider = false)
                }
                Text("Ett varnings-id pekar på en fara på kartan, så vi ser ungefär var du var just då. Appens namn och version följer med. Bara för betatestare. Betatest slår också på betavarningen efter regn (Halkvakt tror: frysrisk framöver), som prövas bland testarna först.",
                    color = Brand.dim, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 14.dp, start = 4.dp))
                // Mätningen (DECISIONS #741 punkt 5): filen i telefonen, läst när sidan öppnas.
                val matt by produceState<List<MattResa>?>(null) { value = withContext(Dispatchers.IO) { Matningen.las(Matningen.fil(ctx)) } }
                MonoLabel("Mätningen", modifier = Modifier.padding(top = 28.dp, bottom = 10.dp, start = 4.dp))
                Text("Hur färska varningarna var när de kom fram, och vad det kostade i batteri. Stannar i telefonen.",
                    color = Brand.dim, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 19.sp, modifier = Modifier.padding(start = 4.dp, bottom = 10.dp))
                matt?.let { resor -> RowPanel {
                    if (resor.isEmpty()) Text("Inga resor mätta än.", color = Text2, fontFamily = Typo.sans, fontSize = 15.sp,
                        modifier = Modifier.padding(vertical = 15.dp))
                    resor.forEachIndexed { i, r ->   // nyast först, som filen
                        if (i > 0) DashedDivider()
                        val (huvud, rader) = Matningen.rader(r)
                        Column(Modifier.padding(vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(huvud, color = Brand.text, fontFamily = Typo.mono, fontWeight = FontWeight.Medium, fontSize = 12.sp)
                            rader.forEach { Text(it, color = Text2, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 19.sp) }
                        }
                    }
                } }
            }
            Sida.INTEGRITET -> {
                val facitOn by Prefs.facitEnabled(ctx).collectAsStateWithLifecycle(initialValue = false)
                SidRubrik("Integritet", null)
                Column(Modifier.padding(top = 24.dp).fillMaxWidth().background(Brand.panel, RoundedCornerShape(18.dp)).padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    MonoLabel("Löftet", size = 11.sp)
                    Text(Platsdelning.lofte, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.Medium, fontSize = 20.sp)
                    // Kort #357 (DECISIONS #616, #625): "ingen spårning" blev osant när resor kan sparas — samma ord som iOS.
                    Text(if (Platsdelning.tillaten) Ord.LOFTET_UNDANTAG
                         else if (Prefs.betatestTillaten) "All matchning mot vägdata sker lokalt i appen. Inget konto. Undantaget är betatestet — bara om du själv slår på det."
                         else "All matchning mot vägdata sker lokalt i appen. Inget konto.",
                        color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 21.sp)
                    // #772: räknaren är alltid på och står här — texten "inget skickas" var sann till 0.3.15. #787: de sex områdena.
                    Text(Ord.RAKNAREN,
                        color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 21.sp)
                    Text("Slår du på Fråga om jag vill spara resan under Resor sparas vägarna du väljer, bara i telefonen och aldrig i en säkerhetskopia. Du tar bort dem där.",
                        color = Text2, fontFamily = Typo.sans, fontSize = 14.sp, lineHeight = 21.sp)
                }
                val kort = @Composable {
                    RowPanel {
                        if (Prefs.betatestTillaten) NavRow("Betatest", if (facitOn) "På" else "Av") { open(Sida.BETATEST) }
                        NavRow("Integritetspolicy", divider = false) { uri.openUri("https://axelstar.github.io/halkvakt-karta/integritet.html") }
                    }
                }
                if (Platsdelning.tillaten) Kommundata(activity, kort) else { Spacer(Modifier.height(10.dp)); kort() }
            }
            Sida.OM -> {
                val version = remember { runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName }.getOrNull() ?: "?" }
                SidRubrik("Om Halkvakt", null)
                Spacer(Modifier.height(24.dp))
                RowPanel {
                    NavRow("Livekartan — läget just nu") { uri.openUri("https://axelstar.github.io/halkvakt-karta/karta.html") }
                    NavRow("Om appen & vanliga frågor") { uri.openUri("https://axelstar.github.io/halkvakt-karta/om.html") }
                    NavRow("Ansvar och källor") { uri.openUri("https://axelstar.github.io/halkvakt-karta/ansvar.html") }
                    NavRow("Press & material", divider = false) { uri.openUri("https://axelstar.github.io/halkvakt-karta/press.html") }
                }
                // #249 (a): samma ärlighetsrad och attribution som iOS — Fintraffic (CC BY 4.0) och OSM (ODbL) kräver källan,
                // liksom MET Norway (CC BY 4.0, prognoserna) och Statens vegvesen (NLOD, gränsstationerna) sedan 18/11 (DECISIONS #898).
                // Före källraden: var Halkvakt varnar och ansvaret (kort #648, DECISIONS #899).
                Text("Halkvakt varnar för halka på omkring 800 vägsträckor där Trafikverket rapporterar väglaget: europavägar, riksvägar och större länsvägar, sammanlagt omkring 24 000 km. Där varnar Halkvakt också när dess egna prognoser tror att det är halt; de är betavarningar. Isrisk varnas vid omkring 800 vägväderstationer. Runt Stockholm, Göteborg och Malmö varnar prognoserna också på fler statliga vägar, och i Stockholms stad på gatorna. På de flesta mindre vägar, kommunala gator och enskilda vägar varnar Halkvakt inte för halka. Is som bildas utan regn eller snö, till exempel en klar natt, varnas bara där Trafikverket har rapporterat den eller en station mäter den. Varningarna kan vara fel, komma sent eller saknas, och att appen är tyst betyder inte att vägen är säker. Du ansvarar alltid för att köra efter väglag och sikt.",
                    color = Text2, fontFamily = Typo.sans, fontSize = 13.sp, lineHeight = 20.sp, modifier = Modifier.padding(top = 20.dp, start = 4.dp))
                Text("Data: Trafikverket (CC0), SMHI, MET Norway (CC BY 4.0; prognoserna räknas ur deras data), Statens vegvesen (NLOD), " +
                    "Fintraffic (CC BY 4.0), broar © OpenStreetMap-bidragsgivare (ODbL). " +
                    "Halkvakt är fristående och har ingen koppling till myndigheterna.",
                    color = Muted2, fontFamily = Typo.sans, fontSize = 12.sp, lineHeight = 18.sp, modifier = Modifier.padding(top = 12.dp, start = 4.dp))
                MonoLabel("Halkvakt $version · beta", Muted3, modifier = Modifier.padding(top = 16.dp, start = 4.dp))
            }
        }
    }
}

private val KALLOR = listOf(
    Triple(HazardKind.ACCIDENT, "Olyckor & hinder", "Trafikverkets pågående lägen"),
    Triple(HazardKind.SLIPPERY_SEGMENT, "Halt väglag", "Rapporterade hala vägsträckor"),
    Triple(HazardKind.ICING_POINT, "Frysrisk", "Vägväderstationer nära noll och vått"),
    Triple(HazardKind.WILDLIFE, "Vilt", "Djur på vägen enligt Trafikverket"),
    Triple(HazardKind.CAMERA, "Fartkameror", "Fasta kameror på din väg"),
)

@Composable
private fun SidRubrik(titel: String, text: String?) {
    Text(titel, color = Brand.text, fontFamily = Typo.sans, fontWeight = FontWeight.SemiBold, fontSize = 32.sp, letterSpacing = (-0.025).em,
        modifier = Modifier.padding(top = 8.dp, start = 4.dp))
    text?.let { Text(it, color = Text2, fontFamily = Typo.sans, fontSize = 15.sp, lineHeight = 22.sp, modifier = Modifier.padding(top = 10.dp, start = 4.dp)) }
}

/** Botten-toningen under flikraden: 130 dp, genomskinligt → mark vid 60 %. */
val TabFade = Brush.verticalGradient(0f to Color.Transparent, .6f to Brand.bg)
