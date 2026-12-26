import AppIntents
import SwiftUI
import WidgetKit

/* Le dessin des widgets et du suivi, à part pour que les tests puissent le photographier. */

extension Color {
    init?(hex: String) {
        guard hex.count == 7, hex.first == "#", let n = Int(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: Double((n >> 16) & 255) / 255, green: Double((n >> 8) & 255) / 255, blue: Double(n & 255) / 255)
    }
}

/// Les choix d'un widget, une fois réunis ceux de l'application et ceux du widget posé.
struct Options {
    var apparence = "auto"
    /// « matiere » ou « #rrggbb ».
    var accent = "matiere"
    var opacite = 100
    var salle = true
    var prof = true
    var grand = false
    var valeur = false

    /// Les mêmes que sur la page des réglages, avec le bordeaux et le noir des widgets.
    static let accents = ["bordeaux": "#A3133C", "bleu": "#2563EB", "violet": "#7C3AED", "vert": "#16A34A", "orange": "#EA580C",
                          "rose": "#DB2777", "noir": "#1D1F24"]
    static let bordeaux = Color(red: 0xA3 / 255, green: 0x13 / 255, blue: 0x3C / 255)

    static func de(_ r: ReglagesWidgets) -> Options {
        Options(apparence: r.apparence, accent: r.accent, opacite: r.fond, salle: r.salle, prof: r.prof, grand: r.texte == "grand", valeur: r.valeur)
    }

    /// La couleur imposée à la place de celle des matières.
    private var imposee: Color? {
        if accent.uppercased() == "#1D1F24" { return .primary }
        return Color(hex: accent)
    }
    var fondPlein: Bool { apparence == "couleur" }
    /// Le thème imposé au widget ; `nil` suit le téléphone.
    var schema: ColorScheme? { apparence == "clair" ? .light : apparence == "sombre" || fondPlein ? .dark : nil }
    var fond: Color {
        let plein: Color
        switch apparence {
        case "couleur": plein = Color(hex: accent) ?? Options.bordeaux
        case "clair": plein = .white
        case "sombre": plein = Color(white: 0.09)
        default: plein = Color(uiColor: .systemBackground)
        }
        return opacite >= 100 ? plein : plein.opacity(Double(opacite) / 100)
    }
    /// Titres et repères.
    var tete: Color { fondPlein ? .white : imposee ?? Options.bordeaux }
    /// La barre devant un cours.
    func teinte(_ couleur: String?) -> Color {
        fondPlein ? .white : imposee ?? Color(hex: couleur ?? "") ?? Options.bordeaux
    }

    func lieu(_ c: Cours) -> String {
        [salle ? c.lieu : "", prof ? c.prof ?? "" : ""].filter { !$0.isEmpty }.joined(separator: " · ")
    }
}

/// « Grand » : la taille de texte du téléphone, un cran au-dessus.
struct TailleDuTexte: ViewModifier {
    @Environment(\.dynamicTypeSize) private var taille
    let grand: Bool

    private var voulue: DynamicTypeSize {
        let toutes = DynamicTypeSize.allCases
        guard grand, let rang = toutes.firstIndex(of: taille), rang + 1 < toutes.count else { return taille }
        return toutes[rang + 1]
    }

    func body(content: Content) -> some View { content.dynamicTypeSize(voulue) }
}

enum Taille { case petite, moyenne, grande, verrouRect, verrouLigne, verrouRond }

private func page(_ nom: String) -> URL { URL(string: "customdirecte://page/\(nom)")! }

struct Vide: View {
    let texte: String
    var body: some View {
        Text(texte).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// Le point à la couleur de la matière.
struct Point: View {
    let couleur: Color
    var taille: CGFloat = 8
    var body: some View { Circle().fill(couleur).frame(width: taille, height: taille) }
}

/// La matière entière si elle tient sur la ligne, sinon abrégée.
struct Matiere: View {
    let titre: String
    let court: String
    var barree = false

    var body: some View {
        ViewThatFits(in: .horizontal) {
            Text(titre).strikethrough(barree).lineLimit(1)
            Text(court).strikethrough(barree).lineLimit(1)
        }
    }
}

struct Entete: View {
    let texte: String
    var detail = ""
    let options: Options

    var body: some View {
        HStack(spacing: 4) {
            Text(texte).font(.caption.weight(.bold)).foregroundStyle(options.tete)
            Spacer(minLength: 0)
            Text(detail).font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
        }
        .lineLimit(1)
    }
}

/// Une ligne de la journée : heure, point, matière, salle.
struct LigneCours: View {
    let cours: Cours
    let options: Options
    var enCours = false
    var passe = false
    /// Peu de cours sur un grand widget : des lignes plus lisibles.
    var aere = false

    private var detail: String {
        if cours.estAnnule { return "Annulé" }
        return options.salle ? cours.lieu : ""
    }

    var body: some View {
        HStack(spacing: 6) {
            Text(Dates.heure.string(from: cours.dateDebut)).font((aere ? Font.footnote : .caption2).monospacedDigit()).foregroundStyle(.secondary)
            Point(couleur: options.teinte(cours.couleur))
            Matiere(titre: cours.titre, court: cours.nomCourt, barree: cours.estAnnule).font((aere ? Font.subheadline : .caption).weight(.semibold))
            Spacer(minLength: 2)
            Text(detail).font(aere ? .footnote : .caption2).foregroundStyle(.secondary).lineLimit(1)
        }
        .padding(.horizontal, 3).padding(.vertical, aere ? 5 : 1)
        .background(enCours ? Color.primary.opacity(0.1) : .clear, in: RoundedRectangle(cornerRadius: 6))
        .opacity(cours.estAnnule || passe ? 0.45 : 1)
        .fixedSize(horizontal: false, vertical: true)
    }
}

private func coursAVenir(_ eleve: Eleve?, _ maintenant: Date) -> [Cours] {
    (eleve?.cours ?? []).filter { !$0.estAnnule && $0.dateFin > maintenant }.sorted { $0.dateDebut < $1.dateDebut }
}

/// « En cours », « Dans 12 min », « 14:00 » ou « Demain 08:00 ».
private func quand(_ c: Cours, _ maintenant: Date) -> String {
    if c.dateDebut <= maintenant { return "En cours" }
    let minutes = Int((c.dateDebut.timeIntervalSince(maintenant) / 60).rounded(.up))
    if minutes < 60 { return "Dans \(minutes) min" }
    let heure = Dates.heure.string(from: c.dateDebut)
    return Calendar.current.isDate(c.dateDebut, inSameDayAs: maintenant) ? heure : "\(Dates.nom(c.dateDebut, depuis: maintenant)) \(heure)"
}

private func horaire(_ c: Cours) -> String {
    "\(Dates.heure.string(from: c.dateDebut)) – \(Dates.heure.string(from: c.dateFin))"
}

struct VueProchain: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options
    let taille: Taille

    var body: some View {
        let aVenir = coursAVenir(eleve, maintenant)
        if let cours = aVenir.first {
            switch taille {
            case .verrouLigne:
                Text([cours.nomCourt, options.salle ? cours.lieu : "", Dates.heure.string(from: cours.dateDebut)]
                    .filter { !$0.isEmpty }.joined(separator: " · "))
            case .verrouRond:
                rond(cours)
            case .verrouRect:
                rectangle(cours)
            default:
                accueil(cours, aVenir.count > 1 ? aVenir[1] : nil)
            }
        } else {
            Vide(texte: eleve?.cours == nil ? "Ouvre l'application" : "Aucun cours à venir")
        }
    }

    /// Pendant le cours, le temps qui reste en jauge ; avant, son heure.
    @ViewBuilder private func rond(_ cours: Cours) -> some View {
        if cours.dateDebut <= maintenant && cours.dateDebut < cours.dateFin {
            ProgressView(timerInterval: cours.dateDebut...cours.dateFin, countsDown: true)
                .progressViewStyle(.circular)
        } else {
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Text(Dates.heure.string(from: cours.dateDebut)).font(.caption.weight(.bold))
                    Text(options.salle && !cours.lieu.isEmpty ? cours.lieu : cours.nomCourt).font(.caption2)
                }
                .lineLimit(1).minimumScaleFactor(0.6).padding(4)
            }
        }
    }

    private func rectangle(_ cours: Cours) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(cours.nomCourt).font(.headline)
            if options.salle && !cours.lieu.isEmpty { Text(cours.lieu) }
            Text(horaire(cours)).foregroundStyle(.secondary)
        }
        .lineLimit(1)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func accueil(_ cours: Cours, _ apres: Cours?) -> some View {
        let enCours = cours.dateDebut <= maintenant
        return VStack(alignment: .leading, spacing: 4) {
            Entete(texte: quand(cours, maintenant), detail: enCours ? "fin \(Dates.heure.string(from: cours.dateFin))" : "", options: options)
            HStack(spacing: 8) {
                Point(couleur: options.teinte(cours.couleur), taille: 10)
                VStack(alignment: .leading, spacing: 1) {
                    Matiere(titre: cours.titre, court: cours.nomCourt).font(.title3.weight(.bold))
                    Text(options.lieu(cours)).font(.footnote).foregroundStyle(.secondary).lineLimit(taille == .petite ? 2 : 1)
                }
                Spacer(minLength: 0)
            }
            .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            if enCours && cours.dateDebut < cours.dateFin {
                ProgressView(timerInterval: cours.dateDebut...cours.dateFin, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
                    .tint(options.teinte(cours.couleur))
            }
            if taille == .petite, let apres {
                HStack(spacing: 4) {
                    Point(couleur: options.teinte(apres.couleur), taille: 6)
                    Text(apres.nomCourt).fontWeight(.semibold)
                    Spacer(minLength: 2)
                    Text(Dates.heure.string(from: apres.dateDebut)).foregroundStyle(.secondary)
                }
                .font(.caption2).lineLimit(1)
            }
            if taille != .petite, let apres {
                HStack(spacing: 4) {
                    Text("Puis").foregroundStyle(.secondary)
                    Matiere(titre: apres.titre, court: apres.nomCourt).fontWeight(.semibold)
                    Spacer(minLength: 2)
                    Text([options.salle ? apres.lieu : "", quand(apres, maintenant)].filter { !$0.isEmpty }.joined(separator: " · "))
                        .foregroundStyle(.secondary).lineLimit(1)
                }
                .font(.caption)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct VueJournee: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options
    let taille: Taille

    var body: some View {
        if let cours = eleve?.cours, let jour = Logique.jourAffiche(cours, maintenant) {
            liste(cours.filter { Calendar.current.isDate($0.dateDebut, inSameDayAs: jour) }.sorted { $0.dateDebut < $1.dateDebut }, jour)
        } else {
            Vide(texte: eleve?.cours == nil ? "Ouvre l'application" : "Aucun cours à venir")
        }
    }

    private func liste(_ duJour: [Cours], _ jour: Date) -> some View {
        let place = taille == .grande ? (options.grand ? 10 : 12) : (options.grand ? 4 : 5)
        // Les cours finis cèdent la place quand tout ne tient pas.
        let depart = min(duJour.firstIndex { $0.dateFin > maintenant } ?? 0, max(0, duJour.count - place))
        let montres = Array(duJour.dropFirst(depart).prefix(place))
        let tenus = duJour.filter { !$0.estAnnule }
        let fin = tenus.map(\.dateFin).max().map { " · fin \(Dates.heure.string(from: $0))" } ?? ""
        let aere = taille == .grande && montres.count <= 6
        // Sur un grand widget, les devoirs de demain prennent la place que les cours laissent.
        let demain = taille == .grande ? Logique.devoirsPourLendemain(eleve?.devoirs ?? [], du: maintenant) : []
        // En points : un grand widget en laisse environ 300 sous l'en-tête, un devoir en prend 22.
        let libres = max(0, (270 - montres.count * (aere ? 34 : 24)) / 22)
        return VStack(alignment: .leading, spacing: 2) {
            Entete(texte: Dates.nom(jour, depuis: maintenant), detail: "\(tenus.count) cours\(fin)", options: options)
            ForEach(Array(montres.enumerated()), id: \.offset) { rang, c in
                if rang > 0 && Logique.pauseDeMidi(montres[rang - 1].dateFin, c.dateDebut) { Divider() }
                LigneCours(cours: c, options: options, enCours: !c.estAnnule && c.dateDebut <= maintenant && maintenant < c.dateFin,
                           passe: c.dateFin <= maintenant, aere: aere)
            }
            Spacer(minLength: 0)
            if let eleve, !demain.isEmpty, libres > 0 {
                Divider()
                Text("Pour demain").font(.caption.weight(.bold)).foregroundStyle(options.tete).padding(.top, 2)
                ForEach(Array(demain.prefix(min(libres, 4)).enumerated()), id: \.offset) { _, devoir in
                    LigneDevoir(devoir: devoir, eleve: eleve, options: options)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Le rond à cocher (un parent n'en a pas), la matière et « Contrôle ».
struct LigneDevoir: View {
    let devoir: Devoir
    let eleve: Eleve
    let options: Options
    var jour = ""

    var body: some View {
        HStack(spacing: 6) {
            if eleve.cochable ?? false {
                Button(intent: CocherDevoir(eleve: eleve.id, devoir: devoir.id, jour: devoir.jour)) {
                    Image(systemName: "circle").font(.subheadline).foregroundStyle(options.tete)
                }
                .buttonStyle(.plain)
            } else {
                Circle().fill(options.tete).frame(width: 5, height: 5)
            }
            Matiere(titre: devoir.matiere, court: devoir.nomCourt).font(.caption.weight(.semibold))
            if devoir.interro ?? false {
                Text("Contrôle").font(.caption2.weight(.bold)).foregroundStyle(options.tete).lineLimit(1).fixedSize()
                    .padding(.horizontal, 4).background(options.tete.opacity(0.16), in: Capsule())
            }
            Spacer(minLength: 0)
            if !jour.isEmpty { Text(jour).font(.caption2).foregroundStyle(.secondary).lineLimit(1) }
        }
    }
}

struct VueDevoirs: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options
    let taille: Taille

    private struct Ligne: Identifiable {
        let id: Int
        /// Le titre du groupe, sur sa première ligne.
        let titre: String?
        let echeance: Logique.Echeance
        let devoir: Devoir
    }

    /// Autant de lignes que la place en permet, les titres de groupe comptés.
    private func lignes(_ devoirs: [Devoir]) -> [Ligne] {
        var reste = taille == .grande ? (options.grand ? 11 : 14) : (options.grand ? 4 : 5)
        var precedente: Logique.Echeance?
        var liste: [Ligne] = []
        for devoir in devoirs {
            let echeance = Logique.echeance(devoir.date, maintenant)
            let nouveau = echeance != precedente
            reste -= nouveau ? 2 : 1
            if reste < 0 { break }
            liste.append(Ligne(id: liste.count, titre: nouveau ? echeance.rawValue : nil, echeance: echeance, devoir: devoir))
            precedente = echeance
        }
        return liste
    }

    /// Le jour n'est précisé que là où le titre du groupe ne le dit pas, et s'il y a la place.
    private func jour(_ ligne: Ligne) -> String {
        if taille == .petite || ligne.echeance == .demain || ligne.echeance == .aujourdhui { return "" }
        return Dates.nom(ligne.devoir.date, depuis: maintenant)
    }

    var body: some View {
        let aFaire = Logique.aFaire(eleve?.devoirs ?? [], maintenant)
        if let eleve, !aFaire.isEmpty {
            VStack(alignment: .leading, spacing: 2) {
                Entete(texte: "À faire", detail: "\(aFaire.count)", options: options)
                ForEach(lignes(aFaire)) { ligne in
                    if let titre = ligne.titre {
                        Text(titre).font(.caption2.weight(.bold)).foregroundStyle(.secondary).padding(.top, 2)
                    }
                    LigneDevoir(devoir: ligne.devoir, eleve: eleve, options: options, jour: jour(ligne))
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Vide(texte: eleve?.devoirs == nil ? "Ouvre l'application" : "Rien à faire")
        }
    }
}

/// Une note : matière, valeur (ou « • • • ») et date.
struct LigneNote: View {
    let note: Note
    let couleur: Color
    let maintenant: Date
    let valeur: Bool
    var serree = false

    private var texte: String { valeur && !note.texte.isEmpty ? note.texte : "• • •" }
    private var date: String { note.date.map { Dates.ilYA($0, depuis: maintenant) } ?? "" }

    var body: some View {
        HStack(spacing: 6) {
            Point(couleur: couleur)
            if serree {
                VStack(alignment: .leading, spacing: 0) {
                    Text(note.nomCourt).font(.caption.weight(.semibold))
                    if !date.isEmpty { Text(date).font(.caption2).foregroundStyle(.secondary) }
                }
                .lineLimit(1)
                Spacer(minLength: 2)
            } else {
                Text(note.nomCourt).font(.caption.weight(.semibold)).lineLimit(1)
                Spacer(minLength: 2)
                Text(date).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
            Text(texte).font(.callout.weight(.bold).monospacedDigit()).lineLimit(1).fixedSize()
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}

private func couleurDe(_ matiere: String, _ eleve: Eleve) -> String? {
    eleve.cours?.first { $0.titre == matiere }?.couleur
}

struct VueNotes: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options
    let taille: Taille

    var body: some View {
        let notes = Logique.notesRecentes(eleve?.notes ?? [])
        if let eleve, !notes.isEmpty {
            let serree = taille == .petite
            let place = serree ? (options.grand ? 2 : 3) : (options.grand ? 4 : 5)
            VStack(alignment: .leading, spacing: serree ? 6 : 4) {
                Entete(texte: "Notes", options: options)
                ForEach(Array(notes.prefix(place).enumerated()), id: \.offset) { _, note in
                    LigneNote(note: note, couleur: options.teinte(couleurDe(note.matiere, eleve)), maintenant: maintenant,
                              valeur: options.valeur, serree: serree)
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Vide(texte: eleve?.notes == nil ? "Ouvre l'application" : "Aucune note")
        }
    }
}

/// « Ma journée » : le prochain cours, les devoirs de demain, la dernière note et les messages.
struct VueMaJournee: View {
    let eleve: Eleve?
    let maintenant: Date
    let options: Options

    var body: some View {
        if let eleve {
            VStack(alignment: .leading, spacing: 8) {
                Link(destination: page("EDT")) { bandeau(eleve).foregroundStyle(Color.primary) }
                Link(destination: page("CAHIER_DE_TEXTES")) { Entete(texte: "Pour demain", options: options) }
                devoirs(eleve)
                Spacer(minLength: 0)
                Divider()
                bas(eleve)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Vide(texte: "Ouvre l'application")
        }
    }

    @ViewBuilder private func bandeau(_ eleve: Eleve) -> some View {
        if let cours = coursAVenir(eleve, maintenant).first {
            HStack(spacing: 8) {
                Point(couleur: options.teinte(cours.couleur), taille: 10)
                VStack(alignment: .leading, spacing: 1) {
                    Text(quand(cours, maintenant)).font(.caption.weight(.bold)).foregroundStyle(options.tete)
                    Matiere(titre: cours.titre, court: cours.nomCourt).font(.title3.weight(.bold))
                    Text([horaire(cours), options.lieu(cours)].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(8)
            .background(Color.primary.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
        } else {
            Text(eleve.cours == nil ? "Ouvre l'application" : "Aucun cours à venir").font(.footnote).foregroundStyle(.secondary)
        }
    }

    @ViewBuilder private func devoirs(_ eleve: Eleve) -> some View {
        let demain = Logique.devoirsPourLendemain(eleve.devoirs ?? [], du: maintenant)
        if demain.isEmpty {
            Text(eleve.devoirs == nil ? "Ouvre l'application" : "Rien à faire").font(.caption).foregroundStyle(.secondary)
        } else {
            ForEach(Array(demain.prefix(options.grand ? 2 : 3).enumerated()), id: \.offset) { _, devoir in
                LigneDevoir(devoir: devoir, eleve: eleve, options: options)
            }
        }
    }

    private func nonLus(_ n: Int) -> String {
        if n == 0 { return "Aucun message non lu" }
        return n == 1 ? "1 message non lu" : "\(n) messages non lus"
    }

    private func bas(_ eleve: Eleve) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if let note = Logique.notesRecentes(eleve.notes ?? []).first {
                Link(destination: page("NOTES")) {
                    LigneNote(note: note, couleur: options.teinte(couleurDe(note.matiere, eleve)), maintenant: maintenant, valeur: options.valeur)
                        .foregroundStyle(Color.primary)
                }
            }
            if let messages = eleve.messages {
                Link(destination: page("MESSAGERIE")) {
                    Label(nonLus(messages), systemImage: messages == 0 ? "envelope.open" : "envelope.badge")
                        .font(.caption).foregroundStyle(Color.primary).lineLimit(1)
                }
            }
        }
    }
}

/// Écran verrouillé : le nombre de devoirs qui restent.
struct VueReste: View {
    let eleve: Eleve?
    let maintenant: Date

    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                if let devoirs = eleve?.devoirs {
                    Text("\(Logique.aFaire(devoirs, maintenant).count)").font(.title2.weight(.bold))
                } else {
                    Text("—").font(.title2.weight(.bold))
                }
                Image(systemName: "book.fill").font(.caption2)
            }
        }
    }
}

/// L'écran verrouillé et la Dynamic Island étendue. `perime` : l'heure de fin est passée.
struct VueSuivi: View {
    let etat: SuiviAttributes.ContentState
    let perime: Bool

    var body: some View {
        let montre = etat.montre(perime: perime)
        let fini = perime && etat.suite == nil
        let couleur = Color(hex: montre.couleur ?? "") ?? Color(hex: "#A3133C")!
        let pause = !perime && (etat.pause ?? false)
        let detail = [pause ? "Pause" : "", montre.prof ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Point(couleur: couleur, taille: 10)
                VStack(alignment: .leading, spacing: 1) {
                    Matiere(titre: montre.titre, court: montre.nomCourt).font(.headline)
                    if !detail.isEmpty { Text(detail).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
                }
                Spacer(minLength: 0)
                if !montre.salle.isEmpty {
                    Text(montre.salle).font(.title2.weight(.bold)).lineLimit(1).minimumScaleFactor(0.6)
                        .padding(.horizontal, 10).padding(.vertical, 2)
                        .background(couleur.opacity(0.2), in: RoundedRectangle(cornerRadius: 10))
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            if !fini {
                ProgressView(timerInterval: min(montre.debut, montre.fin)...montre.fin, countsDown: false,
                             label: { EmptyView() }, currentValueLabel: { EmptyView() })
                    .tint(couleur)
            }
            HStack(spacing: 6) {
                if fini {
                    Text("Cours terminé")
                } else if perime {
                    Text("\(Dates.heure.string(from: montre.debut)) – \(Dates.heure.string(from: montre.fin))")
                } else {
                    Text(etat.enCours ? "Fin dans" : "Début dans")
                    Text(timerInterval: min(montre.debut, montre.fin)...montre.fin, countsDown: true)
                        .font(.headline.monospacedDigit()).foregroundStyle(.primary).frame(maxWidth: 90, alignment: .leading)
                }
                Spacer(minLength: 4)
                if perime {
                    Button(intent: ActualiserSuivi()) { Image(systemName: "arrow.clockwise") }.tint(couleur)
                } else {
                    Text("\(etat.enCours ? "jusqu'à" : "à") \(Dates.heure.string(from: montre.fin))")
                }
            }
            .font(.footnote).foregroundStyle(.secondary).lineLimit(1)
            // Avant le cours, la « suite » est le cours lui-même.
            if !perime && etat.enCours, let apres = etat.suite {
                Text("Puis " + [apres.nomCourt, apres.salle, Dates.heure.string(from: apres.debut)].filter { !$0.isEmpty }.joined(separator: " · "))
                    .font(.footnote.weight(.semibold)).lineLimit(1)
            }
        }
        .padding(14)
    }
}
