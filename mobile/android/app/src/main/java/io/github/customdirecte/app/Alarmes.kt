package io.github.customdirecte.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import io.github.customdirecte.app.widgets.Widgets
import java.time.LocalDateTime

/** Un passage : suivi, notifications dont l'heure est venue, widgets, puis la prochaine alarme. À appeler sur [Travail]. */
object Tick {
    fun executer(c: Context, maintenant: LocalDateTime = LocalDateTime.now()) {
        Notifications.canaux(c)
        val r = Stockage.reglages(c)
        val agenda = Stockage.agenda(c)
        // Pas de rappel en retard d'une nuit après un redémarrage.
        val depuis = maxOf(Stockage.dernierPassage(c) ?: maintenant, maintenant.minusHours(1))
        val suivi = if (r.suivi) Logique.eleveSuivi(agenda)?.cours?.let { Logique.suivi(it, maintenant, r.suiviAvant) } else null
        Notifications.suivi(c, suivi, maintenant, r.suiviProf)

        val plusieurs = agenda.eleves.size > 1
        for (eleve in agenda.eleves) {
            val prenom = if (plusieurs) eleve.prenom else ""
            Logique.alertes(eleve.cours.orEmpty(), eleve.devoirs.orEmpty(), r, maintenant)
                .filter { it.moment > depuis && it.moment <= maintenant }
                .sortedBy { it.moment }
                .forEach { Notifications.alerte(c, eleve, prenom, it, maintenant) }
        }
        Stockage.noterPassage(c, maintenant)
        Alarmes.programmer(c, agenda, r, maintenant)
        Widgets.actualiser(c)
        Tuile.actualiser(c)
    }
}

/** « Devoir fait » : coché ici, puis envoyé par l'application ouverte, ou en chargeant le site sans écran. */
fun cocherDevoir(c: Context, fait: Fait) {
    Donnees.fait(c, fait)
    if (!MainActivity.envoyerFaits()) Actualisation.envoyer(c)
}

object Alarmes {
    fun programmer(c: Context, agenda: Agenda, reglages: Reglages, maintenant: LocalDateTime) {
        val gestion = c.getSystemService(AlarmManager::class.java)
        val cours = agenda.eleves.flatMap { it.cours.orEmpty() }
        val prochain = Logique.echeance(agenda, reglages, maintenant)
        poser(gestion, AlarmManager.RTC_WAKEUP, prochain.millis() + 500, intention(c, 1))
        // La barre et le décompte avancent seulement quand le téléphone est déjà éveillé.
        val pas = Logique.rythme(cours, maintenant)
        if (pas != null) poser(gestion, AlarmManager.RTC, maintenant.plusMinutes(pas).millis(), intention(c, 2))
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
        when (intent.action) {
            MASQUER -> Stockage.masquerSuivi(context)
            FAIT -> cocher(context.applicationContext, intent)
            else -> passer(context)
        }
    }

    private fun cocher(c: Context, intent: Intent) {
        val fait = Fait(
            intent.getStringExtra("eleve") ?: return,
            intent.getStringExtra("id") ?: return,
            intent.getStringExtra("jour") ?: return,
        )
        val attente = goAsync()
        Travail.execute {
            try {
                cocherDevoir(c, fait)
            } finally {
                attente.finish()
            }
        }
    }

    companion object {
        const val MASQUER = "io.github.customdirecte.app.MASQUER"
        const val FAIT = "io.github.customdirecte.app.FAIT"
    }
}

/** Redémarrage, mise à jour, changement d'heure : les alarmes sont à reposer. */
class SystemeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Actualisation.planifier(context)
        passer(context)
    }
}
