/**
 * @fileOverview Version démo des applications : le mode démo de l'extension est toujours actif. On se connecte avec
 * son compte, les cours, devoirs et notes fictifs s'ajoutent. Ajouté seulement par `construire-web.cjs --demo`.
 */

// Avant l'extension, qui lit ce choix en démarrant. Le fichier installé décide : rien à activer ni à quitter.
localStorage.setItem("customdirecte.demo", "1");
