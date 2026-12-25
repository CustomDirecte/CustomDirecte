import Foundation

/// Données fictives autour d'un moment donné : aperçus des widgets, essais et captures.
enum Exemple {
    private static let matieres = [
        ("Mathématiques", "A03", "M. MARTIN", "#257de0"), ("Anglais LV1", "L02", "Mrs SMITH", "#9c36b5"),
        ("Histoire-géographie", "C21", "Mme BERNARD", "#c08000"), ("Physique-chimie", "Labo 1", "M. PETIT", "#0ca678"),
        ("Français", "B12", "Mme DUPONT", "#d6336c"), ("EPS", "Gymnase", "M. LEROY", "#5c940d"),
    ]

    private static func cours(_ rang: Int, _ debut: Date, minutes: Double = 55) -> Cours {
        let (titre, salle, prof, couleur) = matieres[rang % matieres.count]
        return Cours(id: "exemple\(rang)", debut: Dates.moment.string(from: debut), fin: Dates.moment.string(from: debut.addingTimeInterval(minutes * 60)),
                     titre: titre, salle: salle, prof: prof, annule: false, couleur: couleur)
    }

    /// Un cours en cours depuis vingt minutes, d'autres ensuite, la journée de demain, des devoirs et des notes.
    static func eleve(_ maintenant: Date = Date()) -> Eleve {
        let calendrier = Calendar.current
        let jour = { (n: Int) in calendrier.date(byAdding: .day, value: n, to: calendrier.startOfDay(for: maintenant))! }
        var liste = [-20.0, 40, 100, 160].enumerated().map { cours($0.offset, maintenant.addingTimeInterval($0.element * 60)) }
        liste += (0..<4).map { cours(10 + $0, jour(1).addingTimeInterval(Double(8 + $0) * 3600)) }
        let devoirs = [(1, 1, "Mathématiques", true), (2, 1, "Anglais LV1", false), (3, 3, "Histoire-géographie", false), (4, 4, "Français", false)]
            .map { Devoir(id: "\($0.0)", jour: Dates.jour.string(from: jour($0.1)), matiere: $0.2, interro: $0.3, fait: false) }
        return Eleve(id: "42", prenom: "Camille", cours: liste, devoirs: devoirs, notes: [Note(id: "1", matiere: "Français", valeur: "13", sur: "20")])
    }
}
