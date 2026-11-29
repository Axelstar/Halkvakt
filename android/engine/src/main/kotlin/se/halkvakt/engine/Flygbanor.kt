package se.halkvakt.engine

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sqrt

/*
 * PÅ EN FLYGBANA (DECISIONS #988) — spegel av Flygbanor.swift, med samma prov. Ett flygplan som taxar eller rullar för start har
 * bilfart på marken, så varken motorns fart- och höjdregel eller Ejbil ser det. Ett läge inom NAR_M från en banas mittlinje är
 * inte på en väg: där talar motorn inte. NAR_M rymmer banan (45 till 60 m bred) och felet i ett gott läge. Det var 300 m, och det tystade
 * allmänna vägar vid 30 banor (DECISIONS #990). Taxibanorna och plattorna täcks inte. Ren geometri över tabellen data/flygplatser/flygbanor.json (OurAirports, public domain): ingenting skickas härifrån.
 */

/** Varje bana i [linjer] är [lon1, lat1, lon2, lat2]. */
class Flygbanor(linjer: List<DoubleArray>) {
    val linjer: List<DoubleArray> = linjer.filter { it.size == 4 }

    /** Sant när läget ligger inom NAR_M från en banas mittlinje. */
    fun pa(lon: Double, lat: Double): Boolean {
        val mPerLat = 111_320.0
        val mPerLon = 111_320.0 * cos(lat * PI / 180)
        for (l in linjer) {
            // Banan i meter kring läget: platt räcker över några kilometer.
            val ax = (l[0] - lon) * mPerLon; val ay = (l[1] - lat) * mPerLat
            val bx = (l[2] - lon) * mPerLon; val by = (l[3] - lat) * mPerLat
            if (abs(ax) > 10_000 && abs(bx) > 10_000) continue
            val dx = bx - ax; val dy = by - ay
            val langd2 = dx * dx + dy * dy
            val u = if (langd2 > 0) (-(ax * dx + ay * dy) / langd2).coerceIn(0.0, 1.0) else 0.0
            val px = ax + u * dx; val py = ay + u * dy
            if (sqrt(px * px + py * py) <= NAR_M) return true
        }
        return false
    }

    companion object {
        const val NAR_M = 60.0

        /** Läser filen som Map och List, som kommunkartans läsare. En bana utan linje hoppas över. */
        fun las(fil: Map<String, Any?>): Flygbanor =
            Flygbanor((fil["banor"] as? List<*> ?: emptyList<Any?>()).mapNotNull { o ->
                ((o as? Map<*, *>)?.get("linje") as? List<*>)?.map { (it as Number).toDouble() }?.toDoubleArray()
            })
    }
}
