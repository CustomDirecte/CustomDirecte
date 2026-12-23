/**
 * @fileOverview Calcul des moyennes. Aucun accès au site : des données en entrée, des nombres en sortie.
 * Tourne dans le monde de la page, avec les autres scripts du manifeste. `CD` est leur seul global.
 */

var CD = {};

/** "14,5" → 14.5. Renvoie null pour "Abs", "Disp", "", etc. */
CD.nombre = (texte) => {
  const t = String(texte ?? "").trim().replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

/** Arrondi au centième, comme EcoleDirecte : 13.335 → 13.34. Le premier arrondi efface les erreurs binaires. */
CD.arrondir = (n) => Math.round(Number((n * 100).toFixed(6))) / 100;

/** 14.5 → "14,5" (deux décimales au plus). */
CD.formater = (n) => String(CD.arrondir(n)).replace(".", ",");

/**
 * Moyenne pondérée, arrondie au centième.
 * @param {{ valeur: number, coef: number }[]} elements
 * @returns {number|null} null si rien ne compte.
 */
CD.ponderer = (elements) => {
  const poids = elements.reduce((s, e) => s + e.coef, 0);
  return poids > 0 ? CD.arrondir(elements.reduce((s, e) => s + e.valeur * e.coef, 0) / poids) : null;
};

/**
 * Moyenne de plusieurs matières. Ne comptent pas : celles sans moyenne ou de coefficient 0.
 * Si tous les coefficients sont à 0, l'établissement ne s'en sert pas : chaque matière compte autant.
 *
 * Matière en option (`option: 10`) : seuls ses points au-dessus de 10 s'ajoutent, sans augmenter le total
 * des coefficients. Seule, elle compte comme une matière normale.
 * @param {{ moyenne: number|null, coef: number, option?: number }[]} matieres
 */
CD.moyenneMatieres = (matieres) => {
  const notees = matieres.filter((m) => m.moyenne !== null);
  const options = notees.filter((m) => m.option > 0);
  const normales = notees.filter((m) => !options.includes(m));
  const base = normales.length ? normales : options;
  const bonus = normales.length ? options : [];

  const sansCoef = base.every((m) => !m.coef);
  const coef = (m) => (sansCoef ? 1 : m.coef);
  const poids = base.reduce((s, m) => s + coef(m), 0);
  if (!poids) return null;
  const points = base.reduce((s, m) => s + m.moyenne * coef(m), 0)
    + bonus.reduce((s, m) => s + Math.max(0, m.moyenne - m.option) * coef(m), 0);
  return CD.arrondir(points / poids);
};

/**
 * Remplit `moyenne` sur chaque matière.
 * Une matière prend la moyenne de ses sous-matières (les lignes qui la suivent).
 * Si elle a aussi ses propres notes, elles comptent ensemble comme une sous-matière de coefficient 1.
 * @param {{ coef: number, sousMatiere: boolean, notes: { ramenee: number|null, coef: number }[], moyenne?: number|null }[]} matieres
 */
CD.calculerMoyennes = (matieres) => {
  for (const m of matieres) {
    m.moyenne = CD.ponderer(m.notes.filter((n) => n.ramenee !== null).map((n) => ({ valeur: n.ramenee, coef: n.coef })));
  }
  matieres.forEach((m, i) => {
    if (m.sousMatiere) return;
    const suivantes = matieres.slice(i + 1);
    const fin = suivantes.findIndex((s) => !s.sousMatiere);
    const sousMatieres = fin < 0 ? suivantes : suivantes.slice(0, fin);
    if (sousMatieres.every((s) => s.moyenne === null)) return;
    m.moyenne = CD.moyenneMatieres([...sousMatieres, { moyenne: m.moyenne, coef: 1 }]);
  });
};
