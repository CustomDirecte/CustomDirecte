import CoreSpotlight
import UIKit
import UserNotifications

/* Cycle de vie UIKit : l'écran unique doit pouvoir choisir la couleur de la barre d'état d'après le thème du site. */

@main
final class Delegue: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Actualisation.enregistrer()
        Montre.partage.activer()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-demo") { Task { await Demo.remplir() } }
        #endif
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = Scene.self
        return configuration
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
                                            willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        // « Devoir fait » : « fait|élève|devoir|jour ». « Voir » ouvre la page, comme un toucher.
        let champs = response.actionIdentifier.split(separator: "|").map(String.init)
        if champs.count == 4 && champs[0] == "fait" {
            // L'identifiant d'une alerte de devoirs finit par le jour où elle est partie.
            let soir = Dates.jour.date(from: String(response.notification.request.identifier.suffix(10))) ?? Date()
            await Donnees.fait(Fait(eleve: champs[1], id: champs[2], jour: champs[3]), jour: soir)
            // À l'écran, la page chargée l'envoie ; sinon le site est chargé sans écran.
            let ouverte = await MainActor.run { UIApplication.shared.applicationState == .active }
            if ouverte { await MainActor.run { Ecran.partage.envoyerFaits() } }
            else { await Actualisation.charger() }
            return
        }
        if let page = response.notification.request.content.userInfo["page"] as? String {
            await MainActor.run { Ecran.partage.aller(page) }
        }
    }
}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let fenetre = UIWindow(windowScene: scene)
        fenetre.rootViewController = Ecran.partage
        fenetre.makeKeyAndVisible()
        window = fenetre
        ouvrir(options.urlContexts)
        if let raccourci = options.shortcutItem { Ecran.partage.aller(raccourci.type) }
        for activite in options.userActivities { ouvrir(activite) }
    }

    /// Appui long sur l'icône.
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem) async -> Bool {
        Ecran.partage.aller(shortcutItem.type)
        return true
    }

    /// Un résultat de la recherche du téléphone.
    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) { ouvrir(userActivity) }

    private func ouvrir(_ activite: NSUserActivity) {
        if let page = Recherche.page(activite) { Ecran.partage.aller(page) }
    }

    func scene(_ scene: UIScene, openURLContexts adresses: Set<UIOpenURLContext>) { ouvrir(adresses) }

    /// customdirecte://page/EDT, depuis un widget ou la Live Activity.
    private func ouvrir(_ adresses: Set<UIOpenURLContext>) {
        for adresse in adresses.map(\.url) where adresse.host() == "page" { Ecran.partage.aller(adresse.lastPathComponent) }
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        // Les devoirs cochés dans un widget pendant que la page était en mémoire.
        Ecran.partage.envoyerFaits()
        Task { await Donnees.rafraichir() }
    }
    func sceneDidEnterBackground(_ scene: UIScene) { Actualisation.planifier() }
}
