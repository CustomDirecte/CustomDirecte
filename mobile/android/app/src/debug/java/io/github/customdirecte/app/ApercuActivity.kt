package io.github.customdirecte.app

import android.app.Activity
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import io.github.customdirecte.app.widgets.ConfigurationActivity
import io.github.customdirecte.app.widgets.DevoirsReceiver
import io.github.customdirecte.app.widgets.JourneeReceiver
import io.github.customdirecte.app.widgets.MaJourneeReceiver
import io.github.customdirecte.app.widgets.NotesReceiver
import io.github.customdirecte.app.widgets.ProchainReceiver
import io.github.customdirecte.app.widgets.Widgets

/**
 * Les cinq widgets en plusieurs tailles, posés comme sur un écran d'accueil. Demande d'abord :
 * `adb shell appwidget grantbind --package io.github.customdirecte.app --user 0`
 */
class ApercuActivity : Activity() {
    private lateinit var hote: AppWidgetHost

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        hote = AppWidgetHost(this, 42)
        hote.deleteHost()
        val gestion = AppWidgetManager.getInstance(this)
        val colonne = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(120, 130, 150))
            setPadding(dp(8), dp(40), dp(8), dp(40))
        }
        var premier = 0
        var rangee: LinearLayout? = null
        var largeurRangee = 0
        for ((recepteur, largeur, hauteur) in listOf(
            Triple(ProchainReceiver::class.java, 150, 80), Triple(ProchainReceiver::class.java, 180, 80),
            Triple(ProchainReceiver::class.java, 340, 200), Triple(JourneeReceiver::class.java, 340, 240),
            Triple(JourneeReceiver::class.java, 165, 180), Triple(DevoirsReceiver::class.java, 165, 180),
            Triple(DevoirsReceiver::class.java, 340, 150), Triple(NotesReceiver::class.java, 165, 160),
            Triple(NotesReceiver::class.java, 165, 110), Triple(MaJourneeReceiver::class.java, 340, 260),
            Triple(MaJourneeReceiver::class.java, 340, 130),
        )) {
            val numero = hote.allocateAppWidgetId()
            if (!gestion.bindAppWidgetIdIfAllowed(numero, ComponentName(this, recepteur))) {
                colonne.addView(TextView(this).apply { text = "appwidget grantbind manquant" })
                break
            }
            if (premier == 0) premier = numero
            val vue = hote.createView(this, numero, gestion.getAppWidgetInfo(numero))
            vue.setPadding(0, 0, 0, 0)
            if (Build.VERSION.SDK_INT >= 31) vue.updateAppWidgetSize(Bundle(), listOf(SizeF(largeur.toFloat(), hauteur.toFloat())))
            if (rangee == null || largeurRangee + largeur > 345) {
                rangee = LinearLayout(this).also(colonne::addView)
                largeurRangee = 0
            }
            largeurRangee += largeur
            rangee.addView(vue, LinearLayout.LayoutParams(dp(largeur), dp(hauteur)).apply { setMargins(dp(3), dp(3), dp(3), dp(3)) })
        }
        setContentView(ScrollView(this).apply { addView(colonne) })
        Travail.execute { Widgets.actualiser(applicationContext) }
        if (intent.getBooleanExtra("config", false) && premier != 0) {
            startActivity(Intent(this, ConfigurationActivity::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, premier))
        }
    }

    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()

    override fun onStart() {
        super.onStart()
        hote.startListening()
    }

    override fun onStop() {
        hote.stopListening()
        super.onStop()
    }
}
