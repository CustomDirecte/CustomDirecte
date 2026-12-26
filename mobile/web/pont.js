/**
 * @fileOverview Pont entre la page et l'application : ce qu'on lui envoie, ce qu'elle nous demande.
 *
 * L'application pose `window.__CD_APPLI` avant ce fichier : `{ plateforme, session, acces, fond }`.
 * Android reçoit les messages par `window.cdNatif`, iOS par `webkit.messageHandlers.cd`. Sans application
 * (essais dans un navigateur), ils sont gardés dans `window.CDMessages`.
 */

CD.appli = (() => {
  const config = window.__CD_APPLI ?? {};
  delete window.__CD_APPLI;
  const plateforme = config.plateforme ?? "essai";
  const natif = window.cdNatif ?? window.webkit?.messageHandlers?.cd;

  function envoyer(type, donnees = {}) {
    const message = JSON.stringify({ type, ...donnees });
    if (natif) natif.postMessage(message);
    else (window.CDMessages ??= []).push(JSON.parse(message));
  }

  // Ni fenêtre de bienvenue ni demande d'avis : elles parlent de l'extension.
  CD.ecrireMemoire("customdirecte.accueil", { ...CD.lireMemoire("customdirecte.accueil", {}), bienvenue: true, merci: true });

  return { plateforme, config, envoyer };
})();

/** Ce que l'application peut demander à la page. Rempli par les autres fichiers. */
window.CDAppli = {};
