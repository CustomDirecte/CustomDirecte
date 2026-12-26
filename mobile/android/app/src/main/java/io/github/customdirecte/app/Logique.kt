package io.github.customdirecte.app

import java.time.DayOfWeek
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

private val MOIS = DateTimeFormatter.ofPattern("d MMM", Locale.FRANCE)

/** Quoi montrer et quand : sans Android, pour être testé seul. */
object Logique {
    sealed interface Suivi {
        data class EnCours(val cours: Cours, val suivant: Cours?) : Suivi
        data class Bientot(val suivant: Cours) : Suivi
    }

    /** `avance` : le suivi apparaît ce nombre de minutes avant le premier cours de la journée. */
    fun suivi(cours: List<Cours>, maintenant: LocalDateTime, avance: Int = 30): Suivi? {
        val jour = maintenant.toLocalDate()
        val duJour = cours.filter { !it.annule && it.debut.toLocalDate() == jour }.sortedBy { it.debut }
        duJour.firstOrNull { maintenant >= it.debut && maintenant < it.fin }?.let { actuel ->
            return Suivi.EnCours(actuel, duJour.firstOrNull { it.debut >= actuel.fin })
        }
        val suivant = duJour.firstOrNull { it.debut > maintenant } ?: return null
        val dejaCommence = duJour.any { it.fin <= maintenant }
        return if (dejaCommence || suivant.debut <= maintenant.plusMinutes(avance.toLong())) Suivi.Bientot(suivant) else null
    }

    /* ── Notifications programmées ── */

    enum class Sorte { RAPPEL, REVEIL, MATIN, DEVOIRS, CONTROLE }

    data class Alerte(
        val moment: LocalDateTime,
        val sorte: Sorte,
        /** Le jour des cours ou du résumé, le soir des devoirs, le jour du contrôle. */
        val jour: LocalDate,
        val cours: List<Cours> = emptyList(),
        val devoirs: List<Devoir> = emptyList(),
    )

    fun deNuit(moment: LocalDateTime) = moment.hour >= 21 || moment.hour < 7

    /** Ce qui était programmé la nuit attend 7 h. */
    fun horsNuit(moment: LocalDateTime): LocalDateTime = when {
        moment.hour >= 21 -> moment.toLocalDate().plusDays(1).atTime(7, 0)
        moment.hour < 7 -> moment.toLocalDate().atTime(7, 0)
        else -> moment
    }

    private fun finDeSemaine(jour: LocalDate) = jour.dayOfWeek == DayOfWeek.SATURDAY || jour.dayOfWeek == DayOfWeek.SUNDAY

    /** Les jours de devoirs annoncés un soir. Avec `weekend`, rien le samedi ni le dimanche : le vendredi va jusqu'au lundi. */
    fun joursAnnonces(soir: LocalDate, weekend: Boolean): List<LocalDate> = when {
        !weekend -> listOf(soir.plusDays(1))
        finDeSemaine(soir) -> emptyList()
        soir.dayOfWeek == DayOfWeek.FRIDAY -> listOf(soir.plusDays(1), soir.plusDays(2), soir.plusDays(3))
        else -> listOf(soir.plusDays(1))
    }

    /**
     * Toutes les notifications programmées d'un élève autour d'un moment, nuit et week-end pris en compte.
     * La même liste sert à les envoyer et à programmer l'alarme suivante.
     */
    fun alertes(cours: List<Cours>, devoirs: List<Devoir>, r: Reglages, maintenant: LocalDateTime): List<Alerte> {
        if (!r.notifications) return emptyList()
        val liste = mutableListOf<Alerte>()
        fun deplacee(moment: LocalDateTime) = if (r.nuit) horsNuit(moment) else moment
        val tenus = cours.filter { !it.annule }
        val parJour = tenus.groupBy { it.debut.toLocalDate() }

        // Rappel et premier cours ne sont pas déplacés par la nuit : ils n'ont de sens qu'avant le cours.
        val premiers = parJour.mapValues { (_, duJour) -> duJour.sortedBy { it.debut }.first() }
        if (r.avant > 0) {
            // Au premier cours, l'alerte « Premier cours » au même moment suffit.
            tenus.filter { r.reveil != r.avant || it != premiers[it.debut.toLocalDate()] }
                .forEach { liste.add(Alerte(it.debut.minusMinutes(r.avant.toLong()), Sorte.RAPPEL, it.debut.toLocalDate(), listOf(it))) }
        }
        if (r.reveil > 0) {
            for ((jour, premier) in premiers) {
                liste.add(Alerte(premier.debut.minusMinutes(r.reveil.toLong()), Sorte.REVEIL, jour, listOf(premier)))
            }
        }
        if (r.matin > 0) {
            for (jour in parJour.keys) {
                if (r.weekend && finDeSemaine(jour)) continue
                liste.add(
                    Alerte(
                        deplacee(jour.atTime(r.matin, 0)), Sorte.MATIN, jour,
                        cours.filter { it.debut.toLocalDate() == jour }.sortedBy { it.debut },
                        devoirs.filter { it.jour == jour && !it.fait },
                    ),
                )
            }
        }
        if (r.devoirs > 0) {
            for (ecart in -1L..14L) {
                val soir = maintenant.toLocalDate().plusDays(ecart)
                val jours = joursAnnonces(soir, r.weekend)
                val aFaire = devoirs.filter { !it.fait && it.jour in jours }.sortedBy { it.jour }
                if (aFaire.isNotEmpty()) liste.add(Alerte(deplacee(soir.atTime(r.devoirs, 0)), Sorte.DEVOIRS, soir, devoirs = aFaire))
            }
        }
        if (r.controles > 0) {
            val heure = if (r.devoirs > 0) r.devoirs else 18
            for (devoir in devoirs.filter { it.interro }) {
                var veille = devoir.jour.minusDays(r.controles.toLong())
                // Une alerte qui tomberait le week-end part le vendredi, plutôt que d'être perdue.
                if (r.weekend) while (finDeSemaine(veille)) veille = veille.minusDays(1)
                liste.add(Alerte(deplacee(veille.atTime(heure, 0)), Sorte.CONTROLE, devoir.jour, devoirs = listOf(devoir)))
            }
        }
        return liste
    }

    /** Le prochain moment où quelque chose change : un cours, une notification ou le jour. */
    fun echeance(agenda: Agenda, reglages: Reglages, maintenant: LocalDateTime): LocalDateTime {
        val moments = mutableListOf(maintenant.toLocalDate().plusDays(1).atStartOfDay())
        for (eleve in agenda.eleves) {
            for (c in eleve.cours.orEmpty()) {
                if (c.annule) continue
                // Une heure avant, les widgets commencent à compter les minutes.
                moments.add(c.debut.minusMinutes(60))
                moments.add(c.debut)
                moments.add(c.fin)
                if (reglages.suivi) moments.add(c.debut.minusMinutes(reglages.suiviAvant.toLong()))
            }
            alertes(eleve.cours.orEmpty(), eleve.devoirs.orEmpty(), reglages, maintenant).forEach { moments.add(it.moment) }
        }
        return moments.filter { it > maintenant }.min()
    }

    /** Toutes les combien de minutes redessiner : la barre d'un cours, ou le décompte avant le suivant. */
    fun rythme(cours: List<Cours>, maintenant: LocalDateTime): Long? {
        val tenus = cours.filter { !it.annule }
        return when {
            tenus.any { maintenant >= it.debut && maintenant < it.fin } -> 5L
            tenus.any { it.debut > maintenant && it.debut <= maintenant.plusMinutes(60) } -> 1L
            else -> null
        }
    }

    enum class Type { ANNULE, SALLE }
    data class Changement(val cours: Cours, val type: Type, val ancienneSalle: String = "")

    /** Cours des sept prochains jours annulés ou déplacés depuis la copie précédente. */
    fun changements(ancien: List<Cours>?, nouveau: List<Cours>, maintenant: LocalDateTime): List<Changement> {
        if (ancien.isNullOrEmpty()) return emptyList()
        val parId = ancien.filter { it.id.isNotBlank() }.associateBy { it.id }
        val parPlace = ancien.associateBy { it.debut to it.titre }
        val limite = maintenant.plusDays(7)
        return nouveau.filter { it.debut > maintenant && it.debut < limite }.mapNotNull { c ->
            val avant = parId[c.id] ?: parPlace[c.debut to c.titre] ?: return@mapNotNull null
            when {
                c.annule && !avant.annule -> Changement(c, Type.ANNULE)
                !c.annule && avant.salle.isNotEmpty() && c.salle.isNotEmpty() && avant.salle != c.salle -> Changement(c, Type.SALLE, avant.salle)
                else -> null
            }
        }
    }

    /** Rien à la première lecture : tout serait « nouveau ». */
    fun nouvellesNotes(ancien: List<Note>?, nouveau: List<Note>): List<Note> {
        if (ancien.isNullOrEmpty()) return emptyList()
        val connues = ancien.mapTo(HashSet()) { it.id }
        return nouveau.filter { it.id !in connues }
    }

    /** De combien le nombre de messages non lus a augmenté. */
    fun nouveauxMessages(avant: Int?, apres: Int?) = if (avant == null || apres == null) 0 else maxOf(0, apres - avant)

    /* ── Ce qui s'écrit ── */

    /** Le cours en cours, ou le suivant. */
    fun prochain(cours: List<Cours>, maintenant: LocalDateTime): Cours? =
        cours.filter { !it.annule && it.fin > maintenant }.minByOrNull { it.debut }

    /** La réponse à « mon prochain cours » : un titre et un détail. */
    fun resume(cours: List<Cours>, maintenant: LocalDateTime): Pair<String, String> {
        val c = prochain(cours, maintenant) ?: return "Aucun cours à venir" to ""
        val salle = if (c.salle.isEmpty()) "" else " · ${c.salle}"
        return if (c.debut <= maintenant) "En cours : ${c.titre}" to "Jusqu'à ${c.fin.format(HM)}$salle"
        else c.titre to "${c.debut.toLocalDate().nom(maintenant.toLocalDate())} à ${c.debut.format(HM)}$salle"
    }

    /** La journée à montrer : aujourd'hui s'il reste un cours, sinon le prochain jour qui en a. */
    fun jourAffiche(cours: List<Cours>, maintenant: LocalDateTime): LocalDate? =
        cours.filter { it.fin > maintenant }.minByOrNull { it.debut }?.debut?.toLocalDate()

    /** L'élève suivi : le premier qui a des cours. */
    fun eleveSuivi(agenda: Agenda): Eleve? = agenda.eleves.firstOrNull { !it.cours.isNullOrEmpty() }

    /** Les minutes entières qui restent, arrondies au-dessus. */
    fun minutesAvant(maintenant: LocalDateTime, debut: LocalDateTime): Long = (Duration.between(maintenant, debut).seconds + 59) / 60

    /** En haut d'un widget : « En cours », « Dans 12 min », « 14:00 », « Demain 08:00 ». */
    fun moment(cours: Cours, maintenant: LocalDateTime): String {
        if (cours.debut <= maintenant) return "En cours"
        val minutes = minutesAvant(maintenant, cours.debut)
        if (minutes < 60) return "Dans $minutes min"
        val jour = cours.debut.toLocalDate()
        val heure = cours.debut.format(HM)
        return if (jour == maintenant.toLocalDate()) heure
        else "${jour.nom(maintenant.toLocalDate()).replaceFirstChar { it.uppercase() }} $heure"
    }

    /** « 8 h », « 8 h 30 ». */
    fun heureCourte(moment: LocalDateTime): String =
        if (moment.minute == 0) "${moment.hour} h" else "${moment.hour} h ${moment.minute.toString().padStart(2, '0')}"

    /** « de maths », « d'anglais », « de SVT » : un sigle garde ses majuscules. */
    fun deMatiere(nom: String): String {
        if (nom.isEmpty()) return ""
        val sigle = nom.length > 1 && nom[1].isUpperCase()
        val mot = if (sigle) nom else nom.replaceFirstChar { it.lowercase() }
        return if (mot.first().lowercaseChar() in "aeiouyhéèê") "d'$mot" else "de $mot"
    }

    /** Le texte de la puce d'Android 16 : « Maths B12 », une douzaine de caractères. */
    fun puce(cours: Cours, longueur: Int = 12): String {
        val matiere = cours.abrege
        val salle = cours.salle
        fun couper(texte: String, n: Int) = texte.take(n).trimEnd(' ', '-')
        if (salle.isEmpty()) return couper(matiere, longueur)
        val entier = "$matiere $salle"
        if (entier.length <= longueur) return entier
        // La salle d'abord : c'est elle qu'on cherche entre deux cours.
        val reste = longueur - salle.length - 1
        return if (reste >= 3) "${couper(matiere, reste)} $salle" else couper(salle, longueur)
    }

    /** « Pour demain », « Pour lundi » ou « D'ici lundi » pour les devoirs annoncés un soir. */
    fun quandDevoirs(soir: LocalDate, devoirs: List<Devoir>): String {
        val jours = devoirs.map { it.jour }.distinct().sorted()
        val dernier = jours.lastOrNull() ?: soir.plusDays(1)
        fun nom(jour: LocalDate) = if (jour == soir.plusDays(1)) "demain" else jourSemaine(jour)
        return if (jours.size <= 1) "Pour ${nom(dernier)}" else "D'ici ${nom(dernier)}"
    }

    fun jourSemaine(jour: LocalDate): String = jour.dayOfWeek.getDisplayName(java.time.format.TextStyle.FULL, Locale.FRANCE)

    /** « Aujourd'hui 14:00 », « Jeudi 14:00 » : les changements ne portent que sur sept jours. */
    fun jourEtHeure(moment: LocalDateTime, aujourdhui: LocalDate): String {
        val jour = moment.toLocalDate()
        val nom = when (jour) {
            aujourdhui -> "Aujourd'hui"
            aujourdhui.plusDays(1) -> "Demain"
            else -> jourSemaine(jour).replaceFirstChar { it.uppercase() }
        }
        return "$nom ${moment.format(HM)}"
    }

    /** Le groupe d'un devoir dans le widget. */
    fun groupe(jour: LocalDate, aujourdhui: LocalDate): String = when {
        jour <= aujourdhui -> "Aujourd'hui"
        jour == aujourdhui.plusDays(1) -> "Demain"
        jour <= aujourdhui.with(DayOfWeek.SUNDAY) -> "Cette semaine"
        else -> "Plus tard"
    }

    /** Les notes, la plus récente d'abord ; sans date de saisie, la dernière reçue d'abord. */
    fun notesRecentes(notes: List<Note>): List<Note> = notes.asReversed().sortedByDescending { it.saisie }

    /** « auj. », « hier », « 3 j » ou « 12 mars » ; rien si la date manque. */
    fun dateRelative(saisie: String, aujourdhui: LocalDate): String {
        val jour = runCatching { LocalDate.parse(saisie.take(10)) }.getOrNull() ?: return ""
        val ecart = ChronoUnit.DAYS.between(jour, aujourdhui)
        return when {
            ecart == 0L -> "auj."
            ecart == 1L -> "hier"
            ecart in 2L..6L -> "$ecart j"
            else -> jour.format(MOIS)
        }
    }

    /** La couleur d'une matière, retrouvée dans les cours ; vide si aucun cours ne la porte. */
    fun couleur(cours: List<Cours>, matiere: String, court: String): String =
        (
            cours.firstOrNull { it.couleur.isNotEmpty() && it.titre.equals(matiere, ignoreCase = true) }
                ?: cours.firstOrNull { it.couleur.isNotEmpty() && court.isNotEmpty() && it.court.equals(court, ignoreCase = true) }
            )?.couleur.orEmpty()

    /** `#rrggbb` en couleur opaque ; `null` pour le reste. */
    fun hexa(texte: String): Long? =
        if (texte.length == 7 && texte.startsWith("#")) texte.substring(1).toLongOrNull(16)?.let { 0xFF000000L or it } else null

    /** Une pause d'au moins une demi-heure entre midi et deux. */
    fun pauseMidi(avant: Cours, apres: Cours): Boolean =
        Duration.between(avant.fin, apres.debut).toMinutes() >= 30 &&
            avant.fin.toLocalTime() <= LocalTime.of(14, 0) && apres.debut.toLocalTime() >= LocalTime.of(12, 0)
}
