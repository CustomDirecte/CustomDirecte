package io.github.customdirecte.app.widgets

import android.appwidget.AppWidgetManager
import android.content.Intent
import android.content.res.ColorStateList
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.getAppWidgetState
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.lifecycle.lifecycleScope
import io.github.customdirecte.app.Stockage
import kotlinx.coroutines.launch

/** Réglages d'un widget : élève, apparence, couleur, transparence, salle et professeur. */
class ConfigurationActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setTitle("Widget")
        val numero = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val fournisseur = AppWidgetManager.getInstance(this).getAppWidgetInfo(numero)?.provider?.className ?: return finish()
        val widget: GlanceAppWidget = when (fournisseur) {
            ProchainReceiver::class.java.name -> ProchainWidget()
            JourneeReceiver::class.java.name -> JourneeWidget()
            else -> DevoirsWidget()
        }
        // Fermer sans enregistrer garde le widget avec ses réglages précédents.
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, numero))
        lifecycleScope.launch {
            val id = GlanceAppWidgetManager(this@ConfigurationActivity).getGlanceIdBy(numero)
            val actuel = Options.lire(getAppWidgetState(this@ConfigurationActivity, PreferencesGlanceStateDefinition, id))
            dessiner(actuel, widget is DevoirsWidget) { choix ->
                lifecycleScope.launch {
                    updateAppWidgetState(this@ConfigurationActivity, id) { p ->
                        choix.eleve?.let { p[Cles.eleve] = it }
                        p[Cles.apparence] = choix.apparence
                        p[Cles.couleur] = choix.couleur
                        p[Cles.opacite] = choix.opacite
                        p[Cles.salle] = choix.salle
                        p[Cles.prof] = choix.prof
                        p[Cles.version] = System.currentTimeMillis()
                    }
                    widget.update(this@ConfigurationActivity, id)
                    finish()
                }
            }
        }
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()

    private fun dessiner(actuel: Options, devoirs: Boolean, enregistrer: (Options) -> Unit) {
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

        val eleves = Stockage.agenda(this).eleves
        var eleve: (() -> String)? = null
        if (eleves.size > 1) {
            titre("Élève")
            eleve = choix(eleves.associate { it.id to it.prenom }, actuel.eleve ?: eleves.first().id)
        }
        titre("Apparence")
        val apparence = choix(linkedMapOf("auto" to "Comme le téléphone", "clair" to "Clair", "sombre" to "Sombre", "couleur" to "Couleur"), actuel.apparence)
        titre("Couleur")
        val couleur = choix(ACCENTS.keys.associateWith { it.replaceFirstChar(Char::uppercase) }, actuel.couleur, ACCENTS)
        titre("Fond")
        val opacite = choix(linkedMapOf("100" to "Opaque", "80" to "Léger", "55" to "Transparent"), actuel.opacite.toString())

        fun case(texte: String, cochee: Boolean) = CheckBox(this).apply {
            text = texte
            isChecked = cochee
            minHeight = dp(44)
            colonne.addView(this)
        }
        val salle = if (devoirs) null else case("Salle", actuel.salle)
        val prof = if (devoirs) null else case("Professeur", actuel.prof)

        colonne.addView(Button(this).apply {
            text = "Enregistrer"
            setOnClickListener {
                enregistrer(
                    Options(
                        eleve?.invoke() ?: actuel.eleve, apparence(), couleur(), opacite().toInt(),
                        salle?.isChecked ?: actuel.salle, prof?.isChecked ?: actuel.prof,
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
