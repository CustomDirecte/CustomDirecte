package io.github.customdirecte.app.widgets

import android.appwidget.AppWidgetManager
import android.content.Intent
import android.content.res.ColorStateList
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.datastore.preferences.core.Preferences
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.getAppWidgetState
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.lifecycle.lifecycleScope
import io.github.customdirecte.app.Stockage
import kotlinx.coroutines.launch

private const val COMME = "Comme dans l'application"

/** Réglages d'un widget : élève, apparence, couleur, fond, salle et professeur. */
class ConfigurationActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setTitle("Widget")
        val numero = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val fournisseur = AppWidgetManager.getInstance(this).getAppWidgetInfo(numero)?.provider?.className ?: return finish()
        val widget: GlanceAppWidget = when (fournisseur) {
            ProchainReceiver::class.java.name -> ProchainWidget()
            JourneeReceiver::class.java.name -> JourneeWidget()
            NotesReceiver::class.java.name -> NotesWidget()
            MaJourneeReceiver::class.java.name -> MaJourneeWidget()
            else -> DevoirsWidget()
        }
        // Fermer sans enregistrer garde le widget avec ses réglages précédents.
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, numero))
        lifecycleScope.launch {
            val id = GlanceAppWidgetManager(this@ConfigurationActivity).getGlanceIdBy(numero)
            val actuel = Options.lire(getAppWidgetState(this@ConfigurationActivity, PreferencesGlanceStateDefinition, id))
            val cours = widget is ProchainWidget || widget is JourneeWidget || widget is MaJourneeWidget
            dessiner(actuel, cours) { choix ->
                lifecycleScope.launch {
                    updateAppWidgetState(this@ConfigurationActivity, id) { p ->
                        // « Comme dans l'application » : la clé est retirée.
                        fun <T> poser(cle: Preferences.Key<T>, valeur: T?) {
                            if (valeur == null) {
                                p.remove(cle)
                            } else {
                                p[cle] = valeur
                            }
                        }
                        poser(Cles.eleve, choix.eleve)
                        poser(Cles.apparence, choix.apparence)
                        poser(Cles.couleur, choix.couleur)
                        poser(Cles.opacite, choix.opacite)
                        poser(Cles.salle, choix.salle)
                        poser(Cles.prof, choix.prof)
                        p[Cles.version] = System.currentTimeMillis()
                    }
                    widget.update(this@ConfigurationActivity, id)
                    finish()
                }
            }
        }
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()

    private fun dessiner(actuel: Options, cours: Boolean, enregistrer: (Options) -> Unit) {
        val colonne = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(16), dp(24), dp(24))
        }
        fun titre(texte: String) = colonne.addView(TextView(this).apply {
            text = texte
            textSize = 14f
            setPadding(0, dp(16), 0, dp(4))
        })

        /** Un choix parmi plusieurs ; rend la clé cochée. */
        fun choix(choix: Map<String, String>, cochee: String, teintes: Map<String, Long> = emptyMap()): () -> String {
            val groupe = RadioGroup(this)
            val boutons = choix.map { (cle, nom) ->
                cle to RadioButton(this).apply {
                    id = View.generateViewId()
                    text = nom
                    minHeight = dp(44)
                    teintes[cle]?.let { buttonTintList = ColorStateList.valueOf(it.toInt()) }
                    groupe.addView(this)
                    if (cle == cochee) groupe.check(id)
                }
            }
            colonne.addView(groupe)
            return { boutons.firstOrNull { it.second.id == groupe.checkedRadioButtonId }?.first ?: cochee }
        }

        /** Un choix qui peut aussi suivre l'application : la clé vide. */
        fun libre(noms: Map<String, String>, cochee: String?, teintes: Map<String, Long> = emptyMap()): () -> String? {
            val lire = choix(linkedMapOf("" to COMME) + noms, cochee ?: "", teintes)
            return { lire().ifEmpty { null } }
        }

        fun ouiNon(cochee: Boolean?): () -> Boolean? {
            val lire = libre(linkedMapOf("oui" to "Oui", "non" to "Non"), cochee?.let { if (it) "oui" else "non" })
            return { lire()?.let { it == "oui" } }
        }

        val eleves = Stockage.agenda(this).eleves
        var eleve: (() -> String)? = null
        if (eleves.size > 1) {
            titre("Élève")
            eleve = choix(eleves.associate { it.id to it.prenom }, actuel.eleve ?: eleves.first().id)
        }
        titre("Apparence")
        val apparence = libre(linkedMapOf("auto" to "Comme le téléphone", "clair" to "Clair", "sombre" to "Sombre", "couleur" to "Couleur"), actuel.apparence)
        titre("Couleur")
        val couleur = libre(
            linkedMapOf("matiere" to "Couleur de la matière") + ACCENTS.keys.associateWith { it.replaceFirstChar(Char::uppercase) },
            actuel.couleur, ACCENTS,
        )
        titre("Fond")
        // Les anciennes opacités (80, 55) deviennent les plus proches.
        val fond = actuel.opacite?.let { if (it >= 90) "100" else if (it >= 58) "75" else "40" }
        val opacite = libre(linkedMapOf("100" to "Opaque", "75" to "Léger", "40" to "Transparent"), fond)

        var salle: (() -> Boolean?)? = null
        var prof: (() -> Boolean?)? = null
        if (cours) {
            titre("Salle")
            salle = ouiNon(actuel.salle)
            titre("Professeur")
            prof = ouiNon(actuel.prof)
        }

        colonne.addView(Button(this).apply {
            text = "Enregistrer"
            setOnClickListener {
                enregistrer(
                    Options(
                        eleve?.invoke() ?: actuel.eleve, apparence(), couleur(), opacite()?.toInt(),
                        if (salle == null) actuel.salle else salle?.invoke(),
                        if (prof == null) actuel.prof else prof?.invoke(),
                    ),
                )
            }
        }, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        val defilement = ScrollView(this).apply { addView(colonne) }
        setContentView(defilement)
        ViewCompat.setOnApplyWindowInsetsListener(defilement) { v, insets ->
            val bords = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bords.left, bords.top, bords.right, bords.bottom)
            insets
        }
    }
}
