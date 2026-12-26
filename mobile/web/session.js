/**
 * @fileOverview « Rester connecté » : la mémoire de session du site disparaît quand le téléphone ferme
 * l'application. L'application en garde une copie chiffrée et la remet au démarrage.
 *
 * Le site n'y met pas le mot de passe (il le remplace par `???`) ; tout champ de ce nom est quand même retiré.
 *
 * Quand la session expire, l'application se reconnecte avec le jeton du site. Le serveur finit par refuser ce jeton :
 * elle remplit alors le formulaire avec l'identifiant et le mot de passe saisis à la dernière connexion, qu'elle
 * garde à part, chiffrés par le téléphone. Ils sont effacés à la déconnexion, quand « Rester connecté » est coupé,
 * et dès que le serveur les refuse.
 */

(() => {
  // Le jeton, les comptes et l'établissement : rien d'autre n'est copié.
  const CLES = ["credentials", "accounts", "etablissement"];
  const SECRET = /mot.?de.?passe|password|^pass$|^pwd$/i;

  const sansSecret = (texte) => {
    try { return JSON.stringify(JSON.parse(texte, (cle, valeur) => (SECRET.test(cle) ? undefined : valeur))); }
    catch { return null; }
  };

  const garder = () => CD.extensionActive && CD.actif("appli-connexion") && CD.reglage("appli-connexion", "garder");

  // Avant le démarrage du site : il lit cette mémoire une fois.
  const { config } = CD.appli;
  const { session } = config;
  if (session && !sessionStorage.getItem("accounts")) {
    for (const cle of CLES) if (typeof session[cle] === "string") sessionStorage.setItem(cle, session[cle]);
  }

  let envoyee = session ? JSON.stringify(session) : "";
  let ouverte = Boolean(sessionStorage.getItem("accounts"));
  let attente = 0;
  function copier() {
    clearTimeout(attente);
    // La déconnexion : l'application efface aussi ce qu'elle a gardé pour les widgets.
    const avant = ouverte;
    ouverte = Boolean(sessionStorage.getItem("accounts"));
    if (avant && !ouverte) CD.appli.envoyer("deconnexion");
    const copie = {};
    if (garder() && sessionStorage.getItem("accounts")) {
      for (const cle of CLES) {
        const valeur = sessionStorage.getItem(cle);
        const propre = valeur && sansSecret(valeur);
        if (propre) copie[cle] = propre;
      }
    }
    const texte = Object.keys(copie).length ? JSON.stringify(copie) : "";
    if (texte === envoyee) return;
    envoyee = texte;
    CD.appli.envoyer("session", { valeur: texte ? copie : null });
  }

  const planifier = () => { clearTimeout(attente); attente = setTimeout(copier, 400); };
  for (const methode of ["setItem", "removeItem", "clear"]) {
    const origine = Storage.prototype[methode];
    Storage.prototype[methode] = function (...args) {
      const resultat = origine.apply(this, args);
      if (this === sessionStorage) planifier();
      return resultat;
    };
  }
  addEventListener("pagehide", copier);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") copier(); });
  CD.appli.copierSession = copier;

  /* ── Identifiant et mot de passe, pour se reconnecter quand le jeton ne suffit plus ── */

  let acces = config.acces ?? null;
  let tentative = 0;

  function retenir(neufs) {
    if (JSON.stringify(neufs) === JSON.stringify(acces)) return;
    acces = neufs;
    CD.appli.envoyer("acces", { valeur: neufs });
  }

  /** Ce que le site envoie à la connexion. Rien pour une reconnexion par jeton, où le mot de passe vaut `???`. */
  function lireAcces(corps) {
    if (typeof corps !== "string" || !corps.startsWith("data=")) return null;
    try {
      const { identifiant, motdepasse } = JSON.parse(corps.slice(5));
      if (!identifiant || !motdepasse || motdepasse === "???") return null;
      // Le site protège ces trois signes avant l'envoi.
      const clair = (texte) => texte.replaceAll("%26", "&").replaceAll("%2B", "+").replaceAll("%25", "%");
      return { identifiant: clair(identifiant), motdepasse: clair(motdepasse) };
    } catch { return null; }
  }

  const { open, send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (methode, adresse, ...reste) {
    this.cdConnexion = methode === "POST" && /\/login\.awp/.test(String(adresse));
    return open.call(this, methode, adresse, ...reste);
  };
  XMLHttpRequest.prototype.send = function (corps) {
    const saisi = this.cdConnexion ? lireAcces(corps) : null;
    if (saisi) {
      // Une connexion part déjà : le formulaire n'est pas validé une seconde fois.
      tentative = Date.now();
      this.addEventListener("load", () => {
        let code = 0;
        try { code = Number(JSON.parse(this.responseText).code); } catch { return; }
        // 505 : identifiant ou mot de passe refusé. Les oublier évite de bloquer le compte à force d'essais.
        if (code === 505) retenir(null);
        else if (code === 200 && garder()) retenir(saisi);
      });
    }
    return send.call(this, corps);
  };

  // « Me déconnecter », touché par la personne : plus de reconnexion. Une session perdue autrement les garde.
  document.addEventListener("click", (e) => {
    const commande = e.target.closest?.("button, a");
    if (commande && /d[ée]conne(ct|x)/i.test(commande.textContent)) retenir(null);
  }, true);

  /** Remplit le formulaire affiché et le valide, une fois par minute au plus. */
  function ressaisir(champ) {
    // Un mot de passe en cours de saisie n'est pas remplacé.
    if (!acces || !champ || champ.value || !garder() || Date.now() - tentative < 60_000) return false;
    tentative = Date.now();
    const formulaire = champ.form ?? champ.closest("ed-modal-reconnexion");
    const identifiant = formulaire?.querySelector("input#username, input[name=username]");
    for (const [zone, valeur] of [[identifiant, acces.identifiant], [champ, acces.motdepasse]]) {
      if (!zone) continue;
      zone.value = valeur;
      zone.dispatchEvent(new Event("input", { bubbles: true }));
    }
    setTimeout(() => (formulaire?.querySelector("[type=submit]") ?? document.querySelector("ed-modal-reconnexion [type=submit]"))?.click(), 150);
    return true;
  }

  /* ── Reconnexion quand la session expire ── */

  async function rouvrir(site) {
    const connexion = await CD.site.serviceCharge("authentification");
    await Promise.race([
      CD.site.attendre(connexion.refreshAccounts(true)),
      new Promise((_, refuser) => setTimeout(() => refuser(new Error("Reconnexion sans réponse")), 20_000)),
    ]);
    CD.site.dedans(() => site.httpAccessFailedService.retryFailedRequests());
  }

  /** La demande de mot de passe du site, remplie à la place de la personne quand l'application le peut. */
  function demanderPuisRemplir(demander) {
    demander();
    if (!acces || !garder()) return;
    let essais = 0;
    const attendreChamp = setInterval(() => {
      const champ = document.querySelector("ed-modal-reconnexion input[type=password]");
      if (champ) ressaisir(champ);
      if (champ || ++essais > 40) clearInterval(attendreChamp);
    }, 250);
  }

  let reouverture = null;
  let reussie = 0;
  CD.site.quandPret(async () => {
    // La classe seulement, quand le site s'en est servi : demander le service ici le créerait avant lui.
    const Fenetres = await CD.site.guetter(() => { try { return CD.site.classe("reconnexion"); } catch { return null; } });
    try {
      if (!Fenetres) throw new Error("Disparu du site : reconnexion");
      CD.greffer(Fenetres.prototype, ({ autour }) => autour("openModalReconnexion", (site, args, demander) => {
        // Un compte ouvert depuis un autre service ne se reconnecte pas ainsi. Une session encore refusée juste
        // après une reconnexion non plus : on ne tourne pas en rond.
        if (document.querySelector("ed-modal-reconnexion")) return; // déjà demandé
        if (!garder() || site.authStore.currentUser?.isLoggedInFromOAuth) return demander();
        if (Date.now() - reussie < 30_000) return demanderPuisRemplir(demander);
        reouverture ??= rouvrir(site)
          .then(() => { reussie = Date.now(); })
          .catch(() => CD.site.dedans(() => { site.httpAccessFailedService.reset(); demanderPuisRemplir(demander); }))
          .finally(() => { reouverture = null; });
      }));
    } catch (erreur) {
      CD.mettreEnPause("Rester connecté", erreur);
    }
  });

  /* ── Page de connexion : « Se souvenir de mon identifiant » devient « Rester connecté » ── */

  CD.appli.caseConnexion = () => {
    const boite = document.getElementById("seSouvenirDeMoi");
    if (!boite) return;
    const titre = document.querySelector('label[for="seSouvenirDeMoi"]');
    if (titre && titre.textContent !== "Rester connecté") titre.textContent = "Rester connecté";
    if (boite.dataset.cdRester) return;
    boite.dataset.cdRester = "1";
    // La case montre le réglage de l'application ; le site, lui, continue d'y lire s'il retient l'identifiant.
    if (boite.checked !== Boolean(garder())) boite.click();
    boite.addEventListener("change", () => {
      if (boite.checked) CD.activer("appli-connexion", true);
      CD.regler("appli-connexion", { garder: boite.checked });
      if (!boite.checked) retenir(null);
    });
  };

  // La page de connexion affichée alors que l'application a de quoi se connecter.
  CD.appli.reconnecter = () => {
    const champ = document.querySelector("input#password");
    if (champ && !sessionStorage.getItem("accounts")) ressaisir(champ);
  };
})();
