#if DEBUG
import Foundation
import UserNotifications

/// Version de débogage lancée avec `-demo` : données fictives, Live Activity et notifications (discrètes).
/// `-agenda` met aussi les cours dans le Calendrier.
enum Demo {
    private static let trace = URL.documentsDirectory.appending(path: "essai.txt")

    /// Lu par mobile/outils/essai-ios.sh : la dernière ligne dit jusqu'où la préparation est allée.
    static func etape(_ texte: String) {
        guard ProcessInfo.processInfo.arguments.contains("-demo") else { return }
        let avant = (try? String(contentsOf: trace, encoding: .utf8)) ?? ""
        try? (avant + texte + "\n").write(to: trace, atomically: true, encoding: .utf8)
    }

    static func remplir() async {
        try? FileManager.default.removeItem(at: trace)
        etape("demande des notifications")
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .provisional])
        etape("réglages")
        var reglages = Reglages()
        reglages.avant = 10
        reglages.reveil = 60
        reglages.valeur = true
        reglages.widgets.valeur = true
        // L'essai peut tourner la nuit : les notifications sont vues tout de suite.
        reglages.nuit = false
        reglages.agenda = ProcessInfo.processInfo.arguments.contains("-agenda")
        Stockage.ecrire(reglages: reglages)
        Stockage.effacerAgenda()
        var eleve = Exemple.eleve()
        eleve.cochable = true
        Stockage.oublierFaits()
        await Donnees.recevoir(Agenda(maj: 0, eleves: [eleve]))
        eleve.cours?[4].annule = true
        eleve.cours?[5].salle = "B07"
        eleve.notes?.append(Note(id: "9", matiere: "Mathématiques", valeur: "16,5", sur: "20", court: "Maths",
                                 saisie: Dates.jour.string(from: Date())))
        eleve.messages = 4
        await Donnees.recevoir(Agenda(maj: 1, eleves: [eleve]))
        etape("bilan")
        let attente = await UNUserNotificationCenter.current().pendingNotificationRequests().count
        let calendrier = await AgendaTelephone.diagnostic
        etape("\(calendrier) alertes=\(attente)")
    }
}
#endif
