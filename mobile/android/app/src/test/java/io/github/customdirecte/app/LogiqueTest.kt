package io.github.customdirecte.app

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class LogiqueTest {
    /** Un lundi. */
    private val jour = LocalDate.of(2026, 3, 2)
    private fun a(heure: Int, minute: Int = 0): LocalDateTime = jour.atTime(heure, minute)
    private fun cours(id: String, debut: Int, salle: String = "A1", annule: Boolean = false) =
        Cours(id, a(debut), a(debut + 1), "Matière $id", salle, annule = annule)

    private val journee = listOf(cours("m", 8), cours("x", 9, annule = true), cours("h", 10))
    private fun agenda(devoirs: List<Devoir> = emptyList()) = Agenda(0, listOf(Eleve("42", "Camille", journee, devoirs, emptyList())))
    private fun devoir(id: String, pour: LocalDate, interro: Boolean = false, fait: Boolean = false) =
        Devoir(id, pour, "Maths", interro, fait)
    private fun alertes(sorte: Logique.Sorte, r: Reglages, devoirs: List<Devoir> = emptyList(), cours: List<Cours> = journee) =
        Logique.alertes(cours, devoirs, r, a(0)).filter { it.sorte == sorte }

    @Test fun leSuiviCommenceUneDemiHeureAvant() {
        assertNull(Logique.suivi(journee, a(7, 0)))
        assertEquals("m", (Logique.suivi(journee, a(7, 40)) as Logique.Suivi.Bientot).suivant.id)
    }

    @Test fun lAvanceDuSuiviSeRegle() {
        assertNull(Logique.suivi(journee, a(7, 40), avance = 0))
        assertNull(Logique.suivi(journee, a(7, 40), avance = 15))
        assertEquals("m", (Logique.suivi(journee, a(7, 0), avance = 60) as Logique.Suivi.Bientot).suivant.id)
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
        val r = Reglages(matin = 0)
        assertEquals(a(7, 30), Logique.echeance(agenda(), r, a(7, 0)))
        assertEquals(a(9, 0), Logique.echeance(agenda(), r, a(8, 0)))
        assertEquals(a(9, 50), Logique.echeance(agenda(), Reglages(matin = 0, avant = 10), a(9, 30)))
        assertEquals(a(18, 0), Logique.echeance(agenda(listOf(devoir("d", jour.plusDays(1)))), r, a(12, 0)))
        assertEquals(jour.plusDays(1).atStartOfDay(), Logique.echeance(agenda(), r, a(12, 0)))
    }

    @Test fun laNuitRetardeToutSaufCeQuiPrecedeUnCours() {
        assertEquals(a(7), alertes(Logique.Sorte.MATIN, Reglages(matin = 6)).single().moment)
        assertEquals(a(6), alertes(Logique.Sorte.MATIN, Reglages(matin = 6, nuit = false)).single().moment)
        val tot = listOf(cours("t", 7))
        assertEquals(a(6, 45), alertes(Logique.Sorte.RAPPEL, Reglages(avant = 15), cours = tot).single().moment)
        assertEquals(a(6, 0), alertes(Logique.Sorte.REVEIL, Reglages(reveil = 60), cours = tot).single().moment)
        assertEquals(jour.plusDays(1).atTime(7, 0), Logique.horsNuit(a(21, 30)))
        assertTrue(alertes(Logique.Sorte.MATIN, Reglages(notifications = false)).isEmpty())
    }

    @Test fun leWeekEndLesDevoirsDuLundiPartentLeVendredi() {
        val vendredi = jour.plusDays(4)
        assertEquals(listOf(vendredi.plusDays(1), vendredi.plusDays(2), vendredi.plusDays(3)), Logique.joursAnnonces(vendredi, true))
        assertTrue(Logique.joursAnnonces(vendredi.plusDays(1), true).isEmpty())
        assertTrue(Logique.joursAnnonces(vendredi.plusDays(2), true).isEmpty())
        assertEquals(listOf(vendredi.plusDays(2)), Logique.joursAnnonces(vendredi.plusDays(1), false))
        val lundi = listOf(devoir("d", jour.plusDays(7)))
        val alerte = alertes(Logique.Sorte.DEVOIRS, Reglages(weekend = true), lundi).single()
        assertEquals(vendredi.atTime(18, 0), alerte.moment)
        assertEquals("Pour lundi", Logique.quandDevoirs(alerte.jour, alerte.devoirs))
    }

    @Test fun leControleEstAnnonceQuelquesJoursAvant() {
        val controle = listOf(devoir("c", jour.plusDays(7), interro = true))
        assertEquals(jour.plusDays(5).atTime(18, 0), alertes(Logique.Sorte.CONTROLE, Reglages(), controle).single().moment)
        // La veille de ce contrôle est un dimanche : l'alerte part le vendredi.
        val weekend = Reglages(controles = 1, weekend = true, devoirs = 0)
        assertEquals(jour.plusDays(4).atTime(18, 0), alertes(Logique.Sorte.CONTROLE, weekend, controle).single().moment)
        assertTrue(alertes(Logique.Sorte.CONTROLE, Reglages(controles = 0), controle).isEmpty())
    }

    @Test fun leRythmeSuitLeCoursEnCoursPuisLeDecompte() {
        assertNull(Logique.rythme(journee, a(6, 0)))
        assertEquals(1L, Logique.rythme(journee, a(7, 30)))
        assertEquals(5L, Logique.rythme(journee, a(8, 30)))
        assertNull(Logique.rythme(journee, a(11, 30)))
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
        assertEquals(listOf(deux, une), Logique.notesRecentes(listOf(une, deux)))
    }

    @Test fun lesMessagesNeComptentQuEnPlus() {
        assertEquals(2, Logique.nouveauxMessages(1, 3))
        assertEquals(0, Logique.nouveauxMessages(3, 1))
        assertEquals(0, Logique.nouveauxMessages(null, 3))
    }

    @Test fun leResumeDonneLeCoursEnCoursPuisLeSuivant() {
        val liste = listOf(cours("a", 8), cours("b", 10, annule = true), cours("c", 11))
        assertEquals("En cours : Matière a" to "Jusqu'à 09:00 · A1", Logique.resume(liste, a(8, 30)))
        assertEquals("Matière c" to "aujourd'hui à 11:00 · A1", Logique.resume(liste, a(9, 30)))
        assertEquals("Aucun cours à venir" to "", Logique.resume(liste, a(13)))
    }

    @Test fun ceQuiSEcritResteCourt() {
        val maths = cours("m", 8).copy(court = "Maths", salle = "B12")
        assertEquals("Maths B12", Logique.puce(maths))
        assertEquals("Phys. Labo 1", Logique.puce(maths.copy(court = "Phys.-ch.", salle = "Labo 1")))
        assertEquals("Maths", Logique.puce(maths.copy(salle = "")))
        assertEquals("Dans 12 min", Logique.moment(maths, a(7, 48)))
        assertEquals("08:00", Logique.moment(maths, a(6, 0)))
        assertEquals("En cours", Logique.moment(maths, a(8, 30)))
        assertEquals("de maths", Logique.deMatiere("Maths"))
        assertEquals("d'anglais", Logique.deMatiere("Anglais"))
        assertEquals("de SVT", Logique.deMatiere("SVT"))
        assertEquals("8 h", Logique.heureCourte(a(8)))
        assertEquals("17 h 05", Logique.heureCourte(a(17, 5)))
    }

    @Test fun lesReglagesAbsentsValentLeurDefaut() {
        assertEquals(Reglages(), Reglages.lire(JSONObject()))
        val r = Reglages.lire(JSONObject("""{"suiviAvant":15,"widgets":{"accent":"#112233","fond":40}}"""))
        assertEquals(15, r.suiviAvant)
        assertEquals("#112233", r.widgets.accent)
        assertEquals(40, r.widgets.fond)
        assertTrue(r.widgets.prof)
        assertEquals(0xFF112233L, Logique.hexa(r.widgets.accent))
        assertNull(Logique.hexa("matiere"))
    }

    @Test fun unDevoirCocheResteCocheDansLaCopie() {
        val copie = JSONObject("""{"eleves":[{"id":"42","devoirs":[{"id":"1","fait":false},{"id":"2","fait":false}]}]}""")
        val devoirs = Agenda.cocher(copie, listOf(Fait("42", "1", "2026-01-01"), Fait("7", "2", "2026-01-01")))
            .getJSONArray("eleves").getJSONObject(0).getJSONArray("devoirs")
        assertTrue(devoirs.getJSONObject(0).getBoolean("fait"))
        assertFalse(devoirs.getJSONObject(1).getBoolean("fait"))
    }

    @Test fun laFusionGardeCeQuiNAPasEteLu() {
        val ancien = JSONObject("""{"maj":1,"eleves":[{"id":"42","messages":2,"cours":[{"id":"c","debut":"2026-03-02 08:00","fin":"2026-03-02 09:00","titre":"SVT","couleur":null}],"devoirs":[],"notes":[]}]}""")
        val neuf = JSONObject("""{"type":"agenda","maj":2,"eleves":[{"id":"42","cours":null,"devoirs":[{"id":"d","jour":"2026-03-03","matiere":"SVT"},{"id":"cassé"}],"notes":[]}]}""")
        val agenda = Agenda.lire(Agenda.fusionner(ancien, neuf))
        assertEquals(2, agenda.maj)
        assertEquals("SVT", agenda.eleves[0].cours!!.single().titre)
        assertEquals("", agenda.eleves[0].cours!!.single().couleur)
        assertEquals(listOf("d"), agenda.eleves[0].devoirs!!.map { it.id })
        assertEquals(2, agenda.eleves[0].messages)
    }
}
