import SwiftUI
import WatchConnectivity
import WidgetKit

@main
struct MontreApp: App {
    @StateObject private var modele = Modele()

    var body: some Scene {
        WindowGroup { VueMontre(cours: modele.cours) }
    }
}

final class Modele: NSObject, ObservableObject, WCSessionDelegate {
    @Published var cours = Copie.lire()

    override init() {
        super.init()
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    private func appliquer(_ contexte: [String: Any]) {
        guard let data = contexte["cours"] as? Data, let liste = try? JSONDecoder().decode([Cours].self, from: data) else { return }
        Copie.ecrire(data)
        DispatchQueue.main.async { self.cours = liste }
        WidgetCenter.shared.reloadAllTimelines()
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        appliquer(session.receivedApplicationContext)
    }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        appliquer(applicationContext)
    }
}

/// Le cours en cours ou le prochain, puis les suivants.
struct VueMontre: View {
    let cours: [Cours]

    var body: some View {
        TimelineView(.everyMinute) { contexte in
            let maintenant = contexte.date
            let liste = cours.filter { $0.dateFin > maintenant }
            if let premier = liste.first {
                List {
                    VStack(alignment: .leading) {
                        Text(premier.dateDebut <= maintenant ? "En cours" : "\(Dates.nom(premier.dateDebut, depuis: maintenant)) à \(Dates.heure.string(from: premier.dateDebut))")
                            .font(.caption2).foregroundStyle(.secondary)
                        Text(premier.titre).font(.headline)
                        Text(premier.dateDebut <= maintenant ? "\(premier.lieu) · jusqu'à \(Dates.heure.string(from: premier.dateFin))" : premier.lieu)
                            .font(.footnote)
                    }
                    ForEach(liste.dropFirst().prefix(5)) { c in
                        VStack(alignment: .leading) {
                            Text("\(Dates.nom(c.dateDebut, depuis: maintenant)) · \(Dates.heure.string(from: c.dateDebut)) · \(c.lieu)")
                                .font(.caption2).foregroundStyle(.secondary)
                            Text(c.titre).font(.footnote)
                        }
                    }
                }
            } else {
                Text("Aucun cours à venir")
            }
        }
    }
}
