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
    val court: String = "",
) {
    /** La matière quand la place manque. */
    val abrege: String get() = court.ifEmpty { titre }
}

data class Devoir(
    val id: String,
    val jour: LocalDate,
    val matiere: String,
    val interro: Boolean = false,
    val fait: Boolean = false,
    val court: String = "",
) {
    val abrege: String get() = court.ifEmpty { matiere }
}

data class Note(
    val id: String,
    val matiere: String,
    val valeur: String,
    val sur: String,
    val saisie: String = "",
    val court: String = "",
) {
    val abrege: String get() = court.ifEmpty { matiere }
}

/** Un devoir coché depuis une notification ou un widget, à enregistrer sur EcoleDirecte. */
data class Fait(val eleve: String, val id: String, val jour: String) {
    fun json(): JSONObject = JSONObject().put("eleve", eleve).put("id", id).put("jour", jour)
}

/** Une liste `null` n'a encore jamais été lue ; une liste vide l'a été. */
data class Eleve(
    val id: String,
    val prenom: String,
    val cours: List<Cours>?,
    val devoirs: List<Devoir>?,
    val notes: List<Note>?,
    /** Le compte a le droit de cocher ses devoirs (un parent ne l'a pas). */
    val cochable: Boolean = false,
    /** Messages non lus ; `null` quand on ne sait pas. */
    val messages: Int? = null,
)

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
                    e.optJSONArray("notes")?.lignes(::lireNote),
                    e.optBoolean("cochable"),
                    if (e.isNull("messages")) null else e.optInt("messages"),
                )
            },
        )

        /** Marque faits, dans la copie, les devoirs cochés que le site n'a pas encore enregistrés. */
        fun cocher(copie: JSONObject, faits: List<Fait>): JSONObject {
            for (eleve in copie.optJSONArray("eleves").objets()) {
                val ids = faits.filter { it.eleve == eleve.optString("id") }.mapTo(HashSet()) { it.id }
                for (devoir in eleve.optJSONArray("devoirs").objets()) if (devoir.optString("id") in ids) devoir.put("fait", true)
            }
            return copie
        }

        /** La copie neuve, complétée par l'ancienne pour ce qui n'a pas pu être lu cette fois. */
        fun fusionner(ancien: JSONObject?, nouveau: JSONObject): JSONObject {
            val fusion = JSONObject(nouveau.toString())
            fusion.remove("type")
            val gardes = ancien?.optJSONArray("eleves").objets().associateBy { it.optString("id") }
            for (eleve in fusion.optJSONArray("eleves").objets()) {
                val avant = gardes[eleve.optString("id")] ?: continue
                for (liste in LISTES) if (eleve.optJSONArray(liste) == null) avant.optJSONArray(liste)?.let { eleve.put(liste, it) }
                if (eleve.isNull("messages") && !avant.isNull("messages")) eleve.put("messages", avant.optInt("messages"))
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
            c.texte("court"),
        )

        private fun lireDevoir(d: JSONObject) = Devoir(
            d.getString("id"), LocalDate.parse(d.getString("jour")), d.optString("matiere"),
            d.optBoolean("interro"), d.optBoolean("fait"), d.texte("court"),
        )

        private fun lireNote(n: JSONObject) =
            Note(n.getString("id"), n.optString("matiere"), n.optString("valeur"), n.optString("sur"), n.texte("saisie"), n.texte("court"))

        private fun JSONObject.texte(cle: String) = if (isNull(cle)) "" else optString(cle)
        private fun JSONArray?.objets(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
        /** Une ligne illisible est ignorée, pas toute la liste. */
        private fun <T> JSONArray.lignes(lire: (JSONObject) -> T) = objets().mapNotNull { runCatching { lire(it) }.getOrNull() }
    }
}

/** Les réglages communs des widgets ; un widget posé peut choisir autre chose pour lui. */
data class ReglagesWidgets(
    val apparence: String = "auto",
    /** « matiere » ou `#rrggbb`. */
    val accent: String = "matiere",
    /** Opacité du fond, en %. */
    val fond: Int = 100,
    val salle: Boolean = true,
    val prof: Boolean = true,
    val texte: String = "normal",
    val valeur: Boolean = false,
)

/** Les réglages de la page « Application » (mobile/web/reglages.js). */
data class Reglages(
    val connecte: Boolean = true,
    val fond: Boolean = true,
    val agenda: Boolean = false,
    val suivi: Boolean = true,
    val suiviAvant: Int = 30,
    val suiviProf: Boolean = true,
    val notifications: Boolean = true,
    val avant: Int = 0,
    val reveil: Int = 0,
    val matin: Int = 7,
    val devoirs: Int = 18,
    val controles: Int = 2,
    val changements: Boolean = true,
    val salle: Boolean = true,
    val notes: Boolean = true,
    val valeur: Boolean = false,
    val messages: Boolean = true,
    val nuit: Boolean = true,
    val weekend: Boolean = false,
    val widgets: ReglagesWidgets = ReglagesWidgets(),
) {
    companion object {
        fun lire(json: JSONObject?): Reglages {
            val d = Reglages()
            if (json == null) return d
            val w = json.optJSONObject("widgets") ?: JSONObject()
            val dw = d.widgets
            fun heure(cle: String, defaut: Int) = json.optInt(cle, defaut).coerceIn(0, 23)
            return Reglages(
                connecte = json.optBoolean("connecte", d.connecte),
                fond = json.optBoolean("fond", d.fond),
                agenda = json.optBoolean("agenda", d.agenda),
                suivi = json.optBoolean("suivi", d.suivi),
                suiviAvant = json.optInt("suiviAvant", d.suiviAvant),
                suiviProf = json.optBoolean("suiviProf", d.suiviProf),
                notifications = json.optBoolean("notifications", d.notifications),
                avant = json.optInt("avant", d.avant),
                reveil = json.optInt("reveil", d.reveil),
                matin = heure("matin", d.matin),
                devoirs = heure("devoirs", d.devoirs),
                controles = json.optInt("controles", d.controles),
                changements = json.optBoolean("changements", d.changements),
                salle = json.optBoolean("salle", d.salle),
                notes = json.optBoolean("notes", d.notes),
                valeur = json.optBoolean("valeur", d.valeur),
                messages = json.optBoolean("messages", d.messages),
                nuit = json.optBoolean("nuit", d.nuit),
                weekend = json.optBoolean("weekend", d.weekend),
                widgets = ReglagesWidgets(
                    apparence = w.optString("apparence", dw.apparence),
                    accent = w.optString("accent", dw.accent),
                    fond = w.optInt("fond", dw.fond).coerceIn(0, 100),
                    salle = w.optBoolean("salle", dw.salle),
                    prof = w.optBoolean("prof", dw.prof),
                    texte = w.optString("texte", dw.texte),
                    valeur = w.optBoolean("valeur", dw.valeur),
                ),
            )
        }
    }
}
