/**
 * @fileOverview Notes au doigt : la moyenne, une ligne par matière, le détail au toucher. Analyse, progression et
 * objectifs (`analyse.js`) sont des onglets du même écran.
 *
 * Les données sont celles de `CD.lireNotes()`, déjà débarrassées de ce que l'établissement masque ; les réglages
 * de l'établissement sont vérifiés ici aussi, pour les champs qu'on affiche.
 */

(() => {
  if (!CD.extensionActive || !CD.appli) return;
  const { creer, creerAction, appli } = CD;
  const { feuille } = appli.vues;

  const depuisIso = (jour) => new Date(`${String(jour).slice(0, 10)}T00:00`);
  const jourCourt = (jour) => (jour ? depuisIso(jour).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "");
  const nomCourt = (periode) => periode.replace(/^1er /i, "1ᵉʳ ").replace(/ème /i, "ᵉ ").replace(/trimestre/i, "trim.").replace(/semestre/i, "sem.");

  /** Ce que l'établissement laisse voir. */
  function droits() {
    const p = CD.site.notes.parametrage() ?? {};
    return {
      valeur: p.affichageNote !== false,
      titre: p.libelleDevoir !== false,
      type: p.typeDevoir !== false,
      date: p.dateDevoir !== false,
      coefNote: p.coefficientNote !== false,
      coefMatiere: Boolean(p.colonneCoefficientMatiere || p.moyenneCoefMatiere),
      classeNote: Boolean(p.affichageMoyenneDevoir),
      // Module « Moyennes » coupé : on ne calcule pas à la place de l'établissement.
      calcul: CD.actif("moyennes"),
    };
  }

  const moyenne = (m, d) => (m && m.affichee && (d.calcul || !m.calculee) ? m.affichee : "");

  /** « 14,5 » sur 20, « 7/10 » sinon, la lettre telle quelle. */
  function valeur(note, d) {
    if (!d.valeur) return "•";
    const brut = String(note.valeur ?? "").trim() || "—";
    const texte = String(note.sur) === "20" || !note.sur || Number.isNaN(Number.parseFloat(brut.replace(",", "."))) ? brut : `${brut}/${note.sur}`;
    return note.nonSignificatif ? `(${texte})` : texte;
  }

  function pastille(note, d) {
    const genre = !d.valeur || note.ramenee === null ? "" : note.ramenee >= 14 ? "cd-m-haut-score" : note.ramenee < 10 ? "cd-m-bas-score" : "";
    return creer("span", { className: `cd-m-note ${genre} ${note.simulee ? "cd-m-simulee" : ""}`, textContent: valeur(note, d) });
  }

  const recence = (n) => `${n.saisie || n.date || ""}`;

  function creerVue(hote) {
    let periode = null; // identifiant choisi ; celui de la page du site au départ
    let onglet = "matieres";

    const tete = creer("div", { className: "cd-m-notes-tete" });
    const corps = creer("div", { className: "cd-m-notes" });
    hote.append(tete, corps);

    /** La page du site suit la période choisie : les notes simulées y sont ajoutées. */
    function suivreSite(nom) {
      const onglets = [...document.querySelectorAll(`${CD.CONTRAT.elements.choixPeriode} .ed-tab`)];
      onglets.find((o) => o.textContent.trim() === nom)?.click();
    }

    function ouvrirNote(note, matiere, d, fermerDerriere) {
      if (!CD.actif("simulateur")) return;
      fermerDerriere?.();
      CD.demanderModification?.(note);
    }

    function ligneNote(note, matiere, d, fermer, avecMatiere = false) {
      const details = [
        avecMatiere ? CD.nomLisible(matiere.nom) : d.type && note.type,
        d.date && jourCourt(note.date),
        d.coefNote && note.coef !== 1 && `coef. ${CD.formater(note.coef)}`,
        d.classeNote && note.moyenneClasse && `classe ${note.moyenneClasse}`,
        note.simulee && "simulée",
      ].filter(Boolean).join(" · ");
      const bouton = creer("button", { type: "button", className: "cd-m-ligne-note" },
        creer("span", {},
          creer("b", { textContent: (d.titre && note.titre) || (d.type && note.type) || "Évaluation" }),
          creer("small", { textContent: details })),
        pastille(note, d));
      bouton.addEventListener("click", () => ouvrirNote(note, matiere, d, fermer));
      return creer("li", {}, bouton, d.titre && note.commentaire ? creer("p", { textContent: note.commentaire }) : null);
    }

    function ouvrirMatiere(matiere, d, toutes) {
      const racineDe = (m) => m.cle.split("|")[0];
      const sources = matiere.notes.length || matiere.sousMatiere ? [matiere] : toutes.filter((m) => m.sousMatiere && racineDe(m) === racineDe(matiere));
      feuille({
        titre: CD.nomLisible(matiere.nom),
        classe: "cd-m-matiere-detail",
        remplir(contenu, fermer) {
          const chiffre = (titre, texte) => (texte ? creer("div", {}, creer("b", { textContent: texte }), creer("small", { textContent: titre })) : null);
          contenu.append(creer("div", { className: "cd-m-chiffres" },
            chiffre(matiere.calculee ? "Moyenne calculée" : "Moyenne", moyenne(matiere, d)),
            chiffre("Classe", matiere.classe),
            chiffre("Min", matiere.min),
            chiffre("Max", matiere.max),
            chiffre("Coefficient", d.coefMatiere || matiere.coefModifie ? CD.formater(matiere.coef) : "")));
          const notes = sources.flatMap((m) => m.notes.map((n) => ({ n, m }))).sort((a, b) => recence(b.n).localeCompare(recence(a.n)));
          contenu.append(notes.length
            ? creer("ul", { className: "cd-m-liste-notes" }, ...notes.map(({ n, m }) => ligneNote(n, m, d, fermer, m !== matiere)))
            : creer("p", { className: "cd-aide", textContent: "Pas encore de note." }));
          if (CD.actif("simulateur") && CD.demanderNote) {
            contenu.append(creerAction("Simuler une note", () => { fermer(); CD.demanderNote(matiere); }, "btn-primary cd-m-large"));
          }
        },
      });
    }

    function ligneMatiere(matiere, d, toutes) {
      const texte = moyenne(matiere, d);
      const dernieres = [...matiere.notes].sort((a, b) => recence(a).localeCompare(recence(b))).slice(-5);
      const bouton = creer("button", { type: "button", className: `cd-m-matiere ${matiere.sousMatiere ? "cd-m-sous" : ""}` },
        creer("span", { className: "cd-m-matiere-nom" },
          creer("b", { textContent: CD.nomLisible(matiere.nom) }),
          creer("span", { className: "cd-m-suite" }, ...dernieres.map((n) => pastille(n, d)))),
        creer("span", { className: "cd-m-matiere-moyenne" },
          creer("b", { textContent: texte || "—" }),
          matiere.classe ? creer("small", { textContent: `cl. ${matiere.classe}` }) : null));
      const couleur = CD.couleurCours?.({ code: matiere.cle.split("|")[0], titre: matiere.nom, couleur: null });
      if (couleur) bouton.style.setProperty("--c", couleur);
      bouton.addEventListener("click", () => ouvrirMatiere(matiere, d, toutes));
      return bouton;
    }

    function dessiner() {
      const periodes = CD.lirePeriodes();
      if (!periodes.length) {
        tete.replaceChildren();
        corps.replaceChildren(creer("p", { className: "cd-m-vide", textContent: "Chargement des notes…" }),
          creerAction("Page d'EcoleDirecte", () => appli.vues.origine("notes"), "btn-sm btn-outline-primary cd-m-large"));
        return;
      }
      const donnees = periodes.find((p) => p.id === periode) ?? CD.lireNotes() ?? periodes[0];
      periode = donnees.id;
      const d = droits();
      const matieres = donnees.matieres.filter((m) => m.notes.length || moyenne(m, d));

      const choix = periodes.map((p) => {
        const bouton = creer("button", { type: "button", textContent: nomCourt(p.periode), ariaPressed: String(p.id === periode) });
        bouton.addEventListener("click", () => {
          periode = p.id;
          suivreSite(p.periode);
          dessiner();
        });
        return bouton;
      });
      const generale = moyenne(donnees.generale, d);
      const supplements = appli.analyses();
      const affichages = [["matieres", "Matières"], ["dernieres", "Récentes"], ...supplements.map((o) => [o.id, o.label])];
      if (!affichages.some(([cle]) => cle === onglet)) onglet = "matieres";
      // Une matière touchée dans l'analyse s'ouvre dans la même fiche que depuis la liste.
      appli.ouvrirMatiere = (cle) => {
        const matiere = donnees.matieres.find((m) => m.cle === cle);
        if (matiere) ouvrirMatiere(matiere, d, donnees.matieres);
      };
      tete.replaceChildren(
        creer("div", { className: "cd-m-segments cd-m-periodes", attributs: { role: "group", "aria-label": "Période" } }, ...choix),
        creer("div", { className: "cd-m-generale" },
          creer("div", {}, creer("small", { textContent: donnees.generale.calculee ? "Moyenne générale calculée" : "Moyenne générale" }), creer("b", { textContent: generale || "—" })),
          donnees.generale.classe ? creer("div", {}, creer("small", { textContent: "Classe" }), creer("span", { textContent: donnees.generale.classe })) : null),
        creer("div", { className: "cd-m-segments cd-m-affichages", attributs: { role: "group", "aria-label": "Affichage" } }, ...affichages.map(([cle, texte]) => {
          const bouton = creer("button", { type: "button", textContent: texte, ariaPressed: String(onglet === cle) });
          bouton.addEventListener("click", () => { onglet = cle; dessiner(); });
          return bouton;
        })));

      let contenu;
      const supplement = supplements.find((o) => o.id === onglet);
      if (supplement) {
        contenu = [creer("div", { className: "cd-onglet cd-m-analyse" }, ...supplement.creer(donnees))];
      } else if (onglet === "matieres") {
        contenu = matieres.length ? matieres.map((m) => ligneMatiere(m, d, donnees.matieres)) : [creer("p", { className: "cd-m-vide", textContent: "Pas encore de note sur cette période." })];
      } else {
        const toutes = donnees.matieres.flatMap((m) => m.notes.map((n) => ({ n, m }))).sort((a, b) => recence(b.n).localeCompare(recence(a.n))).slice(0, 30);
        contenu = toutes.length
          ? [creer("ul", { className: "cd-m-liste-notes" }, ...toutes.map(({ n, m }) => ligneNote(n, m, d, null, true)))]
          : [creer("p", { className: "cd-m-vide", textContent: "Pas encore de note sur cette période." })];
      }

      const simulations = CD.lireSimulations?.();
      const outil = (icone, texte, action) => {
        const bouton = creer("button", { type: "button", className: "cd-m-outil" }, CD.icone(icone, 17), texte);
        bouton.addEventListener("click", action);
        return bouton;
      };
      corps.replaceChildren(...contenu, creer("div", { className: "cd-m-outils" },
        CD.actif("bac") && CD.ouvrirBac ? outil("graduation-cap", "Calculateur du bac", () => CD.ouvrirBac()) : null,
        simulations?.nombre ? outil("eraser", `Effacer les simulations (${simulations.nombre})`, () => CD.demanderEffacement()) : null,
        outil("settings-2", "Réglages", () => CD.ouvrirReglages("notes"))),
      creerAction("Version d'EcoleDirecte", () => { appli.vues.origine("notes"); dispatchEvent(new Event("resize")); }, "btn-sm btn-link cd-m-large"));
    }

    return { dessiner };
  }

  // La page du site vient de se redessiner : nouvelles notes, ou note simulée.
  CD.surNotes("page", () => appli.vues.redessiner());
  CD.surNotes("evaluations", () => appli.vues.redessiner());

  appli.vues.ajouterPage({ code: "notes", adresse: /\/Notes\/?$/i, creer: creerVue });
})();
