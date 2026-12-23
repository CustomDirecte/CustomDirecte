/**
 * @fileOverview Planning du site. Il charge les cours, avec son cache et ses agendas ; on lit ce qu'il a reçu.
 */

CD.site.emploiDuTemps = (() => {
  const SEMAINE = "week";
  const QUOI = "Emploi du temps";
  const surCours = [];
  const surClic = [];
  const plannings = new WeakMap(); // composant → planning

  const creerPlanning = (composant) => {
    const { schedulerService: service } = composant;
    return {
      /** Élément qui contient le planning du site. */
      cadre: composant.schedulerContainer.nativeElement.parentElement,
      get idEleve() { return composant.idEntity; },
      get estEleve() { return composant.typeEntity === "E"; },
      get droits() { return CD.site.cahier.lireDroits(composant.authStore.currentUser, composant.idEntity); },
      /** Premier jour de la semaine affichée par le site, ou null s'il montre un jour ou un mois. */
      get semaine() {
        const { mode, min_date: debut } = service.schedulerCurrent.getState();
        return mode === SEMAINE && debut ? debut : null;
      },
      /** Affiche une semaine. Le site demande les cours s'il ne les a pas. */
      ouvrirSemaine: (lundi) => CD.site.dedans(() => service.setCurrentView(lundi, SEMAINE)),
      /** Ouvre la fenêtre du site pour un cours. */
      ouvrirCours: (id) => CD.site.dedans(() => composant.displayModalEvent(id)),
      /** À appeler quand le planning redevient visible : caché, il n'avait pas de dimensions. */
      redimensionner: () => CD.site.dedans(() => service.schedulerCurrent.setSizes?.()),
      surRetrait: (fn) => CD.surRetrait(composant, fn),
    };
  };

  const lire = (composant) => {
    if (!plannings.has(composant)) plannings.set(composant, creerPlanning(composant));
    return plannings.get(composant);
  };

  if (CD.extensionActive) {
    CD.site.composant("emploiDuTemps", QUOI, ({ exiger, apres }) => {
      exiger("displayModalEvent");
      // Appelée par le site chaque fois que les cours affichés changent.
      apres("updateScheduler", (composant) => {
        for (const { recevoir, abandonner } of surCours) {
          const planning = lire(composant);
          try {
            recevoir(planning, composant.schedulerService.tabEvenements ?? []);
          } catch (erreur) {
            CD.mettreEnPause(QUOI, erreur);
            abandonner(planning);
          }
        }
      });
      apres("onTemplateReady", (composant) => {
        const { schedulerService: service } = composant;
        let attente;
        // Un double clic ouvre la fenêtre du site : on lui laisse la place.
        service.attachEvent("onClick", (id) => {
          clearTimeout(attente);
          const cours = service.schedulerCurrent.getEvent(id);
          if (cours) attente = setTimeout(() => surClic.forEach((fn) => fn(lire(composant), cours)), 250);
          return true;
        });
        service.attachEvent("onDblClick", () => { clearTimeout(attente); return true; });
      });
    });
  }

  return {
    /**
     * `recevoir(planning, cours)` à chaque changement des cours affichés, au format du site.
     * S'il échoue, `abandonner(planning)` doit rendre au site son affichage.
     */
    surCours: (choix) => { surCours.push(choix); },
    /** `fn(planning, cours)` au clic sur un cours du planning du site. */
    surClic: (fn) => { surClic.push(fn); },
  };
})();
