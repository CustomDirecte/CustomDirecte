/**
 * @fileOverview Prépare la version publique : sans données fictives ni outils de développement.
 * Usage : node outils/construire.cjs [dossier]   (par défaut : dist/customdirecte)
 */

const fs = require("fs");
const path = require("path");

const racine = path.join(__dirname, "..");
const source = path.join(racine, "src");
const cible = path.resolve(process.argv[2] ?? path.join(racine, "dist", "customdirecte"));
const EXCLUS = ["demo", "dev"];

// Jamais par-dessus un dossier qui contient déjà quelque chose.
if (fs.existsSync(cible) && fs.readdirSync(cible).length) {
  console.error(`${cible} n'est pas vide. Supprime-le ou choisis un autre dossier.`);
  process.exit(1);
}
fs.cpSync(source, cible, {
  recursive: true,
  filter: (f) => !EXCLUS.includes(path.relative(source, f)) && !f.endsWith(".md"),
});

const manifeste = JSON.parse(fs.readFileSync(path.join(source, "manifest.json"), "utf8"));
const estExclu = (f) => EXCLUS.some((d) => f.startsWith(`${d}/`));
manifeste.name = "CustomDirecte";
manifeste.description = "Ajoute de nouvelles options sur EcoleDirecte ! Afficher votre moyenne générale, personnaliser l'interface...";
manifeste.content_scripts = manifeste.content_scripts
  .map((s) => ({ ...s, js: s.js.filter((f) => !estExclu(f)), ...(s.css ? { css: s.css.filter((f) => !estExclu(f)) } : {}) }))
  .filter((s) => s.js.length);
fs.writeFileSync(path.join(cible, "manifest.json"), `${JSON.stringify(manifeste, null, 2)}\n`);
fs.copyFileSync(path.join(racine, "LICENSE"), path.join(cible, "LICENSE"));
console.log(`Version ${manifeste.version_name} prête dans ${cible}`);
