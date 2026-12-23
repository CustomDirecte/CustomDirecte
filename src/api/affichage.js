/**
 * @fileOverview « Après l'affichage » : le site a fini de dessiner, on peut compléter sa page.
 */

(() => {
  const programmees = new Set();

  /** Appelle `fn` une fois l'affichage en cours terminé. Demandée plusieurs fois d'ici là, elle ne passe qu'une fois. */
  CD.site.apresAffichage = (fn, ...args) => {
    if (programmees.has(fn)) return;
    programmees.add(fn);
    // Hors d'Angular, sinon le minuteur relancerait l'affichage en boucle.
    CD.site.dehors(() => setTimeout(() => {
      programmees.delete(fn);
      try {
        fn(...args);
      } catch (erreur) {
        CD.signaler(erreur);
      }
    }));
  };

  /** Attend qu'une valeur existe, dix secondes au plus. */
  CD.site.guetter = async (lire) => {
    for (let i = 0; i < 200; i++) {
      const valeur = lire();
      if (valeur) return valeur;
      await new Promise((suite) => setTimeout(suite, 50));
    }
    return null;
  };
})();
