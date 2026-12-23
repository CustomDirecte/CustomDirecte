/**
 * @fileOverview Greffe : complète les méthodes d'une classe du site sans jamais la casser.
 *
 * Deux garanties, pour tous les adaptateurs :
 * - tout ou rien : si une seule méthode attendue a disparu, aucune n'est modifiée ;
 * - le site d'abord : une erreur dans notre code est signalée, et le site reçoit le résultat d'origine.
 */

/**
 * @param {object} prototype - Prototype de la classe à compléter.
 * @param {(greffe: { exiger: Function, avant: Function, apres: Function, autour: Function, champ: Function }) => void} preparer
 * @throws {Error} Si le site n'a plus une des méthodes. Rien n'a alors été modifié.
 */
CD.greffer = (prototype, preparer) => {
  const requises = new Set();
  const operations = [];

  const proteger = (fn) => {
    try {
      return fn();
    } catch (erreur) {
      CD.signaler(erreur);
      return undefined;
    }
  };

  const remplacer = (methode, creer) => {
    requises.add(methode);
    operations.push(() => { prototype[methode] = creer(prototype[methode]); });
  };

  preparer({
    /** Méthodes appelées sans être modifiées : elles doivent exister aussi. */
    exiger: (...methodes) => methodes.forEach((m) => requises.add(m)),

    /** `fn(composant, args)` juste avant la méthode du site. */
    avant: (methode, fn) => remplacer(methode, (origine) => function (...args) {
      proteger(() => fn(this, args));
      return origine.apply(this, args);
    }),

    /** `fn(composant, resultat, args)` juste après. Une valeur renvoyée remplace le résultat. */
    apres: (methode, fn) => remplacer(methode, (origine) => function (...args) {
      const resultat = origine.apply(this, args);
      return proteger(() => fn(this, resultat, args)) ?? resultat;
    }),

    /**
     * `fn(composant, args, suite)` à la place de la méthode. `suite()` lance celle du site avec `args`,
     * que `fn` peut modifier avant.
     * Si `fn` échoue, la méthode du site a quand même lieu, une seule fois.
     */
    autour: (methode, fn) => remplacer(methode, (origine) => function (...args) {
      let appel = null;
      const suite = () => {
        try {
          appel = { valeur: origine.apply(this, args) };
        } catch (erreur) {
          appel = { erreur };
          throw erreur;
        }
        return appel.valeur;
      };
      try {
        return fn(this, args, suite);
      } catch (erreur) {
        if (appel && "erreur" in appel) throw appel.erreur; // erreur du site : elle lui appartient
        CD.signaler(erreur);
        return appel ? appel.valeur : suite();
      }
    }),

    /**
     * Suit un champ rempli par le site. `surEcriture(composant, valeur, avant)` passe après chaque écriture ;
     * une valeur renvoyée prend la place de celle du site.
     */
    champ: (nom, surEcriture) => operations.push(() => {
      const range = Symbol(nom); // la valeur reste sur le composant
      Object.defineProperty(prototype, nom, {
        configurable: true,
        get() { return this[range]; },
        set(valeur) {
          const avant = this[range];
          this[range] = valeur;
          const remplacement = proteger(() => surEcriture(this, valeur, avant));
          if (remplacement !== undefined) this[range] = remplacement;
        },
      });
    }),
  });

  const absentes = [...requises].filter((m) => typeof prototype[m] !== "function");
  if (absentes.length) throw new Error(`Méthodes disparues du site : ${absentes.join(", ")}`);
  operations.forEach((poser) => poser());
};

/** Appelle `fn` quand le site retire ce composant de la page. */
CD.surRetrait = (composant, fn) => composant._destroyRef?.onDestroy(fn);
