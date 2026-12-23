/**
 * @fileOverview Page « Apparence » : thèmes prêts, réglages du thème, thèmes de l'élève, CSS personnel.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;

  const sansCss = ({ css, ...t }) => JSON.stringify(Object.entries(t).sort(([a], [b]) => a.localeCompare(b)));
  const memeTheme = (a, b) => sansCss(a) === sansCss(b);

  function appliquerTheme(theme) {
    if (!CD.actif("apparence")) CD.activer("apparence", true);
    CD.appliquerTheme({ ...theme, css: CD.theme().css });
  }

  /** Miniature d'une page avec ce thème. */
  function creerMiniature(theme) {
    const sombre = Boolean(theme.mode);
    const couleur = theme.couleur ?? "#7c3aed";
    const fond = sombre ? theme.fondSombre ?? "#181a1b" : theme.fond ?? "#faf9ff";
    const mini = creer("span", { className: "cd-mini", attributs: { "aria-hidden": "true" } },
      creer("i", { className: "cd-mini-menu" }), creer("i", { className: "cd-mini-carte" }, creer("i"), creer("i"), creer("i", { className: "cd-mini-bouton" })));
    const variables = {
      "--m-fond": fond, "--m-couleur": couleur, "--m-angle": `${Math.min(12, (theme.angles ?? 14) / 2)}px`,
      "--m-carte": sombre ? CD.couleur.melanger("#ffffff", fond, 0.1) : theme.carte ?? "#ffffff",
      "--m-texte": sombre ? theme.texteSombre ?? "#e8e6e3" : theme.texte ?? "#4b5563",
      "--m-menu": theme.menu === "couleur" ? couleur : theme.menu === "sombre" ? "#1b1d29" : sombre ? CD.couleur.melanger("#ffffff", fond, 0.06) : "#ffffff",
    };
    for (const [nom, v] of Object.entries(variables)) mini.style.setProperty(nom, v);
    return mini;
  }

  function creerGalerie(champs) {
    const cartes = [];
    const ajouter = (nom, theme) => {
      const bouton = creer("button", { type: "button", className: "cd-theme" }, creerMiniature(theme), creer("span", { textContent: nom }));
      bouton.addEventListener("click", () => appliquerTheme(theme));
      cartes.push({ bouton, theme });
      return bouton;
    };
    const element = creer("div", { className: "cd-galerie", attributs: { role: "group", "aria-label": "Thèmes prêts" } },
      ajouter("EcoleDirecte", {}), ...Object.entries(CD.THEMES_PRETS).map(([nom, t]) => ajouter(nom, t)));
    const actualiser = () => { const actuel = CD.actif("apparence") ? CD.theme() : {}; cartes.forEach(({ bouton, theme }) => { bouton.ariaPressed = String(memeTheme(theme, actuel)); }); };
    actualiser();
    champs.push({ actualiser });
    return element;
  }

  /** Thèmes de l'élève : enregistrer, réutiliser, supprimer, partager. */
  function creerThemesPerso() {
    const liste = creer("div", { className: "cd-galerie" });
    const message = creer("p", { className: "cd-aide", role: "status" });
    const nom = creer("input", { type: "text", className: "form-control", placeholder: "Nom du thème", maxLength: 40, ariaLabel: "Nom du thème à enregistrer" });
    const partage = creer("textarea", { className: "form-control", rows: 2, placeholder: "Colle ici un thème reçu", ariaLabel: "Thème à partager ou à importer" });
    const remplir = () => liste.replaceChildren(...Object.entries(CD.themes()).map(([titre, theme]) => {
      const bouton = creer("button", { type: "button", className: "cd-theme" }, creerMiniature(theme), creer("span", { textContent: titre }));
      bouton.addEventListener("click", () => appliquerTheme(theme));
      return creer("div", { className: "cd-theme-perso" }, bouton, CD.creerBoutonIcone("trash", `Supprimer le thème ${titre}`, () => CD.confirmer({
        titre: "Supprimer ce thème ?", texte: `Le thème « ${titre} » sera supprimé de ce navigateur.`, bouton: "Supprimer", action: () => { CD.supprimerTheme(titre); remplir(); },
      })));
    }));
    const enregistrer = creerAction("Enregistrer", () => {
      const titre = nom.value.trim();
      if (!titre) { message.textContent = "Donne d'abord un nom à ton thème."; nom.focus(); return; }
      CD.enregistrerTheme(titre);
      nom.value = "";
      message.textContent = `Thème « ${titre} » enregistré.`;
      remplir();
    });
    const importer = creerAction("Utiliser ce thème", () => {
      try { CD.importerTheme(partage.value); message.textContent = "Thème appliqué."; } catch (erreur) { message.textContent = erreur.message; }
    });
    remplir();
    return [liste, creer("div", { className: "cd-rangee" }, nom, enregistrer),
      partage, creer("div", { className: "cd-rangee" }, importer, creerAction("Copier mon thème", () => CD.copierTexte(CD.exporterTheme(), partage, message))), message];
  }

  /** Copie `texte`. Le champ le montre, au cas où le navigateur refuserait. */
  CD.copierTexte = async (texte, champ, message) => {
    champ.value = texte;
    try {
      await navigator.clipboard.writeText(texte);
      message.textContent = "Copié.";
    } catch {
      champ.select();
      message.textContent = "Copie refusée par le navigateur : copie le texte sélectionné.";
    }
  };

  function creerCss() {
    const saisie = creer("textarea", { className: "form-control font-monospace", rows: 6, spellcheck: false, value: CD.theme().css ?? "", placeholder: ".ed-card { border: 2px solid hotpink; }", ariaLabel: "CSS personnel" });
    return [creer("p", { className: "cd-aide", textContent: "N'y colle que du code que tu comprends. Il reste dans ce navigateur et n'est jamais partagé avec ton thème." }),
      saisie, creer("div", { className: "cd-rangee" }, creerAction("Appliquer", () => CD.definirTheme({ css: saisie.value || null })))];
  }

  /** Contenu de la page « Apparence ». */
  CD.creerPageApparence = (champs) => {
    const def = CD.modules().find((m) => m.id === "apparence");
    const rubrique = ({ titre, icone, description, champs: liste }, i) => CD.creerBloc({
      id: `theme-${i}`, icone, titre, description, reglages: liste.map((c) => {
        const champ = CD.creerReglage(c, {
          lire: () => (c.type === "oui" ? CD.theme()[c.nom] === "oui" : CD.theme()[c.nom]),
          ecrire: (v) => CD.definirTheme({ [c.nom]: v === "" || v === false ? null : v === true ? "oui" : v }),
          effacer: () => CD.definirTheme({ [c.nom]: null }),
          note: () => { const reelle = c.type === "couleur" && CD.couleursLisibles(CD.theme())[c.nom]; return reelle && reelle !== CD.theme()[c.nom] ? "Ajustée pour rester lisible." : ""; },
        });
        champs.push(champ);
        return champ.element;
      }),
    }).element;
    const reglagesTheme = creer("div", { className: "cd-blocs" }, ...CD.RUBRIQUES_THEME.map(rubrique),
      CD.creerBloc({ id: "theme-perso", icone: "star", titre: "Mes thèmes", description: "Enregistre ton thème, partage-le ou utilise celui d'un ami.", reglages: creerThemesPerso() }).element,
      CD.creerBloc({ id: "theme-css", icone: "settings-2", titre: "CSS personnel", description: "Pour aller plus loin que les réglages.", reglages: creerCss() }).element);
    champs.push({ actualiser: () => { reglagesTheme.inert = !CD.actif("apparence"); } });
    return [CD.creerBlocModule({ ...def, reglages: [] }, champs), creerGalerie(champs), reglagesTheme];
  };
})();
