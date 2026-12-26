import Foundation

/// Données fictives autour d'un moment donné : aperçus des widgets, essais et captures.
enum Exemple {
    private static let matieres = [
        ("Mathématiques", "Maths", "A03", "M. MARTIN", "#257de0"), ("Anglais LV1", "Anglais", "L02", "Mrs SMITH", "#9c36b5"),
        ("Histoire-géographie", "Hist.-géo", "C21", "Mme BERNARD", "#c08000"), ("Physique-chimie", "Phys.-ch.", "Labo 1", "M. PETIT", "#0ca678"),
        ("Français", "Français", "B12", "Mme DUPONT", "#d6336c"), ("EPS", "EPS", "Gymnase", "M. LEROY", "#5c940d"),
    ]

    private static func cours(_ rang: Int, _ debut: Date, minutes: Double = 55) -> Cours {
        let (titre, court, salle, prof, couleur) = matieres[rang % matieres.count]
        return Cours(id: "exemple\(rang)", debut: Dates.moment.string(from: debut), fin: Dates.moment.string(from: debut.addingTimeInterval(minutes * 60)),
                     titre: titre, salle: salle, prof: prof, annule: false, couleur: couleur, court: court)
    }

    /// Un cours en cours depuis vingt minutes, d'autres ensuite, la journée de demain, des devoirs, des notes et des messages.
    static func eleve(_ maintenant: Date = Date()) -> Eleve {
        let calendrier = Calendar.current
        let jour = { (n: Int) in calendrier.date(byAdding: .day, value: n, to: calendrier.startOfDay(for: maintenant))! }
        var liste = [-20.0, 40, 100, 160].enumerated().map { cours($0.offset, maintenant.addingTimeInterval($0.element * 60)) }
        liste += (0..<4).map { cours(10 + $0, jour(1).addingTimeInterval(Double(8 + $0) * 3600)) }
        let devoirs = [(1, 1, "Mathématiques", "Maths", true), (2, 1, "Anglais LV1", "Anglais", false),
                       (3, 3, "Histoire-géographie", "Hist.-géo", false), (4, 9, "Français", "Français", true)]
            .map { Devoir(id: "\($0.0)", jour: Dates.jour.string(from: jour($0.1)), matiere: $0.2, interro: $0.4, fait: false, court: $0.3) }
        let notes = [("1", "Français", "Français", "13", -3), ("2", "Physique-chimie", "Phys.-ch.", "15,5", -1)]
            .map { Note(id: $0.0, matiere: $0.1, valeur: $0.3, sur: "20", court: $0.2, saisie: Dates.jour.string(from: jour($0.4))) }
        return Eleve(id: "42", prenom: "Camille", cours: liste, devoirs: devoirs, notes: notes, cochable: true, messages: 2)
    }
}
