import BackgroundTasks
import Foundation
import Security
import UIKit
import WebKit
import WidgetKit

/// La session du site, dans le trousseau de ce téléphone seulement.
enum Coffre {
    private static var requete: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "io.github.customdirecte.session",
         kSecAttrAccount as String: "session"]
    }

    static func ecrire(_ data: Data) {
        effacer()
        var q = requete
        q[kSecValueData as String] = data
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }

    static func lire() -> Data? {
        var q = requete
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var resultat: CFTypeRef?
        return SecItemCopyMatching(q as CFDictionary, &resultat) == errSecSuccess ? resultat as? Data : nil
    }

    static func effacer() { SecItemDelete(requete as CFDictionary) }
}

/// La copie neuve arrive : ce qui a changé est signalé, puis tout est remis à jour.
enum Donnees {
    static func recevoir(_ neuf: Agenda) async {
        let ancien = Stockage.agendaEnregistre()
        let fusion = ancien.map { neuf.complete(avec: $0) } ?? neuf
        Stockage.ecrire(agenda: fusion)

        let r = Stockage.reglages()
        if r.notifications, let ancien {
            for eleve in fusion.eleves {
                guard let avant = ancien.eleves.first(where: { $0.id == eleve.id }) else { continue }
                let prenom = fusion.eleves.count > 1 ? eleve.prenom : ""
                if r.changements { await Alertes.changements(Logique.changements(avant.cours, eleve.cours ?? [], Date()), prenom: prenom) }
                if r.notes { await Alertes.notes(Logique.nouvellesNotes(avant.notes, eleve.notes ?? []), prenom: prenom, valeur: r.valeur) }
            }
        }
        await rafraichir()
    }

    /// Rappels, Live Activity et widgets, d'après la copie et les réglages.
    static func rafraichir() async {
        await Alertes.programmer()
        await Suivi.actualiser(demarrer: true)
        WidgetCenter.shared.reloadAllTimelines()
    }

    /// À la déconnexion.
    static func oublier() async {
        Stockage.effacerAgenda()
        Alertes.toutEffacer()
        await Suivi.actualiser(demarrer: false)
        WidgetCenter.shared.reloadAllTimelines()
    }
}

/**
 * Mise à jour application fermée : le site est chargé sans écran avec la session gardée, il se reconnecte lui-même,
 * et la page envoie la copie habituelle. iOS choisit le moment et accorde environ trente secondes.
 */
enum Actualisation {
    private static let nom = "io.github.customdirecte.app.actualisation"

    static func enregistrer() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: nom, using: .main) { tache in
            planifier()
            let travail = Task { @MainActor in
                await Donnees.rafraichir()
                await charger()
                tache.setTaskCompleted(success: true)
            }
            tache.expirationHandler = { travail.cancel() }
        }
    }

    static func planifier() {
        let r = Stockage.reglages()
        guard r.fond && r.connecte else { return BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: nom) }
        let demande = BGAppRefreshTaskRequest(identifier: nom)
        demande.earliestBeginDate = Date().addingTimeInterval(2 * 3600)
        try? BGTaskScheduler.shared.submit(demande)
    }

    @MainActor
    private static func charger() async {
        guard Coffre.lire() != nil, UIApplication.shared.applicationState != .active else { return }
        let web = Vue.creer()
        web.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        let pont = Pont(web: web, arrierePlan: true)
        pont.injecter()
        let (fini, suite) = AsyncStream<Bool>.makeStream()
        pont.fini = { suite.yield($0) }
        let adresse = UserDefaults.standard.string(forKey: "adresse") ?? Vue.site + "/"
        web.load(URLRequest(url: URL(string: adresse)!))
        let limite = Task {
            try? await Task.sleep(for: .seconds(22))
            suite.yield(false)
        }
        for await _ in fini { break }
        limite.cancel()
        await pont.reception?.value
        web.stopLoading()
    }
}

/// Pièces jointes et documents.
enum Fichiers {
    static func duSite(_ url: URL) -> Bool {
        guard url.scheme == "https", let hote = url.host() else { return false }
        return hote == "ecoledirecte.com" || hote.hasSuffix(".ecoledirecte.com")
    }

    static func destination(_ nom: String) -> URL {
        let dossier = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
        let propre = String(nom.map { "/\\:".contains($0) ? "_" : $0 }.suffix(120))
        return dossier.appending(path: propre.isEmpty || propre.hasPrefix(".") ? "document\(propre)" : propre)
    }

    static func enregistrer(_ nom: String, _ donnees: Data) -> URL? {
        let fichier = destination(nom)
        do { try donnees.write(to: fichier) } catch { return nil }
        return fichier
    }

    private final class SansRedirection: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest) async -> URLRequest? { nil }
    }

    /// Refait la demande du formulaire du site, avec ses cookies. Uniquement vers EcoleDirecte.
    static func telecharger(_ url: URL, champs: [String: String], cookies: [HTTPCookie], agent: String?) async -> URL? {
        guard duSite(url), let hote = url.host() else { return nil }
        var demande = URLRequest(url: url)
        demande.httpMethod = "POST"
        demande.httpShouldHandleCookies = false
        let pourCeSite = cookies.filter { c in
            let domaine = c.domain.hasPrefix(".") ? String(c.domain.dropFirst()) : c.domain
            return hote == domaine || hote.hasSuffix("." + domaine)
        }
        for (cle, valeur) in HTTPCookie.requestHeaderFields(with: pourCeSite) { demande.setValue(valeur, forHTTPHeaderField: cle) }
        if let agent { demande.setValue(agent, forHTTPHeaderField: "User-Agent") }
        demande.setValue("https://www.ecoledirecte.com", forHTTPHeaderField: "Origin")
        demande.setValue("https://www.ecoledirecte.com" + "/", forHTTPHeaderField: "Referer")
        demande.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var permis = CharacterSet.alphanumerics
        permis.insert(charactersIn: "-._*")
        let coder = { (t: String) in t.addingPercentEncoding(withAllowedCharacters: permis) ?? "" }
        demande.httpBody = champs.map { "\(coder($0.key))=\(coder($0.value))" }.joined(separator: "&").data(using: .utf8)

        let seance = URLSession(configuration: .ephemeral, delegate: SansRedirection(), delegateQueue: nil)
        defer { seance.finishTasksAndInvalidate() }
        guard let (donnees, reponse) = try? await seance.data(for: demande), let http = reponse as? HTTPURLResponse, http.statusCode == 200 else { return nil }
        // Une réponse sans nom de fichier en JSON est un refus, pas un document.
        if http.value(forHTTPHeaderField: "Content-Disposition") == nil && http.mimeType == "application/json" { return nil }
        return enregistrer(reponse.suggestedFilename ?? "document", donnees)
    }
}
