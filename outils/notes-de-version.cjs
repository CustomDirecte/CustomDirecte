/**
 * @fileOverview Écrit les notes d'une version, prises dans CHANGELOG.md.
 * Usage : node outils/notes-de-version.cjs v4.0.0
 * S'arrête si le tag, le manifeste et package.json ne donnent pas la même version.
 */

const fs = require("fs");
const path = require("path");

const lire = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const version = (process.argv[2] ?? "").replace(/^v/, "");

const versions = { "src/manifest.json": JSON.parse(lire("src/manifest.json")).version_name, "package.json": JSON.parse(lire("package.json")).version };
for (const [fichier, v] of Object.entries(versions)) {
  if (v !== version) {
    console.error(`${fichier} annonce la version ${v}, pas « ${version} ».`);
    process.exit(1);
  }
}

const partie = lire("CHANGELOG.md").split(/^## /m).find((p) => p.startsWith(`${version} `));
if (!partie) {
  console.error(`CHANGELOG.md n'a pas de partie « ## ${version} ».`);
  process.exit(1);
}
console.log(partie.slice(partie.indexOf("\n")).trim());
