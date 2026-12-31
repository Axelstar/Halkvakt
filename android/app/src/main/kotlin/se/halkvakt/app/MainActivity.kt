// Värd-aktiviteten: Compose-UI:t (ui/App.kt) + behörighetstrappan.
// Trappan är PORTERAD ORDAGRANT från View-versionen — det är Play-anpassad logik
// (bakgrundsplats MÅSTE begäras i separat steg, kod 2→3) och ändras aldrig av UI-skäl.
package se.halkvakt.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.tts.TextToSpeech
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.lifecycleScope
import com.google.android.gms.location.LocationServices
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import se.halkvakt.engine.Alert
import se.halkvakt.engine.Hazard
import se.halkvakt.engine.HazardKind
import se.halkvakt.engine.PointHazard
import se.halkvakt.engine.PointMeta
import se.halkvakt.engine.SegmentHazard
import se.halkvakt.engine.SegmentMeta
import se.halkvakt.engine.Texts
import se.halkvakt.engine.WarningCard
import androidx.activity.compose.setContent
import kotlinx.coroutines.flow.MutableStateFlow
import se.halkvakt.app.ui.HalkvaktApp
import java.util.Locale

/** UI-loggens enda ägare — Compose konsumerar Flow:n, tjänsten postar via AlertBus. */
object AppEvents {
    val events = MutableStateFlow<List<String>>(emptyList())
    fun post(msg: String) {
        val time = android.text.format.DateFormat.format("HH:mm:ss", System.currentTimeMillis())
        events.value = (events.value + "[$time] $msg").takeLast(80)
    }
}

/** The explanation shown BEFORE an Android permission dialog (Play's prominent disclosure; iOS has it in the intro). */
data class Disclosure(val titel: String, val text: String, val onFortsatt: () -> Unit)

class MainActivity : ComponentActivity() {

    val autostartOn = MutableStateFlow(false)
    /** Snapshotten för "I närheten" — UI-läsning, tjänsten har sin egen kopia. */
    val hazards = MutableStateFlow<List<Hazard>>(emptyList())
    val lastLoc = MutableStateFlow<Pair<Double, Double>?>(null)
    private var testTts: TextToSpeech? = null
    /** Visible replacement for the log nobody saw: why the guard did not start, what is missing. */
    val notice = MutableStateFlow<String?>(null)
    val disclosure = MutableStateFlow<Disclosure?>(null)
    private var askedNotifications = false
    /** Introduktionen (kort #652): höjs efter varje behörighetsruta och i onResume, så att skärmarna läser om läget. */
    val behorighetLage = MutableStateFlow(0)
    /** Den senast besvarade rutan från introduktionen: (kod, löpnummer). Koderna 10–13 är introduktionens egna. */
    val introSvar = MutableStateFlow(0 to 0)
    /** Fotostudion: vilket steg introduktionen ska visa (bara debug-byggen), annars null. */
    val fotostudioIntro = MutableStateFlow<Int?>(null)
    /** Fotostudion: startsidan visar en påhittad plats och påhittade faror (bara debug-byggen). Lägesfilen och platsen läses inte då. */
    private var fotostudioNara = false

    /** När lägesfilen är gjord (generated_at), 0 innan en fil är läst. Startsidan säger inte Live på ett gammalt läge. */
    val lagetFranMs = MutableStateFlow(0L)
    private var lagetLastMs = 0L

    /** Läser lägesfilen till startsidan. Varje gång appen kommer fram (DECISIONS #991 punkt 1, som på iPhone), högst en gång i
     *  minuten och inte medan vakten går: då läser vakten själv. Förut lästes den bara när appen skapades, och gårdagens läge
     *  stod kvar som Live. */
    private fun laddaLaget() {
        val nu = System.currentTimeMillis()
        if (fotostudioNara || GuardService.running || nu - lagetLastMs < 60_000) return
        lagetLastMs = nu
        lifecycleScope.launch(Dispatchers.IO) {
            runCatching { SnapshotRepo.loadSnapshot(this@MainActivity) }
                .onSuccess { snap ->
                    val gate = AgeGate.filter(snap.hazards, snap.generatedAtMs, System.currentTimeMillis())
                    hazards.value = gate.hazards
                    lagetFranMs.value = snap.generatedAtMs
                    // Datans tid (generated_at) — inte nedladdningens (Bengts granskning).
                    val tid = if (snap.generatedAtMs > 0)
                        android.text.format.DateFormat.format("HH:mm", snap.generatedAtMs) else "okänd tid"
                    GuardService.snapshotInfo.value = "${gate.hazards.size} faror · väglag $tid"
                }
        }
    }

    /** Platsen har nekats i Androids ruta. Android skiljer inte ett nej från att frågan aldrig ställts, så appen minns nejet
     *  (DECISIONS #995): den som aldrig fått frågan ska få den av Starta vakten, inte skickas till systemets inställningar. */
    fun platsNekad(): Boolean = platsLage() == Plats.INGEN && getSharedPreferences("behorighet", 0).getBoolean("plats_nekad", false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The app is always dark, so the bars always carry light icons. Without arguments they follow the phone's theme, and
        // the clock and the battery were drawn dark on dark on a phone with light theme (4/12; the same on main until then).
        // The yellow warning card turns them dark while it shows (WarningCardScreen).
        enableEdgeToEdge(androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT))
        AlertBus.onEvent = AppEvents::post
        autostartOn.value = AutostartManager.isEnabled(this)
        if (autostartOn.value) AutostartManager.registerTransitions(this)   // re-arm: an update of the app drops the registration (27/11)
        setContent { HalkvaktApp(this) }
        if (intent?.getBooleanExtra(FavoritNotis.EXTRA_FAVORITER, false) == true) Favoriter.visaFliken.value = true   // #817
        if (intent?.getBooleanExtra(AvreseNotis.EXTRA_RESAN, false) == true) AvreseNotis.visaResan.value = true   // #983: påminnelsens tryck
        Kommunnotis.tryckt(this, intent)   // #1116: kommunnotisens tryck öppnar rutan
        SjalvstartNotis.tryckt(this, intent)   // #1164: självstartsnotisen öppnar sidan Start; #1185: trycket räknas
        Vilan.tryckt(intent)   // #1169: vilonotisen likaså
        lifecycleScope.launch(Dispatchers.IO) { Resplan.ladda(this@MainActivity) }
        handleAutoStart(intent)
        // Betatestet är borttaget (DECISIONS #1044): det det lämnade i telefonen tas bort, och notiskanalen Efter resan likaså.
        lifecycleScope.launch(Dispatchers.IO) { runCatching { Prefs.stadaBetatestet(this@MainActivity); stadaBetatestet() } }
        val debug = (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
        // Fotostudion: introduktionens steg (kort #652), för produktboken och butikens bilder. Bara debug-byggen.
        if (debug) intent?.getIntExtra("fotostudio_intro", -1)?.takeIf { it >= 0 }?.let { fotostudioIntro.value = it }
        // Fotostudion (android.yml): en påhittad varning i historiken och en avslutad tur, så att Redo. visar turens kvitto.
        if (debug && intent?.getBooleanExtra("fotostudio", false) == true) lifecycleScope.launch {
            val nu = System.currentTimeMillis()
            Prefs.setTripStart(this@MainActivity, nu - 10 * 60_000L)
            Prefs.appendAlert(this@MainActivity, AlertEntry(nu, "camera", "Fartkamera om 500 meter.", "cam:fotostudio"))
            // Redo efter tur (designen v2, DECISIONS #444): turen är slut, och kvittot syns.
            Prefs.setTripEnd(this@MainActivity, nu + 1_000L, 31f)
        }
        // Fotostudion: startsidan med en påhittad plats i Stockholm och påhittade faror omkring den, så att rubriken med det
        // närmaste och listan Nära dig syns på en skärm. Kameran ligger närmast och viltet är det fjärde: ingen av dem ska synas.
        // Bara debug-byggen.
        if (debug && intent?.getBooleanExtra("fotostudio_nara", false) == true) {
            fotostudioNara = true
            val nu = System.currentTimeMillis()
            lastLoc.value = 18.063 to 59.334
            hazards.value = listOf(
                PointHazard("cam:fotostudio", HazardKind.CAMERA, 18.063, 59.3367, meta = PointMeta(speedLimitKmh = 80)),
                SegmentHazard("seg:fotostudio-1", listOf(doubleArrayOf(18.063, 59.3448), doubleArrayOf(18.063, 59.36)),
                    meta = SegmentMeta(code = 2, info = listOf("Våt"))),
                PointHazard("wx:fotostudio", HazardKind.ICING_POINT, 18.133, 59.334, meta = PointMeta(surfaceTempC = 0.4, moisture = true)),
                SegmentHazard("seg:fotostudio-2", listOf(doubleArrayOf(18.063, 59.253), doubleArrayOf(18.063, 59.24)),
                    meta = SegmentMeta(code = 4, info = listOf("Is- och snövägbana"))),
                PointHazard("vilt:fotostudio", HazardKind.WILDLIFE, 18.063, 59.154))
            lagetFranMs.value = nu
            GuardService.snapshotInfo.value = "${hazards.value.size} faror · väglag ${android.text.format.DateFormat.format("HH:mm", nu)}"
        }
        // Fotostudion: betakortet (S3, DECISIONS #524) på en påhittad varning, för produktboken (#525). Bara debug-byggen.
        if (debug && intent?.getBooleanExtra("fotostudio_beta", false) == true) {
            val a = Alert(System.currentTimeMillis() / 1000.0, "wx:fotostudio", HazardKind.ICING_POINT, 655, Texts.EFTERHALKA_TEXT, beta = true)
            GuardService.currentWarning.value = ShownWarning(a, WarningCard.make(a, null))
        }
        // Fotostudion: kandidatens betakort (DECISIONS #577) på en påhittad varning, för produktboken. Bara debug-byggen.
        if (debug && intent?.getBooleanExtra("fotostudio_kandidat", false) == true) {
            val a = Alert(System.currentTimeMillis() / 1000.0, "kand:fotostudio", HazardKind.KANDIDAT, 655, Texts.KANDIDAT_TEXT, beta = true)
            GuardService.currentWarning.value = ShownWarning(a, WarningCard.make(a, null))
        }
        // Fotostudion: småvägsröstens betakort (DECISIONS #828, #844) på en påhittad varning, för produktboken. Bara debug-byggen.
        if (debug && intent?.getBooleanExtra("fotostudio_smavag", false) == true) {
            val a = Alert(System.currentTimeMillis() / 1000.0, "smavag:fotostudio", HazardKind.SMAVAG, 655, Texts.SMAVAG_TEXT, beta = true)
            GuardService.currentWarning.value = ShownWarning(a, WarningCard.make(a, null))
        }
        // Fotostudion: favoriterna (kort #357) — brytaren på, en sparad resa och en som väntar på svar, så att frågan på Redo. och
        // fliken syns i produktboken. Påhittade vägar, aldrig en riktig resa.
        if (debug) intent?.getIntExtra("fotostudio_resor", -1)?.takeIf { it >= 0 }?.let { fotostudioResor(it) }
        // Fotostudion: en påhittad planerad resa längs E4 norr om Stockholm, med avresa om två timmar, öppnad under Resor.
        if (debug && intent?.getBooleanExtra("fotostudio_resa", false) == true) {
            Resplan.fotostudio(this, Resplan.Plan("Uppsala", (0..400).map { doubleArrayOf(17.93 - it * 0.0007, 59.45 + it * 0.0010) },
                49.0, 2400.0, System.currentTimeMillis() + 2 * 3_600_000L))
            AvreseNotis.visaResan.value = true
        }
        if (debug && intent?.getBooleanExtra("fotostudio_favoriter", false) == true) lifecycleScope.launch {
            Prefs.setFavErbjud(this@MainActivity, true)
            val l = Favoriter.lager(this@MainActivity)
            val resa = { lat0: Double -> l.resanBorjar(true); repeat(400) { i -> l.fix(18.063, lat0 + i * 85 / 111_320.0) }; l.resanSlutar(34.0, 30.0) }
            if (l.rutter.value.isEmpty()) { resa(59.20)?.let { l.spara(it.id, "Jobbet") } }
            if (l.dagens.value.isEmpty()) resa(59.33)
        }
    }

    /** Fotostudion (bara debug): fliken Resor i sitt vanliga läge, utan resa som väntar på namn, med `antal` sparade resor. */
    private fun fotostudioResor(antal: Int) = lifecycleScope.launch {
        Prefs.setFavErbjud(this@MainActivity, antal > 0)
        val l = Favoriter.lager(this@MainActivity)
        l.taBortAlla(); l.slangAlla()
        Sokresor.lager(this@MainActivity).fotostudio(antal == 1)   // med en sparad resa: två påhittade sökta resor också (DECISIONS #985)
        listOf(59.20 to "Jobbet", 59.60 to "Stugan").take(antal).forEach { (lat0, namn) ->
            l.resanBorjar(true); repeat(400) { i -> l.fix(18.063, lat0 + i * 85 / 111_320.0) }
            l.resanSlutar(34.0, 30.0)?.let { l.spara(it.id, namn) }
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra(FavoritNotis.EXTRA_FAVORITER, false)) Favoriter.visaFliken.value = true   // #817: notisens tryck
        if (intent.getBooleanExtra(AvreseNotis.EXTRA_RESAN, false)) AvreseNotis.visaResan.value = true   // #983: påminnelsens tryck
        Kommunnotis.tryckt(this, intent)   // #1116: kommunnotisens tryck öppnar rutan
        SjalvstartNotis.tryckt(this, intent)   // #1164, #1185
        Vilan.tryckt(intent)   // #1169
        handleAutoStart(intent)   // the "Kör du?" notification while the app is already open
    }

    private fun handleAutoStart(i: android.content.Intent?) {
        if (i?.getBooleanExtra("auto_start", false) == true && hasPermissions() && !GuardService.running) {
            GuardService.nastaVag = "notis"   // DECISIONS #1165: a tap on Kör du?
            onToggle()
        }
    }

    /** iOS's long-press on "På vakt" (kort #280): a sample card for 8 s, no voice — App Review sees a warning without driving. */
    fun demoWarning() {
        val a = Alert(0.0, "demo", HazardKind.SLIPPERY_SEGMENT, 900, "Varning: halka rapporterad på vägen framför dig.")
        val shown = ShownWarning(a, WarningCard.make(a, null))
        GuardService.currentWarning.value = shown
        lifecycleScope.launch { kotlinx.coroutines.delay(8000); if (GuardService.currentWarning.value === shown) GuardService.currentWarning.value = null }
    }

    /**
     * Autostart-trappan (oförändrad semantik). Android FORCES background location
     * ("Allow all the time") to be requested in a separate step after foreground
     * location — hence code 2→3.
     */
    fun onAutostartToggle() {
        if (AutostartManager.isEnabled(this)) {
            AutostartManager.setEnabled(this, false)
            autostartOn.value = false
            lifecycleScope.launch(Dispatchers.IO) { runCatching { Raknare.installning(this@MainActivity, "autostart:av") } }   // #787
            AppEvents.post("Autostart av.")
            return
        }
        val missing = mutableListOf<String>()
        if (!hasPermissions()) missing.addAll(LOCATION)
        if (Build.VERSION.SDK_INT >= 29 &&
            checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED)
            missing.add(Manifest.permission.ACTIVITY_RECOGNITION)
        // The car's Bluetooth once, and a no goes on: asked every time, the same dialog came back at every press (DECISIONS #1184).
        if (Build.VERSION.SDK_INT >= 31 && Sjalvstartsvagen.vippanFragarBluetooth(
                checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED, enheterKravs(),
                fragad(Manifest.permission.BLUETOOTH_CONNECT)))
            missing.add(Manifest.permission.BLUETOOTH_CONNECT)
        // Notifications once per session only: they are optional, and re-adding a denied one re-opened this step forever.
        if (Build.VERSION.SDK_INT >= 33 && !notificationsOk() && !askedNotifications) missing.add(Manifest.permission.POST_NOTIFICATIONS)
        if (missing.isNotEmpty()) {
            if (Manifest.permission.POST_NOTIFICATIONS in missing) askedNotifications = true
            disclosure.value = Disclosure("Vakten vaknar själv",
                "För att starta själv behöver vakten din plats, se när du åker bil (rörelseigenkänning) och när bilens Bluetooth kopplar upp. " +
                    "Notisen \"Halkvakt vaktar\" visar när den är på. Din position skickas aldrig till Halkvakt av sig själv.") {
                requestPermissions(missing.toTypedArray(), 2)
            }
            return
        }
        if (!bakgrundOk()) { fragaAlltid(3); return }
        AutostartManager.setEnabled(this, true)
        autostartOn.value = true
        lifecycleScope.launch(Dispatchers.IO) { runCatching { Raknare.installning(this@MainActivity, "autostart:pa") } }   // #787
        notice.value = null
        AppEvents.post("Autostart på. Vakten lär sig bilens Bluetooth vid nästa körning.")
    }

    /** The explanation before Android's page about the location (Play: it comes first), then the page itself. */
    private fun fragaAlltid(kod: Int) {
        // Vad som ska väljas står först och i rubriken, med telefonens eget ord för valet (alltidEtikett).
        val alltid = alltidEtikett()
        disclosure.value = Disclosure("Sista steget: $alltid",
            "Välj $alltid på nästa sida. Då startar vakten själv när du kör, och du behöver inte öppna appen före resan.\n\n" +
                "Halkvakt läser då platsen även när appen är stängd eller skärmen släckt, men bara medan vakten är på och notisen " +
                "Halkvakt vaktar syns. Den jämförs med vägdata i telefonen och skickas aldrig till Halkvakt av sig själv.") {
            sjalvstartFragadMs = android.os.SystemClock.elapsedRealtime()
            requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), kod)
        }
    }

    fun onToggle() {
        if (!GuardService.running) {
            if (!hasPermissions()) {
                disclosure.value = Disclosure("Platsen — bara i telefonen",
                    "Halkvakt läser din plats medan vakten är på, för att veta vad som finns på vägen framför dig. " +
                        "Matchningen sker i telefonen — positionen skickas aldrig av sig själv.\n\nVälj \"Exakt\" och \"När du använder appen\" på nästa sida.",
                    ::requestStartPermissions)
                return
            }
            // The notification permission used to be asked only together with the first location question,
            // so with location already granted it was never asked — and Android 13+ hid "Halkvakt vaktar".
            if (Build.VERSION.SDK_INT >= 33 && !notificationsOk() && !askedNotifications) {
                askedNotifications = true
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4); return
            }
            notice.value = if (notificationsOk()) null
                else "Notiser är av: vakten varnar med rösten, men \"Halkvakt vaktar\" och bannern syns inte."
            GuardService.start(this)
        } else {
            GuardService.stop(this)
            AutostartManager.clearAutoStarted(this)   // #248: persisted, not a throwaway controller
            AutostartManager.noteHandStop(this)
        }
    }

    /** Provvarning i samma ljudkanal som riktiga varningar (Voice.ATTRS) — volymkontroll i bilen. */
    fun testVoice() {
        val text = "Fartkamera om 500 meter. Gränsen är 80."   // en riktig motorreplik (DECISIONS #444)
        testTts?.let { it.speak(text, TextToSpeech.QUEUE_FLUSH, null, "hv-test"); return }
        testTts = TextToSpeech(this) { st ->
            if (st == TextToSpeech.SUCCESS) {
                val problem = Voice.problem(testTts?.setLanguage(Locale("sv", "SE")) ?: TextToSpeech.LANG_NOT_SUPPORTED)
                GuardService.voiceProblem.value = problem
                testTts?.setAudioAttributes(Voice.ATTRS)
                testTts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "hv-test")
            } else {
                GuardService.voiceProblem.value = Voice.NO_ENGINE
                testTts?.shutdown(); testTts = null   // a failed engine is never reused; the next tap tries again
            }
        }
    }

    fun openAppSettings() = runCatching {
        startActivity(android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            android.net.Uri.fromParts("package", packageName, null)))
    }

    /** The phone's own page with Halkvakt's notifications. */
    fun openNotisInstallningar() = runCatching {
        startActivity(android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
            .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName))
    }

    /** Android has never asked about notifications (Android 13+), so its own dialog can still be shown. Android does not tell
     *  a no from a question never asked, so the app remembers that it asked, as it remembers a no about the location. */
    fun notiserKanFragas(): Boolean = Build.VERSION.SDK_INT >= 33 && !notificationsOk() &&
        !getSharedPreferences("behorighet", 0).getBoolean("notiser_fragad", false)

    /** Turns notifications on: Android's dialog where it may still be shown, otherwise the phone's settings. */
    fun slaPaNotiser() {
        if (notiserKanFragas()) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 14) else openNotisInstallningar()
    }

    /** One tap in the sheet Varningar inom din kommun: the kommun is shared and the toggle is on (Kommunvarning rule 1), and
     *  where notifications are off the next step turns them on. */
    fun godkannKommundata() {
        lifecycleScope.launch {
            kotlinx.coroutines.withContext(Dispatchers.IO) { runCatching { Platsdelning.svara(this@MainActivity, ja = true) } }
            platsdelningUppdatera()
            if (!notificationsOk()) slaPaNotiser()
        }
    }

    /** The car stands (the app is open): the kommun is worked out on the phone and sent if the driver has said yes. */
    fun platsdelningUppdatera() {
        val plats = lastLoc.value.takeIf { !fotostudioNara }
        lifecycleScope.launch(Dispatchers.IO) { runCatching { Platsdelning.uppdatera(this@MainActivity, plats) } }
    }

    /** Notiskanalen Efter resan bar bara betatestets fråga. Den står annars kvar under appens notisinställningar. Mätningens
     *  fil i telefonen (DECISIONS #741) tas bort med den. */
    private fun stadaBetatestet() {
        if (Build.VERSION.SDK_INT >= 26) getSystemService(android.app.NotificationManager::class.java).deleteNotificationChannel("efter_resan")
        java.io.File(noBackupFilesDir, "matningen.json").delete()
    }

    fun openVoiceSettings() = runCatching { startActivity(android.content.Intent("com.android.settings.TTS_SETTINGS")) }

    /* ---------- Introduktionen (kort #652) ----------
     * Introduktionens skärmar är redogörelsen före varje ruta (Plays krav), så rutorna begärs direkt härifrån, utan
     * dialogen `disclosure`. Platsen i förgrunden först, sedan bakgrundsplatsen i ett eget steg, direkt efter sidan som
     * förklarar den (som iPhone frågar om Alltid), och sist rörelse och Bluetooth. Trappan för vippan i Inställningar
     * (kod 1–4) har kvar sin ordning. */
    enum class Plats { INGEN, UNGEFARLIG, EXAKT }

    fun platsLage(): Plats = when {
        hasPermissions() -> Plats.EXAKT
        checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED -> Plats.UNGEFARLIG
        else -> Plats.INGEN
    }

    fun bakgrundOk(): Boolean = Build.VERSION.SDK_INT < 29 ||
        checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Vad valet heter på den här telefonens sida om platsen (Android 11+). På en svensk Android 14 "Tillåt alltid" (introprov 14/11). */
    fun alltidEtikett(): String =
        if (Build.VERSION.SDK_INT >= 30) packageManager.backgroundPermissionOptionLabel.toString() else "Tillåt alltid"

    /** Rörelseigenkänningen: det självstarten behöver utöver platsen. Bilens Bluetooth (Enheter i närheten) är en extra väg
     *  och inget krav sedan DECISIONS #1162: vakten startar på rörelsen ensam, och ett nej till Bluetooth stoppade självstarten helt
     *  (Bengt 18/12). Bluetooth-mottagaren tål redan att tillståndet saknas (AutostartManager, SecurityException). */
    fun sjalvstartBehorigheter(): Boolean =
        (Build.VERSION.SDK_INT < 29 || checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED) &&
        (!enheterKravs() || checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED)

    /** DECISIONS #1168: with the switch enheter_ej_krav off, Nearby devices is a requirement again, as before #1162. */
    private fun enheterKravs(): Boolean = Build.VERSION.SDK_INT >= 31 && !Brytare.pa(this, "enheter_ej_krav")

    /** What the self-start needs that the phone has not given, in the words of Android's own pages; empty when the guard can
     *  start by itself. The start page, Inställningar and the page Start all read this (Axel 4/12 19.04, DECISIONS #1051). */
    fun sjalvstartSaknas(): List<String> = buildList {
        if (platsLage() != Plats.EXAKT) add("Exakt plats")
        if (!bakgrundOk()) add("Plats: ${alltidEtikett()}")
        if (Build.VERSION.SDK_INT >= 29 && checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED)
            add("Fysisk aktivitet")
        if (enheterKravs() && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED)
            add("Enheter i närheten")   // #1168 switch off
    }

    /** #1162: the answers in Android's dialogs about movement and Bluetooth, as the counter's words (only what this Android asks). */
    fun sjalvstartSvar(): List<String> = buildList {
        if (Build.VERSION.SDK_INT >= 29) add(if (checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED) "aktivitet_ja" else "aktivitet_nej")
        if (Build.VERSION.SDK_INT >= 31) add(if (checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED) "enheter_ja" else "enheter_nej")
    }

    /** Android has asked about this permission in the app (onRequestPermissionsResult writes it). */
    private fun fragad(perm: String): Boolean = getSharedPreferences("behorighet", 0).getBoolean("fragad_$perm", false)

    /** Android still shows its own dialog or page for a missing permission: never asked, or asked once and refused (Android then
     *  asks one more time). After a second no it shows nothing, and the way goes through the phone's settings. With the switch
     *  vippan_fragar off (DECISIONS #1168) always the phone's settings, as before #1162. */
    private fun kanFragas(perm: String): Boolean = Brytare.pa(this, "vippan_fragar") &&
        checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED && (!fragad(perm) || shouldShowRequestPermissionRationale(perm))

    /** DECISIONS #1162: the permissions for movement and Bluetooth that are missing and that Android will still ask about. */
    private fun rorelseKanFragas(): List<String> = buildList {
        if (Build.VERSION.SDK_INT >= 29) add(Manifest.permission.ACTIVITY_RECOGNITION)
        if (Build.VERSION.SDK_INT >= 31) add(Manifest.permission.BLUETOOTH_CONNECT)
    }.filter { kanFragas(it) }
        // Only Bluetooth missing: the self-start already works, and the toggle is not grey. Nothing to ask for here.
        .takeIf { Manifest.permission.ACTIVITY_RECOGNITION in it || (enheterKravs() && it.isNotEmpty()) } ?: emptyList()

    /** What the button does next (Sjalvstartsvagen, DECISIONS #1184). */
    private fun sjalvstartNasta(): Sjalvstartsvagen.Steg = Sjalvstartsvagen.nasta(
        exakt = platsLage() == Plats.EXAKT, rorelse = sjalvstartBehorigheter(), rorelseFragas = rorelseKanFragas().isNotEmpty(),
        alltid = bakgrundOk(), alltidFragas = Build.VERSION.SDK_INT >= 29 && kanFragas(Manifest.permission.ACCESS_BACKGROUND_LOCATION))

    /** The button on the page Start, and the box För bästa upplevelse with its sheets (DECISIONS #1162, takes back the part of
     *  #1051 that always sent the driver to the phone's settings): Android's own dialog about movement, then its page about the
     *  location (#1184), where it still shows them, otherwise the phone's page for the app. Every yes goes on to the next step,
     *  and with everything given the self-start turns on. The wish is kept, so a driver who comes back from the phone's
     *  settings with everything given has nothing left to press (onResume). */
    fun sjalvstartAtgard() {
        if (!AutostartManager.isEnabled(this)) AutostartManager.onska(this)
        when (sjalvstartNasta()) {
            // The phone has given everything (a no to Bluetooth alone stopped the self-start before #1162): just turn it on.
            Sjalvstartsvagen.Steg.SLA_PA -> if (!AutostartManager.isEnabled(this)) { introSlaPaSjalvstart(); behorighetLage.value++ }
                else openAppSettings()   // already on: the box asks for the notifications, set on the phone's page
            Sjalvstartsvagen.Steg.FRAGA_RORELSE -> {
                sjalvstartFragadMs = android.os.SystemClock.elapsedRealtime()
                requestPermissions(rorelseKanFragas().toTypedArray(), 15)
            }
            Sjalvstartsvagen.Steg.FRAGA_ALLTID -> fragaAlltid(16)
            Sjalvstartsvagen.Steg.INSTALLNINGAR -> { sjalvstartUteblev.value = true; openAppSettings() }
        }
    }
    /** The button Låt vakten starta själv in the box behind a kommun notice (DECISIONS #1200): is it shown? */
    fun rutansSjalvstart(): Boolean =
        Sjalvstartsvagen.rutansKnapp(AutostartManager.isEnabled(this), sjalvstartSaknas().isNotEmpty(), AutostartManager.avslagenForHand(this))
    /** The button's press: the page Start, which shows whether it came on and otherwise what is left, and over it Android's own dialog
     *  or page where it still asks. Where it no longer asks the page alone, for the steps in the phone's settings stand there. */
    fun rutansSjalvstartTryck() {
        SjalvstartNotis.visaStart.value = true
        if (sjalvstartDirekt()) sjalvstartAtgard()
    }
    private var sjalvstartFragadMs = 0L
    /** The driver has been on the way from the button and come back without what the self-start needs. Before, nothing said that
     *  the press had not worked (found on an emulator 28/12 with 0.4.7): the page Start now says it, and what to press. */
    val sjalvstartUteblev = MutableStateFlow(false)
    fun sjalvstartInteAn(): String = Ord.sjalvstartInteAn(sjalvstartNasta(), alltidEtikett())
    /** The steps on the phone's pages, shown on the page Start where the button opens them (not sjalvstartDirekt). */
    fun sjalvstartSteg(): List<String> =
        Ord.sjalvstartSteg(sjalvstartSaknas(), alltidEtikett(), platsLage() == Plats.UNGEFARLIG, rorelseKanFragas().isNotEmpty())
    /** true when sjalvstartAtgard turns the self-start on or shows Android's dialog or page, rather than opening the phone's
     *  settings: the button then says Slå på självstart. */
    fun sjalvstartDirekt(): Boolean = when (sjalvstartNasta()) {
        Sjalvstartsvagen.Steg.SLA_PA -> !AutostartManager.isEnabled(this)
        Sjalvstartsvagen.Steg.INSTALLNINGAR -> false
        else -> true
    }

    fun notiserOk(): Boolean = notificationsOk()
    fun notiserFragas(): Boolean = Build.VERSION.SDK_INT >= 33

    private fun introSvarade(kod: Int) { introSvar.value = kod to introSvar.value.second + 1; behorighetLage.value++ }

    fun introBegarPlats() = requestPermissions(LOCATION.toTypedArray(), 10)

    fun introBegarSjalvstart() {
        val saknas = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= 29 && checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED)
            saknas.add(Manifest.permission.ACTIVITY_RECOGNITION)
        if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED)
            saknas.add(Manifest.permission.BLUETOOTH_CONNECT)
        if (saknas.isEmpty()) introSvarade(11) else requestPermissions(saknas.toTypedArray(), 11)
    }

    /** Android 11+ öppnar systemets sida där föraren väljer "Tillåt alltid" (så heter valet på svensk Android 14, introprov 14/11); svaret kommer när hen backar. */
    fun introBegarBakgrund() {
        if (bakgrundOk()) introSvarade(12) else requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 12)
    }

    fun introSlaPaSjalvstart() {
        if (AutostartManager.isEnabled(this)) return
        AutostartManager.setEnabled(this, true)
        autostartOn.value = true
        lifecycleScope.launch(Dispatchers.IO) { runCatching { Raknare.installning(this@MainActivity, "autostart:pa") } }   // #787
    }

    fun introBegarNotiser() {
        askedNotifications = true
        if (Build.VERSION.SDK_INT >= 33 && !notificationsOk()) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 13)
        else introSvarade(13)
    }

    /** Frågar om notiser när de saknas (Android 13 och senare), för påminnelsen före en planerad resa. */
    fun begarNotiser() {
        if (Build.VERSION.SDK_INT >= 33 && !notificationsOk()) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 14)
    }

    fun notificationsOk(): Boolean =
        (getSystemService(android.app.NotificationManager::class.java)).areNotificationsEnabled()

    private fun hasPermissions(): Boolean =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Notifications are optional for autostart's step 2 (a denial there must not block the climb). */
    private fun hasAllAutostart(): Boolean = hasPermissions() && sjalvstartBehorigheter()   // Bluetooth is not required (#1162)

    private companion object {
        /** Android 12+ ignores a FINE request without COARSE (targetSdk 31+). */
        val LOCATION = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
    }

    private fun requestStartPermissions() {
        val wanted = LOCATION.toMutableList()
        if (Build.VERSION.SDK_INT >= 33 && !notificationsOk()) { wanted.add(Manifest.permission.POST_NOTIFICATIONS); askedNotifications = true }
        requestPermissions(wanted.toTypedArray(), 1)
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(code: Int, perms: Array<String>, results: IntArray) {
        super.onRequestPermissionsResult(code, perms, results)
        val granted = results.isNotEmpty() && results.all { it == PackageManager.PERMISSION_GRANTED }
        // #772: ett nej i platsrutan räknas här; ett ja räknas i onResume, som följer efter rutan.
        if (Manifest.permission.ACCESS_FINE_LOCATION in perms && !hasPermissions())
            lifecycleScope.launch(Dispatchers.IO) { runCatching { Raknare.behorighet(this@MainActivity, nekad = true) } }
        if (Manifest.permission.POST_NOTIFICATIONS in perms) getSharedPreferences("behorighet", 0).edit().putBoolean("notiser_fragad", true).apply()
        // #1162: which of the self-start's permissions Android has asked about, so that kanFragas knows a second no.
        getSharedPreferences("behorighet", 0).edit().apply {
            perms.filter { it == Manifest.permission.ACTIVITY_RECOGNITION || it == Manifest.permission.BLUETOOTH_CONNECT ||
                it == Manifest.permission.ACCESS_BACKGROUND_LOCATION }
                .forEach { putBoolean("fragad_$it", true) }
        }.apply()
        if (Manifest.permission.ACCESS_FINE_LOCATION in perms) {
            getSharedPreferences("behorighet", 0).edit().putBoolean("plats_nekad", platsLage() == Plats.INGEN).apply()
            behorighetLage.value++
        }
        when (code) {
            1 -> if (hasPermissions()) onToggle()
                 else notice.value = if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED)
                     "Ungefärlig plats räcker inte — välj \"Exakt plats\" för Halkvakt under Plats i appens inställningar."
                     else "Platsen är av. Utan plats vet vakten inte vad som ligger framför dig."
            4 -> onToggle()   // starts with or without notifications; asked once per app session
            // Climb on only when this step was granted — re-asking after a denial looped (and reopened Settings forever).
            2 -> if (granted || hasAllAutostart()) onAutostartToggle()
                 else notice.value = "Autostart är av: den behöver platsen och fysisk aktivitet. Slå på dem i appens inställningar."
            3 -> if (granted) onAutostartToggle()
                 else notice.value = "Vakten kan inte starta själv: platsen står inte på ${alltidEtikett()}. Tryck Öppna inställningar, " +
                     "sedan Behörigheter och Plats, välj ${alltidEtikett()} och slå på vippan igen."
            10, 11, 12, 13 -> introSvarade(code)   // introduktionens rutor: skärmen läser läget och går vidare
            // #1162, #1184: the button's own dialog (15) and page (16). A yes goes on: to Android's page about the location, or
            // to a self-start that is on. A no that came back at once means Android showed nothing (refused twice before this
            // build counted), so the phone's page for the app opens instead.
            15, 16 -> {
                behorighetLage.value++
                val ja = if (code == 15) sjalvstartBehorigheter() else bakgrundOk()
                if (ja && sjalvstartSaknas().isEmpty()) introSlaPaSjalvstart()   // already on: nothing more to do
                else if (ja) sjalvstartAtgard()
                else {
                    sjalvstartUteblev.value = true
                    if (android.os.SystemClock.elapsedRealtime() - sjalvstartFragadMs < 400) openAppSettings()
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        Raknare.appenSyns(this)   // DECISIONS #1167: när appen senast syntes, stannar i telefonen
        Vilan.lage.value++   // #1169: raderna läser vilan igen efter inställningssidan
        autostartOn.value = AutostartManager.isEnabled(this)
        // DECISIONS #1184: back with everything given after a press on the button, also when Android closed the app meanwhile.
        if (Sjalvstartsvagen.slasPaVidAterkomst(AutostartManager.onskad(this), sjalvstartSaknas().isNotEmpty(), autostartOn.value)) introSlaPaSjalvstart()
        behorighetLage.value++   // föraren kan ha ändrat en behörighet i systemets inställningar
        laddaLaget()
        Uppdatering.kolla(this)   // Google Plays uppdateringsfråga (DECISIONS #998)
        // #772: behörigheten som den ser ut nu (en gång per enhet och värde), och räknarens kö går iväg — appen är öppen, bilen står.
        // #787: kohorten låses först (en ny telefon har inga spår än), sedan notiserna som de ser ut nu.
        val notisPa = notificationsOk(); val notisFragat = askedNotifications
        val sjalvstartPa = autostartOn.value && sjalvstartSaknas().isEmpty()
        lifecycleScope.launch(Dispatchers.IO) { runCatching {
            Prefs.raknareKohort(this@MainActivity)
            Raknare.behorighet(this@MainActivity); Raknare.notiser(this@MainActivity, notisPa, notisFragat)
            if (sjalvstartPa) Raknare.sjalvstartPa(this@MainActivity)   // #1162: once per phone, as Alltid
            Raknare.flush(this@MainActivity) } }
        platsdelningUppdatera()
        if (hasPermissions() && !fotostudioNara) {
            val fused = LocationServices.getFusedLocationProviderClient(this)
            fused.lastLocation.addOnSuccessListener { l ->
                if (l != null) { lastLoc.value = l.longitude to l.latitude; platsdelningUppdatera() }
                else fused.getCurrentLocation(com.google.android.gms.location.Priority.PRIORITY_BALANCED_POWER_ACCURACY,
                        com.google.android.gms.tasks.CancellationTokenSource().token)
                    .addOnSuccessListener { c -> c?.let { lastLoc.value = it.longitude to it.latitude; platsdelningUppdatera() } }
            }
        }
    }

    override fun onDestroy() {
        AlertBus.onEvent = null
        testTts?.shutdown()
        super.onDestroy()
    }
}
