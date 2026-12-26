package io.github.customdirecte.app

import android.Manifest
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.provider.CalendarContract
import android.provider.CalendarContract.Calendars
import android.provider.CalendarContract.Events
import java.time.LocalDateTime
import java.time.ZoneId

/**
 * Les cours dans l'agenda du téléphone, à la demande. Ils vont dans un agenda à part, local (rien n'est synchronisé
 * en ligne), que l'application supprime quand on coupe le réglage.
 */
object AgendaTelephone {
    private const val COMPTE = "CustomDirecte"
    val PERMISSIONS = arrayOf(Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR)

    fun permis(c: Context) = PERMISSIONS.all { c.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    /** Seule une « application de synchronisation » peut créer un agenda, même local. */
    private fun commeSource(adresse: Uri) = adresse.buildUpon()
        .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
        .appendQueryParameter(Calendars.ACCOUNT_NAME, COMPTE)
        .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
        .build()

    fun trouver(c: Context): Long? = c.contentResolver.query(
        Calendars.CONTENT_URI, arrayOf(Calendars._ID),
        "${Calendars.ACCOUNT_NAME}=? AND ${Calendars.ACCOUNT_TYPE}=?",
        arrayOf(COMPTE, CalendarContract.ACCOUNT_TYPE_LOCAL), null,
    )?.use { if (it.moveToFirst()) it.getLong(0) else null }

    private fun creer(c: Context): Long? {
        val valeurs = ContentValues().apply {
            put(Calendars.ACCOUNT_NAME, COMPTE)
            put(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL)
            put(Calendars.NAME, COMPTE)
            put(Calendars.CALENDAR_DISPLAY_NAME, c.applicationInfo.loadLabel(c.packageManager).toString())
            put(Calendars.CALENDAR_COLOR, Color.rgb(0xA3, 0x13, 0x3C))
            put(Calendars.CALENDAR_ACCESS_LEVEL, Calendars.CAL_ACCESS_OWNER)
            put(Calendars.OWNER_ACCOUNT, COMPTE)
            put(Calendars.VISIBLE, 1)
            put(Calendars.SYNC_EVENTS, 1)
        }
        return c.contentResolver.insert(commeSource(Calendars.CONTENT_URI), valeurs)?.let(ContentUris::parseId)
    }

    fun supprimer(c: Context) {
        if (!permis(c)) return
        runCatching {
            trouver(c)?.let { c.contentResolver.delete(commeSource(ContentUris.withAppendedId(Calendars.CONTENT_URI, it)), null, null) }
        }
    }

    /** Remplace les cours à partir d'aujourd'hui ; les jours passés restent tels qu'ils étaient. */
    fun synchroniser(c: Context, maintenant: LocalDateTime = LocalDateTime.now()) {
        if (!permis(c)) return
        if (!Stockage.reglages(c).agenda) return supprimer(c)
        val agenda = Stockage.agenda(c)
        if (agenda.eleves.all { it.cours == null }) return // rien n'a été lu : ne rien effacer
        runCatching {
            val calendrier = trouver(c) ?: creer(c) ?: return
            val debut = maintenant.toLocalDate().atStartOfDay()
            c.contentResolver.delete(
                commeSource(Events.CONTENT_URI), "${Events.CALENDAR_ID}=? AND ${Events.DTSTART}>=?",
                arrayOf(calendrier.toString(), debut.millis().toString()),
            )
            val plusieurs = agenda.eleves.size > 1
            val evenements = agenda.eleves.flatMap { eleve ->
                eleve.cours.orEmpty().filter { !it.annule && it.debut >= debut }.map { cours ->
                    ContentValues().apply {
                        put(Events.CALENDAR_ID, calendrier)
                        put(Events.TITLE, if (plusieurs) "${eleve.prenom} : ${cours.titre}" else cours.titre)
                        put(Events.EVENT_LOCATION, cours.salle)
                        put(Events.DESCRIPTION, cours.prof)
                        put(Events.DTSTART, cours.debut.millis())
                        put(Events.DTEND, cours.fin.millis())
                        put(Events.EVENT_TIMEZONE, ZoneId.systemDefault().id)
                    }
                }
            }
            c.contentResolver.bulkInsert(Events.CONTENT_URI, evenements.toTypedArray())
        }
    }
}
