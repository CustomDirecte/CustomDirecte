import SwiftUI
import UserNotifications

@main
struct CustomDirecteApp: App {
    @UIApplicationDelegateAdaptor(Delegue.self) private var delegue
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            Racine()
                .ignoresSafeArea()
                // customdirecte://page/EDT, depuis un widget ou la Live Activity.
                .onOpenURL { adresse in
                    if adresse.host() == "page" { Ecran.partage.aller(adresse.lastPathComponent) }
                }
        }
        .onChange(of: phase) { _, phase in
            if phase == .active { Task { await Donnees.rafraichir() } }
            if phase == .background { Actualisation.planifier() }
        }
    }
}

struct Racine: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> Ecran { Ecran.partage }
    func updateUIViewController(_ ecran: Ecran, context: Context) {}
}

final class Delegue: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Actualisation.enregistrer()
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-demo") { Task { await Demo.remplir() } }
        #endif
        return true
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        if let page = response.notification.request.content.userInfo["page"] as? String {
            await MainActor.run { Ecran.partage.aller(page) }
        }
    }
}
