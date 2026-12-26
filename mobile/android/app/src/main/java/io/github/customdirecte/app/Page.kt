package io.github.customdirecte.app

import android.annotation.SuppressLint
import android.content.Context
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject

const val SITE = "https://www.ecoledirecte.com"
private val ORIGINES = setOf(SITE)

object Vue {
    private var paquet: String? = null
    fun paquet(c: Context) = paquet ?: c.assets.open("customdirecte.js").bufferedReader().use { it.readText() }.also { paquet = it }

    fun compatible() = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) &&
        WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)

    @SuppressLint("SetJavaScriptEnabled")
    fun creer(context: Context): WebView = WebView(context).apply {
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            // Sans la mention « vue web », le site se comporte comme dans le navigateur du téléphone.
            userAgentString = userAgentString.replace("; wv", "")
        }
        CookieManager.getInstance().setAcceptCookie(true)
    }
}

/** Le lien entre la page (mobile/web/pont.js) et l'application. Seul EcoleDirecte peut y écrire. */
class Pont(
    private val context: Context,
    private val web: WebView,
    private val arrierePlan: Boolean,
    private val ecran: Ecran? = null,
) {
    /** Ce qui demande l'application ouverte. */
    interface Ecran {
        fun theme(haut: String, bas: String, sombre: Boolean)
        fun widget(modele: String)
        fun fichier(nom: String, type: String, donnees: ByteArray)
        fun telecharger(url: String, champs: Map<String, String>)
        fun imprimer()
        fun donneesRecues()
        fun raccourci(code: String, titre: String)
        fun tuile()
        fun agendaDemande()
    }

    var fini: ((Boolean) -> Unit)? = null
    private var script: ScriptHandler? = null

    fun brancher() {
        WebViewCompat.addWebMessageListener(web, "cdNatif", ORIGINES) { _, message, _, principal, _ ->
            if (principal) message.data?.let(::recevoir)
        }
        injecter()
    }

    /** Refait à chaque changement de session : une déconnexion ne doit pas être défaite au rechargement. */
    fun injecter() {
        script?.remove()
        val config = JSONObject().put("plateforme", "android").put("fond", arrierePlan)
            .put("faits", JSONArray(Stockage.faits(context).map { it.json() }))
        if (Stockage.reglages(context).connecte) {
            Coffre.lire(context)?.let { config.put("session", JSONObject(it)) }
            Coffre.lire(context, Coffre.ACCES)?.let { config.put("acces", JSONObject(it)) }
        }
        script = WebViewCompat.addDocumentStartJavaScript(web, "window.__CD_APPLI=$config;\n${Vue.paquet(context)}", ORIGINES)
    }

    private fun recevoir(texte: String) {
        val m = runCatching { JSONObject(texte) }.getOrNull() ?: return
        when (m.optString("type")) {
            "session" -> {
                val valeur = m.optJSONObject("valeur")
                if (valeur != null && Stockage.reglages(context).connecte) Coffre.ecrire(context, valeur.toString())
                // En arrière-plan, une reconnexion ratée ne fait pas oublier la session.
                else if (valeur == null && !arrierePlan) Coffre.effacer(context)
                else return
                injecter()
            }
            "acces" -> {
                val valeur = m.optJSONObject("valeur")
                if (valeur == null) Coffre.effacer(context, Coffre.ACCES)
                else if (Stockage.reglages(context).connecte) Coffre.ecrire(context, valeur.toString(), Coffre.ACCES)
                injecter()
            }
            "deconnexion" -> if (!arrierePlan) {
                Coffre.effacer(context)
                Stockage.noterAdresse(context, null)
                injecter()
                Travail.execute { Donnees.oublier(context) }
            }
            "reglages" -> {
                val agendaAvant = Stockage.reglages(context).agenda
                Stockage.ecrireReglages(context, m)
                val agenda = Stockage.reglages(context).agenda
                if (agenda != agendaAvant) {
                    if (agenda && !AgendaTelephone.permis(context)) ecran?.agendaDemande()
                    else Travail.execute { AgendaTelephone.synchroniser(context) }
                }
                if (!m.optBoolean("connecte", true)) {
                    Coffre.effacer(context)
                    Coffre.effacer(context, Coffre.ACCES)
                }
                injecter()
                Actualisation.planifier(context)
                Travail.execute { Tick.executer(context) }
            }
            "agenda" -> Travail.execute {
                Donnees.recevoir(context, m)
                web.post { ecran?.donneesRecues() }
            }
            "fini" -> fini?.invoke(m.optBoolean("ok"))
            "theme" -> ecran?.theme(m.optString("haut"), m.optString("bas"), m.optBoolean("sombre"))
            "widget" -> ecran?.widget(m.optString("modele"))
            "fichier" -> runCatching { Base64.decode(m.optString("donnees"), Base64.DEFAULT) }.getOrNull()
                ?.let { ecran?.fichier(m.optString("nom"), m.optString("type"), it) }
            "telecharger" -> m.optJSONObject("champs")?.let { champs ->
                ecran?.telecharger(m.optString("url"), champs.keys().asSequence().associateWith { champs.optString(it) })
            }
            "imprimer" -> ecran?.imprimer()
            "raccourci" -> ecran?.raccourci(m.optString("code"), m.optString("titre"))
            "tuile" -> ecran?.tuile()
            "fait" -> {
                Stockage.retirerFait(context, m.optString("id"))
                injecter()
            }
        }
    }
}
