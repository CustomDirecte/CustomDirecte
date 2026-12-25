/**
 * @fileOverview Boutons ajoutés au menu latéral, dessinés par le site.
 *
 * On ajoute des entrées aux données du composant `ed-menu`. Une action a pour adresse `/cd/<id>` :
 * le routeur du site nous la confie au lieu de changer de page.
 */

(() => {
  if (!CD.extensionActive) return;
  const boutons = new Map();
  const menus = new Set();

  /** Entrée au format du site. `groupeMenu` différent : le site trace un trait de séparation. */
  function versEntree({ id, titre, icone, page, lien, liens }) {
    const externes = liens ?? (lien ? [{ titre, lien }] : []);
    return {
      code: `cd-${id}`,
      titre,
      leftIcon: icone,
      groupeMenu: "cd",
      callNiveauxListe: false,
      badge: 0,
      action: {
        route: externes.length ? undefined : (page ?? `/cd/${id}`),
        // `needAuth: false` est indispensable : sinon le site joint le jeton de connexion au lien.
        links: externes.map((l) => ({ title: l.titre, url: l.lien, target: "_blank", needAuth: false })),
      },
    };
  }

  // Entrées du site : la liste complète, avant que le module « Menu » en cache.
  let tri = { caches: [], ordre: [] };
  const entreesSite = new Map(); // code → { titre, groupe }

  /** Le bouton des réglages reste toujours là : sans lui, impossible de revenir en arrière. */
  const FIXE = "cd-reglages";

  /** Dans un ordre choisi, une ligne de séparation est un code comme un autre : "trait-1", "trait-2"… */
  CD.estTrait = (code) => code.startsWith("trait-");

  /** Nos boutons, celui des réglages en dernier : l'ordre ne dépend pas du moment où un module s'allume. */
  const lireBoutons = () => [...boutons.values()].sort((a, b) => (`cd-${a.id}` === FIXE) - (`cd-${b.id}` === FIXE));

  /** Range `codes` selon `voulu`, traits compris. Une entrée absente de `voulu` reste après celle qui la précédait. */
  CD.rangerCodes = (codes, voulu) => {
    const resultat = voulu.filter((c) => CD.estTrait(c) || codes.includes(c));
    codes.forEach((c, i) => { if (!resultat.includes(c)) resultat.splice(i ? resultat.indexOf(codes[i - 1]) + 1 : 0, 0, c); });
    return resultat;
  };

  /** Cache et range les entrées du menu. @param {{ caches: string[], ordre: string[] }} choix - Des codes. */
  CD.trierMenu = (choix) => { tri = choix; actualiser(); };

  /** Toutes les entrées du menu, même cachées, et ses lignes de séparation, dans l'ordre affiché. */
  CD.entreesMenu = () => {
    const infos = new Map([...entreesSite, ...lireBoutons().map((b) => [`cd-${b.id}`, { titre: b.titre, groupe: "cd", route: b.page }])]);
    let codes = CD.rangerCodes([...infos.keys()], tri.ordre);
    if (!tri.ordre.length) {
      // Ordre d'origine : le site trace une ligne entre deux groupes.
      let n = 0;
      codes = codes.flatMap((code, i) => {
        const [avant, groupe] = [infos.get(codes[i - 1])?.groupe, infos.get(code).groupe];
        return avant !== undefined && groupe !== undefined && avant !== groupe ? [`trait-${++n}`, code] : [code];
      });
    }
    return codes.map((code) => ({
      code, titre: infos.get(code)?.titre, trait: CD.estTrait(code), fixe: code === FIXE,
      route: infos.get(code)?.route, badge: infos.get(code)?.badge ?? 0, // adresse et compteur, pour aller à la page
    }));
  };

  const originaux = new WeakMap(); // bloc → ses entrées d'origine
  const apresTrait = new WeakMap(); // menu → codes des entrées à séparer de la précédente
  const estANous = (entree) => entree?.groupeMenu === "cd";

  /** Une famille a un bloc par enfant : on n'ajoute rien qu'au premier. */
  function completer(menu) {
    const bloc = menu.menuBlock;
    if (!menu.isDefault || !Array.isArray(bloc?.items)) return;
    if (!originaux.has(bloc)) originaux.set(bloc, bloc.items.filter((e) => !estANous(e)));
    const site = originaux.get(bloc);
    for (const e of site) entreesSite.set(e.code, { titre: e.titre, groupe: e.groupeMenu, route: e.action?.route, badge: e.badge });
    const entrees = new Map([...site, ...lireBoutons().map(versEntree)].map((e) => [e.code, e]));
    const codes = CD.rangerCodes([...entrees.keys()], tri.ordre).filter((code) => code === FIXE || !tri.caches.includes(code));
    apresTrait.set(menu, new Set(codes.filter((code, i) => i > 1 && CD.estTrait(codes[i - 1]) && codes.slice(0, i).some((c) => !CD.estTrait(c)))));
    bloc.items = codes.filter((code) => !CD.estTrait(code)).map((code) => entrees.get(code));
  }

  function actualiser() {
    if (!menus.size) return;
    CD.site.dedans(() => menus.forEach((menu) => { completer(menu); menu.cd.markForCheck(); }));
  }

  /**
   * Ajoute un bouton au menu, ou remplace celui qui a le même `id`.
   * Donner une seule destination parmi `action`, `page`, `lien` et `liens`.
   * @param {object} bouton
   * @param {string} bouton.id - Lettres, chiffres et tirets.
   * @param {string} bouton.titre
   * @param {string} [bouton.icone] - Nom d'une icône du site, voir INTERFACE.md.
   * @param {() => void} [bouton.action]
   * @param {string} [bouton.page] - Page du site, ex. "/Messagerie".
   * @param {string} [bouton.lien] - Adresse https, ouverte dans un nouvel onglet.
   * @param {{ titre: string, lien: string }[]} [bouton.liens] - Sous-menu, deux liens ou plus.
   * @returns {() => void} Retire le bouton.
   */
  CD.ajouterBoutonMenu = (bouton) => {
    const { id, titre, action, page, lien, liens } = bouton;
    if (!/^[\w-]+$/.test(id) || !titre) throw new TypeError("Bouton de menu : `id` et `titre` obligatoires");
    if ([action, page, lien, liens].filter(Boolean).length !== 1) {
      throw new TypeError("Bouton de menu : une seule destination parmi action, page, lien et liens");
    }
    const adresses = liens?.map((l) => l.lien) ?? (lien ? [lien] : []);
    if (!adresses.every((a) => a.startsWith("https://"))) throw new TypeError("Bouton de menu : lien https attendu");

    boutons.set(id, { icone: "star", ...bouton });
    actualiser();
    return () => CD.retirerBoutonMenu(id);
  };

  CD.retirerBoutonMenu = (id) => { if (boutons.delete(id)) actualiser(); };

  // Des champs, et pas `ngOnInit` : Angular a déjà mémorisé cette méthode quand on arrive.
  CD.site.composant("menu", "Boutons et tri du menu", ({ autour, champ }) => {
    // Le site trace une ligne entre deux groupes. Dans un ordre choisi, ce sont celles de l'élève.
    autour("isDebutGroupe", (menu, [i], suite) => {
      if (!menu.isDefault || !tri.ordre.length) return suite();
      return Boolean(apresTrait.get(menu)?.has(menu.menuBlock.items[i]?.code));
    });
    // Le site redonne un bloc neuf quand le menu change.
    champ("menuBlock", (menu) => { completer(menu); });
    champ("isDefault", (menu, premier) => {
      if (!premier) return;
      menus.add(menu);
      CD.surRetrait(menu, () => menus.delete(menu));
      if (!Array.isArray(menu.menuBlock?.items)) throw new Error("Données du menu non reconnues");
      completer(menu);
    });
  });

  // Le site réutilise ses lignes par position et ne relit pas leur contenu : on le fait pour les nôtres,
  // et pour les siennes quand une entrée change de place.
  CD.site.composant("entreeMenu", "Boutons et tri du menu", ({ exiger, autour, champ }) => {
    exiger("isActiveMenu", "setActif");
    champ("menuBlockItem", (ligne, entree) => {
      const deplacee = entree?.code !== ligne.blockItem?.code;
      if (!ligne.blockItem || !(deplacee || estANous(entree) || estANous(ligne.blockItem))) return;
      ligne.blockItem = entree;
      ligne.uniqueID = `${ligne.menuBlockUID}_${entree.code}`;
      ligne.isActif = ligne.isActiveMenu();
      if (deplacee) ligne.isOpen = false; // le sous-menu ouvert était celui d'une autre entrée
    });
    // Sous-menu : `false` annule le clic sur le lien vide du site, qui rechargerait la page.
    autour("toggleIsOpen", (ligne, args, suite) => {
      if (!estANous(ligne.blockItem)) return suite();
      ligne.isOpen = !ligne.isOpen;
      if (ligne.isOpen) ligne.setActif();
      return false;
    });
  });

  CD.site.reserver("cd", (id) => {
    const action = boutons.get(id)?.action;
    if (!action) return false;
    // Sur petit écran, le menu est un <dialog> qui passerait devant tout le reste.
    CD.site.element("menuMobile")?.close();
    try {
      action();
    } catch (erreur) {
      CD.signaler(erreur);
    }
    return true;
  });

  CD.site.quandPret(() => {
    if (CD.site.element("menu")) CD.mettreEnPause("Boutons du menu", new Error("Menu affiché avant l'extension : recharger la page"));
  });
})();
