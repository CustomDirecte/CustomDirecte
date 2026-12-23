/**
 * @fileOverview Onglets ajoutés à la page Notes : Analyse, Progression, Objectifs.
 *
 * On les ajoute à la liste d'onglets du composant : le site les dessine et gère leur ouverture.
 * Il n'affiche rien pour un onglet qu'il ne connaît pas ; on remplit alors la place laissée libre.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction, graphes } = CD;

  CD.module({
    id: "onglets",
    groupe: "notes",
    nom: "Onglets d'analyse",
    description: "Trois onglets de plus dans la page Notes, pour comprendre tes résultats et savoir quoi travailler.",
    reglages: [
      { nom: "analyse", type: "oui", libelle: "Analyse", defaut: true, aide: "Ce qui pèse sur ta moyenne, ta place dans la classe, tes priorités." },
      { nom: "progression", type: "oui", libelle: "Progression", defaut: true, aide: "Ta moyenne au fil des notes et d'une période à l'autre." },
      { nom: "objectifs", type: "oui", libelle: "Objectifs", defaut: true, aide: "La note à viser au prochain devoir pour atteindre ton but." },
    ],
    changer: () => CD.site.notes.actualiser(),
  });

  /* ── Objectifs enregistrés ── */

  const MEMOIRE = "customdirecte.objectifs.";
  const GENERALE = "generale";
  const lireObjectifs = () => CD.lireMemoire(MEMOIRE + CD.site.notes.cle(), {});
  CD.lireObjectif = (cle) => {
    const v = lireObjectifs()[cle];
    return Number.isFinite(v) && v >= 0 && v <= 20 ? v : null;
  };
  CD.definirObjectif = (cle, valeur) => {
    const { [cle]: _, ...reste } = lireObjectifs();
    if (valeur !== null) reste[cle] = valeur;
    CD.ecrireMemoire(MEMOIRE + CD.site.notes.cle(), Object.keys(reste).length ? reste : null);
  };

  /* ── Morceaux communs ── */

  const section = (titre, aide, ...contenu) => creer("section", { className: "cd-section" }, creer("h2", { textContent: titre }), aide ? creer("p", { className: "cd-aide", textContent: aide }) : null, ...contenu);
  const vide = (texte) => creer("p", { className: "cd-vide", textContent: texte });
  const principales = (donnees) => donnees.matieres.filter((m) => !m.sousMatiere);
  const ouvrir = (m) => () => CD.ouvrirMatiere(m.cle);
  const enGras = (texte) => creer("b", { textContent: texte });

  /* ── Analyse ── */

  /** Constats en phrases, du plus utile au moins utile. */
  function constats(donnees, analyse) {
    const phrases = [];
    const { leviers, evolutions, classees, dispersion, influence } = analyse;
    const priorite = CD.choisirPriorite(leviers);
    if (priorite) phrases.push(["target", ["À travailler en premier : ", enGras(priorite.matiere.nom), `. Un point de plus ferait passer ta moyenne générale de ${donnees.generale.affichee} à ${CD.formater(donnees.generale.moyenne + priorite.gain)}.`]]);
    const baisse = evolutions.filter((e) => e.tendance <= -1.5).sort((a, b) => a.tendance - b.tendance)[0];
    if (baisse) phrases.push(["trending-down", ["Tes dernières notes en ", enGras(baisse.matiere.nom), ` sont ${CD.formater(-baisse.tendance)} points sous les précédentes.`]]);
    const hausse = evolutions.filter((e) => e.tendance >= 1.5).sort((a, b) => b.tendance - a.tendance)[0];
    if (hausse) phrases.push(["trending-up", ["Tu progresses en ", enGras(hausse.matiere.nom), ` : tes dernières notes sont ${CD.formater(hausse.tendance)} points au-dessus des précédentes.`]]);
    const frein = [...classees].sort((a, b) => (influence.get(a.cle) ?? 0) - (influence.get(b.cle) ?? 0))[0];
    if (frein && influence.get(frein.cle) < 0) phrases.push(["circle-alert", [enGras(frein.nom), ` est la matière qui coûte le plus à ta moyenne : ${CD.formater(-influence.get(frein.cle))} point${influence.get(frein.cle) <= -2 ? "s" : ""}.`]]);
    if (dispersion !== null && dispersion >= 4) phrases.push(["gauge", [`Tes notes varient beaucoup, d'environ ${CD.formater(dispersion)} points autour de leur moyenne. Plus de régularité sécuriserait tes résultats.`]]);
    return phrases;
  }

  const TRANCHES = [[0, 5, "0 à 5"], [5, 8, "5 à 8"], [8, 10, "8 à 10"], [10, 12, "10 à 12"], [12, 14, "12 à 14"], [14, 16, "14 à 16"], [16, 21, "16 à 20"]];

  function analyser(donnees) {
    const analyse = CD.analyser(donnees);
    const matieres = analyse.classees;
    if (!matieres.length) return [vide("Aucune moyenne dans cette période. L'analyse apparaîtra avec tes premières notes.")];
    const blocs = [];

    const phrases = constats(donnees, analyse);
    if (phrases.length) {
      blocs.push(section("À retenir", "", creer("ul", { className: "cd-constats" }, ...phrases.map(([icone, texte]) => creer("li", {}, CD.icone(icone, 20), creer("span", {}, ...texte))))));
    }

    const poids = matieres.filter((m) => analyse.influence.get(m.cle) !== null).sort((a, b) => analyse.influence.get(b.cle) - analyse.influence.get(a.cle));
    if (poids.length > 1) {
      blocs.push(section("Ce qui pèse sur ta moyenne générale", "Points que chaque matière ajoute ou retire, avec son coefficient.",
        graphes.legende(["cd-plus-barre", "Fait monter"], ["cd-moins", "Fait baisser"]),
        graphes.influences(poids.map((m) => ({ nom: m.nom, valeur: analyse.influence.get(m.cle), detail: `${m.affichee}/20, coefficient ${CD.formater(m.coef)}`, ouvrir: ouvrir(m) })))));
    }

    // Seulement ce que l'établissement affiche.
    const comparables = matieres.filter((m) => CD.nombre(m.classe) !== null);
    if (comparables.length) {
      const lignes = comparables.map((m) => ({ nom: m.nom, moi: m.moyenne, classe: CD.nombre(m.classe), min: CD.nombre(m.min), max: CD.nombre(m.max), ouvrir: ouvrir(m) }))
        .sort((a, b) => (b.moi - b.classe) - (a.moi - a.classe));
      blocs.push(section("Toi et la classe", "De 0 à 20. Le chiffre est ton écart avec la moyenne de la classe.",
        graphes.legende(["cd-moi", "Toi"], ["cd-classe", "Moyenne de la classe"], ...(lignes.some((l) => l.min !== null) ? [["cd-etendue", "De la plus basse à la plus haute"]] : [])),
        graphes.etendues(lignes)));
    }

    const notes = donnees.matieres.flatMap((m) => m.notes).filter((n) => n.ramenee !== null);
    const deux = creer("div", { className: "cd-deux" });
    if (notes.length > 3) {
      deux.append(section("Répartition de tes notes", `${notes.length} notes, ramenées sur 20.`,
        graphes.repartition(TRANCHES.map(([de, a, nom]) => ({ nom, nombre: notes.filter((n) => n.ramenee >= de && n.ramenee < a).length, texte: `de ${nom}` })))));
    }
    if (analyse.leviers.length > 1) {
      deux.append(section("Où un point de plus rapporte le plus", "Effet sur ta moyenne générale.",
        creer("ol", { className: "cd-leviers" }, ...analyse.leviers.slice(0, 5).map(({ matiere, gain }) => creer("li", {},
          creerAction(matiere.nom, ouvrir(matiere), "btn-link cd-lien"), creer("span", { className: "cd-secret", textContent: matiere.affichee }), creer("b", { textContent: CD.signer(gain) }))))));
    }
    if (deux.childElementCount) blocs.push(deux);
    return blocs;
  }

  /* ── Progression ── */

  let suivie = GENERALE; // courbe choisie : la générale, ou la clé d'une matière

  function progresser(donnees) {
    const { etapes } = CD.analyser(donnees);
    const blocs = [];
    if (!etapes) blocs.push(vide("Ton établissement n'affiche pas les dates des devoirs : l'ordre des notes est inconnu."));
    else if (etapes.length < 2) blocs.push(vide("Il faut au moins deux notes dans cette période pour tracer une courbe."));
    else {
      const possibles = donnees.matieres.map((m, ligne) => ({ m, ligne })).filter(({ ligne }) => etapes.filter((e) => e.ligne === ligne).length > 1);
      if (!possibles.some(({ m }) => m.cle === suivie)) suivie = GENERALE;
      const choix = creer("select", { className: "form-select", ariaLabel: "Courbe à afficher" }, new Option("Moyenne générale", GENERALE), ...possibles.map(({ m }) => new Option(m.nom, m.cle)));
      choix.value = suivie;
      const zone = creer("div");
      const tracer = () => {
        suivie = choix.value;
        const generale = suivie === GENERALE;
        const cible = possibles.find(({ m }) => m.cle === suivie);
        const utiles = generale ? etapes.filter((e) => e.generale !== null) : etapes.filter((e) => e.ligne === cible.ligne);
        const objectif = CD.lireObjectif(suivie);
        const classe = CD.nombre(generale ? donnees.generale.classe : cible.m.classe);
        zone.replaceChildren(graphes.courbe({
          nom: generale ? "Moyenne générale" : `Moyenne en ${cible.m.nom}`,
          points: utiles.map((e) => ({
            date: e.date, valeur: generale ? e.generale : e.matiere, titre: donnees.matieres[e.ligne].nom,
            detail: `${e.titre || "Note"} : ${CD.formater(e.ramenee)}/20${generale && e.ecart ? `, ${CD.signer(e.ecart)}` : ""}`,
          })),
          reperes: [classe !== null && { valeur: classe, nom: "Classe" }, objectif !== null && { valeur: objectif, nom: "Objectif" }].filter(Boolean),
        }));
      };
      choix.addEventListener("change", tracer);
      tracer();
      blocs.push(section("Au fil des notes", "Ta moyenne après chaque nouvelle note.", creer("div", { className: "cd-filtre" }, choix), zone));

      const marquants = etapes.filter((e) => e.ecart !== 0);
      const listeEffets = (liste) => creer("ol", { className: "cd-leviers" }, ...liste.map((e) => creer("li", {},
        creer("span", {}, enGras(donnees.matieres[e.ligne].nom), creer("small", { textContent: e.titre })), creer("span", { className: "cd-secret", textContent: `${CD.formater(e.ramenee)}/20` }), creer("b", { textContent: CD.signer(e.ecart) }))));
      const hauts = marquants.filter((e) => e.ecart > 0).sort((a, b) => b.ecart - a.ecart).slice(0, 4);
      const bas = marquants.filter((e) => e.ecart < 0).sort((a, b) => a.ecart - b.ecart).slice(0, 4);
      if (hauts.length || bas.length) {
        blocs.push(creer("div", { className: "cd-deux" },
          hauts.length > 0 && section("Les notes qui t'ont le plus aidé", "Effet sur la générale au moment de la note.", listeEffets(hauts)),
          bas.length > 0 && section("Les notes qui t'ont le plus coûté", "Effet sur la générale au moment de la note.", listeEffets(bas))));
      }
    }
    const comparaison = comparerPeriodes();
    if (comparaison) blocs.push(comparaison);
    return blocs;
  }

  function comparerPeriodes() {
    const periodes = CD.lirePeriodes().filter((p) => !p.annuelle && p.matieres.some((m) => m.moyenne !== null));
    if (periodes.length < 2) return null;
    const noms = new Map(periodes.flatMap((p) => principales(p).filter((m) => m.moyenne !== null).map((m) => [m.cle, m.nom])));
    const cellule = (valeur, avant) => {
      const ecart = valeur === null || avant === null || avant === undefined ? 0 : CD.arrondir(valeur - avant);
      return creer("td", { className: "cd-secret" }, valeur === null ? "–" : CD.formater(valeur), ecart ? creer("small", { className: ecart > 0 ? "cd-plus-haut" : "cd-plus-bas", textContent: CD.signer(ecart) }) : null);
    };
    const rangee = (nom, valeurs) => creer("tr", {}, creer("th", { scope: "row", textContent: nom }), ...valeurs.map((v, i) => cellule(v, i ? valeurs[i - 1] : null)));
    return section("D'une période à l'autre", "L'écart est calculé avec la période précédente.", creer("div", { className: "cd-defile" }, creer("table", { className: "cd-table" },
      creer("thead", {}, creer("tr", {}, creer("th", { scope: "col", textContent: "Matière" }), ...periodes.map((p) => creer("th", { scope: "col", textContent: p.periode })))),
      creer("tbody", {}, ...[...noms].map(([cle, nom]) => rangee(nom, periodes.map((p) => p.matieres.find((m) => m.cle === cle)?.moyenne ?? null)))),
      CD.affichageActif("generale") && creer("tfoot", {}, rangee("Moyenne générale", periodes.map((p) => p.generale.moyenne))))));
  }

  /* ── Objectifs ── */

  function viser(donnees) {
    const matieres = principales(donnees).filter((m) => m.moyenne !== null);
    if (!matieres.length) return [vide("Aucune moyenne dans cette période. Tu pourras fixer tes objectifs avec tes premières notes.")];
    const coef = creer("input", { type: "number", className: "form-control", min: 0.25, step: "any", value: 1 });
    const bilan = creer("p", { className: "cd-reponse", role: "status" });
    const lignes = [];

    const etatDe = (moyenne, objectif, besoin) => {
      if (objectif === null) return ["", "Pas d'objectif"];
      if (moyenne >= objectif) return ["atteint", "Atteint"];
      if (besoin === null) return ["possible", `Encore ${CD.formater(objectif - moyenne)} à gagner`];
      return besoin > 20 ? ["loin", "Pas en un seul devoir"] : ["possible", `${CD.formater(besoin)}/20 au prochain devoir`];
    };

    function creerSaisie(cle, nom, moyenne) {
      const saisie = creer("input", { type: "number", className: "form-control", min: 0, max: 20, step: 0.5, placeholder: "–", value: CD.lireObjectif(cle) ?? "", ariaLabel: `Objectif en ${nom}, sur 20` });
      saisie.addEventListener("input", () => {
        if (!saisie.checkValidity()) return;
        CD.definirObjectif(cle, saisie.value === "" ? null : saisie.valueAsNumber);
        actualiser();
      });
      const piste = creer("span", { className: "cd-piste cd-but" });
      return { cle, nom, moyenne, saisie, piste, etat: creer("td") };
    }

    function actualiser() {
      const poids = coef.valueAsNumber;
      for (const l of lignes) {
        const objectif = CD.lireObjectif(l.cle);
        const besoin = l.matiere && !l.matiere.decomposee && objectif !== null ? CD.noteNecessaire(l.matiere, objectif, { coef: poids }) : null;
        const [etat, texte] = etatDe(l.moyenne, objectif, besoin);
        l.etat.replaceChildren(creer("span", { className: "cd-etat", attributs: { "data-etat": etat } }, etat === "atteint" ? CD.icone("check", 14) : null, texte));
        const barre = creer("i", { className: "cd-fait-barre" });
        barre.style.width = `${l.moyenne * 5}%`;
        const but = objectif === null ? null : creer("i", { className: "cd-but-trait" });
        if (but) but.style.left = `${objectif * 5}%`;
        l.piste.replaceChildren(barre, but ?? "");
      }
      // Et si tous les objectifs par matière étaient atteints ?
      const vises = matieres.filter((m) => CD.lireObjectif(m.cle) !== null);
      const visee = CD.moyenneMatieres(matieres.map((m) => ({ ...m, moyenne: Math.max(m.moyenne, CD.lireObjectif(m.cle) ?? 0) })));
      bilan.textContent = vises.length ? `Avec tous tes objectifs atteints, ta moyenne générale serait de ${CD.formater(visee)}.` : "Fixe un objectif dans une matière pour voir ce que deviendrait ta moyenne générale.";
    }

    if (CD.affichageActif("generale") && donnees.generale.moyenne !== null) lignes.push(creerSaisie(GENERALE, "moyenne générale", donnees.generale.moyenne));
    lignes.push(...matieres.map((m) => ({ ...creerSaisie(m.cle, m.nom, m.moyenne), matiere: m })));
    coef.addEventListener("input", () => { if (coef.checkValidity() && coef.value) actualiser(); });
    actualiser();

    return [section("Tes objectifs", "Écris la moyenne que tu vises. Tes objectifs restent dans ce navigateur.",
      creer("label", { className: "cd-filtre" }, creer("span", { textContent: "Coefficient du prochain devoir" }), coef),
      creer("div", { className: "cd-defile" }, creer("table", { className: "cd-table cd-objectifs" },
        creer("thead", {}, creer("tr", {}, ...["Matière", "Moyenne", "", "Objectif", "Ce qu'il te faut"].map((t) => (t ? creer("th", { scope: "col", textContent: t }) : creer("td"))))),
        creer("tbody", {}, ...lignes.map((l) => creer("tr", { className: l.cle === GENERALE ? "cd-tr-generale" : "" },
          creer("th", { scope: "row", textContent: l.cle === GENERALE ? "Moyenne générale" : l.nom }), creer("td", { className: "cd-secret", textContent: CD.formater(l.moyenne) }),
          creer("td", {}, l.piste), creer("td", {}, l.saisie), l.etat))))),
      bilan)];
  }

  /* ── Branchement ── */

  const ONGLETS = [
    { id: "cd-analyse", reglage: "analyse", label: "Analyse", creer: analyser },
    { id: "cd-progression", reglage: "progression", label: "Progression", creer: progresser },
    { id: "cd-objectifs", reglage: "objectifs", label: "Objectifs", creer: viser },
  ];

  let affiche = null; // { donnees, id, zone } : ce qui est déjà à l'écran

  function remplir(donnees, { onglet: ouvert }) {
    const onglet = ONGLETS.find((o) => o.id === ouvert);
    const place = onglet && CD.site.element("contenuOnglet");
    if (affiche?.zone.isConnected && place?.contains(affiche.zone) && affiche.donnees === donnees && affiche.id === onglet.id) return;
    document.querySelectorAll(".cd-onglet").forEach((e) => e.remove());
    affiche = null;
    if (!place) return;
    const zone = creer("div", { className: "cd-onglet" }, ...onglet.creer(donnees));
    place.append(zone);
    affiche = { donnees, id: onglet.id, zone };
  }

  CD.site.notes.changerOnglets((onglets) => (CD.actif("onglets")
    ? [...onglets, ...ONGLETS.filter((o) => CD.reglage("onglets", o.reglage)).map(({ id, label }) => ({ id, label }))]
    : onglets));
  CD.surNotes("page", remplir);
})();
