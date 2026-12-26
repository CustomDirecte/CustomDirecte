import BackgroundTasks
import Foundation
import Security
import UIKit
import WebKit
import WidgetKit

/// La session du site, et de quoi se reconnecter, dans le trousseau de ce téléphone seulement.
enum Coffre {
    static let session = "session"
    static let acces = "acces"

    private static func requete(_ compte: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "io.github.customdirecte.session",
         kSecAttrAccount as String: compte]
    }

    static func ecrire(_ data: Data, _ compte: String = session) {
        effacer(compte)
        var q = requete(compte)
        q[kSecValueData as String] = data
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }

    static func lire(_ compte: String = session) -> Data? {
        var q = requete(compte)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var resultat: CFTypeRef?
        return SecItemCopyMatching(q as CFDictionary, &resultat) == errSecSuccess ? resultat as? Data : nil
    }

    static func effacer(_ compte: String = session) { SecItemDelete(requete(compte) as CFDictionary) }
}

/// La copie neuve arrive : ce qui a changé est signalé, puis tout est remis à jour.
enum Donnees {
    static func recevoir(_ neuf: Agenda) async {
        let ancien = Stockage.agendaEnregistre()
        var fusion = ancien.map { neuf.complete(avec: $0) } ?? neuf
        fusion.cocher(Stockage.faits())
        Stockage.ecrire(agenda: fusion)

        let r = Stockage.reglages()
        if let ancien {
            let nouveautes = fusion.eleves.flatMap { eleve -> [Alerte] in
                guard let avant = ancien.eleves.first(where: { $0.id == eleve.id }) else { return [] }
                return Programme.nouveautes(avant, eleve, prenom: fusion.eleves.count > 1 ? eleve.prenom : "", r, Date())
            }
            await Alertes.signaler(nouveautes)
        }
        await rafraichir()
        etape("agenda du téléphone")
        await AgendaTelephone.synchroniser()
        etape("reçu")
    }

    private static func etape(_ nom: String) {
        #if DEBUG
        Demo.etape(nom)
        #endif
    }

    /// « Devoir fait » depuis la notification : coché ici tout de suite, puis enregistré sur EcoleDirecte.
    /// `jour` : le soir de la notification, pour la refaire avec ce qui reste.
    static func fait(_ fait: Fait, jour: Date) async {
        Stockage.noter(fait)
        await rafraichir()
        let agenda = Stockage.agenda()
        if let eleve = agenda.eleves.first(where: { $0.id == fait.eleve }) {
            await Alertes.reste(eleve, prenom: agenda.eleves.count > 1 ? eleve.prenom : "", jour: jour)
        }
    }

    /// Rappels, Live Activity, widgets, recherche, raccourcis et montre, d'après la copie et les réglages.
    static func rafraichir() async {
        etape("rappels")
        await Alertes.programmer()
        etape("suivi")
        await Suivi.actualiser(demarrer: true)
        WidgetCenter.shared.reloadAllTimelines()
        let agenda = Stockage.agenda()
        // La recherche du téléphone peut tarder à répondre : rien ne l'attend.
        Task { await Recherche.indexer(agenda) }
        etape("raccourcis")
        CustomDirecteRaccourcis.updateAppShortcutParameters()
        etape("montre")
        Montre.partage.envoyer(agenda)
    }

    /// À la déconnexion.
    static func oublier() async {
        Stockage.effacerAgenda()
        Stockage.oublierFaits()
        Alertes.toutEffacer()
        await Recherche.effacer()
        await AgendaTelephone.supprimer()
        Montre.partage.envoyer(.vide)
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

    /// Aussi appelé pour enregistrer un devoir coché, application fermée.
    @MainActor
    static func charger() async {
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
