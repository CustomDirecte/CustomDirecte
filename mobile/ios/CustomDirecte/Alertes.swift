import Foundation
import UserNotifications

/// Les notifications locales : programmées à l'avance, ou signalées à l'arrivée d'une copie (Commun/Programme.swift).
enum Alertes {
    private static var centre: UNUserNotificationCenter { .current() }
    private static let programmees = ["rappel-", "reveil-", "matin-", "devoirs-", "controle-"]
    private static let voir = UNNotificationAction(identifier: "voir", title: "Voir", options: [.foreground])

    static func demander() async -> Bool {
        (try? await centre.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    /// Sans l'autorisation d'iOS, une annulation reste une notification ordinaire.
    private static func peutInsister() async -> Bool {
        await centre.notificationSettings().timeSensitiveSetting == .enabled
    }

    private static func contenu(_ a: Alerte, insister: Bool, silencieux: Bool = false) -> UNMutableNotificationContent {
        let c = UNMutableNotificationContent()
        c.title = a.titre
        c.subtitle = a.sousTitre
        c.body = a.texte
        c.sound = silencieux ? nil : .default
        c.userInfo = ["page": a.page]
        c.threadIdentifier = a.sorte.rawValue
        c.categoryIdentifier = a.aCocher.isEmpty ? "voir" : a.id
        c.interruptionLevel = silencieux ? .passive : a.urgente && insister ? .timeSensitive : .active
        c.relevanceScore = a.pertinence
        return c
    }

    private static func poser(_ id: String, _ contenu: UNNotificationContent, le date: Date? = nil) async {
        let quand = date.map {
            UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: $0), repeats: false)
        }
        try? await centre.add(UNNotificationRequest(identifier: id, content: contenu, trigger: quand))
    }

    static func programmer(maintenant: Date = Date()) async {
        let r = Stockage.reglages()
        let attente = await centre.pendingNotificationRequests().map(\.identifier)
        let anciennes = r.notifications ? attente.filter { id in programmees.contains { id.hasPrefix($0) } } : attente
        centre.removePendingNotificationRequests(withIdentifiers: anciennes)
        guard r.notifications else { return }

        // iOS garde au plus 64 notifications en attente : les plus proches d'abord.
        let prevues = Array(Programme.prevues(Stockage.agenda(), r, maintenant).prefix(60))
        await declarer(prevues.filter { !$0.aCocher.isEmpty }.map(categorie))
        let insister = await peutInsister()
        for alerte in prevues { await poser(alerte.id, contenu(alerte, insister: insister), le: alerte.quand) }
    }

    /// Les boutons « Devoir fait » et « Voir » : iOS en montre quatre au plus.
    private static func categorie(_ a: Alerte) -> UNNotificationCategory {
        let actions = a.aCocher.prefix(3).map { d in
            UNNotificationAction(identifier: "fait|\(a.eleve)|\(d.id)|\(d.jour)",
                                 title: a.aCocher.count == 1 ? "Devoir fait" : "Fait : \(d.nomCourt)", options: [])
        }
        return UNNotificationCategory(identifier: a.id, actions: actions + [voir], intentIdentifiers: [], options: [])
    }

    /// iOS remplace toute la liste : celles des notifications déjà affichées depuis quelques jours sont gardées.
    private static func declarer(_ nouvelles: [UNNotificationCategory]) async {
        let limite = Dates.jour.string(from: Date().addingTimeInterval(-4 * 86_400))
        let ordinaire = UNNotificationCategory(identifier: "voir", actions: [voir], intentIdentifiers: [], options: [])
        let toutes = nouvelles + [ordinaire]
        let remplacees = Set(toutes.map(\.identifier))
        let gardees = await centre.notificationCategories().filter { !remplacees.contains($0.identifier) && String($0.identifier.suffix(10)) >= limite }
        centre.setNotificationCategories(gardees.union(toutes))
    }

    /// Ce qui vient d'arriver. La nuit, sans son ni réveil de l'écran.
    static func signaler(_ alertes: [Alerte], maintenant: Date = Date()) async {
        guard !alertes.isEmpty else { return }
        let silencieux = Stockage.reglages().nuit && Programme.estNuit(maintenant)
        await declarer([])
        let insister = await peutInsister()
        for alerte in alertes { await poser(alerte.id, contenu(alerte, insister: insister, silencieux: silencieux)) }
    }

    /// Après « Devoir fait » : ce qui reste de l'alerte du soir `jour`, sans sonner de nouveau.
    static func reste(_ eleve: Eleve, prenom: String, jour: Date) async {
        let soir = Calendar.current.startOfDay(for: jour)
        let liste = Logique.devoirsAPrevenir(eleve.devoirs ?? [], le: soir, weekend: Stockage.reglages().weekend)
        guard !liste.isEmpty else { return }
        var alerte = Programme.devoirs(liste, le: soir, eleve: eleve)
        if !prenom.isEmpty { alerte.titre = "\(prenom) : \(alerte.titre)" }
        if !alerte.aCocher.isEmpty { await declarer([categorie(alerte)]) }
        let c = contenu(alerte, insister: false)
        c.sound = nil
        await poser(alerte.id, c)
    }

    static func toutEffacer() {
        centre.removeAllPendingNotificationRequests()
        centre.removeAllDeliveredNotifications()
    }
}
