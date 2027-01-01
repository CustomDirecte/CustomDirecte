# Checklist des demandes

Chaque demande, reformulée. Coché : fait et vérifié avec des données fictives, dans un navigateur à la taille d'un téléphone pour les écrans, sur les simulateurs de GitHub pour les widgets, les notifications et la Dynamic Island.
Non coché : pas encore vérifié. Rien n'est vérifié sur un vrai téléphone.

## Retours du 26 décembre

- [x] Messagerie : boutons plus petits, en icônes seules quand c'est possible
- [x] « Quoi de neuf ? » : les cours annulés tiennent sur une ligne compacte
- [x] Vue Jour : les informations d'un cours ne sont plus coupées
- [x] Compteur d'une tuile du menu en haut à droite, plus sous le texte
- [x] Titre de la barre du haut correct sur chaque page
- [x] Devoirs : plus de ligne presque vide, calendrier en icône à droite

## Menu « Plus » et réglages

- [x] Aucune barre ajoutée au-dessus de la bande bleue « Mon espace Élève »
- [x] Bouton du thème (automatique, clair, sombre) dans la bande bleue
- [x] « Automatique » suit le réglage du téléphone
- [x] Un bouton « Réglages » dans la bande bleue, différent des boutons de pages, sans liste de réglages sous les pages
- [x] Ce bouton transforme la même fenêtre : elle s'agrandit et les réglages remplacent les boutons de pages
- [x] Pastille sur « Plus » quand une rubrique cachée dedans a une notification

## Barre du haut

- [x] Pastille « Démo » supprimée, même dans la version démo
- [x] Titre de la page à la place du logo EcoleDirecte, et retiré de la page

## Accueil et « Quoi de neuf ? »

- [x] Accueil redessiné, avec plus de choses : journée, devoirs, notes, raccourcis, post-its, évènements
- [x] Centre de notifications refait de zéro, avec les actualités du site et les nôtres, et un lien vers chaque page

## Emploi du temps

- [x] En haut : numéro du jour, jour et mois à gauche, flèches à côté
- [x] Trois vues : liste, jour (grille), semaine (tous les jours, compacte)
- [x] Trait rouge à l'heure actuelle en jour et en semaine
- [x] Bouton « Aujourd'hui » en bas quand on est ailleurs
- [x] Glisser à gauche ou à droite change de jour, avec aimantation sur les jours
- [x] En semaine, les jours suivants arrivent et les précédents sortent en glissant
- [x] Plus de « En ce moment » ni de liste des jours : l'écran se place sur le bon cours

## Devoirs

- [x] Bandeau du dictionnaire Le Robert supprimé
- [x] Liste par jour avec filtres, comme Vencat
- [x] Détail en touchant un devoir
- [x] Calendrier dans une fenêtre

## Notes

- [x] Page recomposée et allégée : moyenne, une ligne par matière, détail au toucher

## Messagerie

- [x] Boutons plus petits, présentation d'une boîte mail
- [x] Glisser un message à gauche ou à droite pour l'archiver ou le marquer

## Autres pages

- [x] Vie scolaire adaptée au téléphone
- [x] Calculateur du bac sans « Où j'en suis », réglages plus compacts
- [x] Champs de recherche redessinés
- [x] Tous les menus déroulants et boutons répondent au toucher (dont ceux du calculateur du bac)

## Widgets et notifications

- [x] Widgets repensés de zéro, avec plus d'options
- [x] Notifications repensées de zéro, avec plus d'options
- [x] Menu « Notifications » : choisir ce qui est activé
- [x] Menu « Widgets » : les personnaliser, avec un aperçu dans l'application
- [x] Dynamic Island : la salle, et la matière abrégée

## Retours suivants

- [x] Plus de barre de couleur épaisse à gauche des cartes, widgets compris
- [x] Angles droits des cours en vues Jour et Semaine
- [x] Notes : « Analyse », « Progrès » et « Objectifs » en onglets, refaits pour le téléphone
- [x] « Réglages CustomDirecte » dans le menu de l'élève
- [x] Widgets : points de couleur, cours suivants et devoirs de demain dans la place libre
- [x] « Quoi de neuf » : boutons de filtre à leur taille (et ceux des devoirs)
- [x] « Rester connecté » reconnecte toujours (essayé avec un faux serveur)
- [ ] « Rester connecté » à essayer avec un vrai compte, sur un appareil

## Extension et application rapprochées

- [x] Écrans de téléphone communs, dans `src/mobile/`
- [x] L'extension les montre sur une fenêtre étroite et haute, avec un interrupteur dans « Confort »
- [x] Passage de large à étroit sans recharger la page, donc sans reconnexion
- [x] Sur ordinateur : devoirs et dernières notes dans les colonnes de l'accueil, prochain cours quand la journée est finie
- [x] Sur ordinateur : un seul centre de notifications (la cloche et la colonne du site se retirent)
- [x] Deux interrupteurs dans « Confort » pour les couper
- [x] Réglages partagés entre les deux affichages (emploi du temps compris)
- [ ] À essayer avec un vrai compte, sur un ordinateur et sur Firefox pour Android

## Fonctions du téléphone sur Android

Essayées sur l'émulateur (Android 16), version démo.

- [x] Menu à l'appui long sur l'icône : les quatre entrées, qui ouvrent leur page (Devoirs et Messages essayés)
- [x] « Mon prochain cours » : raccourci sur l'écran d'accueil et tuile des réglages rapides
- [x] Raccourci d'un module posé sur l'écran d'accueil (Notes essayé)
- [x] « Devoir fait » depuis la notification
- [x] Cours dans l'agenda du téléphone : ajoutés à l'activation, retirés à la coupure
- [ ] Recherche du téléphone : celle de l'émulateur n'affiche aucun raccourci d'application, à voir sur un vrai téléphone
- [ ] Montre Wear OS : compilée, jamais essayée (il faut une montre reliée au téléphone)
- [ ] Texte de la tuile et noms des raccourcis posés : raccourcis, pas encore revus à l'écran

## Compilation et essais

- [x] APK et IPA recompilés avec tout ce qui précède, en version normale et en version démo
- [ ] Vérifier ensemble sur l'émulateur les notifications, le suivi du cours et les widgets, une fois connecté
