package io.github.customdirecte.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import java.time.LocalDate
import java.time.LocalDateTime

/**
 * Raccourcis du lanceur. Les quatre premiers sont ceux de l'appui long sur l'icône ; les suivants (prochain cours,
 * devoirs et cours à venir) sont trouvables par la recherche de l'écran d'accueil, si le lanceur les indexe.
 */
object Raccourcis {
    private const val DEVOIRS = 8
    private const val COURS = 6

    private data class Module(val code: String, val titre: String, val icone: Int)

    private val MODULES = listOf(
        Module("EDT", "Cours", R.drawable.raccourci_cours),
        Module("CAHIER_DE_TEXTES", "Devoirs", R.drawable.raccourci_devoirs),
        Module("NOTES", "Notes", R.drawable.raccourci_notes),
        Module("MESSAGERIE", "Messages", R.drawable.raccourci_messages),
    )

    private fun page(c: Context, code: String) = Intent(c, MainActivity::class.java).setAction(Intent.ACTION_VIEW).putExtra("page", code)

    private fun intention(c: Context, code: String) =
        if (code == "PROCHAIN") Intent(c, ProchainActivity::class.java).setAction(Intent.ACTION_VIEW) else page(c, code)

    private fun icone(code: String) = MODULES.firstOrNull { it.code == code }?.icone
        ?: if (code == "PROCHAIN") R.drawable.raccourci_cours else R.drawable.raccourci_module

    private fun raccourci(c: Context, id: String, court: String, long: String, intention: Intent, icone: Int, rang: Int) =
        ShortcutInfoCompat.Builder(c, id)
            .setShortLabel(court)
            .setLongLabel(long)
            .setIcon(IconCompat.createWithResource(c, icone))
            .setIntent(intention)
            .setRank(rang)
            .build()

    fun publier(c: Context, agenda: Agenda, maintenant: LocalDateTime = LocalDateTime.now()) {
        val liste = mutableListOf<ShortcutInfoCompat>()
        MODULES.forEach { liste += raccourci(c, "module-${it.code}", it.titre, it.titre, page(c, it.code), it.icone, liste.size) }
        liste += raccourci(c, "prochain", "Prochain cours", "Mon prochain cours", intention(c, "PROCHAIN"), R.drawable.raccourci_cours, liste.size)

        val eleve = Logique.eleveSuivi(agenda) ?: agenda.eleves.firstOrNull()
        val aujourdhui: LocalDate = maintenant.toLocalDate()
        eleve?.devoirs.orEmpty().filter { !it.fait && it.jour >= aujourdhui }.take(DEVOIRS).forEach {
            val quand = it.jour.nom(aujourdhui)
            liste += raccourci(
                c, "devoir-${it.id}", it.abrege, "Devoir ${Logique.deMatiere(it.matiere)} pour $quand",
                page(c, "CAHIER_DE_TEXTES"), R.drawable.raccourci_devoirs, liste.size,
            )
        }
        eleve?.cours.orEmpty().filter { !it.annule && it.debut > maintenant }.sortedBy { it.debut }.take(COURS).forEach {
            val quand = "${it.debut.toLocalDate().nom(aujourdhui)} à ${it.debut.format(HM)}"
            val salle = if (it.salle.isEmpty()) "" else " · ${it.salle}"
            liste += raccourci(
                c, "cours-${it.debut}-${it.titre}", it.abrege, "${it.titre} $quand$salle",
                page(c, "EDT"), R.drawable.raccourci_cours, liste.size,
            )
        }
        runCatching { ShortcutManagerCompat.setDynamicShortcuts(c, liste.distinctBy { it.id }.take(ShortcutManagerCompat.getMaxShortcutCountPerActivity(c))) }
    }

    /** Pose un raccourci sur l'écran d'accueil, à la demande. Faux si le lanceur ne le permet pas. */
    fun epingler(c: Context, code: String, titre: String): Boolean {
        if (!code.matches(Regex("[A-Z_]+")) || !ShortcutManagerCompat.isRequestPinShortcutSupported(c)) return false
        val long = titre.ifBlank { code }
        // Sous l'icône, l'écran d'accueil coupe au-delà d'une douzaine de signes : les noms de l'appui long.
        val court = MODULES.firstOrNull { it.code == code }?.titre ?: if (code == "PROCHAIN") "Prochain" else long
        return ShortcutManagerCompat.requestPinShortcut(c, raccourci(c, "epingle-$code", court, long, intention(c, code), icone(code), 0), null)
    }
}

/** « Mon prochain cours » : la réponse s'affiche sans ouvrir l'application. */
class ProchainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val (titre, detail) = Logique.resume(Logique.eleveSuivi(Stockage.agenda(this))?.cours.orEmpty(), LocalDateTime.now())
        Toast.makeText(applicationContext, listOf(titre, detail).filter { it.isNotEmpty() }.joinToString("\n"), Toast.LENGTH_LONG).show()
        finish()
    }
}
