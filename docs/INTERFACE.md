# Interface : menu, thème et fenêtres

Bouton **CustomDirecte** du menu, page **Apparence**. Chaque changement s'applique et s'enregistre aussitôt. Le thème « EcoleDirecte » rend le site tel quel ; couper le module fait de même en gardant tes choix.

Aucune permission en plus et aucun envoi. En mode sombre, Dark Reader relit les feuilles de style du site, et rien d'autre. Les réglages sont dans le `localStorage` du site, clé `customdirecte.theme`.

## Boutons du menu

```js
CD.ajouterBoutonMenu({ id: "bonjour", titre: "Bonjour", icone: "heart", action: () => alert("Bonjour") });
CD.ajouterBoutonMenu({ id: "courrier", titre: "Mes messages", icone: "mail", page: "/Messagerie" });
CD.ajouterBoutonMenu({ id: "aide", titre: "Aide", icone: "info", lien: "https://exemple.fr" });
CD.ajouterBoutonMenu({ id: "liens", titre: "Mes liens", icone: "link", liens: [
  { titre: "Un", lien: "https://exemple.fr/1" },
  { titre: "Deux", lien: "https://exemple.fr/2" },
] });
CD.retirerBoutonMenu("bonjour");
```

- Une seule destination par bouton : `action`, `page`, `lien` ou `liens` (sous-menu, deux liens ou plus).
- Reprendre le même `id` remplace le bouton.
- Les liens sont en `https` et partent sans le jeton de connexion.
- Icônes utiles : `star`, `heart`, `settings`, `wand-sparkles`, `calendar`, `clock`, `bell`, `book`, `chart-column`, `download`, `eye`, `folder`, `info`, `link`, `mail`, `pencil`, `search`, `user`. Les autres sont dans `chunk-ELT4ZHM5.js` du site (composant `ed-icon`).

## Thème

```js
CD.definirTheme({ couleur: "#0f766e", angles: 4, fenetre: "zoom" }); // change et enregistre
CD.definirTheme({ angles: null });                                   // rend ce réglage au site
CD.retablirTheme();                                                  // rend tout au site
CD.theme();                                                          // réglages actuels
CD.surTheme((theme) => { /* à chaque changement */ });
```

| Réglage | Valeurs |
|---|---|
| `mode` | `"sombre"`, `"systeme"` (suit l'ordinateur) ; `null` pour clair |
| `fondSombre`, `texteSombre` | `"#rrggbb"` |
| `contraste`, `luminosite` (mode sombre) | 60 à 140, 60 à 120 (%) |
| `menu`, `barre` (barre du haut) | `"couleur"`, `"sombre"` |
| `motif` (fond de la page) | `"points"`, `"grille"`, `"degrade"` |
| `css` | CSS personnel, 20 000 caractères au plus |
| `couleur`, `secondaire`, `fond`, `carte`, `texte` | `"#rrggbb"` |
| `bordures` (cadres) | `"aucune"`, `"marquees"` |
| `rayures` (tableaux), `liens` (soulignés), `focus` (contour visible) | `"oui"` |
| `interligne` | 120 à 200 (%) |
| `lettres` (espace entre les lettres) | 0 à 12 (%) |
| `graisse` | 300 à 600 |
| `angles` | 0 à 32 (px) |
| `ombres` | `"aucune"`, `"legere"`, `"marquee"` |
| `espacement` | 60 à 150 (%) |
| `police` | `"systeme"`, `"tahoma"`, `"verdana"`, `"comic"`, `"dyslexie"` (OpenDyslexic, si installée), `"arrondie"`, `"serif"`, `"mono"` |
| `taille` | 85 à 130 (%) |
| `animations` (menu, boutons, pages) | `"douces"`, `"aucune"` |
| `fenetre` (ouverture) | `"fondu"`, `"zoom"`, `"glisser"`, `"rebond"`, `"aucune"` |
| `duree` (ouverture) | 100 à 800 (ms) |
| `entete` (titre des fenêtres) | `"couleur"` |

Une valeur inconnue est ignorée. Une couleur trop claire ou trop foncée est ajustée pour garder un contraste d'au moins 4,5 ; `CD.couleursLisibles(theme)` donne la couleur réellement utilisée.

### Thèmes enregistrés et partage

```js
CD.enregistrerTheme("Mon thème");
CD.appliquerTheme(CD.themes()["Mon thème"]);  // remplace tout le thème actuel
CD.supprimerTheme("Mon thème");
const texte = CD.exporterTheme();             // à envoyer à un ami
CD.importerTheme(texte);
```

Le CSS personnel n'est ni exporté ni importé : celui d'un inconnu pourrait piéger la page.

Ajouter un réglage : une ligne dans `REGLAGES` et sa variable CSS dans `variables()` (`src/modules/apparence/theme.js`), puis un champ dans `CD.RUBRIQUES_THEME` (`src/reglages/themes.js`). Les thèmes prêts sont dans `CD.THEMES_PRETS`, même fichier.

## Fenêtres

`CD.surFenetre` intervient dans la fonction du site qui crée les modales, avant leur création :

```js
CD.surFenetre(({ contenu, options, classes }) => {
  classes.add("ma-classe");          // ajoutée à .modal-dialog
  options.ignoreBackdropClick = true; // mêmes options que le site
});
```

La fonction est rappelée quand le thème change : elle doit seulement remplir `classes` et `options`.

Ouvrir une fenêtre :

```js
CD.ouvrirFenetre({
  titre: "Bonjour",
  classe: "modal-lg",
  remplir(corps, pied, fermer) { corps.textContent = "Contenu"; },
  options: { backdrop: false },   // facultatif : options du site
  surFermeture() {},              // facultatif
});
```

Un volet laisse la page utilisable à côté ; rouvrir le même `id` le ferme :

```js
CD.ouvrirVolet({ id: "exemple", titre: "Mon volet", largeur: 460, remplir(corps, pied, fermer) {} });
CD.confirmer({ titre: "Effacer ?", texte: "Ce qui va se passer.", bouton: "Effacer", action() {} });
```

Formulaire, avec `number`, `text`, `date`, `checkbox` ou `textarea` :

```js
CD.ouvrirModale({
  titre: "Mon objectif",
  champs: [{ nom: "moyenne", libelle: "Moyenne visée", min: 0, max: 20, colonnes: 6 }],
  bouton: "Valider",
  valider: ({ moyenne }) => console.log(moyenne),
});
```

## Comment ça marche

| Partie | Voie | Fichier |
|---|---|---|
| Boutons | Entrées ajoutées aux données du composant `ed-menu`. Le site dessine l'icône, le texte, l'infobulle et le séparateur. | `api/menu.js` |
| Clic sur une action | Le bouton mène à `/cd/<id>` ; `Router.navigateByUrl` nous le confie, sans changer de page. | `api/routeur.js` |
| Thème | Variables `--ed-*` et `--bs-*` du site, remplacées dans une feuille de style à part. | `modules/apparence/theme.js` |
| Valeurs écrites en dur par le site | Quelques règles CSS, actives seulement si le réglage l'est. | `modules/apparence/apparence.css` |
| Fenêtres | `show` du service des fenêtres, complété sur sa classe : toutes les modales y passent. | `api/fenetres.js` |
| Écran de réglages | Fenêtre du site en volet, contenu en HTML. | `reglages/` |

Les branchements sur le site sont expliqués dans [API.md](API.md).

## Limites

- Mode sombre : les couleurs sont recalculées par Dark Reader. Une page peut s'afficher claire un court instant.
- Aucune police n'est téléchargée : une police absente de l'ordinateur est remplacée par une proche.
- Certaines bordures grises et quelques bleus restent ceux du site. Les graphiques gardent leurs couleurs.
- Le site retire une fenêtre 300 ms après sa fermeture : `duree` ne règle que l'ouverture.
- Le contenu des fenêtres de l'extension est du HTML, pas un composant Angular : le compilateur d'Angular n'est pas dans le site.
- Ouvrir un bouton `action` dans un nouvel onglet (Ctrl + clic) mène à l'accueil.
- Si une mise à jour du site casse un branchement, `CD.etat.problemes` dit lequel et le site reste tel quel.
- « Réduire les animations » du système est respecté.
