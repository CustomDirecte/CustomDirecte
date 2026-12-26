# Applications Android et iOS

EcoleDirecte avec CustomDirecte dans une application, avec en plus : barre de navigation en bas, notifications, suivi du
cours en cours, widgets, raccourcis, recherche, agenda du téléphone et montre. L'interface injectée est celle de l'extension
(`src/`, écrans de téléphone compris), complétée par `web/` pour ce qui parle au téléphone.

| Dossier | Contenu |
|---|---|
| `web/` | Le pont avec le téléphone : notifications, widgets, connexion gardée |
| `android/` | Application Android (Kotlin, Glance) et Wear OS (`montre/`) |
| `ios/` | Application iOS (Swift, WidgetKit, ActivityKit) et Apple Watch (`Montre/`), projet fabriqué par XcodeGen |
| `outils/` | Fabrication du code injecté, essais sur émulateur et simulateur |
| `docs/` | [Audit ergonomique](docs/audit.md), [choix techniques](docs/choix-techniques.md), [fonctions](docs/fonctionnalites.md) |

## Obtenir les fichiers

Sur GitHub, onglet **Actions**, « Développement » : chaque envoi sur la branche `dev` produit l'extension, les artefacts
`android` et `ios` (version normale), puis `android-demo` et `ios-demo` une fois les essais réussis, et les captures.

Il y a deux versions. La version **démo** ajoute des cours, devoirs et notes fictifs à ton compte, comme le mode démo de
l'extension : utile quand le compte est vide. La version normale n'a pas ce mode. Rien à activer dans l'application.

| Fichier | Version |
|---|---|
| `CustomDirecte.apk`, `CustomDirecte.ipa` | Normale |
| `CustomDirecte-demo.apk`, `CustomDirecte-demo.ipa` | Démo |
| `CustomDirecte-montre.apk` (et `-demo-montre.apk`) | Montre Wear OS, même compilation que le téléphone |
| `CustomDirecte-montre.ipa` | Normale avec l'application Apple Watch ([limites](docs/choix-techniques.md#signature-et-installation)) |

- APK : à installer sur le téléphone en autorisant les « sources inconnues ». La démo s'installe à côté de la normale.
- `CustomDirecte.ipa` : à installer avec [AltStore](https://altstore.io) ou [SideStore](https://sidestore.io). Garde
  l'extension quand l'outil le demande, sinon il n'y a ni widgets ni Live Activity. Détails et limites dans les
  [choix techniques](docs/choix-techniques.md#signature-et-installation).

Chaque compilation signe l'APK avec une clé de débogage neuve : pour installer une version plus récente, désinstalle
d'abord l'ancienne.

## Ce qui n'a pas été vérifié

- Aucun essai sur un vrai téléphone : Android sur émulateur (Android 16), iOS sur simulateur.
- Les pages après connexion n'ont été essayées que dans un navigateur de bureau à la taille d'un téléphone, avec des
  données fictives ; sur l'émulateur et le simulateur, seulement la page de connexion.
- La mise en avant « Live Update » dans la barre d'état d'Android : la notification y est admissible, mais l'émulateur
  ne l'accorde pas.
- La Live Activity sur l'écran verrouillé d'un iPhone (la Dynamic Island est vue sur simulateur).
- L'actualisation en arrière-plan, et l'installation de l'IPA avec AltStore ou SideStore.
- Les deux applications de montre : compilées, jamais lancées.
- Siri, la recherche du téléphone et « Devoir fait » jusqu'à l'enregistrement sur un vrai compte.

## Compiler soi-même

Android (JDK 17 et SDK Android), en ajoutant `-Pdemo` pour la version démo :

```sh
gradle -p mobile/android testDebugUnitTest assembleRelease
gradle -p mobile/android assembleDebug -Pdemo
```

iOS (sur un Mac, avec Xcode et XcodeGen), en ajoutant `--demo` pour la version démo :

```sh
mobile/outils/ipa.sh
mobile/outils/ipa.sh --demo
```

Les deux IPA ont le même identifiant : installer l'un remplace l'autre.

Sur GitHub, « Run workflow » avec le choix de la version n'apparaît qu'une fois ce fichier sur la branche principale.

## Aperçu pendant le développement

Double-cliquer sur `mobile/apercu.cmd` (ou `node mobile/apercu/serveur.cjs`). La page ouverte montre le site dans un
cadre de téléphone, les widgets, l'écran verrouillé et les notifications ; elle se recharge à chaque enregistrement
dans `src/` ou `mobile/web/` (les écrans de téléphone sont dans `src/mobile/`). Il faut Node 22 et Chrome.

Pour voir une journée de cours pendant les vacances : choisir le jour et l'heure dans « Moment simulé », cocher « Aussi
dans le site » (il se recharge à cette date) et « Données fictives » si le compte est vide.

Le site est le vrai, avec le code des applications (ou sans, avec « Site original »). Les widgets et les notifications sont une maquette
(`mobile/apercu/page/natif.js`) : un changement de design dans le code Android ou iOS est à y reporter.

## Essayer l'interface dans un navigateur

```sh
node mobile/outils/construire-web.cjs --demo
```

produit `mobile/web/dist/customdirecte.js`, à exécuter au début d'une page d'EcoleDirecte.
