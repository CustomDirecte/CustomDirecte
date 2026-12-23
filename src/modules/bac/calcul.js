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

  function calculer(etat) {
    const lignes = groupes(etat).flatMap((g) => g.lignes.map((l) => ({ ...l, note: noteDe(etat, g, l.id) })));
    for (const o of etat.options) lignes.push({ id: o.id, coef: OPTIONS[o.type].coef, note: noteValide(etat.notes[o.id]) });
    const remplies = lignes.filter((l) => l.note !== null);
    const total = lignes.reduce((s, l) => s + l.coef, 0);
    const faits = remplies.reduce((s, l) => s + l.coef, 0);
    const points = remplies.reduce((s, l) => s + l.note * l.coef, 0);
    const moyenne = faits ? points / faits : null;
    // Jamais arrondi au-dessus : 9,996 ne fait pas 10.
    const tronquer = (n) => Math.floor(Number((n * 100).toFixed(6))) / 100;
    const affichee = moyenne === null ? null : tronquer(moyenne);
    const reste = total - faits;
    return {
      moyenne: affichee,
      palier: affichee === null ? null : palierDe(affichee),
      total,
      faits,
      // Moyenne à tenir sur ce qui reste pour atteindre chaque palier.
      objectifs: PALIERS.filter((p) => p.min >= 10).map((p) => {
        const besoin = reste ? Math.ceil(Number(((p.min * total - points) / reste * 100).toFixed(6))) / 100 : null;
        const atteint = p.min * total <= points + 1e-9;
        return { ...p, besoin, etat: atteint ? "atteint" : reste && besoin <= 20 ? "possible" : "impossible" };
      }),
    };
  }

  const palierDe = (note) => PALIERS.findLast((p) => note >= p.min);

  CD.bac = { palierDe, SERIES, OPTIONS, PALIERS, DEPART, groupes, cases, noteDe, noteValide, calculer };
})();
