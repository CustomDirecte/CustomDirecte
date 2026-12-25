package io.github.customdirecte.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import io.github.customdirecte.app.widgets.Widgets
import java.time.LocalDateTime

/** Un passage : suivi, rappels, devoirs du soir, widgets, puis la prochaine alarme. À appeler sur [Travail]. */
object Tick {
    fun executer(c: Context, maintenant: LocalDateTime = LocalDateTime.now()) {
        Notifications.canaux(c)
        val r = Stockage.reglages(c)
        val agenda = Stockage.agenda(c)
        // Pas de rappel en retard d'une nuit après un redémarrage.
        val depuis = maxOf(Stockage.dernierPassage(c) ?: maintenant, maintenant.minusHours(1))
        val suivi = if (r.suivi) Logique.eleveSuivi(agenda)?.cours?.let { Logique.suivi(it, maintenant) } else null
        Notifications.suivi(c, suivi, maintenant)

        if (r.notifications) {
            val plusieurs = agenda.eleves.size > 1
            for (eleve in agenda.eleves) {
                val prenom = if (plusieurs) eleve.prenom else ""
                Logique.rappels(eleve.cours.orEmpty(), r.avant, depuis, maintenant).forEach { Notifications.rappel(c, prenom, it, maintenant) }
                if (Logique.soirDesDevoirs(r.devoirs, depuis, maintenant)) {
                    Notifications.devoirs(c, prenom, Logique.devoirsPourDemain(eleve.devoirs.orEmpty(), maintenant.toLocalDate()))
                }
            }
        }
        Stockage.noterPassage(c, maintenant)
        Alarmes.programmer(c, agenda, r, suivi, maintenant)
        Widgets.actualiser(c)
    }
}

object Alarmes {
    fun programmer(c: Context, agenda: Agenda, reglages: Reglages, suivi: Logique.Suivi?, maintenant: LocalDateTime) {
        val gestion = c.getSystemService(AlarmManager::class.java)
        val cours = agenda.eleves.flatMap { it.cours.orEmpty() }
        val prochain = Logique.echeance(cours, reglages, maintenant)
        poser(gestion, AlarmManager.RTC_WAKEUP, prochain.millis() + 500, intention(c, 1))
        // La barre avance toutes les cinq minutes, seulement quand le téléphone est déjà éveillé.
        if (suivi is Logique.Suivi.EnCours) poser(gestion, AlarmManager.RTC, maintenant.plusMinutes(5).millis(), intention(c, 2))
        else gestion.cancel(intention(c, 2))
    }

    private fun intention(c: Context, code: Int): PendingIntent = PendingIntent.getBroadcast(
        c, code, Intent(c, AlarmeReceiver::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun poser(gestion: AlarmManager, type: Int, quand: Long, intention: PendingIntent) {
        if (Build.VERSION.SDK_INT < 31 || gestion.canScheduleExactAlarms()) gestion.setExactAndAllowWhileIdle(type, quand, intention)
        else gestion.setAndAllowWhileIdle(type, quand, intention)
    }
}

/** Fait un passage sans retenir le système. */
private fun BroadcastReceiver.passer(c: Context) {
    val attente = goAsync()
    Travail.execute {
        try {
            Tick.executer(c.applicationContext)
        } finally {
            attente.finish()
        }
    }
}

class AlarmeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == MASQUER) Stockage.masquerSuivi(context) else passer(context)
    }

    companion object {
        const val MASQUER = "io.github.customdirecte.app.MASQUER"
    }
}

/** Redémarrage, mise à jour, changement d'heure : les alarmes sont à reposer. */
class SystemeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Actualisation.planifier(context)
        passer(context)
    }
}
