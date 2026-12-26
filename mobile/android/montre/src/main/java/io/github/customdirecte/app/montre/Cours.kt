package io.github.customdirecte.app.montre

import android.content.Context
import org.json.JSONArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Un cours envoyé par le téléphone (Montre.kt). Les moments sont en millisecondes. */
data class Cours(val titre: String, val salle: String, val debut: Long, val fin: Long, val couleur: String, val court: String = "") {
    /** La matière quand la place manque. */
    val abrege: String get() = court.ifEmpty { titre }
}

object Copie {
    private fun prefs(c: Context) = c.getSharedPreferences("montre", Context.MODE_PRIVATE)

    fun ecrire(c: Context, texte: String) = prefs(c).edit().putString("cours", texte).apply()

    /** Les cours qui ne sont pas finis, dans l'ordre. */
    fun aVenir(c: Context, maintenant: Long = System.currentTimeMillis()): List<Cours> = runCatching {
        val liste = JSONArray(prefs(c).getString("cours", "[]"))
        (0 until liste.length()).map { liste.getJSONObject(it) }
            .map {
                Cours(it.getString("titre"), it.optString("salle"), it.getLong("debut"), it.getLong("fin"), it.optString("couleur"), it.optString("court"))
            }
            .filter { it.fin > maintenant }
            .sortedBy { it.debut }
    }.getOrDefault(emptyList())
}

fun heure(moment: Long): String = SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date(moment))

/** « 10:00 » aujourd'hui, « mar. 08:00 » un autre jour. */
fun quand(moment: Long, maintenant: Long = System.currentTimeMillis()): String {
    val jour = SimpleDateFormat("yyyyMMdd", Locale.FRANCE)
    return if (jour.format(Date(moment)) == jour.format(Date(maintenant))) heure(moment)
    else SimpleDateFormat("EEE HH:mm", Locale.FRANCE).format(Date(moment))
}
