import AppIntents
import WidgetKit

/// Le rond à cocher d'un widget : coché tout de suite, enregistré sur EcoleDirecte à la prochaine ouverture ou actualisation.
struct CocherDevoir: AppIntent {
    static var title: LocalizedStringResource = "Devoir fait"
    static var isDiscoverable = false

    @Parameter(title: "Élève") var eleve: String
    @Parameter(title: "Devoir") var devoir: String
    @Parameter(title: "Jour") var jour: String

    init() {}

    init(eleve: String, devoir: String, jour: String) {
        self.eleve = eleve
        self.devoir = devoir
        self.jour = jour
    }

    func perform() async throws -> some IntentResult {
        Stockage.noter(Fait(eleve: eleve, id: devoir, jour: jour))
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}
