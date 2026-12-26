/**
 * @fileOverview Graphiques de l'extension : courbe, barres, étendues. Dessinés sans bibliothèque.
 * Chaque valeur se lit au survol, au clavier et dans un tableau.
 */

CD.graphes = (() => {
  const { creer, creerSvg } = CD;
  const surVingt = (v) => `${Math.min(100, Math.max(0, v * 5))}%`;
  const jour = (date) => new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

  /** Les mêmes chiffres, en tableau. */
  const creerTableau = (colonnes, lignes) => creer("details", { className: "cd-chiffres" },
    creer("summary", { textContent: "Voir les chiffres" }),
    creer("table", {}, creer("thead", {}, creer("tr", {}, ...colonnes.map((c) => creer("th", { scope: "col", textContent: c })))),
      creer("tbody", {}, ...lignes.map((l) => creer("tr", {}, ...l.map((c) => creer("td", { textContent: c })))))));

  /**
   * Évolution d'une moyenne dans le temps.
   * @param {object} options
   * @param {string} options.nom - Ce que montre la courbe.
   * @param {{ date: string, valeur: number, titre: string, detail?: string }[]} options.points - Dans l'ordre des dates.
   * @param {{ valeur: number, nom: string }[]} [options.reperes] - Lignes horizontales.
   * @param {number} [options.largeur] - Taille du dessin : plus petite sur un téléphone, pour que le texte reste lisible.
   * @param {number} [options.hauteur]
   */
  function courbe({ nom, points, reperes = [], largeur = 720, hauteur = 240 }) {
    const [L, H, G, D, HAUT, BAS] = [largeur, hauteur, 34, 20, 14, 26];
    const valeurs = [...points.map((p) => p.valeur), ...reperes.map((r) => r.valeur)];
    // Échelle resserrée, mais d'au moins 4 points : un petit écart ne doit pas sembler énorme.
    let min = Math.floor(Math.min(...valeurs) - 0.5);
    let max = Math.ceil(Math.max(...valeurs) + 0.5);
    while (max - min < 4) { if (max < 20) max++; if (max - min < 4 && min > 0) min--; }
    min = Math.max(0, min);
    max = Math.min(20, max);
    const x = (i) => (points.length === 1 ? (G + L - D) / 2 : G + (i * (L - G - D)) / (points.length - 1));
    const y = (v) => HAUT + ((max - v) / (max - min)) * (H - HAUT - BAS);
    const pas = max - min > 8 ? 4 : max - min > 4 ? 2 : 1;
    const graduations = [];
    for (let v = Math.ceil(min / pas) * pas; v <= max; v += pas) graduations.push(v);

    const texte = (attributs, contenu) => { const t = creerSvg("text", attributs); t.textContent = contenu; return t; };
    const croix = creerSvg("line", { y1: HAUT, y2: H - BAS, class: "cd-croix", visibility: "hidden" });
    const ronds = points.map((p, i) => creerSvg("circle", { cx: x(i), cy: y(p.valeur), r: 4.5, class: "cd-point" }));
    const svg = creerSvg("svg", { viewBox: `0 0 ${L} ${H}`, role: "img", tabindex: 0, "aria-label": `${nom}. De ${CD.formater(points[0].valeur)} à ${CD.formater(points.at(-1).valeur)}. Flèches gauche et droite pour lire chaque point.` },
      graduations.flatMap((v) => [
        creerSvg("line", { x1: G, x2: L - D, y1: y(v), y2: y(v), class: "cd-grille" }),
        texte({ x: G - 8, y: y(v) + 4, "text-anchor": "end", class: "cd-axe" }, v),
      ]),
      [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].map((i, rang, tous) => texte(
        { x: x(i), y: H - 6, class: "cd-axe", "text-anchor": tous.length === 1 || (rang > 0 && rang < tous.length - 1) ? "middle" : rang ? "end" : "start" }, jour(points[i].date))),
      reperes.flatMap((r) => [
        creerSvg("line", { x1: G, x2: L - D, y1: y(r.valeur), y2: y(r.valeur), class: "cd-repere" }),
        texte({ x: G + 4, y: y(r.valeur) - 6, class: "cd-repere-nom" }, `${r.nom} ${CD.formater(r.valeur)}`),
      ]),
      croix,
      creerSvg("polyline", { points: points.map((p, i) => `${x(i)},${y(p.valeur)}`).join(" "), class: "cd-ligne-courbe" }),
      // Beaucoup de points : seuls le dernier et celui qu'on lit sont marqués.
      points.length > 16 ? ronds.at(-1) : ronds);

    const bulle = creer("div", { className: "cd-bulle", hidden: true, attributs: { role: "status" } });
    const cadre = creer("div", { className: "cd-courbe cd-secret" }, svg, bulle);
    let lu = points.length - 1;
    function lire(i) {
      lu = Math.min(points.length - 1, Math.max(0, i));
      const p = points[lu];
      croix.setAttribute("x1", x(lu));
      croix.setAttribute("x2", x(lu));
      croix.setAttribute("visibility", "visible");
      if (points.length > 16) { ronds.slice(0, -1).forEach((r) => r.remove()); svg.append(ronds[lu]); }
      bulle.replaceChildren(creer("b", { textContent: CD.formater(p.valeur) }), creer("span", { textContent: `${jour(p.date)}, ${p.titre}` }), p.detail ? creer("span", { textContent: p.detail }) : "");
      bulle.hidden = false;
      const part = x(lu) / L;
      bulle.style.left = `${part * 100}%`;
      bulle.style.translate = `${part < 0.2 ? 0 : part > 0.8 ? -100 : -50}% 0`;
    }
    const cacher = () => { bulle.hidden = true; croix.setAttribute("visibility", "hidden"); };
    const viser = (e) => {
      const { left, width } = svg.getBoundingClientRect();
      const px = ((e.clientX - left) / width) * L;
      lire(points.length === 1 ? 0 : Math.round(((px - G) / (L - G - D)) * (points.length - 1)));
    };
    svg.addEventListener("pointermove", viser);
    svg.addEventListener("pointerdown", viser);
    // Au doigt, la valeur reste affichée après le toucher, jusqu'à ce qu'on touche ailleurs.
    svg.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") cacher(); });
    svg.addEventListener("focus", () => lire(lu));
    svg.addEventListener("blur", cacher);
    svg.addEventListener("keydown", (e) => {
      const sens = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!sens) return;
      e.preventDefault();
      lire(lu + sens);
    });
    return creer("div", {}, cadre, creerTableau(["Date", "Après", "Moyenne"], points.map((p) => [jour(p.date), p.titre, CD.formater(p.valeur)])));
  }

  /**
   * Barres autour de zéro : à droite ce qui fait monter, à gauche ce qui fait baisser.
   * @param {{ nom: string, valeur: number, detail: string, ouvrir?: () => void }[]} lignes
   */
  function influences(lignes) {
    const max = Math.max(...lignes.map((l) => Math.abs(l.valeur)), 0.01);
    return creer("ul", { className: "cd-barres cd-divergentes" }, ...lignes.map((l) => {
      const barre = creer("i", { className: l.valeur < 0 ? "cd-moins" : "cd-plus-barre" });
      barre.style.width = `${(Math.abs(l.valeur) / max) * 50}%`;
      return creer("li", { title: l.detail }, creerNom(l), creer("span", { className: "cd-piste" }, barre), creer("b", { className: "cd-secret", textContent: l.valeur ? CD.signer(l.valeur) : "0" }));
    }));
  }

  const creerNom = ({ nom, ouvrir }) => {
    if (!ouvrir) return creer("span", { className: "cd-barre-nom", textContent: nom });
    const bouton = creer("button", { type: "button", className: "cd-barre-nom", textContent: nom, title: `Ouvrir la fiche : ${nom}` });
    bouton.addEventListener("click", ouvrir);
    return bouton;
  };

  /**
   * Ta moyenne parmi celles de la classe, de 0 à 20.
   * @param {{ nom: string, moi: number, classe: number|null, min: number|null, max: number|null, ouvrir?: () => void }[]} lignes
   */
  function etendues(lignes) {
    return creer("ul", { className: "cd-barres cd-etendues" }, ...lignes.map((l) => {
      const piste = creer("span", { className: "cd-piste cd-secret" });
      const poser = (classe, gauche, largeur) => {
        const e = creer("i", { className: classe });
        e.style.left = surVingt(gauche);
        if (largeur) e.style.width = surVingt(largeur);
        piste.append(e);
      };
      if (l.min !== null && l.max !== null) poser("cd-etendue", l.min, l.max - l.min);
      if (l.classe !== null) poser("cd-classe", l.classe);
      poser("cd-moi", l.moi);
      const detail = [`Toi : ${CD.formater(l.moi)}`, l.classe !== null && `Classe : ${CD.formater(l.classe)}`, l.min !== null && l.max !== null && `De ${CD.formater(l.min)} à ${CD.formater(l.max)}`].filter(Boolean).join("\n");
      return creer("li", { title: detail }, creerNom(l), piste,
        creer("b", { className: "cd-secret", textContent: l.classe === null ? CD.formater(l.moi) : CD.signer(l.moi - l.classe) || "0" }));
    }));
  }

  /** Nombre de notes par tranche. */
  function repartition(tranches) {
    const max = Math.max(...tranches.map((t) => t.nombre), 1);
    return creer("ul", { className: "cd-colonnes" }, ...tranches.map((t) => {
      const barre = creer("i");
      barre.style.height = `${(t.nombre / max) * 100}%`;
      return creer("li", { title: `${t.nombre} note${t.nombre > 1 ? "s" : ""} ${t.texte}` }, creer("b", { textContent: t.nombre }), creer("span", { className: "cd-colonne" }, barre), creer("span", { textContent: t.nom }));
    }));
  }

  /** Légende : couleur ou forme, puis nom. */
  const legende = (...entrees) => creer("ul", { className: "cd-legende" }, ...entrees.map(([classe, nom]) => creer("li", {}, creer("i", { className: classe }), nom)));

  return { courbe, influences, etendues, repartition, legende };
})();
