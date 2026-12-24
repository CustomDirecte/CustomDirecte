/**
 * @fileOverview Prépare l'extension pour Chrome et Firefox. Les fichiers sont les mêmes : seul le manifeste change.
 *
 * Usage : node outils/construire.cjs [--dev] [--vers dossier] [chrome] [firefox]
 *   sans navigateur : les deux
 *   --dev           : garde les données fictives et les outils de développement, sans archive
 *   --vers          : dossier de sortie (par défaut : dist)
 */

const fs = require("fs");
const path = require("path");
const { parseArgs } = require("util");
const { zipper } = require("./zip.cjs");

const racine = path.join(__dirname, "..");
const source = path.join(racine, "src");
const DEV = ["demo", "dev"];

/** Ce que chaque navigateur attend dans le manifeste. `src/manifest.json` est écrit pour Chrome. */
const NAVIGATEURS = {
  chrome: (manifeste) => manifeste,
  firefox: ({ version_name, minimum_chrome_version, ...manifeste }) => ({
    ...manifeste,
    browser_specific_settings: {
      gecko: {
        // Identifiant de la fiche publiée en 2024 : sans lui, les utilisateurs actuels n'auraient pas la mise à jour.
        id: "{1c8331de-d996-453d-b08a-463ca9588149}",
        // 128 suffirait au code. 140 est la première version à lire la déclaration ci-dessous.
        strict_min_version: "140.0",
        data_collection_permissions: { required: ["none"] },
      },
    },
  }),
};

/** Retire les données fictives et les outils de développement. */
function rendrePublic(manifeste) {
  const garder = (fichiers) => fichiers.filter((f) => !DEV.some((d) => f.startsWith(`${d}/`)));
  return {
    ...manifeste,
    name: "CustomDirecte",
    description: "Ajoute de nouvelles options sur EcoleDirecte ! Afficher votre moyenne générale, personnaliser l'interface...",
    content_scripts: manifeste.content_scripts
      .map((s) => ({ ...s, js: garder(s.js), ...(s.css ? { css: garder(s.css) } : {}) }))
      .filter((s) => s.js.length),
  };
}

/** Vide un dossier construit auparavant. Un dossier qui contient autre chose n'est jamais touché. */
function preparer(cible) {
  if (!fs.existsSync(cible) || !fs.readdirSync(cible).length) return;
  const ancien = path.join(cible, "manifest.json");
  if (!fs.existsSync(ancien) || !JSON.parse(fs.readFileSync(ancien, "utf8")).name.startsWith("CustomDirecte")) {
    throw new Error(`${cible} contient autre chose qu'une version de CustomDirecte. Choisis un autre dossier.`);
  }
  fs.rmSync(cible, { recursive: true });
}

function construire(navigateur, { dev, vers }) {
  const cible = path.join(vers, dev ? `${navigateur}-dev` : navigateur);
  preparer(cible);
  fs.cpSync(source, cible, { recursive: true, filter: (f) => dev || !DEV.includes(path.relative(source, f)) });
  fs.copyFileSync(path.join(racine, "LICENSE"), path.join(cible, "LICENSE"));

  const base = JSON.parse(fs.readFileSync(path.join(source, "manifest.json"), "utf8"));
  const manifeste = NAVIGATEURS[navigateur](dev ? base : rendrePublic(base));
  fs.writeFileSync(path.join(cible, "manifest.json"), `${JSON.stringify(manifeste, null, 2)}\n`);
  console.log(`${navigateur} ${base.version_name} : ${cible}`);

  if (dev) return;
  const archive = path.join(vers, `customdirecte-${base.version_name}-${navigateur}.zip`);
  zipper(cible, archive);
  console.log(`  archive : ${archive}`);
}

const { values: options, positionals: demandes } = parseArgs({
  allowPositionals: true,
  options: { dev: { type: "boolean", default: false }, vers: { type: "string", default: path.join(racine, "dist") } },
});
const inconnu = demandes.find((n) => !Object.hasOwn(NAVIGATEURS, n));
if (inconnu) {
  console.error(`Navigateur inconnu : ${inconnu}. Choix possibles : ${Object.keys(NAVIGATEURS).join(", ")}.`);
  process.exit(1);
}
for (const navigateur of demandes.length ? demandes : Object.keys(NAVIGATEURS)) construire(navigateur, options);
