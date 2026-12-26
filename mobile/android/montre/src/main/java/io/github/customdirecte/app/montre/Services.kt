package io.github.customdirecte.app.montre

import android.app.PendingIntent
import android.content.ComponentName
import android.content.Intent
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.WearableListenerService

/** La copie envoyée par le téléphone arrive, même application fermée. */
class Reception : WearableListenerService() {
    override fun onDataChanged(evenements: DataEventBuffer) {
        for (evenement in evenements) {
            if (evenement.dataItem.uri.path != "/cours") continue
            Copie.ecrire(this, DataMapItem.fromDataItem(evenement.dataItem).dataMap.getString("cours", "[]"))
        }
        ComplicationDataSourceUpdateRequester.create(this, ComponentName(this, Cadran::class.java)).requestUpdateAll()
    }
}

/** Le prochain cours sur le cadran : son heure et sa salle, ou sa matière. */
class Cadran : SuspendingComplicationDataSourceService() {
    private fun donnees(type: ComplicationType, court: String, titre: String, long: String): ComplicationData? {
        val texte = { t: String -> PlainComplicationText.Builder(t).build() }
        val toucher = PendingIntent.getActivity(this, 0, Intent(this, MontreActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(texte(court), texte(long))
                .setTitle(texte(titre)).setTapAction(toucher).build()
            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(texte(long), texte(long))
                .setTapAction(toucher).build()
            else -> null
        }
    }

    override fun getPreviewData(type: ComplicationType) = donnees(type, "10:00", "A03", "10:00 Mathématiques · A03")

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val maintenant = System.currentTimeMillis()
        val cours = Copie.aVenir(this, maintenant).firstOrNull()
            ?: return donnees(request.complicationType, "—", "Cours", "Aucun cours à venir")
        val moment = if (cours.debut <= maintenant) "→${heure(cours.fin)}" else heure(cours.debut)
        val long = listOf("$moment ${cours.titre}", cours.salle).filter { it.isNotEmpty() }.joinToString(" · ")
        return donnees(request.complicationType, moment, cours.salle.ifEmpty { cours.abrege.take(7) }, long)
    }
}
