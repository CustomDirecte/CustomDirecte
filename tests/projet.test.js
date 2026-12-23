/** Règles du projet : manifeste complet, API séparée, version publique propre. */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { SRC } = require("./charger.js");

const manifeste = JSON.parse(fs.readFileSync(path.join(SRC, "manifest.json"), "utf8"));
const charges = (m) => m.content_scripts.flatMap((s) => [...s.js, ...(s.css ?? [])]);
const lister = (dossier) => fs.readdirSync(path.join(SRC, dossier), { recursive: true })
  .map((f) => path.posix.join(dossier, f.replaceAll("\\", "/")));

test("le manifeste charge chaque fichier une fois, et aucun ne manque", () => {
  const liste = charges(manifeste);
  assert.equal(new Set(liste).size, liste.length, "fichier en double");
  for (const f of liste) assert.ok(fs.existsSync(path.join(SRC, f)), `absent : ${f}`);
  const presents = ["api", "noyau", "modules", "reglages", "demo", "dev"].flatMap(lister).filter((f) => /\.(js|css)$/.test(f));
  assert.deepEqual(presents.filter((f) => !liste.includes(f)), [], "fichiers jamais chargés");
});

test("aucune permission demandée", () => {
  for (const cle of ["permissions", "host_permissions", "optional_permissions", "background"]) assert.ok(!(cle in manifeste), cle);
});

test("seul api/ touche aux rouages du site", () => {
  const INTERDITS = /_destroyRef|_ngZone|ngZone|getAllAngularTestabilities|\.prototype\b|inflightRequestCancelling|navigateByUrl|\.subscribe\(|schedulerService|cdtUserService|nativeElement/;
  for (const f of ["noyau", "modules", "reglages", "demo", "dev"].flatMap(lister).filter((f) => f.endsWith(".js"))) {
    const lignes = fs.readFileSync(path.join(SRC, f), "utf8").split("\n");
    lignes.forEach((ligne, i) => {
      if (!/^\s*(\*|\/\/|\/\*)/.test(ligne)) assert.doesNotMatch(ligne, INTERDITS, `${f}:${i + 1}`);
    });
  }
});

test("chaque nom utilisé existe dans le contrat", () => {
  const code = lister("api").filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(SRC, f), "utf8")).join("\n");
  const contrat = fs.readFileSync(path.join(SRC, "api/contrat.js"), "utf8");
  for (const [, nom] of code.matchAll(/CD\.site\.(?:composant|service|serviceCharge|classe|outil|element)\("(\w+)"/g)) {
    assert.match(contrat, new RegExp(`\\b${nom}: `), nom);
  }
});

test("la version publique n'a ni données fictives ni outils de développement", (t) => {
  const cible = fs.mkdtempSync(path.join(os.tmpdir(), "customdirecte-"));
  t.after(() => fs.rmSync(cible, { recursive: true, force: true }));
  execFileSync(process.execPath, [path.join(__dirname, "..", "outils", "construire.cjs"), cible]);
  const publie = JSON.parse(fs.readFileSync(path.join(cible, "manifest.json"), "utf8"));
  assert.equal(publie.name, "CustomDirecte");
  assert.ok(!charges(publie).some((f) => /^(demo|dev)\//.test(f)));
  for (const absent of ["demo", "dev"]) assert.ok(!fs.existsSync(path.join(cible, absent)), absent);
  for (const f of charges(publie)) assert.ok(fs.existsSync(path.join(cible, f)), f);
});

test("le numéro de version suit celui du store", () => {
  // Le store a déjà reçu 30.0.3 : la version interne doit toujours être plus grande.
  assert.ok(Number(manifeste.version.split(".")[0]) > 30);
  const [majeure, ...suite] = manifeste.version_name.split(".");
  assert.equal(manifeste.version, [Number(majeure) * 10, ...suite].join("."));
});
