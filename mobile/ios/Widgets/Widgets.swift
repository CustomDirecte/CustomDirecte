import SwiftUI
import WidgetKit

struct Entree: TimelineEntry {
    let date: Date
    let eleve: Eleve?
    let options: Options
}

struct Fournisseur<Reglage: Choix>: AppIntentTimelineProvider {
    /// « Dans 12 min » : une entrée par minute avant les cours.
    var minutes = false

    private func eleve(_ reglage: Reglage) -> Eleve? {
        let eleves = Stockage.agenda().eleves
        return eleves.first { $0.id == reglage.eleve?.id } ?? eleves.first { !($0.cours ?? []).isEmpty } ?? eleves.first
    }

    func placeholder(in context: Context) -> Entree {
        Entree(date: Date(), eleve: Exemple.eleve(), options: Options())
    }

    func snapshot(for reglage: Reglage, in context: Context) async -> Entree {
        // La galerie de widgets montre un exemple tant qu'il n'y a rien.
        Entree(date: Date(), eleve: eleve(reglage) ?? (context.isPreview ? Exemple.eleve() : nil), options: reglage.options)
    }

    func timeline(for reglage: Reglage, in context: Context) async -> Timeline<Entree> {
        // Une entrée à chaque début et fin de cours : le widget change seul, sans réveiller l'application.
        let maintenant = Date()
        let eleve = eleve(reglage)
        let cours = eleve?.cours ?? []
        let limite = maintenant.addingTimeInterval(48 * 3600)
        var moments = Set(cours.flatMap { [$0.dateDebut, $0.dateFin] }.filter { $0 > maintenant && $0 < limite })
        if let minuit = Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: maintenant)) { moments.insert(minuit) }
        if minutes {
            // L'heure qui précède les deux prochains cours.
            for debut in cours.filter({ !$0.estAnnule && $0.dateDebut > maintenant }).map(\.dateDebut).sorted().prefix(2) {
                for minute in 1...59 {
                    let moment = debut.addingTimeInterval(Double(-minute * 60))
                    if moment > maintenant && moment < limite { moments.insert(moment) }
                }
            }
        }
        let dates = [maintenant] + moments.sorted().prefix(minutes ? 150 : 40)
        let options = reglage.options
        return Timeline(entries: dates.map { Entree(date: $0, eleve: eleve, options: options) }, policy: .atEnd)
    }
}

/// Fond, thème et taille du texte choisis, et page ouverte au toucher.
private struct Habillage<Contenu: View>: View {
    @Environment(\.colorScheme) private var schema
    @Environment(\.widgetFamily) private var famille
    let options: Options
    let page: String
    @ViewBuilder let contenu: (Taille) -> Contenu

    private var taille: Taille {
        switch famille {
        case .systemSmall: .petite
        case .systemLarge: .grande
        case .accessoryRectangular: .verrouRect
        case .accessoryInline: .verrouLigne
        case .accessoryCircular: .verrouRond
        default: .moyenne
        }
    }

    var body: some View {
        let verrou = [.verrouRect, .verrouLigne, .verrouRond].contains(taille)
        contenu(taille)
            .modifier(TailleDuTexte(grand: options.grand && !verrou))
            .environment(\.colorScheme, verrou ? schema : options.schema ?? schema)
            .containerBackground(verrou ? Color.clear : options.fond, for: .widget)
            .widgetURL(URL(string: "customdirecte://page/\(page)"))
    }
}

struct ProchainWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "prochain", intent: ReglagesCours.self, provider: Fournisseur<ReglagesCours>(minutes: true)) { e in
            Habillage(options: e.options, page: "EDT") { VueProchain(eleve: e.eleve, maintenant: e.date, options: e.options, taille: $0) }
        }
        .configurationDisplayName("Prochain cours")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline, .accessoryCircular])
    }
}

struct JourneeWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "journee", intent: ReglagesCours.self, provider: Fournisseur<ReglagesCours>()) { e in
            Habillage(options: e.options, page: "EDT") { VueJournee(eleve: e.eleve, maintenant: e.date, options: e.options, taille: $0) }
        }
        .configurationDisplayName("Journée")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

struct DevoirsWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "devoirs", intent: ReglagesDevoirs.self, provider: Fournisseur<ReglagesDevoirs>()) { e in
            Habillage(options: e.options, page: "CAHIER_DE_TEXTES") { VueDevoirs(eleve: e.eleve, maintenant: e.date, options: e.options, taille: $0) }
        }
        .configurationDisplayName("Devoirs")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct NotesWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "notes", intent: ReglagesDevoirs.self, provider: Fournisseur<ReglagesDevoirs>()) { e in
            Habillage(options: e.options, page: "NOTES") { VueNotes(eleve: e.eleve, maintenant: e.date, options: e.options, taille: $0) }
        }
        .configurationDisplayName("Notes")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct MaJourneeWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "majournee", intent: ReglagesCours.self, provider: Fournisseur<ReglagesCours>(minutes: true)) { e in
            Habillage(options: e.options, page: "EDT") { _ in VueMaJournee(eleve: e.eleve, maintenant: e.date, options: e.options) }
        }
        .configurationDisplayName("Ma journée")
        .supportedFamilies([.systemLarge])
    }
}

/// Écran verrouillé : les devoirs qui restent.
struct ResteWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "reste", intent: ReglagesDevoirs.self, provider: Fournisseur<ReglagesDevoirs>()) { e in
            Habillage(options: e.options, page: "CAHIER_DE_TEXTES") { _ in VueReste(eleve: e.eleve, maintenant: e.date) }
        }
        .configurationDisplayName("Devoirs restants")
        .supportedFamilies([.accessoryCircular])
    }
}
