# Contribuer

Merci de vouloir aider. Une petite correction est aussi utile qu'une grande nouveauté.

## Commencer

1. Installe la version de développement : [docs/DEVELOPPEMENT.md](docs/DEVELOPPEMENT.md).
2. Allume les **données fictives** dans le menu de l'icône. Tu peux tout essayer sans vraies notes, même si l'emploi du temps est coupé dans ton établissement.
3. Crée une branche, change le code, puis lance `npm test`.
4. Ouvre une pull request vers `main`.

Pour une grosse nouveauté, ouvre d'abord un ticket : on en parle avant que tu y passes du temps.

## Règles

- **Le site d'abord.** Si notre code échoue, EcoleDirecte doit continuer comme sans nous.
- **Les rouages du site restent dans `src/api/`.** Ailleurs, on passe par `CD.site`.
- **Rien de masqué n'est révélé.** Une valeur cachée par l'établissement n'est jamais affichée.
- **Pas de permission ni de serveur en plus.**
- **Chrome et Firefox.** Le code est commun : essaie ton changement dans les deux.
- **Pas de données réelles** dans le code, les tests, les tickets ou les captures.
- **Pas de code illisible.** Le Chrome Web Store et Mozilla refusent le code masqué, et personne ne pourrait nous relire.

## Publier une version

1. Changer la version dans `src/manifest.json` (`version_name` et `version`, qui vaut dix fois plus pour le premier nombre : 4.1.0 devient 40.1.0) et dans `package.json`.
2. Écrire la partie de cette version dans `CHANGELOG.md`.
3. Une fois sur `main`, poser le tag :

   ```sh
   git tag v4.1.0
   git push origin v4.1.0
   ```

4. GitHub vérifie, construit les deux archives et crée la release.
5. Envoyer `customdirecte-…-chrome.zip` sur le Chrome Web Store et `customdirecte-…-firefox.zip` sur [addons.mozilla.org](https://addons.mozilla.org/developers/). Les images et les descriptions des deux fiches sont dans `store/`.
