package se.halkvakt.engine

/*
 * EJ BIL, IHÅGKOMMET (DECISIONS #987) — spegel av Ejbil.swift, med samma prov. Motorn bedömer varje läge för sig: tyst över
 * maxSpeedKmh eller maxAltitudeM. En telefon i en flygkabin ger några goda lägen, långa glapp och udda värden, och ett läge som
 * ser ut som en bil kan slinka igenom. Den här regeln minns. Den står framför motorn i GuardService, så motorn och dess
 * vektorer är orörda.
 *
 * Bevis för att telefonen inte är i en bil, på ett gott läge (appens GPS-kvalitet):
 *   - telefonens egen fart över motorns maxSpeedKmh, eller en giltig höjd över maxAltitudeM (motorns regel), eller
 *   - den har rört sig längre sedan ett läge 30–120 s tidigare än en bil i maxSpeedKmh hinner: lägena, vad farten än säger.
 * Två sådana lägen i rad låser regeln, så att ett kastat läge eller en udda fart i en bil aldrig gör det. Låst tiger vakten
 * tills telefonen har gett FRI_S sekunder av goda lägen med egen fart och utan bevis, utan glapp längre än GLAPP_S, eller
 * tills HALL_S har gått.
 */
class Ejbil(sedan: Double? = null) {
    /** Tidpunkten för det senaste beviset medan regeln är låst; null när den är öppen. Appen sparar den över omstarter. */
    var sedan: Double? = sedan
        private set
    private val cfg = EngineConfig()
    private val spar = ArrayList<DoubleArray>()   // [t, lon, lat]
    private var rad = 0
    private var friFran: Double? = null
    private var forra: Double? = null

    /**
     * Ett gott läge. [kmh] är telefonens egen fart, null när den saknas; [altitudeM] bara när plattformen säger att den är giltig.
     * Sant när motorn inte får tala på det här läget.
     */
    fun onFix(t: Double, lon: Double, lat: Double, kmh: Double?, altitudeM: Double? = null): Boolean {
        spar.removeAll { t - it[0] > FONSTER_MAX_S || it[0] >= t }
        var bevis = (kmh ?: 0.0) > cfg.maxSpeedKmh || (altitudeM ?: 0.0) > cfg.maxAltitudeM
        // Mot både det äldsta och det nyaste läget som är gammalt nog (DECISIONS #990): ett fel läge som ligger kvar som äldst
        // i fönstret efter ett glapp (det första efter en tunnel, kvar vid mynningen) får inte vara bevis i en minut.
        val gamla = spar.filter { t - it[0] >= FONSTER_MIN_S }
        if (gamla.isNotEmpty() && listOf(gamla.first(), gamla.last()).all {
                Geo.haversineM(it[1], it[2], lon, lat) / (t - it[0]) * 3.6 > cfg.maxSpeedKmh
            }) bevis = true
        spar.add(doubleArrayOf(t, lon, lat))
        rad = if (bevis) rad + 1 else 0

        sedan?.let { if (t - it > HALL_S) { sedan = null; friFran = null } }
        if (rad >= I_RAD) {
            sedan = t
            friFran = null
        } else if (sedan != null) {
            if (bevis || kmh == null) {
                friFran = null
            } else {
                forra?.let { if (t - it > GLAPP_S) friFran = null }
                val fran = friFran ?: t
                friFran = fran
                if (t - fran >= FRI_S) { sedan = null; friFran = null }
            }
        }
        forra = t
        return bevis || sedan != null
    }

    companion object {
        const val FONSTER_MIN_S = 30.0
        const val FONSTER_MAX_S = 120.0
        const val I_RAD = 2
        const val FRI_S = 120.0
        const val GLAPP_S = 10.0
        const val HALL_S = 7200.0
    }
}
