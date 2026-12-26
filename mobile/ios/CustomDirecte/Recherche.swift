import CoreSpotlight
import Foundation
import UniformTypeIdentifiers

/// Les devoirs et les cours à venir dans la recherche du téléphone (Spotlight). Ils n'en sortent pas.
enum Recherche {
    private static let domaine = "io.github.customdirecte"

    static func indexer(_ agenda: Agenda, maintenant: Date = Date()) async {
        await effacer()
        let aujourdhui = Calendar.current.startOfDay(for: maintenant)
        let limite = maintenant.addingTimeInterval(14 * 86_400)
        var elements: [CSSearchableItem] = []

        func ajouter(_ id: String, _ titre: String, _ texte: String, _ mots: [String]) {
            let attributs = CSSearchableItemAttributeSet(contentType: .text)
            attributs.title = titre
            attributs.contentDescription = texte
            attributs.keywords = mots
            elements.append(CSSearchableItem(uniqueIdentifier: id, domainIdentifier: domaine, attributeSet: attributs))
        }

        for eleve in agenda.eleves {
            let prenom = agenda.eleves.count > 1 ? "\(eleve.prenom) · " : ""
            for devoir in eleve.devoirs ?? [] where devoir.date >= aujourdhui {
                let interro = devoir.interro ?? false
                ajouter("CAHIER_DE_TEXTES|\(eleve.id)|\(devoir.id)", "Devoir : \(devoir.matiere)",
                        "\(prenom)Pour \(Dates.complet.string(from: devoir.date))\(interro ? " · contrôle" : "")",
                        [devoir.matiere, "devoir"] + (interro ? ["contrôle"] : []))
            }
            for cours in eleve.cours ?? [] where !cours.estAnnule && cours.dateFin > maintenant && cours.dateDebut < limite {
                let lieu = cours.lieu.isEmpty ? "" : " · \(cours.lieu)"
                ajouter("EDT|\(eleve.id)|\(cours.debut)|\(cours.titre)", cours.titre,
                        "\(prenom)\(Dates.complet.string(from: cours.dateDebut)) à \(Dates.heure.string(from: cours.dateDebut))\(lieu)",
                        [cours.titre, "cours", cours.prof ?? ""].filter { !$0.isEmpty })
            }
        }
        try? await CSSearchableIndex.default().indexSearchableItems(elements)
    }

    static func effacer() async {
        try? await CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [domaine])
    }

    /// La page à ouvrir quand un résultat de la recherche est touché.
    static func page(_ activite: NSUserActivity) -> String? {
        guard activite.activityType == CSSearchableItemActionType,
              let id = activite.userInfo?[CSSearchableItemActivityIdentifier] as? String else { return nil }
        return id.split(separator: "|").first.map(String.init)
    }
}
