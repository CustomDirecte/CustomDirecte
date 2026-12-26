package io.github.customdirecte.app

import android.content.Context
import android.view.View
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.TimeUnit

/**
 * Mise à jour application fermée : le site est chargé sans écran avec la session gardée, il se reconnecte lui-même,
 * et la page envoie la copie habituelle. Sans serveur, donc au rythme que le téléphone permet.
 */
class Actualisation(context: Context, parametres: WorkerParameters) : CoroutineWorker(context, parametres) {
    override suspend fun doWork(): Result {
        val c = applicationContext
        val r = Stockage.reglages(c)
        // Un devoir coché part même si l'actualisation en arrière-plan est coupée : c'est une action demandée.
        val aEnvoyer = Stockage.faits(c).isNotEmpty()
        if ((!r.fond && !aEnvoyer) || !r.connecte || MainActivity.visible || Coffre.lire(c) == null || !Vue.compatible()) return Result.success()

        withContext(Dispatchers.Main) {
            val web = Vue.creer(c)
            try {
                val fini = CompletableDeferred<Boolean>()
                val pont = Pont(c, web, arrierePlan = true)
                pont.fini = { fini.complete(it) }
                pont.brancher()
                // Une taille de téléphone : sans elle, le site ne dessine rien.
                web.measure(View.MeasureSpec.makeMeasureSpec(1080, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(2160, View.MeasureSpec.EXACTLY))
                web.layout(0, 0, 1080, 2160)
                web.onResume()
                web.loadUrl(Stockage.adresse(c) ?: "$SITE/")
                withTimeoutOrNull(90_000) { fini.await() }
                delay(1500) // le temps de garder la session renouvelée
            } finally {
                web.destroy()
            }
        }
        return Result.success()
    }

    companion object {
        private const val NOM = "actualisation"

        /** Dès qu'il y a du réseau, pour enregistrer les devoirs cochés. */
        fun envoyer(c: Context) {
            val demande = OneTimeWorkRequestBuilder<Actualisation>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(c).enqueueUniqueWork("faits", ExistingWorkPolicy.APPEND_OR_REPLACE, demande)
        }

        fun planifier(c: Context) {
            val r = Stockage.reglages(c)
            val travaux = WorkManager.getInstance(c)
            if (!r.fond || !r.connecte) {
                travaux.cancelUniqueWork(NOM)
                return
            }
            val demande = PeriodicWorkRequestBuilder<Actualisation>(3, TimeUnit.HOURS)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setInitialDelay(3, TimeUnit.HOURS)
                .build()
            travaux.enqueueUniquePeriodicWork(NOM, ExistingPeriodicWorkPolicy.KEEP, demande)
        }
    }
}
