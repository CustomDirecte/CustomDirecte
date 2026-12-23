/**
 * @fileOverview Fiche d'un cours : devoirs et contenu de séance.
 * Un contenu de séance n'est montré que si l'établissement l'autorise, aux mêmes dates que le site.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;
  const { cahier } = CD.site;

  CD.module({
    id: "detailCours",
    groupe: "cours",
    nom: "Fiche de cours",
    description: "Un clic sur un cours montre les devoirs à rendre et ce qui a été fait en classe.",
  });

  const estPasse = (date) => CD.iso(date) < CD.iso(new Date());

  const heure = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const jourLong = (d) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  /** Texte d'un professeur, avec ses adresses web cliquables. */
  function creerTexte(texte) {
    const morceaux = texte.split(/(https?:\/\/[^\s<>"')]+)/);
    return creer("p", { className: "cd-texte" }, ...morceaux.map((m, i) => (i % 2 ? creer("a", { href: m, target: "_blank", rel: "noopener noreferrer", textContent: m }) : m)));
  }

  /** Case à cocher d'un devoir. Revient en arrière si EcoleDirecte refuse. */
  function creerCase(bloc, fait, enregistrer) {
    const saisie = creer("input", { type: "checkbox", className: "form-check-input", checked: fait });
    const libelle = creer("span");
    const erreur = creer("p", { className: "cd-devoir-erreur", role: "alert", hidden: true, textContent: "EcoleDirecte n'a pas enregistré ce devoir. Réessaie plus tard." });
    const montrer = () => {
      libelle.textContent = saisie.checked ? "Fait" : "Marquer comme fait";
      bloc.classList.toggle("cd-devoir-coche", saisie.checked);
    };
    saisie.addEventListener("change", async () => {
      montrer();
      erreur.hidden = true;
      saisie.disabled = true;
      try {
        await enregistrer(saisie.checked);
      } catch (e) {
        CD.signaler(e);
        saisie.checked = !saisie.checked;
        erreur.hidden = false;
        montrer();
      }
      saisie.disabled = false;
    });
    montrer();
    return [creer("label", { className: "cd-devoir-case" }, saisie, libelle), erreur];
  }

  /** Bloc du cahier de textes : devoir ou contenu de séance. null s'il est vide. */
  function creerBloc({ titre, icone, matiere, contenu, puces = [], voir, cocher, autorise }) {
    const texte = cahier.versTexte(contenu.contenu);
    const pieces = contenu.documents?.map((d) => d.libelle).filter(Boolean) ?? [];
    if (!texte && !pieces.length && !cocher) return null;
    const bloc = creer("section", { className: cocher ? "cd-devoir" : "cd-contenu" });
    const fait = Boolean(contenu.effectue);
    const [case_, erreur] = cocher && autorise ? creerCase(bloc, fait, cocher) : [];
    bloc.append(
      creer("header", {}, creer("h3", {}, CD.icone(icone), titre), ...puces,
        case_ ?? (cocher ? creer("span", { className: "cd-devoir-case", textContent: fait ? "Fait" : "Pas encore fait" }) : "")),
      ...[erreur].filter(Boolean),
      texte ? creerTexte(texte) : creer("p", { className: "cd-aide", textContent: "Pas de consigne écrite." }));
    if (pieces.length) bloc.append(creer("ul", { className: "cd-pieces", ariaLabel: "Pièces jointes" }, ...pieces.map((p) => creer("li", {}, CD.icone("paperclip", 16), p))));
    const lien = creerAction(pieces.length || contenu.rendreEnLigne ? "Ouvrir dans le cahier de textes pour les fichiers" : "Ouvrir dans le cahier de textes", voir, "btn-sm btn-outline-primary");
    lien.setAttribute("aria-label", `${lien.textContent} : ${titre}, ${matiere}`);
    bloc.append(lien);
    return bloc;
  }

  /**
   * Ouvre la fiche d'un cours.
   * @param {object} cours - Résultat de `CD.planning.lireCours()`.
   * @param {number} idEleve
   * @param {object} droits - Résultat de `CD.site.cahier.lireDroits()`.
   * @param {(idDevoir: number, fait: boolean) => Promise} [enregistrer] - Pour tenir à jour ce qui est affiché derrière.
   */
  CD.ouvrirCours = (cours, idEleve, droits, enregistrer = (id, fait) => cahier.cocher(idEleve, id, CD.iso(cours.debut), fait)) => CD.ouvrirFenetre({
    titre: cours.titre,
    classe: "modal-lg modal-dialog-scrollable",
    async remplir(corps, pied, fermer) {
      corps.classList.add("cd-fiche", "cd-cours");
      pied.append(creerAction("Fermer", fermer, "btn-primary ms-auto"));
      const infos = [
        ["Date", jourLong(cours.debut)],
        ["Horaire", `${heure(cours.debut)} à ${heure(cours.fin)}`],
        ["Salle", cours.salle], ["Professeur", cours.prof], ["Groupe", cours.groupe],
        ["État", cours.annule ? "Annulé" : cours.modifie ? "Modifié" : ""],
      ].filter(([, v]) => v);
      const suite = creer("div", { className: "cd-cahier", attributs: { "aria-live": "polite" } }, creer("p", { className: "cd-aide", textContent: "Chargement du cahier de textes…" }));
      corps.append(creer("dl", { className: "cd-infos" }, ...infos.map(([t, v]) => creer("div", {}, creer("dt", { textContent: t }), creer("dd", { textContent: v })))), suite);
      const couleur = CD.creerCouleurCours?.(cours);
      if (couleur) corps.append(couleur);
      const dire = (texte) => suite.replaceChildren(creer("p", { className: "cd-aide", textContent: texte }));
      if (!droits.cahier) { dire("Le cahier de textes n'est pas activé par ton établissement."); return; }
      try {
        const { matieres } = await cahier.lireJour(idEleve, cours.debut);
        const blocs = matieres.filter((m) => m.codeMatiere === cours.code).flatMap((m) => {
          const voir = (seance) => () => { fermer(); ouvrirCahier({ idEleve, jour: cours.debut, id: m.id, matiere: m.matiere, seance }); };
          const donneLe = /^\d{4}-\d\d-\d\d/.test(m.aFaire?.donneLe ?? "") && new Date(`${m.aFaire.donneLe.slice(0, 10)}T00:00`);
          const puce = (texte) => creer("span", { className: "cd-puce cd-puce-note", textContent: texte });
          return [
            m.aFaire && creerBloc({
              titre: m.interrogation ? "Contrôle à préparer" : "Devoir pour ce cours", icone: m.interrogation ? "circle-alert" : "book-text", matiere: cours.titre, contenu: m.aFaire,
              puces: [donneLe && puce(`Donné le ${donneLe.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`), m.aFaire.rendreEnLigne && puce("À rendre en ligne")].filter(Boolean),
              voir: voir(false), autorise: droits.cocher, cocher: (fait) => enregistrer(m.id, fait),
            }),
            m.contenuDeSeance && droits.seance && (droits.avance || estPasse(cours.debut)) && creerBloc({ titre: "Fait en classe", icone: "presentation", matiere: cours.titre, contenu: m.contenuDeSeance, voir: voir(true) }),
          ];
        }).filter(Boolean);
        if (blocs.length) suite.replaceChildren(...blocs);
        else dire("Rien dans le cahier de textes pour ce cours.");
      } catch (erreur) {
        CD.signaler(erreur);
        dire("Le cahier de textes n'a pas pu être lu. Réessaie plus tard.");
      }
    },
  });

  /* ── Page « Cahier de textes », ouverte sur un devoir précis ── */

  let vise = null; // { idEleve, jour, id, matiere, seance }

  function ouvrirCahier(cible) {
    vise = cible;
    const oublier = (ouverte) => { if (ouverte === false && vise === cible) vise = null; };
    cahier.ouvrir(cible.idEleve).then(oublier, (erreur) => { CD.signaler(erreur); oublier(false); });
  }

  function trouverCarte({ id, matiere, seance }) {
    if (!seance) {
      const case_ = document.getElementById(`checkEffectue${id}`);
      if (case_) return case_.closest("ed-cdt-eleve-taf-seance");
    }
    return [...document.querySelectorAll("ed-cdt-eleve-view-day ed-cdt-eleve-taf-seance")].find((c) => c.querySelector("h3")?.textContent.trim() === matiere);
  }

  cahier.surPage(async (page) => {
    const cible = vise;
    if (!cible || String(page.idEleve) !== String(cible.idEleve)) return;
    try {
      if (!await CD.site.guetter(() => page.prete)) return;
      page.ouvrirJour(cible.jour);
      const carte = await CD.site.guetter(() => trouverCarte(cible));
      if (!carte) return;
      carte.classList.add("cd-vise");
      carte.scrollIntoView({ block: "center" });
    } catch (erreur) {
      CD.signaler(erreur); // la page du site reste utilisable
    } finally {
      if (vise === cible) vise = null;
    }
  });

  cahier.surJour(({ date, ouvrirSeance }) => { if (vise?.seance && CD.iso(date) === CD.iso(vise.jour)) ouvrirSeance(); });
})();
