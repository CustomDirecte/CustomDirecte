import SwiftUI
import WidgetKit

/// Le suivi sur l'écran verrouillé et dans la Dynamic Island.
struct SuiviActivite: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SuiviAttributes.self) { contexte in
            VueSuivi(etat: contexte.state, perime: contexte.isStale)
                .widgetURL(URL(string: "customdirecte://page/EDT"))
        } dynamicIsland: { contexte in
            let etat = contexte.state
            let suite = contexte.isStale ? etat.suite : nil
            let titre = suite?.titre ?? etat.titre
            // En petit, la salle tient ; le nom de la matière serait coupé.
            let salle = suite?.salle ?? etat.salle
            let fin = suite?.fin ?? etat.fin
            let debut = min(suite?.debut ?? etat.debut, fin)
            let couleur = Color(hex: etat.couleur) ?? Color(hex: "#FE90A3")!
            return DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) { VueSuivi(etat: etat, perime: contexte.isStale) }
            } compactLeading: {
                Text(salle.isEmpty ? titre : salle).font(.caption2.weight(.semibold)).foregroundStyle(couleur).lineLimit(1).frame(maxWidth: 72)
            } compactTrailing: {
                Text(timerInterval: debut...fin, countsDown: true).font(.caption2.monospacedDigit()).frame(maxWidth: 46)
            } minimal: {
                Image(systemName: "graduationcap.fill").foregroundStyle(couleur)
            }
            .keylineTint(couleur)
            .widgetURL(URL(string: "customdirecte://page/EDT"))
        }
    }
}
