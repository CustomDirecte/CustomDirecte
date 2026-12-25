import SwiftUI
import XCTest
@testable import CustomDirecte

/// Photographie les widgets et le suivi avec des données fictives, dans le dossier `CAPTURES`.
@MainActor
final class ApercusTests: XCTestCase {
    private let maintenant = Dates.moment.date(from: "2026-03-02 09:20")!

    private func photographier(_ nom: String, _ largeur: CGFloat, _ hauteur: CGFloat, sombre: Bool = false, fond: Color? = nil,
                               options: Options = Options(), _ vue: some View) throws {
        let schema: ColorScheme = options.schema ?? (sombre ? .dark : .light)
        let carte = vue
            .padding(14)
            .frame(width: largeur, height: hauteur, alignment: .topLeading)
            .background(fond ?? (options.apparence == "auto" ? (sombre ? Color(white: 0.11) : .white) : options.fond))
            .clipShape(RoundedRectangle(cornerRadius: 22))
            .padding(8)
            .background(Color(white: 0.55))
            .environment(\.colorScheme, schema)
        let rendu = ImageRenderer(content: carte)
        rendu.scale = 3
        let image = try XCTUnwrap(rendu.uiImage?.pngData())
        guard let dossier = ProcessInfo.processInfo.environment["CAPTURES"] else { return }
        try FileManager.default.createDirectory(atPath: dossier, withIntermediateDirectories: true)
        try image.write(to: URL(fileURLWithPath: dossier).appending(path: "\(nom).png"))
    }

    func testWidgets() throws {
        let eleve = Exemple.eleve(maintenant)
        for sombre in [false, true] {
            let fin = sombre ? "-sombre" : ""
            try photographier("widget-prochain-petit\(fin)", 170, 170, sombre: sombre, VueProchain(eleve: eleve, maintenant: maintenant, options: Options(), taille: .petite))
            try photographier("widget-prochain-moyen\(fin)", 364, 170, sombre: sombre, VueProchain(eleve: eleve, maintenant: maintenant, options: Options(), taille: .moyenne))
            try photographier("widget-journee\(fin)", 364, 382, sombre: sombre, VueJournee(eleve: eleve, maintenant: maintenant, options: Options(), taille: .grande))
            try photographier("widget-devoirs\(fin)", 170, 170, sombre: sombre, VueDevoirs(eleve: eleve, maintenant: maintenant, options: Options(), taille: .petite))
        }
        let couleur = Options(apparence: "couleur", couleur: "bleu", prof: true)
        try photographier("widget-journee-couleur", 364, 170, options: couleur, VueJournee(eleve: eleve, maintenant: maintenant, options: couleur, taille: .moyenne))
        try photographier("widget-verrouille", 180, 84, sombre: true, VueProchain(eleve: eleve, maintenant: maintenant, options: Options(), taille: .verrouRect))
    }

    func testSuivi() throws {
        let etat = try XCTUnwrap(Suivi.etat(Exemple.eleve(Date()).cours!, Date()))
        try photographier("suivi-ecran-verrouille", 364, 120, VueSuivi(etat: etat, perime: false))
        try photographier("suivi-cours-suivant", 364, 120, sombre: true, VueSuivi(etat: etat, perime: true))
    }
}
