/**
 * @fileOverview Couleurs des cours : celle du site, une par matière, ou celle choisie par l'élève.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer } = CD;

  const PALETTE = ["#257de0", "#e8590c", "#0ca678", "#9c36b5", "#d6336c", "#5c940d", "#1098ad", "#6741d9", "#c08000", "#c92a2a", "#3b5bdb", "#868e96"];

  /** Même matière, même couleur, quelle que soit la semaine. */
  CD.couleurCours = (cours) => {
    const choisie = CD.reglage("edt", "choisies")[cours.code];
    if (choisie) return choisie;
    const mode = CD.reglage("edt", "couleurs");
    if (mode === "site" && cours.couleur) return cours.couleur;
    if (mode === "unie") return null;
    let h = 0;
    for (const c of cours.code || cours.titre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
  };

  /** Choix de la couleur d'une matière, dans la fiche de cours. */
  CD.creerCouleurCours = (cours) => {
    if (!CD.actif("edt") || !cours.code) return null;
    const definir = (couleur) => {
      const { [cours.code]: _, ...reste } = CD.reglage("edt", "choisies");
      CD.regler("edt", { choisies: couleur ? { ...reste, [cours.code]: couleur } : reste });
    };
    const selecteur = CD.creerSelecteurCouleur({
      nom: `Couleur : ${cours.titre}`, valeur: CD.couleurCours(cours) ?? "#475569", changer: (c) => { definir(c); selecteur.montrer(c); },
      origine: () => { definir(null); selecteur.montrer(CD.couleurCours(cours) ?? "#475569", false); },
    });
    selecteur.montrer(CD.couleurCours(cours) ?? "#475569", Boolean(CD.reglage("edt", "choisies")[cours.code]));
    return creer("section", {}, creer("h3", { textContent: "Couleur dans l'emploi du temps" }), selecteur.element);
  };

  /** Réglage « Couleurs choisies » : combien, et comment les oublier. */
  CD.ECRANS_LIBRES.couleursCours = () => {
    const texte = creer("span");
    const effacer = CD.creerAction("Tout remettre", () => CD.regler("edt", { choisies: null }), "btn-sm btn-outline-primary");
    const element = creer("div", { className: "cd-reglage" }, texte, effacer);
    element.dataset.recherche = "couleurs choisies des cours";
    const actualiser = () => {
      const n = Object.keys(CD.reglage("edt", "choisies")).length;
      element.dataset.masque = String(!n);
      texte.textContent = `${n} matière${n > 1 ? "s ont" : " a"} une couleur choisie`;
    };
    actualiser();
    return { element, actualiser };
  };
})();
