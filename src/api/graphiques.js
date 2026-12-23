/**
 * @fileOverview Graphiques du site (Highcharts) : on change leurs options juste avant le dessin.
 */

CD.site.graphiques = (() => {
  let presenter = null;
  let nettoyer = null;
  const affiches = new Set();

  const lire = (composant) => ({ options: composant.options, element: composant.el.nativeElement, Highcharts: composant.Highcharts });

  if (CD.extensionActive) {
    CD.site.composant("graphique", "Graphiques plus lisibles", ({ exiger, avant, autour }) => {
      exiger("wrappedUpdateOrCreateChart");
      autour("updateOrCreateChart", (composant, args, suite) => {
        affiches.add(composant);
        if (!presenter) return suite();
        const origine = composant.options;
        try {
          composant.options = presenter(lire(composant)) ?? origine;
          return suite();
        } catch (erreur) {
          // Le graphique du site plutôt qu'un cadre vide.
          CD.signaler(erreur);
          nettoyer(composant.el.nativeElement);
          composant.options = origine;
          composant.chart = null;
          return suite();
        } finally {
          composant.options = origine;
        }
      });
      // Vue par Angular seulement si le composant n'a pas encore été affiché ; sinon `redessiner` l'oublie.
      avant("ngOnDestroy", (composant) => { affiches.delete(composant); });
    });
  }

  return {
    /**
     * @param {(graphique: { options: object, element: HTMLElement, Highcharts: object }) => object | null} fn - Renvoie
     *   les options à dessiner, ou null pour garder celles du site.
     * @param {(element: HTMLElement) => void} rendre - Retire de l'élément ce que `fn` y a mis, si le dessin échoue.
     */
    presenterAvec(fn, rendre) { presenter = fn; nettoyer = rendre; },

    /** Dessine à neuf les graphiques affichés. `styledMode` se choisit à la création : les mettre à jour ne suffit pas. */
    redessiner() {
      for (const composant of affiches) {
        if (!composant.el.nativeElement.isConnected) { affiches.delete(composant); continue; }
        composant.chart?.destroy();
        composant.chart = null;
        composant.wrappedUpdateOrCreateChart();
      }
    },
  };
})();
