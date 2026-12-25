package io.github.customdirecte.app

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class LogiqueTest {
    private val jour = LocalDate.of(2026, 3, 2)
    private fun a(heure: Int, minute: Int = 0): LocalDateTime = jour.atTime(heure, minute)
    private fun cours(id: String, debut: Int, salle: String = "A1", annule: Boolean = false) =
        Cours(id, a(debut), a(debut + 1), "Matière $id", salle, annule = annule)

    private val journee = listOf(cours("m", 8), cours("x", 9, annule = true), cours("h", 10))

    @Test fun leSuiviCommenceUneDemiHeureAvant() {
        assertNull(Logique.suivi(journee, a(7, 0)))
        assertEquals("m", (Logique.suivi(journee, a(7, 40)) as Logique.Suivi.Bientot).suivant.id)
    }

    @Test fun pendantUnCoursLeSuivantSauteLesAnnules() {
        val suivi = Logique.suivi(journee, a(8, 30)) as Logique.Suivi.EnCours
        assertEquals("m", suivi.cours.id)
        assertEquals("h", suivi.suivant?.id)
    }

    @Test fun entreDeuxCoursEtApresLeDernier() {
        assertEquals("h", (Logique.suivi(journee, a(9, 0)) as Logique.Suivi.Bientot).suivant.id)
        assertNull(Logique.suivi(journee, a(11, 0)))
    }

    @Test fun laProchaineEcheanceEstLaPlusProche() {
        assertEquals(a(7, 30), Logique.echeance(journee, Reglages(), a(7, 0)))
        assertEquals(a(9, 0), Logique.echeance(journee, Reglages(), a(8, 0)))
        assertEquals(a(9, 50), Logique.echeance(journee, Reglages(avant = 10), a(9, 30)))
        assertEquals(a(18, 0), Logique.echeance(journee, Reglages(), a(12, 0)))
        assertEquals(jour.plusDays(1).atStartOfDay(), Logique.echeance(journee, Reglages(devoirs = 0), a(12, 0)))
    }

    @Test fun unRappelNeSonneQuUneFois() {
        assertEquals(listOf("m"), Logique.rappels(journee, 10, a(7, 40), a(7, 50)).map { it.id })
        assertTrue(Logique.rappels(journee, 10, a(7, 50), a(7, 55)).isEmpty())
        assertTrue("trop tard : le cours a commencé", Logique.rappels(journee, 10, a(7, 40), a(8, 5)).isEmpty())
    }

    @Test fun changementsDepuisLaCopiePrecedente() {
        val apres = listOf(cours("m", 8, salle = "B2"), cours("h", 10, annule = true))
        val vus = Logique.changements(journee, apres, a(7))
        assertEquals(listOf(Logique.Type.SALLE, Logique.Type.ANNULE), vus.map { it.type })
        assertEquals("A1", vus[0].ancienneSalle)
        assertTrue(Logique.changements(null, apres, a(7)).isEmpty())
        assertTrue("les cours passés ne comptent plus", Logique.changements(journee, apres, a(11)).isEmpty())
    }

    @Test fun nouvellesNotesSaufALaPremiereLecture() {
        val une = Note("1", "Maths", "12", "20")
        val deux = Note("2", "Maths", "15", "20")
        assertEquals(listOf(deux), Logique.nouvellesNotes(listOf(une), listOf(une, deux)))
        assertTrue(Logique.nouvellesNotes(emptyList(), listOf(une)).isEmpty())
    }

    @Test fun laFusionGardeCeQuiNAPasEteLu() {
        val ancien = JSONObject("""{"maj":1,"eleves":[{"id":"42","cours":[{"id":"c","debut":"2026-03-02 08:00","fin":"2026-03-02 09:00","titre":"SVT","couleur":null}],"devoirs":[],"notes":[]}]}""")
        val neuf = JSONObject("""{"type":"agenda","maj":2,"eleves":[{"id":"42","cours":null,"devoirs":[{"id":"d","jour":"2026-03-03","matiere":"SVT"},{"id":"cassé"}],"notes":[]}]}""")
        val agenda = Agenda.lire(Agenda.fusionner(ancien, neuf))
        assertEquals(2, agenda.maj)
        assertEquals("SVT", agenda.eleves[0].cours!!.single().titre)
        assertEquals("", agenda.eleves[0].cours!!.single().couleur)
        assertEquals(listOf("d"), agenda.eleves[0].devoirs!!.map { it.id })
    }
}
