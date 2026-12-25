import UIKit
import UserNotifications

/* Cycle de vie UIKit : l'écran unique doit pouvoir choisir la couleur de la barre d'état d'après le thème du site. */

@main
final class Delegue: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Actualisation.enregistrer()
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
    }

    func scene(_ scene: UIScene, openURLContexts adresses: Set<UIOpenURLContext>) { ouvrir(adresses) }

    /// customdirecte://page/EDT, depuis un widget ou la Live Activity.
    private func ouvrir(_ adresses: Set<UIOpenURLContext>) {
        for adresse in adresses.map(\.url) where adresse.host() == "page" { Ecran.partage.aller(adresse.lastPathComponent) }
    }

    func sceneDidBecomeActive(_ scene: UIScene) { Task { await Donnees.rafraichir() } }
    func sceneDidEnterBackground(_ scene: UIScene) { Actualisation.planifier() }
}
