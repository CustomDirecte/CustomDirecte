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
  const presents = ["api", "noyau", "modules", "reglages", "mobile", "demo", "dev"].flatMap(lister).filter((f) => /\.(js|css)$/.test(f));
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

test("Chrome et Firefox : mêmes fichiers, sans données fictives ni outils de développement", (t) => {
  const vers = fs.mkdtempSync(path.join(os.tmpdir(), "customdirecte-"));
  t.after(() => fs.rmSync(vers, { recursive: true, force: true }));
  const construire = () => execFileSync(process.execPath, [path.join(__dirname, "..", "outils", "construire.cjs"), "--vers", vers]);
  construire();
  construire(); // une deuxième fois : l'ancienne version est remplacée

  const contenu = (navigateur) => fs.readdirSync(path.join(vers, navigateur), { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => path.join(f.parentPath, f.name)).filter((f) => path.basename(f) !== "manifest.json")
    .map((f) => [path.relative(path.join(vers, navigateur), f), fs.readFileSync(f, "base64")]).sort();
  assert.deepEqual(contenu("chrome"), contenu("firefox"));

  const lire = (navigateur) => JSON.parse(fs.readFileSync(path.join(vers, navigateur, "manifest.json"), "utf8"));
  for (const navigateur of ["chrome", "firefox"]) {
    const publie = lire(navigateur);
    assert.equal(publie.name, "CustomDirecte");
    assert.equal(publie.version, manifeste.version);
    assert.ok(!charges(publie).some((f) => /^(demo|dev)\//.test(f)));
    for (const absent of ["demo", "dev"]) assert.ok(!fs.existsSync(path.join(vers, navigateur, absent)), absent);
    for (const f of charges(publie)) assert.ok(fs.existsSync(path.join(vers, navigateur, f)), f);
    assert.ok(fs.statSync(path.join(vers, `customdirecte-${manifeste.version_name}-${navigateur}.zip`)).size > 100_000);
  }
  const { version_name, minimum_chrome_version, ...commun } = lire("chrome");
  const { browser_specific_settings: { gecko }, ...firefox } = lire("firefox");
  assert.deepEqual(firefox, commun);
  // Changer cet identifiant couperait les mises à jour de tous les utilisateurs de Firefox.
  assert.equal(gecko.id, "{1c8331de-d996-453d-b08a-463ca9588149}");
  assert.deepEqual(gecko.data_collection_permissions, { required: ["none"] });
});

test("un dossier qui contient autre chose n'est jamais vidé", (t) => {
  const vers = fs.mkdtempSync(path.join(os.tmpdir(), "customdirecte-"));
  t.after(() => fs.rmSync(vers, { recursive: true, force: true }));
  const fichier = path.join(vers, "chrome", "photo.txt");
  fs.mkdirSync(path.dirname(fichier));
  fs.writeFileSync(fichier, "à garder");
  assert.throws(() => execFileSync(process.execPath, [path.join(__dirname, "..", "outils", "construire.cjs"), "--vers", vers, "chrome"], { stdio: "pipe" }));
  assert.equal(fs.readFileSync(fichier, "utf8"), "à garder");
});

test("aucun dégradé répété : Firefox en perd les traits fins", () => {
  for (const f of ["noyau", "modules", "reglages", "popup"].flatMap(lister).filter((f) => f.endsWith(".css"))) {
    assert.doesNotMatch(fs.readFileSync(path.join(SRC, f), "utf8"), /:[^;]*repeating-\w+-gradient\(/, f);
  }
});

test("le mode sombre ne dépend pas du repère de Dark Reader, perdu au chargement", () => {
  for (const f of ["noyau", "modules", "reglages", "popup"].flatMap(lister).filter((f) => /\.(css|js)$/.test(f))) {
    assert.doesNotMatch(fs.readFileSync(path.join(SRC, f), "utf8"), /darkreader-?scheme/i, f);
  }
});

test("le numéro de version suit celui du store", () => {
  // Le Chrome Web Store a déjà reçu 30.0.3, et Firefox 20.0.6 : la version interne doit toujours être plus grande.
  assert.ok(Number(manifeste.version.split(".")[0]) > 30);
  const [majeure, ...suite] = manifeste.version_name.split(".");
  assert.equal(manifeste.version, [Number(majeure) * 10, ...suite].join("."));
});
