/**
 * @fileOverview Interprétation des notes : séries, tendances, influence, objectifs.
 * Aucun accès au site : reçoit les données de `CD.lireNotes()`, renvoie des nombres.
 */

(() => {
  const FAITS = {
    parfaite: { icone: "star", texte: "Note maximale" },
    meilleureClasse: { icone: "trophy", texte: "Meilleure note de la classe" },
    dessusClasse: { icone: "user", texte: "Au-dessus de la moyenne de la classe" },
    record: { icone: "target", texte: "Ta meilleure note dans cette matière" },
    hausse: { icone: "trending-up", texte: "A fait monter ta moyenne générale" },
  };
  CD.FAITS = FAITS;

  const principales = (matieres) => matieres.filter((m) => !m.sousMatiere);
  const compte = (n) => n.ramenee !== null && n.coef > 0;

  /** Moyennes telles qu'elles étaient avec seulement les notes de `presentes`. */
  function moyennesAvec(matieres, presentes) {
    const copies = matieres.map((m) => ({ ...m, notes: m.notes.filter((n) => presentes.has(n.id)) }));
    CD.calculerMoyennes(copies);
    return { matieres: copies, generale: CD.moyenneMatieres(principales(copies)) };
  }

  /**
   * Rejoue les notes dans l'ordre des dates.
   * Une note est « bonne » si elle vaut au moins la moyenne d'avant dans sa matière.
   * Première note d'une matière : au moins la moyenne générale. Toute première note : au moins 10.
   */
  function rejouer(matieres) {
    const notes = matieres.flatMap((m, ligne) => m.notes.map((n) => ({ ...n, ligne }))).filter(compte);
    // Dates masquées par l'établissement : l'ordre est inconnu.
    if (notes.some((n) => !n.date)) return null;
    notes.sort((a, b) => a.date.localeCompare(b.date));

    const presentes = new Set();
    let avant = moyennesAvec(matieres, presentes);
    return notes.map((note) => {
      presentes.add(note.id);
      const apres = moyennesAvec(matieres, presentes);
      const etape = {
        id: note.id,
        ligne: note.ligne,
        date: note.date,
        titre: note.titre,
        ramenee: note.ramenee,
        prolonge: note.ramenee >= (avant.matieres[note.ligne].moyenne ?? avant.generale ?? 10),
        ecart: avant.generale === null || apres.generale === null ? 0 : CD.arrondir(apres.generale - avant.generale),
        matiere: apres.matieres[note.ligne].moyenne,
        generale: apres.generale,
      };
      avant = apres;
      return etape;
    });
  }

  function compterSerie(etapes) {
    let actuelle = 0;
    let record = 0;
    for (const { prolonge } of etapes) {
      actuelle = prolonge ? actuelle + 1 : 0;
      record = Math.max(record, actuelle);
    }
    return { actuelle, record };
  }

  /**
   * Bonnes notes qui se suivent dans une matière.
   * @returns {Map<number, { etat: "encours"|"passee", place: "seule"|"debut"|"milieu"|"fin" }>}
   */
  function seriesDe(matiere, bonnes) {
    // Abs, Disp… n'interrompent pas une série, mais coupent la capsule.
    const morceaux = [];
    let morceau = null;
    let serie = 0;
    for (const note of matiere.notes) {
      if (!compte(note)) { morceau = null; continue; }
      if (!bonnes.get(note.id)) { morceau = null; serie++; continue; }
      if (!morceau) morceaux.push(morceau = { serie, ids: [] });
      morceau.ids.push(note.id);
    }
    // Le site range les notes de la plus ancienne à la plus récente, sauf réglage contraire.
    const datees = matiere.notes.filter(compte);
    const inverse = datees.length > 1 && datees[0].date > datees.at(-1).date;
    const encours = inverse ? 0 : serie;
    return new Map(morceaux.flatMap(({ serie: s, ids }) => ids.map((id, i) => [id, {
      etat: s === encours ? "encours" : "passee",
      place: ids.length === 1 ? "seule" : i === 0 ? "debut" : i === ids.length - 1 ? "fin" : "milieu",
    }])));
  }

  function faitsDe(note, matiere, etape) {
    if (note.ramenee === null) return [];
    const valeur = CD.nombre(note.valeur);
    const max = CD.nombre(note.maxClasse);
    const classe = CD.nombre(note.moyenneClasse);
    const autres = matiere.notes.filter((n) => n.id !== note.id && n.ramenee !== null);
    return Object.entries({
      parfaite: valeur >= CD.nombre(note.sur),
      meilleureClasse: max !== null && valeur >= max,
      dessusClasse: classe !== null && valeur > classe && !(max !== null && valeur >= max),
      record: autres.length > 0 && autres.every((n) => n.ramenee < note.ramenee),
      hausse: etape?.ecart > 0,
    }).filter(([, obtenu]) => obtenu).map(([nom]) => nom);
  }

  /** Points gagnés ou perdus sur la moyenne de l'ensemble à cause de chaque ligne. */
  function influences(lignes) {
    const total = CD.moyenneMatieres(lignes);
    return lignes.map((ligne) => {
      const sans = CD.moyenneMatieres(lignes.filter((l) => l !== ligne));
      if (ligne.moyenne === null || total === null || sans === null) return null;
      return CD.arrondir(total - sans);
    });
  }

  /** Ce que rapporte un point de plus dans chaque matière sur la moyenne générale. */
  function leviers(lignes) {
    const total = CD.moyenneMatieres(lignes);
    return lignes.filter((l) => l.moyenne !== null && l.moyenne <= 19).map((ligne) => ({
      matiere: ligne,
      gain: CD.arrondir(CD.moyenneMatieres(lignes.map((l) => (l === ligne ? { ...l, moyenne: l.moyenne + 1 } : l))) - total),
    })).filter((l) => l.gain > 0).sort((a, b) => b.gain - a.gain || a.matiere.moyenne - b.matiere.moyenne);
  }

  /** Écart type : à quel point les notes varient. */
  function ecartType(valeurs) {
    if (valeurs.length < 2) return null;
    const m = valeurs.reduce((s, v) => s + v, 0) / valeurs.length;
    return CD.arrondir(Math.sqrt(valeurs.reduce((s, v) => s + (v - m) ** 2, 0) / valeurs.length));
  }

  /** Moyenne des notes récentes moins celle des précédentes, ou null s'il y en a trop peu. */
  function tendanceDe(notes) {
    if (notes.length < 4) return null;
    const moitie = Math.min(3, Math.floor(notes.length / 2));
    const moyenne = (l) => l.reduce((s, n) => s + n.ramenee, 0) / l.length;
    return CD.arrondir(moyenne(notes.slice(-moitie)) - moyenne(notes.slice(0, -moitie)));
  }

  /** Matière où l'effort paie le plus : un point y compte, et il reste de la marge jusqu'à 20. */
  CD.choisirPriorite = (leviers) => leviers.reduce((a, b) => {
    const interet = ({ matiere, gain }) => gain * (20 - matiere.moyenne);
    return !a || interet(b) > interet(a) ? b : a;
  }, null);

  /** @param {{ matieres: object[], generale: object }} donnees - Résultat de `CD.lireNotes()`. */
  CD.analyser = ({ matieres }) => {
    const etapes = rejouer(matieres);
    const parNote = new Map(etapes?.map((e) => [e.id, e]));
    const bonnes = new Map(etapes?.map((e) => [e.id, e.prolonge]));
    const faits = new Map(matieres.flatMap((m) => m.notes.map((n) => [n.id, faitsDe(n, m, parNote.get(n.id))])));
    const series = new Map(etapes ? matieres.flatMap((m) => [...seriesDe(m, bonnes)]) : []);

    // Matières : effet sur la moyenne générale. Sous-matières : effet sur leur matière.
    const influence = new Map();
    const noter = (lignes) => influences(lignes).forEach((v, i) => influence.set(lignes[i].cle, v));
    noter(principales(matieres));
    let famille = [];
    for (const m of [...matieres, { sousMatiere: false }]) {
      if (m.sousMatiere) famille.push(m);
      else {
        if (famille.length) noter(famille);
        famille = [];
      }
    }

    // Une matière ne peut pas être à la fois un point fort et à renforcer.
    const classees = principales(matieres).filter((m) => m.moyenne !== null).sort((a, b) => b.moyenne - a.moyenne);
    const forts = classees.slice(0, 3);
    const faibles = classees.slice(3).slice(-3).reverse();
    const seule = classees.length > 1 && classees[0].moyenne > classees[1].moyenne;

    const notees = matieres.flatMap((m) => m.notes).filter(compte);
    return {
      etapes, faits, series, influence, classees, forts, faibles,
      serie: etapes && compterSerie(etapes),
      meilleure: seule ? classees[0] : null,
      leviers: leviers(principales(matieres)),
      tendance: etapes?.at(-1)?.ecart ?? null,
      nombre: notees.length,
      dispersion: ecartType(notees.map((n) => n.ramenee)),
      evolutions: etapes ? matieres.map((m, ligne) => ({ matiere: m, tendance: tendanceDe(etapes.filter((e) => e.ligne === ligne)) })).filter((e) => e.tendance !== null) : [],
    };
  };

  /**
   * Note à obtenir au prochain devoir pour atteindre `objectif` dans une matière.
   * @returns {number|null} Peut dépasser `sur` (impossible) ou être négative (déjà atteint). null : rien à calculer.
   */
  CD.noteNecessaire = (matiere, objectif, { coef = 1, sur = 20 } = {}) => {
    if (!(coef > 0) || !(sur > 0) || !Number.isFinite(objectif)) return null;
    const notes = matiere.notes.filter((n) => n.ramenee !== null);
    const poids = notes.reduce((s, n) => s + n.coef, 0);
    const points = notes.reduce((s, n) => s + n.ramenee * n.coef, 0);
    const surVingt = (objectif * (poids + coef) - points) / coef;
    // Arrondi au-dessus : la note affichée doit suffire.
    return Math.ceil(Number(((surVingt * sur) / 20 * 100).toFixed(6))) / 100;
  };
})();
