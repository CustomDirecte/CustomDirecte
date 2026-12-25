package io.github.customdirecte.app

import android.app.Notification
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/**
 * Données fictives autour de l'heure présente, puis leurs notifications :
 * `adb shell am broadcast -n io.github.customdirecte.app/.DemoReceiver`
 */
class DemoReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val c = context.applicationContext
        val attente = goAsync()
        Travail.execute {
            try {
                Demo.remplir(c)
            } finally {
                attente.finish()
            }
        }
    }
}

private object Demo {
    private val HEURE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
    private val MATIERES = listOf(
        listOf("Mathématiques", "A03", "M. MARTIN", "#257de0"), listOf("Anglais LV1", "L02", "Mrs SMITH", "#9c36b5"),
        listOf("Histoire-géographie", "C21", "Mme BERNARD", "#c08000"), listOf("Physique-chimie", "Labo 1", "M. PETIT", "#0ca678"),
        listOf("Français", "B12", "Mme DUPONT", "#d6336c"), listOf("EPS", "Gymnase", "M. LEROY", "#5c940d"),
    )

    private fun cours(rang: Int, debut: LocalDateTime, minutes: Long): JSONObject {
        val (titre, salle, prof, couleur) = MATIERES[Math.floorMod(rang, MATIERES.size)]
        return JSONObject().put("id", "demo$rang").put("debut", debut.format(HEURE)).put("fin", debut.plusMinutes(minutes).format(HEURE))
            .put("titre", titre).put("salle", salle).put("prof", prof).put("couleur", couleur).put("annule", false)
    }

    private fun devoir(id: Int, jour: LocalDate, matiere: String, interro: Boolean = false) =
        JSONObject().put("id", "$id").put("jour", jour.toString()).put("matiere", matiere).put("interro", interro).put("fait", false)

    private fun note(id: Int, matiere: String, valeur: String) =
        JSONObject().put("id", "$id").put("matiere", matiere).put("valeur", valeur).put("sur", "20")

    fun remplir(c: Context) {
        val maintenant = LocalDateTime.now().truncatedTo(ChronoUnit.MINUTES)
        val aujourdhui = maintenant.toLocalDate()
        // Un cours en cours depuis vingt minutes, d'autres ensuite, et la journée de demain.
        val lesCours = JSONArray()
        lesCours.put(cours(0, maintenant.minusMinutes(20), 55))
        lesCours.put(cours(1, maintenant.plusMinutes(40), 55))
        lesCours.put(cours(2, maintenant.plusMinutes(100), 55))
        for (rang in 0..3) lesCours.put(cours(10 + rang, aujourdhui.plusDays(1).atTime(8 + rang, 0), 55))
        val lesDevoirs = JSONArray()
            .put(devoir(1, aujourdhui.plusDays(1), "Mathématiques", interro = true))
            .put(devoir(2, aujourdhui.plusDays(1), "Anglais LV1"))
            .put(devoir(3, aujourdhui.plusDays(3), "Histoire-géographie"))
            .put(devoir(4, aujourdhui.plusDays(4), "Français"))
        val lesNotes = JSONArray().put(note(1, "Français", "13"))
        fun message() = JSONObject().put("maj", System.currentTimeMillis()).put(
            "eleves",
            JSONArray().put(JSONObject().put("id", "42").put("prenom", "Camille").put("cours", lesCours).put("devoirs", lesDevoirs).put("notes", lesNotes)),
        )

        Stockage.ecrireReglages(c, JSONObject().put("avant", 10).put("valeur", true))
        Stockage.effacerAgenda(c)
        Donnees.recevoir(c, JSONObject(message().toString()))
        // Une deuxième lecture : un cours de demain annulé, un autre changé de salle, une note en plus.
        lesCours.getJSONObject(3).put("annule", true)
        lesCours.getJSONObject(4).put("salle", "B07")
        lesNotes.put(note(2, "Mathématiques", "16,5"))
        Donnees.recevoir(c, JSONObject(message().toString()))

        val agenda = Stockage.agenda(c)
        val eleve = agenda.eleves.first()
        Notifications.rappel(c, "", eleve.cours!![1])
        Notifications.devoirs(c, "", Logique.devoirsPourDemain(eleve.devoirs!!, aujourdhui))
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
