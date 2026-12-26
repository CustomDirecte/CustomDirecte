import AppIntents
import Foundation

/* Ce que Raccourcis, Siri et Spotlight proposent d'eux-mêmes. */

/// Un module du site, tel que le menu du compte le nomme.
struct ModuleSite: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Module"
    static var defaultQuery = ModulesDisponibles()

    var id: String
    var titre: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(titre)") }

    /// Avant la première connexion, les quatre habituels.
    private static let habituels = [
        Module(code: "EDT", titre: "Emploi du temps"), Module(code: "CAHIER_DE_TEXTES", titre: "Cahier de textes"),
        Module(code: "NOTES", titre: "Notes"), Module(code: "MESSAGERIE", titre: "Messagerie"),
    ]

    static var tous: [ModuleSite] {
        let connus = Stockage.agenda().modules ?? []
        return (connus.isEmpty ? habituels : connus).map { ModuleSite(id: $0.code, titre: $0.titre) }
    }
}

struct ModulesDisponibles: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [ModuleSite] { ModuleSite.tous.filter { identifiers.contains($0.id) } }
    func suggestedEntities() async throws -> [ModuleSite] { ModuleSite.tous }
}

struct OuvrirModule: AppIntent {
    static var title: LocalizedStringResource = "Ouvrir un module"
    static var openAppWhenRun = true

    @Parameter(title: "Module") var module: ModuleSite

    static var parameterSummary: some ParameterSummary { Summary("Ouvrir \(\.$module)") }

    @MainActor
    func perform() async throws -> some IntentResult {
        Ecran.partage.aller(module.id)
        return .result()
    }
}

struct MonProchainCours: AppIntent {
    static var title: LocalizedStringResource = "Mon prochain cours"

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let (titre, detail) = Logique.resume(Logique.eleveSuivi(Stockage.agenda())?.cours ?? [], Date())
        let texte = detail.isEmpty ? titre : "\(titre), \(detail)"
        return .result(value: texte, dialog: "\(texte)")
    }
}

struct MesDevoirs: AppIntent {
    static var title: LocalizedStringResource = "Mes devoirs pour demain"

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let eleve = Logique.eleveSuivi(Stockage.agenda()) ?? Stockage.agenda().eleves.first
        let liste = Logique.devoirsPourLendemain(eleve?.devoirs ?? [], du: Date())
        let texte = liste.isEmpty ? "Aucun devoir pour demain"
            : liste.map { ($0.interro ?? false) ? "\($0.matiere) (contrôle)" : $0.matiere }.joined(separator: ", ")
        return .result(value: texte, dialog: "\(texte)")
    }
}

struct CustomDirecteRaccourcis: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: MonProchainCours(), phrases: [
            "Mon prochain cours avec \(.applicationName)",
            "Quel est mon prochain cours dans \(.applicationName)",
        ], shortTitle: "Mon prochain cours", systemImageName: "clock")
        AppShortcut(intent: MesDevoirs(), phrases: [
            "Mes devoirs avec \(.applicationName)",
            "Mes devoirs dans \(.applicationName)",
        ], shortTitle: "Mes devoirs", systemImageName: "book")
        AppShortcut(intent: OuvrirModule(), phrases: [
            "Ouvre \(\.$module) dans \(.applicationName)",
            "Ouvrir \(\.$module) avec \(.applicationName)",
        ], shortTitle: "Ouvrir un module", systemImageName: "square.grid.2x2")
    }
}
