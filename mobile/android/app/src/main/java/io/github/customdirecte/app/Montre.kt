package io.github.customdirecte.app

import android.content.Context
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime

/** Les prochains cours pour la montre Wear OS. Rien d'autre ne part : ni notes ni devoirs. */
object Montre {
    private const val COMBIEN = 20

    fun envoyer(c: Context, agenda: Agenda, maintenant: LocalDateTime = LocalDateTime.now()) {
        // Sans les services Google ou sans montre, l'envoi échoue sans conséquence.
        runCatching {
            val cours = Logique.eleveSuivi(agenda)?.cours.orEmpty()
                .filter { !it.annule && it.fin > maintenant }.sortedBy { it.debut }.take(COMBIEN)
            val liste = JSONArray(
                cours.map {
                    JSONObject().put("titre", it.titre).put("court", it.abrege).put("salle", it.salle)
                        .put("debut", it.debut.millis()).put("fin", it.fin.millis()).put("couleur", it.couleur)
                },
            )
            val demande = PutDataMapRequest.create("/cours")
            demande.dataMap.putString("cours", liste.toString())
            Wearable.getDataClient(c).putDataItem(demande.asPutDataRequest().setUrgent())
        }
    }
}
