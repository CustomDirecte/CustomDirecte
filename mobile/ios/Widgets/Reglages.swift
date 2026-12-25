import AppIntents
import WidgetKit

/* Ce qu'un appui long sur le widget permet de choisir. */

struct EleveChoisi: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Élève"
    static var defaultQuery = ElevesDisponibles()

    var id: String
    var prenom: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(prenom)") }
}

struct ElevesDisponibles: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [EleveChoisi] {
        try await suggestedEntities().filter { identifiers.contains($0.id) }
    }

    func suggestedEntities() async throws -> [EleveChoisi] {
        Stockage.agenda().eleves.map { EleveChoisi(id: $0.id, prenom: $0.prenom) }
    }
}

enum Apparence: String, AppEnum {
    case auto, clair, sombre, couleur
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Apparence"
    static var caseDisplayRepresentations: [Apparence: DisplayRepresentation] = [
        .auto: "Comme le téléphone", .clair: "Clair", .sombre: "Sombre", .couleur: "Couleur",
    ]
}

enum Accent: String, AppEnum {
    case bordeaux, bleu, vert, violet, orange, noir
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Couleur"
    static var caseDisplayRepresentations: [Accent: DisplayRepresentation] = [
        .bordeaux: "Bordeaux", .bleu: "Bleu", .vert: "Vert", .violet: "Violet", .orange: "Orange", .noir: "Noir",
    ]
}

protocol Choix: WidgetConfigurationIntent {
    var eleve: EleveChoisi? { get }
    var options: Options { get }
}

struct ReglagesCours: Choix {
    static var title: LocalizedStringResource = "Réglages du widget"

    @Parameter(title: "Élève") var eleve: EleveChoisi?
    @Parameter(title: "Apparence", default: .auto) var apparence: Apparence
    @Parameter(title: "Couleur", default: .bordeaux) var couleur: Accent
    @Parameter(title: "Salle", default: true) var salle: Bool
    @Parameter(title: "Professeur", default: false) var prof: Bool

    var options: Options { Options(apparence: apparence.rawValue, couleur: couleur.rawValue, salle: salle, prof: prof) }
}

struct ReglagesDevoirs: Choix {
    static var title: LocalizedStringResource = "Réglages du widget"

    @Parameter(title: "Élève") var eleve: EleveChoisi?
    @Parameter(title: "Apparence", default: .auto) var apparence: Apparence
    @Parameter(title: "Couleur", default: .bordeaux) var couleur: Accent

    var options: Options { Options(apparence: apparence.rawValue, couleur: couleur.rawValue) }
}
