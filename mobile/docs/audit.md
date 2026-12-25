# Audit ergonomique sur téléphone

EcoleDirecte avec CustomDirecte 4.1.0, en 360 × 740 et 390 × 844, au doigt. Les pages sont les vrais composants du
site, avec un compte et des données fictifs. Chaque écran a été photographié puis mesuré : défilements de côté,
éléments qui dépassent, zones tactiles de moins de 40 px, textes de moins de 12 px.

Gravité : **bloquant** (une information ou une action est cachée), **gênant** (on y arrive, mal), **finition**.

## Avant

![Notes](captures/avant-notes.jpg)
![Cours, devoirs, messagerie, vie scolaire](captures/avant-cours.jpg)
![Connexion, menu, réglages, bac](captures/avant-autres.jpg)

## Bloquant

| # | Écran | Problème | Mesure à 360 px | Correction prévue |
|---|---|---|---|---|
| B1 | Notes, évaluations | Tableau de bureau : les notes sont hors de l'écran, il faut le faire glisser de côté | 1024 px dans 264 | Une carte par matière : nom et moyenne en tête, notes en pastilles qui passent à la ligne |
| B2 | Notes, moyennes | Idem : moyennes, rang et appréciations invisibles | 1024 px dans 264 | Une carte par matière, chaque colonne devient une ligne « libellé : valeur » |
| B3 | Notes, onglets | « Analyse », « Progression » et « Objectifs » cachés derrière une barre de défilement | 540 px dans 328 | Onglets répartis sur deux rangées, tous visibles |
| B4 | Notes, périodes | Barre de défilement dans les boutons, « Année » cachée | 368 px dans 262 | Boutons de même largeur, sur toute la ligne |
| B5 | Cahier de textes | Toute la page glisse de côté | 600 px dans 360 | Largeur limitée à l'écran |
| B6 | Cahier de textes | Jours de la semaine : un jour et demi visible | 592 px dans 178 | Les cinq jours en grille, sur toute la largeur |
| B7 | Vie scolaire | Absences et sanctions à lire en faisant glisser | 800 px dans 256 | Une carte par absence ou sanction |
| B8 | Connexion | La publicité pour l'application officielle recouvre « Me connecter » | — | Publicité retirée dans l'application |
| B9 | Mon cloud | Tableau de fichiers à faire glisser | — | Une ligne par fichier, sans colonnes secondaires |
| B10 | Objectifs, progression | Tableaux de l'extension qui glissent | 503 et 294 px dans 264 | Une carte par matière |

## Gênant

| # | Écran | Problème | Correction prévue |
|---|---|---|---|
| G1 | Partout | Navigation uniquement par le bouton en haut à gauche, loin du pouce | Barre en bas : Accueil, Emploi du temps, Devoirs, Notes, Plus |
| G2 | Partout | Barre du site et pied de page (mentions, accessibilité) prennent environ 130 px sur 740 | Barre compacte, pied de page retiré (les liens passent dans Réglages, Application) |
| G3 | Menu | Entrées hautes de 24 px | Entrées de 48 px |
| G4 | Messagerie | Année, recherche et dossiers remplissent l'écran avant le premier message | Dossiers en pastilles |
| G5 | Messagerie | Dossiers hauts de 24 px | 44 px |
| G6 | Vie scolaire | Trois grandes tuiles de compteurs remplissent l'écran | Trois petites tuiles côte à côte |
| G7 | Emploi du temps | Cinq jours trop larges, le vendredi est coupé à 360 px | Cinq colonnes égales, sans défilement |
| G8 | Emploi du temps | En-tête très haut, titre répété | En-tête réduit |
| G9 | Cahier de textes | Calendrier et filtres avant le premier devoir | Calendrier repliable, fermé au départ |
| G10 | Notes | La barre d'outils (simulations, bac, réglages) passe sur deux lignes | Une seule ligne |
| G11 | Partout | Boutons de 24 à 36 px (73 cibles sur 89 trop petites sur les évaluations) | 44 px au moins |
| G12 | Fiches (note, matière, cours) | Fenêtre centrée, fermeture tout en haut | Panneau qui monte du bas |
| G13 | Réglages | La navigation occupe trois rangées avant le contenu | Grille de trois colonnes |

## Finition

| # | Écran | Problème | Correction prévue |
|---|---|---|---|
| F1 | Bac, analyse, évaluations | Textes de moins de 12 px (31 sur le calculateur) | 12 px au moins |
| F2 | Partout | Encoche, barre d'état et barre de gestes pas prises en compte | Marges de sécurité |
| F3 | Partout | Effets de survol qui restent collés au toucher | Retour à l'appui |

## Après

Même banc, avec le code injecté par les applications (`mobile/web/`).

![Notes](captures/apres-notes.jpg)
![Cours, devoirs, détail d'une note, bac](captures/apres-cours.jpg)
![Messagerie, vie scolaire, menu, réglages](captures/apres-autres.jpg)

Sur les 27 écrans mesurés, à 360 et à 390 px, il ne reste aucun défilement de côté.

Ce qui reste :

- des cibles de moins de 40 px sur des liens en ligne de texte, les cases à cocher du site (24 à 26 px) et le bouton
  du compte (38 px) ;
- les exposants des notes (coefficient, barème) restent à 11 px ;
- « Mon cloud » n'a pas pu être vérifié avec des fichiers : le banc n'en a pas.

## Ce qui va déjà

La page de connexion tient dans la largeur, l'accueil, la vie de classe, les documents, les manuels, les QCM et les
applications ne débordent pas, et l'emploi du temps de l'extension propose déjà un affichage par jour.
