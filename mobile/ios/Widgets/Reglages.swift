import AppIntents
import WidgetKit

/* Ce qu'un appui long sur le widget permet de choisir. Sans choix, les réglages de l'application valent. */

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

enum ChoixTheme: String, AppEnum {
    case application, auto, clair, sombre, couleur
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Apparence"
    static var caseDisplayRepresentations: [ChoixTheme: DisplayRepresentation] = [
        .application: "Comme dans l'application", .auto: "Comme le téléphone", .clair: "Clair", .sombre: "Sombre", .couleur: "Couleur",
    ]
}

enum ChoixTeinte: String, AppEnum {
    case application, matiere, bordeaux, bleu, violet, vert, orange, rose, noir
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Couleur"
    static var caseDisplayRepresentations: [ChoixTeinte: DisplayRepresentation] = [
        .application: "Comme dans l'application", .matiere: "Celle de la matière", .bordeaux: "Bordeaux", .bleu: "Bleu",
        .violet: "Violet", .vert: "Vert", .orange: "Orange", .rose: "Rose", .noir: "Noir",
    ]

    var accent: String? { self == .matiere ? "matiere" : Options.accents[rawValue] }
}

enum ChoixOuiNon: String, AppEnum {
    case application, oui, non
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Affichage"
    static var caseDisplayRepresentations: [ChoixOuiNon: DisplayRepresentation] = [
        .application: "Comme dans l'application", .oui: "Oui", .non: "Non",
    ]

    var valeur: Bool? { self == .application ? nil : self == .oui }
}

enum ChoixOpacite: String, AppEnum {
    case application, plein, leger, transparent
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Fond"
    static var caseDisplayRepresentations: [ChoixOpacite: DisplayRepresentation] = [
        .application: "Comme dans l'application", .plein: "100 %", .leger: "75 %", .transparent: "40 %",
    ]

    var pourcent: Int? {
        switch self {
        case .application: nil
        case .plein: 100
        case .leger: 75
        case .transparent: 40
        }
    }
}

protocol Choix: WidgetConfigurationIntent {
    var eleve: EleveChoisi? { get }
    var options: Options { get }
}

private func reunir(_ theme: ChoixTheme, _ teinte: ChoixTeinte, _ opacite: ChoixOpacite) -> Options {
    var options = Options.de(Stockage.reglages().widgets)
    if theme != .application { options.apparence = theme.rawValue }
    if let accent = teinte.accent { options.accent = accent }
    if let pourcent = opacite.pourcent { options.opacite = pourcent }
    return options
}

// Les noms des réglages ont changé avec leurs choix : un widget déjà posé repart sur « Comme dans l'application ».
struct ReglagesCours: Choix {
    static var title: LocalizedStringResource = "Réglages du widget"

    @Parameter(title: "Élève") var eleve: EleveChoisi?
    @Parameter(title: "Apparence", default: .application) var theme: ChoixTheme
    @Parameter(title: "Couleur", default: .application) var teinte: ChoixTeinte
    @Parameter(title: "Salle", default: .application) var afficherSalle: ChoixOuiNon
    @Parameter(title: "Professeur", default: .application) var afficherProf: ChoixOuiNon
    @Parameter(title: "Fond", default: .application) var opacite: ChoixOpacite

    var options: Options {
        var options = reunir(theme, teinte, opacite)
        if let salle = afficherSalle.valeur { options.salle = salle }
        if let prof = afficherProf.valeur { options.prof = prof }
        return options
    }
}

/// Devoirs et notes : ni salle ni professeur.
struct ReglagesDevoirs: Choix {
    static var title: LocalizedStringResource = "Réglages du widget"

    @Parameter(title: "Élève") var eleve: EleveChoisi?
    @Parameter(title: "Apparence", default: .application) var theme: ChoixTheme
    @Parameter(title: "Couleur", default: .application) var teinte: ChoixTeinte
    @Parameter(title: "Fond", default: .application) var opacite: ChoixOpacite

    var options: Options { reunir(theme, teinte, opacite) }
}
