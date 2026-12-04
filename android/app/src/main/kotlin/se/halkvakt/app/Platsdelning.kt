// Platsdelningen (DECISIONS #917, #918, #1019). Mirror of iOS Platsdelning.swift and of the server: supabase/functions/app-enhet.
//
// WHAT LEAVES THE PHONE, and only after the driver's yes: {id, app, kommun, erbj, kommuner, varn, token} to app-enhet. id is random and
// made here in the app, kommun is the code of the kommun the phone was last in, worked out on the phone with Kommunkarta, kommuner
// is the codes of the kommuner the phone has stood in during the last 12 months (365 days, DECISIONS #1044), at most ten, and varn is the toggle Varningar inom
// kommunen: false = the kommun is shared but the server sends no kommun warning (Kommunvarning.kt rule 5; the field is the
// server's since DECISIONS #1032). Only codes: no day, no time and no order. Never coordinates, never a trip.
// token is the notification address Google gives the app on this phone (Firebase Cloud Messaging, Kommunnotis.kt), and it follows
// only when the driver has also allowed notifications. Without it the server cannot send a notification here.
// The server keeps one row per id and one per kommun in the list; Radera min data, or turning Dela min kommun off, removes them.
//
// THE GATE. Only where BuildConfig.PLATSDELNING_TILLATEN is true does the app ask. Since 4/12 (Axel 19.30, DECISIONS #1053) it is
// true in a release build unless the build is made with -Phalkvakt.platsdelning=false (app/build.gradle.kts): the Play build asks.
// A debug build asks and shows everything but sends nothing, as iPhone's debug build and as the counter (skill §5): the
// emulator in CI runs the debug build with location granted.
// Sent when the car stands still: the app is opened, the guard stops or the driver answers. Never while the guard runs, no timers.
package se.halkvakt.app

import android.content.Context
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

object Platsdelning {
    const val ADRESS = "https://xmpfztykhyvhmrzsnjrc.supabase.co/functions/v1/app-enhet"
    const val DAGAR = 365L   // 12 months (Axel 4/12, DECISIONS #1044): the list follows the driver from one winter to the next
    const val MAX_KOMMUNER = 10
    private const val DYGN_MS = 86_400_000L

    val tillaten: Boolean get() = BuildConfig.PLATSDELNING_TILLATEN
    private val skickar: Boolean get() = tillaten && !BuildConfig.DEBUG
    val lofte: String get() = Ord.lofte(tillaten)

    /** A kommun the phone has stood in, and when it last did. The list is shown under Din data. */
    data class Besok(val k: String, val n: String, val sedd: Long)

    /** svar: null = the driver has not been asked. reglage = the toggle Varningar inom kommunen (C in Kommunvarning.kt). */
    data class Lage(val svar: Boolean? = null, val id: String? = null, val kommun: String? = null, val kommunNamn: String? = null,
                    val kommuner: List<Besok> = emptyList(), val skickad: Long = 0L, val andrad: Boolean = false,
                    val reglage: Boolean = false, val fel: Boolean = false, val token: String? = null) {
        val delar: Boolean get() = svar == true
    }

    /** Where the build does not ask, nothing stored by an earlier test build shows or counts. */
    fun lage(ctx: Context): Flow<Lage> = Prefs.plats(ctx).map { if (tillaten) it else Lage() }

    /* ---------- Pure rules (PlatsdelningTest) ---------- */

    /** Yes sets both the sharing and the toggle (Kommunvarning rule 1). No keeps the id until the server's row is removed. */
    fun svara(l: Lage, ja: Boolean, nyttId: String): Lage =
        if (ja) l.copy(svar = true, id = l.id ?: nyttId, reglage = true, andrad = true)
        else l.copy(svar = false, reglage = false)

    /** Puts the kommun first in the list with the time now, drops those older than 365 days and keeps the ten latest. */
    fun notera(l: Lage, kod: String, namn: String, nu: Long): Lage {
        val lista = (listOf(Besok(kod, namn, nu)) + l.kommuner.filter { it.k != kod && nu - it.sedd < DAGAR * DYGN_MS }).take(MAX_KOMMUNER)
        val nya = lista.map { it.k }.toSet() != l.kommuner.map { it.k }.toSet() || kod != l.kommun
        return l.copy(kommun = kod, kommunNamn = namn, kommuner = lista, andrad = l.andrad || nya)
    }

    /** New, changed or older than a day: the server drops a row that has been silent for its window (sql/153, 12 months since DECISIONS #1044). */
    fun skaSkickas(l: Lage, nu: Long): Boolean = l.delar && l.id != null && l.kommun != null && (l.andrad || nu - l.skickad > DYGN_MS)

    /** The only thing the app sends. The server rejects any other field (app-enhet/regler.ts). */
    fun kropp(l: Lage): String =
        """{"id":"${l.id}","app":"android","kommun":"${l.kommun}","erbj":false,"kommuner":[${l.kommuner.joinToString(",") { "\"${it.k}\"" }}],"varn":${l.reglage}""" +
            (l.token?.let { ""","token":"$it"}""" } ?: "}")

    /** A new address from Google is sent with the row; the same one again changes nothing. Only after the driver's yes. */
    fun nyAdress(l: Lage, token: String?): Lage = if (!l.delar || token == null || token == l.token) l else l.copy(token = token, andrad = true)

    /* ---------- State and sending ---------- */

    private val lås = Mutex()

    suspend fun svara(ctx: Context, ja: Boolean) {
        if (!tillaten) return
        Prefs.platsAndra(ctx) { svara(it, ja, UUID.randomUUID().toString()) }
    }

    /** The toggle: the row is sent again, so that the server knows (varn). */
    suspend fun setReglage(ctx: Context, pa: Boolean) { Prefs.platsAndra(ctx) { if (it.delar) it.copy(reglage = pa, andrad = true) else it } }

    /** Works out the kommun from the last known position and sends the row when it is new, changed or older than a day.
     *  A no from a driver who has a row removes it, and tries again until it is gone. Blocks: call off the main thread. */
    suspend fun uppdatera(ctx: Context, plats: Pair<Double, Double>?) {
        if (!tillaten || GuardService.running) return
        lås.withLock {
            var l = Prefs.plats(ctx).first()
            if (l.svar == false && l.id != null) { raderaRaden(ctx, l); return }
            if (!l.delar) return
            val nu = System.currentTimeMillis()
            plats?.let { (lon, lat) -> Sverigedata.kommuner(ctx).kommun(lon, lat) }?.let { k -> l = Prefs.platsAndra(ctx) { notera(it, k.k, k.n, nu) } }
            if (!skickar) return
            // The address from Google, asked for only when the driver has allowed notifications (as iPhone asks Apple).
            if (ctx.getSystemService(android.app.NotificationManager::class.java).areNotificationsEnabled())
                Kommunnotis.adress(ctx)?.let { t -> l = Prefs.platsAndra(ctx) { nyAdress(it, t) } }
            if (!skaSkickas(l, nu)) return
            val ok = anropa("POST", kropp(l)) == 204
            Prefs.platsAndra(ctx) { if (ok) it.copy(skickad = nu, andrad = it.andrad && kropp(it) != kropp(l), fel = false) else it.copy(fel = true) }
        }
    }

    /** Radera min data, and Dela min kommun turned off: the row is removed on the server and everything about it in the phone.
     *  The answer becomes no, so nothing is sent again. False when the server could not be reached; then the row is removed
     *  at the next opportunity (uppdatera), and nothing more is sent meanwhile. */
    suspend fun radera(ctx: Context): Boolean = lås.withLock {
        raderaRaden(ctx, Prefs.platsAndra(ctx) { svara(it, ja = false, nyttId = "") })
    }

    /** Google has given the app a new address (Kommunnotistjanst). It is sent at the next opportunity. */
    suspend fun nyAdress(ctx: Context, token: String) { if (skickar) Prefs.platsAndra(ctx) { nyAdress(it, token) } }

    private suspend fun raderaRaden(ctx: Context, l: Lage): Boolean {
        if (skickar && l.id != null && anropa("DELETE", """{"id":"${l.id}"}""") != 204) return false
        if (skickar) Kommunnotis.taBortAdress(ctx)
        Prefs.platsAndra(ctx) { Lage(svar = false) }
        return true
    }

    private fun anropa(metod: String, kropp: String): Int = runCatching {
        val conn = URL(ADRESS).openConnection() as HttpURLConnection
        conn.requestMethod = metod
        conn.connectTimeout = 10_000; conn.readTimeout = 10_000
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json")
        conn.outputStream.use { it.write(kropp.toByteArray()) }
        val code = conn.responseCode
        conn.disconnect()
        code
    }.getOrDefault(0)
}
