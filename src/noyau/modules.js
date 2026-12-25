/**
 * @fileOverview Modules de l'extension : inscription, activation et réglages.
 *
 * Chaque fonction de l'extension est un module, que l'élève peut couper. Un module coupé ne démarre pas.
 * Une erreur dans un module n'arrête pas les autres. L'écran des réglages se construit avec ces déclarations.
 */

(() => {
  const CLE = "customdirecte.reglages";
  const CLE_ACTIF = "customdirecte.actif";

  /** Faux si l'élève a coupé toute l'extension. Ne change pas sans rechargement. */
  CD.extensionActive = localStorage.getItem(CLE_ACTIF) !== "0";

  /** Allume ou coupe toute l'extension. La page se recharge. */
  CD.activerExtension = (active) => {
    if (active) localStorage.removeItem(CLE_ACTIF);
    else localStorage.setItem(CLE_ACTIF, "0");
    location.reload();
  };

  /** Réglages de la version précédente, repris une seule fois. */
  function reprendreAnciens() {
    const options = CD.lireMemoire("customdirecte.options", {});
    const affichage = CD.lireMemoire("cd-affichage", {});
    const valeurs = {};
    const poser = (module, nom, valeur) => { if (valeur !== undefined) (valeurs[module] ??= {})[nom] = valeur; };
    for (const [nom, valeur] of Object.entries(affichage)) if (nom !== "reperes") poser("moyennes", nom, valeur);
    poser("simulateur", "memoriser", options.memoriser);
    const modules = {};
    if (options.resume === false) modules.resume = false;
    if (options.devoirsEdt === false) modules.detailCours = false;
    if (options.badgeSeances === false) modules.seances = false;
    return { modules, valeurs };
  }

  const definitions = new Map();
  const demarres = new Set();
  const observateurs = [];
  let choix = CD.lireMemoire(CLE);
  if (!choix?.modules || !choix.valeurs) choix = reprendreAnciens();

  const definition = (id) => {
    const def = definitions.get(id);
    if (!def) throw new Error(`Module inconnu : ${id}`);
    return def;
  };
  const reglage = (def, nom) => {
    const r = def.reglages.find((r) => r.nom === nom);
    if (!r) throw new Error(`Réglage inconnu : ${def.id}.${nom}`);
    return r;
  };

  const TYPES = {
    oui: (r, v) => typeof v === "boolean",
    choix: (r, v) => Object.hasOwn(r.choix, v),
    nombre: (r, v) => Number.isFinite(v) && v >= r.min && v <= r.max,
    couleur: (r, v) => /^#[0-9a-f]{6}$/i.test(v),
    libre: (r, v) => r.valide(v), // réglage avec son propre écran
  };

  /** Vrai si ce module est allumé. */
  CD.actif = (id) => CD.extensionActive && (choix.modules[id] ?? definition(id).defaut);

  /** Valeur d'un réglage, ex. `CD.reglage("edt", "vue")`. */
  CD.reglage = (id, nom) => {
    const r = reglage(definition(id), nom);
    const valeur = choix.valeurs[id]?.[nom];
    return valeur !== undefined && TYPES[r.type](r, valeur) ? valeur : r.defaut;
  };

  const executer = (def, methode) => {
    try {
      def[methode]?.();
    } catch (erreur) {
      CD.mettreEnPause(def.nom, erreur);
    }
  };

  function demarrer(def) {
    if (demarres.has(def.id) || !CD.actif(def.id)) return;
    demarres.add(def.id);
    executer(def, "demarrer");
  }

  /** Les feuilles de style suivent ces attributs : `data-cd-modules` et `data-cd-<module>-<reglage>`. */
  function publierAttributs() {
    const { dataset } = document.documentElement;
    dataset.cdModules = [...definitions.keys()].filter(CD.actif).join(" ");
    for (const def of definitions.values()) {
      for (const r of def.reglages.filter((r) => r.attribut)) {
        const nom = `data-cd-${def.id}-${r.nom}`.toLowerCase();
        if (CD.actif(def.id)) document.documentElement.setAttribute(nom, String(CD.reglage(def.id, r.nom)));
        else document.documentElement.removeAttribute(nom);
      }
    }
  }

  function appliquer(ids) {
    CD.ecrireMemoire(CLE, choix);
    publierAttributs();
    for (const id of ids) {
      const def = definition(id);
      demarrer(def);
      if (demarres.has(id)) executer(def, "changer");
    }
    observateurs.forEach((fn) => fn(ids));
  }

  /**
   * Déclare un module.
   * @param {object} def
   * @param {string} def.id
   * @param {string} def.groupe - Page des réglages : "notes", "cours", "confort", "apparence".
   * @param {string} def.nom
   * @param {string} [def.description] - Une phrase, seulement si le nom ne dit pas ce que fait le module.
   * @param {string} [def.mots] - Mots en plus pour la recherche des réglages, jamais affichés.
   * @param {boolean} [def.defaut] - Allumé au départ (oui par défaut).
   * @param {object[]} [def.reglages] - `nom`, `type`, `libelle`, `defaut`, et selon le type `choix`, `min`, `max`,
   *   `pas`, `unite`. Au choix : `aide`, `attribut` (visible du CSS), `si` (condition d'affichage).
   * @param {() => void} [def.demarrer] - Une seule fois, au premier allumage.
   * @param {() => void} [def.changer] - Après chaque changement, y compris quand le module est coupé.
   */
  CD.module = ({ defaut = true, reglages = [], ...def }) => {
    const complet = { ...def, defaut, reglages };
    definitions.set(def.id, complet);
    if (!CD.extensionActive) return;
    publierAttributs();
    demarrer(complet);
  };

  /** Tous les modules déclarés. */
  CD.modules = () => [...definitions.values()];

  /** Allume ou coupe un module, tout de suite et pour les prochaines visites. */
  CD.activer = (id, actif) => {
    definition(id);
    choix.modules[id] = Boolean(actif);
    appliquer([id]);
  };

  /** Change des réglages d'un module. `null` rend la valeur de départ. */
  CD.regler = (id, valeurs) => {
    const def = definition(id);
    const nouvelles = { ...choix.valeurs[id] };
    for (const [nom, valeur] of Object.entries(valeurs)) {
      const r = reglage(def, nom);
      if (valeur === null) delete nouvelles[nom];
      else if (TYPES[r.type](r, valeur)) nouvelles[nom] = valeur;
      else throw new Error(`Valeur refusée : ${id}.${nom} = ${JSON.stringify(valeur)}`);
    }
    choix.valeurs[id] = nouvelles;
    appliquer([id]);
  };

  /** Rend tous les modules et leurs réglages à leur état de départ. */
  CD.retablirModules = () => {
    choix = { modules: {}, valeurs: {} };
    appliquer([...definitions.keys()]);
  };

  /** Appelle `fn(ids)` à chaque changement de module ou de réglage. */
  CD.surReglages = (fn) => observateurs.push(fn);

  // Un autre onglet a changé les réglages.
  addEventListener("storage", (e) => {
    if (e.key !== CLE || !CD.extensionActive) return;
    const lu = CD.lireMemoire(CLE);
    if (!lu?.modules || !lu.valeurs) return;
    choix = lu;
    publierAttributs();
    for (const def of definitions.values()) { demarrer(def); if (demarres.has(def.id)) executer(def, "changer"); }
    observateurs.forEach((fn) => fn([...definitions.keys()]));
  });
})();
