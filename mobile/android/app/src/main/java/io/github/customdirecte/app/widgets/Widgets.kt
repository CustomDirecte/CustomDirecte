package io.github.customdirecte.app.widgets

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalSize
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.Text
import io.github.customdirecte.app.Cours
import io.github.customdirecte.app.Devoir
import io.github.customdirecte.app.Eleve
import io.github.customdirecte.app.HM
import io.github.customdirecte.app.Logique
import io.github.customdirecte.app.nom
import java.time.LocalDate
import java.time.LocalDateTime

private const val OUVRIR = "Ouvre l'application"
private fun majuscule(texte: String) = texte.replaceFirstChar { it.uppercase() }

/* ── Prochain cours ── */

class ProchainWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("EDT") { options, teintes, eleve -> Prochain(options, teintes, eleve) }
    }
}

@Composable
private fun Prochain(options: Options, teintes: Teintes, eleve: Eleve?) {
    val tous = eleve?.cours ?: return Vide(teintes, OUVRIR)
    val maintenant = LocalDateTime.now()
    val aVenir = tous.filter { !it.annule && it.fin > maintenant }.sortedBy { it.debut }
    val cours = aVenir.firstOrNull() ?: return Vide(teintes, "Aucun cours à venir")
    val taille = LocalSize.current
    val moment = when {
        cours.debut <= maintenant -> (if (taille.width < 170.dp) "Jusqu'à " else "En cours, jusqu'à ") + cours.fin.format(HM)
        cours.debut.toLocalDate() == maintenant.toLocalDate() -> "À ${cours.debut.format(HM)}"
        else -> "${majuscule(cours.debut.toLocalDate().nom())} à ${cours.debut.format(HM)}"
    }
    val lieu = lieu(cours, options)
    // Sur une rangée basse, la salle n'a pas sa ligne : elle suit l'heure.
    val basse = taille.height < 70.dp
    Text(if (basse && lieu.isNotEmpty()) "$moment · $lieu" else moment, maxLines = 1, style = style(teintes.accent, 12, gras = true))
    Text(cours.titre, maxLines = if (taille.height >= 110.dp) 2 else 1, style = style(teintes.texte, if (taille.width >= 160.dp) 18 else 15, gras = true))
    if (lieu.isNotEmpty() && !basse) Text(lieu, maxLines = 1, style = style(teintes.second, 13))

    // En grand, les cours qui suivent le même jour.
    val place = ((taille.height.value - 115) / 40).toInt()
    val suite = aVenir.drop(1).filter { it.debut.toLocalDate() == cours.debut.toLocalDate() }.take(place.coerceAtLeast(0))
    if (suite.isNotEmpty()) {
        Spacer(GlanceModifier.height(8.dp))
        suite.forEach { Ligne(it, options, teintes, it.debut.format(HM)) }
    }
}

/* ── Journée ── */

class JourneeWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("EDT") { options, teintes, eleve -> Journee(options, teintes, eleve) }
    }
}

@Composable
private fun Journee(options: Options, teintes: Teintes, eleve: Eleve?) {
    val tous = eleve?.cours ?: return Vide(teintes, OUVRIR)
    val maintenant = LocalDateTime.now()
    val jour = Logique.jourAffiche(tous, maintenant) ?: return Vide(teintes, "Aucun cours à venir")
    val duJour: List<Cours> = tous.filter { it.debut.toLocalDate() == jour }.sortedBy { it.debut }
    Text(majuscule(jour.nom()), style = style(teintes.accent, 13, gras = true), modifier = GlanceModifier.padding(bottom = 4.dp))
    val large = LocalSize.current.width >= 240.dp
    LazyColumn {
        items(duJour) { cours ->
            val heures = if (large) "${cours.debut.format(HM)} – ${cours.fin.format(HM)}" else cours.debut.format(HM)
            Ligne(cours, options, teintes, heures, surligne = cours.debut <= maintenant && maintenant < cours.fin)
        }
    }
}

/* ── Devoirs ── */

class DevoirsWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("CAHIER_DE_TEXTES") { _, teintes, eleve -> Devoirs(teintes, eleve) }
    }
}

@Composable
private fun Devoirs(teintes: Teintes, eleve: Eleve?) {
    val tous = eleve?.devoirs ?: return Vide(teintes, OUVRIR)
    val aFaire = tous.filter { !it.fait && it.jour >= LocalDate.now() }.sortedBy { it.jour }
    if (aFaire.isEmpty()) return Vide(teintes, "Rien à faire")
    // Une date par groupe, puis ses devoirs.
    val lignes: List<Any> = aFaire.groupBy { it.jour }.flatMap { (jour, liste) -> listOf<Any>(jour) + liste }
    LazyColumn {
        items(lignes) { ligne ->
            if (ligne is LocalDate) {
                Text(majuscule(ligne.nom()), style = style(teintes.accent, 12, gras = true), modifier = GlanceModifier.padding(top = 6.dp, bottom = 2.dp))
            } else {
                val devoir = ligne as Devoir
                Column(modifier = GlanceModifier.fillMaxWidth()) {
                    Row(modifier = GlanceModifier.fillMaxWidth()) {
                        // La matière prend la place restante : « Contrôle » n'est jamais coupé.
                        Text(devoir.matiere, maxLines = 1, style = style(teintes.texte, 13), modifier = GlanceModifier.defaultWeight())
                        if (devoir.interro) {
                            Spacer(GlanceModifier.width(6.dp))
                            Text("Contrôle", style = style(teintes.accent, 12, gras = true))
                        }
                    }
                    Spacer(GlanceModifier.height(2.dp))
                }
            }
        }
    }
}

class ProchainReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = ProchainWidget()
}

class JourneeReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = JourneeWidget()
}

class DevoirsReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = DevoirsWidget()
}
