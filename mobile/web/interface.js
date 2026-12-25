/**
 * @fileOverview Interface de téléphone : barre de navigation en bas, tableaux en cartes, calendrier repliable,
 * bouton retour, fichiers à enregistrer, impression et couleurs de la barre du système. La mise en page est dans appli.css.
 */

(() => {
  const { creer, appli } = CD;
  const racine = document.documentElement;
  racine.dataset.cdAppli = appli.plateforme;

  /* ── Barre du bas ── */

  const ONGLETS = [
    { code: "ACCUEIL", titre: "Accueil", icone: "house" },
    { code: "EDT", titre: "Cours", icone: "calendar-days" },
    { code: "CAHIER_DE_TEXTES", titre: "Devoirs", icone: "book-text" },
    { code: "NOTES", titre: "Notes", icone: "chart-column" },
    { code: "MESSAGERIE", titre: "Messages", icone: "message-square" },
  ];
  let barre = null;

  const boutonMenu = () => document.querySelector("ed-header ed-button-icon.d-xl-none button");

  /** Dans un compte famille, les adresses portent l'enfant affiché : on le garde. */
  function adresseDe(route) {
    const [, id] = /^\/E\/(\d+)/.exec(location.pathname) ?? [];
    return id ? route.replace(/^\/E\/\d+/, `/E/${id}`) : route;
  }

  const chemin = (adresse) => String(adresse).split(/[?#]/)[0].replace(/\/+$/, "").toLowerCase();

  function dessinerBarre() {
    const menu = boutonMenu();
    const entrees = menu ? CD.entreesMenu() : [];
    const onglets = ONGLETS.map((o) => ({ ...o, route: entrees.find((e) => e.code === o.code)?.route })).filter((o) => o.route).slice(0, 4);
    if (!onglets.length) { barre?.remove(); barre = null; delete racine.dataset.cdBarre; return; }

    const ici = chemin(location.pathname);
    const messages = entrees.find((e) => e.code === "MESSAGERIE")?.badge ?? 0;
    const actif = onglets.find((o) => {
      const cible = chemin(adresseDe(o.route));
      // L'accueil est le début des autres adresses : il doit correspondre entièrement.
      return o.code === "ACCUEIL" ? ici === cible : ici === cible || ici.startsWith(`${cible}/`);
    });
    const signature = JSON.stringify([onglets.map((o) => [o.code, adresseDe(o.route)]), actif?.code, messages]);
    if (barre?.isConnected && barre.dataset.signature === signature) return;

    const bouton = (titre, icone, choisi, action, badge = 0) => {
      const b = creer("button", { type: "button", className: "cd-nav-bouton" }, CD.icone(icone, 22), creer("span", { textContent: titre }),
        badge ? creer("i", { className: "cd-nav-badge", textContent: badge > 9 ? "9+" : badge }) : null);
      if (choisi) b.setAttribute("aria-current", "page");
      b.addEventListener("click", action);
      return b;
    };
    const nouvelle = creer("nav", { className: "cd-nav", attributs: { "aria-label": "Navigation principale" } },
      ...onglets.map((o) => bouton(o.titre, o.icone, o === actif, () => {
        fermerTout();
        if (o === actif) document.querySelector("#main")?.scrollTo({ top: 0, behavior: "smooth" });
        else CD.site.aller(adresseDe(o.route));
      })),
      bouton("Plus", "menu", !actif, () => boutonMenu()?.click(), messages));
    nouvelle.dataset.signature = signature;
    barre?.remove();
    barre = nouvelle;
    document.body.append(barre);
    racine.dataset.cdBarre = "";
  }

  /* ── Tableaux en cartes ── */

  const TABLEAUX = "#main :is(table.releve, table.relevemoyenne, ed-smart-table table, ed-vie-scolaire table, ed-cloud table, ed-documents table, table.cd-table)";

  /** Donne à chaque cellule le titre de sa colonne : en carte, l'en-tête n'est plus visible. */
  function etiqueter(table) {
    const titres = [];
    const lignes = [...table.querySelectorAll(":scope > thead > tr")];
    const derniere = lignes.at(-1);
    if (derniere) for (const th of derniere.children) {
      for (let i = 0; i < th.colSpan; i++) titres.push(th.textContent.trim());
    }
    table.classList.add("cd-cartes");
    for (const tr of table.querySelectorAll(":scope > tbody > tr, :scope > tfoot > tr")) {
      let colonne = 0;
      for (const td of tr.children) {
        const titre = titres[colonne] ?? "";
        if (td.getAttribute("data-cd-titre") !== titre) td.setAttribute("data-cd-titre", titre);
        td.toggleAttribute("data-cd-vide", !td.textContent.trim() && !td.querySelector("input, button, a, img, svg, canvas"));
        colonne += td.colSpan;
      }
    }
  }

  /* ── Cahier de textes : calendrier replié ── */

  function plierCalendrier() {
    const navigation = document.querySelector("ed-cdt-eleve .cdtnavigation");
    if (!navigation || navigation.querySelector(".cd-plier")) return;
    const bouton = creer("button", { type: "button", className: "btn btn-outline-primary cd-plier", ariaExpanded: "false" },
      CD.icone("calendar-days", 18), creer("span", { textContent: "Calendrier" }), CD.icone("chevron-down", 18));
    bouton.addEventListener("click", () => {
      const ouvert = bouton.ariaExpanded !== "true";
      bouton.ariaExpanded = String(ouvert);
      navigation.classList.toggle("cd-deplie", ouvert);
    });
    navigation.prepend(bouton);
  }

  /* ── Passage sur la page ── */

  let attente = 0;
  function completer() {
    attente = 0;
    dessinerBarre();
    document.querySelectorAll(TABLEAUX).forEach(etiqueter);
    plierCalendrier();
    signalerTheme();
  }
  const planifier = () => { attente ||= requestAnimationFrame(completer); };

  /* ── Retour ── */

  /** Ferme ce qui est ouvert par-dessus la page. Vrai si quelque chose s'est fermé. */
  function fermerTout() {
    const menu = document.querySelector("dialog.menu-dialog[open]");
    if (menu) { menu.close(); return true; }
    const fenetre = [...document.querySelectorAll("modal-container")].at(-1);
    if (!fenetre) return false;
    const croix = fenetre.querySelector(".btn-close, .modal-header button");
    if (croix) croix.click();
    else fenetre.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, bubbles: true }));
    return true;
  }
  window.CDAppli.retour = () => fermerTout();

  /* ── Aller à une page, depuis une notification ou un widget ── */

  let voulue = null;
  window.CDAppli.aller = (page) => {
    voulue = { code: page, jusque: Date.now() + 60_000 };
    suivreVoulue();
  };

  function suivreVoulue() {
    if (!voulue) return;
    if (Date.now() > voulue.jusque) { voulue = null; return; }
    const route = CD.entreesMenu().find((e) => e.code === voulue.code)?.route;
    if (!route || !boutonMenu()) { setTimeout(suivreVoulue, 500); return; }
    voulue = null;
    fermerTout();
    CD.site.aller(adresseDe(route));
  }

  /* ── Fichiers ── */

  /** Le téléphone ne télécharge pas les fichiers fabriqués dans la page : on les donne à l'application. */
  async function enregistrer(adresse, nom) {
    const contenu = await (await fetch(adresse)).blob();
    const lecteur = new FileReader();
    lecteur.onload = () => appli.envoyer("fichier", { nom: nom || "document", type: contenu.type, donnees: String(lecteur.result).split(",")[1] ?? "" });
    lecteur.readAsDataURL(contenu);
  }
  window.CDAppli.telecharger = (adresse, nom) => { enregistrer(adresse, nom).catch(CD.signaler); };

  const local = (lien) => lien?.href && /^(blob|data):/.test(lien.href);
  if (appli.plateforme !== "essai") {
    const prendre = (lien) => { if (!local(lien)) return false; enregistrer(lien.href, lien.download).catch(CD.signaler); return true; };
    const { click, dispatchEvent } = HTMLAnchorElement.prototype;
    HTMLAnchorElement.prototype.click = function () { if (!prendre(this)) click.call(this); };
    HTMLAnchorElement.prototype.dispatchEvent = function (evenement) {
      return evenement.type === "click" && prendre(this) ? true : dispatchEvent.call(this, evenement);
    };
    addEventListener("click", (e) => { if (prendre(e.target.closest?.("a[href]"))) e.preventDefault(); }, true);

    // Le site télécharge ses documents en envoyant un formulaire : la vue web perdrait ce qu'il contient.
    const telecharger = (formulaire) => {
      const adresse = new URL(formulaire.action, location.href);
      if (!/(^|\.)ecoledirecte\.com$/.test(adresse.hostname) || !/telechargement\.awp$/i.test(adresse.pathname)) return false;
      appli.envoyer("telecharger", { url: adresse.href, champs: Object.fromEntries(new FormData(formulaire)) });
      return true;
    };
    const { submit } = HTMLFormElement.prototype;
    HTMLFormElement.prototype.submit = function () { if (!telecharger(this)) submit.call(this); };
    addEventListener("submit", (e) => { if (telecharger(e.target)) e.preventDefault(); }, true);

    window.print = () => appli.envoyer("imprimer");
  }

  /* ── Couleurs de la barre du système ── */

  let couleurs = "";
  function signalerTheme() {
    const barreSite = document.querySelector("#header-commun") ?? document.body;
    const opaque = (e) => { const c = e && getComputedStyle(e).backgroundColor; return c && !/rgba\(.*, 0\)|transparent/.test(c) ? c : null; };
    const valeurs = {
      haut: opaque(barreSite) ?? opaque(document.body) ?? "rgb(255, 255, 255)",
      bas: opaque(barre) ?? opaque(document.body) ?? "rgb(255, 255, 255)",
      sombre: racine.hasAttribute("data-cd-sombre"),
    };
    const texte = JSON.stringify(valeurs);
    if (texte === couleurs) return;
    couleurs = texte;
    appli.envoyer("theme", valeurs);
  }

  /* ── Démarrage ── */

  function demarrer() {
    new MutationObserver(planifier).observe(document.body, { childList: true, subtree: true });
    new MutationObserver(planifier).observe(racine, { attributes: true });
    CD.site.surPage(planifier);
    CD.surTheme?.(() => setTimeout(planifier, 300));
    addEventListener("popstate", planifier);
    planifier();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
