/**
 * @fileOverview Menu « Plus » : le thème et les réglages sont dans la bande bleue du site. Les réglages
 * remplacent les rubriques dans la même fenêtre, qui s'agrandit.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { creer, appli } = CD;

  // Au premier lancement, l'application suit le thème du téléphone. L'extension garde le choix déjà fait.
  if (appli.plateforme !== "web" && !CD.lireMemoire("customdirecte.theme") && !CD.lireMemoire("customdirecte.theme.appli")) CD.definirTheme?.({ mode: "systeme" });
  if (appli.plateforme !== "web") CD.ecrireMemoire("customdirecte.theme.appli", 1);

  const THEMES = [
    { mode: "systeme", icone: "sun-moon", nom: "Thème automatique" },
    { mode: null, icone: "sun", nom: "Thème clair" },
    { mode: "sombre", icone: "moon", nom: "Thème sombre" },
  ];
  const themeActuel = () => THEMES.find((t) => t.mode === (CD.theme?.().mode ?? null)) ?? THEMES[1];

  const ICONES = { notes: "chart-column", cours: "calendar-days", confort: "house", apparence: "palette", notifs: "bell", widgets: "square", appli: "settings-2", donnees: "user" };
  const ORDRE = ["notifs", "widgets", "appli", "apparence", "notes", "cours", "confort", "donnees"];

  const dialogue = () => document.querySelector("dialog.menu-dialog");
  let page = null; // { id, champs } ; `id` nul : la liste des réglages

  /* ── Pages de réglages ── */

  function contenuDe(id, champs) {
    return CD.PAGES_REGLAGES[id].contenu?.(champs) ?? (id === "donnees" ? CD.creerPageDonnees() : id === "apparence" ? CD.creerPageApparence(champs)
      : CD.modules().filter((m) => m.groupe === id).map((m) => CD.creerBlocModule(m, champs)));
  }

  const actualiser = () => page?.champs.forEach((c) => c.actualiser());
  CD.surReglages(actualiser);
  CD.surTheme?.(actualiser);

  function fermerPage() {
    const menu = dialogue();
    page = null;
    menu?.classList.remove("cd-m-reglages-ouverts");
    menu?.querySelector(".cd-m-page")?.remove();
  }

  const bandeau = () => dialogue()?.querySelector(".ed-espace-title");

  /** Remplace ce que montre la fenêtre : un en-tête à la couleur de la bande du site, et `contenu`. */
  function montrer(id, titre, retour, contenu, outils = []) {
    const menu = dialogue();
    menu.querySelector(":scope > .cd-m-page")?.remove();
    const entete = creer("header", {}, retour,
      creer("h2", { textContent: titre }), ...outils,
      CD.creerBoutonIcone("x", "Fermer le menu", () => menu.close()));
    const couleur = bandeau() && getComputedStyle(bandeau()).backgroundColor;
    if (couleur) entete.style.setProperty("--bandeau", couleur);
    menu.append(creer("div", { className: "cd-m-page cd-reglages" }, entete,
      creer("div", { className: `cd-m-page-corps ${id ? "cd-blocs" : ""}` }, ...contenu)));
    menu.classList.add("cd-m-reglages-ouverts");
    actualiser();
  }

  function ouvrirListe() {
    if (!dialogue()) return;
    page = { id: null, champs: [] };
    montrer(null, "Réglages", CD.creerBoutonIcone("arrow-left", "Retour au menu", fermerPage), [liste()], [boutonTheme()]);
  }

  function ouvrirPage(id) {
    if (!dialogue() || !CD.PAGES_REGLAGES[id]) return;
    const champs = [];
    page = { id, champs };
    montrer(id, CD.PAGES_REGLAGES[id].titre, CD.creerBoutonIcone("arrow-left", "Retour aux réglages", ouvrirListe), contenuDe(id, champs));
  }

  /** Ouvre les réglages dans le menu « Plus », sur une page si elle est donnée. */
  async function ouvrirReglages(id) {
    appli.vues.fermerPanneau();
    if (!dialogue()?.open) document.querySelector("ed-header ed-button-icon.d-xl-none button")?.click();
    const menu = await CD.site.guetter(() => dialogue()?.open && dialogue());
    if (!menu) return;
    completer();
    if (id) ouvrirPage(id);
    else ouvrirListe();
  }
  // Sur ordinateur, les réglages gardent leur panneau.
  const reglagesDuSite = CD.ouvrirReglages;
  CD.ouvrirReglages = (id) => {
    if (appli.estTelephone()) ouvrirReglages(id).catch(CD.signaler);
    else reglagesDuSite?.(id);
  };
  /** Au téléphone, la bande bleue a son bouton : la rubrique « CustomDirecte » du menu ne sert plus. */
  function placerRubrique() {
    if (appli.estTelephone()) CD.retirerBoutonMenu("reglages");
    else if (CD.BOUTON_REGLAGES) CD.ajouterBoutonMenu(CD.BOUTON_REGLAGES);
  }
  placerRubrique();
  appli.surForme?.(placerRubrique);

  /* ── Menu ── */

  function boutonTheme() {
    const bouton = creer("button", { type: "button", className: "cd-m-theme" });
    const montrer = () => {
      const t = themeActuel();
      bouton.ariaLabel = `${t.nom}. Toucher pour changer`;
      bouton.replaceChildren(CD.icone(t.icone, 21));
    };
    bouton.addEventListener("click", () => {
      const suivant = THEMES[(THEMES.indexOf(themeActuel()) + 1) % THEMES.length];
      CD.definirTheme({ mode: suivant.mode });
      montrer();
    });
    montrer();
    return bouton;
  }

  function liste() {
    const lignes = Object.entries(CD.PAGES_REGLAGES)
      .sort(([a], [b]) => (ORDRE.indexOf(a) + 1 || 99) - (ORDRE.indexOf(b) + 1 || 99))
      .map(([id, { titre, icone }]) => {
        const bouton = creer("button", { type: "button" }, CD.icone(ICONES[id] ?? icone, 20), creer("span", { textContent: titre }), CD.icone("chevron-right", 17));
        bouton.addEventListener("click", () => ouvrirPage(id));
        return bouton;
      });
    return creer("div", { className: "cd-m-params", attributs: { role: "group", "aria-label": "Réglages" } }, ...lignes);
  }

  /** Le menu de l'élève, en haut à droite : les réglages de l'application sous ceux du site. */
  function completerCompte() {
    const liste = document.querySelector(".menu-compte-infos")?.parentElement.querySelector(".ed-dropdown-menu");
    if (!liste || liste.querySelector(".cd-m-compte")) return;
    const entree = creer("button", { type: "button", className: "dropdown-item cd-m-compte", attributs: { role: "menuitem" } },
      CD.icone("settings-2", 16), creer("span", { textContent: "Réglages CustomDirecte" }));
    entree.addEventListener("click", () => {
      liste.closest(".ed-dropdown")?.querySelector(".avatar-dropdown")?.click();
      CD.ouvrirReglages();
    });
    const duSite = liste.querySelector('a[href$="/utilisateur"]');
    if (duSite) duSite.after(entree);
    else liste.prepend(entree);
  }

  /** Ajoute à la bande bleue du site le thème et les réglages, et complète le menu de l'élève. */
  function completer() {
    completerCompte();
    const menu = dialogue();
    const titre = bandeau();
    if (!titre || !CD.PAGES_REGLAGES || titre.querySelector(".cd-m-bandeau-outils")) return;
    menu.classList.add("cd-m-menu");
    const reglages = CD.creerBoutonIcone("settings-2", "Réglages", ouvrirListe);
    const outils = creer("span", { className: "cd-m-bandeau-outils" }, boutonTheme(), reglages);
    outils.addEventListener("click", (e) => e.stopPropagation());
    const libelle = titre.querySelector(".ed-espace-title-libelle");
    if (libelle) libelle.after(outils);
    else titre.prepend(outils);
    if (!menu.dataset.cdSuivi) {
      menu.dataset.cdSuivi = "1";
      menu.addEventListener("close", fermerPage);
    }
  }

  appli.menu = {
    completer,
    quitter() {
      const menu = dialogue();
      if (!menu?.classList.contains("cd-m-menu")) { document.querySelector(".cd-m-compte")?.remove(); return; }
      fermerPage();
      // Ouvert par-dessus la page, on le ferme. Sur ordinateur, le site s'en sert comme colonne : il reste.
      if (menu.matches(":modal")) menu.close();
      menu.classList.remove("cd-m-menu");
      document.querySelectorAll(".cd-m-bandeau-outils, .cd-m-compte").forEach((e) => e.remove());
    },
    /** Retour du téléphone : d'une page à la liste des réglages, puis au menu. */
    retour() {
      if (!page || !dialogue()?.open) return false;
      if (page.id) ouvrirListe();
      else fermerPage();
      return true;
    },
  };
})();
