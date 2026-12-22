/**
 * @fileOverview Gestion des groupes et paramètres de l’extension **CustomDirecte**.
 *
 * Ce module permet de définir et d’organiser les groupes de paramètres,
 * afin de personnaliser l’expérience utilisateur.
 *
 * - Chaque groupe contient un ensemble de paramètres configurables.
 * - Les groupes peuvent être activés ou désactivés.
 * - Les groupes d’actions sont particuliers :
 *    - Ils ne peuvent pas être désactivés.
 *    - Ils contiennent des boutons ou options avec un comportement spécifique.
 *
 * Les paramètres peuvent être de différents types et offrent une personnalisation fine.
 *
 * Tous les groupes et paramètres sont générés automatiquement dans l’interface
 * et disposent de mécanismes de vérification et de protection intégrés.
 *
 * @author Bastian NOEL
 */

const notesTable = new Group("notesTable", "chart-mixed", "Notes", "Paramètres du tableau des notes", true);

new Switch(notesTable, "customNotesEnabled", "file-bookmark", "Activer les notes custom", "Active ou désactive les notes et matières personnalisées dans le tableau et leurs calculs", true, false);
new Switch(notesTable, "bacCalculator", "calculator", "Afficher le calculateur du bac", "Affiche sous le tableau des notes un bouton pour ouvrir le calculateur du bac", true, false);
new Switch(notesTable, "generalAverageDisplay", "chart-mixed", "Afficher la moyenne générale", "Calcule une estimation à partir des moyennes des matières affichées", true, true);
new Switch(notesTable, "AveragesPerSubjectDisplay", "table", "Afficher les moyennes par matière", "Complète les moyennes manquantes à partir des évaluations affichées", true, true);
new Switch(notesTable, "ClassAveragesDisplay", "scale-balanced", "Afficher les moyennes de classe", "Ouvrez l’onglet Moyennes, puis revenez dans Évaluations pour retrouver les moyennes de classe disponibles", true, true);
new Switch(notesTable, "AveragesPerSubjectRecalculation", "calculator", "Recalculer les moyennes par matières", "Force le recalcul des moyennes par matières", false, true, "Si les coefficients sont masqués, les estimations peuvent différer du bulletin");
new RowSelector(
  notesTable,
  "AveragesColorIndicator",
  "shapes",
  "Indicateurs colorés sur les moyennes par matières",
  "Indique à l’aide de couleurs si les moyennes réduisent ou augmentent la moyenne générale",
  "background",
  [
    { id: "none", name: "Aucun" },
    { id: "round", name: "Rond" },
    { id: "background", name: "Fond" },
    { id: "outline", name: "Contour" },
  ],
  false
);
new RowSelector(
  notesTable,
  "AveragesInfluenceTooltips",
  "message-square-arrow-up",
  "Info-bulles indiquant l’influence des moyennes par matières",
  "Info-bulles qui affichent combien de points cette moyenne fait perdre/gagner à la moyenne générale",
  "textAndValue",
  [
    { id: "none", name: "Aucun" },
    { id: "value", name: "Valeur" },
    { id: "textAndValue", name: "Texte & Valeur" },
  ],
  false
);

const sidebar = new Group("sidebar", "sidebar", "Barre latérale", "Paramètres de la barre latérale", false);

new Switch(sidebar, "sidebarDarkmode", "moon", "Mode sombre pour la barre latérale", "Rend les couleurs de fond de la barre latérale plus sombres, pour une meilleure lisibilité", true, false);
new Switch(sidebar, "pinnedSidebar", "lock", "Laisser la barre latérale déployée en continu", "Empêche la barre latérale de se réduire lorsqu'elle n’est plus survolée par la souris", false, false);
new Switch(sidebar, "hideCustomizationButton", "eye-slash", "Cacher le bouton de personnalisation", "Si cette option est activée, vous devez uiliser le bouton de la barre latérale pour accéder à ce menu", false, false);
new MultiRowSelector(
  sidebar,
  "customizationButton",
  "swatchbook",
  "Style du bouton de personnalisation",
  "Changer le style du bouton de personnalisation pour vous correspondre au mieux",
  ["iconAndText", "ile"],
  [
    [
      { id: "icon", name: "Icon" },
      { id: "iconAndText", name: "Texte & Icon" },
    ],
    [
      { id: "border", name: "En Bordure" },
      { id: "ile", name: "En Île" },
    ],
  ],
  false
);

const customizations = new Group("customizations", "swatchbook", "Personnalisation", "Paramètres de personnalisation", true);

new Switch(customizations, "darkmode", "moon", "Activer le mode sombre", "L'ensemble du site sera sombre, utile la nuit !", false, false);
new ColorSelector(customizations, "colorCustomization", "colors", "Couleur", "Couleur", 340, false);
new CustomSelector(
  customizations,
  "cornerCustomization",
  "draw-square",
  "Angle des coins",
  "Angle des coins",
  "none",
  [
    { id: "none", name: "Aucune", style: { first: "border-radius: 0px;" } },
    { id: "thin", name: "Fin", style: { first: "border-radius: 10px;" } },
    { id: "wide", name: "Large", style: { first: "border-radius: 20px;" } },
  ],
  false
);
new CustomSelector(
  customizations,
  "fontCustomization",
  "font-case",
  "Police d'écriture",
  "Police d'écriture",
  "tahoma",
  [
    { id: "tahoma", name: "Tahoma", style: { third: "font-family: var(--font-tahoma);" } },
    { id: "roboto", name: "Roboto", style: { third: "font-family: var(--font-roboto);" } },
    { id: "poppin", name: "Poppin", style: { third: "font-family: var(--font-poppin);" } },
    { id: "openSans", name: "Open Sans", style: { third: "font-family: var(--font-openSans);" } },
    { id: "openDyslexic", name: "Open Dyslexic", style: { third: "font-family: var(--font-openDyslexic);" } },
    { id: "montserrat", name: "Montserrat", style: { third: "font-family: var(--font-montserrat);" } },
    { id: "merriweather", name: "Merriweather", style: { third: "font-family: var(--font-merriweather);" } },
    { id: "leckerliOne", name: "Leckerli One", style: { third: "font-family: var(--font-leckerliOne);" } },
    { id: "inter", name: "Inter", style: { third: "font-family: var(--font-inter);" } },
    { id: "comicSans", name: "Comic Sans", style: { third: "font-family: var(--font-comicSans);" } },
  ],
  false
);

const interfaceSettings = new Group("interface", "layout", "Interface", "Choisissez le style de cette interface", true);

new RowSelector(
  interfaceSettings,
  "interfaceStyle",
  "shapes",
  "Style de l’interface",
  "Sélectionnez l’apparence du popup. Le changement est appliqué immédiatement.",
  "classic",
  [
    { id: "classic", name: "Moderne" },
    { id: "legacy", name: "Classique" },
  ],
  false
);

const development = new ActionGroup("development", "gear", "Développement", "Paramètres de développement");

new Switch(development, "dev", "check", "Activer les logs", "Active les logs pour le débuggage", false, true);
new Button(development, "downloadlog", "download", "Télécharger les logs", "Télécharger les logs", false, false);
new Switch(development, "captureTable", "credit-card-scan", "Capturer le tableau des notes", "Inclut un snapshot HTML anonymisé du tableau des notes dans les logs téléchargés", false, true, "Le snapshot HTML est anonymisé (matières et professeurs masqués) mais peut légèrement impacter les performances");

/*
 * Initialisation des paramètres
 *
 * NE PAS SUPPRIMER CETTE FONCTION
 * NE PAS CRÉER DE GROUPE OU DE PARAMÈTRE APRÈS CETTE FONCTION
 *
 * Cette fonction est appelée pour initialiser les paramètres de l'extension.
 * Elle crée les groupes de paramètres et les paramètres individuels.
 */
genSettings();
