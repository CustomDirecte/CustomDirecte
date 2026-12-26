/**
 * @fileOverview Réglages propres aux applications : notifications, widgets (avec aperçu) et application.
 * Les mêmes modules que l'extension ; leurs valeurs sont envoyées à l'application à chaque changement.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction, appli } = CD;

  const ACCENTS = { matiere: "matiere", bleu: "#2563eb", violet: "#7c3aed", vert: "#16a34a", orange: "#ea580c", rose: "#db2777" };

  const nombre = (module, nom) => (CD.actif(module) ? Number(CD.reglage(module, nom)) : 0);
  const oui = (module, nom) => CD.actif(module) && CD.reglage(module, nom);

  const valeurs = () => ({
    connecte: CD.actif("appli-connexion") && CD.reglage("appli-connexion", "garder"),
    fond: CD.actif("appli-fond"),
    agenda: CD.actif("appli-agenda"),
    suivi: CD.actif("appli-suivi"),
    suiviAvant: Number(CD.reglage("appli-suivi", "avant")),
    suiviProf: CD.reglage("appli-suivi", "prof"),
    notifications: CD.actif("appli-notifications"),
    avant: nombre("notif-cours", "avant"),
    reveil: nombre("notif-cours", "reveil"),
    changements: oui("notif-cours", "annules"),
    salle: oui("notif-cours", "salle"),
    matin: nombre("notif-matin", "heure"),
    devoirs: nombre("notif-devoirs", "veille"),
    controles: nombre("notif-devoirs", "controles"),
    notes: CD.actif("notif-notes"),
    valeur: oui("notif-notes", "valeur"),
    messages: CD.actif("notif-messages"),
    nuit: CD.reglage("appli-notifications", "nuit"),
    weekend: CD.reglage("appli-notifications", "weekend"),
    widgets: {
      apparence: CD.reglage("appli-widgets", "apparence"),
      accent: ACCENTS[CD.reglage("appli-widgets", "accent")],
      fond: appli.plateforme === "ios" ? 100 : Number(CD.reglage("appli-widgets", "fond")),
      salle: CD.reglage("appli-widgets", "salle"),
      prof: CD.reglage("appli-widgets", "prof"),
      texte: CD.reglage("appli-widgets", "texte"),
      valeur: CD.reglage("appli-widgets", "valeur"),
    },
  });
  const envoyer = () => appli.envoyer("reglages", valeurs());
  const changer = () => { appli.copierSession?.(); envoyer(); };

  const module = (id, groupe, nom, mots, reglages = [], defaut = true) => CD.module({ id, groupe, nom, mots, reglages, defaut, changer });
  const choix = (nom, libelle, defaut, choix) => ({ nom, type: "choix", libelle, defaut, choix });
  const case_ = (nom, libelle, defaut) => ({ nom, type: "oui", libelle, defaut });

  /* Notifications */
  module("appli-notifications", "notifs", "Notifications", "alerte rappel silence", [
    case_("nuit", "Silence la nuit, de 21 h à 7 h", true),
    case_("weekend", "Silence le week-end", false),
  ]);
  module("notif-cours", "notifs", "Cours", "annulé salle rappel réveil", [
    choix("avant", "Avant chaque cours", "0", { 0: "Non", 5: "5 min", 10: "10 min", 15: "15 min", 30: "30 min" }),
    choix("reveil", "Avant le premier cours", "0", { 0: "Non", 30: "30 min", 45: "45 min", 60: "1 h", 90: "1 h 30" }),
    case_("annules", "Cours annulé", true),
    case_("salle", "Salle changée", true),
  ]);
  module("notif-matin", "notifs", "Résumé du matin", "journée horaire", [
    choix("heure", "Heure", "7", { 6: "6 h", 7: "7 h", 8: "8 h" }),
  ]);
  module("notif-devoirs", "notifs", "Devoirs et contrôles", "cahier de textes veille", [
    choix("veille", "Devoirs, la veille", "18", { 0: "Non", 17: "17 h", 18: "18 h", 19: "19 h", 20: "20 h" }),
    choix("controles", "Contrôle", "2", { 0: "Non", 1: "1 jour avant", 2: "2 jours avant", 3: "3 jours avant", 7: "1 semaine avant" }),
  ]);
  module("notif-notes", "notifs", "Nouvelle note", "moyenne", [case_("valeur", "Afficher la note", false)]);
  module("notif-messages", "notifs", "Nouveau message", "messagerie");
  module("appli-suivi", "notifs", "Suivi du cours en cours", "temps réel activité dynamic island écran verrouillé", [
    choix("avant", "Commencer avant le premier cours", "30", { 0: "Non", 15: "15 min", 30: "30 min", 60: "1 h" }),
    case_("prof", "Professeur", true),
  ]);

  /* Widgets */
  module("appli-widgets", "widgets", "Apparence des widgets", "couleur fond thème texte", [
    choix("apparence", "Thème", "auto", { auto: "Automatique", clair: "Clair", sombre: "Sombre" }),
    choix("accent", "Couleur", "matiere", { matiere: "Celle de la matière", bleu: "Bleu", violet: "Violet", vert: "Vert", orange: "Orange", rose: "Rose" }),
    // iOS ne laisse pas voir le fond d'écran à travers un widget.
    ...(appli.plateforme === "ios" ? [] : [choix("fond", "Fond", "100", { 100: "Plein", 75: "Translucide", 40: "Léger" })]),
    choix("texte", "Texte", "normal", { normal: "Normal", grand: "Grand" }),
    case_("salle", "Salle", true),
    case_("prof", "Professeur", true),
    case_("valeur", "Valeur des notes", false),
  ]);

  /* Application */
  module("appli-connexion", "appli", "Rester connecté", "session jeton mot de passe", [case_("garder", "Même après avoir fermé l'application", true)]);
  module("appli-agenda", "appli", "Cours dans l'agenda du téléphone", "calendrier synchroniser", [], false);
  module("appli-fond", "appli", "Actualiser en arrière-plan", "synchroniser mettre à jour batterie");

  const rubrique = (options) => CD.creerBloc({ ...options, ouvert: true }).element;
  const rangee = (...boutons) => creer("div", { className: "cd-rangee" }, ...boutons.filter(Boolean));
  const blocs = (groupe, champs) => CD.modules().filter((m) => m.groupe === groupe).map((m) => CD.creerBlocModule(m, champs));
  const piedDuSite = (rang) => () => document.querySelectorAll("ed-footer button")[rang]?.click();

  /** Aperçu redessiné à chaque changement de réglage. */
  function apercu(champs, dessin) {
    const element = creer("div", { className: "cd-m-apercu" });
    const actualiser = () => element.replaceChildren(...dessin(valeurs()).filter(Boolean));
    champs.push({ actualiser });
    actualiser();
    return element;
  }

  CD.PAGES_REGLAGES.notifs = {
    titre: "Notifications", icone: "settings-2",
    contenu: (champs) => [apercu(champs, appli.apercu.notifications), ...blocs("notifs", champs)],
  };
  CD.PAGES_REGLAGES.widgets = {
    titre: "Widgets", icone: "settings-2",
    contenu: (champs) => [
      apercu(champs, appli.apercu.widgets),
      ...blocs("widgets", champs),
      appli.plateforme === "android" && rubrique({ id: "appli-ajouter-widget", titre: "Ajouter à l'écran d'accueil", mots: "poser widget", reglages: [rangee(
        ...[["prochain", "Prochain cours"], ["journee", "Journée"], ["devoirs", "Devoirs"], ["notes", "Notes"], ["resume", "Ma journée"]]
          .map(([modele, nom]) => creerAction(nom, () => appli.envoyer("widget", { modele }))))] }),
    ].filter(Boolean),
  };
  CD.PAGES_REGLAGES.appli = {
    titre: "Application", icone: "settings-2",
    contenu: (champs) => [
      ...blocs("appli", champs),
      appli.plateforme === "android" && rubrique({ id: "appli-raccourcis", titre: "Raccourcis", mots: "écran d'accueil réglages rapides", reglages: [
        rangee(creerAction("Mon prochain cours", () => appli.envoyer("raccourci", { code: "PROCHAIN", titre: "Prochain cours" })),
          ...CD.entreesMenu().filter((e) => !e.trait && e.route && e.titre && /^[A-Z_]+$/.test(e.code))
            .map((e) => creerAction(e.titre, () => appli.envoyer("raccourci", { code: e.code, titre: e.titre })))),
        rangee(creerAction("Tuile des réglages rapides", () => appli.envoyer("tuile")))] }),
      rubrique({ id: "appli-donnees", titre: "Données", mots: "actualiser mentions légales accessibilité", reglages: [rangee(
        creerAction("Actualiser maintenant", () => appli.actualiser?.()),
        creerAction("Recharger la page", () => location.reload())),
      rangee(creerAction("Mentions légales", piedDuSite(0), "btn-link"), creerAction("Accessibilité", piedDuSite(1), "btn-link"))] }),
    ].filter(Boolean),
  };

  CD.surReglages((ids) => { if (ids.some((id) => /^(appli|notif)-/.test(id))) envoyer(); });
  CD.site.quandPret(envoyer);
})();
