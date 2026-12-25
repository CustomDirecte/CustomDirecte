import Foundation
import UserNotifications

/// Les notifications locales : rappels et devoirs programmés à l'avance, changements et notes signalés tout de suite.
enum Alertes {
    private static var centre: UNUserNotificationCenter { .current() }

    static func demander() async -> Bool {
        (try? await centre.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    private static func contenu(_ titre: String, _ texte: String, page: String, prenom: String) -> UNMutableNotificationContent {
        let c = UNMutableNotificationContent()
        c.title = prenom.isEmpty ? titre : "\(prenom) : \(titre)"
        c.body = texte
        c.sound = .default
        c.userInfo = ["page": page]
        c.threadIdentifier = page
        return c
    }

    private static func poser(_ id: String, _ contenu: UNNotificationContent, le date: Date? = nil) async {
        let quand = date.map {
            UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: $0), repeats: false)
        }
        try? await centre.add(UNNotificationRequest(identifier: id, content: contenu, trigger: quand))
    }

    static func programmer(maintenant: Date = Date()) async {
        let anciennes = await centre.pendingNotificationRequests().map(\.identifier)
            .filter { $0.hasPrefix("rappel-") || $0.hasPrefix("devoirs-") }
        centre.removePendingNotificationRequests(withIdentifiers: anciennes)
        let r = Stockage.reglages()
        guard r.notifications else { return }

        let agenda = Stockage.agenda()
        let calendrier = Calendar.current
        var prevues: [(Date, String, UNNotificationContent)] = []
        for eleve in agenda.eleves {
            let prenom = agenda.eleves.count > 1 ? eleve.prenom : ""
            if r.avant > 0 {
                for cours in eleve.cours ?? [] where !cours.estAnnule {
                    let quand = cours.dateDebut.addingTimeInterval(-Double(r.avant) * 60)
                    guard quand > maintenant else { continue }
                    let lieu = [cours.lieu, cours.prof ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
                    prevues.append((quand, "rappel-\(eleve.id)-\(cours.debut)-\(cours.titre)",
                                    contenu("\(cours.titre) à \(Dates.heure.string(from: cours.dateDebut))", lieu, page: "EDT", prenom: prenom)))
                }
            }
            if r.devoirs > 0 {
                for n in 0..<14 {
                    guard let jour = calendrier.date(byAdding: .day, value: n, to: calendrier.startOfDay(for: maintenant)),
                          let quand = calendrier.date(bySettingHour: r.devoirs, minute: 0, second: 0, of: jour), quand > maintenant else { continue }
                    let liste = Logique.devoirsPourLendemain(eleve.devoirs ?? [], du: jour)
                    guard !liste.isEmpty else { continue }
                    let titre = liste.count == 1 ? "1 devoir pour demain" : "\(liste.count) devoirs pour demain"
                    let texte = liste.map { ($0.interro ?? false) ? "\($0.matiere) (contrôle)" : $0.matiere }.joined(separator: ", ")
                    prevues.append((quand, "devoirs-\(eleve.id)-\(Dates.jour.string(from: jour))", contenu(titre, texte, page: "CAHIER_DE_TEXTES", prenom: prenom)))
                }
            }
        }
        // iOS garde au plus 64 notifications en attente : les plus proches d'abord.
        for (quand, id, c) in prevues.sorted(by: { $0.0 < $1.0 }).prefix(60) { await poser(id, c, le: quand) }
    }

    static func changements(_ changements: [Logique.Changement], prenom: String) async {
        for changement in changements {
            let cours = changement.cours
            let quand = "\(Dates.nom(cours.dateDebut)) à \(Dates.heure.string(from: cours.dateDebut))"
            let titre = changement.type == .annule ? "Cours annulé : \(cours.titre)" : "\(cours.titre) : salle \(cours.lieu)"
            let texte = changement.type == .annule ? quand : "\(quand), au lieu de \(changement.ancienneSalle)"
            await poser("changement-\(cours.debut)-\(cours.titre)", contenu(titre, texte, page: "EDT", prenom: prenom))
        }
    }

    /// La valeur n'est écrite que si l'élève l'a demandé : l'écran verrouillé se lit par-dessus l'épaule.
    static func notes(_ notes: [Note], prenom: String, valeur: Bool) async {
        for note in notes.prefix(5) {
            var texte = ""
            if valeur && !note.valeur.isEmpty { texte = (note.sur ?? "").isEmpty ? note.valeur : "\(note.valeur)/\(note.sur!)" }
            await poser("note-\(note.id)", contenu("Nouvelle note : \(note.matiere)", texte, page: "NOTES", prenom: prenom))
        }
    }

    static func toutEffacer() {
        centre.removeAllPendingNotificationRequests()
        centre.removeAllDeliveredNotifications()
    }
}
