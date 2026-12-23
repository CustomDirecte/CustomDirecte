/**
 * @fileOverview Connexion à l'application Angular d'EcoleDirecte.
 *
 * Angular passe la définition de chaque composant à `createRenderer` avant de l'afficher : on s'y branche pour
 * greffer nos ajouts (greffe.js) au bon moment. Son injecteur donne les services que le site utilise déjà.
 * Ce sont des rouages internes. S'ils changent, on le signale et on ne touche à rien : le site reste tel quel.
 */

CD.site = {};

(() => {
  const DELAI_MAX = 30_000;
  const { composants, elements, services, outils } = CD.CONTRAT;
  const enAttente = new Map(); // sélecteur → greffes à poser au premier affichage
  const affiches = new Map(); // sélecteur → prototype d'un composant déjà affiché
  const aLaConnexion = [];
  let zone = null;
  let injecteur = null;

  const connaitre = (liste, nom) => {
    if (!Object.hasOwn(liste, nom)) throw new Error(`Absent du contrat : ${nom}`);
    return liste[nom];
  };

  /* ── Zone Angular ── */

  /** Exécute dans Angular : le site redessine ce qui a changé. */
  CD.site.dedans = (fn) => zone.run(fn);

  /** Exécute hors d'Angular : minuteurs et observateurs ne provoquent aucun affichage. */
  CD.site.dehors = (fn) => zone.runOutsideAngular(fn);

  /** Appelle `fn` dès que le site est accessible, tout de suite s'il l'est déjà. */
  CD.site.quandPret = (fn) => { if (injecteur) fn(); else aLaConnexion.push(fn); };

  /** Classe Observable du site : le sommet de la famille à laquelle appartient cet évènement d'Angular. */
  CD.site.lireObservable = () => {
    let prototype = Object.getPrototypeOf(zone.onUnstable);
    while (Object.getPrototypeOf(prototype) !== Object.prototype) prototype = Object.getPrototypeOf(prototype);
    return prototype.constructor;
  };

  /* ── Composants ── */

  function poser(selecteur, prototype, { quoi, preparer }) {
    try {
      CD.greffer(prototype, preparer);
    } catch (erreur) {
      CD.mettreEnPause(quoi, new Error(`<${selecteur}> ${erreur.message}`, { cause: erreur }));
    }
  }

  /**
   * Complète un composant du site, une seule fois, avant son premier affichage (tout de suite s'il est déjà là).
   * Plusieurs adaptateurs peuvent compléter le même composant : ils se posent dans l'ordre des appels.
   * @param {string} nom - Nom dans `CD.CONTRAT.composants`.
   * @param {string} quoi - Ce qui s'arrête si le site a changé, en mots d'élève : "Emploi du temps".
   * @param {(greffe: object) => void} preparer - Voir greffe.js.
   */
  CD.site.composant = (nom, quoi, preparer) => {
    const selecteur = connaitre(composants, nom);
    const greffe = { quoi, preparer };
    if (affiches.has(selecteur)) poser(selecteur, affiches.get(selecteur), greffe);
    else enAttente.set(selecteur, [...(enAttente.get(selecteur) ?? []), greffe]);
  };

  /** Élément de la page du site, ou null. @param {string} nom - Nom dans `CD.CONTRAT.elements`. */
  CD.site.element = (nom, racine = document) => racine.querySelector(connaitre(elements, nom));

  /* ── Services ── */

  const possede = (cible, methodes) => methodes.every((m) => typeof cible?.[m] === "function");
  const disparu = (nom, methodes) => new Error(`Disparu du site : ${nom} (${methodes.join(", ")})`);

  /** Classe d'un service déjà connu du site. */
  CD.site.classe = (nom) => {
    const methodes = connaitre(services, nom);
    const classe = [...injecteur.records.keys()].find((c) => typeof c === "function" && possede(c.prototype, methodes));
    if (!classe) throw disparu(nom, methodes);
    return classe;
  };

  /** Instance unique d'un service, celle que le site utilise. */
  CD.site.service = (nom) => injecteur.get(CD.site.classe(nom));

  /** Cherche une classe dans les fichiers déjà chargés par le site : rien de plus n'est téléchargé. */
  async function chercher(convient) {
    const fichiers = new Set(performance.getEntriesByType("resource").map((r) => r.name)
      .filter((n) => n.startsWith(`${location.origin}/`) && /\/chunk-[^/]*\.js$/.test(n)));
    // Un fichier illisible n'empêche pas de chercher dans les autres.
    const modules = await Promise.allSettled([...fichiers].map((f) => import(f)));
    return modules.flatMap((m) => Object.values(m.value ?? {})).find((v) => typeof v === "function" && convient(v));
  }

  const trouves = new Map(); // nom → classe trouvée dans les fichiers

  async function retenir(nom, methodes, lire) {
    if (!trouves.has(nom)) {
      const classe = await chercher((v) => possede(lire(v), methodes));
      if (!classe) throw disparu(nom, methodes);
      trouves.set(nom, classe);
    }
    return trouves.get(nom);
  }

  /** Comme `CD.site.service`, mais trouve aussi un service que le site n'a pas encore utilisé sur cette page. */
  CD.site.serviceCharge = async (nom) => {
    try {
      return CD.site.service(nom);
    } catch {
      return injecteur.get(await retenir(nom, connaitre(services, nom), (v) => v.prototype));
    }
  };

  /** Classe d'outils du site. */
  CD.site.outil = (nom) => retenir(nom, connaitre(outils, nom), (v) => v);

  /* ── Réponses du site (Observable) ── */

  /** Attend la fin d'une demande et renvoie sa dernière valeur. */
  CD.site.attendre = (demande) => new Promise((resolve, reject) => {
    let valeur;
    demande.subscribe({ next: (v) => { valeur = v; }, error: reject, complete: () => resolve(valeur) });
  });

  /** Valeur présente maintenant dans la mémoire du site, sans rien demander. */
  CD.site.lireMaintenant = (selection) => {
    let valeur;
    selection.subscribe((v) => { valeur = v; }).unsubscribe();
    return valeur;
  };

  /** Même réponse, avec chaque valeur passée par `changer`. */
  CD.site.transformer = (reponse, changer, Observable = reponse.constructor) => new Observable((sortie) => reponse.subscribe({
    next: (v) => sortie.next(changer(v)),
    error: (erreur) => sortie.error(erreur),
    complete: () => sortie.complete(),
  }));

  /** Réponse immédiate. */
  CD.site.repondre = (lire, Observable = CD.site.lireObservable()) => new Observable((sortie) => {
    sortie.next(lire());
    sortie.complete();
  });

  /** Réponse en échec. */
  CD.site.refuser = (message, Observable = CD.site.lireObservable()) => new Observable((sortie) => sortie.error(new Error(message)));

  /* ── Branchement ── */

  function brancher() {
    const ngZone = window.getAllAngularTestabilities?.()[0]?._ngZone;
    const racine = ngZone?.onUnstable?.destroyRef;
    if (!racine?.records) return false;
    const fabrique = [...racine.records.keys()].find((s) => typeof s?.prototype?.createRenderer === "function");
    if (!fabrique) return false;

    zone = ngZone;
    injecteur = racine;
    const { createRenderer } = fabrique.prototype;
    fabrique.prototype.createRenderer = function (element, definition) {
      const selecteur = definition?.selectors?.[0]?.[0];
      const prototype = definition?.type?.prototype;
      if (selecteur && prototype && !affiches.has(selecteur)) {
        affiches.set(selecteur, prototype);
        for (const greffe of enAttente.get(selecteur) ?? []) poser(selecteur, prototype, greffe);
        enAttente.delete(selecteur);
      }
      return createRenderer.apply(this, arguments);
    };
    return true;
  }

  let termine = false;
  function essayer(dernier) {
    if (termine) return;
    let pret = false;
    try {
      pret = brancher();
    } catch (erreur) {
      CD.signaler(erreur);
    }
    if (!pret && !dernier) return;
    termine = true;
    clearInterval(attente);
    CD.publier({ angular: pret ? "connecté" : "introuvable" });
    if (!pret) { CD.mettreEnPause("Toute l'extension", new Error("Angular introuvable")); return; }
    for (const fn of aLaConnexion) {
      try {
        fn();
      } catch (erreur) {
        CD.signaler(erreur); // un départ raté n'empêche pas les suivants
      }
    }
  }

  // Le menu s'affiche dès le démarrage d'Angular. On guette donc la fonction qu'Angular pose alors sur
  // `window` : la promesse passe juste après, avant celle du routeur qui affiche la première page.
  Object.defineProperty(window, "getAllAngularTestabilities", {
    configurable: true,
    get: () => undefined,
    set(value) {
      Object.defineProperty(window, "getAllAngularTestabilities", { value, configurable: true, writable: true, enumerable: true });
      Promise.resolve().then(() => essayer());
    },
  });

  // Secours si Angular démarre autrement.
  const debut = Date.now();
  const attente = setInterval(() => essayer(Date.now() - debut >= DELAI_MAX), 20);
})();
