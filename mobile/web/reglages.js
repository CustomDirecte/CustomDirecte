/**
 * @fileOverview Page « Application » des réglages : connexion, suivi, notifications, widgets.
 * Les mêmes modules que l'extension ; leurs valeurs sont envoyées à l'application à chaque changement.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;
  const { appli } = CD;
  const groupe = "appli";
  const envoyer = () => appli.envoyer("reglages", {
    connecte: CD.actif("appli-connexion") && CD.reglage("appli-connexion", "garder"),
    fond: CD.actif("appli-fond"),
    suivi: CD.actif("appli-suivi"),
    notifications: CD.actif("appli-notifications"),
    avant: Number(CD.reglage("appli-notifications", "avant")),
    devoirs: Number(CD.reglage("appli-notifications", "devoirs")),
    changements: CD.reglage("appli-notifications", "changements"),
    notes: CD.reglage("appli-notifications", "notes"),
    valeur: CD.reglage("appli-notifications", "valeur"),
  });
  const changer = () => { appli.copierSession?.(); envoyer(); };

  CD.module({
    id: "appli-connexion", groupe, nom: "Rester connecté", mots: "session jeton mot de passe",
    reglages: [{ nom: "garder", type: "oui", libelle: "Même après avoir fermé l'application", defaut: true }],
    changer,
  });
  CD.module({
    id: "appli-suivi", groupe, nom: "Suivi du cours en cours", mots: "notification en direct temps réel activité",
    changer,
  });
  CD.module({
    id: "appli-notifications", groupe, nom: "Notifications", mots: "alerte rappel devoirs notes cours",
    reglages: [
      { nom: "avant", type: "choix", libelle: "Avant un cours", defaut: "0", choix: { 0: "Non", 5: "5 min", 10: "10 min", 15: "15 min" } },
      { nom: "devoirs", type: "choix", libelle: "Devoirs, la veille", defaut: "18", choix: { 0: "Non", 17: "17 h", 18: "18 h", 19: "19 h", 20: "20 h" } },
      { nom: "changements", type: "oui", libelle: "Cours annulé ou salle changée", defaut: true },
      { nom: "notes", type: "oui", libelle: "Nouvelle note", defaut: true },
      { nom: "valeur", type: "oui", libelle: "Afficher la note", defaut: false },
    ],
    changer,
  });
  CD.module({ id: "appli-fond", groupe, nom: "Actualiser en arrière-plan", mots: "synchroniser mettre à jour batterie", changer });

  const rubrique = (options) => CD.creerBloc({ ...options, ouvert: true }).element;
  const rangee = (...boutons) => creer("div", { className: "cd-rangee" }, ...boutons.filter(Boolean));
  const piedDuSite = (rang) => () => {
    document.querySelectorAll("ed-footer button")[rang]?.click();
    CD.ouvrirReglages();
  };

  CD.PAGES_REGLAGES.appli = {
    titre: "Application", icone: "settings-2",
    contenu: (champs) => [
      ...CD.modules().filter((m) => m.groupe === groupe).map((m) => CD.creerBlocModule(m, champs)),
      appli.plateforme === "android" && rubrique({ id: "appli-widgets", titre: "Widgets", mots: "écran d'accueil", reglages: [rangee(
        creerAction("Prochain cours", () => appli.envoyer("widget", { modele: "prochain" })),
        creerAction("Journée", () => appli.envoyer("widget", { modele: "journee" })),
        creerAction("Devoirs", () => appli.envoyer("widget", { modele: "devoirs" })))] }),
      rubrique({ id: "appli-donnees", titre: "Données", mots: "actualiser mentions légales accessibilité", reglages: [rangee(
        creerAction("Actualiser maintenant", () => { appli.actualiser?.(); CD.ouvrirReglages(); }),
        creerAction("Recharger la page", () => location.reload())),
      rangee(creerAction("Mentions légales", piedDuSite(0), "btn-link"), creerAction("Accessibilité", piedDuSite(1), "btn-link"))] }),
    ].filter(Boolean),
  };

  CD.surReglages((ids) => { if (ids.some((id) => id.startsWith("appli-"))) envoyer(); });
  CD.site.quandPret(envoyer);
})();
