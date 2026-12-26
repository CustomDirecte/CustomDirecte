# Choix techniques

## En bref

| Sujet | Choix | Écarté, et pourquoi |
|---|---|---|
| Type d'application | Native des deux côtés, avec le vrai site dans une vue web | React Native, Flutter, Capacitor : widgets, Live Activity et notification en direct resteraient à écrire en natif, avec une couche de plus |
| Android | Kotlin, `WebView`, Glance, `AlarmManager`, `WorkManager` | TWA ou navigateur : impossible d'injecter du code dans le site |
| iOS | Swift, SwiftUI, `WKWebView`, WidgetKit, ActivityKit | PWA : ni widget ni Live Activity, et pas d'injection |
| Code injecté | Celui de l'extension (`src/`, écrans de téléphone compris), plus `mobile/web/` | Une copie pour mobile : elle vieillirait à côté de l'originale |
| Serveur | Aucun | Il faudrait lui confier les identifiants des élèves |

## Une seule source pour l'interface

`mobile/outils/construire-web.cjs` lit `src/manifest.json`, met bout à bout les scripts et les styles de l'extension
qui tournent dans la page, ajoute les écrans de téléphone (`src/mobile/`) et ce qui n'est qu'aux applications
(`mobile/web/` : pont, réglages de l'application, « Rester connecté »), et produit `customdirecte.js`. Les deux
applications injectent ce fichier avant le code du site. L'extension montre les mêmes écrans sur une fenêtre étroite
et haute ; sur une fenêtre large, elle ne change pas.

```
src/ (extension) ─┐
                  ├─ construire-web.cjs ─► customdirecte.js ─► WebView (Android) et WKWebView (iOS)
mobile/web/ ──────┘
```

- Android : `WebViewCompat.addDocumentStartJavaScript`, limité à `https://www.ecoledirecte.com`.
- iOS : `WKUserScript` au début du document, page principale, monde `.page` (nécessaire pour atteindre Angular).

## Pont entre la page et l'application

La page envoie des messages (`window.cdNatif` sur Android, `webkit.messageHandlers.cd` sur iOS), acceptés du seul site
d'EcoleDirecte. L'application reçoit : l'emploi du temps de la semaine en cours et des deux suivantes, les devoirs, la liste des notes, les
réglages de l'application et les fichiers à enregistrer. Elle n'envoie rien ailleurs : la seule connexion réseau est
celle du site.

## Rester connecté

Le site garde en mémoire de session un jeton et de quoi se reconnecter ; le mot de passe y est remplacé par `???`.
Cette mémoire disparaît quand le téléphone ferme l'application. Si l'option « Rester connecté » est active,
l'application en garde une copie chiffrée (Android Keystore, trousseau iOS), en retirant tout champ de mot de passe, et
la remet au démarrage. Se déconnecter l'efface. La saisie des identifiants reste celle du site, avec le gestionnaire de
mots de passe du téléphone.

Le serveur finit par refuser le jeton. Pour ne pas redemander la connexion, l'application garde aussi l'identifiant et
le mot de passe saisis à la dernière connexion réussie, à part et chiffrés de la même façon, et remplit le formulaire
du site avec. Ils sont effacés à la déconnexion, quand « Rester connecté » est coupé, et dès que le serveur les refuse.
La double authentification, quand le site la demande, reste à faire à la main.

## Données des widgets et des notifications

Elles viennent d'une copie locale, mise à jour :

1. à chaque ouverture de l'application ;
2. en arrière-plan, sauf si tu le désactives : la page est chargée sans écran et le site se reconnecte lui-même.
   Android l'exécute toutes les quelques heures ; iOS décide seul du moment, sans garantie.

Sans serveur, pas de notification envoyée « à l'instant » : une nouvelle note ou un cours annulé sont vus à la
prochaine mise à jour.

## Suivi du cours en cours

**Android** : notification permanente avec compte à rebours et barre d'avancement. Sur Android 16 et plus, elle est
demandée en « Live Update » (`requestPromotedOngoing`, style `ProgressStyle`), visible dans la barre d'état et sur
l'écran verrouillé. Des alarmes exactes la changent à chaque début et fin de cours, sans service qui tourne en
permanence.

**iOS** : Live Activity (écran verrouillé et Dynamic Island) avec compte à rebours qui avance seul. Sans serveur, son
contenu ne change que lorsque l'application ou un bouton de widget la met à jour ; elle affiche le cours suivant dès que
le cours en cours est fini. Les widgets, eux, changent d'eux-mêmes à chaque cours.

## Raccourcis, recherche, agenda et montres

- **Raccourcis** : Android en pose à la main (appui long, écran d'accueil, tuile) ; il n'y a pas d'équivalent de Siri
  sans publication sur le Play Store. iOS les déclare par App Intents : ils sont dans Raccourcis et Siri dès
  l'installation.
- **Recherche** : iOS a une base faite pour cela (Core Spotlight). Android n'en a pas pour les applications ; les
  devoirs et cours à venir sont des raccourcis dynamiques, que certains lanceurs indexent.
- **« Devoir fait »** : la case est cochée tout de suite sur le téléphone, puis enregistrée sur EcoleDirecte en chargeant
  le site sans écran. Sans réseau, elle attend. Le bouton n'existe que si le compte a le droit de cocher.
- **Agenda** : un agenda à part, « CustomDirecte », rempli à partir du jour même et supprimé quand on coupe le réglage ou
  qu'on se déconnecte. Sur Android il est local au téléphone. Sur iOS, s'il n'y a pas d'agenda local, il est créé à côté
  de l'agenda habituel, donc dans iCloud s'il est activé.
- **Montres** : le téléphone leur envoie les vingt prochains cours, rien d'autre. Wear OS : `play-services-wearable` et
  une complication. Apple Watch : WatchConnectivity et un widget de cadran.

## Versions

| | |
|---|---|
| Android | minimum 8.0 (API 26), cible API 36 ; Gradle et Android Gradle Plugin 9, JDK 17 |
| iOS | minimum iOS 17 (widgets réglables et boutons dans les widgets) |
| Montres | Wear OS 3 (API 30) ; watchOS 10 |
| Compilation | GitHub Actions : `ubuntu-24.04` (APK), `macos-26` avec Xcode et XcodeGen (IPA) |

## Signature et installation

**APK** : signé avec une clé de débogage, qui n'est pas dans le dépôt. Il s'installe à la main (« sources inconnues »).
Une publication sur le Play Store demanderait une clé à toi et un compte Google Play.

**IPA** : sans compte Apple Developer (99 € par an), le fichier n'est pas signé pour une boutique. On l'installe avec
AltStore ou SideStore et un identifiant Apple gratuit. Ce que cela implique, d'après la documentation de ces outils et
les retours d'utilisateurs (non vérifié ici faute d'iPhone) :

| | Compte gratuit |
|---|---|
| Durée | 7 jours, puis à signer à nouveau (SideStore le fait depuis le téléphone) |
| Nombre | 3 applications installées ainsi, 10 identifiants d'application par semaine (celle-ci en prend 2) |
| Widgets | Oui, à condition de **garder l'extension** quand l'outil le demande. Leurs données passent par un « App Group » : certains outils (Sideloadly) ne l'accordent pas, les widgets restent alors vides |
| Live Activity | Oui, elle ne demande pas d'autorisation particulière |
| Notifications locales | Oui |
| Notifications envoyées par un serveur | Non |

Il faut aussi activer le mode développeur de l'iPhone.

**Apple Watch** : l'application de la montre est dans un second fichier, `CustomDirecte-montre.ipa`. SideStore refuse
d'installer une application qui en contient une ([signalement](https://github.com/SideStore/SideStore/issues/1830)) et
Sideloadly la retire avec un compte gratuit. Il faut sans doute un Mac avec Xcode, ou un compte Apple Developer.
Non essayé, faute de montre.

**Wear OS** : `CustomDirecte-montre.apk` s'installe sur la montre par le débogage sans fil (`adb install`). Il doit venir
de la même compilation que l'APK du téléphone : la montre ne reçoit que d'une application de même signature.
