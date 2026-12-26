/**
 * @fileOverview Analyse, progression et objectifs au doigt. Mêmes calculs que les onglets de l'extension,
 * présentés pour un écran étroit : des tuiles, une ligne par matière, rien à faire glisser de côté.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { creer, appli } = CD;

  const GENERALE = "generale";
  const nom = (m) => CD.nomLisible(m.nom);
  const principales = (donnees) => donnees.matieres.filter((m) => !m.sousMatiere);
  const generaleVisible = (donnees) => CD.affichageActif("generale") && donnees.generale.moyenne !== null;
  const titre = (texte) => creer("h2", { textContent: texte });
  const vide = (texte) => creer("p", { className: "cd-m-vide", textContent: texte });
  const sens = (v) => (v > 0 ? "cd-m-plus" : v < 0 ? "cd-m-moins" : "");
  const effet = (v, texte = v ? CD.signer(v) : "0") => creer("span", { className: `cd-m-effet cd-secret ${sens(v)}`, textContent: texte });
  const teinter = (element, matiere) => {
    const couleur = CD.couleurCours?.({ code: matiere.cle.split("|")[0], titre: matiere.nom, couleur: null });
    if (couleur) element.style.setProperty("--c", couleur);
  };

  /** Deux ou trois vues d'une même carte. */
  function segments(etiquette, choix, actif, choisir) {
    return creer("div", { className: "cd-m-segments", attributs: { role: "group", "aria-label": etiquette } }, ...choix.map(([cle, texte]) => {
      const bouton = creer("button", { type: "button", textContent: texte, ariaPressed: String(cle === actif) });
      bouton.addEventListener("click", () => {
        for (const autre of bouton.parentElement.children) autre.ariaPressed = String(autre === bouton);
        choisir(cle);
      });
      return bouton;
    }));
  }

  /* ── Analyse ── */

  function tuiles(donnees, analyse) {
    const { leviers, evolutions, influence, classees, dispersion } = analyse;
    const liste = [];
    const tuile = (libelle, matiere, texte, classe = "") => {
      const bouton = creer("button", { type: "button", className: "cd-m-tuile" },
        creer("small", { textContent: libelle }), creer("b", { textContent: matiere ? nom(matiere) : texte.titre }),
        creer("span", { className: `cd-secret ${classe}`, textContent: matiere ? texte : texte.detail }));
      if (matiere) bouton.addEventListener("click", () => appli.ouvrirMatiere(matiere.cle));
      liste.push(bouton);
    };

    const priorite = CD.choisirPriorite(leviers);
    // Moyenne générale masquée : on ne dit pas ce qu'elle deviendrait.
    if (priorite) tuile("À travailler", priorite.matiere, generaleVisible(donnees) ? `+1 point : ${CD.formater(donnees.generale.moyenne + priorite.gain)} de moyenne` : "+1 point rapporte le plus");
    const poids = classees.filter((m) => influence.get(m.cle)).sort((a, b) => influence.get(b.cle) - influence.get(a.cle));
    if (poids.length && influence.get(poids[0].cle) > 0) tuile("Fait le plus monter", poids[0], `${CD.signer(influence.get(poids[0].cle))} sur la générale`, "cd-m-plus");
    const frein = poids.at(-1);
    if (frein && influence.get(frein.cle) < 0) tuile("Fait le plus baisser", frein, `${CD.signer(influence.get(frein.cle))} sur la générale`, "cd-m-moins");
    const baisse = evolutions.filter((e) => e.tendance <= -1.5).sort((a, b) => a.tendance - b.tendance)[0];
    const hausse = evolutions.filter((e) => e.tendance >= 1.5).sort((a, b) => b.tendance - a.tendance)[0];
    if (baisse) tuile("En baisse", baisse.matiere, `${CD.signer(baisse.tendance)} sur les dernières notes`, "cd-m-moins");
    else if (hausse) tuile("En progrès", hausse.matiere, `${CD.signer(hausse.tendance)} sur les dernières notes`, "cd-m-plus");
    if (liste.length < 4 && dispersion !== null && dispersion >= 4) tuile("Régularité", null, { titre: "Notes en dents de scie", detail: `± ${CD.formater(dispersion)} points` });
    return liste.length ? creer("div", { className: "cd-m-tuiles" }, ...liste.slice(0, 4)) : null;
  }

  /** Ta place entre la note la plus basse et la plus haute, sur 20. */
  function piste(moi, classe, min, max) {
    const element = creer("span", { className: "cd-m-piste cd-secret" });
    const poser = (nomClasse, gauche, largeur) => {
      const i = creer("i", { className: nomClasse });
      i.style.left = `${Math.min(100, Math.max(0, gauche * 5))}%`;
      if (largeur !== undefined) i.style.width = `${Math.max(0, largeur * 5)}%`;
      element.append(i);
    };
    if (min !== null && max !== null) poser("cd-m-etendue", min, max - min);
    if (classe !== null) poser("cd-m-classe", classe);
    poser("cd-m-moi", moi);
    return element;
  }

  let tri = "effet";

  function parMatiere(donnees, { influence, classees }) {
    const lignes = classees.map((m) => {
      const classe = CD.nombre(m.classe); // seulement ce que l'établissement affiche
      return { m, effet: influence.get(m.cle), classe, ecart: classe === null ? null : CD.arrondir(m.moyenne - classe) };
    });
    if (!lignes.length) return null;
    const comparables = lignes.some((l) => l.ecart !== null);
    if (!comparables) tri = "effet";
    const liste = creer("div", { className: "cd-m-rangees" });
    const remplir = () => {
      const valeur = (l) => (tri === "effet" ? l.effet : l.ecart) ?? -Infinity;
      liste.replaceChildren(...[...lignes].sort((a, b) => valeur(b) - valeur(a)).map((l) => {
        const v = tri === "effet" ? l.effet : l.ecart;
        const bouton = creer("button", { type: "button", className: "cd-m-resultat" },
          creer("b", { textContent: nom(l.m) }),
          creer("span", { className: "cd-m-resultat-note cd-secret", textContent: l.m.affichee }),
          v === null || v === undefined ? creer("span") : effet(v),
          l.ecart === null ? null : piste(l.m.moyenne, l.classe, CD.nombre(l.m.min), CD.nombre(l.m.max)));
        teinter(bouton, l.m);
        bouton.addEventListener("click", () => appli.ouvrirMatiere(l.m.cle));
        return bouton;
      }));
    };
    remplir();
    return creer("section", {}, titre("Par matière"),
      comparables ? segments("Chiffre affiché", [["effet", "Effet sur la générale"], ["ecart", "Écart avec la classe"]], tri, (cle) => { tri = cle; remplir(); }) : null,
      liste,
      comparables ? creer("p", { className: "cd-m-cle" }, creer("i", { className: "cd-m-moi" }), "Toi", creer("i", { className: "cd-m-classe" }), "Classe") : null);
  }

  const TRANCHES = [[0, 8, "< 8"], [8, 10, "8-10"], [10, 12, "10-12"], [12, 14, "12-14"], [14, 16, "14-16"], [16, 21, "16-20"]];

  function analyser(donnees) {
    const analyse = CD.analyser(donnees);
    if (!analyse.classees.length) return [vide("Aucune moyenne dans cette période.")];
    const notes = donnees.matieres.flatMap((m) => m.notes).filter((n) => n.ramenee !== null);
    return [
      tuiles(donnees, analyse),
      parMatiere(donnees, analyse),
      notes.length > 3 && creer("section", {}, titre("Répartition des notes"),
        CD.graphes.repartition(TRANCHES.map(([de, a, texte]) => ({ nom: texte, nombre: notes.filter((n) => n.ramenee >= de && n.ramenee < a).length, texte })))),
    ].filter(Boolean);
  }

  /* ── Progression ── */

  let suivie = GENERALE;
  let comptent = "aide";

  function courbe(donnees, etapes) {
    const avecGenerale = generaleVisible(donnees) && etapes.filter((e) => e.generale !== null).length > 1;
    const possibles = donnees.matieres.map((m, ligne) => ({ m, ligne })).filter(({ ligne }) => etapes.filter((e) => e.ligne === ligne).length > 1);
    const choix = [...(avecGenerale ? [[GENERALE, "Moyenne générale"]] : []), ...possibles.map(({ m }) => [m.cle, nom(m)])];
    if (!choix.length) return null;
    if (!choix.some(([cle]) => cle === suivie)) suivie = choix[0][0];
    const liste = creer("select", { className: "form-select", ariaLabel: "Courbe à afficher" }, ...choix.map(([cle, texte]) => new Option(texte, cle)));
    liste.value = suivie;
    const zone = creer("div");
    const tracer = () => {
      suivie = liste.value;
      const generale = suivie === GENERALE;
      const cible = possibles.find(({ m }) => m.cle === suivie);
      const utiles = generale ? etapes.filter((e) => e.generale !== null) : etapes.filter((e) => e.ligne === cible.ligne);
      const objectif = CD.lireObjectif(suivie);
      const classe = CD.nombre(generale ? donnees.generale.classe : cible.m.classe);
      zone.replaceChildren(CD.graphes.courbe({
        nom: generale ? "Moyenne générale" : `Moyenne en ${nom(cible.m)}`,
        largeur: 360, hauteur: 200,
        points: utiles.map((e) => ({
          date: e.date, valeur: generale ? e.generale : e.matiere, titre: nom(donnees.matieres[e.ligne]),
          detail: `${e.titre || "Note"} : ${CD.formater(e.ramenee)}/20`,
        })),
        reperes: [classe !== null && { valeur: classe, nom: "Classe" }, objectif !== null && { valeur: objectif, nom: "Objectif" }].filter(Boolean),
      }));
    };
    liste.addEventListener("change", tracer);
    tracer();
    return creer("section", {}, titre("Évolution"), liste, zone);
  }

  function notesQuiComptent(donnees, etapes) {
    const marquantes = etapes.filter((e) => e.ecart);
    if (!marquantes.length) return null;
    const liste = creer("div", { className: "cd-m-rangees" });
    const remplir = () => {
      const signe = comptent === "aide" ? 1 : -1;
      const choisies = marquantes.filter((e) => e.ecart * signe > 0).sort((a, b) => (b.ecart - a.ecart) * signe).slice(0, 4);
      liste.replaceChildren(...(choisies.length ? choisies.map((e) => {
        const matiere = donnees.matieres[e.ligne];
        const rangee = creer("button", { type: "button", className: "cd-m-resultat" },
          creer("b", {}, nom(matiere), creer("small", { textContent: e.titre })),
          creer("span", { className: "cd-m-resultat-note cd-secret", textContent: `${CD.formater(e.ramenee)}/20` }), effet(e.ecart));
        teinter(rangee, matiere);
        rangee.addEventListener("click", () => appli.ouvrirMatiere(matiere.cle));
        return rangee;
      }) : [vide("Aucune.")]));
    };
    remplir();
    return creer("section", {}, titre("Les notes qui comptent"),
      segments("Notes", [["aide", "Qui aident"], ["coute", "Qui coûtent"]], comptent, (cle) => { comptent = cle; remplir(); }), liste);
  }

  const periodeCourte = (texte) => texte.replace(/^(\d)\S*\s+trim.*/i, "T$1").replace(/^(\d)\S*\s+sem.*/i, "S$1");

  function periodes() {
    const liste = CD.lirePeriodes().filter((p) => !p.annuelle && p.matieres.some((m) => m.moyenne !== null));
    if (liste.length < 2) return null;
    const noms = new Map(liste.flatMap((p) => principales(p).filter((m) => m.moyenne !== null).map((m) => [m.cle, nom(m)])));
    const rangee = (libelle, valeurs, classe = "") => creer("div", { className: `cd-m-colonnes ${classe}`, attributs: { role: "row" } },
      creer("b", { textContent: libelle, attributs: { role: "rowheader" } }),
      ...valeurs.map((v, i) => {
        const avant = i ? valeurs[i - 1] : null;
        const ecart = v === null || avant === null || avant === undefined ? 0 : CD.arrondir(v - avant);
        return creer("span", { className: "cd-secret", attributs: { role: "cell" } }, v === null ? "–" : CD.formater(v),
          ecart ? creer("small", { className: sens(ecart), textContent: CD.signer(ecart) }) : null);
      }));
    const tableau = creer("div", { className: "cd-m-periodes-tableau", attributs: { role: "table" } },
      creer("div", { className: "cd-m-colonnes cd-m-entete", attributs: { role: "row" } }, creer("b"),
        ...liste.map((p) => creer("span", { textContent: periodeCourte(p.periode), attributs: { role: "columnheader" } }))),
      ...[...noms].map(([cle, libelle]) => rangee(libelle, liste.map((p) => p.matieres.find((m) => m.cle === cle)?.moyenne ?? null))),
      CD.affichageActif("generale") && rangee("Générale", liste.map((p) => p.generale.moyenne), "cd-m-total"));
    tableau.style.setProperty("--periodes", liste.length);
    return creer("section", {}, titre("D'une période à l'autre"), tableau);
  }

  function progresser(donnees) {
    const { etapes } = CD.analyser(donnees);
    let blocs = [];
    if (!etapes) blocs = [vide("Les dates des devoirs ne sont pas affichées : l'ordre des notes est inconnu.")];
    else if (etapes.length < 2) blocs = [vide("Il faut au moins deux notes pour tracer une courbe.")];
    else blocs = [courbe(donnees, etapes), notesQuiComptent(donnees, etapes)];
    return [...blocs, periodes()].filter(Boolean);
  }

  /* ── Objectifs ── */

  function viser(donnees) {
    const matieres = principales(donnees).filter((m) => m.moyenne !== null);
    if (!matieres.length) return [vide("Aucune moyenne dans cette période.")];
    const coef = creer("input", { type: "number", className: "form-control", min: 0.25, step: "any", value: 1, inputMode: "decimal" });
    const bilan = creer("p", { className: "cd-m-bilan cd-secret", attributs: { role: "status" } });

    const lignes = [
      ...(generaleVisible(donnees) ? [{ cle: GENERALE, libelle: "Moyenne générale", moyenne: donnees.generale.moyenne }] : []),
      ...matieres.map((m) => ({ cle: m.cle, libelle: nom(m), moyenne: m.moyenne, matiere: m })),
    ].map((l) => {
      const saisie = creer("input", { type: "number", className: "form-control", min: 0, max: 20, step: 0.5, inputMode: "decimal", placeholder: "But", value: CD.lireObjectif(l.cle) ?? "", ariaLabel: `Objectif en ${l.libelle}, sur 20` });
      saisie.addEventListener("input", () => {
        if (!saisie.checkValidity()) return;
        CD.definirObjectif(l.cle, saisie.value === "" ? null : saisie.valueAsNumber);
        actualiser();
      });
      const barre = creer("span", { className: "cd-m-but" });
      const etat = creer("small");
      const element = creer("div", { className: `cd-m-objectif ${l.cle === GENERALE ? "cd-m-total" : ""}` },
        creer("b", { textContent: l.libelle }), creer("span", { className: "cd-m-resultat-note cd-secret", textContent: CD.formater(l.moyenne) }), saisie, barre, etat);
      if (l.matiere) teinter(element, l.matiere);
      return { ...l, barre, etat, element };
    });

    function etatDe(l, objectif) {
      if (objectif === null) return ["", ""];
      if (l.moyenne >= objectif) return ["atteint", "Atteint"];
      const besoin = l.matiere && !l.matiere.decomposee ? CD.noteNecessaire(l.matiere, objectif, { coef: coef.valueAsNumber }) : null;
      if (besoin === null) return ["possible", `Encore ${CD.formater(objectif - l.moyenne)}`];
      return besoin > 20 ? ["loin", "Plus d'un devoir"] : ["possible", `${CD.formater(besoin)}/20 au prochain`];
    }

    function actualiser() {
      for (const l of lignes) {
        const objectif = CD.lireObjectif(l.cle);
        const [etat, texte] = etatDe(l, objectif);
        l.etat.dataset.etat = etat;
        l.etat.textContent = texte;
        const fait = creer("i");
        fait.style.width = `${l.moyenne * 5}%`;
        const but = objectif === null ? null : creer("u");
        if (but) but.style.left = `${objectif * 5}%`;
        l.barre.replaceChildren(fait, but ?? "");
      }
      // Et si tous les objectifs par matière étaient atteints ?
      const vises = matieres.some((m) => CD.lireObjectif(m.cle) !== null);
      const visee = CD.moyenneMatieres(matieres.map((m) => ({ ...m, moyenne: Math.max(m.moyenne, CD.lireObjectif(m.cle) ?? 0) })));
      bilan.textContent = vises && generaleVisible(donnees) ? `Tous atteints : ${CD.formater(visee)} de moyenne générale` : "";
    }

    coef.addEventListener("input", () => { if (coef.checkValidity() && coef.value) actualiser(); });
    actualiser();
    return [
      creer("label", { className: "cd-m-coef" }, creer("span", { textContent: "Coefficient du prochain devoir" }), coef),
      bilan,
      creer("div", { className: "cd-m-rangees" }, ...lignes.map((l) => l.element)),
    ];
  }

  /** Les onglets activés dans les réglages de l'extension. */
  appli.analyses = () => (CD.actif("onglets") ? [
    { id: "cd-analyse", reglage: "analyse", label: "Analyse", creer: analyser },
    { id: "cd-progression", reglage: "progression", label: "Progrès", creer: progresser },
    { id: "cd-objectifs", reglage: "objectifs", label: "Objectifs", creer: viser },
  ].filter((o) => CD.reglage("onglets", o.reglage)) : []);
})();
