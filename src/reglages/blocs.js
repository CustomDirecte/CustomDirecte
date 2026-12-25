/**
 * @fileOverview Blocs des réglages : un module = un interrupteur et ses réglages rangés dessous.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer } = CD;

  /** Bloc repliable : titre, phrase si le titre ne suffit pas, commande à droite, réglages dessous. */
  CD.creerBloc = ({ id, icone, titre, description, mots, commande, reglages, ouvert }) => {
    const contenu = creer("div", { className: "cd-bloc-contenu", id: `cd-bloc-${id}` }, ...reglages);
    const nom = `cd-bloc-titre-${id}`;
    const texte = [icone && CD.icone(icone, 20), creer("span", {}, creer("b", { textContent: titre, id: nom }), description ? creer("small", { textContent: description }) : null)];
    const element = creer("section", { className: "cd-bloc", attributs: { "aria-labelledby": nom } });
    element.dataset.recherche = [titre, description, mots].filter(Boolean).join(" ");
    const deplier = (oui) => { element.dataset.ouvert = String(oui); if (tete.localName === "button") tete.ariaExpanded = String(oui); };
    const tete = creer(reglages.length ? "button" : "div", { className: "cd-bloc-tete" }, ...texte, reglages.length ? CD.icone("chevron-down", 18) : null);
    if (reglages.length) {
      tete.type = "button";
      tete.setAttribute("aria-controls", contenu.id);
      tete.addEventListener("click", () => deplier(element.dataset.ouvert !== "true"));
    }
    element.append(creer("div", { className: "cd-bloc-ligne" }, tete, commande), contenu);
    deplier(Boolean(ouvert));
    return { element, tete, deplier };
  };

  /**
   * Écrans des réglages de type `libre` : nom → fonction qui renvoie `{ element, actualiser }`.
   * Chacun a son fichier, chargé après celui-ci.
   */
  CD.ECRANS_LIBRES = {};

  /** Bloc d'un module : son interrupteur, puis ses réglages. `champs` reçoit de quoi les tenir à jour. */
  CD.creerBlocModule = (def, champs) => {
    const interrupteur = creer("input", { type: "checkbox", className: "cd-interrupteur", ariaLabel: def.nom, attributs: { role: "switch" } });
    interrupteur.dataset.module = def.id;
    interrupteur.addEventListener("change", () => { CD.activer(def.id, interrupteur.checked); bloc.deplier(interrupteur.checked && def.reglages.length > 0); });
    const reglages = def.reglages.filter((r) => r.type !== "libre" || r.ecran).map((r) => {
      if (r.type === "libre") {
        const special = CD.ECRANS_LIBRES[r.ecran]();
        champs.push(special);
        return special.element;
      }
      const champ = CD.creerReglage(r, { lire: () => CD.reglage(def.id, r.nom), ecrire: (v) => CD.regler(def.id, { [r.nom]: v }) });
      champs.push(champ);
      return champ.element;
    });
    const bloc = CD.creerBloc({ id: def.id, titre: def.nom, description: def.description, mots: def.mots, commande: interrupteur, reglages });
    const actualiser = () => {
      const actif = CD.actif(def.id);
      interrupteur.checked = actif;
      bloc.element.dataset.actif = String(actif);
      if (bloc.tete.localName === "button") bloc.tete.disabled = !actif;
    };
    champs.push({ actualiser });
    actualiser();
    return bloc.element;
  };
})();
