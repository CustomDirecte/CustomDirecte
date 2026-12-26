package io.github.customdirecte.app

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.Toast
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

private val JOUR_HEURE = DateTimeFormatter.ofPattern("EEE HH:mm", Locale.FRANCE)

/** Le prochain cours dans les réglages rapides, sans ouvrir l'application. */
class Tuile : TileService() {
    override fun onStartListening() {
        val tuile = qsTile ?: return
        val maintenant = LocalDateTime.now()
        val cours = Logique.prochain(Logique.eleveSuivi(Stockage.agenda(this))?.cours.orEmpty(), maintenant)
        tuile.state = if (cours == null) Tile.STATE_INACTIVE else Tile.STATE_ACTIVE
        tuile.label = cours?.abrege ?: "Prochain cours"
        if (Build.VERSION.SDK_INT >= 29) {
            // La tuile est étroite : la salle d'abord, puis l'heure en peu de signes.
            tuile.subtitle = cours?.let {
                val quand = when {
                    it.debut <= maintenant -> "→ ${it.fin.format(HM)}"
                    it.debut.toLocalDate() == maintenant.toLocalDate() -> it.debut.format(HM)
                    else -> it.debut.format(JOUR_HEURE)
                }
                listOf(it.salle, quand).filter { texte -> texte.isNotEmpty() }.joinToString(" · ")
            } ?: ""
        }
        tuile.updateTile()
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    override fun onClick() {
        val intention = Intent(this, MainActivity::class.java).putExtra("page", "EDT")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 4, intention, PendingIntent.FLAG_IMMUTABLE))
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(intention)
        }
    }

    companion object {
        /** Redessine la tuile si elle est posée. */
        fun actualiser(c: Context) {
            runCatching { TileService.requestListeningState(c, ComponentName(c, Tuile::class.java)) }
        }

        /** Android 13 propose lui-même d'ajouter la tuile. */
        fun proposer(c: Context) {
            if (Build.VERSION.SDK_INT < 33) {
                Toast.makeText(c, "Ajoute la tuile depuis les réglages rapides", Toast.LENGTH_LONG).show()
                return
            }
            c.getSystemService(StatusBarManager::class.java).requestAddTileService(
                ComponentName(c, Tuile::class.java), "Prochain cours", Icon.createWithResource(c, R.drawable.ic_notification),
                c.mainExecutor,
            ) {}
        }
    }
}
