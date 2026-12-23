/**
 * @fileOverview Écran « Trier le menu » : ordre des rubriques, lignes de séparation, rubriques cachées.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;

  CD.ECRANS_LIBRES.menu = () => {
    const liste = creer("ol", { className: "cd-tri" });
    const annonce = creer("span", { className: "visually-hidden", role: "status" });
    const remettre = creerAction("Remettre l'ordre d'origine", () => CD.regler("menu", { ordre: null }), "btn-sm btn-outline-primary");
    const ajouter = creerAction("Ajouter une ligne de séparation", ajouterTrait, "btn-sm btn-outline-primary");
    const element = creer("div", {}, creer("p", { className: "cd-aide", textContent: "Glisse une rubrique ou une ligne de séparation pour la déplacer, ou utilise les flèches. Décoche une rubrique pour la cacher." }), liste,
      creer("div", { className: "cd-rangee" }, ajouter, remettre), annonce);
    element.dataset.recherche = "rubriques visibles ordre du menu réordonner";

    const lireCodes = () => [...liste.children].map((l) => l.dataset.code);
    /** Les rubriques absentes en ce moment (module éteint) gardent leur place. */
    function enregistrer(codes) {
      const connus = CD.reglage("menu", "ordre").filter((c) => !CD.estTrait(c)); // un trait absent a été supprimé
      CD.regler("menu", { ordre: CD.rangerCodes([...new Set([...connus, ...codes.filter((c) => !CD.estTrait(c))])], codes) });
    }
    const trouverLigne = (code) => [...liste.children].find((l) => l.dataset.code === code);

    function ajouterTrait() {
      const codes = lireCodes();
      let n = 1;
      while (codes.includes(`trait-${n}`)) n++;
      // Le plus bas possible, près de ce bouton, mais entre deux rubriques pour qu'elle se voie tout de suite.
      let i = codes.length - 1;
      while (i > 0 && (CD.estTrait(codes[i]) || CD.estTrait(codes[i - 1]))) i--;
      codes.splice(i > 0 ? i : codes.length, 0, `trait-${n}`);
      enregistrer(codes);
      trouverLigne(`trait-${n}`).querySelector("button:enabled").focus();
      annonce.textContent = "Ligne de séparation ajoutée";
    }
    function supprimerTrait(code) {
      enregistrer(lireCodes().filter((c) => c !== code));
      ajouter.focus();
      annonce.textContent = "Ligne de séparation supprimée";
    }
    function deplacer(code, sens) {
      const codes = lireCodes();
      const i = codes.indexOf(code);
      [codes[i], codes[i + sens]] = [codes[i + sens], codes[i]];
      enregistrer(codes);
      // La liste vient d'être redessinée : le clavier reste sur la même rubrique.
      const ligne = trouverLigne(code);
      const [monter, descendre] = ligne.querySelectorAll(".cd-fleche");
      const voulu = sens < 0 ? monter : descendre;
      (voulu.disabled ? (sens < 0 ? descendre : monter) : voulu).focus();
      annonce.textContent = `${ligne.textContent}, position ${i + sens + 1} sur ${codes.length}`;
    }

    function creerLigne({ code, titre = "Ligne de séparation", trait, fixe }, i, { length }) {
      const saisie = creer("input", { type: "checkbox", className: "form-check-input", checked: fixe || !CD.reglage("menu", "caches").includes(code), disabled: fixe });
      saisie.addEventListener("change", () => {
        const autres = CD.reglage("menu", "caches").filter((c) => c !== code);
        CD.regler("menu", { caches: saisie.checked ? autres : [...autres, code] });
      });
      const fleche = (icone, verbe, sens, bloque) => {
        const bouton = CD.creerBoutonIcone(icone, `${verbe} ${titre}`, () => deplacer(code, sens), "cd-fleche");
        bouton.disabled = bloque;
        return bouton;
      };
      const ligne = creer("li", { draggable: true, className: trait ? "cd-tri-trait" : "" }, CD.icone("grip-vertical", 18),
        ...(trait
          ? [creer("span", { textContent: titre }), CD.creerBoutonIcone("trash", "Supprimer cette ligne de séparation", () => supprimerTrait(code))]
          : [creer("label", { title: fixe ? "Toujours visible, pour pouvoir revenir ici" : "" }, saisie, titre)]),
        fleche("chevron-up", "Monter", -1, i === 0), fleche("chevron-down", "Descendre", 1, i === length - 1));
      ligne.dataset.code = code;
      ligne.addEventListener("dragstart", (e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", titre);
        setTimeout(() => ligne.classList.add("cd-prise")); // après la capture de l'image qui suit la souris
      });
      ligne.addEventListener("dragend", (e) => {
        ligne.classList.remove("cd-prise");
        if (e.dataTransfer.dropEffect === "none") actualiser(); // abandonné : la liste revient comme avant
      });
      return ligne;
    }

    liste.addEventListener("dragover", (e) => {
      const prise = liste.querySelector(".cd-prise");
      if (!prise) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const suivante = [...liste.children].find((l) => {
        if (l === prise) return false;
        const { top, height } = l.getBoundingClientRect();
        return e.clientY < top + height / 2;
      }) ?? null;
      if (suivante !== prise.nextElementSibling) liste.insertBefore(prise, suivante);
    });
    liste.addEventListener("drop", (e) => {
      if (!liste.querySelector(".cd-prise")) return;
      e.preventDefault();
      enregistrer(lireCodes());
    });

    function actualiser() {
      const entrees = CD.entreesMenu();
      const pret = entrees.some((e) => !e.trait && !e.code.startsWith("cd-"));
      ajouter.hidden = !pret;
      liste.replaceChildren(...(pret ? entrees.map(creerLigne) : [creer("li", { className: "cd-aide", textContent: "Le menu n'est pas encore affiché. Connecte-toi, puis reviens ici." })]));
      remettre.hidden = !CD.reglage("menu", "ordre").length;
    }
    actualiser();
    return { element, actualiser };
  };
})();
