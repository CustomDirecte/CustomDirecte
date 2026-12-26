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
            let montre = etat.montre(perime: contexte.isStale)
            // Rien ne redessine à la fin de la pause : passé l'heure, c'est le cours qui est montré.
            let pause = !contexte.isStale && (etat.pause ?? false)
            let gauche = pause ? "Pause" : montre.nomCourt
            let salle = montre.salle
            let intervalle = min(montre.debut, montre.fin)...montre.fin
            let couleur = Color(hex: montre.couleur ?? "") ?? Color(hex: "#FE90A3")!
            return DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) { VueSuivi(etat: etat, perime: contexte.isStale) }
            } compactLeading: {
                Text(gauche).font(.caption2.weight(.semibold)).foregroundStyle(couleur)
                    .lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: 68)
            } compactTrailing: {
                if salle.isEmpty {
                    Text(timerInterval: intervalle, countsDown: true).font(.caption2.monospacedDigit()).frame(maxWidth: 46)
                } else {
                    Text(salle).font(.caption2.weight(.bold)).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: 68)
                }
            } minimal: {
                Text(salle.isEmpty ? montre.nomCourt : salle).font(.caption2.weight(.bold)).foregroundStyle(couleur)
                    .lineLimit(1).minimumScaleFactor(0.5)
            }
            .keylineTint(couleur)
            .widgetURL(URL(string: "customdirecte://page/EDT"))
        }
    }
}
