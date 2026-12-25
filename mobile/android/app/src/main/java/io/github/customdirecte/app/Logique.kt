package io.github.customdirecte.app

import java.time.LocalDate
import java.time.LocalDateTime

/** Quoi montrer et quand : sans Android, pour être testé seul. */
object Logique {
    /** Le suivi apparaît ce nombre de minutes avant le premier cours de la journée. */
    const val AVANCE_MINUTES = 30L

    sealed interface Suivi {
        data class EnCours(val cours: Cours, val suivant: Cours?) : Suivi
        data class Bientot(val suivant: Cours) : Suivi
    }

    fun suivi(cours: List<Cours>, maintenant: LocalDateTime): Suivi? {
        val jour = maintenant.toLocalDate()
        val duJour = cours.filter { !it.annule && it.debut.toLocalDate() == jour }.sortedBy { it.debut }
        duJour.firstOrNull { maintenant >= it.debut && maintenant < it.fin }?.let { actuel ->
            return Suivi.EnCours(actuel, duJour.firstOrNull { it.debut >= actuel.fin })
        }
        val suivant = duJour.firstOrNull { it.debut > maintenant } ?: return null
        val dejaCommence = duJour.any { it.fin <= maintenant }
        return if (dejaCommence || suivant.debut <= maintenant.plusMinutes(AVANCE_MINUTES)) Suivi.Bientot(suivant) else null
    }

    /** Le prochain moment où quelque chose change : un cours, un rappel, les devoirs du soir ou le jour. */
    fun echeance(cours: List<Cours>, reglages: Reglages, maintenant: LocalDateTime): LocalDateTime {
        val jour = maintenant.toLocalDate()
        val moments = mutableListOf(jour.plusDays(1).atStartOfDay())
        for (c in cours) {
            if (c.annule) continue
            moments += listOf(c.debut.minusMinutes(AVANCE_MINUTES), c.debut, c.fin)
            if (reglages.avant > 0) moments += c.debut.minusMinutes(reglages.avant.toLong())
        }
        if (reglages.devoirs > 0) moments += listOf(jour.atTime(reglages.devoirs, 0), jour.plusDays(1).atTime(reglages.devoirs, 0))
        return moments.filter { it > maintenant }.min()
    }

    /** Les cours dont le rappel tombe entre les deux moments et qui n'ont pas commencé. */
    fun rappels(cours: List<Cours>, avant: Int, depuis: LocalDateTime, maintenant: LocalDateTime): List<Cours> =
        if (avant <= 0) emptyList()
        else cours.filter {
            val rappel = it.debut.minusMinutes(avant.toLong())
            !it.annule && rappel > depuis && rappel <= maintenant && it.debut > maintenant
        }

    fun soirDesDevoirs(heure: Int, depuis: LocalDateTime, maintenant: LocalDateTime): Boolean {
        if (heure <= 0) return false
        val moment = maintenant.toLocalDate().atTime(heure, 0)
        return moment > depuis && moment <= maintenant
    }

    fun devoirsPourDemain(devoirs: List<Devoir>, aujourdhui: LocalDate) = devoirs.filter { it.jour == aujourdhui.plusDays(1) && !it.fait }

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

    /** La journée à montrer : aujourd'hui s'il reste un cours, sinon le prochain jour qui en a. */
    fun jourAffiche(cours: List<Cours>, maintenant: LocalDateTime): LocalDate? =
        cours.filter { it.fin > maintenant }.minByOrNull { it.debut }?.debut?.toLocalDate()

    /** L'élève suivi : le premier qui a des cours. */
    fun eleveSuivi(agenda: Agenda): Eleve? = agenda.eleves.firstOrNull { !it.cours.isNullOrEmpty() }
}
