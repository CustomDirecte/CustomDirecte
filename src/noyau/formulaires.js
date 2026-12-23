/**
 * @fileOverview Confirmations et formulaires, dans les fenêtres du site.
 */

(() => {
  if (!CD.extensionActive) return;

  /** Demande une confirmation avant une action qui efface quelque chose. */
  CD.confirmer = ({ titre, texte, bouton, action }) => CD.ouvrirFenetre({
    titre,
    remplir(corps, pied, fermer) {
      corps.textContent = texte;
      pied.append(CD.creerAction("Annuler", fermer), CD.creerAction(bouton, () => { fermer(); action(); }, "btn-primary ms-auto"));
    },
  });

  /** Lit un champ : nombre (null si vide), booléen pour une case, texte sinon. */
  function lireChamp({ type, checked, value, valueAsNumber }) {
    if (type === "checkbox") return checked;
    if (type === "number") return value === "" ? null : valueAsNumber;
    return value.trim();
  }

  function creerChamp({ nom, libelle, type = "number", colonnes = 12, facultatif, limite, avance, ...proprietes }) {
    const case_ = type === "checkbox";
    const champ = CD.creer(type === "textarea" ? "textarea" : "input", {
      ...(type === "textarea" ? {} : { type }), ...(type === "number" ? { step: "any" } : {}), ...proprietes,
      id: `cd-${nom}`, name: nom, required: !facultatif && !case_, className: case_ ? "form-check-input" : "form-control",
    });
    const label = CD.creer("label", { htmlFor: champ.id, textContent: libelle, className: case_ ? "form-check-label" : "form-label" });
    return CD.creer("div", { className: `col-${colonnes}` }, case_ ? CD.creer("div", { className: "form-check" }, champ, label) : [label, champ]);
  }

  /**
   * Ouvre un formulaire dans une fenêtre du site.
   * @param {object} options
   * @param {string} options.titre
   * @param {object[]} options.champs - `nom`, `libelle`, et au choix :
   *   `type` : "number" par défaut, "text", "date", "checkbox" ou "textarea" ;
   *   `colonnes` : largeur sur 12 ; `facultatif` ; `limite` : nom du champ qui donne le maximum ;
   *   `avance` : rangé sous « Plus de détails ». Les autres propriétés vont sur le champ HTML.
   * @param {string} options.bouton - Texte du bouton de validation.
   * @param {(valeurs: object) => void} options.valider - Reçoit `{ nom: valeur }`.
   * @param {{ texte: string, action: () => void }} [options.autre] - Bouton supplémentaire.
   */
  CD.ouvrirModale = ({ titre, champs, bouton, valider, autre }) => CD.ouvrirFenetre({
    titre,
    remplir(corps, pied, fermer) {
      const lignes = (liste) => CD.creer("div", { className: "row g-3" }, ...liste.map(creerChamp));
      const avances = champs.filter((c) => c.avance);
      const formulaire = CD.creer("form", { id: "cd-formulaire" }, lignes(champs.filter((c) => !c.avance)),
        avances.length > 0 && CD.creer("details", { className: "cd-details" }, CD.creer("summary", { textContent: "Plus de détails" }), lignes(avances)));
      corps.append(formulaire);
      const envoyer = CD.creer("button", { type: "submit", className: "btn btn-primary ms-auto", textContent: bouton });
      envoyer.setAttribute("form", formulaire.id);
      pied.append(CD.creerAction("Annuler", fermer), autre ? CD.creerAction(autre.texte, () => { fermer(); autre.action(); }) : "", envoyer);

      const { elements } = formulaire;
      // Une note ne peut pas dépasser son barème : le navigateur affiche l'erreur.
      const limiter = () => champs.forEach(({ nom, limite }) => { if (limite) elements[nom].max = elements[limite].value; });
      limiter();
      formulaire.addEventListener("input", limiter);
      // Un champ refusé doit être visible pour que le navigateur montre l'erreur.
      formulaire.addEventListener("invalid", (e) => { const d = e.target.closest("details"); if (d) d.open = true; }, true);
      formulaire.addEventListener("submit", (e) => {
        e.preventDefault();
        const valeurs = Object.fromEntries(champs.map(({ nom }) => [nom, lireChamp(elements[nom])]));
        fermer();
        valider(valeurs);
      });
      // Après la fenêtre, qui prend le focus à son ouverture.
      setTimeout(() => formulaire.querySelector("input")?.focus(), 50);
    },
  });
})();
