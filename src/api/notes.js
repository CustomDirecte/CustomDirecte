/**
 * @fileOverview Page Notes du site.
 *
 * Le site construit toute la page (tableaux, moyennes, onglets, graphiques) avec une seule réponse, celle de
 * `notesService.eleveNotes()`. On lui en donne une copie complétée : il fait le reste, comme pour de vraies notes.
 * La réponse d'origine reste intacte et rien n'est envoyé à EcoleDirecte.
 */

CD.site.notes = (() => {
  const RECHARGER = "action:update-eleve-notes"; // évènement du site : relire les notes et tout redessiner
  const QUOI = "Notes et moyennes";
  let page = null; // composant affiché
  let source = null; // dernière réponse d'origine : { cle, data, Observable }
  let rejouer = false; // vrai : relire `source` au lieu d'appeler le serveur
  let completer = (data) => data;
  let detail = null;
  const onglets = [];
  const affichages = { page: [], evaluations: [], moyennes: [] };

  /** Règles du site, appliquées à d'autres notes que celles qu'il affiche. */
  const creerRegles = (composant, parametrage) => (notes) => {
    const copie = Object.create(composant, { notes: { value: { notes } }, noteParametrage: { value: parametrage } });
    return {
      notesDe: (periode, { codeMatiere, codeSousMatiere }) => copie.notesParPeriode(periode, codeMatiere, codeSousMatiere),
      moyenneAffichable: (periode) => copie.shouldIDisplayMoyenne(periode),
    };
  };

  function lire(composant, service, idEleve, annee = "", ...reste) {
    page = composant;
    const cle = `${idEleve}|${annee}${CD.demo ? "|demo" : ""}`; // la démo a ses propres simulations
    const passer = (data) => {
      if (!data?.parametrage || !Array.isArray(data.periodes) || !Array.isArray(data.notes)) return data;
      try {
        return completer(data, { cle, appliquer: creerRegles(composant, data.parametrage) });
      } catch (erreur) {
        CD.mettreEnPause(QUOI, erreur); // mieux vaut la page d'origine qu'une page vide
        return data;
      }
    };
    if (rejouer && source?.cle === cle) return CD.site.repondre(() => passer(source.data), source.Observable);
    const reponse = service.eleveNotes(idEleve, annee, ...reste);
    return CD.site.transformer(reponse, (data) => {
      source = { cle, data, Observable: reponse.constructor };
      return passer(data);
    });
  }

  const annoncer = (zone, composant) => affichages[zone].forEach((fn) => CD.site.apresAffichage(fn, composant));

  if (CD.extensionActive) {
    CD.site.composant("notes", QUOI, ({ exiger, apres, champ }) => {
      exiger("notesParPeriode", "shouldIDisplayMoyenne", "setSelectedPeriode", "isSelectedViewDisponible", "setSelectedView");
      // Appelées par le site à chaque affichage de la page.
      apres("getPeriodesTabs", (composant) => { annoncer("page", composant); });
      apres("getVuesTabs", (composant, liste) => onglets.reduce((l, fn) => fn(l), liste));
      // Le tableau caché sous le graphique attend toujours 4 colonnes : nom, élève, classe, [min, max].
      // Le site en oublie quand un réglage est désactivé, et plante.
      apres("updateGraph", (composant) => {
        const { moyenneClasse, moyenneMin } = composant.noteParametrage;
        for (const { idPeriode } of composant.periodes) {
          composant.tabBarMoyenne[idPeriode] = composant.tabBarMoyenne[idPeriode].map((ligne) => [
            ligne[0], ligne[1], moyenneClasse ? ligne[2] : null, moyenneMin ? ligne.at(-1) : [null, null],
          ]);
        }
      });
      // Seule cette page reçoit le service complété : le reste du site garde l'original.
      champ("notesService", (composant, service) => new Proxy(service, {
        get(cible, nom) {
          if (nom === "eleveNotes") return (...args) => lire(composant, cible, ...args);
          return typeof cible[nom] === "function" ? cible[nom].bind(cible) : cible[nom];
        },
      }));
    });

    CD.site.composant("evaluations", "Tableau des évaluations", ({ apres, autour }) => {
      apres("notesParPeriode", (composant) => { annoncer("evaluations", composant); });
      autour("openDetailDevoir", (composant, [note], suite) => {
        const { idPeriode } = composant.periode;
        if (detail?.remplacer(note.id, idPeriode)) return undefined;
        const resultat = suite();
        CD.site.apresAffichage(() => {
          const fenetre = CD.site.element("detailNote");
          if (fenetre) detail?.completer(note.id, idPeriode, fenetre);
        });
        return resultat;
      });
    });

    CD.site.composant("moyennes", "Tableau des moyennes", ({ apres }) => {
      apres("nbColonnesMoyenne", (composant) => { annoncer("moyennes", composant); });
    });
  }

  return {
    /**
     * Complète la réponse avant que le site la lise. Une erreur rend la réponse d'origine.
     * @param {(data: object, outils: { cle: string, appliquer: (notes: object[]) => object }) => object} fn - Travaille sur
     *   une copie. `cle` : élève et année. `appliquer(notes)` donne `notesDe(periode, discipline)` et `moyenneAffichable(periode)`.
     */
    completerAvec(fn) { completer = fn; },

    /** Change la liste des onglets : `fn(onglets)` renvoie la nouvelle. Un onglet : `{ id, label }`. */
    changerOnglets(fn) { onglets.push(fn); },

    /**
     * Appelle `fn({ idPeriode, onglet })` après chaque affichage.
     * @param {"page"|"evaluations"|"moyennes"} zone
     */
    surAffichage(zone, fn) {
      affichages[zone].push((composant) => fn({
        idPeriode: (composant.periode ?? composant.selectedNotesPeriode)?.idPeriode,
        onglet: composant.selectedView,
      }));
    },

    /**
     * Clic sur une note. `remplacer(id, idPeriode)` renvoie vrai pour ouvrir autre chose que la fenêtre du site ;
     * `completer(id, idPeriode, fenetre)` ajoute à cette fenêtre.
     */
    surDetail(choix) { detail = choix; },

    /** Fait relire les notes au site, sans appel au serveur, en restant sur la même période. */
    actualiser() {
      if (!source) return;
      const { selected } = page;
      rejouer = true;
      try {
        CD.site.dedans(() => {
          page.inflightRequestCancelling.publish(RECHARGER);
          if (page.selected !== selected) page.setSelectedPeriode(selected);
          // L'onglet ouvert vient peut-être d'être désactivé.
          if (!page.isSelectedViewDisponible()) page.setSelectedView("Evaluations");
        });
      } finally {
        rejouer = false;
      }
    },

    /** Élève et année affichés, ou null avant la première réponse. */
    cle: () => source?.cle ?? null,
    /** Réglages choisis par l'établissement, ou null. */
    parametrage: () => source?.data.parametrage ?? null,
    /** Période affichée, au format du site. */
    periode: () => page?.selectedNotesPeriode ?? null,
    /** Nom de la classe de l'élève : "TERMINALE 2". */
    nomClasse: () => page?.infosEleve?.profile?.classe?.libelle,
  };
})();
