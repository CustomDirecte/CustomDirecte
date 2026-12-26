# Ce qu'une application permet en plus

## Sans serveur

Dans les applications :

| Fonction | Android | iOS |
|---|---|---|
| Barre de navigation en bas, interface faite pour le pouce | ✔ | ✔ |
| Rester connecté (copie chiffrée de la session) | ✔ | ✔ |
| Suivi du cours en cours (notification permanente / Live Activity) | ✔ | ✔ |
| Rappel avant chaque cours, avec la salle | ✔ | ✔ |
| Rappel des devoirs la veille au soir | ✔ | ✔ |
| Alerte cours annulé ou salle changée (à la mise à jour des données) | ✔ | ✔ |
| Alerte nouvelle note, sans la valeur sauf si tu le demandes | ✔ | ✔ |
| Widgets « Prochain cours », « Journée », « Devoirs », plusieurs tailles, réglables | ✔ | ✔ |
| Widgets de l'écran verrouillé | — | ✔ |
| Actualisation en arrière-plan (moment choisi par le téléphone) | ✔ | ✔ |
| Enregistrer les pièces jointes et documents | ✔ | ✔ |
| Menu à l'appui long sur l'icône : Cours, Devoirs, Notes, Messages | ✔ | ✔ |
| « Mon prochain cours » sans ouvrir l'application | raccourci, tuile des réglages rapides | Siri et Raccourcis |
| Raccourci vers n'importe quel module du menu | écran d'accueil (réglages « Application ») | Raccourcis |
| Trouver un devoir ou un cours depuis la recherche du téléphone | selon le lanceur | Spotlight |
| « Devoir fait » depuis la notification (compte élève) | ✔ | ✔ |
| Cours dans l'agenda du téléphone, à activer | ✔ agenda local | ✔ Calendrier |
| Prochain cours au poignet, et sur le cadran | Wear OS | Apple Watch |

Faisables plus tard :

| Fonction | Remarque |
|---|---|
| Verrouillage par empreinte ou visage | Utile si le téléphone est prêté |
| Silence automatique pendant les cours (Android) | Demande l'accès « Ne pas déranger » |
| Heure de réveil proposée selon le premier cours (Android) | L'application ne peut que préremplir le réveil |
| « Ok Google, mon prochain cours » | Demande une publication sur le Play Store |
| Partager un fichier vers « Mon cloud » depuis une autre application | — |
| Consultation hors connexion | Emploi du temps et devoirs déjà copiés ; il faudrait un écran à part |

## Impossible sans serveur

| Fonction | Pourquoi |
|---|---|
| Notification à la seconde d'une note, d'un message ou d'une annulation | Seul un serveur qui interroge EcoleDirecte en permanence peut l'envoyer, et il lui faudrait les identifiants |
| Live Activity mise à jour application fermée, à l'heure exacte | Demande des notifications push d'Apple, donc un serveur et un compte payant |
| Synchroniser simulations et réglages entre téléphone et ordinateur | Demande un stockage en ligne |
| Devoirs ou notes partagés entre élèves | Demande un serveur, et les données d'autres personnes |

L'application n'en fait aucune : rien ne sort du téléphone, sauf les échanges avec EcoleDirecte.
