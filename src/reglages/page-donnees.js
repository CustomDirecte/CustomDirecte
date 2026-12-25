/**
 * @fileOverview Page « Mes données » : sauvegarder, partager, effacer, couper l'extension.
 */

(() => {
  if (!CD.extensionActive) return;
  const { creer, creerAction } = CD;

  /** Contenu de la page « Mes données ». */
  CD.creerPageDonnees = () => {
    const message = creer("p", { className: "cd-aide", role: "status" });
    const texte = creer("textarea", { className: "form-control", rows: 3, placeholder: "Colle ici des réglages copiés", ariaLabel: "Réglages à copier ou à importer" });
    const importer = creerAction("Utiliser ces réglages", () => {
      const lu = (() => { try { return JSON.parse(texte.value); } catch { return null; } })();
      if (!lu?.reglages?.modules || !lu.reglages.valeurs) { message.textContent = "Ce texte n'est pas un export de réglages CustomDirecte."; return; }
      CD.confirmer({
        titre: "Remplacer tes réglages ?", texte: "Tes réglages et ton thème actuels seront remplacés. La page va se recharger.", bouton: "Remplacer",
        action: () => {
          CD.ecrireMemoire("customdirecte.reglages", { modules: { ...lu.reglages.modules }, valeurs: { ...lu.reglages.valeurs } });
          // Passe par le tri de `theme.js` : le CSS personnel d'un inconnu n'est jamais repris.
          if (lu.theme && Object.keys(lu.theme).length) { try { CD.importerTheme(JSON.stringify(lu.theme)); } catch (erreur) { CD.signaler(erreur); } }
          location.reload();
        },
      });
    });
    const simulations = CD.site.notes.cle() ? CD.lireSimulations().nombre : null;
    const rubrique = (options) => CD.creerBloc({ ...options, ouvert: true }).element;
    return [
      rubrique({ id: "sauvegarde", titre: "Sauvegarder et partager", reglages: [
        texte, creer("div", { className: "cd-rangee" }, importer, creerAction("Copier mes réglages", () => CD.copierTexte(JSON.stringify({ reglages: CD.lireMemoire("customdirecte.reglages", { modules: {}, valeurs: {} }), theme: JSON.parse(CD.exporterTheme()) }), texte, message))), message] }),
      rubrique({ id: "simulations", titre: "Notes simulées", description: simulations === null ? "Ouvre la page Notes pour les gérer." : simulations ? `${simulations} simulation${simulations > 1 ? "s" : ""} enregistrée${simulations > 1 ? "s" : ""} pour cet élève.` : "Aucune simulation enregistrée pour cet élève.",
        reglages: simulations ? [creerAction("Effacer les simulations", () => CD.confirmer({ titre: "Effacer les simulations ?", texte: "Toutes tes notes et matières simulées seront effacées. Tes vraies notes ne changent pas.", bouton: "Effacer", action: () => { CD.effacerSimulations(); ecran?.aller("donnees"); } }))] : [] }),
      rubrique({ id: "remise", titre: "Repartir de zéro", reglages: [
        creerAction("Remettre les réglages de départ", () => CD.confirmer({ titre: "Remettre les réglages de départ ?", texte: "Tous les réglages et le thème actuel seront perdus. Tes simulations, tes objectifs et tes thèmes enregistrés restent.", bouton: "Remettre", action: () => { CD.retablirModules(); CD.retablirTheme(); } }))] }),
      rubrique({ id: "couper", titre: "Couper toute l'extension", description: "Pour la rallumer, clique sur l'icône CustomDirecte dans la barre du navigateur.", reglages: [
        creerAction("Couper l'extension", () => CD.activerExtension(false))] }),
    ];
  };
})();
