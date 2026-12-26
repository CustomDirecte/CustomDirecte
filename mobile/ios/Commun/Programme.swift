import Foundation

/* Quelles notifications, et quand : sans UserNotifications, pour être testé seul (Alertes.swift les pose). */

/// Une sorte par fil de notifications.
enum Sorte: String { case cours, devoirs, notes, messages, resume }

struct Alerte: Equatable {
    var id: String
    /// `nil` : tout de suite.
    var quand: Date?
    var sorte: Sorte
    var titre: String
    var sousTitre = ""
    var texte = ""
    var page: String
    var pertinence: Double
    /// Peut passer outre un mode « Concentration », si iOS l'accorde.
    var urgente = false
    /// Les devoirs qu'on peut cocher depuis la notification.
    var eleve = ""
    var aCocher: [Devoir] = []
}

enum Programme {
    /// Nombre de jours programmés d'avance.
    private static let horizon = 14
    private static var calendrier: Calendar { .current }

    /* ── Nuit et week-end ── */

    static func estNuit(_ date: Date) -> Bool {
        let heure = calendrier.component(.hour, from: date)
        return heure >= 21 || heure < 7
    }

    /// Une alerte programmée la nuit attend 7 h.
    static func apresLaNuit(_ date: Date) -> Date {
        guard estNuit(date) else { return date }
        let soir = calendrier.component(.hour, from: date) >= 21
        let jour = calendrier.date(byAdding: .day, value: soir ? 1 : 0, to: date) ?? date
        return calendrier.date(bySettingHour: 7, minute: 0, second: 0, of: jour) ?? date
    }

    static func estWeekend(_ date: Date) -> Bool {
        let jour = calendrier.component(.weekday, from: date)
        return jour == 1 || jour == 7
    }

    /// « de maths », « d'anglais », « de SVT ».
    static func de(_ matiere: String) -> String {
        guard let premiere = matiere.first else { return "de \(matiere)" }
        let sigle = matiere.dropFirst().first?.isUppercase ?? false
        let nom = sigle ? matiere : premiere.lowercased() + matiere.dropFirst()
        let elision = nom.first.map { "aàâeéèêiîoôuh".contains($0.lowercased()) } ?? false
        return elision ? "d'\(nom)" : "de \(nom)"
    }

    private static func pluriel(_ n: Int, _ mot: String) -> String { "\(n) \(mot)\(n > 1 ? "s" : "")" }

    /* ── Programmées à l'avance ── */

    static func prevues(_ agenda: Agenda, _ r: Reglages, _ maintenant: Date) -> [Alerte] {
        guard r.notifications else { return [] }
        var alertes: [Alerte] = []
        for eleve in agenda.eleves {
            let prenom = agenda.eleves.count > 1 ? eleve.prenom : ""
            alertes += rappels(eleve, r)
            alertes += premiersCours(eleve, r)
            alertes += resumes(eleve, r, maintenant)
            alertes += soirs(eleve, r, maintenant)
            alertes += controles(eleve, r)
            // Le prénom devant, dans un compte à plusieurs élèves.
            if !prenom.isEmpty {
                for i in alertes.indices where alertes[i].eleve == eleve.id { alertes[i].titre = "\(prenom) : \(alertes[i].titre)" }
            }
        }
        let aVenir = alertes.filter { ($0.quand ?? .distantPast) > maintenant }
        return aVenir.sorted { a, b in
            let (x, y) = (a.quand ?? .distantPast, b.quand ?? .distantPast)
            return x == y ? a.id < b.id : x < y
        }
    }

    private static func coursParJour(_ cours: [Cours]) -> [(jour: Date, cours: [Cours])] {
        Dictionary(grouping: cours) { calendrier.startOfDay(for: $0.dateDebut) }
            .map { (jour: $0.key, cours: $0.value.sorted { $0.dateDebut < $1.dateDebut }) }
            .sorted { $0.jour < $1.jour }
    }

    private static func lieu(_ c: Cours) -> String {
        [c.lieu, c.prof ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    /// « Maths dans 10 min ».
    private static func rappels(_ eleve: Eleve, _ r: Reglages) -> [Alerte] {
        guard r.avant > 0 else { return [] }
        let cours = (eleve.cours ?? []).filter { !$0.estAnnule }
        let premiers = Set(coursParJour(cours).compactMap { $0.cours.first })
        // Au premier cours, l'alerte « Premier cours » au même moment suffit.
        return cours.filter { !(r.reveil == r.avant && premiers.contains($0)) }.map { c in
            Alerte(id: "rappel-\(eleve.id)-\(c.debut)-\(c.titre)", quand: c.dateDebut.addingTimeInterval(-Double(r.avant) * 60),
                   sorte: .cours, titre: "\(c.nomCourt) dans \(r.avant) min",
                   sousTitre: "\(Dates.heure.string(from: c.dateDebut)) – \(Dates.heure.string(from: c.dateFin))",
                   texte: lieu(c), page: "EDT", pertinence: 0.8, eleve: eleve.id)
        }
    }

    /// Une seule par jour, avant le premier cours. Comme un rappel de cours, elle peut tomber la nuit.
    private static func premiersCours(_ eleve: Eleve, _ r: Reglages) -> [Alerte] {
        guard r.reveil > 0 else { return [] }
        return coursParJour((eleve.cours ?? []).filter { !$0.estAnnule }).compactMap { journee -> Alerte? in
            guard let c = journee.cours.first else { return nil }
            return Alerte(id: "reveil-\(eleve.id)-\(Dates.jour.string(from: journee.jour))",
                          quand: c.dateDebut.addingTimeInterval(-Double(r.reveil) * 60), sorte: .cours,
                          titre: "\(c.nomCourt) à \(Dates.heure.string(from: c.dateDebut))",
                          texte: ["Premier cours", lieu(c)].filter { !$0.isEmpty }.joined(separator: " · "),
                          page: "EDT", pertinence: 0.8, eleve: eleve.id)
        }
    }

    /// « 6 cours, 8 h – 17 h », puis les points notables. Rien les jours sans cours.
    private static func resumes(_ eleve: Eleve, _ r: Reglages, _ maintenant: Date) -> [Alerte] {
        guard r.matin > 0 else { return [] }
        let aujourdhui = calendrier.startOfDay(for: maintenant)
        guard let limite = calendrier.date(byAdding: .day, value: horizon, to: aujourdhui) else { return [] }
        return coursParJour(eleve.cours ?? []).compactMap { journee -> Alerte? in
            let jour = journee.jour
            let tenus = journee.cours.filter { !$0.estAnnule }
            guard jour >= aujourdhui, jour < limite, !(r.weekend && estWeekend(jour)),
                  let premier = tenus.first, let fin = tenus.map(\.dateFin).max(),
                  var quand = calendrier.date(bySettingHour: r.matin, minute: 0, second: 0, of: jour) else { return nil }
            if r.nuit { quand = apresLaNuit(quand) }
            return Alerte(id: "matin-\(eleve.id)-\(Dates.jour.string(from: jour))", quand: quand, sorte: .resume,
                          titre: "\(tenus.count) cours, \(Dates.heureRonde(premier.dateDebut)) – \(Dates.heureRonde(fin))",
                          texte: points(journee.cours, premier, (eleve.devoirs ?? []).filter { calendrier.isDate($0.date, inSameDayAs: jour) }),
                          page: "EDT", pertinence: 0.4, eleve: eleve.id)
        }
    }

    /// Ce qui sort de l'ordinaire dans la journée ; à défaut, le premier cours.
    private static func points(_ cours: [Cours], _ premier: Cours, _ devoirs: [Devoir]) -> String {
        var lignes = cours.filter(\.estAnnule).map { "Annulé : \($0.nomCourt) (\(Dates.heure.string(from: $0.dateDebut)))" }
        let aRendre = devoirs.filter { !($0.fait ?? false) }
        let interros = aRendre.filter { $0.interro ?? false }
        let autres = aRendre.filter { !($0.interro ?? false) }
        if !interros.isEmpty { lignes.append("Contrôle : " + interros.map(\.nomCourt).joined(separator: ", ")) }
        if !autres.isEmpty { lignes.append("Devoirs : " + autres.map(\.nomCourt).joined(separator: ", ")) }
        if lignes.isEmpty {
            lignes.append("Premier cours : " + [premier.nomCourt, premier.lieu].filter { !$0.isEmpty }.joined(separator: " · "))
        }
        return lignes.joined(separator: "\n")
    }

    /// « Pour demain : 3 devoirs », une ligne par devoir. Sans heure : la notification refaite après « Devoir fait ».
    static func devoirs(_ liste: [Devoir], le jour: Date, eleve: Eleve) -> Alerte {
        let lendemain = calendrier.date(byAdding: .day, value: 1, to: jour) ?? jour
        func nom(_ date: Date) -> String { calendrier.isDate(date, inSameDayAs: lendemain) ? "demain" : Dates.jourDeSemaine(date) }
        let plusieursJours = Set(liste.map(\.jour)).count > 1
        let dernier = liste.map(\.date).max() ?? lendemain
        let titre = "\(plusieursJours ? "D'ici" : "Pour") \(nom(dernier)) : \(pluriel(liste.count, "devoir"))"
        let interros = liste.filter { $0.interro ?? false }.count
        let lignes = liste.map { d in
            [d.nomCourt, (d.interro ?? false) ? "contrôle" : "", plusieursJours ? Dates.jourDeSemaine(d.date) : ""]
                .filter { !$0.isEmpty }.joined(separator: " · ")
        }
        return Alerte(id: "devoirs-\(eleve.id)-\(Dates.jour.string(from: jour))", quand: nil, sorte: .devoirs, titre: titre,
                      sousTitre: interros > 0 ? pluriel(interros, "contrôle") : "", texte: lignes.joined(separator: "\n"),
                      page: "CAHIER_DE_TEXTES", pertinence: 0.6, eleve: eleve.id, aCocher: (eleve.cochable ?? false) ? liste : [])
    }

    private static func soirs(_ eleve: Eleve, _ r: Reglages, _ maintenant: Date) -> [Alerte] {
        guard r.devoirs > 0 else { return [] }
        let aujourdhui = calendrier.startOfDay(for: maintenant)
        return (0..<horizon).compactMap { n -> Alerte? in
            guard let jour = calendrier.date(byAdding: .day, value: n, to: aujourdhui),
                  let quand = calendrier.date(bySettingHour: r.devoirs, minute: 0, second: 0, of: jour) else { return nil }
            let liste = Logique.devoirsAPrevenir(eleve.devoirs ?? [], le: jour, weekend: r.weekend)
            guard !liste.isEmpty else { return nil }
            var alerte = devoirs(liste, le: jour, eleve: eleve)
            alerte.quand = r.nuit ? apresLaNuit(quand) : quand
            return alerte
        }
    }

    /// « Contrôle de maths dans 2 jours ».
    private static func controles(_ eleve: Eleve, _ r: Reglages) -> [Alerte] {
        guard r.controles > 0 else { return [] }
        let heure = r.devoirs > 0 ? r.devoirs : 18
        // Un contrôle reste annoncé même si sa révision est cochée.
        return (eleve.devoirs ?? []).filter { $0.interro ?? false }.compactMap { d -> Alerte? in
            guard var jour = calendrier.date(byAdding: .day, value: -r.controles, to: d.date) else { return nil }
            // Week-end silencieux : prévenu le vendredi.
            while r.weekend && estWeekend(jour) {
                guard let veille = calendrier.date(byAdding: .day, value: -1, to: jour) else { return nil }
                jour = veille
            }
            guard let quand = calendrier.date(bySettingHour: heure, minute: 0, second: 0, of: jour) else { return nil }
            let ecart = calendrier.dateComponents([.day], from: calendrier.startOfDay(for: jour), to: d.date).day ?? r.controles
            let delai = ecart == 0 ? "aujourd'hui" : ecart == 1 ? "demain" : "dans \(ecart) jours"
            return Alerte(id: "controle-\(eleve.id)-\(d.id)", quand: r.nuit ? apresLaNuit(quand) : quand, sorte: .devoirs,
                          titre: "Contrôle \(de(d.nomCourt)) \(delai)", texte: Dates.capitale(Dates.complet.string(from: d.date)),
                          page: "CAHIER_DE_TEXTES", pertinence: 0.7, eleve: eleve.id)
        }
    }

    /* ── Signalées à l'arrivée d'une copie ── */

    static func nouveautes(_ avant: Eleve, _ eleve: Eleve, prenom: String, _ r: Reglages, _ maintenant: Date) -> [Alerte] {
        guard r.notifications else { return [] }
        var alertes: [Alerte] = []
        for changement in Logique.changements(avant.cours, eleve.cours ?? [], maintenant) {
            let c = changement.cours
            let annule = changement.type == .annule
            guard annule ? r.changements : r.salle else { continue }
            let quand = Dates.jourEtHeure(c.dateDebut, depuis: maintenant)
            alertes.append(Alerte(
                id: "changement-\(eleve.id)-\(c.debut)-\(c.titre)", quand: nil, sorte: .cours,
                titre: annule ? "Cours annulé : \(c.nomCourt)" : "\(c.nomCourt) : salle \(c.lieu)",
                texte: annule ? quand : "\(quand), au lieu de \(changement.ancienneSalle)",
                page: "EDT", pertinence: annule ? 1 : 0.9, urgente: true, eleve: eleve.id))
        }
        if r.notes {
            // La valeur n'est écrite que si l'élève l'a demandé : l'écran verrouillé se lit par-dessus l'épaule.
            alertes += Logique.nouvellesNotes(avant.notes, eleve.notes ?? []).prefix(5).map { note in
                Alerte(id: "note-\(eleve.id)-\(note.id)", quand: nil, sorte: .notes, titre: "Nouvelle note : \(note.nomCourt)",
                       texte: r.valeur ? note.texte : "", page: "NOTES", pertinence: 0.5, eleve: eleve.id)
            }
        }
        let messages = Logique.nouveauxMessages(avant.messages, eleve.messages)
        if r.messages && messages > 0 {
            alertes.append(Alerte(id: "messages-\(eleve.id)", quand: nil, sorte: .messages,
                                  titre: messages > 1 ? "\(messages) nouveaux messages" : "1 nouveau message",
                                  page: "MESSAGERIE", pertinence: 0.5, eleve: eleve.id))
        }
        if !prenom.isEmpty {
            for i in alertes.indices { alertes[i].titre = "\(prenom) : \(alertes[i].titre)" }
        }
        return alertes
    }
}
