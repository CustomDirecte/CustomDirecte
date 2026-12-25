package io.github.customdirecte.app

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.time.LocalDate
import java.time.LocalDateTime
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Un seul fil pour les fichiers, les alarmes et les widgets : rien ne se croise. */
val Travail = Executors.newSingleThreadExecutor()

/** Réglages, copie des données et quelques repères, dans la mémoire privée de l'application. */
object Stockage {
    private fun prefs(c: Context) = c.getSharedPreferences("customdirecte", Context.MODE_PRIVATE)
    private fun fichier(c: Context) = AtomicFile(File(c.filesDir, "agenda.json"))

    fun reglages(c: Context) = Reglages.lire(prefs(c).getString("reglages", null)?.let { runCatching { JSONObject(it) }.getOrNull() })
    fun ecrireReglages(c: Context, json: JSONObject) = prefs(c).edit().putString("reglages", json.toString()).apply()

    @Synchronized
    fun agendaJson(c: Context): JSONObject? = runCatching { JSONObject(String(fichier(c).readFully())) }.getOrNull()
    fun agenda(c: Context): Agenda = agendaJson(c)?.let { runCatching { Agenda.lire(it) }.getOrNull() } ?: Agenda.VIDE

    @Synchronized
    fun ecrireAgenda(c: Context, json: JSONObject) {
        val f = fichier(c)
        val sortie = f.startWrite()
        try {
            sortie.write(json.toString().toByteArray())
            f.finishWrite(sortie)
        } catch (e: Exception) {
            f.failWrite(sortie)
            throw e
        }
    }

    @Synchronized
    fun effacerAgenda(c: Context) = fichier(c).delete()

    fun dernierPassage(c: Context): LocalDateTime? = prefs(c).getString("passage", null)?.let(LocalDateTime::parse)
    fun noterPassage(c: Context, moment: LocalDateTime) = prefs(c).edit().putString("passage", moment.toString()).apply()

    /** Le suivi balayé ne revient pas avant le lendemain. */
    fun suiviMasque(c: Context) = prefs(c).getString("masque", null) == LocalDate.now().toString()
    fun masquerSuivi(c: Context) = prefs(c).edit().putString("masque", LocalDate.now().toString()).apply()

    /** La dernière page ouverte, pour y revenir au démarrage suivant. */
    fun adresse(c: Context): String? = prefs(c).getString("adresse", null)
    fun noterAdresse(c: Context, adresse: String?) = prefs(c).edit().putString("adresse", adresse).apply()

    fun couleurs(c: Context): Triple<Int, Int, Boolean>? = prefs(c).let {
        if (it.contains("haut")) Triple(it.getInt("haut", 0), it.getInt("bas", 0), it.getBoolean("sombre", false)) else null
    }
    fun noterCouleurs(c: Context, haut: Int, bas: Int, sombre: Boolean) =
        prefs(c).edit().putInt("haut", haut).putInt("bas", bas).putBoolean("sombre", sombre).apply()

    fun permissionDemandee(c: Context) = prefs(c).getBoolean("permission", false)
    fun noterPermissionDemandee(c: Context) = prefs(c).edit().putBoolean("permission", true).apply()
}

/** La session du site, chiffrée par une clé qui ne sort pas du téléphone (Android Keystore). */
object Coffre {
    private const val ALIAS = "session"
    private const val FORME = "AES/GCM/NoPadding"
    private fun fichier(c: Context) = File(c.filesDir, "session.bin")

    private fun cle(): SecretKey {
        val magasin = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (magasin.getKey(ALIAS, null) as SecretKey?)?.let { return it }
        val generateur = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generateur.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .build(),
        )
        return generateur.generateKey()
    }

    @Synchronized
    fun ecrire(c: Context, texte: String) {
        runCatching {
            val chiffre = Cipher.getInstance(FORME).apply { init(Cipher.ENCRYPT_MODE, cle()) }
            fichier(c).writeBytes(chiffre.iv + chiffre.doFinal(texte.toByteArray()))
        }
    }

    @Synchronized
    fun lire(c: Context): String? = runCatching {
        val octets = fichier(c).readBytes()
        val chiffre = Cipher.getInstance(FORME).apply { init(Cipher.DECRYPT_MODE, cle(), GCMParameterSpec(128, octets, 0, 12)) }
        String(chiffre.doFinal(octets, 12, octets.size - 12))
    }.getOrNull()

    @Synchronized
    fun effacer(c: Context) {
        fichier(c).delete()
    }
}
