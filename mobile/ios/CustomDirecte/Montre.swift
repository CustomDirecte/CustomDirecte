import Foundation
import WatchConnectivity

/// Les prochains cours pour l'Apple Watch. Rien d'autre ne part : ni notes ni devoirs.
final class Montre: NSObject, WCSessionDelegate {
    static let partage = Montre()
    private var contexte: [String: Any]?

    func activer() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func envoyer(_ agenda: Agenda, maintenant: Date = Date()) {
        let cours = (Logique.eleveSuivi(agenda)?.cours ?? [])
            .filter { !$0.estAnnule && $0.dateFin > maintenant }.sorted { $0.dateDebut < $1.dateDebut }.prefix(20)
        guard let data = try? JSONEncoder().encode(Array(cours)) else { return }
        contexte = ["cours": data]
        pousser()
    }

    private func pousser() {
        guard let contexte, WCSession.isSupported(), WCSession.default.activationState == .activated,
              WCSession.default.isWatchAppInstalled else { return }
        try? WCSession.default.updateApplicationContext(contexte)
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) { pousser() }
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { WCSession.default.activate() }
}
