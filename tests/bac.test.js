const test = require("node:test");
const assert = require("node:assert/strict");
const { charger } = require("./charger.js");

const { bac } = charger(["noyau/calcul.js", "modules/bac/calcul.js", "modules/bac/matieres.js"]);

/** Associe des noms de matières. Renvoie `{ ligne du bac: matière choisie }`. */
function associer(noms, voie = "generale", serie = "STMG") {
  const trouvees = bac.associer({ voie, serie }, noms.map((nom, i) => ({ cle: String(i), nom })));
  return Object.fromEntries([...trouvees].map(([ligne, { choix }]) => [ligne, choix.map((m) => m.nom).join(" + ")]));
}

test("les coefficients font 100, en voie générale et dans chaque série", () => {
  assert.equal(bac.calculer({ ...bac.DEPART }).total, 100);
  for (const serie of Object.keys(bac.SERIES)) assert.equal(bac.calculer({ ...bac.DEPART, voie: "technologique", serie }).total, 100, serie);
});

test("9,996 ne donne pas le bac", () => {
  const notes = Object.fromEntries(bac.groupes(bac.DEPART).flatMap((g) => g.lignes.map((l) => [l.id, "10"])));
  assert.equal(bac.calculer({ ...bac.DEPART, notes }).palier.code, "admis");
  notes["emc-t"] = "9,6"; // coefficient 1 sur 100 : 9,996
  const { moyenne, palier } = bac.calculer({ ...bac.DEPART, notes });
  assert.equal(moyenne, 9.99);
  assert.equal(palier.code, "rattrapage");
});

test("reconnaît les matières malgré les abréviations", () => {
  const r = associer(["HISTOIRE-GEOGRAPHIE", "ENS. MORAL & CIVIQUE", "ANGLAIS LV1", "ESPAGNOL LV2", "ED.PHYSIQUE & SPORT.", "ENS. SCIENTIFIQUE"]);
  assert.equal(r["hg-t"], "HISTOIRE-GEOGRAPHIE");
  assert.equal(r["emc-t"], "ENS. MORAL & CIVIQUE");
  assert.equal(r["lva-t"], "ANGLAIS LV1");
  assert.equal(r["lvb-t"], "ESPAGNOL LV2");
  assert.equal(r["eps-t"], "ED.PHYSIQUE & SPORT.");
  assert.equal(r["sciences-t"], "ENS. SCIENTIFIQUE");
});

test("réunit histoire et géographie quand elles sont séparées", () => {
  assert.equal(associer(["HISTOIRE", "GEOGRAPHIE", "HISTOIRE DES ARTS"])["hg-t"], "HISTOIRE + GEOGRAPHIE");
});

test("n'associe jamais une matière à une épreuve finale", () => {
  const r = associer(["PHILOSOPHIE", "PHYSIQUE-CHIMIE", "MATHEMATIQUES"]);
  for (const finale of ["philosophie", "specialite-1", "specialite-2", "grand-oral"]) assert.ok(!(finale in r), finale);
});

test("reconnaît le découpage de l'année et la classe", () => {
  const decouper = (noms) => bac.detecterDecoupage(noms.map((periode) => ({ periode })))?.nombre ?? null;
  assert.equal(decouper(["1er Trimestre", "2ème Trimestre", "3ème Trimestre"]), 3);
  assert.equal(decouper(["Premier semestre"]), 2);
  assert.equal(decouper(["Janvier"]), null);
  assert.equal(bac.detecterAnnee("TG2"), "terminale");
  assert.equal(bac.detecterAnnee("1ère G4"), "premiere");
  assert.equal(bac.detecterAnnee("2nde 4"), null);
});
