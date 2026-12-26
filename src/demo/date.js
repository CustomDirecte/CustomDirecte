/**
 * @fileOverview Date simulée : le site et l'extension se croient à un autre moment, et l'heure continue d'avancer.
 * Chargé avant tout le reste, pour que rien ne lise la vraie heure. Elle se choisit dans le menu de l'icône.
 */

(() => {
  const decalage = Number(localStorage.getItem("customdirecte.demo.date")); // en millisecondes
  if (!decalage) return;
  const Vraie = Date;
  const maintenant = () => Vraie.now() + decalage;
  window.Date = new Proxy(Vraie, {
    construct: (cible, args, nouvelle) => Reflect.construct(cible, args.length ? args : [maintenant()], nouvelle),
    apply: () => new Vraie(maintenant()).toString(),
    get: (cible, nom, recepteur) => (nom === "now" ? maintenant : Reflect.get(cible, nom, recepteur)),
  });
})();
