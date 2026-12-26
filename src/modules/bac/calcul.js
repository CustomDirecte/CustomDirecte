/**
 * @fileOverview Règles du bac (sessions 2027 et 2028) et calcul du résultat. Aucun accès au site.
 * Source : education.gouv.fr, « Comment calculer votre note au baccalauréat ».
 */

(() => {
  // [identifiant, matière, coefficient]. Total : 100.
  const CONTINU_TERMINALE = (sciences) => [
    ["hg-t", "Histoire-géographie", 3], ["lva-t", "Langue vivante A", 3], ["lvb-t", "Langue vivante B", 3], sciences,
    ["eps-t", "Éducation physique et sportive", 6], ["emc-t", "Enseignement moral et civique", 1],
  ];
  const CONTINU_PREMIERE = (sciences) => [
    ["hg-p", "Histoire-géographie", 3], ["lva-p", "Langue vivante A", 3], ["lvb-p", "Langue vivante B", 3], sciences,
    ["emc-p", "Enseignement moral et civique", 1], ["specialite-p", "Spécialité abandonnée", 8],
  ];
  const ANTICIPEES = [["francais-ecrit", "Français écrit", 5], ["francais-oral", "Français oral", 5], ["maths-anticipees", "Mathématiques anticipées", 2]];

  const SERIES = {
    STMG: ["Droit et économie", "Management, sciences de gestion et numérique"],
    ST2S: ["Chimie, biologie et physiopathologie humaines", "Sciences et techniques sanitaires et sociales"],
    STI2D: ["Physique-chimie et mathématiques", "Ingénierie, innovation et développement durable"],
    STL: ["Physique-chimie et mathématiques", "Biochimie-biologie-biotechnologie ou SPCL"],
    STD2A: ["Analyse et méthodes en design", "Conception et création en design et métiers d'art"],
    STHR: ["Économie-gestion hôtelière", "Sciences et technologies culinaires et des services"],
    S2TMD: ["Culture et sciences artistiques", "Pratique artistique"],
  };

  const OPTIONS = {
    cycle: { texte: "Option suivie deux ans", coef: 4 },
    annee: { texte: "Option suivie un an", coef: 2 },
    lca: { texte: "Latin ou grec, en plus", coef: 4 },
  };

  const PALIERS = [
    { min: 0, texte: "Ajourné", code: "ajourne" },
    { min: 8, texte: "Rattrapage possible", code: "rattrapage" },
    { min: 10, texte: "Admis", code: "admis" },
    { min: 12, texte: "Mention assez bien", code: "ab" },
    { min: 14, texte: "Mention bien", code: "bien" },
    { min: 16, texte: "Mention très bien", code: "tb" },
    { min: 18, texte: "Très bien, avec félicitations", code: "felicitations" },
  ];

  const DEPART = { voie: "generale", serie: "STMG", periodes: 0, notes: {}, options: [] };

  /** Groupes de matières de cette voie. `continu` : contrôle continu, que l'on peut découper par période.
   *  `finales` : examens de fin d'année, jamais associés à une matière du relevé. */
  function groupes({ voie, serie }) {
    const generale = voie === "generale";
    const sciences = (annee) => (generale ? [`sciences-${annee}`, "Enseignement scientifique", 3] : [`maths-${annee}`, "Mathématiques", 3]);
    const [specialite1, specialite2] = generale ? ["Spécialité 1", "Spécialité 2"] : SERIES[serie];
    return [
      { titre: "Contrôle continu", annee: "premiere", continu: true, lignes: CONTINU_PREMIERE(sciences("p")) },
      { titre: "Contrôle continu", annee: "terminale", continu: true, lignes: CONTINU_TERMINALE(sciences("t")) },
      { titre: "Épreuves anticipées", annee: "premiere", lignes: ANTICIPEES },
      { titre: "Épreuves finales", annee: "terminale", finales: true, lignes: [
        ["specialite-1", specialite1, 16], ["specialite-2", specialite2, 16],
        ["philosophie", "Philosophie", generale ? 8 : 4], ["grand-oral", "Grand oral", generale ? 8 : 12],
      ] },
    ].map((g) => ({ ...g, lignes: g.lignes.map(([id, nom, coef]) => ({ id, nom, coef })) }));
  }

  const noteValide = (v) => {
    const n = CD.nombre(v);
    return n !== null && n >= 0 && n <= 20 ? n : null;
  };

  /** Cases à remplir pour une matière : une seule, ou une par trimestre ou semestre. */
  const cases = (etat, groupe, id) => (
    groupe.continu && etat.periodes ? Array.from({ length: etat.periodes }, (_, i) => `${id}:${etat.periodes}:${i + 1}`) : [id]
  );

  /** Note d'une matière : la moyenne de ses cases remplies, ou null. */
  function noteDe(etat, groupe, id) {
    const notes = cases(etat, groupe, id).map((c) => noteValide(etat.notes[c])).filter((n) => n !== null);
    return notes.length ? notes.reduce((s, n) => s + n, 0) / notes.length : null;
  }

  /**
   * Vrai si cette case ne bougera plus : un trimestre terminé, ou la première quand on est en terminale.
   * Les épreuves finales, elles, restent toujours à jouer.
   * @param {{ annee: string, finies: number, sur: number }|null} moment - Périodes terminées cette année. null : on ne sait pas, tout peut bouger.
   */
  function estJouee({ moment, periodes }, groupe, i) {
    if (!moment || groupe.finales) return false;
    if (groupe.annee !== moment.annee) return groupe.annee === "premiere";
    return groupe.continu && i < Math.floor(moment.finies / moment.sur * (periodes || 1));
  }

  function calculer(etat) {
    // Une portion par case : avec un trimestre sur trois, les deux autres comptent encore.
    const portions = groupes(etat).flatMap((g) => g.lignes.flatMap((l) => {
      const toutes = cases(etat, g, l.id);
      return toutes.map((c, i) => ({ poids: l.coef / toutes.length, note: noteValide(etat.notes[c]), jouee: estJouee(etat, g, i), ligne: l.id, coef: l.coef }));
    }));
    for (const o of etat.options) {
      const { coef } = OPTIONS[o.type];
      portions.push({ poids: coef, note: noteValide(etat.notes[o.id]), jouee: false, ligne: o.id, coef });
    }
    const somme = (liste, valeur) => Number(liste.reduce((s, x) => s + valeur(x), 0).toFixed(9));
    const poids = (liste) => somme(liste, (p) => p.poids);
    const points = (liste) => somme(liste, (p) => p.poids * p.note);
    const remplies = portions.filter((p) => p.note !== null);
    const total = poids(portions);

    // Moyenne actuelle : chaque matière notée compte avec tout son coefficient, même s'il lui manque un trimestre.
    const lignes = [...Map.groupBy(remplies, (p) => p.ligne).values()].map((l) => ({ coef: l[0].coef, note: points(l) / poids(l) }));
    const moyenne = lignes.length ? somme(lignes, (l) => l.note * l.coef) / somme(lignes, (l) => l.coef) : null;
    // Jamais arrondi au-dessus : 9,996 ne fait pas 10.
    const tronquer = (n) => Math.floor(Number((n * 100).toFixed(6))) / 100;
    const affichee = moyenne === null ? null : tronquer(moyenne);

    // Ce qui est joué ne bouge plus. Une note passée qu'on n'a pas compte comme la moyenne actuelle.
    const jouees = moyenne === null ? [] : portions.filter((p) => p.jouee);
    const acquis = points(jouees.map((p) => ({ ...p, note: p.note ?? moyenne })));
    const enJeu = Number((total - poids(jouees)).toFixed(9));
    const mobiles = remplies.filter((p) => !p.jouee);
    return {
      moyenne: affichee,
      palier: affichee === null ? null : palierDe(affichee),
      total,
      faits: poids(remplies),
      enJeu,
      // Niveau actuel dans ce qui peut encore bouger, trimestre en cours compris.
      niveau: mobiles.length ? Number((points(mobiles) / poids(mobiles)).toFixed(6)) : moyenne,
      // Résultat avec 20 à tout ce qui est encore en jeu.
      maximum: tronquer((acquis + 20 * enJeu) / total),
      // Moyenne à viser sur ce qui est encore en jeu, pour chaque palier.
      objectifs: PALIERS.filter((p) => p.min >= 10).map((p) => {
        const besoin = Math.max(0, Math.ceil(Number(((p.min * total - acquis) / enJeu * 100).toFixed(6))) / 100);
        return { ...p, besoin, etat: besoin <= 0 ? "atteint" : besoin <= 20 ? "possible" : "impossible" };
      }),
    };
  }

  /** Objectif suivi : celui que l'élève a choisi, sinon le palier juste au-dessus de sa moyenne, ou le plus haut encore à sa portée. */
  function objectifVise({ moyenne, objectifs }, vise) {
    const auDessus = (note) => objectifs.find((o) => o.min > note && o.etat === "possible");
    return objectifs.find((o) => o.min === vise)
      ?? auDessus(moyenne ?? 10)
      ?? objectifs.findLast((o) => o.etat !== "impossible")
      ?? objectifs[0];
  }

  const palierDe = (note) => PALIERS.findLast((p) => note >= p.min);

  CD.bac = { palierDe, SERIES, OPTIONS, PALIERS, DEPART, groupes, cases, noteDe, noteValide, estJouee, calculer, objectifVise };
})();
