// THE APP'S SWITCHES (DECISIONS #1168, Bengt's proposal 20/12, Axel: all thirteen, and everything on, the ring too). Each new
// function in 0.4.5 and 0.4.6 has a switch that Bengt or Axel presses on GitHub (appbrytaren.yml). The press writes the field
// "android" of live.json, which the app already fetches when the guard runs and when the app opens: nothing new is sent. The app
// saves the field here and reads the saved value where the function runs. OFF means the app does as before the change. A
// live.json without the key changes nothing saved, so a table that cannot be read never flips a switch. The names and their
// defaults stand in NAMN below and in supabase/functions/publicera/appbrytare.ts; test/appbrytare.test.ts fails when they differ.
package se.halkvakt.app

import android.content.Context
import org.json.JSONObject
import java.io.File

object Brytare {
    /** The switches and their defaults: everything on (Axel 20/12, "slå på allt även cirkeln"). */
    val NAMN: Map<String, Boolean> = linkedMapOf(
        "bt_tre_min" to true,        // #1161: the guard stops when the car has stood still three minutes after Bluetooth went away
        "bt_glom" to true,           // #1161: learned devices that are not cars are forgotten
        "intro_fortsatt" to true,    // #1162: a begun introduction continues where the driver left it
        "vippan_fragar" to true,     // #1162: the toggle and För bästa upplevelse show Android's own dialog
        "intro_vidare" to true,      // #1162: the introduction moves on by itself when Alltid is already chosen
        "enheter_ej_krav" to true,   // #1162: the self-start does not require Nearby devices
        "sjalvstart_notis" to true,  // #1164: the one-time notice after the update
        "alltid_fore_start" to true, // #1164: Alltid and the exact location are checked before a background start
        "kor_du_bort" to true,       // #1164: Kör du? is removed when the guard starts
        "ring" to true,              // #1166: the start ring after a no from the background block
        "avlasning" to true,         // 0.4.2: the sampled readings every 30 seconds
        "insomning_notis" to true,   // #1169: the notice after a self-started trip when the app has not been seen
        "fraga_efter_handstart" to true,   // #1204: the question after a trip started by hand, once
    )

    private const val PREFS = "brytare"
    private const val SPARAD = "_sparad"
    private const val RAKNARE_AV = "_raknare_av"

    /** Pure rule, tested in BrytareTest: the saved value, else the default; an unknown name is always on. */
    fun lage(sparat: Map<String, Boolean>, namn: String): Boolean = sparat[namn] ?: NAMN[namn] ?: true

    /** The switches in a live.json, or null when it has no key "android" (then the saved values stand). Unknown names are left out. */
    fun ur(live: JSONObject): Pair<Map<String, Boolean>, Set<String>>? {
        val a = live.optJSONObject("android") ?: return null
        val lagen = NAMN.keys.filter { a.has(it) && a.opt(it) is Boolean }.associateWith { a.getBoolean(it) }
        val av = a.optJSONArray("raknare_av")?.let { arr -> (0 until arr.length()).mapNotNull { arr.optString(it).takeIf { s -> s.isNotEmpty() } }.toSet() } ?: emptySet()
        return lagen to av
    }

    /** Called in SnapshotRepo.loadSnapshot with the live.json that was just read, for the guard and for the app. */
    fun spara(ctx: Context, live: JSONObject) {
        val (lagen, av) = ur(live) ?: return
        ctx.getSharedPreferences(PREFS, 0).edit().apply {
            lagen.forEach { (n, v) -> putBoolean(n, v) }
            putStringSet(RAKNARE_AV, av)
            putBoolean(SPARAD, true)
        }.apply()
    }

    /** Before anything is saved (right after the update, for the notice) the live.json already in filesDir is read once. */
    private fun forstaGangen(ctx: Context) {
        val p = ctx.getSharedPreferences(PREFS, 0)
        if (p.getBoolean(SPARAD, false)) return
        val text = runCatching { File(ctx.filesDir, "live.json").takeIf { it.isFile }?.readText() }.getOrNull()
        val live = text?.let { runCatching { JSONObject(it) }.getOrNull() }
        if (live != null && ur(live) != null) spara(ctx, live)
    }

    fun pa(ctx: Context, namn: String): Boolean {
        forstaGangen(ctx)
        val p = ctx.getSharedPreferences(PREFS, 0)
        return lage(NAMN.keys.filter { p.contains(it) }.associateWith { p.getBoolean(it, true) }, namn)
    }

    /** The counter's words that are switched off: a word here is never queued (Raknare.lagg). */
    fun raknareAv(ctx: Context): Set<String> {
        forstaGangen(ctx)
        return ctx.getSharedPreferences(PREFS, 0).getStringSet(RAKNARE_AV, emptySet()) ?: emptySet()
    }
}
