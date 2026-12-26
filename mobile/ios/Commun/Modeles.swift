import Foundation

/* La copie envoyée par la page (src/mobile/donnees.js), lue par l'application et les widgets. */

enum Dates {
    private static func forme(_ modele: String, _ locale: String = "en_US_POSIX") -> DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: locale)
        f.dateFormat = modele
        return f
    }
    static let moment = forme("yyyy-MM-dd HH:mm")
    static let jour = forme("yyyy-MM-dd")
    static let heure = forme("HH:mm")
    private static let court = forme("EEE d", "fr_FR")
    private static let semaine = forme("EEEE", "fr_FR")
    private static let mois = forme("d MMM", "fr_FR")
    /// « jeudi 5 mars ».
    static let complet = forme("EEEE d MMMM", "fr_FR")

    /// « Aujourd'hui », « Demain » ou « Mar. 3 ».
    static func nom(_ date: Date, depuis maintenant: Date = Date()) -> String {
        let calendrier = Calendar.current
        if calendrier.isDate(date, inSameDayAs: maintenant) { return "Aujourd'hui" }
        if let demain = calendrier.date(byAdding: .day, value: 1, to: maintenant), calendrier.isDate(date, inSameDayAs: demain) { return "Demain" }
        return capitale(court.string(from: date))
    }

    static func capitale(_ texte: String) -> String { texte.prefix(1).uppercased() + texte.dropFirst() }

    /// « Jeudi 14:00 », « Aujourd'hui 14:00 » : pour un cours des sept prochains jours.
    static func jourEtHeure(_ date: Date, depuis maintenant: Date = Date()) -> String {
        let calendrier = Calendar.current
        let proche = calendrier.isDate(date, inSameDayAs: maintenant)
            || calendrier.date(byAdding: .day, value: 1, to: maintenant).map { calendrier.isDate(date, inSameDayAs: $0) } ?? false
        let jour = proche ? nom(date, depuis: maintenant) : capitale(semaine.string(from: date))
        return "\(jour) \(heure.string(from: date))"
    }

    /// « lundi ».
    static func jourDeSemaine(_ date: Date) -> String { semaine.string(from: date) }

    /// « 8 h » ou « 8 h 30 ».
    static func heureRonde(_ date: Date) -> String {
        let c = Calendar.current.dateComponents([.hour, .minute], from: date)
        let minutes = c.minute ?? 0
        return minutes == 0 ? "\(c.hour ?? 0) h" : String(format: "%d h %02d", c.hour ?? 0, minutes)
    }

    /// « Aujourd'hui », « Hier », « Il y a 3 j » ou « 2 mars ».
    static func ilYA(_ date: Date, depuis maintenant: Date = Date()) -> String {
        let calendrier = Calendar.current
        let jours = calendrier.dateComponents([.day], from: calendrier.startOfDay(for: date), to: calendrier.startOfDay(for: maintenant)).day ?? 0
        if jours == 0 { return "Aujourd'hui" }
        if jours == 1 { return "Hier" }
        return jours > 1 && jours < 7 ? "Il y a \(jours) j" : mois.string(from: date)
    }
}

/// La matière abrégée envoyée par la page ; à défaut, le titre.
func abrege(_ court: String?, _ titre: String) -> String {
    if let court, !court.isEmpty { return court }
    return titre
}

struct Cours: Codable, Hashable, Identifiable {
    var id: String
    var debut: String
    var fin: String
    var titre: String
    var salle: String?
    var prof: String?
    var annule: Bool?
    var couleur: String?
    var court: String?

    var nomCourt: String { abrege(court, titre) }
    var dateDebut: Date { Dates.moment.date(from: debut) ?? .distantPast }
    var dateFin: Date { Dates.moment.date(from: fin) ?? .distantPast }
    var estAnnule: Bool { annule ?? false }
    var lieu: String { salle ?? "" }
}

struct Devoir: Codable, Hashable, Identifiable {
    var id: String
    var jour: String
    var matiere: String
    var interro: Bool?
    var fait: Bool?
    var court: String?

    var nomCourt: String { abrege(court, matiere) }
    var date: Date { Dates.jour.date(from: jour) ?? .distantPast }
}

struct Note: Codable, Hashable, Identifiable {
    var id: String
    var matiere: String
    var valeur: String
    var sur: String?
    var court: String?
    /// La date de saisie sur EcoleDirecte.
    var saisie: String?

    var nomCourt: String { abrege(court, matiere) }
    var date: Date? { saisie.flatMap { Dates.jour.date(from: String($0.prefix(10))) } }
    /// « 14,5/20 », vide sans valeur.
    var texte: String {
        guard !valeur.isEmpty else { return "" }
        guard let sur, !sur.isEmpty else { return valeur }
        return "\(valeur)/\(sur)"
    }
}

/// Une entrée du menu du site : proposée dans les raccourcis.
struct Module: Codable, Hashable {
    var code: String
    var titre: String
}

/// Un devoir coché depuis une notification, à enregistrer sur EcoleDirecte.
struct Fait: Codable, Hashable {
    var eleve: String
    var id: String
    var jour: String
}

/// Une ligne illisible est ignorée, pas toute la liste.
private struct Tolerant<T: Decodable>: Decodable {
    let valeur: T?
    init(from decoder: Decoder) throws { valeur = try? T(from: decoder) }
}

/// Une liste absente n'a jamais été lue ; une liste vide l'a été.
struct Eleve: Codable, Hashable, Identifiable {
    var id: String
    var prenom: String
    var cours: [Cours]?
    var devoirs: [Devoir]?
    var notes: [Note]?
    /// Le compte a le droit de cocher ses devoirs (un parent ne l'a pas).
    var cochable: Bool?
    /// Messages non lus ; absent : inconnu.
    var messages: Int?

    init(id: String, prenom: String, cours: [Cours]? = nil, devoirs: [Devoir]? = nil, notes: [Note]? = nil, cochable: Bool? = nil,
         messages: Int? = nil) {
        self.id = id
        self.prenom = prenom
        self.cours = cours
        self.devoirs = devoirs
        self.notes = notes
        self.cochable = cochable
        self.messages = messages
    }

    private enum Cles: String, CodingKey { case id, prenom, cours, devoirs, notes, cochable, messages }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: Cles.self)
        id = try c.decode(String.self, forKey: .id)
        prenom = (try? c.decode(String.self, forKey: .prenom)) ?? ""
        func liste<T: Decodable>(_ cle: Cles) -> [T]? {
            (try? c.decode([Tolerant<T>].self, forKey: cle))?.compactMap(\.valeur)
        }
        cours = liste(.cours)
        devoirs = liste(.devoirs)
        notes = liste(.notes)
        cochable = try? c.decode(Bool.self, forKey: .cochable)
        messages = try? c.decode(Int.self, forKey: .messages)
    }
}

struct Agenda: Codable {
    var maj: Double
    var eleves: [Eleve]
    var modules: [Module]?
    static let vide = Agenda(maj: 0, eleves: [])

    /// La copie neuve, complétée par l'ancienne pour ce qui n'a pas pu être lu cette fois.
    func complete(avec ancien: Agenda) -> Agenda {
        var fusion = self
        fusion.modules = modules ?? ancien.modules
        for i in fusion.eleves.indices {
            guard let avant = ancien.eleves.first(where: { $0.id == fusion.eleves[i].id }) else { continue }
            fusion.eleves[i].cours = fusion.eleves[i].cours ?? avant.cours
            fusion.eleves[i].devoirs = fusion.eleves[i].devoirs ?? avant.devoirs
            fusion.eleves[i].notes = fusion.eleves[i].notes ?? avant.notes
            fusion.eleves[i].messages = fusion.eleves[i].messages ?? avant.messages
        }
        return fusion
    }

    /// Marque faits les devoirs cochés que le site n'a pas encore enregistrés.
    mutating func cocher(_ faits: [Fait]) {
        for i in eleves.indices {
            let ids = Set(faits.filter { $0.eleve == eleves[i].id }.map(\.id))
            eleves[i].devoirs = eleves[i].devoirs?.map { devoir in
                var copie = devoir
                if ids.contains(devoir.id) { copie.fait = true }
                return copie
            }
        }
    }
}

/// Les réglages des widgets ; la configuration d'un widget posé passe devant.
struct ReglagesWidgets: Codable, Hashable {
    var apparence = "auto"
    /// « matiere » : la couleur de chaque matière ; sinon « #rrggbb ».
    var accent = "matiere"
    /// Opacité du fond, en %.
    var fond = 100
    var salle = true
    var prof = true
    var texte = "normal"
    var valeur = false

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func lire<T: Decodable>(_ cle: CodingKeys, _ defaut: T) -> T { (try? c.decode(T.self, forKey: cle)) ?? defaut }
        apparence = lire(.apparence, "auto")
        accent = lire(.accent, "matiere")
        fond = lire(.fond, 100)
        salle = lire(.salle, true)
        prof = lire(.prof, true)
        texte = lire(.texte, "normal")
        valeur = lire(.valeur, false)
    }
}

/// Les réglages de la page « Application » (mobile/web/reglages.js).
struct Reglages: Codable {
    var connecte = true
    var fond = true
    var agenda = false
    var suivi = true
    var suiviAvant = 30
    var suiviProf = true
    var notifications = true
    var avant = 0
    var reveil = 0
    var matin = 7
    var devoirs = 18
    var controles = 2
    var changements = true
    var salle = true
    var notes = true
    var valeur = false
    var messages = true
    var nuit = true
    var weekend = false
    var widgets = ReglagesWidgets()

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func lire<T: Decodable>(_ cle: CodingKeys, _ defaut: T) -> T { (try? c.decode(T.self, forKey: cle)) ?? defaut }
        connecte = lire(.connecte, true)
        fond = lire(.fond, true)
        agenda = lire(.agenda, false)
        suivi = lire(.suivi, true)
        suiviAvant = lire(.suiviAvant, 30)
        suiviProf = lire(.suiviProf, true)
        notifications = lire(.notifications, true)
        avant = lire(.avant, 0)
        reveil = lire(.reveil, 0)
        matin = lire(.matin, 7)
        devoirs = lire(.devoirs, 18)
        controles = lire(.controles, 2)
        changements = lire(.changements, true)
        salle = lire(.salle, true)
        notes = lire(.notes, true)
        valeur = lire(.valeur, false)
        messages = lire(.messages, true)
        nuit = lire(.nuit, true)
        weekend = lire(.weekend, false)
        widgets = lire(.widgets, ReglagesWidgets())
    }
}
