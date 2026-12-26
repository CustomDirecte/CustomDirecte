package io.github.customdirecte.app

import android.app.Notification
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.content.pm.ShortcutManagerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/**
 * Données fictives autour de l'heure présente, puis leurs notifications :
 * `adb shell am broadcast -n io.github.customdirecte.app/.DemoReceiver`
 * Avec `--ez agenda true`, les cours vont aussi dans l'agenda ; avec `--es fait 1`, le devoir 1 est coché.
 */
class DemoReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val c = context.applicationContext
        val attente = goAsync()
        val fait = intent.getStringExtra("fait")
        val agenda = intent.getBooleanExtra("agenda", false)
        Travail.execute {
            try {
                if (fait != null) {
                    Donnees.fait(c, Fait("42", fait, LocalDate.now().plusDays(1).toString()))
                } else {
                    Demo.remplir(c, agenda)
                }
                Log.i("cd-essai", "raccourcis=" + ShortcutManagerCompat.getDynamicShortcuts(c).joinToString { it.shortLabel.toString() })
                Log.i("cd-essai", "en attente=" + Stockage.faits(c).map { it.id })
            } finally {
                attente.finish()
            }
        }
    }
}

private object Demo {
    private val HEURE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
    private class Matiere(val titre: String, val court: String, val salle: String, val prof: String, val couleur: String)
    private val MATIERES = listOf(
        Matiere("Mathématiques", "Maths", "A03", "M. MARTIN", "#257de0"),
        Matiere("Anglais LV1", "Anglais", "L02", "Mrs SMITH", "#9c36b5"),
        Matiere("Histoire-géographie", "Hist.-géo", "C21", "Mme BERNARD", "#c08000"),
        Matiere("Physique-chimie", "Phys.-ch.", "Labo 1", "M. PETIT", "#0ca678"),
        Matiere("Français", "Français", "B12", "Mme DUPONT", "#d6336c"),
        Matiere("EPS", "EPS", "Gymnase", "M. LEROY", "#5c940d"),
    )

    private fun cours(rang: Int, debut: LocalDateTime, minutes: Long): JSONObject {
        val m = MATIERES[Math.floorMod(rang, MATIERES.size)]
        return JSONObject().put("id", "demo$rang").put("debut", debut.format(HEURE)).put("fin", debut.plusMinutes(minutes).format(HEURE))
            .put("titre", m.titre).put("court", m.court).put("salle", m.salle).put("prof", m.prof).put("couleur", m.couleur).put("annule", false)
    }

    private fun devoir(id: Int, jour: LocalDate, rang: Int, interro: Boolean = false) =
        JSONObject().put("id", "$id").put("jour", jour.toString()).put("matiere", MATIERES[rang].titre).put("court", MATIERES[rang].court)
            .put("interro", interro).put("fait", false)

    private fun note(id: Int, rang: Int, valeur: String, saisie: LocalDate) =
        JSONObject().put("id", "$id").put("matiere", MATIERES[rang].titre).put("court", MATIERES[rang].court)
            .put("valeur", valeur).put("sur", "20").put("saisie", saisie.toString())

    fun remplir(c: Context, agenda: Boolean) {
        val maintenant = LocalDateTime.now().truncatedTo(ChronoUnit.MINUTES)
        val aujourdhui = maintenant.toLocalDate()
        // Un cours en cours depuis vingt minutes, d'autres ensuite, et la journée de demain.
        val lesCours = JSONArray()
        lesCours.put(cours(0, maintenant.minusMinutes(20), 55))
        lesCours.put(cours(1, maintenant.plusMinutes(40), 55))
        lesCours.put(cours(2, maintenant.plusMinutes(100), 55))
        for (rang in 0..3) lesCours.put(cours(10 + rang, aujourdhui.plusDays(1).atTime(8 + rang, 0), 55))
        val lesDevoirs = JSONArray()
            .put(devoir(1, aujourdhui.plusDays(1), 0, interro = true))
            .put(devoir(2, aujourdhui.plusDays(1), 1))
            .put(devoir(3, aujourdhui.plusDays(3), 2))
            .put(devoir(4, aujourdhui.plusDays(4), 4))
            .put(devoir(5, aujourdhui.plusDays(2), 3, interro = true))
        val lesNotes = JSONArray().put(note(1, 4, "13", aujourdhui.minusDays(3)))
        var messages = 1
        fun message() = JSONObject().put("maj", System.currentTimeMillis()).put(
            "eleves",
            JSONArray().put(
                JSONObject().put("id", "42").put("prenom", "Camille").put("cochable", true).put("messages", messages)
                    .put("cours", lesCours).put("devoirs", lesDevoirs).put("notes", lesNotes),
            ),
        )

        Stockage.ecrireReglages(
            c,
            JSONObject().put("avant", 10).put("valeur", true).put("agenda", agenda).put("widgets", JSONObject().put("valeur", true)),
        )
        Stockage.effacerAgenda(c)
        Stockage.oublierFaits(c)
        Donnees.recevoir(c, JSONObject(message().toString()))
        // Une deuxième lecture : un cours de demain annulé, un autre changé de salle, une note et deux messages en plus.
        lesCours.getJSONObject(3).put("annule", true)
        lesCours.getJSONObject(4).put("salle", "B07")
        lesNotes.put(note(2, 0, "16,5", aujourdhui))
        messages = 3
        Donnees.recevoir(c, JSONObject(message().toString()))

        val eleve = Stockage.agenda(c).eleves.first()
        val cours = eleve.cours!!
        val devoirs = eleve.devoirs!!
        Notifications.rappel(c, "", cours[1])
        Notifications.resume(c, "", cours.filter { it.debut.toLocalDate() == aujourdhui }, devoirs.filter { it.jour == aujourdhui })
        Notifications.alerte(
            c, eleve, "",
            Logique.Alerte(maintenant, Logique.Sorte.CONTROLE, aujourdhui.plusDays(2), devoirs = devoirs.filter { it.id == "5" }),
            maintenant,
        )
        Notifications.devoirs(c, eleve, "", devoirs.filter { it.jour == aujourdhui.plusDays(1) }, aujourdhui)
        promotion(c)
    }

    /** Ce qu'Android 16 pense du suivi comme « Live Update », dans le journal. */
    private fun promotion(c: Context) {
        if (Build.VERSION.SDK_INT < 36) return
        val gestion = c.getSystemService(NotificationManager::class.java)
        val suivi = gestion.activeNotifications.firstOrNull { it.id == 1 }?.notification
        Log.i(
            "cd-essai",
            "live update : autorisées=${gestion.canPostPromotedNotifications()} " +
                "admissible=${suivi?.hasPromotableCharacteristics()} drapeaux=${suivi?.flags} " +
                "demandée=${suivi?.extras?.getBoolean("android.requestPromotedOngoing")} " +
                "style=${suivi?.extras?.getString("android.template")} android=${Build.VERSION.SDK_INT_FULL}",
        )
        if (suivi == null) return
        // Pour comprendre un refus : ce que le système répond à des variantes de la même notification.
        fun essai(nom: String, changer: (Notification.Builder) -> Unit) {
            val variante = Notification.Builder.recoverBuilder(c, suivi).also(changer).build()
            Log.i("cd-essai", "live update, $nom : admissible=${variante.hasPromotableCharacteristics()}")
        }
        essai("sans style") { it.style = null }
        essai("colorée") { it.setColorized(true) }
    }
}
