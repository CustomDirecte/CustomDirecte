package io.github.customdirecte.app.widgets

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalSize
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.LinearProgressIndicator
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ColumnScope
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
import io.github.customdirecte.app.Note
import io.github.customdirecte.app.nom
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime

private const val OUVRIR = "Ouvre l'application"
private fun majuscule(texte: String) = texte.replaceFirstChar { it.uppercase() }

/* ── Prochain cours ── */

class ProchainWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("EDT") { allure, teintes, eleve -> Prochain(allure, teintes, eleve) }
    }
}

@Composable
private fun ColumnScope.Prochain(allure: Allure, teintes: Teintes, eleve: Eleve?) {
    val tous = eleve?.cours ?: return Vide(allure, teintes, OUVRIR)
    val maintenant = LocalDateTime.now()
    val aVenir = tous.filter { !it.annule && it.fin > maintenant }.sortedBy { it.debut }
    val cours = aVenir.firstOrNull() ?: return Vide(allure, teintes, "Aucun cours à venir")
    val taille = LocalSize.current
    val large = taille.width >= 220.dp
    // Sur une rangée basse, la salle n'a pas sa ligne : elle suit l'heure.
    val basse = taille.height < 90.dp
    val enCours = cours.debut <= maintenant
    val teinte = teintes.matiere(cours.couleur)
    val lieu = lieu(cours, allure)
    val moment = Logique.moment(cours, maintenant)
    val fin = if (enCours) "→ ${cours.fin.format(HM)}" else ""
    val entete = when {
        !basse || lieu.isEmpty() -> moment
        large -> "$moment · $lieu"
        // Étroit : pendant le cours, la salle seule tient à côté de l'heure de fin.
        enCours && allure.salle && cours.salle.isNotEmpty() -> cours.salle
        else -> "$moment · ${lieu.substringBefore(" · ")}"
    }

    Row(modifier = GlanceModifier.fillMaxWidth()) {
        Text(
            entete,
            maxLines = 1, style = allure.style(teinte, 12, gras = true), modifier = GlanceModifier.defaultWeight(),
        )
        if (fin.isNotEmpty()) Text(fin, maxLines = 1, style = allure.style(teintes.second, 12))
    }
    Row(modifier = GlanceModifier.fillMaxWidth().padding(top = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        Point(teinte, 10)
        Spacer(GlanceModifier.width(8.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                if (taille.width >= 160.dp) cours.titre else cours.abrege,
                maxLines = 1, style = allure.style(teintes.texte, if (basse) 15 else 19, gras = true),
            )
            if (lieu.isNotEmpty() && !basse) Text(lieu, maxLines = 1, style = allure.style(teintes.second, 13))
        }
    }

    // Le reste de la journée, autant de lignes que le widget en laisse.
    val suite = aVenir.drop(1).filter { it.debut.toLocalDate() == cours.debut.toLocalDate() }
    val place = ((taille.height.value - 112) / (26 * allure.echelle)).toInt().coerceIn(0, 6)
    val montres = suite.take(place)
    // Sans lignes à montrer, la barre d'avancement reste en bas.
    if (montres.isEmpty()) Spacer(GlanceModifier.defaultWeight()) else Spacer(GlanceModifier.height(8.dp))
    if (enCours && taille.height >= 70.dp) {
        val total = Duration.between(cours.debut, cours.fin).toMinutes().coerceAtLeast(1)
        val fait = Duration.between(cours.debut, maintenant).toMinutes().coerceIn(0, total)
        LinearProgressIndicator(
            progress = fait.toFloat() / total,
            modifier = GlanceModifier.fillMaxWidth().height(4.dp),
            color = teinte,
            backgroundColor = teintes.surligne,
        )
    }
    if (montres.isNotEmpty()) {
        Column(modifier = GlanceModifier.fillMaxWidth().padding(top = 4.dp)) {
            montres.forEach { LigneCours(allure, teintes, it, large, passe = false, enCours = false) }
        }
        Spacer(GlanceModifier.defaultWeight())
        return
    }
    // Sur un widget large et bas, le cours d'après tient sur une ligne.
    val apres = aVenir.getOrNull(1)
    if (large && apres != null && taille.height >= 110.dp) {
        val memeJour = apres.debut.toLocalDate() == cours.debut.toLocalDate()
        val quand = if (memeJour) apres.debut.format(HM) else "${apres.debut.toLocalDate().nom()} ${apres.debut.format(HM)}"
        Text(
            listOf("Puis ${apres.abrege}", quand, if (allure.salle) apres.salle else "").filter { it.isNotEmpty() }.joinToString(" · "),
            maxLines = 1, style = allure.style(teintes.second, 12), modifier = GlanceModifier.padding(top = 6.dp),
        )
    }
}

/* ── Journée ── */

class JourneeWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("EDT") { allure, teintes, eleve -> Journee(allure, teintes, eleve) }
    }
}

@Composable
private fun Journee(allure: Allure, teintes: Teintes, eleve: Eleve?) {
    if (eleve == null) return Vide(allure, teintes, OUVRIR)
    val tous = eleve.cours ?: return Vide(allure, teintes, OUVRIR)
    val maintenant = LocalDateTime.now()
    val jour = Logique.jourAffiche(tous, maintenant) ?: return Vide(allure, teintes, "Aucun cours à venir")
    val duJour: List<Cours> = tous.filter { it.debut.toLocalDate() == jour }.sortedBy { it.debut }
    val aujourdhui = maintenant.toLocalDate()
    val titre = when (jour) {
        aujourdhui -> "Aujourd'hui"
        aujourdhui.plusDays(1) -> "Demain"
        else -> "${majuscule(Logique.jourSemaine(jour))} ${jour.dayOfMonth}"
    }
    val tenus = duJour.filter { !it.annule }
    val fin = tenus.maxOfOrNull { it.fin }?.let { " · fin ${it.format(HM)}" } ?: ""
    // Étroit : l'heure de fin seule, pour ne pas couper le jour.
    Entete(allure, teintes, titre, if (LocalSize.current.width < 220.dp) fin.removePrefix(" · ") else "${tenus.size} cours$fin")
    val large = LocalSize.current.width >= 250.dp
    // Un trait fin là où tombe la pause de midi.
    val cours: List<Cours?> = duJour.flatMapIndexed { i, c ->
        if (i > 0 && Logique.pauseMidi(duJour[i - 1], c)) listOf(null, c) else listOf(c)
    }
    // Sur un widget haut, ce qu'il reste à faire pour demain suit les cours.
    val demain = if (LocalSize.current.height < 200.dp) emptyList() else
        eleve.devoirs.orEmpty().filter { !it.fait && it.jour == aujourdhui.plusDays(1) }
    val lignes: List<Any?> = cours + if (demain.isEmpty()) emptyList() else listOf<Any?>("Pour demain") + demain
    LazyColumn {
        items(lignes) { ligne ->
            when (ligne) {
                null -> Box(modifier = GlanceModifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp)) {
                    Box(modifier = GlanceModifier.fillMaxWidth().height(1.dp).background(teintes.surligne)) {}
                }
                is Cours -> LigneCours(
                    allure, teintes, ligne, large,
                    passe = ligne.fin <= maintenant,
                    enCours = !ligne.annule && ligne.debut <= maintenant && maintenant < ligne.fin,
                )
                is Devoir -> LigneDevoir(allure, teintes, eleve, ligne)
                else -> Text(ligne.toString(), style = allure.style(teintes.accent, 12, gras = true), modifier = GlanceModifier.padding(top = 8.dp, bottom = 2.dp))
            }
        }
    }
}

/** Heure, point de la matière, matière et salle. */
@Composable
private fun LigneCours(allure: Allure, teintes: Teintes, cours: Cours, large: Boolean, passe: Boolean, enCours: Boolean) {
    val terne = passe || cours.annule
    val fond = if (enCours) GlanceModifier.background(teintes.surligne).cornerRadius(10.dp) else GlanceModifier
    Row(
        modifier = fond.fillMaxWidth().padding(horizontal = 4.dp, vertical = 3.dp).clickable(ouvrir("EDT")),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            cours.debut.format(HM), maxLines = 1, style = allure.style(if (terne) teintes.pale else teintes.second, 12),
            modifier = GlanceModifier.width((40 * allure.echelle).dp),
        )
        Point(if (terne) teintes.pale else teintes.matiere(cours.couleur))
        Spacer(GlanceModifier.width(if (large) 8.dp else 4.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            Text(
                if (large) cours.titre else cours.abrege,
                maxLines = 1, style = allure.style(if (terne) teintes.pale else teintes.texte, 13, gras = true, barre = cours.annule),
            )
            if (large && allure.prof && cours.prof.isNotEmpty()) {
                Text(cours.prof, maxLines = 1, style = allure.style(if (terne) teintes.pale else teintes.second, 11))
            }
        }
        if (allure.salle && cours.salle.isNotEmpty()) {
            Spacer(GlanceModifier.width(6.dp))
            Text(cours.salle, maxLines = 1, style = allure.style(if (terne) teintes.pale else teintes.texte, 12, barre = cours.annule))
        }
    }
}

/* ── Devoirs ── */

class DevoirsWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("CAHIER_DE_TEXTES") { allure, teintes, eleve -> Devoirs(allure, teintes, eleve) }
    }
}

@Composable
private fun Devoirs(allure: Allure, teintes: Teintes, eleve: Eleve?) {
    val tous = eleve?.devoirs
    if (eleve == null || tous == null) return Vide(allure, teintes, OUVRIR)
    val aujourdhui = LocalDate.now()
    val aFaire = tous.filter { !it.fait && it.jour >= aujourdhui }.sortedBy { it.jour }
    Entete(allure, teintes, "À faire", if (aFaire.isEmpty()) "" else "${aFaire.size}")
    if (aFaire.isEmpty()) return Vide(allure, teintes, "Rien à faire")
    // Le nom d'un groupe, puis ses devoirs.
    val lignes: List<Any> = aFaire.groupBy { Logique.groupe(it.jour, aujourdhui) }.flatMap { (nom, liste) -> listOf<Any>(nom) + liste }
    LazyColumn {
        items(lignes) { ligne ->
            if (ligne is Devoir) {
                val groupe = Logique.groupe(ligne.jour, aujourdhui)
                val date = if (groupe == "Cette semaine" || groupe == "Plus tard") ligne.jour.nom(aujourdhui) else ""
                LigneDevoir(allure, teintes, eleve, ligne, date)
            } else {
                Text(ligne.toString(), style = allure.style(teintes.second, 11, gras = true), modifier = GlanceModifier.padding(top = 5.dp, bottom = 1.dp))
            }
        }
    }
}

/* ── Notes ── */

class NotesWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("NOTES") { allure, teintes, eleve -> Notes(allure, teintes, eleve) }
    }
}

/** La note chiffrée seulement si l'élève l'a demandé. */
private fun valeur(note: Note, allure: Allure) = when {
    !allure.valeur || note.valeur.isBlank() -> "• • •"
    note.sur.isBlank() -> note.valeur
    else -> "${note.valeur}/${note.sur}"
}

@Composable
private fun Notes(allure: Allure, teintes: Teintes, eleve: Eleve?) {
    val toutes = eleve?.notes
    if (eleve == null || toutes == null) return Vide(allure, teintes, OUVRIR)
    Entete(allure, teintes, "Notes")
    if (toutes.isEmpty()) return Vide(allure, teintes, "Aucune note")
    val aujourdhui = LocalDate.now()
    val large = LocalSize.current.width >= 220.dp
    val recentes = Logique.notesRecentes(toutes).take(10)
    LazyColumn {
        items(recentes) { note ->
            Row(
                modifier = GlanceModifier.fillMaxWidth().padding(vertical = 3.dp).clickable(ouvrir("NOTES")),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Point(teintes.matiere(Logique.couleur(eleve.cours.orEmpty(), note.matiere, note.court)))
                Spacer(GlanceModifier.width(8.dp))
                Text(note.abrege, maxLines = 1, style = allure.style(teintes.texte, 13, gras = true), modifier = GlanceModifier.defaultWeight())
                Text(valeur(note, allure), maxLines = 1, style = allure.style(teintes.texte, 13))
                if (large) {
                    Spacer(GlanceModifier.width(8.dp))
                    Text(
                        Logique.dateRelative(note.saisie, aujourdhui), maxLines = 1, style = allure.style(teintes.second, 11),
                        modifier = GlanceModifier.width((48 * allure.echelle).dp),
                    )
                }
            }
        }
    }
}

/* ── Ma journée ── */

class MaJourneeWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact
    override suspend fun provideGlance(context: Context, id: GlanceId) = provideContent {
        Fond("EDT") { allure, teintes, eleve -> MaJournee(allure, teintes, eleve) }
    }
}

/** Le prochain cours en bandeau, les devoirs de demain, puis la dernière note et les messages non lus. */
@Composable
private fun ColumnScope.MaJournee(allure: Allure, teintes: Teintes, eleve: Eleve?) {
    if (eleve == null || (eleve.cours == null && eleve.devoirs == null)) return Vide(allure, teintes, OUVRIR)
    val maintenant = LocalDateTime.now()
    val hauteur = LocalSize.current.height
    Bandeau(allure, teintes, Logique.prochain(eleve.cours.orEmpty(), maintenant), maintenant)

    val demain = eleve.devoirs.orEmpty().filter { !it.fait && it.jour == maintenant.toLocalDate().plusDays(1) }
    val place = if (hauteur >= 230.dp) 3 else if (hauteur >= 160.dp) 2 else 1
    Spacer(GlanceModifier.height(4.dp))
    if (hauteur >= 160.dp) {
        val reste = demain.size - place
        Entete(allure, teintes, if (demain.isEmpty()) "Rien pour demain" else "Pour demain", if (reste > 0) "+$reste" else "")
    }
    demain.take(place).forEach { LigneDevoir(allure, teintes, eleve, it) }

    Spacer(GlanceModifier.defaultWeight())
    val note = Logique.notesRecentes(eleve.notes.orEmpty()).firstOrNull()
    val messages = eleve.messages ?: 0
    Row(modifier = GlanceModifier.fillMaxWidth()) {
        Text(
            if (note == null) "" else "${note.abrege} ${valeur(note, allure)}",
            maxLines = 1, style = allure.style(teintes.second, 12),
            modifier = GlanceModifier.defaultWeight().clickable(ouvrir("NOTES")),
        )
        if (messages > 0) {
            Text(
                if (messages == 1) "1 message" else "$messages messages",
                maxLines = 1, style = allure.style(teintes.accent, 12, gras = true),
                modifier = GlanceModifier.clickable(ouvrir("MESSAGERIE")),
            )
        }
    }
}

@Composable
private fun Bandeau(allure: Allure, teintes: Teintes, cours: Cours?, maintenant: LocalDateTime) {
    if (cours == null) {
        Text("Aucun cours à venir", style = allure.style(teintes.second, 13))
        return
    }
    val teinte = teintes.matiere(cours.couleur)
    Row(
        modifier = GlanceModifier.fillMaxWidth().background(teintes.surligne).cornerRadius(12.dp)
            .padding(horizontal = 8.dp, vertical = 5.dp).clickable(ouvrir("EDT")),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Point(teinte, 10)
        Spacer(GlanceModifier.width(8.dp))
        Column(modifier = GlanceModifier.defaultWeight()) {
            val moment = Logique.moment(cours, maintenant)
            Text(
                if (cours.debut <= maintenant) "$moment · → ${cours.fin.format(HM)}" else moment,
                maxLines = 1, style = allure.style(teinte, 11, gras = true),
            )
            Text(
                if (LocalSize.current.width >= 250.dp) cours.titre else cours.abrege,
                maxLines = 1, style = allure.style(teintes.texte, 15, gras = true),
            )
        }
        if (allure.salle && cours.salle.isNotEmpty()) {
            Spacer(GlanceModifier.width(6.dp))
            Text(cours.salle, maxLines = 1, style = allure.style(teintes.texte, 14, gras = true))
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

class NotesReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = NotesWidget()
}

class MaJourneeReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = MaJourneeWidget()
}
