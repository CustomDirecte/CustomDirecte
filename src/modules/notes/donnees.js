/**
 * @fileOverview Données des notes : complète la réponse du site avec nos moyennes et les simulations.
 *
 * Entrée : la réponse d'EcoleDirecte (voir api/notes.js). Sortie : la même, complétée, que le site affiche ; et
 * `CD.lireNotes()`, les mêmes données plus simples à lire, pour nos tableaux et nos analyses.
 * Une valeur masquée par l'établissement est vidée d'abord : elle n'apparaît nulle part.
 */

(() => {
  if (!CD.extensionActive) return;
  const { notes } = CD.site;
  let resultats = new Map(); // idPeriode → données de la période

  /** Clé d'une matière, ou de celle d'une note : le site recrée ses objets, on ne garde pas de référence. */
  const cle = ({ codeMatiere, codeSousMatiere }) => `${codeMatiere}|${codeSousMatiere}`;
  CD.cleMatiere = cle;

  /* ── Lecture ── */

  function lireNote(note, parametrage, simulee) {
    const valeur = CD.nombre(note.valeur);
    const sur = CD.nombre(note.noteSur);
    const compte = valeur !== null && sur > 0 && !note.enLettre && !note.nonSignificatif;
    return {
      id: note.id,
      titre: note.devoir,
      type: note.typeDevoir,
      valeur: note.valeur,
      sur: note.noteSur,
      coef: CD.nombre(note.coef) ?? 1,
      date: parametrage.dateDevoir || simulee ? note.date : "",
      saisie: note.dateSaisie ?? "",
      commentaire: note.commentaire ?? "",
      nonSignificatif: Boolean(note.nonSignificatif),
      moyenneClasse: note.moyenneClasse ?? "",
      minClasse: note.minClasse ?? "",
      maxClasse: note.maxClasse ?? "",
      simulee,
      ramenee: compte ? CD.arrondir((valeur / sur) * (CD.nombre(parametrage.moyenneSur) || 20)) : null,
    };
  }

  function lireMatiere(discipline, siennes, parametrage, coefs) {
    const simulee = discipline.id < 0;
    const coefVisible = parametrage.colonneCoefficientMatiere || parametrage.moyenneCoefMatiere || simulee;
    return {
      nom: nommer(discipline.discipline),
      cle: cle(discipline),
      coef: coefs.get(cle(discipline)) ?? (coefVisible ? CD.nombre(discipline.coef) ?? 1 : 1),
      coefModifie: coefs.has(cle(discipline)),
      option: CD.nombre(discipline.option) ?? 0,
      groupe: discipline.idGroupeMatiere,
      sousMatiere: discipline.sousMatiere,
      decomposee: false,
      simulee,
      modifiee: siennes.some((n) => n.simulee),
      notes: siennes,
    };
  }

  /* ── Affichages au choix ── */

  // Réglages du module « Moyennes » → noms dans `parametrage`.
  // `etablissement` : donnée du serveur, on peut la cacher mais pas la révéler.
  const AFFICHAGES = {
    colonne: { reglages: ["moyenneEleveDansNotes"] },
    generale: { reglages: ["moyenneGenerale"] },
    onglet: { reglages: [] },
    graphiques: { reglages: ["moyenneGraphique"] },
    classe: { reglages: ["moyenneClasse"], etablissement: true },
    // Ensemble : le graphique du site les dessine d'un seul trait.
    extremes: { reglages: ["moyenneMin", "moyenneMax"], etablissement: true },
    rang: { reglages: ["moyenneRang"], etablissement: true },
  };

  CD.module({
    id: "moyennes",
    groupe: "notes",
    nom: "Moyennes toujours visibles",
    mots: "calcul afficher classe rang",
    reglages: [
      { nom: "colonne", type: "oui", libelle: "Moyennes dans Évaluations", defaut: true },
      { nom: "generale", type: "oui", libelle: "Moyenne générale", defaut: true },
      { nom: "onglet", type: "oui", libelle: "Onglet Moyennes", defaut: true },
      { nom: "graphiques", type: "oui", libelle: "Onglet Graphiques", defaut: true },
      { nom: "classe", type: "oui", libelle: "Moyenne de la classe", defaut: true, etablissement: true },
      { nom: "extremes", type: "oui", libelle: "Moyennes min et max de la classe", defaut: true, etablissement: true },
      { nom: "rang", type: "oui", libelle: "Rang", defaut: true, etablissement: true },
    ],
    changer: () => notes.actualiser(),
  });

  const nommer = (nom) => (CD.actif("lecture") && CD.reglage("lecture", "noms") ? CD.nomLisible(nom) : nom);

  const affichageActif = (nom) => !CD.actif("moyennes") || CD.reglage("moyennes", nom);
  CD.affichageActif = affichageActif;

  const estAutorise = ({ etablissement }, reglage, parametrage) => (
    !etablissement || Boolean(parametrage.affichageMoyenne && parametrage[reglage])
  );

  /* ── Réponse complétée ── */

  /** Matières du site et matières simulées, chaque sous-matière à la suite de sa mère. */
  function listerDisciplines(periode, { matieres }) {
    const disciplines = [...periode.ensembleMatieres.disciplines];
    for (const { mere, ...matiere } of matieres) {
      let position = disciplines.length;
      if (mere) {
        position = disciplines.findIndex((d) => !d.groupeMatiere && cle(d) === mere) + 1;
        if (!position) continue; // matière mère absente de cette période
        while (disciplines[position]?.sousMatiere) position++;
      }
      disciplines.splice(position, 0, matiere);
    }
    return disciplines;
  }

  /** Choisit entre la moyenne officielle et notre calcul. */
  function choisir(ligne, officielle, visible) {
    const garder = Boolean(visible && officielle && !ligne.modifiee);
    if (garder) ligne.moyenne = CD.nombre(officielle);
    ligne.calculee = !garder && ligne.moyenne !== null;
    ligne.affichee = garder ? officielle : ligne.calculee ? CD.formater(ligne.moyenne) : "";
    return ligne;
  }

  // Le serveur envoie ces valeurs même quand l'établissement les masque : on les vide avant d'ouvrir les onglets.
  const SANS_CLASSE = { moyenneClasse: "", moyenneMin: "", moyenneMax: "" };
  const MATIERE_MASQUEE = { ...SANS_CLASSE, rang: "", position: undefined, appreciations: [], appreciationClasse: undefined };
  const PERIODE_MASQUEE = {
    ...SANS_CLASSE, rang: "", disciplinesSimulation: [], decisionDuConseil: "",
    appreciationPP: "", appreciationCE: "", appreciationVS: "", appreciationCN: "", appreciationGeneraleClasse: "",
  };

  /**
   * @param {object} regles - Règles du site : `notesDe` et `moyenneAffichable`.
   * @returns {{ periode: object, resultat: object }}
   */
  function completerPeriode(regles, parametrage, periode, sim, forcer) {
    const ensemble = periode.ensembleMatieres;
    const disciplines = listerDisciplines(periode, sim);

    const lignes = new Map(); // discipline → données
    let mere = null;
    for (const d of disciplines.filter((d) => !d.groupeMatiere)) {
      const siennes = regles.notesDe(periode, d)
        .map((n) => lireNote(n, parametrage, n.id < 0 || sim.modifiees.has(n.id)));
      const matiere = lireMatiere(d, siennes, parametrage, sim.coefs);
      lignes.set(d, matiere);
      if (!d.sousMatiere) mere = matiere;
      else if (mere) {
        mere.decomposee = true;
        mere.modifiee ||= matiere.modifiee || matiere.coefModifie;
      }
    }
    const matieres = [...lignes.values()];
    CD.calculerMoyennes(matieres);

    // Ce que l'établissement montre lui-même. Le reste est remplacé par notre calcul, jamais révélé.
    const affichable = regles.moyenneAffichable(periode);
    const ongletVisible = affichable && parametrage.affichageMoyenne;
    const visible = (affichable && parametrage.moyenneEleveDansNotes && !parametrage.affichagePositionMatiere)
      || (ongletVisible && parametrage.moyenneEleve && parametrage.moyenneEleveDansMoyenne);

    const valeurClasse = (objet, champ, nom) => (
      (ongletVisible && parametrage[champ] && affichageActif(nom) && objet[champ]) || ""
    );
    for (const [d, matiere] of lignes) {
      choisir(matiere, d.moyenne, visible);
      matiere.classe = valeurClasse(d, "moyenneClasse", "classe");
      matiere.min = valeurClasse(d, "moyenneMin", "extremes");
      matiere.max = valeurClasse(d, "moyenneMax", "extremes");
    }

    // Groupes et moyenne générale : à partir des moyennes affichées, pour qu'on retrouve le même résultat à la main.
    const principales = matieres.filter((m) => !m.sousMatiere);
    const resumer = (membres) => ({
      moyenne: CD.moyenneMatieres(membres),
      modifiee: membres.some((m) => m.modifiee || m.coefModifie),
    });
    for (const d of disciplines.filter((d) => d.groupeMatiere)) {
      lignes.set(d, choisir(resumer(principales.filter((m) => m.groupe === d.id)), d.moyenne, visible));
    }
    const generale = choisir(resumer(principales), ensemble.moyenneGenerale, visible && parametrage.moyenneGenerale);
    generale.classe = parametrage.moyenneGenerale ? valeurClasse(ensemble, "moyenneClasse", "classe") : "";

    return {
      periode: {
        ...periode,
        // Ne pas attendre le conseil de classe pour ouvrir les onglets.
        ...(forcer ? { moyNbreJoursApresConseil: -1 } : {}),
        ensembleMatieres: {
          ...ensemble,
          ...(ongletVisible ? {} : PERIODE_MASQUEE),
          ...(parametrage.moyenneGenerale ? {} : SANS_CLASSE),
          disciplines: disciplines.map((d) => ({
            ...d,
            discipline: nommer(d.discipline),
            // Le graphique du site lit toujours ces textes : il plante s'ils manquent.
            moyenneClasse: (parametrage.moyenneClasse && d.moyenneClasse) || "",
            moyenneMin: (parametrage.moyenneMin && d.moyenneMin) || "",
            moyenneMax: (parametrage.moyenneMax && d.moyenneMax) || "",
            ...(ongletVisible ? {} : MATIERE_MASQUEE),
            moyenne: lignes.get(d).affichee,
            ...(lignes.get(d).coefModifie ? { coef: lignes.get(d).coef } : {}),
          })),
          moyenneGenerale: generale.affichee,
          // « Moyennes calculées le… » ne vaut que pour les moyennes officielles.
          dateCalcul: visible && !generale.modifiee ? ensemble.dateCalcul : "",
        },
      },
      resultat: { id: periode.idPeriode, periode: periode.periode, debut: periode.dateDebut, finie: Boolean(periode.cloture || (periode.dateFin && periode.dateFin < CD.iso(new Date()))), annuelle: Boolean(periode.annuel), examen: Boolean(periode.examenBlanc), matieres, generale, lignes: disciplines.map((d) => lignes.get(d)) },
    };
  }

  /** Vide ce que l'établissement masque dans une vraie note, avant d'activer l'affichage de ces champs. */
  const masquer = (note, parametrage) => ({
    ...note,
    ...(parametrage.libelleDevoir ? {} : { devoir: "" }),
    ...(parametrage.typeDevoir ? {} : { typeDevoir: "" }),
    ...(parametrage.coefficientNote ? {} : { coef: "1" }),
    ...(parametrage.affichageMoyenneDevoir ? {} : { moyenneClasse: "", minClasse: "", maxClasse: "" }),
  });

  /** Réglages de l'établissement, avec les moyennes de l'élève et les champs des notes activés. */
  const activerAffichage = (parametrage) => ({
    ...parametrage,
    libelleDevoir: true,
    typeDevoir: true,
    coefficientNote: true,
    affichageMoyenneDevoir: true,
    affichageMoyenne: true,
    moyenneEleve: true,
    moyenneEleveDansMoyenne: true,
    ...Object.fromEntries(Object.entries(AFFICHAGES).flatMap(([nom, a]) => (
      a.reglages.map((r) => [r, affichageActif(nom) && estAutorise(a, r, parametrage)])
    ))),
    affichagePositionMatiere: false, // prendrait la place de la colonne des moyennes
    moyenneUniquementPeriodeCloture: false,
    moyennePeriodeAnnuelle: true,
    moyennePeriodeHorsP: true,
    moyennePeriodeReleve: true,
  });

  notes.completerAvec((data, { cle: eleve, appliquer }) => {
    resultats = new Map(); // en cas d'erreur, le site garde sa réponse et nos analyses restent vides
    const sim = CD.simulationsPour(eleve);
    const forcer = CD.actif("moyennes");
    const { parametrage } = data;
    const toutes = data.notes
      .map((n) => ({ ...(forcer ? masquer(n, parametrage) : n), ...sim.modifiees.get(n.id) }))
      .concat(sim.notes);
    const regles = appliquer(toutes);
    const completees = data.periodes.map((periode) => completerPeriode(regles, parametrage, periode, sim, forcer));
    resultats = new Map(completees.map(({ periode, resultat }) => [periode.idPeriode, resultat]));
    setTimeout(() => CD.actualiserBac?.()); // une fois la réponse enregistrée, quel que soit l'onglet affiché
    // Rien à changer : le site garde sa réponse, seule l'analyse se sert de nos calculs.
    if (!forcer && !sim.nombre && !CD.reglage("lecture", "noms")) return data;
    return { ...data, notes: toutes, parametrage: forcer ? activerAffichage(parametrage) : parametrage, periodes: completees.map((c) => c.periode) };
  });

  // Pas par `affichageMoyenne` : sans lui, le site vide aussi l'onglet Graphiques.
  notes.changerOnglets((onglets) => (affichageActif("onglet") ? onglets : onglets.filter((o) => o.id !== "Moyennes")));

  /* ── Lecture par les autres fichiers ── */

  /** Données d'une période, celle affichée par défaut. */
  CD.lireNotes = (idPeriode = notes.periode()?.idPeriode) => resultats.get(idPeriode) ?? null;

  /** Toutes les périodes affichables, dans l'ordre du site. */
  CD.lirePeriodes = () => [...resultats.values()];

  /** Appelle `fn(donnees, affichage)` après chaque affichage d'une zone de la page Notes : voir api/notes.js. */
  CD.surNotes = (zone, fn) => notes.surAffichage(zone, (affichage) => {
    const donnees = CD.lireNotes(affichage.idPeriode);
    if (donnees) fn(donnees, affichage);
    else CD.publier({ notes: null, probleme: "Notes non interceptées" });
  });

  /** Faux si l'établissement masque cette donnée : l'extension ne la révèle pas. Vrai tant qu'on ne sait pas. */
  CD.affichageAutorise = (nom) => {
    const affichage = AFFICHAGES[nom];
    const parametrage = notes.parametrage();
    return !parametrage || !affichage.reglages.length || affichage.reglages.some((r) => estAutorise(affichage, r, parametrage));
  };
})();
