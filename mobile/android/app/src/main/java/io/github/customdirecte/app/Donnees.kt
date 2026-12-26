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
        val fusion = Agenda.cocher(Agenda.fusionner(ancienJson, message), Stockage.faits(c))
        val neuf = Agenda.lire(fusion)
        Stockage.ecrireAgenda(c, fusion)

        val r = Stockage.reglages(c)
        if (r.notifications && ancien != null) signaler(c, ancien, neuf, r, maintenant)
        Tick.executer(c, maintenant)
        diffuser(c, Stockage.agenda(c), maintenant)
    }

    private fun signaler(c: Context, ancien: Agenda, neuf: Agenda, r: Reglages, maintenant: LocalDateTime) {
        val silencieux = r.nuit && Logique.deNuit(maintenant)
        val plusieurs = neuf.eleves.size > 1
        for (eleve in neuf.eleves) {
            val avant = ancien.eleves.find { it.id == eleve.id } ?: continue
            val prenom = if (plusieurs) eleve.prenom else ""
            val changements = Logique.changements(avant.cours, eleve.cours.orEmpty(), maintenant)
                .filter { if (it.type == Logique.Type.ANNULE) r.changements else r.salle }
            Notifications.changements(c, prenom, changements, silencieux, maintenant)
            if (r.notes) Notifications.notes(c, eleve, prenom, Logique.nouvellesNotes(avant.notes, eleve.notes.orEmpty()), r.valeur, silencieux)
        }
        // Dans un compte famille, le compteur est celui du compte, répété sur chaque élève : une seule alerte.
        val avecMessages = neuf.eleves.filter { it.messages != null }
        val commun = avecMessages.map { it.messages }.distinct().size == 1
        for (eleve in if (commun) avecMessages.take(1) else avecMessages) {
            val prenom = if (commun || !plusieurs) "" else eleve.prenom
            val hausse = Logique.nouveauxMessages(ancien.eleves.find { it.id == eleve.id }?.messages, eleve.messages)
            if (eleve.messages == 0) Notifications.messagesLus(c, prenom)
            else if (r.messages && hausse > 0) Notifications.messages(c, prenom, hausse, silencieux)
        }
    }

    /** Ce qui ne change qu'avec les données : raccourcis, agenda du téléphone et montre. */
    private fun diffuser(c: Context, agenda: Agenda, maintenant: LocalDateTime) {
        Raccourcis.publier(c, agenda, maintenant)
        AgendaTelephone.synchroniser(c, maintenant)
        Montre.envoyer(c, agenda, maintenant)
    }

    /** « Devoir fait » depuis une notification ou un widget : coché ici tout de suite, puis enregistré sur EcoleDirecte. */
    fun fait(c: Context, fait: Fait, maintenant: LocalDateTime = LocalDateTime.now()) {
        Stockage.ajouterFait(c, fait)
        Stockage.agendaJson(c)?.let { Stockage.ecrireAgenda(c, Agenda.cocher(it, listOf(fait))) }
        val agenda = Stockage.agenda(c)
        agenda.eleves.firstOrNull { it.id == fait.eleve }?.let { eleve ->
            val prenom = if (agenda.eleves.size > 1) eleve.prenom else ""
            Notifications.majDevoirs(c, eleve, prenom, Stockage.reglages(c).weekend)
        }
        Widgets.actualiser(c)
        Raccourcis.publier(c, agenda, maintenant)
    }

    /** À la déconnexion. */
    fun oublier(c: Context) {
        Stockage.effacerAgenda(c)
        Notifications.toutEffacer(c)
        Stockage.oublierFaits(c)
        Widgets.actualiser(c)
        AgendaTelephone.supprimer(c)
        Raccourcis.publier(c, Agenda.VIDE)
        Montre.envoyer(c, Agenda.VIDE)
        Tuile.actualiser(c)
    }
}
