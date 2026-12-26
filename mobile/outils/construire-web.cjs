/**
 * @fileOverview Fabrique `customdirecte.js`, le code que les applications injectent dans EcoleDirecte :
 * les scripts et les styles de l'extension qui tournent dans la page (`src/manifest.json`), puis les écrans de
 * téléphone (`src/mobile/`, que l'extension montre aussi sur une fenêtre étroite) et ce qui n'est qu'à l'application
 * (`mobile/web/`).
 *
 * Usage : node mobile/outils/construire-web.cjs [--demo] [--vers fichier]
 *   --demo : version démo, avec le mode démo de l'extension toujours actif
 */

const fs = require("fs");
const path = require("path");
const { parseArgs } = require("util");

const racine = path.join(__dirname, "..", "..");
const source = path.join(racine, "src");
const web = path.join(racine, "mobile", "web");

const { values: { demo, vers } } = parseArgs({
  options: { demo: { type: "boolean", default: false }, vers: { type: "string", default: path.join(web, "dist", "customdirecte.js") } },
});

// Après l'extension. `vues.js` donne les briques des écrans, `reglages.js` déclare les modules dont les autres
// lisent les valeurs, `interface.js` passe en dernier.
const ecran = (f) => path.join(source, "mobile", f);
const propre = (f) => path.join(web, f);
const MOBILE = [
  propre("pont.js"), ecran("vues.js"), propre("reglages.js"), propre("apercu.js"), propre("session.js"),
  ...["donnees.js", "edt.js", "devoirs.js", "analyse.js", "notes.js", "messages.js", "accueil.js", "menu.js", "interface.js"].map(ecran),
];
/** Ce que l'application redessine pour le téléphone : la version de l'extension reste dehors. */
const REMPLACES = ["modules/cours/edt.js"];

const lire = (fichier) => fs.readFileSync(fichier, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

function assembler() {
  const manifeste = JSON.parse(lire(path.join(source, "manifest.json")));
  // Les blocs du monde de la page. Le pont avec le bouton de l'extension et les outils de développement restent dehors.
  const blocs = manifeste.content_scripts.filter((s) => s.world === "MAIN");
  // Les écrans de téléphone sont ajoutés plus bas, après le pont de l'application.
  const garder = (f) => (demo || !f.startsWith("demo/")) && !f.startsWith("mobile/") && !REMPLACES.includes(f);
  const scripts = [
    // Avant l'extension : son mode démo lit ce choix en démarrant.
    ...(demo ? [path.join(web, "demo.js")] : []),
    ...blocs.flatMap((b) => b.js).filter(garder).map((f) => path.join(source, f)),
    ...MOBILE,
  ];
  const styles = [
    ...blocs.flatMap((b) => b.css ?? []).filter(garder).map((f) => path.join(source, f)),
    ecran("appli.css"),
    ecran("vues.css"),
  ];
  const version = manifeste.version_name ?? manifeste.version;

  // La classe `stylus` : Dark Reader laisse ces styles tels quels, comme ceux de l'extension sur ordinateur.
  return `/* CustomDirecte ${version}, pour les applications mobiles. Fichier généré : ne pas modifier. */
(function () {
if (!/(^|\\.)ecoledirecte\\.com$/.test(location.hostname) || window.CDAppli) return;

function lancer() {
${scripts.map((f) => `/* ${path.relative(racine, f).replace(/\\/g, "/")} */\n${lire(f)}`).join("\n;\n")}
;
const feuille = document.createElement("style");
feuille.className = "stylus cd-appli";
feuille.textContent = ${JSON.stringify(styles.map(lire).join("\n"))};
document.documentElement.append(feuille);
window.CD = CD;
}

// Une application peut l'exécuter avant que la page ait sa balise racine, contrairement à une extension.
// L'observateur passe avant le premier script du site.
if (document.documentElement) lancer();
else new MutationObserver((changements, observateur) => {
  if (!document.documentElement) return;
  observateur.disconnect();
  lancer();
}).observe(document, { childList: true });
})();
`;
}

const code = assembler();
new (require("vm").Script)(code, { filename: "customdirecte.js" }); // une erreur de syntaxe se voit ici, pas sur le téléphone
fs.mkdirSync(path.dirname(vers), { recursive: true });
fs.writeFileSync(vers, code);
console.log(`${vers} : ${Math.round(code.length / 1024)} Ko${demo ? " (avec les données fictives)" : ""}`);
