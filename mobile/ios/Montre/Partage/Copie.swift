import Foundation

/// La copie envoyée par le téléphone (CustomDirecte/Montre.swift), partagée entre l'app et le cadran.
enum Copie {
    private static var boite: UserDefaults { UserDefaults(suiteName: "group.io.github.customdirecte") ?? .standard }

    static func ecrire(_ data: Data) { boite.set(data, forKey: "cours") }

    static func lire() -> [Cours] {
        boite.data(forKey: "cours").flatMap { try? JSONDecoder().decode([Cours].self, from: $0) } ?? []
    }
}
