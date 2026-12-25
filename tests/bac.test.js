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

test("la moyenne à viser mène pile à la mention, en changeant aussi le trimestre en cours", () => {
  // Terminale, deuxième trimestre en cours : la première et le premier trimestre ne bougent plus.
  const etat = { ...bac.DEPART, periodes: 3, moment: { annee: "terminale", finies: 1, sur: 3 } };
  const toutes = bac.groupes(etat).flatMap((g) => g.lignes.flatMap((l) => bac.cases(etat, g, l.id).map((c, i) => ({ c, jouee: bac.estJouee(etat, g, i) }))));
  const jouees = Object.fromEntries(toutes.filter((x) => x.jouee).map((x, i) => [x.c, String(10 + i % 5)]));
  const enCours = Object.fromEntries(toutes.filter((x) => x.c.endsWith("-t:3:2")).map((x) => [x.c, "11"]));
  const calcul = bac.calculer({ ...etat, notes: { ...jouees, ...enCours } });
  assert.equal(calcul.niveau, 11);
  assert.equal(Math.round(calcul.enJeu * 100) / 100, 67 - Math.round(bac.groupes(etat).find((g) => g.continu && g.annee === "terminale").lignes.reduce((s, l) => s + l.coef, 0) / 3 * 100) / 100);
  for (const { min, besoin } of calcul.objectifs.filter((o) => o.etat === "possible")) {
    const finir = (note) => bac.calculer({ ...etat, notes: { ...Object.fromEntries(toutes.map((x) => [x.c, String(note)])), ...jouees } }).moyenne;
    assert.ok(finir(besoin) >= min, `${besoin} suffit pour ${min}`);
    assert.ok(finir(besoin - 0.03) < min, `moins de ${besoin} ne suffit pas pour ${min}`);
  }
});

test("ce qui est joué dépend du moment de l'année", () => {
  const jouees = (moment, periodes = 3) => [...bac.groupes(bac.DEPART).flatMap((g) => bac.cases({ ...bac.DEPART, periodes }, g, g.lignes[0].id).filter((_, i) => bac.estJouee({ moment, periodes }, g, i)))];
  assert.deepEqual(jouees(null), [], "moment inconnu : tout peut bouger");
  assert.deepEqual(jouees({ annee: "premiere", finies: 1, sur: 3 }), ["hg-p:3:1"]);
  assert.deepEqual(jouees({ annee: "terminale", finies: 1, sur: 3 }), ["hg-p:3:1", "hg-p:3:2", "hg-p:3:3", "hg-t:3:1", "francais-ecrit"]);
  assert.deepEqual(jouees({ annee: "terminale", finies: 2, sur: 3 }, 0), ["hg-p", "francais-ecrit"], "à l'année : la moyenne n'est pas finie");
});

test("suit la mention choisie, sinon la prochaine au-dessus de la moyenne", () => {
  const moment = { annee: "terminale", finies: 1, sur: 1 };
  const avec = (note) => bac.calculer({ ...bac.DEPART, moment, notes: Object.fromEntries(bac.groupes(bac.DEPART).filter((g) => !g.finales).flatMap((g) => g.lignes.map((l) => [l.id, String(note)]))) });
  assert.equal(bac.objectifVise(avec(13), 16).min, 16);
  for (const [note, min] of [[9, 10], [11, 12], [13, 14], [17, 18], [0, 10]]) assert.equal(bac.objectifVise(avec(note), null).min, min, `avec ${note}`);
  assert.equal(bac.objectifVise(bac.calculer(bac.DEPART), null).min, 12, "sans note : assez bien");
  const { maximum, objectifs } = avec(13);
  assert.equal(maximum, 16.36);
  assert.equal(objectifs.find((o) => o.min === 18).etat, "impossible");
});

test("une note passée qui manque compte comme la moyenne actuelle", () => {
  const moment = { annee: "terminale", finies: 0, sur: 1 };
  const { niveau, objectifs } = bac.calculer({ ...bac.DEPART, moment, notes: { "hg-t": "14" } });
  assert.equal(niveau, 14);
  assert.equal(objectifs.find((o) => o.min === 14).besoin, 14);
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
