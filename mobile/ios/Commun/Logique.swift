import Foundation

/// Quoi montrer et quand : mêmes règles que l'application Android (Logique.kt).
enum Logique {
    /// Le suivi apparaît ce délai avant le premier cours de la journée, sauf autre choix dans les réglages.
    static let avance: TimeInterval = 30 * 60

    enum Suivi: Equatable {
        case enCours(Cours, suivant: Cours?)
        case bientot(Cours)
    }

    static func suivi(_ cours: [Cours], _ maintenant: Date, avance: TimeInterval = Logique.avance) -> Suivi? {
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

    /// Le cours en cours, ou le suivant.
    static func prochain(_ cours: [Cours], _ maintenant: Date) -> Cours? {
        cours.filter { !$0.estAnnule && $0.dateFin > maintenant }.min { $0.dateDebut < $1.dateDebut }
    }

    /// La réponse à « mon prochain cours » : un titre et un détail.
    static func resume(_ cours: [Cours], _ maintenant: Date) -> (String, String) {
        guard let c = prochain(cours, maintenant) else { return ("Aucun cours à venir", "") }
        let salle = c.lieu.isEmpty ? "" : " · \(c.lieu)"
        if c.dateDebut <= maintenant { return ("En cours : \(c.titre)", "Jusqu'à \(Dates.heure.string(from: c.dateFin))\(salle)") }
        return (c.titre, "\(Dates.nom(c.dateDebut, depuis: maintenant)) à \(Dates.heure.string(from: c.dateDebut))\(salle)")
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

    /// La fin du dernier cours d'aujourd'hui, s'il y en a un de passé : on est alors en pause.
    static func finPrecedente(_ cours: [Cours], _ maintenant: Date) -> Date? {
        cours.filter { !$0.estAnnule && $0.dateFin <= maintenant && Calendar.current.isDate($0.dateDebut, inSameDayAs: maintenant) }
            .map(\.dateFin).max()
    }

    /// Une coupure d'au moins une demi-heure entre midi et deux.
    static func pauseDeMidi(_ fin: Date, _ debut: Date) -> Bool {
        let calendrier = Calendar.current
        let sortie = calendrier.dateComponents([.hour, .minute], from: fin)
        return debut.timeIntervalSince(fin) >= 30 * 60 && calendrier.component(.hour, from: debut) >= 12
            && (sortie.hour ?? 0) * 60 + (sortie.minute ?? 0) <= 14 * 60
    }

    /// Les devoirs qui restent, les plus proches d'abord.
    static func aFaire(_ devoirs: [Devoir], _ maintenant: Date) -> [Devoir] {
        let aujourdhui = Calendar.current.startOfDay(for: maintenant)
        return devoirs.filter { !($0.fait ?? false) && $0.date >= aujourdhui }.sorted { $0.date < $1.date }
    }

    enum Echeance: String {
        case aujourdhui = "Aujourd'hui", demain = "Demain", semaine = "Cette semaine", plusTard = "Plus tard"
    }

    static func echeance(_ jour: Date, _ maintenant: Date) -> Echeance {
        let calendrier = Calendar.current
        let aujourdhui = calendrier.startOfDay(for: maintenant)
        let ecart = calendrier.dateComponents([.day], from: aujourdhui, to: calendrier.startOfDay(for: jour)).day ?? 0
        if ecart <= 0 { return .aujourdhui }
        if ecart == 1 { return .demain }
        // La semaine finit le dimanche, quels que soient les réglages du téléphone.
        let reste = (8 - calendrier.component(.weekday, from: aujourdhui)) % 7
        return ecart <= reste ? .semaine : .plusTard
    }

    /// Ce que l'alerte des devoirs du soir `jour` annonce. En week-end silencieux, le vendredi va jusqu'au lundi.
    static func devoirsAPrevenir(_ devoirs: [Devoir], le jour: Date, weekend: Bool) -> [Devoir] {
        guard weekend else { return devoirsPourLendemain(devoirs, du: jour) }
        let calendrier = Calendar.current
        let semaine = calendrier.component(.weekday, from: jour)
        if semaine == 1 || semaine == 7 { return [] }
        let debut = calendrier.startOfDay(for: jour)
        let jours = semaine == 6 ? 3 : 1
        guard let fin = calendrier.date(byAdding: .day, value: jours, to: debut) else { return [] }
        return devoirs.filter { !($0.fait ?? false) && $0.date > debut && $0.date <= fin }.sorted { $0.date < $1.date }
    }

    /// Les dernières saisies d'abord.
    static func notesRecentes(_ notes: [Note]) -> [Note] {
        notes.enumerated().sorted { ($0.element.saisie ?? "", $0.offset) > ($1.element.saisie ?? "", $1.offset) }.map(\.element)
    }

    static func nouveauxMessages(_ ancien: Int?, _ nouveau: Int?) -> Int {
        guard let ancien, let nouveau else { return 0 }
        return max(0, nouveau - ancien)
    }
}
