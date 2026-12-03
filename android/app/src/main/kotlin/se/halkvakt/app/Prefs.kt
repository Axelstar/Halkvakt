// En ägare för varaktigt tillstånd (skill: kotlin-concurrency-and-flow):
// DataStore är sanningen, UI och tjänst KONSUMERAR Flows — ingen dubbellagring.
package se.halkvakt.app

import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import se.halkvakt.engine.HazardKind

private val Context.dataStore by preferencesDataStore("halkvakt")

object Prefs {
    private val KEY_HISTORY = stringPreferencesKey("alert_history")
    private val KEY_FACIT = stringPreferencesKey("facit")
    private val KEY_FACIT_ON = booleanPreferencesKey("facit_on")
    private val KEY_FACIT_STATUS = stringPreferencesKey("facit_status")
    private val KEY_FACIT_STATUS_AT = longPreferencesKey("facit_status_at")
    private val KEY_WARN_DIST = floatPreferencesKey("warn_distance_m")
    private val KEY_TRIP_START = longPreferencesKey("trip_start")
    private val KEY_TRIP_END = longPreferencesKey("trip_end")      // Redo efter tur (DECISIONS #444)
    private val KEY_TRIP_KM = floatPreferencesKey("trip_km")
    private val KEY_MISSAR = stringPreferencesKey("missar")
    private val KEY_FAV_ERBJUD = booleanPreferencesKey("fav_erbjud")   // kort #357: brytaren, aldrig vägarna (Favoriter.kt)
    private val KEY_FAV_ERBJUD_DOLD = longPreferencesKey("fav_erbjud_dold")   // #817: Inte nu, en tidpunkt
    private val KEY_VAKT_PASS = intPreferencesKey("vakt_pass")         // #829: avslutade vaktpass, bara ett tal
    private val KEY_TIPSA_DOLD = booleanPreferencesKey("tipsa_dold")   // #829: kortet Tipsa en vän avfärdat
    private val KEY_INTRO_KLAR = booleanPreferencesKey("intro_klar")   // kort #652: introduktionen genomgången eller överhoppad

    /** null tills lagret är läst, så att startskärmen inte blinkar förbi före introduktionen. */
    fun introKlar(ctx: Context): Flow<Boolean?> = ctx.dataStore.data.map { it[KEY_INTRO_KLAR] ?: false }
    suspend fun setIntroKlar(ctx: Context) { ctx.dataStore.edit { it[KEY_INTRO_KLAR] = true } }

    private fun kindKey(k: HazardKind) = booleanPreferencesKey("warn_${k.wire}")

    /** Favoriterna (kort #357, DECISIONS #616): "Erbjud att spara resor", AV tills föraren själv slår på den. */
    fun favErbjud(ctx: Context): Flow<Boolean> = ctx.dataStore.data.map { it[KEY_FAV_ERBJUD] ?: false }
    suspend fun setFavErbjud(ctx: Context, on: Boolean) { ctx.dataStore.edit { it[KEY_FAV_ERBJUD] = on } }
    /** När föraren tryckte Inte nu på raden Kör du den här ofta? (DECISIONS #817) — en tidpunkt, ingen väg. */
    fun favErbjudDold(ctx: Context): Flow<Long> = ctx.dataStore.data.map { it[KEY_FAV_ERBJUD_DOLD] ?: 0L }
    suspend fun setFavErbjudDold(ctx: Context, ms: Long) { ctx.dataStore.edit { it[KEY_FAV_ERBJUD_DOLD] = ms } }

    /** Kortet *Tipsa en vän* på Redo. (DECISIONS #829): antalet avslutade vaktpass och om kortet är avfärdat. Bara i telefonen. */
    fun vaktPass(ctx: Context): Flow<Int> = ctx.dataStore.data.map { it[KEY_VAKT_PASS] ?: 0 }
    suspend fun raknaVaktPass(ctx: Context) { ctx.dataStore.edit { it[KEY_VAKT_PASS] = (it[KEY_VAKT_PASS] ?: 0) + 1 } }
    fun tipsaDold(ctx: Context): Flow<Boolean> = ctx.dataStore.data.map { it[KEY_TIPSA_DOLD] ?: false }
    suspend fun setTipsaDold(ctx: Context) { ctx.dataStore.edit { it[KEY_TIPSA_DOLD] = true } }

    /** Kategorier föraren stängt av (default: allt PÅ). */
    fun disabledKinds(ctx: Context): Flow<Set<HazardKind>> =
        ctx.dataStore.data.map { p -> HazardKind.entries.filter { p[kindKey(it)] == false }.toSet() }

    suspend fun setKindEnabled(ctx: Context, k: HazardKind, on: Boolean) {
        ctx.dataStore.edit { it[kindKey(k)] = on }
        Raknare.installning(ctx, "${k.wire}:${if (on) "pa" else "av"}")   // #787
    }

    /** Kort #259: the engine speaks at speed × 30 s, clamped to leadMinM…leadMaxM, so the slider is a CAP. 1 200 m ≈ 30 s at
     *  140 km/h — above that it changed nothing. Values stored before (up to 5 000) read as 1 200: same behaviour below 144 km/h. */
    const val WARN_MIN_M = 400f
    const val WARN_MAX_M = 1200f

    /** Längsta förvarning (motorns leadMaxM), ett tak på WARN_MIN_M–WARN_MAX_M. */
    fun warnDistanceM(ctx: Context): Flow<Float> =
        ctx.dataStore.data.map { (it[KEY_WARN_DIST] ?: WARN_MAX_M).coerceIn(WARN_MIN_M, WARN_MAX_M) }

    suspend fun setWarnDistanceM(ctx: Context, m: Float) {
        ctx.dataStore.edit { it[KEY_WARN_DIST] = m.coerceIn(WARN_MIN_M, WARN_MAX_M) }
        Raknare.installning(ctx, "forvarning:${m.coerceIn(WARN_MIN_M, WARN_MAX_M).toInt()}")   // #787
    }

    fun history(ctx: Context): Flow<List<AlertEntry>> =
        ctx.dataStore.data.map { AlertHistory.decode(it[KEY_HISTORY] ?: "") }

    /** Betatestet finns bara i testbyggen (DECISIONS #681): produktionens AAB byggs med -Phalkvakt.betatest=false. Spegel av
     *  Prefs.betatestTillaten i iOS, som känner igen TestFlight på kvittot. */
    val betatestTillaten: Boolean get() = BuildConfig.BETATEST_TILLATEN

    /** Brytaren gäller bara där betatestet finns; i ett produktionsbygge är den av, också om den slagits på i ett testbygge. */
    fun betatestPa(lagrad: Boolean, tillaten: Boolean): Boolean = tillaten && lagrad

    /** Betatestets facitknapp (S4, DECISIONS #186): AV tills föraren själv slår på den, och bara i testbyggen (#681). */
    fun facitEnabled(ctx: Context): Flow<Boolean> = ctx.dataStore.data.map { betatestPa(it[KEY_FACIT_ON] ?: false, betatestTillaten) }
    suspend fun setFacitEnabled(ctx: Context, on: Boolean) { ctx.dataStore.edit { it[KEY_FACIT_ON] = on } }
    fun facit(ctx: Context): Flow<List<FacitEntry>> = ctx.dataStore.data.map { Facit.decode(it[KEY_FACIT] ?: "") }
    suspend fun answerFacit(ctx: Context, id: String, t: Long, svar: Boolean) {
        ctx.dataStore.edit { p -> p[KEY_FACIT] = Facit.encode(Facit.answer(Facit.decode(p[KEY_FACIT] ?: ""), id, t, svar)) }
    }
    /** S4: vad senaste sändningsförsöket gav — syns under knapparna (DECISIONS #209). */
    fun facitStatus(ctx: Context): Flow<String?> = ctx.dataStore.data.map { it[KEY_FACIT_STATUS] }
    /** När raden skrevs (0 = före 4/10) — raden visas bara där den hör hemma (Facit.kortetsStatus, Facit.radensStatus). */
    fun facitStatusAt(ctx: Context): Flow<Long> = ctx.dataStore.data.map { it[KEY_FACIT_STATUS_AT] ?: 0L }
    suspend fun setFacitStatus(ctx: Context, s: String) {
        ctx.dataStore.edit { it[KEY_FACIT_STATUS] = s; it[KEY_FACIT_STATUS_AT] = System.currentTimeMillis() }
    }
    suspend fun markFacitSent(ctx: Context, sent: Collection<FacitEntry>) {
        ctx.dataStore.edit { p -> p[KEY_FACIT] = Facit.encode(Facit.markSent(Facit.decode(p[KEY_FACIT] ?: ""), sent)) }
    }

    // ── Resan (kort #203) ────────────────────────────────────────────────────────────────────
    /** När nuvarande (eller senaste) körpass startade. Överlever att tjänsten dör: notisens
     *  knapp trycks minuter senare, i en annan process, och måste veta vilket fönster som gäller. */
    fun tripStart(ctx: Context): Flow<Long> = ctx.dataStore.data.map { it[KEY_TRIP_START] ?: 0L }
    suspend fun setTripStart(ctx: Context, t: Long) { ctx.dataStore.edit { it[KEY_TRIP_START] = t } }
    /** Senaste turens slut och sträcka — kvittot på Redo efter tur (designen 01b). */
    fun tripEnd(ctx: Context): Flow<Pair<Long, Float>> = ctx.dataStore.data.map { (it[KEY_TRIP_END] ?: 0L) to (it[KEY_TRIP_KM] ?: 0f) }
    suspend fun setTripEnd(ctx: Context, t: Long, km: Float) { ctx.dataStore.edit { it[KEY_TRIP_END] = t; it[KEY_TRIP_KM] = km } }

    /**
     * Ett tryck = EN skrivning, och historiken läses om INUTI transaktionen. Skälet är inte
     * prydlighet: mellan att notisen skrevs och att föraren trycker kan vakten ha hunnit tala en
     * gång till, och den varningen ska också få svaret. Returnerar antalet svar som skrevs, så att
     * den som anropar vet om det är värt att försöka skicka.
     */
    suspend fun svaraAllaFacit(ctx: Context, sedan: Long, svar: Boolean): Int {
        var n = 0
        ctx.dataStore.edit { p ->
            val facit = Facit.decode(p[KEY_FACIT] ?: "")
            val obes = Resan.obesvarade(AlertHistory.decode(p[KEY_HISTORY] ?: ""), facit, sedan)
            n = obes.size
            if (n > 0) p[KEY_FACIT] = Facit.encode(Resan.svaraAlla(facit, obes, svar))
        }
        return n
    }

    // ── Missarna (kort #203 lager 2) ──────────────────────────────────────────────────────────
    fun missar(ctx: Context): Flow<List<MissEntry>> = ctx.dataStore.data.map { Missar.decode(it[KEY_MISSAR] ?: "") }
    /** Returnerar markeringen som trycket dubblade (4a, inom en minut) — då sparas ingenting nytt — annars null. */
    suspend fun markeraMiss(ctx: Context, t: Long, station: String?, segment: String?): MissEntry? {
        var dubbel: MissEntry? = null
        ctx.dataStore.edit { p ->
            val list = Missar.decode(p[KEY_MISSAR] ?: "")
            dubbel = Missar.redanMarkerad(list, t)
            p[KEY_MISSAR] = Missar.encode(Missar.markera(list, t, station, segment))
        }
        return dubbel
    }
    suspend fun valjMiss(ctx: Context, t: Long, vad: String) {
        ctx.dataStore.edit { p -> p[KEY_MISSAR] = Missar.encode(Missar.valj(Missar.decode(p[KEY_MISSAR] ?: ""), t, vad)) }
    }
    suspend fun markMissarSent(ctx: Context, sent: Collection<MissEntry>) {
        ctx.dataStore.edit { p -> p[KEY_MISSAR] = Missar.encode(Missar.markSent(Missar.decode(p[KEY_MISSAR] ?: ""), sent)) }
    }

    suspend fun appendAlert(ctx: Context, e: AlertEntry) {
        ctx.dataStore.edit { p ->
            p[KEY_HISTORY] = AlertHistory.encode(
                AlertHistory.append(AlertHistory.decode(p[KEY_HISTORY] ?: ""), e))
        }
    }

    // ── Räknaren (DECISIONS #772, Raknare.kt): osända händelser ("h v" per rad) och vad enheten redan räknat en gång ──
    private val KEY_RAKNARE_KO = stringPreferencesKey("raknare_ko")
    private val KEY_RAKNARE_RAKNAT = stringSetPreferencesKey("raknare_raknat")
    private fun ko(p: Preferences) = (p[KEY_RAKNARE_KO] ?: "").lines().filter { it.isNotBlank() }
    fun raknareKo(ctx: Context): Flow<List<String>> = ctx.dataStore.data.map { ko(it) }
    /** true om nyckeln inte var räknad förut — och nu är det. */
    suspend fun raknareMarkera(ctx: Context, nyckel: String): Boolean {
        var ny = false
        ctx.dataStore.edit { p ->
            val s = p[KEY_RAKNARE_RAKNAT] ?: emptySet()
            if (nyckel !in s) { ny = true; p[KEY_RAKNARE_RAKNAT] = s + nyckel }
        }
        return ny
    }
    suspend fun raknareLagg(ctx: Context, rad: String, max: Int) {
        ctx.dataStore.edit { p -> p[KEY_RAKNARE_KO] = (ko(p) + rad).takeLast(max).joinToString("\n") }
    }
    suspend fun raknareTaBort(ctx: Context, n: Int) {
        ctx.dataStore.edit { p -> p[KEY_RAKNARE_KO] = ko(p).drop(n).joinToString("\n") }
    }

    // ── #787: kohorten (när telefonen började räkna, och om den hade appen redan då), det pågående passet och senaste aktiva dygnet ──
    private val KEY_RAKNARE_FORST = longPreferencesKey("raknare_forst")
    private val KEY_RAKNARE_BEFINTLIG = booleanPreferencesKey("raknare_befintlig")
    private val KEY_RAKNARE_PASS = stringPreferencesKey("raknare_pass")
    private val KEY_RAKNARE_AKTIV_DAG = stringPreferencesKey("raknare_aktiv_dag")
    /** (första dygnet i ms, befintlig). Sätts en gång: en telefon med spår av appen (0.3.15:s räknare, en varning, en resa) är befintlig. */
    suspend fun raknareKohort(ctx: Context): Pair<Long, Boolean> {
        var ut = 0L to false
        ctx.dataStore.edit { p ->
            val forst = p[KEY_RAKNARE_FORST]
            if (forst == null) {
                val befintlig = !p[KEY_RAKNARE_RAKNAT].isNullOrEmpty() || !p[KEY_HISTORY].isNullOrEmpty() || (p[KEY_TRIP_START] ?: 0L) > 0L
                p[KEY_RAKNARE_FORST] = System.currentTimeMillis(); p[KEY_RAKNARE_BEFINTLIG] = befintlig
            }
            ut = p[KEY_RAKNARE_FORST]!! to (p[KEY_RAKNARE_BEFINTLIG] ?: false)
        }
        return ut
    }
    /** Byter passet ("metod|start") och ger det förra, om ett fanns. null tar bort det. */
    suspend fun raknareBytPass(ctx: Context, nytt: String?): String? {
        var gammalt: String? = null
        ctx.dataStore.edit { p -> gammalt = p[KEY_RAKNARE_PASS]; if (nytt == null) p.remove(KEY_RAKNARE_PASS) else p[KEY_RAKNARE_PASS] = nytt }
        return gammalt
    }
    /** true om dygnet inte var räknat förut — och nu är det. */
    suspend fun raknareAktivDag(ctx: Context, dag: String): Boolean {
        var ny = false
        ctx.dataStore.edit { p -> if (p[KEY_RAKNARE_AKTIV_DAG] != dag) { ny = true; p[KEY_RAKNARE_AKTIV_DAG] = dag } }
        return ny
    }

    // ── Platsdelningen (Platsdelning.kt): the answer, the random id, the kommuner and the toggle Varningar inom kommunen ──
    private val KEY_PLATS_SVAR = booleanPreferencesKey("plats_svar")
    private val KEY_PLATS_ID = stringPreferencesKey("plats_id")
    private val KEY_PLATS_KOMMUNER = stringPreferencesKey("plats_kommuner")   // one per line, latest first: code, time, name
    private val KEY_PLATS_SKICKAD = longPreferencesKey("plats_skickad")
    private val KEY_PLATS_ANDRAD = booleanPreferencesKey("plats_andrad")
    private val KEY_PLATS_REGLAGE = booleanPreferencesKey("plats_reglage")
    private val KEY_PLATS_FEL = booleanPreferencesKey("plats_fel")
    private val KEY_PLATS_TOKEN = stringPreferencesKey("plats_token")   // the notification address from Google
    private fun plats(p: Preferences): Platsdelning.Lage {
        val kommuner = (p[KEY_PLATS_KOMMUNER] ?: "").lines().mapNotNull { rad ->
            val d = rad.split("\t", limit = 3)
            if (d.size == 3) Platsdelning.Besok(d[0], d[2], d[1].toLongOrNull() ?: 0L) else null
        }
        return Platsdelning.Lage(p[KEY_PLATS_SVAR], p[KEY_PLATS_ID], kommuner.firstOrNull()?.k, kommuner.firstOrNull()?.n, kommuner,
            p[KEY_PLATS_SKICKAD] ?: 0L, p[KEY_PLATS_ANDRAD] ?: false, p[KEY_PLATS_REGLAGE] ?: false, p[KEY_PLATS_FEL] ?: false, p[KEY_PLATS_TOKEN])
    }
    fun plats(ctx: Context): Flow<Platsdelning.Lage> = ctx.dataStore.data.map { plats(it) }
    /** One read-change-write, and the state after it. */
    suspend fun platsAndra(ctx: Context, f: (Platsdelning.Lage) -> Platsdelning.Lage): Platsdelning.Lage {
        var ny = Platsdelning.Lage()
        ctx.dataStore.edit { p ->
            ny = f(plats(p))
            if (ny.svar == null) p.remove(KEY_PLATS_SVAR) else p[KEY_PLATS_SVAR] = ny.svar!!
            if (ny.id == null) p.remove(KEY_PLATS_ID) else p[KEY_PLATS_ID] = ny.id!!
            if (ny.token == null) p.remove(KEY_PLATS_TOKEN) else p[KEY_PLATS_TOKEN] = ny.token!!
            p[KEY_PLATS_KOMMUNER] = ny.kommuner.joinToString("\n") { "${it.k}\t${it.sedd}\t${it.n}" }
            p[KEY_PLATS_SKICKAD] = ny.skickad; p[KEY_PLATS_ANDRAD] = ny.andrad; p[KEY_PLATS_REGLAGE] = ny.reglage; p[KEY_PLATS_FEL] = ny.fel
        }
        return ny
    }
}
