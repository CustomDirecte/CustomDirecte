/**
 * @fileOverview Affichage téléphone : sur une fenêtre étroite et haute, l'extension montre les écrans des
 * applications mobiles (ce dossier). Le choix se fait au chargement ; quand la fenêtre change de forme, la page est
 * rechargée, sans interrompre une saisie. Les applications n'embarquent pas ce fichier : elles ont leur propre pont.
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
  const montre = voulu();
  if (montre) {
    CD.appli = { plateforme: "web", config: {}, envoyer() {} };
    // Ce que les applications demandent à la page : ici personne ne le fait, mais les écrans le remplissent.
    window.CDAppli = {};
  }

  // Ce pour quoi la page a été rechargée. Si le chargement conclut autre chose, on ne recommence pas en boucle.
  const RECHARGE = "customdirecte.forme";
  const attendu = sessionStorage.getItem(RECHARGE);
  sessionStorage.removeItem(RECHARGE);
  const instable = attendu !== null && attendu !== String(montre);

  let attente = 0;
  function adapter() {
    clearTimeout(attente);
    attente = setTimeout(() => {
      if (voulu() === montre) return;
      // Un texte commencé n'est pas perdu : on attend que le champ soit quitté. Un champ vide ne retient rien.
      const champ = document.activeElement;
      const saisie = champ?.matches?.("textarea, [contenteditable=true], input:not([type=checkbox], [type=radio], [type=button], [type=submit])")
        && (champ.value ?? champ.textContent).trim();
      if (saisie) return document.addEventListener("focusout", adapter, { once: true });
      sessionStorage.setItem(RECHARGE, String(voulu()));
      location.reload();
    }, 600);
  }
  if (!instable) addEventListener("resize", adapter);
  CD.surReglages((ids) => { if (ids.includes(ID)) adapter(); });
})();
