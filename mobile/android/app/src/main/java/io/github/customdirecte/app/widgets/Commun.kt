package io.github.customdirecte.app.widgets

import android.content.Context
import android.os.Build
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.Action
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.actionStartActivity
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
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
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextDecoration
import androidx.glance.text.TextStyle
import io.github.customdirecte.app.Agenda
import io.github.customdirecte.app.Cours
import io.github.customdirecte.app.Devoir
import io.github.customdirecte.app.Eleve
import io.github.customdirecte.app.Fait
import io.github.customdirecte.app.Logique
import io.github.customdirecte.app.MainActivity
import io.github.customdirecte.app.R
import io.github.customdirecte.app.ReglagesWidgets
import io.github.customdirecte.app.Stockage
import io.github.customdirecte.app.Travail
import io.github.customdirecte.app.cocherDevoir
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import java.time.LocalDateTime

/* Les réglages de chaque widget, choisis dans ConfigurationActivity. Une clé absente suit ceux de l'application. */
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
private const val DEFAUT = 0xFFA3133C

/** Ce qu'un widget posé choisit pour lui ; `null` : comme dans l'application. */
data class Options(
    val eleve: String? = null,
    val apparence: String? = null,
    /** « matiere » ou une clé de [ACCENTS]. */
    val couleur: String? = null,
    val opacite: Int? = null,
    val salle: Boolean? = null,
    val prof: Boolean? = null,
) {
    companion object {
        fun lire(p: Preferences) = Options(
            p[Cles.eleve], p[Cles.apparence], p[Cles.couleur], p[Cles.opacite], p[Cles.salle], p[Cles.prof],
        )
    }
}

/** L'allure d'un widget : ses choix, sinon ceux de l'application. */
data class Allure(
    val apparence: String,
    /** `null` : la couleur de chaque matière. */
    val accent: Long?,
    val opacite: Int,
    val salle: Boolean,
    val prof: Boolean,
    val echelle: Float,
    val valeur: Boolean,
) {
    companion object {
        fun de(o: Options, w: ReglagesWidgets): Allure {
            val couleur = o.couleur
            return Allure(
                apparence = o.apparence ?: w.apparence,
                accent = if (couleur == null) Logique.hexa(w.accent) else ACCENTS[couleur],
                opacite = o.opacite ?: w.fond,
                salle = o.salle ?: w.salle,
                prof = o.prof ?: w.prof,
                echelle = if (w.texte == "grand") 1.15f else 1f,
                valeur = w.valeur,
            )
        }
    }
}

/** `dominante` : la couleur de la matière du moment, pour l'apparence « Couleur ». */
class Teintes(private val a: Allure, dominante: Long) {
    private val plein = a.apparence == "couleur"
    private val alpha = a.opacite / 100f
    private fun selon(clair: Color, sombre: Color) = when (a.apparence) {
        "clair" -> ColorProvider(day = clair, night = clair)
        "sombre" -> ColorProvider(day = sombre, night = sombre)
        else -> ColorProvider(day = clair, night = sombre)
    }
    private fun fixe(c: Color) = ColorProvider(day = c, night = c)

    val fond = if (plein) fixe(assombrir(Color(a.accent ?: dominante)).copy(alpha = alpha))
    else selon(Color.White.copy(alpha = alpha), Color(0xFF17191E).copy(alpha = alpha))
    val texte = if (plein) fixe(Color.White) else selon(Color(0xFF17191E), Color(0xFFF1F3F5))
    val second = if (plein) fixe(Color(0xFFE9E9EE)) else selon(Color(0xFF5B616E), Color(0xFFADB3BF))
    /** Cours passés ou annulés. */
    val pale = if (plein) fixe(Color(0xB3FFFFFF)) else selon(Color(0xFF9AA0AC), Color(0xFF6E7480))
    val surligne = if (plein) fixe(Color(0x33FFFFFF)) else selon(Color(0x14000000), Color(0x1FFFFFFF))
    val accent = matiere("")

    /** La couleur d'une matière, ou celle choisie pour tout. */
    fun matiere(couleur: String): androidx.glance.unit.ColorProvider {
        if (plein) return fixe(Color.White)
        val teinte = Color(a.accent ?: Logique.hexa(couleur) ?: DEFAUT)
        return selon(teinte, eclaircir(teinte))
    }

    private fun eclaircir(c: Color) = Color(c.red + (1 - c.red) * 0.45f, c.green + (1 - c.green) * 0.45f, c.blue + (1 - c.blue) * 0.45f)
    /** Le texte blanc reste lisible sur une couleur claire. */
    private fun assombrir(c: Color) =
        if (0.299f * c.red + 0.587f * c.green + 0.114f * c.blue > 0.55f) Color(c.red * 0.65f, c.green * 0.65f, c.blue * 0.65f) else c
}

val CLE_PAGE = ActionParameters.Key<String>("page")
private val CLE_ELEVE = ActionParameters.Key<String>("eleve")
private val CLE_DEVOIR = ActionParameters.Key<String>("devoir")
private val CLE_JOUR = ActionParameters.Key<String>("jour")

/** Toucher ouvre la page concernée. */
fun ouvrir(page: String): Action = actionStartActivity<MainActivity>(actionParametersOf(CLE_PAGE to page))

/** Les coins du système à partir d'Android 12. */
private fun GlanceModifier.coins(): GlanceModifier =
    if (Build.VERSION.SDK_INT >= 31) cornerRadius(android.R.dimen.system_app_widget_background_radius) else cornerRadius(20.dp)

/** Réglages du widget, élève choisi et fond commun. Relit la copie à chaque dessin. */
@Composable
fun Fond(page: String, contenu: @Composable ColumnScope.(Allure, Teintes, Eleve?) -> Unit) {
    val prefs = currentState<Preferences>()
    prefs[Cles.version] // un changement de données redessine le widget
    val options = Options.lire(prefs)
    val contexte = LocalContext.current
    val allure = Allure.de(options, Stockage.reglages(contexte).widgets)
    val agenda: Agenda = Stockage.agenda(contexte)
    val eleve = agenda.eleves.firstOrNull { it.id == options.eleve }
        ?: agenda.eleves.firstOrNull { !it.cours.isNullOrEmpty() }
        ?: agenda.eleves.firstOrNull()
    val dominante = Logique.prochain(eleve?.cours.orEmpty(), LocalDateTime.now())?.let { Logique.hexa(it.couleur) } ?: DEFAUT
    val teintes = Teintes(allure, dominante)
    Column(
        modifier = GlanceModifier.fillMaxSize().appWidgetBackground().background(teintes.fond).coins()
            // Sur une seule rangée, les marges se resserrent pour garder la salle.
            .padding(horizontal = 12.dp, vertical = if (LocalSize.current.height < 90.dp) 5.dp else 10.dp)
            .clickable(ouvrir(page)),
    ) { contenu(allure, teintes, eleve) }
}

fun Allure.style(teinte: androidx.glance.unit.ColorProvider, taille: Int, gras: Boolean = false, barre: Boolean = false) = TextStyle(
    color = teinte, fontSize = (taille * echelle).sp,
    fontWeight = if (gras) FontWeight.Bold else FontWeight.Normal,
    textDecoration = if (barre) TextDecoration.LineThrough else TextDecoration.None,
)

@Composable
fun Vide(allure: Allure, teintes: Teintes, texte: String) {
    Box(modifier = GlanceModifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(texte, style = allure.style(teintes.second, 13))
    }
}

/** En tête d'une liste : son nom, puis un compte. */
@Composable
fun Entete(allure: Allure, teintes: Teintes, titre: String, compte: String = "") {
    Row(modifier = GlanceModifier.fillMaxWidth().padding(bottom = 4.dp)) {
        Text(titre, maxLines = 1, style = allure.style(teintes.accent, 13, gras = true), modifier = GlanceModifier.defaultWeight())
        if (compte.isNotEmpty()) Text(compte, maxLines = 1, style = allure.style(teintes.second, 12))
    }
}

fun lieu(cours: Cours, allure: Allure) =
    listOfNotNull(cours.salle.takeIf { allure.salle && it.isNotEmpty() }, cours.prof.takeIf { allure.prof && it.isNotEmpty() })
        .joinToString(" · ")

/** Le point à la couleur de la matière. */
@Composable
fun Point(couleur: androidx.glance.unit.ColorProvider, taille: Int = 8) {
    Box(modifier = GlanceModifier.size(taille.dp).background(couleur).cornerRadius((taille / 2).dp)) {}
}

/** Le rond à cocher d'un devoir ; le point de la matière si le compte ne peut pas cocher. */
@Composable
fun Rond(teintes: Teintes, eleve: Eleve, devoir: Devoir) {
    val couleur = teintes.matiere(Logique.couleur(eleve.cours.orEmpty(), devoir.matiere, devoir.court))
    if (!eleve.cochable) {
        Box(modifier = GlanceModifier.size(28.dp), contentAlignment = Alignment.Center) { Point(couleur) }
        return
    }
    Image(
        provider = ImageProvider(R.drawable.rond),
        contentDescription = "Devoir fait",
        colorFilter = ColorFilter.tint(couleur),
        modifier = GlanceModifier.size(28.dp).padding(4.dp).clickable(
            actionRunCallback<CocherDevoir>(
                actionParametersOf(CLE_ELEVE to eleve.id, CLE_DEVOIR to devoir.id, CLE_JOUR to devoir.jour.toString()),
            ),
        ),
    )
}

/** Une ligne de devoir : rond, matière, date éventuelle et badge « Contrôle ». */
@Composable
fun LigneDevoir(allure: Allure, teintes: Teintes, eleve: Eleve, devoir: Devoir, date: String = "") {
    Row(
        modifier = GlanceModifier.fillMaxWidth().padding(vertical = 2.dp).clickable(ouvrir("CAHIER_DE_TEXTES")),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Rond(teintes, eleve, devoir)
        Spacer(GlanceModifier.width(6.dp))
        // Étroit, avec une date : elle signale le contrôle à la place du badge, pour laisser voir la matière.
        val serre = LocalSize.current.width < 250.dp && date.isNotEmpty()
        // La matière prend la place restante : « Contrôle » n'est jamais coupé.
        Text(
            if (LocalSize.current.width >= 250.dp) devoir.matiere else devoir.abrege,
            maxLines = 1, style = allure.style(teintes.texte, 13, gras = true), modifier = GlanceModifier.defaultWeight(),
        )
        if (date.isNotEmpty()) {
            Spacer(GlanceModifier.width(6.dp))
            val controle = serre && devoir.interro
            Text(date, maxLines = 1, style = allure.style(if (controle) teintes.accent else teintes.second, 11, gras = controle))
        }
        if (devoir.interro && !serre) {
            Spacer(GlanceModifier.width(6.dp))
            Text(
                "Contrôle", maxLines = 1, style = allure.style(teintes.accent, 11, gras = true),
                modifier = GlanceModifier.background(teintes.surligne).cornerRadius(6.dp).padding(horizontal = 5.dp, vertical = 1.dp),
            )
        }
    }
}

/** Coche un devoir depuis un widget, comme depuis une notification. */
class CocherDevoir : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val fait = Fait(parameters[CLE_ELEVE] ?: return, parameters[CLE_DEVOIR] ?: return, parameters[CLE_JOUR] ?: return)
        val c = context.applicationContext
        withContext(Travail.asCoroutineDispatcher()) { cocherDevoir(c, fait) }
    }
}

object Widgets {
    /** Redessine tous les widgets posés. Hors du fil principal. */
    fun actualiser(c: Context) {
        runCatching {
            runBlocking {
                val gestion = GlanceAppWidgetManager(c)
                val widgets = listOf<GlanceAppWidget>(ProchainWidget(), JourneeWidget(), DevoirsWidget(), NotesWidget(), MaJourneeWidget())
                for (widget in widgets) {
                    for (id in gestion.getGlanceIds(widget.javaClass)) {
                        updateAppWidgetState(c, id) { it[Cles.version] = System.currentTimeMillis() }
                        widget.update(c, id)
                    }
                }
            }
        }
    }
}
