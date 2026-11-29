// SPARADE SÖKTA RESOR (kort #659; DECISIONS #985, #986) — spegel av iOS Services/Sokresor.swift. Det som sparas är namnet föraren
// ger resan, adressen som text som föraren valde den i söklistan, Googles id för platsen och, för en resa åt båda hållen,
// adressen den sparades från som text. Aldrig koordinater och aldrig vägen: när resan öppnas frågar appen Google om vägen igen
// (Resplan.planera), som efter en sökning.
// En fil i noBackupFilesDir/sokresor/, som varken säkerhetskopieras eller flyttas till en ny telefon
// (res/xml/data_extraction_rules.xml). Inget här når nätet.
package se.halkvakt.app

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** [text] är adressen som föraren valde den i söklistan. [fran] är adressen resan sparades från, när den gäller åt båda hållen
 *  (DECISIONS #986); null för en resa som bara gäller dit. */
data class Sokresa(val id: String, val namn: String, val text: String, val placeId: String, val fran: String? = null)

object Sokresor {
    const val MAX = 5
    const val FIL = "sokresor.json"

    @Volatile private var lager: SokresLager? = null

    /** En per process, i noBackupFilesDir. */
    fun lager(ctx: Context): SokresLager = lager ?: synchronized(this) {
        lager ?: SokresLager(File(ctx.applicationContext.noBackupFilesDir, "sokresor")).also { lager = it }
    }

    internal fun tillJson(resor: List<Sokresa>): String = JSONArray().apply {
        resor.forEach { r ->
            put(JSONObject().put("id", r.id).put("namn", r.namn).put("text", r.text).put("placeId", r.placeId)
                .put("fran", r.fran ?: JSONObject.NULL))
        }
    }.toString()

    /** En trasig fil ger en tom lista. Aldrig fler än [MAX]. */
    internal fun franJson(s: String): List<Sokresa> = runCatching {
        val a = JSONArray(s)
        (0 until a.length()).map { i ->
            val o = a.getJSONObject(i)
            Sokresa(o.get("id").toString(), o.get("namn").toString(), o.get("text").toString(), o.get("placeId").toString(),
                if (o.isNull("fran")) null else o.get("fran").toString())
        }.take(MAX)
    }.getOrDefault(emptyList())
}

/** Lagret bakom listan Sökta resor. Mappen ges utifrån, så att JVM-proven kan köra det mot en tillfällig katalog. */
class SokresLager(private val mapp: File) {
    private val fil = File(mapp, Sokresor.FIL)
    private val _resor = MutableStateFlow(runCatching { fil.takeIf { it.isFile }?.readText() }.getOrNull()?.let(Sokresor::franJson) ?: emptyList())
    val resor: StateFlow<List<Sokresa>> = _resor

    enum class Svar { SPARAD, FULLT, FEL }

    fun finns(placeId: String): Boolean = _resor.value.any { it.placeId == placeId }

    /** Sparar platsen under ett namn. Tomt namn ger adressen som namn. Samma plats sparas inte två gånger. */
    fun spara(namn: String, text: String, placeId: String, fran: String? = null): Svar {
        if (finns(placeId)) return Svar.SPARAD
        if (_resor.value.size >= Sokresor.MAX) return Svar.FULLT
        val lista = _resor.value + Sokresa(UUID.randomUUID().toString(), namn.trim().ifEmpty { text }, text, placeId, fran)
        if (!skriv(lista)) return Svar.FEL
        _resor.value = lista
        return Svar.SPARAD
    }

    fun taBort(id: String) {
        val lista = _resor.value.filter { it.id != id }
        if (lista.isEmpty()) { fil.delete(); _resor.value = lista }
        else if (skriv(lista)) _resor.value = lista
    }

    /** Fotostudion (bara debug-bygget): listan töms, och med [fyll] läggs två påhittade resor in, så att fliken går att
     *  fotografera utan att fråga Google. */
    internal fun fotostudio(fyll: Boolean) {
        _resor.value.forEach { taBort(it.id) }
        if (fyll) {
            spara("Skolan", "Provgatan 1, Uppsala", "fotostudio-1", fran = "Exempelvägen 2, Knivsta")
            spara("Fjällstugan", "Provvägen 3, Åre", "fotostudio-2")
        }
    }

    private fun skriv(lista: List<Sokresa>): Boolean = runCatching {
        mapp.mkdirs()
        val tmp = File(mapp, Sokresor.FIL + ".tmp")
        tmp.writeText(Sokresor.tillJson(lista))
        check(tmp.renameTo(fil))
    }.onFailure { fil.delete() }.isSuccess
}
