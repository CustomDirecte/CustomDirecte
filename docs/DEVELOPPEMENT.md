# Développer CustomDirecte

Une seule base de code pour l'extension (Chrome, Firefox) et les applications (Android, iOS). Pour l'extension, aucune compilation : Chrome lit directement les fichiers de `src/`, et Firefox une copie avec son propre manifeste.

## Branches

| Branche | Rôle |
|---|---|
| `dev` | le travail en cours : extension, Android et iOS. Chaque envoi les teste et les construit (Actions, « Développement ») |
| `main` | la version publiée |

## Trois versions, un code commun

| Version | Ce qui lui est propre | La construire |
|---|---|---|
| Extension | `src/manifest.json`, `src/popup/` | `npm run construire` |
| Android | `mobile/android/`, `mobile/web/` | `npm run appli`, puis Gradle (GitHub le fait) |
| iOS | `mobile/ios/`, `mobile/web/` | `mobile/outils/ipa.sh`, sur un Mac |

Tout ce qui touche au site est dans `src/`, écrans de téléphone compris : une correction y vaut pour les trois.
`mobile/web/` ne contient que ce qui parle au téléphone (notifications, widgets, connexion gardée). Les widgets et les
notifications eux-mêmes sont écrits en Kotlin et en Swift. `npm run apercu` montre les applications dans le navigateur.

## Installer la version de développement

### Chrome

1. Ouvrir `chrome://extensions/` et activer le **Mode développeur**.
2. **Charger l'extension non empaquetée**, puis choisir le dossier `src/`.
3. Désactiver la version du Chrome Web Store : deux CustomDirecte sur la même page se gênent.

Après une modification : icône de l'extension, **Développement**, **Recharger l'extension**. Ou ↻ dans `chrome://extensions/`, puis F5.

### Firefox

1. Lancer `npm run firefox` : la version de développement arrive dans `dist/firefox-dev`.
2. Ouvrir `about:debugging#/runtime/this-firefox`, puis **Charger un module complémentaire temporaire**.
3. Choisir `dist/firefox-dev/manifest.json`. Firefox l'oublie à sa fermeture.

Après une modification : `npm run firefox`, puis **Actualiser** dans la même page.

## Vérifier

```sh
npm test            # calculs, greffe, manifeste, séparation de l'API, version publique
npm run construire  # versions publiques et archives, dans dist/
```

Node 22 ou plus récent suffit, il n'y a aucune dépendance à installer.

## Allumer, couper

| Quoi | Où |
|---|---|
| Toute l'extension | icône de l'extension |
| Données fictives (développement seulement) | icône de l'extension |
| Un seul module | bouton **CustomDirecte** du menu |

Les deux premiers sont indépendants : les données fictives marchent aussi sur EcoleDirecte sans l'extension.

## Dossiers

| Dossier | Contenu |
|---|---|
| `src/api/` | tout ce qui touche au fonctionnement interne d'EcoleDirecte : voir [API.md](API.md) |
| `src/noyau/` | modules, réglages, calcul des moyennes, couleurs, icônes, formulaires |
| `src/modules/` | un dossier par thème : `notes`, `bac`, `cours`, `confort`, `apparence` |
| `src/reglages/` | écran des réglages, construit avec les déclarations des modules |
| `src/mobile/` | écrans communs aux applications (voir `mobile/`) et à l'extension : tout l'écran sur une fenêtre étroite (`telephone.js`), l'accueil et « Quoi de neuf » sur un grand écran. `appli.estTelephone()` dit lequel est affiché |
| `src/popup/` | menu de l'icône et interrupteurs généraux |
| `src/demo/`, `src/dev/` | données fictives et outils de développement, absents de la version publique |
| `src/lib/` | Dark Reader 4.9.67 (licence MIT), pour le mode sombre |
| `outils/`, `tests/` | construction des versions Chrome et Firefox, tests |

Une règle : un fichier hors de `src/api/` ne touche jamais aux rouages du site. `npm test` le vérifie.

## Modules

Un module = un interrupteur et ses réglages. Couper un module rend au site ce qu'il changeait.

| Module | Rôle |
|---|---|
| `moyennes` | calcule les moyennes que le site n'affiche pas, choisit celles à montrer |
| `simulateur` | notes et matières simulées, vraie note modifiée |
| `resume` | bandeau au-dessus du tableau, fiche d'une matière |
| `onglets` | onglets Analyse, Progression et Objectifs |
| `lecture` | moyennes en couleur, séries, meilleure matière, effet sur la générale |
| `graphes` | graphiques d'origine redessinés par l'API Highcharts (`styledMode` : couleurs dans `graphiques.css`) |
| `nouveautes`, `discret` | nouvelles notes, notes floutées |
| `bac` | calculateur du bac : découpage détecté, matières associées d'après leur nom (motifs dans `src/modules/bac/matieres.js`) |
| `edt` | emploi du temps repensé : semaine, liste, jour, devoirs sur les cours |
| `detailCours`, `seances` | fiche d'un cours, repères du cahier de textes (devoirs faits, contenu de séance) dans les onglets et le calendrier |
| `place`, `menu`, `depart` | barre du haut fine, pied de page masqué, ordre, choix et lignes de séparation du menu, page de départ |
| `apparence` | thème complet : voir `INTERFACE.md` |

### Ajouter un module

```js
CD.module({
  id: "exemple",
  groupe: "notes",                     // notes, cours, confort ou apparence : sa page dans les réglages
  nom: "Mon module",
  mots: "mots en plus pour la recherche", // `description` : une phrase affichée, seulement si le nom ne suffit pas
  defaut: false,                       // allumé au départ ? vrai si absent
  reglages: [
    { nom: "taille", type: "nombre", libelle: "Taille", defaut: 10, min: 5, max: 20, unite: "px", attribut: true },
    { nom: "style", type: "choix", libelle: "Style", defaut: "a", choix: { a: "Simple", b: "Riche" }, si: () => CD.reglage("exemple", "taille") > 8 },
  ],
  demarrer() {},                       // une fois, au premier allumage
  changer() {},                        // à chaque changement : lire CD.actif("exemple")
});
```

Puis ajouter le fichier au manifeste. Types de réglage : `oui`, `choix`, `nombre`, `couleur`. `attribut: true` écrit la valeur sur `<html>` pour le CSS : `data-cd-exemple-taille="10"`.

```js
CD.activer("exemple", true);
CD.regler("exemple", { taille: 12 });  // null : valeur de départ
```

## Notes

Tout ce que montre la page vient d'une seule réponse, complétée avant que le site la lise :

```
réponse d'EcoleDirecte  →  donnees.js la complète  →  le site dessine tableaux, moyennes et graphiques
```

- `api/notes.js` intercepte la réponse, `modules/notes/donnees.js` la complète, `modules/notes/simulations.js` garde les simulations.
- On travaille sur une copie : la réponse d'origine reste intacte.
- Les simulations y entrent au même format que les vraies notes (`id` négatif). Elles comptent donc aussi dans Moyennes et Graphiques.
- Après un changement, `CD.site.notes.actualiser()` fait relire les notes au site, sans nouvelle requête.
- Une valeur masquée par l'établissement est vidée d'abord. Elle n'apparaît nulle part, analyses comprises.

```js
const { matieres, generale } = CD.lireNotes();      // période affichée, ou CD.lireNotes("A001")
const maths = matieres.find((m) => m.nom === "Maths");

CD.ajouterNote(maths.cle, { valeur: 15 });
CD.ajouterNote(maths.cle, { valeur: 8, sur: 10, coef: 2, titre: "Contrôle 3", date: "2026-12-18" });
CD.modifierNote(id, { valeur: 18 });                 // vraie ou simulée
CD.retirerNote(id);                                  // rétablit une vraie note, supprime une simulée
CD.ajouterMatiere({ nom: "LATIN", coef: 2 });        // avec parent: maths.cle, une sous-matière
CD.retirerMatiere(cle);
CD.modifierCoef(maths.cle, 4);                       // null : coefficient du site
CD.activerSimulations(false);
CD.effacerSimulations();
CD.analyser(CD.lireNotes());                         // séries, influence, leviers, évolutions…
CD.noteNecessaire(maths, 15, { coef: 2 });           // note au prochain devoir pour 15 de moyenne
```

### Repères du tableau

- **Série** : une note la prolonge si elle vaut au moins la moyenne qu'avait la matière juste avant. Orange : série en cours. Gris : série terminée. Première note d'une matière : au moins la moyenne générale ; toute première note : au moins 10.
- **Effet** (+0,3) : points que la matière ajoute ou retire à la moyenne générale.
- **À travailler en premier** : la matière où un point compte et où il reste de la marge (gain × points manquants jusqu'à 20).
- **Italique** : note simulée ou modifiée.

### Règles de calcul

Vérifiées sur un relevé réel : 16 moyennes sur 16 retrouvées au centième.

- Ne comptent pas : les notes entre parenthèses, en lettres, Abs, Disp.
- Un examen blanc compte aussi dans la moyenne de la période où le site l'affiche.
- Chaque note est ramenée sur 20 et arrondie au centième, puis chaque moyenne aussi.
- Matière en option (`option: 10`) : seuls ses points au-dessus de 10 s'ajoutent. Règle déduite d'un seul cas.
- Une matière prend la moyenne de ses sous-matières. Ses propres notes comptent ensemble comme une sous-matière de coefficient 1.
- Une matière de coefficient 0 ne compte pas, sauf si tous les coefficients sont à 0.

## Emploi du temps

Le planning du site reste chargé, mais caché : il continue de demander les cours. `edt.js` les redessine et ajoute les devoirs du cahier de textes. Le bouton en forme de tableau rend l'affichage d'origine (mois, PDF).

Le module `seances` demande au site les jours passés de la semaine affichée, un par un. Couper son réglage « Jours avec contenu de séance » supprime ces requêtes.

## Mémoire du navigateur

Tout est dans le `localStorage` du site. Rien n'est envoyé.

| Clé | Contenu |
|---|---|
| `customdirecte.reglages` | modules et réglages |
| `customdirecte.theme`, `customdirecte.themes` | thème actuel, thèmes enregistrés |
| `customdirecte.simulations.<élève>` | simulations |
| `customdirecte.bac` | calculateur du bac |
| `customdirecte.accueil` | fenêtre de bienvenue déjà vue, nombre de visites, remerciement déjà affiché |
| `customdirecte.actif` | `"0"` : extension coupée |
| `customdirecte.demo`, `customdirecte.demo.faits` | données fictives, devoirs fictifs cochés |
| `customdirecte.demo.date` | date simulée (décalage en millisecondes), choisie dans le menu de l'icône |

Si EcoleDirecte change une fonction utilisée ici, le menu de l'icône dit ce qui est en pause, et la page garde ses données d'origine.

## Chrome et Firefox

Les deux versions contiennent les mêmes fichiers : `npm test` le vérifie. Seul le manifeste change, dans `outils/construire.cjs`.

| | Chrome | Firefox |
|---|---|---|
| Version minimale | 123 | 140 |
| Numéro affiché | `version_name` | calculé depuis `version` par le menu de l'icône |
| Identifiant | donné par le store | dans le manifeste. **Ne jamais le changer** : les utilisateurs ne recevraient plus les mises à jour |
| Accès au site | accordé à l'installation | l'utilisateur peut le retirer : le menu de l'icône le redemande |
| Prendre une couleur à l'écran | oui | non, Firefox n'a pas cette fonction : le bouton n'apparaît pas |

À retenir en écrivant du code :

- Une règle CSS pour un curseur s'écrit deux fois, `::-webkit-slider-thumb` puis `::-moz-range-thumb`.
- Pas de `repeating-linear-gradient` : Firefox en perd les traits fins. Une image répétée avec `background-size` marche partout.
- `lib/darkreader.js` reste le fichier officiel, sans retouche : Mozilla le compare à l'original. Ce qu'il faut adapter va dans `lib/avant-darkreader.js`.

## Bienvenue, remerciement et version

- La fenêtre de bienvenue s'ouvre une fois, à la première page affichée après la connexion.
- Le remerciement (avis sur la boutique du navigateur, partage) s'ouvre une seule fois : au moins 14 jours et 10 visites après l'installation. Une visite = une heure sans passer sur le site.
- Pour repartir de la première visite : icône de l'extension, **Revoir le message de bienvenue** (développement seulement).
- Pour les revoir tout de suite : `CD.ouvrirBienvenue()` et `CD.ouvrirMerci()` dans la console.
- `version_name` est le numéro affiché (4.0.0). `version` doit rester plus grand que ceux déjà publiés (30.0.3 sur Chrome, 20.0.6 sur Firefox), sinon la mise à jour est refusée : 4.0.0 s'écrit donc `40.0.0`, comme 3.0.3 s'écrivait `30.0.3`.
