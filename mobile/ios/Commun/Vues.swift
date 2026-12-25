import AppIntents
import SwiftUI

/* Le dessin des widgets et du suivi, à part pour que les tests puissent le photographier. */

extension Color {
    init?(hex: String) {
        guard hex.count == 7, hex.first == "#", let n = Int(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: Double((n >> 16) & 255) / 255, green: Double((n >> 8) & 255) / 255, blue: Double(n & 255) / 255)
    }
}

/// Les choix d'un widget : apparence, couleur, salle et professeur.
struct Options {
    var apparence = "auto"
    var couleur = "bordeaux"
    var salle = true
    var prof = false

    static let accents = ["bordeaux": "#A3133C", "bleu": "#0044D9", "vert": "#087F5B", "violet": "#5F3DC4", "orange": "#C2410C", "noir": "#1D1F24"]
    var choisie: Color { Color(hex: Self.accents[couleur] ?? "#A3133C")! }
    var fondPlein: Bool { apparence == "couleur" }
    /// Le thème imposé au widget ; `nil` suit le téléphone.
    var schema: ColorScheme? { apparence == "clair" ? .light : apparence == "sombre" || fondPlein ? .dark : nil }
    var fond: Color {
        switch apparence {
        case "couleur": choisie
        case "clair": .white
        case "sombre": Color(white: 0.09)
        default: Color(uiColor: .systemBackground)
        }
    }
    var accent: Color { fondPlein ? .white : couleur == "noir" ? .primary : choisie }

    func lieu(_ c: Cours) -> String {
        [salle ? c.lieu : "", prof ? c.prof ?? "" : ""].filter { !$0.isEmpty }.joined(separator: " · ")
    }
}

enum Taille { case petite, moyenne, grande, verrouRect, verrouLigne, verrouRond }

struct Vide: View {
    let texte: String
    var body: some View {
        Text(texte).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// Une ligne de cours : barre de la couleur de la matière, titre, horaire et lieu.
struct LigneCours: View {
    let cours: Cours
    let options: Options
    var enCours = false

    var body: some View {
        HStack(spacing: 8) {
            RoundedRectangle(cornerRadius: 2).fill(Color(hex: cours.couleur ?? "") ?? options.accent).frame(width: 4)
            VStack(alignment: .leading, spacing: 0) {
                Text(cours.titre).font(.caption.weight(.semibold)).strikethrough(cours.estAnnule).lineLimit(1)
                Text([Dates.heure.string(from: cours.dateDebut), cours.estAnnule ? "Annulé" : options.lieu(cours)]
                    .filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 4).padding(.vertical, 2)
        .background(enCours ? Color.primary.opacity(0.1) : .clear, in: RoundedRectangle(cornerRadius: 8))
        .fixedSize(horizontal: false, vertical: true)
    }
}

struct VueProchain: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options
    let taille: Taille

    private var aVenir: [Cours] {
        (eleve?.cours ?? []).filter { !$0.estAnnule && $0.dateFin > maintenant }.sorted { $0.dateDebut < $1.dateDebut }
    }

    private func moment(_ c: Cours) -> String {
        if c.dateDebut <= maintenant { return "Jusqu'à \(Dates.heure.string(from: c.dateFin))" }
        let heure = Dates.heure.string(from: c.dateDebut)
        return Calendar.current.isDate(c.dateDebut, inSameDayAs: maintenant) ? "À \(heure)" : "\(Dates.nom(c.dateDebut, depuis: maintenant)) à \(heure)"
    }

    var body: some View {
        if let cours = aVenir.first {
            switch taille {
            case .verrouLigne:
                Text("\(Dates.heure.string(from: cours.dateDebut)) \(cours.titre) \(cours.lieu)")
            case .verrouRond:
                VStack(spacing: 0) {
                    Text(Dates.heure.string(from: cours.dateDebut)).font(.caption.weight(.bold))
                    Text(cours.lieu).font(.caption2).lineLimit(1)
                }
            case .verrouRect:
                VStack(alignment: .leading, spacing: 0) {
                    Text(cours.titre).font(.headline).lineLimit(1)
                    Text(moment(cours)).lineLimit(1)
                    Text(options.lieu(cours)).foregroundStyle(.secondary).lineLimit(1)
                }.frame(maxWidth: .infinity, alignment: .leading)
            default:
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(moment(cours)).font(.caption.weight(.semibold)).foregroundStyle(options.accent).lineLimit(1)
                        Text(cours.titre).font(.headline).lineLimit(3)
                        Text(options.lieu(cours)).font(.subheadline).foregroundStyle(.secondary).lineLimit(2)
                        Spacer(minLength: 0)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if taille != .petite {
                        VStack(alignment: .leading, spacing: 4) {
                            ForEach(aVenir.dropFirst().filter { Calendar.current.isDate($0.dateDebut, inSameDayAs: cours.dateDebut) }.prefix(3)) {
                                LigneCours(cours: $0, options: options)
                            }
                            Spacer(minLength: 0)
                        }.frame(maxWidth: .infinity)
                    }
                }
            }
        } else {
            Vide(texte: eleve?.cours == nil ? "Ouvre l'application" : "Aucun cours à venir")
        }
    }
}

struct VueJournee: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options
    let taille: Taille

    var body: some View {
        if let cours = eleve?.cours, let jour = Logique.jourAffiche(cours, maintenant) {
            let duJour = cours.filter { Calendar.current.isDate($0.dateDebut, inSameDayAs: jour) }.sorted { $0.dateDebut < $1.dateDebut }
            let place = taille == .grande ? 8 : 3
            // Les cours finis cèdent la place quand tout ne tient pas.
            let depart = min(duJour.firstIndex { $0.dateFin > maintenant } ?? 0, max(0, duJour.count - place))
            VStack(alignment: .leading, spacing: 3) {
                Text(Dates.nom(jour, depuis: maintenant)).font(.caption.weight(.bold)).foregroundStyle(options.accent)
                ForEach(duJour.dropFirst(depart).prefix(place)) {
                    LigneCours(cours: $0, options: options, enCours: $0.dateDebut <= maintenant && maintenant < $0.dateFin)
                }
                Spacer(minLength: 0)
            }.frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Vide(texte: eleve?.cours == nil ? "Ouvre l'application" : "Aucun cours à venir")
        }
    }
}

struct VueDevoirs: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options
    let taille: Taille

    var body: some View {
        let aujourdhui = Calendar.current.startOfDay(for: maintenant)
        let aFaire = (eleve?.devoirs ?? []).filter { !($0.fait ?? false) && $0.date >= aujourdhui }.sorted { $0.date < $1.date }
        if aFaire.isEmpty {
            Vide(texte: eleve?.devoirs == nil ? "Ouvre l'application" : "Rien à faire")
        } else {
            let montres = Array(aFaire.prefix(taille == .grande ? 10 : 4))
            VStack(alignment: .leading, spacing: 2) {
                ForEach(Array(montres.enumerated()), id: \.element.id) { rang, devoir in
                    if rang == 0 || montres[rang - 1].jour != devoir.jour {
                        Text(Dates.nom(devoir.date, depuis: maintenant)).font(.caption.weight(.bold)).foregroundStyle(options.accent)
                            .padding(.top, rang == 0 ? 0 : 4)
                    }
                    HStack(spacing: 6) {
                        Text(devoir.matiere).font(.caption).lineLimit(1)
                        if devoir.interro ?? false {
                            Text("Contrôle").font(.caption2.weight(.bold)).foregroundStyle(options.accent)
                        }
                    }
                }
                Spacer(minLength: 0)
            }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// L'écran verrouillé du suivi. `perime` : l'heure de fin est passée.
struct VueSuivi: View {
    let etat: SuiviAttributes.ContentState
    let perime: Bool

    var body: some View {
        let suite = perime ? etat.suite : nil
        let titre = suite?.titre ?? etat.titre
        let salle = suite?.salle ?? etat.salle
        let debut = suite?.debut ?? etat.debut
        let fin = suite?.fin ?? etat.fin
        let couleur = Color(hex: etat.couleur) ?? Color(hex: "#A3133C")!
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(salle.isEmpty ? titre : "\(titre) · \(salle)").font(.headline).lineLimit(1)
                Spacer(minLength: 8)
                if !perime || suite != nil {
                    Text(timerInterval: min(debut, fin)...fin, countsDown: true)
                        .font(.title3.monospacedDigit()).multilineTextAlignment(.trailing).frame(maxWidth: 80, alignment: .trailing)
                }
            }
            if !perime || suite != nil {
                ProgressView(timerInterval: min(debut, fin)...fin, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
                    .tint(couleur)
            }
            HStack {
                if perime {
                    Text(suite == nil ? "Cours terminé" : "\(Dates.heure.string(from: debut)) – \(Dates.heure.string(from: fin))")
                } else if etat.enCours {
                    Text("Jusqu'à \(Dates.heure.string(from: fin))" + (etat.suite.map { " · puis \($0.titre) \($0.salle)" } ?? ""))
                } else {
                    Text("Commence à \(Dates.heure.string(from: fin))")
                }
                Spacer(minLength: 8)
                if perime {
                    Button(intent: ActualiserSuivi()) { Image(systemName: "arrow.clockwise") }.tint(couleur)
                }
            }
            .font(.footnote).foregroundStyle(.secondary).lineLimit(1)
        }
        .padding(14)
    }
}
