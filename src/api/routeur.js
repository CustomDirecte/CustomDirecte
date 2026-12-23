/**
 * @fileOverview Routeur du site : changer de page, suivre les pages, et recevoir nos propres adresses.
 */

(() => {
  const actions = new Map(); // préfixe → fonction qui reçoit la fin de l'adresse

  /** Ouvre une page du site. @returns {Promise<boolean>} Faux si le site a refusé. */
  CD.site.aller = (adresse) => CD.site.dedans(() => CD.site.service("routeur").navigateByUrl(adresse));

  /** Appelle `fn(adresse)` après chaque changement de page. */
  CD.site.surPage = (fn) => CD.site.quandPret(() => {
    CD.site.service("routeur").events.subscribe((evenement) => {
      // Fin de navigation : le seul évènement avec un numéro et une adresse définitive.
      if (evenement?.urlAfterRedirects && evenement.id !== undefined) fn(evenement.urlAfterRedirects);
    });
  });

  /**
   * Réserve les adresses `/<prefixe>/<suite>`. Le site nous les confie au lieu de changer de page.
   * @param {string} prefixe
   * @param {(suite: string) => boolean} agir - Vrai si l'adresse est prise en charge.
   */
  CD.site.reserver = (prefixe, agir) => { actions.set(prefixe, agir); };

  if (!CD.extensionActive) return;
  CD.site.quandPret(() => {
    try {
      CD.greffer(CD.site.classe("routeur").prototype, ({ autour }) => autour("navigateByUrl", (routeur, [adresse], suite) => {
        const [, prefixe, reste] = /^\/([\w-]+)\/([\w-]+)/.exec(String(adresse)) ?? [];
        return actions.get(prefixe)?.(reste) ? Promise.resolve(false) : suite();
      }));
    } catch (erreur) {
      CD.mettreEnPause("Boutons du menu", erreur);
    }
  });
})();
