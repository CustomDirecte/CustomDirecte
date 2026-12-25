package io.github.customdirecte.app

import android.content.Context
import io.github.customdirecte.app.widgets.Widgets
import org.json.JSONObject
import java.time.LocalDateTime

/** La copie neuve arrive : ce qui a changé est signalé, puis tout est remis à jour. À appeler sur [Travail]. */
object Donnees {
    fun recevoir(c: Context, message: JSONObject, maintenant: LocalDateTime = LocalDateTime.now()) {
        val ancienJson = Stockage.agendaJson(c)
        val ancien = ancienJson?.let { runCatching { Agenda.lire(it) }.getOrNull() }
        val fusion = Agenda.fusionner(ancienJson, message)
        val neuf = Agenda.lire(fusion)
        Stockage.ecrireAgenda(c, fusion)

        val r = Stockage.reglages(c)
        if (r.notifications && ancien != null) {
            for (eleve in neuf.eleves) {
                val avant = ancien.eleves.find { it.id == eleve.id } ?: continue
                val prenom = if (neuf.eleves.size > 1) eleve.prenom else ""
                if (r.changements) Notifications.changements(c, prenom, Logique.changements(avant.cours, eleve.cours.orEmpty(), maintenant))
                if (r.notes) Notifications.notes(c, prenom, Logique.nouvellesNotes(avant.notes, eleve.notes.orEmpty()), r.valeur)
            }
        }
        Tick.executer(c, maintenant)
    }

    /** À la déconnexion. */
    fun oublier(c: Context) {
        Stockage.effacerAgenda(c)
        Notifications.toutEffacer(c)
        Widgets.actualiser(c)
    }
}
