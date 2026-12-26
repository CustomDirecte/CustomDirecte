/**
 * @fileOverview Contrat avec EcoleDirecte : tout ce que l'extension suppose du site, au même endroit.
 *
 * Le site change ses noms de classes à chaque version, mais pas ses sélecteurs ni ses méthodes : c'est à eux
 * qu'on reconnaît ses composants et ses services. Après une mise à jour du site, commencer par ce fichier.
 * Les méthodes et champs utilisés sur un composant sont écrits dans son adaptateur, à côté dans ce dossier.
 */

CD.CONTRAT = Object.freeze({
  /** Composants Angular : nom dans l'extension → sélecteur du site. */
  composants: {
    menu: "ed-menu",
    entreeMenu: "ed-menu-block-item",
    notes: "ed-eleve-notes-template",
    evaluations: "ed-eleve-evaluations",
    moyennes: "ed-eleve-moyennes",
    graphique: "highcharts-chart",
    emploiDuTemps: "ed-emploi-du-temps-scheduler",
    cahier: "ed-cdt-eleve",
    cahierJour: "ed-cdt-eleve-view-day",
    cahierOnglets: "ed-cdt-eleve-onglets",
    calendrier: "bs-days-calendar-view",
    accueilEleve: "ed-accueil-eleve",
  },
  /** Endroits de la page où l'extension ajoute quelque chose. */
  elements: {
    choixPeriode: "ed-eleve-notes-template .ed-tabs-pills",
    tableEvaluations: "ed-eleve-evaluations table.releve",
    tableMoyennes: "ed-eleve-moyennes table.relevemoyenne",
    contenuOnglet: "ed-une-periode > .d-flex.flex-column.gap-3",
    detailNote: "modal-container ed-detail-devoir",
    calendrier: "#cdtnavigation-calendar",
    menu: "ed-menu",
    menuMobile: "dialog.menu-dialog:modal",
  },
  /** Services : nom dans l'extension → méthodes qui n'existent ensemble que sur lui. */
  services: {
    routeur: ["navigateByUrl", "resetConfig"],
    fenetres: ["show", "hide", "getModalsCount"],
    cahier: ["cahierDeTextesParDate", "setDevoirEffectue"],
    comptes: ["refreshMenu", "isEleve"],
    http: ["request", "jsonp", "post"],
    // Les applications mobiles : se reconnecter sans redemander le mot de passe.
    authentification: ["doLogin", "refreshAccounts"],
    reconnexion: ["openModalReconnexion", "startObserving"],
  },
  /** Classes d'outils, reconnues à leurs méthodes statiques. */
  outils: {
    droits: ["isModuleEnabled", "getModulesEnabled"],
  },
});
