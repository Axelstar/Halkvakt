// Appens anonyma dagsräknare (DECISIONS #772; Axel och Bengt 1/11; sex områden DECISIONS #787, 3/11). Spegel av iOS Raknare.swift.
//
// VAD SOM LÄMNAR TELEFONEN, och inget annat: ett ord per händelse — {h, v, app, ver, k} — till app-raknare, som räknar upp EN
// rad per dygn, app, version, kohort, händelse och värde. Ingen position, ingen sträcka, inget enhets-id, ingen tid. Det som
// finns på servern är "i dag valde 14 Android-ägare Tillåt hela tiden", aldrig vem. Alltid på (variant A); står i
// integritet.html och i appens Integritet. ver = versionName; k = ny | befintlig (hade telefonen appen när räknandet började).
// Sex områden, som iOS (värdelistan bor i supabase/functions/app-raknare/index.ts; Android har introduktionen sedan kort #652 men inget intent):
//   1 vägen in       behorighet (alltid | nar | nekad), notiser (pa | nekad), forsta_starten, forsta_varningen,
//                    intro_steg introversion:steg och intro_val introversion:val (DECISIONS #1081); sedan DECISIONS #1162 också
//                    intro_steg hoppad | tillbaka | aktivitet_ja|nej | enheter_ja|nej, och sjalvstart_pa (självstarten på, en gång)
//   2 aktiva förare  aktiv_dag: en gång per dygn som vakten gick (0 | 1-7 | 8-30 | over30 dagar sedan räknandet började);
//                    aktiv_period (vecka | manad): en gång per kalendervecka och -månad som vakten gick (DECISIONS #1138)
//   3 vaktpasset     vakt_startad (hand | sjalv) och resa_slut start:längd:slut — sjalv|knapp, fyra längdhinkar (okand när
//                    processen dog mitt i), parkerad (kvarten) | sjalv (autostarten stängde) | hand | avbruten. Aldrig sträcka.
//   4 varningarna    varning fara:avstånd i hinkar, varning_ersatt, banner (visad | tyst)
//   5 inställningar  installning fara:pa|av, forvarning:400|800|1200, autostart:pa|av, kommunvarning:pa|av
//   6 fel            plats_borta, gammal_data, hamtning_fel — en gång per vaktpass och sort
//   7 kommunnotisen  kommunnotis visad:<slag> | oppnad:<slag> | hallen | vakt_efter:<slag> (DECISIONS #1141). Aldrig vilken kommun.
//   8 självstartens notis  sjalvstart_notis visad | tryckt | pa_efter (DECISIONS #1185): notisen efter en uppdatering visades,
//                    föraren tryckte på den, och självstarten slogs på efter trycket. En gång per telefon och notis.
//   9 självstartens vecka  sjalvstart_vecka ny|tidigare_startad|signal|ingen (DECISIONS #1193): vad de sju första dygnen med
//                    självstarten på gav. En gång per telefon. Reglerna bor i Sjalvstartsveckan.
//  10 avbrottets skäl  avbrott <skäl>:<borta> (DECISIONS #1201, #1211): Androids eget skäl till att ett pass aldrig fick sitt slut, och
//                    hur länge vakten var borta i fyra hinkar. Ett ord per resa_slut ...:avbruten. Reglerna och orden bor i Avbrottsskal.
//  11 avbrotten per telefon  avbrott_dygn 1|2-4|5-9|over9 (DECISIONS #1210): hur många avbrutna pass telefonen hittade under ett
//                    dygn som är slut. Ett ord per telefon och dygn, och bara om det fanns något. Antalet förs utanför kön: kön rymmer
//                    50 ord och kastar de äldsta, så en telefon vars vakt startas om gång på gång tappar ord.
// Område 1 en gång per enhet och värde, resten när det händer.
// Skickas när appen öppnas (MainActivity) och när bilen står stilla (GuardService, efter 30 s stilla) — aldrig under
// körning, inga timers (skill §3). Nätet borta ⇒ kön står kvar till nästa tillfälle. En gång per telefon också ur bakgrunden,
// när självstartens första vecka är slut och vakten inte går (Sjalvstartsveckan, DECISIONS #1193): en tyst telefon gör inget av det andra.
package se.halkvakt.app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

object Raknare {
    const val ADRESS = "https://xmpfztykhyvhmrzsnjrc.supabase.co/functions/v1/app-raknare"
    private const val MAX_KO = 50
    private val lås = Mutex()   // en sändning i taget: två samtidiga hade skickat samma rad två gånger

    /** Platsbehörigheten som appen ser den just nu. nekad = föraren sa nej i rutan som bad om platsen. */
    suspend fun behorighet(ctx: Context, nekad: Boolean = false) {
        val fin = ctx.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val bak = Build.VERSION.SDK_INT < 29 || ctx.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
        val v = when { fin && bak -> "alltid"; fin -> "nar"; nekad -> "nekad"; else -> return }
        raknaEnGang(ctx, "behorighet", v)
    }

    /** Varje start räknas; sjalv = autostarten, hand = knappen. Ett pass som aldrig fick sitt slut (processen dog) räknas först,
     *  som avbrutet (#787); sedan dygnets aktiva dag och den första starten. */
    suspend fun vaktStartad(ctx: Context, sjalv: Boolean, vag: String? = null) {
        val pass = "${if (sjalv) "sjalv" else "knapp"}|${System.currentTimeMillis()}"
        egnaPass.add(pass)   // before it is stored: a second start right after must find it
        avbrutet(ctx, Prefs.raknareBytPass(ctx, pass))
        if (BuildConfig.DEBUG) return
        if (vag != null) lagg(ctx, "start_vag", vag)   // DECISIONS #1165: inte vid en ren handstart
        startEfterNej(ctx)
        if (sjalv) vilaPerDygn(ctx, SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("Europe/Stockholm") }
            .format(System.currentTimeMillis()))   // DECISIONS #1167
        felIPasset.clear()
        lagg(ctx, "vakt_startad", if (sjalv) "sjalv" else "hand")
        Prefs.raknareTaNotis(ctx)?.let { vaktEfter(it, System.currentTimeMillis()) }?.let { lagg(ctx, "kommunnotis", "vakt_efter:$it") }   // #1141
        raknaEnGang(ctx, "forsta_starten")
        val dag = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("Europe/Stockholm") }.format(System.currentTimeMillis())
        if (Prefs.raknareAktivDag(ctx, dag)) lagg(ctx, "aktiv_dag", dagarHink(System.currentTimeMillis() - Prefs.raknareKohort(ctx).first))
        // #1138: en gång per kalendervecka och -månad, så att summan på servern är antalet olika telefoner. Bara ordet lämnar telefonen.
        val (vecka, manad) = perioder(System.currentTimeMillis())
        if (Prefs.raknareAktivPeriod(ctx, "vecka", vecka)) lagg(ctx, "aktiv_period", "vecka")
        if (Prefs.raknareAktivPeriod(ctx, "manad", manad)) lagg(ctx, "aktiv_period", "manad")
    }

    /** The passes this process has begun. An unfinished pass that is one of them did not end with a death (DECISIONS #1201). */
    private val egnaPass = java.util.Collections.synchronizedSet(mutableSetOf<String>())

    /** The pass before this one, if it never got its end: one resa_slut and one word for why and how long the guard was gone (DECISIONS
     *  #1201, #1211). A debug build counts nothing but writes the word in the log, which is how the emulator test reads it
     *  (scripts/introprov.sh, part avbrott). */
    private suspend fun avbrutet(ctx: Context, pass: String?) {
        if (pass == null) { if (BuildConfig.DEBUG) Log.i("Avbrott", "inget"); return }
        val (skal, borta) = if (pass in egnaPass) Avbrottsskal.DUBBELSTART to Avbrottsskal.OKAND
            else Avbrottsskal.las(ctx, pass.substringAfter('|').toLongOrNull() ?: Long.MAX_VALUE)
        if (BuildConfig.DEBUG) Log.i("Avbrott", "$skal:$borta")
        lagg(ctx, "resa_slut", "${pass.substringBefore('|')}:okand:avbruten")
        lagg(ctx, "avbrott", "$skal:$borta")
        Prefs.raknareAvbrottTill(ctx, svensktDygn(System.currentTimeMillis()))
    }

    // THE INTERRUPTED PASSES OF ONE PHONE IN A DAY (DECISIONS #1210). The sum of avbrott cannot tell one phone with twenty from twenty
    // phones with one. The phone keeps one row per day, "day|count", and the count becomes a word once the day is over and the queue is
    // sent. The word therefore stands on the day it arrives, not on the day it is about.
    /** The Swedish day, as the server counts it (sql/077). */
    fun svensktDygn(ms: Long): String =
        java.time.Instant.ofEpochMilli(ms).atZone(java.time.ZoneId.of("Europe/Stockholm")).toLocalDate().toString()

    /** One more interrupted pass on [dygn]. */
    fun avbrottTill(rader: List<String>, dygn: String): List<String> {
        val (samma, andra) = rader.partition { it.substringBefore('|') == dygn }
        return andra + "$dygn|${(samma.firstOrNull()?.substringAfter('|')?.toIntOrNull() ?: 0) + 1}"
    }

    /** The rows that stay, which is [dygn]'s own, and the words for the days that are over. */
    fun avbrottKlara(rader: List<String>, dygn: String): Pair<List<String>, List<String>> {
        val (samma, andra) = rader.partition { it.substringBefore('|') == dygn }
        return samma to andra.mapNotNull { it.substringAfter('|').toIntOrNull() }.map { avbrottHink(it) }
    }

    fun avbrottHink(n: Int): String = when { n <= 1 -> "1"; n <= 4 -> "2-4"; n <= 9 -> "5-9"; else -> "over9" }

    /** A debug build counts nothing but writes the word in the log, as avbrutet does. */
    private suspend fun avbrottsdygnen(ctx: Context) {
        for (ord in Prefs.raknareAvbrottKlara(ctx, svensktDygn(System.currentTimeMillis()))) {
            if (BuildConfig.DEBUG) Log.i("Avbrottsdygn", ord)
            lagg(ctx, "avbrott_dygn", ord)
        }
    }

    /** Passet slutade (#787): orsak = parkerad | sjalv | hand. Bara längden i hinkar. */
    suspend fun vaktStoppad(ctx: Context, orsak: String) {
        val pass = Prefs.raknareBytPass(ctx, null) ?: return
        val t0 = pass.substringAfter('|').toLongOrNull() ?: return
        lagg(ctx, "resa_slut", "${pass.substringBefore('|')}:${langdHink(System.currentTimeMillis() - t0)}:$orsak")
    }

    /** Rösten talade (#787): faran och avståndet i hinkar, och faran vars kort byttes ut om ett kort syntes. */
    suspend fun varning(ctx: Context, kind: String, avstandM: Int, ersatte: String?) {
        lagg(ctx, "varning", varningsord(kind, avstandM))
        if (ersatte != null) lagg(ctx, "varning_ersatt", ersatte)
    }

    suspend fun banner(ctx: Context, visad: Boolean) = lagg(ctx, "banner", if (visad) "visad" else "tyst")

    /** Notistillståndet när appen öppnas (#787). Ett nej räknas bara efter att appen frågat. */
    suspend fun notiser(ctx: Context, pa: Boolean, fragat: Boolean) {
        if (pa) raknaEnGang(ctx, "notiser", "pa") else if (fragat) raknaEnGang(ctx, "notiser", "nekad")
    }

    /** En kommunnotis visades på telefonen (DECISIONS #1141). slag kommer från servern; utan det räknas inget. */
    suspend fun notisVisad(ctx: Context, slag: String?) { if (slag != null) lagg(ctx, "kommunnotis", "visad:$slag") }
    /** Notisen kom medan vakten gick och hålls tills den stannar (#1116, #1141). */
    suspend fun notisHallen(ctx: Context) = lagg(ctx, "kommunnotis", "hallen")
    /** Rutan öppnades ur en kommunnotis, en gång per notis. Tiden sparas i telefonen för vakt_efter. */
    suspend fun notisOppnad(ctx: Context, id: String, slag: String) {
        if (BuildConfig.DEBUG) return
        if (Prefs.raknareNotisOppnad(ctx, id, "$slag|${System.currentTimeMillis()}")) lagg(ctx, "kommunnotis", "oppnad:$slag")
    }
    /** Slaget i "slag|tid" om notisen öppnades för högst två timmar sedan. */
    fun vaktEfter(rad: String, nu: Long): String? {
        val t = rad.substringAfter('|').toLongOrNull() ?: return null
        return rad.substringBefore('|').takeIf { it.isNotEmpty() && nu - t in 0..7_200_000L }
    }

    /** Föraren ändrade en inställning (#787): fara:pa|av, forvarning:400|800|1200, autostart:pa|av, kommunvarning:pa|av (#1141). */
    suspend fun installning(ctx: Context, v: String) = lagg(ctx, "installning", v)

    /** Något gick fel under passet (#787): plats_borta | gammal_data | hamtning_fel. En gång per pass och sort. */
    private val felIPasset = java.util.Collections.synchronizedSet(mutableSetOf<String>())
    suspend fun fel(ctx: Context, v: String) { if (felIPasset.add(v)) lagg(ctx, "fel", v) }
    /** Android nekade att starta vakten i bakgrunden, eller platsen saknades (DECISIONS #999). Inget pass börjar, så ordet
     *  räknas en gång per försök; självstarten försöker högst var femte minut. */
    suspend fun startNekad(ctx: Context) = lagg(ctx, "fel", "start_nekad")
    /** Vägarna som kan nekas (DECISIONS #1165). omstart och notis har inget start_nej. */
    val NEJ_VAGAR = setOf("overgang", "avlasning", "bluetooth", "ring")
    private const val NEJ_FONSTER = 30 * 60_000L

    /** efter_nej (DECISIONS #1165): tiden från det första nejet i en följd till starten, i fyra hinkar. */
    fun efterNejHink(ms: Long): String = when {
        ms < 60_000L -> "under1"
        ms < 5 * 60_000L -> "1-5"
        ms < NEJ_FONSTER -> "5-30"
        else -> "ingen"
    }

    /** Ett nekat försök: väg och skäl (sparr | plats | annat). Det första nejet i en följd sparar sitt klockslag i telefonen;
     *  klockslaget skickas aldrig, bara hinken i efter_nej. */
    suspend fun startNej(ctx: Context, vag: String, skal: String) {
        lagg(ctx, "start_nej", "${vag}_$skal")
        val p = ctx.getSharedPreferences(NEJ_PREFS, 0)
        val nu = System.currentTimeMillis()
        nejForAldrat(ctx, nu)
        if (p.getLong(NEJ_TID, 0L) == 0L) p.edit().putLong(NEJ_TID, nu).apply()
    }

    /** Ett sparat nej äldre än 30 minuter räknas som ingen start och glöms. */
    private suspend fun nejForAldrat(ctx: Context, nu: Long) {
        val p = ctx.getSharedPreferences(NEJ_PREFS, 0)
        val t = p.getLong(NEJ_TID, 0L)
        if (t != 0L && nu - t >= NEJ_FONSTER) { p.edit().remove(NEJ_TID).apply(); lagg(ctx, "efter_nej", "ingen") }
    }

    private suspend fun startEfterNej(ctx: Context) {
        val p = ctx.getSharedPreferences(NEJ_PREFS, 0)
        val t = p.getLong(NEJ_TID, 0L)
        if (t == 0L) return
        p.edit().remove(NEJ_TID).apply()
        lagg(ctx, "efter_nej", efterNejHink(System.currentTimeMillis() - t))
    }
    private const val NEJ_PREFS = "raknare_nej"

    // VILAN (DECISIONS #1167, Bengts förslag 19/12): Android söver en app som inte syns på några månader, och Samsung lägger den
    // i djup sömn efter omkring 16 dygn. En gång per dygn, vid dygnets första självstart: tillverkaren i två klasser och dygnen sedan
    // appen syntes i fyra hinkar (oppnad_sedan), och Androids vila av | pa | saknas (vila). Klockslaget stannar i telefonen.
    private const val VILA_PREFS = "raknare_vila"

    fun appenSyns(ctx: Context) {
        ctx.getSharedPreferences(VILA_PREFS, 0).edit().putLong("senast_visad", System.currentTimeMillis()).apply()
    }

    /** Gränserna är Samsungs 3 och 16 dygn och Androids 90. */
    fun oppnadHink(dygn: Long): String = when {
        dygn <= 3 -> "0-3"
        dygn <= 16 -> "4-16"
        dygn <= 90 -> "17-90"
        else -> "over90"
    }

    /** PackageManagerCompat.getUnusedAppRestrictionsStatus: avslagen, på (tre sorter) eller inte att läsa. */
    fun vilaOrd(status: Int): String = when (status) {
        androidx.core.content.UnusedAppRestrictionsConstants.DISABLED -> "av"
        androidx.core.content.UnusedAppRestrictionsConstants.API_30_BACKPORT,
        androidx.core.content.UnusedAppRestrictionsConstants.API_30,
        androidx.core.content.UnusedAppRestrictionsConstants.API_31 -> "pa"
        else -> "saknas"
    }

    private suspend fun vilaPerDygn(ctx: Context, dag: String) {
        val p = ctx.getSharedPreferences(VILA_PREFS, 0)
        if (p.getString("dag", null) == dag) return
        p.edit().putString("dag", dag).apply()
        val sedan = p.getLong("senast_visad", 0L).takeIf { it > 0L }
            ?: runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).lastUpdateTime }.getOrDefault(System.currentTimeMillis())
        val tillverkare = if (android.os.Build.MANUFACTURER.equals("samsung", ignoreCase = true)) "samsung" else "annan"
        lagg(ctx, "oppnad_sedan", "${tillverkare}_${oppnadHink((System.currentTimeMillis() - sedan) / 86_400_000L)}")
        val status = Vilan.status(ctx)
        lagg(ctx, "vila", status?.let { vilaOrd(it) } ?: "saknas")
    }
    /** Startringen (DECISIONS #1166): lagd | kom | fel. */
    suspend fun ring(ctx: Context, v: String) = lagg(ctx, "ring", v)
    private const val NEJ_TID = "forsta"

    /** Kalenderveckan (ISO, måndag först) och månaden i svensk tid, som nycklar i telefonen: ("2026-W51", "2026-12"). */
    fun perioder(ms: Long): Pair<String, String> {
        val z = java.time.Instant.ofEpochMilli(ms).atZone(java.time.ZoneId.of("Europe/Stockholm"))
        val v = String.format(Locale.ROOT, "%04d-W%02d", z.get(java.time.temporal.IsoFields.WEEK_BASED_YEAR), z.get(java.time.temporal.IsoFields.WEEK_OF_WEEK_BASED_YEAR))
        return v to String.format(Locale.ROOT, "%04d-%02d", z.year, z.monthValue)
    }
    fun dagarHink(ms: Long): String { val d = ms / 86_400_000L; return when { d <= 0 -> "0"; d <= 7 -> "1-7"; d <= 30 -> "8-30"; else -> "over30" } }
    fun langdHink(ms: Long): String = when { ms < 180_000 -> "under3"; ms < 900_000 -> "3-15"; ms < 2_700_000 -> "15-45"; else -> "over45" }
    /** The word for a spoken warning. The wildlife voice (#1190) speaks of the road the car is already on: its metres are what is
     *  left of the stretch, not the distance to a hazard, so it has a word of its own. */
    fun varningsord(kind: String, avstandM: Int): String =
        if (kind == "viltstracka") "viltstracka:pa_strackan" else "$kind:${avstandHink(avstandM)}"
    fun avstandHink(m: Int): String = when { m < 400 -> "under400"; m < 800 -> "400-800"; m < 1200 -> "800-1200"; m < 3000 -> "1200-3000"; else -> "over3000" }

    suspend fun forstaVarningen(ctx: Context) = raknaEnGang(ctx, "forsta_varningen")
    /** Introduktionens version (DECISIONS #1081). Höjs när introduktionen byggs om, så att sidan App i adminpanelen kan jämföra
     *  hur många som tar sig igenom och vad de väljer i två versioner. */
    const val INTROVERSION = "2"   // 2: introduktionen fortsätter där föraren slutade (DECISIONS #1162)

    /** Ett steg i introduktionen visades: valkommen | platsen | fragan | notiser | klar. En gång per enhet och steg. Sedan
     *  DECISIONS #1162 också: hoppad (överhoppad för att platsen redan fanns), tillbaka (tillbaka från telefonens inställningar)
     *  och svaren i Androids rutor om rörelse och Bluetooth: aktivitet_ja | aktivitet_nej | enheter_ja | enheter_nej. */
    suspend fun introSteg(ctx: Context, steg: String) = raknaEnGang(ctx, "intro_steg", "$INTROVERSION:$steg")

    /** Introduktionen genomgången eller överhoppad (kort #652), en gång per installation, som iOS. Den första gången också valen
     *  just då (#1081): plats = alltid | nar | ungefar | ingen, kommun = ja | nej | ingen (inte tillfrågad). */
    suspend fun onboardingKlar(ctx: Context, plats: String, notiserPa: Boolean, kommun: String) {
        if (BuildConfig.DEBUG || !Prefs.raknareMarkera(ctx, "onboarding_klar")) return
        lagg(ctx, "onboarding_klar", "")
        lagg(ctx, "intro_val", "$INTROVERSION:plats_$plats")
        lagg(ctx, "intro_val", "$INTROVERSION:notiser_${if (notiserPa) "pa" else "av"}")
        lagg(ctx, "intro_val", "$INTROVERSION:kommun_$kommun")
    }

    /** Notisen om självstarten efter en uppdatering (DECISIONS #1185): visad | tryckt | pa_efter. Reglerna bor i SjalvstartNotis. */
    suspend fun sjalvstartNotis(ctx: Context, v: String) = lagg(ctx, "sjalvstart_notis", v)

    /** Vad självstartens första vecka gav (DECISIONS #1193). Reglerna, och att det är en gång per telefon, bor i Sjalvstartsveckan. */
    suspend fun sjalvstartsvecka(ctx: Context, v: String) = lagg(ctx, "sjalvstart_vecka", v)

    /** Självstarten är på och telefonen har gett det den behöver (DECISIONS #1162): en gång per telefon, som Alltid i behorighet.
     *  Ersätter inte installning autostart:pa, som räknas varje gång vippan slås på. */
    suspend fun sjalvstartPa(ctx: Context) = raknaEnGang(ctx, "sjalvstart_pa")

    private suspend fun raknaEnGang(ctx: Context, h: String, v: String = "") {
        if (BuildConfig.DEBUG) return   // ett debugbygge får inte "minnas" ett ord det aldrig skickade
        val nyckel = if (v.isEmpty()) h else "$h:$v"
        if (!Prefs.raknareMarkera(ctx, nyckel)) return
        lagg(ctx, h, v)
    }

    /** Utvecklarbyggen räknas inte: android.yml:s emulator (fotostudion, Skåneuppspelningen) kör debug-APK:n med platsen beviljad
     *  och vakten startad, och gav tre rader innan någon telefon hade 0.3.15 (1/11). Butiksbygget är release. */
    private suspend fun lagg(ctx: Context, h: String, v: String) {
        if (BuildConfig.DEBUG) return
        if (h in Brytare.raknareAv(ctx)) return   // DECISIONS #1168: the word is switched off
        Prefs.raknareKohort(ctx)   // #787: kohorten låses vid första händelsen, innan passet hinner skriva en resa
        Prefs.raknareLagg(ctx, "$h $v", MAX_KO)
    }

    /** Skickar kön, en händelse per anrop, och stannar vid första felet. Antalet som gick iväg. */
    suspend fun flush(ctx: Context): Int = lås.withLock {
        nejForAldrat(ctx, System.currentTimeMillis())   // DECISIONS #1165: ett gammalt nej blir "ingen" innan kön går
        avbrottsdygnen(ctx)   // DECISIONS #1210: sist i kön, så att en full kö inte kastar ordet
        val ko = Prefs.raknareKo(ctx).first()
        val k = if (Prefs.raknareKohort(ctx).second) "befintlig" else "ny"
        var sent = 0
        for (rad in ko) {
            val (h, v) = rad.split(" ", limit = 2).let { it[0] to it.getOrElse(1) { "" } }
            if (!posta(h, v, k)) break
            sent++
        }
        if (sent > 0) Prefs.raknareTaBort(ctx, sent)
        sent
    }

    /** true = 204, eller 400 (servern känner inte ordet: kasta, kön får inte fastna bakom det). */
    private fun posta(h: String, v: String, k: String): Boolean = runCatching {
        val conn = URL(ADRESS).openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 10_000; conn.readTimeout = 10_000
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json")
        conn.outputStream.use { it.write("""{"h":"$h","v":"$v","app":"android","ver":"${BuildConfig.VERSION_NAME}","k":"$k"}""".toByteArray()) }
        val code = conn.responseCode
        conn.disconnect()
        code == 204 || code == 400
    }.getOrDefault(false)
}
