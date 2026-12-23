/**
 * @fileOverview Résumé au-dessus des évaluations et fiche d'une matière.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;

  CD.module({
    id: "resume",
    groupe: "notes",
    nom: "Résumé",
    description: "Une ligne au-dessus du tableau : ta moyenne, ta série et la matière à travailler en premier.",
    reglages: [
      { nom: "serie", type: "oui", libelle: "Série de bonnes notes", defaut: true },
      { nom: "fort", type: "oui", libelle: "Meilleure matière", defaut: true },
      { nom: "priorite", type: "oui", libelle: "Matière à travailler en premier", defaut: true, aide: "Celle où un point de plus fait le plus monter ta moyenne générale." },
    ],
    changer: () => CD.site.notes.actualiser(),
  });

  const fait = (icone, titre, valeur, detail) => creer("div", { className: "cd-fait" }, CD.icone(icone, 20),
    creer("div", {}, creer("span", { textContent: titre }), creer("b", {}, valeur), detail ? creer("small", { textContent: detail }) : null));

  const lien = (matiere) => creerAction(matiere.nom, () => CD.ouvrirMatiere(matiere.cle), "btn-link cd-lien");

  /** Résumé d'une période, ou null s'il n'y a encore aucune moyenne. */
  CD.creerResume = ({ matieres, generale }, { serie, classees, leviers, tendance }) => {
    if (matieres.every((m) => m.moyenne === null)) return null;
    const veut = (nom) => CD.reglage("resume", nom);
    const blocs = [];
    if (CD.affichageActif("generale") && generale.moyenne !== null) {
      const valeur = creer("strong", { className: "cd-secret", textContent: generale.affichee });
      CD.rendreGlissable?.(valeur, "moyenne générale", generale.moyenne);
      const details = [
        generale.classe && `Classe : ${generale.classe}`,
        tendance ? `${CD.signer(tendance)} avec la dernière note` : "",
      ].filter(Boolean);
      blocs.push(creer("div", { className: "cd-generale" }, valeur, creer("div", {}, creer("span", { textContent: "Moyenne générale" }), ...details.map((d) => creer("small", { textContent: d })))));
    }
    if (serie && veut("serie")) {
      const compter = (n) => `${n} bonne${n > 1 ? "s" : ""} note${n > 1 ? "s" : ""}`;
      if (serie.actuelle) blocs.push(fait("flame", "Série en cours", compter(serie.actuelle), `Record : ${serie.record}`));
      else if (serie.record) blocs.push(fait("flame", "Meilleure série", compter(serie.record), "La prochaine bonne note en lance une nouvelle"));
    }
    if (classees.length > 1 && veut("fort")) blocs.push(fait("trophy", "Meilleure matière", lien(classees[0]), classees[0].affichee));
    const priorite = veut("priorite") && CD.choisirPriorite(leviers);
    if (priorite) {
      blocs.push(fait("target", "À travailler en premier", lien(priorite.matiere), `1 point de plus rapporte ${CD.signer(priorite.gain)}`));
    }
    return blocs.length ? creer("div", { className: "cd-ajout cd-resume" }, ...blocs) : null;
  };

  /** « Quelle note me faut-il ? » */
  function creerObjectif(matiere, fermer) {
    const champ = (libelle, value, min, max) => {
      const saisie = creer("input", { type: "number", className: "form-control", step: "any", min, value });
      if (max) saisie.max = max;
      return [saisie, creer("label", {}, creer("span", { textContent: libelle }), saisie)];
    };
    const depart = CD.lireObjectif?.(matiere.cle) ?? Math.min(20, Math.floor(matiere.moyenne ?? 10) + 1);
    const [objectif, blocObjectif] = champ("Moyenne visée", depart, 0, 20);
    const [coef, blocCoef] = champ("Coefficient du devoir", 1, 0.25);
    const reponse = creer("p", { className: "cd-reponse", role: "status" });
    const besoin = () => CD.noteNecessaire(matiere, objectif.valueAsNumber, { coef: coef.valueAsNumber });
    const simuler = CD.actif("simulateur") && creerAction("Simuler cette note", () => {
      fermer();
      CD.ajouterNote(matiere.cle, { valeur: Math.max(0, besoin()), coef: coef.valueAsNumber, titre: "Objectif" });
    });
    const actualiser = () => {
      const n = besoin();
      if (simuler) simuler.hidden = n === null || n > 20;
      reponse.textContent = n === null ? "Indique une moyenne et un coefficient."
        : n > 20 ? `Impossible avec un seul devoir : il faudrait ${CD.formater(n)}/20.`
        : n <= 0 ? "C'est déjà gagné, même avec un 0."
        : `Il te faut au moins ${CD.formater(n)}/20.`;
    };
    for (const saisie of [objectif, coef]) saisie.addEventListener("input", actualiser);
    actualiser();
    return creer("section", {}, creer("h3", { textContent: "Quelle note me faut-il ?" }),
      creer("div", { className: "cd-champs" }, blocObjectif, blocCoef, simuler), reponse);
  }

  function creerCoefficient(matiere, fermer) {
    const saisie = creer("input", { type: "number", className: "form-control", min: 0, step: "any", value: matiere.coef, ariaLabel: "Coefficient de la matière" });
    const appliquer = creerAction("Appliquer", () => {
      if (!saisie.reportValidity() || saisie.value === "") return;
      fermer();
      CD.modifierCoef(matiere.cle, saisie.valueAsNumber);
    });
    return creer("section", {}, creer("h3", { textContent: "Coefficient de la matière" }),
      creer("p", { className: "cd-aide", textContent: "Pour essayer une autre pondération, ou corriger un coefficient que l'établissement n'affiche pas." }),
      creer("div", { className: "cd-champs" }, saisie, appliquer,
        matiere.coefModifie ? creerAction("Rendre celui d'EcoleDirecte", () => { fermer(); CD.modifierCoef(matiere.cle, null); }) : null));
  }

  /** Fiche d'une matière de la période affichée. */
  CD.ouvrirMatiere = (cle) => {
    const donnees = CD.lireNotes();
    const ligne = donnees?.matieres.findIndex((m) => m.cle === cle);
    const matiere = donnees?.matieres[ligne];
    if (!matiere) return;
    const analyse = CD.analyser(donnees);

    CD.ouvrirFenetre({
      titre: matiere.nom,
      classe: "modal-lg modal-dialog-scrollable",
      remplir(corps, pied, fermer) {
        corps.classList.add("cd-fiche");
        const effet = analyse.influence.get(cle);
        const infos = [
          ["Ta moyenne", matiere.affichee || "–"], ["Classe", matiere.classe], ["La plus basse", matiere.min], ["La plus haute", matiere.max],
          ["Coefficient", CD.formater(matiere.coef)],
          [matiere.sousMatiere ? "Effet sur la matière" : "Effet sur la générale", effet === null || effet === undefined ? "" : CD.signer(effet) || "0"],
        ].filter(([, v]) => v);
        corps.append(creer("dl", { className: "cd-infos cd-secret" }, ...infos.map(([t, v]) => creer("div", {}, creer("dt", { textContent: t }), creer("dd", { textContent: v })))));

        const obtenus = matiere.notes.flatMap((n) => analyse.faits.get(n.id));
        const comptes = Object.entries(CD.FAITS).map(([nom, f]) => [f, obtenus.filter((o) => o === nom).length]).filter(([, n]) => n);
        if (comptes.length) {
          corps.append(creer("ul", { className: "cd-faits" }, ...comptes.map(([f, n]) => creer("li", {}, CD.icone(f.icone, 16), `${f.texte}${n > 1 ? ` (${n} fois)` : ""}`))));
        }

        const evolution = analyse.etapes?.filter((e) => e.ligne === ligne) ?? [];
        if (evolution.length > 1) {
          const classe = CD.nombre(matiere.classe);
          corps.append(creer("section", {}, creer("h3", { textContent: "Évolution de ta moyenne" }), CD.graphes.courbe({
            nom: `Moyenne en ${matiere.nom}`,
            points: evolution.map((e) => ({ date: e.date, valeur: e.matiere, titre: e.titre || "Note", detail: `Note : ${CD.formater(e.ramenee)}/20` })),
            reperes: classe === null ? [] : [{ valeur: classe, nom: "Classe" }],
          })));
        }
        if (!matiere.decomposee) corps.append(creerObjectif(matiere, fermer));
        if (CD.actif("simulateur")) corps.append(creerCoefficient(matiere, fermer));
        pied.append(creerAction("Fermer", fermer, "btn-primary ms-auto"));
      },
    });
  };
})();
