package io.github.customdirecte.app.widgets

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.actionStartActivity
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.currentState
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ColumnScope
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextDecoration
import androidx.glance.text.TextStyle
import io.github.customdirecte.app.Agenda
import io.github.customdirecte.app.Cours
import io.github.customdirecte.app.Eleve
import io.github.customdirecte.app.MainActivity
import io.github.customdirecte.app.Stockage
import kotlinx.coroutines.runBlocking
import android.graphics.Color as Couleur

/* Les réglages de chaque widget, choisis dans ConfigurationActivity. */
object Cles {
    val version = longPreferencesKey("version")
    val eleve = stringPreferencesKey("eleve")
    val apparence = stringPreferencesKey("apparence")
    val couleur = stringPreferencesKey("couleur")
    val opacite = intPreferencesKey("opacite")
    val salle = booleanPreferencesKey("salle")
    val prof = booleanPreferencesKey("prof")
}

val ACCENTS = linkedMapOf(
    "bordeaux" to 0xFFA3133C, "bleu" to 0xFF0044D9, "vert" to 0xFF087F5B,
    "violet" to 0xFF5F3DC4, "orange" to 0xFFC2410C, "noir" to 0xFF1D1F24,
)

data class Options(
    val eleve: String? = null,
    val apparence: String = "auto",
    val couleur: String = "bordeaux",
    val opacite: Int = 100,
    val salle: Boolean = true,
    val prof: Boolean = false,
) {
    companion object {
        fun lire(p: Preferences) = Options(
            p[Cles.eleve], p[Cles.apparence] ?: "auto", p[Cles.couleur] ?: "bordeaux",
            p[Cles.opacite] ?: 100, p[Cles.salle] ?: true, p[Cles.prof] ?: false,
        )
    }
}

class Teintes(private val o: Options) {
    private val accentChoisi = Color(ACCENTS[o.couleur] ?: ACCENTS.getValue("bordeaux"))
    private val alpha = o.opacite / 100f
    private fun selon(clair: Color, sombre: Color) = when (o.apparence) {
        "clair" -> ColorProvider(day = clair, night = clair)
        "sombre" -> ColorProvider(day = sombre, night = sombre)
        else -> ColorProvider(day = clair, night = sombre)
    }
    private val plein = o.apparence == "couleur"
    private fun fixe(c: Color) = ColorProvider(day = c, night = c)

    val fond = if (plein) fixe(accentChoisi.copy(alpha = alpha)) else selon(Color.White.copy(alpha = alpha), Color(0xFF17191E).copy(alpha = alpha))
    val texte = if (plein) fixe(Color.White) else selon(Color(0xFF17191E), Color(0xFFF1F3F5))
    val second = if (plein) fixe(Color(0xFFE9E9EE)) else selon(Color(0xFF5B616E), Color(0xFFADB3BF))
    val accent = if (plein) fixe(Color.White) else selon(accentChoisi, if (o.couleur == "noir") Color(0xFFE9ECEF) else eclaircir(accentChoisi))
    val surligne = if (plein) fixe(Color(0x33FFFFFF)) else selon(Color(0x14000000), Color(0x1FFFFFFF))

    private fun eclaircir(c: Color) = Color(c.red + (1 - c.red) * 0.45f, c.green + (1 - c.green) * 0.45f, c.blue + (1 - c.blue) * 0.45f)
}

val CLE_PAGE = ActionParameters.Key<String>("page")

/** Réglages du widget, élève choisi et fond commun. Relit la copie à chaque dessin. */
@Composable
fun Fond(page: String, contenu: @Composable ColumnScope.(Options, Teintes, Eleve?) -> Unit) {
    val prefs = currentState<Preferences>()
    prefs[Cles.version] // un changement de données redessine le widget
    val options = Options.lire(prefs)
    val teintes = Teintes(options)
    val agenda: Agenda = Stockage.agenda(LocalContext.current)
    val eleve = agenda.eleves.firstOrNull { it.id == options.eleve }
        ?: agenda.eleves.firstOrNull { !it.cours.isNullOrEmpty() }
        ?: agenda.eleves.firstOrNull()
    Column(
        modifier = GlanceModifier.fillMaxSize().appWidgetBackground().background(teintes.fond).cornerRadius(20.dp)
            // Sur une seule rangée, les marges se resserrent pour garder la salle.
            .padding(horizontal = 14.dp, vertical = if (LocalSize.current.height < 90.dp) 5.dp else 10.dp)
            .clickable(actionStartActivity<MainActivity>(actionParametersOf(CLE_PAGE to page))),
    ) { contenu(options, teintes, eleve) }
}

fun style(teinte: androidx.glance.unit.ColorProvider, taille: Int, gras: Boolean = false, barre: Boolean = false) = TextStyle(
    color = teinte, fontSize = taille.sp,
    fontWeight = if (gras) FontWeight.Bold else FontWeight.Normal,
    textDecoration = if (barre) TextDecoration.LineThrough else TextDecoration.None,
)

@Composable
fun Vide(teintes: Teintes, texte: String) {
    Box(modifier = GlanceModifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(texte, style = style(teintes.second, 13))
    }
}

fun lieu(cours: Cours, options: Options) =
    listOfNotNull(cours.salle.takeIf { options.salle && it.isNotEmpty() }, cours.prof.takeIf { options.prof && it.isNotEmpty() })
        .joinToString(" · ")

/** Une ligne de cours : barre de la couleur de la matière, titre, horaire et lieu. */
@Composable
fun Ligne(cours: Cours, options: Options, teintes: Teintes, heures: String, surligne: Boolean = false) {
    val matiere = runCatching { Color(Couleur.parseColor(cours.couleur)) }.getOrNull()
    val fond = if (surligne) GlanceModifier.background(teintes.surligne).cornerRadius(10.dp) else GlanceModifier
    Row(modifier = fond.fillMaxWidth().padding(horizontal = 4.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
        val barre = matiere?.let { ColorProvider(day = it, night = it) } ?: teintes.accent
        Box(modifier = GlanceModifier.width(4.dp).height(30.dp).background(barre).cornerRadius(2.dp)) {}
        Spacer(GlanceModifier.width(8.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(cours.titre, maxLines = 1, style = style(teintes.texte, 13, gras = true, barre = cours.annule))
            val detail = if (cours.annule) "Annulé" else lieu(cours, options)
            Text(listOf(heures, detail).filter { it.isNotEmpty() }.joinToString(" · "), maxLines = 1, style = style(teintes.second, 12))
        }
    }
}

object Widgets {
    /** Redessine tous les widgets posés. Hors du fil principal. */
    fun actualiser(c: Context) {
        runCatching {
            runBlocking {
                val gestion = GlanceAppWidgetManager(c)
                for (widget in listOf<GlanceAppWidget>(ProchainWidget(), JourneeWidget(), DevoirsWidget())) {
                    for (id in gestion.getGlanceIds(widget.javaClass)) {
                        updateAppWidgetState(c, id) { it[Cles.version] = System.currentTimeMillis() }
                        widget.update(c, id)
                    }
                }
            }
        }
    }
}
