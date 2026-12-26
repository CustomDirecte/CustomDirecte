package io.github.customdirecte.app

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

val HM: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")
private val JOUR: DateTimeFormatter = DateTimeFormatter.ofPattern("EEE d", Locale.FRANCE)
private val JOUR_LONG: DateTimeFormatter = DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.FRANCE)

fun LocalDateTime.millis() = atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

/** « aujourd'hui », « demain » ou « mar. 3 ». */
fun LocalDate.nom(aujourdhui: LocalDate = LocalDate.now()) = when (this) {
    aujourdhui -> "aujourd'hui"
    aujourdhui.plusDays(1) -> "demain"
    else -> format(JOUR)
}

/** Un canal par sorte ; les notifications d'une sorte sont groupées, sauf le suivi. */
object Notifications {
    private const val SUIVI = "suivi"
    private const val COURS = "cours"
    private const val DEVOIRS = "devoirs"
    private const val NOTES = "notes"
    private const val MESSAGES = "messages"
    private const val RESUME = "resume"
    private const val ID_SUIVI = 1
    private const val ACCENT = 0xFFA3133C.toInt()
    /** Le soir qu'annonce une notification de devoirs, pour la refaire à l'identique. */
    private const val SOIR = "soir"

    private val NOMS = mapOf(COURS to "Cours", DEVOIRS to "Devoirs", NOTES to "Notes", MESSAGES to "Messages", RESUME to "Résumé")
    private val PAGES = mapOf(COURS to "EDT", DEVOIRS to "CAHIER_DE_TEXTES", NOTES to "NOTES", MESSAGES to "MESSAGERIE", RESUME to "EDT")

    fun canaux(c: Context) {
        fun canal(id: String, nom: String, importance: Int) = NotificationChannelCompat.Builder(id, importance).setName(nom)
        NotificationManagerCompat.from(c).createNotificationChannelsCompat(
            listOf(
                // Basse et non minimale : sinon Android 16 refuse la « Live Update ».
                canal(SUIVI, "Suivi", NotificationManagerCompat.IMPORTANCE_LOW).setShowBadge(false).build(),
                canal(COURS, "Cours", NotificationManagerCompat.IMPORTANCE_HIGH).build(),
                canal(DEVOIRS, "Devoirs", NotificationManagerCompat.IMPORTANCE_DEFAULT).build(),
                canal(NOTES, "Notes", NotificationManagerCompat.IMPORTANCE_DEFAULT).build(),
                canal(MESSAGES, "Messages", NotificationManagerCompat.IMPORTANCE_DEFAULT).build(),
                canal(RESUME, "Résumé", NotificationManagerCompat.IMPORTANCE_DEFAULT).build(),
            ),
        )
    }

    private fun ouvrir(c: Context, page: String): PendingIntent = PendingIntent.getActivity(
        c, page.hashCode(),
        Intent(c, MainActivity::class.java).putExtra("page", page)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun base(c: Context, canal: String, page: String, couleur: Int = ACCENT) = NotificationCompat.Builder(c, canal)
        .setSmallIcon(R.drawable.ic_notification)
        .setColor(couleur)
        .setContentIntent(ouvrir(c, page))

    private fun NotificationCompat.Builder.voir(c: Context, page: String) = addAction(R.drawable.ic_notification, "Voir", ouvrir(c, page))

    private fun liste(lignes: List<String>) = NotificationCompat.InboxStyle().also { style -> lignes.forEach { style.addLine(it) } }

    @SuppressLint("MissingPermission")
    private fun envoyer(c: Context, id: Int, notification: Notification) {
        val gestion = NotificationManagerCompat.from(c)
        if (gestion.areNotificationsEnabled()) gestion.notify(id, notification)
    }

    private fun idGroupe(canal: String) = "groupe $canal".hashCode()

    /** La notification, puis l'en-tête de son groupe, qui ne sonne pas de lui-même. */
    private fun publier(c: Context, canal: String, cle: String, constructeur: NotificationCompat.Builder, silencieux: Boolean = false) {
        constructeur.setAutoCancel(true).setGroup(canal)
        if (silencieux) constructeur.setSilent(true)
        envoyer(c, cle.hashCode(), constructeur.build())
        envoyer(
            c, idGroupe(canal),
            base(c, canal, PAGES.getValue(canal))
                .setContentTitle(NOMS.getValue(canal))
                .setGroup(canal)
                .setGroupSummary(true)
                .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
                .setAutoCancel(true)
                .build(),
        )
    }

    /** Retire une notification, et l'en-tête de son groupe s'il ne reste qu'elle. */
    private fun retirer(c: Context, canal: String, cle: String) {
        val gestion = c.getSystemService(NotificationManager::class.java)
        val id = cle.hashCode()
        val reste = gestion.activeNotifications.any { it.id != id && it.id != idGroupe(canal) && it.notification.group == canal }
        gestion.cancel(id)
        if (!reste) gestion.cancel(idGroupe(canal))
    }

    fun toutEffacer(c: Context) = NotificationManagerCompat.from(c).cancelAll()

    private fun avecPrenom(prenom: String, titre: String) = if (prenom.isEmpty()) titre else "$prenom : $titre"
    private fun lieu(cours: Cours) = listOf(cours.salle, cours.prof).filter { it.isNotEmpty() }.joinToString(" · ")
    private fun avecSalle(titre: String, salle: String) = if (salle.isEmpty()) titre else "$titre · $salle"
    private fun teinte(couleur: String) = runCatching { Color.parseColor(couleur) }.getOrDefault(ACCENT)
    private fun jourLong(jour: LocalDate) = jour.format(JOUR_LONG).replaceFirstChar { it.uppercase() }

    /* ── Suivi ── */

    /** La notification qui reste : le cours en cours et son compte à rebours, ou le prochain. */
    fun suivi(c: Context, suivi: Logique.Suivi?, maintenant: LocalDateTime, avecProf: Boolean = true) {
        if (suivi == null || Stockage.suiviMasque(c)) {
            NotificationManagerCompat.from(c).cancel(ID_SUIVI)
            return
        }
        val principal = when (suivi) {
            is Logique.Suivi.EnCours -> suivi.cours
            is Logique.Suivi.Bientot -> suivi.suivant
        }
        val b = base(c, SUIVI, "EDT", teinte(principal.couleur))
            .setContentTitle(avecSalle(principal.titre, principal.salle))
            .setShortCriticalText(Logique.puce(principal))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setRequestPromotedOngoing(true)
            .setDeleteIntent(
                PendingIntent.getBroadcast(
                    c, 3, Intent(c, AlarmeReceiver::class.java).setAction(AlarmeReceiver.MASQUER),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                ),
            )
        if (avecProf && principal.prof.isNotEmpty()) b.setSubText(principal.prof)
        // Android 16.0 ne promeut en « Live Update » qu'une notification colorée ; les versions suivantes l'interdisent.
        if (Build.VERSION.SDK_INT == 36 && Build.VERSION.SDK_INT_FULL == Build.VERSION_CODES_FULL.BAKLAVA) b.setColorized(true)
        when (suivi) {
            is Logique.Suivi.EnCours -> {
                val cours = suivi.cours
                val puis = suivi.suivant?.let { " · puis ${avecSalle(it.abrege, it.salle)} à ${it.debut.format(HM)}" } ?: ""
                val total = Duration.between(cours.debut, cours.fin).toMinutes().toInt().coerceAtLeast(1)
                val fait = Duration.between(cours.debut, maintenant).toMinutes().toInt().coerceIn(0, total)
                b.setContentText("Fin à ${cours.fin.format(HM)}$puis")
                    .setWhen(cours.fin.millis())
                if (Build.VERSION.SDK_INT >= 36) {
                    b.setStyle(
                        NotificationCompat.ProgressStyle()
                            .setProgressSegments(listOf(NotificationCompat.ProgressStyle.Segment(total).setColor(teinte(cours.couleur))))
                            .setProgress(fait),
                    )
                } else {
                    b.setProgress(total, fait, false)
                }
            }
            is Logique.Suivi.Bientot -> b
                .setContentText("Commence à ${suivi.suivant.debut.format(HM)}")
                .setWhen(suivi.suivant.debut.millis())
        }
        envoyer(c, ID_SUIVI, b.build())
    }

    /* ── Programmées ── */

    /** Une alerte dont le moment est venu. */
    fun alerte(c: Context, eleve: Eleve, prenom: String, alerte: Logique.Alerte, maintenant: LocalDateTime) {
        val aujourdhui = maintenant.toLocalDate()
        when (alerte.sorte) {
            Logique.Sorte.RAPPEL -> alerte.cours.firstOrNull { it.debut > maintenant }?.let { rappel(c, prenom, it, maintenant) }
            Logique.Sorte.REVEIL -> alerte.cours.firstOrNull { it.debut > maintenant }?.let { premier(c, prenom, it, maintenant) }
            Logique.Sorte.MATIN -> if (alerte.jour == aujourdhui) resume(c, prenom, alerte.cours, alerte.devoirs, maintenant)
            Logique.Sorte.DEVOIRS -> devoirs(c, eleve, prenom, alerte.devoirs, alerte.jour)
            Logique.Sorte.CONTROLE -> alerte.devoirs.firstOrNull()?.let { devoir ->
                val jours = ChronoUnit.DAYS.between(aujourdhui, devoir.jour)
                if (jours >= 0) controle(c, prenom, devoir, jours, Logique.couleur(eleve.cours.orEmpty(), devoir.matiere, devoir.court))
            }
        }
    }

    fun rappel(c: Context, prenom: String, cours: Cours, maintenant: LocalDateTime = LocalDateTime.now()) {
        val minutes = Logique.minutesAvant(maintenant, cours.debut)
        val titre = if (minutes > 0) "${cours.abrege} dans $minutes min" else "${cours.abrege} à ${cours.debut.format(HM)}"
        publier(
            c, COURS, "rappel ${cours.debut} ${cours.titre}",
            base(c, COURS, "EDT", teinte(cours.couleur))
                .setContentTitle(avecPrenom(prenom, titre))
                .setContentText(lieu(cours))
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setTimeoutAfter((Duration.between(maintenant, cours.debut).toMillis() + 5 * 60_000).coerceAtLeast(60_000))
                .voir(c, "EDT"),
        )
    }

    private fun premier(c: Context, prenom: String, cours: Cours, maintenant: LocalDateTime) = publier(
        c, COURS, "premier $prenom ${cours.debut.toLocalDate()}",
        base(c, COURS, "EDT", teinte(cours.couleur))
            .setContentTitle(avecPrenom(prenom, "${cours.abrege} à ${cours.debut.format(HM)}"))
            .setContentText(listOf("Premier cours", cours.salle, cours.prof).filter { it.isNotEmpty() }.joinToString(" · "))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setTimeoutAfter((Duration.between(maintenant, cours.debut).toMillis() + 5 * 60_000).coerceAtLeast(60_000))
            .voir(c, "EDT"),
    )

    /** La journée qui commence : ses cours, puis ce qui sort de l'ordinaire. */
    fun resume(c: Context, prenom: String, cours: List<Cours>, devoirs: List<Devoir>, maintenant: LocalDateTime = LocalDateTime.now()) {
        val tenus = cours.filter { !it.annule }
        if (tenus.isEmpty()) return
        val debut = tenus.minOf { it.debut }
        val fin = tenus.maxOf { it.fin }
        val titre = "${tenus.size} cours, ${Logique.heureCourte(debut)} – ${Logique.heureCourte(fin)}"
        val points = mutableListOf<String>()
        cours.filter { it.annule }.forEach { points.add("Annulé : ${it.abrege} (${it.debut.format(HM)})") }
        val (controles, autres) = devoirs.partition { it.interro }
        if (controles.isNotEmpty()) points.add("Contrôle : ${controles.joinToString(", ") { it.abrege }}")
        if (autres.isNotEmpty()) points.add("Devoirs : ${autres.joinToString(", ") { it.abrege }}")
        if (points.isEmpty()) {
            val premier = tenus.sortedBy { it.debut }.first()
            points.add("Premier cours : ${avecSalle(premier.abrege, premier.salle)}")
        }
        publier(
            c, RESUME, "resume $prenom",
            base(c, RESUME, "EDT")
                .setContentTitle(avecPrenom(prenom, titre))
                .setContentText(points.joinToString(" · "))
                .setStyle(liste(points))
                .setTimeoutAfter(Duration.between(maintenant, fin).toMillis().coerceAtLeast(3_600_000))
                .voir(c, "EDT"),
        )
    }

    /** Les devoirs annoncés le soir `soir`. `discret` : remise à jour après « Devoir fait », sans sonner de nouveau. */
    fun devoirs(c: Context, eleve: Eleve, prenom: String, devoirs: List<Devoir>, soir: LocalDate, discret: Boolean = false) {
        val cle = "devoirs $prenom"
        if (devoirs.isEmpty()) {
            retirer(c, DEVOIRS, cle)
            return
        }
        val plusieursJours = devoirs.map { it.jour }.distinct().size > 1
        val lignes = devoirs.map {
            listOf(it.abrege, if (it.interro) "Contrôle" else "", if (plusieursJours) Logique.jourSemaine(it.jour) else "")
                .filter { texte -> texte.isNotEmpty() }.joinToString(" · ")
        }
        val combien = if (devoirs.size == 1) "1 devoir" else "${devoirs.size} devoirs"
        val couleur = if (devoirs.size == 1) teinte(Logique.couleur(eleve.cours.orEmpty(), devoirs[0].matiere, devoirs[0].court)) else ACCENT
        val constructeur = base(c, DEVOIRS, "CAHIER_DE_TEXTES", couleur)
            .setContentTitle(avecPrenom(prenom, "${Logique.quandDevoirs(soir, devoirs)} : $combien"))
            .setContentText(lignes.joinToString(", "))
            .setStyle(liste(lignes))
            .addExtras(Bundle().apply { putString(SOIR, soir.toString()) })
            .setOnlyAlertOnce(discret)
        // Android montre trois boutons au plus : deux devoirs à cocher, puis « Voir ».
        if (eleve.cochable) devoirs.take(2).forEach { d ->
            val texte = if (devoirs.size == 1) "Devoir fait" else "Fait : ${d.abrege}"
            val intention = Intent(c, AlarmeReceiver::class.java).setAction(AlarmeReceiver.FAIT)
                .setData(Uri.fromParts("devoir", d.id, null))
                .putExtra("eleve", eleve.id).putExtra("id", d.id).putExtra("jour", d.jour.toString())
            constructeur.addAction(
                R.drawable.ic_notification, texte,
                PendingIntent.getBroadcast(c, 0, intention, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
            )
        }
        publier(c, DEVOIRS, cle, constructeur.voir(c, "CAHIER_DE_TEXTES"), silencieux = discret)
    }

    /** Après « Devoir fait » : la notification encore affichée est refaite ; aucune n'est créée. */
    fun majDevoirs(c: Context, eleve: Eleve, prenom: String, weekend: Boolean) {
        val id = "devoirs $prenom".hashCode()
        val affichee = c.getSystemService(NotificationManager::class.java).activeNotifications.firstOrNull { it.id == id } ?: return
        val soir = affichee.notification.extras.getString(SOIR)?.let(LocalDate::parse) ?: return
        val jours = Logique.joursAnnonces(soir, weekend)
        val reste = eleve.devoirs.orEmpty().filter { !it.fait && it.jour in jours }.sortedBy { it.jour }
        devoirs(c, eleve, prenom, reste, soir, discret = true)
    }

    private fun controle(c: Context, prenom: String, devoir: Devoir, jours: Long, couleur: String) {
        val dans = when (jours) {
            0L -> "aujourd'hui"
            1L -> "demain"
            else -> "dans $jours jours"
        }
        publier(
            c, DEVOIRS, "controle ${devoir.id}",
            base(c, DEVOIRS, "CAHIER_DE_TEXTES", teinte(couleur))
                .setContentTitle(avecPrenom(prenom, "Contrôle ${Logique.deMatiere(devoir.abrege)} $dans"))
                .setContentText(jourLong(devoir.jour))
                .voir(c, "CAHIER_DE_TEXTES"),
        )
    }

    /* ── Dès qu'elles arrivent ; `silencieux` la nuit ── */

    fun changements(c: Context, prenom: String, changements: List<Logique.Changement>, silencieux: Boolean = false, maintenant: LocalDateTime = LocalDateTime.now()) {
        for ((cours, type, ancienneSalle) in changements) {
            val quand = Logique.jourEtHeure(cours.debut, maintenant.toLocalDate())
            val (titre, texte) = when (type) {
                Logique.Type.ANNULE -> "Cours annulé : ${cours.abrege}" to quand
                Logique.Type.SALLE -> "${cours.abrege} : salle ${cours.salle}" to "$quand, au lieu de $ancienneSalle"
            }
            publier(
                c, COURS, "changement ${cours.debut} ${cours.titre}",
                base(c, COURS, "EDT", teinte(cours.couleur)).setContentTitle(avecPrenom(prenom, titre)).setContentText(texte).voir(c, "EDT"),
                silencieux,
            )
        }
    }

    /** La valeur n'est écrite que si l'élève l'a demandé : l'écran verrouillé se lit par-dessus l'épaule. */
    fun notes(c: Context, eleve: Eleve, prenom: String, notes: List<Note>, valeur: Boolean, silencieux: Boolean = false) {
        for (note in notes.take(5)) {
            val b = base(c, NOTES, "NOTES", teinte(Logique.couleur(eleve.cours.orEmpty(), note.matiere, note.court)))
                .setContentTitle(avecPrenom(prenom, "Nouvelle note : ${note.abrege}"))
                .voir(c, "NOTES")
            if (valeur && note.valeur.isNotBlank()) b.setContentText(if (note.sur.isBlank()) note.valeur else "${note.valeur}/${note.sur}")
            publier(c, NOTES, "note ${note.id}", b, silencieux)
        }
    }

    fun messages(c: Context, prenom: String, combien: Int, silencieux: Boolean = false) {
        val titre = if (combien == 1) "1 nouveau message" else "$combien nouveaux messages"
        publier(
            c, MESSAGES, "messages $prenom",
            base(c, MESSAGES, "MESSAGERIE").setContentTitle(avecPrenom(prenom, titre))
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .voir(c, "MESSAGERIE"),
            silencieux,
        )
    }

    /** Plus rien à lire : la notification n'a plus de raison d'être. */
    fun messagesLus(c: Context, prenom: String) = retirer(c, MESSAGES, "messages $prenom")
}
