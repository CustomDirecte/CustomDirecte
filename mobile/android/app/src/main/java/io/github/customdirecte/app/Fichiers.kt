package io.github.customdirecte.app

import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** Pièces jointes et documents : rangés dans « Téléchargements », puis ouverts. */
object Fichiers {
    class Recu(val nom: String, val type: String, val donnees: ByteArray)

    private fun propre(nom: String) = nom.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "_").trim().takeLast(120).ifEmpty { "document" }

    fun enregistrer(c: Context, nom: String, type: String, donnees: ByteArray): Uri {
        if (Build.VERSION.SDK_INT >= 29) {
            val valeurs = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, propre(nom))
                if (type.isNotBlank()) put(MediaStore.Downloads.MIME_TYPE, type)
            }
            val uri = c.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, valeurs)!!
            c.contentResolver.openOutputStream(uri)!!.use { it.write(donnees) }
            return uri
        }
        val fichier = File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), propre(nom))
        fichier.writeBytes(donnees)
        return FileProvider.getUriForFile(c, "${c.packageName}.fichiers", fichier)
    }

    fun ouvrir(c: Context, uri: Uri, type: String) {
        try {
            c.startActivity(
                Intent(Intent.ACTION_VIEW).setDataAndType(uri, type.ifBlank { "*/*" })
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK),
            )
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(c, "Enregistré dans Téléchargements", Toast.LENGTH_LONG).show()
        }
    }

    fun duSite(url: String): Boolean {
        val adresse = Uri.parse(url)
        val hote = adresse.host ?: return false
        return adresse.scheme == "https" && (hote == "ecoledirecte.com" || hote.endsWith(".ecoledirecte.com"))
    }

    /** Refait la demande du formulaire du site, avec ses cookies. Uniquement vers EcoleDirecte. Hors du fil principal. */
    fun telecharger(url: String, champs: Map<String, String>?, agent: String): Recu? {
        if (!duSite(url)) return null
        val liaison = URL(url).openConnection() as HttpURLConnection
        return try {
            liaison.connectTimeout = 20_000
            liaison.readTimeout = 60_000
            liaison.instanceFollowRedirects = false
            liaison.setRequestProperty("User-Agent", agent)
            liaison.setRequestProperty("Origin", SITE)
            liaison.setRequestProperty("Referer", "$SITE/")
            CookieManager.getInstance().getCookie(url)?.let { liaison.setRequestProperty("Cookie", it) }
            if (champs != null) {
                liaison.doOutput = true
                liaison.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                liaison.outputStream.use { sortie ->
                    sortie.write(champs.entries.joinToString("&") { "${URLEncoder.encode(it.key, "UTF-8")}=${URLEncoder.encode(it.value, "UTF-8")}" }.toByteArray())
                }
            }
            val disposition = liaison.getHeaderField("Content-Disposition")
            val type = liaison.contentType?.substringBefore(';').orEmpty()
            // Une réponse sans nom de fichier en JSON est un refus, pas un document.
            if (liaison.responseCode != 200 || (disposition == null && type == "application/json")) return null
            Recu(URLUtil.guessFileName(url, disposition, type), type, liaison.inputStream.use { it.readBytes() })
        } finally {
            liaison.disconnect()
        }
    }
}
