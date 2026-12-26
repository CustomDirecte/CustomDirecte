import EventKit
import UIKit

/// Les cours dans l'agenda du téléphone, à la demande. Ils vont dans un agenda à part, supprimé quand on coupe le réglage.
@MainActor
enum AgendaTelephone {
    private static let magasin = EKEventStore()
    private static let cle = "agenda.calendrier"

    static var permis: Bool { EKEventStore.authorizationStatus(for: .event) == .fullAccess }

    static func demander() async -> Bool { (try? await magasin.requestFullAccessToEvents()) ?? false }

    private static var calendrier: EKCalendar? {
        UserDefaults.standard.string(forKey: cle).flatMap { magasin.calendar(withIdentifier: $0) }
    }

    #if DEBUG
    /// Pour l'essai sur simulateur : l'accès obtenu, les sources d'agenda et ce qui a été écrit.
    static var diagnostic: String {
        let sources = magasin.sources.map { "\($0.sourceType.rawValue):\($0.title)" }.joined(separator: ",")
        var combien = 0
        if permis, let calendrier {
            let debut = Calendar.current.startOfDay(for: Date())
            combien = magasin.events(matching: magasin.predicateForEvents(withStart: debut, end: debut.addingTimeInterval(60 * 86_400), calendars: [calendrier])).count
        }
        return "acces=\(EKEventStore.authorizationStatus(for: .event).rawValue) sources=\(sources) evenements=\(combien)"
    }
    #endif

    /// Sur le téléphone seul si iOS le permet, sinon à côté de l'agenda habituel.
    private static func creer() -> EKCalendar? {
        let nouveau = EKCalendar(for: .event, eventStore: magasin)
        nouveau.title = "CustomDirecte"
        nouveau.cgColor = UIColor(red: 0xA3 / 255, green: 0x13 / 255, blue: 0x3C / 255, alpha: 1).cgColor
        let sources = [magasin.sources.first { $0.sourceType == .local }, magasin.defaultCalendarForNewEvents?.source]
        for source in sources.compactMap({ $0 }) {
            nouveau.source = source
            do {
                try magasin.saveCalendar(nouveau, commit: true)
                UserDefaults.standard.set(nouveau.calendarIdentifier, forKey: cle)
                return nouveau
            } catch { continue }
        }
        return nil
    }

    static func supprimer() {
        guard permis, let calendrier else { return }
        try? magasin.removeCalendar(calendrier, commit: true)
        UserDefaults.standard.removeObject(forKey: cle)
    }

    /// Remplace les cours à partir d'aujourd'hui ; les jours passés restent tels qu'ils étaient.
    static func synchroniser() {
        guard permis else { return }
        guard Stockage.reglages().agenda else { return supprimer() }
        let agenda = Stockage.agenda()
        // Rien n'a été lu : ne rien effacer.
        guard agenda.eleves.contains(where: { $0.cours != nil }), let calendrier = calendrier ?? creer() else { return }
        let debut = Calendar.current.startOfDay(for: Date())
        let demande = magasin.predicateForEvents(withStart: debut, end: debut.addingTimeInterval(60 * 86_400), calendars: [calendrier])
        for evenement in magasin.events(matching: demande) { try? magasin.remove(evenement, span: .thisEvent, commit: false) }
        for eleve in agenda.eleves {
            for cours in eleve.cours ?? [] where !cours.estAnnule && cours.dateDebut >= debut {
                let evenement = EKEvent(eventStore: magasin)
                evenement.calendar = calendrier
                evenement.title = agenda.eleves.count > 1 ? "\(eleve.prenom) : \(cours.titre)" : cours.titre
                evenement.location = cours.lieu
                evenement.notes = cours.prof
                evenement.startDate = cours.dateDebut
                evenement.endDate = cours.dateFin
                try? magasin.save(evenement, span: .thisEvent, commit: false)
            }
        }
        try? magasin.commit()
    }
}
