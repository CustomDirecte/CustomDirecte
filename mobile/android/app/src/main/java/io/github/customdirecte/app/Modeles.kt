package io.github.customdirecte.app

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/* La copie envoyée par la page (mobile/web/donnees.js). */

data class Cours(
    val id: String,
    val debut: LocalDateTime,
    val fin: LocalDateTime,
    val titre: String,
    val salle: String = "",
    val prof: String = "",
    val annule: Boolean = false,
    val modifie: Boolean = false,
    val couleur: String = "",
    val devoir: Boolean = false,
)

data class Devoir(val id: String, val jour: LocalDate, val matiere: String, val interro: Boolean = false, val fait: Boolean = false)

data class Note(val id: String, val matiere: String, val valeur: String, val sur: String)

/** Une liste `null` n'a encore jamais été lue ; une liste vide l'a été. */
data class Eleve(val id: String, val prenom: String, val cours: List<Cours>?, val devoirs: List<Devoir>?, val notes: List<Note>?)

data class Agenda(val maj: Long, val eleves: List<Eleve>) {
    companion object {
        val VIDE = Agenda(0, emptyList())
        private val HEURE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
        private val LISTES = listOf("cours", "devoirs", "notes")

        fun lire(json: JSONObject) = Agenda(
            json.optLong("maj"),
            json.optJSONArray("eleves").objets().map { e ->
                Eleve(
                    e.optString("id"),
                    e.optString("prenom"),
                    e.optJSONArray("cours")?.lignes(::lireCours),
                    e.optJSONArray("devoirs")?.lignes(::lireDevoir),
                    e.optJSONArray("notes")?.lignes { Note(it.getString("id"), it.optString("matiere"), it.optString("valeur"), it.optString("sur")) },
                )
            },
        )

        /** La copie neuve, complétée par l'ancienne pour ce qui n'a pas pu être lu cette fois. */
        fun fusionner(ancien: JSONObject?, nouveau: JSONObject): JSONObject {
            val fusion = JSONObject(nouveau.toString())
            fusion.remove("type")
            val gardes = ancien?.optJSONArray("eleves").objets().associateBy { it.optString("id") }
            for (eleve in fusion.optJSONArray("eleves").objets()) {
                val avant = gardes[eleve.optString("id")] ?: continue
                for (liste in LISTES) if (eleve.optJSONArray(liste) == null) avant.optJSONArray(liste)?.let { eleve.put(liste, it) }
            }
            return fusion
        }

        private fun lireCours(c: JSONObject) = Cours(
            c.optString("id"),
            LocalDateTime.parse(c.getString("debut"), HEURE),
            LocalDateTime.parse(c.getString("fin"), HEURE),
            c.optString("titre"),
            c.texte("salle"),
            c.texte("prof"),
            c.optBoolean("annule"),
            c.optBoolean("modifie"),
            c.texte("couleur"),
            c.optBoolean("devoir"),
        )

        private fun lireDevoir(d: JSONObject) =
            Devoir(d.getString("id"), LocalDate.parse(d.getString("jour")), d.optString("matiere"), d.optBoolean("interro"), d.optBoolean("fait"))

        private fun JSONObject.texte(cle: String) = if (isNull(cle)) "" else optString(cle)
        private fun JSONArray?.objets(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
        /** Une ligne illisible est ignorée, pas toute la liste. */
        private fun <T> JSONArray.lignes(lire: (JSONObject) -> T) = objets().mapNotNull { runCatching { lire(it) }.getOrNull() }
    }
}

/** Les réglages de la page « Application » (mobile/web/reglages.js). */
data class Reglages(
    val connecte: Boolean = true,
    val fond: Boolean = true,
    val suivi: Boolean = true,
    val notifications: Boolean = true,
    val avant: Int = 0,
    val devoirs: Int = 18,
    val changements: Boolean = true,
    val notes: Boolean = true,
    val valeur: Boolean = false,
) {
    companion object {
        fun lire(json: JSONObject?): Reglages {
            val d = Reglages()
            if (json == null) return d
            return Reglages(
                json.optBoolean("connecte", d.connecte),
                json.optBoolean("fond", d.fond),
                json.optBoolean("suivi", d.suivi),
                json.optBoolean("notifications", d.notifications),
                json.optInt("avant", d.avant),
                json.optInt("devoirs", d.devoirs),
                json.optBoolean("changements", d.changements),
                json.optBoolean("notes", d.notes),
                json.optBoolean("valeur", d.valeur),
            )
        }
    }
}
