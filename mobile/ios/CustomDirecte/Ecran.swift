import QuickLook
import UIKit
import WebKit

/// EcoleDirecte dans une vue web, avec CustomDirecte injecté.
final class Ecran: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, QLPreviewControllerDataSource {
    static let partage = Ecran()

    private let web = Vue.creer()
    private lazy var pont = Pont(web: web, arrierePlan: false)
    private let bandeau = UIView()
    private var suiviAdresse: NSKeyValueObservation?
    /// Page demandée par une notification ou un widget, en attendant que le site soit chargé.
    private var voulue: String?
    private var chargee = false
    private var sombre: Bool?
    private var apercu: URL?
    private var telechargements: [ObjectIdentifier: URL] = [:]

    override var preferredStatusBarStyle: UIStatusBarStyle {
        sombre.map { $0 ? .lightContent : .darkContent } ?? .default
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false

        // La barre d'état, l'encoche, la barre de gestes et le clavier restent autour de la page.
        for v in [web, bandeau] {
            v.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(v)
        }
        let zone = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            bandeau.topAnchor.constraint(equalTo: view.topAnchor),
            bandeau.bottomAnchor.constraint(equalTo: zone.topAnchor),
            bandeau.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bandeau.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.topAnchor.constraint(equalTo: zone.topAnchor),
            web.leadingAnchor.constraint(equalTo: zone.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: zone.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor),
        ])

        pont.ecran = self
        pont.injecter()
        suiviAdresse = web.observe(\.url) { vue, _ in
            guard let url = vue.url, Fichiers.duSite(url), url.path.range(of: "^/[EPFA1]/", options: .regularExpression) != nil else { return }
            UserDefaults.standard.set(url.absoluteString, forKey: "adresse")
        }
        for (nom, ouvert) in [(UIResponder.keyboardWillShowNotification, true), (UIResponder.keyboardWillHideNotification, false)] {
            NotificationCenter.default.addObserver(forName: nom, object: nil, queue: .main) { [weak self] _ in
                self?.web.evaluateJavaScript("document.documentElement.toggleAttribute('data-cd-clavier', \(ouvert))")
            }
        }
        charger()
    }

    private func charger() {
        let depart = Coffre.lire() != nil ? UserDefaults.standard.string(forKey: "adresse") : nil
        web.load(URLRequest(url: URL(string: depart ?? Vue.site + "/")!))
    }

    func aller(_ page: String) {
        guard page.range(of: "^[A-Z_]+$", options: .regularExpression) != nil else { return }
        voulue = page
        allerVoulue()
    }

    /// Les devoirs cochés en attente, donnés à la page déjà chargée.
    func envoyerFaits() {
        let faits = Stockage.faits()
        guard chargee, !faits.isEmpty, let data = try? JSONEncoder().encode(faits), let liste = String(data: data, encoding: .utf8) else { return }
        pont.injecter()
        web.evaluateJavaScript("window.CDAppli && window.CDAppli.faits && window.CDAppli.faits(\(liste))")
    }

    private func allerVoulue() {
        guard chargee, let page = voulue else { return }
        voulue = nil
        web.evaluateJavaScript("window.CDAppli && window.CDAppli.aller && window.CDAppli.aller('\(page)')")
    }

    private var sommet: UIViewController {
        var haut: UIViewController = self
        while let suivant = haut.presentedViewController { haut = suivant }
        return haut
    }

    /* ── Ce que la page demande ── */

    func peindre(haut: UIColor, bas: UIColor, sombre: Bool) {
        bandeau.backgroundColor = haut
        view.backgroundColor = bas
        web.backgroundColor = bas
        self.sombre = sombre
        setNeedsStatusBarAppearanceUpdate()
    }

    /// Dans le dossier temporaire, puis montré avec le bouton de partage d'iOS (« Enregistrer dans Fichiers »).
    func montrer(_ fichier: URL) {
        apercu = fichier
        let vue = QLPreviewController()
        vue.dataSource = self
        sommet.present(vue, animated: true)
    }

    func numberOfPreviewItems(in controller: QLPreviewController) -> Int { apercu == nil ? 0 : 1 }
    func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { apercu! as NSURL }

    func telecharger(_ url: URL, champs: [String: String]) {
        Task {
            let cookies = await web.configuration.websiteDataStore.httpCookieStore.allCookies()
            let agent = (try? await web.evaluateJavaScript("navigator.userAgent")) as? String
            if let fichier = await Fichiers.telecharger(url, champs: champs, cookies: cookies, agent: agent) { montrer(fichier) }
            else { dire("Téléchargement impossible") }
        }
    }

    func imprimer() {
        let impression = UIPrintInteractionController.shared
        impression.printFormatter = web.viewPrintFormatter()
        impression.present(animated: true)
    }

    /// L'autorisation de notifier est demandée quand il y a de quoi notifier : après la connexion.
    func donneesRecues() {
        let r = Stockage.reglages()
        guard r.notifications else { return }
        Task {
            if await Alertes.demander() { await Alertes.programmer() }
        }
    }

    private func dire(_ texte: String) {
        let alerte = UIAlertController(title: nil, message: texte, preferredStyle: .alert)
        alerte.addAction(UIAlertAction(title: "OK", style: .default))
        sommet.present(alerte, animated: true)
    }

    /* ── Navigation ── */

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if action.shouldPerformDownload { return .download }
        let principal = action.targetFrame?.isMainFrame ?? true
        if !principal || Fichiers.duSite(url) || ["blob", "data", "about"].contains(url.scheme ?? "") { return .allow }
        // Tout le reste (liens d'un cours, ENT, manuels…) s'ouvre dans Safari.
        await UIApplication.shared.open(url)
        return .cancel
    }

    func webView(_ webView: WKWebView, decidePolicyFor reponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        let disposition = (reponse.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        return disposition.hasPrefix("attachment") || !reponse.canShowMIMEType ? .download : .allow
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let fichier = Fichiers.destination(suggestedFilename)
        telechargements[ObjectIdentifier(download)] = fichier
        return fichier
    }

    func downloadDidFinish(_ download: WKDownload) {
        if let fichier = telechargements.removeValue(forKey: ObjectIdentifier(download)) { montrer(fichier) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        chargee = true
        allerVoulue()
        envoyerFaits()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { charger() }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if Fichiers.duSite(url) { webView.load(action.request) }
            else if ["http", "https", "mailto", "tel"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
        }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
        await withCheckedContinuation { (suite: CheckedContinuation<Void, Never>) in
            let alerte = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alerte.addAction(UIAlertAction(title: "OK", style: .default) { _ in suite.resume() })
            sommet.present(alerte, animated: true)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { (suite: CheckedContinuation<Bool, Never>) in
            let alerte = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alerte.addAction(UIAlertAction(title: "Annuler", style: .cancel) { _ in suite.resume(returning: false) })
            alerte.addAction(UIAlertAction(title: "OK", style: .default) { _ in suite.resume(returning: true) })
            sommet.present(alerte, animated: true)
        }
    }
}
