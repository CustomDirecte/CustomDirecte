/**
 * @fileOverview Thème : couleurs, angles, ombres, police, espacements, animations.
 *
 * Le site est bâti sur des variables CSS (`--ed-*`, `--bs-*`). On les remplace dans une feuille
 * de style à nous. `apparence.css` complète là où le site écrit ses valeurs en dur.
 * Un réglage absent laisse l'apparence d'origine.
 */

(() => {
  if (!CD.extensionActive) return;
  const { versRgb, versHsl, versHex, contraste, ajuster } = CD.couleur;
  const CLE = "customdirecte.theme";
  const CLE_PERSO = "customdirecte.themes"; // thèmes enregistrés : { nom: réglages }
  const BLANC = "#ffffff";

  /** Polices déjà présentes sur l'ordinateur : aucune requête. */
  CD.POLICES = {
    systeme: "system-ui, sans-serif",
    tahoma: "Tahoma, sans-serif",
    verdana: "Verdana, sans-serif",
    comic: '"Comic Sans MS", "Comic Sans", cursive',
    dyslexie: 'OpenDyslexic, "Open Dyslexic", "Comic Sans MS", Verdana, sans-serif',
    arrondie: '"Arial Rounded MT Bold", "Trebuchet MS", sans-serif',
    serif: "Georgia, serif",
    mono: "Consolas, Menlo, monospace",
  };

  const OMBRES = {
    aucune: "none",
    legere: "0 2px 8px rgb(0 0 0 / 12%)",
    marquee: "0 8px 28px rgb(0 0 0 / 28%)",
  };

  const nombre = (min, max) => (v) => Number.isFinite(v) && v >= min && v <= max;
  const parmi = (...choix) => (v) => choix.includes(v);
  const hexa = (v) => /^#[0-9a-f]{6}$/i.test(v);

  /** Réglages possibles et valeurs acceptées. Tout le reste est ignoré. */
  const REGLAGES = {
    mode: parmi("sombre", "systeme"),
    fondSombre: hexa,
    texteSombre: hexa,
    contraste: nombre(60, 140),
    luminosite: nombre(60, 120),
    menu: parmi("couleur", "sombre"),
    barre: parmi("couleur", "sombre"),
    motif: parmi("points", "grille", "degrade"),
    carte: hexa,
    texte: hexa,
    bordures: parmi("aucune", "marquees"),
    rayures: parmi("oui"),
    interligne: nombre(120, 200),
    lettres: nombre(0, 12),
    graisse: nombre(300, 600),
    liens: parmi("oui"),
    focus: parmi("oui"),
    css: (v) => typeof v === "string" && v.length > 0 && v.length <= 20_000,
    couleur: hexa,
    secondaire: hexa,
    fond: hexa,
    angles: nombre(0, 32),
    ombres: parmi(...Object.keys(OMBRES)),
    espacement: nombre(60, 150),
    police: parmi(...Object.keys(CD.POLICES)),
    taille: nombre(85, 130),
    animations: parmi("douces", "aucune"),
    fenetre: parmi("fondu", "zoom", "glisser", "rebond", "aucune"),
    entete: parmi("couleur"),
    duree: nombre(100, 800),
  };

  /** Couleurs réellement utilisées : le site écrit en blanc sur la principale et en noir sur le fond. */
  CD.couleursLisibles = ({ couleur, secondaire, fond, carte, texte }) => {
    const resultat = {};
    if (carte) resultat.carte = ajuster(carte, 1, (c) => contraste(c, "#000000") >= 14);
    if (fond) resultat.fond = ajuster(fond, 1, (c) => contraste(c, "#000000") >= 14);
    if (couleur) {
      const [h, s] = versHsl(couleur);
      const fonds = [BLANC, versHex(h, s, 95), resultat.fond ?? BLANC, resultat.carte ?? BLANC];
      resultat.couleur = ajuster(couleur, -1, (c) => fonds.every((f) => contraste(c, f) >= 4.5));
    }
    if (texte) resultat.texte = ajuster(texte, -1, (c) => [resultat.fond ?? BLANC, resultat.carte ?? BLANC].every((f) => contraste(c, f) >= 7));
    if (secondaire) resultat.secondaire = ajuster(secondaire, -1, (c) => contraste(c, BLANC) >= 4.5);
    return resultat;
  };

  function variablesCouleurs(theme) {
    const { couleur, secondaire, fond, carte, texte } = CD.couleursLisibles(theme);
    const v = {};
    if (carte) v["--cd-carte"] = carte;
    if (texte) Object.assign(v, { "--cd-texte": texte, "--bs-body-color": texte, "--bs-body-color-rgb": versRgb(texte).join(", ") });
    if (couleur) {
      // Mêmes écarts de luminosité que la palette du site.
      const [h, s, l] = versHsl(couleur);
      const survol = versHex(h, s, l * 0.8);
      Object.assign(v, {
        "--ed-primary": couleur,
        "--ed-secondary": versHex(h, s, l * 0.55),
        "--ed-primary-lightest": versHex(h, s, 98),
        "--ed-primary-lighter": versHex(h, s, 95),
        "--ed-primary-light": versHex(h, s, 90),
        "--ed-primary-dark": survol,
        "--ed-primary-darker": versHex(h, s, l * 0.55),
        "--ed-primary-darkest": versHex(h, s, l * 0.33),
        "--bs-primary": couleur,
        "--bs-primary-rgb": versRgb(couleur).join(", "),
        "--bs-primary-text-emphasis": versHex(h, s, l * 0.4),
        "--bs-primary-bg-subtle": versHex(h, s, 90),
        "--bs-primary-border-subtle": versHex(h, s, 78),
        "--bs-link-color": couleur,
        "--bs-link-color-rgb": versRgb(couleur).join(", "),
        "--bs-link-hover-color": survol,
        "--bs-link-hover-color-rgb": versRgb(survol).join(", "),
      });
    }
    const seconde = secondaire ?? v["--ed-secondary"];
    if (seconde) {
      Object.assign(v, {
        "--ed-secondary": seconde,
        "--bs-secondary": seconde,
        "--bs-secondary-rgb": versRgb(seconde).join(", "),
      });
    }
    const page = fond ?? v["--ed-primary-lightest"];
    if (page) Object.assign(v, { "--ed-body-bg": page, "--bs-body-bg-rgb": versRgb(page).join(", ") });
    return v;
  }

  function variables({ angles, ombres, espacement, police, taille, duree, interligne, lettres, graisse, ...couleurs }) {
    const v = variablesCouleurs(couleurs);
    if (angles !== undefined) {
      Object.assign(v, {
        "--cd-angle": `${angles}px`,
        "--ed-border-radius-small-container": `${angles}px`,
        "--ed-border-radius-container": `${angles * 1.5}px`,
        "--ed-btn-border-radius": `${angles * 1.5}px`,
        "--ed-input-border-radius": `${angles / 2}px`,
        "--bs-border-radius": `${angles * 0.375}px`,
        "--bs-border-radius-sm": `${angles / 4}px`,
        "--bs-border-radius-lg": `${angles / 2}px`,
        "--bs-border-radius-xl": `${angles}px`,
        "--bs-border-radius-xxl": `${angles * 2}px`,
      });
    }
    if (ombres) {
      for (const nom of ["--cd-ombre", "--ed-shadow-light", "--ed-shadow-xl", "--ed-overlay-navigation-shadow", "--bs-box-shadow", "--bs-box-shadow-sm", "--bs-box-shadow-lg"]) {
        v[nom] = OMBRES[ombres];
      }
    }
    if (police) {
      for (const nom of ["--cd-police", "--bs-font-sans-serif", "--bs-body-font-family", "--dhx-scheduler-font-family"]) {
        v[nom] = CD.POLICES[police];
      }
    }
    if (espacement) v["--cd-espace"] = String(espacement / 100);
    if (taille) v["--cd-taille"] = `${taille}%`;
    if (duree) v["--cd-duree"] = `${duree}ms`;
    if (interligne) v["--cd-interligne"] = String(interligne / 100);
    if (lettres !== undefined) v["--cd-lettres"] = `${lettres / 100}em`;
    if (graisse) v["--cd-graisse"] = String(graisse);
    return v;
  }

  /* Application */

  // `:root body` : le site redéfinit ses variables sur <body> selon le type de compte.
  const feuille = new CSSStyleSheet();
  feuille.insertRule(":root, :root body, :root .ed-premier-deg {}");
  const { style } = feuille.cssRules[0];

  // CSS personnel : une feuille à part, en dernier. Les règles `@import` y sont ignorées par le navigateur.
  const feuillePerso = new CSSStyleSheet();

  let theme = {}; // réglages choisis, même quand le module est coupé
  const observateurs = [];

  /* Mode sombre : Dark Reader recalcule les couleurs du site, y compris celles écrites en dur. */

  const systemeSombre = matchMedia("(prefers-color-scheme: dark)");
  let sombreActuel = ""; // réglages déjà appliqués, vide si le mode est clair

  function appliquerMode({ mode, fondSombre = "#181a1b", texteSombre = "#e8e6e3", contraste: ecart = 100, luminosite = 100 }) {
    const actif = mode === "sombre" || (mode === "systeme" && systemeSombre.matches);
    // Repère de nos styles. Celui de Dark Reader disparaît pendant le chargement de la page.
    document.documentElement.toggleAttribute("data-cd-sombre", actif && Boolean(window.DarkReader));
    const reglages = actif ? JSON.stringify([fondSombre, texteSombre, ecart, luminosite]) : "";
    if (reglages === sombreActuel) return;
    sombreActuel = reglages;
    if (!window.DarkReader) return;
    if (actif) {
      DarkReader.setFetchMethod(window.fetch);
      DarkReader.enable({ brightness: luminosite, contrast: ecart, darkSchemeBackgroundColor: fondSombre, darkSchemeTextColor: texteSombre });
    } else {
      DarkReader.disable();
    }
  }
  systemeSombre.addEventListener("change", () => appliquer(theme));

  const nettoyer = (valeurs) => Object.fromEntries(
    Object.entries(valeurs ?? {}).filter(([nom, valeur]) => Object.hasOwn(REGLAGES, nom) && REGLAGES[nom](valeur)));

  function appliquer(nouveau) {
    theme = nettoyer(nouveau);
    const visible = CD.actif("apparence") ? theme : {};
    style.cssText = "";
    for (const [nom, valeur] of Object.entries(variables(visible))) style.setProperty(nom, valeur);
    // Pour les écrans de l'extension, que Dark Reader ne voit pas.
    if (visible.mode) {
      style.setProperty("--cd-fond-sombre", visible.fondSombre ?? "#181a1b");
      style.setProperty("--cd-texte-sombre", visible.texteSombre ?? "#e8e6e3");
    }
    feuillePerso.replaceSync(visible.css ?? "");
    for (const f of [feuille, feuillePerso]) {
      if (!document.adoptedStyleSheets.includes(f)) document.adoptedStyleSheets.push(f);
    }
    appliquerMode(visible);

    // `apparence.css` n'agit que sur les réglages listés ici.
    const actifs = Object.keys(visible).map((nom) => (["animations", "menu", "barre", "motif", "bordures"].includes(nom) ? `${nom}-${visible[nom]}` : nom));
    if (actifs.length) document.documentElement.dataset.cdTheme = actifs.join(" ");
    else delete document.documentElement.dataset.cdTheme;
    observateurs.forEach((fn) => fn(theme));
  }

  const lire = () => CD.lireMemoire(CLE, {});

  /** Thème actuel (copie). */
  CD.theme = () => ({ ...theme });

  /**
   * Change un ou plusieurs réglages, tout de suite et pour les prochaines visites.
   * @param {object} changements - Voir INTERFACE.md. `null` rend un réglage au site.
   */
  CD.definirTheme = (changements) => {
    appliquer({ ...theme, ...changements });
    if (Object.keys(theme).length) localStorage.setItem(CLE, JSON.stringify(theme));
    else localStorage.removeItem(CLE);
  };

  /** Rend au site son apparence d'origine. */
  CD.retablirTheme = () => CD.appliquerTheme({});

  /* Thèmes enregistrés et partage */

  const lirePerso = () => Object.entries(CD.lireMemoire(CLE_PERSO, {})).map(([nom, t]) => [nom, nettoyer(t)]);
  const ecrirePerso = (entrees) => localStorage.setItem(CLE_PERSO, JSON.stringify(Object.fromEntries(entrees)));

  /** Thèmes enregistrés : `{ nom: réglages }`. */
  CD.themes = () => Object.fromEntries(lirePerso());

  /** Enregistre le thème actuel sous ce nom. Remplace celui qui le porte déjà. */
  CD.enregistrerTheme = (nom) => ecrirePerso([...lirePerso().filter(([n]) => n !== nom), [nom, theme]]);

  CD.supprimerTheme = (nom) => ecrirePerso(lirePerso().filter(([n]) => n !== nom));

  /** Applique un thème entier : ce qu'il ne règle pas revient au site. */
  CD.appliquerTheme = (nouveau) => CD.definirTheme({ ...Object.fromEntries(Object.keys(REGLAGES).map((nom) => [nom, null])), ...nouveau });

  /** Texte à partager. Le CSS personnel n'en fait pas partie : celui d'un inconnu pourrait piéger la page. */
  CD.exporterTheme = () => {
    const { css, ...partageable } = theme;
    return JSON.stringify(partageable);
  };

  /** Applique un thème reçu. Garde le CSS personnel actuel. */
  CD.importerTheme = (texte) => {
    let lu;
    try {
      lu = JSON.parse(texte);
    } catch {
      throw new Error("Ce texte n'est pas un thème CustomDirecte.");
    }
    const { css, ...recu } = nettoyer(lu);
    if (!Object.keys(recu).length) throw new Error("Aucun réglage reconnu dans ce thème.");
    CD.appliquerTheme({ ...recu, css: theme.css });
  };

  /** Appelle `fn(theme)` à chaque changement. */
  CD.surTheme = (fn) => observateurs.push(fn);

  CD.module({
    id: "apparence",
    groupe: "apparence",
    nom: "Thème personnalisé",
    mots: "couleurs formes texte",
    demarrer: () => appliquer(lire()),
    changer: () => appliquer(theme),
  });

  // Style et animation des fenêtres.
  const mouvementReduit = matchMedia("(prefers-reduced-motion: reduce)");
  CD.surFenetre(({ options, classes }) => {
    const { fenetre, entete } = CD.actif("apparence") ? theme : {};
    if (fenetre) classes.add(`cd-anim-${fenetre}`);
    if (entete) classes.add(`cd-entete-${entete}`);
    if (fenetre === "aucune" || (fenetre && mouvementReduit.matches)) options.animated = false;
  });
  CD.surTheme(CD.actualiserFenetres);

  // Un autre onglet a changé le thème.
  addEventListener("storage", (e) => { if (e.key === CLE || e.key === null) appliquer(lire()); });
})();
