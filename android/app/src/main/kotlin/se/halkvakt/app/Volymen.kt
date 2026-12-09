package se.halkvakt.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import java.time.LocalDate
import kotlin.math.ceil

/**
 * Volymen (DECISIONS #1071, Axel 7/12): rösten (Voice.ATTRS, navigationsvägledning) följer mediavolymen, inte ringvolymen.
 * 7/12 hörde Axel, Bengt och Malin ingen röst fast ljudet var på: ringvolymen stod högt, mediavolymen lågt. På Android får
 * appen höja den själv. När vakten startar, inget spelas och mediavolymen är under 30 % höjs den till 70 %, aldrig till max, och en notis
 * säger att det skett, högst en om dagen. Inget lämnar telefonen.
 */
object Volymen {
    const val LAG = 0.3
    const val MAL = 0.7
    private const val CH = "volym"
    private const val NOTIF_ID = 7
    private const val PREFS = "volymen"
    private const val DAG = "notis_dag"

    /** Den nivå volymen ska höjas till, eller null när den räcker. Ren för JVM-provet. */
    fun malNiva(nu: Int, max: Int): Int? {
        if (max <= 0 || nu.toDouble() / max >= LAG) return null
        return ceil(max * MAL).toInt().coerceIn(1, max)
    }

    /**
     * Vid vaktens start. Höjer bara när volymen är låg; ett nej från systemet (t.ex. Stör ej) lämnar den orörd. Spelar musik
     * eller en podd redan rörs den inte: föraren hör den, och rösten spelas på samma volym. Att höja då vore att skrika i bilen.
     */
    fun vidStart(ctx: Context) {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (am.isMusicActive) return
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val mal = malNiva(am.getStreamVolume(AudioManager.STREAM_MUSIC), max) ?: return
        val hojd = runCatching { am.setStreamVolume(AudioManager.STREAM_MUSIC, mal, 0) }.isSuccess &&
            am.getStreamVolume(AudioManager.STREAM_MUSIC) >= mal
        notis(ctx, hojd)
    }

    /** Reglaget under Inställningar → Rösten (Axel 9/12): mediavolymen som 0–1, och att ställa den. Rösten följer den. */
    fun andel(ctx: Context): Float {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        return if (max <= 0) 0f else am.getStreamVolume(AudioManager.STREAM_MUSIC).toFloat() / max
    }

    fun stall(ctx: Context, andel: Float) {
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        runCatching { am.setStreamVolume(AudioManager.STREAM_MUSIC, steg(andel, max), 0) }
    }

    /** Reglagets andel → systemets steg. Ren för JVM-provet. */
    fun steg(andel: Float, max: Int): Int = Math.round(andel.coerceIn(0f, 1f) * max).coerceIn(0, max.coerceAtLeast(0))

    private fun notis(ctx: Context, hojd: Boolean) {
        val sp = ctx.getSharedPreferences(PREFS, 0)
        val idag = LocalDate.now().toString()
        if (sp.getString(DAG, null) == idag) return
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (!nm.areNotificationsEnabled()) return
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
            nm.createNotificationChannel(NotificationChannel(CH, "Volymen", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "När volymen är för låg för att höra varningarna."
            })
        }
        val pi = PendingIntent.getActivity(ctx, 7, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val text = if (hojd) "Volymen var låg, så Halkvakt höjde den. Nu hör du varningarna."
            else "Halkvakt är igång, men volymen är låg och du hör inte varningarna. Höj volymen."
        nm.notify(NOTIF_ID, Notification.Builder(ctx, CH)
            .setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
            .setContentTitle(if (hojd) "Volymen är höjd" else "Volymen är låg")
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build())
        sp.edit().putString(DAG, idag).apply()
    }
}
