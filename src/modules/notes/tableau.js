/**
 * @fileOverview Tableau des évaluations : couleurs, séries, nouvelles notes, simulations.
 * Le site dessine le tableau ; les données viennent de donnees.js. On ajoute surtout des classes, et peu d'éléments.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, icone } = CD;

  /* ── Modules ── */

  const PALETTES = {
    feu: { bas: "#c2410c", moyen: "#854d0e", haut: "#15803d" },
    daltonien: { bas: "#b45309", moyen: "#475569", haut: "#1d4ed8" },
  };
  const colore = () => CD.reglage("lecture", "moyennes") !== "aucune" || CD.reglage("lecture", "notes") !== "aucune";
  const perso = () => colore() && CD.reglage("lecture", "palette") === "perso";
  const parSeuils = () => colore() && CD.reglage("lecture", "base") === "seuils";

  CD.module({
    id: "lecture",
    groupe: "notes",
    nom: "Tableau en couleurs",
    description: "Repère d'un coup d'œil tes bonnes matières, tes séries et ce qui fait bouger ta moyenne.",
    reglages: [
      { nom: "moyennes", type: "choix", libelle: "Moyennes", attribut: true, defaut: "pastille", choix: { pastille: "Pastille", texte: "Texte coloré", aucune: "Sans couleur" } },
      { nom: "notes", type: "choix", libelle: "Notes", attribut: true, defaut: "aucune", choix: { aucune: "Sans couleur", texte: "Texte coloré", pastille: "Pastille", trait: "Trait dessous" } },
      { nom: "series", type: "oui", libelle: "Regrouper les séries de bonnes notes", defaut: true, aide: "Orange : série en cours. Gris : série terminée. Une note continue la série si elle vaut au moins ta moyenne dans la matière." },
      { nom: "meilleure", type: "oui", libelle: "Encadrer ta meilleure matière", defaut: true },
      { nom: "effet", type: "oui", libelle: "Points gagnés ou perdus", defaut: true, aide: "À côté de chaque moyenne : son effet sur la moyenne générale." },
      { nom: "base", type: "choix", libelle: "Colorer selon", defaut: "seuils", choix: { seuils: "Des seuils fixes", classe: "La classe", matiere: "Ta moyenne" }, si: colore },
      { nom: "seuilBas", type: "nombre", libelle: "Fragile en dessous de", defaut: 10, min: 0, max: 20, pas: 0.5, unite: "/20", si: parSeuils },
      { nom: "seuilHaut", type: "nombre", libelle: "Solide à partir de", defaut: 14, min: 0, max: 20, pas: 0.5, unite: "/20", si: parSeuils },
      { nom: "palette", type: "choix", libelle: "Couleurs", defaut: "feu", choix: { feu: "Orange, ambre, vert", daltonien: "Orange, gris, bleu", perso: "Les miennes" }, aide: "« Orange, gris, bleu » reste lisible pour les daltoniens.", si: colore },
      { nom: "bas", type: "couleur", libelle: "Fragile", defaut: "#c2410c", si: perso },
      { nom: "moyen", type: "couleur", libelle: "Moyen", defaut: "#1d4ed8", si: perso },
      { nom: "haut", type: "couleur", libelle: "Solide", defaut: "#15803d", si: perso },
      { nom: "infobulles", type: "oui", libelle: "Explications au survol", defaut: true },
      { nom: "noms", type: "oui", libelle: "Noms de matières faciles à lire", defaut: true, aide: "« Histoire-géographie » au lieu de « HISTOIRE-GEOGRAPHIE »." },
    ],
    demarrer: () => peindrePalette(),
    changer() {
      peindrePalette();
      CD.site.notes.actualiser();
    },
  });

  function peindrePalette() {
    const nom = CD.reglage("lecture", "palette");
    const couleurs = PALETTES[nom] ?? Object.fromEntries(["bas", "moyen", "haut"].map((n) => [n, CD.reglage("lecture", n)]));
    for (const [niveau, couleur] of Object.entries(couleurs)) {
      const lisible = CD.couleur.ajuster(couleur, -1, (c) => CD.couleur.contraste(c, "#ffffff") >= 5.5);
      document.documentElement.style.setProperty(`--cd-n-${niveau}`, lisible);
    }
  }

  /** Lignes d'un tableau, ou null si elles ne correspondent plus aux données. */
  function lireLignes(table, attendues) {
    const lignes = [...table.tBodies[0].rows];
    if (lignes.length === attendues) return lignes;
    // Mieux vaut ne rien ajouter qu'ajouter au mauvais endroit.
    CD.publier({ notes: null, probleme: `${lignes.length} lignes pour ${attendues} matières` });
    return null;
  }

  /* ── Tableau ── */

  /** Niveau d'une valeur sur 20 : "bas", "moyen", "haut", ou null. */
  function niveauDe(valeur, { classe, matiere } = {}) {
    if (valeur === null || valeur === undefined) return null;
    const base = CD.reglage("lecture", "base");
    const repere = base === "classe" ? classe : base === "matiere" ? matiere : null;
    // Un point d'écart : en dessous, ce n'est pas une vraie différence.
    if (repere !== null && repere !== undefined) return valeur < repere - 1 ? "bas" : valeur > repere + 1 ? "haut" : "moyen";
    if (valeur < CD.reglage("lecture", "seuilBas")) return "bas";
    return valeur < CD.reglage("lecture", "seuilHaut") ? "moyen" : "haut";
  }

  function poser(element, nom, valeur) {
    if (valeur) element.dataset[nom] = valeur;
    else delete element.dataset[nom];
  }

  const pluriel = (n, mot) => `${CD.formater(Math.abs(n))} ${mot}${Math.abs(n) >= 2 ? "s" : ""}`;
  function expliquerEffet(effet, matiere) {
    const cible = matiere.sousMatiere ? "sa matière" : "ta moyenne générale";
    if (!effet) return `Ne change pas ${cible}`;
    return `${effet > 0 ? "Fait gagner" : "Fait perdre"} ${pluriel(effet, "point")} à ${cible}`;
  }

  function decorerMoyenne(cellule, matiere, effet) {
    const lecture = CD.actif("lecture");
    poser(cellule, "cdNiveau", lecture && CD.reglage("lecture", "moyennes") !== "aucune" && niveauDe(matiere.moyenne, { classe: CD.nombre(matiere.classe) }));
    CD.rendreGlissable?.(cellule, matiere.nom, matiere.moyenne);
    const connu = effet !== null && effet !== undefined;
    if (lecture && connu && effet !== 0 && CD.reglage("lecture", "effet")) {
      cellule.append(creer("span", { className: `cd-ajout cd-effet ${effet > 0 ? "cd-plus-haut" : "cd-plus-bas"}`, textContent: CD.signer(effet) }));
    }
    const aides = lecture && CD.reglage("lecture", "infobulles");
    cellule.title = aides ? [connu && expliquerEffet(effet, matiere), matiere.calculee && "Moyenne calculée par CustomDirecte"].filter(Boolean).join("\n") : "";
  }

  function decorerNote(bouton, note, matiere, analyse, recentes) {
    const lecture = CD.actif("lecture");
    const style = lecture ? CD.reglage("lecture", "notes") : "aucune";
    poser(bouton, "cdNiveau", style !== "aucune" && note && niveauDe(note.ramenee, {
      classe: note.moyenneClasse === "" ? null : (CD.nombre(note.moyenneClasse) / CD.nombre(note.sur)) * 20,
      matiere: matiere.moyenne,
    }));
    const serie = lecture && CD.reglage("lecture", "series") ? analyse.series.get(note?.id) : null;
    poser(bouton, "cdSerie", serie?.etat);
    poser(bouton, "cdPlace", serie?.place);
    bouton.classList.toggle("cd-simulee", Boolean(note?.simulee));
    bouton.classList.toggle("cd-nouvelle", recentes.has(note?.id));
    const aides = lecture && CD.reglage("lecture", "infobulles") && note;
    bouton.title = aides ? [
      note.simulee && (note.id < 0 ? "Note simulée" : "Vraie note modifiée"),
      recentes.has(note.id) && "Nouvelle note",
      serie && (serie.etat === "encours" ? "Série de bonnes notes en cours" : "Série de bonnes notes terminée"),
      ...analyse.faits.get(note.id).map((f) => CD.FAITS[f].texte),
    ].filter(Boolean).join("\n") : "";
  }

  /** Le nom de la matière ouvre sa fiche. */
  function decorerNom(discipline, matiere, meilleure) {
    const nom = discipline.querySelector(".nommatiere");
    if (nom) {
      Object.assign(nom, { role: "button", tabIndex: 0, title: `Ouvrir la fiche : ${matiere.nom}` });
      nom.classList.add("cd-matiere");
      nom.classList.toggle("cd-meilleure", meilleure);
      nom.onclick = () => CD.ouvrirMatiere(matiere.cle);
      nom.onkeydown = (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        nom.click();
      };
    }
    if (matiere.simulee) {
      discipline.append(CD.creerBoutonIcone("x", `Supprimer la matière simulée : ${matiere.nom}`, () => CD.retirerMatiere(matiere.cle), "cd-ajout cd-retirer"));
    }
  }

  function decorerLigne(ligne, matiere, analyse, recentes) {
    const moyenne = ligne.querySelector("td.relevemoyenne");
    if (moyenne) decorerMoyenne(moyenne, matiere, analyse.influence.get(matiere.cle));

    const notes = ligne.querySelector("td.notes > div");
    notes.querySelectorAll("button.note").forEach((bouton, i) => decorerNote(bouton, matiere.notes[i], matiere, analyse, recentes));

    const meilleure = CD.actif("lecture") && CD.reglage("lecture", "meilleure") && analyse.meilleure === matiere;
    decorerNom(ligne.querySelector("td.discipline"), matiere, meilleure);

    // Les notes d'une matière décomposée vont dans ses sous-matières.
    if (CD.lireSimulations().actives && !matiere.decomposee) {
      notes.append(CD.creerBoutonIcone("plus", `Simuler une note : ${matiere.nom}`, () => CD.demanderNote(matiere), "cd-ajout cd-plus"));
    }
  }

  let derniere = null; // ce qui est déjà affiché : { donnees, lignes }

  function decorerEvaluations(donnees) {
    const { periode, matieres } = donnees;
    const table = CD.site.element("tableEvaluations");
    if (!table) return;
    // Le site redessine à chaque clic, souvent sans rien changer : refaire nos boutons couperait un glisser.
    const rangees = [...table.tBodies[0].rows];
    if (derniere?.donnees === donnees && derniere.lignes.length === rangees.length
      && derniere.lignes.every((l, i) => l === rangees[i] && l.classList.contains("cd-ligne"))) return;
    // Le résumé est au-dessus du tableau, dans le même composant.
    table.closest(CD.CONTRAT.composants.evaluations).querySelectorAll(".cd-ajout").forEach((el) => el.remove());

    const lignes = lireLignes(table, matieres.length);
    if (!lignes) return;
    const analyse = CD.analyser(donnees);
    const recentes = CD.lireNouvelles();
    lignes.forEach((ligne, i) => {
      ligne.classList.add("cd-ligne");
      decorerLigne(ligne, matieres[i], analyse, recentes);
    });
    derniere = { donnees, lignes };
    const resume = CD.actif("resume") && CD.creerResume(donnees, analyse);
    if (resume) table.closest(".encart-notes").prepend(resume);
    CD.actualiserBac?.();

    const notes = matieres.flatMap((m) => m.notes);
    CD.publier({
      probleme: null,
      notes: {
        periode,
        matieres: matieres.length,
        reelles: notes.filter((n) => !n.simulee).length,
        simulees: notes.filter((n) => n.simulee).length,
      },
    });
  }

  function decorerMoyennes({ lignes }) {
    const table = CD.site.element("tableMoyennes");
    if (!table) return;
    const lecture = CD.actif("lecture") && CD.reglage("lecture", "moyennes") !== "aucune";
    lireLignes(table, lignes.length)?.forEach((ligne, i) => {
      const cellule = ligne.querySelector("td.moyenneeleve");
      if (!cellule) return;
      poser(cellule, "cdNiveau", lecture && niveauDe(lignes[i].moyenne, { classe: CD.nombre(lignes[i].classe) }));
      cellule.title = lignes[i].calculee ? "Moyenne calculée par CustomDirecte" : "";
    });
  }

  /* ── Clic sur une note ── */

  const trouverNote = (id, idPeriode) => CD.lireNotes(idPeriode)?.matieres.flatMap((m) => m.notes).find((n) => n.id === id);

  CD.site.notes.surDetail({
    remplacer(id, idPeriode) {
      const note = trouverNote(id, idPeriode);
      if (!note?.simulee) return false;
      CD.demanderModification(note);
      return true;
    },
    completer(id, idPeriode, fenetre) {
      const note = trouverNote(id, idPeriode);
      if (!note || !CD.lireSimulations().actives) return;
      fenetre.querySelector(".modal-footer")?.append(CD.creerAction("Simuler une autre note", () => {
        fenetre.querySelector(".btn-close").click();
        CD.demanderModification(note);
      }, "btn-outline-primary mt-3"));
    },
  });

  CD.surNotes("evaluations", decorerEvaluations);
  CD.surNotes("moyennes", decorerMoyennes);
})();
