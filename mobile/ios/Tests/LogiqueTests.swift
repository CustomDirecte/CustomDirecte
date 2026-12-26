import XCTest
@testable import CustomDirecte

final class LogiqueTests: XCTestCase {
    private func a(_ heure: Int, _ minute: Int = 0) -> Date {
        Dates.moment.date(from: String(format: "2026-03-02 %02d:%02d", heure, minute))!
    }
    private func cours(_ id: String, _ heure: Int, salle: String = "A1", annule: Bool = false) -> Cours {
        Cours(id: id, debut: Dates.moment.string(from: a(heure)), fin: Dates.moment.string(from: a(heure + 1)), titre: "Matière \(id)", salle: salle, annule: annule)
    }
    private var journee: [Cours] { [cours("m", 8), cours("x", 9, annule: true), cours("h", 10)] }

    func testSuivi() {
        XCTAssertNil(Logique.suivi(journee, a(7)))
        XCTAssertEqual(Logique.suivi(journee, a(7, 40)), .bientot(journee[0]))
        XCTAssertEqual(Logique.suivi(journee, a(8, 30)), .enCours(journee[0], suivant: journee[2]))
        XCTAssertEqual(Logique.suivi(journee, a(9)), .bientot(journee[2]))
        XCTAssertNil(Logique.suivi(journee, a(11)))
    }

    func testEtatDeLaLiveActivity() {
        let etat = Suivi.etat(journee, a(8, 30))
        XCTAssertEqual(etat?.fin, a(9))
        XCTAssertEqual(etat?.suite?.titre, "Matière h")
        // Avant le cours, la suite est le cours lui-même : affiché tel quel une fois l'heure passée.
        XCTAssertEqual(Suivi.etat(journee, a(9, 30))?.suite?.debut, a(10))
    }

    func testChangementsEtNotes() {
        let apres = [cours("m", 8, salle: "B2"), cours("h", 10, annule: true)]
        XCTAssertEqual(Logique.changements(journee, apres, a(7)).map(\.type), [.salle, .annule])
        XCTAssertTrue(Logique.changements(nil, apres, a(7)).isEmpty)
        let une = Note(id: "1", matiere: "Maths", valeur: "12")
        let deux = Note(id: "2", matiere: "Maths", valeur: "15")
        XCTAssertEqual(Logique.nouvellesNotes([une], [une, deux]), [deux])
        XCTAssertTrue(Logique.nouvellesNotes([], [une]).isEmpty)
    }

    func testResumeEtDevoirCoche() {
        XCTAssertEqual(Logique.resume(journee, a(8, 30)).0, "En cours : Matière m")
        XCTAssertEqual(Logique.resume(journee, a(9, 30)).0, "Matière h")
        XCTAssertEqual(Logique.resume(journee, a(11)).0, "Aucun cours à venir")
        let devoirs = [Devoir(id: "1", jour: "2026-03-03", matiere: "SVT"), Devoir(id: "2", jour: "2026-03-03", matiere: "EPS")]
        var copie = Agenda(maj: 1, eleves: [Eleve(id: "42", prenom: "A", devoirs: devoirs)])
        copie.cocher([Fait(eleve: "42", id: "1", jour: "2026-03-03"), Fait(eleve: "7", id: "2", jour: "2026-03-03")])
        XCTAssertEqual(copie.eleves[0].devoirs?.map { $0.fait ?? false }, [true, false])
    }

    func testCopieDeLaPage() throws {
        let texte = #"{"type":"agenda","maj":2,"eleves":[{"id":"42","prenom":"A","cours":null,"devoirs":[{"id":"d","jour":"2026-03-03","matiere":"SVT"},{"id":"cassé"}],"notes":[]}]}"#
        let neuf = try JSONDecoder().decode(Agenda.self, from: Data(texte.utf8))
        XCTAssertNil(neuf.eleves[0].cours)
        XCTAssertEqual(neuf.eleves[0].devoirs?.map(\.id), ["d"])
        let ancien = Agenda(maj: 1, eleves: [Eleve(id: "42", prenom: "A", cours: [cours("m", 8)])])
        XCTAssertEqual(neuf.complete(avec: ancien).eleves[0].cours?.count, 1)
    }

    func testPauseEtAvanceDuSuivi() {
        XCTAssertNil(Logique.suivi(journee, a(7, 40), avance: 0))
        XCTAssertEqual(Logique.suivi(journee, a(8, 30), avance: 0), .enCours(journee[0], suivant: journee[2]))
        XCTAssertEqual(Logique.suivi(journee, a(7, 10), avance: 60 * 60), .bientot(journee[0]))
        XCTAssertEqual(Suivi.etat(journee, a(9, 30))?.pause, true)
        XCTAssertEqual(Suivi.etat(journee, a(7, 40))?.pause, false)
        XCTAssertEqual(Suivi.etat(journee, a(7, 40))?.montre(perime: false).nomCourt, "Matière m")
    }

    func testReglagesEtAbreges() throws {
        let ancien = try JSONDecoder().decode(Reglages.self, from: Data(#"{"type":"reglages","avant":10}"#.utf8))
        XCTAssertEqual(ancien.avant, 10)
        XCTAssertEqual(ancien.suiviAvant, 30)
        XCTAssertEqual(ancien.matin, 7)
        XCTAssertEqual(ancien.widgets, ReglagesWidgets())
        let neuf = try JSONDecoder().decode(Reglages.self, from: Data(##"{"widgets":{"accent":"#087F5B","fond":40}}"##.utf8))
        XCTAssertEqual(neuf.widgets.accent, "#087F5B")
        XCTAssertEqual(neuf.widgets.fond, 40)
        XCTAssertTrue(neuf.widgets.prof)
        let copie = #"{"maj":1,"eleves":[{"id":"42","messages":3,"cours":[{"id":"c","debut":"2026-03-02 08:00","fin":"2026-03-02 09:00","titre":"Mathématiques","court":"Maths"}]}]}"#
        let agenda = try JSONDecoder().decode(Agenda.self, from: Data(copie.utf8))
        XCTAssertEqual(agenda.eleves[0].messages, 3)
        XCTAssertEqual(agenda.eleves[0].cours?.first?.nomCourt, "Maths")
        XCTAssertEqual(Logique.nouveauxMessages(1, 3), 2)
        XCTAssertEqual(Logique.nouveauxMessages(nil, 3), 0)
    }

    private func devoir(_ id: String, _ jour: String, interro: Bool = false) -> Devoir {
        Devoir(id: id, jour: jour, matiere: "Anglais", interro: interro)
    }

    func testEcheancesEtWeekend() {
        // Le 2 mars 2026 est un lundi.
        XCTAssertEqual(Logique.echeance(devoir("1", "2026-03-03").date, a(9)), .demain)
        XCTAssertEqual(Logique.echeance(devoir("1", "2026-03-08").date, a(9)), .semaine)
        XCTAssertEqual(Logique.echeance(devoir("1", "2026-03-09").date, a(9)), .plusTard)
        let liste = [devoir("samedi", "2026-03-07"), devoir("lundi", "2026-03-09")]
        let vendredi = devoir("", "2026-03-06").date
        XCTAssertEqual(Logique.devoirsAPrevenir(liste, le: vendredi, weekend: true).map(\.id), ["samedi", "lundi"])
        XCTAssertEqual(Logique.devoirsAPrevenir(liste, le: vendredi, weekend: false).map(\.id), ["samedi"])
        XCTAssertTrue(Logique.devoirsAPrevenir(liste, le: devoir("", "2026-03-08").date, weekend: true).isEmpty)
    }

    func testNotificationsProgrammees() {
        var r = Reglages()
        r.avant = 10
        r.matin = 6
        let eleve = Eleve(id: "42", prenom: "A", cours: [cours("m", 8), cours("x", 9, annule: true)],
                          devoirs: [devoir("c", "2026-03-05", interro: true)])
        let prevues = Programme.prevues(Agenda(maj: 1, eleves: [eleve]), r, a(5))
        // Le résumé de 6 h attend la fin de la nuit ; le cours annulé n'est pas rappelé.
        XCTAssertEqual(prevues.first { $0.sorte == .resume }?.quand, a(7))
        XCTAssertEqual(prevues.filter { $0.id.hasPrefix("rappel-") }.map(\.quand), [a(7, 50)])
        XCTAssertEqual(prevues.first { $0.sorte == .resume }?.titre, "1 cours, 8 h – 9 h")
        let controle = prevues.first { $0.id.hasPrefix("controle-") }
        XCTAssertEqual(controle?.titre, "Contrôle d'anglais dans 2 jours")
        XCTAssertEqual(controle?.quand, Dates.moment.date(from: "2026-03-03 18:00"))
        XCTAssertEqual(prevues.first { $0.id.hasPrefix("devoirs-") }?.titre, "Pour demain : 1 devoir")
        XCTAssertTrue(Logique.pauseDeMidi(a(12), a(13)))
        XCTAssertFalse(Logique.pauseDeMidi(a(9), a(10)))
        r.notifications = false
        XCTAssertTrue(Programme.prevues(Agenda(maj: 1, eleves: [eleve]), r, a(5)).isEmpty)
    }

    func testNouveautes() {
        let avant = Eleve(id: "42", prenom: "A", cours: journee, notes: [Note(id: "1", matiere: "SVT", valeur: "12")], messages: 0)
        let apres = Eleve(id: "42", prenom: "A", cours: [cours("m", 8, salle: "B2"), cours("h", 10, annule: true)],
                          notes: [Note(id: "1", matiere: "SVT", valeur: "12"), Note(id: "2", matiere: "SVT", valeur: "17")], messages: 2)
        var r = Reglages()
        let toutes = Programme.nouveautes(avant, apres, prenom: "", r, a(7))
        XCTAssertEqual(toutes.map(\.sorte), [.cours, .cours, .notes, .messages])
        XCTAssertEqual(toutes.first { $0.sorte == .notes }?.texte, "")
        XCTAssertEqual(toutes.last?.titre, "2 nouveaux messages")
        r.salle = false
        r.messages = false
        XCTAssertEqual(Programme.nouveautes(avant, apres, prenom: "", r, a(7)).map(\.sorte), [.cours, .notes])
    }
}
