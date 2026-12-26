package io.github.customdirecte.app

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.print.PrintManager
import android.view.Gravity
import android.view.View
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import io.github.customdirecte.app.widgets.DevoirsReceiver
import io.github.customdirecte.app.widgets.JourneeReceiver
import io.github.customdirecte.app.widgets.MaJourneeReceiver
import io.github.customdirecte.app.widgets.NotesReceiver
import io.github.customdirecte.app.widgets.ProchainReceiver
import org.json.JSONArray
import java.lang.ref.WeakReference

/** EcoleDirecte dans une vue web, avec CustomDirecte injecté. */
class MainActivity : ComponentActivity(), Pont.Ecran {
    private var web: WebView? = null
    private lateinit var pont: Pont
    private lateinit var cadre: FrameLayout
    private lateinit var bandeau: View

    /** Page demandée par une notification ou un widget, en attendant que le site soit chargé. */
    private var voulue: String? = null
    private var chargee = false
    private var choixFichier: ValueCallback<Array<Uri>>? = null

    private val selection = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { reponse ->
        choixFichier?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(reponse.resultCode, reponse.data))
        choixFichier = null
    }
    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { accordee ->
        if (accordee) Travail.execute { Tick.executer(applicationContext) }
    }

    private val permissionAgenda = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { reponses ->
        if (reponses.values.all { it }) Travail.execute { AgendaTelephone.synchroniser(applicationContext) }
        else Toast.makeText(this, "Accès à l'agenda refusé", Toast.LENGTH_LONG).show()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        Notifications.canaux(this)
        if (!Vue.compatible()) {
            setContentView(TextView(this).apply {
                text = "Mets à jour « Android System WebView », puis rouvre l'application."
                gravity = Gravity.CENTER
                setPadding(64, 64, 64, 64)
            })
            return
        }

        cadre = FrameLayout(this)
        bandeau = View(this)
        val vue = Vue.creer(this)
        web = vue
        cadre.addView(vue, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        cadre.addView(bandeau, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, 0, Gravity.TOP))
        setContentView(cadre)
        Stockage.couleurs(this)?.let { (haut, bas, sombre) -> peindre(haut, bas, sombre) }
        ecarter(vue)

        pont = Pont(applicationContext, vue, arrierePlan = false, ecran = this)
        pont.brancher()
        brancher(vue)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // D'abord fermer ce qui est ouvert sur la page, ensuite revenir en arrière.
                vue.evaluateJavascript("Boolean(window.CDAppli && window.CDAppli.retour && window.CDAppli.retour())") { ferme ->
                    if (ferme == "true") return@evaluateJavascript
                    if (vue.canGoBack()) vue.goBack() else moveTaskToBack(true)
                }
            }
        })

        voulue = intent.getStringExtra("page")
        val depart = if (Coffre.lire(this) != null) Stockage.adresse(this) else null
        vue.loadUrl(depart ?: "$SITE/")
        Actualisation.planifier(applicationContext)
        Travail.execute { Raccourcis.publier(applicationContext, Stockage.agenda(applicationContext)) }
    }

    /** La barre d'état, l'encoche, la barre de gestes et le clavier restent autour de la page. */
    private fun ecarter(vue: WebView) {
        var clavier = false
        ViewCompat.setOnApplyWindowInsetsListener(cadre) { _, insets ->
            val bords = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val saisie = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
            (vue.layoutParams as FrameLayout.LayoutParams).setMargins(bords.left, bords.top, bords.right, maxOf(bords.bottom, saisie))
            bandeau.layoutParams.height = bords.top
            vue.requestLayout()
            if (clavier != (saisie > 0)) {
                clavier = saisie > 0
                vue.evaluateJavascript("document.documentElement.toggleAttribute('data-cd-clavier', $clavier)", null)
            }
            WindowInsetsCompat.CONSUMED
        }
    }

    private fun brancher(vue: WebView) {
        vue.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val adresse = request.url
                if (Fichiers.duSite(adresse.toString())) return false
                if (!request.isForMainFrame) return false
                // Tout le reste (liens d'un cours, ENT, manuels…) s'ouvre dans le navigateur.
                if (adresse.scheme in listOf("https", "http", "mailto", "tel")) {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, adresse)) }
                }
                return true
            }

            override fun onPageFinished(view: WebView, url: String) {
                chargee = true
                allerVoulue()
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                if (url.startsWith("$SITE/") && Regex("^/[EPFA1]/", RegexOption.IGNORE_CASE).containsMatchIn(url.removePrefix(SITE))) {
                    Stockage.noterAdresse(this@MainActivity, url)
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                recreate()
                return true
            }
        }
        vue.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, retour: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                choixFichier?.onReceiveValue(null)
                choixFichier = retour
                return runCatching { selection.launch(params.createIntent()) }.isSuccess.also { if (!it) choixFichier = null }
            }
        }
        vue.setDownloadListener { url, _, _, _, _ -> if (Fichiers.duSite(url)) recuperer(url, null) }
    }

    private fun recuperer(url: String, champs: Map<String, String>?) {
        val agent = web?.settings?.userAgentString ?: return
        Toast.makeText(this, "Téléchargement…", Toast.LENGTH_SHORT).show()
        Thread {
            val recu = runCatching { Fichiers.telecharger(url, champs, agent) }.getOrNull()
            runOnUiThread {
                if (recu == null) Toast.makeText(this, "Téléchargement impossible", Toast.LENGTH_LONG).show()
                else fichier(recu.nom, recu.type, recu.donnees)
            }
        }.start()
    }

    private fun allerVoulue() {
        val page = voulue ?: return
        if (!chargee || !page.matches(Regex("[A-Z_]+"))) return
        voulue = null
        web?.evaluateJavascript("window.CDAppli && window.CDAppli.aller && window.CDAppli.aller('$page')", null)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        voulue = intent.getStringExtra("page") ?: return
        allerVoulue()
    }

    override fun onResume() {
        super.onResume()
        visible = true
        ouverte = WeakReference(this)
        web?.onResume()
        envoyer()
        Travail.execute { Tick.executer(applicationContext) }
    }

    override fun onPause() {
        visible = false
        CookieManager.getInstance().flush()
        web?.onPause()
        super.onPause()
    }

    /** Les devoirs cochés en attente, donnés à la page déjà chargée. */
    private fun envoyer() {
        val faits = Stockage.faits(applicationContext)
        if (faits.isEmpty()) return
        val liste = JSONArray(faits.map { it.json() })
        web?.evaluateJavascript("window.CDAppli && window.CDAppli.faits && window.CDAppli.faits($liste)", null)
    }

    override fun raccourci(code: String, titre: String) {
        if (!Raccourcis.epingler(this, code, titre)) Toast.makeText(this, "Ton écran d'accueil ne le permet pas", Toast.LENGTH_LONG).show()
    }

    override fun tuile() = Tuile.proposer(this)

    override fun agendaDemande() = permissionAgenda.launch(AgendaTelephone.PERMISSIONS)

    /**
     * L'activité n'est pas recréée quand le téléphone passe en sombre ou en clair (`configChanges`) : le thème est
     * relu ici, sinon la page garde l'ancien `prefers-color-scheme`.
     */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        theme.applyStyle(R.style.Theme_CustomDirecte, true)
    }

    override fun onDestroy() {
        web?.destroy()
        super.onDestroy()
    }

    /* ── Ce que la page demande ── */

    private fun couleur(texte: String): Int? {
        val n = Regex("\\d+(\\.\\d+)?").findAll(texte).map { it.value.toFloat().toInt() }.toList()
        return if (n.size < 3) null else Color.rgb(n[0], n[1], n[2])
    }

    private fun peindre(haut: Int, bas: Int, sombre: Boolean) {
        cadre.setBackgroundColor(bas)
        bandeau.setBackgroundColor(haut)
        web?.setBackgroundColor(bas)
        WindowCompat.getInsetsController(window, cadre).apply {
            isAppearanceLightStatusBars = !sombre
            isAppearanceLightNavigationBars = !sombre
        }
    }

    override fun theme(haut: String, bas: String, sombre: Boolean) {
        val h = couleur(haut) ?: return
        val b = couleur(bas) ?: return
        Stockage.noterCouleurs(this, h, b, sombre)
        peindre(h, b, sombre)
    }

    override fun widget(modele: String) {
        val recepteur = when (modele) {
            "prochain" -> ProchainReceiver::class.java
            "journee" -> JourneeReceiver::class.java
            "devoirs" -> DevoirsReceiver::class.java
            "notes" -> NotesReceiver::class.java
            "resume" -> MaJourneeReceiver::class.java
            else -> return
        }
        val gestion = AppWidgetManager.getInstance(this)
        if (!gestion.isRequestPinAppWidgetSupported || !gestion.requestPinAppWidget(ComponentName(this, recepteur), null, null)) {
            Toast.makeText(this, "Ajoute le widget depuis l'écran d'accueil", Toast.LENGTH_LONG).show()
        }
    }

    override fun fichier(nom: String, type: String, donnees: ByteArray) {
        runCatching { Fichiers.enregistrer(this, nom, type, donnees) }
            .onSuccess { Fichiers.ouvrir(this, it, type) }
            .onFailure { Toast.makeText(this, "Enregistrement impossible", Toast.LENGTH_LONG).show() }
    }

    override fun telecharger(url: String, champs: Map<String, String>) = recuperer(url, champs)

    override fun imprimer() {
        val vue = web ?: return
        getSystemService(PrintManager::class.java).print("EcoleDirecte", vue.createPrintDocumentAdapter("EcoleDirecte"), null)
    }

    /** L'autorisation de notifier est demandée quand il y a de quoi notifier : après la connexion. */
    override fun donneesRecues() {
        val r = Stockage.reglages(this)
        if (Build.VERSION.SDK_INT >= 33 && (r.suivi || r.notifications) && !Stockage.permissionDemandee(this) &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            Stockage.noterPermissionDemandee(this)
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    companion object {
        @Volatile
        var visible = false

        private var ouverte: WeakReference<MainActivity>? = null

        /** Faux si l'application n'est pas à l'écran : il faut alors charger le site sans écran. */
        fun envoyerFaits(): Boolean {
            val activite = ouverte?.get()?.takeIf { visible } ?: return false
            activite.runOnUiThread {
                activite.pont.injecter()
                activite.envoyer()
            }
            return true
        }
    }
}
