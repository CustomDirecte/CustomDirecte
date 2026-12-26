import ActivityKit
import AppIntents
import Foundation

/// Le cours en cours, en « Live Activity » : écran verrouillé et Dynamic Island.
struct SuiviAttributes: ActivityAttributes {
    // Les champs ajoutés sont facultatifs : une activité déjà lancée reste lisible.
    struct Suite: Codable, Hashable {
        var titre: String
        var salle: String
        var debut: Date
        var fin: Date
        var court: String?
        var prof: String?
        var couleur: String?

        /// La matière en petit.
        var nomCourt: String { abrege(court, titre) }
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
        var court: String?
        var prof: String?
        /// Entre deux cours de la journée.
        var pause: Bool?

        /// Ce qu'il faut montrer : la suite, une fois l'heure de fin passée.
        func montre(perime: Bool) -> Suite {
            if perime, let suite { return suite }
            return Suite(titre: titre, salle: salle, debut: debut, fin: fin, court: court, prof: prof, couleur: couleur)
        }
    }
}

enum Suivi {
    static func etat(_ cours: [Cours], _ maintenant: Date, avance: TimeInterval = Logique.avance, prof: Bool = true) -> SuiviAttributes.ContentState? {
        func suite(_ c: Cours?) -> SuiviAttributes.Suite? {
            c.map {
                SuiviAttributes.Suite(titre: $0.titre, salle: $0.lieu, debut: $0.dateDebut, fin: $0.dateFin,
                                      court: $0.court, prof: prof ? $0.prof : nil, couleur: $0.couleur)
            }
        }
        switch Logique.suivi(cours, maintenant, avance: avance) {
        case let .enCours(actuel, suivant):
            return .init(titre: actuel.titre, salle: actuel.lieu, couleur: actuel.couleur ?? "", debut: actuel.dateDebut, fin: actuel.dateFin,
                         enCours: true, suite: suite(suivant), court: actuel.court, prof: prof ? actuel.prof : nil, pause: false)
        case let .bientot(prochain):
            // En pause, la barre part de la fin du cours précédent.
            let precedente = Logique.finPrecedente(cours, maintenant)
            return .init(titre: prochain.titre, salle: prochain.lieu, couleur: prochain.couleur ?? "", debut: precedente ?? maintenant,
                         fin: prochain.dateDebut, enCours: false, suite: suite(prochain), court: prochain.court,
                         prof: prof ? prochain.prof : nil, pause: precedente != nil)
        case nil:
            return nil
        }
    }

    /// Met l'activité à jour. `demarrer` : seule l'application au premier plan a le droit d'en lancer une.
    static func actualiser(demarrer: Bool, maintenant: Date = Date()) async {
        let r = Stockage.reglages()
        let cours = r.suivi ? Logique.eleveSuivi(Stockage.agenda())?.cours : nil
        let activites = Activity<SuiviAttributes>.activities
        guard let cours, let etat = etat(cours, maintenant, avance: TimeInterval(r.suiviAvant) * 60, prof: r.suiviProf) else {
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
