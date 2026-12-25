import Foundation

/// Quoi montrer et quand : mêmes règles que l'application Android (Logique.kt).
enum Logique {
    /// Le suivi apparaît ce délai avant le premier cours de la journée.
    static let avance: TimeInterval = 30 * 60

    enum Suivi: Equatable {
        case enCours(Cours, suivant: Cours?)
        case bientot(Cours)
    }

    static func suivi(_ cours: [Cours], _ maintenant: Date) -> Suivi? {
        let duJour = cours.filter { !$0.estAnnule && Calendar.current.isDate($0.dateDebut, inSameDayAs: maintenant) }
            .sorted { $0.dateDebut < $1.dateDebut }
        if let actuel = duJour.first(where: { maintenant >= $0.dateDebut && maintenant < $0.dateFin }) {
            return .enCours(actuel, suivant: duJour.first { $0.dateDebut >= actuel.dateFin })
        }
        guard let suivant = duJour.first(where: { $0.dateDebut > maintenant }) else { return nil }
        let dejaCommence = duJour.contains { $0.dateFin <= maintenant }
        return dejaCommence || suivant.dateDebut <= maintenant.addingTimeInterval(avance) ? .bientot(suivant) : nil
    }

    /// La journée à montrer : aujourd'hui s'il reste un cours, sinon le prochain jour qui en a.
    static func jourAffiche(_ cours: [Cours], _ maintenant: Date) -> Date? {
        cours.filter { $0.dateFin > maintenant }.map(\.dateDebut).min()
    }

    static func eleveSuivi(_ agenda: Agenda) -> Eleve? { agenda.eleves.first { !($0.cours ?? []).isEmpty } }

    static func devoirsPourLendemain(_ devoirs: [Devoir], du jour: Date) -> [Devoir] {
        guard let lendemain = Calendar.current.date(byAdding: .day, value: 1, to: jour) else { return [] }
        return devoirs.filter { !($0.fait ?? false) && Calendar.current.isDate($0.date, inSameDayAs: lendemain) }
    }

    enum TypeChangement { case annule, salle }
    struct Changement {
        let cours: Cours
        let type: TypeChangement
        var ancienneSalle = ""
    }

    /// Cours des sept prochains jours annulés ou déplacés depuis la copie précédente.
    static func changements(_ ancien: [Cours]?, _ nouveau: [Cours], _ maintenant: Date) -> [Changement] {
        guard let ancien, !ancien.isEmpty else { return [] }
        let limite = maintenant.addingTimeInterval(7 * 86_400)
        return nouveau.filter { $0.dateDebut > maintenant && $0.dateDebut < limite }.compactMap { c in
            let avant = ancien.first { !c.id.isEmpty && $0.id == c.id } ?? ancien.first { $0.debut == c.debut && $0.titre == c.titre }
            guard let avant else { return nil }
            if c.estAnnule && !avant.estAnnule { return Changement(cours: c, type: .annule) }
            if !c.estAnnule && !avant.lieu.isEmpty && !c.lieu.isEmpty && avant.lieu != c.lieu {
                return Changement(cours: c, type: .salle, ancienneSalle: avant.lieu)
            }
            return nil
        }
    }

    /// Rien à la première lecture : tout serait « nouveau ».
    static func nouvellesNotes(_ ancien: [Note]?, _ nouveau: [Note]) -> [Note] {
        guard let ancien, !ancien.isEmpty else { return [] }
        let connues = Set(ancien.map(\.id))
        return nouveau.filter { !connues.contains($0.id) }
    }
}
