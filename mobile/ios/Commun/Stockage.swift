import Foundation

/// La copie des données et les réglages, dans le dossier partagé entre l'application et ses widgets.
enum Stockage {
    private static let groupeDeclare = "group.io.github.customdirecte"

    /// AltStore et SideStore renomment le groupe et notent le nouveau nom dans Info.plist.
    static var groupe: String {
        let renommes = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String]
        return renommes?.first { $0.hasPrefix(groupeDeclare) } ?? groupeDeclare
    }

    /// Sans groupe accordé, chacun a son dossier : l'application marche, les widgets restent vides.
    private static var dossier: URL {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: groupe) ?? URL.applicationSupportDirectory
    }

    private static func lire<T: Decodable>(_ nom: String) -> T? {
        guard let data = try? Data(contentsOf: dossier.appending(path: nom)) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    private static func ecrire<T: Encodable>(_ valeur: T, _ nom: String) {
        try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
        // Lisible par les widgets de l'écran verrouillé, une fois le téléphone déverrouillé une première fois.
        try? JSONEncoder().encode(valeur).write(to: dossier.appending(path: nom), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    static func agenda() -> Agenda { lire("agenda.json") ?? .vide }
    static func agendaEnregistre() -> Agenda? { lire("agenda.json") }
    static func ecrire(agenda: Agenda) { ecrire(agenda, "agenda.json") }
    static func effacerAgenda() { try? FileManager.default.removeItem(at: dossier.appending(path: "agenda.json")) }

    /// Les devoirs cochés qui attendent d'être enregistrés sur EcoleDirecte.
    static func faits() -> [Fait] { lire("faits.json") ?? [] }
    static func ajouter(_ fait: Fait) { ecrire(faits().filter { $0.id != fait.id } + [fait], "faits.json") }
    static func retirerFait(_ id: String) { ecrire(faits().filter { $0.id != id }, "faits.json") }
    /// Coché ici tout de suite ; enregistré sur EcoleDirecte dès que la page le peut.
    static func noter(_ fait: Fait) {
        ajouter(fait)
        guard var agenda = agendaEnregistre() else { return }
        agenda.cocher([fait])
        ecrire(agenda: agenda)
    }
    static func oublierFaits() { try? FileManager.default.removeItem(at: dossier.appending(path: "faits.json")) }

    static func reglages() -> Reglages { lire("reglages.json") ?? Reglages() }
    static func ecrire(reglages: Reglages) { ecrire(reglages, "reglages.json") }
}
