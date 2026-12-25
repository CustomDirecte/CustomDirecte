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

    func testCopieDeLaPage() throws {
        let texte = #"{"type":"agenda","maj":2,"eleves":[{"id":"42","prenom":"A","cours":null,"devoirs":[{"id":"d","jour":"2026-03-03","matiere":"SVT"},{"id":"cassé"}],"notes":[]}]}"#
        let neuf = try JSONDecoder().decode(Agenda.self, from: Data(texte.utf8))
        XCTAssertNil(neuf.eleves[0].cours)
        XCTAssertEqual(neuf.eleves[0].devoirs?.map(\.id), ["d"])
        let ancien = Agenda(maj: 1, eleves: [Eleve(id: "42", prenom: "A", cours: [cours("m", 8)])])
        XCTAssertEqual(neuf.complete(avec: ancien).eleves[0].cours?.count, 1)
    }
}
