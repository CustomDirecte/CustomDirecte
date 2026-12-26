import SwiftUI
import WidgetKit

/// Le prochain cours directement sur le cadran.
struct Entree: TimelineEntry {
    let date: Date
    let cours: Cours?
}

struct Fournisseur: TimelineProvider {
    private func entree(_ date: Date, _ liste: [Cours]) -> Entree {
        Entree(date: date, cours: liste.filter { $0.dateFin > date }.min { $0.dateDebut < $1.dateDebut })
    }

    func placeholder(in context: Context) -> Entree { Entree(date: Date(), cours: nil) }

    func getSnapshot(in context: Context, completion: @escaping (Entree) -> Void) { completion(entree(Date(), Copie.lire())) }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entree>) -> Void) {
        // Une entrée à chaque début et fin de cours : le cadran change seul.
        let maintenant = Date()
        let liste = Copie.lire()
        let moments = Set(liste.flatMap { [$0.dateDebut, $0.dateFin] }.filter { $0 > maintenant }).sorted().prefix(30)
        completion(Timeline(entries: ([maintenant] + moments).map { entree($0, liste) }, policy: .atEnd))
    }
}

struct VueCadran: View {
    @Environment(\.widgetFamily) private var famille
    let entree: Entree

    var body: some View {
        let cours = entree.cours
        let enCours = cours.map { $0.dateDebut <= entree.date } ?? false
        let moment = cours.map { Dates.heure.string(from: enCours ? $0.dateFin : $0.dateDebut) } ?? "—"
        switch famille {
        case .accessoryCircular, .accessoryCorner:
            VStack(spacing: 0) {
                Text(moment).font(.caption.weight(.semibold))
                Text(cours?.lieu ?? "").font(.caption2)
            }
            .minimumScaleFactor(0.6)
        case .accessoryInline:
            Text(cours.map { [$0.nomCourt, $0.lieu, moment].filter { !$0.isEmpty }.joined(separator: " · ") } ?? "Aucun cours")
        default:
            VStack(alignment: .leading) {
                Text(cours?.nomCourt ?? "Aucun cours à venir").font(.headline).lineLimit(1)
                if let cours {
                    Text(enCours ? "Jusqu'à \(moment)" : "\(Dates.nom(cours.dateDebut, depuis: entree.date)) à \(moment)")
                    Text(cours.lieu).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

@main
struct CadranWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "cadran", provider: Fournisseur()) { entree in
            VueCadran(entree: entree).containerBackground(.clear, for: .widget)
        }
        .configurationDisplayName("Prochain cours")
        .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryInline, .accessoryCorner])
    }
}
