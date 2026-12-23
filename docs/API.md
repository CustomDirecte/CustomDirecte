# API : la liaison avec EcoleDirecte

Le nouveau site d'EcoleDirecte est une application Angular. CustomDirecte ne lit pas l'écran : il s'insère dans l'application, à l'endroit où elle lit ses données et crée ses fenêtres. EcoleDirecte dessine donc nos moyennes et nos boutons comme les siens.

Tout ce qui dépend de ses rouages est dans `src/api/`. Le reste de l'extension passe par `CD.site` et ne connaît ni Angular, ni les noms internes du site.

```mermaid
flowchart LR
  subgraph site [EcoleDirecte]
    composants[Composants]
    services[Services]
  end
  subgraph api [src/api]
    contrat[contrat.js]
    connexion[connexion.js]
    greffe[greffe.js]
    adaptateurs[notes, cahier, emploi du temps,<br>graphiques, menu, fenêtres]
  end
  modules[src/modules]
  composants --> connexion
  services --> connexion
  contrat --> connexion
  connexion --> adaptateurs
  greffe --> adaptateurs
  adaptateurs -->|CD.site| modules
```

## Trois règles

1. **Le site d'abord.** Si notre code échoue, EcoleDirecte reçoit son résultat d'origine. L'erreur va dans la console.
2. **Tout ou rien.** Si une méthode attendue a disparu, on ne modifie rien sur ce composant. La fonction est « en pause », le menu de l'icône le dit, et les autres continuent.
3. **Rien de caché ne devient visible.** Une valeur masquée par l'établissement est vidée avant tout affichage. L'extension ne change aucun droit et ne fait aucune demande au serveur que le site ne ferait pas.

## Fichiers

| Fichier | Rôle |
|---|---|
| `contrat.js` | liste de ce qu'on suppose du site : composants, services, endroits de la page |
| `greffe.js` | complète les méthodes d'une classe, avec les règles 1 et 2 |
| `connexion.js` | trouve l'application, ses composants et ses services |
| `affichage.js` | attendre la fin d'un affichage |
| `routeur.js` | changer de page, suivre les pages, recevoir nos adresses `/cd/…` |
| `fenetres.js`, `menu.js` | fenêtres, volets et boutons du menu |
| `notes.js` | réponse des notes, onglets, clic sur une note |
| `cahier.js` | devoirs, contenus de séance, calendrier |
| `emploi-du-temps.js` | cours chargés par le site |
| `graphiques.js` | options des graphiques Highcharts, juste avant le dessin |
| `serveur.js` | réponses fictives du mode démo |

## Compléter un composant

```js
CD.site.composant("evaluations", "Tableau des évaluations", ({ exiger, avant, apres, autour, champ }) => {
  exiger("notesParPeriode");                                  // doit exister, n'est pas modifiée
  avant("ouvrir", (composant, args) => {});                   // juste avant la méthode du site
  apres("lister", (composant, resultat, args) => resultat);   // juste après ; une valeur renvoyée remplace le résultat
  autour("cliquer", (composant, args, suite) => suite());     // à la place ; `suite()` lance celle du site
  champ("periode", (composant, valeur, avant) => {});         // à chaque valeur donnée par le site
});
```

- Le premier nom vient de `contrat.js`. Le second est ce que l'élève lira si cette partie est en pause.
- Angular garde en mémoire `ngOnInit` et ses semblables avant qu'on arrive : préférer une méthode appelée par la page, ou un `champ`.

## Utiliser un service

```js
const comptes = CD.site.service("comptes");             // déjà utilisé par la page
const cahier = await CD.site.serviceCharge("cahier");   // peut-être pas encore
CD.site.dedans(() => comptes.refreshMenu(compte));      // le site redessine ensuite
CD.site.dehors(() => setTimeout(fn, 1000));             // sans provoquer d'affichage
```

Les noms de classes du site changent à chaque version. Un service se reconnaît donc à ses méthodes, écrites dans `contrat.js`.

## Quand EcoleDirecte change

1. Cliquer sur l'icône de l'extension : elle nomme ce qui est en pause.
2. Ouvrir la console (F12) : l'erreur `[CustomDirecte]` donne le composant et la méthode disparue.
3. Corriger `contrat.js` pour un composant ou un service, ou l'adaptateur pour une méthode.
4. Les modules n'ont pas à changer.

L'accès à l'application passe par `getAllAngularTestabilities()`, présent dans toute application Angular, puis par son injecteur interne. C'est le point le plus fragile : à vérifier d'abord quand le site change de version d'Angular (19.2 aujourd'hui).
