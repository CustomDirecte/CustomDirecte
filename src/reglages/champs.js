/**
 * @fileOverview Un réglage à l'écran : interrupteur, choix, curseur ou couleur, avec sa ligne d'aide.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer } = CD;
  let numero = 0;

  /** Couleur que le site utilise, en `#rrggbb`. */
  function couleurDuSite(variable) {
    const contexte = document.createElement("canvas").getContext("2d");
    const temoin = Object.assign(creer("i"), { style: `color: var(${variable})` });
    document.body.append(temoin);
    contexte.fillStyle = getComputedStyle(temoin).color;
    temoin.remove();
    return contexte.fillStyle;
  }

  /* Chaque commande : { element, montrer(valeur), large } ; `large` : sous le libellé, sur toute la largeur. */

  function creerOui(champ, id, ecrire) {
    const element = creer("input", { type: "checkbox", id, className: "cd-interrupteur", attributs: { role: "switch" } });
    element.addEventListener("change", () => ecrire(element.checked));
    return { element, montrer: (v) => { element.checked = Boolean(v); } };
  }

  function creerChoix(champ, id, ecrire) {
    const choix = champ.vide ? { ...champ.choix, "": champ.vide } : champ.choix;
    const textes = Object.values(choix);
    // Tout visible quand ça tient sur une ligne, sinon une liste.
    if (textes.length <= 4 && textes.join("").length <= 40) {
      // L'ordre écrit, mais « Comme le site » toujours en premier.
      const element = CD.creerSegments({ nom: champ.libelle, choix, valeur: "", changer: ecrire });
      const cles = Object.keys(choix);
      return { element, large: textes.join("").length > 14, montrer: (v) => { [...element.children].forEach((b, i) => { b.ariaPressed = String(cles[i] === String(v ?? "")); }); } };
    }
    const element = creer("select", { id, className: "form-select" }, ...Object.entries(choix).map(([v, t]) => new Option(t, v)));
    element.addEventListener("change", () => ecrire(element.value));
    return { element, montrer: (v) => { element.value = v ?? ""; } };
  }

  function creerNombre(champ, id, ecrire, effacer) {
    const saisie = creer("input", { type: "range", id, className: "form-range", min: champ.min, max: champ.max, step: champ.pas ?? 1 });
    const valeur = creer("output", { htmlFor: id });
    const retour = effacer && CD.creerBoutonIcone("rotate-ccw", `${champ.libelle} : comme le site`, effacer);
    saisie.addEventListener("input", () => ecrire(saisie.valueAsNumber));
    return {
      element: creer("div", { className: "cd-curseur-ligne" }, saisie, valeur, retour),
      large: true,
      montrer(v) {
        saisie.value = v ?? champ.depart ?? champ.defaut;
        valeur.textContent = `${CD.formater(saisie.valueAsNumber)}${champ.unite ? ` ${champ.unite}` : ""}`;
        if (retour) retour.hidden = v === undefined;
      },
    };
  }

  function creerCouleur(champ, id, ecrire, effacer) {
    const depart = () => (champ.variable ? couleurDuSite(champ.variable) : champ.depart ?? champ.defaut);
    const selecteur = CD.creerSelecteurCouleur({ nom: champ.libelle, valeur: depart(), palette: champ.palette, changer: ecrire, origine: effacer });
    return { element: selecteur.element, large: true, montrer: (v) => selecteur.montrer(v ?? depart(), v !== undefined) };
  }

  const COMMANDES = { oui: creerOui, choix: creerChoix, nombre: creerNombre, couleur: creerCouleur };

  /**
   * @param {object} champ - Déclaration du réglage, voir `CD.module`.
   * @param {object} source
   * @param {() => any} source.lire - Valeur choisie ; `undefined` si le réglage est laissé au site.
   * @param {(valeur: any) => void} source.ecrire
   * @param {() => void} [source.effacer]
   * @param {() => string} [source.note] - Précision sous le réglage.
   * @returns {{ element: HTMLElement, actualiser: () => void }}
   */
  CD.creerReglage = (champ, { lire, ecrire, effacer, note }) => {
    const id = `cd-reglage-${++numero}`;
    const commande = COMMANDES[champ.type](champ, id, ecrire, effacer);
    const aide = creer("small", { id: `${id}-aide` });
    const etiquette = creer(commande.element.id === id || champ.type === "nombre" ? "label" : "span", { className: "cd-reglage-nom" }, champ.libelle);
    if (etiquette.localName === "label") etiquette.htmlFor = id;
    const element = creer("div", { className: `cd-reglage ${commande.large ? "cd-reglage-large" : ""}` },
      creer("div", {}, etiquette, aide), commande.element);
    element.dataset.recherche = `${champ.libelle} ${champ.aide ?? ""} ${Object.values(champ.choix ?? {}).join(" ")}`;
    const bloque = () => Boolean(champ.etablissement && !CD.affichageAutorise(champ.nom));
    const actualiser = () => {
      element.dataset.masque = String(Boolean(champ.si && !champ.si()));
      aide.textContent = bloque() ? "Masqué par ton établissement." : [champ.aide, note?.()].filter(Boolean).join(" ");
      commande.montrer(bloque() ? false : lire());
      const saisie = element.querySelector(`#${id}`);
      if (saisie) {
        saisie.disabled = bloque();
        saisie.setAttribute("aria-describedby", aide.id);
      }
    };
    actualiser();
    return { element, actualiser };
  };
})();
