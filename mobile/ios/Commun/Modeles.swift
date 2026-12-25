import Foundation

/* La copie envoyée par la page (mobile/web/donnees.js), lue par l'application et les widgets. */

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

    /// « Aujourd'hui », « Demain » ou « Mar. 3 ».
    static func nom(_ date: Date, depuis maintenant: Date = Date()) -> String {
        let calendrier = Calendar.current
        if calendrier.isDate(date, inSameDayAs: maintenant) { return "Aujourd'hui" }
        if let demain = calendrier.date(byAdding: .day, value: 1, to: maintenant), calendrier.isDate(date, inSameDayAs: demain) { return "Demain" }
        let texte = court.string(from: date)
        return texte.prefix(1).uppercased() + texte.dropFirst()
    }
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

    var date: Date { Dates.jour.date(from: jour) ?? .distantPast }
}

struct Note: Codable, Hashable, Identifiable {
    var id: String
    var matiere: String
    var valeur: String
    var sur: String?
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

    init(id: String, prenom: String, cours: [Cours]? = nil, devoirs: [Devoir]? = nil, notes: [Note]? = nil) {
        self.id = id
        self.prenom = prenom
        self.cours = cours
        self.devoirs = devoirs
        self.notes = notes
    }

    private enum Cles: String, CodingKey { case id, prenom, cours, devoirs, notes }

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
    }
}

struct Agenda: Codable {
    var maj: Double
    var eleves: [Eleve]
    static let vide = Agenda(maj: 0, eleves: [])

    /// La copie neuve, complétée par l'ancienne pour ce qui n'a pas pu être lu cette fois.
    func complete(avec ancien: Agenda) -> Agenda {
        var fusion = self
        for i in fusion.eleves.indices {
            guard let avant = ancien.eleves.first(where: { $0.id == fusion.eleves[i].id }) else { continue }
            fusion.eleves[i].cours = fusion.eleves[i].cours ?? avant.cours
            fusion.eleves[i].devoirs = fusion.eleves[i].devoirs ?? avant.devoirs
            fusion.eleves[i].notes = fusion.eleves[i].notes ?? avant.notes
        }
        return fusion
    }
}

/// Les réglages de la page « Application » (mobile/web/reglages.js).
struct Reglages: Codable {
    var connecte = true
    var fond = true
    var suivi = true
    var notifications = true
    var avant = 0
    var devoirs = 18
    var changements = true
    var notes = true
    var valeur = false

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func lire<T: Decodable>(_ cle: CodingKeys, _ defaut: T) -> T { (try? c.decode(T.self, forKey: cle)) ?? defaut }
        connecte = lire(.connecte, true)
        fond = lire(.fond, true)
        suivi = lire(.suivi, true)
        notifications = lire(.notifications, true)
        avant = lire(.avant, 0)
        devoirs = lire(.devoirs, 18)
        changements = lire(.changements, true)
        notes = lire(.notes, true)
        valeur = lire(.valeur, false)
    }
}
