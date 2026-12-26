/**
 * @fileOverview Affichage téléphone : sur une fenêtre étroite et haute, l'extension montre les écrans des
 * applications mobiles (ce dossier), et change en direct quand la fenêtre change de forme, sans recharger la page.
 * Sur un grand écran, une partie de ces écrans sert aussi : le résumé de l'accueil et « Quoi de neuf ».
 * Les applications n'embarquent pas ce fichier : elles ont leur propre pont.
 */

(() => {
  if (!CD.extensionActive) return;
  const ID = "affichage-telephone";
  // Étroite et plutôt haute. La marge sur la hauteur garde un téléphone ainsi affiché quand son clavier s'ouvre.
  // Au début du chargement, un téléphone annonce encore la largeur d'une page d'ordinateur : celle de la fenêtre,
  // elle, est déjà juste.
  const etroite = () => innerWidth > 0 && Math.min(innerWidth, outerWidth || innerWidth) <= 700 && innerWidth / innerHeight <= 4 / 3;

  CD.module({ id: ID, groupe: "confort", nom: "Affichage téléphone sur une fenêtre étroite", mots: "mobile application smartphone petit écran" });

  const voulu = () => CD.actif(ID) && etroite();
  const formes = [];
  // Les écrans communs sont là dans les deux cas : `telephone` dit lesquels montrer. Rien n'est rechargé,
  // la session du site reste ouverte.
  CD.appli = { plateforme: "web", config: {}, envoyer() {}, telephone: voulu(), surForme: (fn) => { formes.push(fn); } };
  // Ce que les applications demandent à la page : ici personne ne le fait, mais les écrans le remplissent.
  window.CDAppli = {};

  let attente = 0;
  function adapter() {
    const telephone = voulu();
    if (telephone === CD.appli.telephone) return;
    CD.appli.telephone = telephone;
    formes.forEach((fn) => fn());
  }
  addEventListener("resize", () => { clearTimeout(attente); attente = setTimeout(adapter, 150); });
  CD.surReglages((ids) => { if (ids.includes(ID)) adapter(); });
})();
