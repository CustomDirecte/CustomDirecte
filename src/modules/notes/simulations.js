/**
 * @fileOverview Simulations : notes et matières ajoutées, vraies notes modifiées, coefficients changés.
 * Gardées dans ce navigateur, par élève et par année. Rien n'est envoyé à EcoleDirecte.
 */

(() => {
  if (!CD.extensionActive) return;
  const { notes } = CD.site;
  const MEMOIRE = "customdirecte.simulations."; // suivi de l'élève et de l'année
  let montrees = true; // faux : la page montre les vraies notes, les simulations restent en mémoire
  let prochainId = -1; // négatif : c'est ainsi qu'on reconnaît ce qui est simulé

  CD.module({
    id: "simulateur",
    groupe: "notes",
    nom: "Simulateur de notes",
    description: "Ajoute des notes fictives ou change une vraie note pour voir l'effet sur tes moyennes. Rien n'est envoyé à EcoleDirecte.",
    reglages: [
      { nom: "bouton", type: "choix", libelle: "Bouton + dans le tableau", attribut: true, defaut: "survol", choix: { survol: "Au survol de la ligne", toujours: "Toujours visible" } },
      { nom: "memoriser", type: "oui", libelle: "Garder les simulations après rechargement", defaut: true },
    ],
    changer() {
      if (!notes.cle()) return;
      memoriser();
      notes.actualiser();
    },
  });

  /* ── Rangement ── */

  const parEleve = new Map(); // élève et année → simulations
  const vide = () => ({ notes: [], modifiees: new Map(), matieres: [], coefs: new Map() });
  const AUCUNE = vide();
  const actives = () => CD.actif("simulateur") && montrees;
  const compter = ({ notes: ajoutees, modifiees, matieres, coefs }) => ajoutees.length + modifiees.size + matieres.length + coefs.size;

  /** Relit les simulations enregistrées dans ce navigateur. */
  function relire(eleve) {
    if (!CD.reglage("simulateur", "memoriser")) return vide();
    try {
      const lu = JSON.parse(localStorage.getItem(MEMOIRE + eleve));
      const sim = { notes: [...lu.notes], modifiees: new Map(lu.modifiees), matieres: [...lu.matieres], coefs: new Map(lu.coefs) };
      prochainId = Math.min(prochainId, ...[...sim.notes, ...sim.matieres].map((e) => e.id - 1));
      return sim;
    } catch {
      return vide(); // rien d'enregistré, ou illisible
    }
  }

  function lire(eleve = notes.cle()) {
    if (!parEleve.has(eleve)) parEleve.set(eleve, relire(eleve));
    return parEleve.get(eleve);
  }

  function memoriser() {
    const sim = lire();
    const garder = CD.reglage("simulateur", "memoriser") && compter(sim) > 0;
    CD.ecrireMemoire(MEMOIRE + notes.cle(), garder ? { ...sim, modifiees: [...sim.modifiees], coefs: [...sim.coefs] } : null);
  }

  /** Après un ajout ou une modification : le résultat doit se voir. */
  const montrer = () => {
    memoriser();
    CD.activerSimulations(true);
  };

  /** Simulations à mêler aux vraies notes de cet élève, au format du site. `nombre` : zéro si rien ne change. */
  CD.simulationsPour = (eleve) => {
    const sim = actives() ? lire(eleve) : AUCUNE;
    return { ...sim, nombre: compter(sim) };
  };

  /** `nombre` : notes et matières simulées, vraies notes modifiées, toutes périodes comprises, même cachées. */
  CD.lireSimulations = () => ({ actives: actives(), nombre: compter(lire()) });

  /** Montre les simulations, ou les vraies notes sans perdre les simulations. */
  CD.activerSimulations = (voulu) => {
    montrees = voulu;
    notes.actualiser();
  };

  /** Efface toutes les simulations de l'élève, dans toutes les périodes. */
  CD.effacerSimulations = () => {
    parEleve.set(notes.cle(), vide());
    montrer();
  };

  /* ── Notes au format du site ── */

  const texte = (v) => (v == null ? "" : String(v));
  const decimal = (v) => (v == null ? "" : CD.formater(v));

  // Champ de l'API → champ du site et format attendu.
  const CHAMPS = {
    titre: ["devoir", texte],
    type: ["typeDevoir", texte],
    valeur: ["valeur", decimal],
    sur: ["noteSur", texte],
    coef: ["coef", texte],
    date: ["date", texte],
    commentaire: ["commentaire", texte],
    nonSignificatif: ["nonSignificatif", Boolean],
    moyenneClasse: ["moyenneClasse", decimal],
    minClasse: ["minClasse", decimal],
    maxClasse: ["maxClasse", decimal],
  };

  /** Traduit les champs donnés, et seulement eux, au format du site. */
  function versSite(champs) {
    const note = {};
    for (const [nom, valeur] of Object.entries(champs)) {
      if (!CHAMPS[nom]) throw new Error(`Champ de note inconnu : ${nom}`);
      const [champ, convertir] = CHAMPS[nom];
      note[champ] = convertir(valeur);
    }
    // Une valeur chiffrée remplace Abs, Disp ou une lettre.
    if ("valeur" in champs) Object.assign(note, { enLettre: false, valeurisee: false });
    return note;
  }

  /** Aujourd'hui, ramené dans la période affichée. */
  CD.dateParDefaut = () => {
    const { dateDebut, dateFin } = notes.periode();
    const jour = CD.iso(new Date());
    if (dateDebut && jour < dateDebut) return dateDebut;
    return dateFin && jour > dateFin ? dateFin : jour;
  };

  /* ── Modifications ── */

  /**
   * Ajoute une note à la période affichée.
   * @param {string} cleMatiere - `cle` d'une matière de `CD.lireNotes()`.
   * @param {object} champs - `valeur`, et au choix `sur`, `coef`, `titre`, `type`, `date` (AAAA-MM-JJ),
   *   `commentaire`, `nonSignificatif`, `moyenneClasse`, `minClasse`, `maxClasse`.
   */
  CD.ajouterNote = (cleMatiere, champs) => {
    const periode = notes.periode();
    const [codeMatiere, codeSousMatiere] = cleMatiere.split("|");
    const releve = periode.idPeriode.indexOf("R") === 4; // relevé : une partie de trimestre
    lire().notes.push({
      devoir: "Note simulée",
      codePeriode: releve ? periode.idPeriode.slice(0, 4) : periode.idPeriode,
      codeMatiere,
      codeSousMatiere,
      libelleMatiere: "",
      typeDevoir: "",
      noteSur: "20",
      coef: "1",
      date: CD.dateParDefaut(),
      dateSaisie: "",
      nonSignificatif: false,
      moyenneClasse: "",
      elementsProgramme: [],
      ...versSite(champs),
      id: prochainId--,
    });
    montrer();
  };

  /** Change une note, vraie ou simulée : seuls les champs donnés changent. `id` vient de `CD.lireNotes()`. */
  CD.modifierNote = (id, champs) => {
    const sim = lire();
    const changements = versSite(champs);
    if (id < 0) sim.notes = sim.notes.map((n) => (n.id === id ? { ...n, ...changements } : n));
    else sim.modifiees.set(id, { ...sim.modifiees.get(id), ...changements });
    montrer();
  };

  /** Supprime une note simulée, ou rend sa valeur d'origine à une vraie note. */
  CD.retirerNote = (id) => {
    const sim = lire();
    sim.notes = sim.notes.filter((n) => n.id !== id);
    sim.modifiees.delete(id);
    montrer();
  };

  /** Change le coefficient d'une matière dans toutes les périodes. `null` rend celui du site. */
  CD.modifierCoef = (cleMatiere, coef) => {
    const { coefs } = lire();
    if (coef === null) coefs.delete(cleMatiere);
    else if (coef >= 0) coefs.set(cleMatiere, coef);
    else throw new Error(`Coefficient invalide : ${coef}`);
    montrer();
  };

  /**
   * Ajoute une matière à toutes les périodes de l'élève.
   * Avec `parent`, c'est une sous-matière native : même `codeMatiere` que sa mère, `codeSousMatiere` propre.
   * @param {{ nom: string, coef?: number, parent?: string }} matiere - `parent` : `cle` de la matière mère.
   */
  CD.ajouterMatiere = ({ nom, coef = 1, parent }) => {
    const id = prochainId--;
    lire().matieres.push({
      id,
      mere: parent,
      discipline: nom,
      codeMatiere: parent ? parent.split("|")[0] : `CD${id}`,
      codeSousMatiere: parent ? `CD${id}` : "",
      coef,
      sousMatiere: Boolean(parent),
      groupeMatiere: false,
      idGroupeMatiere: 0,
      option: 0,
      effectif: 0,
      rang: 0,
      moyenne: "",
      professeurs: [],
      appreciations: [],
    });
    montrer();
  };

  /** Supprime une matière simulée, ses sous-matières et leurs notes, dans toutes les périodes. */
  CD.retirerMatiere = (cleMatiere) => {
    const sim = lire();
    const retirees = sim.matieres.filter((m) => [CD.cleMatiere(m), m.mere].includes(cleMatiere));
    const cles = retirees.map(CD.cleMatiere);
    sim.matieres = sim.matieres.filter((m) => !retirees.includes(m));
    sim.notes = sim.notes.filter((n) => !cles.includes(CD.cleMatiere(n)));
    cles.forEach((c) => sim.coefs.delete(c));
    montrer();
  };
})();
