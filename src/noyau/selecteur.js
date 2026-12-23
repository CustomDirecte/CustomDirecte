/**
 * @fileOverview Choix d'une couleur : des pastilles d'abord, un réglage fin ensuite.
 */

(() => {
  const { creer, icone } = CD;

  // Rangées par teinte. Toutes se lisent avec du texte blanc dessus, sauf les tons clairs (fonds de page).
  const VIVES = [
    ["#b91c1c", "Rouge"], ["#c2410c", "Orange"], ["#a16207", "Ambre"], ["#4d7c0f", "Vert olive"], ["#15803d", "Vert"], ["#0f766e", "Sarcelle"], ["#0369a1", "Bleu ciel"], ["#1d4ed8", "Bleu"],
    ["#4338ca", "Indigo"], ["#6d28d9", "Violet"], ["#a21caf", "Magenta"], ["#be185d", "Rose"], ["#9f1239", "Framboise"], ["#57534e", "Pierre"], ["#475569", "Ardoise"], ["#111827", "Encre"],
  ];
  const CLAIRES = [
    ["#ffffff", "Blanc"], ["#f8fafc", "Ardoise pâle"], ["#f1f5f9", "Gris bleu"], ["#fef2f2", "Rouge pâle"], ["#fff7ed", "Orange pâle"], ["#fefce8", "Jaune pâle"], ["#f0fdf4", "Vert pâle"], ["#ecfeff", "Cyan pâle"],
    ["#eff6ff", "Bleu pâle"], ["#eef2ff", "Indigo pâle"], ["#f5f3ff", "Violet pâle"], ["#fdf4ff", "Magenta pâle"], ["#fdf2f8", "Rose pâle"], ["#fdf6e3", "Papier"], ["#f5f5f4", "Pierre pâle"], ["#e2e8f0", "Gris"],
  ];
  const SOMBRES = [
    ["#0b0f19", "Nuit"], ["#0b1120", "Bleu nuit"], ["#0f172a", "Ardoise nuit"], ["#111827", "Encre"], ["#181a1b", "Charbon"], ["#1c1917", "Terre"], ["#14120f", "Café"], ["#0a1f1a", "Forêt nuit"],
    ["#120617", "Prune"], ["#1a1033", "Violet nuit"], ["#1f0a14", "Bordeaux"], ["#1e1e2e", "Moka"], ["#22272e", "Acier"], ["#000000", "Noir"],
  ];
  const PALETTES = { vive: VIVES, claire: CLAIRES, sombre: SOMBRES };

  /** Curseur avec un dégradé qui montre ce qu'on va obtenir. */
  function creerCurseur(libelle, max, changer) {
    const saisie = creer("input", { type: "range", min: 0, max, step: 1, className: "cd-curseur" });
    saisie.addEventListener("input", changer);
    return { saisie, ligne: creer("label", { className: "cd-nuance" }, creer("span", { textContent: libelle }), saisie) };
  }

  /**
   * @param {object} options
   * @param {string} options.nom - Nom accessible.
   * @param {string} options.valeur - `#rrggbb`.
   * @param {"vive"|"claire"|"sombre"} [options.palette]
   * @param {(couleur: string) => void} options.changer
   * @param {() => void} [options.origine] - Rend la couleur de départ.
   * @returns {{ element: HTMLElement, montrer: (couleur: string, choisie?: boolean) => void }}
   */
  CD.creerSelecteurCouleur = ({ nom, valeur, palette = "vive", changer, origine }) => {
    let couleur = valeur;
    const pastilles = PALETTES[palette].map(([hex, libelle]) => {
      const bouton = creer("button", { type: "button", className: "cd-pastille", title: libelle, ariaLabel: libelle }, icone("check", 14));
      bouton.style.setProperty("--c", hex);
      bouton.style.color = CD.couleur.encre(hex);
      bouton.addEventListener("click", () => choisir(hex));
      return { hex, bouton };
    });

    const teinte = creerCurseur("Teinte", 359, () => nuancer());
    const vivacite = creerCurseur("Vivacité", 100, () => nuancer());
    const clarte = creerCurseur("Clarté", 100, () => nuancer());
    const code = creer("input", { type: "text", className: "form-control cd-code", maxLength: 7, spellcheck: false, ariaLabel: `${nom} : code de la couleur` });
    code.addEventListener("change", () => {
      const lue = CD.couleur.lire(code.value);
      code.classList.toggle("is-invalid", !lue);
      if (lue) choisir(lue);
    });
    // Pipette : prend une couleur n'importe où à l'écran.
    const pipette = "EyeDropper" in window && CD.creerBoutonIcone("pipette", "Prendre une couleur à l'écran", async () => {
      try {
        choisir((await new EyeDropper().open()).sRGBHex.toLowerCase());
      } catch { /* annulé par l'élève */ }
    });

    const resume = creer("span", { className: "cd-apercu" });
    const texte = creer("span");
    const fin = creer("details", { className: "cd-nuancier" },
      creer("summary", {}, resume, texte, creer("span", { className: "cd-nuancer", textContent: "Nuancer" })),
      creer("div", { className: "cd-nuances" }, teinte.ligne, vivacite.ligne, clarte.ligne, creer("div", { className: "cd-code-ligne" }, code, pipette)));
    const retour = origine && CD.creerBoutonIcone("rotate-ccw", `${nom} : revenir à la couleur du site`, origine);
    const element = creer("div", { className: "cd-selecteur", attributs: { role: "group", "aria-label": nom } },
      creer("div", { className: "cd-pastilles" }, ...pastilles.map((p) => p.bouton)),
      creer("div", { className: "cd-selecteur-bas" }, fin, retour));

    const nuancer = () => {
      const hsl = [teinte, vivacite, clarte].map((c) => c.saisie.valueAsNumber);
      couleur = CD.couleur.versHex(...hsl);
      peindre(hsl);
      changer(couleur);
    };

    function peindre([h, s, l]) {
      resume.style.background = couleur;
      texte.textContent = PALETTES[palette].find(([hex]) => hex === couleur)?.[1] ?? couleur;
      code.value = couleur;
      code.classList.remove("is-invalid");
      for (const p of pastilles) p.bouton.ariaPressed = String(p.hex === couleur);
      const degrade = (...arrets) => `linear-gradient(90deg, ${arrets.join(", ")})`;
      teinte.saisie.style.setProperty("--piste", degrade(...[0, 60, 120, 180, 240, 300, 359].map((t) => CD.couleur.versHex(t, Math.max(s, 40), 50))));
      vivacite.saisie.style.setProperty("--piste", degrade(CD.couleur.versHex(h, 0, l), CD.couleur.versHex(h, 100, l)));
      clarte.saisie.style.setProperty("--piste", degrade("#000", CD.couleur.versHex(h, s, 50), "#fff"));
    }

    function montrer(nouvelle, choisie = true) {
      if (retour) retour.hidden = !choisie;
      // Pendant qu'on nuance, la couleur vient des curseurs : la relire les ferait trembler.
      if (nouvelle === couleur && code.value) return;
      couleur = nouvelle;
      const hsl = CD.couleur.versHsl(couleur);
      [teinte, vivacite, clarte].forEach((c, i) => { c.saisie.value = Math.round(hsl[i]); });
      peindre(hsl);
    }

    function choisir(nouvelle) {
      montrer(nouvelle);
      changer(nouvelle);
    }

    montrer(valeur);
    return { element, montrer };
  };
})();
