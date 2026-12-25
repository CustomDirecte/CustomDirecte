import ActivityKit
import AppIntents
import Foundation

/// Le cours en cours, en « Live Activity » : écran verrouillé et Dynamic Island.
struct SuiviAttributes: ActivityAttributes {
    struct Suite: Codable, Hashable {
        var titre: String
        var salle: String
        var debut: Date
        var fin: Date
    }

    struct ContentState: Codable, Hashable {
        var titre: String
        var salle: String
        var couleur: String
        var debut: Date
        var fin: Date
        var enCours: Bool
        /// Affichée dès que `fin` est passée : sans serveur, l'activité ne peut pas être changée à ce moment-là.
        var suite: Suite?
    }
}

enum Suivi {
    static func etat(_ cours: [Cours], _ maintenant: Date) -> SuiviAttributes.ContentState? {
        func suite(_ c: Cours?) -> SuiviAttributes.Suite? {
            c.map { SuiviAttributes.Suite(titre: $0.titre, salle: $0.lieu, debut: $0.dateDebut, fin: $0.dateFin) }
        }
        switch Logique.suivi(cours, maintenant) {
        case let .enCours(actuel, suivant):
            return .init(titre: actuel.titre, salle: actuel.lieu, couleur: actuel.couleur ?? "", debut: actuel.dateDebut, fin: actuel.dateFin,
                         enCours: true, suite: suite(suivant))
        case let .bientot(prochain):
            return .init(titre: prochain.titre, salle: prochain.lieu, couleur: prochain.couleur ?? "", debut: maintenant, fin: prochain.dateDebut,
                         enCours: false, suite: suite(prochain))
        case nil:
            return nil
        }
    }

    /// Met l'activité à jour. `demarrer` : seule l'application au premier plan a le droit d'en lancer une.
    static func actualiser(demarrer: Bool, maintenant: Date = Date()) async {
        let cours = Stockage.reglages().suivi ? Logique.eleveSuivi(Stockage.agenda())?.cours : nil
        let activites = Activity<SuiviAttributes>.activities
        guard let cours, let etat = etat(cours, maintenant) else {
            for activite in activites { await activite.end(nil, dismissalPolicy: .immediate) }
            return
        }
        let contenu = ActivityContent(state: etat, staleDate: etat.fin)
        if let activite = activites.first {
            await activite.update(contenu)
            for enTrop in activites.dropFirst() { await enTrop.end(nil, dismissalPolicy: .immediate) }
        } else if demarrer, ActivityAuthorizationInfo().areActivitiesEnabled {
            _ = try? Activity.request(attributes: SuiviAttributes(), content: contenu, pushType: nil)
        }
    }
}

/// Le bouton « Actualiser » de la Live Activity : passe au cours suivant sans ouvrir l'application.
struct ActualiserSuivi: LiveActivityIntent {
    static var title: LocalizedStringResource = "Actualiser le suivi"

    func perform() async throws -> some IntentResult {
        await Suivi.actualiser(demarrer: false)
        return .result()
    }
}
