/** La greffe est ce qui protège EcoleDirecte de nos erreurs, et nous de ses mises à jour. */

const test = require("node:test");
const assert = require("node:assert/strict");
const { charger } = require("./charger.js");

function preparer() {
  const CD = charger(["noyau/calcul.js", "api/greffe.js"]);
  const erreurs = [];
  CD.signaler = (e) => erreurs.push(e.message);
  return { greffer: CD.greffer, erreurs };
}

class Site {
  saluer(nom) { this.appels = (this.appels ?? 0) + 1; return `Bonjour ${nom}`; }
  tomber() { throw new Error("panne du site"); }
}
const neuf = () => class extends Site { saluer(nom) { return super.saluer(nom); } tomber() { return super.tomber(); } };

test("avant, après et autour complètent la méthode du site", () => {
  const { greffer } = preparer();
  const C = neuf();
  const vus = [];
  greffer(C.prototype, ({ avant, apres }) => {
    avant("saluer", (site, [nom]) => { vus.push(nom); });
    apres("saluer", (site, resultat) => `${resultat} !`);
  });
  greffer(C.prototype, ({ autour }) => autour("saluer", (site, args, suite) => { args[0] = args[0].toUpperCase(); return suite(); }));
  assert.equal(new C().saluer("Léa"), "Bonjour LÉA !");
  assert.deepEqual(vus, ["LÉA"]);
});

test("une erreur chez nous laisse le résultat du site, appelé une seule fois", () => {
  const { greffer, erreurs } = preparer();
  for (const casser of [
    ({ avant }) => avant("saluer", () => { throw new Error("raté"); }),
    ({ apres }) => apres("saluer", () => { throw new Error("raté"); }),
    ({ autour }) => autour("saluer", () => { throw new Error("raté"); }),
    ({ autour }) => autour("saluer", (site, args, suite) => { suite(); throw new Error("raté"); }),
  ]) {
    const C = neuf();
    greffer(C.prototype, casser);
    const site = new C();
    assert.equal(site.saluer("Léa"), "Bonjour Léa");
    assert.equal(site.appels, 1);
  }
  assert.equal(erreurs.length, 4);
});

test("une erreur du site reste la sienne", () => {
  const { greffer, erreurs } = preparer();
  const C = neuf();
  greffer(C.prototype, ({ autour }) => autour("tomber", (site, args, suite) => suite()));
  assert.throws(() => new C().tomber(), /panne du site/);
  assert.equal(erreurs.length, 0);
});

test("si une méthode a disparu, aucune n'est modifiée", () => {
  const { greffer } = preparer();
  const C = neuf();
  const { saluer } = C.prototype;
  assert.throws(() => greffer(C.prototype, ({ exiger, apres }) => {
    apres("saluer", () => "changé");
    exiger("disparue");
  }), /disparue/);
  assert.equal(C.prototype.saluer, saluer);
});

test("un champ suivi garde la valeur du site, ou celle qu'on renvoie", () => {
  const { greffer } = preparer();
  const C = neuf();
  const vus = [];
  greffer(C.prototype, ({ champ }) => {
    champ("jour", (site, valeur, avant) => { vus.push([avant, valeur]); });
    champ("liste", (site, valeur) => [...valeur, "ajout"]);
  });
  const [un, deux] = [new C(), new C()];
  un.jour = 1; un.jour = 2; deux.jour = 9;
  un.liste = ["a"];
  assert.deepEqual([un.jour, deux.jour], [2, 9]);
  assert.deepEqual(vus, [[undefined, 1], [1, 2], [undefined, 9]]);
  assert.equal([...un.liste].join(), "a,ajout");
});
