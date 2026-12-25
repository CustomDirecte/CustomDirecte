package io.github.customdirecte.app

import android.annotation.SuppressLint
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

val HM: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")
private val JOUR: DateTimeFormatter = DateTimeFormatter.ofPattern("EEE d", Locale.FRANCE)

fun LocalDateTime.millis() = atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

/** « aujourd'hui », « demain » ou « mar. 3 ». */
fun LocalDate.nom(aujourdhui: LocalDate = LocalDate.now()) = when (this) {
    aujourdhui -> "aujourd'hui"
    aujourdhui.plusDays(1) -> "demain"
    else -> format(JOUR)
}

object Notifications {
    private const val SUIVI = "suivi"
    private const val COURS = "cours"
    private const val DEVOIRS = "devoirs"
    private const val NOTES = "notes"
    private const val ID_SUIVI = 1
    private const val ACCENT = 0xFFA3133C.toInt()

    fun canaux(c: Context) {
        fun canal(id: String, nom: String, importance: Int) = NotificationChannelCompat.Builder(id, importance).setName(nom)
        NotificationManagerCompat.from(c).createNotificationChannelsCompat(
            listOf(
                // Basse et non minimale : sinon Android 16 refuse la « Live Update ».
                canal(SUIVI, "Cours en cours", NotificationManagerCompat.IMPORTANCE_LOW).setShowBadge(false).build(),
                canal(COURS, "Cours : rappels et changements", NotificationManagerCompat.IMPORTANCE_HIGH).build(),
                canal(DEVOIRS, "Devoirs", NotificationManagerCompat.IMPORTANCE_DEFAULT).build(),
                canal(NOTES, "Notes", NotificationManagerCompat.IMPORTANCE_DEFAULT).build(),
            ),
        )
    }

    private fun base(c: Context, canal: String, page: String) = NotificationCompat.Builder(c, canal)
        .setSmallIcon(R.drawable.ic_notification)
        .setColor(ACCENT)
        .setContentIntent(
            PendingIntent.getActivity(
                c, page.hashCode(),
                Intent(c, MainActivity::class.java).putExtra("page", page)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            ),
        )

    @SuppressLint("MissingPermission")
    private fun publier(c: Context, id: Int, notification: Notification) {
        val gestion = NotificationManagerCompat.from(c)
        if (gestion.areNotificationsEnabled()) gestion.notify(id, notification)
    }

    private fun publier(c: Context, cle: String, constructeur: NotificationCompat.Builder) =
        publier(c, cle.hashCode(), constructeur.setAutoCancel(true).build())

    fun toutEffacer(c: Context) = NotificationManagerCompat.from(c).cancelAll()

    private fun avecPrenom(prenom: String, titre: String) = if (prenom.isEmpty()) titre else "$prenom : $titre"
    private fun lieu(cours: Cours) = listOf(cours.salle, cours.prof).filter { it.isNotEmpty() }.joinToString(" · ")
    private fun avecSalle(cours: Cours) = if (cours.salle.isEmpty()) cours.titre else "${cours.titre} · ${cours.salle}"
    private fun teinte(cours: Cours) = runCatching { Color.parseColor(cours.couleur) }.getOrDefault(ACCENT)

    /** La notification qui reste : le cours en cours et son compte à rebours, ou le prochain. */
    fun suivi(c: Context, suivi: Logique.Suivi?, maintenant: LocalDateTime) {
        if (suivi == null || Stockage.suiviMasque(c)) {
            NotificationManagerCompat.from(c).cancel(ID_SUIVI)
            return
        }
        val b = base(c, SUIVI, "EDT")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setRequestPromotedOngoing(true)
            .setDeleteIntent(
                PendingIntent.getBroadcast(
                    c, 3, Intent(c, AlarmeReceiver::class.java).setAction(AlarmeReceiver.MASQUER),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                ),
            )
        // Android 16.0 ne promeut en « Live Update » qu'une notification colorée ; les versions suivantes l'interdisent.
        if (Build.VERSION.SDK_INT == 36 && Build.VERSION.SDK_INT_FULL == Build.VERSION_CODES_FULL.BAKLAVA) b.setColorized(true)
        when (suivi) {
            is Logique.Suivi.EnCours -> {
                val cours = suivi.cours
                val puis = suivi.suivant?.let { " · puis ${avecSalle(it)}" } ?: ""
                val total = Duration.between(cours.debut, cours.fin).toMinutes().toInt().coerceAtLeast(1)
                val fait = Duration.between(cours.debut, maintenant).toMinutes().toInt().coerceIn(0, total)
                b.setContentTitle(avecSalle(cours))
                    .setContentText("Jusqu'à ${cours.fin.format(HM)}$puis")
                    .setWhen(cours.fin.millis())
                if (Build.VERSION.SDK_INT >= 36) {
                    b.setStyle(
                        NotificationCompat.ProgressStyle()
                            .setProgressSegments(listOf(NotificationCompat.ProgressStyle.Segment(total).setColor(teinte(cours))))
                            .setProgress(fait),
                    )
                } else {
                    b.setProgress(total, fait, false)
                }
            }
            is Logique.Suivi.Bientot -> b
                .setContentTitle(avecSalle(suivi.suivant))
                .setContentText("Commence à ${suivi.suivant.debut.format(HM)}")
                .setWhen(suivi.suivant.debut.millis())
        }
        publier(c, ID_SUIVI, b.build())
    }

    fun rappel(c: Context, prenom: String, cours: Cours, maintenant: LocalDateTime = LocalDateTime.now()) = publier(
        c, "rappel ${cours.debut} ${cours.titre}",
        base(c, COURS, "EDT")
            .setContentTitle(avecPrenom(prenom, "${cours.titre} à ${cours.debut.format(HM)}"))
            .setContentText(lieu(cours))
            .setTimeoutAfter(Duration.between(maintenant, cours.debut).toMillis() + 5 * 60_000),
    )

    fun changements(c: Context, prenom: String, changements: List<Logique.Changement>) {
        for ((cours, type, ancienneSalle) in changements) {
            val quand = "${cours.debut.toLocalDate().nom()} à ${cours.debut.format(HM)}"
            val (titre, texte) = when (type) {
                Logique.Type.ANNULE -> "Cours annulé : ${cours.titre}" to quand
                Logique.Type.SALLE -> "${cours.titre} : salle ${cours.salle}" to "$quand, au lieu de $ancienneSalle"
            }
            publier(c, "changement ${cours.debut} ${cours.titre}", base(c, COURS, "EDT").setContentTitle(avecPrenom(prenom, titre)).setContentText(texte))
        }
    }

    fun devoirs(c: Context, prenom: String, devoirs: List<Devoir>) {
        if (devoirs.isEmpty()) return
        val liste = devoirs.joinToString(", ") { if (it.interro) "${it.matiere} (contrôle)" else it.matiere }
        val titre = if (devoirs.size == 1) "1 devoir pour demain" else "${devoirs.size} devoirs pour demain"
        publier(
            c, "devoirs $prenom",
            base(c, DEVOIRS, "CAHIER_DE_TEXTES").setContentTitle(avecPrenom(prenom, titre)).setContentText(liste)
                .setStyle(NotificationCompat.BigTextStyle().bigText(liste)),
        )
    }

    /** La valeur n'est écrite que si l'élève l'a demandé : l'écran verrouillé se lit par-dessus l'épaule. */
    fun notes(c: Context, prenom: String, notes: List<Note>, valeur: Boolean) {
        for (note in notes.take(5)) {
            val b = base(c, NOTES, "NOTES").setContentTitle(avecPrenom(prenom, "Nouvelle note : ${note.matiere}")).setGroup("notes")
            if (valeur && note.valeur.isNotBlank()) b.setContentText(if (note.sur.isBlank()) note.valeur else "${note.valeur}/${note.sur}")
            publier(c, "note ${note.id}", b)
        }
    }
}
