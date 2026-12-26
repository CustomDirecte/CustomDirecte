import UIKit
import WebKit

@MainActor
enum Vue {
    static let site = "https://www.ecoledirecte.com"
    static let paquet = Bundle.main.url(forResource: "customdirecte", withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""

    static func creer() -> WKWebView {
        let configuration = WKWebViewConfiguration()
        // Comme Safari : sans cela le site ne reconnaît pas le navigateur.
        configuration.applicationNameForUserAgent = "Version/18.0 Mobile/15E148 Safari/604.1"
        configuration.allowsInlineMediaPlayback = true
        return WKWebView(frame: .zero, configuration: configuration)
    }
}

/// Évite que la vue web retienne le pont.
private final class Relais: NSObject, WKScriptMessageHandler {
    weak var pont: Pont?
    init(_ pont: Pont) { self.pont = pont }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        MainActor.assumeIsolated { pont?.recevoir(message) }
    }
}

/// Le lien entre la page (mobile/web/pont.js) et l'application. Seul EcoleDirecte peut y écrire.
@MainActor
final class Pont {
    private weak var web: WKWebView?
    private let arrierePlan: Bool
    weak var ecran: Ecran?
    var fini: ((Bool) -> Void)?
    /// La dernière copie en cours d'enregistrement.
    var reception: Task<Void, Never>?

    init(web: WKWebView, arrierePlan: Bool) {
        self.web = web
        self.arrierePlan = arrierePlan
        web.configuration.userContentController.add(Relais(self), name: "cd")
    }

    /// Refait à chaque changement de session : une déconnexion ne doit pas être défaite au rechargement.
    func injecter() {
        guard let controle = web?.configuration.userContentController else { return }
        var config: [String: Any] = ["plateforme": "ios", "fond": arrierePlan]
        if let faits = try? JSONEncoder().encode(Stockage.faits()), let liste = try? JSONSerialization.jsonObject(with: faits) {
            config["faits"] = liste
        }
        if Stockage.reglages().connecte {
            if let data = Coffre.lire(), let session = try? JSONSerialization.jsonObject(with: data) { config["session"] = session }
            if let data = Coffre.lire(Coffre.acces), let acces = try? JSONSerialization.jsonObject(with: data) { config["acces"] = acces }
        }
        let json = (try? JSONSerialization.data(withJSONObject: config)).flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        controle.removeAllUserScripts()
        controle.addUserScript(WKUserScript(source: "window.__CD_APPLI=\(json);\n\(Vue.paquet)", injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
    }

    func recevoir(_ message: WKScriptMessage) {
        let origine = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origine.protocol == "https", origine.host == "www.ecoledirecte.com",
              let texte = message.body as? String, let data = texte.data(using: .utf8),
              let m = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let type = m["type"] as? String else { return }

        switch type {
        case "session":
            if let valeur = m["valeur"] as? [String: Any], let session = try? JSONSerialization.data(withJSONObject: valeur) {
                guard Stockage.reglages().connecte else { return }
                Coffre.ecrire(session)
            } else {
                // En arrière-plan, une reconnexion ratée ne fait pas oublier la session.
                guard !arrierePlan else { return }
                Coffre.effacer()
            }
            injecter()
        case "acces":
            if let valeur = m["valeur"] as? [String: Any], let acces = try? JSONSerialization.data(withJSONObject: valeur) {
                guard Stockage.reglages().connecte else { return }
                Coffre.ecrire(acces, Coffre.acces)
            } else {
                Coffre.effacer(Coffre.acces)
            }
            injecter()
        case "deconnexion":
            guard !arrierePlan else { return }
            Coffre.effacer()
            UserDefaults.standard.removeObject(forKey: "adresse")
            injecter()
            Task { await Donnees.oublier() }
        case "reglages":
            guard let reglages = try? JSONDecoder().decode(Reglages.self, from: data) else { return }
            let agendaAvant = Stockage.reglages().agenda
            Stockage.ecrire(reglages: reglages)
            if reglages.agenda != agendaAvant {
                let montrer = !arrierePlan
                Task {
                    if reglages.agenda && !AgendaTelephone.permis && montrer { _ = await AgendaTelephone.demander() }
                    AgendaTelephone.synchroniser()
                }
            }
            if !reglages.connecte {
                Coffre.effacer()
                Coffre.effacer(Coffre.acces)
            }
            injecter()
            Actualisation.planifier()
            Task { await Donnees.rafraichir() }
        case "agenda":
            guard let agenda = try? JSONDecoder().decode(Agenda.self, from: data) else { return }
            reception = Task {
                await Donnees.recevoir(agenda)
                ecran?.donneesRecues()
            }
        case "fini":
            fini?(m["ok"] as? Bool ?? false)
        case "theme":
            guard let haut = couleur(m["haut"]), let bas = couleur(m["bas"]) else { return }
            ecran?.peindre(haut: haut, bas: bas, sombre: m["sombre"] as? Bool ?? false)
        case "fichier":
            guard let nom = m["nom"] as? String, let donnees = Data(base64Encoded: m["donnees"] as? String ?? "") else { return }
            if let fichier = Fichiers.enregistrer(nom, donnees) { ecran?.montrer(fichier) }
        case "telecharger":
            guard let url = (m["url"] as? String).flatMap(URL.init(string:)), let champs = m["champs"] as? [String: Any] else { return }
            ecran?.telecharger(url, champs: champs.mapValues { "\($0)" })
        case "imprimer":
            ecran?.imprimer()
        case "fait":
            guard let id = m["id"] as? String else { return }
            Stockage.retirerFait(id)
            injecter()
        default:
            break
        }
    }

    /// « rgb(12, 34, 56) » → couleur.
    private func couleur(_ valeur: Any?) -> UIColor? {
        guard let texte = valeur as? String else { return nil }
        let n = texte.split { !$0.isNumber && $0 != "." }.compactMap { Double($0) }
        return n.count >= 3 ? UIColor(red: n[0] / 255, green: n[1] / 255, blue: n[2] / 255, alpha: 1) : nil
    }
}
