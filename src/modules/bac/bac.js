/**
 * @fileOverview Calculateur du bac, dans un volet qui laisse la page utilisable : on y glisse ses moyennes.
 *
 * De haut en bas : le résultat, le parcours, puis les notes à remplir, année par année.
 * Une ligne associée à une matière du relevé suit sa moyenne, sauf dans les cases remplies à la main.
 */

(() => {
  if (!CD.extensionActive) return;
  const CLE = "customdirecte.bac";
  const FORMAT = "application/x-customdirecte-moyenne";
  const { creer, creerAction, formater } = CD;
  const { SERIES, OPTIONS, PALIERS, DEPART } = CD.bac;

  let etat = lire();
  let volet = null; // { actualiser, dessiner, fermer } quand le volet est ouvert

  CD.module({
    id: "bac",
    groupe: "notes",
    nom: "Calculateur du bac",
    description: "Estime ton résultat au bac et la moyenne à tenir pour décrocher une mention. Un bouton dans le menu l'ouvre.",
    reglages: [
      { nom: "glisser", type: "oui", libelle: "Glisser mes moyennes depuis le tableau", defaut: true, aide: "Commence à glisser une moyenne : le calculateur s'ouvre tout seul." },
    ],
    changer() {
      if (CD.actif("bac")) CD.ajouterBoutonMenu({ id: "bac", titre: "Calculateur du bac", icone: "graduation-cap", action: () => CD.ouvrirBac() });
      else { CD.retirerBoutonMenu("bac"); volet?.fermer(); }
      CD.site.notes.actualiser();
    },
    demarrer() { this.changer(); },
  });

  /*
   * `choix` : découpage choisi par l'élève, null pour suivre celui de son compte (`detecte`). `periodes` : celui qui s'applique.
   * `auto` : dernière valeur posée par l'association, par case. `liens` : matière du relevé associée à chaque ligne.
   */
  function lire() {
    const lu = CD.lireMemoire(CLE, {});
    const notes = { ...lu.notes };
    const auto = { ...lu.auto };
    const liens = { ...lu.liens };
    // Les épreuves finales ont pu être associées avant : on retire la moyenne qui y avait été mise.
    for (const id of ["specialite-1", "specialite-2", "philosophie"]) {
      if (notes[id] && notes[id] === auto[id]) delete notes[id];
      delete auto[id];
      delete liens[id];
    }
    const connu = (n) => [2, 3].includes(n) || (n === 0 && ("choix" in lu || Object.keys(notes).some((id) => /-[pt]$/.test(id))));
    const ancien = "choix" in lu ? lu.choix : lu.periodes;
    const choix = connu(ancien) ? ancien : null;
    const detecte = [2, 3].includes(lu.detecte) ? lu.detecte : null;
    return {
      voie: lu.voie === "technologique" ? "technologique" : "generale",
      serie: Object.hasOwn(SERIES, lu.serie) ? lu.serie : DEPART.serie,
      choix,
      detecte,
      periodes: choix ?? detecte ?? 0,
      notes,
      auto,
      liens,
      options: Array.isArray(lu.options) ? lu.options.filter((o) => Object.hasOwn(OPTIONS, o?.type)) : [],
    };
  }

  function enregistrer(changements) {
    etat = { ...etat, ...changements };
    CD.ecrireMemoire(CLE, etat);
  }

  /** Rend un élément déplaçable vers une case du calculateur. */
  CD.rendreGlissable = (element, nom, moyenne) => {
    const possible = moyenne !== null && CD.actif("bac") && CD.reglage("bac", "glisser");
    element.draggable = possible;
    element.classList.toggle("cd-glissable", possible);
    if (!possible) { element.removeAttribute("aria-description"); return; }
    element.ondragstart = (e) => {
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData(FORMAT, String(moyenne));
      e.dataTransfer.setData("text/plain", formater(moyenne));
      document.documentElement.classList.add("cd-glisse");
      // Le calculateur s'ouvre tout seul ; après coup, sinon Chrome annule le glisser.
      setTimeout(() => { if (!volet) CD.ouvrirBac(); });
    };
    element.ondragend = () => document.documentElement.classList.remove("cd-glisse");
    element.setAttribute("aria-description", `Moyenne de ${nom}, à glisser vers le calculateur du bac`);
  };

  /* ── Cases ── */

  function creerCase(id, libelle, surChangement) {
    const saisie = creer("input", {
      type: "text", inputMode: "decimal", autocomplete: "off", placeholder: "–", className: "form-control cd-case",
      ariaLabel: `${libelle}, note sur 20`, value: etat.notes[id] ?? "",
    });
    const changer = () => {
      saisie.classList.toggle("is-invalid", saisie.value.trim() !== "" && CD.bac.noteValide(saisie.value) === null);
      const notes = { ...etat.notes, [id]: saisie.value.trim() };
      if (!notes[id]) delete notes[id];
      const { [id]: _, ...auto } = etat.auto; // remplie à la main : l'association n'y touche plus
      enregistrer({ notes, auto });
      surChangement();
    };
    const poser = (moyenne) => { saisie.value = formater(moyenne); changer(); };
    saisie.addEventListener("input", changer);
    const accepte = (e) => e.dataTransfer.types.includes(FORMAT) || e.dataTransfer.types.includes("text/plain");
    for (const type of ["dragenter", "dragover"]) {
      saisie.addEventListener(type, (e) => {
        if (!accepte(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        saisie.classList.add("cd-cible");
      });
    }
    saisie.addEventListener("dragleave", () => saisie.classList.remove("cd-cible"));
    saisie.addEventListener("drop", (e) => {
      e.preventDefault();
      saisie.classList.remove("cd-cible");
      const moyenne = CD.bac.noteValide(e.dataTransfer.getData(FORMAT) || e.dataTransfer.getData("text/plain"));
      if (moyenne !== null) poser(moyenne);
    });
    return saisie;
  }

  /* ── Résultat ── */

  const MENTIONS = { 10: "le bac", 12: "la mention assez bien", 14: "la mention bien", 16: "la mention très bien", 18: "les félicitations" };

  function creerJauge(moyenne) {
    return creer("div", { className: "cd-jauge", attributs: { "aria-hidden": "true" } },
      creer("div", { className: "cd-jauge-piste" },
        ...PALIERS.map((p, i) => {
          const zone = creer("span", { attributs: { "data-palier": p.code, "data-actif": String(moyenne !== null && CD.bac.palierDe(moyenne) === p) } });
          zone.style.flex = String((PALIERS[i + 1]?.min ?? 20) - p.min);
          return zone;
        }),
        moyenne === null ? null : Object.assign(creer("i"), { style: `left: ${moyenne * 5}%` })),
      ...[10, 12, 14, 16, 18].map((n) => Object.assign(creer("small", { textContent: n }), { style: `left: ${n * 5}%` })));
  }

  function creerObjectif({ faits, total, objectifs }) {
    if (!faits) return "Ajoute tes notes plus bas : le résultat se calcule au fur et à mesure.";
    if (faits === total) return "Toutes les notes sont remplies.";
    const suivant = objectifs.find((o) => o.etat === "possible");
    if (suivant) return ["Pour ", creer("b", { textContent: MENTIONS[suivant.min] ?? `${suivant.min}/20` }), ", il te faut ", creer("b", { textContent: formater(suivant.besoin) }), " de moyenne sur le reste."];
    return objectifs.at(-1).etat === "atteint" ? "Tu as déjà atteint le plus haut palier." : "Les paliers suivants ne sont plus atteignables avec ces notes.";
  }

  function creerResultat(calcul) {
    const { moyenne, palier, total, faits } = calcul;
    const part = Math.round(faits / total * 100);
    return [
      creer("div", { className: "cd-bac-score", attributs: { "data-palier": palier?.code ?? "" } },
        creer("strong", { textContent: moyenne === null ? "?" : formater(moyenne) }), creer("span", { textContent: "/20" }),
        palier && creer("b", { textContent: palier.texte })),
      creerJauge(moyenne),
      creer("p", {}, ...[creerObjectif(calcul)].flat()),
      creer("p", { className: "cd-aide", textContent: !faits || faits === total ? "" : `Résultat provisoire : ${part} % du bac est rempli.` }),
    ];
  }

  /* ── Association avec les matières du relevé ── */

  const vraiesPeriodes = () => CD.lirePeriodes().filter((p) => !p.annuelle && !p.examen);

  /** Suit le découpage du compte, tant que l'élève n'en a pas choisi un autre. */
  function detecter() {
    const nombre = CD.bac.detecterDecoupage(vraiesPeriodes())?.nombre;
    if (nombre && nombre !== etat.detecte) enregistrer({ detecte: nombre, periodes: etat.choix ?? nombre });
  }

  /** Matières du relevé, avec une moyenne par trimestre ou semestre : `[{ cle, nom, coef, moyennes }]`. */
  function lireMatieres() {
    const periodes = vraiesPeriodes();
    const decoupage = CD.bac.detecterDecoupage(periodes);
    const matieres = new Map();
    for (const periode of periodes) {
      const rang = decoupage ? decoupage.rang(periode) : periodes.indexOf(periode);
      if (rang < 0) continue;
      for (const m of periode.matieres.filter((m) => !m.sousMatiere)) {
        if (!matieres.has(m.cle)) matieres.set(m.cle, { cle: m.cle, nom: m.nom, coef: m.coef || 1, moyennes: [] });
        matieres.get(m.cle).moyennes[rang] = m.moyenne;
      }
    }
    return [...matieres.values()].filter((m) => m.moyennes.some((n) => n != null));
  }

  /** Moyennes à écrire dans les cases d'une ligne : `{ case: "14,5" }`. */
  function valeursPour(groupe, id, choix) {
    const cases = CD.bac.cases(etat, groupe, id);
    const longueur = Math.max(0, ...choix.map((m) => m.moyennes.length));
    const parPeriode = Array.from({ length: longueur }, (_, i) => CD.ponderer(choix.filter((m) => m.moyennes[i] != null).map((m) => ({ valeur: m.moyennes[i], coef: m.coef }))));
    if (cases.length === 1) {
      const connues = parPeriode.filter((n) => n !== null);
      return connues.length ? { [cases[0]]: formater(connues.reduce((s, n) => s + n, 0) / connues.length) } : {};
    }
    if (cases.length !== etat.detecte) return {}; // des trimestres ne se rangent pas dans des semestres
    return Object.fromEntries(cases.flatMap((c, i) => (parPeriode[i] == null ? [] : [[c, formater(parPeriode[i])]])));
  }

  const lignesDe = (groupes) => groupes.flatMap((g) => g.lignes.map((l) => ({ ...l, groupe: g })));

  /** Matières associées à une ligne, ou null si le lien vient d'un autre élève ou d'une autre année. */
  function matieresLiees(id, matieres) {
    const lien = etat.liens[id];
    if (!lien || lien.source !== CD.site.notes.cle()) return null;
    const liees = lien.cles.map((c) => matieres.find((m) => m.cle === c)).filter(Boolean);
    return liees.length ? liees : null;
  }

  /** Écrit les moyennes des lignes associées. `forcer` : remplace aussi ce qui a été écrit à la main. */
  function ecrireMoyennes(lignes, matieres, forcer = false) {
    const notes = { ...etat.notes };
    const auto = { ...etat.auto };
    let gardees = 0;
    for (const { id, groupe } of lignes) {
      for (const [c, valeur] of Object.entries(valeursPour(groupe, id, matieresLiees(id, matieres) ?? []))) {
        if (!forcer && notes[c] && notes[c] !== auto[c]) { gardees++; continue; }
        notes[c] = valeur;
        auto[c] = valeur;
      }
    }
    if (JSON.stringify([notes, auto]) !== JSON.stringify([etat.notes, etat.auto])) enregistrer({ notes, auto });
    return gardees;
  }

  const creerLien = (choix) => ({ cles: choix.map((m) => m.cle), nom: choix.map((m) => m.nom).join(" et "), source: CD.site.notes.cle() });

  const enumerer = (noms) => (noms.length > 4 ? `${noms.slice(0, 3).join(", ")} et ${noms.length - 3} autres` : noms.join(", "));

  /** Associe d'un coup toutes les lignes d'une année. */
  function associerTout(annee) {
    const matieres = lireMatieres();
    const trouvees = CD.bac.associer(etat, matieres);
    const lignes = lignesDe(CD.bac.groupes(etat).filter((g) => g.annee === annee && !g.finales));
    const liens = { ...etat.liens };
    const manquantes = [];
    for (const { id, nom } of lignes) {
      const choix = matieresLiees(id, matieres) ?? trouvees.get(id)?.choix ?? [];
      if (choix.length) liens[id] = creerLien(choix);
      else manquantes.push(nom);
    }
    enregistrer({ liens });
    const gardees = ecrireMoyennes(lignes, matieres);
    const faites = lignes.length - manquantes.length;
    volet.message = [
      faites ? `${faites} ligne${faites > 1 ? "s" : ""} sur ${lignes.length} associée${faites > 1 ? "s" : ""}.` : "Aucune matière reconnue.",
      manquantes.length ? `À choisir toi-même : ${enumerer(manquantes)}.` : "",
      gardees ? "Les notes écrites à la main n'ont pas changé." : "",
    ].filter(Boolean).join(" ");
    volet.dessiner();
  }

  /** Associe une seule ligne. Sans matière, retire ce que l'association y avait mis. */
  function associerLigne(ligne, choix, matieres) {
    if (choix.length) {
      enregistrer({ liens: { ...etat.liens, [ligne.id]: creerLien(choix) } });
      ecrireMoyennes([ligne], matieres, true);
    } else {
      const { [ligne.id]: _, ...liens } = etat.liens;
      const notes = { ...etat.notes };
      const auto = { ...etat.auto };
      for (const c of CD.bac.cases(etat, ligne.groupe, ligne.id)) {
        if (notes[c] === auto[c]) delete notes[c];
        delete auto[c];
      }
      enregistrer({ liens, notes, auto });
    }
    volet.dessiner();
  }

  /** Liste sous le nom d'une ligne : la matière du relevé qui la remplit. */
  function creerSource(ligne, matieres, trouvees) {
    if (!matieres.length || ligne.groupe.finales) return null;
    const liees = matieresLiees(ligne.id, matieres) ?? [];
    const { possibles = [], choix = [] } = trouvees.get(ligne.id) ?? {};
    const proposees = [...(choix.length > 1 ? [choix] : []), ...possibles.map((m) => [m])];
    const autres = matieres.filter((m) => !possibles.some((p) => p.cle === m.cle)).map((m) => [m]);
    const cleDe = (groupe) => groupe.map((m) => m.cle).join("+");
    const toutes = new Map([...proposees, ...autres].map((g) => [cleDe(g), g]));
    const option = (g) => new Option(g.map((m) => m.nom).join(" et "), cleDe(g));
    const liste = creer("select", { className: "cd-bac-source", ariaLabel: `Matière associée à ${ligne.nom}` },
      new Option(liees.length ? "Ne plus associer" : "Associer une matière", ""),
      proposees.length ? creer("optgroup", { label: "Proposées" }, ...proposees.map(option)) : null,
      autres.length ? creer("optgroup", { label: proposees.length ? "Autres matières" : "Mes matières" }, ...autres.map(option)) : null);
    liste.value = cleDe(liees);
    liste.classList.toggle("cd-associee", liees.length > 0);
    liste.addEventListener("change", () => associerLigne(ligne, toutes.get(liste.value) ?? [], matieres));
    return liste;
  }

  /* ── Parcours ── */

  const DECOUPAGES = { t: 3, s: 2, a: 0 };
  const NOMS_DECOUPAGE = { 3: "trimestres", 2: "semestres" };

  function creerParcours() {
    const reglage = (libelle, controle, aide) => creer("div", { className: "cd-bac-reglage" }, creer("span", { textContent: libelle }), controle, aide ? creer("small", { textContent: aide }) : null);
    const serie = creer("select", { className: "form-select", ariaLabel: "Série" }, ...Object.keys(SERIES).map((s) => new Option(s, s)));
    serie.value = etat.serie;
    serie.addEventListener("change", () => { enregistrer({ serie: serie.value }); volet.dessiner(); });

    const { detecte, periodes } = etat;
    let aide = "Ouvre la page Notes : le bon découpage sera choisi pour toi.";
    if (detecte) aide = periodes === detecte ? `Ton établissement note par ${NOMS_DECOUPAGE[detecte].slice(0, -1)}.` : `Attention : ton établissement note par ${NOMS_DECOUPAGE[detecte].slice(0, -1)}.`;
    return creer("div", { className: "cd-bac-parcours" },
      reglage("Ma voie", CD.creerSegments({ nom: "Ma voie", choix: { generale: "Générale", technologique: "Technologique" }, valeur: etat.voie, changer: (voie) => { enregistrer({ voie }); volet.dessiner(); } })),
      etat.voie === "technologique" ? reglage("Ma série", serie) : null,
      reglage("Moyennes par", CD.creerSegments({
        nom: "Découpage de l'année",
        choix: { t: "Trimestre", s: "Semestre", a: "Année" },
        valeur: Object.keys(DECOUPAGES).find((c) => DECOUPAGES[c] === periodes),
        changer(c) {
          const choix = DECOUPAGES[c];
          enregistrer({ choix: choix === detecte ? null : choix, periodes: choix });
          volet.dessiner();
        },
      }), aide));
  }

  /* ── Notes par année ── */

  const total = () => CD.bac.calculer(etat).total;
  /** Un coefficient ne parle pas : on montre la part du résultat final. */
  const enPart = (coef) => `${formater(Math.round(coef / total() * 1000) / 10)} %`;

  function creerAssociation(annee, matieres) {
    if (!matieres.length) return creer("p", { className: "cd-aide cd-bac-auto", textContent: "Ouvre une fois la page Notes pour reprendre tes moyennes ici. Tu peux aussi écrire les notes à la main." });
    const classe = CD.bac.detecterAnnee(CD.site.notes.nomClasse());
    const nom = ONGLETS[annee].toLowerCase();
    return creer("div", { className: "cd-bac-auto" },
      creerAction("Associer mes matières automatiquement", () => associerTout(annee), "btn-primary"),
      creer("p", { className: "cd-aide", textContent: classe && classe !== annee
        ? `Attention : ta classe actuelle est en ${ONGLETS[classe].toLowerCase()}, pas en ${nom}.`
        : `Range tes moyennes de cette année dans les cases de ${nom}.` }));
  }

  function creerGroupe(groupe, matieres, trouvees, surChangement) {
    const bilan = creer("span");
    const calculer = () => {
      const faites = groupe.lignes.map((l) => ({ ...l, note: CD.bac.noteDe(etat, groupe, l.id) })).filter((l) => l.note !== null);
      const poids = faites.reduce((s, l) => s + l.coef, 0);
      bilan.textContent = poids ? `Moyenne : ${formater(faites.reduce((s, l) => s + l.note * l.coef, 0) / poids)}` : "";
    };
    const changer = () => { calculer(); surChangement(); };
    calculer();
    const colonnes = groupe.continu && etat.periodes ? etat.periodes : 1;
    const mot = etat.periodes === 3 ? "trimestre" : "semestre";
    const bloc = creer("fieldset", {},
      creer("legend", {}, creer("b", { textContent: groupe.titre }), creer("small", { textContent: `${enPart(groupe.lignes.reduce((s, l) => s + l.coef, 0))} du bac` }), bilan),
      groupe.continu ? null : creer("p", { className: "cd-aide", textContent: groupe.finales
        ? "Ce sont des examens : écris tes notes, ou celles que tu espères."
        : "Ce sont des examens. En attendant tes vraies notes, l'association y met ta moyenne de la matière." }),
      colonnes > 1 ? creer("div", { className: "cd-bac-ligne cd-bac-tete", attributs: { "aria-hidden": "true" } }, creer("span"),
        ...Array.from({ length: colonnes }, (_, i) => creer("span", { textContent: `${mot === "trimestre" ? "Trim." : "Sem."} ${i + 1}` }))) : null,
      ...groupe.lignes.map((l) => creer("div", { className: "cd-bac-ligne" },
        creer("div", {}, creer("span", { textContent: l.nom }), " ", creer("small", { textContent: enPart(l.coef), title: `Coefficient ${l.coef}` }), creerSource({ ...l, groupe }, matieres, trouvees)),
        ...CD.bac.cases(etat, groupe, l.id).map((c, i) => creerCase(c, colonnes > 1 ? `${l.nom}, ${mot} ${i + 1}` : l.nom, changer)))));
    bloc.style.setProperty("--cd-colonnes", colonnes);
    return bloc;
  }

  function creerOptions(surChangement) {
    const changerOption = (id, valeurs) => enregistrer({ options: etat.options.map((o) => (o.id === id ? { ...o, ...valeurs } : o)) });
    return creer("fieldset", {},
      creer("p", { className: "cd-aide", textContent: "Une option s'ajoute au reste, avec son propre coefficient." }),
      ...etat.options.map((option, i) => {
        const type = creer("select", { className: "form-select", ariaLabel: `Option ${i + 1}` }, ...Object.entries(OPTIONS).map(([v, o]) => new Option(`${o.texte} (coefficient ${o.coef})`, v)));
        type.value = option.type;
        type.addEventListener("change", () => { changerOption(option.id, { type: type.value }); surChangement(); });
        return creer("div", { className: "cd-bac-option" }, type, creerCase(option.id, `Option ${i + 1}`, surChangement),
          CD.creerBoutonIcone("trash", `Retirer l'option ${i + 1}`, () => {
            const { [option.id]: _, ...notes } = etat.notes;
            enregistrer({ notes, options: etat.options.filter((o) => o.id !== option.id) });
            volet.dessiner();
          }));
      }),
      creerAction("Ajouter une option", () => {
        enregistrer({ options: [...etat.options, { id: `option-${Date.now()}`, type: "annee" }] });
        volet.dessiner();
      }, "btn-sm btn-outline-primary"));
  }

  /* ── Volet ── */

  const ONGLETS = { premiere: "Première", terminale: "Terminale", options: "Options" };

  /** Ouvre le calculateur du bac. La page reste utilisable à côté. */
  CD.ouvrirBac = () => {
    if (volet) { volet.fermer(); return; }
    CD.ouvrirVolet({
      id: "bac",
      titre: "Calculateur du bac",
      largeur: 520,
      surFermeture: () => { volet = null; },
      remplir(corps, pied, fermer) {
        corps.classList.add("cd-bac");
        const resultat = creer("div", { className: "cd-bac-resultat", attributs: { "aria-live": "polite" } });
        const contenu = creer("div");
        const message = creer("p", { className: "cd-bac-message", role: "status" });
        corps.append(resultat, contenu);

        const calculer = () => resultat.replaceChildren(...creerResultat(CD.bac.calculer(etat)));
        let vues = ""; // moyennes affichées, pour ne redessiner que si elles changent
        volet = {
          fermer,
          message: "",
          onglet: CD.bac.detecterAnnee(CD.site.notes.nomClasse()) ?? "terminale",
          actualiser() {
            if (JSON.stringify(lireMatieres()) !== vues) this.dessiner();
          },
          dessiner() {
            detecter();
            const matieres = lireMatieres();
            vues = JSON.stringify(matieres);
            const groupes = CD.bac.groupes(etat);
            ecrireMoyennes(lignesDe(groupes), matieres);
            message.textContent = this.message;
            message.hidden = !this.message;
            this.message = "";
            const trouvees = CD.bac.associer(etat, matieres);
            contenu.replaceChildren(creerParcours(),
              CD.creerSegments({ nom: "Notes à remplir", choix: ONGLETS, valeur: this.onglet, changer: (v) => { this.onglet = v; this.dessiner(); } }),
              ...(this.onglet === "options" ? [creerOptions(calculer)] : [
                creerAssociation(this.onglet, matieres), message,
                ...groupes.filter((g) => g.annee === this.onglet).map((g) => creerGroupe(g, matieres, trouvees, calculer)),
              ]));
            calculer();
          },
        };
        volet.dessiner();

        pied.append(
          creerAction("Tout effacer", () => CD.confirmer({
            titre: "Effacer le calculateur ?", texte: "Toutes les notes et options du calculateur du bac seront effacées.", bouton: "Effacer",
            action: () => { enregistrer({ notes: {}, options: [], auto: {}, liens: {} }); volet?.dessiner(); },
          })),
          creerAction("Fermer", fermer, "btn-primary ms-auto"));
      },
    });
  };

  /** À appeler quand les moyennes de la page changent. */
  CD.actualiserBac = () => volet?.actualiser();
})();
