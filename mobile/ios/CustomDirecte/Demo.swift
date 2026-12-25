#if DEBUG
import Foundation
import UserNotifications

/// Version de débogage lancée avec `-demo` : données fictives, Live Activity et notifications (discrètes).
enum Demo {
    static func remplir() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .provisional])
        var reglages = Reglages()
        reglages.avant = 10
        reglages.valeur = true
        Stockage.ecrire(reglages: reglages)
        Stockage.effacerAgenda()
        var eleve = Exemple.eleve()
        await Donnees.recevoir(Agenda(maj: 0, eleves: [eleve]))
        eleve.cours?[4].annule = true
        eleve.notes?.append(Note(id: "2", matiere: "Mathématiques", valeur: "16,5", sur: "20"))
        await Donnees.recevoir(Agenda(maj: 1, eleves: [eleve]))
    }
}
#endif
