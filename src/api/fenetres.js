/**
 * @fileOverview Fenêtres : on complète `modalService.show`, par où passent toutes les modales du site.
 */

(() => {
  if (!CD.extensionActive) return;
  const modificateurs = [];
  const ouvertes = new Set();
  // Jamais deux fois le même numéro : le site laisserait en place la seconde fenêtre qui le porte.
  let dernierId = 1000;

  /**
   * Modifie chaque fenêtre avant sa création, qu'elle vienne du site ou de l'extension.
   * `modifier` est rappelé quand le thème change : il doit seulement remplir `classes` et `options`.
   * @param {(fenetre: { contenu: any, options: object, classes: Set<string> }) => void} modifier
   */
  CD.surFenetre = (modifier) => { modificateurs.push(modifier); };

  function preparer(contenu, options) {
    const fenetre = { contenu, options: { ...options }, classes: new Set() };
    for (const modifier of modificateurs) {
      try {
        modifier(fenetre);
      } catch (erreur) {
        CD.signaler(erreur);
      }
    }
    return fenetre;
  }

  const joindre = (classe, ajouts) => [classe, ...ajouts].filter(Boolean).join(" ");

  CD.site.quandPret(() => {
    try {
      CD.greffer(CD.site.classe("fenetres").prototype, ({ autour }) => autour("show", (service, args, suite) => {
        const [contenu, options] = args;
        const fenetre = preparer(contenu, options);
        args[1] = { ...fenetre.options, class: joindre(fenetre.options.class, fenetre.classes) };
        const reference = suite();
        garderClasses(reference, { contenu, options, classe: fenetre.options.class });
        return reference;
      }));
    } catch (erreur) {
      CD.mettreEnPause("Style des fenêtres", erreur);
    }
  });

  /** Le site peut changer la classe d'une fenêtre ouverte : on garde les nôtres. */
  function garderClasses(reference, demande) {
    const setClass = reference?.setClass;
    if (typeof setClass !== "function") return;
    let { classe } = demande;
    const poser = () => setClass(joindre(classe, preparer(demande.contenu, demande.options).classes));
    reference.setClass = (nouvelle) => { classe = nouvelle; poser(); };
    ouvertes.add(poser);
    reference.onHidden?.subscribe?.(() => ouvertes.delete(poser));
  }

  /** Fait relire leurs classes aux fenêtres déjà ouvertes. */
  CD.actualiserFenetres = () => { if (ouvertes.size) CD.site.dedans(() => ouvertes.forEach((poser) => poser())); };

  /**
   * Ouvre une fenêtre du site avec notre contenu. Échap, fond grisé et focus sont gérés par le site.
   * @param {object} options
   * @param {string} options.titre
   * @param {string} [options.classe] - Taille du site : "modal-lg", "modal-dialog-scrollable"…
   * @param {object} [options.options] - Options du site : `{ backdrop: false }`…
   * @param {() => void} [options.surFermeture] - Appelée une fois la fenêtre fermée, quel que soit le moyen.
   * @param {(corps: HTMLElement, pied: HTMLElement, fermer: () => void) => void} options.remplir
   */
  CD.ouvrirFenetre = ({ titre, classe, remplir, options, surFermeture }) => {
    const service = CD.site.service("fenetres");
    const id = ++dernierId;
    const reference = CD.site.dedans(() => service.show("", { ...options, id, class: classe, ariaLabelledBy: `cd-titre-${id}` }));
    if (surFermeture) reference.onHidden.subscribe(surFermeture);
    const fermer = () => CD.site.dedans(() => reference.hide());
    const contenu = [...document.querySelectorAll("modal-container .modal-content")].at(-1);
    const fermeture = CD.creer("button", { type: "button", className: "btn-close", ariaLabel: "Fermer cette fenêtre" });
    fermeture.addEventListener("click", fermer);
    const corps = CD.creer("div", { className: "modal-body" });
    const pied = CD.creer("div", { className: "modal-footer" });
    contenu.replaceChildren(
      CD.creer("div", { className: "modal-header" }, CD.creer("h2", { className: "modal-title", id: `cd-titre-${id}`, textContent: titre }), fermeture),
      corps, pied);
    remplir(corps, pied, fermer);
  };

  let volet = null; // { id, fermer }

  /**
   * Ouvre un volet à droite. La page reste visible et utilisable à côté. Un seul volet à la fois.
   * @param {object} options - Comme `CD.ouvrirFenetre`, plus :
   * @param {string} options.id - Rouvrir le même volet le ferme.
   * @param {number} [options.largeur] - En pixels.
   */
  CD.ouvrirVolet = ({ id, largeur = 460, surFermeture, remplir, ...options }) => {
    const ouvert = volet;
    ouvert?.fermer();
    if (ouvert?.id === id) return;
    const racine = document.documentElement;
    const ce = { id, fermer: () => {} };
    volet = ce;
    CD.ouvrirFenetre({
      ...options,
      classe: "cd-volet modal-dialog-scrollable",
      options: { backdrop: false, ignoreBackdropClick: true },
      surFermeture() {
        if (volet === ce) {
          volet = null;
          racine.style.removeProperty("--cd-volet");
        }
        surFermeture?.();
      },
      remplir(corps, pied, fermer) {
        ce.fermer = fermer;
        racine.style.setProperty("--cd-volet", `${largeur}px`);
        corps.closest(".modal-content").style.setProperty("--cd-largeur", `${largeur}px`);
        remplir(corps, pied, fermer);
      },
    });
  };
})();
