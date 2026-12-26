package io.github.customdirecte.app.montre

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable

/** Le cours en cours ou le prochain, puis les suivants. */
class MontreActivity : Activity() {
    override fun onResume() {
        super.onResume()
        dessiner()
        // Une copie envoyée avant l'installation de la montre.
        Wearable.getDataClient(this).dataItems.addOnSuccessListener { elements ->
            elements.firstOrNull { it.uri.path == "/cours" }
                ?.let { Copie.ecrire(this, DataMapItem.fromDataItem(it).dataMap.getString("cours", "[]")) }
            elements.release()
            dessiner()
        }
    }

    private fun texte(contenu: String, taille: Float, couleur: Int = Color.WHITE) = TextView(this).apply {
        text = contenu
        textSize = taille
        setTextColor(couleur)
        gravity = Gravity.CENTER
    }

    private fun dessiner() {
        val colonne = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            // La marge tient compte des bords ronds.
            val bord = resources.displayMetrics.widthPixels / 9
            setPadding(bord, bord * 2, bord, bord * 2)
        }
        val maintenant = System.currentTimeMillis()
        val cours = Copie.aVenir(this, maintenant)
        val premier = cours.firstOrNull()
        if (premier == null) colonne.addView(texte("Aucun cours à venir", 16f))
        else {
            val gris = Color.rgb(170, 170, 170)
            val accent = runCatching { Color.parseColor(premier.couleur) }.getOrDefault(Color.rgb(254, 144, 163))
            val enCours = premier.debut <= maintenant
            colonne.addView(texte(if (enCours) "En cours" else quand(premier.debut, maintenant), 12f, gris))
            colonne.addView(texte(premier.titre, 18f, accent))
            colonne.addView(texte(listOf(premier.salle, if (enCours) "jusqu'à ${heure(premier.fin)}" else "").filter { it.isNotEmpty() }.joinToString(" · "), 14f))
            cours.drop(1).take(5).forEach {
                colonne.addView(texte("\n${quand(it.debut, maintenant)} · ${it.salle}".trimEnd(' ', '·'), 11f, gris))
                colonne.addView(texte(it.abrege, 14f))
            }
        }
        setContentView(ScrollView(this).apply { setBackgroundColor(Color.BLACK); isFillViewport = true; addView(colonne) })
    }
}
