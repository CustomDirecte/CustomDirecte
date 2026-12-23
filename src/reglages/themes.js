/** @fileOverview Thèmes prêts à l'emploi et réglages de l'apparence. De simples données : `theme.js` les applique. */

CD.THEMES_PRETS = {
  "Océan": { couleur: "#0369a1", secondaire: "#0c4a6e", fond: "#f0f9ff", angles: 12, fenetre: "glisser" },
  "Forêt": { couleur: "#15803d", secondaire: "#14532d", fond: "#f4faf5", angles: 6, fenetre: "fondu" },
  "Framboise": { couleur: "#c8194a", secondaire: "#7a1030", fond: "#fff5f7", angles: 24, fenetre: "rebond", entete: "couleur", menu: "couleur" },
  "Ardoise": { couleur: "#475569", secondaire: "#1e293b", fond: "#f8fafc", angles: 0, ombres: "aucune", fenetre: "zoom" },
  "Soleil": { couleur: "#b45309", secondaire: "#78350f", fond: "#fffbeb", angles: 18, motif: "points", animations: "douces" },
  "Minuit": { mode: "sombre", couleur: "#2563eb", secondaire: "#1e3a8a", fondSombre: "#0b1120", texteSombre: "#e2e8f0", angles: 14, fenetre: "fondu" },
  "Néon": { mode: "sombre", couleur: "#a21caf", secondaire: "#4a044e", fondSombre: "#120617", texteSombre: "#fae8ff", angles: 20, menu: "couleur", fenetre: "zoom", animations: "douces" },
  "Lecture facile": { police: "dyslexie", taille: 110, interligne: 170, lettres: 4, fond: "#fdf6e3", liens: "oui", focus: "oui", animations: "aucune", fenetre: "aucune" },
};

(() => {
  const sombre = () => Boolean(CD.theme().mode);
  const couleur = (nom, libelle, plus = {}) => ({ nom, libelle, type: "couleur", palette: "claire", ...plus });
  const choix = (nom, libelle, valeurs, plus = {}) => ({ nom, libelle, type: "choix", choix: { "": "Comme le site", ...valeurs }, ...plus });
  const nombre = (nom, libelle, min, max, pas, depart, unite, plus = {}) => ({ nom, libelle, type: "nombre", min, max, pas, depart, unite, ...plus });
  const oui = (nom, libelle, aide) => ({ nom, libelle, type: "oui", aide });

  /** Réglages de l'apparence, par rubrique. Une valeur absente laisse l'apparence du site. */
  CD.RUBRIQUES_THEME = [
    { titre: "Clair ou sombre", icone: "eye", description: "Le mode, son contraste et sa luminosité.", champs: [
      choix("mode", "Mode", { sombre: "Sombre", systeme: "Comme l'ordinateur" }, { vide: "Clair" }),
      couleur("fondSombre", "Fond", { palette: "sombre", depart: "#181a1b", si: sombre }),
      couleur("texteSombre", "Texte", { depart: "#e8e6e3", si: sombre }),
      nombre("contraste", "Contraste", 60, 140, 5, 100, "%", { si: sombre }),
      nombre("luminosite", "Luminosité", 60, 120, 5, 100, "%", { si: sombre }),
    ] },
    { titre: "Couleurs", icone: "palette", description: "Boutons, liens, fond de page, cadres et texte.", champs: [
      couleur("couleur", "Couleur principale", { palette: "vive", variable: "--ed-primary" }),
      couleur("secondaire", "Couleur secondaire", { palette: "vive", variable: "--ed-secondary" }),
      couleur("fond", "Fond de la page", { variable: "--ed-body-bg", si: () => !sombre() }),
      couleur("carte", "Fond des cadres", { depart: "#ffffff", si: () => !sombre() }),
      couleur("texte", "Texte", { palette: "vive", depart: "#111827", si: () => !sombre() }),
      choix("motif", "Motif du fond", { points: "Points", grille: "Grille", degrade: "Dégradé" }, { vide: "Aucun" }),
    ] },
    { titre: "Menu et barre du haut", icone: "panel-top", description: "Leur couleur, assortie au thème ou sombre.", champs: [
      choix("menu", "Menu", { couleur: "Principale", sombre: "Sombre" }),
      choix("barre", "Barre du haut", { couleur: "Principale", sombre: "Sombre" }),
    ] },
    { titre: "Formes", icone: "square-pen", description: "Angles, bordures, ombres et espacements.", champs: [
      nombre("angles", "Angles arrondis", 0, 32, 1, 16, "px"),
      nombre("espacement", "Espacements", 60, 150, 5, 100, "%"),
      choix("ombres", "Ombres", { aucune: "Aucune", legere: "Légères", marquee: "Marquées" }),
      choix("bordures", "Bordures des cadres", { aucune: "Aucune", marquees: "Marquées" }),
      oui("rayures", "Une ligne de tableau sur deux teintée"),
    ] },
    { titre: "Texte", icone: "type", description: "Police, taille, épaisseur et interligne.", champs: [
      choix("police", "Police", { systeme: "Celle de l'ordinateur", tahoma: "Tahoma", verdana: "Verdana", comic: "Comic Sans", dyslexie: "OpenDyslexic, si installée", arrondie: "Arrondie", serif: "À empattements", mono: "Machine à écrire" }),
      nombre("taille", "Taille", 85, 130, 5, 100, "%"),
      nombre("graisse", "Épaisseur", 300, 600, 100, 400, ""),
      nombre("interligne", "Interligne", 120, 200, 10, 150, "%"),
      nombre("lettres", "Espace entre les lettres", 0, 12, 1, 0, "%"),
    ] },
    { titre: "Lisibilité", icone: "search", description: "Repérer plus facilement les liens et l'élément choisi au clavier.", champs: [
      oui("liens", "Souligner les liens"),
      oui("focus", "Contour bien visible au clavier", "Montre où tu es quand tu te déplaces avec la touche Tab."),
    ] },
    { titre: "Fenêtres et animations", icone: "wand-sparkles", description: "La façon dont les choses apparaissent.", champs: [
      choix("animations", "Menu, boutons et pages", { douces: "Douces", aucune: "Aucune" }),
      choix("fenetre", "Ouverture des fenêtres", { fondu: "Fondu", zoom: "Zoom", glisser: "Glissement", rebond: "Rebond", aucune: "Sans animation" }),
      nombre("duree", "Durée d'ouverture", 100, 800, 50, 300, "ms", { si: () => ![undefined, "aucune"].includes(CD.theme().fenetre) }),
      choix("entete", "Titre des fenêtres", { couleur: "Bandeau coloré" }),
    ] },
  ];
})();
