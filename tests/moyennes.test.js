const test = require("node:test");
const assert = require("node:assert/strict");
const { charger } = require("./charger.js");

const CD = charger(["noyau/calcul.js"]);
const note = (ramenee, coef = 1) => ({ ramenee, coef });
const matiere = (notes, { coef = 1, sousMatiere = false } = {}) => ({ notes, coef, sousMatiere });

test("lit les nombres d'EcoleDirecte, et rien d'autre", () => {
  assert.equal(CD.nombre("14,5"), 14.5);
  assert.equal(CD.nombre(" 12.25 "), 12.25);
  for (const texte of ["Abs", "Disp", "", null, undefined, "12/20"]) assert.equal(CD.nombre(texte), null);
});

test("arrondit au centième comme EcoleDirecte", () => {
  assert.equal(CD.arrondir(13.335), 13.34);
  assert.equal(CD.arrondir(1.005), 1.01);
  assert.equal(CD.formater(14.5), "14,5");
});

test("pondère les notes et ignore celles qui ne comptent pas", () => {
  const maths = matiere([note(15), note(17, 4), note(null, 3)]);
  CD.calculerMoyennes([maths]);
  assert.equal(maths.moyenne, 16.6);
});

test("une matière prend la moyenne de ses sous-matières", () => {
  const francais = matiere([]);
  const oral = matiere([note(12)], { sousMatiere: true });
  const ecrit = matiere([note(15)], { sousMatiere: true, coef: 2 });
  const sport = matiere([note(10)]);
  CD.calculerMoyennes([francais, oral, ecrit, sport]);
  assert.equal(francais.moyenne, 14);
  assert.equal(sport.moyenne, 10);
});

test("une matière en option n'ajoute que ses points au-dessus de 10", () => {
  const base = { moyenne: 12, coef: 4 };
  assert.equal(CD.moyenneMatieres([base, { moyenne: 14, coef: 1, option: 10 }]), 13);
  assert.equal(CD.moyenneMatieres([base, { moyenne: 6, coef: 1, option: 10 }]), 12);
});

test("coefficients à zéro : une matière ne compte pas, sauf si aucune n'en a", () => {
  assert.equal(CD.moyenneMatieres([{ moyenne: 10, coef: 2 }, { moyenne: 20, coef: 0 }]), 10);
  assert.equal(CD.moyenneMatieres([{ moyenne: 10, coef: 0 }, { moyenne: 20, coef: 0 }]), 15);
  assert.equal(CD.moyenneMatieres([{ moyenne: null, coef: 1 }]), null);
});
