/**
 * @fileOverview Écran des réglages, dans un volet : la page à côté change en direct.
 *
 * Il se construit avec les déclarations de `CD.module` : un module = un interrupteur, une phrase, et ses
 * réglages rangés dessous (blocs.js). Ajouter un module l'ajoute ici.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;

  const PAGES = {
    notes: { titre: "Notes", icone: "chart-column", intro: "Le tableau, les moyennes et tout ce qui aide à comprendre tes résultats." },
    cours: { titre: "Cours et devoirs", icone: "calendar-days", intro: "L'emploi du temps et le cahier de textes." },
    confort: { titre: "Confort", icone: "house", intro: "La place à l'écran et la navigation." },
    apparence: { titre: "Apparence", icone: "palette", intro: "Choisis un thème, puis ajuste ce que tu veux." },
    donnees: { titre: "Mes données", icone: "user", intro: "Ce que l'extension garde dans ce navigateur." },
  };

  let ecran = null; // { aller, actualiser } quand le volet est ouvert

  /* ── Volet ── */

  function creerPage(id, champs) {
    const { titre, intro } = PAGES[id];
    const contenu = id === "donnees" ? CD.creerPageDonnees() : id === "apparence" ? CD.creerPageApparence(champs)
      : CD.modules().filter((m) => m.groupe === id).map((m) => CD.creerBlocModule(m, champs));
    return creer("section", { className: "cd-page", attributs: { "aria-label": titre } }, creer("h3", { textContent: titre }), creer("p", { className: "cd-aide", textContent: intro }), creer("div", { className: "cd-blocs" }, ...contenu));
  }

  const sansAccent = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  /** Garde les blocs qui parlent de `texte`, ouverts sur les réglages trouvés. Renvoie leur nombre. */
  function filtrer(racine, texte) {
    const mots = sansAccent(texte).split(/\s+/).filter(Boolean);
    const convient = (e) => mots.every((m) => sansAccent(e.dataset.recherche ?? "").includes(m));
    let trouves = 0;
    for (const bloc of racine.querySelectorAll(".cd-bloc")) {
      const entier = convient(bloc);
      const lignes = [...bloc.querySelectorAll(".cd-bloc-contenu > [data-recherche]")];
      const gardees = lignes.filter((l) => entier || convient(l));
      lignes.forEach((l) => { l.hidden = !gardees.includes(l); });
      bloc.hidden = !entier && !gardees.length;
      if (!entier && gardees.length) { bloc.dataset.ouvert = "true"; bloc.querySelector(".cd-bloc-tete").ariaExpanded = "true"; }
      if (!bloc.hidden) trouves++;
    }
    racine.querySelectorAll(".cd-galerie").forEach((g) => { if (!g.closest(".cd-bloc")) g.hidden = true; });
    racine.querySelectorAll(".cd-page").forEach((p) => { p.hidden = !p.querySelector(".cd-bloc:not([hidden])"); });
    return trouves;
  }

  /**
   * Ouvre les réglages. Déjà ouverts : change de page.
   * @param {"notes"|"cours"|"confort"|"apparence"|"donnees"} [page]
   */
  CD.ouvrirReglages = (page) => {
    if (ecran) { if (page) ecran.aller(page); else ecran.fermer(); return; }
    CD.ouvrirVolet({
      id: "reglages",
      titre: "Réglages CustomDirecte",
      largeur: 620,
      surFermeture: () => { ecran = null; },
      remplir(corps, pied, fermer) {
        corps.classList.add("cd-reglages");
        let champs = [];
        const contenu = creer("div", { className: "cd-reglages-contenu" });
        const recherche = creer("input", { type: "search", className: "form-control", placeholder: "Chercher", ariaLabel: "Chercher un réglage" });
        const liens = Object.entries(PAGES).map(([id, { titre, icone }]) => {
          const bouton = creer("button", { type: "button" }, CD.icone(icone, 19), creer("span", { textContent: titre }));
          bouton.addEventListener("click", () => aller(id));
          return [id, bouton];
        });
        const marquer = (id) => liens.forEach(([l, b]) => { if (l === id) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
        let courante = page ?? "notes";
        const actualiser = () => champs.forEach((c) => c.actualiser());
        function aller(id) {
          courante = id;
          recherche.value = "";
          champs = [];
          marquer(id);
          contenu.replaceChildren(creerPage(id, champs));
          actualiser();
          contenu.scrollTop = 0;
        }
        recherche.addEventListener("input", () => {
          const texte = recherche.value.trim();
          if (!texte) { aller(courante); return; }
          champs = [];
          marquer(null);
          contenu.replaceChildren(...Object.keys(PAGES).map((id) => creerPage(id, champs)));
          actualiser();
          if (!filtrer(contenu, texte)) contenu.replaceChildren(creer("p", { className: "cd-aide", role: "status", textContent: `Aucun réglage pour « ${texte} ». Essaie un mot plus simple, comme « couleur » ou « moyenne ».` }));
        });
        corps.append(creer("nav", { attributs: { "aria-label": "Pages des réglages" } }, recherche, ...liens.map(([, b]) => b)), contenu);
        pied.append(creer("p", { className: "cd-aide", textContent: "Tout s'enregistre automatiquement dans ce navigateur." }), creerAction("Fermer", fermer, "btn-primary ms-auto"));
        ecran = { aller, actualiser, fermer };
        aller(courante);
      },
    });
  };

  CD.surReglages(() => ecran?.actualiser());
  CD.surTheme(() => ecran?.actualiser());
  document.addEventListener("customdirecte:reglages", () => { if (!ecran) CD.ouvrirReglages(); });
  CD.ajouterBoutonMenu({ id: "reglages", titre: "CustomDirecte", icone: "settings", action: () => CD.ouvrirReglages() });
})();
